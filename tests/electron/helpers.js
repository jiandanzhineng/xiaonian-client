'use strict';

const { EventEmitter } = require('events');

class MockApp extends EventEmitter {
  constructor({ lock = true, isPackaged = false, protocolRegistrationResult = true, protocolRegistrationError = null } = {}) {
    super();
    this.lock = lock;
    this.quitCalls = 0;
    this.exitCalls = [];
    this.isPackaged = isPackaged;
    this.protocolRegistrationResult = protocolRegistrationResult;
    this.protocolRegistrationError = protocolRegistrationError;
    this.protocolRegistrationCalls = [];
  }

  requestSingleInstanceLock() { return this.lock; }

  whenReady() { return Promise.resolve(); }

  getPath(name) {
    if (name !== 'userData') throw new Error(`Unexpected app path: ${name}`);
    return 'C:\\Users\\test\\AppData\\Roaming\\XiaoNian';
  }

  getVersion() { return '0.1.0-test'; }

  setAsDefaultProtocolClient(...args) {
    this.protocolRegistrationCalls.push(args);
    if (this.protocolRegistrationError) throw this.protocolRegistrationError;
    return this.protocolRegistrationResult;
  }

  quit() { this.quitCalls += 1; }

  exit(code) { this.exitCalls.push(code); }
}

class MockWebContents extends EventEmitter {
  constructor() {
    super();
    this.currentUrl = '';
    this.sent = [];
  }

  setWindowOpenHandler(handler) { this.windowOpenHandler = handler; }

  getURL() { return this.currentUrl; }

  send(...args) { this.sent.push(args); }
}

function createBrowserWindowMock() {
  const instances = [];
  class MockBrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.webContents = new MockWebContents();
      this.loadedUrls = [];
      this.showCalls = 0;
      this.hideCalls = 0;
      this.focusCalls = 0;
      this.restoreCalls = 0;
      this.alwaysOnTopCalls = [];
      this.visibleOnAllWorkspacesCalls = [];
      this.windowButtonVisibilityCalls = [];
      this.setBoundsCalls = [];
      this.minimized = false;
      this.visible = false;
      this.destroyed = false;
      this.bounds = {
        x: Number.isFinite(options.x) ? options.x : 0,
        y: Number.isFinite(options.y) ? options.y : 0,
        width: options.width,
        height: options.height,
      };
      instances.push(this);
    }

    async loadURL(url) {
      this.loadedUrls.push(url);
      this.webContents.currentUrl = url;
      const loadError = typeof MockBrowserWindow.loadError === 'function'
        ? MockBrowserWindow.loadError(this, url)
        : MockBrowserWindow.loadError;
      if (loadError && this.loadedUrls.length === 1) throw loadError;
    }

    show() { this.showCalls += 1; this.visible = true; }

    hide() { this.hideCalls += 1; this.visible = false; }

    focus() { this.focusCalls += 1; }

    restore() { this.restoreCalls += 1; this.minimized = false; }

    isMinimized() { return this.minimized; }

    isDestroyed() { return this.destroyed; }

    isVisible() { return this.visible; }

    setAlwaysOnTop(...args) { this.alwaysOnTopCalls.push(args); }

    setVisibleOnAllWorkspaces(...args) { this.visibleOnAllWorkspacesCalls.push(args); }

    setWindowButtonVisibility(...args) { this.windowButtonVisibilityCalls.push(args); }

    getBounds() { return { ...this.bounds }; }

    setBounds(bounds, animate) {
      this.bounds = { ...bounds };
      this.setBoundsCalls.push([{ ...bounds }, animate]);
    }

    destroy() {
      if (this.destroyed) return;
      this.destroyed = true;
      this.visible = false;
      this.emit('closed');
    }
  }
  MockBrowserWindow.instances = instances;
  MockBrowserWindow.getFocusedWindow = () => instances.at(-1) || null;
  return MockBrowserWindow;
}

function createSessionMock() {
  return {
    defaultSession: {
      setPermissionCheckHandler(handler) { this.permissionCheckHandler = handler; },
      setPermissionRequestHandler(handler) { this.permissionRequestHandler = handler; },
      setDevicePermissionHandler(handler) { this.devicePermissionHandler = handler; },
      setDisplayMediaRequestHandler(handler, options) {
        this.displayMediaRequestHandler = handler;
        this.displayMediaRequestOptions = options;
      },
    },
  };
}

function createIpcMainMock() {
  const handlers = new Map();
  return {
    handlers,
    handle(channel, handler) { handlers.set(channel, handler); },
    removeHandler(channel) { handlers.delete(channel); },
  };
}

function createHarness(overrides = {}) {
  const app = overrides.app || new MockApp();
  const BrowserWindow = overrides.BrowserWindow || createBrowserWindowMock();
  const session = overrides.session || createSessionMock();
  const ipcMain = overrides.ipcMain || createIpcMainMock();
  const backend = overrides.backend || { url: 'http://127.0.0.1:5280', close: async () => ({ ok: true }) };
  const calls = {
    backendOptions: [],
    desktopSources: [],
    externalUrls: [],
    installs: [],
    dialog: [],
    petBoundsReads: 0,
    petBoundsWrites: [],
  };
  const desktopCapturer = overrides.desktopCapturer || {
    async getSources(options) {
      calls.desktopSources.push(options);
      return [{ id: 'screen:0:0', name: 'Primary screen' }];
    },
  };
  return {
    app,
    BrowserWindow,
    session,
    ipcMain,
    backend,
    calls,
    dependencies: {
      app,
      BrowserWindow,
      screen: overrides.screen || {
        getPrimaryDisplay() {
          return { workArea: { x: 0, y: 0, width: 1440, height: 900 } };
        },
        getDisplayMatching() {
          return this.getPrimaryDisplay();
        },
        getDisplayNearestPoint() {
          return this.getPrimaryDisplay();
        },
      },
      desktopCapturer,
      session,
      ipcMain,
      shell: overrides.shell || {
        async openExternal(url) {
          calls.externalUrls.push(url);
        },
      },
      dialog: overrides.dialog || {
        async showOpenDialog(...args) {
          calls.dialog.push(args);
          return { canceled: true, filePaths: [] };
        },
      },
      startBackend: overrides.startBackend || (async (options) => {
        calls.backendOptions.push(options);
        return backend;
      }),
      installPlugin: overrides.installPlugin || ((options) => {
        calls.installs.push(options);
        return { ok: true, serverTarget: 'server', uiTarget: 'ui' };
      }),
      packagedSourceDir: overrides.packagedSourceDir || (() => 'C:\\XiaoNian\\resources\\integrations\\sillytavern'),
      preloadPath: 'C:\\XiaoNian\\electron\\preload.js',
      isDevelopment: overrides.isDevelopment ?? true,
      logger: overrides.logger || { error() {} },
      platform: overrides.platform || 'win32',
      backendCloseTimeoutMs: overrides.backendCloseTimeoutMs || 50,
      backendCloseWaitMs: overrides.backendCloseWaitMs || 100,
      startupFailureExitMs: overrides.startupFailureExitMs,
      setTimeoutFn: overrides.setTimeoutFn,
      clearTimeoutFn: overrides.clearTimeoutFn,
      petWindowBoundsStore: overrides.petWindowBoundsStore || {
        read() {
          calls.petBoundsReads += 1;
          const stored = overrides.storedPetLayout || overrides.storedPetBounds;
          return stored ? structuredClone(stored) : null;
        },
        write(layout) {
          calls.petBoundsWrites.push(structuredClone(layout));
          return structuredClone(layout);
        },
      },
      petWindowStateSetTimeoutFn: overrides.petWindowStateSetTimeoutFn,
      petWindowStateClearTimeoutFn: overrides.petWindowStateClearTimeoutFn,
      argv: overrides.argv,
    },
  };
}

function immediate() {
  return new Promise((resolve) => setImmediate(resolve));
}

module.exports = {
  MockApp,
  createBrowserWindowMock,
  createHarness,
  createIpcMainMock,
  createSessionMock,
  immediate,
};
