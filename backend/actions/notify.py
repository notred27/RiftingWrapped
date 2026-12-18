"""
"Your Wrapped is ready" emails.

Visitors on the waiting page can leave an email address (POST
/users/<puuid>/notify in backend/flask/app.py, stored in the
ready-notifications collection). Once a player's matches are processed, this
sends each of those addresses one email and deletes it. Nothing else is ever
sent to these addresses.

Sent through Resend's HTTP API (https://resend.com), which limits how many
requests a second and emails a month (and, on the free plan, a day) it takes.
Anything it turns away stays saved and is tried again later. Needs:
    RESEND_API_KEY   secret
    NOTIFY_FROM      e.g. "Rifting Wrapped <noreply@alerts.riftingwrapped.com>"
                     (the domain must be verified in Resend)
Without RESEND_API_KEY nothing is sent; sign-ups wait (and expire after 14
days via the collection's TTL index).

Each sent email adds 1 to a count in the email-stats collection, per UTC hour
and match routing region, so the ops dashboard can chart emails sent. The
counts hold no address or player.
"""

import html
import logging
import os
import threading
import time
from datetime import datetime, timezone

import requests

from riot import get_routing_region

logger = logging.getLogger("notify")

DEFAULT_FROM = "Rifting Wrapped <noreply@alerts.riftingwrapped.com>"
DEFAULT_SITE_URL = "https://www.riftingwrapped.com"

READY_STATUSES = ("done", "done_with_errors")

# Resend takes 10 requests a second per account and refuses the rest. Sends are
# spaced well under that, counting every thread that sends.
SEND_GAP_SECONDS = 0.25
RATE_LIMIT_RETRIES = 3
MAX_RETRY_WAIT_SECONDS = 10
QUOTA_ERRORS = ("daily_quota_exceeded", "monthly_quota_exceeded")

_lock = threading.Lock()
_next_slot = 0.0                        # time.monotonic() when the next request may go
_sending = set()                        # sign-ups a thread is emailing right now


class QuotaExceeded(Exception):
    """Resend won't take any more emails until its quota resets."""


def _email_body(name: str, url: str, year: int, week_url: str):
    safe_name, safe_url = html.escape(name), html.escape(url, quote=True)
    safe_week_url = html.escape(week_url, quote=True)
    text = (
        f"Hi {name},\n\n"
        f"Your League of Legends year in review is ready:\n{url}\n\n"
        f"Or see just this week's games:\n{week_url}\n\n"
        "You're getting this because you asked to be emailed when it finished. "
        "This is the only email we'll send, and we've now deleted your address.\n\n"
        "- Rifting Wrapped"
    )
    body = f"""\
<div style="background:#0a0e14;padding:32px 16px;font-family:Inter,Segoe UI,Arial,sans-serif;color:#ffffff">
  <div style="max-width:480px;margin:0 auto;background:#141a21;border-radius:16px;padding:32px;border-left:6px solid #c52184">
    <p style="margin:0 0 8px;color:#e0428f;font-size:13px;font-weight:700;letter-spacing:.08em">RIFTING WRAPPED {year}</p>
    <h1 style="margin:0 0 16px;font-size:26px;line-height:1.2">{safe_name}, your Wrapped is ready</h1>
    <p style="margin:0 0 24px;color:#9DA3A6;font-size:16px;line-height:1.5">
      Your League of Legends year in review is done: top champions, hours played, your best and worst games, and more.
    </p>
    <a href="{safe_url}" style="display:inline-block;background:#c52184;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">See your Wrapped</a>
    <p style="margin:16px 0 0;font-size:14px;line-height:1.5">
      <a href="{safe_week_url}" style="color:#e0428f;text-decoration:underline">Or see just this week's games</a>
    </p>
    <p style="margin:28px 0 0;color:#9DA3A6;font-size:12px;line-height:1.5">
      You asked to be emailed when this finished. This is the only email we'll send, and your address has now been deleted.
    </p>
  </div>
</div>"""
    return text, body


def _wait_for_slot():
    global _next_slot
    with _lock:
        now = time.monotonic()
        slot = max(now, _next_slot)
        _next_slot = slot + SEND_GAP_SECONDS
    time.sleep(slot - now)


def _error_name(resp) -> str:
    # Only Resend's error code is logged: this repository's run logs are public,
    # and an error message could repeat the address.
    try:
        return str(resp.json().get("name") or "unknown")
    except (ValueError, AttributeError):
        return "unknown"


def _retry_wait(resp) -> float:
    try:
        seconds = float(resp.headers.get("retry-after"))
    except (TypeError, ValueError):
        seconds = 1.0
    return min(max(seconds, 0.0), MAX_RETRY_WAIT_SECONDS)


def _send(api_key: str, to: str, subject: str, text: str, body: str) -> bool:
    for attempt in range(RATE_LIMIT_RETRIES + 1):
        _wait_for_slot()
        resp = requests.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {api_key}"},
            json={"from": os.getenv("NOTIFY_FROM") or DEFAULT_FROM, "to": [to], "subject": subject, "text": text, "html": body},
            timeout=15,
        )
        if resp.status_code < 400:
            return True
        error = _error_name(resp)
        if error in QUOTA_ERRORS:
            raise QuotaExceeded(error)
        if resp.status_code != 429 or attempt == RATE_LIMIT_RETRIES:
            break
        time.sleep(_retry_wait(resp))
    logger.warning("Ready email failed (%s %s)", resp.status_code, error)
    return False


def _count_sent(db, region):
    """Add one to this hour's sent-email count for the player's routing region. Never raises."""
    try:
        hour = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        routing = get_routing_region(region or "NA1")
        db["email-stats"].update_one(
            {"_id": f"{hour.strftime('%Y-%m-%dT%H')}|{routing}"},
            {"$inc": {"sent": 1}, "$setOnInsert": {"hour": hour, "routing": routing}},
            upsert=True,
        )
    except Exception:
        logger.exception("Couldn't count a sent ready email")


def send_ready_emails(db, puuid=None):
    """
    Email everyone waiting on a player whose Wrapped is now ready (just
    `puuid`, or every waiting sign-up when None), deleting each address once
    sent. Failures are left in place and retried by the consumer's next sweep.
    Safe to call from several threads at once. Never raises - a notification problem must not stop match processing.
    """
    try:
        notifications = db["ready-notifications"]
        query = {"puuid": puuid} if puuid else {}
        pending = list(notifications.find(query))
        if not pending:
            return
        # Read at call time: the consumer loads .env after importing this module.
        api_key = os.getenv("RESEND_API_KEY")
        if not api_key:
            logger.info("%d ready email(s) waiting; RESEND_API_KEY not set, not sending", len(pending))
            return

        players = db["tracked-players"]
        for sub in pending:
            player = players.find_one({"puuid": sub["puuid"]}, {"status": 1, "displayName": 1, "region": 1})
            if not player:
                notifications.delete_one({"_id": sub["_id"]})   # player was removed
                continue
            if player.get("status") not in READY_STATUSES:
                continue

            year = sub.get("year")
            site_url = os.getenv("SITE_URL") or DEFAULT_SITE_URL
            utm = "utm_source=ready_email&utm_medium=email&utm_campaign=wrap_ready"
            url = f"{site_url}/player/{sub['puuid']}?year={year}&{utm}"
            week_url = f"{site_url}/player/{sub['puuid']}/week?{utm}&utm_content=week"
            name = player.get("displayName") or "Summoner"
            text, body = _email_body(name, url, year, week_url)
            with _lock:
                if sub["_id"] in _sending:
                    continue
                _sending.add(sub["_id"])
            try:
                # Another thread may have emailed it since the list was read.
                if not notifications.find_one({"_id": sub["_id"]}, {"_id": 1}):
                    continue
                try:
                    sent = _send(api_key, sub["email"], f"Your Rifting Wrapped {year} is ready", text, body)
                except requests.RequestException as e:
                    logger.warning("Ready email failed: %s", type(e).__name__)
                    sent = False
                if sent:
                    notifications.delete_one({"_id": sub["_id"]})
                    _count_sent(db, player.get("region"))
                    logger.info("Sent ready email for player %s", sub["puuid"])
            finally:
                with _lock:
                    _sending.discard(sub["_id"])
    except QuotaExceeded as e:
        logger.warning("Resend quota used up (%s); the remaining emails will be tried later", e)
    except Exception:
        logger.exception("send_ready_emails failed")
