'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { isElectronMainProcess } = require('../../electron/main');

test('detects Electron main process when require.main is owned by Electron bootstrap', () => {
  assert.equal(isElectronMainProcess({ type: 'browser', versions: { electron: '39.8.10' } }), true);
  assert.equal(isElectronMainProcess({ type: 'renderer', versions: { electron: '39.8.10' } }), false);
  assert.equal(isElectronMainProcess({ type: 'browser', versions: {} }), false);
});

test('passes the real process arguments into the desktop lifecycle', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'electron', 'main.js'), 'utf8');
  assert.match(source, /argv:\s*process\.argv/);
});
