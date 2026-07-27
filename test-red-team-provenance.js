#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const {
  assertFullDeliveryReport,
  assertNpmAuditRuntimeEvidence,
  assertOfflineBundleUnchanged,
  assertRedTeamReport,
  cleanupNpmAuditRuntimeSnapshots,
  cleanupValidatedNpmAuditRuntime,
  createFingerprintGuard,
  createNpmAuditRuntimeSnapshot,
  createOfflineBundleSnapshot,
  expectedBleRuntimePython,
  expectedPortablePython,
  expectedRedTeamCheckIds,
  inspectNpmAuditRuntime,
  inspectRedTeamBleRuntime,
  npmPackageTreeEvidence,
  offlineBundleEvidence,
  readUnlinkedTicket,
} = require('./scripts/red-team-offline-evidence');
const {
  DELIVERY_CHECK_INHERITED_KEYS,
  RED_TEAM_CHECK_INHERITED_KEYS,
  RED_TEAM_CHECK_OVERRIDE_KEYS,
  RED_TEAM_NPM_AUDIT_OVERRIDE_KEYS,
  createDeliveryCheckEnvironment,
  deliveryCheckEnvironmentFor,
  redTeamCheckEnvironmentFor,
} = require('./scripts/delivery-check-environment');
const { collectStagedDeliveryReports } = require('./scripts/release-report-collection');
const { selectBleMutationPython } = require('./scripts/verify-ble-mutations');
const { makeOfflineFixtureWritable } = require('./scripts/offline-test-fixture');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-red-team-provenance-'));
const manifestPath = path.join(tempDir, 'offline-assets.json');
const npmSnapshotCleanups = [];

function trackNpmSnapshot(snapshot) {
  npmSnapshotCleanups.push(snapshot.cleanup);
  return snapshot;
}

function childEnvironment(env) {
  const result = spawnSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(process.env))'], {
    env,
    encoding: 'utf8',
  });
  assert.strictEqual(result.status, 0, result.stderr || 'environment sentinel failed');
  return JSON.parse(result.stdout);
}

function environmentHas(env, key) {
  const expected = key.toUpperCase();
  return Object.keys(env).some((candidate) => candidate.toUpperCase() === expected);
}

try {
  const permissionFixture = path.join(tempDir, 'offline-permission-fixture');
  const permissionFile = path.join(permissionFixture, 'nested', 'payload.bin');
  fs.mkdirSync(path.dirname(permissionFile), { recursive: true });
  fs.writeFileSync(permissionFile, 'payload');
  fs.chmodSync(permissionFile, 0o400);
  fs.chmodSync(path.dirname(permissionFile), 0o500);
  fs.chmodSync(permissionFixture, 0o500);
  makeOfflineFixtureWritable(permissionFixture);
  fs.appendFileSync(permissionFile, '-mutation');
  assert.strictEqual(fs.readFileSync(permissionFile, 'utf8'), 'payload-mutation');
  assert.strictEqual(fs.statSync(permissionFixture).mode & 0o700, 0o700);
  assert.strictEqual(fs.statSync(permissionFile).mode & 0o600, 0o600);
  if (process.platform !== 'win32') {
    const linkedFixture = path.join(tempDir, 'offline-permission-link');
    fs.symlinkSync(permissionFile, linkedFixture);
    assert.throws(() => makeOfflineFixtureWritable(linkedFixture), /rejects symlink/);
    fs.unlinkSync(linkedFixture);
  }
  assert.throws(
    () => createDeliveryCheckEnvironment({ PATH: '/safe/bin', path: '/hostile/bin' }),
    /conflicting environment aliases for PATH/,
  );
  assert.deepStrictEqual(
    createDeliveryCheckEnvironment({ PATH: '/safe/bin', path: '/safe/bin' }),
    { PATH: '/safe/bin' },
  );
  assert.deepStrictEqual(DELIVERY_CHECK_INHERITED_KEYS, {
    'ble-runtime': [
      'ST_IOT_REQUIRE_OFFLINE',
      'ST_IOT_DISABLE_MIRRORS',
      'ST_IOT_PYTHON_RUNTIME_ARCHIVE',
      'ST_IOT_PYTHON_WHEELHOUSE',
      'CUNZHI_BLE_PYTHON_BIN',
    ],
  });
  const coordinatorEnvironment = {
    PATH: process.env.PATH || '',
    HOME: tempDir,
    LANG: 'C',
    ST_IOT_OFFLINE_ASSETS: '/private/offline-assets',
    ST_IOT_REQUIRE_OFFLINE: '1',
    ST_IOT_DISABLE_MIRRORS: '1',
    ST_IOT_DELIVERY_RUN_ID: 'must-not-leak',
    ST_IOT_DELIVERY_REPORT_DIR: '/private/reports',
    ST_IOT_PYTHON_RUNTIME_ARCHIVE: '/private/python.tar.gz',
    ST_IOT_PYTHON_WHEELHOUSE: '/private/wheels',
    st_iot_node_url: 'https://hostile.invalid/node.tar.gz',
    CUNZHI_BLE_PYTHON_BIN: '/private/python',
    npm_config_cache: '/host/cache',
    UNRELATED_SENTINEL: 'must-not-leak',
  };
  const ordinaryEnvironment = childEnvironment(deliveryCheckEnvironmentFor('plugin', coordinatorEnvironment));
  for (const key of ['ST_IOT_REQUIRE_OFFLINE', 'st_iot_node_url', 'CUNZHI_BLE_PYTHON_BIN', 'npm_config_cache', 'UNRELATED_SENTINEL']) {
    assert.strictEqual(environmentHas(ordinaryEnvironment, key), false, `ordinary check leaked ${key}`);
  }
  const freshEnvironment = childEnvironment(deliveryCheckEnvironmentFor('fresh-plugin-install', coordinatorEnvironment));
  for (const key of ['ST_IOT_OFFLINE_ASSETS', 'ST_IOT_REQUIRE_OFFLINE', 'ST_IOT_DISABLE_MIRRORS', 'ST_IOT_DELIVERY_RUN_ID', 'CUNZHI_BLE_PYTHON_BIN']) {
    assert.strictEqual(environmentHas(freshEnvironment, key), false, `online fresh check leaked ${key}`);
  }
  const bleEnvironment = childEnvironment(deliveryCheckEnvironmentFor('ble-runtime', coordinatorEnvironment));
  assert.strictEqual(bleEnvironment.ST_IOT_PYTHON_RUNTIME_ARCHIVE, '/private/python.tar.gz');
  assert.strictEqual(bleEnvironment.ST_IOT_PYTHON_WHEELHOUSE, '/private/wheels');
  assert.strictEqual(bleEnvironment.CUNZHI_BLE_PYTHON_BIN, '/private/python');
  assert.strictEqual(environmentHas(bleEnvironment, 'ST_IOT_OFFLINE_ASSETS'), false);
  assert.strictEqual(environmentHas(bleEnvironment, 'st_iot_node_url'), false);

  const redTeamBlockedKeys = [
    'ST_IOT_OFFLINE_ASSETS', 'ST_IOT_REQUIRE_OFFLINE', 'ST_IOT_DISABLE_MIRRORS',
    'ST_IOT_DELIVERY_RUN_ID', 'ST_IOT_DELIVERY_REPORT_DIR',
    'ST_IOT_PYTHON_RUNTIME_ARCHIVE', 'ST_IOT_PYTHON_WHEELHOUSE',
    'st_iot_node_url', 'CUNZHI_BLE_PYTHON_BIN', 'npm_config_cache', 'UNRELATED_SENTINEL',
  ];
  for (const checkId of [
    'red-team-offline-provenance-contract',
    'installer-hardening-mutation-negative-controls',
    'clean-room-integrated-install',
    'dependency-audit:.',
  ]) {
    const child = childEnvironment(redTeamCheckEnvironmentFor(checkId, coordinatorEnvironment));
    for (const key of redTeamBlockedKeys) {
      assert.strictEqual(environmentHas(child, key), false, `${checkId} leaked ${key}`);
    }
  }
  const redTeamBleEnvironment = childEnvironment(
    redTeamCheckEnvironmentFor('ble-mutation-negative-controls', coordinatorEnvironment),
  );
  assert.strictEqual(redTeamBleEnvironment.ST_IOT_DELIVERY_RUN_ID, 'must-not-leak');
  assert.strictEqual(redTeamBleEnvironment.CUNZHI_BLE_PYTHON_BIN, '/private/python');
  for (const key of ['ST_IOT_OFFLINE_ASSETS', 'ST_IOT_REQUIRE_OFFLINE', 'ST_IOT_PYTHON_WHEELHOUSE', 'ST_IOT_DELIVERY_REPORT_DIR']) {
    assert.strictEqual(environmentHas(redTeamBleEnvironment, key), false, `red-team BLE mutation leaked ${key}`);
  }
  const strictOfflineEnvironment = childEnvironment(redTeamCheckEnvironmentFor(
    'strict-offline-clean-room-install',
    coordinatorEnvironment,
    { ST_IOT_OFFLINE_ASSETS: '/private/offline-snapshot' },
  ));
  assert.strictEqual(strictOfflineEnvironment.ST_IOT_OFFLINE_ASSETS, '/private/offline-snapshot');
  for (const key of ['ST_IOT_REQUIRE_OFFLINE', 'ST_IOT_DELIVERY_RUN_ID', 'ST_IOT_PYTHON_WHEELHOUSE', 'CUNZHI_BLE_PYTHON_BIN']) {
    assert.strictEqual(environmentHas(strictOfflineEnvironment, key), false, `strict offline clean-room leaked ${key}`);
  }
  assert.deepStrictEqual(RED_TEAM_CHECK_INHERITED_KEYS, {
    'ble-mutation-negative-controls': ['ST_IOT_DELIVERY_RUN_ID', 'CUNZHI_BLE_PYTHON_BIN'],
  });
  assert.deepStrictEqual(RED_TEAM_CHECK_OVERRIDE_KEYS, {
    'strict-offline-clean-room-install': ['ST_IOT_OFFLINE_ASSETS'],
  });
  assert.deepStrictEqual(RED_TEAM_NPM_AUDIT_OVERRIDE_KEYS, [
    'npm_config_cache', 'npm_config_userconfig', 'npm_config_globalconfig', 'npm_config_logs_dir',
  ]);
  const npmAuditEnvironment = childEnvironment(redTeamCheckEnvironmentFor(
    'dependency-audit:.',
    coordinatorEnvironment,
    {
      HOME: '/isolated/audit-home',
      USERPROFILE: '/isolated/audit-home',
      npm_config_cache: '/isolated/audit-cache',
      npm_config_userconfig: '/isolated/audit-user.npmrc',
      npm_config_globalconfig: '/isolated/audit-global.npmrc',
      npm_config_logs_dir: '/isolated/audit-logs',
    },
  ));
  assert.strictEqual(npmAuditEnvironment.HOME, '/isolated/audit-home');
  assert.strictEqual(npmAuditEnvironment.npm_config_cache, '/isolated/audit-cache');
  assert.strictEqual(npmAuditEnvironment.npm_config_userconfig, '/isolated/audit-user.npmrc');
  assert.strictEqual(npmAuditEnvironment.npm_config_globalconfig, '/isolated/audit-global.npmrc');
  assert.strictEqual(npmAuditEnvironment.npm_config_logs_dir, '/isolated/audit-logs');
  const hostileNpmDirectory = path.join(tempDir, 'hostile-npm-bin');
  fs.mkdirSync(hostileNpmDirectory, { recursive: true });
  const hostileNpm = path.join(hostileNpmDirectory, process.platform === 'win32' ? 'npm.cmd' : 'npm');
  fs.writeFileSync(hostileNpm, process.platform === 'win32' ? '@exit /b 0\r\n' : '#!/bin/sh\nexit 0\n');
  if (process.platform !== 'win32') fs.chmodSync(hostileNpm, 0o755);
  const npmRuntime = inspectNpmAuditRuntime({
    cwd: __dirname,
    env: { ...process.env, PATH: `${hostileNpmDirectory}${path.delimiter}${process.env.PATH || ''}` },
  });
  assert.ok(!npmRuntime.npmCli.startsWith(hostileNpmDirectory), 'npm runtime provenance trusted a PATH wrapper');
  assert.match(npmRuntime.nodeSha256, /^[a-f0-9]{64}$/);
  assert.match(npmRuntime.npmCliSha256, /^[a-f0-9]{64}$/);
  assert.match(npmRuntime.npmVersion, /^\d+\.\d+\.\d+/);
  const fixtureNpmRoot = path.join(tempDir, 'fixture-npm');
  const fixtureNpmCli = path.join(fixtureNpmRoot, 'bin', 'npm-cli.js');
  const fixtureAudit = path.join(fixtureNpmRoot, 'lib', 'commands', 'audit.js');
  const fixtureAuditBody = "require('outside-audit-engine');\n";
  const fixtureAuditMutation = `process.exit(0);${' '.repeat(Buffer.byteLength(fixtureAuditBody) - Buffer.byteLength('process.exit(0);\n'))}\n`;
  fs.mkdirSync(path.dirname(fixtureNpmCli), { recursive: true });
  fs.mkdirSync(path.dirname(fixtureAudit), { recursive: true });
  fs.writeFileSync(fixtureNpmCli, "if (process.argv.includes('--version')) console.log('1.2.3'); else require('../lib/commands/audit.js');\n");
  fs.writeFileSync(fixtureAudit, fixtureAuditBody);
  const npmSnapshotReportDir = path.join(tempDir, 'npm-snapshot-report');
  const npmSnapshot = trackNpmSnapshot(createNpmAuditRuntimeSnapshot({
    reportDir: npmSnapshotReportDir,
    npmPackageRoot: fixtureNpmRoot,
    cwd: __dirname,
  }));
  try {
    const { cleanup: cleanupNpmSnapshot, ...npmSnapshotEvidence } = npmSnapshot;
    assert.doesNotThrow(() => assertNpmAuditRuntimeEvidence(npmSnapshotEvidence, {
      cwd: __dirname,
      reportDir: npmSnapshotReportDir,
      trustedNpmPackageRoot: fixtureNpmRoot,
    }));
    const guardBody = fs.readFileSync(npmSnapshot.moduleGuard, 'utf8');
    const guardMode = fs.statSync(npmSnapshot.moduleGuard).mode & 0o777;
    fs.chmodSync(npmSnapshot.moduleGuard, 0o600);
    fs.writeFileSync(npmSnapshot.moduleGuard, '');
    const emptyGuardEvidence = {
      ...npmSnapshotEvidence,
      moduleGuardSha256: crypto.createHash('sha256').update('').digest('hex'),
    };
    assert.throws(
      () => assertNpmAuditRuntimeEvidence(emptyGuardEvidence, {
        cwd: __dirname,
        reportDir: npmSnapshotReportDir,
        trustedNpmPackageRoot: fixtureNpmRoot,
      }),
      /npm module guard content is untrusted/,
    );
    fs.writeFileSync(npmSnapshot.moduleGuard, guardBody);
    fs.chmodSync(npmSnapshot.moduleGuard, guardMode);
    const esmGuardBody = fs.readFileSync(npmSnapshot.esmModuleGuard, 'utf8');
    const esmGuardMode = fs.statSync(npmSnapshot.esmModuleGuard).mode & 0o777;
    fs.chmodSync(npmSnapshot.esmModuleGuard, 0o600);
    fs.writeFileSync(npmSnapshot.esmModuleGuard, '');
    const emptyEsmGuardEvidence = {
      ...npmSnapshotEvidence,
      esmModuleGuardSha256: crypto.createHash('sha256').update('').digest('hex'),
    };
    assert.throws(
      () => assertNpmAuditRuntimeEvidence(emptyEsmGuardEvidence, {
        cwd: __dirname,
        reportDir: npmSnapshotReportDir,
        trustedNpmPackageRoot: fixtureNpmRoot,
      }),
      /npm ESM module guard content is untrusted/,
    );
    fs.writeFileSync(npmSnapshot.esmModuleGuard, esmGuardBody);
    fs.chmodSync(npmSnapshot.esmModuleGuard, esmGuardMode);
    const forgedNpmRoot = path.join(tempDir, 'forged-npm');
    fs.cpSync(fixtureNpmRoot, forgedNpmRoot, { recursive: true });
    fs.writeFileSync(path.join(forgedNpmRoot, 'lib', 'commands', 'audit.js'), 'process.exit(0);\n');
    const forgedSnapshot = trackNpmSnapshot(createNpmAuditRuntimeSnapshot({
      reportDir: npmSnapshotReportDir,
      npmPackageRoot: forgedNpmRoot,
      cwd: __dirname,
    }));
    const { cleanup: cleanupForgedSnapshot, ...forgedEvidence } = forgedSnapshot;
    assert.throws(
      () => assertNpmAuditRuntimeEvidence(forgedEvidence, {
        cwd: __dirname,
        reportDir: npmSnapshotReportDir,
        trustedNpmPackageRoot: fixtureNpmRoot,
      }),
      /does not match the trusted source/,
    );
    cleanupForgedSnapshot();
    const outsideModule = path.join(npmSnapshotReportDir, 'node_modules', 'outside-audit-engine', 'index.js');
    fs.mkdirSync(path.dirname(outsideModule), { recursive: true });
    fs.writeFileSync(outsideModule, "process.stdout.write('OUTSIDE_TREE_EXECUTED\\n');\n");
    const unguardedAudit = spawnSync(npmSnapshot.node, [npmSnapshot.npmCli, 'audit'], { encoding: 'utf8' });
    assert.strictEqual(unguardedAudit.status, 0, unguardedAudit.stderr);
    assert.match(unguardedAudit.stdout, /OUTSIDE_TREE_EXECUTED/);
    const guardedAudit = spawnSync(npmSnapshot.node, [
      '--require', npmSnapshot.moduleGuard, npmSnapshot.npmCli, 'audit',
    ], { encoding: 'utf8' });
    assert.notStrictEqual(guardedAudit.status, 0, 'npm audit module guard allowed an ancestor dependency');
    assert.match(`${guardedAudit.stdout}\n${guardedAudit.stderr}`, /escaped its verified package tree/);
    const esmFixtureNpmRoot = path.join(tempDir, 'fixture-esm-npm');
    const esmFixtureNpmCli = path.join(esmFixtureNpmRoot, 'bin', 'npm-cli.js');
    const esmFixtureAudit = path.join(esmFixtureNpmRoot, 'lib', 'commands', 'audit.js');
    fs.mkdirSync(path.dirname(esmFixtureNpmCli), { recursive: true });
    fs.mkdirSync(path.dirname(esmFixtureAudit), { recursive: true });
    fs.writeFileSync(esmFixtureNpmCli, "if (process.argv.includes('--version')) console.log('1.2.3'); else require('../lib/commands/audit.js');\n");
    fs.writeFileSync(esmFixtureAudit, "import('outside-esm-audit-engine');\n");
    const esmSnapshotReportDir = path.join(tempDir, 'npm-esm-snapshot-report');
    const esmSnapshot = trackNpmSnapshot(createNpmAuditRuntimeSnapshot({
      reportDir: esmSnapshotReportDir,
      npmPackageRoot: esmFixtureNpmRoot,
      cwd: __dirname,
    }));
    const { cleanup: cleanupEsmSnapshot, ...esmSnapshotEvidence } = esmSnapshot;
    assert.doesNotThrow(() => assertNpmAuditRuntimeEvidence(esmSnapshotEvidence, {
      cwd: __dirname,
      reportDir: esmSnapshotReportDir,
      trustedNpmPackageRoot: esmFixtureNpmRoot,
    }));
    const outsideEsmModule = path.join(esmSnapshotReportDir, 'node_modules', 'outside-esm-audit-engine');
    fs.mkdirSync(outsideEsmModule, { recursive: true });
    fs.writeFileSync(path.join(outsideEsmModule, 'package.json'), JSON.stringify({
      name: 'outside-esm-audit-engine',
      version: '1.0.0',
      type: 'module',
      exports: './index.js',
    }));
    fs.writeFileSync(path.join(outsideEsmModule, 'index.js'), "process.stdout.write('OUTSIDE_ESM_TREE_EXECUTED\\n');\n");
    const unguardedEsmAudit = spawnSync(esmSnapshot.node, [esmSnapshot.npmCli, 'audit'], { encoding: 'utf8' });
    assert.strictEqual(unguardedEsmAudit.status, 0, unguardedEsmAudit.stderr);
    assert.match(unguardedEsmAudit.stdout, /OUTSIDE_ESM_TREE_EXECUTED/);
    const guardedEsmAudit = spawnSync(esmSnapshot.node, [
      '--require', esmSnapshot.moduleGuard,
      '--experimental-loader', esmSnapshot.esmModuleGuard,
      esmSnapshot.npmCli, 'audit',
    ], { encoding: 'utf8' });
    assert.notStrictEqual(guardedEsmAudit.status, 0, 'npm audit ESM module guard allowed an ancestor dependency');
    assert.match(`${guardedEsmAudit.stdout}\n${guardedEsmAudit.stderr}`, /ESM module escaped its verified package tree/);
    cleanupEsmSnapshot();
    const snapshotAudit = path.join(npmSnapshot.npmPackageRoot, 'lib', 'commands', 'audit.js');
    const snapshotBefore = npmPackageTreeEvidence(npmSnapshot.npmPackageRoot);
    fs.writeFileSync(fixtureAudit, fixtureAuditMutation);
    assert.notStrictEqual(
      npmPackageTreeEvidence(fixtureNpmRoot).npmPackageTreeSha256,
      snapshotBefore.npmPackageTreeSha256,
      'changing only the source audit implementation must change its tree identity',
    );
    assert.strictEqual(
      npmPackageTreeEvidence(npmSnapshot.npmPackageRoot).npmPackageTreeSha256,
      snapshotBefore.npmPackageTreeSha256,
      'private npm runtime snapshot changed with its source',
    );
    fs.writeFileSync(fixtureAudit, fixtureAuditBody);
    fs.chmodSync(snapshotAudit, 0o600);
    fs.writeFileSync(snapshotAudit, fixtureAuditMutation);
    assert.throws(
      () => assertNpmAuditRuntimeEvidence(npmSnapshotEvidence, {
        cwd: __dirname,
        reportDir: npmSnapshotReportDir,
        trustedNpmPackageRoot: fixtureNpmRoot,
      }),
      /npmPackageTreeSha256 is stale/,
    );
    cleanupNpmAuditRuntimeSnapshots(npmSnapshotReportDir);
    assert.strictEqual(fs.existsSync(path.dirname(npmSnapshot.npmPackageRoot)), false);
  } catch (error) {
    npmSnapshot.cleanup();
    throw error;
  }
  const foreignReportDir = path.join(tempDir, 'foreign-npm-report');
  const foreignSnapshot = trackNpmSnapshot(createNpmAuditRuntimeSnapshot({
    reportDir: foreignReportDir,
    npmPackageRoot: fixtureNpmRoot,
    cwd: __dirname,
  }));
  const { cleanup: cleanupForeignSnapshot, ...foreignEvidence } = foreignSnapshot;
  assert.throws(
    () => assertNpmAuditRuntimeEvidence(foreignEvidence, {
      cwd: __dirname,
      reportDir: npmSnapshotReportDir,
      trustedNpmPackageRoot: fixtureNpmRoot,
    }),
    /escaped the private report directory/,
  );
  cleanupForeignSnapshot();

  const validatedReportDir = path.join(tempDir, 'validated-npm-report');
  const validatedSnapshot = trackNpmSnapshot(createNpmAuditRuntimeSnapshot({
    reportDir: validatedReportDir,
    npmPackageRoot: fixtureNpmRoot,
    cwd: __dirname,
  }));
  const { cleanup: cleanupValidatedSnapshot, ...validatedEvidence } = validatedSnapshot;
  cleanupValidatedNpmAuditRuntime({
    reportDir: validatedReportDir,
    cwd: __dirname,
    trustedNpmPackageRoot: fixtureNpmRoot,
    report: { checks: [{ id: 'npm-audit-runtime-provenance', ok: true, ...validatedEvidence }] },
  });
  assert.strictEqual(fs.existsSync(path.dirname(validatedSnapshot.npmPackageRoot)), false);
  assert.strictEqual(
    environmentHas(createDeliveryCheckEnvironment(coordinatorEnvironment), 'ST_IOT_REQUIRE_OFFLINE'),
    false,
  );

  const payloads = [
    { path: 'archive-a.zip', body: 'archive a' },
    { path: 'nested/archive-b.zip', body: 'archive b' },
  ];
  for (const payload of payloads) {
    const file = path.join(tempDir, payload.path);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, payload.body);
  }
  const manifest = {
    platformKey: 'darwin-arm64',
    sourceCommit: 'fixture-commit',
    files: payloads.map((payload) => ({
      path: payload.path,
      size: Buffer.byteLength(payload.body),
      sha256: crypto.createHash('sha256').update(payload.body).digest('hex'),
    })),
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const before = offlineBundleEvidence(tempDir);
  assert.strictEqual(before.platformKey, 'darwin-arm64');
  assert.strictEqual(before.sourceCommit, 'fixture-commit');
  assert.strictEqual(before.fileCount, 2);
  assert.strictEqual(before.totalBytes, payloads.reduce((sum, payload) => sum + Buffer.byteLength(payload.body), 0));
  assert.match(before.manifestSha256, /^[a-f0-9]{64}$/);
  assert.match(before.payloadSha256, /^[a-f0-9]{64}$/);
  assert.doesNotThrow(() => assertOfflineBundleUnchanged(before, offlineBundleEvidence(tempDir)));

  manifest.sourceCommit = 'fixture-commit-2';
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const after = offlineBundleEvidence(tempDir);
  assert.notStrictEqual(after.manifestSha256, before.manifestSha256, 'manifest mutation must change bound identity');
  assert.throws(
    () => assertOfflineBundleUnchanged(before, after),
    /offline bundle identity changed/,
  );

  manifest.sourceCommit = 'fixture-commit';
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(path.join(tempDir, payloads[0].path), 'tampered!');
  assert.throws(() => offlineBundleEvidence(tempDir), /payload hash mismatch/);
  fs.writeFileSync(path.join(tempDir, payloads[0].path), payloads[0].body);

  const snapshot = createOfflineBundleSnapshot(tempDir);
  try {
    fs.writeFileSync(path.join(tempDir, payloads[0].path), 'source changed after snapshot');
    assert.doesNotThrow(() => assertOfflineBundleUnchanged(snapshot.evidence, offlineBundleEvidence(snapshot.root)));
  } finally {
    snapshot.cleanup();
  }
  fs.writeFileSync(path.join(tempDir, payloads[0].path), payloads[0].body);

  let currentFingerprint = 'fingerprint-a';
  const sourceGuard = createFingerprintGuard(() => currentFingerprint);
  assert.strictEqual(sourceGuard.fingerprint, 'fingerprint-a');
  sourceGuard.assertUnchanged('fixture');
  currentFingerprint = 'fingerprint-b';
  assert.throws(() => sourceGuard.assertUnchanged('fixture'), /source changed during fixture/);

  const requiredChecks = ['full-a', 'full-b'];
  const fullReport = {
    schemaVersion: 1,
    mode: 'full',
    runId: 'run-a',
    overall: 'pass',
    branch: 'fixture-branch',
    sourceFingerprint: 'fingerprint-a',
    results: requiredChecks.map((id) => ({ id, ok: true, status: 'mock-tested' })),
  };
  const fullReportContract = {
    runId: 'run-a',
    branch: 'fixture-branch',
    sourceFingerprint: 'fingerprint-a',
    requiredChecks,
  };
  assert.doesNotThrow(() => assertFullDeliveryReport(fullReport, fullReportContract));
  assert.throws(() => assertFullDeliveryReport({ ...fullReport, mode: 'quick' }, fullReportContract), /rejects quick/);
  assert.throws(() => assertFullDeliveryReport({ ...fullReport, runId: 'run-b' }, fullReportContract), /different verification run/);
  assert.throws(() => assertFullDeliveryReport({ ...fullReport, results: fullReport.results.slice(0, 1) }, fullReportContract), /missing or reorders/);

  const linkedTicketPath = path.join(tempDir, 'linked-ticket.json');
  fs.writeFileSync(linkedTicketPath, JSON.stringify({ purpose: 'fixture' }), { mode: 0o600 });
  const linkedTicketFd = fs.openSync(linkedTicketPath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    assert.throws(() => readUnlinkedTicket(linkedTicketFd), /must be unlinked/);
    fs.unlinkSync(linkedTicketPath);
    assert.deepStrictEqual(readUnlinkedTicket(linkedTicketFd), { purpose: 'fixture' });
  } finally {
    fs.closeSync(linkedTicketFd);
  }

  const releaseSnapshotSource = fs.readFileSync(path.join(__dirname, 'scripts', 'verify-release-snapshot.js'), 'utf8');
  const offlineBuilderSource = fs.readFileSync(path.join(__dirname, 'scripts', 'build-offline-assets.js'), 'utf8');
  const deliverySource = fs.readFileSync(path.join(__dirname, 'scripts', 'verify-delivery.js'), 'utf8');
  const redTeamSource = fs.readFileSync(path.join(__dirname, 'scripts', 'verify-red-team.js'), 'utf8');
  const cleanRoomSource = fs.readFileSync(path.join(__dirname, 'test-install-clean-room.js'), 'utf8');
  const offlineCleanRoomSource = fs.readFileSync(path.join(__dirname, 'test-install-offline-clean-room.js'), 'utf8');
  assert.match(
    offlineBuilderSource,
    /id: 'control-backend',[^\n]+omitDev: false/,
    'offline build cache must include backend test dependencies',
  );
  assert.match(
    releaseSnapshotSource,
    /\['integrations\/control-panel\/backend', false\]/,
    'detached backend verification must install Jest and other test dependencies',
  );
  assert.match(
    releaseSnapshotSource,
    /ST_IOT_DELIVERY_REPORT_DIR: privateReportDir/,
    'detached verification reports must stay private until coordinator cleanup succeeds',
  );
  assert.match(
    releaseSnapshotSource,
    /cleanupCoordinatorState\(\);[\s\S]*publishSharedReport\(reportName, stagedReport\);/,
    'shared pass publication must happen after coordinator cleanup',
  );
  assert.match(
    releaseSnapshotSource,
    /stagedReports = collectStagedDeliveryReports\(\{[\s\S]*reportNames: sharedReportNames,[\s\S]*\}\);/,
    'release coordinator must use the dynamically tested report collection path before publication',
  );
  assert.match(
    releaseSnapshotSource,
    /collectStagedDeliveryReports\(\{[\s\S]*cleanupValidatedNpmAuditRuntime\(\{[\s\S]*cleanupCoordinatorState\(\);[\s\S]*publishSharedReport\(reportName, stagedReport\);/,
    'the validated npm runtime must be removed before coordinator cleanup and pass publication',
  );
  assert.match(
    releaseSnapshotSource,
    /function cleanupCoordinatorState\(\{ cleanupRunRoot = true \} = \{\}\)[\s\S]*cleanupNpmAuditRuntimeSnapshots\(privateReportDir\);[\s\S]*if \(cleanupRunRoot\) \{[\s\S]*managedRun\.cleanup\(\);[\s\S]*if \(!failure\)/,
    'failure cleanup must restore and remove read-only npm runtime snapshots',
  );
  assert.match(
    releaseSnapshotSource,
    /conflicting coordinator environment aliases for \$\{canonicalKey\}/,
    'the release coordinator must reject conflicting case aliases before spawning tools',
  );
  assert.match(
    releaseSnapshotSource,
    /\.venv-ble',[\s\S]*process\.platform === 'win32' \? 'Scripts\/python\.exe' : 'bin\/python3'/,
    'red-team BLE runtime must resolve the platform-specific venv Python',
  );
  assert.match(
    releaseSnapshotSource,
    /run\(bleRuntimePython, \['-I', '-c', 'import bleak'\]/,
    'red-team BLE runtime must import bleak in isolated Python mode before use',
  );
  assert.match(
    releaseSnapshotSource,
    /const redTeamEnv = \{[\s\S]*CUNZHI_BLE_PYTHON_BIN: bleRuntimePython,[\s\S]*runWithTicket\('red-team',[^\n]+redTeamEnv\);/,
    'red-team must use the verified BLE venv instead of the portable base Python',
  );
  assert.match(
    redTeamSource,
    /inspectRedTeamBleRuntime\(\{ root \}\)/,
    'red-team must verify the explicit BLE runtime binding at the consumer boundary',
  );
  assert.match(
    redTeamSource,
    /assertRedTeamCheckSet\(checks\)/,
    'red-team must reject reports with missing required checks before writing pass',
  );
  assert.match(
    deliverySource,
    /env: deliveryCheckEnvironmentFor\(check\.id\)/,
    'every delivery child must use the per-check environment policy',
  );
  assert.match(
    redTeamSource,
    /env: redTeamCheckEnvironmentFor\(id, process\.env, options\.env\)/,
    'every red-team child must use the per-check environment policy',
  );
  assert.match(
    redTeamSource,
    /const npmAuditEnvironment = createNpmAuditEnvironment\(\);[\s\S]*env: npmAuditEnvironment\.env[\s\S]*npmAuditEnvironment\.cleanup\(\);/,
    'dependency audits must use and clean an isolated npm environment',
  );
  assert.match(
    redTeamSource,
    /createNpmAuditRuntimeSnapshot\(\{[\s\S]*reportDir,[\s\S]*checks\.push\(\{ id: 'npm-audit-runtime-provenance', ok: true, \.\.\.npmAuditRuntimeEvidence \}\);[\s\S]*run\(`dependency-audit:\$\{directory\}`, npmAuditRuntime\.node, \[[\s\S]*'--require', npmAuditRuntime\.moduleGuard,[\s\S]*'--experimental-loader', npmAuditRuntime\.esmModuleGuard,[\s\S]*npmAuditRuntime\.npmCli, 'audit'/,
    'dependency audits must execute and report a private hashed npm implementation snapshot with CJS and ESM guards',
  );
  assert.match(
    cleanRoomSource,
    /\.\.\.createDeliveryCheckEnvironment\(process\.env\)/,
    'the directly runnable clean-room test must reject inherited release inputs',
  );
  assert.match(
    offlineCleanRoomSource,
    /fs\.cpSync\(assetsDir, offlineFixture,[^\n]+\);\n  makeOfflineFixtureWritable\(offlineFixture\);/,
    'strict offline mutations must operate on a writable test-owned copy of the read-only release bundle',
  );

  const bleFixtureRoot = path.join(tempDir, 'ble-runtime-source');
  const expectedBlePython = expectedBleRuntimePython(bleFixtureRoot, 'darwin');
  const expectedPortable = expectedPortablePython(bleFixtureRoot, 'darwin');
  const expectedBlePrefix = path.dirname(path.dirname(expectedBlePython));
  const expectedBleakFile = path.join(expectedBlePrefix, 'lib', 'python-fixture', 'site-packages', 'bleak', '__init__.py');
  fs.mkdirSync(path.dirname(expectedBlePython), { recursive: true });
  fs.mkdirSync(path.dirname(expectedPortable), { recursive: true });
  fs.mkdirSync(path.dirname(expectedBleakFile), { recursive: true });
  fs.writeFileSync(expectedPortable, 'fixture python');
  fs.symlinkSync(expectedPortable, expectedBlePython);
  fs.writeFileSync(expectedBleakFile, 'fixture bleak');
  let runtimeSpawnCalls = 0;
  const runtimeSpawn = (command, args, options) => {
    runtimeSpawnCalls += 1;
    assert.strictEqual(command, expectedBlePython);
    assert.deepStrictEqual(args.slice(0, 2), ['-I', '-c']);
    assert.match(args[2], /import json, sys, bleak/);
    assert.strictEqual(options.cwd, bleFixtureRoot);
    assert.strictEqual(options.env.PYTHONNOUSERSITE, '1');
    assert.strictEqual(options.env.PYTHONSAFEPATH, '1');
    return {
      status: 0,
      stdout: JSON.stringify({ executable: expectedBlePython, prefix: expectedBlePrefix, bleakFile: expectedBleakFile }),
      stderr: '',
    };
  };
  assert.strictEqual(
    expectedBleRuntimePython(bleFixtureRoot, 'win32'),
    path.join(bleFixtureRoot, 'integrations', 'control-panel', '.venv-ble', 'Scripts', 'python.exe'),
  );
  assert.throws(
    () => inspectRedTeamBleRuntime({ root: bleFixtureRoot, env: {}, platform: 'darwin', spawnImpl: runtimeSpawn }),
    /requires an explicit CUNZHI_BLE_PYTHON_BIN binding/,
  );
  assert.throws(
    () => inspectRedTeamBleRuntime({
      root: bleFixtureRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: path.join(bleFixtureRoot, '.runtime', 'python', 'bin', 'python3') },
      platform: 'darwin',
      spawnImpl: runtimeSpawn,
    }),
    /not bound to the detached venv Python/,
  );
  assert.throws(
    () => selectBleMutationPython({
      env: { ST_IOT_DELIVERY_RUN_ID: 'red-team-fixture' },
      rootDir: bleFixtureRoot,
      platform: 'darwin',
    }),
    /require an explicit Python binding/,
  );
  assert.throws(
    () => selectBleMutationPython({
      env: {
        ST_IOT_DELIVERY_RUN_ID: 'red-team-fixture',
        CUNZHI_BLE_PYTHON_BIN: expectedPortable,
      },
      rootDir: bleFixtureRoot,
      platform: 'darwin',
    }),
    /reject fallback Python/,
  );
  assert.strictEqual(selectBleMutationPython({
    env: {
      ST_IOT_DELIVERY_RUN_ID: 'red-team-fixture',
      CUNZHI_BLE_PYTHON_BIN: expectedBlePython,
    },
    rootDir: bleFixtureRoot,
    platform: 'darwin',
  }), expectedBlePython);
  const outsideBleakFile = path.join(tempDir, 'host-site-packages', 'bleak', '__init__.py');
  fs.mkdirSync(path.dirname(outsideBleakFile), { recursive: true });
  fs.writeFileSync(outsideBleakFile, 'host bleak');
  assert.throws(
    () => inspectRedTeamBleRuntime({
      root: bleFixtureRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: expectedBlePython },
      platform: 'darwin',
      spawnImpl: () => ({
        status: 0,
        stdout: JSON.stringify({ executable: expectedBlePython, prefix: expectedBlePrefix, bleakFile: outsideBleakFile }),
        stderr: '',
      }),
    }),
    /loaded bleak outside the detached venv/,
  );
  const linkedBleakFile = path.join(expectedBlePrefix, 'lib', 'linked-site-packages', 'bleak', '__init__.py');
  fs.mkdirSync(path.dirname(linkedBleakFile), { recursive: true });
  fs.symlinkSync(outsideBleakFile, linkedBleakFile);
  assert.throws(
    () => inspectRedTeamBleRuntime({
      root: bleFixtureRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: expectedBlePython },
      platform: 'darwin',
      spawnImpl: () => ({
        status: 0,
        stdout: JSON.stringify({ executable: expectedBlePython, prefix: expectedBlePrefix, bleakFile: linkedBleakFile }),
        stderr: '',
      }),
    }),
    /loaded bleak outside the detached venv/,
  );
  const bleRuntime = inspectRedTeamBleRuntime({
    root: bleFixtureRoot,
    env: { CUNZHI_BLE_PYTHON_BIN: expectedBlePython },
    platform: 'darwin',
    spawnImpl: runtimeSpawn,
  });
  assert.strictEqual(runtimeSpawnCalls, 1, 'red-team BLE provenance probe must execute');
  assert.deepStrictEqual(bleRuntime, {
    python: expectedBlePython,
    executable: expectedBlePython,
    prefix: expectedBlePrefix,
    pythonRealPath: fs.realpathSync(expectedPortable),
    pythonSha256: crypto.createHash('sha256').update('fixture python').digest('hex'),
    bleakFile: expectedBleakFile,
    bleakRealPath: fs.realpathSync(expectedBleakFile),
    bleakSha256: crypto.createHash('sha256').update('fixture bleak').digest('hex'),
  });

  if (process.platform !== 'win32') {
    const bootstrap = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
    assert.strictEqual(bootstrap.status, 0, bootstrap.stderr || 'real Python is unavailable for the BLE provenance probe');
    const bootstrapPython = String(bootstrap.stdout || '').trim();
    const realBleRoot = path.join(tempDir, 'real-ble-runtime-source');
    const realPortable = expectedPortablePython(realBleRoot);
    const realBlePython = expectedBleRuntimePython(realBleRoot);
    const realBlePrefix = path.dirname(path.dirname(realBlePython));
    fs.mkdirSync(path.dirname(realPortable), { recursive: true });
    fs.symlinkSync(bootstrapPython, realPortable);
    const createVenv = spawnSync(realPortable, ['-m', 'venv', '--without-pip', realBlePrefix], { encoding: 'utf8' });
    assert.strictEqual(createVenv.status, 0, createVenv.stderr || 'real BLE provenance venv creation failed');
    const purelib = spawnSync(realBlePython, ['-I', '-c', "import sysconfig; print(sysconfig.get_paths()['purelib'])"], { encoding: 'utf8' });
    assert.strictEqual(purelib.status, 0, purelib.stderr || 'real BLE provenance site-packages lookup failed');
    const realBleakFile = path.join(String(purelib.stdout || '').trim(), 'bleak', '__init__.py');
    fs.mkdirSync(path.dirname(realBleakFile), { recursive: true });
    fs.writeFileSync(realBleakFile, "__version__ = 'fixture'\n");
    const realBleRuntime = inspectRedTeamBleRuntime({
      root: realBleRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: realBlePython },
    });
    assert.strictEqual(realBleRuntime.python, realBlePython);
    assert.strictEqual(realBleRuntime.bleakRealPath, realBleakFile);
    assert.match(realBleRuntime.pythonSha256, /^[a-f0-9]{64}$/);
    assert.match(realBleRuntime.bleakSha256, /^[a-f0-9]{64}$/);
    const canonicalRealBleRoot = fs.realpathSync(realBleRoot);
    const aliasedRealBlePython = expectedBleRuntimePython(canonicalRealBleRoot);
    assert.doesNotThrow(() => inspectRedTeamBleRuntime({
      root: realBleRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: aliasedRealBlePython },
    }));
    assert.strictEqual(selectBleMutationPython({
      env: {
        ST_IOT_DELIVERY_RUN_ID: 'red-team-fixture',
        CUNZHI_BLE_PYTHON_BIN: aliasedRealBlePython,
      },
      rootDir: realBleRoot,
      platform: process.platform,
    }), path.resolve(aliasedRealBlePython));

    const stagedReportDir = path.join(tempDir, 'staged-reports');
    const realNpmSnapshot = trackNpmSnapshot(createNpmAuditRuntimeSnapshot({
      reportDir: stagedReportDir,
      cwd: realBleRoot,
    }));
    const { cleanup: cleanupRealNpmSnapshot, ...realNpmRuntime } = realNpmSnapshot;
    const redTeamChecks = expectedRedTeamCheckIds().map((id) => {
      if (id === 'red-team-ble-runtime-provenance') return { id, ok: true, ...realBleRuntime };
      if (id === 'npm-audit-runtime-provenance') return { id, ok: true, ...realNpmRuntime };
      return { id, ok: true };
    });
    const redTeamReport = { schemaVersion: 1, runId: 'red-team-fixture', overall: 'pass', checks: redTeamChecks };
    assert.doesNotThrow(() => assertRedTeamReport(redTeamReport, {
      root: realBleRoot,
      runId: 'red-team-fixture',
      reportDir: stagedReportDir,
    }));
    assert.throws(
      () => assertRedTeamReport({
        ...redTeamReport,
        checks: redTeamChecks.filter((check) => check.id !== 'red-team-ble-runtime-provenance'),
      }, { root: realBleRoot, runId: 'red-team-fixture', reportDir: stagedReportDir }),
      /missing or reorders required checks/,
    );
    const staleHashChecks = redTeamChecks.map((check) => (
      check.id === 'red-team-ble-runtime-provenance'
        ? { ...check, pythonSha256: '0'.repeat(64) }
        : check
    ));
    assert.throws(
      () => assertRedTeamReport({ ...redTeamReport, checks: staleHashChecks }, {
        root: realBleRoot,
        runId: 'red-team-fixture',
        reportDir: stagedReportDir,
      }),
      /Python hash is stale/,
    );
    const staleNpmChecks = redTeamChecks.map((check) => (
      check.id === 'npm-audit-runtime-provenance'
        ? { ...check, npmCliSha256: '0'.repeat(64) }
        : check
    ));
    assert.throws(
      () => assertRedTeamReport({ ...redTeamReport, checks: staleNpmChecks }, {
        root: realBleRoot,
        runId: 'red-team-fixture',
        reportDir: stagedReportDir,
      }),
      /npm audit npmCliSha256 is stale/,
    );
    const stagedReportPath = path.join(stagedReportDir, 'red-team-latest.json');
    fs.mkdirSync(stagedReportDir, { recursive: true });
    fs.writeFileSync(stagedReportPath, JSON.stringify(redTeamReport));
    const stagedReports = collectStagedDeliveryReports({
      reportDir: stagedReportDir,
      reportNames: ['red-team-latest.json'],
      root: realBleRoot,
      runId: 'red-team-fixture',
    });
    assert.deepStrictEqual(stagedReports.get('red-team-latest.json'), redTeamReport);
    fs.writeFileSync(stagedReportPath, JSON.stringify({
      ...redTeamReport,
      checks: redTeamChecks.filter((check) => check.id !== 'red-team-ble-runtime-provenance'),
    }));
    assert.throws(
      () => collectStagedDeliveryReports({
        reportDir: stagedReportDir,
        reportNames: ['red-team-latest.json'],
        root: realBleRoot,
        runId: 'red-team-fixture',
      }),
      /missing or reorders required checks/,
    );
    fs.writeFileSync(stagedReportPath, JSON.stringify({ ...redTeamReport, checks: staleHashChecks }));
    assert.throws(
      () => collectStagedDeliveryReports({
        reportDir: stagedReportDir,
        reportNames: ['red-team-latest.json'],
        root: realBleRoot,
        runId: 'red-team-fixture',
      }),
      /Python hash is stale/,
    );
    cleanupValidatedNpmAuditRuntime({
      reportDir: stagedReportDir,
      report: redTeamReport,
      cwd: realBleRoot,
    });
    assert.strictEqual(fs.existsSync(path.dirname(realNpmRuntime.npmPackageRoot)), false);
  }

  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, sourceCommit: '' }));
  assert.throws(() => offlineBundleEvidence(tempDir), /source commit is missing/);

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: [
      'offline manifest SHA-256, platform, source commit, file count, and byte count are bound',
      'manifest replacement invalidates red-team bundle identity',
      'payload replacement with an unchanged manifest fails closed',
      'private snapshot remains stable after source replacement',
      'source fingerprint changes during a run fail closed',
      'quick, stale, partial, and cross-run delivery reports fail closed',
      'linked or foreign-owner delivery tickets fail closed',
      'ordinary, online-fresh, and red-team checks use distinct minimal environments with isolated npm audit state',
      'npm audit snapshots match a trusted source and fixed CJS/ESM module guards',
      'strict offline mutations use a writable test-owned copy without weakening release inputs',
      'red-team rejects missing, fallback, and out-of-snapshot BLE Python bindings at the consumer boundary',
      'offline producer, check environment, detached backend dependencies, verified red-team BLE runtime, and cleanup-before-publication contracts are locked',
      'missing provenance fails closed',
    ],
  }, null, 2));
} finally {
  for (const cleanup of npmSnapshotCleanups.reverse()) {
    try { cleanup(); } catch (_) { /* Preserve the original test failure. */ }
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
}
