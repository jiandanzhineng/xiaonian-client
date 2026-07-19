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

    const result = spawnSync(process.execPath, [path.join(rootDir, 'scripts', 'install-plugin.js'), '--sillytavern-dir', stDir, '--skip-npm-install', '--skip-control-panel'], {
        cwd: rootDir,
        env: {
            ...process.env,
            SILLYTAVERN_DIR: stDir,
        },
        encoding: 'utf8',
    });

    assert.strictEqual(result.status, 0, result.stderr || result.stdout);
    assert.match(fs.readFileSync(path.join(stDir, 'config.yaml'), 'utf8'), /^enableServerPlugins: true$/m);
    assert.match(fs.readFileSync(path.join(pluginDir, '.env'), 'utf8'), /^IOT_ENABLED=false$/m);
    for (const file of ['install-macos.command', 'install-windows.cmd', 'install-windows.ps1', 'scripts/install-plugin.js']) {
        assert.strictEqual(fs.existsSync(path.join(pluginDir, file)), true, `installer should copy ${file}`);
    }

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

    console.log(JSON.stringify({
        ok: true,
        checked: ['safe env initialization', 'server plugin enablement', 'cross-platform installer files', 'new extension path', 'legacy extension compatibility', 'versioned UI cache refresh', 'post-initialization safety notice'],
    }, null, 2));
} finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
}
