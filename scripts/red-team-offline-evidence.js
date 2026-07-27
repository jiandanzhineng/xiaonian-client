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

module.exports = {
  assertFullDeliveryReport,
  assertOfflineBundleUnchanged,
  createFingerprintGuard,
  createOfflineBundleSnapshot,
  offlineBundleEvidence,
  readUnlinkedTicket,
  validateDeliverySnapshotTicket,
};
