const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { createDeliveryCheckEnvironment } = require('./scripts/delivery-check-environment');
const { GIB, createManagedRunRoot } = require('./scripts/disk-run-guard');

const rootDir = __dirname;
const managedRun = createManagedRunRoot({
  prefix: 'st-iot-bridge-clean-room-',
  label: '完整干净环境安装验证',
  estimatedBytes: 8 * GIB,
});
const tempDir = managedRun.root;
const sourceDir = path.join(tempDir, 'source');
const stDir = path.join(tempDir, 'SillyTavern-release');
const controlPanelDir = path.join(sourceDir, 'integrations', 'control-panel');
const pluginDir = path.join(stDir, 'plugins', 'st-iot-bridge');
const homeDir = path.join(tempDir, 'home');
const npmCacheDir = path.join(tempDir, 'npm-cache');
const npmUserConfig = path.join(tempDir, 'user.npmrc');
const npmGlobalConfig = path.join(tempDir, 'global.npmrc');
const portProbe = spawnSync(process.execPath, ['-e', [
  "const net=require('net')",
  "const server=net.createServer()",
  "server.listen(0,'127.0.0.1',()=>{console.log(server.address().port);server.close()})",
].join(';')], { encoding: 'utf8' });
assert.strictEqual(portProbe.status, 0, portProbe.stderr || 'failed to reserve isolated port');
const isolatedControlPanelPort = Number.parseInt(portProbe.stdout, 10);
assert.ok(Number.isInteger(isolatedControlPanelPort) && isolatedControlPanelPort > 0);

function run(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: options.cwd || rootDir,
    env: {
      ...createDeliveryCheckEnvironment(process.env),
      CI: '1',
      PUPPETEER_SKIP_DOWNLOAD: '1',
      HOME: homeDir,
      USERPROFILE: homeDir,
      npm_config_cache: npmCacheDir,
      npm_config_userconfig: npmUserConfig,
      npm_config_globalconfig: npmGlobalConfig,
      SILLYTAVERN_DIR: stDir,
      ST_IOT_CONTROL_PANEL_PORT: String(isolatedControlPanelPort),
      ...options.env,
    },
    encoding: 'utf8',
    timeout: options.timeout || 600_000,
    maxBuffer: 20 * 1024 * 1024,
  });
}

function copyWorkingTreeSnapshot() {
  const listed = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: rootDir, encoding: 'buffer' });
  assert.strictEqual(listed.status, 0, String(listed.stderr || 'git ls-files failed'));
  for (const relative of listed.stdout.toString('utf8').split('\0').filter(Boolean)) {
    const source = path.join(rootDir, relative);
    if (!fs.existsSync(source) || !fs.statSync(source).isFile()) continue;
    const target = path.join(sourceDir, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  }
}

function install(extraArgs = []) {
  return run(process.execPath, [
    path.join(sourceDir, 'scripts', 'install-plugin.js'),
    '--sillytavern-dir', stDir,
    '--sillytavern-port', '8001',
    '--skip-sillytavern-npm-install',
    '--no-start-control-panel',
    '--no-start-sillytavern',
    '--no-tty',
    ...extraArgs,
  ], { cwd: sourceDir });
}

function assertImport(cwd, expression) {
  const result = run(process.execPath, ['-e', expression], { cwd, timeout: 30_000 });
  assert.strictEqual(result.status, 0, result.stderr || result.stdout);
}

try {
  copyWorkingTreeSnapshot();
  fs.mkdirSync(homeDir, { recursive: true });
  fs.writeFileSync(npmUserConfig, '', { mode: 0o600 });
  fs.writeFileSync(npmGlobalConfig, '', { mode: 0o600 });
  fs.mkdirSync(path.join(stDir, 'default'), { recursive: true });
  fs.mkdirSync(path.join(stDir, 'public'), { recursive: true });
  fs.writeFileSync(path.join(stDir, 'default', 'config.yaml'), 'enableServerPlugins: false\n', 'utf8');
  fs.writeFileSync(path.join(stDir, 'package.json'), JSON.stringify({ name: 'sillytavern', version: '1.18.0', engines: { node: '>= 20' } }), 'utf8');

  const first = install(['--force-npm-install']);
  assert.strictEqual(first.status, 0, first.stderr || first.stdout);
  assert.strictEqual(fs.existsSync(path.join(pluginDir, 'node_modules', 'express', 'package.json')), true);
  assert.strictEqual(fs.existsSync(path.join(controlPanelDir, 'node_modules', '.bin', process.platform === 'win32' ? 'electron.cmd' : 'electron')), true);
  assert.strictEqual(fs.existsSync(path.join(controlPanelDir, 'backend', 'node_modules', 'express', 'package.json')), true);
  assert.strictEqual(fs.existsSync(path.join(controlPanelDir, 'frontend', 'node_modules', 'vite', 'package.json')), true);
  assert.strictEqual(fs.existsSync(path.join(controlPanelDir, 'frontend', 'dist', 'index.html')), true);

  assertImport(pluginDir, "require('./index.js'); require('express');");
  assertImport(path.join(controlPanelDir, 'backend'), "require('express'); require('mqtt');");
  assertImport(path.join(controlPanelDir, 'frontend'), "require('vite/package.json'); require('vue/package.json');");

  if (process.platform !== 'win32') {
    const runtime = path.join(controlPanelDir, '.venv-ble', 'bin', 'python3');
    assert.strictEqual(fs.existsSync(runtime), true);
    const runtimeCheck = run(runtime, ['-c', 'import bleak; print(bleak.__package__)'], { cwd: controlPanelDir });
    assert.strictEqual(runtimeCheck.status, 0, runtimeCheck.stderr || runtimeCheck.stdout);
  }

  const second = install();
  assert.strictEqual(second.status, 0, second.stderr || second.stdout);
  assert.match(second.stdout, /插件依赖已就绪/);
  assert.match(second.stdout, /控制终端依赖已就绪/);
  assert.match(second.stdout, /控制终端页面已是最新版本/);
  assert.match(second.stdout, /控制终端已准备，请手动启动/);
  assert.match(second.stdout, /已按要求跳过 SillyTavern 自动启动/);
  assert.doesNotMatch(second.stdout, /控制终端已启动/);

  const config = fs.readFileSync(path.join(stDir, 'config.yaml'), 'utf8');
  assert.strictEqual((config.match(/^enableServerPlugins:/gm) || []).length, 1);
  assert.strictEqual((config.match(/^port:/gm) || []).length, 1);

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'fresh-install-tested',
    checked: [
      'tracked clean source snapshot',
      'empty HOME, npm cache, and npm configuration',
      'plugin production dependencies',
      'control desktop dependencies',
      'backend dependencies',
      'frontend dependencies and production build',
      'fresh BLE virtual environment',
      'runtime imports',
      'idempotent full redeploy',
    ],
  }, null, 2));
} finally {
  managedRun.cleanup();
}
