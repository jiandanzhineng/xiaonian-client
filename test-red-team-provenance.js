#!/usr/bin/env node

const assert = require('assert');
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

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-red-team-provenance-'));
const manifestPath = path.join(tempDir, 'offline-assets.json');

try {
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
      'offline producer, detached backend dependencies, and cleanup-before-publication contracts are locked',
      'missing provenance fails closed',
    ],
  }, null, 2));
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
