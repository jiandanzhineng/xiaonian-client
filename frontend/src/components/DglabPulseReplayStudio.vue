<script setup>
import { computed, ref, watch } from 'vue';
import { ArrowLeft, FileJson, Square, Upload, Zap } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';
import {
  dglabPulseLocalSummary,
  parseDglabPulseImport,
  summarizeDglabReplayPlan,
} from '../dglabReplay.mjs';

const emit = defineEmits(['close']);
defineProps({ embedded: { type: Boolean, default: false } });
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const inputRef = ref(null);
const selectedDeviceId = ref(state.selectedDeviceId || '');
const pulseText = ref(`{
  "name": "Pulse 文件安全预览样例",
  "channel": "A",
  "durationMs": 1200,
  "frequencyHz": 32,
  "samples": [0, 12, 18, 0]
}`);
const localPreview = ref(null);
const localError = ref('');
const replayArmed = ref(false);
const replayStatus = ref('');
const replayTone = ref('idle');

const dglabDevices = computed(() => state.devices.filter((device) => (
  runtime.helpers.deviceOnline(device)
  && runtime.helpers.supportsCapability(device, 'dglab.pulse')
)));
const selectedDevice = computed(() => dglabDevices.value.find((device) => runtime.helpers.deviceId(device) === selectedDeviceId.value) || null);
const imported = computed(() => state.dglabReplayImport || null);
const planSummary = computed(() => summarizeDglabReplayPlan(imported.value?.compiledReplay || {}));
const permission = computed(() => runtime.dglabReplayPermission(selectedDevice.value));
const blocker = computed(() => {
  if (!imported.value?.pulse) return '请先预览 Pulse 文件';
  if (!selectedDeviceId.value) return '请选择 DG-Lab 设备';
  const ownershipBlocker = runtime.waveformOwnershipBlocker('dglab');
  if (ownershipBlocker) return ownershipBlocker;
  return permission.value.reasons[0] || '';
});
const canPlay = computed(() => !blocker.value && !state.dglabReplayBusy && !state.outputBusy);
const badgeText = computed(() => {
  if (state.dglabReplayPlayback) return '播放中';
  if (replayArmed.value) return '待确认';
  if (imported.value?.pulse) return '已预览';
  return '先预览';
});
const importedTitle = computed(() => imported.value?.pulse?.name || localPreview.value?.name || '等待 DG-Lab pulse');
const importedSubtitle = computed(() => {
  if (imported.value?.pulse) return 'pulse 已通过后端预览检查';
  if (localPreview.value) return `${localPreview.value.channel} 通道 · ${localPreview.value.frameCount} 帧 · ${localPreview.value.durationLabel}`;
  return '粘贴 JSON 或选择文件，先检查格式再确认播放';
});

watch(dglabDevices, (devices) => {
  if (devices.some((device) => runtime.helpers.deviceId(device) === selectedDeviceId.value)) return;
  selectedDeviceId.value = runtime.helpers.deviceId(devices[0]);
}, { immediate: true });

watch([selectedDeviceId, imported], () => {
  replayArmed.value = false;
  if (!state.dglabReplayPlayback) replayStatus.value = '';
});

function updateLocalPreview() {
  try {
    const pulse = parseDglabPulseImport(pulseText.value);
    localPreview.value = dglabPulseLocalSummary(pulse);
    localError.value = '';
  } catch (error) {
    localPreview.value = null;
    localError.value = error?.message || 'Pulse 文件无法读取';
  }
}

async function previewPulse() {
  updateLocalPreview();
  if (localError.value) {
    replayStatus.value = localError.value;
    replayTone.value = 'warn';
    return;
  }
  const preview = await runtime.previewDglabPulseJson(pulseText.value);
  replayArmed.value = false;
  replayStatus.value = preview
    ? '预览已生成。再次点击确认按钮才会播放到设备。'
    : state.dglabReplayError || '预览失败';
  replayTone.value = preview ? 'ok' : 'warn';
}

async function choosePulseFile(event) {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  pulseText.value = await file.text();
  updateLocalPreview();
}

async function runReplayStep() {
  if (!canPlay.value) return;
  if (!replayArmed.value) {
    replayArmed.value = true;
    replayStatus.value = `已锁定本次预览：${planSummary.value.frameCount || localPreview.value?.frameCount || 0} 帧 · ${planSummary.value.durationLabel}。再次点击才会输出。`;
    replayTone.value = 'warn';
    return;
  }
  replayArmed.value = false;
  const result = await runtime.playDglabPulseReplay({ device: selectedDevice.value });
  replayStatus.value = result ? 'Pulse 文件正在播放，可随时停止或使用全局急停。' : 'Pulse 文件未开始。';
  replayTone.value = result ? 'ok' : 'warn';
}

async function stopReplay() {
  if (await runtime.stopDglabReplay()) {
    replayStatus.value = 'Pulse 文件已停止。';
    replayTone.value = 'ok';
  }
}

updateLocalPreview();
</script>

<template>
  <section class="ycy-replay dglab-replay" aria-label="Pulse 文件导入适配器">
    <header class="ycy-replay__head dglab-replay__head" :data-embedded="embedded ? 'true' : 'false'">
      <button v-if="!embedded" type="button" class="ycy-icon-button dglab-replay__back" title="返回联动" aria-label="返回联动" @click="emit('close')"><ArrowLeft :size="16" /></button>
      <div><span>FORMAT ADAPTER</span><strong>Pulse 文件导入</strong></div>
      <em :data-tone="state.dglabReplayPlayback ? 'ok' : replayTone">{{ badgeText }}</em>
    </header>

    <section class="ycy-replay__import dglab-replay__import" aria-label="导入 Pulse 文件">
      <label>
        <span><FileJson :size="13" />Pulse JSON 文件</span>
        <textarea v-model="pulseText" spellcheck="false" @blur="updateLocalPreview"></textarea>
      </label>
      <div class="ycy-replay__tools dglab-replay__tools">
        <input ref="inputRef" class="visually-hidden" type="file" accept=".json,application/json,text/plain" @change="choosePulseFile" />
        <button type="button" :disabled="state.dglabReplayBusy" @click="inputRef?.click()"><Upload :size="13" /><span>选择文件</span></button>
        <button type="button" class="ycy-replay__primary dglab-replay__primary" :disabled="state.dglabReplayBusy" @click="previewPulse">{{ state.dglabReplayBusy ? '检查中' : '检查并预览' }}</button>
      </div>
      <p v-if="localError" class="ycy-replay__note" data-tone="warn" role="alert">{{ localError }}</p>
    </section>

    <section class="ycy-replay__preview dglab-replay__preview" aria-label="Pulse 工程参数预览">
      <div class="ycy-replay__title">
        <div><strong>{{ importedTitle }}</strong><span>{{ importedSubtitle }}</span></div>
        <small>{{ planSummary.requiresPreview ? '预览后播放' : '等待预览' }}</small>
      </div>
      <div class="ycy-replay__metrics dglab-replay__metrics">
        <span><em>通道</em><strong>{{ localPreview?.channel || planSummary.channels.join('/') || '待定' }}</strong></span>
        <span><em>帧数</em><strong>{{ planSummary.frameCount || localPreview?.frameCount || 0 }}</strong></span>
        <span><em>脉冲频率</em><strong>{{ localPreview?.frequencyLabel || '待定 Hz' }}</strong></span>
        <span><em>帧间隔</em><strong>{{ localPreview?.frameIntervalLabel || '待定 ms/帧' }}</strong></span>
        <span><em>幅值范围</em><strong>{{ localPreview?.amplitudeLabel || '待定' }}</strong></span>
        <span><em>总时长</em><strong>{{ planSummary.durationMs ? planSummary.durationLabel : localPreview?.durationLabel || '待定' }}</strong></span>
      </div>
      <p class="ycy-replay__note">文件只负责波形内容；目标设备、权限和安全边界在播放时单独校验。</p>
    </section>

    <section class="ycy-replay__run dglab-replay__run" aria-label="确认播放">
      <label>
        <span>播放设备</span>
        <select v-model="selectedDeviceId" :disabled="state.dglabReplayBusy || Boolean(state.dglabReplayPlayback)" aria-label="DG-Lab 播放设备">
          <option value="">{{ dglabDevices.length ? '选择 DG-Lab 设备' : '没有在线 DG-Lab 设备' }}</option>
          <option v-for="device in dglabDevices" :key="runtime.helpers.deviceId(device)" :value="runtime.helpers.deviceId(device)">{{ runtime.helpers.deviceName(device) }}</option>
        </select>
      </label>
      <button type="button" class="ycy-replay__confirm dglab-replay__confirm" :data-confirm="replayArmed" :disabled="!canPlay || Boolean(state.dglabReplayPlayback)" :title="blocker || undefined" @click="runReplayStep">
        <span>{{ replayArmed ? 'CONFIRM' : 'PREVIEW' }}</span><strong>{{ replayArmed ? '确认播放' : '预览确认' }}</strong>
      </button>
      <button v-if="state.dglabReplayPlayback" type="button" class="ycy-replay__stop dglab-replay__stop" :disabled="state.dglabReplayBusy" @click="stopReplay"><Square :size="12" /><span>停止回放</span></button>
      <p v-if="replayStatus || blocker" :data-tone="replayTone" role="status" aria-live="polite">{{ replayStatus || blocker }}</p>
    </section>

    <section class="dglab-replay__safety" aria-label="播放安全说明">
      <Zap :size="13" />
      <span>播放前仍需设备在线、安全确认、DG-Lab 通道开启、有效保护与自动停止。</span>
    </section>
  </section>
</template>
