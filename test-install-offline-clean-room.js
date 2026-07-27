#!/usr/bin/env node

const assert = require('assert');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { GIB, createManagedRunRoot } = require('./scripts/disk-run-guard');
const { makeOfflineFixtureWritable } = require('./scripts/offline-test-fixture');

const rootDir = __dirname;
const assetsDir = path.resolve(process.env.ST_IOT_OFFLINE_ASSETS || '/tmp/st-iot-offline-assets-darwin-arm64-v2');
const managedRun = createManagedRunRoot({
  prefix: 'st-iot-offline-clean-room-',
  label: '完整离线安装验证',
  estimatedBytes: 8 * GIB,
});
const tempDir = managedRun.root;
const sourceDir = path.join(tempDir, 'source');
const homeDir = path.join(tempDir, 'home');
const targetDir = path.join(tempDir, 'SillyTavern-release');
const sandboxProfile = path.join(tempDir, 'deny-network.sb');
const fakePythonPath = path.join(tempDir, 'hostile-pythonpath');
let activeServer = null;
let activeServerLog = null;

function copyWorkingTreeSnapshot() {
  const listed = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: rootDir,
    encoding: 'buffer',
  });
  assert.strictEqual(listed.status, 0, String(listed.stderr || 'git ls-files failed'));
  for (const relative of listed.stdout.toString('utf8').split('\0').filter(Boolean)) {
    const source = path.join(rootDir, relative);
    if (!fs.statSync(source, { throwIfNoEntry: false })?.isFile()) continue;
    const target = path.join(sourceDir, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  }
}

function reservePort() {
  const result = spawnSync(process.execPath, ['-e', [
    "const net=require('net')",
    "const server=net.createServer()",
    "server.listen(0,'127.0.0.1',()=>{console.log(server.address().port);server.close()})",
  ].join(';')], { encoding: 'utf8' });
  assert.strictEqual(result.status, 0, result.stderr || 'failed to reserve port');
  return Number.parseInt(result.stdout, 10);
}

function strictEnvironment() {
  return {
    HOME: homeDir,
    PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
    TMPDIR: path.join(tempDir, 'tmp'),
    CI: '1',
    LANG: 'C',
    LC_ALL: 'C',
    ST_IOT_FORCE_PORTABLE_NODE: '1',
    ST_IOT_REQUIRE_OFFLINE: '1',
    ST_IOT_DISABLE_MIRRORS: '1',
    SILLYTAVERN_DIR: '',
    ELECTRON_CUSTOM_DIR: 'hostile-dir',
    ELECTRON_CUSTOM_FILENAME: 'hostile.zip',
    ELECTRON_CUSTOM_VERSION: '0.0.0',
    ELECTRON_RUN_AS_NODE: '1',
    npm_config_electron_custom_dir: 'hostile-npm-dir',
    npm_config_platform: 'win32',
    npm_config_arch: 'x64',
    force_no_cache: 'true',
    npm_config_script_shell: path.join(tempDir, 'hostile-shell'),
    npm_package_config_electron_custom_dir: 'hostile-package-config',
    PYTHONPATH: fakePythonPath,
    PIP_CONFIG_FILE: path.join(tempDir, 'hostile-pip.ini'),
    HTTPS_PROXY: 'http://127.0.0.1:9',
  };
}

function runStrictInstall(port, installTarget = targetDir) {
  return spawnSync('/usr/bin/sandbox-exec', [
    '-f', sandboxProfile,
    '/usr/bin/env', '-i',
    ...Object.entries(strictEnvironment()).map(([key, value]) => `${key}=${value}`),
    '/bin/bash', path.join(sourceDir, 'install-integrated.sh'),
    '--require-offline',
    '--install-sillytavern-dir', installTarget,
    '--sillytavern-port', String(port),
    '--no-start-control-panel',
    '--no-start-sillytavern',
    '--no-tty',
  ], {
    cwd: sourceDir,
    encoding: 'utf8',
    timeout: 15 * 60_000,
    maxBuffer: 64 * 1024 * 1024,
  });
}

function expectRejectedMutation({ label, port, mutate, restore, pattern }) {
  const rejectedTarget = path.join(tempDir, `rejected-${label}`);
  mutate();
  try {
    const result = runStrictInstall(port, rejectedTarget);
    assert.notStrictEqual(result.status, 0, `${label} mutation must fail`);
    assert.match(`${result.stdout}\n${result.stderr}`, pattern);
    assert.strictEqual(fs.existsSync(rejectedTarget), false, `${label} mutation must fail before target creation`);
  } finally {
    restore();
  }
}

function assertImport(command, args, cwd) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...process.env, HOME: homeDir },
    encoding: 'utf8',
    timeout: 30_000,
  });
  assert.strictEqual(result.status, 0, result.stderr || result.stdout);
  return result.stdout.trim();
}

function compareVersions(left, right) {
  const leftParts = String(left).split('.').map(Number);
  const rightParts = String(right).split('.').map(Number);
  for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index += 1) {
    const difference = (leftParts[index] || 0) - (rightParts[index] || 0);
    if (difference) return difference;
  }
  return 0;
}

async function waitFor(url, predicate, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) {
        const body = await response.json();
        if (predicate(body)) return body;
      }
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw lastError || new Error(`timed out waiting for ${url}`);
}

async function stopChild(child) {
  if (child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((resolve) => setTimeout(resolve, 5_000)),
  ]);
  if (child.exitCode === null) child.kill('SIGKILL');
}

managedRun.setSignalCleanup(async () => {
  if (activeServer) await stopChild(activeServer);
  activeServer = null;
  if (activeServerLog !== null) fs.closeSync(activeServerLog);
  activeServerLog = null;
});

async function main() {
  assert.strictEqual(process.platform, 'darwin', 'offline clean-room test currently requires macOS');
  assert.ok(fs.statSync('/usr/bin/sandbox-exec', { throwIfNoEntry: false })?.isFile(), 'sandbox-exec is required');
  assert.ok(fs.statSync(path.join(assetsDir, 'offline-assets.json'), { throwIfNoEntry: false })?.isFile(), `missing offline assets: ${assetsDir}`);
  fs.mkdirSync(sourceDir, { recursive: true });
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(path.join(tempDir, 'tmp'), { recursive: true });
  fs.mkdirSync(path.join(fakePythonPath, 'bleak'), { recursive: true });
  fs.writeFileSync(path.join(fakePythonPath, 'bleak', '__init__.py'), "raise RuntimeError('hostile external bleak imported')\n");
  copyWorkingTreeSnapshot();
  const offlineFixture = path.join(sourceDir, 'offline');
  fs.cpSync(assetsDir, offlineFixture, { recursive: true, verbatimSymlinks: true });
  makeOfflineFixtureWritable(offlineFixture);
  fs.writeFileSync(sandboxProfile, '(version 1)\n(allow default)\n(deny network*)\n');

  const networkProbe = spawnSync('/usr/bin/sandbox-exec', [
    '-f', sandboxProfile,
    '/usr/bin/curl', '-fsSI', '--connect-timeout', '2', 'https://example.com/',
  ], { encoding: 'utf8', timeout: 10_000 });
  assert.notStrictEqual(networkProbe.status, 0, 'network-denial sandbox must reject an HTTPS probe');

  const port = reservePort();
  const first = runStrictInstall(port);
  assert.strictEqual(first.status, 0, `${first.stdout}\n${first.stderr}`);
  const output = `${first.stdout}\n${first.stderr}`;
  assert.match(output, /离线发行资源校验通过/);
  assert.match(output, /正在使用随包离线依赖准备依赖/);
  assert.match(output, /正在使用随包离线 BLE 依赖准备 BLE 运行环境/);
  assert.doesNotMatch(output, /当前依赖源|国内备用依赖源|当前 Python 依赖源|国内备用 Python/);
  assert.match(output, /已按要求跳过 SillyTavern 自动启动/);
  assert.match(output, /控制终端已准备，请手动启动/);

  const portableNode = path.join(sourceDir, '.runtime', 'node', 'bin', 'node');
  const portablePython = path.join(sourceDir, '.runtime', 'python', 'bin', 'python3');
  const controlPanel = path.join(sourceDir, 'integrations', 'control-panel');
  const plugin = path.join(targetDir, 'plugins', 'st-iot-bridge');
  const blePython = path.join(controlPanel, '.venv-ble', 'bin', 'python3');
  assert.strictEqual(assertImport(portableNode, ['--version'], sourceDir), 'v22.23.0');
  assert.strictEqual(assertImport(portablePython, ['--version'], sourceDir), 'Python 3.12.13');
  const bleakFile = assertImport(blePython, ['-I', '-c', 'import bleak; print(bleak.__file__)'], controlPanel);
  assert.ok(bleakFile.startsWith(path.join(controlPanel, '.venv-ble')), `bleak escaped the isolated venv: ${bleakFile}`);
  assertImport(portableNode, ['-e', "require('express'); require('node-persist');"], targetDir);
  assertImport(portableNode, ['-e', "require('express'); require('./index.js');"], plugin);
  assertImport(portableNode, ['-e', "require('express'); require('mqtt');"], path.join(controlPanel, 'backend'));
  assertImport(portableNode, ['-e', "require('vite/package.json'); require('vue/package.json');"], path.join(controlPanel, 'frontend'));
  assert.ok(fs.statSync(path.join(controlPanel, 'frontend', 'dist', 'index.html'), { throwIfNoEntry: false })?.isFile());

  const electronPackage = path.join(controlPanel, 'node_modules', 'electron');
  const electronRelative = fs.readFileSync(path.join(electronPackage, 'path.txt'), 'utf8').trim();
  const electron = path.join(electronPackage, 'dist', electronRelative);
  const electronRelease = JSON.parse(fs.readFileSync(path.join(sourceDir, 'scripts', 'electron-runtime-release.json'), 'utf8'));
  const controlManifest = JSON.parse(fs.readFileSync(path.join(controlPanel, 'package.json'), 'utf8'));
  const controlLock = JSON.parse(fs.readFileSync(path.join(controlPanel, 'package-lock.json'), 'utf8'));
  assert.ok(compareVersions(electronRelease.version, '39.8.5') >= 0, 'offline Electron release regressed into the known vulnerable range');
  assert.strictEqual(controlManifest.dependencies.electron, electronRelease.version);
  assert.strictEqual(controlLock.packages['node_modules/electron'].version, electronRelease.version);
  assert.strictEqual(assertImport(electron, ['--version'], controlPanel).replace(/^v/, ''), electronRelease.version);

  const dependencyFiles = [
    path.join(targetDir, 'node_modules', 'express', 'package.json'),
    path.join(plugin, 'node_modules', 'express', 'package.json'),
    path.join(controlPanel, 'node_modules', 'electron', 'package.json'),
    path.join(controlPanel, 'backend', 'node_modules', 'express', 'package.json'),
    path.join(controlPanel, 'frontend', 'node_modules', 'vite', 'package.json'),
  ];
  const dependencyBodies = dependencyFiles.map((file) => fs.readFileSync(file, 'utf8'));
  for (const file of dependencyFiles) {
    const packageJson = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({ ...packageJson, stIotMutation: true }));
    assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).stIotMutation, true);
  }

  const second = runStrictInstall(port);
  assert.strictEqual(second.status, 0, `${second.stdout}\n${second.stderr}`);
  const offlineRefreshes = second.stdout.match(/正在使用随包离线依赖准备依赖/g) || [];
  assert.strictEqual(offlineRefreshes.length, 5, 'strict redeploy must rebuild all five npm dependency surfaces');
  for (const [index, file] of dependencyFiles.entries()) {
    assert.strictEqual(fs.readFileSync(file, 'utf8'), dependencyBodies[index], `strict redeploy did not restore ${file}`);
  }

  const serverLog = fs.openSync(path.join(tempDir, 'sillytavern.log'), 'w');
  activeServerLog = serverLog;
  const server = spawn(portableNode, ['server.js'], {
    cwd: targetDir,
    env: { ...process.env, HOME: homeDir },
    stdio: ['ignore', serverLog, serverLog],
    detached: false,
  });
  activeServer = server;
  try {
    await waitFor(`http://127.0.0.1:${port}/csrf-token`, (body) => typeof body?.token === 'string' && body.token.length > 0);
    const status = await waitFor(`http://127.0.0.1:${port}/api/plugins/st-iot-bridge/status`, (body) => body?.ok === true);
    assert.strictEqual(status.ok, true);
  } finally {
    await stopChild(server);
    activeServer = null;
    fs.closeSync(serverLog);
    activeServerLog = null;
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(sourceDir, 'offline', 'offline-assets.json'), 'utf8'));
  const npmRelative = manifest.files.find((entry) => entry.path.includes('npm-cache/') && entry.path.includes('/content-v2/'))?.path;
  const wheelRelative = manifest.files.find((entry) => entry.path.endsWith('.whl'))?.path;
  const electronRelativeAsset = manifest.components.electron.file;
  const pythonRelativeAsset = manifest.components.python.file;
  assert.ok(npmRelative && wheelRelative && electronRelativeAsset && pythonRelativeAsset);

  const npmAsset = path.join(sourceDir, 'offline', npmRelative);
  const npmBackup = `${npmAsset}.mutation`;
  expectRejectedMutation({
    label: 'missing-npm-cache-entry',
    port,
    mutate() { fs.renameSync(npmAsset, npmBackup); },
    restore() { fs.renameSync(npmBackup, npmAsset); },
    pattern: /file set mismatch/,
  });

  const wheelAsset = path.join(sourceDir, 'offline', wheelRelative);
  const wheelSize = fs.statSync(wheelAsset).size;
  expectRejectedMutation({
    label: 'truncated-wheel',
    port,
    mutate() { fs.truncateSync(wheelAsset, Math.max(1, wheelSize - 17)); },
    restore() { fs.copyFileSync(path.join(assetsDir, wheelRelative), wheelAsset); },
    pattern: /size mismatch|hash mismatch/,
  });

  const electronAsset = path.join(sourceDir, 'offline', electronRelativeAsset);
  const electronWrongLayout = path.join(sourceDir, 'offline', 'electron-cache', path.basename(electronAsset));
  expectRejectedMutation({
    label: 'wrong-electron-layout',
    port,
    mutate() {
      fs.mkdirSync(path.dirname(electronWrongLayout), { recursive: true });
      fs.renameSync(electronAsset, electronWrongLayout);
    },
    restore() { fs.renameSync(electronWrongLayout, electronAsset); },
    pattern: /file set mismatch/,
  });

  const pythonAsset = path.join(sourceDir, 'offline', pythonRelativeAsset);
  const pythonSize = fs.statSync(pythonAsset).size;
  expectRejectedMutation({
    label: 'corrupt-python-runtime',
    port,
    mutate() { fs.appendFileSync(pythonAsset, 'mutation'); },
    restore() { fs.truncateSync(pythonAsset, pythonSize); },
    pattern: /size mismatch|hash mismatch/,
  });

  const requirements = path.join(sourceDir, 'integrations', 'control-panel', 'backend', 'inner-tools', 'requirements.txt');
  const originalRequirements = fs.readFileSync(requirements, 'utf8');
  expectRejectedMutation({
    label: 'changed-requirements',
    port,
    mutate() { fs.writeFileSync(requirements, `${originalRequirements.trimEnd()}\n# mutation\n`); },
    restore() { fs.writeFileSync(requirements, originalRequirements); },
    pattern: /different source inputs/,
  });

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'fresh-install-tested',
    platform: `${process.platform}-${process.arch}`,
    checked: [
      'network denial independently probed',
      'empty HOME and empty SillyTavern target',
      'portable Node and npm without system Node path',
      'portable Python 3.12 and ABI-matched BLE wheels',
      'five npm dependency surfaces with real lifecycle scripts',
      'Electron binary version from official cache layout',
      'hostile Electron environment overrides removed before consumption',
      'hostile npm, proxy, pip, and Python import environment removed before consumption',
      'frontend production build and runtime imports',
      'strict-offline redeploy restores five tampered npm dependency surfaces',
      'isolated SillyTavern and plugin HTTP identities',
      'real missing-cache, wheel, Electron, Python, and source-input mutations rejected before target creation',
    ],
  }, null, 2));
}

main().catch((error) => {
  console.error(error.stack || error.message || String(error));
  process.exitCode = 1;
}).finally(() => {
  if (process.env.ST_IOT_KEEP_CLEAN_ROOM === '1') {
    console.error('ST_IOT_KEEP_CLEAN_ROOM 已忽略；大型验证不再保留可重建依赖树。');
  }
  managedRun.cleanup();
});
