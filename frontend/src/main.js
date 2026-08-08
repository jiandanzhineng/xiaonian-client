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

const surface = new URLSearchParams(window.location.search).get('surface') === 'pet' ? 'pet' : 'main';
document.documentElement.dataset.surface = surface;
if (surface === 'pet') document.title = '小念桌宠';
applyInitialTheme();
createApp(App).mount('#app');
