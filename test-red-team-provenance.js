#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const {
  assertFullDeliveryReport,
  assertOfflineBundleUnchanged,
  createFingerprintGuard,
  createOfflineBundleSnapshot,
  offlineBundleEvidence,
  readUnlinkedTicket,
} = require('./scripts/red-team-offline-evidence');
const {
  DELIVERY_CHECK_INHERITED_KEYS,
  deliveryCheckEnvironmentFor,
} = require('./scripts/delivery-check-environment');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-red-team-provenance-'));
const manifestPath = path.join(tempDir, 'offline-assets.json');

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
  assert.deepStrictEqual(DELIVERY_CHECK_INHERITED_KEYS, {
    'fresh-plugin-install': [
      'ST_IOT_OFFLINE_ASSETS',
      'ST_IOT_REQUIRE_OFFLINE',
      'ST_IOT_DISABLE_MIRRORS',
    ],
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
  assert.strictEqual(freshEnvironment.ST_IOT_OFFLINE_ASSETS, '/private/offline-assets');
  assert.strictEqual(freshEnvironment.ST_IOT_REQUIRE_OFFLINE, '1');
  assert.strictEqual(freshEnvironment.ST_IOT_DISABLE_MIRRORS, '1');
  assert.strictEqual(environmentHas(freshEnvironment, 'ST_IOT_DELIVERY_RUN_ID'), false);
  assert.strictEqual(environmentHas(freshEnvironment, 'CUNZHI_BLE_PYTHON_BIN'), false);
  const bleEnvironment = childEnvironment(deliveryCheckEnvironmentFor('ble-runtime', coordinatorEnvironment));
  assert.strictEqual(bleEnvironment.ST_IOT_PYTHON_RUNTIME_ARCHIVE, '/private/python.tar.gz');
  assert.strictEqual(bleEnvironment.ST_IOT_PYTHON_WHEELHOUSE, '/private/wheels');
  assert.strictEqual(bleEnvironment.CUNZHI_BLE_PYTHON_BIN, '/private/python');
  assert.strictEqual(environmentHas(bleEnvironment, 'ST_IOT_OFFLINE_ASSETS'), false);
  assert.strictEqual(environmentHas(bleEnvironment, 'st_iot_node_url'), false);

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
    deliverySource,
    /env: deliveryCheckEnvironmentFor\(check\.id\)/,
    'every delivery child must use the per-check environment policy',
  );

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
      'ordinary, fresh-install, and BLE-runtime child environments enforce distinct allowlists',
      'offline producer, check environment, detached backend dependencies, and cleanup-before-publication contracts are locked',
      'missing provenance fails closed',
    ],
  }, null, 2));
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
