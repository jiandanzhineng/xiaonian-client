<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  AudioLines,
  Gamepad2,
  MessageCircleMore,
  Moon,
  Pause,
  RefreshCw,
  Settings2,
  Sparkles,
  Sun,
} from '@lucide/vue';
import CompanionView from '../views/CompanionView.vue';
import PlaysView from '../views/PlaysView.vue';
import SettingsView from '../views/SettingsView.vue';
import WorkspaceView from '../views/WorkspaceView.vue';
import StatusCockpit from './StatusCockpit.vue';
import FlowPanel from './FlowPanel.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const storage = globalThis.localStorage;
const allowedWorkspaceSources = Object.freeze(['library', 'ycy', 'dglab']);
const allowedSettingsSections = Object.freeze(['devices', 'ai', 'diagnostics']);
const allowedViews = Object.freeze(['xiaonian', 'workspace', 'plays', 'settings']);
const routeParams = new URLSearchParams(globalThis.location?.search || '');
const initialWorkspaceSource = allowedWorkspaceSources.includes(routeParams.get('source')) ? routeParams.get('source') : 'library';
const initialSettingsSection = allowedSettingsSections.includes(routeParams.get('section')) ? routeParams.get('section') : 'devices';
const activeView = ref(allowedViews.includes(routeParams.get('view')) ? routeParams.get('view') : 'xiaonian');
const workspaceSource = ref(initialWorkspaceSource);
const settingsSection = ref(initialSettingsSection);
const activePanel = ref('');
const theme = ref(globalThis.document?.documentElement?.dataset?.theme === 'dark' ? 'dark' : 'light');
const mainContent = ref(null);
const viewScrollPositions = new Map();
const views = Object.freeze([
  { key: 'xiaonian', label: '小念', compactLabel: '小念', icon: MessageCircleMore },
  { key: 'workspace', label: '工作区', compactLabel: '工作区', icon: AudioLines },
  { key: 'plays', label: '玩法', compactLabel: '玩法', icon: Gamepad2 },
  { key: 'settings', label: '设置', compactLabel: '设置', icon: Settings2 },
]);
const current = computed(() => views.find((item) => item.key === activeView.value) || views[0]);

function persist(key, value) {
  try { storage?.setItem(key, value); } catch (_) {}
}

function togglePanel(panel) {
  activePanel.value = activePanel.value === panel ? '' : panel;
}

async function navigate(view, section = '', options = {}) {
  const routeOptions = typeof section === 'object' && section !== null ? section : options;
  const requestedSectionValue = typeof section === 'string' ? section : '';
  const requestedView = view === 'devices' ? 'settings' : view;
  const nextView = views.some((item) => item.key === requestedView) ? requestedView : 'xiaonian';
  const requestedSection = view === 'devices' ? 'devices' : requestedSectionValue;
  if (nextView === 'workspace' && allowedWorkspaceSources.includes(routeOptions?.source)) workspaceSource.value = routeOptions.source;
  if (nextView === 'settings' && allowedSettingsSections.includes(requestedSection)) settingsSection.value = requestedSection;
  if (mainContent.value) viewScrollPositions.set(activeView.value, mainContent.value.scrollTop);
  activeView.value = nextView;
  await nextTick();
  mainContent.value?.scrollTo?.({ top: viewScrollPositions.get(nextView) || 0, behavior: 'auto' });
  mainContent.value?.focus?.({ preventScroll: true });
}

async function navigateFromPanel(view) {
  activePanel.value = '';
  await navigate(view);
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

function unavailable(message) {
  runtime.notify(message, 'warning');
}

async function handleDesktopNavigation(event) {
  const target = event?.detail;
  if (target?.view !== 'workspace' || target?.section !== 'waveform' || !allowedWorkspaceSources.includes(target.source)) return;
  workspaceSource.value = target.source;
  await navigate('workspace');
}

onMounted(() => globalThis.window?.addEventListener?.('xiaonian:desktop-navigate', handleDesktopNavigation));
onBeforeUnmount(() => globalThis.window?.removeEventListener?.('xiaonian:desktop-navigate', handleDesktopNavigation));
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
          <component :is="view.icon" :size="17" />
          <span class="app-header__nav-label app-header__nav-label--full">{{ view.label }}</span>
          <span class="app-header__nav-label app-header__nav-label--compact">{{ view.compactLabel }}</span>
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

    <section class="app-command-center" aria-label="全局高级判断与快捷控制" data-testid="global-advanced-judgment">
      <StatusCockpit :active-panel="activePanel" @toggle="togglePanel" />
      <Transition name="flow-panel">
        <FlowPanel
          v-if="activePanel"
          :panel="activePanel"
          @close="activePanel = ''"
          @provision="unavailable('设备发现、配对与配网请在主客户端完成')"
          @chat="navigateFromPanel('xiaonian')"
          @navigate="navigateFromPanel"
        />
      </Transition>
    </section>

    <main ref="mainContent" class="native-shell__content" tabindex="-1">
      <CompanionView v-if="activeView === 'xiaonian'" @navigate="navigate" />
      <KeepAlive>
        <WorkspaceView v-if="activeView === 'workspace'" :source="workspaceSource" @update:source="workspaceSource = $event" @navigate="navigate" />
      </KeepAlive>
      <PlaysView v-if="activeView === 'plays'" />
      <SettingsView v-if="activeView === 'settings'" :section="settingsSection" @update:section="settingsSection = $event" />
    </main>

    <button type="button" class="native-shell__mobile-stop" :disabled="state.stopBusy" @click="runtime.emergencyStop"><Pause :size="18" /><span>全部停止</span></button>
  </div>
</template>
