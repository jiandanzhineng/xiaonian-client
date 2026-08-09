'use strict';

const path = require('path');
const {
  PET_WINDOW_LIMITS,
  applyPetWindowInteraction,
  boundsFromPetWindowLayout,
  clampPetWindowLayout,
  createPetWindowBoundsStore,
  defaultPetWindowLayout,
  normalizeBounds,
  petWindowLayoutView,
  validateInteractionInput,
  workAreaForLayout,
} = require('./petWindowBounds');
const {
  MAIN_NAVIGATION_TARGETS,
  PROTOCOL_SCHEME,
  activationTargetFromArgv,
  createActivationQueue,
  normalizeMainNavigationTarget,
  parseProtocolActivationUrl,
} = require('./protocolActivation');
const { DEVELOPMENT_INSTANCE_CONFLICT_EXIT_CODE } = require('./processExitCodes');

const CHANNELS = Object.freeze({
  getVersion: 'xiaonian:get-version',
  installSillyTavernPlugin: 'xiaonian:install-sillytavern-plugin',
  openSillyTavern: 'xiaonian:open-sillytavern',
  showMainWindow: 'xiaonian:show-main-window',
  navigateMainWindow: 'xiaonian:navigate-main-window',
  mainNavigation: 'xiaonian:main-navigation',
  mainRendererReady: 'xiaonian:main-renderer-ready',
  showPetWindow: 'xiaonian:show-pet-window',
  petWindowGetLayout: 'xiaonian:pet-window-get-layout',
  petWindowSetLayoutMode: 'xiaonian:pet-window-set-layout-mode',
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
  getPetWindow,
  focusMainWindow,
  focusPetWindow,
  markMainRendererReady,
  navigateMainWindow,
  getPetWindowLayout,
  setPetWindowLayoutMode,
  beginPetWindowInteraction,
  updatePetWindowInteraction,
  endPetWindowInteraction,
}) {
  for (const channel of Object.values(CHANNELS)) ipcMain.removeHandler?.(channel);

  ipcMain.handle(CHANNELS.getVersion, () => String(app.getVersion()));
  ipcMain.handle(CHANNELS.showMainWindow, () => ({ ok: focusMainWindow() }));
  ipcMain.handle(CHANNELS.mainRendererReady, markMainRendererReady);
  ipcMain.handle(CHANNELS.navigateMainWindow, (event, targetId) => {
    const petWindow = getPetWindow?.();
    if (!petWindow || petWindow.isDestroyed?.() || event?.sender !== petWindow.webContents) {
      return { ok: false, error: { code: 'MAIN_NAVIGATION_CALLER_REJECTED', message: 'Navigation caller is not the pet window' } };
    }
    const target = MAIN_NAVIGATION_TARGETS[String(targetId || '')];
    if (!target) return { ok: false, error: { code: 'MAIN_NAVIGATION_TARGET_REJECTED', message: 'Navigation target is not allowed' } };
    return navigateMainWindow(target);
  });
  ipcMain.handle(CHANNELS.showPetWindow, async () => ({ ok: await focusPetWindow() }));
  ipcMain.handle(CHANNELS.petWindowGetLayout, getPetWindowLayout);
  ipcMain.handle(CHANNELS.petWindowSetLayoutMode, setPetWindowLayoutMode);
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
  argv = process.argv,
} = {}) {
  if (!app || !BrowserWindow || !desktopCapturer || !dialog || !ipcMain || !screen || !session || !shell || !startBackend || !installPlugin || !packagedSourceDir || !preloadPath) {
    throw new TypeError('Electron lifecycle dependencies are incomplete');
  }

  const boundsStore = petWindowBoundsStore || createPetWindowBoundsStore({
    filePath: path.join(app.getPath('userData'), 'window-state.json'),
  });
  const activationQueue = createActivationQueue();
  const state = {
    backend: null,
    backendStartPromise: null,
    mainWindow: null,
    mainRendererReady: false,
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
    petWindowLayout: null,
    protocolRegistered: false,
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

  function mainNavigationError(code, message) {
    return { ok: false, error: { code, message } };
  }

  function flushMainNavigationQueue() {
    const window = state.mainWindow;
    if (!state.mainRendererReady || !window || window.isDestroyed?.()) return 0;
    const pending = activationQueue.drain();
    if (!pending.length) return 0;
    if (!focusMainWindow()) {
      for (const target of pending) activationQueue.enqueue(target);
      return 0;
    }
    for (const target of pending) window.webContents.send?.(CHANNELS.mainNavigation, target);
    return pending.length;
  }

  function navigateMainWindow(value, { queueIfUnavailable = false } = {}) {
    const target = normalizeMainNavigationTarget(value);
    if (!target) return mainNavigationError('MAIN_NAVIGATION_TARGET_REJECTED', 'Navigation target is not allowed');
    const window = state.mainWindow;
    if (!window || window.isDestroyed?.() || !state.mainRendererReady) {
      if (!queueIfUnavailable) return mainNavigationError('MAIN_WINDOW_UNAVAILABLE', 'Main window is unavailable');
      const queued = activationQueue.enqueue(target);
      return { ok: queued.accepted, queued: queued.accepted, dropped: queued.dropped, target };
    }
    if (!focusMainWindow()) return mainNavigationError('MAIN_WINDOW_UNAVAILABLE', 'Main window is unavailable');
    window.webContents.send?.(CHANNELS.mainNavigation, target);
    return { ok: true, target };
  }

  function markMainRendererReady(event) {
    const window = state.mainWindow;
    if (!window || window.isDestroyed?.() || event?.sender !== window.webContents) {
      return mainNavigationError('MAIN_RENDERER_CALLER_REJECTED', 'Only the main window can declare navigation readiness');
    }
    state.mainRendererReady = true;
    return { ok: true, delivered: flushMainNavigationQueue() };
  }

  function acceptActivationTarget(target) {
    if (!normalizeMainNavigationTarget(target)) return false;
    navigateMainWindow(target, { queueIfUnavailable: true });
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
    state.mainRendererReady = false;
    configureWebContentsSecurity(window.webContents, () => state.trustedOrigin);
    window.webContents.on?.('did-start-loading', () => {
      if (state.mainWindow === window) state.mainRendererReady = false;
    });
    window.once('ready-to-show', () => window.show());
    window.on('close', (event) => {
      if (state.allowQuit || state.quitRequested) return;
      event.preventDefault();
      window.hide();
    });
    window.once('closed', () => {
      if (state.mainWindow === window) {
        state.mainWindow = null;
        state.mainRendererReady = false;
      }
    });
    return window;
  }

  function currentPetWorkArea(layout = state.petWindowLayout) {
    return workAreaForLayout(screen, layout) || screen.getPrimaryDisplay?.()?.workArea;
  }

  function petLayoutView(layout = state.petWindowLayout) {
    const workArea = currentPetWorkArea(layout);
    const safe = clampPetWindowLayout(layout, workArea);
    return safe ? petWindowLayoutView(safe, workArea) : null;
  }

  function persistPetWindowLayout(layout = state.petWindowLayout) {
    const workArea = currentPetWorkArea(layout);
    const safe = clampPetWindowLayout(layout, workArea);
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

  function schedulePetWindowLayoutPersistence() {
    if (state.petWindowStateTimer !== null) petWindowStateClearTimeoutFn(state.petWindowStateTimer);
    state.petWindowStateTimer = petWindowStateSetTimeoutFn(() => {
      state.petWindowStateTimer = null;
      persistPetWindowLayout();
    }, 180);
  }

  function petWindowLayout() {
    const primaryArea = screen.getPrimaryDisplay?.()?.workArea;
    const saved = boundsStore.read?.(primaryArea);
    if (saved) {
      const savedArea = currentPetWorkArea(saved);
      const restored = clampPetWindowLayout(saved, savedArea);
      if (restored) return restored;
    }
    return defaultPetWindowLayout(primaryArea);
  }

  function applyPetWindowLayout(layout, { persist = false } = {}) {
    const window = state.petWindow;
    const workArea = currentPetWorkArea(layout);
    const safe = clampPetWindowLayout(layout, workArea);
    const bounds = safe ? boundsFromPetWindowLayout(safe, workArea) : null;
    if (!safe || !bounds) return null;
    state.petWindowLayout = safe;
    if (window && !window.isDestroyed?.()) window.setBounds?.(bounds, false);
    if (persist) persistPetWindowLayout(safe);
    return petWindowLayoutView(safe, workArea);
  }

  function petLayoutOk(layout = state.petWindowLayout) {
    const view = petLayoutView(layout);
    return view ? { ok: true, layout: view } : petInteractionError('PET_WINDOW_LAYOUT_INVALID', 'Pet window layout is not available');
  }

  function petInteractionError(code, message) {
    return { ok: false, error: { code, message } };
  }

  function petWindowForSender(event) {
    const window = state.petWindow;
    if (!window || window.isDestroyed?.() || event?.sender !== window.webContents) return null;
    return window;
  }

  function getPetWindowLayout(event) {
    const window = petWindowForSender(event);
    if (!window) return petInteractionError('PET_WINDOW_CALLER_REJECTED', 'Only the pet window can read its native layout');
    return petLayoutOk();
  }

  function setPetWindowLayoutMode(event, input) {
    const window = petWindowForSender(event);
    if (!window) return petInteractionError('PET_WINDOW_CALLER_REJECTED', 'Only the pet window can change its native layout');
    const mode = input?.mode;
    if (mode !== 'compact' && mode !== 'expanded') {
      return petInteractionError('PET_WINDOW_LAYOUT_MODE_INVALID', 'Pet window mode must be compact or expanded');
    }
    const view = applyPetWindowLayout({ ...state.petWindowLayout, mode }, { persist: true });
    return view ? { ok: true, layout: view } : petInteractionError('PET_WINDOW_LAYOUT_INVALID', 'Pet window layout is not available');
  }

  function beginPetWindowInteraction(event, input) {
    const window = petWindowForSender(event);
    if (!window) return petInteractionError('PET_WINDOW_CALLER_REJECTED', 'Only the pet window can control its bounds');
    const interaction = validateInteractionInput(input);
    const layout = clampPetWindowLayout(state.petWindowLayout, currentPetWorkArea(state.petWindowLayout));
    const view = petLayoutView(layout);
    if (!interaction || !layout || !view) return petInteractionError('PET_WINDOW_INTERACTION_INVALID', 'Invalid pet window interaction');
    const interactionId = `pet-${++state.petWindowInteractionSerial}-${Date.now().toString(36)}`;
    state.petWindowInteraction = {
      interactionId,
      window,
      baseLayout: layout,
      interaction,
      lastSequence: 0,
    };
    return { ok: true, interactionId, bounds: { ...view.windowBounds }, layout: view };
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
      ? { ...active.baseLayout, orbAnchor: { x: active.baseLayout.orbAnchor.x + dx, y: active.baseLayout.orbAnchor.y + dy } }
      : active.baseLayout;
    const workArea = currentPetWorkArea(displayProbe);
    const next = applyPetWindowInteraction(active.baseLayout, active.interaction, { dx, dy }, workArea);
    const view = next && applyPetWindowLayout(next);
    if (!next || !view) return petInteractionError('PET_WINDOW_DELTA_INVALID', 'Pet window movement is outside the accepted range');
    active.lastSequence = input.sequence;
    return { ok: true, bounds: { ...view.windowBounds }, layout: view, sequence: active.lastSequence };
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
      applyPetWindowLayout(active.baseLayout);
    } else {
      persistPetWindowLayout();
    }
    const view = petLayoutView();
    return { ok: true, bounds: view?.windowBounds || normalizeBounds(window.getBounds?.()), layout: view };
  }

  function createPetWindow() {
    state.petWindowLayout = petWindowLayout();
    const bounds = boundsFromPetWindowLayout(state.petWindowLayout, currentPetWorkArea(state.petWindowLayout));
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
      resizable: false,
      movable: true,
      minWidth: PET_WINDOW_LIMITS.minOrbDiameter + PET_WINDOW_LIMITS.hitPadding * 2,
      minHeight: PET_WINDOW_LIMITS.minOrbDiameter + PET_WINDOW_LIMITS.hitPadding * 2,
      maxWidth: PET_WINDOW_LIMITS.maxCardWidth + PET_WINDOW_LIMITS.hitPadding * 2,
      maxHeight: PET_WINDOW_LIMITS.maxCardHeight + PET_WINDOW_LIMITS.hitPadding * 2,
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
    window.on('move', () => {
      if (!state.petWindowInteraction) schedulePetWindowLayoutPersistence();
    });
    window.on('resize', () => {
      if (!state.petWindowInteraction) schedulePetWindowLayoutPersistence();
    });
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
    url.searchParams.set('host', 'native');
    return url.toString();
  }

  async function loadWindow(window, target, { trackMain = false } = {}) {
    if (trackMain) {
      state.currentTarget = target;
      state.mainRendererReady = false;
    }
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

  function onSecondInstance(_event, commandLine) {
    acceptActivationTarget(activationTargetFromArgv(commandLine));
    void onActivate();
  }

  function onOpenUrl(event, url) {
    event?.preventDefault?.();
    acceptActivationTarget(parseProtocolActivationUrl(url));
    void onActivate();
  }

  function registerPackagedProtocol() {
    if (!app.isPackaged || typeof app.setAsDefaultProtocolClient !== 'function') return false;
    try {
      state.protocolRegistered = app.setAsDefaultProtocolClient(PROTOCOL_SCHEME) === true;
      if (!state.protocolRegistered) {
        logFailure(logger, 'electron.protocol_registration_failed', {
          error: {
            code: 'PROTOCOL_REGISTRATION_REJECTED',
            message: 'The operating system rejected protocol registration',
          },
        });
      }
    } catch (error) {
      logFailure(logger, 'electron.protocol_registration_failed', {
        error: errorDetails(error, 'PROTOCOL_REGISTRATION_FAILED'),
      });
      state.protocolRegistered = false;
    }
    return state.protocolRegistered;
  }

  async function startLockedInstance() {
    app.on('second-instance', onSecondInstance);
    app.on('open-url', onOpenUrl);
    app.on('before-quit', onBeforeQuit);
    app.on('window-all-closed', () => {
      if (platform !== 'darwin') app.quit();
    });
    app.on('activate', () => { void onActivate(); });

    await app.whenReady();
    registerPackagedProtocol();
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
      getPetWindow: () => state.petWindow,
      focusMainWindow,
      focusPetWindow,
      markMainRendererReady,
      navigateMainWindow,
      getPetWindowLayout,
      setPetWindowLayoutMode,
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
      if (isDevelopment && typeof app.exit === 'function') {
        app.exit(DEVELOPMENT_INSTANCE_CONFLICT_EXIT_CODE);
      } else {
        app.quit();
      }
      state.startPromise = Promise.resolve({ singleInstance: false, backendStarted: false });
      return state.startPromise;
    }
    acceptActivationTarget(activationTargetFromArgv(argv));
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
    getPendingActivationCount: () => activationQueue.size(),
    isProtocolRegistered: () => state.protocolRegistered,
  };
}

module.exports = {
  BACKEND_HOST,
  BACKEND_PORT,
  CHANNELS,
  DEVELOPMENT_INSTANCE_CONFLICT_EXIT_CODE,
  MAIN_NAVIGATION_TARGETS,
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
