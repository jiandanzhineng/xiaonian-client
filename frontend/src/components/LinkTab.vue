<script setup>
import { computed, ref } from 'vue';
import SettingsPanel from './SettingsPanel.vue';
import WaveformStudio from './WaveformStudio.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const view = ref('overview');
const adapterSummaryLine = computed(() => state.devicesFresh
  ? `${state.devices.length} 个设备 · ${runtime.onlineDevices.value.length} 在线`
  : '设备能力尚未确认');
const adapterCoverageLine = computed(() => state.devicesFresh ? '适配器状态已读取' : '适配器状态');
const gameAdapterLine = computed(() => state.game?.running ? '玩法正在运行' : '玩法插件');

function outputCapabilities(device) {
  return (device?.capabilities || device?.bridgeCapabilities || []).filter((item) => ['strength', 'shock', 'waveform'].includes(item)).length;
}
</script>

<template>
  <section class="xn-tab xn-tab--link" aria-label="小念设备联动">
    <WaveformStudio v-if="view === 'waveform'" @close="view = 'overview'" />
    <SettingsPanel v-else-if="view === 'settings'" @close="view = 'overview'" />
    <template v-else>
      <div class="xn-link-card">
        <div>
          <strong>多设备联动</strong>
          <span>{{ adapterSummaryLine }}</span>
        </div>
        <button type="button" :disabled="state.refreshBusy" @click="runtime.refresh()">{{ state.refreshBusy ? '扫描中' : '扫描能力' }}</button>
      </div>

      <div v-if="state.devices.length" class="xn-chip-row">
        <span v-for="device in state.devices.slice(0, 4)" :key="runtime.helpers.deviceId(device)">
          {{ device.type || runtime.helpers.deviceName(device) }} · {{ outputCapabilities(device) }}输出
        </span>
      </div>

      <div class="xn-chip-row xn-chip-row--compact">
        <button type="button" disabled>{{ adapterCoverageLine }}</button>
        <button type="button" disabled>第三方桥未接入</button>
        <button type="button" disabled>{{ gameAdapterLine }}</button>
      </div>

      <div class="xn-link-card">
        <div><strong>输出预演</strong><span>安全上限与联动共用同一后端</span></div>
        <button type="button" @click="view = 'settings'">安全设置</button>
      </div>

      <div class="xn-link-card xn-link-card--wave">
        <div><strong>波形工作区</strong><span>曲线、推荐、导入与低强度试用</span></div>
        <button type="button" @click="view = 'waveform'">打开</button>
      </div>
    </template>
  </section>
</template>
