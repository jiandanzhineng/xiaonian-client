#!/usr/bin/env bash
set -e

ST_DIR="${SILLYTAVERN_DIR:-$HOME/SillyTavern}"
PLUGIN_DIR="$ST_DIR/plugins/st-iot-bridge"
EXT_DIR="$ST_DIR/public/extensions/third-party/st-iot-bridge"

echo "ST IoT Bridge Installer"
echo "======================="
echo "SillyTavern dir: $ST_DIR"

if [ ! -d "$ST_DIR" ]; then
    echo "ERROR: SillyTavern not found at $ST_DIR"
    echo "Set SILLYTAVERN_DIR env var or run from SillyTavern root"
    exit 1
fi

# Server plugin
echo "Installing server plugin..."
mkdir -p "$PLUGIN_DIR"
cp index.js "$PLUGIN_DIR/"
cp -r src "$PLUGIN_DIR/"
cp .env.example "$PLUGIN_DIR/"
cp package.json "$PLUGIN_DIR/"
cp -r scripts "$PLUGIN_DIR/" 2>/dev/null || true
cp -r docs "$PLUGIN_DIR/" 2>/dev/null || true

# Install deps
cd "$PLUGIN_DIR" && npm install --production 2>/dev/null || echo "  (npm install skipped, install manually if needed)"

# UI extension
echo "Installing UI extension..."
mkdir -p "$EXT_DIR"
cp ui/extension.js "$EXT_DIR/"
cp ui/manifest.json "$EXT_DIR/"
cp ui/settings.html "$EXT_DIR/" 2>/dev/null || true
cp ui/style.css "$EXT_DIR/" 2>/dev/null || true
cp ui/dashboard.html "$EXT_DIR/" 2>/dev/null || true

echo ""
echo "Done! Next steps:"
echo "1. cp $PLUGIN_DIR/.env.example $PLUGIN_DIR/.env"
echo "2. Edit $PLUGIN_DIR/.env with your device settings"
echo "3. Set IOT_ENABLED=true when ready"
echo "4. Restart SillyTavern"
echo "5. Open SillyTavern, then visit /api/plugins/st-iot-bridge/dashboard on the SillyTavern server"
echo "6. Run: npm run doctor"
