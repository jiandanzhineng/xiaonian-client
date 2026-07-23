#!/usr/bin/env bash
# 启动本地开发环境：backend on :3000, vite on :5173, 后台持续运行。
set -e
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG_DIR="${ROOT_DIR}/.cache/dev-logs"
mkdir -p "$LOG_DIR"

backend_port="${ST_BACKEND_PORT:-3000}"
vite_port="${ST_VITE_PORT:-5173}"

# 1) backend
if lsof -nP -iTCP:"${backend_port}" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "backend already listening on :${backend_port}"
else
  cd "${ROOT_DIR}/integrations/control-panel/backend"
  nohup node index.js > "${LOG_DIR}/backend.log" 2>&1 &
  disown
  echo "backend started (pid=$!) → :${backend_port}"
fi

# 2) vite dev
if lsof -nP -iTCP:"${vite_port}" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "vite already listening on :${vite_port}"
else
  cd "${ROOT_DIR}/integrations/control-panel/frontend"
  nohup npx vite --host 127.0.0.1 --port "${vite_port}" > "${LOG_DIR}/vite.log" 2>&1 &
  disown
  echo "vite started (pid=$!) → :${vite_port}"
fi

# 3) 等服务就绪
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -sS "http://127.0.0.1:${backend_port}/api/devices" -o /dev/null -w '%{http_code}\n' 2>/dev/null | grep -q '200'; then
    echo "backend ready"
    break
  fi
  sleep 1
done
for i in 1 2 3 4 5 6 7 8 9 10; do
  if curl -sS "http://127.0.0.1:${vite_port}/" -o /dev/null -w '%{http_code}\n' 2>/dev/null | grep -q '200'; then
    echo "vite ready"
    break
  fi
  sleep 1
done

echo
echo "前端：http://127.0.0.1:${vite_port}/#/setup"
echo "后端：http://127.0.0.1:${backend_port}/"
echo "日志：${LOG_DIR}/"
