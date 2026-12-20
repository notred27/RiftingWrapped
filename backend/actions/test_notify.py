"""Run: python backend/actions/test_notify.py (or pytest). Needs no database or network."""
import os
from unittest import mock

import notify


def fake_db(subs, players):
    notifications, tracked = mock.Mock(), mock.Mock()
    notifications.find.return_value = subs
    tracked.find_one.side_effect = lambda q, proj=None: players.get(q["puuid"])
    return {"ready-notifications": notifications, "tracked-players": tracked, "email-stats": mock.Mock()}, notifications


SUBS = [
    {"_id": 1, "puuid": "ready", "email": "a@x.com", "year": 2026},
    {"_id": 2, "puuid": "waiting", "email": "b@x.com", "year": 2026},
    {"_id": 3, "puuid": "deleted", "email": "c@x.com", "year": 2026},
]
PLAYERS = {"ready": {"status": "done", "displayName": "Faker"}, "waiting": {"status": "pending"}}


def run(send_result):
    db, notifications = fake_db(SUBS, PLAYERS)
    with mock.patch.dict(os.environ, {"RESEND_API_KEY": "k"}), \
         mock.patch.object(notify, "_send", return_value=send_result) as send:
        notify.send_ready_emails(db)
    return send, {c.args[0]["_id"] for c in notifications.delete_one.call_args_list}


def test_ready_player_is_emailed_once_and_the_address_deleted():
    send, deleted = run(send_result=True)
    assert [c.args[1] for c in send.call_args_list] == ["a@x.com"]   # not the player still waiting
    assert deleted == {1, 3}                                          # sent, and the removed player's sign-up


def test_each_sent_email_is_counted_by_hour_and_routing_region_without_the_address():
    players = {"ready": {"status": "done", "displayName": "Faker", "region": "EUW1"}, "waiting": {"status": "pending"}}
    db, _ = fake_db(SUBS, players)
    with mock.patch.dict(os.environ, {"RESEND_API_KEY": "k"}), mock.patch.object(notify, "_send", return_value=True):
        notify.send_ready_emails(db)
    stats = db["email-stats"].update_one
    assert stats.call_count == 1                                      # only the one actually sent
    key, update = stats.call_args.args
    assert key["_id"].endswith("|europe") and update["$inc"] == {"sent": 1}
    assert update["$setOnInsert"]["routing"] == "europe" and stats.call_args.kwargs["upsert"]
    assert "@" not in str(stats.call_args) and "ready" not in str(stats.call_args)


def test_a_failed_count_still_deletes_the_sent_address():
    db, notifications = fake_db(SUBS, PLAYERS)
    db["email-stats"].update_one.side_effect = Exception("db down")
    with mock.patch.dict(os.environ, {"RESEND_API_KEY": "k"}), mock.patch.object(notify, "_send", return_value=True):
        notify.send_ready_emails(db)
    assert {c.args[0]["_id"] for c in notifications.delete_one.call_args_list} == {1, 3}


def test_failed_send_keeps_the_address_for_the_next_run():
    _, deleted = run(send_result=False)
    assert deleted == {3}


def test_without_a_key_nothing_is_sent_or_deleted():
    db, notifications = fake_db(SUBS, PLAYERS)
    with mock.patch.dict(os.environ, {"RESEND_API_KEY": ""}), mock.patch.object(notify, "_send") as send:
        notify.send_ready_emails(db)
    assert not send.called and not notifications.delete_one.called


def reply(status, name=None, retry_after=None):
    resp = mock.Mock(status_code=status, headers={"retry-after": retry_after} if retry_after else {})
    resp.json.return_value = {"name": name, "message": "someone@example.com was refused"}
    return resp


def send_with(*replies, subs=SUBS, players=PLAYERS):
    """Run a pass against Resend answering `replies` in turn. Returns (post, sleep, deleted ids)."""
    db, notifications = fake_db(subs, players)
    with mock.patch.dict(os.environ, {"RESEND_API_KEY": "k"}), \
         mock.patch.object(notify.requests, "post", side_effect=replies) as post, \
         mock.patch.object(notify.time, "sleep") as sleep:
        notify.send_ready_emails(db)
    return post, sleep, {c.args[0]["_id"] for c in notifications.delete_one.call_args_list}


def test_a_rate_limited_send_waits_as_told_and_tries_again():
    post, sleep, deleted = send_with(reply(429, "rate_limit_exceeded", retry_after="2"), reply(200))
    assert post.call_count == 2 and mock.call(2.0) in sleep.call_args_list
    assert 1 in deleted


def test_a_send_that_stays_rate_limited_keeps_the_address():
    post, _, deleted = send_with(*[reply(429, "rate_limit_exceeded")] * (notify.RATE_LIMIT_RETRIES + 1))
    assert post.call_count == notify.RATE_LIMIT_RETRIES + 1
    assert deleted == {3}


def test_a_used_up_quota_ends_the_pass():
    subs = [{"_id": i, "puuid": "ready", "email": f"{i}@x.com", "year": 2026} for i in (1, 2, 3)]
    post, _, deleted = send_with(reply(429, "monthly_quota_exceeded"), subs=subs)
    assert post.call_count == 1 and not deleted


def test_back_to_back_sends_are_spaced_under_the_rate_limit():
    subs = [{"_id": i, "puuid": "ready", "email": f"{i}@x.com", "year": 2026} for i in (1, 2, 3)]
    with mock.patch.object(notify.time, "monotonic", return_value=1000.0), mock.patch.object(notify, "_next_slot", 0.0):
        _, sleep, _ = send_with(reply(200), reply(200), reply(200), subs=subs)
    waits = [c.args[0] for c in sleep.call_args_list]
    assert waits == [0.0, notify.SEND_GAP_SECONDS, 2 * notify.SEND_GAP_SECONDS]
    assert notify.SEND_GAP_SECONDS > 1 / 10


def test_an_email_another_thread_already_sent_is_not_sent_again():
    db, notifications = fake_db(SUBS, PLAYERS)
    notifications.find_one.return_value = None                       # gone since the list was read
    with mock.patch.dict(os.environ, {"RESEND_API_KEY": "k"}), mock.patch.object(notify, "_send") as send:
        notify.send_ready_emails(db)
    assert not send.called
    with mock.patch.dict(os.environ, {"RESEND_API_KEY": "k"}), \
         mock.patch.object(notify, "_sending", {1}), mock.patch.object(notify, "_send") as send:
        notify.send_ready_emails(fake_db(SUBS, PLAYERS)[0])          # another thread is sending it now
    assert not send.called


def test_a_refused_send_does_not_log_the_address():
    with mock.patch.object(notify.logger, "warning") as warning:
        send_with(reply(422, "validation_error"))
    assert warning.called and "@" not in str(warning.call_args_list)


def test_email_links_to_the_weekly_recap_too():
    text, body = notify._email_body("Faker", "https://x/player/p?year=2026", 2026, "https://x/player/p/week?utm_content=week")
    assert "https://x/player/p/week?utm_content=week" in text
    assert 'href="https://x/player/p/week?utm_content=week"' in body



def test_email_is_written_in_the_sign_ups_language():
    subs = [{"_id": 1, "puuid": "ready", "email": "a@x.com", "year": 2026, "lang": "ko"},
            {"_id": 2, "puuid": "ready", "email": "b@x.com", "year": 2026}]
    db, _ = fake_db(subs, PLAYERS)
    with mock.patch.dict(os.environ, {"RESEND_API_KEY": "k"}), \
         mock.patch.object(notify, "_send", return_value=True) as send:
        notify.send_ready_emails(db)
    (ko, en) = [c.args for c in send.call_args_list]
    assert ko[2] == "2026 Rifting Wrapped가 준비됐어요" and "Faker님, Wrapped가 준비됐어요" in ko[4]
    assert en[2] == "Your Rifting Wrapped 2026 is ready" and "Faker, your Wrapped is ready" in en[4]


def test_every_language_has_every_line_and_escapes_the_name():
    for lang, t in notify.EMAIL_TEXT.items():
        assert t.keys() == notify.EMAIL_TEXT["en"].keys(), lang
        text, body = notify._email_body("<b>", "https://x/p", 2026, "https://x/w", lang)
        assert "<b>" not in body and "&lt;b&gt;" in body, lang
    assert notify._email_text("xx") is notify.EMAIL_TEXT["en"]

if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("notify tests passed")

