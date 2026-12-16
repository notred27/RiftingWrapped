"""Run the non-Europe catch-up from this machine with the live credentials in the repo-root .env.
    python backend/actions/run_catchup_local.py --check   # preflight only, writes nothing
    python backend/actions/run_catchup_local.py           # the catch-up; safe to stop and run again
"""
import os
import runpy
import sys
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import dotenv_values

REPO = Path(__file__).resolve().parents[2]
env = {k.strip(): v for k, v in dotenv_values(REPO / ".env").items() if v}
uri = env.get("MONGO_URI", "")
key = env.get("RIOT_API_KEY") or env.get("REACT_APP_API_KEY") or ""
host = urlsplit(uri).hostname or "(none)"
if "35mogsf" not in host:
    sys.exit(f"MONGO_URI in the root .env is not the live cluster (host: {host}). Stopping.")

# Set before the scraper loads, so backend/actions/.env (the old, dead database) can't win.
os.environ.update(MONGO_URI=uri, RIOT_API_KEY=key, WRAP_YEAR="2026", DB_NAME="rifting-wrapped",
                  SCAN_ROUTINGS="americas,asia,sea", SCRAPER_RATE_SHARE="0.5", SKIP_TIMELINES="true",
                  LOOKBACK_SECONDS="1814400")   # 21 days, so a resumed run still reaches Dec 1
# Lets a stopped run resume without rechecking players. Delete it to start over.
os.environ["PROGRESS_FILE"] = str(REPO / "backend" / "actions" / "catchup-progress.txt")
os.environ.pop("GITHUB_OUTPUT", None)

if "--check" in sys.argv:
    import requests
    from pymongo import MongoClient
    r = requests.get("https://na1.api.riotgames.com/lol/status/v4/platform-data",
                     headers={"X-Riot-Token": key}, timeout=15)
    print("database host:", host)
    print("riot key check: HTTP", r.status_code, "| app rate limit:", r.headers.get("X-App-Rate-Limit"))
    db = MongoClient(uri, serverSelectionTimeoutMS=15000)["rifting-wrapped"]
    print("tracked players:", db["tracked-players"].estimated_document_count())
    last = db["scraper-runs"].find_one({"year": 2026}, sort=[("started_at", -1)])
    print("last recorded scraper run:", last["started_at"] if last else None)
    sys.exit(0)

sys.path.insert(0, str(REPO / "backend" / "actions"))
runpy.run_path(str(REPO / "backend" / "actions" / "fetch-and-store.py"), run_name="__main__")
