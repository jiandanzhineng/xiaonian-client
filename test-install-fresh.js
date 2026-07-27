const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { GIB, createManagedRunRoot } = require('./scripts/disk-run-guard');

const rootDir = __dirname;
const managedRun = createManagedRunRoot({
  prefix: 'st-iot-bridge-fresh-install-',
  label: '插件全新安装验证',
  estimatedBytes: 3 * GIB,
});
const tempDir = managedRun.root;
const stDir = path.join(tempDir, 'SillyTavern-release');
const pluginDir = path.join(stDir, 'plugins', 'st-iot-bridge');
const uiDir = path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', 'st-iot-bridge');
const homeDir = path.join(tempDir, 'home');
const npmCacheDir = path.join(tempDir, 'npm-cache');
const npmUserConfig = path.join(tempDir, 'user.npmrc');
const npmGlobalConfig = path.join(tempDir, 'global.npmrc');

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: options.cwd || rootDir,
    env: {
      ...process.env,
      CI: '1',
      SILLYTAVERN_DIR: stDir,
      HOME: homeDir,
      USERPROFILE: homeDir,
      npm_config_cache: npmCacheDir,
      npm_config_userconfig: npmUserConfig,
      npm_config_globalconfig: npmGlobalConfig,
    },
    encoding: 'utf8',
    timeout: options.timeout || 180_000,
  });
}

function installPlugin(extraArgs = []) {
  return run(process.execPath, [
    path.join(rootDir, 'scripts', 'install-plugin.js'),
    '--sillytavern-dir', stDir,
    '--sillytavern-port', '8001',
    '--skip-sillytavern-npm-install',
    '--skip-control-panel',
    '--no-start-sillytavern',
    '--no-tty',
    ...extraArgs,
  ]);
}

function occurrences(body, pattern) {
  return (body.match(pattern) || []).length;
}

try {
  fs.mkdirSync(homeDir, { recursive: true });
  fs.writeFileSync(npmUserConfig, '', { mode: 0o600 });
  fs.writeFileSync(npmGlobalConfig, '', { mode: 0o600 });
  fs.mkdirSync(path.join(stDir, 'default'), { recursive: true });
  fs.mkdirSync(path.join(stDir, 'public'), { recursive: true });
  fs.writeFileSync(path.join(stDir, 'default', 'config.yaml'), 'enableServerPlugins: false\n', 'utf8');
  fs.writeFileSync(path.join(stDir, 'package.json'), JSON.stringify({ name: 'sillytavern', version: '1.18.0', engines: { node: '>= 20' } }), 'utf8');

  const install = installPlugin(['--force-npm-install']);
  assert.strictEqual(install.status, 0, install.stderr || install.stdout);

  const firstConfig = fs.readFileSync(path.join(stDir, 'config.yaml'), 'utf8');
  assert.match(firstConfig, /^enableServerPlugins: true$/m);
  assert.match(firstConfig, /^port: 8001$/m);
  assert.strictEqual(fs.existsSync(path.join(pluginDir, 'node_modules', 'express', 'package.json')), true);
  assert.strictEqual(fs.existsSync(path.join(pluginDir, 'node_modules', 'node-fetch', 'package.json')), true);
  assert.strictEqual(fs.existsSync(path.join(uiDir, 'extension.js')), true);

  const expectedManifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'ui', 'manifest.json'), 'utf8'));
  const installedManifest = JSON.parse(fs.readFileSync(path.join(uiDir, 'manifest.json'), 'utf8'));
  const installedPackage = JSON.parse(fs.readFileSync(path.join(pluginDir, 'package.json'), 'utf8'));
  assert.strictEqual(installedManifest.version, expectedManifest.version);
  assert.strictEqual(installedPackage.version, expectedManifest.version);
  assert.strictEqual(
    fs.readFileSync(path.join(uiDir, 'extension.js'), 'utf8'),
    fs.readFileSync(path.join(rootDir, 'ui', 'extension.js'), 'utf8'),
  );

  const redeploy = installPlugin();
  assert.strictEqual(redeploy.status, 0, redeploy.stderr || redeploy.stdout);
  assert.match(redeploy.stdout, /插件依赖已就绪/);
  const redeployedConfig = fs.readFileSync(path.join(stDir, 'config.yaml'), 'utf8');
  assert.strictEqual(occurrences(redeployedConfig, /^enableServerPlugins:/gm), 1);
  assert.strictEqual(occurrences(redeployedConfig, /^port:/gm), 1);
  assert.strictEqual(fs.existsSync(path.join(pluginDir, 'node_modules', 'express', 'package.json')), true);
  assert.strictEqual(fs.existsSync(path.join(pluginDir, 'node_modules', 'node-fetch', 'package.json')), true);

  const importCheck = run(process.execPath, ['-e', "require('./index.js'); console.log('plugin-import-ok')"], {
    cwd: pluginDir,
    timeout: 30_000,
  });
  assert.strictEqual(importCheck.status, 0, importCheck.stderr || importCheck.stdout);
  assert.match(importCheck.stdout, /plugin-import-ok/);

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'fresh-install-tested',
    checked: ['empty target and host npm state', 'online dependency install', 'server plugin enablement', 'port 8001', 'UI copy and version', 'idempotent redeploy', 'plugin import'],
  }, null, 2));
} finally {
  managedRun.cleanup();
}
