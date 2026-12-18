"""Run: python backend/actions/test_consumer.py (or pytest). Needs no database."""
import os
import signal
import threading
from unittest import mock

os.environ.setdefault("RIOT_API_KEY", "test")
os.environ.setdefault("MONGO_URI", "mongodb://localhost:1")   # MongoClient connects lazily; never used

import match_consumer


def claimed_filter(routing):
    coll = mock.Mock()
    with mock.patch.object(match_consumer, "matches_collection", coll):
        match_consumer.Consumer("key", routing).process_next_match()
    return coll.find_one_and_update.call_args.args[0]


def test_each_region_claims_a_list_of_its_own_platforms():
    # A list, not "all but the others": the queue index can't skip ahead for that.
    for routing, platforms in match_consumer.MATCH_ROUTING.items():
        assert claimed_filter(routing) == {"status": "pending", "region": {"$in": sorted(platforms)}}


def test_every_platform_has_exactly_one_runner():
    for platforms in match_consumer.MATCH_ROUTING.values():
        for p in platforms:
            owners = [r for r in match_consumer.MATCH_ROUTING if p in claimed_filter(r)["region"]["$in"]]
            assert len(owners) == 1, (p, owners)


def test_queued_matches_no_lane_could_claim_are_fixed_or_failed():
    matches = mock.Mock()
    matches.update_many.return_value = mock.Mock(modified_count=0)
    with mock.patch.object(match_consumer, "matches_collection", matches):
        match_consumer.settle_unclaimable_matches()
    (missing, named), (unknown, failed) = [c.args for c in matches.update_many.call_args_list]
    assert missing == {"status": "pending", "region": None} and named == {"$set": {"region": "NA1"}}
    claimable = {p for r in match_consumer.MATCH_ROUTING for p in claimed_filter(r)["region"]["$in"]}
    assert unknown["status"] == "pending" and set(unknown["region"]["$nin"]) == claimable
    assert failed["$set"]["status"] == "failed" and failed["$set"]["retried"] is True


def drop_queue_indexes(existing):
    matches = mock.Mock()
    matches.index_information.return_value = {name: {} for name in existing}
    with mock.patch.object(match_consumer, "matches_collection", matches):
        match_consumer.drop_replaced_queue_indexes()
    return [c.args[0] for c in matches.drop_index.call_args_list]


def test_replaced_queue_indexes_are_dropped_only_once_the_new_one_exists():
    assert drop_queue_indexes(["_id_", "queue_claim"]) == []
    assert drop_queue_indexes(["_id_", "queue_claim", "queue_claim_region"]) == ["queue_claim"]
    assert drop_queue_indexes(["_id_", "queue_claim_region"]) == []


def test_unknown_region_fails_the_match_without_calling_riot():
    c = match_consumer.Consumer("key", "americas")
    matches, players = mock.Mock(), mock.Mock()
    matches.count_documents.return_value = 1                     # player still has work: no finalize
    with mock.patch.object(match_consumer, "matches_collection", matches), \
         mock.patch.object(match_consumer, "player_collection", players), \
         mock.patch.object(c.rs, "safe_request") as riot:
        c.process_match({"_id": 1, "matchId": "X_1", "puuid": "p", "region": "evil.com/#"})
    assert riot.call_count == 0
    assert matches.update_one.call_args.args[1]["$set"]["status"] == "failed"


def test_empty_match_from_riot_is_skipped_not_failed():
    c = match_consumer.Consumer("key", "americas")
    matches, players = mock.Mock(), mock.Mock()
    matches.count_documents.side_effect = [0, 0]                 # queue empty, nothing failed: player finishes
    empty = {"info": {"queueId": 0, "gameDuration": 0, "participants": []}}
    with mock.patch.object(match_consumer, "matches_collection", matches), \
         mock.patch.object(match_consumer, "player_collection", players), \
         mock.patch.object(match_consumer, "send_ready_emails"), \
         mock.patch.object(c.rs, "safe_request", return_value=empty) as riot:
        c.process_match({"_id": 1, "matchId": "EUW1_1", "puuid": "p", "region": "EUW1"})
    assert riot.call_count == 1                                  # no timeline call
    assert matches.update_one.call_args.args[1]["$set"]["status"] == "skipped"
    assert players.update_one.call_args.args[1]["$set"]["status"] == "done"


def test_timeline_is_only_fetched_for_rift_games():
    def match(queue):
        return {"info": {"queueId": queue, "gameCreation": 1, "gameDuration": 1, "teams": [],
                         "participants": [{"puuid": "p", "participantId": 1, "teamId": 100}]}}
    for queue, timeline, calls in ((450, True, 1), (420, True, 2), (420, False, 1)):   # ARAM, ranked, ranked past the newest 20
        c = match_consumer.Consumer("key", "americas")
        matches = mock.Mock()
        matches.count_documents.return_value = 1
        matches.update_one.return_value = mock.Mock(matched_count=0)
        with mock.patch.object(match_consumer, "matches_collection", matches), \
             mock.patch.object(match_consumer, "player_collection", mock.Mock()), \
             mock.patch.object(c.rs, "safe_request", side_effect=[match(queue), {}]) as riot:
            c.process_match({"_id": 1, "matchId": "NA1_1", "puuid": "p", "region": "NA1", "timeline": timeline})
        assert riot.call_count == calls, (queue, timeline, riot.call_count)
        assert matches.update_one.call_args.args[1]["$set"]["status"] == "done"


def test_skip_timelines_leaves_out_the_timeline_and_marks_the_match():
    match = {"info": {"queueId": 420, "gameCreation": 1, "gameDuration": 1, "teams": [],
                      "participants": [{"puuid": "p", "participantId": 1, "teamId": 100}]}}
    c = match_consumer.Consumer("key", "americas")
    matches = mock.Mock()
    matches.count_documents.return_value = 1
    matches.update_one.return_value = mock.Mock(matched_count=0)
    with mock.patch.object(match_consumer, "SKIP_TIMELINES", True), \
         mock.patch.object(match_consumer, "matches_collection", matches), \
         mock.patch.object(match_consumer, "player_collection", mock.Mock()), \
         mock.patch.object(c.rs, "safe_request", return_value=match) as riot:
        c.process_match({"_id": 1, "matchId": "NA1_1", "puuid": "p", "region": "NA1", "timeline": True})
    assert riot.call_count == 1
    done = matches.update_one.call_args.args[1]["$set"]
    assert done["status"] == "done" and done["timelineSkipped"] is True


def handle_empty_match(priority, still_saved, finishes_player):
    """Process one match of a player who has nothing left to wait for. Returns (players, matches, send_ready_emails)."""
    c = match_consumer.Consumer("key", "americas")
    matches, players = mock.Mock(), mock.Mock()
    matches.count_documents.side_effect = lambda q: still_saved if q["priority"] == match_consumer.PRIORITY_BACKFILL else 0
    players.update_one.return_value = mock.Mock(modified_count=int(finishes_player))
    empty = {"info": {"queueId": 0, "gameDuration": 0, "participants": []}}
    with mock.patch.object(match_consumer, "matches_collection", matches), \
         mock.patch.object(match_consumer, "player_collection", players), \
         mock.patch.object(match_consumer, "send_ready_emails") as emails, \
         mock.patch.object(c.rs, "safe_request", return_value=empty):
        c.process_match({"_id": 1, "matchId": "NA1_1", "puuid": "p", "region": "NA1", "priority": priority})
    return players, matches, emails


def test_a_player_is_ready_without_waiting_for_saved_matches():
    players, matches, emails = handle_empty_match(priority=0, still_saved=250, finishes_player=True)
    for call in matches.count_documents.call_args_list:
        assert call.args[0]["priority"] == {"$ne": match_consumer.PRIORITY_BACKFILL}
    assert [c.args[1] for c in players.update_one.call_args_list][0] == {"$inc": {"processedMatches": 1}}
    assert players.update_one.call_args.args[1]["$set"]["status"] == "done"
    assert emails.call_count == 1


def test_a_saved_match_adds_to_the_total_and_does_not_finish_the_player_again():
    players, _, emails = handle_empty_match(priority=2, still_saved=5, finishes_player=False)
    updates = [c.args for c in players.update_one.call_args_list]
    assert updates[0][1] == {"$inc": {"processedMatches": 1, "totalMatches": 1}}
    assert "done" in updates[1][0]["status"]["$nin"]             # already done: finished_at stays put
    assert len(updates) == 2 and emails.call_count == 0          # more saved: the note stays


def test_the_last_saved_match_drops_the_older_games_note():
    players, _, _ = handle_empty_match(priority=2, still_saved=0, finishes_player=False)
    assert players.update_one.call_args.args == (
        {"puuid": "p", "savedForLater": True}, {"$unset": {"matchCap": "", "savedForLater": ""}})


def test_a_failing_region_stops_every_region():
    c = match_consumer.Consumer("key", "europe")
    with mock.patch.object(c, "process_next_match", side_effect=Exception("db blip")), \
         mock.patch.object(c, "record_run") as record:
        c.run()
    assert match_consumer.stop.is_set() and record.call_count == 1
    match_consumer.stop.clear()


def test_main_runs_one_thread_per_region_and_housekeeping_once():
    ran = []
    with mock.patch.object(match_consumer.Consumer, "run",
                           lambda self, housekeeper=False: ran.append((self.routing, housekeeper))), \
         mock.patch.object(match_consumer.Consumer, "recover_stuck_work") as recover, \
         mock.patch.object(match_consumer, "send_ready_emails") as emails, \
         mock.patch.dict(os.environ, {"GITHUB_OUTPUT": os.devnull}):
        match_consumer.main()
    assert sorted(r for r, _ in ran) == sorted(match_consumer.MATCH_ROUTING)
    assert [r for r, keeper in ran if keeper] == ["americas"]   # shared chores done by one thread only
    assert recover.call_count == 1 and emails.call_count == 1


def test_unsent_emails_are_retried_during_a_run_not_only_at_start():
    done, passes = threading.Event(), []

    def send(db, puuid=None):
        passes.append(puuid)
        if len(passes) == 2:
            done.set()

    with mock.patch.object(match_consumer, "EMAIL_SWEEP_SECONDS", 0.01),          mock.patch.object(match_consumer, "send_ready_emails", send):
        match_consumer.sweep_ready_emails(done)       # returns once the run is over
    assert passes == [None, None]                     # every waiting sign-up, again and again


def test_region_lanes_run_at_the_same_time_each_pacing_its_own_rate_limit():
    # Riot limits each routing region separately, so the lanes must overlap, and
    # one lane's pacing (its RiotSession) must not slow another down.
    all_running = threading.Barrier(len(match_consumer.MATCH_ROUTING), timeout=5)
    sessions, overlapped = [], []

    def run(self, housekeeper=False):
        sessions.append(self.rs)
        all_running.wait()          # raises BrokenBarrierError if lanes took turns
        overlapped.append(self.routing)

    with mock.patch.object(match_consumer.Consumer, "run", run), \
         mock.patch.object(match_consumer.Consumer, "recover_stuck_work"), \
         mock.patch.object(match_consumer, "send_ready_emails"), \
         mock.patch.dict(os.environ, {"GITHUB_OUTPUT": os.devnull}):
        match_consumer.main()
    assert sorted(overlapped) == sorted(match_consumer.MATCH_ROUTING)
    assert len({id(s) for s in sessions}) == len(match_consumer.MATCH_ROUTING)


def test_housekeeping_retries_real_failures_once_and_rescues_counting_players():
    matches, players = mock.Mock(), mock.Mock()
    matches.find.return_value = [{"_id": 7, "puuid": "p"}]
    matches.update_one.return_value = mock.Mock(modified_count=1)
    # A real count, not a Mock: the stale-"processing" reset logs it with %d,
    # and pytest's log capture raises on a Mock there (plain `python` doesn't).
    matches.update_many.return_value = mock.Mock(modified_count=0)
    players.update_many.return_value = mock.Mock(modified_count=0)
    players.find.return_value = []                               # no pending players to finalize
    matches.index_information.return_value = {}
    with mock.patch.object(match_consumer, "matches_collection", matches),          mock.patch.object(match_consumer, "player_collection", players):
        match_consumer.Consumer("key", "americas").recover_stuck_work()
    retry_filter = matches.find.call_args.args[0]
    assert retry_filter["status"] == "failed" and "" in retry_filter["error"]["$nin"]   # not Riot's blank empty matches
    assert retry_filter["retried"] == {"$ne": True}                                     # only once
    assert matches.update_one.call_args.args[1] == {"$set": {"status": "pending", "retried": True}}
    assert players.update_one.call_args.args[1] == {"$inc": {"processedMatches": -1}}
    stale = players.update_many.call_args.args[0]["$or"]
    assert stale[0]["status"] == "counting" and stale[1]["status"] == "starting"
    # Waiting for the producer is normal for hours; a dead "counting" run is not.
    assert stale[1]["updated_at"]["$lt"] < stale[0]["updated_at"]["$lt"]


def test_a_cancelled_run_hands_back_the_matches_it_cannot_finish():
    matches = mock.Mock()
    matches.update_one.return_value = mock.Mock(modified_count=1)
    all_claimed = threading.Barrier(len(match_consumer.MATCH_ROUTING), timeout=5)
    hold = threading.Event()                    # a lane stuck in a long rate-limit wait

    def run(self, housekeeper=False):
        self.claimed = {"_id": self.routing, "matchId": "X_1"}
        all_claimed.wait()
        if housekeeper:
            signal.raise_signal(signal.SIGTERM)
        hold.wait(5)

    previous = {s: signal.getsignal(s) for s in (signal.SIGINT, signal.SIGTERM)}
    try:
        with mock.patch.object(match_consumer, "matches_collection", matches), \
             mock.patch.object(match_consumer, "SHUTDOWN_GRACE_SECONDS", 0.1), \
             mock.patch.object(match_consumer.Consumer, "run", run), \
             mock.patch.object(match_consumer.Consumer, "recover_stuck_work"), \
             mock.patch.object(match_consumer, "send_ready_emails"), \
             mock.patch.dict(os.environ, {"GITHUB_OUTPUT": os.devnull}):
            match_consumer.main()
            assert match_consumer.stop.is_set()
            released = {c.args[0]["_id"] for c in matches.update_one.call_args_list}
            assert released == set(match_consumer.MATCH_ROUTING)
            for call in matches.update_one.call_args_list:
                assert call.args[0]["status"] == "processing"      # never reopens a finished match
                assert call.args[1] == {"$set": {"status": "pending"}, "$unset": {"processing_started_at": ""}}
    finally:
        hold.set()
        for signum, handler in previous.items():
            signal.signal(signum, handler)
        match_consumer.cancelled.clear()
        match_consumer.stop.clear()


def test_a_lane_that_blows_up_mid_match_hands_it_back():
    c = match_consumer.Consumer("key", "europe")
    matches = mock.Mock()
    matches.update_one.return_value = mock.Mock(modified_count=1)
    with mock.patch.object(match_consumer, "matches_collection", matches), \
         mock.patch.object(c, "process_next_match", return_value={"_id": 3, "matchId": "X_3"}), \
         mock.patch.object(c, "process_match", side_effect=Exception("db blip")), \
         mock.patch.object(c, "record_run"):
        c.run()
    match_consumer.stop.clear()
    assert matches.update_one.call_args.args[0] == {"_id": 3, "status": "processing"}


def test_stale_matches_are_checked_while_running_not_only_at_start():
    c = match_consumer.Consumer("key", "americas")
    checks = []

    def check():
        checks.append(1)
        match_consumer.stop.set()

    with mock.patch.object(match_consumer, "STALE_CHECK_SECONDS", 0), \
         mock.patch.object(match_consumer, "release_stale_matches", check), \
         mock.patch.object(match_consumer, "refresh_leaderboards"), \
         mock.patch.object(c, "record_run"):
        c.run(housekeeper=True)
    match_consumer.stop.clear()
    assert checks == [1]


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("consumer tests passed")
