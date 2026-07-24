#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

echo ""
echo "  ST IoT Bridge · 集成安装"
echo "  ─────────────────────────────────────"
echo "  一次装完：酒馆插件 + 本机控制终端"
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "  ✗ 未检测到 Node.js。请先安装 Node.js 18 或更高版本后重试。"
  printf "\n  按回车键关闭..."
  read -r _
  exit 1
fi

NODE_MAJOR="$(node -v | sed -E 's/^v([0-9]+).*/\1/')"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "  ✗ Node.js 版本过低（$(node -v)）。需要 18 或更高版本。"
  printf "\n  按回车键关闭..."
  read -r _
  exit 1
fi

if [ ! -d "node_modules" ] && [ -f "package.json" ]; then
  echo "  → 安装根目录依赖（bridge 共享代码）"
  npm install --omit=dev
fi

# ------------------------------------------------------------------
# 1. 装酒馆插件（如果用户已经有酒馆目录，会自动安装）
# ------------------------------------------------------------------
echo ""
echo "  [1/3] 装酒馆插件"
echo "  ─────────────────────────────────────"
echo "  找不到 SillyTavern 目录时会提示粘贴。可跳过（按回车）后续再装。"
echo ""
PLUGIN_STATUS=0
set +e
node "$ROOT_DIR/scripts/install-plugin.js" "$@"
PLUGIN_STATUS=$?
set -e
if [ "$PLUGIN_STATUS" -ne 0 ]; then
  echo ""
  echo "  ! 酒馆插件尚未部署完成。控制终端会继续安装，但最后不会再误报“插件已装好”。"
  echo "    稍后可重新运行：./install-integrated.sh --sillytavern-dir <SillyTavern目录>"
fi

# ------------------------------------------------------------------
# 2. 装控制终端：后端 + 前端
# ------------------------------------------------------------------
echo ""
echo "  [2/3] 装本机控制终端"
echo "  ─────────────────────────────────────"
if [ -d "integrations/control-panel/backend" ]; then
  echo "  → 后端依赖"
  npm --prefix integrations/control-panel/backend install --omit=dev
fi
if [ -d "integrations/control-panel/frontend" ]; then
  echo "  → 前端依赖"
  npm --prefix integrations/control-panel/frontend install
  echo "  → 构建前端（首次较慢，约 30-60 秒）"
  npm --prefix integrations/control-panel/frontend run build
fi

# ------------------------------------------------------------------
# 3. 装 Python BLE 桥（macOS / Linux 走 system Python，Windows 跳过）
# ------------------------------------------------------------------
echo ""
echo "  [3/3] 准备 BLE Python 桥"
echo "  ─────────────────────────────────────"
BLE_REQ="integrations/control-panel/backend/inner-tools/requirements.txt"
if [ -f "$BLE_REQ" ] && command -v python3 >/dev/null 2>&1; then
  echo "  → 创建隔离虚拟环境并安装 BLE 桥依赖"
  BLE_VENV="integrations/control-panel/backend/inner-tools/.venv"
  if [ ! -d "$BLE_VENV" ]; then
    python3 -m venv "$BLE_VENV"
  fi
  # shellcheck disable=SC1091
  "$BLE_VENV/bin/pip" install -q -r "$BLE_REQ" 2>/dev/null || true
fi

# ------------------------------------------------------------------
# Done
# ------------------------------------------------------------------
cat <<'NEXT'

  ✓ 控制终端安装流程完成

  启动控制终端
  ─────────────────────────────────────
    cd integrations/control-panel
    npm run dev:all          # 开发模式（前后端分离）
    # 或
    npm run electron:dev     # 桌面端（推荐）

  控制终端启动后默认地址：http://127.0.0.1:5278
  在「设备接入」页完成设备配对与低风险联调即可使用。

  启动酒馆
  ─────────────────────────────────────
NEXT

if [ "$PLUGIN_STATUS" -eq 0 ]; then
cat <<'NEXT'
  正常启动 SillyTavern 即可。插件已装好，主聊天页会出现真机 HUD。
NEXT
else
cat <<'NEXT'
  酒馆插件尚未装好；请先指定正确 SillyTavern 目录重新部署。
  命令：./install-integrated.sh --sillytavern-dir <路径>
NEXT
fi

cat <<'NEXT'

  单独装插件（备选，不装控制终端）
  ─────────────────────────────────────
    ./install-macos.command         # macOS
    ./install-windows.cmd           # Windows
NEXT

printf "\n  按回车键关闭..."
read -r _
exit "$PLUGIN_STATUS"
