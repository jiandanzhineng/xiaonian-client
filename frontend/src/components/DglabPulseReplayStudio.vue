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
const props = defineProps({
  embedded: { type: Boolean, default: false },
  intakeOnly: { type: Boolean, default: false },
});
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const inputRef = ref(null);
const fileName = ref('');
const selectedDeviceId = ref(state.selectedDeviceId || '');
const pulseText = ref('');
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
  if (!imported.value?.pulse) return '请先加入波形文件';
  if (!selectedDeviceId.value) return '请选择 DG-Lab 设备';
  const ownershipBlocker = runtime.waveformOwnershipBlocker('dglab');
  if (ownershipBlocker) return ownershipBlocker;
  return permission.value.reasons[0] || '';
});
const canPlay = computed(() => !blocker.value && !state.dglabReplayBusy && !state.outputBusy);
const badgeText = computed(() => {
  if (props.intakeOnly) {
    if (imported.value?.pulse) return '已加入';
    if (localPreview.value || pulseText.value.trim()) return '待加入';
    return '等待文件';
  }
  if (state.dglabReplayPlayback) return '播放中';
  if (replayArmed.value) return '待确认';
  if (imported.value?.pulse) return '已预览';
  if (localPreview.value || pulseText.value.trim()) return '待加入';
  return '等待文件';
});
const importedTitle = computed(() => imported.value?.pulse?.name || localPreview.value?.name || fileName.value || '还没有选择文件');
const importedSubtitle = computed(() => {
  if (imported.value?.pulse) return '已经加入当前时间线，可以继续调节强弱、速度和设备轨道';
  if (localPreview.value) return `${localPreview.value.channel} 通道 · ${localPreview.value.frameCount} 个变化 · ${localPreview.value.durationLabel}`;
  if (pulseText.value.trim()) return '内容已读取，加入后会在上方生成可视时间线';
  return '支持 .pulse 与 .json，设备品牌不影响波形归档';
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
  const value = pulseText.value.trim();
  if (!value) {
    localPreview.value = null;
    localError.value = '';
    return;
  }
  if (/^Dungeonlab\+pulse:/i.test(value)) {
    localPreview.value = null;
    localError.value = '';
    return;
  }
  try {
    const pulse = parseDglabPulseImport(value);
    localPreview.value = dglabPulseLocalSummary(pulse);
    localError.value = '';
  } catch (error) {
    localPreview.value = null;
    localError.value = error?.message || '这个波形文件暂时无法读取';
  }
}

async function previewPulse() {
  if (/^Dungeonlab\+pulse:/i.test(pulseText.value.trim())) {
    const imported = await runtime.importPulseWaveform({ name: '导入波形', content: pulseText.value });
    const waveform = state.waveforms.find((item) => item.id === state.selectedWaveformId) || null;
    localPreview.value = imported && waveform
      ? dglabPulseLocalSummary({ ...waveform, durationMs: waveform.playback?.durationMs })
      : null;
    replayArmed.value = false;
    replayStatus.value = imported ? '文件已归一化并加入时间线。' : '文件导入失败。';
    replayTone.value = imported ? 'ok' : 'warn';
    return;
  }
  updateLocalPreview();
  if (localError.value) {
    replayStatus.value = localError.value;
    replayTone.value = 'warn';
    return;
  }
  const preview = await runtime.previewDglabPulseJson(pulseText.value);
  replayArmed.value = false;
  replayStatus.value = preview
    ? props.intakeOnly ? '预览已生成。加入后继续在统一时间线选择设备。' : '预览已生成。再次点击确认按钮才会播放到设备。'
    : state.dglabReplayError || '预览失败';
  replayTone.value = preview ? 'ok' : 'warn';
}

async function choosePulseFile(event) {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  fileName.value = file.name;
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
  replayStatus.value = result ? '导入波形正在播放，可随时停止或使用全局急停。' : '导入波形未开始。';
  replayTone.value = result ? 'ok' : 'warn';
}

async function stopReplay() {
  if (await runtime.stopDglabReplay()) {
    replayStatus.value = '导入波形已停止。';
    replayTone.value = 'ok';
  }
}

updateLocalPreview();
</script>

<template>
  <section class="ycy-replay dglab-replay" aria-label="波形文件导入">
    <header class="ycy-replay__head dglab-replay__head" :data-embedded="props.embedded ? 'true' : 'false'">
      <button v-if="!props.embedded" type="button" class="ycy-icon-button dglab-replay__back" title="返回联动" aria-label="返回联动" @click="emit('close')"><ArrowLeft :size="16" /></button>
      <div><span>FILE INTAKE</span><strong>导入波形</strong></div>
      <em :data-tone="state.dglabReplayPlayback ? 'ok' : replayTone">{{ badgeText }}</em>
    </header>

    <section class="ycy-replay__import dglab-replay__import" aria-label="导入波形文件">
      <button type="button" class="dglab-replay__file" :data-ready="pulseText.trim() ? 'true' : 'false'" :disabled="state.dglabReplayBusy" @click="inputRef?.click()">
        <Upload :size="20" />
        <span><strong>{{ fileName || '选择波形文件' }}</strong><small>.pulse 或 .json</small></span>
        <em>{{ fileName ? '重新选择' : '浏览' }}</em>
      </button>
      <div class="ycy-replay__tools dglab-replay__tools">
        <input ref="inputRef" class="visually-hidden" type="file" accept=".pulse,.json,application/json,text/plain" @change="choosePulseFile" />
        <button type="button" class="ycy-replay__primary dglab-replay__primary" :disabled="state.dglabReplayBusy || state.waveformBusy || !pulseText.trim()" @click="previewPulse">{{ state.dglabReplayBusy || state.waveformBusy ? '处理中' : '加入时间线' }}</button>
      </div>
      <details class="dglab-replay__paste">
        <summary><FileJson :size="13" /><span>粘贴文件内容</span></summary>
        <label><span>JSON 或 Pulse 文本</span><textarea v-model="pulseText" spellcheck="false" placeholder="在这里粘贴波形文件内容" @blur="updateLocalPreview"></textarea></label>
      </details>
      <p v-if="localError" class="ycy-replay__note" data-tone="warn" role="alert">{{ localError }}</p>
    </section>

    <section class="ycy-replay__preview dglab-replay__preview" aria-label="波形文件预览">
      <div class="ycy-replay__title">
        <div><strong>{{ importedTitle }}</strong><span>{{ importedSubtitle }}</span></div>
        <small>{{ imported?.pulse ? '已加入' : localPreview || pulseText.trim() ? '准备加入' : '等待波形' }}</small>
      </div>
      <div class="dglab-replay__friendly-metrics">
        <span><em>轨道</em><strong>{{ localPreview?.channel || planSummary.channels.join('/') || '—' }}</strong></span>
        <span><em>变化</em><strong>{{ planSummary.frameCount || localPreview?.frameCount || 0 }} 个</strong></span>
        <span><em>时长</em><strong>{{ planSummary.durationMs ? planSummary.durationLabel : localPreview?.durationLabel || '—' }}</strong></span>
      </div>
      <details class="dglab-replay__engineering">
        <summary><span>文件技术信息</span><small>适配或排错时查看</small></summary>
        <div class="ycy-replay__metrics dglab-replay__metrics">
          <span><em>通道</em><strong>{{ localPreview?.channel || planSummary.channels.join('/') || '待定' }}</strong></span>
          <span><em>帧数</em><strong>{{ planSummary.frameCount || localPreview?.frameCount || 0 }}</strong></span>
          <span><em>脉冲频率</em><strong>{{ localPreview?.frequencyLabel || '待定 Hz' }}</strong></span>
          <span><em>帧间隔</em><strong>{{ localPreview?.frameIntervalLabel || '待定 ms/帧' }}</strong></span>
          <span><em>幅值范围</em><strong>{{ localPreview?.amplitudeLabel || '待定' }}</strong></span>
          <span><em>总时长</em><strong>{{ planSummary.durationMs ? planSummary.durationLabel : localPreview?.durationLabel || '待定' }}</strong></span>
        </div>
      </details>
      <p class="ycy-replay__note">文件只提供波形。加入后由同一个时间线选择设备并检查兼容性。</p>
    </section>

    <div v-if="!props.intakeOnly" class="source-compatibility">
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
    </div>
  </section>
</template>
