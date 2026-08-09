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
  const listeners = new Map();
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
      on(channel, listener) { listeners.set(channel, listener); },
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
    'beginPetWindowInteraction',
    'chooseAndInstallSillyTavernPlugin',
    'endPetWindowInteraction',
    'getPetWindowLayout',
    'getVersion',
    'markMainRendererReady',
    'navigateMainWindow',
    'openSillyTavern',
    'requestQuit',
    'setPetWindowLayoutMode',
    'showMainWindow',
    'showPetWindow',
    'updatePetWindowInteraction',
  ]);
  assert.equal(Object.isFrozen(exposedApi), true);

  await exposedApi.getVersion('ignored');
  await exposedApi.chooseAndInstallSillyTavernPlugin('C:\\renderer-path-must-be-ignored');
  await exposedApi.openSillyTavern('https://example.com/untrusted');
  await exposedApi.showMainWindow('ignored');
  await exposedApi.markMainRendererReady('ignored');
  await exposedApi.navigateMainWindow('workspace.waveform.ycy');
  await exposedApi.showPetWindow('ignored');
  await exposedApi.getPetWindowLayout('ignored');
  await exposedApi.setPetWindowLayoutMode({ mode: 'expanded' });
  await exposedApi.beginPetWindowInteraction({ kind: 'move' });
  await exposedApi.updatePetWindowInteraction({ interactionId: 'pet-1', sequence: 1, dx: 4, dy: 8 });
  await exposedApi.endPetWindowInteraction({ interactionId: 'pet-1', cancel: false });
  await exposedApi.requestQuit('ignored');
  assert.deepEqual(invokes, [
    [CHANNELS.getVersion],
    [CHANNELS.installSillyTavernPlugin],
    [CHANNELS.openSillyTavern],
    [CHANNELS.showMainWindow],
    [CHANNELS.mainRendererReady],
    [CHANNELS.navigateMainWindow, 'workspace.waveform.ycy'],
    [CHANNELS.showPetWindow],
    [CHANNELS.petWindowGetLayout],
    [CHANNELS.petWindowSetLayoutMode, { mode: 'expanded' }],
    [CHANNELS.petWindowBeginInteraction, { kind: 'move' }],
    [CHANNELS.petWindowUpdateInteraction, { interactionId: 'pet-1', sequence: 1, dx: 4, dy: 8 }],
    [CHANNELS.petWindowEndInteraction, { interactionId: 'pet-1', cancel: false }],
    [CHANNELS.requestQuit],
  ]);
});

test('preload publishes pet layout events for direct bridge layout calls', async () => {
  const source = fs.readFileSync(path.join(__dirname, '..', '..', 'electron', 'preload.js'), 'utf8');
  const events = [];
  const listeners = new Map();
  let exposedApi;
  const layout = {
    mode: 'compact',
    orbDiameter: 88,
    hitPadding: 8,
    cardSize: { width: 380, height: 560 },
    orbOffset: { x: 8, y: 8 },
    placement: { horizontal: 'start', vertical: 'top' },
    windowBounds: { x: 0, y: 0, width: 104, height: 104 },
  };
  class CustomEvent {
    constructor(type, options = {}) {
      this.type = type;
      this.detail = options.detail;
    }
  }
  const electron = {
    contextBridge: {
      exposeInMainWorld(_name, api) {
        exposedApi = api;
      },
    },
    ipcRenderer: {
      on(channel, listener) { listeners.set(channel, listener); },
      invoke(channel, input) {
        if (channel === CHANNELS.petWindowSetLayoutMode) {
          return Promise.resolve({ ok: true, layout: { ...layout, mode: input.mode } });
        }
        if (channel === CHANNELS.petWindowUpdateInteraction) {
          return Promise.resolve({ ok: true, layout: { ...layout, orbOffset: { x: 12, y: 16 } } });
        }
        return Promise.resolve({ ok: true });
      },
    },
  };
  const context = vm.createContext({
    CustomEvent,
    dispatchEvent(event) {
      events.push({ type: event.type, detail: event.detail });
    },
    require(id) {
      assert.equal(id, 'electron');
      return electron;
    },
  });

  vm.runInContext(source, context, { filename: 'electron/preload.js' });

  await exposedApi.showMainWindow();
  listeners.get(CHANNELS.mainNavigation)?.({}, { view: 'workspace', section: 'waveform', source: 'dglab' });
  await exposedApi.setPetWindowLayoutMode({ mode: 'expanded' });
  await exposedApi.updatePetWindowInteraction({ interactionId: 'pet-1', sequence: 1, dx: 4, dy: 8 });

  assert.deepEqual(events, [
    { type: 'xiaonian:desktop-navigate', detail: { view: 'workspace', section: 'waveform', source: 'dglab' } },
    { type: 'xiaonian:pet-layout', detail: { ...layout, mode: 'expanded' } },
    { type: 'xiaonian:pet-layout', detail: { ...layout, orbOffset: { x: 12, y: 16 } } },
  ]);
});
