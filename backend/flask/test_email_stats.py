"""Run: python backend/flask/test_email_stats.py (or pytest). Needs no database or network."""
from unittest import mock

with mock.patch("requests.get", side_effect=Exception("offline")):   # app fetches ddragon on import
    import app as api

api.limiter.enabled = False


def call(path, player, upserted_id="new", stats=None, **kwargs):
    notify, returns, stats = mock.Mock(), mock.Mock(), stats or mock.Mock()
    notify.count_documents.return_value = 0
    notify.update_one.return_value = mock.Mock(upserted_id=upserted_id)
    players = mock.Mock(find_one=mock.Mock(return_value=player))
    with mock.patch.multiple(api, player_collection=players, notify_collection=notify,
                             email_returns_collection=returns, email_stats_collection=stats):
        r = api.app.test_client().post(path, **kwargs)
    return r, stats.update_one, returns.update_one


def sign_up(**kwargs):
    return call("/users/P1/notify", {"status": "pending", "region": "KR"}, json={"email": "a@example.com"}, **kwargs)


def test_a_new_email_sign_up_is_counted_for_its_region():
    r, count, _ = sign_up()
    assert r.status_code == 200
    key, change = count.call_args.args
    assert key["_id"].endswith("|asia") and change["$inc"] == {"signups": 1}


def test_the_same_sign_up_twice_counts_once():
    r, count, _ = sign_up(upserted_id=None)
    assert r.status_code == 200 and not count.called


def test_a_failed_count_does_not_fail_the_sign_up():
    r, _, _ = sign_up(stats=mock.Mock(update_one=mock.Mock(side_effect=Exception("db down"))))
    assert r.status_code == 200


def test_a_return_keeps_only_the_first_visit():
    r, _, returned = call("/users/P1/email-return", {"_id": 1})
    assert r.status_code == 204
    key, change = returned.call_args.args
    assert key == {"_id": "P1"} and list(change) == ["$setOnInsert"] and returned.call_args.kwargs["upsert"]


def test_an_unknown_player_is_not_recorded():
    r, _, returned = call("/users/nope/email-return", None)
    assert r.status_code == 404 and not returned.called


if __name__ == "__main__":
    for name, test in list(globals().items()):
        if name.startswith("test_"):
            test()
    print("ok")
