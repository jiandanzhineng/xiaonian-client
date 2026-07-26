const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = __dirname;
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-bridge-install-'));
const stDir = path.join(tempDir, 'SillyTavern-release');
const uiDir = path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', 'st-iot-bridge');
const legacyUiDir = path.join(stDir, 'public', 'extensions', 'third-party', 'st-iot-bridge');
const pluginDir = path.join(stDir, 'plugins', 'st-iot-bridge');

try {
    fs.mkdirSync(path.join(stDir, 'default'), { recursive: true });
    fs.mkdirSync(legacyUiDir, { recursive: true });
    fs.writeFileSync(path.join(stDir, 'default', 'config.yaml'), 'enableServerPlugins: false\n');

    const result = spawnSync(process.execPath, [path.join(rootDir, 'scripts', 'install-plugin.js'), '--sillytavern-dir', stDir, '--sillytavern-port', '8001', '--skip-npm-install', '--skip-control-panel'], {
        cwd: rootDir,
        env: {
            ...process.env,
            SILLYTAVERN_DIR: stDir,
        },
        encoding: 'utf8',
    });

    assert.strictEqual(result.status, 0, result.stderr || result.stdout);
    assert.match(fs.readFileSync(path.join(stDir, 'config.yaml'), 'utf8'), /^enableServerPlugins: true$/m);
    assert.match(fs.readFileSync(path.join(stDir, 'config.yaml'), 'utf8'), /^port: 8001$/m);
    assert.match(fs.readFileSync(path.join(pluginDir, '.env'), 'utf8'), /^IOT_ENABLED=false$/m);
    for (const file of ['install-macos.command', 'install-windows.cmd', 'install-windows.ps1', 'scripts/install-plugin.js']) {
        assert.strictEqual(fs.existsSync(path.join(pluginDir, file)), true, `installer should copy ${file}`);
    }
    const copiedInstaller = fs.readFileSync(path.join(pluginDir, 'scripts', 'install-plugin.js'), 'utf8');
    assert.match(copiedInstaller, /pluginDependenciesReady/);
    assert.match(copiedInstaller, /--force-npm-install/);
    assert.match(copiedInstaller, /--sillytavern-port/);

    for (const file of ['extension.js', 'manifest.json', 'settings.html', 'style.css']) {
        assert.strictEqual(
            fs.readFileSync(path.join(uiDir, file), 'utf8'),
            fs.readFileSync(path.join(rootDir, 'ui', file), 'utf8'),
            `new extension path should contain ${file}`,
        );
        assert.strictEqual(
            fs.readFileSync(path.join(legacyUiDir, file), 'utf8'),
            fs.readFileSync(path.join(rootDir, 'ui', file), 'utf8'),
            `existing legacy extension path should contain ${file}`,
        );
    }

    const manifest = JSON.parse(fs.readFileSync(path.join(uiDir, 'manifest.json'), 'utf8'));
    const extensionSource = fs.readFileSync(path.join(uiDir, 'extension.js'), 'utf8');
    assert.strictEqual(manifest.version, require('./package.json').version);
    assert.match(manifest.js, new RegExp(`\\?v=${manifest.version.replace(/\\./g, '\\\\.')}$`));
    assert.match(manifest.css, new RegExp(`\\?v=${manifest.version.replace(/\\./g, '\\\\.')}$`));
    assert.match(extensionSource, /SAFETY_NOTICE_MAX_WAIT_MS/);
    assert.match(extensionSource, /\['preloader', 'loader'\]/);
    assert.match(extensionSource, /HUD_VERSION = '1\.1\.12'/);
    assert.match(extensionSource, /普通剧情对话由 AI NPC 自主导演/);
    assert.match(extensionSource, /本地玩法引擎接管真机/);
    assert.match(extensionSource, /设备清单：在线 \$\{onlineCount\} 台 \/ 共 \$\{deviceList\.length\} 条记录/);
    assert.match(extensionSource, /不得沿用旧聊天、角色设定或自行猜测/);
    assert.match(extensionSource, /deviceCount: snapshots\.length/);
    assert.match(extensionSource, /controllableOnlineCount/);
    assert.doesNotMatch(extensionSource, /普通聊天不要触发设备/);
    assert.match(extensionSource, /function normalizeHudOutputState/);
    assert.match(extensionSource, /function renderHudInputStatus/);
    assert.match(extensionSource, /<div class="st-iot-hud-card-title">感应输入<\/div>/);
    assert.match(extensionSource, /<div class="st-iot-hud-card-title">真机输出状态<\/div>/);
    assert.match(extensionSource, /<div class="st-iot-hud-card-title">剧情承接<\/div>/);
    assert.match(extensionSource, /data-action="stop-strength">停止震动<\/button>/);
    assert.match(extensionSource, /data-action="stop-shock">急停电击<\/button>/);
    assert.match(extensionSource, /data-action="stop-all">全部停止<\/button>/);
    assert.doesNotMatch(extensionSource, /<div class="st-iot-hud-card-title">关键实时值<\/div>/);
    assert.doesNotMatch(extensionSource, /st-iot-hud-chip/);
    assert.match(extensionSource, /HUD_DISPLAY_KEY = 'st_iot_hud_display_preferences'/);
    assert.match(extensionSource, /data-slot="display-controls"/);
    assert.match(extensionSource, /仅调整当前酒馆面板/);
    assert.match(extensionSource, /sessionStorage\.getItem\('st_iot_control_token'\)/);
    assert.doesNotMatch(extensionSource, /const token = localStorage\.getItem\('st_iot_control_token'\)/);
    assert.match(extensionSource, /state\.value, state\.intensity/);
    assert.match(extensionSource, /function reflectHudCommandResult/);
    assert.match(extensionSource, /fetchPluginReflect\('\/capability'/);
    assert.match(extensionSource, /fetchPluginReflect\('\/shock'/);

    console.log(JSON.stringify({
        ok: true,
        checked: ['safe env initialization', 'server plugin enablement', 'port 8001 reservation', 'cross-platform installer files', 'lightweight redeploy guard', 'new extension path', 'legacy extension compatibility', 'versioned UI cache refresh', 'post-initialization safety notice', 'AI NPC director prompt', 'authoritative device inventory prompt', 'compact HUD input visualization', 'Tavern-only HUD display preferences', 'HUD output normalization', 'HUD command reflection'],
    }, null, 2));
} finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
}
