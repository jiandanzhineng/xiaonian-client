<script setup>
import { computed, nextTick, ref } from 'vue';
import {
  Bot,
  Gamepad2,
  Gauge,
  MessageCircleMore,
  Moon,
  Pause,
  RadioTower,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  Usb,
} from '@lucide/vue';
import CompanionView from '../views/CompanionView.vue';
import DeviceAccessView from '../views/DeviceAccessView.vue';
import ControlView from '../views/ControlView.vue';
import PlaysView from '../views/PlaysView.vue';
import SettingsView from '../views/SettingsView.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const storage = globalThis.localStorage;
const activeView = ref('xiaonian');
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
const selectedDevice = runtime.selectedDevice;
const output = computed(() => runtime.helpers.deviceOutput(selectedDevice.value));
const outputActive = computed(() => output.value.strength > 0 || output.value.shock);
const strengthPermission = computed(() => runtime.outputPermission('strength', selectedDevice.value));
const shockPermission = computed(() => runtime.outputPermission('shock', selectedDevice.value));
const contextBlockers = computed(() => [...new Set([
  ...(strengthPermission.value.reasons || []),
  ...(shockPermission.value.reasons || []),
])]);
const contextProjection = computed(() => {
  const deviceLabel = selectedDevice.value ? runtime.helpers.deviceName(selectedDevice.value) : '未选择设备';
  const safetyReady = state.settings?.enabled === true && state.settings?.safetyConsentAccepted === true;
  const modelReady = runtime.aiReady.value === true;
  const firstBlocker = contextBlockers.value[0] || '';
  const settingsBlockers = ['设备控制未开启', '安全确认未完成', '安全保护不可用', '震动通道已关闭', '电击通道已关闭', '输出上限尚未确认', '输出时长上限尚未确认'];
  const deviceBlockers = ['小念服务未连接', '未选择设备', '设备离线', '设备不支持当前通道', '设备状态尚未确认', '主客户端未连接'];
  const repairTarget = firstBlocker
    ? deviceBlockers.includes(firstBlocker)
      ? 'devices'
      : settingsBlockers.includes(firstBlocker)
        ? 'settings'
        : 'control'
    : !modelReady
    ? 'settings'
    : 'control';
  return {
    deviceLabel,
    deviceTone: selectedDevice.value && runtime.helpers.deviceOnline(selectedDevice.value) ? 'ok' : selectedDevice.value ? 'danger' : 'warn',
    outputLabel: outputActive.value ? `输出中 ${output.value.strength || 0}/${output.value.shock ? `${output.value.voltage}V` : '0V'}` : '输出归零',
    outputTone: outputActive.value ? 'danger' : 'ok',
    safetyLabel: safetyReady ? '安全门就绪' : (state.settings?.enabled === true ? '等待安全确认' : '控制未开启'),
    safetyTone: safetyReady ? 'ok' : 'warn',
    modelLabel: modelReady ? '模型已配置' : '模型待配置',
    modelTone: modelReady ? 'ok' : 'warn',
    blocker: firstBlocker || (!modelReady ? '模型尚未配置' : ''),
    repairTarget,
    repairText: repairTarget === 'settings' ? '打开设置修复' : repairTarget === 'devices' ? '查看设备状态' : '进入控制',
  };
});

function persist(key, value) {
  try { storage?.setItem(key, value); } catch (_) {}
}

async function navigate(view) {
  activeView.value = views.some((item) => item.key === view) ? view : 'xiaonian';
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

    <aside class="app-context-strip" aria-label="当前控制与安全状态" aria-live="polite">
      <span :data-tone="contextProjection.deviceTone"><Usb :size="15" /><em>设备</em><strong>{{ contextProjection.deviceLabel }}</strong></span>
      <span :data-tone="contextProjection.outputTone"><Gauge :size="15" /><em>输出</em><strong>{{ contextProjection.outputLabel }}</strong></span>
      <span :data-tone="contextProjection.safetyTone"><ShieldCheck :size="15" /><em>安全</em><strong>{{ contextProjection.safetyLabel }}</strong></span>
      <span :data-tone="contextProjection.modelTone"><Bot :size="15" /><em>模型</em><strong>{{ contextProjection.modelLabel }}</strong></span>
      <button v-if="contextProjection.blocker" type="button" class="app-context-strip__repair" @click="navigate(contextProjection.repairTarget)">
        {{ contextProjection.blocker }} · {{ contextProjection.repairText }}
      </button>
    </aside>

    <main ref="mainContent" class="native-shell__content" tabindex="-1">
      <CompanionView v-if="activeView === 'xiaonian'" @navigate="navigate" />
      <DeviceAccessView v-else-if="activeView === 'devices'" @navigate="navigate" />
      <ControlView v-else-if="activeView === 'control'" @navigate="navigate" />
      <PlaysView v-else-if="activeView === 'plays'" />
      <SettingsView v-else />
    </main>

    <button type="button" class="native-shell__mobile-stop" :disabled="state.stopBusy" @click="runtime.emergencyStop"><Pause :size="18" /><span>全部停止</span></button>
  </div>
</template>
