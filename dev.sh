#!/usr/bin/env bash
# Run Rifting Wrapped locally: the Flask API on :5000 and the Vite app on :3000.
# Usage: ./dev.sh   (Git Bash, macOS or Linux). Ctrl+C stops both.
set -euo pipefail
cd "$(dirname "$0")"

API_PORT=5000
API_ENV=backend/flask/.env

die() { echo "dev.sh: $*" >&2; exit 1; }

command -v npm >/dev/null || die "npm not found. Install Node first."

# The API needs these two. Flask reads them from backend/flask/.env.
for name in MONGO_URI RIOT_API_KEY; do
    if [ -z "${!name:-}" ] && ! grep -qs "^$name=." "$API_ENV"; then
        die "$name is not set. Add it to $API_ENV (use a development database)."
    fi
done

# Python virtual environment in ./venv
if [ ! -d venv ]; then
    if command -v python3 >/dev/null && python3 -c "" 2>/dev/null; then
        python3 -m venv venv
    else
        python -m venv venv
    fi
fi
if [ -x venv/Scripts/python.exe ]; then
    PY="$PWD/venv/Scripts/python.exe"   # Windows
else
    PY="$PWD/venv/bin/python"
fi

echo "dev.sh: installing API requirements..."
"$PY" -m pip install -q -r backend/flask/api-requirements.txt

if [ ! -d node_modules ]; then
    echo "dev.sh: installing frontend packages..."
    npm install
fi

echo "dev.sh: starting the API on http://localhost:$API_PORT"
(cd backend/flask && exec "$PY" -m flask --app app run --port "$API_PORT" --debug) &
API_PID=$!
trap 'kill "$API_PID" 2>/dev/null || true' EXIT
trap 'exit 130' INT TERM

# Point the frontend at the local API, overriding any value in .env
export REACT_APP_API_ENDPOINT="http://localhost:$API_PORT"
npm start
