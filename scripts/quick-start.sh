#!/usr/bin/env bash
# Quick local start: backend :3000, vite :5173. Keeps running until you Ctrl-C.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKEND_DIR="$ROOT/integrations/control-panel/backend"
FRONTEND_DIR="$ROOT/integrations/control-panel/frontend"
LOG_DIR="$ROOT/.cache/dev-logs"
mkdir -p "$LOG_DIR"

# kill old
for pid in $(ps -ef | grep -E "node.*(index\.js|vite)" | grep -v grep | awk '{print $2}'); do
  kill -9 "$pid" 2>/dev/null || true
done
sleep 1

cleanup() {
  echo
  echo "[quick-start] stopping..."
  for pid in $(ps -ef | grep -E "node.*(index\.js|vite)" | grep -v grep | awk '{print $2}'); do
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup INT TERM

(cd "$BACKEND_DIR" && nohup node index.js > "$LOG_DIR/backend.log" 2>&1 < /dev/null &)
(cd "$FRONTEND_DIR" && nohup npx vite --host 127.0.0.1 --port 5173 --strictPort > "$LOG_DIR/vite.log" 2>&1 < /dev/null &)

echo "[quick-start] backend  → http://127.0.0.1:3000"
echo "[quick-start] vite dev → http://127.0.0.1:5173/#/setup"
echo "[quick-start] logs     → $LOG_DIR"
echo "[quick-start] tail -f $LOG_DIR/backend.log $LOG_DIR/vite.log"
echo "[quick-start] press Ctrl-C to stop"

# wait for both
for i in $(seq 1 20); do
  b=$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/devices 2>/dev/null || true)
  v=$(curl -sS -o /dev/null -w '%{http_code}' http://127.0.0.1:5173/ 2>/dev/null || true)
  if [ "$b" = "200" ] && [ "$v" = "200" ]; then
    echo "[quick-start] both ready after ${i}s"
    break
  fi
  sleep 1
done

# block until child procs die
wait
