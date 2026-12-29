#!/usr/bin/env bash
# Start the FastAPI ML service on port 8000 using the local py3.11 venv.
set -e
cd "$(dirname "$0")"
source .venv/bin/activate
exec uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
