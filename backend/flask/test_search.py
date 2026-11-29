"""Run: python backend/flask/test_search.py (or pytest). Needs no database."""
import re
from unittest import mock

with mock.patch("requests.get", side_effect=Exception("offline")):   # app fetches ddragon on import
    import app as api

api.app.config["RATELIMIT_ENABLED"] = False
api.limiter.enabled = False
client = api.app.test_client()

PLAYERS = [{"puuid": n.lower(), "displayName": n, "tag": t, "region": "KR", "icon": "x.png"}
           for n, t in [("Faker", "KR1"), ("Fakeria", "EUW"), ("faker2", "NA1"), ("Fa.ker", "KR1"), ("Bob", "KR1")]]


def fake_aggregate(pipeline):
    """Applies the route's $match (as Python regexes), length sort, limit and projection."""
    match, limit = pipeline[0]["$match"], pipeline[3]["$limit"]
    hits = [p for p in PLAYERS
            if all(re.search(cond["$regex"], p[field], re.I) for field, cond in match.items())]
    hits.sort(key=lambda p: (len(p["displayName"]), p["displayName"]))
    return [{k: p[k] for k in ("displayName", "tag", "region", "icon")} for p in hits[:limit]]


def search(qs):
    players = mock.Mock()
    players.aggregate.side_effect = fake_aggregate
    with mock.patch.object(api, "player_collection", players):
        resp = client.get(f"/users/search?{qs}")
    assert resp.status_code == 200
    return [p["displayName"] for p in resp.get_json()], players.aggregate.called


def test_prefix_is_case_insensitive_and_shortest_first():
    assert search("q=FAK")[0] == ["Faker", "faker2", "Fakeria"]


def test_tag_narrows_to_the_exact_name():
    assert search("q=faker%23k")[0] == ["Faker"]


def test_regex_characters_are_literal():
    assert search("q=Fa.")[0] == ["Fa.ker"]


def test_limit_is_capped_and_blank_query_skips_the_database():
    assert search("q=f&limit=2")[0] == ["Faker", "Fa.ker"]
    assert search("q=f&limit=500")[0] == ["Faker", "Fa.ker", "faker2", "Fakeria"]
    assert search("q=%20%20") == ([], False)
    assert search("q=%23kr1") == ([], False)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("search tests passed")
