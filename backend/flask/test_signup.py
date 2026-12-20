"""Run: python backend/flask/test_signup.py (or pytest). Needs no database or network."""
import os
from unittest import mock

with mock.patch("requests.get", side_effect=Exception("offline")):   # app fetches ddragon on import
    import app as api

api.app.config["RATELIMIT_ENABLED"] = False
api.limiter.enabled = False


def resp(status, body=None, headers=None):
    r = mock.Mock(status_code=status, headers=headers or {}, text="")
    r.json.return_value = body or {}
    return r


ACCOUNT = resp(200, {"puuid": "P1", "gameName": "Faker", "tagLine": "KR1"})
SUMMONER = resp(200, {"summonerLevel": 512, "profileIconId": 29})


def post(riot_responses, existing=None, gh_status=204, region="KR"):
    api._last_dispatch.clear()
    players = mock.Mock()
    players.find_one.return_value = existing
    players.update_one.return_value = mock.Mock(upserted_id=None if existing else "new", matched_count=0, modified_count=0)
    with mock.patch.object(api, "player_collection", players), \
         mock.patch.object(api.requests, "get", side_effect=riot_responses) as get, \
         mock.patch.object(api.requests, "post", return_value=resp(gh_status)), \
         mock.patch.object(api.time, "sleep"), \
         mock.patch.dict(os.environ, {"RIOT_API_KEY": "k"}):
        r = api.app.test_client().post("/users", data={"displayName": "faker", "tag": "kr1", "region": region})
    return r, get, players


def test_riot_rate_limit_is_retried_once():
    r, get, _ = post([resp(429, headers={"Retry-After": "1"}), ACCOUNT, SUMMONER])
    assert r.status_code == 201 and get.call_count == 3


def test_signup_starts_the_producer_and_the_consumer():
    api._last_dispatch.clear()
    with mock.patch.object(api.requests, "post", return_value=resp(204)) as gh:
        players = mock.Mock(find_one=mock.Mock(return_value=None),
                            update_one=mock.Mock(return_value=mock.Mock(upserted_id="new", matched_count=0, modified_count=0)))
        with mock.patch.object(api, "player_collection", players), \
             mock.patch.object(api.requests, "get", side_effect=[ACCOUNT, SUMMONER]), \
             mock.patch.dict(os.environ, {"RIOT_API_KEY": "k"}):
            assert api.app.test_client().post("/users", data={"displayName": "faker", "tag": "kr1", "region": "KR"}).status_code == 201
    urls = [c.args[0] for c in gh.call_args_list]
    assert urls[0].endswith("/player_init.yaml/dispatches") and urls[1].endswith("/match_consumer.yaml/dispatches")
    # Only the group: the run takes every waiting sign-up in it, and no Riot ID goes to GitHub.
    assert gh.call_args_list[0].kwargs["json"]["inputs"] == {"group": "asia"}
    assert players.update_one.call_args.args[1]["$set"]["level"] == 512       # from the summoner check
    assert "inputs" not in gh.call_args_list[1].kwargs["json"]


def test_merged_ph2_and_th2_sign_up_on_sg2():
    for old in ("PH2", "th2"):
        api._last_dispatch.clear()
        players = mock.Mock(find_one=mock.Mock(return_value=None),
                            update_one=mock.Mock(return_value=mock.Mock(upserted_id="new", matched_count=0, modified_count=0)))
        with mock.patch.object(api, "player_collection", players), \
             mock.patch.object(api.requests, "get", side_effect=[ACCOUNT, SUMMONER]) as get, \
             mock.patch.object(api.requests, "post", return_value=resp(204)), \
             mock.patch.dict(os.environ, {"RIOT_API_KEY": "k"}):
            r = api.app.test_client().post("/users", data={"displayName": "faker", "tag": "kr1", "region": old})
        assert r.status_code == 201
        assert get.call_args_list[1].args[0].startswith("https://sg2.api.riotgames.com/")
        assert players.update_one.call_args.args[1]["$set"]["region"] == "SG2"


def test_lookup_on_a_merged_region_finds_the_sg2_player():
    players = mock.Mock(find_one=mock.Mock(return_value={"puuid": "P1", "region": "SG2"}))
    with mock.patch.object(api, "player_collection", players):
        assert api.app.test_client().get("/users/by-riot-id/Faker/KR1/PH2").status_code == 200
    assert players.find_one.call_args.args[0]["region"]["$regex"] == "^SG2$"


def test_riot_rate_limit_is_waited_out_across_several_retries():
    # The account lookup is throttled twice (waits Riot's 1s and 2s), then succeeds.
    r, get, _ = post([resp(429, headers={"Retry-After": "1"}), resp(429, headers={"Retry-After": "2"}), ACCOUNT, SUMMONER])
    assert r.status_code == 201 and get.call_count == 4


def test_persistent_rate_limit_is_a_503_not_a_502():
    r, get, _ = post([resp(429), resp(429), resp(429)])
    assert r.status_code == 503 and get.call_count == 3     # first try + 2 retries, then give up


def test_a_long_retry_after_gives_up_at_once_instead_of_holding_the_worker():
    # Riot says the key's window is used up for a minute: retrying in a few seconds can't work.
    r, get, _ = post([resp(429, headers={"Retry-After": "60"})])
    assert r.status_code == 503 and get.call_count == 1
    # The site waits that long, then tries again on its own.
    assert r.get_json()["code"] == "riot_busy" and r.get_json()["retryAfter"] == 60


def test_riot_404_is_not_retried():
    r, get, _ = post([resp(404)])
    assert r.status_code == 404 and get.call_count == 1
    assert r.get_json()["code"] == "no_riot_id"


def test_wrong_region_signs_up_on_the_server_the_account_is_on():
    # Picked LA1 (LAN), but the account plays on LA2 (LAS): NA1 is tried first, then LA2.
    r, get, players = post([ACCOUNT, resp(404), resp(404), SUMMONER], region="LA1")
    assert r.status_code == 201
    assert r.get_json()["region"] == "LA2" and r.get_json()["corrected_from"] == "LA1"
    assert [c.args[0].split(".")[0] for c in get.call_args_list[1:]] == ["https://la1", "https://na1", "https://la2"]
    update = players.update_one.call_args.args[1]["$set"]
    assert update["region"] == "LA2" and update["level"] == 512


def test_region_search_stays_inside_the_routing_and_skips_busy_servers():
    # EUW1 picked; EUN1 is rate limited (skipped, not retried); TR1 has the account.
    r, get, _ = post([ACCOUNT, resp(404), resp(429), SUMMONER], region="EUW1")
    assert r.status_code == 201 and r.get_json()["region"] == "TR1"
    assert get.call_count == 4


def test_no_nearby_server_has_the_account_is_still_a_404():
    r, get, players = post([ACCOUNT, resp(404)] + [resp(404)] * 4, region="NA1")
    assert r.status_code == 404 and "servers near it" in r.get_json()["message"]
    assert r.get_json()["code"] == "wrong_region"
    assert get.call_count == 6 and not players.update_one.called


def test_region_search_gives_up_when_its_time_is_spent():
    clock = iter([0, 0, 11])   # start, first server, then past the budget
    with mock.patch.object(api.time, "monotonic", side_effect=lambda: next(clock)):
        r, get, _ = post([ACCOUNT, resp(404), resp(404)], region="KR")
    assert r.status_code == 404 and get.call_count == 3


def test_correct_region_is_not_reported_as_corrected():
    r, _, _ = post([ACCOUNT, SUMMONER])
    assert r.get_json()["region"] == "KR" and r.get_json()["corrected_from"] is None


def test_existing_player_is_a_409():
    r, _, _ = post([ACCOUNT, SUMMONER], existing={"puuid": "P1", "status": "done"})
    assert r.status_code == 409


def test_renamed_player_gets_new_name_not_a_dead_end():
    # Stored as an old Riot ID; Riot now returns "Faker#KR1" for the same puuid.
    r, _, players = post([ACCOUNT, SUMMONER], existing={"puuid": "P1", "status": "done", "displayName": "OldName", "tag": "OLD", "region": "KR"})
    assert r.status_code == 409 and r.get_json()["user"]["displayName"] == "Faker"
    query, update = players.update_one.call_args[0]
    assert query == {"puuid": "P1"} and "name_seen_at" in update["$set"]
    assert {k: update["$set"][k] for k in ("displayName", "tag", "region")} == {"displayName": "Faker", "tag": "KR1", "region": "KR"}


def test_unchanged_existing_player_is_not_rewritten():
    r, _, players = post([ACCOUNT, SUMMONER], existing={"puuid": "P1", "status": "done", "displayName": "Faker", "tag": "KR1", "region": "KR"})
    assert r.status_code == 409 and not players.update_one.called


def test_failed_player_registers_again():
    r, _, players = post([ACCOUNT, SUMMONER], existing={"puuid": "P1", "status": "failed"})
    assert r.status_code == 200
    update = players.update_one.call_args[0][1]
    assert update["$set"]["status"] == "starting" and "error" in update["$unset"]


def test_a_refused_dispatch_keeps_the_player_waiting():
    # The next sign-up's run, or the schedule, picks them up: failing them lost thousands on Dec 18.
    r, _, players = post([ACCOUNT, SUMMONER], gh_status=500)
    assert r.status_code == 201
    assert players.update_one.call_count == 1 and not players.delete_one.called


def test_a_rush_of_sign_ups_dispatches_each_group_once():
    api._last_dispatch.clear()
    with mock.patch.object(api, "_dispatch_workflow", return_value=True) as dispatch:
        for _ in range(5):
            api._dispatch_soon("player_init:asia", "player_init.yaml", {"group": "asia"})
        api._dispatch_soon("player_init:europe", "player_init.yaml", {"group": "europe"})
    assert dispatch.call_count == 2


def test_a_failed_dispatch_is_retried_by_the_next_sign_up():
    api._last_dispatch.clear()
    with mock.patch.object(api, "_dispatch_workflow", side_effect=[False, True]) as dispatch:
        assert not api._dispatch_soon("k", "player_init.yaml")
        assert api._dispatch_soon("k", "player_init.yaml")
    assert dispatch.call_count == 2


def test_every_sign_up_region_has_a_producer_group():
    regions = {"NA1", "BR1", "LA1", "LA2", "EUN1", "EUW1", "TR1", "RU", "ME1", "KR", "JP1", "SG2", "OC1", "TW2", "VN2", "PH2", "TH2"}
    assert set(api.SIGNUP_GROUPS) == regions


def test_visitors_behind_the_same_cloudflare_edge_get_separate_rate_limits():
    # Render sits behind Cloudflare, so X-Forwarded-For is "visitor, cloudflare edge".
    # Trusting one hop made the edge the "client": every visitor on that edge shared
    # one bucket, it filled up, and all sign-ups got 429 for ~19 hours (Dec 1-2).
    edge = "9.9.9.9"
    client = api.app.test_client()
    api.limiter.enabled = True
    api.limiter.reset()
    try:
        def attempt(visitor):   # an incomplete payload is a 400, but still counts against the limit
            return client.post("/users", data={}, headers={"X-Forwarded-For": f"{visitor}, {edge}"}).status_code
        assert [attempt("1.1.1.1") for _ in range(5)] == [400] * 5
        assert attempt("1.1.1.1") == 429          # the visitor who hammered it is blocked...
        assert attempt("2.2.2.2") == 400          # ...a different visitor on the same edge is not
    finally:
        api.limiter.reset()
        api.limiter.enabled = False


def test_rate_limits_follow_the_visitor_however_many_proxies_there_are():
    # Trusting two hops still picked a proxy whose address changed between requests:
    # visitors landed in each other's buckets and kept getting 429s (Dec 2-3).
    client = api.app.test_client()
    api.limiter.enabled = True
    api.limiter.reset()
    try:
        def attempt(visitor, proxy):
            headers = {"CF-Connecting-IP": visitor,
                       "X-Forwarded-For": f"{visitor}, 9.9.9.9, {proxy}, 10.0.0.1"}
            return client.post("/users", data={}, headers=headers).status_code
        assert [attempt("1.1.1.1", f"10.1.0.{i}") for i in range(5)] == [400] * 5
        assert attempt("1.1.1.1", "10.1.0.9") == 429     # one visitor, one bucket, whichever proxy
        assert attempt("2.2.2.2", "10.1.0.9") == 400     # another visitor through that proxy is not blocked
    finally:
        api.limiter.reset()
        api.limiter.enabled = False


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("signup tests passed")
