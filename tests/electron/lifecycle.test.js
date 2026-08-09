'use strict';

const assert = require('node:assert/strict');
const path = require('path');
const { describe, test } = require('node:test');
const {
  BACKEND_HOST,
  BACKEND_PORT,
  CHANNELS,
  DEVELOPMENT_INSTANCE_CONFLICT_EXIT_CODE,
  DEVELOPMENT_URL,
  STARTUP_FAILURE_EXIT_MS,
  createDesktopLifecycle,
} = require('../../electron/lifecycle');
const { MockApp, createHarness, immediate } = require('./helpers');

function quitEvent() {
  return {
    prevented: false,
    preventDefault() { this.prevented = true; },
  };
}

describe('Electron lifecycle', () => {
  test('rejects a second app instance before starting backend or creating a window', async () => {
    const app = new MockApp({ lock: false });
    let starts = 0;
    const harness = createHarness({ app, startBackend: async () => { starts += 1; } });
    const lifecycle = createDesktopLifecycle(harness.dependencies);

    assert.deepEqual(await lifecycle.start(), { singleInstance: false, backendStarted: false });
    assert.deepEqual(app.exitCalls, [DEVELOPMENT_INSTANCE_CONFLICT_EXIT_CODE]);
    assert.equal(app.quitCalls, 0);
    assert.equal(starts, 0);
    assert.equal(harness.BrowserWindow.instances.length, 0);
  });

  test('keeps packaged second-instance handoff on ordinary quit semantics', async () => {
    const app = new MockApp({ lock: false, isPackaged: true });
    const harness = createHarness({ app, isDevelopment: false });
    const lifecycle = createDesktopLifecycle(harness.dependencies);

    assert.deepEqual(await lifecycle.start(), { singleInstance: false, backendStarted: false });
    assert.equal(app.quitCalls, 1);
    assert.deepEqual(app.exitCalls, []);
    assert.equal(harness.BrowserWindow.instances.length, 0);
  });

  test('creates separate main and global-pet windows and focuses main for a second instance', async () => {
    const harness = createHarness();
    const lifecycle = createDesktopLifecycle(harness.dependencies);

    const result = await lifecycle.start();
    const window = harness.BrowserWindow.instances[0];
    const petWindow = harness.BrowserWindow.instances[1];

    assert.deepEqual(result, {
      singleInstance: true,
      backendStarted: true,
      url: DEVELOPMENT_URL,
      petUrl: `${DEVELOPMENT_URL}/?surface=pet&host=native`,
    });
    assert.equal(window.options.width, 1180);
    assert.equal(window.options.height, 800);
    assert.equal(window.options.useContentSize, true);
    assert.equal(window.options.minWidth, 900);
    assert.equal(window.options.minHeight, 640);
    assert.equal(petWindow.options.width, 88);
    assert.equal(petWindow.options.height, 88);
    assert.equal(petWindow.options.x, 1336);
    assert.equal(petWindow.options.y, 796);
    assert.equal(petWindow.options.transparent, true);
    assert.equal(petWindow.options.frame, false);
    assert.equal(petWindow.options.skipTaskbar, true);
    assert.equal(petWindow.options.alwaysOnTop, true);
    assert.equal(petWindow.options.resizable, false);
    assert.equal(petWindow.options.movable, true);
    assert.equal(petWindow.options.minWidth, 72);
    assert.equal(petWindow.options.minHeight, 72);
    assert.equal(petWindow.options.maxWidth, 776);
    assert.equal(petWindow.options.maxHeight, 916);
    assert.deepEqual(petWindow.alwaysOnTopCalls, [[true, 'pop-up-menu']]);
    assert.deepEqual(petWindow.visibleOnAllWorkspacesCalls, [[true, { visibleOnFullScreen: true }]]);
    assert.deepEqual(harness.calls.backendOptions, [{
      host: BACKEND_HOST,
      port: BACKEND_PORT,
      dataDir: path.join(harness.app.getPath('userData'), 'data'),
    }]);
    assert.deepEqual(window.loadedUrls, [DEVELOPMENT_URL]);
    assert.deepEqual(petWindow.loadedUrls, [`${DEVELOPMENT_URL}/?surface=pet&host=native`]);
    assert.equal(window.showCalls, 1);
    assert.equal(petWindow.showCalls, 1);

    window.minimized = true;
    harness.app.emit('second-instance');
    assert.equal(window.restoreCalls, 1);
    assert.equal(window.showCalls, 2);
    assert.equal(window.focusCalls, 1);
    assert.equal(petWindow.focusCalls, 0);
  });

  test('queues one cold-start activation until the guarded main renderer is ready', async () => {
    const app = new MockApp({ isPackaged: true });
    const harness = createHarness({
      app,
      argv: ['XiaoNian.exe', 'xiaonian://open/workspace?source=ycy'],
      isDevelopment: false,
    });
    const lifecycle = createDesktopLifecycle(harness.dependencies);

    await lifecycle.start();
    const mainWindow = lifecycle.getMainWindow();
    const petWindow = lifecycle.getPetWindow();
    const rendererReady = harness.ipcMain.handlers.get(CHANNELS.mainRendererReady);

    assert.deepEqual(app.protocolRegistrationCalls, [['xiaonian']]);
    assert.equal(lifecycle.isProtocolRegistered(), true);
    assert.equal(lifecycle.getPendingActivationCount(), 1);
    assert.deepEqual(mainWindow.webContents.sent, []);
    assert.equal(rendererReady({ sender: petWindow.webContents }).error.code, 'MAIN_RENDERER_CALLER_REJECTED');
    assert.equal(lifecycle.getPendingActivationCount(), 1);
    assert.deepEqual(rendererReady({ sender: mainWindow.webContents }), { ok: true, delivered: 1 });
    assert.deepEqual(mainWindow.webContents.sent, [[
      CHANNELS.mainNavigation,
      { view: 'workspace', section: 'waveform', source: 'ycy' },
    ]]);
    assert.equal(lifecycle.getPendingActivationCount(), 0);
  });

  test('keeps packaged registration failure observable without logging activation input', async () => {
    const logs = [];
    const app = new MockApp({ isPackaged: true, protocolRegistrationResult: false });
    const harness = createHarness({
      app,
      argv: ['XiaoNian.exe', 'xiaonian://open/workspace?source=dglab'],
      isDevelopment: false,
      logger: { error(entry) { logs.push(JSON.parse(entry)); } },
    });
    const lifecycle = createDesktopLifecycle(harness.dependencies);

    await lifecycle.start();
    assert.equal(lifecycle.isProtocolRegistered(), false);
    assert.equal(logs[0].event, 'electron.protocol_registration_failed');
    assert.equal(logs[0].error.code, 'PROTOCOL_REGISTRATION_REJECTED');
    assert.doesNotMatch(JSON.stringify(logs), /xiaonian:\/\/|source=dglab/);
    assert.equal(lifecycle.getPendingActivationCount(), 1);
  });

  test('routes one warm second-instance URL and rejects ambiguous or privileged arguments', async () => {
    const harness = createHarness({ argv: ['XiaoNian.exe'] });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const mainWindow = lifecycle.getMainWindow();
    const rendererReady = harness.ipcMain.handlers.get(CHANNELS.mainRendererReady);
    rendererReady({ sender: mainWindow.webContents });
    mainWindow.webContents.sent.length = 0;
    mainWindow.minimized = true;

    harness.app.emit('second-instance', {}, [
      'XiaoNian.exe',
      'xiaonian://open/workspace?source=dglab',
    ], 'C:\\');
    await immediate();
    assert.deepEqual(mainWindow.webContents.sent, [[
      CHANNELS.mainNavigation,
      { view: 'workspace', section: 'waveform', source: 'dglab' },
    ]]);
    assert.equal(mainWindow.restoreCalls, 1);

    mainWindow.webContents.sent.length = 0;
    harness.app.emit('second-instance', {}, [
      'XiaoNian.exe',
      'xiaonian://open/workspace?source=ycy&deviceId=device-1',
    ], 'C:\\');
    harness.app.emit('second-instance', {}, [
      'XiaoNian.exe',
      'xiaonian://open/workspace?source=ycy',
      'xiaonian://open/workspace?source=dglab',
    ], 'C:\\');
    await immediate();
    assert.deepEqual(mainWindow.webContents.sent, []);
    assert.equal(lifecycle.getPendingActivationCount(), 0);
  });

  test('handles macOS open-url before renderer readiness and requeues across renderer reload', async () => {
    const harness = createHarness({ platform: 'darwin', argv: ['/Applications/XiaoNian.app/Contents/MacOS/XiaoNian'] });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const mainWindow = lifecycle.getMainWindow();
    const rendererReady = harness.ipcMain.handlers.get(CHANNELS.mainRendererReady);
    const firstEvent = quitEvent();

    harness.app.emit('open-url', firstEvent, 'xiaonian://open/workspace?source=library');
    assert.equal(firstEvent.prevented, true);
    assert.equal(lifecycle.getPendingActivationCount(), 1);
    assert.deepEqual(mainWindow.webContents.sent, []);
    assert.deepEqual(rendererReady({ sender: mainWindow.webContents }), { ok: true, delivered: 1 });

    mainWindow.webContents.sent.length = 0;
    mainWindow.webContents.emit('did-start-loading');
    harness.app.emit('open-url', quitEvent(), 'xiaonian://open/workspace?source=ycy');
    assert.equal(lifecycle.getPendingActivationCount(), 1);
    assert.deepEqual(mainWindow.webContents.sent, []);
    assert.deepEqual(rendererReady({ sender: mainWindow.webContents }), { ok: true, delivered: 1 });
    assert.deepEqual(mainWindow.webContents.sent, [[
      CHANNELS.mainNavigation,
      { view: 'workspace', section: 'waveform', source: 'ycy' },
    ]]);
    assert.deepEqual(harness.app.protocolRegistrationCalls, []);
  });

  test('bounds pre-renderer activation bursts to the newest eight sanitized targets', async () => {
    const harness = createHarness({ argv: ['XiaoNian.exe'] });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const mainWindow = lifecycle.getMainWindow();
    const sources = ['library', 'ycy', 'dglab', 'library', 'ycy', 'dglab', 'library', 'ycy', 'dglab'];

    for (const source of sources) {
      harness.app.emit('open-url', quitEvent(), `xiaonian://open/workspace?source=${source}`);
    }
    assert.equal(lifecycle.getPendingActivationCount(), 8);
    assert.deepEqual(
      harness.ipcMain.handlers.get(CHANNELS.mainRendererReady)({ sender: mainWindow.webContents }),
      { ok: true, delivered: 8 },
    );
    assert.equal(mainWindow.webContents.sent.length, 8);
    assert.equal(mainWindow.webContents.sent[0][1].source, 'ycy');
    assert.equal(mainWindow.webContents.sent.at(-1)[1].source, 'dglab');
  });

  test('hides only the main window on close and keeps the pet alive until explicit quit', async () => {
    let closeCalls = 0;
    const backend = { url: 'http://127.0.0.1:5280', close: async () => { closeCalls += 1; return { ok: true }; } };
    const harness = createHarness({ backend });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const mainWindow = harness.BrowserWindow.instances[0];
    const petWindow = harness.BrowserWindow.instances[1];
    const closeEvent = quitEvent();

    mainWindow.emit('close', closeEvent);
    assert.equal(closeEvent.prevented, true);
    assert.equal(mainWindow.hideCalls, 1);
    assert.equal(petWindow.hideCalls, 0);
    assert.equal(petWindow.isDestroyed(), false);
    assert.equal(closeCalls, 0);

    const shown = await harness.ipcMain.handlers.get(CHANNELS.showMainWindow)();
    assert.deepEqual(shown, { ok: true });
    assert.equal(mainWindow.showCalls, 2);
    assert.equal(mainWindow.focusCalls, 1);

    const petShown = await harness.ipcMain.handlers.get(CHANNELS.showPetWindow)();
    assert.deepEqual(petShown, { ok: true });
    assert.equal(petWindow.showCalls, 2);
    assert.equal(petWindow.focusCalls, 1);

    harness.app.emit('before-quit', quitEvent());
    await immediate();
    assert.equal(closeCalls, 1);
    assert.equal(harness.app.quitCalls, 1);
  });

  test('allows only the pet renderer to move, resize and switch native pet geometry', async () => {
    const harness = createHarness();
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const mainWindow = lifecycle.getMainWindow();
    const petWindow = lifecycle.getPetWindow();
    const begin = harness.ipcMain.handlers.get(CHANNELS.petWindowBeginInteraction);
    const update = harness.ipcMain.handlers.get(CHANNELS.petWindowUpdateInteraction);
    const end = harness.ipcMain.handlers.get(CHANNELS.petWindowEndInteraction);
    const getLayout = harness.ipcMain.handlers.get(CHANNELS.petWindowGetLayout);
    const setMode = harness.ipcMain.handlers.get(CHANNELS.petWindowSetLayoutMode);
    const petEvent = { sender: petWindow.webContents };

    const rejected = begin({ sender: mainWindow.webContents }, { kind: 'move' });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.error.code, 'PET_WINDOW_CALLER_REJECTED');
    assert.equal(getLayout({ sender: mainWindow.webContents }).error.code, 'PET_WINDOW_CALLER_REJECTED');

    const movement = begin(petEvent, { kind: 'move' });
    assert.equal(movement.ok, true);
    assert.deepEqual(movement.bounds, { x: 1336, y: 796, width: 88, height: 88 });
    assert.deepEqual(movement.layout.orbAnchor, { x: 1344, y: 804 });
    const moved = update(petEvent, {
      interactionId: movement.interactionId,
      sequence: 1,
      dx: -5000,
      dy: -5000,
    });
    assert.deepEqual(moved.bounds, { x: -8, y: -8, width: 88, height: 88 });
    assert.deepEqual(moved.layout.orbAnchor, { x: 0, y: 0 });
    assert.deepEqual(petWindow.getBounds(), moved.bounds);

    const duplicate = update(petEvent, {
      interactionId: movement.interactionId,
      sequence: 1,
      dx: 1,
      dy: 1,
    });
    assert.equal(duplicate.error.code, 'PET_WINDOW_SEQUENCE_INVALID');
    const malformed = update(petEvent, {
      interactionId: movement.interactionId,
      sequence: 2,
      dx: Infinity,
      dy: 0,
    });
    assert.equal(malformed.error.code, 'PET_WINDOW_DELTA_INVALID');
    assert.deepEqual(end(petEvent, { interactionId: movement.interactionId, cancel: false }).bounds, moved.bounds);
    assert.deepEqual(harness.calls.petBoundsWrites.at(-1).orbAnchor, { x: 0, y: 0 });

    const expanded = setMode(petEvent, { mode: 'expanded' });
    assert.equal(expanded.ok, true);
    assert.equal(expanded.layout.mode, 'expanded');
    assert.deepEqual(expanded.bounds, undefined);
    assert.deepEqual(petWindow.getBounds(), { x: -8, y: -8, width: 396, height: 576 });

    const cardResize = begin(petEvent, { kind: 'resize-card', edge: 'se' });
    const cardResized = update(petEvent, {
      interactionId: cardResize.interactionId,
      sequence: 1,
      dx: 100,
      dy: 80,
    });
    assert.deepEqual(cardResized.layout.cardSize, { width: 480, height: 640 });
    assert.deepEqual(cardResized.bounds, { x: -8, y: -8, width: 496, height: 656 });
    const cancelled = end(petEvent, { interactionId: cardResize.interactionId, cancel: true });
    assert.deepEqual(cancelled.bounds, { x: -8, y: -8, width: 396, height: 576 });

    const compact = setMode(petEvent, { mode: 'compact' });
    assert.equal(compact.layout.mode, 'compact');
    const orbResize = begin(petEvent, { kind: 'resize-orb', edge: 'se' });
    const orbResized = update(petEvent, {
      interactionId: orbResize.interactionId,
      sequence: 1,
      dx: 40,
      dy: 40,
    });
    assert.deepEqual(orbResized.layout.orbAnchor, { x: 0, y: 0 });
    assert.equal(orbResized.layout.orbDiameter, 112);
    assert.deepEqual(orbResized.bounds, { x: -8, y: -8, width: 128, height: 128 });

    assert.equal(begin(petEvent, { kind: 'resize-card', edge: 'center' }).error.code, 'PET_WINDOW_INTERACTION_INVALID');
    assert.equal(update(petEvent, { interactionId: 'stale', sequence: 3, dx: 0, dy: 0 }).error.code, 'PET_WINDOW_INTERACTION_STALE');
  });

  test('allows only the pet renderer to request an allowlisted main-workspace target', async () => {
    const harness = createHarness();
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const mainWindow = lifecycle.getMainWindow();
    const petWindow = lifecycle.getPetWindow();
    const navigate = harness.ipcMain.handlers.get(CHANNELS.navigateMainWindow);
    const rendererReady = harness.ipcMain.handlers.get(CHANNELS.mainRendererReady);

    assert.deepEqual(rendererReady({ sender: mainWindow.webContents }), { ok: true, delivered: 0 });

    const forged = navigate({ sender: mainWindow.webContents }, 'workspace.waveform.ycy');
    assert.equal(forged.ok, false);
    assert.equal(forged.error.code, 'MAIN_NAVIGATION_CALLER_REJECTED');
    assert.deepEqual(mainWindow.webContents.sent, []);

    const unknown = navigate({ sender: petWindow.webContents }, 'https://example.com/steal');
    assert.equal(unknown.ok, false);
    assert.equal(unknown.error.code, 'MAIN_NAVIGATION_TARGET_REJECTED');
    assert.deepEqual(mainWindow.webContents.sent, []);

    const accepted = navigate({ sender: petWindow.webContents }, 'workspace.waveform.dglab');
    assert.deepEqual(accepted, {
      ok: true,
      target: { view: 'workspace', section: 'waveform', source: 'dglab' },
    });
    assert.deepEqual(mainWindow.webContents.sent, [[
      CHANNELS.mainNavigation,
      { view: 'workspace', section: 'waveform', source: 'dglab' },
    ]]);
    assert.equal(mainWindow.isVisible(), true);
  });

  test('restores clamped pet bounds on a negative-coordinate display and clears a destroyed gesture', async () => {
    const leftDisplay = { workArea: { x: -1280, y: 0, width: 1280, height: 800 } };
    const primaryDisplay = { workArea: { x: 0, y: 0, width: 1440, height: 900 } };
    const screen = {
      getPrimaryDisplay: () => primaryDisplay,
      getDisplayMatching(bounds) {
        return bounds.x < 0 ? leftDisplay : primaryDisplay;
      },
      getDisplayNearestPoint(point) {
        return point.x < 0 ? leftDisplay : primaryDisplay;
      },
    };
    const harness = createHarness({
      screen,
      storedPetLayout: {
        mode: 'compact',
        orbAnchor: { x: -2000, y: -500 },
        orbDiameter: 128,
        cardSize: { width: 900, height: 1000 },
      },
    });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const petWindow = lifecycle.getPetWindow();
    assert.deepEqual(petWindow.getBounds(), { x: -1288, y: -8, width: 144, height: 144 });

    const begin = harness.ipcMain.handlers.get(CHANNELS.petWindowBeginInteraction);
    const update = harness.ipcMain.handlers.get(CHANNELS.petWindowUpdateInteraction);
    const petEvent = { sender: petWindow.webContents };
    const interaction = begin(petEvent, { kind: 'move' });
    petWindow.destroy();
    const stale = update(petEvent, {
      interactionId: interaction.interactionId,
      sequence: 1,
      dx: 20,
      dy: 20,
    });
    assert.equal(stale.error.code, 'PET_WINDOW_CALLER_REJECTED');
  });

  test('does not schedule pet layout persistence while a cancellable gesture is active', async () => {
    let scheduled = 0;
    let cleared = 0;
    const harness = createHarness({
      petWindowStateSetTimeoutFn(callback) {
        scheduled += 1;
        return { callback };
      },
      petWindowStateClearTimeoutFn() {
        cleared += 1;
      },
    });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const petWindow = lifecycle.getPetWindow();
    const begin = harness.ipcMain.handlers.get(CHANNELS.petWindowBeginInteraction);
    const update = harness.ipcMain.handlers.get(CHANNELS.petWindowUpdateInteraction);
    const end = harness.ipcMain.handlers.get(CHANNELS.petWindowEndInteraction);
    const petEvent = { sender: petWindow.webContents };

    const resize = begin(petEvent, { kind: 'resize-orb', edge: 'se' });
    assert.equal(resize.ok, true);
    assert.equal(update(petEvent, { interactionId: resize.interactionId, sequence: 1, dx: 24, dy: 24 }).ok, true);
    petWindow.emit('resize');
    assert.equal(scheduled, 0);

    assert.equal(end(petEvent, { interactionId: resize.interactionId, cancel: true }).ok, true);
    petWindow.emit('resize');
    assert.equal(scheduled, 1);
    assert.equal(cleared, 0);
  });

  test('keeps a healthy main renderer available when only the pet renderer fails and retries the pet independently', async () => {
    const logs = [];
    const failure = Object.assign(new Error('pet renderer unavailable'), { code: 'ERR_PET_LOAD_FAILED' });
    const harness = createHarness({ logger: { error(entry) { logs.push(JSON.parse(entry)); } } });
    harness.BrowserWindow.loadError = (window) => (
      window === harness.BrowserWindow.instances[1] ? failure : null
    );
    const lifecycle = createDesktopLifecycle(harness.dependencies);

    const result = await lifecycle.start();
    const mainWindow = harness.BrowserWindow.instances[0];
    const failedPetWindow = harness.BrowserWindow.instances[1];

    assert.deepEqual(result, {
      singleInstance: true,
      backendStarted: true,
      rendererLoaded: true,
      petLoaded: false,
      url: DEVELOPMENT_URL,
    });
    assert.deepEqual(mainWindow.loadedUrls, [DEVELOPMENT_URL]);
    assert.equal(mainWindow.isVisible(), true);
    assert.equal(failedPetWindow.isDestroyed(), true);
    assert.equal(lifecycle.getPetWindow(), null);
    assert.equal(logs[0].event, 'electron.pet_window_load_failed');
    assert.equal(logs[0].error.code, 'ERR_PET_LOAD_FAILED');

    const retried = await harness.ipcMain.handlers.get(CHANNELS.showPetWindow)();
    const recoveredPetWindow = harness.BrowserWindow.instances[2];
    assert.deepEqual(retried, { ok: true });
    assert.deepEqual(recoveredPetWindow.loadedUrls, [`${DEVELOPMENT_URL}/?surface=pet&host=native`]);
    assert.equal(recoveredPetWindow.isVisible(), true);
    assert.equal(recoveredPetWindow.focusCalls, 1);
    assert.equal(lifecycle.getMainWindow(), mainWindow);
  });

  test('recreates one missing pet through IPC, activation, or a second-instance event', async () => {
    const harness = createHarness();
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const mainWindow = lifecycle.getMainWindow();

    lifecycle.getPetWindow().destroy();
    assert.equal(lifecycle.getPetWindow(), null);
    assert.deepEqual(await harness.ipcMain.handlers.get(CHANNELS.showPetWindow)(), { ok: true });
    assert.equal(harness.BrowserWindow.instances.length, 3);

    lifecycle.getPetWindow().destroy();
    harness.app.emit('activate');
    harness.app.emit('second-instance');
    await immediate();
    assert.equal(harness.BrowserWindow.instances.length, 4);
    assert.equal(lifecycle.getPetWindow().isVisible(), true);
    assert.ok(mainWindow.focusCalls >= 2);
  });

  test('loads the backend URL in production and a local error page after backend startup failure', async (t) => {
    await t.test('production URL', async () => {
      const harness = createHarness({ isDevelopment: false });
      const lifecycle = createDesktopLifecycle(harness.dependencies);
      const result = await lifecycle.start();
      assert.equal(result.url, 'http://127.0.0.1:5280');
      assert.deepEqual(harness.BrowserWindow.instances[0].loadedUrls, ['http://127.0.0.1:5280']);
      assert.deepEqual(harness.BrowserWindow.instances[1].loadedUrls, ['http://127.0.0.1:5280/?surface=pet&host=native']);
    });

    await t.test('backend error page', async () => {
      const logs = [];
      let exitCallback;
      let exitDelayMs;
      const failure = Object.assign(new Error('address already in use'), { code: 'EADDRINUSE' });
      const harness = createHarness({
        startBackend: async () => { throw failure; },
        logger: { error(entry) { logs.push(JSON.parse(entry)); } },
        setTimeoutFn(callback, delayMs) {
          exitCallback = callback;
          exitDelayMs = delayMs;
          return { id: 'startup-failure-exit' };
        },
        clearTimeoutFn() {},
      });
      const lifecycle = createDesktopLifecycle(harness.dependencies);
      const result = await lifecycle.start();
      const url = harness.BrowserWindow.instances[0].loadedUrls[0];
      const html = decodeURIComponent(url.split(',')[1]);

      assert.equal(result.backendStarted, false);
      assert.match(url, /^data:text\/html;charset=utf-8,/);
      assert.match(html, /5280/);
      assert.match(html, /EADDRINUSE/);
      assert.equal(logs[0].event, 'electron.backend_start_failed');
      assert.equal(logs[0].error.code, 'EADDRINUSE');
      assert.equal(result.exitScheduled, true);
      assert.equal(result.exitDelayMs, STARTUP_FAILURE_EXIT_MS);
      assert.equal(exitDelayMs, STARTUP_FAILURE_EXIT_MS);
      assert.equal(harness.app.quitCalls, 0);

      const firstWindow = harness.BrowserWindow.instances[0];
      exitCallback();
      assert.equal(harness.app.quitCalls, 1);
      firstWindow.emit('closed');
      harness.app.emit('activate');
      await immediate();
      assert.equal(harness.BrowserWindow.instances.length, 1);
    });
  });

  test('keeps backend lifecycle ownership when the renderer page fails to load', async () => {
    const logs = [];
    const harness = createHarness({ logger: { error(entry) { logs.push(JSON.parse(entry)); } } });
    harness.BrowserWindow.loadError = Object.assign(new Error('renderer unavailable'), { code: 'ERR_CONNECTION_REFUSED' });
    const lifecycle = createDesktopLifecycle(harness.dependencies);

    const result = await lifecycle.start();
    const urls = harness.BrowserWindow.instances[0].loadedUrls;

    assert.equal(result.backendStarted, true);
    assert.equal(result.rendererLoaded, false);
    assert.equal(lifecycle.getBackend(), harness.backend);
    assert.equal(logs[0].event, 'electron.window_load_failed');
    assert.match(urls[1], /^data:text\/html;charset=utf-8,/);
    assert.match(decodeURIComponent(urls[1].split(',')[1]), /小念界面加载失败/);
  });

  test('allows explicit local audio and screen capture while denying other permissions and devices', async () => {
    const harness = createHarness();
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();
    const security = harness.session.defaultSession;
    const contents = harness.BrowserWindow.instances[0].webContents;

    assert.equal(security.permissionCheckHandler(contents, 'geolocation', DEVELOPMENT_URL, { isMainFrame: true }), false);
    assert.equal(security.permissionCheckHandler(contents, 'media', DEVELOPMENT_URL, { isMainFrame: true, mediaType: 'audio' }), true);
    assert.equal(security.permissionCheckHandler(contents, 'media', DEVELOPMENT_URL, { isMainFrame: true, mediaType: 'video' }), false);
    assert.equal(security.permissionCheckHandler(contents, 'media', 'https://example.com', { isMainFrame: true, mediaType: 'audio' }), false);
    assert.equal(security.devicePermissionHandler({ deviceType: 'usb' }), false);
    let permissionAllowed = false;
    security.permissionRequestHandler(contents, 'media', (allowed) => { permissionAllowed = allowed; }, {
      isMainFrame: true,
      requestingUrl: DEVELOPMENT_URL,
      mediaTypes: ['audio'],
    });
    assert.equal(permissionAllowed, true);
    security.permissionRequestHandler(contents, 'media', (allowed) => { permissionAllowed = allowed; }, {
      isMainFrame: true,
      requestingUrl: DEVELOPMENT_URL,
      mediaTypes: ['video'],
    });
    assert.equal(permissionAllowed, false);
    security.permissionRequestHandler(contents, 'display-capture', (allowed) => { permissionAllowed = allowed; }, {
      isMainFrame: true,
      requestingUrl: DEVELOPMENT_URL,
    });
    assert.equal(permissionAllowed, true);
    assert.deepEqual(security.displayMediaRequestOptions, { useSystemPicker: true });

    const displayResult = await new Promise((resolve) => security.displayMediaRequestHandler({
      securityOrigin: DEVELOPMENT_URL,
      videoRequested: true,
      audioRequested: false,
      userGesture: true,
    }, resolve));
    assert.equal(displayResult.video.id, 'screen:0:0');
    assert.deepEqual(harness.calls.desktopSources, [{ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }]);
    const rejectedDisplay = await new Promise((resolve) => security.displayMediaRequestHandler({
      securityOrigin: DEVELOPMENT_URL,
      videoRequested: true,
      audioRequested: false,
      userGesture: false,
    }, resolve));
    assert.deepEqual(rejectedDisplay, {});
    assert.deepEqual(contents.windowOpenHandler({ url: 'https://example.com' }), { action: 'deny' });

    const external = quitEvent();
    contents.emit('will-navigate', external, 'https://example.com/');
    assert.equal(external.prevented, true);
    const sameOrigin = quitEvent();
    contents.emit('will-navigate', sameOrigin, 'http://127.0.0.1:5174/settings');
    assert.equal(sameOrigin.prevented, false);
    const redirect = quitEvent();
    contents.emit('will-redirect', redirect, 'http://localhost:5174/');
    assert.equal(redirect.prevented, true);
    const webview = quitEvent();
    contents.emit('will-attach-webview', webview, {}, {});
    assert.equal(webview.prevented, true);

    assert.deepEqual(contents.windowOpenHandler({ url: DEVELOPMENT_URL }), { action: 'deny' });
    assert.equal(harness.BrowserWindow.instances[0].options.webPreferences.contextIsolation, true);
    assert.equal(harness.BrowserWindow.instances[0].options.webPreferences.nodeIntegration, false);
    assert.equal(harness.BrowserWindow.instances[0].options.webPreferences.sandbox, true);
    assert.equal(harness.BrowserWindow.instances[0].options.webPreferences.webviewTag, false);
  });

  test('waits for one bounded backend close across repeated before-quit events', async () => {
    let closeCalls = 0;
    let resolveClose;
    const backend = {
      url: 'http://127.0.0.1:5280',
      close(reason, timeoutMs) {
        closeCalls += 1;
        assert.equal(reason, 'electron-before-quit');
        assert.equal(timeoutMs, 50);
        return new Promise((resolve) => { resolveClose = resolve; });
      },
    };
    const harness = createHarness({ backend });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();

    const first = quitEvent();
    const second = quitEvent();
    harness.app.emit('before-quit', first);
    harness.app.emit('before-quit', second);
    assert.equal(first.prevented, true);
    assert.equal(second.prevented, true);
    assert.equal(closeCalls, 1);
    assert.equal(harness.app.quitCalls, 0);

    resolveClose({ ok: true });
    await immediate();
    assert.equal(closeCalls, 1);
    assert.equal(harness.app.quitCalls, 1);
  });

  test('closes a backend that finishes starting after quit was requested', async () => {
    let resolveBackendStart;
    let closeCalls = 0;
    const backend = {
      url: 'http://127.0.0.1:5280',
      async close() {
        closeCalls += 1;
        return { ok: true };
      },
    };
    const harness = createHarness({
      startBackend: () => new Promise((resolve) => { resolveBackendStart = resolve; }),
    });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    const startup = lifecycle.start();
    await immediate();
    assert.equal(harness.BrowserWindow.instances[0].showCalls, 0);

    const event = quitEvent();
    harness.app.emit('before-quit', event);
    assert.equal(event.prevented, true);
    assert.equal(harness.app.quitCalls, 0);

    resolveBackendStart(backend);
    const startupResult = await startup;
    await immediate();

    assert.equal(startupResult.startupAborted, true);
    assert.equal(closeCalls, 1);
    assert.equal(harness.app.quitCalls, 1);
    assert.equal(harness.BrowserWindow.instances[0].loadedUrls.length, 0);
  });

  test('records a structured backend close failure and retries on the next quit request', async () => {
    const logs = [];
    let emergencyStopCalls = 0;
    let closeCalls = 0;
    const backend = {
      url: 'http://127.0.0.1:5280',
      close: async () => {
        closeCalls += 1;
        return closeCalls === 1
          ? { ok: false, shutdown: { status: 'timeout' } }
          : { ok: true };
      },
      emergencyStop() { emergencyStopCalls += 1; },
    };
    const harness = createHarness({ backend, logger: { error(entry) { logs.push(JSON.parse(entry)); } } });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();

    harness.app.emit('before-quit', quitEvent());
    await immediate();

    assert.equal(logs.length, 1);
    assert.equal(logs[0].event, 'electron.backend_close_failed');
    assert.equal(logs[0].outcome.value.ok, false);
    assert.equal(emergencyStopCalls, 0);
    assert.equal(harness.app.quitCalls, 0);

    harness.app.emit('before-quit', quitEvent());
    await immediate();
    assert.equal(closeCalls, 2);
    assert.equal(harness.app.quitCalls, 1);
  });

  test('a delayed backend close blocks process exit until safe shutdown eventually settles', async () => {
    const logs = [];
    let resolveClose;
    const backend = {
      url: 'http://127.0.0.1:5280',
      close: () => new Promise((resolve) => { resolveClose = resolve; }),
    };
    const harness = createHarness({
      backend,
      backendCloseWaitMs: 10,
      logger: { error(entry) { logs.push(JSON.parse(entry)); } },
    });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();

    harness.app.emit('before-quit', quitEvent());
    await new Promise((resolve) => setTimeout(resolve, 40));

    assert.equal(harness.app.quitCalls, 0);
    assert.equal(logs[0].event, 'electron.backend_close_delayed');
    assert.equal(logs[0].outcome.status, 'timeout');
    resolveClose({ ok: true });
    await immediate();
    assert.equal(harness.app.quitCalls, 1);
  });

  test('an older delayed close cannot override a newer explicit failure and allow exit', async () => {
    let closeCalls = 0;
    let resolveFirstClose;
    const backend = {
      url: 'http://127.0.0.1:5280',
      close: () => {
        closeCalls += 1;
        if (closeCalls === 1) return new Promise((resolve) => { resolveFirstClose = resolve; });
        if (closeCalls === 2) return Promise.resolve({ ok: false, shutdown: { status: 'rejected' } });
        return Promise.resolve({ ok: true });
      },
    };
    const harness = createHarness({ backend, backendCloseWaitMs: 10, logger: { error() {} } });
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();

    harness.app.emit('before-quit', quitEvent());
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(closeCalls, 1);
    assert.equal(harness.app.quitCalls, 0);

    harness.app.emit('before-quit', quitEvent());
    await immediate();
    assert.equal(closeCalls, 2);
    assert.equal(harness.app.quitCalls, 0);

    resolveFirstClose({ ok: true });
    await immediate();
    assert.equal(harness.app.quitCalls, 0, 'superseded success must not override the current failure');

    harness.app.emit('before-quit', quitEvent());
    await immediate();
    assert.equal(closeCalls, 3);
    assert.equal(harness.app.quitCalls, 1);
  });

  test('malformed fulfilled backend close values never allow immediate exit', async (t) => {
    for (const [name, response] of [
      ['null', null],
      ['empty-object', {}],
      ['success-false', { success: false }],
    ]) {
      await t.test(name, async () => {
        const logs = [];
        const harness = createHarness({
          backend: { url: 'http://127.0.0.1:5280', close: async () => response },
          logger: { error(entry) { logs.push(JSON.parse(entry)); } },
        });
        const lifecycle = createDesktopLifecycle(harness.dependencies);
        await lifecycle.start();
        harness.app.emit('before-quit', quitEvent());
        await immediate();
        assert.equal(harness.app.quitCalls, 0);
        assert.equal(logs.at(-1).event, 'electron.backend_close_failed');
      });
    }
  });

  test('malformed late backend close values never allow exit after the outer timeout', async (t) => {
    for (const [name, response] of [
      ['null', null],
      ['empty-object', {}],
      ['success-false', { success: false }],
    ]) {
      await t.test(name, async () => {
        let resolveClose;
        const harness = createHarness({
          backend: {
            url: 'http://127.0.0.1:5280',
            close: () => new Promise((resolve) => { resolveClose = resolve; }),
          },
          backendCloseWaitMs: 10,
          logger: { error() {} },
        });
        const lifecycle = createDesktopLifecycle(harness.dependencies);
        await lifecycle.start();
        harness.app.emit('before-quit', quitEvent());
        await new Promise((resolve) => setTimeout(resolve, 40));
        resolveClose(response);
        await immediate();
        assert.equal(harness.app.quitCalls, 0);
      });
    }
  });

  test('request-quit IPC only asks Electron to quit', async () => {
    const harness = createHarness();
    const lifecycle = createDesktopLifecycle(harness.dependencies);
    await lifecycle.start();

    assert.equal(await harness.ipcMain.handlers.get(CHANNELS.getVersion)(), '0.1.0-test');
    const result = await harness.ipcMain.handlers.get(CHANNELS.requestQuit)();
    assert.deepEqual(result, { ok: true });
    assert.equal(harness.app.quitCalls, 1);
  });
});
