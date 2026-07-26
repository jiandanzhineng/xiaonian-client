#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

printf '\n  ST IoT Bridge · 一键安装\n'
printf '  酒馆插件、本机控制终端与 BLE 运行环境将由同一安装器完成。\n\n'

if ! command -v node >/dev/null 2>&1; then
  printf '  未检测到 Node.js。请先安装 Node.js 20 或更高版本后重试。\n'
  if [ -t 0 ]; then read -r -p '  按回车键关闭...' _; fi
  exit 1
fi

set +e
node "$ROOT_DIR/scripts/install-plugin.js" "$@"
STATUS=$?
set -e

if [ "$STATUS" -eq 0 ]; then
  printf '\n  安装与运行环境检查已完成。请启动或重启酒馆，再打开控制终端完成低强度联调。\n'
else
  printf '\n  安装未完成。上方最后一个失败步骤就是需要修复的位置，没有执行成功的部分不会记为已安装。\n'
fi

if [ -t 0 ]; then read -r -p '  按回车键关闭...' _; fi
exit "$STATUS"
