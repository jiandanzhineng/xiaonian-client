#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

function sha256File(file) {
  const descriptor = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const stat = fs.fstatSync(descriptor);
    assert.ok(stat.isFile(), `offline payload is not a regular file: ${file}`);
    const hash = crypto.createHash('sha256');
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    let offset = 0;
    while (true) {
      const count = fs.readSync(descriptor, buffer, 0, buffer.length, offset);
      if (!count) break;
      hash.update(buffer.subarray(0, count));
      offset += count;
    }
    return hash.digest('hex');
  } finally {
    fs.closeSync(descriptor);
  }
}

function safePayloadPath(root, relative) {
  const value = String(relative || '').replace(/\\/g, '/');
  const absolute = path.resolve(root, value);
  const relation = path.relative(root, absolute);
  assert.ok(value && !path.isAbsolute(value) && relation !== '..' && !relation.startsWith(`..${path.sep}`), `unsafe offline payload path: ${relative}`);
  return absolute;
}

function offlineBundleEvidence(directory) {
  const root = path.resolve(directory);
  const manifestPath = path.join(root, 'offline-assets.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.ok(Array.isArray(manifest.files) && manifest.files.length > 0, 'offline manifest file inventory is empty');
  assert.ok(String(manifest.platformKey || ''), 'offline manifest platform is missing');
  assert.ok(String(manifest.sourceCommit || ''), 'offline manifest source commit is missing');
  const payload = crypto.createHash('sha256');
  for (const entry of [...manifest.files].sort((left, right) => String(left.path).localeCompare(String(right.path)))) {
    const file = safePayloadPath(root, entry.path);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    assert.ok(stat?.isFile() && !stat.isSymbolicLink(), `offline payload is missing or unsafe: ${entry.path}`);
    assert.strictEqual(stat.size, Number(entry.size), `offline payload size mismatch: ${entry.path}`);
    const digest = sha256File(file);
    const expectedSha256 = String(entry.sha256 || '');
    assert.match(expectedSha256, /^[a-f0-9]{64}$/, `offline payload hash is missing: ${entry.path}`);
    assert.strictEqual(digest, expectedSha256, `offline payload hash mismatch: ${entry.path}`);
    payload.update(`${entry.path}\0${entry.size}\0${digest}\n`);
  }
  return {
    manifestSha256: sha256File(manifestPath),
    payloadSha256: payload.digest('hex'),
    platformKey: String(manifest.platformKey),
    sourceCommit: String(manifest.sourceCommit),
    fileCount: manifest.files.length,
    totalBytes: manifest.files.reduce((sum, file) => sum + Number(file.size || 0), 0),
  };
}

function copyVerifiedTree(source, destination) {
  fs.mkdirSync(destination, { recursive: true, mode: 0o700 });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(destination, entry.name);
    const stat = fs.lstatSync(from);
    assert.ok(!stat.isSymbolicLink(), `offline bundle snapshot rejects symlink: ${from}`);
    if (stat.isDirectory()) copyVerifiedTree(from, to);
    else if (stat.isFile()) {
      try {
        fs.copyFileSync(from, to, fs.constants.COPYFILE_FICLONE || 0);
      } catch (_) {
        fs.copyFileSync(from, to);
      }
    } else {
      throw new Error(`offline bundle snapshot rejects unsupported file: ${from}`);
    }
  }
}

function changeTreeMode(root, writable) {
  const stat = fs.lstatSync(root, { throwIfNoEntry: false });
  if (!stat) return;
  if (stat.isDirectory()) {
    fs.chmodSync(root, writable ? 0o700 : 0o500);
    for (const entry of fs.readdirSync(root)) changeTreeMode(path.join(root, entry), writable);
  } else {
    fs.chmodSync(root, writable ? 0o600 : 0o400);
  }
}

function createOfflineBundleSnapshot(directory) {
  const sourceRoot = path.resolve(directory);
  const snapshotParent = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-red-team-offline-'));
  const snapshotRoot = path.join(snapshotParent, 'offline');
  try {
    copyVerifiedTree(sourceRoot, snapshotRoot);
    const evidence = offlineBundleEvidence(snapshotRoot);
    changeTreeMode(snapshotRoot, false);
    return {
      root: snapshotRoot,
      evidence,
      cleanup() {
        changeTreeMode(snapshotParent, true);
        fs.rmSync(snapshotParent, { recursive: true, force: true });
      },
    };
  } catch (error) {
    changeTreeMode(snapshotParent, true);
    fs.rmSync(snapshotParent, { recursive: true, force: true });
    throw error;
  }
}

function createFingerprintGuard(readFingerprint) {
  const fingerprint = readFingerprint();
  return {
    fingerprint,
    assertUnchanged(stage = 'red-team acceptance') {
      assert.strictEqual(readFingerprint(), fingerprint, `source changed during ${stage}`);
    },
  };
}

function readUnlinkedTicket(descriptor) {
  const stat = fs.fstatSync(descriptor);
  assert.ok(stat.isFile(), 'delivery snapshot ticket is not a regular file descriptor');
  assert.strictEqual(stat.nlink, 0, 'delivery snapshot ticket must be unlinked before use');
  if (typeof process.getuid === 'function') {
    assert.strictEqual(stat.uid, process.getuid(), 'delivery snapshot ticket belongs to another user');
  }
  return JSON.parse(fs.readFileSync(descriptor, 'utf8'));
}

function validateDeliverySnapshotTicket({ purpose, root, runId, env = process.env }) {
  const descriptor = Number.parseInt(String(env.ST_IOT_DELIVERY_TICKET_FD || ''), 10);
  assert.ok(Number.isInteger(descriptor) && descriptor >= 3, 'delivery snapshot ticket descriptor is missing');
  const ticket = readUnlinkedTicket(descriptor);
  const realRoot = fs.realpathSync(root);
  const parent = path.dirname(realRoot);
  const parentStat = fs.statSync(parent);
  const parentIdentity = {
    path: fs.realpathSync(parent),
    dev: parentStat.dev,
    ino: parentStat.ino,
    uid: parentStat.uid,
  };
  assert.strictEqual(ticket.purpose, purpose, 'delivery snapshot ticket has the wrong purpose');
  assert.strictEqual(ticket.runId, runId, 'delivery snapshot ticket has the wrong run id');
  assert.strictEqual(fs.realpathSync(ticket.worktree), realRoot, 'delivery snapshot ticket has the wrong worktree');
  assert.deepStrictEqual(ticket.parent, parentIdentity, 'delivery snapshot ticket has the wrong parent identity');
  assert.match(path.basename(parent), /^st-iot-delivery-source-/, 'delivery snapshot parent is not private coordinator state');
  assert.strictEqual(parentStat.mode & 0o777, 0o700, 'delivery snapshot parent permissions are not private');
  if (typeof process.getuid === 'function') {
    assert.strictEqual(parentStat.uid, process.getuid(), 'delivery snapshot parent belongs to another user');
  }
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: realRoot, encoding: 'utf8' });
  assert.strictEqual(head.status, 0, head.stderr || 'cannot read delivery snapshot commit');
  assert.strictEqual(head.stdout.trim(), ticket.sourceCommit, 'delivery snapshot ticket has the wrong source commit');
  const symbolic = spawnSync('git', ['symbolic-ref', '-q', 'HEAD'], { cwd: realRoot, encoding: 'utf8' });
  assert.notStrictEqual(symbolic.status, 0, 'delivery snapshot must use a detached HEAD');
  return ticket;
}

function assertOfflineBundleUnchanged(before, after) {
  assert.deepStrictEqual(after, before, 'offline bundle identity changed during red-team acceptance');
}

function assertFullDeliveryReport(report, { runId, branch, sourceFingerprint, requiredChecks }) {
  assert.strictEqual(report.schemaVersion, 1, 'unsupported full delivery report schema');
  assert.strictEqual(report.mode, 'full', 'red-team acceptance rejects quick delivery reports');
  assert.strictEqual(report.runId, runId, 'full delivery report belongs to a different verification run');
  assert.strictEqual(report.overall, 'pass', 'full delivery report must pass immediately before red-team checks');
  assert.strictEqual(report.branch, branch, 'full delivery report belongs to a different branch');
  assert.strictEqual(report.sourceFingerprint, sourceFingerprint, 'full delivery report is stale for the current working tree');
  assert.deepStrictEqual(report.results.map((item) => item.id), requiredChecks, 'full delivery report is missing or reorders required checks');
  assert.ok(report.results.every((item) => item.ok && item.status !== 'blocked'), 'full delivery report contains an unaccepted check');
}

function expectedBleRuntimePython(root, platform = process.platform) {
  return path.join(
    path.resolve(root),
    'integrations',
    'control-panel',
    '.venv-ble',
    platform === 'win32' ? 'Scripts/python.exe' : 'bin/python3',
  );
}

function expectedPortablePython(root, platform = process.platform) {
  return path.join(
    path.resolve(root),
    '.runtime',
    'python',
    platform === 'win32' ? 'python.exe' : 'bin/python3',
  );
}

function canonicalEntryPath(entry) {
  const absolute = path.resolve(entry);
  return path.join(fs.realpathSync(path.dirname(absolute)), path.basename(absolute));
}

function expectedRedTeamCheckIds(platform = process.platform) {
  const checks = [
    'full-report-provenance',
    'red-team-ble-runtime-provenance',
    'secret-and-runtime-artifact-scan',
    'duplicate-route-scan',
    'browser-secret-persistence-scan',
    'red-team-offline-provenance-contract',
    'installer-node-mutation-negative-control',
    'installer-hardening-mutation-negative-controls',
    'ble-mutation-negative-controls',
    'clean-room-integrated-install',
  ];
  if (platform === 'darwin') {
    checks.push(
      'offline-bundle-initial-verification',
      'strict-offline-clean-room-install',
      'offline-bundle-final-verification',
      'offline-bundle-provenance',
    );
  }
  checks.push(
    'dependency-audit:.',
    'dependency-audit:integrations/control-panel',
    'dependency-audit:integrations/control-panel/backend',
    'dependency-audit:integrations/control-panel/frontend',
  );
  return checks;
}

function assertRedTeamCheckSet(checks, platform = process.platform) {
  assert.deepStrictEqual(
    checks.map((check) => check.id),
    expectedRedTeamCheckIds(platform),
    'red-team report is missing or reorders required checks',
  );
  assert.ok(checks.every((check) => check.ok), 'red-team report contains a failed required check');
}

function inspectRedTeamBleRuntime({
  root,
  env = process.env,
  platform = process.platform,
  spawnImpl = spawnSync,
} = {}) {
  const expected = expectedBleRuntimePython(root, platform);
  const explicit = String(env.CUNZHI_BLE_PYTHON_BIN || '').trim();
  assert.ok(explicit, 'red-team BLE runtime requires an explicit CUNZHI_BLE_PYTHON_BIN binding');
  const python = path.resolve(explicit);
  assert.strictEqual(
    canonicalEntryPath(python),
    canonicalEntryPath(expected),
    'red-team BLE runtime is not bound to the detached venv Python',
  );
  assert.ok(fs.statSync(python, { throwIfNoEntry: false })?.isFile(), `red-team BLE runtime Python is missing: ${python}`);
  const portablePython = expectedPortablePython(root, platform);
  assert.ok(fs.statSync(portablePython, { throwIfNoEntry: false })?.isFile(), `red-team portable Python is missing: ${portablePython}`);

  const result = spawnImpl(python, [
    '-I',
    '-c',
    "import json, sys, bleak; print(json.dumps({'executable': sys.executable, 'prefix': sys.prefix, 'bleakFile': bleak.__file__}))",
  ], {
    cwd: path.resolve(root),
    env: { ...env, PYTHONNOUSERSITE: '1', PYTHONSAFEPATH: '1' },
    encoding: 'utf8',
  });
  assert.ok(!result.error && result.status === 0, result.error?.message || result.stderr || 'red-team BLE runtime import failed');

  let evidence;
  try {
    evidence = JSON.parse(String(result.stdout || '').trim());
  } catch (error) {
    throw new Error('red-team BLE runtime returned invalid provenance', { cause: error });
  }
  const prefix = path.dirname(path.dirname(expected));
  const executable = path.resolve(String(evidence.executable || ''));
  const reportedPrefix = path.resolve(String(evidence.prefix || ''));
  const bleakFile = path.resolve(String(evidence.bleakFile || ''));
  assert.strictEqual(canonicalEntryPath(executable), canonicalEntryPath(expected), 'red-team BLE runtime executed a different Python');
  assert.strictEqual(fs.realpathSync(reportedPrefix), fs.realpathSync(prefix), 'red-team BLE runtime escaped the detached venv prefix');
  const pythonRealPath = fs.realpathSync(python);
  const portableRealPath = fs.realpathSync(portablePython);
  assert.strictEqual(pythonRealPath, portableRealPath, 'red-team BLE venv Python is not backed by the detached portable runtime');
  const prefixRealPath = fs.realpathSync(prefix);
  const bleakRealPath = fs.realpathSync(bleakFile);
  const bleakRelation = path.relative(prefixRealPath, bleakRealPath);
  assert.ok(
    bleakRelation && bleakRelation !== '..' && !bleakRelation.startsWith(`..${path.sep}`) && !path.isAbsolute(bleakRelation),
    'red-team BLE runtime loaded bleak outside the detached venv',
  );
  const pythonStat = fs.statSync(pythonRealPath, { throwIfNoEntry: false });
  const bleakStat = fs.statSync(bleakRealPath, { throwIfNoEntry: false });
  assert.ok(pythonStat?.isFile(), 'red-team BLE runtime resolved to a missing Python executable');
  assert.ok(bleakStat?.isFile(), 'red-team BLE runtime reported a missing bleak module');
  return {
    python,
    executable,
    prefix: reportedPrefix,
    pythonRealPath,
    pythonSha256: sha256File(pythonRealPath),
    bleakFile,
    bleakRealPath,
    bleakSha256: sha256File(bleakRealPath),
  };
}

function assertRedTeamReport(report, { root, runId, platform = process.platform }) {
  assert.strictEqual(report.schemaVersion, 1, 'unsupported red-team report schema');
  assert.strictEqual(report.runId, runId, 'red-team report belongs to a different verification run');
  assert.strictEqual(report.overall, 'pass', 'red-team report must pass before publication');
  assert.ok(Array.isArray(report.checks), 'red-team report checks are missing');
  assertRedTeamCheckSet(report.checks, platform);
  const runtimeChecks = report.checks.filter((check) => check.id === 'red-team-ble-runtime-provenance');
  assert.strictEqual(runtimeChecks.length, 1, 'red-team report must contain exactly one BLE runtime provenance check');
  const runtime = runtimeChecks[0];
  const expectedPython = expectedBleRuntimePython(root, platform);
  const expectedPrefix = path.dirname(path.dirname(expectedPython));
  assert.strictEqual(runtime.python, expectedPython, 'red-team report contains the wrong BLE Python path');
  assert.strictEqual(
    canonicalEntryPath(runtime.executable),
    canonicalEntryPath(expectedPython),
    'red-team report contains the wrong executed Python path',
  );
  assert.strictEqual(
    fs.realpathSync(runtime.prefix),
    fs.realpathSync(expectedPrefix),
    'red-team report contains the wrong BLE venv prefix',
  );
  const pythonRealPath = fs.realpathSync(expectedPython);
  const prefixRealPath = fs.realpathSync(expectedPrefix);
  const bleakRealPath = fs.realpathSync(String(runtime.bleakRealPath || ''));
  const bleakRelation = path.relative(prefixRealPath, bleakRealPath);
  assert.ok(
    bleakRelation && bleakRelation !== '..' && !bleakRelation.startsWith(`..${path.sep}`) && !path.isAbsolute(bleakRelation),
    'red-team report bleak evidence escaped the detached venv',
  );
  assert.strictEqual(runtime.pythonRealPath, pythonRealPath, 'red-team report contains the wrong Python identity');
  assert.strictEqual(
    fs.realpathSync(String(runtime.bleakFile || '')),
    runtime.bleakRealPath,
    'red-team report bleak path does not match its resolved identity',
  );
  assert.strictEqual(runtime.pythonSha256, sha256File(pythonRealPath), 'red-team report Python hash is stale');
  assert.strictEqual(runtime.bleakSha256, sha256File(bleakRealPath), 'red-team report bleak hash is stale');
  return runtime;
}

function loadStagedDeliveryReport({ reportDir, reportName, root, runId, platform = process.platform }) {
  const report = JSON.parse(fs.readFileSync(path.join(reportDir, reportName), 'utf8'));
  assert.strictEqual(report.overall, 'pass', `staged ${reportName} did not pass`);
  assert.strictEqual(report.runId, runId, `staged ${reportName} belongs to a different verification run`);
  if (reportName === 'red-team-latest.json') {
    assertRedTeamReport(report, { root, runId, platform });
  }
  return report;
}

module.exports = {
  assertFullDeliveryReport,
  assertOfflineBundleUnchanged,
  assertRedTeamCheckSet,
  assertRedTeamReport,
  createFingerprintGuard,
  createOfflineBundleSnapshot,
  expectedBleRuntimePython,
  expectedPortablePython,
  expectedRedTeamCheckIds,
  inspectRedTeamBleRuntime,
  loadStagedDeliveryReport,
  offlineBundleEvidence,
  readUnlinkedTicket,
  validateDeliverySnapshotTicket,
};
