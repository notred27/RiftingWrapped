"""Run: python backend/actions/test_scraper.py (or pytest). Needs no database."""
import importlib
import os
from datetime import datetime, timezone
from unittest import mock

import requests

os.environ.setdefault("RIOT_API_KEY", "test")
os.environ.setdefault("MONGO_URI", "mongodb://localhost:1")

with mock.patch("pymongo.MongoClient") as client:      # the script reads run history and players on import
    client.return_value.__getitem__.return_value.__getitem__.return_value.find_one.return_value = None
    client.return_value.__getitem__.return_value.__getitem__.return_value.find.return_value = []
    scraper = importlib.import_module("fetch-and-store")


def test_scan_region_skips_stored_matches_and_counts_failures():
    matches = mock.Mock()
    matches.find.return_value = [{"matchId": "EUW1_1"}]                 # already stored
    pages = {0: ["EUW1_1", "EUW1_2", "EUW1_3"], 100: []}
    rift = {"metadata": {"matchId": "EUW1_2"}, "info": {"queueId": 420, "participants": []}}

    def riot(method, url, params=None):
        if url.endswith("/ids"):
            return pages[params["start"]]
        if url.endswith("EUW1_3"):
            raise RuntimeError("503")
        return rift if url.endswith("EUW1_2") else {}

    with mock.patch.object(scraper, "matches_collection", matches), \
         mock.patch.object(scraper.RiotSession, "safe_request", side_effect=riot) as calls, \
         mock.patch.object(scraper, "store_match") as store:
        stored, failed = scraper.scan_region([("p1", "EUW1")])
    assert (stored, failed) == (1, 1)
    assert store.call_count == 1
    assert sum("europe.api.riotgames.com" in c.args[1] for c in calls.call_args_list) == calls.call_count


def test_group_by_routing_limits_a_catch_up_to_its_regions():
    regions = {"na": "NA1", "euw": "EUW1", "kr": "KR", "oc": "OC1"}
    with mock.patch.object(scraper, "puuid_region", regions):
        assert set(scraper.group_by_routing(regions)) == {"americas", "europe", "asia", "sea"}
        with mock.patch.object(scraper, "SCAN_ROUTINGS", {"americas", "asia", "sea"}):
            grouped = scraper.group_by_routing(regions)
    assert grouped == {"americas": [("na", "NA1")], "asia": [("kr", "KR")], "sea": [("oc", "OC1")]}


def test_skip_timelines_makes_no_timeline_call():
    matches = mock.Mock()
    matches.find.return_value = []
    rift = {"metadata": {"matchId": "NA1_1"}, "info": {"queueId": 420, "participants": []}}

    def riot(method, url, params=None):
        if url.endswith("/ids"):
            return ["NA1_1"] if params["start"] == 0 else []
        assert not url.endswith("/timeline")
        return rift

    with mock.patch.object(scraper, "matches_collection", matches), \
         mock.patch.object(scraper, "SKIP_TIMELINES", True), \
         mock.patch.object(scraper.RiotSession, "safe_request", side_effect=riot), \
         mock.patch.object(scraper, "store_match") as store:
        assert scraper.scan_region([("p1", "NA1")]) == (1, 0)
    store.assert_called_once_with(rift, {})


class FakeCollection(dict):
    """The few MongoDB calls the catch-up state uses."""
    def find_one(self, query):
        return self.get(query["_id"])

    def find(self, query, projection=None):
        return [d for d in self.values() if d["region"] == query["region"]]

    def update_one(self, query, update, upsert=False):
        doc = self.setdefault(query["_id"], {"_id": query["_id"]})
        doc.update(update.get("$set", {}))
        for field in update.get("$unset", {}):
            doc.pop(field, None)

    def delete_many(self, query):
        for d in self.find(query):
            del self[d["_id"]]


def catch_up_state():
    return mock.patch.multiple(
        scraper, SCAN_ROUTINGS={"sea"}, catchup_regions=FakeCollection(), catchup_players=FakeCollection(),
        player_collection=mock.Mock(),
        matches_collection=mock.Mock(**{"find.return_value": [], "count_documents.return_value": 0}),
        region_cutoffs={}, newest_names={}, LOOKBACK_SECONDS=7200)


def at(day, hour=0):
    return mock.patch.object(scraper, "RUN_STARTED_AT", datetime(2026, 12, day, hour, tzinfo=timezone.utc))


def test_catch_up_resumes_and_moves_the_date_to_when_the_pass_started():
    first_cutoff = int(datetime(2026, 12, 12, 23, tzinfo=timezone.utc).timestamp())   # Dec 13, less an hour
    with catch_up_state(), mock.patch.object(scraper.RiotSession, "safe_request", return_value=[]) as riot:
        with at(28):   # over 14 days later: the start mustn't be capped
            assert scraper.start_catchup("sea") == set()
            scraper.newest_names["p1"] = ({"puuid": "p1"}, {"$set": {}})
            assert scraper.scan_region([("p1", "OC1")]) == (0, 0)
            assert riot.call_args.kwargs["params"]["startTime"] == first_cutoff
            scraper.player_collection.update_one.assert_called_once()   # the name is saved before a stop can lose it
        with at(30):   # stopped, then run again
            assert scraper.start_catchup("sea") == {"p1"}
            assert scraper.region_cutoffs["sea"] == first_cutoff
            scraper.finish_catchup("sea")
            assert scraper.catchup_regions["2026-sea"]["covered_to"] == datetime(2026, 12, 28, tzinfo=timezone.utc)
        with at(31):   # the next pass checks everyone again
            assert scraper.start_catchup("sea") == set()
            assert scraper.region_cutoffs["sea"] == int(datetime(2026, 12, 27, 23, tzinfo=timezone.utc).timestamp())


def test_catch_up_retries_failures_but_not_missing_matches():
    def riot(method, url, params=None):
        if url.endswith("/ids"):
            return [] if params["start"] else ["OC1_" + url.split("/")[-2]]
        raise requests.HTTPError(response=mock.Mock(status_code=404 if url.endswith("gone") else 503))

    with catch_up_state(), at(23), mock.patch.object(scraper.RiotSession, "safe_request", side_effect=riot):
        assert scraper.scan_region([("gone", "OC1"), ("down", "OC1")]) == (0, 1)
        assert set(scraper.catchup_players) == {"gone"}


def test_catch_up_that_runs_out_of_time_is_left_unfinished():
    with catch_up_state(), at(28), mock.patch.object(scraper, "MAX_RUN_SECONDS", 1), \
         mock.patch.object(scraper, "_started", scraper.time.monotonic() - 5), \
         mock.patch.object(scraper.RiotSession, "safe_request") as riot:
        assert scraper.scan_region([("p1", "OC1")])[1]     # a failure count stops finish_catchup
        assert not riot.called and not scraper.catchup_players


def test_catch_up_waits_while_sign_ups_are_queued():
    with catch_up_state(), mock.patch.object(scraper.time, "sleep") as sleep:
        scraper.matches_collection.count_documents.side_effect = [scraper.BUSY_QUEUE, scraper.BUSY_QUEUE, 3]
        scraper.wait_for_quiet_queue("sea")
        assert sleep.call_count == 2
        assert "OC1" in scraper.matches_collection.count_documents.call_args.args[0]["region"]["$in"]


def test_region_is_caught_up_once_a_pass_started_after_the_year_ended():
    with catch_up_state():
        assert not scraper.is_caught_up("sea")
        for covered_to, caught_up in ((datetime(2026, 12, 29), False), (datetime(2027, 1, 1, 17), True)):   # MongoDB gives no time zone
            scraper.catchup_regions["2026-sea"] = {"_id": "2026-sea", "covered_to": covered_to}
            assert scraper.is_caught_up("sea") is caught_up


def test_hourly_run_keeps_no_catch_up_state():
    with catch_up_state(), mock.patch.object(scraper, "SCAN_ROUTINGS", set()), \
         mock.patch.object(scraper.RiotSession, "safe_request", return_value=[]) as riot:
        assert scraper.scan_region([("p1", "OC1")]) == (0, 0)
        assert riot.call_args.kwargs["params"]["startTime"] == scraper.cutoffDate
        assert scraper.catchup_players == {}


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("scraper tests passed")
