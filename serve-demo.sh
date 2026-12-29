#!/usr/bin/env bash
# Start FinanceAI + a public Cloudflare tunnel, DETACHED.
# Survives closing Terminal / Claude / logging out of the shell.
# Keeps the Mac awake so the URL stays reachable.
#   start:  ./serve-demo.sh
#   stop:   ./stop-demo.sh
set -u
ROOT="$(cd "$(dirname "$0")" && pwd)"
LOGS="$ROOT/.demo-logs"; mkdir -p "$LOGS"
PIDS="$LOGS/pids"; : > "$PIDS"

up() { curl -s -m 3 -o /dev/null "$1"; }
spawn() { nohup "$@" >>"$2.log" 2>&1 & echo $! >> "$PIDS"; }

echo "==> keeping the Mac awake (no sleep while this runs)"
nohup caffeinate -dimsu >/dev/null 2>&1 & echo $! >> "$PIDS"

echo "==> MongoDB"
brew services start mongodb-community >/dev/null 2>&1
until mongosh --quiet --eval 'db.runCommand({ping:1}).ok' >/dev/null 2>&1; do sleep 1; done

echo "==> ML service (:8000)"
up http://127.0.0.1:8000/health || ( cd "$ROOT/ml-service" && nohup ./run.sh >>"$LOGS/ml.log" 2>&1 & echo $! >> "$PIDS" )
until up http://127.0.0.1:8000/health; do sleep 2; done

echo "==> Express API (:5001)"
up http://127.0.0.1:5001/health || ( cd "$ROOT/server" && nohup npm run dev >>"$LOGS/api.log" 2>&1 & echo $! >> "$PIDS" )
until up http://127.0.0.1:5001/health; do sleep 2; done

echo "==> Vite client (:5173)"
up http://localhost:5173/ || ( cd "$ROOT/client" && nohup npm run dev >>"$LOGS/client.log" 2>&1 & echo $! >> "$PIDS" )
until up http://localhost:5173/; do sleep 2; done

echo "==> public tunnel"
: > "$LOGS/tunnel.log"
nohup cloudflared tunnel --url http://localhost:5173 >>"$LOGS/tunnel.log" 2>&1 & echo $! >> "$PIDS"

URL=""
for _ in $(seq 1 60); do
  URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOGS/tunnel.log" | head -1)
  [ -n "$URL" ] && break
  sleep 2
done

echo
if [ -n "$URL" ]; then
  until [ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$URL/")" = "200" ]; do sleep 3; done
  echo "============================================================"
  echo "  PUBLIC URL:  $URL"
  echo "  Login:       demo@finance.app / demo1234"
  echo "============================================================"
  echo "$URL" > "$ROOT/.demo-logs/current-url.txt"
  echo
  echo "Stays live until you run ./stop-demo.sh or reboot."
  echo "Safe to close this window and Claude."
else
  echo "Tunnel did not report a URL. See $LOGS/tunnel.log"
  exit 1
fi
