'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xiaonianDesktop', Object.freeze({
  getVersion: () => ipcRenderer.invoke('xiaonian:get-version'),
  chooseAndInstallSillyTavernPlugin: () => ipcRenderer.invoke('xiaonian:install-sillytavern-plugin'),
  requestQuit: () => ipcRenderer.invoke('xiaonian:request-quit'),
}));
