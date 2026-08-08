'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xiaonianDesktop', Object.freeze({
  getVersion: () => ipcRenderer.invoke('xiaonian:get-version'),
  chooseAndInstallSillyTavernPlugin: () => ipcRenderer.invoke('xiaonian:install-sillytavern-plugin'),
  openSillyTavern: () => ipcRenderer.invoke('xiaonian:open-sillytavern'),
  showMainWindow: () => ipcRenderer.invoke('xiaonian:show-main-window'),
  showPetWindow: () => ipcRenderer.invoke('xiaonian:show-pet-window'),
  getPetWindowLayout: () => ipcRenderer.invoke('xiaonian:pet-window-get-layout'),
  setPetWindowLayoutMode: (input) => ipcRenderer.invoke('xiaonian:pet-window-set-layout-mode', input),
  beginPetWindowInteraction: (input) => ipcRenderer.invoke('xiaonian:pet-window-begin-interaction', input),
  updatePetWindowInteraction: (input) => ipcRenderer.invoke('xiaonian:pet-window-update-interaction', input),
  endPetWindowInteraction: (input) => ipcRenderer.invoke('xiaonian:pet-window-end-interaction', input),
  requestQuit: () => ipcRenderer.invoke('xiaonian:request-quit'),
}));
