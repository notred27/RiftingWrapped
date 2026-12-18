"""Run: python backend/actions/test_producer.py (or pytest). Needs no database."""
import json
import os
import sys
import tempfile
from unittest import mock

os.environ.setdefault("RIOT_API_KEY", "test")
os.environ.setdefault("MONGO_URI", "mongodb://localhost:1")   # MongoClient connects lazily; never used

import user_producer

PUUID = "a" * 78


def register(known, puuid=PUUID):
    players = mock.Mock()
    players.find_one.return_value = known
    with mock.patch.object(user_producer.Producer, "_ensure_indexes"), \
         mock.patch.object(user_producer, "player_collection", players), \
         mock.patch.object(user_producer.requests, "get", side_effect=Exception("offline")), \
         mock.patch.object(user_producer.RiotSession, "safe_request",
                           side_effect=lambda m, url, **kw: {"puuid": PUUID} if "/accounts/" in url else {"summonerLevel": 30}) as riot:
        assert user_producer.Producer("key").register_player("Faker", "KR1", "KR", puuid) == PUUID
    return riot.call_count, players.update_one.call_args.args[1]["$set"]


def test_puuid_and_profile_from_the_api_skip_both_riot_calls():
    calls, fields = register({"level": 512, "icon": "https://x/29.png"})
    assert calls == 0 and "level" not in fields and "icon" not in fields   # keeps what the API saved


def test_missing_profile_still_fetches_the_summoner_only():
    calls, fields = register({})
    assert calls == 1 and fields["level"] == 30


def test_no_puuid_looks_everything_up():
    calls, _ = register(None, puuid=None)
    assert calls == 2


def scan(games, cap, has_stats=False, saved=0):
    """Queue a player with `games` games this year. Returns (queued docs, player update, match-list calls)."""
    ids = [f"NA1_{i}" for i in range(games)]   # newest first
    matches, players = mock.Mock(), mock.Mock()
    matches.find_one.return_value = {"_id": 1} if has_stats else None
    matches.count_documents.side_effect = lambda q: saved if q.get("priority") == user_producer.PRIORITY_BACKFILL else 0
    with mock.patch.object(user_producer.Producer, "_ensure_indexes"), \
         mock.patch.object(user_producer, "MATCH_CAP", cap), \
         mock.patch.object(user_producer, "matches_collection", matches), \
         mock.patch.object(user_producer, "player_collection", players), \
         mock.patch.object(user_producer.Producer, "get_match_ids",
                           side_effect=lambda puuid, region, start=0, count=100: ids[start:start + count]) as listing:
        user_producer.Producer("key").create_pending_matches(PUUID, "NA1")
    docs = [op._doc["$setOnInsert"] for call in matches.bulk_write.call_args_list for op in call.args[0]]
    return docs, players.update_one.call_args.args[1], listing.call_count


def test_only_the_newest_games_get_a_timeline():
    docs, _, _ = scan(200, cap=0)
    flags = [d["timeline"] for d in docs]
    assert len(flags) == 200 and all(flags[:20]) and not any(flags[20:])


def test_a_new_player_is_queued_only_their_newest_games():
    docs, update, calls = scan(500, cap=100)
    assert [d["matchId"] for d in docs] == [f"NA1_{i}" for i in range(100)]
    assert update["$set"]["totalMatches"] == 100 and update["$set"]["matchCap"] == 100
    assert calls == 2                                            # one page, one "is there more?"


def test_a_player_within_the_cap_is_not_marked_as_capped():
    for games in (40, 100):
        docs, update, _ = scan(games, cap=100)
        assert len(docs) == games and "matchCap" not in update["$set"] and "matchCap" in update["$unset"]


def test_a_cap_that_is_not_a_whole_page():
    docs, update, _ = scan(500, cap=150)
    assert len(docs) == 150 and update["$set"]["matchCap"] == 150


def test_rescans_and_a_cap_of_zero_queue_the_whole_year():
    for cap, has_stats in ((100, True), (0, False)):
        docs, update, _ = scan(250, cap=cap, has_stats=has_stats)
        assert len(docs) == 250 and "matchCap" in update["$unset"]


def test_a_rescan_leaves_saved_matches_out_of_the_wait():
    _, update, _ = scan(250, cap=100, has_stats=True, saved=40)
    assert update["$set"]["status"] == "done" and update["$set"]["totalMatches"] == 210
    assert "$unset" not in update                                # the "older games" note stays


def test_the_producer_builds_the_queue_index_and_never_drops_one():
    matches = mock.Mock()
    with mock.patch.object(user_producer, "matches_collection", matches):
        user_producer.Producer("key")
    call = next(c for c in matches.create_index.call_args_list if c.kwargs["name"] == user_producer.QUEUE_INDEX)
    # Region right after status, then the claim's whole sort: no sorting, no stepping past other regions.
    assert [field for field, _ in call.args[0]] == ["status", "region", "priority", "created_at", "puuid", "_id"]
    # Dropping here could kill a claim the consumer has in progress and end its run.
    assert matches.drop_index.call_count == 0


def commit_with(errors):
    matches = mock.Mock()
    matches.bulk_write.side_effect = user_producer.BulkWriteError({"writeErrors": errors})
    with mock.patch.object(user_producer.Producer, "_ensure_indexes"), \
         mock.patch.object(user_producer, "matches_collection", matches):
        user_producer.Producer("key")._commit_bulk(["op"])


def test_duplicate_matches_are_ignored():
    commit_with([{"code": 11000}])


def test_other_write_errors_fail_the_scan():
    # A full database must not leave the player "done" with an empty Wrapped.
    try:
        commit_with([{"code": 11000}, {"code": 8000, "errmsg": "over your space quota"}])
    except user_producer.BulkWriteError:
        return
    raise AssertionError("expected the write error to be raised")


def test_a_workflow_run_takes_the_sign_up_from_its_event_file_and_never_logs_the_riot_id():
    event = {"inputs": {"displayName": "Secret Name", "tag": "$(id)", "region": "kr", "puuid": PUUID}}
    players = mock.Mock()
    players.find_one.return_value = {"level": 1, "icon": "i"}
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, "event.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(event, fh)
        with mock.patch.dict(os.environ, {"GITHUB_EVENT_PATH": path}),              mock.patch.object(sys, "argv", ["user_producer.py", "--from-event"]),              mock.patch.object(user_producer.Producer, "_ensure_indexes"),              mock.patch.object(user_producer.Producer, "create_pending_matches") as queue,              mock.patch.object(user_producer, "player_collection", players),              mock.patch.object(user_producer.logger, "info") as info:
            user_producer.main()
    saved = players.update_one.call_args.args[1]["$set"]
    assert (saved["displayName"], saved["tag"], saved["region"]) == ("Secret Name", "$(id)", "KR")
    queue.assert_called_once_with(PUUID, "KR")
    assert "Secret Name" not in str(info.call_args_list)


def run_drain(waiting, fail_on=(), clock=None):
    """Drain a group holding `waiting` players. Returns (queued, producer mock)."""
    queue = list(waiting)
    players = mock.Mock()
    players.find_one_and_update.side_effect = lambda *a, **kw: queue.pop(0) if queue else None
    producer = mock.Mock()
    producer.create_pending_matches.side_effect = lambda puuid, region: (_ for _ in ()).throw(RuntimeError("riot")) if puuid in fail_on else None
    with mock.patch.object(user_producer, "player_collection", players):
        queued = user_producer.drain("asia", producer, **({"clock": clock} if clock else {}))
    return queued, producer, players


def test_a_drain_run_queues_every_waiting_sign_up_oldest_first():
    waiting = [{"puuid": f"p{i}", "displayName": "N", "tag": "T", "region": "KR"} for i in range(3)]
    queued, producer, players = run_drain(waiting)
    assert queued == 3
    assert [c.args[0] for c in producer.create_pending_matches.call_args_list] == ["p0", "p1", "p2"]
    query = players.find_one_and_update.call_args.args[0]
    assert query["status"] == "starting" and "OC1" in query["region"]["$in"] and "EUW1" not in query["region"]["$in"]
    assert players.find_one_and_update.call_args.kwargs["sort"] == [("updated_at", 1)]


def test_one_failed_sign_up_does_not_stop_the_rest():
    waiting = [{"puuid": p, "region": "KR"} for p in ("bad", "good")]
    queued, producer, _ = run_drain(waiting, fail_on={"bad"})
    assert queued == 1
    producer.mark_player_failed.assert_called_once_with("bad", "riot")


def test_a_drain_run_stops_taking_sign_ups_when_its_time_is_up():
    ticks = iter([0, 0, user_producer.DRAIN_SECONDS + 1])
    queued, _, players = run_drain([{"puuid": "a", "region": "KR"}, {"puuid": "b", "region": "KR"}], clock=lambda: next(ticks))
    assert queued == 1 and players.find_one_and_update.call_count == 1


def test_sign_up_groups_cover_every_platform_once():
    groups = list(user_producer.SIGNUP_GROUPS.values())
    assert set().union(*groups) == user_producer.PLATFORMS
    assert sum(len(g) for g in groups) == len(user_producer.PLATFORMS)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("producer tests passed")
