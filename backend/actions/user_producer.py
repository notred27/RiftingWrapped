
import json
import os
import re
import sys
import time
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional
from urllib.parse import quote
 
import requests
from dotenv import load_dotenv
from match_doc import (
    PRIORITY_NEW_PLAYER, PRIORITY_RESCAN, PRIORITY_BACKFILL, TIMELINE_GAMES, QUEUE_INDEX, QUEUE_INDEX_KEYS,
)
from riot import RiotSession, get_routing_region, PLATFORMS, MATCH_ROUTING
from pymongo import MongoClient, ASCENDING, UpdateOne
from pymongo.errors import BulkWriteError
 
load_dotenv(Path(__file__).resolve().parent / ".env")
 
RIOT_API_KEY = os.getenv("RIOT_API_KEY")
MONGO_URI = os.getenv("MONGO_URI")


# All "which year are we wrapping" logic flows from this single value, so the
# DB name and the match-date cutoffs can never drift apart like they did before.
WRAP_YEAR = int(os.getenv("WRAP_YEAR", "2026"))
DB_NAME = os.getenv("DB_NAME", "rifting-wrapped")
 
START_DATE = int(datetime(WRAP_YEAR, 1, 1, tzinfo=timezone.utc).timestamp())
END_DATE = int(datetime(WRAP_YEAR + 1, 1, 1, tzinfo=timezone.utc).timestamp())
 
MATCH_PAGE_SIZE = 100
# A first-time player is queued only their newest games: sign-ups outrun the
# Riot key's rate limit, and a full year is several hundred matches each. Set
# the MATCH_CAP repository variable to 0 to queue the whole year again.
MATCH_CAP = int(os.getenv("MATCH_CAP") or 100)
REQUESTS_PER_SECOND = float(os.getenv("REQUESTS_PER_SECOND", "10.0"))
BULK_OP_SIZE = 200
PUUID_RE = re.compile(r"[A-Za-z0-9_-]{40,100}")   # Riot puuids are 78 URL-safe characters

# One producer run at a time per group (player_init.yaml) works through every
# sign-up waiting in it. The groups follow account-v1's routing, which has no
# "sea": those platforms share asia's limit there.
SIGNUP_GROUPS = {
    "americas": MATCH_ROUTING["americas"],
    "europe": MATCH_ROUTING["europe"],
    "asia": MATCH_ROUTING["asia"] | MATCH_ROUTING["sea"],
}
# Stop taking new sign-ups after this long, inside the job's timeout; the next
# run (a dispatch or the schedule) carries on with whoever is left.
DRAIN_SECONDS = int(os.getenv("DRAIN_SECONDS", str(5 * 60 * 60)))
 
# logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("producer")
 
if not RIOT_API_KEY:
    logger.error("RIOT_API_KEY is not set. Check your .env file.")
    sys.exit(1)
 
if not MONGO_URI:
    logger.error("MONGO_URI is not set. Check your .env file.")
    sys.exit(1)
 
# DB collections
# Listing a player's matches takes only a few calls, while the consumer needs
# one or two per match, so most of the limit goes to the consumer.
PRODUCER_RATE_SHARE = float(os.getenv("PRODUCER_RATE_SHARE") or 0.1)

client = MongoClient(MONGO_URI)
db = client[DB_NAME]
yy = WRAP_YEAR % 100
matches_collection = db[f"matches-{yy:02d}"]
player_collection = db["tracked-players"]
 
 
class Producer:
    def __init__(self, riot_api_key: str):
        # Only one producer runs per sign-up group (player_init.yaml). With the
        # consumer's share (match_consumer.yaml) this must leave about 10% of
        # that region's limit for the sign-up API.
        self.rs = RiotSession(riot_api_key, rps=REQUESTS_PER_SECOND, share=PRODUCER_RATE_SHARE)
        self._ensure_indexes()
 
    def _ensure_indexes(self):
        # create unique compound index for matches (idempotent)
        try:
            matches_collection.create_index(
                [("puuid", ASCENDING), ("matchId", ASCENDING)],
                unique=True, name="unique_puuid_matchId",
            )
            # The leaderboards' date range: the weekly board reads one week of matches.
            matches_collection.create_index([("matchInfo.gameCreated", ASCENDING)], name="game_created")
            # Serves the consumer's "next match" query and the API's queue
            # position. Region comes before the sort fields, so a claim reads only
            # the oldest match of each platform it wants, however long the queue.
            # Partial: only queued matches, not the hundreds of thousands done.
            # Older versions are dropped by the consumer, never here: that could
            # kill a claim it has in progress.
            matches_collection.create_index(
                QUEUE_INDEX_KEYS, name=QUEUE_INDEX,
                partialFilterExpression={"status": {"$in": ["pending", "processing"]}},
            )
            logger.info("Ensured necessary indexes.")
        except Exception as e:
            logger.exception("Index creation issue: %s", e)
 
    # ----- Riot / Summoner utilities -----
    def get_user_puuid(self, display_name: str, tag: str, region: str) -> str:
        R = get_routing_region(region, api_endpoint=True)
        # quote(): a name/tag is user input in a URL path segment.
        url = (
            f"https://{R}.api.riotgames.com"
            f"/riot/account/v1/accounts/by-riot-id/{quote(display_name, safe='')}/{quote(tag, safe='')}"
        )
        data = self.rs.safe_request("GET", url)
        if not data or "puuid" not in data:
            raise RuntimeError("Couldn't fetch puuid for user")
        return data["puuid"]
 
    def fetch_summoner_by_puuid(self, puuid: str, region: str) -> dict:
        url = f"https://{region}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/{puuid}"
        data = self.rs.safe_request("GET", url)
        if not data:
            raise RuntimeError(f"No summoner data returned for puuid {puuid}")
        return data
 
    # ----- Match list retrieval -----
    def get_match_ids(self, puuid: str, region: str, start: int = 0, count: int = MATCH_PAGE_SIZE) -> List[str]:
        R = get_routing_region(region)
        url = f"https://{R}.api.riotgames.com/lol/match/v5/matches/by-puuid/{puuid}/ids"
        params = {
            "start": start,
            "count": count,
            "startTime": START_DATE,
            "endTime": END_DATE,
        }
        data = self.rs.safe_request("GET", url, params=params)
        return data or []
 
    # ----- Producer operations -----
    def register_player(self, display_name: str, tag: str, region: str, puuid: Optional[str] = None) -> str:
        """
        Register player in the DB (upsert) and return puuid. The API passes the
        puuid it already looked up and saves level and icon from its own
        summoner check, so then neither Riot call is repeated here.
        """
        profile = {}
        known = player_collection.find_one({"puuid": puuid}, {"level": 1, "icon": 1}) if puuid else None
        if not puuid:
            puuid = self.get_user_puuid(display_name, tag, region)
        if not (known and known.get("level") and known.get("icon")):
            # fetch summoner details (platform region for this endpoint is the platform short code, not routing)
            summoner_data = self.fetch_summoner_by_puuid(puuid, region.upper())
            profile_icon_id = summoner_data.get("profileIconId")

            # fetch latest ddragon version safely (failure here shouldn't break registration)
            version = None
            try:
                version = requests.get("https://ddragon.leagueoflegends.com/api/versions.json", timeout=10).json()[0]
            except Exception:
                logger.warning("Couldn't fetch ddragon version; icon link may be stale.")
            profile = {
                "level": summoner_data.get("summonerLevel"),
                "icon": f"https://ddragon.leagueoflegends.com/cdn/{version}/img/profileicon/{profile_icon_id}.png" if version else None,
            }

        player_update = {
            "$set": {
                "displayName": display_name,
                "tag": tag,
                "puuid": puuid,
                **profile,
                "status": "counting",
                "region": region,
                # Reset on every registration (not just first insert) so a
                # re-run can't leave progress tracking pointing at stale counts.
                "processedMatches": 0,
                "totalMatches": 0,
                "updated_at": datetime.now(timezone.utc),
            },
            "$setOnInsert": {
                "created_at": datetime.now(timezone.utc),
            },
        }
        player_collection.update_one({"puuid": puuid}, player_update, upsert=True)
        logger.info("Registered/updated player %s", puuid)
        return puuid
 
    def create_pending_matches(self, puuid: str, region: str) -> int:
        """
        Walk match list pages and bulk upsert match documents in 'pending' state.
        A first-time player gets only their newest MATCH_CAP games; their record
        then says so (matchCap), so the site can too.
        Returns total matches inserted (or seen).
        """
        offset = 0
        total_seen = 0
        left_out_older = False
        bulk_ops = []
        # One timestamp for every match this scan queues: it's this player's
        # place in line, so all their matches are processed together.
        now_dt = datetime.now(timezone.utc)
        # Players who already have processed matches can view their Wrapped
        # while a re-scan runs, so their work waits behind first-time players.
        has_stats = matches_collection.find_one(
            {"puuid": puuid, "stats": {"$exists": True}}, {"_id": 1}
        ) is not None
        priority = PRIORITY_RESCAN if has_stats else PRIORITY_NEW_PLAYER
        # Re-scans aren't capped: they wait behind every first-time player anyway.
        cap = MATCH_CAP if priority == PRIORITY_NEW_PLAYER and MATCH_CAP > 0 else None

        while True:
            if cap and total_seen >= cap:
                # One more ID tells whether any older games are being left out.
                left_out_older = bool(self.get_match_ids(puuid, region, start=offset, count=1))
                break
            count = min(MATCH_PAGE_SIZE, cap - total_seen) if cap else MATCH_PAGE_SIZE
            ids = self.get_match_ids(puuid, region, start=offset, count=count)
            if not ids:
                break
 
            for match_id in ids:
                doc = {
                    "matchId": match_id,
                    "puuid": puuid,
                    "region": region,
                    "status": "pending",
                    "created_at": now_dt,
                    "priority": priority,
                    "timeline": total_seen < TIMELINE_GAMES,   # Riot lists newest first
                }
                op = UpdateOne(
                    {"matchId": match_id, "puuid": puuid},
                    {"$setOnInsert": doc},
                    upsert=True,
                )
                bulk_ops.append(op)
                total_seen += 1
 
            # Execute bulk write in batches to avoid giant operations
            if len(bulk_ops) >= BULK_OP_SIZE:
                self._commit_bulk(bulk_ops)
                bulk_ops = []
 
            offset += count
 
        # commit any remaining
        if bulk_ops:
            self._commit_bulk(bulk_ops)
 
        # Now update player's totalMatches and status. This doc is guaranteed
        # to already exist (register_player runs first), so no upsert/setOnInsert needed.
        #
        # Count what is actually left to do rather than assuming everything is
        # pending: a player with no games this year, or a re-scan where every
        # match is already stored, has nothing for the consumer to process -
        # and only processing one of a player's matches would ever have moved
        # them out of "pending", so they sat on the waiting page forever.
        queued = {"puuid": puuid, "status": {"$in": ["pending", "processing"]}}
        remaining = matches_collection.count_documents({**queued, "priority": {"$ne": PRIORITY_BACKFILL}})
        # Older games saved for later: not waited on, and left out of the total until handled.
        saved = matches_collection.count_documents({**queued, "priority": PRIORITY_BACKFILL})
        handled = matches_collection.count_documents(
            {"puuid": puuid, "status": {"$in": ["done", "failed", "skipped"]}}
        )
        player_update = {
            "totalMatches": total_seen - saved,
            # Matches stored by earlier runs or the hourly scraper are already
            # done; count them so progress reads e.g. "290 / 300", not "0 / 300".
            "processedMatches": handled,
            "updated_at": datetime.now(timezone.utc),
        }
        if remaining == 0:
            failed = matches_collection.count_documents({"puuid": puuid, "status": "failed"})
            player_update["status"] = "done_with_errors" if failed else "done"
            player_update["finished_at"] = datetime.now(timezone.utc)
        else:
            player_update["status"] = "pending"

        update = {"$set": player_update}
        if left_out_older:
            player_update["matchCap"] = cap
        elif not saved:                     # with matches still saved, the note stays until they're done
            update["$unset"] = {"matchCap": "", "savedForLater": ""}
        player_collection.update_one({"puuid": puuid}, update)

        logger.info("Queued %d matches for puuid %s (%d still to process, status=%s)",
                    total_seen, puuid, remaining, player_update["status"])
        return total_seen
 
    def _commit_bulk(self, ops: List[UpdateOne]):
        if not ops:
            return
        try:
            res = matches_collection.bulk_write(ops, ordered=False)
            logger.info("Bulk write: inserted=%s, modified=%s", getattr(res, "inserted_count", None), getattr(res, "modified_count", None))
        except BulkWriteError as bwe:
            # Duplicates are a concurrent scan that got there first. Anything else
            # (e.g. the database is full) must fail the player, not mark them done with no games.
            if any(e.get("code") != 11000 for e in bwe.details.get("writeErrors", [])) or bwe.details.get("writeConcernErrors"):
                raise
            logger.warning("Bulk write: %d match(es) already queued", len(bwe.details.get("writeErrors", [])))
        except Exception:
            logger.exception("Unexpected error during bulk write.")
            raise
 
    def mark_player_failed(self, puuid: Optional[str], err_msg: str):
        try:
            if puuid:
                player_collection.update_one(
                    {"puuid": puuid},
                    {"$set": {"status": "failed", "error": err_msg, "updated_at": datetime.now(timezone.utc)}},
                )
            else:
                logger.error("Cannot mark player failed: puuid is None. Error: %s", err_msg)
        except Exception:
            logger.exception("Failed to mark player failed in DB.")
 
def claim_next_signup(platforms) -> Optional[dict]:
    """Move the longest-waiting sign-up in these platforms to "counting" and return it.

    Atomic, so two runs can never take the same player.
    """
    return player_collection.find_one_and_update(
        {"status": "starting", "region": {"$in": sorted(platforms)}},
        {"$set": {"status": "counting", "updated_at": datetime.now(timezone.utc)}},
        sort=[("updated_at", ASCENDING)],
        projection={"_id": 0, "puuid": 1, "displayName": 1, "tag": 1, "region": 1},
    )


def drain(group: str, producer: "Producer", clock=time.monotonic) -> int:
    """Queue the matches of every sign-up waiting in `group`, oldest first.

    One player's failure is recorded on that player and the run moves on.
    Returns how many players were queued.
    """
    platforms = SIGNUP_GROUPS[group]
    started = clock()
    queued = failed = 0
    while clock() - started < DRAIN_SECONDS:
        player = claim_next_signup(platforms)
        if not player:
            break
        puuid, region = player["puuid"], player["region"]
        try:
            producer.register_player(player.get("displayName") or "", player.get("tag") or "", region, puuid)
            producer.create_pending_matches(puuid, region)
            queued += 1
        except Exception as e:
            # No Riot ID here: the repository, and so this log, is public.
            logger.exception("Couldn't queue a sign-up on %s", region)
            producer.mark_player_failed(puuid, str(e))
            failed += 1
    logger.info("Sign-ups in %s: %d queued, %d failed", group, queued, failed)
    return queued


def event_inputs() -> List[str]:
    """The sign-up a workflow run was started with, as command-line arguments."""
    with open(os.environ["GITHUB_EVENT_PATH"], encoding="utf-8") as fh:
        inputs = json.load(fh)["inputs"]
    return [inputs.get(key) or "" for key in ("displayName", "tag", "region", "puuid")]


def main():
    args = sys.argv[1:]
    if len(args) == 2 and args[0] == "--drain":
        if args[1] not in SIGNUP_GROUPS:
            logger.error("Unknown group %r", args[1])
            sys.exit(2)
        drain(args[1], Producer(RIOT_API_KEY))
        return
    if args == ["--from-event"]:
        args = event_inputs()
    if len(args) < 3:
        logger.error("Usage: python user_producer.py --drain <americas|europe|asia>  or  <displayName> <tag> <region> [puuid]")
        sys.exit(2)
 
    # Uppercase like the API does: the consumer's per-region threads match platform codes exactly.
    username, tag, region = args[0], args[1], args[2].strip().upper()
    if region not in PLATFORMS:
        logger.error("Unknown region %r", region)
        sys.exit(2)
    # Optional 4th argument: the puuid the API already looked up. It goes into Riot URLs.
    known_puuid = args[3].strip() if len(args) > 3 else ""
    if known_puuid and not PUUID_RE.fullmatch(known_puuid):
        logger.error("Malformed puuid %r", known_puuid)
        sys.exit(2)
 
    p = Producer(RIOT_API_KEY)
    puuid = None
    try:
        puuid = p.register_player(username, tag, region, known_puuid or None)
        p.create_pending_matches(puuid, region)
    except Exception as e:
        logger.exception("Error adding user: %s", e)
        try:
            p.mark_player_failed(puuid, str(e))
        except Exception:
            logger.exception("Failed to mark failed player.")
        sys.exit(1)
 
 
if __name__ == "__main__":
    main()
 
