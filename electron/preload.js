'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function publishPetLayout(result) {
  if (
    result?.ok === true
    && result.layout
    && typeof globalThis.dispatchEvent === 'function'
    && typeof globalThis.CustomEvent === 'function'
  ) {
    globalThis.dispatchEvent(new globalThis.CustomEvent('xiaonian:pet-layout', { detail: result.layout }));
  }
  return result;
}

function invokePetLayout(channel, input) {
  return (input === undefined ? ipcRenderer.invoke(channel) : ipcRenderer.invoke(channel, input)).then(publishPetLayout);
}

ipcRenderer.on('xiaonian:main-navigation', (_event, target) => {
  if (typeof globalThis.dispatchEvent !== 'function' || typeof globalThis.CustomEvent !== 'function') return;
  globalThis.dispatchEvent(new globalThis.CustomEvent('xiaonian:desktop-navigate', { detail: target }));
});

contextBridge.exposeInMainWorld('xiaonianDesktop', Object.freeze({
  getVersion: () => ipcRenderer.invoke('xiaonian:get-version'),
  chooseAndInstallSillyTavernPlugin: () => ipcRenderer.invoke('xiaonian:install-sillytavern-plugin'),
  openSillyTavern: () => ipcRenderer.invoke('xiaonian:open-sillytavern'),
  showMainWindow: () => ipcRenderer.invoke('xiaonian:show-main-window'),
  markMainRendererReady: () => ipcRenderer.invoke('xiaonian:main-renderer-ready'),
  navigateMainWindow: (targetId) => ipcRenderer.invoke('xiaonian:navigate-main-window', String(targetId || '')),
  showPetWindow: () => ipcRenderer.invoke('xiaonian:show-pet-window'),
  getPetWindowLayout: () => invokePetLayout('xiaonian:pet-window-get-layout'),
  setPetWindowLayoutMode: (input) => invokePetLayout('xiaonian:pet-window-set-layout-mode', input),
  beginPetWindowInteraction: (input) => invokePetLayout('xiaonian:pet-window-begin-interaction', input),
  updatePetWindowInteraction: (input) => invokePetLayout('xiaonian:pet-window-update-interaction', input),
  endPetWindowInteraction: (input) => invokePetLayout('xiaonian:pet-window-end-interaction', input),
  requestQuit: () => ipcRenderer.invoke('xiaonian:request-quit'),
}));
