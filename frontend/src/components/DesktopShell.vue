<script setup>
import { computed, ref } from 'vue';
import { Gamepad2, HelpCircle, MessageCircleMore, Moon, Pause, RadioTower, RefreshCw, Sun } from '@lucide/vue';
import XiaoNianPet from './XiaoNianPet.vue';
import WelcomeView from '../views/WelcomeView.vue';
import StudioView from '../views/StudioView.vue';
import ControlView from '../views/ControlView.vue';
import PlaysView from '../views/PlaysView.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const storage = globalThis.localStorage;

function stored(key, fallback = '') {
  try { return storage?.getItem(key) || fallback; } catch (_) { return fallback; }
}

const activeView = ref(stored('xiaonian-desktop-view', 'studio'));
const welcomeOpen = ref(stored('xiaonian-welcome-complete-v1') !== 'true');
const theme = ref(globalThis.document?.documentElement?.dataset?.theme === 'dark' ? 'dark' : 'light');
const bridgeFocus = ref(false);

const views = Object.freeze([
  { key: 'studio', label: '设备接入', eyebrow: 'DEVICE ACCESS', icon: MessageCircleMore },
  { key: 'control', label: '实时控制', eyebrow: 'LIVE CONTROL', icon: RadioTower },
  { key: 'plays', label: '气压玩法', eyebrow: 'PRESSURE PLAYS', icon: Gamepad2 },
]);
const current = computed(() => views.find((item) => item.key === activeView.value) || views[0]);

function persist(key, value) {
  try { storage?.setItem(key, value); } catch (_) {}
}

function navigate(view, options = {}) {
  activeView.value = views.some((item) => item.key === view) ? view : 'studio';
  bridgeFocus.value = options.bridge === true;
  persist('xiaonian-desktop-view', activeView.value);
}

function enter(mode) {
  welcomeOpen.value = false;
  persist('xiaonian-welcome-complete-v1', 'true');
  navigate('studio', { bridge: mode === 'bridge' });
}

function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark';
  if (globalThis.document?.documentElement) globalThis.document.documentElement.dataset.theme = theme.value;
  persist('xiaonian-theme', theme.value);
}
</script>

<template>
  <WelcomeView v-if="welcomeOpen" @enter="enter" />

  <div v-else class="desktop-shell" :data-view="activeView" data-testid="desktop-shell">
    <header class="console-header">
      <div class="console-header__brand">
        <span>{{ current.eyebrow }}</span>
        <h1>{{ current.label }}</h1>
      </div>

      <nav class="console-header__nav" aria-label="小念页面">
        <button v-for="view in views" :key="view.key" type="button" :data-active="activeView === view.key" @click="navigate(view.key)">
          <component :is="view.icon" :size="15" /><span>{{ view.label }}</span>
        </button>
      </nav>

      <div class="console-header__actions">
        <span class="console-header__status" :data-tone="runtime.connection.value.tone">{{ runtime.connection.value.label }}</span>
        <button type="button" class="console-header__icon-action" title="查看首次引导" aria-label="查看首次引导" @click="welcomeOpen = true"><HelpCircle :size="17" /></button>
        <button type="button" class="console-header__icon-action" :title="theme === 'dark' ? '切换浅色主题' : '切换深色主题'" :aria-label="theme === 'dark' ? '切换浅色主题' : '切换深色主题'" @click="toggleTheme">
          <Sun v-if="theme === 'dark'" :size="17" /><Moon v-else :size="17" />
        </button>
        <button type="button" class="console-header__icon-action" title="刷新状态" aria-label="刷新状态" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="17" :class="{ spinning: state.refreshBusy }" /></button>
        <button type="button" class="console-header__emergency" :disabled="state.stopBusy" @click="runtime.emergencyStop"><Pause :size="17" /><span>{{ state.stopBusy ? '暂停中' : '暂停' }}</span></button>
      </div>
    </header>

    <main class="desktop-shell__content">
      <StudioView v-if="activeView === 'studio'" :bridge-focus="bridgeFocus" @navigate="navigate" @bridge-focused="bridgeFocus = false" @open-welcome="welcomeOpen = true" />
      <ControlView v-else-if="activeView === 'control'" />
      <PlaysView v-else />
    </main>

    <button type="button" class="desktop-shell__mobile-stop" :disabled="state.stopBusy" @click="runtime.emergencyStop"><Pause :size="17" /><span>暂停设备</span></button>
    <XiaoNianPet />
  </div>
</template>
