<script setup>
import { computed, ref } from 'vue';
import { Check, ChevronRight, CircleAlert, RefreshCw, ShieldCheck, Usb, WifiOff } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['navigate']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const guideOpen = ref(false);
const devices = computed(() => Array.isArray(state.devices) ? state.devices : []);
const selected = runtime.selectedDevice;
const onlineDevices = runtime.onlineDevices;
const output = computed(() => runtime.helpers.deviceOutput(selected.value));
const capabilities = computed(() => {
  const source = selected.value?.capabilities || selected.value?.bridgeCapabilities;
  return Array.isArray(source) ? source.map(String).slice(0, 8) : [];
});
const safetyReady = computed(() => (
  state.settings?.enabled === true
  && state.settings?.safetyConsentAccepted === true
));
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

function selectDevice(deviceId) {
  runtime.persistSelectedDevice(deviceId);
}

function capabilityLabel(capability) {
  return capabilityLabels[capability] || '扩展能力';
}
</script>

<template>
  <section class="native-page device-access" data-testid="device-access-view">
    <header class="native-page__header">
      <div><span>DEVICE</span><h1>设备</h1><p>{{ onlineDevices.length ? `${onlineDevices.length} 台设备在线` : '等待可用设备' }}</p></div>
      <button type="button" class="native-button" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="16" :class="{ spinning: state.refreshBusy }" />{{ state.refreshBusy ? '检查中' : '重新检查' }}</button>
    </header>

    <div class="device-access__layout">
      <aside class="device-access__list" aria-label="设备列表">
        <div class="device-access__list-head"><strong>我的设备</strong><span>{{ devices.length }}</span></div>
        <button v-for="device in devices" :key="device.id" type="button" :data-active="selected?.id === device.id" @click="selectDevice(device.id)">
          <i :data-tone="runtime.helpers.deviceOnline(device) ? 'ok' : 'idle'"><Usb :size="17" /></i>
          <span><strong>{{ runtime.helpers.deviceName(device) }}</strong><small>{{ runtime.helpers.deviceOnline(device) ? '在线' : '离线' }}</small></span>
          <ChevronRight :size="16" />
        </button>
        <div v-if="!devices.length" class="device-access__empty-list"><WifiOff :size="20" /><span>未发现设备</span></div>
        <button type="button" class="device-access__add" :aria-expanded="guideOpen" @click="guideOpen = !guideOpen"><span>接入新设备</span><ChevronRight :size="16" /></button>
      </aside>

      <section class="device-access__detail" aria-live="polite">
        <template v-if="selected">
          <header class="device-access__identity">
            <div class="device-access__device-icon"><Usb :size="24" /></div>
            <div><span>{{ selected.type || selected.deviceType || '智能设备' }}</span><h2>{{ runtime.helpers.deviceName(selected) }}</h2></div>
            <strong :data-tone="runtime.helpers.deviceOnline(selected) ? 'ok' : 'danger'"><i></i>{{ runtime.helpers.deviceOnline(selected) ? '已连接' : '未连接' }}</strong>
          </header>

          <div class="device-access__facts">
            <span><em>当前输出</em><strong>{{ output.strength || output.shock ? '运行中' : '全部归零' }}</strong></span>
            <span><em>安全状态</em><strong>{{ safetyReady ? '已准备' : '待确认' }}</strong></span>
            <span><em>控制保护</em><strong>{{ runtime.watchdog.value.label }}</strong></span>
          </div>

          <div class="device-access__capabilities">
            <h3>可用能力</h3>
            <div v-if="capabilities.length"><span v-for="capability in capabilities" :key="capability">{{ capabilityLabel(capability) }}</span></div>
            <p v-else>设备上线后会显示可用控制能力。</p>
          </div>

          <footer class="device-access__next">
            <div><ShieldCheck :size="20" /><span><strong>安全准备</strong><small>{{ safetyReady ? '控制开关与安全确认已完成' : '开始控制前需要检查安全设置' }}</small></span></div>
            <button type="button" class="native-button native-button--primary" @click="emit('navigate', safetyReady ? 'control' : 'settings')">{{ safetyReady ? '打开控制' : '检查设置' }}<ChevronRight :size="16" /></button>
          </footer>
        </template>

        <div v-else class="device-access__empty">
          <span><Usb :size="28" /></span>
          <h2>还没有可用设备</h2>
          <p>在设备主客户端完成接入后，回到这里重新检查。</p>
          <button type="button" class="native-button native-button--primary" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="16" />重新检查</button>
        </div>
      </section>
    </div>

    <section v-if="guideOpen" class="device-access__guide" aria-label="设备接入指引">
      <header><div><CircleAlert :size="19" /><span><strong>设备接入</strong><small>连接由设备主客户端完成</small></span></div><button type="button" aria-label="收起接入指引" @click="guideOpen = false">收起</button></header>
      <ol><li><i><Check :size="14" /></i><span>打开设备主客户端</span></li><li><i>2</i><span>完成设备配对与连接</span></li><li><i>3</i><span>返回小念并重新检查</span></li></ol>
    </section>
  </section>
</template>
