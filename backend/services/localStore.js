'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

class LocalStore {
  constructor({ dataDir, memory = false } = {}) {
    this.dataDir = path.resolve(dataDir || process.env.XIAONIAN_DATA_DIR || path.join(os.homedir(), '.xiaonian-client'));
    this.memory = memory;
    this.values = new Map();
  }

  fileFor(key) {
    const clean = String(key).replace(/[^a-zA-Z0-9_-]/g, '_');
    return path.join(this.dataDir, `${clean}.json`);
  }

  read(key, fallback) {
    if (this.memory) return this.values.has(key) ? clone(this.values.get(key)) : clone(fallback);
    try {
      return JSON.parse(fs.readFileSync(this.fileFor(key), 'utf8'));
    } catch (_) {
      return clone(fallback);
    }
  }

  write(key, value) {
    const payload = clone(value);
    if (this.memory) {
      this.values.set(key, payload);
      return clone(payload);
    }
    fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    const target = this.fileFor(key);
    const temp = `${target}.${process.pid}.tmp`;
    fs.writeFileSync(temp, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temp, target);
    if (process.platform !== 'win32') fs.chmodSync(target, 0o600);
    return clone(payload);
  }

  append(key, entry, limit = 500) {
    const rows = this.read(key, []);
    const next = [...(Array.isArray(rows) ? rows : []), clone(entry)].slice(-limit);
    this.write(key, next);
    return clone(entry);
  }
}

module.exports = { LocalStore };
