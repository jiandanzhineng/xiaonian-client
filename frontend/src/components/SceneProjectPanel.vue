<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import {
  Activity,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock3,
  GitMerge,
  Layers3,
  LoaderCircle,
  ShieldCheck,
  SlidersHorizontal,
  TriangleAlert,
  Waves,
} from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';
import {
  buildWorkspaceBindings,
  buildWorkspaceWaveformProject,
  sceneEngineeringSummary,
} from '../waveformProjectDraft.mjs';

const props = defineProps({
  source: {
    type: String,
    required: true,
    validator: (value) => ['library', 'ycy', 'dglab'].includes(value),
  },
});
const emit = defineEmits(['request-materials']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const localError = ref('');

const engineering = reactive({
  strengthPercent: 100,
  speedPercent: 100,
  channel: 'A',
  frequencyHz: 25,
  pulseWidthUs: 50,
  phaseDegrees: 0,
  sampleIntervalMs: 100,
  loopCount: 1,
  tempoBpm: 120,
  beatsPerBar: 4,
  beatUnit: 4,
  maxDriftMs: 100,
  staleReadbackMs: 500,
});

const targets = reactive({
  dglabEnabled: true,
  dglabProfile: 'dglab.coyote.v4',
  ycyEnabled: true,
  ycyProfile: 'ycy.ems.v2',
  cunzhiElectricalEnabled: false,
  allowCunzhiEnvelope: false,
});

const linked = reactive({
  cup: { enabled: false, A: 40, B: 20, C: 0, durationMs: 1000 },
  enema: { enabled: false, pump: 'peristaltic', state: 'forward', durationMs: 1000 },
  cunzhiMotion: { enabled: false, valuePercent: 30, durationMs: 1000 },
});

const electricalSource = computed(() => props.source !== 'ycy');
const electricalProfiles = computed(() => {
  if (!electricalSource.value) return [];
  return [
    targets.dglabEnabled ? targets.dglabProfile : '',
    targets.ycyEnabled ? targets.ycyProfile : '',
    targets.cunzhiElectricalEnabled ? 'cunzhi01.first-party' : '',
  ].filter(Boolean);
});
const draftState = computed(() => {
  try {
    const project = buildWorkspaceWaveformProject({ source: props.source, state, engineering, linked });
    const bindings = buildWorkspaceBindings({
      project,
      electricalTargets: electricalProfiles.value,
      allowCunzhiEnvelope: targets.allowCunzhiEnvelope,
    });
    return { project, bindings, error: '' };
  } catch (error) {
    return { project: null, bindings: [], error: error?.message || '当前素材还不能加入时间线' };
  }
});
const summary = computed(() => {
  const value = sceneEngineeringSummary(draftState.value.project || { timing: engineering });
  if (!electricalSource.value || value.frequencyHz) return value;
  const frequencyHz = Number(engineering.frequencyHz) || 0;
  return {
    ...value,
    frequencyHz,
    periodMs: frequencyHz > 0 ? 1000 / frequencyHz : 0,
    pulseWidthUs: Number(engineering.pulseWidthUs) || 0,
  };
});
const plan = computed(() => state.waveformProjectPlan);
const enabledActionTrackCount = computed(() => [
  (props.source === 'ycy' && Boolean(state.ycyReplayImport)) || linked.cup.enabled,
  linked.enema.enabled,
  linked.cunzhiMotion.enabled,
].filter(Boolean).length);
const mappingLabel = computed(() => {
  if (plan.value) return `${plan.value.targets?.length || 0} 条设备轨道 · ${statusLabel(plan.value.status)}`;
  if (draftState.value.bindings.length) return `${draftState.value.bindings.length} 条设备轨道`;
  return '等待素材';
});

const profileLabels = Object.freeze({
  'dglab.coyote.v3': 'DG-Lab 电击主机',
  'dglab.coyote.v4': 'DG-Lab 电击主机',
  'ycy.ems.v1': 'YCY 电击主机',
  'ycy.ems.v2': 'YCY 电击主机',
  'cunzhi01.first-party': 'CUNZHI01 主机',
  'ycy.cup.v1': 'YCY 飞机杯',
  'ycy.enema.v1': 'YCY 灌肠机',
});
const roleLabels = Object.freeze({
  'electrical.primary': '电刺激',
  'cup.primary': '杯体动作',
  'enema.primary': '泵体动作',
  'cunzhi.motion': '运动通道',
});
const diagnosticLabels = Object.freeze({
  CUNZHI01_CARRIER_SEMANTICS_UNPROVEN: '载波频率与脉宽语义尚未证实，已阻断。',
  CUNZHI01_ENVELOPE_ONLY: '仅保留强弱轮廓，频率、脉宽与相位会丢失。',
  CUNZHI01_STRENGTH_CALIBRATION_REQUIRED: '运动通道仍需目标量程校准。',
  TARGET_PULSE_WIDTH_OMITTED: '目标协议不保留显式脉宽。',
  TARGET_PHASE_OMITTED: '目标协议不保留显式相位。',
  YCY_CADENCE_QUANTIZED: '已按 YCY 100 ms 实时更新节奏重采样。',
  YCY_ENEMA_DURATION_ROUNDED: '泵体协议按整秒发送，时间线仍按本地时钟停止。',
  YCY_CUP_MODE_COUNT_PREFLIGHT_REQUIRED: '固定模式需连接设备后核对可用数量。',
});

function statusLabel(status) {
  if (status === 'full') return '完整兼容';
  if (status === 'degraded') return '部分兼容';
  if (status === 'blocked') return '暂不可用';
  return '待检查';
}

function statusIcon(status) {
  if (status === 'full') return CheckCircle2;
  if (status === 'degraded') return TriangleAlert;
  return Ban;
}

function targetLabel(target) {
  return profileLabels[target?.profile?.id] || target?.profile?.brand || '未知目标';
}

function diagnosticLabel(item) {
  return diagnosticLabels[item?.code] || item?.code || '目标能力不兼容';
}

function formatDuration(value) {
  const milliseconds = Number(value) || 0;
  if (milliseconds >= 60_000) {
    const minutes = Math.floor(milliseconds / 60_000);
    const seconds = Math.round((milliseconds % 60_000) / 1000);
    return seconds ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分钟`;
  }
  if (milliseconds >= 1000) return `${(milliseconds / 1000).toFixed(milliseconds % 1000 ? 1 : 0)} 秒`;
  return `${Math.round(milliseconds)} 毫秒`;
}

function strengthLabel(value) {
  const percent = Number(value) || 100;
  if (percent <= 55) return '轻柔';
  if (percent <= 90) return '舒适';
  if (percent <= 115) return '明显';
  return '强烈';
}

function speedLabel(value) {
  const percent = Number(value) || 100;
  if (percent <= 60) return '舒缓';
  if (percent <= 95) return '平稳';
  if (percent <= 135) return '紧凑';
  return '快速';
}

const durationPresets = Object.freeze([500, 1000, 2000, 4000]);
const cupPresets = Object.freeze([
  { key: 'gentle', label: '轻柔', values: [28, 18, 10] },
  { key: 'balanced', label: '均衡', values: [48, 36, 24] },
  { key: 'wave', label: '起伏', values: [62, 26, 46] },
]);
const motionPresets = Object.freeze([
  { label: '轻柔', value: 25 },
  { label: '适中', value: 50 },
  { label: '明显', value: 75 },
]);

function applyCupPreset(preset) {
  [linked.cup.A, linked.cup.B, linked.cup.C] = preset.values;
}

function cupPresetActive(preset) {
  return [linked.cup.A, linked.cup.B, linked.cup.C].every((value, index) => value === preset.values[index]);
}

function setEnemaAction(action) {
  if (action === 'drain') {
    linked.enema.pump = 'extraction';
    linked.enema.state = 'forward';
    return;
  }
  linked.enema.pump = 'peristaltic';
  linked.enema.state = 'forward';
}

function enemaActionActive(action) {
  return action === 'drain'
    ? linked.enema.pump === 'extraction'
    : linked.enema.pump === 'peristaltic' && linked.enema.state === 'forward';
}

function electricalPoints(track, projectDuration) {
  const clip = track?.clips?.[0];
  const frames = Array.isArray(clip?.frames) ? clip.frames : [];
  const duration = Math.max(1, Number(projectDuration) || 1);
  const clipDuration = Math.max(1, Number(clip?.durationMs) || duration);
  const loops = Math.max(1, Number(clip?.loopCount) || 1);
  if (frames.length === 0) return '';
  const sampleCount = Math.min(180, Math.max(2, frames.length * loops));
  const points = [];
  for (let index = 0; index < sampleCount; index += 1) {
    const globalAt = sampleCount === 1 ? 0 : (index / (sampleCount - 1)) * duration;
    const localAt = Math.min(clipDuration - 1, globalAt % clipDuration);
    let frame = frames[0];
    for (const candidate of frames) {
      if (Number(candidate.atMs) > localAt) break;
      frame = candidate;
    }
    const x = (globalAt / duration) * 1000;
    const y = 70 - (Math.min(100, Math.max(0, Number(frame.amplitudePercent) || 0)) * 0.55);
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return points.join(' ');
}

function actuatorBlocks(track, projectDuration) {
  const duration = Math.max(1, Number(projectDuration) || 1);
  return (track?.events || []).slice(0, 100).map((event, index, events) => {
    const start = Math.max(0, Number(event.atMs) || 0);
    const inferredEnd = index + 1 < events.length ? Number(events[index + 1].atMs) : duration;
    const eventDuration = Math.max(1, Number(event.durationMs) || inferredEnd - start || 1);
    const end = Math.min(duration, start + eventDuration);
    const value = event.valuePercent ?? event.modeIndex ?? event.state ?? '';
    return {
      key: `${track.id}-${index}`,
      left: `${Math.min(100, (start / duration) * 100)}%`,
      width: `${Math.max(1.2, ((end - start) / duration) * 100)}%`,
      label: typeof value === 'number' ? `${Math.round(value)}${event.valuePercent === undefined ? '' : '%'}` : String(value),
    };
  });
}

const timelineRows = computed(() => {
  const project = draftState.value.project;
  if (!project) return [];
  const rows = [];
  for (const binding of draftState.value.bindings) {
    const tracks = project.tracks.filter((track) => track.role === binding.role);
    for (const track of tracks) {
      rows.push({
        key: `${binding.profileId}:${track.id}`,
        label: profileLabels[binding.profileId] || track.name,
        detail: `${roleLabels[binding.role] || binding.role}${track.channel ? ` · ${track.channel}` : ''}`,
        kind: track.kind,
        points: track.kind === 'electrical' ? electricalPoints(track, project.durationMs) : '',
        blocks: track.kind === 'actuator' ? actuatorBlocks(track, project.durationMs) : [],
      });
    }
  }
  return rows;
});
const timelineMarks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((position) => ({
  position,
  label: formatDuration((summary.value.durationMs || 0) * position),
})));

async function compilePreview() {
  localError.value = '';
  if (!draftState.value.project) {
    localError.value = draftState.value.error;
    return;
  }
  const result = await runtime.compileWaveformProject(draftState.value.project, draftState.value.bindings);
  if (!result) localError.value = state.waveformProjectError || '兼容性检查未完成';
}

watch(
  [() => props.source, engineering, targets, linked],
  () => {
    localError.value = '';
    runtime.clearWaveformProjectPreview();
  },
  { deep: true },
);
watch(() => linked.enema.pump, (pump) => {
  if (pump === 'extraction' && linked.enema.state === 'reverse') linked.enema.state = 'forward';
});
onMounted(() => {
  if (!state.waveformProjectProfilesLoaded) void runtime.loadWaveformProjectProfiles();
});

defineExpose({ mappingLabel });
</script>

<template>
  <section class="scene-project" data-testid="scene-project-panel">
    <header class="scene-project__head">
      <div><span>ARRANGEMENT</span><h2>时间线</h2><small>同一条时间线上编排波形与设备动作</small></div>
      <span class="scene-project__mode"><ShieldCheck :size="14" />不会启动设备</span>
    </header>

    <section class="scene-project__quick" aria-label="常用调节">
      <label>
        <span><strong>强弱</strong><em>{{ strengthLabel(engineering.strengthPercent) }}</em></span>
        <input v-model.number="engineering.strengthPercent" type="range" min="10" max="150" step="5" />
      </label>
      <label>
        <span><strong>速度</strong><em>{{ speedLabel(engineering.speedPercent) }}</em></span>
        <input v-model.number="engineering.speedPercent" type="range" min="25" max="200" step="5" />
      </label>
      <fieldset v-if="electricalSource">
        <legend>循环</legend>
        <div class="scene-project__segments">
          <button v-for="count in [1, 2, 4, 8]" :key="count" type="button" :data-active="engineering.loopCount === count" @click="engineering.loopCount = count">{{ count === 1 ? '一次' : `${count} 次` }}</button>
        </div>
      </fieldset>
      <div class="scene-project__duration"><span>总时长</span><strong>{{ formatDuration(summary.durationMs) }}</strong><small>{{ timelineRows.length }} 条设备轨道</small></div>
    </section>

    <section class="scene-project__timeline" aria-labelledby="timelineTitle">
      <header><Layers3 :size="17" /><div><strong id="timelineTitle">设备轨道</strong><span>{{ mappingLabel }}</span></div><button v-if="!timelineRows.length" type="button" @click="emit('request-materials', source)">打开素材区</button></header>
      <div v-if="timelineRows.length" class="scene-project__ruler" aria-hidden="true">
        <span></span><i v-for="mark in timelineMarks" :key="mark.position" :style="{ '--timeline-position': mark.position }">{{ mark.label }}</i>
      </div>
      <div v-if="timelineRows.length" class="scene-project__lanes">
        <article v-for="row in timelineRows" :key="row.key" class="scene-project__lane" :data-kind="row.kind">
          <header><component :is="row.kind === 'electrical' ? Waves : Activity" :size="15" /><span><strong>{{ row.label }}</strong><small>{{ row.detail }}</small></span></header>
          <div class="scene-project__lane-canvas">
            <svg v-if="row.kind === 'electrical'" viewBox="0 0 1000 80" preserveAspectRatio="none" role="img" :aria-label="`${row.label}强弱曲线`">
              <line v-for="y in [15, 42, 69]" :key="y" x1="0" :y1="y" x2="1000" :y2="y" />
              <polyline :points="row.points" />
            </svg>
            <template v-else>
              <span v-for="block in row.blocks" :key="block.key" :style="{ left: block.left, width: block.width }"><em>{{ block.label }}</em></span>
            </template>
          </div>
        </article>
      </div>
      <div v-else class="scene-project__empty">
        <Waves :size="22" />
        <div><strong>先加入一份素材</strong><span>{{ draftState.error || '从下方打开波形库、导入文件或加入录制。' }}</span></div>
      </div>
    </section>

    <section class="scene-project__devices" aria-labelledby="deviceTracksTitle">
      <header><GitMerge :size="17" /><div><strong id="deviceTracksTitle">加入设备</strong><span>同一波形可以同时适配多个电击主机，其它设备作为独立动作轨联动</span></div></header>
      <div v-if="electricalSource" class="scene-project__device-grid">
        <label class="scene-project__device"><input v-model="targets.dglabEnabled" type="checkbox" role="switch" /><span><strong>DG-Lab 电击主机</strong><small>使用同一条波形</small></span></label>
        <label class="scene-project__device"><input v-model="targets.ycyEnabled" type="checkbox" role="switch" /><span><strong>YCY 电击主机</strong><small>使用同一条波形</small></span></label>
        <label class="scene-project__device" data-restricted="true"><input v-model="targets.cunzhiElectricalEnabled" type="checkbox" role="switch" /><span><strong>CUNZHI01 电击通道</strong><small>协议待确认，默认不可用</small></span><em>受限</em></label>
      </div>
      <div v-else class="scene-project__recording-target"><Waves :size="18" /><span><strong>YCY 飞机杯</strong><small>当前录制已经成为可视动作轨</small></span></div>

      <div class="scene-project__device-grid scene-project__device-grid--linked">
        <article v-if="source !== 'ycy'" class="scene-project__device-editor" :data-enabled="linked.cup.enabled">
          <header><label><input v-model="linked.cup.enabled" type="checkbox" role="switch" /><span><strong>YCY 飞机杯</strong><small>作为独立动作轨加入</small></span></label></header>
          <div v-if="linked.cup.enabled" class="scene-project__device-body">
            <fieldset><legend>动作感觉</legend><div class="scene-project__segments"><button v-for="preset in cupPresets" :key="preset.key" type="button" :data-active="cupPresetActive(preset)" @click="applyCupPreset(preset)">{{ preset.label }}</button></div></fieldset>
            <fieldset><legend>持续多久</legend><div class="scene-project__segments"><button v-for="duration in durationPresets" :key="duration" type="button" :data-active="linked.cup.durationMs === duration" @click="linked.cup.durationMs = duration">{{ formatDuration(duration) }}</button></div></fieldset>
            <details class="scene-project__device-tuning"><summary><span>精细调节</span><ChevronDown :size="14" /></summary><div class="scene-project__linked-fields"><label v-for="channel in ['A', 'B', 'C']" :key="channel"><span>{{ channel }} 电机</span><span class="scene-project__number"><input v-model.number="linked.cup[channel]" type="number" min="0" max="100" step="1" /><em>%</em></span></label></div></details>
          </div>
        </article>
        <article class="scene-project__device-editor" :data-enabled="linked.enema.enabled">
          <header><label><input v-model="linked.enema.enabled" type="checkbox" role="switch" /><span><strong>YCY 灌肠机</strong><small>注入与排出动作</small></span></label></header>
          <div v-if="linked.enema.enabled" class="scene-project__device-body">
            <fieldset><legend>动作</legend><div class="scene-project__segments"><button type="button" :data-active="enemaActionActive('infuse')" @click="setEnemaAction('infuse')">注入</button><button type="button" :data-active="enemaActionActive('drain')" @click="setEnemaAction('drain')">排出</button></div></fieldset>
            <fieldset><legend>持续多久</legend><div class="scene-project__segments"><button v-for="duration in durationPresets" :key="duration" type="button" :data-active="linked.enema.durationMs === duration" @click="linked.enema.durationMs = duration">{{ formatDuration(duration) }}</button></div></fieldset>
            <details class="scene-project__device-tuning"><summary><span>专业泵体设置</span><ChevronDown :size="14" /></summary><div class="scene-project__linked-fields"><label><span>泵体</span><select v-model="linked.enema.pump"><option value="peristaltic">蠕动泵</option><option value="extraction">抽水泵</option></select></label><label><span>方向</span><select v-model="linked.enema.state"><option value="forward">正向</option><option v-if="linked.enema.pump === 'peristaltic'" value="reverse">反向</option><option value="stop">停止</option></select></label></div></details>
          </div>
        </article>
        <article class="scene-project__device-editor" :data-enabled="linked.cunzhiMotion.enabled">
          <header><label><input v-model="linked.cunzhiMotion.enabled" type="checkbox" role="switch" /><span><strong>CUNZHI01 运动通道</strong><small>作为独立动作轨加入</small></span></label></header>
          <div v-if="linked.cunzhiMotion.enabled" class="scene-project__device-body">
            <fieldset><legend>动作感觉</legend><div class="scene-project__segments"><button v-for="preset in motionPresets" :key="preset.value" type="button" :data-active="linked.cunzhiMotion.valuePercent === preset.value" @click="linked.cunzhiMotion.valuePercent = preset.value">{{ preset.label }}</button></div></fieldset>
            <fieldset><legend>持续多久</legend><div class="scene-project__segments"><button v-for="duration in durationPresets" :key="duration" type="button" :data-active="linked.cunzhiMotion.durationMs === duration" @click="linked.cunzhiMotion.durationMs = duration">{{ formatDuration(duration) }}</button></div></fieldset>
            <details class="scene-project__device-tuning"><summary><span>精细调节</span><ChevronDown :size="14" /></summary><div class="scene-project__linked-fields"><label><span>相对强度</span><span class="scene-project__number"><input v-model.number="linked.cunzhiMotion.valuePercent" type="number" min="0" max="100" step="1" /><em>%</em></span></label></div></details>
          </div>
        </article>
      </div>
    </section>

    <details class="scene-project__advanced">
      <summary><span><SlidersHorizontal :size="16" /><strong>专业设置</strong><small>设备适配或精确校准时使用</small></span><ChevronDown :size="16" /></summary>
      <div class="scene-project__metrics" aria-label="工程参数摘要">
        <span><em>脉冲频率</em><strong>{{ summary.frequencyHz || '—' }} Hz</strong></span>
        <span><em>脉冲周期</em><strong>{{ summary.periodMs ? summary.periodMs.toFixed(2) : '—' }} ms</strong></span>
        <span><em>脉冲宽度</em><strong>{{ summary.pulseWidthUs || '—' }} us</strong></span>
        <span><em>每拍时长</em><strong>{{ formatDuration(summary.beatDurationMs) }}</strong></span>
        <span><em>每小节时长</em><strong>{{ formatDuration(summary.barDurationMs) }}</strong></span>
      </div>
      <div class="scene-project__advanced-layout">
        <section>
          <header><SlidersHorizontal :size="15" /><strong>波形与时钟</strong></header>
          <div class="scene-project__fields">
            <label v-if="electricalSource"><span>输出通道</span><select v-model="engineering.channel"><option value="A">A</option><option value="B">B</option></select></label>
            <label v-if="electricalSource"><span>脉冲频率</span><span class="scene-project__number"><input v-model.number="engineering.frequencyHz" type="number" min="1" max="240" step="1" /><em>Hz</em></span></label>
            <label v-if="electricalSource"><span>脉冲宽度</span><span class="scene-project__number"><input v-model.number="engineering.pulseWidthUs" type="number" min="0" max="100" step="1" /><em>us</em></span></label>
            <label v-if="electricalSource"><span>相位偏移</span><span class="scene-project__number"><input v-model.number="engineering.phaseDegrees" type="number" min="0" max="360" step="1" /><em>deg</em></span></label>
            <label v-if="electricalSource"><span>采样间隔</span><span class="scene-project__number"><input v-model.number="engineering.sampleIntervalMs" type="number" min="1" max="60000" step="1" /><em>ms</em></span></label>
            <label><span>节拍速度</span><span class="scene-project__number"><input v-model.number="engineering.tempoBpm" type="number" min="20" max="400" step="1" /><em>BPM</em></span></label>
            <label><span>每小节拍数</span><span class="scene-project__number"><input v-model.number="engineering.beatsPerBar" type="number" min="1" max="16" step="1" /><em>拍</em></span></label>
            <label><span>拍号单位</span><select v-model.number="engineering.beatUnit"><option :value="2">二分音符</option><option :value="4">四分音符</option><option :value="8">八分音符</option><option :value="16">十六分音符</option></select></label>
            <label><span>漂移上限</span><span class="scene-project__number"><input v-model.number="engineering.maxDriftMs" type="number" min="10" max="2000" step="10" /><em>ms</em></span></label>
            <label><span>回读失效</span><span class="scene-project__number"><input v-model.number="engineering.staleReadbackMs" type="number" min="50" max="10000" step="50" /><em>ms</em></span></label>
          </div>
        </section>
        <section v-if="electricalSource">
          <header><GitMerge :size="15" /><strong>协议版本</strong></header>
          <div class="scene-project__profile-fields">
            <label><span>DG-Lab</span><select v-model="targets.dglabProfile" :disabled="!targets.dglabEnabled"><option value="dglab.coyote.v4">V4</option><option value="dglab.coyote.v3">V3</option></select></label>
            <label><span>YCY</span><select v-model="targets.ycyProfile" :disabled="!targets.ycyEnabled"><option value="ycy.ems.v2">EMS V2</option><option value="ycy.ems.v1">EMS V1</option></select></label>
          </div>
          <label v-if="targets.cunzhiElectricalEnabled" class="scene-project__lossy"><input v-model="targets.allowCunzhiEnvelope" type="checkbox" /><span><strong>仅预览 CUNZHI01 强弱轮廓</strong><small>频率、脉宽与相位会丢失，仍不可执行</small></span></label>
        </section>
      </div>
    </details>

    <footer class="scene-project__actions">
      <span :data-tone="localError || draftState.error || state.waveformProjectError ? 'blocked' : 'idle'" aria-live="polite">
        <TriangleAlert v-if="localError || draftState.error || state.waveformProjectError" :size="15" />
        <Clock3 v-else :size="15" />
        {{ localError || draftState.error || state.waveformProjectError || '检查会指出每条设备轨道能否完整还原，不会启动设备。' }}
      </span>
      <button type="button" class="native-button native-button--primary" :disabled="state.waveformProjectBusy || !draftState.project" @click="compilePreview">
        <LoaderCircle v-if="state.waveformProjectBusy" :size="15" class="spinning" /><ShieldCheck v-else :size="15" />
        {{ state.waveformProjectBusy ? '检查中' : '检查设备兼容性' }}
      </button>
    </footer>

    <section v-if="plan" class="scene-project__result" :data-tone="plan.status" aria-live="polite">
      <header>
        <component :is="statusIcon(plan.status)" :size="18" />
        <div><strong>{{ statusLabel(plan.status) }} · {{ plan.targets?.length || 0 }} 条设备轨道</strong><span>{{ formatDuration(plan.clock?.durationMs) }} · 仅生成预览 · 不含实体设备标识</span></div>
        <span><ShieldCheck :size="14" />末端归零</span>
      </header>
      <div class="scene-project__result-targets">
        <article v-for="target in plan.targets" :key="target.id" :data-tone="target.fidelity">
          <component :is="statusIcon(target.fidelity)" :size="16" />
          <div><strong>{{ targetLabel(target) }}</strong><span>{{ roleLabels[target.role] || target.role }} · {{ statusLabel(target.fidelity) }}</span><small v-if="target.diagnostics?.length">{{ diagnosticLabel(target.diagnostics[0]) }}</small></div>
        </article>
      </div>
    </section>
  </section>
</template>
