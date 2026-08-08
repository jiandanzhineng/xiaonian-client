<script setup>
import { computed, nextTick, ref } from 'vue';
import { Gamepad2, MessageCircleMore, Moon, Pause, RadioTower, RefreshCw, Settings2, Sparkles, Sun, Usb } from '@lucide/vue';
import CompanionView from '../views/CompanionView.vue';
import DeviceAccessView from '../views/DeviceAccessView.vue';
import ControlView from '../views/ControlView.vue';
import PlaysView from '../views/PlaysView.vue';
import SettingsView from '../views/SettingsView.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const storage = globalThis.localStorage;

function storedView() {
  try {
    return storage?.getItem('xiaonian-desktop-view-v2') || 'xiaonian';
  } catch (_) {
    return 'xiaonian';
  }
}

const activeView = ref(storedView());
const theme = ref(globalThis.document?.documentElement?.dataset?.theme === 'dark' ? 'dark' : 'light');
const mainContent = ref(null);
const views = Object.freeze([
  { key: 'xiaonian', label: '小念', icon: MessageCircleMore },
  { key: 'devices', label: '设备', icon: Usb },
  { key: 'control', label: '控制', icon: RadioTower },
  { key: 'plays', label: '玩法', icon: Gamepad2 },
  { key: 'settings', label: '设置', icon: Settings2 },
]);
const current = computed(() => views.find((item) => item.key === activeView.value) || views[0]);

function persist(key, value) {
  try { storage?.setItem(key, value); } catch (_) {}
}

async function navigate(view) {
  activeView.value = views.some((item) => item.key === view) ? view : 'xiaonian';
  persist('xiaonian-desktop-view-v2', activeView.value);
  await nextTick();
  mainContent.value?.focus?.({ preventScroll: true });
}

function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark';
  if (globalThis.document?.documentElement) globalThis.document.documentElement.dataset.theme = theme.value;
  persist('xiaonian-theme', theme.value);
}

async function showPetWindow() {
  const result = await globalThis.window?.xiaonianDesktop?.showPetWindow?.();
  if (result?.ok === false) runtime.notify('桌宠窗口暂时无法打开', 'danger');
}
</script>

<template>
  <div class="native-shell" :data-view="activeView" data-testid="desktop-shell">
    <header class="app-header">
      <div class="app-header__brand">
        <span class="app-header__mark" aria-hidden="true">念</span>
        <div><strong>小念</strong><span>{{ current.label }}</span></div>
      </div>

      <nav class="app-header__nav" aria-label="主要页面">
        <button v-for="view in views" :key="view.key" type="button" :data-active="activeView === view.key" :aria-current="activeView === view.key ? 'page' : undefined" @click="navigate(view.key)">
          <component :is="view.icon" :size="17" /><span>{{ view.label }}</span>
        </button>
      </nav>

      <div class="app-header__actions">
        <span class="app-header__connection" :data-tone="runtime.connection.value.tone"><i></i>{{ runtime.connection.value.label }}</span>
        <button type="button" class="app-header__icon" title="显示全局桌宠" aria-label="显示全局桌宠" @click="showPetWindow"><Sparkles :size="18" /></button>
        <button type="button" class="app-header__icon" :title="theme === 'dark' ? '切换浅色主题' : '切换深色主题'" :aria-label="theme === 'dark' ? '切换浅色主题' : '切换深色主题'" @click="toggleTheme">
          <Sun v-if="theme === 'dark'" :size="18" /><Moon v-else :size="18" />
        </button>
        <button type="button" class="app-header__icon" title="刷新状态" aria-label="刷新状态" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="18" :class="{ spinning: state.refreshBusy }" /></button>
        <button type="button" class="app-header__stop" :disabled="state.stopBusy" @click="runtime.emergencyStop"><Pause :size="18" /><span>{{ state.stopBusy ? '停止中' : '全部停止' }}</span></button>
      </div>
    </header>

    <main ref="mainContent" class="native-shell__content" tabindex="-1">
      <CompanionView v-if="activeView === 'xiaonian'" @navigate="navigate" />
      <DeviceAccessView v-else-if="activeView === 'devices'" @navigate="navigate" />
      <ControlView v-else-if="activeView === 'control'" />
      <PlaysView v-else-if="activeView === 'plays'" />
      <SettingsView v-else />
    </main>

    <button type="button" class="native-shell__mobile-stop" :disabled="state.stopBusy" @click="runtime.emergencyStop"><Pause :size="18" /><span>全部停止</span></button>
  </div>
</template>
