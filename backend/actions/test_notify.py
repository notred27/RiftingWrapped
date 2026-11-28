"""Run: python backend/actions/test_notify.py (or pytest). Needs no database or network."""
import os
from unittest import mock

import notify


def fake_db(subs, players):
    notifications, tracked = mock.Mock(), mock.Mock()
    notifications.find.return_value = subs
    tracked.find_one.side_effect = lambda q, proj=None: players.get(q["puuid"])
    return {"ready-notifications": notifications, "tracked-players": tracked}, notifications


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


def test_failed_send_keeps_the_address_for_the_next_run():
    _, deleted = run(send_result=False)
    assert deleted == {3}


def test_without_a_key_nothing_is_sent_or_deleted():
    db, notifications = fake_db(SUBS, PLAYERS)
    with mock.patch.dict(os.environ, {"RESEND_API_KEY": ""}), mock.patch.object(notify, "_send") as send:
        notify.send_ready_emails(db)
    assert not send.called and not notifications.delete_one.called


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("notify tests passed")
