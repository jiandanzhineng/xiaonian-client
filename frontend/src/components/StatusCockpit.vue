<script setup>
import { computed } from 'vue';
import { ListChecks, RadioTower } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

defineProps({ activePanel: { type: String, default: '' } });
const emit = defineEmits(['toggle']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;

const device = runtime.selectedDevice;
const output = computed(() => runtime.helpers.deviceOutput(device.value));
const source = computed(() => ({
  ...(device.value?.properties || {}),
  ...(device.value?.data || {}),
  ...(device.value?.state || {}),
  ...(device.value?.nativeState || {}),
}));

function finite(keys) {
  for (const key of keys) {
    const value = Number(source.value[key]);
    if (Number.isFinite(value)) return Math.max(0, value);
  }
  return 0;
}

const pressure = computed(() => finite(['pressure', 'sphincterPressure', 'pressure0', 'airPressure']));
const tiptoe = computed(() => finite(['tiptoePressure', 'pressure1']));
const selectedOnline = computed(() => runtime.helpers.deviceOnline(device.value));
const deviceLabel = computed(() => device.value ? runtime.helpers.deviceName(device.value) : '等待设备');
const outputTone = computed(() => output.value.strength > 0 || output.value.shock ? 'warn' : selectedOnline.value ? 'ok' : 'idle');
const sensorTone = computed(() => pressure.value > 0 || tiptoe.value > 0 ? 'ok' : selectedOnline.value ? 'idle' : 'warn');
const modelReady = computed(() => runtime.aiReady.value === true);
const modelTone = computed(() => modelReady.value ? 'ok' : 'warn');
const modelLabel = computed(() => modelReady.value ? '模型已配置' : '模型待配置');
const modelShortLabel = computed(() => modelReady.value ? '已配置' : '待配置');
const modelHint = computed(() => state.settings?.deepseekConfigured ? '语言模型就绪' : '打开设置修复');

function meter(value, maximum) {
  return Math.min(1, Math.max(0, Number(value || 0) / Math.max(1, Number(maximum || 100))));
}
</script>

<template>
  <section class="flow-dashboard" data-layout="compact-global-spine" role="status" aria-live="polite" aria-label="当前设备接入状态" data-testid="status-cockpit">
    <span class="flow-dashboard__glass-band" aria-hidden="true"></span>
    <div class="flow-dashboard__now">
      <span class="flow-dashboard__pulse" :data-tone="runtime.connection.value.tone" aria-hidden="true"></span>
      <div class="flow-dashboard__copy"><strong>{{ state.status?.gatewayReachable ? '小念正在陪伴' : '等待主客户端' }}</strong><em>{{ runtime.automationLabel.value }}</em></div>
      <button type="button" class="flow-dashboard__device-pill" :data-tone="selectedOnline ? 'ok' : 'warn'" :data-open="activePanel === 'device'" @click="emit('toggle', 'device')">{{ deviceLabel }}</button>
    </div>

    <button type="button" class="flow-dashboard__tile flow-dashboard__tile--bars" :data-tone="outputTone" :data-open="activePanel === 'output'" @click="emit('toggle', 'output')">
      <span>输出</span>
      <div class="flow-dashboard__battery-pair" aria-label="输出通道">
        <i><small>震</small><b><em :style="{ transform: `scaleY(${meter(output.strength, state.settings?.strengthMax || 255)})` }"></em></b><strong>{{ output.strength }}</strong></i>
        <i><small>电</small><b><em :style="{ transform: `scaleY(${output.shock ? 1 : 0})` }"></em></b><strong>{{ output.voltage }}</strong></i>
      </div>
      <em>{{ output.strength || output.shock ? '设备响应中' : '当前归零' }}</em>
    </button>

    <button type="button" class="flow-dashboard__tile flow-dashboard__tile--sensor" :data-tone="sensorTone" :data-open="activePanel === 'sensor'" @click="emit('toggle', 'sensor')">
      <span>感应</span>
      <div class="flow-dashboard__battery-pair" aria-label="感应通道">
        <i><small>压</small><b><em :style="{ transform: `scaleY(${meter(pressure, 100)})` }"></em></b><strong>{{ runtime.helpers.formatMetricValue(pressure) }}</strong></i>
        <i><small>踮</small><b><em :style="{ transform: `scaleY(${meter(tiptoe, 100)})` }"></em></b><strong>{{ runtime.helpers.formatMetricValue(tiptoe) }}</strong></i>
      </div>
      <em>{{ pressure || tiptoe ? '读数更新中' : '等待读数' }}</em>
    </button>

    <button type="button" class="flow-dashboard__tile" :data-tone="state.settings?.safetyConsentAccepted ? 'ok' : 'warn'" :data-open="activePanel === 'safety'" @click="emit('toggle', 'safety')">
      <span>安全</span>
      <strong class="flow-dashboard__safety-values"><i>震{{ state.settings?.strengthMax ?? '—' }}</i><i>电{{ state.settings?.voltageMax ?? '—' }}</i></strong>
      <em>{{ state.settings?.safetyConsentAccepted ? '边界已确认' : '等待确认' }}</em>
    </button>

    <button type="button" class="flow-dashboard__tile" :data-tone="modelTone" :data-open="activePanel === 'model'" @click="emit('toggle', 'model')">
      <span>模型</span>
      <strong class="flow-dashboard__model-value"><span>{{ modelLabel }}</span><span>{{ modelShortLabel }}</span></strong>
      <em>{{ modelHint }}</em>
    </button>

    <div class="flow-dashboard__actions" aria-label="常用操作">
      <button type="button" class="flow-dashboard__ghost" :data-open="activePanel === 'bridge'" title="查看主客户端链路" aria-label="查看主客户端链路" @click="emit('toggle', 'bridge')"><RadioTower :size="13" /><span>链路</span></button>
      <button type="button" class="flow-dashboard__ghost" :data-open="activePanel === 'commands'" title="查看指令记录" aria-label="查看指令记录" @click="emit('toggle', 'commands')"><ListChecks :size="13" /><span>记录</span></button>
    </div>
  </section>
</template>
