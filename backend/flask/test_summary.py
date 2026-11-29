"""Run: python backend/flask/test_summary.py (or pytest). Needs no database."""
from contextlib import nullcontext
from unittest import mock

from pymongo.errors import PyMongoError

with mock.patch("requests.get", side_effect=Exception("offline")):   # app fetches ddragon on import
    import app as api

client = api.app.test_client()
PUUID = "p" * 78


def summary(**patches):
    """GET /summary for a tracked player with no stored matches yet."""
    matches = mock.Mock()
    matches.aggregate.return_value = []
    matches.find_one.return_value = None
    grids = mock.Mock()
    grids.find_one.return_value = None
    players = mock.Mock()
    players.find_one.return_value = {"displayName": "Faker", "tag": "KR1"}
    with mock.patch.object(api, "get_matches_collection", return_value=matches), \
         mock.patch.object(api, "get_player_locations_collection", return_value=grids), \
         mock.patch.object(api, "player_collection", players), \
         (mock.patch.multiple(api, **patches) if patches else nullcontext()):
        resp = client.get(f"/summary/{PUUID}?year=2026")
    assert resp.status_code == 200
    return resp.get_json()


def test_every_part_is_answered_and_empty_ones_report_their_status():
    data = summary()
    assert set(data) == {key for key, _, _ in api.SUMMARY_PARTS}
    # No matches: the best/worst game lists are the per-route 404, not a failed response.
    for key in ("highestKillGames", "highestDeathGames"):
        assert data[key]["__error__"]["status"] == 404
    errors = [k for k, v in data.items() if isinstance(v, dict) and "__error__" in v]
    assert sorted(errors) == ["highestDeathGames", "highestKillGames"]
    assert data["cardPreview"]["username"] == "Faker"
    assert data["mapEvents"] == {"grid": api.GRID_SIZE, "kills": {}, "deaths": {}}
    assert data["killFreq"] == [] and data["kda"] == {"bestKDA": {}, "worstKDA": {}}


def test_one_failing_part_does_not_take_down_the_rest():
    data = summary(get_kda_extremes=mock.Mock(side_effect=PyMongoError("boom")))
    assert data["kda"]["__error__"]["status"] == 500
    assert "__error__" not in data["pings"] and data["cardPreview"]["username"] == "Faker"


def test_year_is_still_required():
    assert client.get(f"/summary/{PUUID}").status_code == 400


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("summary tests passed")
