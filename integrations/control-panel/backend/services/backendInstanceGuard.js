'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const CACHE_DIR = path.join(os.homedir(), '.cache', 'control-panel');
const LOCK_FILE = path.join(CACHE_DIR, 'backend-instance.lock');

function ensureCacheDir() {
  try { fs.mkdirSync(CACHE_DIR, { recursive: true }); } catch (_) {}
}

function readLock() {
  try {
    if (!fs.existsSync(LOCK_FILE)) return null;
    const parsed = JSON.parse(fs.readFileSync(LOCK_FILE, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch (_) {
    return null;
  }
}

function isPidAlive(pid) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0 || n === process.pid) return false;
  try {
    process.kill(n, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

function acquire(meta = {}) {
  if (process.env.ST_IOT_ALLOW_MULTI_BACKEND === '1') {
    return { ok: true, skipped: true, reason: 'ST_IOT_ALLOW_MULTI_BACKEND=1' };
  }

  ensureCacheDir();
  const existing = readLock();
  if (existing && isPidAlive(existing.pid)) {
    return { ok: false, existing, lockFile: LOCK_FILE };
  }

  const record = {
    pid: process.pid,
    port: String(meta.port || process.env.PORT || '3000'),
    host: String(meta.host || process.env.CONTROL_PANEL_HOST || '127.0.0.1'),
    cwd: String(meta.cwd || process.cwd()),
    startedAt: new Date().toISOString(),
  };
  fs.writeFileSync(LOCK_FILE, JSON.stringify(record, null, 2), 'utf8');
  return { ok: true, record, lockFile: LOCK_FILE };
}

function release() {
  try {
    const existing = readLock();
    if (!existing || Number(existing.pid) !== process.pid) return false;
    fs.unlinkSync(LOCK_FILE);
    return true;
  } catch (_) {
    return false;
  }
}

function getLockFile() {
  return LOCK_FILE;
}

module.exports = {
  acquire,
  release,
  readLock,
  isPidAlive,
  getLockFile,
};
