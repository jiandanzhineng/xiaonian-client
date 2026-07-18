#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -n "${SILLYTAVERN_DIR:-}" ]; then
    ST_DIR="$SILLYTAVERN_DIR"
elif [ -d "$HOME/SillyTavern-release" ]; then
    ST_DIR="$HOME/SillyTavern-release"
else
    ST_DIR="$HOME/SillyTavern"
fi
PLUGIN_DIR="$ST_DIR/plugins/st-iot-bridge"
EXT_DIR="$ST_DIR/public/scripts/extensions/third-party/st-iot-bridge"
LEGACY_EXT_DIR="$ST_DIR/public/extensions/third-party/st-iot-bridge"
CONFIG_PATH="$ST_DIR/config.yaml"

echo "ST IoT Bridge Installer"
echo "======================="
echo "SillyTavern dir: $ST_DIR"

if [ ! -d "$ST_DIR" ]; then
    echo "ERROR: SillyTavern not found at $ST_DIR"
    echo "Set SILLYTAVERN_DIR env var or run from SillyTavern root"
    exit 1
fi

if [ ! -f "$CONFIG_PATH" ] && [ -f "$ST_DIR/default/config.yaml" ]; then
    echo "Creating config.yaml from default/config.yaml..."
    cp "$ST_DIR/default/config.yaml" "$CONFIG_PATH"
fi

if [ -f "$CONFIG_PATH" ]; then
    if grep -q '^[[:space:]]*enableServerPlugins:' "$CONFIG_PATH"; then
        perl -0pi -e 's/^[ \t]*enableServerPlugins:\s*false\b/enableServerPlugins: true/m' "$CONFIG_PATH"
    else
        printf '\nenableServerPlugins: true\n' >> "$CONFIG_PATH"
    fi
fi

# Server plugin
echo "Installing server plugin..."
mkdir -p "$PLUGIN_DIR"
cp "$ROOT_DIR/index.js" "$PLUGIN_DIR/"
cp -r "$ROOT_DIR/src" "$PLUGIN_DIR/"
cp "$ROOT_DIR/.env.example" "$PLUGIN_DIR/"
cp "$ROOT_DIR/package.json" "$PLUGIN_DIR/"
cp "$ROOT_DIR/install.sh" "$PLUGIN_DIR/"
cp "$ROOT_DIR/test-smoke.js" "$PLUGIN_DIR/"
cp "$ROOT_DIR/test-install.js" "$PLUGIN_DIR/"
cp -r "$ROOT_DIR/ui" "$PLUGIN_DIR/"
cp -r "$ROOT_DIR/scripts" "$PLUGIN_DIR/" 2>/dev/null || true
cp -r "$ROOT_DIR/docs" "$PLUGIN_DIR/" 2>/dev/null || true

if [ ! -f "$PLUGIN_DIR/.env" ]; then
    cp "$PLUGIN_DIR/.env.example" "$PLUGIN_DIR/.env"
    echo "Initialized safe default .env (bridge remains disabled)."
fi

# Install deps
if [ "${ST_IOT_SKIP_NPM_INSTALL:-}" = "1" ]; then
    echo "Skipping dependency install (test mode)."
else
    cd "$PLUGIN_DIR" && npm install --production 2>/dev/null || echo "  (npm install skipped, install manually if needed)"
fi

# UI extension
install_ui_extension() {
    local target_dir="$1"
    mkdir -p "$target_dir"
    cp "$ROOT_DIR/ui/extension.js" "$target_dir/"
    cp "$ROOT_DIR/ui/manifest.json" "$target_dir/"
    cp "$ROOT_DIR/ui/settings.html" "$target_dir/" 2>/dev/null || true
    cp "$ROOT_DIR/ui/style.css" "$target_dir/" 2>/dev/null || true
    cp "$ROOT_DIR/ui/dashboard.html" "$target_dir/" 2>/dev/null || true
}

echo "Installing UI extension..."
install_ui_extension "$EXT_DIR"

# Some older SillyTavern installations still load extensions from the legacy path.
# Keep an existing legacy installation current without creating a second extension on new installs.
if [ -d "$LEGACY_EXT_DIR" ]; then
    echo "Updating legacy UI extension path..."
    install_ui_extension "$LEGACY_EXT_DIR"
fi

echo ""
echo "Done! Next steps:"
echo "1. Start the local control gateway and make sure a device is online"
echo "2. Restart SillyTavern"
echo "3. Configure your remote function-calling model in SillyTavern's native connection settings"
echo "4. Open SillyTavern once, complete the safety confirmation, then use the in-page device dock"
echo "5. Run: npm run doctor"
