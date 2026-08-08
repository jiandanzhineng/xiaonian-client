<script setup>
import { computed, ref, watch } from 'vue';
import { ArrowLeft, FileJson, Play, Square, Upload } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';
import {
  parseYcyRecordingImport,
  summarizeYcyReplayPlan,
  ycyRecordingLocalSummary,
} from '../ycyReplay.mjs';

const emit = defineEmits(['close']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const inputRef = ref(null);
const selectedDeviceId = ref(state.selectedDeviceId || '');
const recordingText = ref(`{
  "name": "YCY 安全预览样例",
  "channels": ["A"],
  "events": [
    { "atMs": 0, "channel": "A", "speedRaw": 6, "durationMs": 400 },
    { "atMs": 450, "channel": "A", "speedRaw": 0 },
    { "atMs": 650, "channel": "A", "mode": 2, "durationMs": 350 },
    { "atMs": 1100, "channel": "A", "mode": 0 }
  ]
}`);
const localPreview = ref(null);
const localError = ref('');
const replayArmed = ref(false);
const replayStatus = ref('');
const replayTone = ref('idle');

function formatPauseRemaining(remainingMs) {
  const boundedMs = Math.max(0, Math.min(60_000, Math.round(Number(remainingMs) || 0)));
  if (boundedMs <= 0) return '状态确认中';
  if (boundedMs < 60_000) return `${Math.max(1, Math.ceil(boundedMs / 1000))} 秒`;
  return '1 分钟';
}

const ycyDevices = computed(() => state.devices.filter((device) => (
  runtime.helpers.deviceOnline(device)
  && (runtime.helpers.supportsCapability(device, 'ycy.speed') || runtime.helpers.supportsCapability(device, 'ycy.mode'))
)));
const selectedDevice = computed(() => ycyDevices.value.find((device) => runtime.helpers.deviceId(device) === selectedDeviceId.value) || null);
const imported = computed(() => state.ycyReplayImport || null);
const planSummary = computed(() => summarizeYcyReplayPlan(imported.value?.compiledReplay || {}));
const permission = computed(() => runtime.ycyReplayPermission(selectedDevice.value));
const ycyPause = computed(() => {
  const pause = state.status?.ycyPause || {};
  return {
    paused: pause.paused === true,
    remainingLabel: formatPauseRemaining(pause.remainingMs),
  };
});
const blocker = computed(() => {
  if (!imported.value?.recording?.id) return '请先导入录制';
  if (!selectedDeviceId.value) return '请选择 YCY 设备';
  if (ycyPause.value.paused) return 'YCY/Yokonex 定时暂停中';
  return permission.value.reasons[0] || '';
});
const canPlay = computed(() => !blocker.value && !state.ycyReplayBusy && !state.outputBusy);
const badgeText = computed(() => {
  if (ycyPause.value.paused) return '暂停中';
  if (state.ycyReplayPlayback) return '播放中';
  if (replayArmed.value) return '待确认';
  if (imported.value?.recording) return '已预览';
  return '先导入';
});
const badgeTone = computed(() => (ycyPause.value.paused ? 'warn' : replayTone.value));
const importedTitle = computed(() => imported.value?.recording?.name || localPreview.value?.name || '等待 YCY 录制');
const importedSubtitle = computed(() => {
  if (imported.value?.recording) return '第一方录制已通过后端检查';
  if (localPreview.value) return `${localPreview.value.eventCount} 个事件 · ${localPreview.value.durationLabel}`;
  return '粘贴 JSON 或选择文件，导入后才会出现确认播放';
});
const recentRecordings = computed(() => Array.isArray(state.ycyMappings?.recordings) ? state.ycyMappings.recordings.slice(-4).reverse() : []);

watch(ycyDevices, (devices) => {
  if (devices.some((device) => runtime.helpers.deviceId(device) === selectedDeviceId.value)) return;
  selectedDeviceId.value = runtime.helpers.deviceId(devices[0]);
}, { immediate: true });

watch([selectedDeviceId, imported], () => {
  replayArmed.value = false;
  if (!state.ycyReplayPlayback) replayStatus.value = '';
});

function updateLocalPreview() {
  try {
    const recording = parseYcyRecordingImport(recordingText.value);
    localPreview.value = ycyRecordingLocalSummary(recording);
    localError.value = '';
  } catch (error) {
    localPreview.value = null;
    localError.value = error?.message || '录制 JSON 无法读取';
  }
}

async function importRecording() {
  updateLocalPreview();
  if (localError.value) {
    replayStatus.value = localError.value;
    replayTone.value = 'warn';
    return;
  }
  const importedRecording = await runtime.importYcyRecordingJson(recordingText.value);
  replayArmed.value = false;
  replayStatus.value = importedRecording
    ? '预览已生成。再次点击确认按钮才会播放到设备。'
    : state.ycyReplayError || '导入失败';
  replayTone.value = importedRecording ? 'ok' : 'warn';
}

async function chooseRecordingFile(event) {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  recordingText.value = await file.text();
  updateLocalPreview();
}

async function runReplayStep() {
  if (!canPlay.value) return;
  if (!replayArmed.value) {
    replayArmed.value = true;
    replayStatus.value = `已锁定本次预览：${planSummary.value.actionCount} 个动作 · ${planSummary.value.durationLabel}。再次点击才会输出。`;
    replayTone.value = 'warn';
    return;
  }
  replayArmed.value = false;
  const result = await runtime.playYcyReplay({ device: selectedDevice.value });
  replayStatus.value = result ? 'YCY 回放正在播放，可随时停止或使用全局急停。' : 'YCY 回放未开始。';
  replayTone.value = result ? 'ok' : 'warn';
}

async function stopReplay() {
  if (await runtime.stopYcyReplay()) {
    replayStatus.value = 'YCY 回放已停止。';
    replayTone.value = 'ok';
  }
}

function loadRecent(recording) {
  recordingText.value = JSON.stringify({
    id: recording.id,
    name: recording.name,
    channels: recording.channels,
    durationMs: recording.durationMs,
    events: recording.events,
  }, null, 2);
  updateLocalPreview();
}

updateLocalPreview();
</script>

<template>
  <section class="ycy-replay" aria-label="YCY 录制回放">
    <header class="ycy-replay__head">
      <button type="button" class="ycy-icon-button" title="返回联动" aria-label="返回联动" @click="emit('close')"><ArrowLeft :size="16" /></button>
      <div><span>YCY REPLAY</span><strong>录制回放</strong></div>
      <em :data-tone="badgeTone">{{ badgeText }}</em>
    </header>

    <section v-if="ycyPause.paused" class="ycy-replay__pause" role="status" aria-live="polite">
      <strong>定时暂停中</strong>
      <span><em>{{ ycyPause.remainingLabel }}</em> 后解除；不会自动恢复输出，请重新确认播放。</span>
    </section>

    <section class="ycy-replay__import" aria-label="导入 YCY 录制">
      <label>
        <span><FileJson :size="13" />录制 JSON</span>
        <textarea v-model="recordingText" spellcheck="false" @blur="updateLocalPreview"></textarea>
      </label>
      <div class="ycy-replay__tools">
        <input ref="inputRef" class="visually-hidden" type="file" accept=".json,application/json,text/plain" @change="chooseRecordingFile" />
        <button type="button" :disabled="state.ycyReplayBusy" @click="inputRef?.click()"><Upload :size="13" /><span>选择文件</span></button>
        <button type="button" class="ycy-replay__primary" :disabled="state.ycyReplayBusy" @click="importRecording">{{ state.ycyReplayBusy ? '导入中' : '导入并预览' }}</button>
      </div>
      <p v-if="localError" class="ycy-replay__note" data-tone="warn" role="alert">{{ localError }}</p>
    </section>

    <section class="ycy-replay__preview" aria-label="回放预览">
      <div class="ycy-replay__title">
        <div><strong>{{ importedTitle }}</strong><span>{{ importedSubtitle }}</span></div>
        <small>{{ planSummary.requiresPreview ? '预览后播放' : '等待预览' }}</small>
      </div>
      <div class="ycy-replay__metrics">
        <span><em>动作</em><strong>{{ planSummary.actionCount || localPreview?.eventCount || 0 }}</strong></span>
        <span><em>通道</em><strong>{{ (planSummary.channels.length ? planSummary.channels : localPreview?.channels || []).join('/') || '待定' }}</strong></span>
        <span><em>能力</em><strong>{{ planSummary.capabilityLabels.join('/') || '速度' }}</strong></span>
        <span><em>时长</em><strong>{{ planSummary.durationMs ? planSummary.durationLabel : localPreview?.durationLabel || '待定' }}</strong></span>
      </div>
      <p class="ycy-replay__note">第一方录制只在小念后端编译成安全动作；真实连接、BLE 与设备发现仍由主客户端负责。</p>
    </section>

    <section class="ycy-replay__run" aria-label="确认播放">
      <label>
        <span>播放设备</span>
        <select v-model="selectedDeviceId" :disabled="state.ycyReplayBusy || Boolean(state.ycyReplayPlayback)" aria-label="YCY 播放设备">
          <option value="">{{ ycyDevices.length ? '选择 YCY 设备' : '没有在线 YCY 设备' }}</option>
          <option v-for="device in ycyDevices" :key="runtime.helpers.deviceId(device)" :value="runtime.helpers.deviceId(device)">{{ runtime.helpers.deviceName(device) }}</option>
        </select>
      </label>
      <button type="button" class="ycy-replay__confirm" :data-confirm="replayArmed" :disabled="!canPlay || Boolean(state.ycyReplayPlayback)" :title="blocker || undefined" @click="runReplayStep">
        <span>{{ replayArmed ? 'CONFIRM' : 'PREVIEW' }}</span><strong>{{ replayArmed ? '确认播放' : '预览确认' }}</strong>
      </button>
      <button v-if="state.ycyReplayPlayback" type="button" class="ycy-replay__stop" :disabled="state.ycyReplayBusy" @click="stopReplay"><Square :size="12" /><span>停止回放</span></button>
      <p v-if="replayStatus || blocker" :data-tone="replayTone" role="status">{{ replayStatus || blocker }}</p>
    </section>

    <section v-if="recentRecordings.length" class="ycy-replay__recent" aria-label="最近导入">
      <span>最近导入</span>
      <button v-for="recording in recentRecordings" :key="recording.id" type="button" @click="loadRecent(recording)">
        <Play :size="12" /><strong>{{ recording.name }}</strong><em>{{ recording.events?.length || 0 }} 事件</em>
      </button>
    </section>
  </section>
</template>
