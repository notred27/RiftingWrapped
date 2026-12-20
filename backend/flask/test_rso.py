"""Run: python backend/flask/test_rso.py (or pytest). Needs no database or network."""
import os
from unittest import mock

with mock.patch("requests.get", side_effect=Exception("offline")):   # app fetches ddragon on import
    import app as api

api.app.config["RATELIMIT_ENABLED"] = False
api.limiter.enabled = False
api.RSO_CLIENT_ID = "client"
api.RSO_CLIENT_SECRET = "secret"
api._session_signer = api.URLSafeTimedSerializer("test-secret", salt="rw-session")

REDIRECT = "https://www.riftingwrapped.com/auth/riot/callback"


def resp(status, body=None, headers=None):
    r = mock.Mock(status_code=status, headers=headers or {}, text="")
    r.json.return_value = body or {}
    return r


TOKEN = resp(200, {"access_token": "AT", "token_type": "Bearer"})
ME = resp(200, {"puuid": "P1", "gameName": "Faker", "tagLine": "KR1"})
REGION = resp(200, {"puuid": "P1", "game": "lol", "region": "kr"})
SUMMONER = resp(200, {"summonerLevel": 512, "profileIconId": 29})
DISPATCHED = resp(204)


def sign_in(gets, token=TOKEN, existing=None, body=None):
    api._last_dispatch.clear()
    players = mock.Mock()
    players.find_one.return_value = existing
    players.update_one.return_value = mock.Mock(upserted_id=None if existing else "new", matched_count=0, modified_count=0)
    with mock.patch.object(api, "player_collection", players), \
         mock.patch.object(api.requests, "get", side_effect=gets) as get, \
         mock.patch.object(api.requests, "post", side_effect=[token, DISPATCHED, DISPATCHED]) as post, \
         mock.patch.object(api.time, "sleep"), \
         mock.patch.dict(os.environ, {"RIOT_API_KEY": "k"}):
        r = api.app.test_client().post("/auth/riot", json=body or {"code": "C", "redirect_uri": REDIRECT})
    return r, get, post, players


def test_signs_up_the_signed_in_account_on_its_server():
    r, get, post, players = sign_in([ME, REGION, SUMMONER])
    assert r.status_code == 201
    assert r.get_json()["puuid"] == "P1" and r.get_json()["displayName"] == "Faker"
    assert api._session_signer.loads(r.get_json()["session"]) == {"p": "P1"}     # signed in as that account
    assert post.call_args_list[0].kwargs["auth"] == ("client", "secret")
    assert get.call_args_list[0].kwargs["headers"] == {"Authorization": "Bearer AT"}
    assert "kr.api.riotgames.com" in get.call_args_list[2].args[0]
    saved = players.update_one.call_args.args[1]["$set"]
    assert saved["region"] == "KR" and saved["status"] == "starting"


def test_existing_player_gets_409_with_their_puuid():
    r, *_ = sign_in([ME, REGION, SUMMONER], existing={"puuid": "P1", "displayName": "Faker", "tag": "KR1", "region": "KR", "status": "done"})
    assert r.status_code == 409 and r.get_json()["puuid"] == "P1"


def test_falls_back_to_the_picked_region():
    r, get, *_ = sign_in([ME, resp(404), SUMMONER], body={"code": "C", "redirect_uri": REDIRECT, "region": "na1"})
    assert r.status_code == 201 and "na1.api.riotgames.com" in get.call_args_list[2].args[0]


def test_unknown_redirect_uri_is_refused_before_calling_riot():
    r, get, post, _ = sign_in([], body={"code": "C", "redirect_uri": "https://evil.example/cb"})
    assert r.status_code == 400 and post.call_count == 0 and get.call_count == 0


def test_expired_code_is_401():
    r, get, *_ = sign_in([], token=resp(400, {"error": "invalid_grant"}))
    assert r.status_code == 401 and get.call_count == 0


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
