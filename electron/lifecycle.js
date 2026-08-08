'use strict';

const path = require('path');
const {
  PET_WINDOW_LIMITS,
  applyPetWindowInteraction,
  clampPetWindowBounds,
  createPetWindowBoundsStore,
  defaultPetWindowBounds,
  normalizeBounds,
  validateInteractionInput,
  workAreaForBounds,
} = require('./petWindowBounds');

const CHANNELS = Object.freeze({
  getVersion: 'xiaonian:get-version',
  installSillyTavernPlugin: 'xiaonian:install-sillytavern-plugin',
  openSillyTavern: 'xiaonian:open-sillytavern',
  showMainWindow: 'xiaonian:show-main-window',
  showPetWindow: 'xiaonian:show-pet-window',
  petWindowBeginInteraction: 'xiaonian:pet-window-begin-interaction',
  petWindowUpdateInteraction: 'xiaonian:pet-window-update-interaction',
  petWindowEndInteraction: 'xiaonian:pet-window-end-interaction',
  requestQuit: 'xiaonian:request-quit',
});

const DEVELOPMENT_URL = 'http://127.0.0.1:5174';
const SILLY_TAVERN_URL = 'http://127.0.0.1:8001';
const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = 5280;
const STARTUP_FAILURE_EXIT_MS = 5000;

function toPlainValue(value, seen = new WeakSet()) {
  if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) return value;
  if (value === undefined) return undefined;
  if (typeof value === 'bigint') return String(value);
  if (typeof value !== 'object') return String(value);
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => toPlainValue(item, seen));
  if (value instanceof Error) {
    return {
      code: String(value.code || 'UNKNOWN_ERROR'),
      message: String(value.message || value),
    };
  }
  const plain = {};
  for (const [key, item] of Object.entries(value)) {
    const normalized = toPlainValue(item, seen);
    if (normalized !== undefined) plain[key] = normalized;
  }
  return plain;
}

function errorDetails(error, fallbackCode) {
  return {
    code: String(error?.code || fallbackCode),
    message: String(error?.message || error || fallbackCode),
  };
}

function logFailure(logger, event, details) {
  const entry = { level: 'error', event, ...toPlainValue(details) };
  logger?.error?.(JSON.stringify(entry));
  return entry;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function localErrorPage(error, {
  title = '小念本地服务启动失败',
  guidance = '请确认 5280 端口没有被其他程序占用，然后重新启动小念。',
} = {}) {
  const details = errorDetails(error, 'BACKEND_START_FAILED');
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: Canvas; color: CanvasText; }
    main { width: min(560px, calc(100vw - 48px)); }
    h1 { margin: 0 0 12px; font-size: 24px; letter-spacing: 0; }
    p { margin: 8px 0; line-height: 1.6; }
    code { display: block; margin-top: 20px; padding: 12px; border: 1px solid color-mix(in srgb, CanvasText 20%, transparent); border-radius: 6px; overflow-wrap: anywhere; }
  </style>
</head>
<body>
  <main role="alert">
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(guidance)}</p>
    <code>${escapeHtml(details.code)}: ${escapeHtml(details.message)}</code>
  </main>
</body>
</html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function backendErrorPage(error) {
  return localErrorPage(error);
}

function rendererErrorPage(error) {
  return localErrorPage(error, {
    title: '小念界面加载失败',
    guidance: '本地服务已经启动，但界面没有正确加载。请重新启动小念。',
  });
}

function originOf(url) {
  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.origin : '';
  } catch (_) {
    return '';
  }
}

function isTrustedNavigation(url, trustedOrigin) {
  return Boolean(trustedOrigin) && originOf(url) === trustedOrigin;
}

function permissionOrigin(webContents, details = {}, requestingOrigin = '') {
  for (const candidate of [requestingOrigin, details.securityOrigin, details.requestingUrl, webContents?.getURL?.()]) {
    const origin = originOf(candidate);
    if (origin) return origin;
  }
  return '';
}

function isTrustedPermissionOrigin(webContents, details, requestingOrigin, getTrustedOrigin) {
  const trustedOrigin = originOf(getTrustedOrigin?.());
  if (!trustedOrigin || permissionOrigin(webContents, details, requestingOrigin) !== trustedOrigin) return false;
  if (details?.isMainFrame === false) return false;
  const embeddingOrigin = details?.embeddingOrigin ? originOf(details.embeddingOrigin) : '';
  return !embeddingOrigin || embeddingOrigin === trustedOrigin;
}

function configureSessionSecurity(electronSession, { getTrustedOrigin = () => '', desktopCapturer } = {}) {
  electronSession.setPermissionCheckHandler?.((webContents, permission, requestingOrigin, details = {}) => (
    permission === 'media'
    && details.mediaType === 'audio'
    && isTrustedPermissionOrigin(webContents, details, requestingOrigin, getTrustedOrigin)
  ));
  electronSession.setPermissionRequestHandler?.((webContents, permission, callback, details = {}) => {
    const trusted = isTrustedPermissionOrigin(webContents, details, '', getTrustedOrigin);
    const mediaTypes = Array.isArray(details.mediaTypes) ? details.mediaTypes : [];
    const audioOnly = mediaTypes.length > 0 && mediaTypes.every((type) => type === 'audio');
    callback(trusted && (permission === 'display-capture' || (permission === 'media' && audioOnly)));
  });
  electronSession.setDevicePermissionHandler?.(() => false);
  electronSession.setDisplayMediaRequestHandler?.((request, callback) => {
    const trustedOrigin = originOf(getTrustedOrigin?.());
    const allowed = Boolean(
      trustedOrigin
      && originOf(request?.securityOrigin) === trustedOrigin
      && request?.videoRequested === true
      && request?.audioRequested !== true
      && request?.userGesture === true
      && typeof desktopCapturer?.getSources === 'function'
    );
    if (!allowed) return callback({});
    void Promise.resolve(desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } }))
      .then((sources) => callback(sources?.[0] ? { video: sources[0] } : {}))
      .catch(() => callback({}));
  }, { useSystemPicker: true });
}

function configureWebContentsSecurity(webContents, getTrustedOrigin) {
  webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const rejectExternal = (event, url) => {
    if (!isTrustedNavigation(url, getTrustedOrigin())) event.preventDefault();
  };
  webContents.on('will-navigate', rejectExternal);
  webContents.on('will-redirect', rejectExternal);
  webContents.on('will-attach-webview', (event) => event.preventDefault());
}

function boundedOutcome(operation, timeoutMs) {
  let timer;
  const settled = Promise.resolve(operation).then(
    (value) => ({ status: 'fulfilled', value }),
    (error) => ({ status: 'rejected', error: errorDetails(error, 'BACKEND_CLOSE_FAILED') }),
  );
  return Promise.race([
    settled,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve({ status: 'timeout' }), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

function registerIpcHandlers({
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  shell,
  installPlugin,
  packagedSourceDir,
  getMainWindow,
  focusMainWindow,
  focusPetWindow,
  beginPetWindowInteraction,
  updatePetWindowInteraction,
  endPetWindowInteraction,
}) {
  for (const channel of Object.values(CHANNELS)) ipcMain.removeHandler?.(channel);

  ipcMain.handle(CHANNELS.getVersion, () => String(app.getVersion()));
  ipcMain.handle(CHANNELS.showMainWindow, () => ({ ok: focusMainWindow() }));
  ipcMain.handle(CHANNELS.showPetWindow, async () => ({ ok: await focusPetWindow() }));
  ipcMain.handle(CHANNELS.petWindowBeginInteraction, beginPetWindowInteraction);
  ipcMain.handle(CHANNELS.petWindowUpdateInteraction, updatePetWindowInteraction);
  ipcMain.handle(CHANNELS.petWindowEndInteraction, endPetWindowInteraction);
  ipcMain.handle(CHANNELS.requestQuit, () => {
    app.quit();
    return { ok: true };
  });
  ipcMain.handle(CHANNELS.openSillyTavern, async () => {
    try {
      await shell.openExternal(SILLY_TAVERN_URL);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: errorDetails(error, 'OPEN_SILLYTAVERN_FAILED'),
      };
    }
  });
  ipcMain.handle(CHANNELS.installSillyTavernPlugin, async () => {
    try {
      const owner = BrowserWindow.getFocusedWindow?.() || getMainWindow();
      const options = {
        title: '选择 SillyTavern 安装目录',
        buttonLabel: '安装插件',
        properties: ['openDirectory'],
      };
      const selection = owner
        ? await dialog.showOpenDialog(owner, options)
        : await dialog.showOpenDialog(options);
      const selectedPath = selection?.filePaths?.[0];
      if (selection?.canceled || typeof selectedPath !== 'string' || !selectedPath) {
        return { ok: false, canceled: true };
      }
      const installed = await Promise.resolve(installPlugin({
        sillyTavernDir: selectedPath,
        sourceDir: packagedSourceDir(),
      }));
      return toPlainValue({ ...installed, ok: installed?.ok !== false, canceled: false });
    } catch (error) {
      return {
        ok: false,
        canceled: false,
        error: errorDetails(error, 'PLUGIN_INSTALL_FAILED'),
      };
    }
  });
}

function createDesktopLifecycle({
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  ipcMain,
  screen,
  session,
  shell,
  startBackend,
  installPlugin,
  packagedSourceDir,
  preloadPath,
  isDevelopment = !app.isPackaged,
  logger = console,
  platform = process.platform,
  backendCloseTimeoutMs = 8000,
  backendCloseWaitMs = 9000,
  startupFailureExitMs = STARTUP_FAILURE_EXIT_MS,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
  petWindowBoundsStore,
  petWindowStateSetTimeoutFn = setTimeout,
  petWindowStateClearTimeoutFn = clearTimeout,
} = {}) {
  if (!app || !BrowserWindow || !desktopCapturer || !dialog || !ipcMain || !screen || !session || !shell || !startBackend || !installPlugin || !packagedSourceDir || !preloadPath) {
    throw new TypeError('Electron lifecycle dependencies are incomplete');
  }

  const boundsStore = petWindowBoundsStore || createPetWindowBoundsStore({
    filePath: path.join(app.getPath('userData'), 'window-state.json'),
  });
  const state = {
    backend: null,
    backendStartPromise: null,
    mainWindow: null,
    petWindow: null,
    petWindowLoadPromise: null,
    trustedOrigin: '',
    currentTarget: '',
    startPromise: null,
    shutdownPromise: null,
    shutdownAttempt: 0,
    shutdownContinuationScheduled: false,
    allowQuit: false,
    quitRequested: false,
    startupFailureTimer: null,
    petWindowInteraction: null,
    petWindowInteractionSerial: 0,
    petWindowStateTimer: null,
  };

  function cancelStartupFailureExit() {
    if (state.startupFailureTimer === null) return;
    clearTimeoutFn(state.startupFailureTimer);
    state.startupFailureTimer = null;
  }

  function scheduleStartupFailureExit() {
    if (state.startupFailureTimer !== null) return;
    const delayMs = Math.max(0, Number(startupFailureExitMs) || STARTUP_FAILURE_EXIT_MS);
    state.startupFailureTimer = setTimeoutFn(() => {
      state.startupFailureTimer = null;
      state.quitRequested = true;
      state.allowQuit = true;
      app.quit();
    }, delayMs);
  }

  function focusMainWindow() {
    const window = state.mainWindow;
    if (!window || window.isDestroyed?.()) return false;
    if (window.isMinimized?.()) window.restore();
    window.show?.();
    window.focus?.();
    return true;
  }

  async function focusPetWindow() {
    return ensurePetWindow({ focus: true });
  }

  function createMainWindow() {
    const window = new BrowserWindow({
      width: 1180,
      height: 800,
      useContentSize: true,
      minWidth: 900,
      minHeight: 640,
      show: false,
      backgroundColor: '#f5f6f8',
      autoHideMenuBar: true,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webviewTag: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        navigateOnDragDrop: false,
      },
    });
    state.mainWindow = window;
    configureWebContentsSecurity(window.webContents, () => state.trustedOrigin);
    window.once('ready-to-show', () => window.show());
    window.on('close', (event) => {
      if (state.allowQuit || state.quitRequested) return;
      event.preventDefault();
      window.hide();
    });
    window.once('closed', () => {
      if (state.mainWindow === window) state.mainWindow = null;
    });
    return window;
  }

  function persistPetWindowBounds(window = state.petWindow) {
    if (!window || window.isDestroyed?.()) return false;
    const current = normalizeBounds(window.getBounds?.());
    const workArea = current ? workAreaForBounds(screen, current) : null;
    const safe = current && workArea ? clampPetWindowBounds(current, workArea) : null;
    if (!safe) return false;
    try {
      boundsStore.write(safe);
      return true;
    } catch (error) {
      logFailure(logger, 'electron.pet_window_bounds_write_failed', {
        error: errorDetails(error, 'PET_WINDOW_BOUNDS_WRITE_FAILED'),
      });
      return false;
    }
  }

  function schedulePetWindowBoundsPersistence(window) {
    if (state.petWindowStateTimer !== null) petWindowStateClearTimeoutFn(state.petWindowStateTimer);
    state.petWindowStateTimer = petWindowStateSetTimeoutFn(() => {
      state.petWindowStateTimer = null;
      persistPetWindowBounds(window);
    }, 180);
  }

  function petWindowBounds() {
    const saved = normalizeBounds(boundsStore.read?.());
    if (saved) {
      const savedArea = workAreaForBounds(screen, saved);
      const restored = savedArea ? clampPetWindowBounds(saved, savedArea) : null;
      if (restored) return restored;
    }
    return defaultPetWindowBounds(screen.getPrimaryDisplay?.()?.workArea);
  }

  function petInteractionError(code, message) {
    return { ok: false, error: { code, message } };
  }

  function petWindowForSender(event) {
    const window = state.petWindow;
    if (!window || window.isDestroyed?.() || event?.sender !== window.webContents) return null;
    return window;
  }

  function beginPetWindowInteraction(event, input) {
    const window = petWindowForSender(event);
    if (!window) return petInteractionError('PET_WINDOW_CALLER_REJECTED', 'Only the pet window can control its bounds');
    const interaction = validateInteractionInput(input);
    const bounds = normalizeBounds(window.getBounds?.());
    if (!interaction || !bounds) return petInteractionError('PET_WINDOW_INTERACTION_INVALID', 'Invalid pet window interaction');
    const interactionId = `pet-${++state.petWindowInteractionSerial}-${Date.now().toString(36)}`;
    state.petWindowInteraction = {
      interactionId,
      window,
      baseBounds: bounds,
      interaction,
      lastSequence: 0,
    };
    return { ok: true, interactionId, bounds: { ...bounds } };
  }

  function updatePetWindowInteraction(event, input) {
    const window = petWindowForSender(event);
    const active = state.petWindowInteraction;
    if (!window) return petInteractionError('PET_WINDOW_CALLER_REJECTED', 'Only the pet window can control its bounds');
    if (!active || active.window !== window || input?.interactionId !== active.interactionId) {
      return petInteractionError('PET_WINDOW_INTERACTION_STALE', 'Pet window interaction is no longer active');
    }
    if (!Number.isSafeInteger(input?.sequence) || input.sequence <= active.lastSequence) {
      return petInteractionError('PET_WINDOW_SEQUENCE_INVALID', 'Pet window interaction sequence must increase');
    }
    const dx = Number.isFinite(input?.dx) ? Math.round(input.dx) : null;
    const dy = Number.isFinite(input?.dy) ? Math.round(input.dy) : null;
    const displayProbe = active.interaction.kind === 'move' && dx !== null && dy !== null
      ? { ...active.baseBounds, x: active.baseBounds.x + dx, y: active.baseBounds.y + dy }
      : active.baseBounds;
    const workArea = workAreaForBounds(screen, displayProbe);
    const next = applyPetWindowInteraction(active.baseBounds, active.interaction, { dx, dy }, workArea);
    if (!next) return petInteractionError('PET_WINDOW_DELTA_INVALID', 'Pet window movement is outside the accepted range');
    active.lastSequence = input.sequence;
    window.setBounds?.(next, false);
    return { ok: true, bounds: { ...next }, sequence: active.lastSequence };
  }

  function endPetWindowInteraction(event, input) {
    const window = petWindowForSender(event);
    const active = state.petWindowInteraction;
    if (!window) return petInteractionError('PET_WINDOW_CALLER_REJECTED', 'Only the pet window can control its bounds');
    if (!active || active.window !== window || input?.interactionId !== active.interactionId) {
      return petInteractionError('PET_WINDOW_INTERACTION_STALE', 'Pet window interaction is no longer active');
    }
    state.petWindowInteraction = null;
    if (input?.cancel === true) {
      const workArea = workAreaForBounds(screen, active.baseBounds);
      const restored = workArea ? clampPetWindowBounds(active.baseBounds, workArea) : null;
      if (restored) window.setBounds?.(restored, false);
    } else {
      persistPetWindowBounds(window);
    }
    return { ok: true, bounds: normalizeBounds(window.getBounds?.()) };
  }

  function createPetWindow() {
    const bounds = petWindowBounds();
    const window = new BrowserWindow({
      ...bounds,
      useContentSize: true,
      show: false,
      transparent: true,
      frame: false,
      hasShadow: false,
      backgroundColor: '#00000000',
      autoHideMenuBar: true,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: true,
      movable: true,
      minWidth: PET_WINDOW_LIMITS.minWidth,
      minHeight: PET_WINDOW_LIMITS.minHeight,
      maxWidth: PET_WINDOW_LIMITS.maxWidth,
      maxHeight: PET_WINDOW_LIMITS.maxHeight,
      fullscreenable: false,
      webPreferences: {
        preload: preloadPath,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webviewTag: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
        navigateOnDragDrop: false,
      },
    });
    state.petWindow = window;
    configureWebContentsSecurity(window.webContents, () => state.trustedOrigin);
    window.setAlwaysOnTop?.(true, platform === 'darwin' ? 'screen-saver' : 'pop-up-menu');
    window.setVisibleOnAllWorkspaces?.(true, { visibleOnFullScreen: true });
    if (platform === 'darwin') window.setWindowButtonVisibility?.(false);
    window.on('move', () => schedulePetWindowBoundsPersistence(window));
    window.on('resize', () => schedulePetWindowBoundsPersistence(window));
    window.once('ready-to-show', () => window.show());
    window.once('closed', () => {
      if (state.petWindowInteraction?.window === window) state.petWindowInteraction = null;
      if (state.petWindowStateTimer !== null) {
        petWindowStateClearTimeoutFn(state.petWindowStateTimer);
        state.petWindowStateTimer = null;
      }
      if (state.petWindow === window) state.petWindow = null;
    });
    return window;
  }

  function petTarget(target) {
    const url = new URL(target);
    url.searchParams.set('surface', 'pet');
    return url.toString();
  }

  async function loadWindow(window, target, { trackMain = false } = {}) {
    if (trackMain) state.currentTarget = target;
    state.trustedOrigin = originOf(target);
    await window.loadURL(target);
    window.show?.();
  }

  async function ensurePetWindow({ focus = false } = {}) {
    if (state.quitRequested || !state.currentTarget) return false;

    let window = state.petWindow;
    if (window && !window.isDestroyed?.()) {
      if (state.petWindowLoadPromise) {
        const loaded = await state.petWindowLoadPromise;
        if (!loaded) return false;
        window = state.petWindow;
      }
      if (!window || window.isDestroyed?.()) return false;
      window.show?.();
      if (focus) window.focus?.();
      return true;
    }

    window = createPetWindow();
    const loadPromise = (async () => {
      try {
        await loadWindow(window, petTarget(state.currentTarget));
        return true;
      } catch (error) {
        logFailure(logger, 'electron.pet_window_load_failed', {
          error: errorDetails(error, 'PET_WINDOW_LOAD_FAILED'),
        });
        if (state.petWindow === window) state.petWindow = null;
        if (!window.isDestroyed?.()) window.destroy?.();
        return false;
      }
    })();
    state.petWindowLoadPromise = loadPromise;
    const loaded = await loadPromise;
    if (state.petWindowLoadPromise === loadPromise) state.petWindowLoadPromise = null;
    if (loaded && focus && state.petWindow === window && !window.isDestroyed?.()) window.focus?.();
    return loaded;
  }

  async function showBackendError(window, error) {
    await loadWindow(window, backendErrorPage(error), { trackMain: true });
  }

  async function showRendererError(window, error) {
    await loadWindow(window, rendererErrorPage(error), { trackMain: true });
  }

  function closeBackend(reason = 'electron-before-quit') {
    if (!state.shutdownPromise) {
      const attempt = ++state.shutdownAttempt;
      const shutdownPromise = (async () => {
        const operation = (async () => {
          let backend = state.backend;
          if (!backend && state.backendStartPromise) {
            try {
              backend = await state.backendStartPromise;
              state.backend = backend;
            } catch (_) {
              return { ok: true, skipped: true, backendStartFailed: true };
            }
          }
          if (!backend) return { ok: true, skipped: true };
          return backend.close(reason, backendCloseTimeoutMs);
        })();
        const outcome = await boundedOutcome(operation, backendCloseWaitMs);
        if (outcome.status === 'timeout') {
          logFailure(logger, 'electron.backend_close_delayed', { reason, outcome });
          void Promise.resolve(operation).then((value) => {
            if (
              attempt === state.shutdownAttempt
              && value?.ok === true
              && state.quitRequested
              && !state.allowQuit
            ) {
              state.allowQuit = true;
              app.quit();
            }
          }, () => {});
        }
        if (outcome.status !== 'fulfilled' || outcome.value?.ok !== true) {
          logFailure(logger, 'electron.backend_close_failed', { reason, outcome });
        }
        return outcome;
      })();
      state.shutdownPromise = shutdownPromise;
      void shutdownPromise.then((outcome) => {
        if (
          state.shutdownPromise === shutdownPromise
          && (outcome.status !== 'fulfilled' || outcome.value?.ok !== true)
        ) state.shutdownPromise = null;
      }, () => {
        if (state.shutdownPromise === shutdownPromise) state.shutdownPromise = null;
      });
    }
    return state.shutdownPromise;
  }

  function onBeforeQuit(event) {
    if (state.allowQuit) return;
    event.preventDefault();
    state.quitRequested = true;
    cancelStartupFailureExit();
    if (state.shutdownContinuationScheduled) return;
    state.shutdownContinuationScheduled = true;
    void closeBackend().then((outcome) => {
      if (outcome.status !== 'fulfilled' || outcome.value?.ok !== true) {
        state.shutdownContinuationScheduled = false;
        return;
      }
      state.allowQuit = true;
      app.quit();
    });
  }

  async function onActivate() {
    if (state.quitRequested || !state.currentTarget) return;
    if (!focusMainWindow()) {
      const window = createMainWindow();
      try {
        await loadWindow(window, state.currentTarget, { trackMain: true });
      } catch (error) {
        logFailure(logger, 'electron.window_load_failed', { error: errorDetails(error, 'WINDOW_LOAD_FAILED') });
      }
    }
    await ensurePetWindow();
  }

  async function startLockedInstance() {
    app.on('second-instance', () => { void onActivate(); });
    app.on('before-quit', onBeforeQuit);
    app.on('window-all-closed', () => {
      if (platform !== 'darwin') app.quit();
    });
    app.on('activate', () => { void onActivate(); });

    await app.whenReady();
    if (state.quitRequested) return { singleInstance: true, backendStarted: false, startupAborted: true };
    configureSessionSecurity(session.defaultSession, {
      desktopCapturer,
      getTrustedOrigin: () => state.trustedOrigin,
    });
    registerIpcHandlers({
      app,
      BrowserWindow,
      dialog,
      ipcMain,
      shell,
      installPlugin,
      packagedSourceDir,
      getMainWindow: () => state.mainWindow,
      focusMainWindow,
      focusPetWindow,
      beginPetWindowInteraction,
      updatePetWindowInteraction,
      endPetWindowInteraction,
    });

    const window = createMainWindow();
    try {
      state.backendStartPromise = Promise.resolve().then(() => startBackend({
        host: BACKEND_HOST,
        port: BACKEND_PORT,
        dataDir: path.join(app.getPath('userData'), 'data'),
      }));
      state.backend = await state.backendStartPromise;
    } catch (error) {
      logFailure(logger, 'electron.backend_start_failed', {
        error: errorDetails(error, 'BACKEND_START_FAILED'),
      });
      if (state.quitRequested) {
        return { singleInstance: true, backendStarted: false, startupAborted: true };
      }
      scheduleStartupFailureExit();
      try {
        await showBackendError(window, error);
      } catch (loadError) {
        logFailure(logger, 'electron.error_page_load_failed', {
          error: errorDetails(loadError, 'ERROR_PAGE_LOAD_FAILED'),
        });
      }
      return {
        singleInstance: true,
        backendStarted: false,
        exitScheduled: true,
        exitDelayMs: Math.max(0, Number(startupFailureExitMs) || STARTUP_FAILURE_EXIT_MS),
        error: errorDetails(error, 'BACKEND_START_FAILED'),
      };
    }

    if (state.quitRequested) {
      return { singleInstance: true, backendStarted: true, startupAborted: true };
    }
    const target = isDevelopment ? DEVELOPMENT_URL : state.backend.url;
    try {
      await loadWindow(window, target, { trackMain: true });
    } catch (error) {
      logFailure(logger, 'electron.window_load_failed', {
        error: errorDetails(error, 'WINDOW_LOAD_FAILED'),
      });
      try {
        await showRendererError(window, error);
      } catch (loadError) {
        logFailure(logger, 'electron.error_page_load_failed', {
          error: errorDetails(loadError, 'ERROR_PAGE_LOAD_FAILED'),
        });
      }
      return {
        singleInstance: true,
        backendStarted: true,
        rendererLoaded: false,
        url: target,
        error: errorDetails(error, 'WINDOW_LOAD_FAILED'),
      };
    }

    const petLoaded = await ensurePetWindow();
    if (!petLoaded) {
      return {
        singleInstance: true,
        backendStarted: true,
        rendererLoaded: true,
        petLoaded: false,
        url: target,
      };
    }
    return { singleInstance: true, backendStarted: true, url: target, petUrl: petTarget(target) };
  }

  function start() {
    if (state.startPromise) return state.startPromise;
    if (!app.requestSingleInstanceLock()) {
      app.quit();
      state.startPromise = Promise.resolve({ singleInstance: false, backendStarted: false });
      return state.startPromise;
    }
    state.startPromise = startLockedInstance();
    return state.startPromise;
  }

  return {
    start,
    closeBackend,
    focusMainWindow,
    focusPetWindow,
    getBackend: () => state.backend,
    getMainWindow: () => state.mainWindow,
    getPetWindow: () => state.petWindow,
  };
}

module.exports = {
  BACKEND_HOST,
  BACKEND_PORT,
  CHANNELS,
  DEVELOPMENT_URL,
  SILLY_TAVERN_URL,
  STARTUP_FAILURE_EXIT_MS,
  backendErrorPage,
  boundedOutcome,
  configureSessionSecurity,
  configureWebContentsSecurity,
  createDesktopLifecycle,
  isTrustedNavigation,
  localErrorPage,
  registerIpcHandlers,
  rendererErrorPage,
  toPlainValue,
};
