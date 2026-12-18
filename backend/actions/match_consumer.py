import os
import signal
import threading
import time
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from bson import ObjectId
from dotenv import load_dotenv
from pymongo import MongoClient, ReturnDocument

from match_doc import (
    build_match_fields, build_match_update, add_to_player_grid, player_locations_name,
    QUEUE_SORT, QUEUE_INDEX, REPLACED_QUEUE_INDEXES, PRIORITY_NEW_PLAYER, PRIORITY_BACKFILL, needs_timeline,
)
from notify import send_ready_emails
from precompute_leaderboards import refresh_leaderboards
from riot import RiotSession, get_routing_region, MATCH_ROUTING, PLATFORMS

load_dotenv(Path(__file__).resolve().parent / ".env")

RIOT_API_KEY = os.getenv("RIOT_API_KEY")
MONGO_URI = os.getenv("MONGO_URI")



WRAP_YEAR = int(os.getenv("WRAP_YEAR", "2026"))
DB_NAME = os.getenv("DB_NAME", f"rifting-wrapped")

REQUESTS_PER_SECOND = float(os.getenv("REQUESTS_PER_SECOND", "10.0"))
# Timelines only feed the kill/death map and cost a second Riot call per match.
# While the queue is backed up, SKIP_TIMELINES=true leaves them out; skipped
# matches are marked timelineSkipped so their timelines can be fetched later.
SKIP_TIMELINES = os.getenv("SKIP_TIMELINES", "").lower() == "true"

MAX_RUN_SECONDS = int(os.getenv("MAX_RUN_SECONDS", str(20 * 60)))  # default 20 min
POLL_INTERVAL = float(os.getenv("POLL_INTERVAL", "10.0"))          # seconds to wait when queue empty
# A match left in "processing" longer than this was abandoned by a run that was
# killed or crashed mid-match. Must exceed the longest a live run can spend on
# one match (retries and rate-limit waits), so we never reset one being worked on.
STALE_PROCESSING_SECONDS = int(os.getenv("STALE_PROCESSING_SECONDS", str(30 * 60)))
# Checked while running too: a match claimed shortly before a restart isn't stale
# yet when the next run starts, and would otherwise wait hours for the one after.
STALE_CHECK_SECONDS = 5 * 60
# How long a cancelled run lets each region finish its match before handing it
# back. GitHub kills the job about 10 seconds after asking it to stop.
SHUTDOWN_GRACE_SECONDS = 5
# A producer run lists one player's matches in seconds: a player left in
# "counting" this long belongs to a run that died.
STALE_STARTING_SECONDS = int(os.getenv("STALE_STARTING_SECONDS", str(60 * 60)))
# Sign-ups wait in "starting" until their group's producer run reaches them,
# which in a rush can take hours. Only one never reached in this long is failed.
STALE_QUEUED_SECONDS = int(os.getenv("STALE_QUEUED_SECONDS", str(24 * 60 * 60)))
# The precompute workflow's hourly schedule really runs every 6-11 hours, so
# the consumer (running ~4 hours at a time) refreshes the leaderboard cache too.
LEADERBOARD_REFRESH_SECONDS = 60 * 60
# How often a run retries "your Wrapped is ready" emails that haven't gone out,
# and how long a finishing run lets a retry in progress end.
EMAIL_SWEEP_SECONDS = 10 * 60
EMAIL_FINISH_SECONDS = 30

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s [%(threadName)s] %(message)s")
logger = logging.getLogger("consumer")

if not RIOT_API_KEY:
    logger.error("RIOT_API_KEY is not set. Check your .env file.")
    raise SystemExit(1)

if not MONGO_URI:
    logger.error("MONGO_URI is not set. Check your .env file.")
    raise SystemExit(1)

client = MongoClient(MONGO_URI)
db = client[DB_NAME]
yy = WRAP_YEAR % 100
matches_collection = db[f"matches-{yy:02d}"]
player_locations_collection = db[player_locations_name(WRAP_YEAR)]   # per-player kill/death grids
player_collection = db["tracked-players"]
runs_collection = db["consumer-runs"]   # per-run throughput, for queue wait estimates
stop = threading.Event()                # set to make every region's thread wind down
cancelled = threading.Event()           # set when the run is told to stop (Ctrl-C, cancelled workflow)


def claim_filter(routing: str) -> dict:
    """
    Pending matches one routing region's consumer may claim. Always a list of
    platforms: the queue index can then go straight to each one's oldest match,
    where "everything but the others" made it step through the whole queue.
    """
    return {"status": "pending", "region": {"$in": sorted(MATCH_ROUTING[routing])}}


def settle_unclaimable_matches():
    """
    A queued match with no region counts as NA1, as in process_match. One whose
    region isn't a platform can't be fetched and no lane would claim it, so it
    fails here instead of keeping its player waiting forever.
    """
    matches_collection.update_many({"status": "pending", "region": None}, {"$set": {"region": "NA1"}})
    unknown = matches_collection.update_many(
        {"status": "pending", "region": {"$nin": sorted(PLATFORMS)}},
        {"$set": {"status": "failed", "error": "Unknown region", "retried": True}},
    )
    if unknown.modified_count:
        logger.warning("Failed %d queued matches with an unknown region", unknown.modified_count)


def drop_replaced_queue_indexes():
    """
    Drop older queue indexes once the current one (built by user_producer.py)
    exists. Dropping an index kills any query reading it, and a killed claim
    ends the run, so it's done here: only one consumer runs at a time
    (match_consumer.yaml) and its lanes haven't started yet.
    """
    existing = matches_collection.index_information()
    if QUEUE_INDEX not in existing:
        return
    for name in REPLACED_QUEUE_INDEXES:
        if name in existing:
            matches_collection.drop_index(name)
            logger.info("Dropped the replaced queue index %s", name)


def release_stale_matches():
    """
    Matches stuck in "processing" (the run that claimed them was killed or
    crashed) go back to "pending". Matches claimed before processing_started_at
    existed have no timestamp, so they count as stale too.
    """
    cutoff = datetime.fromtimestamp(time.time() - STALE_PROCESSING_SECONDS, tz=timezone.utc)
    reset = matches_collection.update_many(
        {
            "status": "processing",
            "$or": [
                {"processing_started_at": {"$lt": cutoff}},
                {"processing_started_at": {"$exists": False}},
            ],
        },
        {"$set": {"status": "pending"}, "$unset": {"processing_started_at": ""}},
    )
    if reset.modified_count:
        logger.warning("Reset %d stale 'processing' matches back to 'pending'", reset.modified_count)


class Consumer:
    """
    Processes one match-v5 routing region's pending matches (Riot rate-limits
    each region separately, so main() runs one Consumer per region in parallel).
    """

    def __init__(self, riot_api_key: str, routing: str):
        self.routing = routing
        self.rs = RiotSession(riot_api_key, rps=REQUESTS_PER_SECOND)
        self.num_processed = 0
        self.claimed = None         # the match being processed right now

    def release_claim(self):
        """Hand an unfinished match back to the queue, keeping its place in line."""
        match_doc = self.claimed
        if not match_doc:
            return
        try:
            # Only while still "processing": a match that did finish stays finished.
            released = matches_collection.update_one(
                {"_id": match_doc["_id"], "status": "processing"},
                {"$set": {"status": "pending"}, "$unset": {"processing_started_at": ""}},
            )
            if released.modified_count:
                logger.warning("Returned unfinished match %s to the queue", match_doc.get("matchId"))
        except Exception:
            logger.exception("Couldn't release match %s; it will be reset once stale", match_doc.get("matchId"))

    def process_next_match(self) -> Optional[dict]:
        """
        Claim the next pending match in queue order (match_doc.QUEUE_SORT):
        first-time players, then re-scans, then older games saved for later,
        each first come first served. A player's matches share one queue time,
        so they're processed together - one player is finished before the next
        one starts.

        find_one_and_update makes the claim atomic, so two overlapping runs
        can never pick up the same match, including runs for different
        routing regions.
        """
        return matches_collection.find_one_and_update(
            claim_filter(self.routing),
            {"$set": {"status": "processing", "processing_started_at": datetime.now(timezone.utc)}},
            sort=QUEUE_SORT,
            return_document=ReturnDocument.AFTER,
        )

    def recover_stuck_work(self):
        """
        Repair state left behind by earlier runs, so no player waits forever:

        1. Stale "processing" matches go back to "pending" (release_stale_matches).
        2. Players still marked "pending" with nothing left in the queue - e.g.
           a re-scan that found no new matches - get finalized. Previously
           only processing one of that player's matches could finalize them.
        3. Matches that failed with a real error get one retry.
        4. Queued matches no lane could claim are fixed or failed
           (settle_unclaimable_matches), and replaced queue indexes are dropped.
        5. Players stuck in "counting" for an hour (the producer run died
           while queuing their matches), or in "starting" for a day (no run
           ever reached them), become "failed", so the waiting page stops
           spinning and searching again retries them.
        """
        release_stale_matches()

        # Matches that failed with an error (a Riot outage, a long rate-limit
        # burst) get one more try; nothing else would ever fetch them again.
        # A blank error was Riot's empty-match bug, which retrying can't fix.
        retried = 0
        for doc in matches_collection.find({"status": "failed", "error": {"$nin": ["", None]}, "retried": {"$ne": True}},
                                           {"_id": 1, "puuid": 1, "priority": 1}):
            if matches_collection.update_one({"_id": doc["_id"], "status": "failed"},
                                             {"$set": {"status": "pending", "retried": True}}).modified_count:
                # It was counted as handled when it failed; it'll be counted again when it's done.
                self._count_handled(doc, -1)
                retried += 1
        if retried:
            logger.warning("Retrying %d failed matches once", retried)

        # Matches queued before priorities existed: treat them as first-time
        # work, and give any without a queue time one now, so they join the
        # back of the line instead of sorting ahead of everyone (MongoDB sorts
        # missing values first).
        queued = {"status": {"$in": ["pending", "processing"]}}
        matches_collection.update_many({**queued, "priority": {"$exists": False}},
                                       {"$set": {"priority": PRIORITY_NEW_PLAYER}})
        matches_collection.update_many({**queued, "created_at": {"$exists": False}},
                                       {"$set": {"created_at": datetime.now(timezone.utc)}})

        # Before the players below are checked, so one left with only unfetchable matches finishes.
        settle_unclaimable_matches()
        drop_replaced_queue_indexes()

        for player in player_collection.find({"status": "pending"}, {"puuid": 1, "_id": 0}):
            self._finalize_player_if_done(player["puuid"])
        for player in player_collection.find({"savedForLater": True}, {"puuid": 1, "_id": 0}):
            self._drop_note_if_caught_up(player["puuid"])

        now = time.time()
        counting_cutoff = datetime.fromtimestamp(now - STALE_STARTING_SECONDS, tz=timezone.utc)
        queued_cutoff = datetime.fromtimestamp(now - STALE_QUEUED_SECONDS, tz=timezone.utc)
        stuck = player_collection.update_many(
            {
                "$or": [
                    # "counting": the producer's run died while listing their matches.
                    {"status": "counting", "updated_at": {"$lt": counting_cutoff}},
                    {"status": "starting", "updated_at": {"$lt": queued_cutoff}},
                    # Sign-ups from before the API stamped updated_at: use the insert time.
                    {"status": {"$in": ["starting", "counting"]}, "updated_at": {"$exists": False},
                     "_id": {"$lt": ObjectId.from_datetime(queued_cutoff)}},
                ],
            },
            {"$set": {"status": "failed", "error": "Processing never finished starting", "updated_at": datetime.now(timezone.utc)}},
        )
        if stuck.modified_count:
            logger.warning("Marked %d players stuck in 'starting'/'counting' as failed", stuck.modified_count)

    def _finalize_player_if_done(self, puuid: str):
        """
        Check whether any matches the player is waiting on are still
        pending/processing; if none remain, finalize their profile status.
        Older games saved for later (PRIORITY_BACKFILL) aren't waited on.
        """
        waited_on = {"puuid": puuid, "priority": {"$ne": PRIORITY_BACKFILL}}
        remaining = matches_collection.count_documents({**waited_on, "status": {"$in": ["pending", "processing"]}})
        if remaining > 0:
            return

        failed = matches_collection.count_documents({**waited_on, "status": "failed"})
        new_status = "done_with_errors" if failed > 0 else "done"

        result = player_collection.update_one(
            # Not while the producer is still listing their matches, and not
            # again for each saved match of a player who already finished.
            {"puuid": puuid, "status": {"$nin": ["starting", "counting", new_status]}},
            {"$set": {"status": new_status, "finished_at": datetime.now(timezone.utc)}},
        )
        if result.modified_count:
            logger.info("Player %s finished processing (status=%s, failed_matches=%d)", puuid, new_status, failed)
            send_ready_emails(db, puuid)

    def _drop_note_if_caught_up(self, puuid: str):
        """Once a player's saved matches are all handled, stop saying older games are missing."""
        saved = matches_collection.count_documents(
            {"puuid": puuid, "priority": PRIORITY_BACKFILL, "status": {"$in": ["pending", "processing"]}}
        )
        if not saved:
            player_collection.update_one({"puuid": puuid, "savedForLater": True},
                                         {"$unset": {"matchCap": "", "savedForLater": ""}})

    def _count_handled(self, match_doc: dict, step: int = 1):
        """
        Move a player's progress by one match. A saved match isn't part of
        totalMatches until it's handled, so it moves both.
        """
        inc = {"processedMatches": step}
        if match_doc.get("priority") == PRIORITY_BACKFILL:
            inc["totalMatches"] = step
        player_collection.update_one({"puuid": match_doc["puuid"]}, {"$inc": inc})

    def process_match(self, match_doc: dict):
        match_id = match_doc["matchId"]
        puuid = match_doc["puuid"]
        region = match_doc.get("region", "NA1")
        try:
            if region.upper() not in PLATFORMS:
                raise ValueError(f"Unknown region {region!r}")   # never put it in a host name with the key
            R = get_routing_region(region)
            match_data = self.rs.safe_request("GET", f"https://{R}.api.riotgames.com/lol/match/v5/matches/{match_id}")
            if not any(p.get("puuid") == puuid for p in ((match_data or {}).get("info") or {}).get("participants", [])):
                # Riot sometimes serves a match with no game data (queue 0, 0s, no
                # participants): nothing to store, and retrying won't change it.
                logger.warning("Match %s has no data for player %s; skipping it", match_id, puuid)
                matches_collection.update_one(
                    {"_id": match_doc["_id"]},
                    {"$set": {"status": "skipped"}, "$unset": {"processing_started_at": ""}},
                )
                self._count_handled(match_doc)
                return
            timeline_data = {}
            timeline_skipped = False
            if needs_timeline(match_data) and match_doc.get("timeline", True):   # queued before the cap: fetch it
                if SKIP_TIMELINES:
                    timeline_skipped = True
                else:
                    timeline_data = self.rs.safe_request("GET", f"https://{R}.api.riotgames.com/lol/match/v5/matches/{match_id}/timeline")

            # Same document shape as the hourly scraper writes (match_doc.py);
            # drops the queue-only fields now that the match is done.
            # "status != done" makes this the one write that finishes the match:
            # if another run already finished it, nothing matches and its
            # positions must not be added to the player's grid a second time.
            fields = build_match_fields(match_data, timeline_data, puuid)
            update = build_match_update(fields)
            if timeline_skipped:
                update["$set"]["timelineSkipped"] = True
            result = matches_collection.update_one(
                {"_id": match_doc["_id"], "status": {"$ne": "done"}},
                update,
            )
            if result.matched_count == 1:
                add_to_player_grid(player_locations_collection, puuid, fields["locations"])

            self._count_handled(match_doc)
            logger.info("Processed match %s for player %s", match_id, puuid)

        except Exception as e:
            logger.exception("Failed to process match %s: %s", match_id, e)
            # Not a match that was already stored: a retry would add its kills and deaths to the grid twice.
            matches_collection.update_one(
                {"_id": match_doc["_id"], "status": {"$ne": "done"}},
                {"$set": {"status": "failed", "error": str(e)}, "$unset": {"processing_started_at": ""}},
            )
            # Still count as "handled" for progress purposes, even though it failed.
            self._count_handled(match_doc)

        finally:
            # Whether this match succeeded or failed, check if the player's
            # queue is now empty and finalize their status if so.
            self._finalize_player_if_done(puuid)
            if match_doc.get("priority") == PRIORITY_BACKFILL:
                self._drop_note_if_caught_up(puuid)

    def record_run(self, started_at: datetime, num_processed: int, busy_seconds: float):
        """
        Store this run's throughput. The API divides recent throughput into
        the queue to estimate a waiting player's wait. busy_seconds counts
        only time spent processing (not polling an empty queue), so quiet
        periods don't make estimates look slower than they are.
        """
        try:
            runs_collection.create_index("finished_at", expireAfterSeconds=2 * 24 * 3600)  # keep 2 days
            runs_collection.insert_one({
                "year": WRAP_YEAR,
                "started_at": started_at,
                "finished_at": datetime.now(timezone.utc),
                "processed": num_processed,
                "busy_seconds": round(busy_seconds, 1),
                "routing": self.routing,
            })
        except Exception:
            logger.exception("Failed to record consumer run stats")

    def run(self, housekeeper: bool = False):
        """Work this region's queue. One lane is the housekeeper for the shared chores."""
        num_processed = 0
        busy_seconds = 0.0
        run_started_at = datetime.now(timezone.utc)
        start_time = time.time()

        last_leaderboard_refresh = 0.0
        last_stale_check = start_time       # main() has just done one
        try:
            while True:
                if housekeeper and time.time() - last_stale_check >= STALE_CHECK_SECONDS:
                    last_stale_check = time.time()
                    try:
                        release_stale_matches()
                    except Exception:
                        logger.exception("Stale match check failed; continuing")

                if housekeeper and time.time() - last_leaderboard_refresh >= LEADERBOARD_REFRESH_SECONDS:
                    last_leaderboard_refresh = time.time()
                    try:
                        refresh_leaderboards(db, WRAP_YEAR)
                    except Exception:
                        logger.exception("Leaderboard refresh failed; continuing")   # never stop the queue for it

                elapsed = time.time() - start_time
                if elapsed >= MAX_RUN_SECONDS or stop.is_set():
                    logger.info("Stopping after %.1fs.", elapsed)
                    break

                match_doc = self.claimed = self.process_next_match()
                if not match_doc:
                    # No work right now — sleep and keep polling until timeout
                    remaining = MAX_RUN_SECONDS - (time.time() - start_time)
                    logger.debug("No pending matches. Sleeping %ss (remaining time: %.1fs)", POLL_INTERVAL, remaining)
                    sleep_for = min(POLL_INTERVAL, max(0.0, remaining))
                    if sleep_for <= 0:
                        logger.info("No remaining time to wait. Exiting.")
                        break
                    stop.wait(sleep_for)
                    continue

                t0 = time.time()
                self.process_match(match_doc)
                self.claimed = None
                busy_seconds += time.time() - t0
                num_processed += 1
                self.num_processed = num_processed

        except Exception:
            logger.exception("Unhandled exception in consumer.run()")
            # End the whole job so the next run restarts every region, instead of
            # the other threads keeping it alive for hours with this region idle.
            stop.set()
        finally:
            self.release_claim()            # set only if processing it blew up
            self.record_run(run_started_at, num_processed, busy_seconds)
            logger.info("Consumer finished. Matches processed: %d", num_processed)


def request_stop(signum, frame):
    cancelled.set()
    stop.set()


def sweep_ready_emails(done: threading.Event):
    """
    Retry unsent "your Wrapped is ready" emails all through a run, not only at
    its start. A thread of its own, so a slow email service holds up no region.
    """
    while not done.wait(EMAIL_SWEEP_SECONDS):
        send_ready_emails(db)


def main():
    # SIGINT, then SIGTERM, is how GitHub cancels a run (match_consumer.yaml
    # uses exec so they reach this process).
    for signum in (signal.SIGINT, signal.SIGTERM):
        signal.signal(signum, request_stop)

    consumers = [Consumer(RIOT_API_KEY, routing) for routing in MATCH_ROUTING]
    logger.info("Consumer started for %s; will run for up to %s seconds", ", ".join(MATCH_ROUTING), MAX_RUN_SECONDS)

    # Shared housekeeping runs once, before the regions start.
    try:
        consumers[0].recover_stuck_work()
    except Exception:
        # Housekeeping must never stop the queue from being processed.
        logger.exception("recover_stuck_work failed; continuing")

    # Players finished elsewhere (e.g. by the producer, when they had no new
    # matches) and emails still unsent from earlier runs.
    send_ready_emails(db)

    # Daemon threads: a cancelled run must be able to exit while a lane is still
    # waiting out a long rate limit.
    threads = [threading.Thread(target=c.run, kwargs={"housekeeper": i == 0}, name=c.routing, daemon=True)
               for i, c in enumerate(consumers)]
    lanes_done = threading.Event()
    sweeper = threading.Thread(target=sweep_ready_emails, args=(lanes_done,), name="emails", daemon=True)
    sweeper.start()
    for t in threads:
        t.start()
    for t in threads:
        while t.is_alive() and not cancelled.is_set():
            t.join(0.5)
    lanes_done.set()

    if cancelled.is_set():
        logger.info("Told to stop. Winding down every region.")
        deadline = time.time() + SHUTDOWN_GRACE_SECONDS
        for t in threads:
            t.join(max(0.0, deadline - time.time()))
        for c, t in zip(consumers, threads):
            if t.is_alive():
                c.release_claim()
    else:
        sweeper.join(EMAIL_FINISH_SECONDS)      # don't exit between sending an email and forgetting the address

    num_processed = sum(c.num_processed for c in consumers)
    github_output = os.environ.get("GITHUB_OUTPUT")
    if github_output:
        try:
            with open(github_output, "a", encoding="utf-8") as fh:
                fh.write(f"num_matches={num_processed}\n")
        except Exception as e:
            logger.exception("Failed to write GITHUB_OUTPUT: %s", e)
    else:
        logger.info("GITHUB_OUTPUT not present; writing local-github-output.txt")
        try:
            with open("local-github-output.txt", "w", encoding="utf-8") as fh:
                fh.write(f"num_matches={num_processed}\n")
        except Exception as e:
            logger.exception("Failed to write local output file: %s", e)
    logger.info("All regions finished. Total matches processed: %d", num_processed)


if __name__ == "__main__":
    main()
