"""Run: python backend/flask/test_boards.py (or pytest). Needs no database."""
from unittest import mock

with mock.patch("requests.get", side_effect=Exception("offline")):   # app fetches ddragon on import
    import app as api
import leaderboards

api.app.config["RATELIMIT_ENABLED"] = False
api.limiter.enabled = False
api._session_signer = api.URLSafeTimedSerializer("test-secret", salt="rw-session")
client = api.app.test_client()


def auth(puuid):
    """Headers for a request made while signed in as `puuid`."""
    return {"Authorization": f"Bearer {api._session_token(puuid)}"}

PLAYERS = [{"puuid": p, "displayName": p.title(), "tag": "NA1", "region": "na1", "icon": ""} for p in ("amy", "ben", "cat")]


def fake_players():
    m = mock.Mock()
    m.find.side_effect = lambda q, proj=None: [p for p in PLAYERS if p["puuid"] in q["puuid"]["$in"]]
    m.find_one.side_effect = lambda q, proj=None: next((p for p in PLAYERS if p["puuid"] == q["puuid"]), None)
    return m


def test_friends_board_lists_every_member_even_with_no_games():
    totals = [{"puuid": "amy", "games": 5, "wins": 4, "seconds": 9000, "kills": 40, "deaths": 10, "assists": 20},
              {"puuid": "ben", "games": 0, "wins": 0, "seconds": 0, "kills": 0, "deaths": 0, "assists": 0}]
    with mock.patch.object(leaderboards, "leaderboard_totals", return_value=totals):
        data = leaderboards.build_leaderboards({"tracked-players": fake_players()}, "week", 2026, ["amy", "ben"])
    assert [r["puuid"] for r in data["boards"]["games"]] == ["amy", "ben"]
    assert data["minGames"] == 3 and [r["puuid"] for r in data["boards"]["winRate"]] == ["amy"]


def test_join_adds_tracked_player_and_respects_cap():
    boards = mock.Mock()
    boards.find_one.return_value = {"_id": "abcdEFGH", "members": ["amy"]}
    boards.update_one.return_value = mock.Mock(matched_count=1)
    with mock.patch.object(api, "board_collection", boards), mock.patch.object(api, "player_collection", fake_players()):
        assert client.post("/boards/abcdEFGH/join", headers=auth("ben")).status_code == 200
        query, update = boards.update_one.call_args.args
        assert query == {"_id": "abcdEFGH", "members.49": {"$exists": False}} and update == {"$addToSet": {"members": "ben"}}

        boards.update_one.return_value = mock.Mock(matched_count=0)          # board full
        assert client.post("/boards/abcdEFGH/join", headers=auth("cat")).status_code == 409
        assert client.post("/boards/abcdEFGH/join", headers=auth("nobody")).status_code == 404
        assert client.post("/boards/bad id!/join", headers=auth("ben")).status_code == 404


def test_joining_needs_a_valid_sign_in():
    boards = mock.Mock()
    boards.find_one.return_value = {"_id": "abcdEFGH", "members": ["amy"]}
    with mock.patch.object(api, "board_collection", boards), mock.patch.object(api, "player_collection", fake_players()):
        assert client.post("/boards/abcdEFGH/join", json={"puuid": "ben"}).status_code == 401      # the old, anonymous way
        forged = {"Authorization": "Bearer " + api.URLSafeTimedSerializer("wrong", salt="rw-session").dumps({"p": "ben"})}
        assert client.post("/boards/abcdEFGH/join", headers=forged).status_code == 401
        assert client.post("/boards", headers=forged).status_code == 401
    boards.update_one.assert_not_called()
    boards.insert_one.assert_not_called()


def test_create_board_returns_url_safe_id():
    boards = mock.Mock()
    with mock.patch.object(api, "board_collection", boards), mock.patch.object(api, "player_collection", fake_players()), \
         mock.patch.object(api, "_board_indexes_ready", True):
        res = client.post("/boards", json={"puuid": "ben"}, headers=auth("amy"))     # body ignored: you create as yourself
    doc = boards.insert_one.call_args.args[0]
    assert res.status_code == 201 and api.BOARD_ID_RE.match(res.get_json()["id"])
    assert doc["members"] == ["amy"] and doc["owner"] == "amy" and doc["_id"] == res.get_json()["id"]


def test_me_lists_the_boards_you_are_on():
    boards = mock.Mock()
    boards.find.return_value.sort.return_value.limit.return_value = [
        {"_id": "board001", "owner": "amy", "members": ["amy", "ben"]},
        {"_id": "board002", "members": ["cat", "amy"]},                    # made before accounts: no owner
    ]
    with mock.patch.object(api, "board_collection", boards), mock.patch.object(api, "player_collection", fake_players()):
        res = client.get("/me", headers=auth("amy"))
        assert client.get("/me").status_code == 401
    body = res.get_json()
    assert boards.find.call_args.args[0] == {"members": "amy"}
    assert body["player"]["displayName"] == "Amy"
    assert body["boards"] == [
        {"id": "board001", "name": None, "owner": True, "count": 2, "names": ["Amy", "Ben"]},
        {"id": "board002", "name": None, "owner": False, "count": 2, "names": ["Cat", "Amy"]},
    ]


def test_leave_takes_only_yourself_off():
    boards = mock.Mock()
    boards.find_one.return_value = {"_id": "abcdEFGH", "members": ["amy", "ben"]}
    with mock.patch.object(api, "board_collection", boards):
        assert client.post("/boards/abcdEFGH/leave", headers=auth("ben")).status_code == 200
    assert boards.update_one.call_args.args == ({"_id": "abcdEFGH"}, {"$pull": {"members": "ben"}})


def test_create_board_with_a_name():
    boards = mock.Mock()
    with mock.patch.object(api, "board_collection", boards), mock.patch.object(api, "player_collection", fake_players()), \
         mock.patch.object(api, "_board_indexes_ready", True):
        assert client.post("/boards", json={"name": "  Office \u200b  league "}, headers=auth("amy")).status_code == 201
        assert boards.insert_one.call_args.args[0]["name"] == "Office league"
        for bad in ("N1gg3rs", "f u c k", "visit www.spam.com", "x" * 41):
            res = client.post("/boards", json={"name": bad}, headers=auth("amy"))
            assert res.status_code == 400, bad
    assert boards.insert_one.call_count == 1


def test_only_the_owner_can_rename():
    boards = mock.Mock()
    boards.find_one.return_value = {"_id": "abcdEFGH", "owner": "amy", "members": ["amy", "ben"]}
    with mock.patch.object(api, "board_collection", boards):
        assert client.post("/boards/abcdEFGH/name", json={"name": "Duo pain"}, headers=auth("ben")).status_code == 403
        assert client.post("/boards/abcdEFGH/name", json={"name": "Sh!t team"}, headers=auth("amy")).status_code == 400
        boards.update_one.assert_not_called()
        assert client.post("/boards/abcdEFGH/name", json={"name": "Duo pain"}, headers=auth("amy")).status_code == 200
        assert boards.update_one.call_args.args == ({"_id": "abcdEFGH"}, {"$set": {"name": "Duo pain"}})
        assert client.post("/boards/abcdEFGH/name", json={"name": "  "}, headers=auth("amy")).status_code == 200
        assert boards.update_one.call_args.args == ({"_id": "abcdEFGH"}, {"$unset": {"name": ""}})


def test_invite_page_uses_the_board_name():
    boards = mock.Mock()
    boards.find_one.return_value = {"_id": "abcdEFGH", "name": "Office <league>", "members": ["amy"]}
    with mock.patch.object(api, "board_collection", boards), mock.patch.object(api, "player_collection", fake_players()):
        html = client.get("/board-invite/abcdEFGH").get_data(as_text=True)
    assert "Join Office &lt;league&gt; on Rifting Wrapped" in html and "<league>" not in html


def test_invite_page_previews_board_then_redirects():
    boards = mock.Mock()
    boards.find_one.side_effect = lambda q: {"_id": "abcdEFGH", "members": ["amy", "ben"]} if q["_id"] == "abcdEFGH" else None
    with mock.patch.object(api, "board_collection", boards), mock.patch.object(api, "player_collection", fake_players()):
        html = client.get("/board-invite/abcdEFGH").get_data(as_text=True)
        assert 'content="Join Amy&#39;s friends board"' in html and "2 players ranked" in html
        assert "/leaderboards/abcdEFGH?ref=invite" in html
        assert client.get("/board-invite/zzzzzzzz").status_code == 302          # unknown board
        assert client.get("/board-invite/bad id!").status_code == 302


def test_players_sitemap_lists_finished_players():
    players = mock.Mock()
    players.distinct.return_value = ["amy", "b/c"]
    with mock.patch.object(api, "player_collection", players):
        xml = client.get("/sitemap-players.xml").get_data(as_text=True)
    assert players.distinct.call_args.args[1] == {"status": {"$in": ["done", "done_with_errors"]}}
    assert "<loc>https://www.riftingwrapped.com/player/amy</loc>" in xml and "/player/b%2Fc<" in xml


def test_board_view_is_cached_until_someone_joins():
    boards = mock.Mock()
    boards.find_one.return_value = {"_id": "abcdEFGH", "members": ["amy"]}
    boards.update_one.return_value = mock.Mock(matched_count=1)
    api._board_cache.clear()
    with mock.patch.object(api, "board_collection", boards), mock.patch.object(api, "player_collection", fake_players()), \
         mock.patch.object(api, "build_leaderboards", return_value={"boards": {}}) as build:
        client.get("/boards/abcdEFGH?period=week")
        client.get("/boards/abcdEFGH?period=week")
        assert build.call_count == 1
        client.post("/boards/abcdEFGH/join", headers=auth("ben"))
        client.get("/boards/abcdEFGH?period=week")
        assert build.call_count == 2


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("board tests passed")
