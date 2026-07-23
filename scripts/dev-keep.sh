#!/usr/bin/env bash
# Resilient dev server for control-panel: backend on :3000, vite on :5173.
# Detaches from the launching shell and respawns children that crash.
set -u
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG_DIR="${ROOT_DIR}/.cache/dev-logs"
mkdir -p "$LOG_DIR"
BACKEND_PORT="${ST_BACKEND_PORT:-3000}"
VITE_PORT="${ST_VITE_PORT:-5173}"
BACKEND_DIR="${ROOT_DIR}/integrations/control-panel/backend"
FRONTEND_DIR="${ROOT_DIR}/integrations/control-panel/frontend"

trap '' HUP INT TERM

start_backend() {
  if lsof -nP -iTCP:"${BACKEND_PORT}" -sTCP:LISTEN >/dev/null 2>&1; then return 0; fi
  cd "${BACKEND_DIR}" || return 1
  nohup node index.js >"${LOG_DIR}/backend.log" 2>&1 </dev/null &
  echo $! > "${LOG_DIR}/backend.pid"
  disown 2>/dev/null || true
}

start_frontend() {
  if lsof -nP -iTCP:"${VITE_PORT}" -sTCP:LISTEN >/dev/null 2>&1; then return 0; fi
  cd "${FRONTEND_DIR}" || return 1
  nohup npx vite --host 127.0.0.1 --port "${VITE_PORT}" >"${LOG_DIR}/vite.log" 2>&1 </dev/null &
  echo $! > "${LOG_DIR}/vite.pid"
  disown 2>/dev/null || true
}

start_backend
start_frontend

while :; do
  start_backend
  start_frontend
  sleep 5
done
