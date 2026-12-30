from flask import Flask, Response, request, render_template, abort, redirect
from flask import jsonify
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address
from werkzeug.middleware.proxy_fix import ProxyFix
import hmac
import secrets
import logging
import requests
from pymongo import MongoClient
from pymongo.errors import PyMongoError
from werkzeug.exceptions import HTTPException
from itsdangerous import BadSignature, URLSafeTimedSerializer
import os
import re
import threading
import time
from urllib.parse import quote
from datetime import datetime, timedelta, timezone
from math import ceil, floor
from collections import OrderedDict

from share_image import render_share_image, render_week_image
from share_text import HTML_LANG, LANGS, lang_or_en, text as share_text, week_label as share_week_label
from stat_fields import F, P, expand
from name_filter import has_link, is_offensive
from leaderboards import BOARD_MIN_GAMES, LEADERBOARD_MIN_GAMES, build_leaderboards, cached_leaderboards

app = Flask(__name__, template_folder='./templates')
CORS(app)

app.config['CORS_HEADERS'] = 'Content-Type'

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
logger = logging.getLogger("api")

# Render puts proxies in front of the app, so the TCP peer is a proxy, not the
# visitor. ProxyFix takes the client address from X-Forwarded-For instead,
# trusting this many proxy hops. Only the fallback for client_address() below:
# how many hops Render adds isn't something we can count on.
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=int(os.getenv("TRUSTED_PROXY_HOPS", "2")))


def client_address() -> str:
    """
    The visitor's IP, which the rate limits are keyed on. Cloudflare, in front
    of Render, puts it in CF-Connecting-IP. Counting X-Forwarded-For hops
    instead picked a proxy's address: with 1 and again with 2, many visitors
    shared a rate-limit bucket and sign-ups got 429s once it filled.
    """
    return request.headers.get("CF-Connecting-IP") or get_remote_address()


# Rate limiting, keyed by client IP. Only expensive or sensitive routes are
# limited (see the decorators below); the read-only stats routes are not.
# Counters live in memory, per gunicorn worker - fine for a single instance.
# With several workers or instances, point RATE_LIMIT_STORAGE_URI at Redis.
limiter = Limiter(
    key_func=client_address,
    app=app,
    storage_uri=os.getenv("RATE_LIMIT_STORAGE_URI", "memory://"),
    headers_enabled=True,   # X-RateLimit-* and Retry-After headers on responses
)

# Each sign-up costs several Riot API calls and starts a GitHub Actions run, so
# a script hammering this endpoint would burn the shared Riot quota and Actions
# minutes and block real sign-ups. Real visitors sign up once or twice.
SIGNUP_RATE_LIMIT = os.getenv("SIGNUP_RATE_LIMIT", "5 per minute;20 per hour;50 per day")


MONGO_URI = os.getenv("MONGO_URI")
client = MongoClient(MONGO_URI)

DB_NAME = "rifting-wrapped"
db = client[DB_NAME]

# Global player collection 
player_collection = db["tracked-players"]

# The year new player registrations get written to. This is a server-side deployment setting
WRAP_YEAR = int(os.getenv("WRAP_YEAR", "2026"))
FIRST_WRAP_YEAR = 2025   # the first Wrapped; older share links still ask for it


def get_matches_collection(year: int):
    """Return the matches collection for a given wrap year, e.g. matches-25 for 2025."""
    yy = year % 100
    return db[f"matches-{yy:02d}"]


def get_player_locations_collection(year: int):
    """Per-player kill/death heatmap grids for a wrap year, e.g. player-locations-26."""
    return db[f"player-locations-{year % 100:02d}"]


GRID_SIZE = 40   # cells per side of the kill/death grid; keep in step with backend/actions/match_doc.py


def completed_matches(puuid: str) -> dict:
    """
    $match filter for a player's processed matches - the ones that have stats.

    A match collection also holds queue placeholders ({matchId, puuid, status})
    for matches still waiting to be processed, plus some from older runs that
    never finished. Matching on puuid alone counted those as games: per-game
    averages came out too low and /champs returned a null champion. Checking
    for stats (rather than status == "done") also covers 2025-era documents,
    which were written with no status field at all.
    """
    return {"puuid": puuid, "stats": {"$exists": True}}


def require_year_param() -> int:
    """
    Every match-data route needs to know which year's match collection to
    query. Missing or non-integer `year` is a client error (400), not a 404 --
    distinguishing "you forgot a required param" from "that player/year has
    no data." Routes that only touch the global player collection do not
    need this.
    """
    year_param = request.args.get('year', type=int)
    if year_param is None:
        abort(400, description="Missing or invalid `year` query parameter (expected an integer, e.g. ?year=2025)")
    # Some caches are keyed by year, so an unchecked year would let anyone grow them without limit.
    if not FIRST_WRAP_YEAR <= year_param <= WRAP_YEAR:
        abort(400, description=f"`year` must be between {FIRST_WRAP_YEAR} and {WRAP_YEAR}")
    return year_param


# ----------------------------------------------------------------------------
# Global error handlers
# ----------------------------------------------------------------------------
@app.errorhandler(PyMongoError)
def handle_db_error(e):
    # Log the details; don't send them to the browser - pymongo errors can
    # include cluster hostnames and other connection details.
    logger.exception("Database error on %s %s", request.method, request.path)
    return jsonify({"error": "Internal Server Error", "message": "A database error occurred. Please try again later."}), 500


@app.errorhandler(HTTPException)
def handle_http_exception(e):
    if e.code == 429:
        # Lets you confirm in Render's logs that the limiter sees real visitor
        # IPs: blocked requests from different visitors should show different
        # client addresses (see client_address).
        logger.warning("Rate limited %s %s: client=%s X-Forwarded-For=%r",
                       request.method, request.path, client_address(),
                       request.environ.get("HTTP_X_FORWARDED_FOR"))
    return jsonify({"error": e.name, "message": e.description}), e.code



try:
    LOL_VERSION = requests.get("https://ddragon.leagueoflegends.com/api/versions.json", timeout=10).json()[0]
    print(f"Using LoL version: {LOL_VERSION}")
except Exception:
    LOL_VERSION = None
    print("Warning: couldn't fetch ddragon version at startup.")


# Riot merged the Philippines and Thailand servers into SG2: ph2/th2.api.riotgames.com
# no longer resolve, so every sign-up on them failed with a 502. Old links and
# saved region choices may still send them; treat them as SG2.
MERGED_REGIONS = {"PH2": "SG2", "TH2": "SG2"}


# Helper translation for regions
def get_routing_region(region: str) -> str:
    region = (region or "").upper()

    americas = {"NA1", "BR1", "LA1", "LA2", "OC1"}
    europe = {"EUN1", "EUW1", "TR1", "RU", "ME1"}
    asia = {"KR", "JP1", "SG2", "TW2", "VN2", "PH2", "TH2"}

    if region in americas:
        return "americas"
    elif region in europe:
        return "europe"
    elif region in asia:
        return "asia"
    else:
        return "unknown"


### ======================= GENERAL ======================= ###

@app.route('/health', methods=['GET'])
def health():
    return jsonify({
        "status": "ok",
        "message": "Server is up"
    }), 200


### ======================= ACCOUNT ======================= ###


@app.route('/users/count', methods=['GET'])
def get_user_count():
    count = player_collection.count_documents({})
    return jsonify({"count": count}), 200


SEARCH_DEFAULT_LIMIT = 5
SEARCH_MAX_LIMIT = 10
SEARCH_MAX_QUERY_LEN = 30     # a Riot ID is at most 16 + "#" + 5 characters


@app.route('/users/search', methods=['GET'])
@limiter.limit("120 per minute")
def search_users():
    """
    The search box's autocomplete: up to `limit` tracked players whose name
    starts with `q` (case-insensitive), shortest names first so an exact match
    leads. "Name#Ta" matches that name exactly and tags starting with "Ta".

    shortcut: an anchored case-insensitive regex can't use an index, so this
    scans tracked-players - a few ms at a few thousand players. Past ~100k,
    store a lowercased name and range-query an index on it.
    """
    q = (request.args.get("q") or "").strip()[:SEARCH_MAX_QUERY_LEN]
    limit = max(1, min(request.args.get("limit", default=SEARCH_DEFAULT_LIMIT, type=int) or SEARCH_DEFAULT_LIMIT,
                       SEARCH_MAX_LIMIT))
    name, has_tag, tag = q.partition("#")
    name = name.strip()
    if not name:
        return jsonify([]), 200

    match = {"displayName": {"$regex": f"^{re.escape(name)}{'$' if has_tag else ''}", "$options": "i"}}
    if tag.strip():
        match["tag"] = {"$regex": f"^{re.escape(tag.strip())}", "$options": "i"}

    players = list(player_collection.aggregate([
        {"$match": match},
        {"$addFields": {"_len": {"$strLenCP": "$displayName"}}},
        {"$sort": {"_len": 1, "displayName": 1}},
        {"$limit": limit},
        {"$project": {"_id": 0, "displayName": 1, "tag": 1, "region": 1, "icon": 1}},
    ]))
    return jsonify(players), 200


# ----------------------------------------------------------------------------
# Queue position for players waiting on their first Wrapped
# ----------------------------------------------------------------------------
QUEUE_CACHE_SECONDS = 15          # the waiting page polls; one snapshot serves everyone
THROUGHPUT_WINDOW = timedelta(hours=6)
# With a backlog, the next consumer run starts within a minute of the last and
# spends nearly all its time processing, so wall-clock speed is only just under
# the processing speed the consumer measures.
QUEUE_EFFICIENCY = 0.97
QUEUE_END = datetime(9999, 1, 1, tzinfo=timezone.utc)
_queue_cache = {}                 # year -> (built_at, snapshot)
# match-v5 routing regions: the consumer runs one line per group. Must match
# MATCH_ROUTING in backend/actions/riot.py (unlike get_routing_region above,
# which is for account-v1 and has no "sea").
MATCH_ROUTING = {
    "americas": {"NA1", "BR1", "LA1", "LA2"},
    "europe": {"EUN1", "EUW1", "TR1", "RU", "ME1"},
    "asia": {"KR", "JP1"},
    "sea": {"SG2", "OC1", "TW2", "VN2", "PH2", "TH2"},
}


# Older games saved for later: nobody is waiting on them. Must match
# PRIORITY_BACKFILL in backend/actions/match_doc.py.
PRIORITY_BACKFILL = 2


def match_routing(region) -> str:
    """Which consumer line a queued match is in; a missing region counts as NA1 (americas), as in the consumer."""
    region = (region or "").upper()
    return next((r for r, platforms in MATCH_ROUTING.items() if region in platforms), "americas")


def _queue_snapshot(year: int) -> dict:
    """
    Everyone with queued matches, in the order the consumer will process them,
    plus recent processing speed, per routing region (each has its own
    consumer, CONSUMER_ROUTING). Must match the consumer's order:
    QUEUE_SORT in backend/actions/match_doc.py (priority, then queue time,
    then puuid).
    """
    cached = _queue_cache.get(year)
    if cached and time.time() - cached[0] < QUEUE_CACHE_SECONDS:
        return cached[1]

    rows = list(get_matches_collection(year).aggregate([
        {"$match": {"status": {"$in": ["pending", "processing"]}, "priority": {"$ne": PRIORITY_BACKFILL}}},
        {"$group": {
            "_id": "$puuid",
            "remaining": {"$sum": 1},
            "priority": {"$min": {"$ifNull": ["$priority", 0]}},
            # Unstamped legacy entries go to the back, as the consumer's
            # recover_stuck_work stamps them with the current time.
            "queuedAt": {"$min": {"$ifNull": ["$created_at", QUEUE_END]}},
            "region": {"$first": "$region"},
        }},
        {"$sort": {"priority": 1, "queuedAt": 1, "_id": 1}},
    ]))

    # Matches per second while each region's consumer is actually working.
    # Runs with no routing (or "all") processed every region in one line, so
    # they count for every group.
    since = datetime.now(timezone.utc) - THROUGHPUT_WINDOW
    stats = {s["_id"]: s for s in db["consumer-runs"].aggregate([
        {"$match": {"year": year, "finished_at": {"$gte": since}, "processed": {"$gt": 0}}},
        {"$group": {"_id": {"$ifNull": ["$routing", "all"]},
                    "processed": {"$sum": "$processed"}, "busy": {"$sum": "$busy_seconds"}}},
    ])}
    rate = {}
    for routing in MATCH_ROUTING:
        runs = [s for s in (stats.get(routing), stats.get("all")) if s]
        busy = sum(s["busy"] for s in runs)
        rate[routing] = sum(s["processed"] for s in runs) / busy * QUEUE_EFFICIENCY if busy > 0 else None

    order = {routing: [] for routing in MATCH_ROUTING}
    for r in rows:
        order[match_routing(r.get("region"))].append(r["_id"])
    snapshot = {
        "order": order,                                   # routing -> puuids in queue order
        "routing": {r["_id"]: match_routing(r.get("region")) for r in rows},
        "remaining": {r["_id"]: r["remaining"] for r in rows},
        "rate": rate,                                     # routing -> matches/s or None
    }
    _queue_cache[year] = (time.time(), snapshot)
    return snapshot


@app.route('/users/<puuid>/queue', methods=['GET'])
def get_queue_position(puuid):
    """
    Where a player's matches are in the processing queue, for the waiting
    page: how many players and matches are ahead, how many of theirs are
    left, and an estimated wait (null when there isn't enough recent
    processing history to estimate one).
    """
    year_param = require_year_param()
    snap = _queue_snapshot(year_param)

    if puuid not in snap["remaining"]:
        return jsonify({"inQueue": False}), 200

    # Only players in the same routing region's line are ahead of this one.
    routing = snap["routing"][puuid]
    order = snap["order"][routing]
    rate = snap["rate"][routing]
    index = order.index(puuid)
    matches_ahead = sum(snap["remaining"][p] for p in order[:index])
    remaining = snap["remaining"][puuid]

    estimated_minutes = None
    if rate:
        estimated_minutes = max(1, ceil((matches_ahead + remaining) / rate / 60))

    return jsonify({
        "inQueue": True,
        "position": index + 1,              # 1 = being processed now / next
        "playersAhead": index,
        "matchesAhead": matches_ahead,
        "remaining": remaining,
        "queueLength": len(order),
        "estimatedMinutes": estimated_minutes,
    }), 200


# "Email me when my Wrapped is ready" sign-ups. Each address is used for one
# email and then deleted (by the match consumer, backend/actions/notify.py);
# the TTL index clears any that are never sent. Never returned by the API.
notify_collection = db["ready-notifications"]
NOTIFY_RETENTION = timedelta(days=14)
email_stats_collection = db["email-stats"]       # hourly counts, shared with backend/actions/notify.py
email_returns_collection = db["email-returns"]   # {_id: puuid, at}: the first visit from a player's ready email
EMAIL_RETURN_RETENTION = timedelta(days=30)
MAX_NOTIFY_PER_PLAYER = 3
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
_notify_indexes_ready = False


def _ensure_notify_indexes():
    global _notify_indexes_ready
    if _notify_indexes_ready:
        return
    notify_collection.create_index([("puuid", 1), ("email", 1)], unique=True, name="puuid_email")
    notify_collection.create_index("created_at", expireAfterSeconds=int(NOTIFY_RETENTION.total_seconds()), name="expire")
    email_returns_collection.create_index("at", expireAfterSeconds=int(EMAIL_RETURN_RETENTION.total_seconds()), name="expire")
    _notify_indexes_ready = True


def _count_email_signup(region):
    """Add one to this hour's email sign-up count. Never raises: the sign-up is already saved."""
    try:
        hour = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        routing = match_routing(region)
        email_stats_collection.update_one(
            {"_id": f"{hour.strftime('%Y-%m-%dT%H')}|{routing}"},
            {"$inc": {"signups": 1}, "$setOnInsert": {"hour": hour, "routing": routing}},
            upsert=True,
        )
    except Exception:
        app.logger.exception("Couldn't count an email sign-up")


@app.route('/users/<puuid>/notify', methods=['POST'])
@limiter.limit("5 per hour;20 per day", error_message="Too many requests. Try again later.")
def request_ready_email(puuid):
    """Ask for one email when this player's Wrapped finishes processing."""
    body = request.get_json(silent=True) or request.form
    email = (body.get("email") or "").strip().lower()
    lang = lang_or_en(body.get("lang"))   # the email is written in the language of the page they signed up on
    year_param = request.args.get("year", type=int) or WRAP_YEAR

    if len(email) > 254 or not EMAIL_RE.match(email):
        return jsonify({"error": "Bad Request", "message": "Please enter a valid email address."}), 400

    player = player_collection.find_one({"puuid": puuid}, {"status": 1, "region": 1})
    if not player:
        return jsonify({"error": "Not Found", "message": "Player not found."}), 404
    if player.get("status") in ("done", "done_with_errors"):
        return jsonify({"ready": True}), 200

    _ensure_notify_indexes()
    if notify_collection.count_documents({"puuid": puuid}) >= MAX_NOTIFY_PER_PLAYER:
        return jsonify({"error": "Too Many Requests", "message": "This player already has the maximum number of email sign-ups."}), 429

    result = notify_collection.update_one(
        {"puuid": puuid, "email": email},
        {"$set": {"lang": lang}, "$setOnInsert": {"year": year_param, "created_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    if result.upserted_id is not None:   # not a repeat of the same sign-up
        _count_email_signup(player.get("region"))
    return jsonify({"subscribed": True}), 200


@app.route('/users/<puuid>/email-return', methods=['POST'])
@limiter.limit("60 per hour")
def record_email_return(puuid):
    """Someone opened this player's page from the ready email. Only the first visit is kept."""
    if not player_collection.find_one({"puuid": puuid}, {"_id": 1}):
        abort(404, description="Player not found.")
    _ensure_notify_indexes()
    email_returns_collection.update_one(
        {"_id": puuid}, {"$setOnInsert": {"at": datetime.now(timezone.utc)}}, upsert=True)
    return "", 204


@app.route('/users/<puuid>', methods=['GET'])
def get_user_info(puuid):
    result = player_collection.find_one({"puuid": puuid}, {"_id": 0})
    if not result:
        abort(404, description=f"No user found with puuid `{puuid}`")

    return jsonify(result), 200


@app.route('/users/by-riot-id/<displayName>/<tag>/<region>', methods=['GET'])
def get_user_info_by_name(displayName, tag, region):
    region = MERGED_REGIONS.get(region.strip().upper(), region)
    query = {
        "displayName": {"$regex": f"^{re.escape(displayName)}$", "$options": "i"},
        "tag": {"$regex": f"^{re.escape(tag)}$", "$options": "i"},
        "region": {"$regex": f"^{re.escape(region)}$", "$options": "i"},
    }

    result = player_collection.find_one(query, {"_id": 0})
    if not result:
        abort(404, description=f"No user found with displayName `{displayName}`, tag `{tag}`, and region `{region}`")

    return jsonify(result), 200


MAX_DISPLAYNAME_LEN = 20
MAX_TAG_LEN = 6
RIOT_TIMEOUT = 5  # seconds
GITHUB_TIMEOUT = 10  # seconds; a dispatch that times out deletes the new player, so be patient


RIOT_RETRIES = 2          # extra attempts after a 429 or 5xx
RIOT_RETRY_MAX_WAIT = 4   # seconds: the longest Retry-After worth waiting out
RIOT_RETRY_BUDGET = 8     # seconds of waiting per Riot call, in total


def riot_get(url, riot_key):
    """GET a Riot URL, retrying on a rate limit (429) or a 5xx.

    The Actions workers share this Riot key, so short 429 bursts are normal;
    failing the sign-up on the first one turned them into lost registrations.
    We wait out Riot's Retry-After when it's short and retry up to twice. A long
    Retry-After (the key's 2-minute window is used up) isn't worth holding a
    worker for: give up at once and let the visitor try again.
    Network errors are not retried: two 5s timeouts per call would push the
    whole sign-up past gunicorn's 30s worker timeout.
    """
    waited = 0
    for attempt in range(RIOT_RETRIES + 1):
        r = requests.get(url, headers={"X-Riot-Token": riot_key}, timeout=RIOT_TIMEOUT)
        if not (r.status_code == 429 or r.status_code >= 500) or attempt == RIOT_RETRIES:
            return r
        retry_after = r.headers.get("Retry-After", "")
        wait = int(retry_after) if retry_after.isdigit() else 1
        if wait > RIOT_RETRY_MAX_WAIT or waited + wait > RIOT_RETRY_BUDGET:
            return r
        time.sleep(wait)
        waited += wait
    return r


# Where to look when an account isn't on the server the visitor picked: the other
# servers sharing its Riot routing, most-played first.
NEARBY_SERVERS = {
    "americas": ["NA1", "LA2", "LA1", "BR1", "OC1"],
    "europe": ["EUW1", "EUN1", "TR1", "ME1", "RU"],
    "asia": ["SG2", "VN2", "TW2", "KR", "JP1"],
}
REGION_SEARCH_BUDGET = 10   # seconds: the sign-up must stay well inside gunicorn's 30s


def _find_player_server(puuid, picked, riot_key):
    """(server, summoner response) for the nearby server the account is on, or None.

    One attempt per server and no retries: a busy or unreachable server is
    skipped, and the search stops once its time budget is spent.
    """
    started = time.monotonic()
    for server in NEARBY_SERVERS.get(get_routing_region(picked), []):
        if server == picked:
            continue
        if time.monotonic() - started > REGION_SEARCH_BUDGET:
            break
        try:
            r = requests.get(
                f"https://{server.lower()}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/{puuid}",
                headers={"X-Riot-Token": riot_key}, timeout=RIOT_TIMEOUT,
            )
        except requests.RequestException:
            continue
        if r.status_code == 200:
            return server, r
    return None


def riot_error(r, what):
    """Response for a Riot call that came back neither 200 nor 404."""
    logger.warning("Riot %s returned %s: %s", what, r.status_code, r.text[:200])
    if r.status_code == 429:
        # retryAfter: when Riot says this key may call again, so the site can retry on its own.
        retry_after = r.headers.get("Retry-After", "")
        return jsonify({
            "error": "Service Unavailable", "code": "riot_busy",
            "message": "Riot's servers are busy right now. Please try again in a minute.",
            "retryAfter": min(int(retry_after), 120) if retry_after.isdigit() else None,
        }), 503
    return jsonify({"error": "Bad Gateway", "message": "Riot API encountered an error"}), 502

# user_producer.py's sign-up groups: each has one producer run at a time.
SIGNUP_GROUPS = {
    **dict.fromkeys(["NA1", "BR1", "LA1", "LA2"], "americas"),
    **dict.fromkeys(["EUN1", "EUW1", "TR1", "RU", "ME1"], "europe"),
    **dict.fromkeys(["KR", "JP1", "SG2", "OC1", "TW2", "VN2", "PH2", "TH2"], "asia"),
}

# A run takes at least this long to start working, so a sign-up within this
# window of the last dispatch is still picked up by it. Spares GitHub one
# dispatch per sign-up when thousands arrive at once.
DISPATCH_GAP_SECONDS = 15
_last_dispatch = {}
_dispatch_lock = threading.Lock()


def _dispatch_soon(key: str, workflow: str, inputs=None) -> bool:
    """Dispatch `workflow` unless `key` was dispatched in the last few seconds."""
    now = time.monotonic()
    with _dispatch_lock:
        if now - _last_dispatch.get(key, float("-inf")) < DISPATCH_GAP_SECONDS:
            return False
        _last_dispatch[key] = now
    if _dispatch_workflow(workflow, inputs):
        return True
    with _dispatch_lock:
        _last_dispatch.pop(key, None)    # failed: let the next sign-up try again at once
    return False


def _dispatch_workflow(workflow: str, inputs=None) -> bool:
    """Start a GitHub Actions workflow on master. True if GitHub accepted it."""
    try:
        resp = requests.post(
            f"https://api.github.com/repos/notred27/RiftingWrapped/actions/workflows/{workflow}/dispatches",
            headers={"Accept": "application/vnd.github+json", "Authorization": f"Bearer {os.getenv('GITHUB_TOKEN')}"},
            json={"ref": "master", **({"inputs": inputs} if inputs else {})},
            timeout=GITHUB_TIMEOUT,
        )
    except requests.RequestException:
        logger.exception("Failed to trigger %s", workflow)
        return False
    if resp.status_code != 204:
        logger.error("Failed to trigger %s: %s %s", workflow, resp.status_code, resp.text[:200])
    return resp.status_code == 204


@app.route('/users', methods=['POST'])
@limiter.limit(
    SIGNUP_RATE_LIMIT,
    error_message="Too many sign-up attempts from your network. Please wait a few minutes and try again.",
)
def add_by_display_name():
    if 'displayName' not in request.form or 'tag' not in request.form:
        return {"msg": "Payload is missing displayName or tag"}, 400

    displayName = request.form.get('displayName')
    tag = request.form.get('tag')
    region = request.form.get('region')

    if not (displayName and tag and region):
        return jsonify({"error": "Bad Request", "message": "Must provide a valid RIOT account displayName, tag, AND region"}), 400

    if len(displayName) > MAX_DISPLAYNAME_LEN or len(tag) > MAX_TAG_LEN:
        return jsonify({"error": "Bad Request", "message": "displayName or tag too long"}), 400

    displayName = displayName.strip()
    tag = tag.strip()
    region = region.strip().upper()
    region = MERGED_REGIONS.get(region, region)

    # Reject garbage regions before spending a Riot API call on them.
    VALID_REGIONS = {
        "NA1", "BR1", "LA1", "LA2", "EUN1", "EUW1", "TR1", "RU", "ME1",
        "KR", "JP1", "SG2", "OC1", "TW2", "VN2", "PH2", "TH2",
    }
    if region not in VALID_REGIONS:
        return jsonify({"error": "Bad Request", "message": f"Unknown region '{region}'"}), 400

    riot_key = os.getenv("RIOT_API_KEY")
    if not riot_key:
        logger.error("Missing RIOT_API_KEY in environment")
        return jsonify({"error": "Server Misconfiguration", "message": "Riot API key missing"}), 500

    # quote() the name and tag: they're user input going into a URL path, and
    # a '/' or '?' in a name would otherwise change which Riot endpoint we call.
    riot_url = (
        f'https://{get_routing_region(region)}.api.riotgames.com'
        f'/riot/account/v1/accounts/by-riot-id/{quote(displayName, safe="")}/{quote(tag, safe="")}'
    )

    try:
        r = riot_get(riot_url, riot_key)
    except requests.RequestException:
        logger.exception("Riot account lookup failed for %s#%s (%s)", displayName, tag, region)
        return jsonify({"error": "Bad Gateway", "message": "Failed to contact Riot API"}), 502

    if r.status_code == 404:
        return jsonify({"error": "Not Found", "code": "no_riot_id", "message": "User not found on Riot's servers"}), 404

    if r.status_code != 200:
        return riot_error(r, "account lookup")

    try:
        riot_data = r.json()
        puuid = riot_data["puuid"]
        # Riot's lookup ignores case, so store its spelling ("Faker"), not what was typed ("faker").
        displayName = riot_data.get("gameName") or displayName
        tag = riot_data.get("tagLine") or tag
    except (ValueError, KeyError):
        logger.exception("Unexpected Riot account response for %s#%s (%s)", displayName, tag, region)
        return jsonify({"error": "Bad Gateway", "message": "Riot API returned an unexpected response"}), 502

    return _register_player(puuid, displayName, tag, region, riot_key)


def _register_player(puuid, displayName, tag, region, riot_key):
    """Sign up a Riot account we already know the puuid of: by Riot ID (above) or Riot sign-in."""
    # Confirm the account actually lives on the region the user selected.
    summoner_check_url = f'https://{region.lower()}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/{puuid}'
    try:
        sr = riot_get(summoner_check_url, riot_key)
    except requests.RequestException:
        logger.exception("Riot summoner check failed for %s (%s)", puuid, region)
        return jsonify({"error": "Bad Gateway", "message": "Failed to contact Riot API"}), 502

    corrected_from = None
    if sr.status_code == 404:
        # The Riot ID exists, so the region is wrong: most often LAS players
        # picking LA1, or Latin American players leaving it on NA. Sign them up
        # where they actually play instead of turning them away.
        found = _find_player_server(puuid, region, riot_key)
        if not found:
            return jsonify({
                "error": "Not Found", "code": "wrong_region",
                "message": f"{displayName}#{tag} was found, but has no League account on '{region}' or the servers near it. Double-check your region."
            }), 404
        corrected_from = region
        region, sr = found
        logger.info("Region corrected for %s: %s -> %s", puuid, corrected_from, region)

    if sr.status_code != 200:
        return riot_error(sr, "summoner check")

    # The summoner check carries level and icon: save them now, so the producer
    # (player_init.yaml) needn't ask Riot again.
    try:
        summoner = sr.json() or {}
    except ValueError:
        summoner = {}
    profile = {}
    if summoner.get("summonerLevel"):
        profile["level"] = summoner["summonerLevel"]
    if LOL_VERSION and summoner.get("profileIconId") is not None:
        profile["icon"] = f"https://ddragon.leagueoflegends.com/cdn/{LOL_VERSION}/img/profileicon/{summoner['profileIconId']}.png"

    existing = player_collection.find_one({"puuid": puuid}, {"_id": 0})
    # A failed player gets another go: otherwise "search again" (what the
    # failed page tells them to do) could never get past this 409.
    if existing and existing.get("status") != "failed":
        # Same account under a new Riot ID (or a region transfer): store the new
        # name so looking it up works, instead of a 409 the client can't resolve.
        current = {"displayName": displayName, "tag": tag, "region": region}
        if any(existing.get(k) != v for k, v in current.items()):
            # name_seen_at: the hourly scraper won't overwrite this with an older match's name.
            player_collection.update_one({"puuid": puuid}, {"$set": {**current, "name_seen_at": datetime.now(timezone.utc)}})
            logger.info("Renamed %s#%s to %s#%s (%s)", existing.get("displayName"), existing.get("tag"), displayName, tag, region)
            existing = {**existing, **current}
        return jsonify({"error": "Conflict", "message": "User exists", "user": existing}), 409

    user_doc = {
        "$set": {
            "displayName": displayName,
            "tag": tag,
            "puuid": puuid,
            "region": region,
            **profile,
            "name_seen_at": datetime.now(timezone.utc),
            "status": "starting",
            # The consumer fails players left in "starting" too long (the run never started).
            "updated_at": datetime.now(timezone.utc),
        },
        "$unset": {"error": ""},
    }

    result = player_collection.update_one({"puuid": puuid}, user_doc, upsert=True)

    # The producer run for this player's group takes every "starting" player in
    # it, so a refused or skipped dispatch loses no one: the next sign-up's run,
    # or player_init.yaml's schedule, picks them up.
    group = SIGNUP_GROUPS.get(region, "asia")
    if _dispatch_soon(f"player_init:{group}", "player_init.yaml", {"group": group}):
        logger.info("Sign-up run started for %s", group)
    # GitHub runs the consumer's */10 schedule only every few hours, leaving
    # gaps where nothing processes the queue. Start one now; if a run is
    # already going, its concurrency group just queues one more behind it.
    _dispatch_soon("match_consumer", "match_consumer.yaml")

    status_code = 201 if result.upserted_id else 200
    message = "User created successfully" if result.upserted_id else "User updated successfully"

    return jsonify({
        "puuid": puuid,
        "region": region,
        "corrected_from": corrected_from,
        "status": "starting",
        "matched_count": result.matched_count,
        "modified_count": result.modified_count,
        "upserted_id": str(result.upserted_id) if result.upserted_id else None,
        "message": message
    }), status_code


### ===================== RIOT SIGN-IN (RSO) ===================== ###
#
# "Sign in with Riot" is another way to sign up: Riot tells us which account is
# signing in, so there's no Riot ID to type. The browser sends us the one-time
# code from Riot's redirect; we trade it for an access token, ask Riot whose
# account it is, register that account and forget the token. Nothing is kept
# in a session or a cookie: there is no "logged in" state on the site.

RSO_CLIENT_ID = os.getenv("RSO_CLIENT_ID", "")
RSO_CLIENT_SECRET = os.getenv("RSO_CLIENT_SECRET", "")
# Redirect URIs registered for the RSO client, comma-separated. The browser says
# which one it used (the token request must repeat it exactly); only these pass.
RSO_REDIRECT_URIS = {u.strip() for u in os.getenv(
    "RSO_REDIRECT_URIS", "https://www.riftingwrapped.com/auth/riot/callback").split(",") if u.strip()}
RSO_TOKEN_URL = "https://auth.riotgames.com/token"
MAX_RSO_CODE_LEN = 2048

# A Riot sign-in also starts a Rifting Wrapped session: a token signed with
# SESSION_SECRET that names the signed-in player, which the site keeps in local
# storage and sends back as "Authorization: Bearer <token>". It's not a cookie
# because the API and the site are on different domains, where browsers block
# cookies. Friends boards need one: you create and join them as yourself.
SESSION_SECRET = os.getenv("SESSION_SECRET", "")
SESSION_DAYS = 90
_session_signer = URLSafeTimedSerializer(SESSION_SECRET, salt="rw-session") if SESSION_SECRET else None


def _session_token(puuid: str):
    return _session_signer.dumps({"p": puuid}) if _session_signer else None


def signed_in_puuid() -> str:
    """The puuid of the player whose session token came with the request; 401 without a valid one."""
    header = request.headers.get("Authorization", "")
    token = header[7:].strip() if header.startswith("Bearer ") else ""
    if not (token and _session_signer):
        abort(401, description="Sign in with Riot first.")
    try:
        data = _session_signer.loads(token, max_age=SESSION_DAYS * 24 * 3600)
        return str(data["p"])
    except (BadSignature, KeyError, TypeError):
        abort(401, description="Your sign-in has expired. Please sign in with Riot again.")


@app.route('/auth/riot', methods=['POST'])
@limiter.limit(
    SIGNUP_RATE_LIMIT,
    error_message="Too many sign-up attempts from your network. Please wait a few minutes and try again.",
)
def sign_in_with_riot():
    body = request.get_json(silent=True) or {}
    code = body.get("code")
    redirect_uri = body.get("redirect_uri")
    region_hint = MERGED_REGIONS.get(str(body.get("region") or "").upper(), str(body.get("region") or "").upper())

    if not isinstance(code, str) or not code or len(code) > MAX_RSO_CODE_LEN:
        return jsonify({"error": "Bad Request", "message": "Missing sign-in code"}), 400
    if redirect_uri not in RSO_REDIRECT_URIS:
        return jsonify({"error": "Bad Request", "message": "Unknown redirect URI"}), 400

    riot_key = os.getenv("RIOT_API_KEY")
    if not (RSO_CLIENT_ID and RSO_CLIENT_SECRET and riot_key):
        logger.error("Riot sign-in is missing RSO_CLIENT_ID, RSO_CLIENT_SECRET or RIOT_API_KEY")
        return jsonify({"error": "Server Misconfiguration", "message": "Riot sign-in isn't set up"}), 500

    try:
        tr = requests.post(
            RSO_TOKEN_URL,
            auth=(RSO_CLIENT_ID, RSO_CLIENT_SECRET),
            data={"grant_type": "authorization_code", "code": code, "redirect_uri": redirect_uri},
            timeout=RIOT_TIMEOUT,
        )
    except requests.RequestException:
        logger.exception("Riot sign-in token request failed")
        return jsonify({"error": "Bad Gateway", "message": "Failed to contact Riot sign-in"}), 502
    if tr.status_code in (400, 401):
        # Used, expired or forged codes. Don't log the body: it may echo the code.
        logger.info("Riot sign-in code refused: %s", tr.status_code)
        return jsonify({"error": "Unauthorized", "message": "Riot sign-in expired. Please try again."}), 401
    if tr.status_code != 200:
        logger.warning("Riot sign-in token request returned %s", tr.status_code)
        return jsonify({"error": "Bad Gateway", "message": "Riot sign-in encountered an error"}), 502
    try:
        access_token = tr.json()["access_token"]
    except (ValueError, KeyError, TypeError):
        return jsonify({"error": "Bad Gateway", "message": "Riot sign-in returned an unexpected response"}), 502

    # Whose account signed in. Any routing host serves account-v1.
    try:
        ar = requests.get(
            "https://americas.api.riotgames.com/riot/account/v1/accounts/me",
            headers={"Authorization": f"Bearer {access_token}"}, timeout=RIOT_TIMEOUT,
        )
    except requests.RequestException:
        logger.exception("Riot sign-in account lookup failed")
        return jsonify({"error": "Bad Gateway", "message": "Failed to contact Riot API"}), 502
    if ar.status_code != 200:
        return riot_error(ar, "sign-in account lookup")
    try:
        account = ar.json()
        puuid = account["puuid"]
        displayName = account.get("gameName") or ""
        tag = account.get("tagLine") or ""
    except (ValueError, KeyError, TypeError):
        return jsonify({"error": "Bad Gateway", "message": "Riot API returned an unexpected response"}), 502
    if not (displayName and tag):
        return jsonify({"error": "Not Found", "message": "This Riot account has no Riot ID yet."}), 404

    # Which League server the account plays on. If Riot can't say, fall back to
    # the region picked on the page; _register_player corrects it within its
    # routing region anyway.
    region = None
    try:
        rr = riot_get(f"https://americas.api.riotgames.com/riot/account/v1/region/by-game/lol/by-puuid/{puuid}", riot_key)
        if rr.status_code == 200:
            raw = str(rr.json().get("region") or "").upper()   # e.g. "na1"
            region = MERGED_REGIONS.get(raw, raw) or None
    except (requests.RequestException, ValueError, AttributeError):
        logger.warning("Riot sign-in region lookup failed for %s", puuid)
    if region not in SIGNUP_GROUPS:
        region = region_hint if region_hint in SIGNUP_GROUPS else None
    if not region:
        return jsonify({"error": "Not Found", "message": "We couldn't tell which League server you play on. Please pick your region and search by Riot ID."}), 404

    res, status = _register_player(puuid, displayName, tag, region, riot_key)
    if status in (200, 201, 409):
        res_body = res.get_json() or {}
        saved = player_collection.find_one({"puuid": puuid}, {"_id": 0, "icon": 1}) or {}
        res_body.update({"puuid": puuid, "displayName": displayName, "tag": tag, "icon": saved.get("icon"),
                         "session": _session_token(puuid)})
        return jsonify(res_body), status
    return res, status


ADMIN_API_KEY = os.getenv("RIFTING_WRAPPED_ADMIN_KEY")

def require_admin_key():
    # Header only: a key in the query string ends up in access logs and history.
    api_key = request.headers.get("X-API-Key") or ""
    if not ADMIN_API_KEY or not hmac.compare_digest(api_key.encode(), ADMIN_API_KEY.encode()):
        abort(401, description="Unauthorized")


@app.route('/users/<puuid>', methods=['DELETE'])
@limiter.limit("20 per hour", error_message="Too many delete requests. Try again later.")  # slows admin-key guessing
def delete_by_puuid(puuid):
    """
    Deletion now needs an explicit `scope` because player identity and match
    data no longer live in the same per-year database:

      - scope=year (default): delete only this year's matches, keep the
        global player record intact (e.g. wiping a bad 2024 backfill without
        de-registering the player).
      - scope=all: delete every year's matches and grids AND the global
        player record, fully removing the player.
    """
    require_admin_key()
    year_param = require_year_param()

    scope = request.args.get("scope", default="year")
    if scope not in ("year", "all"):
        abort(400, description="`scope` must be `year` or `all`")

    if scope == "all":
        names = db.list_collection_names()
        match_colls = [db[n] for n in names if n.startswith("matches-")]
        grid_colls = [db[n] for n in names if n.startswith("player-locations-")]
    else:
        match_colls = [get_matches_collection(year_param)]
        grid_colls = [get_player_locations_collection(year_param)]

    match_count = sum(c.count_documents({"puuid": puuid}) for c in match_colls)
    user_doc = player_collection.find_one({"puuid": puuid}, {"_id": 1, "displayName": 1, "tag": 1})

    if not user_doc and match_count == 0:
        return jsonify({"error": "Not Found", "message": "No user or matches found"}), 404

    # Try to get confirmation
    confirm_raw = request.args.get("confirm")
    if confirm_raw is None:
        confirm = (request.get_json(silent=True) or {}).get("confirm")
    else:
        confirm = confirm_raw.lower() in ("1", "true", "yes")

    if not confirm:
        return jsonify({
            "puuid": puuid,
            "user_exists": bool(user_doc),
            "user_preview": {"displayName": user_doc.get("displayName"), "tag": user_doc.get("tag")} if user_doc else None,
            "num_matches_to_delete": match_count,
            "scope": scope,
            "will_delete_player_record": scope == "all",
            "message": "Re-run with ?confirm=true to perform deletion"
        }), 200

    deleted_matches = sum(c.delete_many({"puuid": puuid}).deleted_count for c in match_colls)
    for c in grid_colls:
        c.delete_one({"_id": puuid})

    user_deleted_count = 0
    if scope == "all":
        user = player_collection.delete_one({"puuid": puuid})
        user_deleted_count = user.deleted_count
        notify_collection.delete_many({"puuid": puuid})   # pending "ready" email sign-ups
        email_returns_collection.delete_one({"_id": puuid})

    # 200, not 204 -- a 204 response must not carry a body.
    return jsonify({
        "puuid": puuid,
        "numUserDeleted": user_deleted_count,
        "numMatchesDeleted": deleted_matches,
        "scope": scope,
        "status": "success" if (deleted_matches > 0 or user_deleted_count > 0) else "no matches found"
    }), 200


### ======================= GET ======================= ###
@app.route('/champs/<puuid>', methods=['GET'])
def get_champ_counts(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": completed_matches(puuid)},
        {"$group": {
            "_id": F("champion"),
            "count": {"$sum": 1},
        }},
        {"$sort": {"count": -1}}
    ]

    results = list(matches_collection.aggregate(pipeline))
    for doc in results:
        doc['champion'] = doc.pop('_id')

    return jsonify(results)


@app.route('/matchesByDate/<puuid>', methods=['GET'])
def get_game_dates(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": completed_matches(puuid)},
        {"$addFields": {"gameDate": {"$toDate": "$matchInfo.gameCreated"}}},
        {"$addFields": {"dateString": {"$dateToString": {"format": "%Y-%m-%d", "date": "$gameDate"}}}},
        {
            "$group": {
                "_id": {
                    "year": {"$year": "$gameDate"},
                    "month": {"$month": "$gameDate"},
                    "date": "$dateString"
                },
                "dailyMatchCount": {"$sum": 1}
            }
        },
        {
            "$group": {
                "_id": {"year": "$_id.year", "month": "$_id.month"},
                "totalMatches": {"$sum": "$dailyMatchCount"},
                "uniqueDays": {"$sum": 1}
            }
        },
        {"$sort": {"_id.year": 1, "_id.month": 1}}
    ]


    results = list(matches_collection.aggregate(pipeline))
    return jsonify(results)


@app.route('/damage/<puuid>', methods=['GET'])
def get_damage(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": completed_matches(puuid)},
        {"$group": {
            "_id": puuid,
            "magicDamageTaken": {"$sum": F("magicDamageTaken")},
            "physicalDamageTaken": {"$sum": F("physicalDamageTaken")},
            "trueDamageTaken": {"$sum": F("trueDamageTaken")},

            "magicDamageDealt": {"$sum": F("magicDamageDealt")},
            "physicalDamageDealt": {"$sum": F("physicalDamageDealt")},
            "trueDamageDealt": {"$sum": F("trueDamageDealt")},

            "avgTaken": {"$avg": {"$add": [F("magicDamageTaken"), F("physicalDamageTaken"), F("trueDamageTaken")]}},
            "avgDealt": {"$avg": {"$add": [F("magicDamageDealt"), F("physicalDamageDealt"), F("trueDamageDealt")]}},
            "timeCC": {"$sum": F("timeCCingOthers")},
        }},
    ]

    results = list(matches_collection.aggregate(pipeline))
    return jsonify(results)


@app.route('/forfeit/<puuid>', methods=['GET'])
def get_forfeit(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": completed_matches(puuid)},
        {"$group": {
            "_id": puuid,
            "numGames": {"$sum": 1},
            "numSurrenders": {"$sum": {"$cond": [F("gameEndedInSurrender"), 1, 0]}},
            "numSurrendersWon": {"$sum": {"$cond": [{"$and": [F("gameEndedInSurrender"), F("win")]}, 1, 0]}},
            "gamesEndingBefore16": {"$sum": {"$cond": [{"$and": [F("gameEndedInSurrender"), {"$lt": ["$matchInfo.gameDuration", 960]}]}, 1, 0]}},
            "totalSurrenderTime": {"$sum": {"$cond": [F("gameEndedInSurrender"), "$matchInfo.gameDuration", 0]}},
            "totalNonSurrenderTime": {"$sum": {"$cond": [F("gameEndedInSurrender"), 0, "$matchInfo.gameDuration"]}},
        }},
    ]

    results = list(matches_collection.aggregate(pipeline))
    return jsonify(results)


@app.route('/objectives/<puuid>', methods=['GET'])
def get_objectives(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": completed_matches(puuid)},
        {"$group": {
            "_id": puuid,
            "numGames": {"$sum": 1},
            "barons": {"$sum": F("epicMonsters.barons")},
            "dragons": {"$sum": F("epicMonsters.dragons")},
            "riftHeralds": {"$sum": F("epicMonsters.riftHeralds")},
            "voidGrubs": {"$sum": F("epicMonsters.voidGrubs")},
            "atakhans": {"$sum": F("epicMonsters.atakhan")},
            "towers": {"$sum": F("turretKills")},
            "inhibitors": {"$sum": F("inhibitors")}
        }},
    ]

    results = list(matches_collection.aggregate(pipeline))
    return jsonify(results)


@app.route('/role/<puuid>', methods=['GET'])
def get_role(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": completed_matches(puuid)},
        {"$group": {
            "_id": F("position"),
            "count": {"$sum": 1},
            "winsInRole": {"$sum": {"$cond": [F("win"), 1, 0]}},
        }},
    ]

    results = list(matches_collection.aggregate(pipeline))
    return jsonify(results)


@app.route('/matchTotals/<puuid>', methods=['GET'])
def get_matchTotals(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": completed_matches(puuid)},
        {
            "$group": {
                "_id": puuid,
                "numGames": {"$sum": 1},
                "totalKills": {"$sum": F("kills")},
                "totalDeaths": {"$sum": F("deaths")},
                "totalTimeDead": {"$sum": F("timeSpentDead")},
                "totalKillingSprees": {"$sum": F("killingSprees")},
                "totalTowerTakedowns": {"$sum": F("towerTakedowns")},
                "positiveWR": {
                    "$sum": {
                        "$cond": [
                            {"$and": [
                                {"$gte": [{"$add": [F("kills"), F("assists")]}, F("deaths")]},
                                {"$eq": [F("win"), True]}
                            ]},
                            1, 0
                        ]
                    }
                },
                "negativeWR": {
                    "$sum": {
                        "$cond": [
                            {"$and": [
                                {"$lt": [{"$add": [F("kills"), F("assists")]}, F("deaths")]},
                                {"$eq": [F("win"), True]}
                            ]},
                            1, 0
                        ]
                    }
                },
                "totalPositiveGames": {
                    "$sum": {"$cond": [{"$gte": [{"$add": [F("kills"), F("assists")]}, F("deaths")]}, 1, 0]}
                },
                "totalNegativeGames": {
                    "$sum": {"$cond": [{"$lt": [{"$add": [F("kills"), F("assists")]}, F("deaths")]}, 1, 0]}
                },
            }
        },
    ]

    results = list(matches_collection.aggregate(pipeline))
    return jsonify(results)


ALLOWED_GAME_STATS = {
    'kills': P("kills"),
    'deaths': P("deaths"),
    'assists': P("assists")
}

MAX_GAMES_LIMIT = 10

@app.route('/highestStatGames/<puuid>', methods=['GET'])
def get_highest_games(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    stat = request.args.get('stat', default='kills', type=str).lower()
    limit = request.args.get('limit', default=5, type=int)

    if stat not in ALLOWED_GAME_STATS:
        abort(400, description=f"Invalid stat. Allowed: {', '.join(ALLOWED_GAME_STATS.keys())}")

    limit = max(1, min(limit, MAX_GAMES_LIMIT))
    sort_field = ALLOWED_GAME_STATS[stat]

    pipeline = [
        {"$match": completed_matches(puuid)},
        {"$sort": {sort_field: -1, "matchInfo.gameDuration": -1}},
        {"$limit": limit}
    ]

    results = list(matches_collection.aggregate(pipeline))

    if not results:
        exists = matches_collection.find_one({"puuid": puuid})
        if not exists:
            abort(404, description=f"No user found with puuid `{puuid}` for year {year_param}")
        abort(422, description="No data available for this stat")

    for doc in results:
        if '_id' in doc:
            doc['_id'] = str(doc['_id'])
        doc['stats'] = expand(doc.get('stats'))   # stored with short names (stat_fields.py)

    return jsonify(results)


@app.route('/killFrequency/<puuid>', methods=['GET'])
def get_kill_frequency(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        # `$type: "number"` excludes matches with a missing/null/corrupted
        # kills field at the database level, instead of letting a single bad
        # record crash max() below with a None-vs-int comparison.
        {"$match": {"puuid": puuid, P("kills"): {"$type": "number"}}},
        {"$group": {"_id": F("kills"), "count": {"$sum": 1}}}
    ]

    results = list(matches_collection.aggregate(pipeline))
    if not results:
        return jsonify([])

    max_kills = max(0, max(doc['_id'] for doc in results))
    freq_array = [0] * (max_kills + 1)
    for doc in results:
        if 0 <= doc['_id'] <= max_kills:
            freq_array[doc['_id']] = doc['count']

    return jsonify(freq_array)


@app.route('/deathFrequency/<puuid>', methods=['GET'])
def get_death_frequency(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": {"puuid": puuid, P("deaths"): {"$type": "number"}}},
        {"$group": {"_id": F("deaths"), "count": {"$sum": 1}}}
    ]

    results = list(matches_collection.aggregate(pipeline))
    if not results:
        return jsonify([])

    max_deaths = max(0, max(doc['_id'] for doc in results))
    freq_array = [0] * (max_deaths + 1)
    for doc in results:
        if 0 <= doc['_id'] <= max_deaths:
            freq_array[doc['_id']] = doc['count']

    return jsonify(freq_array)


@app.route('/kda/<puuid>', methods=['GET'])
def get_kda_extremes(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    # Skip remakes (they end around 3-4 minutes): a 0/0/0 remake isn't anyone's worst game.
    base_pipeline = [{"$match": {**completed_matches(puuid), "matchInfo.gameDuration": {"$gte": 300}}}]

    best_kda_pipeline = base_pipeline + [
        {"$sort": {P("kda"): -1, "matchInfo.gameDuration": -1}},
        {"$limit": 1}
    ]
    worst_kda_pipeline = base_pipeline + [
        {"$sort": {P("kda"): 1, "matchInfo.gameDuration": -1}},
        {"$limit": 1}
    ]

    best_kda = list(matches_collection.aggregate(best_kda_pipeline))
    worst_kda = list(matches_collection.aggregate(worst_kda_pipeline))

    def convert_id(doc):
        if "_id" in doc:
            doc["_id"] = str(doc["_id"])
        if "stats" in doc:
            doc["stats"] = expand(doc["stats"])   # stored with short names (stat_fields.py)
        return doc

    return jsonify({
        "bestKDA": convert_id(best_kda[0]) if best_kda else {},
        "worstKDA": convert_id(worst_kda[0]) if worst_kda else {}
    })


@app.route('/mapEvents/<puuid>', methods=['GET'])
def get_map_events(puuid):
    year_param = require_year_param()

    # Kill/death counts per cell of a grid over the map, kept per player in
    # player-locations-YY (see backend/actions/match_doc.py). Cell = row * grid
    # + col; only cells with at least one event are present.
    grid_doc = get_player_locations_collection(year_param).find_one({"_id": puuid}) or {}

    return jsonify({
        "grid": grid_doc.get("grid", GRID_SIZE),
        "kills": grid_doc.get("kills", {}),
        "deaths": grid_doc.get("deaths", {}),
    })


@app.route('/cs/<puuid>', methods=['GET'])
def get_cs_extremes(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    base_pipeline = [
        {"$match": completed_matches(puuid)},
        {"$addFields": {"totalCs": {"$add": [F("cs"), F("jungleCs")]}}}
    ]

    best_cs_pipeline = base_pipeline + [
        {"$match": {"queueId": {"$in": [400, 420, 430, 440, 480]}}},
        {"$sort": {"totalCs": -1}},
        {"$limit": 3}
    ]

    worst_cs_pipeline = base_pipeline + [
        {"$match": {
            "queueId": {"$in": [400, 420, 430, 440, 480]},
            "matchInfo.gameDuration": {"$gte": 900}
        }},
        {"$sort": {"totalCs": 1}},
        {"$limit": 3}
    ]

    cs_stats_pipeline = base_pipeline + [
        {
            "$group": {
                "_id": None,
                "numGames": {"$sum": 1},
                "totalMinions": {"$sum": F("cs")},
                "totalJungleMinions": {"$sum": F("jungleCs")},
                "lowCsGames": {
                    "$sum": {
                        "$cond": [
                            {"$and": [
                                {"$lt": [{"$add": [F("cs"), F("jungleCs")]}, 100]},
                                {"$gt": ["$matchInfo.gameDuration", 900]},
                                {"$in": ["$queueId", [400, 420, 430, 440, 480]]}
                            ]},
                            1, 0
                        ]
                    }
                }
            }
        }
    ]

    def convert_id(results):
        for doc in results:
            if '_id' in doc:
                doc['_id'] = str(doc['_id'])
            if 'stats' in doc:
                doc['stats'] = expand(doc['stats'])   # stored with short names (stat_fields.py)
        return results

    best_cs = convert_id(list(matches_collection.aggregate(best_cs_pipeline)))
    worst_cs = convert_id(list(matches_collection.aggregate(worst_cs_pipeline)))
    other_stats = convert_id(list(matches_collection.aggregate(cs_stats_pipeline)))

    return jsonify({"bestCs": best_cs, "worstCs": worst_cs, "stats": other_stats})


@app.route('/pings/<puuid>', methods=['GET'])
def get_ping_sums(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": completed_matches(puuid)},
        {
            "$group": {
                "_id": puuid,
                "All In": {"$sum": F("pings.allInPings")},
                "Assist Me": {"$sum": F("pings.assistMePings")},
                "Command Ping": {"$sum": F("pings.commandPings")},
                "Enemy Missing": {"$sum": F("pings.enemyMissingPings")},
                "Enemy Vision": {"$sum": F("pings.enemyVisionPings")},
                "Get Back": {"$sum": F("pings.getBackPings")},
                "Need Vision": {"$sum": F("pings.needVisionPings")},
                "On My Way": {"$sum": F("pings.onMyWayPings")},
                "Push": {"$sum": F("pings.pushPings")},
            },
        },
        {"$project": {"_id": 0}}
    ]

    results = list(matches_collection.aggregate(pipeline))
    return jsonify(results)


@app.route('/totalStats/<puuid>', methods=['GET'])
def get_total_stats(puuid):
    year_param = require_year_param()
    matches_collection = get_matches_collection(year_param)

    pipeline = [
        {"$match": completed_matches(puuid)},
        {"$group": {
            "_id": puuid,
            "totalPlaytime": {"$sum": "$matchInfo.gameDuration"},
            "totalRankedTime": {"$sum": {"$cond": [{"$in": ["$queueId", [420, 440]]}, "$matchInfo.gameDuration", 0]}},
            "totalSummonersRift": {"$sum": {"$cond": [{"$in": ["$queueId", [400, 430, 480, 490]]}, "$matchInfo.gameDuration", 0]}},
            "totalRoamTime": {"$sum": {"$cond": [
                {"$gt": ["$matchInfo.gameDuration", 900]},
                {"$subtract": ["$matchInfo.gameDuration", 900]},
                0,
            ]}},
            "totalTimeDead": {"$sum": F("timeSpentDead")},
            "timeCCingOthers": {"$sum": F("timeCCingOthers")},
            "barons": {"$sum": F("epicMonsters.barons")},
            "dragons": {"$sum": F("epicMonsters.dragons")},
        }},
        {"$project": {"_id": 0}}
    ]

    results = list(matches_collection.aggregate(pipeline))
    return jsonify(results)


SITE_URL = os.getenv("SITE_URL", "https://www.riftingwrapped.com")
PUBLIC_API_URL = os.getenv("PUBLIC_API_URL", "https://riftingwrapped.onrender.com")

SHARE_IMAGE_CACHE_SECONDS = 60 * 60
SHARE_IMAGE_CACHE_SIZE = 100
_share_image_cache = OrderedDict()   # (puuid, year) -> (built_at, jpeg bytes)
# gunicorn runs threads (Procfile): OrderedDict reordering isn't safe from two
# threads at once. Held only around the cache, never the (slow) queries and render.
_share_image_lock = threading.Lock()


def _share_stats(puuid: str, year_param: int):
    """Headline numbers for a player's link preview image."""
    user = player_collection.find_one({"puuid": puuid}, {"_id": 0, "displayName": 1, "tag": 1, "matchCap": 1})
    if not user:
        return None

    matches_collection = get_matches_collection(year_param)
    totals = list(matches_collection.aggregate([
        {"$match": completed_matches(puuid)},
        {"$group": {
            "_id": None,
            "games": {"$sum": 1},
            "wins": {"$sum": {"$cond": [F("win"), 1, 0]}},
            "seconds": {"$sum": "$matchInfo.gameDuration"},
        }},
    ]))
    champ = list(matches_collection.aggregate([
        {"$match": completed_matches(puuid)},
        {"$group": {"_id": F("champion"), "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 1},
    ]))

    t = totals[0] if totals else {}
    return {
        "name": user.get("displayName"),
        "tag": user.get("tag"),
        "games": t.get("games", 0),
        "wins": t.get("wins", 0),
        "hours": floor(t.get("seconds", 0) / 3600),
        "champion": champ[0]["_id"] if champ else None,
        "championGames": champ[0]["count"] if champ else 0,
        "matchCap": user.get("matchCap"),     # set when older games were left out
    }


@app.route('/share/<puuid>/image.jpg')
@limiter.limit("60 per minute")
def share_image(puuid):
    """The link-preview image (og:image) for a player's share link."""
    year_param = require_year_param()
    lang = lang_or_en(request.args.get("lang"))
    key = (puuid, year_param, lang)

    with _share_image_lock:
        cached = _share_image_cache.get(key)
    if cached and time.time() - cached[0] < SHARE_IMAGE_CACHE_SECONDS:
        image = cached[1]
    else:
        stats = _share_stats(puuid, year_param)
        if stats is None:
            abort(404, description="User not found")
        image = render_share_image(stats, year_param, lang)
        with _share_image_lock:
            _share_image_cache[key] = (time.time(), image)
            _share_image_cache.move_to_end(key)
            while len(_share_image_cache) > SHARE_IMAGE_CACHE_SIZE:
                _share_image_cache.popitem(last=False)

    resp = Response(image, mimetype="image/jpeg")
    resp.headers["Cache-Control"] = f"public, max-age={SHARE_IMAGE_CACHE_SECONDS}"
    return resp


@app.route('/share/<puuid>')
@app.route('/share/<int:year>/<puuid>')
@app.route('/share/<int:year>/<puuid>/<lang>')
def share_page(puuid, year=None, lang="en"):
    """
    What a player's share link serves: link-preview tags for Discord/X/etc.
    (whose crawlers don't run JavaScript), then an immediate redirect to the
    Wrapped itself. The site proxies www.riftingwrapped.com/s/<year>/<puuid>
    here (an AWS Amplify rewrite) so shared links show the site's domain.
    The last part, when there, is the sharer's language (share_text.py) for
    the preview's text.
    """
    year_param = year or require_year_param()
    if lang not in LANGS:
        abort(404)
    data = _share_stats(puuid, year_param)
    player_url = f"{SITE_URL}/player/{puuid}?year={year_param}"
    if data is None:
        return redirect(SITE_URL, code=302)

    t = share_text(lang)
    name = data["name"]
    return render_template(
        'share.html',
        html_lang=HTML_LANG[lang],
        title=t["title"](name, year_param),
        description=t["description"](name, data["hours"], year_param, bool(data.get("matchCap"))),
        image_alt=t["image_alt"](name, year_param),
        opening=t["opening"](name),
        continue_text=t["continue"],
        share_url=f"{SITE_URL}/s/{year_param}/{puuid}" + (f"/{lang}" if lang != "en" else ""),
        player_url=player_url,
        redirect_url=f"{player_url}&from=share",
        image_url=f"{PUBLIC_API_URL}/share/{puuid}/image.jpg?year={year_param}" + (f"&lang={lang}" if lang != "en" else ""),
    )


# A weekly recap's share link names its week by the Monday it starts:
# /s/week/<puuid>/<YYYY-MM-DD>, proxied here like the year's /s/ links. The
# preview counts that Monday to Sunday in UTC; the page it opens uses the
# viewer's own time zone, so the two can differ by a few hours' games.
def _share_week_start(start: str) -> datetime:
    try:
        day = datetime.strptime(start, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        abort(404)
    this_monday = _week_start(0, timezone.utc)
    if day.weekday() != 0 or day > this_monday or day < this_monday - timedelta(weeks=WEEKLY_MAX_WEEKS_AGO):
        abort(404)
    return day


def _week_share_stats(puuid: str, start: datetime):
    """Headline numbers for a weekly recap's link preview."""
    user = player_collection.find_one({"puuid": puuid}, {"_id": 0, "displayName": 1, "tag": 1})
    if not user:
        return None
    games = _games_between(puuid, start, start + timedelta(weeks=1))
    totals = _week_totals(games)
    top = _week_details(games, start, timezone.utc)["topChamps"]
    return {
        "name": user.get("displayName"),
        "tag": user.get("tag"),
        "games": totals["games"],
        "wins": totals["wins"],
        "kda": totals["kda"],
        "hours": floor(totals["seconds"] / 3600),
        "champion": top[0]["champion"] if top else None,
        "championGames": top[0]["games"] if top else 0,
    }


def _week_label(start: datetime, lang: str = "en") -> str:
    """"Dec 14 – 20", "Nov 30 – Dec 6", "12월 14일~20일"."""
    return share_week_label(start, start + timedelta(days=6), lang)


@app.route('/share/week/<puuid>/<start>/image.jpg')
@limiter.limit("60 per minute")
def share_week_image(puuid, start):
    """The link-preview image (og:image) for a weekly recap's share link."""
    day = _share_week_start(start)
    lang = lang_or_en(request.args.get("lang"))
    key = ("week", puuid, start, lang)
    with _share_image_lock:
        cached = _share_image_cache.get(key)
    if cached and time.time() - cached[0] < SHARE_IMAGE_CACHE_SECONDS:
        image = cached[1]
    else:
        stats = _week_share_stats(puuid, day)
        if stats is None:
            abort(404, description="User not found")
        image = render_week_image(stats, _week_label(day, lang), lang)
        with _share_image_lock:
            _share_image_cache[key] = (time.time(), image)
            _share_image_cache.move_to_end(key)
            while len(_share_image_cache) > SHARE_IMAGE_CACHE_SIZE:
                _share_image_cache.popitem(last=False)

    resp = Response(image, mimetype="image/jpeg")
    resp.headers["Cache-Control"] = f"public, max-age={SHARE_IMAGE_CACHE_SECONDS}"
    return resp


@app.route('/share/week/<puuid>/<start>')
@app.route('/share/week/<puuid>/<start>/<lang>')
def share_week_page(puuid, start, lang="en"):
    """A weekly recap's share link: link-preview tags, then a redirect to that week. `lang` as for share_page."""
    if lang not in LANGS:
        abort(404)
    day = _share_week_start(start)
    weeks_ago = (_week_start(0, timezone.utc) - day).days // 7
    page_url = f"{SITE_URL}/player/{puuid}/week" + (f"?week={weeks_ago}" if weeks_ago else "")
    data = _week_share_stats(puuid, day)
    if data is None:
        return redirect(SITE_URL, code=302)

    t = share_text(lang)
    name, games, label = data["name"], data["games"], _week_label(day, lang)
    summary = t["week_summary"](name, games, data["wins"], label) if games else t["week_summary_empty"](name, label)
    suffix = f"/{lang}" if lang != "en" else ""
    return render_template(
        'share.html',
        html_lang=HTML_LANG[lang],
        title=t["week_title"](name, label),
        og_title=t["week_og_title"](name),
        description=f"{summary} {t['week_more']}",
        image_alt=t["week_image_alt"](name, label),
        opening=t["opening_week"](name),
        continue_text=t["continue"],
        share_url=f"{SITE_URL}/s/week/{puuid}/{start}{suffix}",
        player_url=page_url,
        redirect_url=page_url + ("&" if weeks_ago else "?") + "from=share",
        image_url=f"{PUBLIC_API_URL}/share/week/{puuid}/{start}/image.jpg" + (f"?lang={lang}" if lang != "en" else ""),
    )


@app.route("/get_card_preview/<puuid>", methods=['GET'])
def get_card_preview(puuid):
    year_param = require_year_param()
    data = _share_stats(puuid, year_param)
    if data is None:
        return {"msg": "User not found"}, 404

    return jsonify({
        "champName": data["champion"],
        "username": data["name"],
        "hoursPlayed": data["hours"],
        "matchCap": data.get("matchCap"),
    })




@app.route('/users/spotlight', methods=['GET'])
def get_spotlight_players():
    year_param = require_year_param()
    count = request.args.get('count', default=8, type=int)
    count = max(1, min(count, 10))

    cached = db["spotlight-cache"].find_one({"_id": f"spotlight-{year_param}"})
    if not cached or not cached.get("cards"):
        return jsonify([])

    import random
    return jsonify(random.sample(cached["cards"], min(count, len(cached["cards"]))))


# ----------------------------------------------------------------------------
# Leaderboards
# ----------------------------------------------------------------------------
# Top tracked players for this week (Monday to Sunday, UTC, since the board is
# the same for everyone) or a whole wrap year. Building one scans the match
# collection, so backend/actions/precompute_leaderboards.py stores them in
# leaderboard-cache (hourly from the match consumer, and the precompute
# workflow). If that copy is missing or stale (jobs down, new week, an older
# year) the board is built here and kept in memory.
LEADERBOARD_CACHE_SECONDS = int(os.getenv("LEADERBOARD_CACHE_SECONDS", "600"))
LEADERBOARD_PRECOMPUTED_MAX_AGE = timedelta(hours=6)    # refreshed hourly while the consumer runs; covers its gaps
_leaderboard_cache = {}           # (period, year) -> (built_at, payload)


@app.route('/leaderboards', methods=['GET'])
def get_leaderboards():
    """
    `period` is "week" (this week so far) or "year" (the wrap year in `year`).
    Returns the top players by games, hours, kills, win rate and KDA.
    """
    period = request.args.get("period", default="year")
    if period not in LEADERBOARD_MIN_GAMES:
        abort(400, description="`period` must be `week` or `year`")
    year = require_year_param() if period == "year" else WRAP_YEAR

    precomputed = cached_leaderboards(db, period, year, LEADERBOARD_PRECOMPUTED_MAX_AGE)
    if precomputed:
        return jsonify(precomputed)

    key = (period, year)
    cached = _leaderboard_cache.get(key)
    if cached and time.time() - cached[0] < LEADERBOARD_CACHE_SECONDS:
        return jsonify(cached[1])

    payload = build_leaderboards(db, period, year)
    _leaderboard_cache[key] = (time.time(), payload)
    return jsonify(payload)


# ----------------------------------------------------------------------------
# Friends boards
# ----------------------------------------------------------------------------
# A board is a list of members: {_id, owner, name, members: [puuid], created_at,
# last_viewed_at}. Its owner can name it (name_filter.py checks the name). The id is the invite link: anyone who has it can view the
# board, and signed-in players (Riot sign-in) can join it as themselves.
# Boards made before sign-in existed have no owner.
# Stats are worked out from the members' matches, cached a few minutes per board.
board_collection = db["boards"]
BOARD_MAX_MEMBERS = 50
BOARD_NAME_MAX = 40
BOARD_RETENTION = timedelta(days=180)         # boards nobody opens for this long are deleted
BOARD_ID_RE = re.compile(r"^[A-Za-z0-9_-]{8}$")
BOARD_CACHE_SECONDS = int(os.getenv("BOARD_CACHE_SECONDS", "300"))
_board_cache = {}                 # (board_id, period, year) -> (built_at, response); cleared on join
_board_indexes_ready = False


def _ensure_board_indexes():
    global _board_indexes_ready
    if _board_indexes_ready:
        return
    board_collection.create_index("last_viewed_at", expireAfterSeconds=int(BOARD_RETENTION.total_seconds()), name="expire")
    board_collection.create_index("members", name="members")      # a signed-in player's boards (/me)
    _board_indexes_ready = True


def _board_or_404(board_id: str) -> dict:
    board = board_collection.find_one({"_id": board_id}) if BOARD_ID_RE.match(board_id) else None
    if not board:
        abort(404, description="Board not found")
    return board


def _signed_in_tracked_puuid() -> str:
    """The signed-in player's puuid, if they're still tracked; 401/404 otherwise."""
    puuid = signed_in_puuid()
    if not player_collection.find_one({"puuid": puuid}, {"_id": 1}):
        abort(404, description="We don't track your account anymore. Please sign in with Riot again.")
    return puuid


def _board_name_from_body():
    """The board name in a JSON body, tidied: None for none or blank; 400 if it's not allowed."""
    raw = (request.get_json(silent=True) or {}).get("name")
    if raw is None:
        return None
    if not isinstance(raw, str):
        abort(400, description="`name` must be text")
    # Control and zero-width characters out (they'd hide words from the filter), runs of spaces in one.
    name = "".join(c for c in raw if c.isprintable() and c not in "\u200b\u200c\u200d\u2060\ufeff")
    name = " ".join(name.split())
    if not name:
        return None
    if len(name) > BOARD_NAME_MAX:
        abort(400, description=f"Board names can be at most {BOARD_NAME_MAX} characters.")
    if has_link(name):
        abort(400, description="Board names can't contain links.")
    if is_offensive(name):
        abort(400, description="That name isn't allowed. Please pick another one.")
    return name


def _drop_board_cache(board_id: str):
    for key in [k for k in list(_board_cache) if k[0] == board_id]:     # list(): other threads may add keys
        _board_cache.pop(key, None)


@app.route('/boards', methods=['POST'])
@limiter.limit("10 per hour;30 per day", error_message="Too many boards created. Try again later.")
def create_board():
    """New board, owned by the signed-in player and with them as its first member. Returns its id."""
    puuid = _signed_in_tracked_puuid()
    name = _board_name_from_body()
    _ensure_board_indexes()
    now = datetime.now(timezone.utc)
    board_id = secrets.token_urlsafe(6)          # 8 URL-safe characters
    board_collection.insert_one({"_id": board_id, "owner": puuid, "members": [puuid], "created_at": now, "last_viewed_at": now,
                                 **({"name": name} if name else {})})
    return jsonify({"id": board_id}), 201


@app.route('/boards/<board_id>', methods=['GET'])
def get_board(board_id):
    """A board's members and their rankings for `period` (week or year, as /leaderboards)."""
    period = request.args.get("period", default="year")
    if period not in BOARD_MIN_GAMES:
        abort(400, description="`period` must be `week` or `year`")
    year = require_year_param() if period == "year" else WRAP_YEAR
    key = (board_id, period, year)
    cached = _board_cache.get(key)
    if cached and time.time() - cached[0] < BOARD_CACHE_SECONDS:
        return jsonify(cached[1])

    board = _board_or_404(board_id)
    # Only refresh once a day: it just keeps the board from expiring, and a write per view adds up.
    now = datetime.now(timezone.utc)
    board_collection.update_one({"_id": board_id, "last_viewed_at": {"$lt": now - timedelta(days=1)}},
                                {"$set": {"last_viewed_at": now}})

    members = list(player_collection.find(
        {"puuid": {"$in": board["members"]}},
        {"_id": 0, "puuid": 1, "displayName": 1, "tag": 1, "region": 1, "icon": 1},
    ))
    payload = build_leaderboards(db, period, year, [m["puuid"] for m in members])
    response = {"id": board_id, "name": board.get("name"), "owner": board.get("owner"),
                "maxMembers": BOARD_MAX_MEMBERS, "members": members, **payload}
    if len(_board_cache) > 1000:      # shortcut: wholesale clear, fine at this traffic; use an LRU if boards grow
        _board_cache.clear()
    _board_cache[key] = (time.time(), response)
    return jsonify(response)


@app.route('/boards/<board_id>/join', methods=['POST'])
@limiter.limit("20 per hour", error_message="Too many requests. Try again later.")
def join_board(board_id):
    """Add the signed-in player to the board. Joining twice is a no-op."""
    puuid = _signed_in_tracked_puuid()
    board = _board_or_404(board_id)
    if puuid in board["members"]:
        return jsonify({"joined": True}), 200
    # Only matches while there's room, so two joins at once can't pass the cap.
    result = board_collection.update_one(
        {"_id": board_id, f"members.{BOARD_MAX_MEMBERS - 1}": {"$exists": False}},
        {"$addToSet": {"members": puuid}},
    )
    if result.matched_count == 0:
        return jsonify({"error": "Conflict", "message": f"This board is full ({BOARD_MAX_MEMBERS} players)."}), 409
    _drop_board_cache(board_id)
    return jsonify({"joined": True}), 200


@app.route('/boards/<board_id>/leave', methods=['POST'])
@limiter.limit("20 per hour", error_message="Too many requests. Try again later.")
def leave_board(board_id):
    """Take the signed-in player off the board. The board stays, even if it's left empty."""
    puuid = signed_in_puuid()
    _board_or_404(board_id)
    board_collection.update_one({"_id": board_id}, {"$pull": {"members": puuid}})
    _drop_board_cache(board_id)
    return jsonify({"joined": False}), 200


@app.route('/boards/<board_id>/name', methods=['POST'])
@limiter.limit("20 per hour", error_message="Too many renames. Try again later.")
def rename_board(board_id):
    """Set or clear (blank name) the board's name. Only its owner can."""
    puuid = signed_in_puuid()
    board = _board_or_404(board_id)
    if board.get("owner") != puuid:
        abort(403, description="Only the player who created this board can rename it.")
    name = _board_name_from_body()
    board_collection.update_one({"_id": board_id}, {"$set": {"name": name}} if name else {"$unset": {"name": ""}})
    _drop_board_cache(board_id)
    return jsonify({"name": name}), 200


ME_BOARDS_LIMIT = 50


@app.route('/me', methods=['GET'])
def get_me():
    """The signed-in player, and the friends boards they're on (newest first)."""
    puuid = signed_in_puuid()
    player = player_collection.find_one(
        {"puuid": puuid}, {"_id": 0, "puuid": 1, "displayName": 1, "tag": 1, "region": 1, "icon": 1, "status": 1})
    if not player:
        abort(404, description="We don't track your account anymore. Please sign in with Riot again.")

    boards = list(board_collection.find({"members": puuid}, {"owner": 1, "name": 1, "members": 1})
                  .sort("created_at", -1).limit(ME_BOARDS_LIMIT))
    # Label each board by its first few members, in one lookup for all boards.
    shown = {m for b in boards for m in b["members"][:3]}
    names = {p["puuid"]: p.get("displayName") for p in player_collection.find(
        {"puuid": {"$in": list(shown)}}, {"_id": 0, "puuid": 1, "displayName": 1})}
    return jsonify({
        "player": player,
        "boards": [{
            "id": b["_id"],
            "name": b.get("name"),
            "owner": b.get("owner") == puuid,
            "count": len(b["members"]),
            "names": [names[m] for m in b["members"][:3] if names.get(m)],
        } for b in boards],
    })


@app.route('/board-invite/<board_id>')
def board_invite_page(board_id):
    """
    What a board's invite link serves: link-preview tags ("Join Amy's board"),
    then a redirect to the board. Same idea as share_page: the site proxies
    www.riftingwrapped.com/b/<id> here with an AWS Amplify rewrite.
    """
    board_url = f"{SITE_URL}/leaderboards/{board_id}?ref=invite"
    board = board_collection.find_one({"_id": board_id}) if BOARD_ID_RE.match(board_id) else None
    if not board:
        return redirect(f"{SITE_URL}/leaderboards", code=302)

    first = player_collection.find_one({"puuid": board["members"][0]}, {"displayName": 1}) if board["members"] else None
    count = len(board["members"])
    if board.get("name"):
        title = f"Join {board['name']} on Rifting Wrapped"
    else:
        title = f"Join {first['displayName']}'s friends board" if first else "Join this friends board"
    players = f"{count} player{'' if count == 1 else 's'}" if count else "No one yet"
    description = f"{players} ranked by games, hours, kills, win rate and KDA. Sign in with Riot to join."
    return render_template(
        'board_invite.html',
        title=title,
        description=description,
        invite_url=f"{SITE_URL}/b/{board_id}",
        redirect_url=board_url,
        image_url=f"{SITE_URL}/android-chrome-512x512.png",
    )


# ----------------------------------------------------------------------------
# Weekly recap
# ----------------------------------------------------------------------------
# The yearly Wrapped is a once-a-year visit; this is the reason to come back
# every week. One calendar week (Monday to Sunday, in the viewer's time zone)
# of a player's games, compared with the week before, plus the running
# year-to-date totals and how many weeks in a row they've played.
#
# Weeks are cut in the viewer's local time so a Sunday-night game lands on
# Sunday. The client sends its UTC offset as `tz` (minutes, as JavaScript's
# Date.getTimezoneOffset() returns it: positive west of UTC). A fixed offset
# ignores DST changes inside the year, which only moves an hour's games.

WEEKLY_MAX_WEEKS_AGO = 60
WEEKLY_TOP_CHAMPS = 3


def _weekly_tz():
    offset = request.args.get("tz", default=0, type=int)
    if offset is None or not -14 * 60 <= offset <= 14 * 60:
        abort(400, description="`tz` must be a UTC offset in minutes between -840 and 840")
    tz = timezone(-timedelta(minutes=offset))
    sign = "-" if offset > 0 else "+"
    hours, minutes = divmod(abs(offset), 60)
    return tz, f"{sign}{hours:02d}:{minutes:02d}"     # Python tz, MongoDB timezone string


def _week_start(weeks_ago: int, tz) -> datetime:
    """Midnight on the Monday that starts the requested week, in `tz`."""
    now = datetime.now(tz)
    monday = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    return monday - timedelta(weeks=weeks_ago)


def _games_between(puuid: str, start: datetime, end: datetime) -> list:
    """A player's finished games in [start, end), oldest first, across wrap-year collections."""
    first = start.astimezone(timezone.utc).year
    last = (end - timedelta(microseconds=1)).astimezone(timezone.utc).year
    games = {}
    for year in range(first, last + 1):
        for doc in get_matches_collection(year).aggregate([
            {"$match": completed_matches(puuid)},
            {"$addFields": {"gameDate": {"$toDate": "$matchInfo.gameCreated"}}},
            {"$match": {"gameDate": {"$gte": start, "$lt": end}}},
            {"$project": {
                "_id": 0, "matchId": 1, "gameDate": 1,
                "duration": "$matchInfo.gameDuration",
                "champion": F("champion"),
                "kills": F("kills"), "deaths": F("deaths"), "assists": F("assists"),
                "win": F("win"), "kda": F("kda"),
            }},
        ]):
            # pymongo hands back naive datetimes (in UTC); make them aware so
            # they compare with the week boundaries.
            if doc["gameDate"].tzinfo is None:
                doc["gameDate"] = doc["gameDate"].replace(tzinfo=timezone.utc)
            games[doc["matchId"]] = doc
    return sorted(games.values(), key=lambda g: g["gameDate"])


def _week_totals(games: list) -> dict:
    kills = sum(g.get("kills") or 0 for g in games)
    deaths = sum(g.get("deaths") or 0 for g in games)
    assists = sum(g.get("assists") or 0 for g in games)
    return {
        "games": len(games),
        "wins": sum(1 for g in games if g.get("win")),
        "seconds": sum(g.get("duration") or 0 for g in games),
        "kills": kills,
        "deaths": deaths,
        "assists": assists,
        "kda": round((kills + assists) / max(1, deaths), 2),
    }


def _week_details(games: list, start: datetime, tz) -> dict:
    """The parts of a week only the selected week needs: champs, days, best game, streaks."""
    champs = {}
    for g in games:
        c = champs.setdefault(g.get("champion") or "Unknown", {"champion": g.get("champion"), "games": 0, "wins": 0})
        c["games"] += 1
        c["wins"] += 1 if g.get("win") else 0
    top_champs = sorted(champs.values(), key=lambda c: (-c["games"], -c["wins"]))[:WEEKLY_TOP_CHAMPS]

    days = [0] * 7
    for g in games:
        days[(g["gameDate"].astimezone(tz).date() - start.date()).days] += 1

    best_win_streak = streak = 0
    for g in games:
        streak = streak + 1 if g.get("win") else 0
        best_win_streak = max(best_win_streak, streak)

    def game_card(g):
        return None if g is None else {
            "champion": g.get("champion"), "win": bool(g.get("win")),
            "kills": g.get("kills") or 0, "deaths": g.get("deaths") or 0, "assists": g.get("assists") or 0,
            "kda": g.get("kda") or 0, "duration": g.get("duration") or 0,
            "date": g["gameDate"].astimezone(timezone.utc).isoformat(),
        }

    best = max(games, key=lambda g: (g.get("kda") or 0, g.get("kills") or 0), default=None)
    most_kills = max(games, key=lambda g: (g.get("kills") or 0, -(g.get("deaths") or 0)), default=None)

    return {
        "topChamps": top_champs,
        "uniqueChamps": len(champs),
        "days": days,
        # The game of the week is the best KDA, which is often not a deathless one.
        "deathlessGames": sum(1 for g in games if not g.get("deaths") and (g.get("kills") or 0) + (g.get("assists") or 0) >= 5),
        "longestWinStreak": best_win_streak,
        "longestGameSeconds": max((g.get("duration") or 0 for g in games), default=0),
        "bestGame": game_card(best),
        "mostKillsGame": game_card(most_kills),
    }


def _weeks_played(puuid: str, year: int, tz_name: str) -> dict:
    """{week start (UTC datetime): {games, wins, seconds}} for one wrap year."""
    rows = get_matches_collection(year).aggregate([
        {"$match": completed_matches(puuid)},
        {"$group": {
            "_id": {"$dateTrunc": {
                "date": {"$toDate": "$matchInfo.gameCreated"},
                "unit": "week", "startOfWeek": "monday", "timezone": tz_name,
            }},
            "games": {"$sum": 1},
            "wins": {"$sum": {"$cond": [F("win"), 1, 0]}},
            "seconds": {"$sum": "$matchInfo.gameDuration"},
        }},
    ])
    return {r["_id"].replace(tzinfo=timezone.utc): r for r in rows}


@app.route('/weekly/<puuid>', methods=['GET'])
def get_weekly_recap(puuid):
    """
    One week of a player's games: `week` is how many weeks back (0 = this
    week so far), `tz` the viewer's UTC offset (see above).
    """
    weeks_ago = request.args.get("week", default=0, type=int)
    if weeks_ago is None or not 0 <= weeks_ago <= WEEKLY_MAX_WEEKS_AGO:
        abort(400, description=f"`week` must be between 0 and {WEEKLY_MAX_WEEKS_AGO}")
    tz, tz_name = _weekly_tz()

    if not player_collection.find_one({"puuid": puuid}, {"_id": 1}):
        abort(404, description=f"No user found with puuid `{puuid}`")

    start = _week_start(weeks_ago, tz)
    end = start + timedelta(weeks=1)
    prev_start = start - timedelta(weeks=1)

    games = _games_between(puuid, prev_start, end)
    this_week = [g for g in games if g["gameDate"] >= start]
    last_week = [g for g in games if g["gameDate"] < start]

    # Year to date and the weekly streak come from the wrap year the week
    # starts in. (A streak running across New Year restarts in January.)
    wrap_year = start.year
    weeks = _weeks_played(puuid, wrap_year, tz_name)
    start_key = start.astimezone(timezone.utc)
    week_keys = sorted(k for k in weeks if k <= start_key)

    ytd = {"games": 0, "wins": 0, "seconds": 0}
    for k in week_keys:
        for field in ytd:
            ytd[field] += weeks[k][field]

    # Weeks in a row with at least one game, ending at this week. While the
    # current week is still empty the streak isn't broken yet, so count from
    # last week.
    cursor = start_key
    if weeks_ago == 0 and cursor not in weeks:
        cursor -= timedelta(weeks=1)
    weekly_streak = 0
    while cursor in weeks:
        weekly_streak += 1
        cursor -= timedelta(weeks=1)

    # Busiest earlier week of the year, for a "new personal best" callout.
    best_week_games = max((weeks[k]["games"] for k in week_keys if k < start_key), default=0)

    pace_hours = None
    if weeks_ago == 0:
        year_start = datetime(wrap_year, 1, 1, tzinfo=tz)
        year_end = datetime(wrap_year + 1, 1, 1, tzinfo=tz)
        elapsed = (datetime.now(tz) - year_start).total_seconds()
        if elapsed > 0:
            pace_hours = floor(ytd["seconds"] / elapsed * (year_end - year_start).total_seconds() / 3600)

    return jsonify({
        "weekStart": start.isoformat(),
        "weekEnd": end.isoformat(),
        "weeksAgo": weeks_ago,
        "isCurrentWeek": weeks_ago == 0,
        "year": wrap_year,
        "thisWeek": {**_week_totals(this_week), **_week_details(this_week, start, tz)},
        "lastWeek": _week_totals(last_week),
        "yearToDate": ytd,
        "weeklyStreak": weekly_streak,
        "activeWeeks": len(week_keys),
        "bestWeekGames": best_week_games,
        "paceHours": pace_hours,
    }), 200

# ----------------------------------------------------------------------------
# Combined per-player summary
# ----------------------------------------------------------------------------
# A Wrapped page needs seventeen different stat payloads. Fetched individually
# that's seventeen HTTP round trips per viewer, which is the dominant cost when
# a share link gets passed around - every new visitor pays all of them.
#
# This route answers all of them in one response. It deliberately *calls the
# existing view functions* rather than reimplementing their pipelines, so the
# per-part payloads cannot drift from the individual routes (which stay in
# place for older clients and for debugging).
#
# Parts that would have been a 404/422 on their own - a player with no pings,
# say - come back as {"__error__": {...}} instead of failing the whole
# response, so the client can render that one slide's empty state exactly as
# it does today.

SUMMARY_PARTS = (
    # key in the response      view function          extra query string
    ("date",                   lambda p: get_game_dates(p),      ""),
    ("forfeit",                lambda p: get_forfeit(p),         ""),
    ("damage",                 lambda p: get_damage(p),          ""),
    ("champ",                  lambda p: get_champ_counts(p),    ""),
    ("cardPreview",            lambda p: get_card_preview(p),    ""),
    ("timeBreakdownStats",     lambda p: get_total_stats(p),     ""),
    ("role",                   lambda p: get_role(p),            ""),
    ("cs",                     lambda p: get_cs_extremes(p),     ""),
    ("pings",                  lambda p: get_ping_sums(p),       ""),
    ("objectives",             lambda p: get_objectives(p),      ""),
    ("mapEvents",              lambda p: get_map_events(p),      ""),
    ("highestKillGames",       lambda p: get_highest_games(p),   "&stat=kills"),
    ("highestDeathGames",      lambda p: get_highest_games(p),   "&stat=deaths"),
    ("combatTotals",           lambda p: get_matchTotals(p),     ""),
    ("killFreq",               lambda p: get_kill_frequency(p),  ""),
    ("deathFreq",              lambda p: get_death_frequency(p), ""),
    ("kda",                    lambda p: get_kda_extremes(p),    ""),
)


def _unwrap_view_result(rv):
    """Flatten whatever a view returned into (payload, status_code)."""
    status = 200
    if isinstance(rv, tuple):
        rv, status = rv[0], (rv[1] if len(rv) > 1 else 200)
    if isinstance(rv, Response):
        status = rv.status_code
        payload = rv.get_json(silent=True)
        return payload, status
    return rv, status


def _summary_part(view, puuid: str, year: int, extra_query: str):
    """
    Run one part in its own request context so the view sees the `year` (and
    any extra) query parameters it expects. An empty stat is reported rather
    than raised, so one missing slide can't take down the other sixteen.
    """
    try:
        with app.test_request_context(f"/summary/{puuid}?year={year}{extra_query}"):
            payload, status = _unwrap_view_result(view(puuid))
    except HTTPException as e:
        return {"__error__": {"status": e.code, "message": e.description}}
    except PyMongoError:
        logger.exception("Summary part failed for %s", puuid)
        return {"__error__": {"status": 500, "message": "A database error occurred."}}

    if status >= 400:
        message = "No data available for this stat"
        if isinstance(payload, dict):
            message = payload.get("message") or payload.get("msg") or message
        return {"__error__": {"status": status, "message": message}}

    return payload


@app.route('/summary/<puuid>', methods=['GET'])
def get_player_summary(puuid):
    year_param = require_year_param()
    return jsonify({key: _summary_part(view, puuid, year_param, extra)
                    for key, view, extra in SUMMARY_PARTS}), 200


# ----------------------------------------------------------------------------
# HTTP caching
# ----------------------------------------------------------------------------
# Stat responses only change when the scraper/consumer writes new matches, so
# they can safely be held for a short while. This mainly exists so a CDN can be
# put in front of the API later; on its own it still saves repeat loads and
# back/forward navigations.
#
# Deliberately NOT cached: /users/<puuid> and /users/<puuid>/queue, which the
# waiting page polls and must see fresh, and anything that isn't a GET.
CACHEABLE_ENDPOINTS = {
    "get_player_summary", "get_champ_counts", "get_game_dates", "get_damage",
    "get_forfeit", "get_objectives", "get_role",
    "get_matchTotals", "get_highest_games", "get_kill_frequency",
    "get_death_frequency", "get_kda_extremes", "get_map_events",
    "get_cs_extremes", "get_ping_sums", "get_total_stats", "get_card_preview",
    "get_weekly_recap",
}
STATS_CACHE_SECONDS = int(os.getenv("STATS_CACHE_SECONDS", "120"))
LIST_CACHE_SECONDS = int(os.getenv("LIST_CACHE_SECONDS", "300"))
LIST_ENDPOINTS = {"search_users", "get_user_count", "get_spotlight_players", "get_leaderboards"}


@app.after_request
def add_cache_headers(resp):
    if request.method != "GET" or resp.status_code != 200:
        return resp
    if "Cache-Control" in resp.headers:
        return resp

    endpoint = request.endpoint
    if endpoint in CACHEABLE_ENDPOINTS:
        resp.headers["Cache-Control"] = (
            f"public, max-age={STATS_CACHE_SECONDS}, "
            f"stale-while-revalidate={STATS_CACHE_SECONDS * 5}"
        )
    elif endpoint in LIST_ENDPOINTS:
        resp.headers["Cache-Control"] = f"public, max-age={LIST_CACHE_SECONDS}"
    return resp
