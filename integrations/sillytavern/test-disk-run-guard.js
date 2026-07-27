#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  GIB,
  assertDiskBudget,
  assertDiskBudgets,
  createManagedRunRoot,
} = require('./scripts/disk-run-guard');

const rootDir = __dirname;
const tempParent = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-disk-guard-test-'));
const leaseRoot = path.join(tempParent, 'lease');
const statfsWith = (available) => () => ({ bavail: BigInt(available), bsize: 1n });

try {
  const boundary = assertDiskBudget({
    label: '边界测试',
    estimatedBytes: 64 * 1024 * 1024,
    reserveBytes: 64 * 1024 * 1024,
    targetPath: tempParent,
    env: {},
    statfsImpl: statfsWith(128 * 1024 * 1024),
  });
  assert.strictEqual(boundary.requiredBytes, String(128 * 1024 * 1024));
  const protectedReserve = assertDiskBudget({
    label: '保留空间下限测试',
    estimatedBytes: 64 * 1024 * 1024,
    reserveBytes: 128 * 1024 * 1024,
    targetPath: tempParent,
    env: { ST_IOT_MIN_FREE_GIB: '0.01' },
    statfsImpl: statfsWith(256 * 1024 * 1024),
  });
  assert.strictEqual(protectedReserve.reserveBytes, String(128 * 1024 * 1024));

  let lowSpaceError;
  try {
    assertDiskBudget({
      label: '空间不足测试',
      estimatedBytes: 64 * 1024 * 1024,
      reserveBytes: 64 * 1024 * 1024,
      targetPath: tempParent,
      env: {},
      statfsImpl: statfsWith((128 * 1024 * 1024) - 1),
    });
  } catch (error) {
    lowSpaceError = error;
  }
  assert.strictEqual(lowSpaceError?.code, 'DISK_BUDGET_EXCEEDED');
  assert.strictEqual(lowSpaceError?.diskBudget.requiredBytes, String(128 * 1024 * 1024));
  const entriesBeforeRejectedRun = fs.readdirSync(tempParent).sort();
  assert.throws(() => createManagedRunRoot({
    prefix: 'st-iot-rejected-',
    label: '拒绝创建测试',
    estimatedBytes: 64 * 1024 * 1024,
    reserveBytes: 64 * 1024 * 1024,
    tempParent,
    leaseRoot,
    env: {},
    statfsImpl: statfsWith((128 * 1024 * 1024) - 1),
  }), (error) => error?.code === 'DISK_BUDGET_EXCEEDED');
  assert.deepStrictEqual(fs.readdirSync(tempParent).sort(), entriesBeforeRejectedRun);
  assert.throws(
    () => assertDiskBudget({ estimatedBytes: -1, targetPath: tempParent, env: {}, statfsImpl: statfsWith(GIB) }),
    /正整数/,
  );
  assert.throws(
    () => assertDiskBudget({ estimatedBytes: 64 * 1024 * 1024, targetPath: tempParent, env: { ST_IOT_MIN_FREE_GIB: '-1' }, statfsImpl: statfsWith(GIB) }),
    /非负数字/,
  );
  const missingTarget = path.join(tempParent, 'not-created', 'output');
  const combined = assertDiskBudgets({
    label: '同卷累计测试',
    allocations: [
      { label: '临时区', targetPath: tempParent, estimatedBytes: 64 * 1024 * 1024 },
      { label: '输出区', targetPath: missingTarget, estimatedBytes: 64 * 1024 * 1024 },
    ],
    reserveBytes: 64 * 1024 * 1024,
    env: {},
    statfsImpl: statfsWith(192 * 1024 * 1024),
  });
  assert.strictEqual(combined.filesystems.length, 1);
  assert.strictEqual(combined.filesystems[0].estimatedBytes, String(128 * 1024 * 1024));
  assert.strictEqual(combined.filesystems[0].probePath, fs.realpathSync(tempParent));
  assert.strictEqual(fs.existsSync(path.join(tempParent, 'not-created')), false);
  assert.throws(() => assertDiskBudgets({
    label: '同卷累计不足测试',
    allocations: [
      { targetPath: tempParent, estimatedBytes: 64 * 1024 * 1024 },
      { targetPath: missingTarget, estimatedBytes: 64 * 1024 * 1024 },
    ],
    reserveBytes: 64 * 1024 * 1024,
    env: {},
    statfsImpl: statfsWith((192 * 1024 * 1024) - 1),
  }), (error) => error?.code === 'DISK_BUDGET_EXCEEDED'
    && error.diskBudget.estimatedBytes === String(128 * 1024 * 1024));

  const oldRun = path.join(tempParent, 'st-iot-managed-old');
  fs.mkdirSync(oldRun);
  fs.writeFileSync(path.join(oldRun, 'keep'), 'unowned');
  const managed = createManagedRunRoot({
    prefix: 'st-iot-managed-',
    label: '受管运行根测试',
    estimatedBytes: 64 * 1024 * 1024,
    reserveBytes: 0,
    tempParent,
    leaseRoot,
    env: {},
    statfsImpl: statfsWith(GIB),
  });
  assert.strictEqual(fs.existsSync(path.join(managed.root, '.st-iot-owned-run.json')), true);
  assert.notStrictEqual(managed.root, oldRun);
  assert.throws(() => createManagedRunRoot({
    prefix: 'st-iot-overlap-',
    label: '并发运行测试',
    estimatedBytes: 64 * 1024 * 1024,
    reserveBytes: 0,
    tempParent,
    leaseRoot,
    env: {},
    statfsImpl: statfsWith(GIB),
  }), (error) => error?.code === 'DISK_RUN_ALREADY_ACTIVE');
  assert.strictEqual(managed.cleanup().removed, true);
  assert.strictEqual(managed.cleanup().removed, false);
  assert.strictEqual(fs.readFileSync(path.join(oldRun, 'keep'), 'utf8'), 'unowned');

  const swapped = createManagedRunRoot({
    prefix: 'st-iot-swapped-',
    label: '身份漂移测试',
    estimatedBytes: 64 * 1024 * 1024,
    reserveBytes: 0,
    tempParent,
    leaseRoot,
    env: {},
    statfsImpl: statfsWith(GIB),
  });
  const displaced = `${swapped.root}.displaced`;
  fs.renameSync(swapped.root, displaced);
  fs.mkdirSync(swapped.root);
  assert.throws(() => swapped.cleanup(), (error) => error?.code === 'RUN_ROOT_IDENTITY_CHANGED');
  assert.strictEqual(fs.existsSync(swapped.root), true);
  fs.rmSync(swapped.root, { recursive: true, force: true });
  fs.rmSync(displaced, { recursive: true, force: true });
  swapped.cleanup();

  if (process.platform !== 'win32') {
    const signalLeaseRoot = path.join(tempParent, 'signal-lease');
    const signalProbe = spawnSync(process.execPath, ['-e', [
      `const { createManagedRunRoot } = require(${JSON.stringify(path.join(rootDir, 'scripts', 'disk-run-guard.js'))})`,
      `const run = createManagedRunRoot({ prefix: 'st-iot-signal-', label: '信号测试', estimatedBytes: ${64 * 1024 * 1024}, reserveBytes: 0, tempParent: ${JSON.stringify(tempParent)}, leaseRoot: ${JSON.stringify(signalLeaseRoot)} })`,
      'console.log(run.root)',
      "setTimeout(() => process.kill(process.pid, 'SIGTERM'), 10)",
      'setInterval(() => {}, 1000)',
    ].join(';')], { encoding: 'utf8', env: { ...process.env, ST_IOT_MIN_FREE_GIB: '' } });
    assert.strictEqual(signalProbe.status, 143, signalProbe.stderr || signalProbe.stdout);
    const cleanedSignalRoot = signalProbe.stdout.trim().split(/\r?\n/).filter(Boolean).at(-1);
    assert.ok(cleanedSignalRoot?.startsWith(`${fs.realpathSync(tempParent)}${path.sep}st-iot-signal-`));
    assert.strictEqual(fs.existsSync(cleanedSignalRoot), false);
    assert.strictEqual(fs.existsSync(path.join(signalLeaseRoot, 'active')), false);

    const failedSignalLeaseRoot = path.join(tempParent, 'failed-signal-lease');
    const failedSignalProbe = spawnSync(process.execPath, ['-e', [
      `const { createManagedRunRoot } = require(${JSON.stringify(path.join(rootDir, 'scripts', 'disk-run-guard.js'))})`,
      `const run = createManagedRunRoot({ prefix: 'st-iot-signal-failed-', label: '失败信号测试', estimatedBytes: ${64 * 1024 * 1024}, reserveBytes: 0, tempParent: ${JSON.stringify(tempParent)}, leaseRoot: ${JSON.stringify(failedSignalLeaseRoot)} })`,
      "run.setSignalCleanup(() => { throw new Error('injected signal cleanup failure') })",
      'console.log(run.root)',
      "setTimeout(() => process.kill(process.pid, 'SIGTERM'), 10)",
      'setInterval(() => {}, 1000)',
    ].join(';')], { encoding: 'utf8', env: { ...process.env, ST_IOT_MIN_FREE_GIB: '' } });
    assert.strictEqual(failedSignalProbe.status, 143, failedSignalProbe.stderr || failedSignalProbe.stdout);
    const retainedRoot = failedSignalProbe.stdout.trim().split(/\r?\n/).filter(Boolean).at(-1);
    assert.strictEqual(fs.existsSync(path.join(retainedRoot, '.st-iot-owned-run.json')), true);
    assert.strictEqual(fs.existsSync(path.join(failedSignalLeaseRoot, 'active', 'owner.json')), true);
    assert.match(failedSignalProbe.stderr, /运行根与租约已保留/);
    fs.rmSync(retainedRoot, { recursive: true, force: true });
    fs.rmSync(failedSignalLeaseRoot, { recursive: true, force: true });
  }

  const concurrentLeaseRoot = path.join(tempParent, 'concurrent-lease');
  const childSource = [
    `const { createManagedRunRoot } = require(${JSON.stringify(path.join(rootDir, 'scripts', 'disk-run-guard.js'))})`,
    `const tempParent = ${JSON.stringify(tempParent)}`,
    `const leaseRoot = ${JSON.stringify(concurrentLeaseRoot)}`,
    'try {',
    `  const run = createManagedRunRoot({ prefix: 'st-iot-concurrent-', label: '跨进程并发测试', estimatedBytes: ${64 * 1024 * 1024}, reserveBytes: 0, tempParent, leaseRoot })`,
    "  console.log('acquired')",
    '  setTimeout(() => run.cleanup(), 250)',
    '} catch (error) {',
    "  console.error(error.code || error.message)",
    '  process.exit(23)',
    '}',
  ].join(';');
  const coordinatorSource = [
    "const { spawn } = require('child_process')",
    `const childSource = ${JSON.stringify(childSource)}`,
    'const children = [0, 1].map(() => spawn(process.execPath, [\'-e\', childSource], { stdio: [\'ignore\', \'pipe\', \'pipe\'] }))',
    'Promise.all(children.map((child) => new Promise((resolve) => child.once(\'exit\', (code) => resolve(code))))).then((codes) => { console.log(JSON.stringify(codes.sort((a, b) => a - b))) })',
  ].join(';');
  const concurrentProbe = spawnSync(process.execPath, ['-e', coordinatorSource], {
    encoding: 'utf8',
    env: { ...process.env, ST_IOT_MIN_FREE_GIB: '' },
    timeout: 10_000,
  });
  assert.strictEqual(concurrentProbe.status, 0, concurrentProbe.stderr || concurrentProbe.stdout);
  assert.deepStrictEqual(JSON.parse(concurrentProbe.stdout.trim()), [0, 23]);
  assert.strictEqual(fs.existsSync(path.join(concurrentLeaseRoot, 'active')), false);

  const guardedEntrypoints = [
    'test-install-clean-room.js',
    'test-install-fresh.js',
    'test-install-offline-clean-room.js',
    path.join('scripts', 'build-offline-assets.js'),
    path.join('scripts', 'verify-release-snapshot.js'),
    path.join('scripts', 'verify-installer-hardening-mutations.js'),
  ].filter((relative) => fs.existsSync(path.join(rootDir, relative)));
  for (const relative of guardedEntrypoints) {
    const body = fs.readFileSync(path.join(rootDir, relative), 'utf8');
    assert.match(body, /createManagedRunRoot\(\{/, `missing managed disk run guard: ${relative}`);
  }
  const offlineBuilder = fs.readFileSync(path.join(rootDir, 'scripts', 'build-offline-assets.js'), 'utf8');
  assert.doesNotMatch(offlineBuilder, /Library['"], ['"]Caches['"], ['"]st-iot-bridge['"], ['"]offline-builder/);
  assert.match(offlineBuilder, /explicitDownloadCache \|\| path\.join\(tempRoot, 'download-cache'/);
  assert.match(
    offlineBuilder,
    /createManagedRunRoot\(\{[\s\S]*additionalAllocations:[\s\S]*targetPath: parent[\s\S]*targetPath: explicitDownloadCache/,
  );
  const releaseVerifier = path.join(rootDir, 'scripts', 'verify-release-snapshot.js');
  if (fs.existsSync(releaseVerifier)) {
    assert.match(
      fs.readFileSync(releaseVerifier, 'utf8'),
      /createOfflineBundleSnapshot\(sourceOfflineAssets, \{ tempParent: snapshotParent \}\)/,
    );
    assert.match(
      fs.readFileSync(releaseVerifier, 'utf8'),
      /TMPDIR: snapshotParent,[\s\S]*TMP: snapshotParent,[\s\S]*TEMP: snapshotParent/,
    );
  }
  const redTeamVerifier = path.join(rootDir, 'scripts', 'verify-red-team.js');
  if (fs.existsSync(redTeamVerifier)) {
    assert.match(
      fs.readFileSync(redTeamVerifier, 'utf8'),
      /createOfflineBundleSnapshot\(sourceOfflineAssets, \{ tempParent: reportDir \}\)/,
    );
  }

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: [
      'insufficient disk fails before a run root is created',
      'configured reserve cannot silently lower the caller baseline',
      'one uniquely owned run root is removed idempotently',
      'unknown sibling directories are never deleted',
      'run-root identity drift fails closed',
      'high-footprint entrypoints bind to the managed disk guard',
      'default offline caches and release snapshots stay inside the current run root',
      'same-filesystem temporary, output, and cache estimates are accumulated before writing',
      'one cross-process lease prevents concurrent high-footprint runs',
      'signal cleanup removes the run only after caller hooks succeed and otherwise preserves root plus lease',
    ],
  }, null, 2));
} finally {
  fs.rmSync(tempParent, { recursive: true, force: true });
}
