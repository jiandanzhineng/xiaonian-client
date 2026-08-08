import { createApp } from 'vue';
import App from './App.vue';
import './styles.css';

function applyInitialTheme() {
  try {
    const saved = localStorage.getItem('xiaonian-theme');
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
    document.documentElement.dataset.theme = saved === 'dark' || (!saved && prefersDark) ? 'dark' : 'light';
  } catch (_) {
    document.documentElement.dataset.theme = 'light';
  }
}

const search = new URLSearchParams(window.location.search);
const surface = search.get('surface') === 'pet' ? 'pet' : 'main';
const nativePetBridge = window.xiaonianDesktop;
const nativePetBridgeReady = [
  'getPetWindowLayout',
  'setPetWindowLayoutMode',
  'beginPetWindowInteraction',
  'updatePetWindowInteraction',
  'endPetWindowInteraction',
].every((method) => typeof nativePetBridge?.[method] === 'function');
const petHost = surface === 'pet' && search.get('host') === 'native' && nativePetBridgeReady ? 'native' : 'web';
document.documentElement.dataset.surface = surface;
if (surface === 'pet') {
  document.documentElement.dataset.petHost = petHost;
  document.title = '小念桌宠';
}
applyInitialTheme();
createApp(App).mount('#app');
