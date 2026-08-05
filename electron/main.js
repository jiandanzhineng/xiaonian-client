'use strict';

const path = require('path');
const { app, BrowserWindow, desktopCapturer, dialog, ipcMain, session } = require('electron');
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
    session,
    startBackend,
    installPlugin,
    packagedSourceDir,
    preloadPath: path.join(__dirname, 'preload.js'),
    isDevelopment: process.env.XIAONIAN_ELECTRON_DEV === '1' || !app.isPackaged,
  });
  return lifecycle.start();
}

if (require.main === module) {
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

module.exports = { runDesktopApp };
