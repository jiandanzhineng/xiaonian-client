#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
MINIMUM_MAJOR=20
NODE_VERSION="22.23.0"
RUNTIME_DIR="$ROOT_DIR/.runtime/node"

node_major() {
  "$1" -p 'Number(process.versions.node.split(".")[0])' 2>/dev/null || true
}

valid_node() {
  local candidate="$1"
  local major
  [ -x "$candidate" ] || return 1
  major="$(node_major "$candidate")"
  [ -n "$major" ] && [ "$major" -ge "$MINIMUM_MAJOR" ]
}

if [ "${ST_IOT_FORCE_PORTABLE_NODE:-0}" != "1" ] && command -v node >/dev/null 2>&1 && valid_node "$(command -v node)"; then
  command -v node
  exit 0
fi

if valid_node "$RUNTIME_DIR/bin/node"; then
  printf '%s\n' "$RUNTIME_DIR/bin/node"
  exit 0
fi

case "$(uname -m)" in
  arm64|aarch64)
    NODE_ARCH="arm64"
    ARCHIVE="node-v${NODE_VERSION}-darwin-arm64.tar.gz"
    SHA256="e0f383a215dd3093de6d2c74f87056dc2306a2e09ad494cbffdba28f89046f56"
    ;;
  x86_64|amd64)
    NODE_ARCH="x64"
    ARCHIVE="node-v${NODE_VERSION}-darwin-x64.tar.gz"
    SHA256="dc2ccab261fd70c347e4cc52085d8d226f471ccba1fc2a7252283949b31ca9f9"
    ;;
  *)
    printf '当前 Mac 架构暂不受便携 Node 引导支持：%s\n' "$(uname -m)" >&2
    exit 1
    ;;
esac

verify_archive() {
  local file="$1"
  [ -f "$file" ] || return 1
  [ "$(/usr/bin/shasum -a 256 "$file" | awk '{print $1}')" = "$SHA256" ]
}

CACHE_DIR="${HOME}/Library/Caches/st-iot-bridge/downloads"
CACHE_FILE="$CACHE_DIR/$ARCHIVE"
PARTIAL_FILE="$CACHE_FILE.partial"
SELECTED_ARCHIVE=""

for candidate in "$ROOT_DIR/offline/$ARCHIVE" "$ROOT_DIR/$ARCHIVE" "$CACHE_FILE"; do
  if verify_archive "$candidate"; then
    SELECTED_ARCHIVE="$candidate"
    break
  fi
done

if [ -z "$SELECTED_ARCHIVE" ]; then
  mkdir -p "$CACHE_DIR"
  printf '正在准备本机运行环境 Node.js %s...\n' "$NODE_VERSION" >&2
  URL="https://nodejs.org/dist/v${NODE_VERSION}/${ARCHIVE}"
  if ! /usr/bin/curl -L --fail --retry 5 --retry-all-errors --retry-delay 2 -C - -o "$PARTIAL_FILE" "$URL" >&2; then
    printf '续传未完成，正在从头重试运行环境下载...\n' >&2
    : > "$PARTIAL_FILE"
    /usr/bin/curl -L --fail --retry 5 --retry-all-errors --retry-delay 2 -o "$PARTIAL_FILE" "$URL" >&2
  fi
  if ! verify_archive "$PARTIAL_FILE"; then
    printf 'Node.js 运行环境完整性校验失败，已拒绝使用。\n' >&2
    exit 1
  fi
  mv "$PARTIAL_FILE" "$CACHE_FILE"
  SELECTED_ARCHIVE="$CACHE_FILE"
fi

if ! /usr/bin/tar -tzf "$SELECTED_ARCHIVE" | awk '
  /^\// { exit 1 }
  /(^|\/)\.\.($|\/)/ { exit 1 }
  END { if (NR == 0) exit 1 }
'; then
  printf 'Node.js 运行环境包含不安全路径，已拒绝解压。\n' >&2
  exit 1
fi

mkdir -p "$ROOT_DIR/.runtime"
STAGE_DIR="$(mktemp -d "$ROOT_DIR/.runtime/.node-stage.XXXXXX")"
cleanup() {
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT
/usr/bin/tar -xzf "$SELECTED_ARCHIVE" -C "$STAGE_DIR"
EXTRACTED="$STAGE_DIR/node-v${NODE_VERSION}-darwin-${NODE_ARCH}"
if ! valid_node "$EXTRACTED/bin/node"; then
  printf '解压后的 Node.js 无法运行，安装已停止。\n' >&2
  exit 1
fi
if [ -e "$RUNTIME_DIR" ]; then
  mv "$RUNTIME_DIR" "$ROOT_DIR/.runtime/node.invalid.$(date +%s)"
fi
mv "$EXTRACTED" "$RUNTIME_DIR"
printf '%s\n' "$RUNTIME_DIR/bin/node"
