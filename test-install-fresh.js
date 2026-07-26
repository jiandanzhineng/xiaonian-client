const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = __dirname;
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-bridge-fresh-install-'));
const stDir = path.join(tempDir, 'SillyTavern-release');
const pluginDir = path.join(stDir, 'plugins', 'st-iot-bridge');
const uiDir = path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', 'st-iot-bridge');

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: options.cwd || rootDir,
    env: { ...process.env, CI: '1', SILLYTAVERN_DIR: stDir },
    encoding: 'utf8',
    timeout: options.timeout || 180_000,
  });
}

try {
  fs.mkdirSync(path.join(stDir, 'default'), { recursive: true });
  fs.mkdirSync(path.join(stDir, 'public'), { recursive: true });
  fs.writeFileSync(path.join(stDir, 'default', 'config.yaml'), 'enableServerPlugins: false\n', 'utf8');

  const install = run(process.execPath, [
    path.join(rootDir, 'scripts', 'install-plugin.js'),
    '--sillytavern-dir', stDir,
    '--sillytavern-port', '8001',
    '--force-npm-install',
    '--skip-control-panel',
    '--no-tty',
  ]);
  assert.strictEqual(install.status, 0, install.stderr || install.stdout);

  const config = fs.readFileSync(path.join(stDir, 'config.yaml'), 'utf8');
  assert.match(config, /^enableServerPlugins: true$/m);
  assert.match(config, /^port: 8001$/m);
  assert.strictEqual(fs.existsSync(path.join(pluginDir, 'node_modules', 'express', 'package.json')), true);
  assert.strictEqual(fs.existsSync(path.join(pluginDir, 'node_modules', 'node-fetch', 'package.json')), true);
  assert.strictEqual(fs.existsSync(path.join(uiDir, 'extension.js')), true);

  const importCheck = run(process.execPath, ['-e', "require('./index.js'); console.log('plugin-import-ok')"], {
    cwd: pluginDir,
    timeout: 30_000,
  });
  assert.strictEqual(importCheck.status, 0, importCheck.stderr || importCheck.stdout);
  assert.match(importCheck.stdout, /plugin-import-ok/);

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'fresh-install-tested',
    checked: ['empty target', 'real dependency install', 'server plugin enablement', 'port 8001', 'UI copy', 'plugin import'],
  }, null, 2));
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
