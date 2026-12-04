"""Run: python backend/actions/test_producer.py (or pytest). Needs no database."""
import os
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


def ensure_indexes(matches):
    with mock.patch.object(user_producer, "matches_collection", matches):
        user_producer.Producer("key")


def test_the_queue_index_covers_the_whole_sort_before_dropping_the_old_one():
    matches = mock.Mock()
    matches.index_information.return_value = {"queue_order_pending": {}}
    ensure_indexes(matches)
    call = next(c for c in matches.create_index.call_args_list if c.kwargs["name"] == "queue_claim")
    assert call.args[0] == [("status", 1), *user_producer.QUEUE_SORT, ("region", 1)]
    steps = [(name, kwargs.get("name") or args[0]) for name, args, kwargs in matches.method_calls
             if name in ("create_index", "drop_index")]
    assert steps.index(("create_index", "queue_claim")) < steps.index(("drop_index", "queue_order_pending"))


def test_the_old_queue_index_stays_if_the_new_one_cannot_be_built():
    matches = mock.Mock()
    matches.index_information.return_value = {"queue_order_pending": {}}
    matches.create_index.side_effect = Exception("over your space quota")
    ensure_indexes(matches)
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


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("producer tests passed")
