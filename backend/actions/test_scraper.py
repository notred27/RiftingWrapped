"""Run: python backend/actions/test_scraper.py (or pytest). Needs no database."""
import importlib
import os
import tempfile
from unittest import mock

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


def test_progress_file_records_only_players_scanned_without_failures():
    def riot(method, url, **kwargs):
        if "/by-puuid/" in url:
            return [] if "ok" in url or kwargs["params"]["start"] else ["NA1_1"]
        raise RuntimeError("503")

    with tempfile.TemporaryDirectory() as folder, \
         mock.patch.object(scraper, "PROGRESS_FILE", os.path.join(folder, "done.txt")), \
         mock.patch.object(scraper, "matches_collection", mock.Mock(**{"find.return_value": []})), \
         mock.patch.object(scraper.RiotSession, "safe_request", side_effect=riot):
        assert scraper.finished_players() == set()
        assert scraper.scan_region([("ok", "NA1"), ("bad", "NA1")]) == (0, 1)
        assert scraper.finished_players() == {"ok"}


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("scraper tests passed")
