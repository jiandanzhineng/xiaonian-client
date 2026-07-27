#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT_DIR"

printf '\n  ST IoT Bridge · 一键安装\n'
printf '  酒馆插件、本机控制终端与 BLE 运行环境将由同一安装器完成。\n\n'

for argument in "$@"; do
  if [ "$argument" = "--require-offline" ]; then
    export ST_IOT_REQUIRE_OFFLINE=1
    export ST_IOT_DISABLE_MIRRORS=1
  fi
done

NODE_BIN="$(bash "$ROOT_DIR/scripts/bootstrap-node-macos.sh")"
export PATH="$(dirname "$NODE_BIN"):$PATH"
IS_HELP=0
for argument in "$@"; do
  if [ "$argument" = "--help" ] || [ "$argument" = "-h" ]; then IS_HELP=1; fi
done

set +e
"$NODE_BIN" "$ROOT_DIR/scripts/install-plugin.js" "$@"
STATUS=$?
set -e

if [ "$STATUS" -eq 0 ] && [ "$IS_HELP" -eq 0 ]; then
  printf '\n  一键安装流程执行完成；请按上方步骤继续首次接入。\n'
else
  if [ "$STATUS" -ne 0 ]; then
    printf '\n  安装未完成。上方最后一个失败步骤就是需要修复的位置，没有执行成功的部分不会记为已安装。\n'
  fi
fi

if [ -t 0 ]; then read -r -p '  按回车键关闭...' _; fi
exit "$STATUS"
