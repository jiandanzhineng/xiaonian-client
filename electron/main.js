'use strict';

const path = require('path');
const { app, BrowserWindow, desktopCapturer, dialog, ipcMain, screen, session, shell } = require('electron');
const { startBackend } = require('../backend');
const {
  installPlugin,
  packagedSourceDir,
} = require('../scripts/install-sillytavern-plugin');
const { createDesktopLifecycle } = require('./lifecycle');

function runDesktopApp() {
  const lifecycle = createDesktopLifecycle({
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
    preloadPath: path.join(__dirname, 'preload.js'),
    isDevelopment: process.env.XIAONIAN_ELECTRON_DEV === '1' || !app.isPackaged,
    argv: process.argv,
  });
  return lifecycle.start();
}

function isElectronMainProcess(processLike = process) {
  return processLike?.type === 'browser' && Boolean(processLike?.versions?.electron);
}

function registerProcessSignalHandlers(appLike = app, processLike = process) {
  const handlers = new Map();
  for (const signal of ['SIGINT', 'SIGTERM']) {
    const handler = () => appLike.quit();
    handlers.set(signal, handler);
    processLike.on(signal, handler);
  }
  return () => {
    for (const [signal, handler] of handlers) processLike.removeListener(signal, handler);
  };
}

if (require.main === module || isElectronMainProcess()) {
  registerProcessSignalHandlers();
  void runDesktopApp().catch((error) => {
    console.error(JSON.stringify({
      level: 'error',
      event: 'electron.start_failed',
      error: {
        code: String(error?.code || 'ELECTRON_START_FAILED'),
        message: String(error?.message || error),
      },
    }));
    app.quit();
  });
}

module.exports = { isElectronMainProcess, registerProcessSignalHandlers, runDesktopApp };
