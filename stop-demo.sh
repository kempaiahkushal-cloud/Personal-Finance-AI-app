#!/usr/bin/env bash
# Stop everything serve-demo.sh started and let the Mac sleep again.
ROOT="$(cd "$(dirname "$0")" && pwd)"
PIDS="$ROOT/.demo-logs/pids"
[ -f "$PIDS" ] && while read -r p; do kill "$p" 2>/dev/null; done < "$PIDS"
pkill -f "cloudflared tunnel" 2>/dev/null
pkill -f "uvicorn app.main" 2>/dev/null
pkill -f "node --watch src/index.js" 2>/dev/null
pkill -f "node_modules/.bin/vite" 2>/dev/null
pkill -f "caffeinate -dimsu" 2>/dev/null
rm -f "$PIDS" "$ROOT/.demo-logs/current-url.txt"
echo "Stopped. MongoDB is still running (brew services stop mongodb-community to stop it too)."
