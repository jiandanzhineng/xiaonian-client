'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xiaonianDesktop', Object.freeze({
  getVersion: () => ipcRenderer.invoke('xiaonian:get-version'),
  chooseAndInstallSillyTavernPlugin: () => ipcRenderer.invoke('xiaonian:install-sillytavern-plugin'),
  openSillyTavern: () => ipcRenderer.invoke('xiaonian:open-sillytavern'),
  requestQuit: () => ipcRenderer.invoke('xiaonian:request-quit'),
}));
