#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { GIB, createManagedRunRoot } = require('./disk-run-guard');
const {
  cleanupNpmAuditRuntimeSnapshots,
  cleanupValidatedNpmAuditRuntime,
  createOfflineBundleSnapshot,
} = require('./red-team-offline-evidence');
const { collectStagedDeliveryReports } = require('./release-report-collection');
const { spawnNpmSync } = require('./npm-runtime');

const root = path.resolve(__dirname, '..');
const deliveryOnly = process.argv.includes('--delivery-only');
let managedRun = null;
try {
  managedRun = createManagedRunRoot({
    prefix: 'st-iot-delivery-source-',
    label: deliveryOnly ? '完整交付验证' : '完整交付红队验证',
    estimatedBytes: 12 * GIB,
  });
} catch (error) {
  console.error(`交付验证未启动：${error.message || error}`);
  process.exitCode = 1;
}

if (managedRun) {
const snapshotParent = managedRun.root;
const snapshotRoot = path.join(snapshotParent, 'source');
const privateReportDir = path.join(snapshotParent, 'reports');
const sharedReportDir = path.join(os.homedir(), '.cache', 'st-iot-bridge', 'delivery');
const runId = crypto.randomUUID();
let worktreeAdded = false;
let cleanupOfflineBundle = () => {};
let offlineSnapshotRoot = '';

function run(command, args, options = {}) {
  const spawnOptions = {
    cwd: options.cwd || root,
    env: options.env || process.env,
    encoding: 'utf8',
    stdio: options.ticketFd
      ? ['inherit', 'inherit', 'inherit', options.ticketFd]
      : (options.capture ? 'pipe' : 'inherit'),
    timeout: options.timeout || 3_600_000,
    maxBuffer: 64 * 1024 * 1024,
  };
  const result = command === 'npm'
    ? spawnNpmSync(args, spawnOptions)
    : spawnSync(command, args, spawnOptions);
  if (result.error || result.status !== 0) {
    if (options.capture) {
      process.stdout.write(result.stdout || '');
      process.stderr.write(result.stderr || '');
    }
    throw new Error(`${command} ${args.join(' ')} failed: ${result.error?.message || `exit ${result.status}`}`);
  }
  return result;
}

function strictRuntimeEnvironment(extra = {}) {
  const allowed = new Set([
    'PATH', 'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH',
    'TMPDIR', 'TMP', 'TEMP', 'SYSTEMROOT', 'WINDIR', 'COMSPEC',
    'PATHEXT', 'LANG', 'LC_ALL', 'CI',
  ]);
  const clean = {};
  const aliases = new Map();
  for (const [key, value] of Object.entries(process.env)) {
    const canonicalKey = key.toUpperCase();
    if (!allowed.has(canonicalKey)) continue;
    const previous = aliases.get(canonicalKey);
    if (previous && previous.value !== value) {
      throw new Error(`conflicting coordinator environment aliases for ${canonicalKey}: ${previous.key} and ${key}`);
    }
    if (!previous) aliases.set(canonicalKey, { key, value });
    clean[canonicalKey] = value;
  }
  const userConfig = path.join(snapshotParent, 'user.npmrc');
  const globalConfig = path.join(snapshotParent, 'global.npmrc');
  fs.writeFileSync(userConfig, '', { mode: 0o600 });
  fs.writeFileSync(globalConfig, '', { mode: 0o600 });
  return {
    ...clean,
    TMPDIR: snapshotParent,
    TMP: snapshotParent,
    TEMP: snapshotParent,
    npm_config_userconfig: userConfig,
    npm_config_globalconfig: globalConfig,
    ...extra,
  };
}

function createTicketFd(purpose, sourceCommit) {
  const parentPath = fs.realpathSync(snapshotParent);
  const parentStat = fs.statSync(parentPath);
  const ticketPath = path.join(snapshotParent, `${purpose}-${crypto.randomUUID()}.json`);
  fs.writeFileSync(ticketPath, `${JSON.stringify({
    purpose,
    runId,
    sourceCommit,
    worktree: snapshotRoot,
    parent: {
      path: parentPath,
      dev: parentStat.dev,
      ino: parentStat.ino,
      uid: parentStat.uid,
    },
  })}\n`, { mode: 0o600 });
  const descriptor = fs.openSync(ticketPath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  fs.unlinkSync(ticketPath);
  return descriptor;
}

function runWithTicket(purpose, sourceCommit, args, env) {
  const descriptor = createTicketFd(purpose, sourceCommit);
  try {
    run(process.execPath, args, { cwd: snapshotRoot, env: { ...env, ST_IOT_DELIVERY_TICKET_FD: '3' }, ticketFd: descriptor });
  } finally {
    fs.closeSync(descriptor);
  }
}

function installLockedDependencies(offlineRoot, manifest) {
  const npmCache = path.join(offlineRoot, 'npm-cache', manifest.platformKey);
  const electronCache = path.join(offlineRoot, 'electron-cache', manifest.platformKey);
  const logsDir = path.join(snapshotParent, 'npm-logs');
  fs.mkdirSync(logsDir, { recursive: true });
  const env = strictRuntimeEnvironment({
    npm_config_cache: npmCache,
    npm_config_offline: 'true',
    electron_config_cache: electronCache,
    ELECTRON_MIRROR: '',
    npm_config_electron_mirror: '',
    npm_config_logs_dir: logsDir,
    PUPPETEER_SKIP_DOWNLOAD: '1',
  });
  for (const [relative, omitDev] of [
    ['.', true],
    ['integrations/control-panel', true],
    ['integrations/control-panel/backend', false],
    ['integrations/control-panel/frontend', false],
  ]) {
    run('npm', [
      'ci', '--offline', '--no-audit', '--no-fund', `--cache=${npmCache}`,
      ...(omitDev ? ['--omit=dev'] : []),
    ], { cwd: path.resolve(snapshotRoot, relative), env });
  }
}

function publishSharedReport(reportName, report) {
  fs.mkdirSync(sharedReportDir, { recursive: true, mode: 0o700 });
  const temporary = path.join(sharedReportDir, `.${reportName}.${crypto.randomUUID()}.tmp`);
  const descriptor = fs.openSync(
    temporary,
    fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | (fs.constants.O_NOFOLLOW || 0),
    0o600,
  );
  try {
    fs.writeFileSync(descriptor, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
  fs.renameSync(temporary, path.join(sharedReportDir, reportName));
}

function cleanupCoordinatorState({ cleanupRunRoot = true } = {}) {
  const failures = [];
  if (worktreeAdded) {
    const result = spawnSync('git', ['worktree', 'remove', '--force', snapshotRoot], {
      cwd: root,
      encoding: 'utf8',
    });
    if (result.error || result.status !== 0) {
      failures.push(new Error(`delivery worktree cleanup failed: ${result.error?.message || result.stderr || `exit ${result.status}`}`));
    } else {
      worktreeAdded = false;
    }
  }
  if (fs.existsSync(snapshotRoot)) failures.push(new Error(`delivery worktree remains after cleanup: ${snapshotRoot}`));
  try {
    cleanupOfflineBundle();
    cleanupOfflineBundle = () => {};
    if (offlineSnapshotRoot && fs.existsSync(path.dirname(offlineSnapshotRoot))) {
      throw new Error(`private offline snapshot remains after cleanup: ${offlineSnapshotRoot}`);
    }
  } catch (error) {
    failures.push(error);
  }
  try {
    cleanupNpmAuditRuntimeSnapshots(privateReportDir);
    if (cleanupRunRoot) {
      managedRun.cleanup();
      if (fs.existsSync(snapshotParent)) throw new Error(`delivery coordinator state remains after cleanup: ${snapshotParent}`);
    }
  } catch (error) {
    failures.push(error);
  }
  if (failures.length) throw new AggregateError(failures, 'delivery coordinator cleanup failed');
}

managedRun.setSignalCleanup(() => cleanupCoordinatorState({ cleanupRunRoot: false }));

const sharedReportNames = deliveryOnly
  ? ['latest.json']
  : ['latest.json', 'red-team-latest.json'];
let head = '';
let failure = null;
let stagedReports = new Map();

for (const reportName of sharedReportNames) {
  publishSharedReport(reportName, {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    runId,
    overall: 'blocked',
    phase: 'verification-in-progress',
    error: 'A previous pass is invalid while the current release verification is running.',
  });
}

try {
  const status = run('git', ['status', '--porcelain', '--untracked-files=all'], { capture: true }).stdout.trim();
  assert.strictEqual(status, '', 'release verification requires a clean committed worktree');
  head = run('git', ['rev-parse', 'HEAD'], { capture: true }).stdout.trim();
  const sourceOfflineAssets = path.resolve(process.env.ST_IOT_OFFLINE_ASSETS || '/tmp/st-iot-offline-assets-darwin-arm64-final');
  const sourceManifest = JSON.parse(fs.readFileSync(path.join(sourceOfflineAssets, 'offline-assets.json'), 'utf8'));
  assert.strictEqual(sourceManifest.sourceCommit, head, 'offline bundle is not bound to the clean release commit');
  const offlineSnapshot = createOfflineBundleSnapshot(sourceOfflineAssets, { tempParent: snapshotParent });
  cleanupOfflineBundle = offlineSnapshot.cleanup;
  offlineSnapshotRoot = offlineSnapshot.root;
  const offlineAssets = offlineSnapshot.root;
  const manifest = JSON.parse(fs.readFileSync(path.join(offlineAssets, 'offline-assets.json'), 'utf8'));

  fs.chmodSync(snapshotParent, 0o700);
  fs.mkdirSync(privateReportDir, { mode: 0o700 });
  run('git', ['worktree', 'add', '--detach', snapshotRoot, head]);
  worktreeAdded = true;
  run(process.execPath, ['scripts/verify-offline-assets.js', '--assets', offlineAssets], { cwd: snapshotRoot });
  installLockedDependencies(offlineAssets, manifest);
  const pythonArchive = path.join(offlineAssets, manifest.components.python.file);
  const wheelhouse = path.join(offlineAssets, 'python-wheels', manifest.platformKey);
  const runtimeEnv = strictRuntimeEnvironment({
    ST_IOT_REQUIRE_OFFLINE: '1',
    ST_IOT_DISABLE_MIRRORS: '1',
    ST_IOT_PYTHON_RUNTIME_ARCHIVE: pythonArchive,
    ST_IOT_PYTHON_WHEELHOUSE: wheelhouse,
  });
  run(process.execPath, ['-e', "const {preparePortablePython}=require('./scripts/install-plugin'); if (!preparePortablePython()) process.exit(1)"], { cwd: snapshotRoot, env: runtimeEnv });
  const portablePython = path.join(snapshotRoot, '.runtime', 'python', 'bin', 'python3');

  const env = strictRuntimeEnvironment({
    ST_IOT_DELIVERY_RUN_ID: runId,
    ST_IOT_DELIVERY_REPORT_DIR: privateReportDir,
    ST_IOT_OFFLINE_ASSETS: offlineAssets,
    ST_IOT_REQUIRE_OFFLINE: '1',
    ST_IOT_DISABLE_MIRRORS: '1',
    ST_IOT_PYTHON_WHEELHOUSE: wheelhouse,
    CUNZHI_BLE_PYTHON_BIN: portablePython,
  });
  runWithTicket('full-delivery', head, ['scripts/verify-delivery.js', '--full'], env);
  if (!deliveryOnly) {
    const bleRuntimePython = path.join(
      snapshotRoot,
      'integrations',
      'control-panel',
      '.venv-ble',
      process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python3',
    );
    assert.ok(
      fs.statSync(bleRuntimePython, { throwIfNoEntry: false })?.isFile(),
      `full delivery did not create the BLE runtime Python: ${bleRuntimePython}`,
    );
    run(bleRuntimePython, ['-I', '-c', 'import bleak'], { cwd: snapshotRoot, env });
    const redTeamEnv = {
      ...env,
      CUNZHI_BLE_PYTHON_BIN: bleRuntimePython,
    };
    runWithTicket('red-team', head, ['scripts/verify-red-team.js'], redTeamEnv);
  }

  stagedReports = collectStagedDeliveryReports({
    reportDir: privateReportDir,
    reportNames: sharedReportNames,
    root: snapshotRoot,
    runId,
  });
  const redTeamReport = stagedReports.get('red-team-latest.json');
  if (redTeamReport) {
    cleanupValidatedNpmAuditRuntime({ reportDir: privateReportDir, report: redTeamReport, cwd: snapshotRoot });
  }
} catch (error) {
  failure = error;
}

try {
  cleanupCoordinatorState();
} catch (cleanupError) {
  failure = failure
    ? new AggregateError([failure, cleanupError], 'release verification and coordinator cleanup both failed')
    : cleanupError;
}

if (!failure) {
  for (const [reportName, stagedReport] of stagedReports) {
    publishSharedReport(reportName, stagedReport);
  }
  console.log(JSON.stringify({ ok: true, runId, sourceCommit: head, reports: [...stagedReports.keys()] }, null, 2));
} else {
  const blocked = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    runId,
    sourceCommit: head,
    overall: 'blocked',
    phase: 'release-coordinator',
    error: failure.message || String(failure),
  };
  for (const reportName of sharedReportNames) {
    try {
      publishSharedReport(reportName, blocked);
    } catch (publishError) {
      console.error(publishError.stack || publishError.message || String(publishError));
    }
  }
  console.error(failure.stack || failure.message || String(failure));
  process.exitCode = 1;
}
}
