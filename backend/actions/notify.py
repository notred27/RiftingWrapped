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


# The email in each site language (src/resources/locales.tsx), chosen by the
# language of the page the visitor signed up on. {name} and {year} are filled in.
EMAIL_TEXT = {
    "en": {
        "subject": "Your Rifting Wrapped {year} is ready",
        "hi": "Hi {name},",
        "heading": "{name}, your Wrapped is ready",
        "ready": "Your League of Legends year in review is ready:",
        "intro": "Your League of Legends year in review is done: top champions, hours played, your best and worst games, and more.",
        "button": "See your Wrapped",
        "week": "Or see just this week's games",
        "why": "You asked to be emailed when this finished. This is the only email we'll send, and your address has now been deleted.",
    },
    "es": {
        "subject": "Tu Rifting Wrapped {year} está listo",
        "hi": "Hola, {name}:",
        "heading": "{name}, tu Wrapped está listo",
        "ready": "Tu resumen del año en League of Legends está listo:",
        "intro": "Tu resumen del año en League of Legends está terminado: campeones favoritos, horas jugadas, tus mejores y peores partidas, y más.",
        "button": "Ver tu Wrapped",
        "week": "O mira solo las partidas de esta semana",
        "why": "Pediste que te avisáramos por correo cuando terminara. Es el único correo que te enviaremos, y ya borramos tu dirección.",
    },
    "pt": {
        "subject": "Seu Rifting Wrapped {year} está pronto",
        "hi": "Olá, {name}!",
        "heading": "{name}, seu Wrapped está pronto",
        "ready": "Sua retrospectiva do ano no League of Legends está pronta:",
        "intro": "Sua retrospectiva do ano no League of Legends está pronta: campeões mais jogados, horas jogadas, suas melhores e piores partidas, e mais.",
        "button": "Ver seu Wrapped",
        "week": "Ou veja só as partidas desta semana",
        "why": "Você pediu um e-mail quando ficasse pronto. Este é o único e-mail que enviaremos, e seu endereço já foi apagado.",
    },
    "vi": {
        "subject": "Rifting Wrapped {year} của bạn đã sẵn sàng",
        "hi": "Chào {name},",
        "heading": "{name}, Wrapped của bạn đã sẵn sàng",
        "ready": "Bản tổng kết năm Liên Minh Huyền Thoại của bạn đã sẵn sàng:",
        "intro": "Bản tổng kết năm Liên Minh Huyền Thoại của bạn đã xong: tướng chơi nhiều nhất, số giờ đã chơi, trận hay nhất và tệ nhất, và nhiều hơn nữa.",
        "button": "Xem Wrapped của bạn",
        "week": "Hoặc chỉ xem các trận tuần này",
        "why": "Bạn đã yêu cầu nhận email khi bản tổng kết hoàn tất. Đây là email duy nhất chúng tôi gửi, và địa chỉ của bạn đã được xóa.",
    },
    "ko": {
        "subject": "{year} Rifting Wrapped가 준비됐어요",
        "hi": "{name}님, 안녕하세요.",
        "heading": "{name}님, Wrapped가 준비됐어요",
        "ready": "리그 오브 레전드 연말결산이 준비됐어요:",
        "intro": "리그 오브 레전드 연말결산이 완성됐어요: 모스트 챔피언, 플레이 시간, 최고와 최악의 게임 등을 확인해 보세요.",
        "button": "내 Wrapped 보기",
        "week": "이번 주 게임만 보기",
        "why": "완료되면 이메일을 받겠다고 요청하셨어요. 이 이메일이 유일한 이메일이며, 이메일 주소는 이제 삭제되었어요.",
    },
}
HTML_LANG = {"en": "en", "es": "es", "pt": "pt-BR", "vi": "vi", "ko": "ko"}


def _email_text(lang) -> dict:
    return EMAIL_TEXT.get(lang) or EMAIL_TEXT["en"]


def _email_body(name: str, url: str, year: int, week_url: str, lang: str = "en"):
    t = _email_text(lang)
    safe_name, safe_url = html.escape(name), html.escape(url, quote=True)
    safe_week_url = html.escape(week_url, quote=True)
    esc = {k: html.escape(v) for k, v in t.items()}
    text = (
        f"{t['hi'].format(name=name)}\n\n"
        f"{t['ready']}\n{url}\n\n"
        f"{t['week']}:\n{week_url}\n\n"
        f"{t['why']}\n\n"
        "- Rifting Wrapped"
    )
    body = f"""\
<div lang="{HTML_LANG.get(lang, 'en')}" style="background:#0a0e14;padding:32px 16px;font-family:Inter,Segoe UI,Arial,sans-serif;color:#ffffff">
  <div style="max-width:480px;margin:0 auto;background:#141a21;border-radius:16px;padding:32px;border-left:6px solid #c52184">
    <p style="margin:0 0 8px;color:#e0428f;font-size:13px;font-weight:700;letter-spacing:.08em">RIFTING WRAPPED {year}</p>
    <h1 style="margin:0 0 16px;font-size:26px;line-height:1.2">{esc['heading'].format(name=safe_name)}</h1>
    <p style="margin:0 0 24px;color:#9DA3A6;font-size:16px;line-height:1.5">
      {esc['intro']}
    </p>
    <a href="{safe_url}" style="display:inline-block;background:#c52184;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">{esc['button']}</a>
    <p style="margin:16px 0 0;font-size:14px;line-height:1.5">
      <a href="{safe_week_url}" style="color:#e0428f;text-decoration:underline">{esc['week']}</a>
    </p>
    <p style="margin:28px 0 0;color:#9DA3A6;font-size:12px;line-height:1.5">
      {esc['why']}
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
            lang = sub.get("lang") or "en"   # sign-ups from before emails were translated have none
            text, body = _email_body(name, url, year, week_url, lang)
            with _lock:
                if sub["_id"] in _sending:
                    continue
                _sending.add(sub["_id"])
            try:
                # Another thread may have emailed it since the list was read.
                if not notifications.find_one({"_id": sub["_id"]}, {"_id": 1}):
                    continue
                try:
                    sent = _send(api_key, sub["email"], _email_text(lang)["subject"].format(year=year), text, body)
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
