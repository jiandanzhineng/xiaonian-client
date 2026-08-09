<script setup>
import { computed, ref, watch } from 'vue';
import { ArrowLeft, Check, RefreshCw, Search, Upload, WandSparkles } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';
import { createWaveformPresentation, filterWaveformsByBodyPart } from '../waveformPresentation.mjs';

const emit = defineEmits(['close']);
defineProps({ embedded: { type: Boolean, default: false } });
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const query = ref('');
const bodyPart = ref('');
const creatorOpen = ref(false);
const creatorPrompt = ref('轻量、清晰、有呼吸感的陪伴节奏');
const draftWaveform = ref(null);
const draftUnsaved = computed(() => Boolean(draftWaveform.value));
const pulseInputRef = ref(null);
const selectedDeviceId = ref(state.selectedDeviceId || '');
const trialIntensity = ref(8);
const trialDurationMs = ref(2000);
const previewReady = ref(false);
const trialStatus = ref('');
const trialTone = ref('idle');
const lastExecution = ref(null);

const visibleWaveforms = computed(() => filterWaveformsByBodyPart(state.waveforms, bodyPart.value));
const selectedWaveform = computed(() => (
  draftWaveform.value
  ||
  visibleWaveforms.value.find((waveform) => waveform.id === state.selectedWaveformId)
  || visibleWaveforms.value[0]
  || null
));
const presentation = computed(() => createWaveformPresentation(selectedWaveform.value));
const waveformDevices = computed(() => state.devices.filter((device) => (
  runtime.helpers.deviceOnline(device) && runtime.helpers.supportsCapability(device, 'strength')
)));
const trialDevice = computed(() => waveformDevices.value.find((device) => runtime.helpers.deviceId(device) === selectedDeviceId.value) || null);
const maximumIntensity = computed(() => Math.max(1, Math.min(15, Number(state.settings?.strengthMax) || 15)));
const permission = computed(() => runtime.outputPermission('strength', trialDevice.value));
const trialBlocker = computed(() => {
  if (!selectedWaveform.value) return '未选择波形';
  if (draftUnsaved.value) return '请先保存候选波形';
  if (!selectedDeviceId.value) return '请选择试用设备';
  const ownershipBlocker = runtime.waveformOwnershipBlocker('waveform');
  if (ownershipBlocker) return ownershipBlocker;
  return permission.value.reasons[0] || '';
});
const canRunTrial = computed(() => !trialBlocker.value && !state.outputBusy && !state.waveformBusy);
const canRate = computed(() => Boolean(lastExecution.value));
const trialBadge = computed(() => trialTone.value === 'ok' ? '已试用' : previewReady.value ? '待确认' : '预览优先');
const trialButtonText = computed(() => {
  if (!selectedDeviceId.value) return '选择波形设备';
  return previewReady.value ? `确认 ${trialIntensity.value}% · ${trialDurationMs.value / 1000}秒` : '准备低强度试用';
});
const selectedSubtitle = computed(() => {
  const waveform = selectedWaveform.value;
  if (!waveform) return '选择推荐或导入 .pulse';
  const labels = waveform.labels || {};
  const tags = labels.moodTags || waveform.tags || [];
  return tags.length ? tags.join(' · ') : `${waveform.samples?.length || 0} 个采样点`;
});

watch([selectedWaveform, selectedDeviceId, trialIntensity, trialDurationMs], invalidatePreview);
watch(waveformDevices, (devices) => {
  if (devices.some((device) => runtime.helpers.deviceId(device) === selectedDeviceId.value)) return;
  selectedDeviceId.value = runtime.helpers.deviceId(devices[0]);
}, { immediate: true });
watch(maximumIntensity, (maximum) => {
  trialIntensity.value = Math.min(maximum, Math.max(1, trialIntensity.value));
}, { immediate: true });

function invalidatePreview() {
  previewReady.value = false;
  lastExecution.value = null;
  trialStatus.value = '';
  trialTone.value = 'idle';
}

function selectWaveform(waveform) {
  draftWaveform.value = null;
  state.selectedWaveformId = waveform.id;
  trialIntensity.value = Math.min(maximumIntensity.value, Math.max(1, Number(waveform.safety?.recommendedMaxIntensity || waveform.recommendedMaxIntensity || 8)));
  if ([1000, 2000, 3000].includes(Number(waveform.playback?.durationMs || waveform.durationMs))) {
    trialDurationMs.value = Number(waveform.playback?.durationMs || waveform.durationMs);
  }
  invalidatePreview();
}

async function searchWaveforms() {
  draftWaveform.value = null;
  const selectionChanged = await runtime.loadWaveforms(query.value);
  if (selectionChanged) invalidatePreview();
  if (selectedWaveform.value) state.selectedWaveformId = selectedWaveform.value.id;
}

function changeBodyPart() {
  draftWaveform.value = null;
  if (selectedWaveform.value) state.selectedWaveformId = selectedWaveform.value.id;
  invalidatePreview();
}

async function generateDraft() {
  const draft = await runtime.createWaveformDraft({
    prompt: creatorPrompt.value,
    name: '',
    intensity: Math.max(5, trialIntensity.value),
    points: 32,
  });
  if (draft) {
    draftWaveform.value = draft;
    state.selectedWaveformId = draft.id || '';
    trialIntensity.value = Math.min(maximumIntensity.value, Math.max(1, Number(draft.safety?.recommendedMaxIntensity || 8)));
    creatorPrompt.value = '';
    creatorOpen.value = false;
    invalidatePreview();
  }
}

async function saveDraft() {
  const saved = await runtime.saveWaveformDraft(draftWaveform.value);
  if (!saved) return;
  draftWaveform.value = null;
  state.selectedWaveformId = saved.id;
  invalidatePreview();
}

async function importPulseFile(event) {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const saved = await runtime.importPulseWaveform({
    name: file.name.replace(/\.pulse$/i, ''),
    content: await file.text(),
    bodyPart: bodyPart.value,
  });
  if (saved) {
    invalidatePreview();
  }
}

async function runTrialStep() {
  if (!canRunTrial.value) return;
  if (!previewReady.value) {
    previewReady.value = true;
    trialStatus.value = `已锁定本次预览：${trialIntensity.value}% · ${trialDurationMs.value / 1000}秒。再次点击才会输出。`;
    trialTone.value = 'warn';
    return;
  }
  previewReady.value = false;
  const result = await runtime.playWaveform({
    waveform: selectedWaveform.value,
    device: trialDevice.value,
    intensity: trialIntensity.value,
    durationMs: trialDurationMs.value,
  });
  lastExecution.value = result;
  trialStatus.value = result ? '波形正在播放，可随时停止或使用全局急停。' : '波形未开始。';
  trialTone.value = result ? 'ok' : 'warn';
}

async function sendFeedback(outcome) {
  if (!selectedWaveform.value) return;
  const ratings = { tooWeak: 2.5, fit: 5, tooStrong: 2 };
  const saved = await runtime.recordWaveformFeedback(selectedWaveform.value.id, {
    outcome,
    rating: ratings[outcome],
    bodyPart: bodyPart.value,
    intensity: trialIntensity.value,
  });
  if (saved) lastExecution.value = null;
}

async function stopPlayback() {
  if (await runtime.stopWaveform()) {
    trialStatus.value = '波形已停止。';
    trialTone.value = 'ok';
  }
}
</script>

<template>
  <section class="wave-studio" aria-label="小念波形工作区">
    <header class="wave-head" :data-embedded="embedded ? 'true' : 'false'">
      <button v-if="!embedded" type="button" class="wave-icon-button" title="返回联动" aria-label="返回联动" @click="emit('close')"><ArrowLeft :size="16" /></button>
      <div><span>{{ embedded ? 'LIBRARY / GENERATOR' : 'WAVE LAB' }}</span><strong>{{ embedded ? '图库与生成' : '波形工作区' }}</strong></div>
      <em :data-tone="trialTone">{{ trialBadge }}</em>
    </header>

    <div class="wave-filters">
      <label class="wave-search-field"><Search :size="14" /><input v-model="query" placeholder="名称或节奏" @keydown.enter.prevent="searchWaveforms" /></label>
      <select v-model="bodyPart" aria-label="部位" @change="changeBodyPart">
        <option value="">全部部位</option><option value="手臂">手臂</option><option value="腿部">腿部</option><option value="腹部">腹部</option><option value="腰部">腰部</option>
      </select>
      <button type="button" class="wave-icon-button" title="查找波形" aria-label="查找波形" :disabled="!state.waveformsLoaded" @click="searchWaveforms"><RefreshCw :size="14" /></button>
    </div>

    <div class="wave-stage" :data-empty="selectedWaveform ? 'false' : 'true'">
      <div class="wave-stage__head">
        <div><strong>{{ selectedWaveform?.name || '等待波形' }}</strong><span>{{ selectedSubtitle }}</span></div>
        <small>{{ presentation.metrics.mean }} AVG</small>
      </div>
      <svg class="wave-chart" viewBox="0 0 320 112" role="img" :aria-label="`${selectedWaveform?.name || '波形'}曲线预览`">
        <line v-for="y in [16, 40, 64, 88]" :key="y" x1="8" :y1="y" x2="312" :y2="y" />
        <path v-if="presentation.areaPath" class="wave-chart__area" :d="presentation.areaPath" />
        <path v-if="presentation.linePath" class="wave-chart__line" :d="presentation.linePath" />
      </svg>
      <div class="wave-metrics">
        <span><em>峰值</em><strong>{{ presentation.metrics.max }}</strong></span>
        <span><em>起伏</em><strong>{{ presentation.metrics.movement }}</strong></span>
        <span><em>节拍</em><strong>{{ presentation.metrics.peakCount }}</strong></span>
        <span><em>时长</em><strong>{{ presentation.metrics.duration }}</strong></span>
      </div>
    </div>

    <div class="wave-list" role="listbox" aria-label="推荐波形">
      <button v-for="waveform in visibleWaveforms" :key="waveform.id" type="button" :data-active="selectedWaveform?.id === waveform.id" :aria-selected="selectedWaveform?.id === waveform.id" @click="selectWaveform(waveform)">
        <span class="mini-wave" aria-hidden="true"><i v-for="(bucket, index) in createWaveformPresentation(waveform).buckets" :key="index" :style="{ height: `${Math.max(2, bucket * 2.2)}px` }"></i></span>
        <strong>{{ waveform.name }}</strong><em>{{ waveform.score ?? waveform.labels?.rating ?? waveform.rating ?? 0 }}</em>
      </button>
      <p v-if="!state.waveformsLoaded">正在读取波形</p>
      <p v-else-if="state.waveformsError">{{ state.waveformsError }}</p>
      <p v-else-if="!visibleWaveforms.length">没有匹配波形</p>
    </div>

    <div class="wave-tools">
      <input ref="pulseInputRef" class="visually-hidden" type="file" accept=".pulse,text/plain" @change="importPulseFile" />
      <button type="button" title="导入 DG-Lab .pulse" @click="pulseInputRef?.click()"><Upload :size="13" /><span>导入</span></button>
      <button type="button" title="让小念生成候选波形" @click="creatorOpen = !creatorOpen"><WandSparkles :size="13" /><span>生成</span></button>
      <button v-if="draftUnsaved" type="button" title="保存候选波形" :disabled="state.waveformBusy" @click="saveDraft"><Check :size="13" /><span>保存</span></button>
    </div>
    <form v-if="creatorOpen" class="wave-creator" @submit.prevent="generateDraft">
      <input v-model="creatorPrompt" maxlength="200" placeholder="例如：轻缓呼吸后短促收束" />
      <button type="submit" :disabled="state.waveformBusy || !creatorPrompt.trim()">{{ state.waveformBusy ? '生成中' : '生成候选' }}</button>
    </form>
    <div class="wave-trial">
      <div class="trial-controls">
        <select v-model="selectedDeviceId" aria-label="试用设备">
          <option value="">{{ waveformDevices.length ? '选择设备' : '未接波形设备' }}</option>
          <option v-for="device in waveformDevices" :key="runtime.helpers.deviceId(device)" :value="runtime.helpers.deviceId(device)">{{ runtime.helpers.deviceName(device) }}</option>
        </select>
        <label><span>强度 {{ trialIntensity }}%</span><input v-model.number="trialIntensity" type="range" min="1" :max="maximumIntensity" step="1" /></label>
        <div class="duration-switch" aria-label="试用时长"><button v-for="duration in [1000, 2000, 3000]" :key="duration" type="button" :data-active="trialDurationMs === duration" @click="trialDurationMs = duration">{{ duration / 1000 }}s</button></div>
      </div>
      <button type="button" class="trial-button" :data-confirm="previewReady" :disabled="!canRunTrial" :title="trialBlocker || undefined" @click="runTrialStep">
        <span>{{ previewReady ? 'CONFIRM' : 'PREVIEW' }}</span><strong>{{ trialButtonText }}</strong>
      </button>
      <button v-if="state.playback" type="button" class="wave-stop" :disabled="state.waveformBusy" @click="stopPlayback">停止当前波形</button>
      <p v-if="trialStatus" :data-tone="trialTone">{{ trialStatus }}</p>
    </div>

    <div v-if="canRate" class="wave-feedback" aria-label="波形反馈">
      <span>这一拍</span><button type="button" @click="sendFeedback('tooWeak')">偏弱</button><button type="button" @click="sendFeedback('fit')">合适</button><button type="button" @click="sendFeedback('tooStrong')">偏强</button>
    </div>
  </section>
</template>
