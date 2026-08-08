'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xiaonianDesktop', Object.freeze({
  getVersion: () => ipcRenderer.invoke('xiaonian:get-version'),
  chooseAndInstallSillyTavernPlugin: () => ipcRenderer.invoke('xiaonian:install-sillytavern-plugin'),
  openSillyTavern: () => ipcRenderer.invoke('xiaonian:open-sillytavern'),
  showMainWindow: () => ipcRenderer.invoke('xiaonian:show-main-window'),
  showPetWindow: () => ipcRenderer.invoke('xiaonian:show-pet-window'),
  requestQuit: () => ipcRenderer.invoke('xiaonian:request-quit'),
}));
