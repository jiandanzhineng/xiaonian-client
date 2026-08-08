'use strict';

const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { test } = require('node:test');
const { CHANNELS } = require('../../electron/lifecycle');

test('preload exposes only the fixed desktop contract and never accepts an install path', async () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'electron', 'preload.js'), 'utf8');
  const invokes = [];
  let exposedName;
  let exposedApi;
  const electron = {
    contextBridge: {
      exposeInMainWorld(name, api) {
        exposedName = name;
        exposedApi = api;
      },
    },
    ipcRenderer: {
      invoke(...args) {
        invokes.push(args);
        return Promise.resolve({ ok: true });
      },
    },
  };
  const context = vm.createContext({
    require(id) {
      assert.equal(id, 'electron');
      return electron;
    },
  });

  vm.runInContext(source, context, { filename: 'electron/preload.js' });

  assert.equal(exposedName, 'xiaonianDesktop');
  assert.deepEqual(Object.keys(exposedApi).sort(), [
    'chooseAndInstallSillyTavernPlugin',
    'getVersion',
    'openSillyTavern',
    'requestQuit',
    'showMainWindow',
    'showPetWindow',
  ]);
  assert.equal(Object.isFrozen(exposedApi), true);

  await exposedApi.getVersion('ignored');
  await exposedApi.chooseAndInstallSillyTavernPlugin('C:\\renderer-path-must-be-ignored');
  await exposedApi.openSillyTavern('https://example.com/untrusted');
  await exposedApi.showMainWindow('ignored');
  await exposedApi.showPetWindow('ignored');
  await exposedApi.requestQuit('ignored');
  assert.deepEqual(invokes, [
    [CHANNELS.getVersion],
    [CHANNELS.installSillyTavernPlugin],
    [CHANNELS.openSillyTavern],
    [CHANNELS.showMainWindow],
    [CHANNELS.showPetWindow],
    [CHANNELS.requestQuit],
  ]);
});
