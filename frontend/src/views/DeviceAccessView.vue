<script setup>
import { computed, ref } from 'vue';
import {
  ChevronDown,
  ChevronRight,
  History,
  LockKeyhole,
  MessageCircleMore,
  RadioTower,
  RefreshCw,
  ShieldCheck,
  Usb,
  WifiOff,
} from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['navigate']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const devices = computed(() => Array.isArray(state.devices) ? state.devices : []);
const runtimeSelected = runtime.selectedDevice;
const onlineDevices = runtime.onlineDevices;
const offlineDevices = computed(() => devices.value.filter((device) => !runtime.helpers.deviceOnline(device)));
const explicitHistorySelection = ref('');
const selected = computed(() => {
  if (runtime.helpers.deviceOnline(runtimeSelected.value)) return runtimeSelected.value;
  if (deviceId(runtimeSelected.value) === explicitHistorySelection.value) return runtimeSelected.value;
  return onlineDevices.value[0] || null;
});
const output = computed(() => runtime.helpers.deviceOutput(selected.value));
const outputActive = computed(() => Object.values(output.value || {}).some((value) => (
  Number.isFinite(Number(value)) && Number(value) > 0
)));
const capabilities = computed(() => {
  const source = selected.value?.capabilities || selected.value?.bridgeCapabilities;
  return Array.isArray(source) ? source.map(String).slice(0, 8) : [];
});
const safetyReady = computed(() => (
  state.settings?.enabled === true
  && state.settings?.safetyConsentAccepted === true
));
const selectedOnline = computed(() => runtime.helpers.deviceOnline(selected.value));
const nextTarget = computed(() => (safetyReady.value ? 'control' : 'settings'));
const capabilityLabels = Object.freeze({
  strength: '震动',
  shock: '电压',
  pressure: '气压',
  reporting: '实时数据',
  'ycy.speed': 'YCY 速度',
  'ycy.mode': 'YCY 模式',
  'dglab.intensity': 'DG-Lab 强度',
  'dglab.pulse': 'DG-Lab 波形',
});

function selectDevice(device, { history = false } = {}) {
  const id = deviceId(device);
  explicitHistorySelection.value = history ? id : '';
  runtime.persistSelectedDevice(id);
}

function capabilityLabel(capability) {
  return capabilityLabels[capability] || '扩展能力';
}

function deviceId(device) {
  return runtime.helpers.deviceId(device);
}
</script>

<template>
  <section class="native-page device-access" data-testid="device-access-view">
    <header class="native-page__header">
      <div><span>来自主客户端</span><h1>已授权设备</h1><p>{{ onlineDevices.length ? `${onlineDevices.length} 台现在可用` : '当前没有在线设备' }}</p></div>
      <div class="device-access__toolbar">
        <button type="button" class="native-button" @click="emit('navigate', 'xiaonian')"><MessageCircleMore :size="16" />返回对话</button>
        <button type="button" class="native-button" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="16" :class="{ spinning: state.refreshBusy }" />{{ state.refreshBusy ? '同步中' : '同步状态' }}</button>
      </div>
    </header>

    <section class="device-access__ownership" aria-label="设备职责与同步状态">
      <div><LockKeyhole :size="19" /><span><small>设备连接</small><strong>由主客户端管理</strong></span></div>
      <div><ShieldCheck :size="19" /><span><small>小念权限</small><strong>状态读取与安全控制</strong></span></div>
      <div><RadioTower :size="19" /><span><small>同步状态</small><strong>{{ runtime.connection.value.label }}</strong></span></div>
    </section>

    <div v-if="devices.length" class="device-access__layout">
      <aside class="device-access__list" aria-label="已授权设备">
        <div class="device-access__list-head"><strong>现在可用</strong><span>{{ onlineDevices.length }}</span></div>
        <button v-for="device in onlineDevices" :key="deviceId(device)" type="button" :data-active="deviceId(selected) === deviceId(device)" @click="selectDevice(device)">
          <i data-tone="ok"><Usb :size="17" /></i>
          <span><strong>{{ runtime.helpers.deviceName(device) }}</strong><small>已连接</small></span>
          <ChevronRight :size="16" />
        </button>
        <div v-if="!onlineDevices.length" class="device-access__empty-list"><WifiOff :size="20" /><span>暂无在线设备</span></div>

        <details v-if="offlineDevices.length" class="device-access__history">
          <summary><History :size="16" /><span>历史授权</span><em>{{ offlineDevices.length }}</em><ChevronDown :size="15" /></summary>
          <button v-for="device in offlineDevices" :key="deviceId(device)" type="button" :data-active="deviceId(selected) === deviceId(device)" @click="selectDevice(device, { history: true })">
            <i><Usb :size="16" /></i>
            <span><strong>{{ runtime.helpers.deviceName(device) }}</strong><small>当前离线</small></span>
            <ChevronRight :size="15" />
          </button>
        </details>
        <p class="device-access__handoff">新设备的发现、配对与连接请在设备主客户端完成。</p>
      </aside>

      <section class="device-access__detail" aria-live="polite">
        <template v-if="selected">
          <header class="device-access__identity">
            <div class="device-access__device-icon"><Usb :size="24" /></div>
            <div><span>{{ selected.brand || selected.type || selected.deviceType || '智能设备' }}</span><h2>{{ runtime.helpers.deviceName(selected) }}</h2></div>
            <strong :data-tone="selectedOnline ? 'ok' : 'danger'"><i></i>{{ selectedOnline ? '已连接' : '当前离线' }}</strong>
          </header>

          <div class="device-access__facts">
            <span><em>授权范围</em><strong>小念安全控制</strong></span>
            <span><em>当前输出</em><strong>{{ outputActive ? '输出进行中' : '保持停止' }}</strong></span>
            <span><em>控制保护</em><strong>{{ runtime.watchdog.value.label }}</strong></span>
          </div>

          <div class="device-access__capabilities">
            <h3>可用能力</h3>
            <div v-if="capabilities.length"><span v-for="capability in capabilities" :key="capability">{{ capabilityLabel(capability) }}</span></div>
            <p v-else>设备上线后会显示可用控制能力。</p>
          </div>

          <footer class="device-access__next">
            <div><ShieldCheck :size="20" /><span><strong>安全状态</strong><small>{{ !selectedOnline ? '设备重新上线后才可控制' : safetyReady ? '控制开关与安全确认已完成' : '开始控制前需要检查安全设置' }}</small></span></div>
            <button type="button" class="native-button native-button--primary" :disabled="!selectedOnline" @click="emit('navigate', nextTarget)">{{ safetyReady ? '打开实时控制' : '检查安全设置' }}<ChevronRight :size="16" /></button>
          </footer>
        </template>

        <div v-else class="device-access__empty">
          <span><Usb :size="28" /></span>
          <h2>选择一台已授权设备</h2>
          <p>小念会显示它的实时状态、可用能力与安全控制条件。</p>
        </div>
      </section>
    </div>

    <section v-else class="device-access__empty device-access__empty--page" aria-live="polite">
      <span><WifiOff :size="28" /></span>
      <h2>暂无已授权设备</h2>
      <p>请先在设备主客户端完成发现、配对与连接，授权结果会在这里同步。</p>
      <div><button type="button" class="native-button" @click="emit('navigate', 'xiaonian')"><MessageCircleMore :size="16" />返回对话</button><button type="button" class="native-button native-button--primary" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="16" :class="{ spinning: state.refreshBusy }" />{{ state.refreshBusy ? '同步中' : '同步授权状态' }}</button></div>
    </section>
  </section>
</template>
