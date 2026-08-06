'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { isElectronMainProcess } = require('../../electron/main');

test('detects Electron main process when require.main is owned by Electron bootstrap', () => {
  assert.equal(isElectronMainProcess({ type: 'browser', versions: { electron: '39.8.10' } }), true);
  assert.equal(isElectronMainProcess({ type: 'renderer', versions: { electron: '39.8.10' } }), false);
  assert.equal(isElectronMainProcess({ type: 'browser', versions: {} }), false);
});
