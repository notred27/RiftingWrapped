"""
Riot API access shared by the Actions scripts (producer, consumer, scraper).
The Flask API deploys separately and keeps its own small region map.
"""

import logging
import os
import time
from typing import Optional

import requests

logger = logging.getLogger("riot")

MAX_RETRIES = 5
BACKOFF_BASE = 2.0

# match-v5 routing region -> its platforms. Riot rate-limits each routing region
# separately. The API's queue estimate (backend/flask/app.py) keeps a copy: keep them in sync.
MATCH_ROUTING = {
    "americas": {"NA1", "BR1", "LA1", "LA2"},
    "europe": {"EUN1", "EUW1", "TR1", "RU", "ME1"},
    "asia": {"KR", "JP1"},
    "sea": {"SG2", "OC1", "TW2", "VN2", "PH2", "TH2"},
}
# Every valid platform code. A region goes into the host name of requests that
# carry the Riot key, so anything else must be rejected, never requested.
PLATFORMS = set().union(*MATCH_ROUTING.values())


def get_routing_region(region: str, api_endpoint: bool = False) -> str:
    """
    Platform region (e.g. "NA1") -> regional routing host for Riot endpoints.
    account-v1 has no "sea" cluster, so pass api_endpoint=True for it.
    """
    r = (region or "").strip().upper()
    for routing, platforms in MATCH_ROUTING.items():
        if r in platforms:
            return "asia" if routing == "sea" and api_endpoint else routing
    return r.lower() or "unknown"


# The sign-up API calls Riot with this same key. If background workers use all of
# a window's allowance, sign-ups get 429s ("Riot's servers are busy") and fail.
# So each worker paces itself to this share of every limit Riot reports, leaving
# the rest for sign-ups and the other workers. Set RIOT_RATE_SHARE=1 to disable.
DEFAULT_RATE_SHARE = float(os.getenv("RIOT_RATE_SHARE", "0.5"))


def parse_rate_limits(header) -> dict:
    """Riot's "20:1,100:120" (X-App-Rate-Limit) -> {1: 20, 120: 100}: {window seconds: requests}."""
    limits = {}
    if not isinstance(header, str):
        return limits
    for part in header.split(","):
        try:
            requests_allowed, seconds = part.strip().split(":")
            if int(requests_allowed) > 0 and int(seconds) > 0:
                limits[int(seconds)] = int(requests_allowed)
        except ValueError:
            continue
    return limits


class RiotSession:
    """
    requests.Session with request spacing, 429/5xx/network retries, and pacing
    that keeps this worker within `share` of the key's app rate limits.
    """

    def __init__(self, api_key: str, rps: float = 1.0, share: Optional[float] = None):
        self.sess = requests.Session()
        self.sess.headers.update({"X-Riot-Token": api_key})
        self.last_request_at = 0.0
        self.base_interval = 1.0 / max(rps, 0.1)
        self.min_interval = self.base_interval
        self.share = min(max(DEFAULT_RATE_SHARE if share is None else share, 0.05), 1.0)

    def _pace(self, headers) -> None:
        """Space requests so sustained use stays within `share` of every window Riot reports."""
        limits = parse_rate_limits(headers.get("X-App-Rate-Limit"))
        if limits:
            spacing = max(seconds / (allowed * self.share) for seconds, allowed in limits.items())
            self.min_interval = max(self.base_interval, spacing)

    def safe_request(self, method: str, url: str, params: Optional[dict] = None, timeout: int = 30):
        attempt = 0
        while True:
            elapsed = time.time() - self.last_request_at
            if elapsed < self.min_interval:
                time.sleep(self.min_interval - elapsed)

            try:
                # Spacing runs from one send to the next. Timed from the reply, each
                # request's round trip was added to its gap and part of the share went unused.
                self.last_request_at = time.time()
                resp = self.sess.request(method, url, params=params, timeout=timeout)
                self._pace(resp.headers)

                if resp.status_code == 429:
                    retry_after = resp.headers.get("Retry-After")
                    wait = int(retry_after) if retry_after and retry_after.isdigit() else 20
                    logger.warning("Rate limited (429). Waiting %s seconds and retrying.", wait)
                    time.sleep(wait)
                    attempt += 1
                    if attempt > MAX_RETRIES:
                        resp.raise_for_status()
                    continue

                if 500 <= resp.status_code < 600:
                    attempt += 1
                    backoff = BACKOFF_BASE ** attempt
                    logger.warning("Server error %s. Backing off %ss (attempt %s).", resp.status_code, backoff, attempt)
                    time.sleep(backoff)
                    if attempt > MAX_RETRIES:
                        resp.raise_for_status()
                    continue

                resp.raise_for_status()
                if resp.status_code == 204 or not resp.content:
                    return None
                return resp.json()
            except requests.HTTPError:
                raise   # 4xx, or retries used up: not worth retrying
            except requests.RequestException as exc:
                attempt += 1
                if attempt > MAX_RETRIES:
                    raise
                backoff = min(BACKOFF_BASE ** attempt, 60)
                logger.warning("Network error: %s. Retry in %ss (attempt %s).", exc, backoff, attempt)
                time.sleep(backoff)
