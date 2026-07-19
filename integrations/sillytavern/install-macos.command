#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

if ! command -v node >/dev/null 2>&1; then
  printf '\n未检测到 Node.js。请先安装 Node.js 18 或更高版本，再重新双击本文件。\n'
  read -r -p '按回车键关闭...'
  exit 1
fi

set +e
node "$ROOT_DIR/scripts/install-plugin.js" "$@"
status=$?
set -e
printf '\n'
if [ "$status" -eq 0 ]; then
  printf '安装已完成。重启 SillyTavern 后，在控制终端打开“使用指南”继续。\n'
else
  printf '安装未完成。请查看上方提示并重新运行。\n'
fi
read -r -p '按回车键关闭...'
exit "$status"
