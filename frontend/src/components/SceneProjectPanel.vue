<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import {
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock3,
  GitMerge,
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
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const localError = ref('');

const engineering = reactive({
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
    return { project: null, bindings: [], error: error?.message || '当前输入无法建立场景工程' };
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
  if (plan.value) return `${plan.value.targets?.length || 0} 个目标 · ${statusLabel(plan.value.status)}`;
  if (draftState.value.bindings.length) return `${draftState.value.bindings.length} 个逻辑目标`;
  return '等待可编译输入';
});

const profileLabels = Object.freeze({
  'dglab.coyote.v3': 'DG-Lab 电击主机 · V3',
  'dglab.coyote.v4': 'DG-Lab 电击主机 · V4',
  'ycy.ems.v1': 'YCY 电击主机 · EMS V1',
  'ycy.ems.v2': 'YCY 电击主机 · EMS V2',
  'cunzhi01.first-party': 'CUNZHI01 主机',
  'ycy.cup.v1': 'YCY 飞机杯',
  'ycy.enema.v1': 'YCY 灌肠机',
});
const roleLabels = Object.freeze({
  'electrical.primary': '电刺激轨',
  'cup.primary': '杯体动作轨',
  'enema.primary': '泵体动作轨',
  'cunzhi.motion': 'M 通道动作轨',
});
const diagnosticLabels = Object.freeze({
  CUNZHI01_CARRIER_SEMANTICS_UNPROVEN: '载波频率与脉宽语义尚未证实，已阻断。',
  CUNZHI01_ENVELOPE_ONLY: '仅保留幅值轮廓，频率、脉宽与相位会丢失。',
  CUNZHI01_STRENGTH_CALIBRATION_REQUIRED: 'M 通道仍需目标量程校准。',
  TARGET_PULSE_WIDTH_OMITTED: '目标协议不保留显式脉宽。',
  TARGET_PHASE_OMITTED: '目标协议不保留显式相位。',
  YCY_CADENCE_QUANTIZED: '已按 YCY 100 ms 实时更新节奏重采样。',
  YCY_ENEMA_DURATION_ROUNDED: '泵体协议按整秒发送，场景仍按本地时钟停止。',
  YCY_CUP_MODE_COUNT_PREFLIGHT_REQUIRED: '固定模式需连接设备后核对可用数量。',
});

function statusLabel(status) {
  if (status === 'full') return '完整';
  if (status === 'degraded') return '降级';
  if (status === 'blocked') return '阻断';
  return '待编译';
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
  if (milliseconds >= 1000) return `${(milliseconds / 1000).toFixed(milliseconds % 1000 ? 2 : 1)} s`;
  return `${Math.round(milliseconds)} ms`;
}

async function compilePreview() {
  localError.value = '';
  if (!draftState.value.project) {
    localError.value = draftState.value.error;
    return;
  }
  const result = await runtime.compileWaveformProject(draftState.value.project, draftState.value.bindings);
  if (!result) localError.value = state.waveformProjectError || '场景编译未完成';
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
      <div><span>SCENE PROJECT</span><h2>场景与目标</h2></div>
      <span class="scene-project__mode"><ShieldCheck :size="14" />仅编译预览</span>
    </header>

    <div class="scene-project__metrics" aria-label="工程时间参数">
      <span><em>脉冲频率</em><strong>{{ summary.frequencyHz || '—' }} Hz</strong></span>
      <span><em>脉冲周期</em><strong>{{ summary.periodMs ? summary.periodMs.toFixed(2) : '—' }} ms</strong></span>
      <span><em>脉冲宽度</em><strong>{{ summary.pulseWidthUs || '—' }} us</strong></span>
      <span><em>每拍时长</em><strong>{{ formatDuration(summary.beatDurationMs) }}</strong></span>
      <span><em>每小节时长</em><strong>{{ formatDuration(summary.barDurationMs) }}</strong></span>
      <span><em>场景总时长</em><strong>{{ formatDuration(summary.durationMs) }}</strong></span>
    </div>

    <div class="scene-project__layout">
      <section class="scene-project__engineering" aria-labelledby="sceneEngineeringTitle">
        <header><SlidersHorizontal :size="16" /><div><strong id="sceneEngineeringTitle">工程参数</strong><span>{{ electricalSource ? '电刺激与场景时钟' : '录制事件与场景时钟' }}</span></div></header>
        <div class="scene-project__fields">
          <label v-if="electricalSource"><span>输出通道</span><select v-model="engineering.channel"><option value="A">A</option><option value="B">B</option></select></label>
          <label v-if="electricalSource"><span>脉冲频率</span><span class="scene-project__number"><input v-model.number="engineering.frequencyHz" type="number" min="1" max="240" step="1" /><em>Hz</em></span></label>
          <label v-if="electricalSource"><span>脉冲宽度</span><span class="scene-project__number"><input v-model.number="engineering.pulseWidthUs" type="number" min="0" max="100" step="1" /><em>us</em></span></label>
          <label v-if="electricalSource"><span>相位偏移</span><span class="scene-project__number"><input v-model.number="engineering.phaseDegrees" type="number" min="0" max="360" step="1" /><em>deg</em></span></label>
          <label v-if="electricalSource"><span>采样间隔</span><span class="scene-project__number"><input v-model.number="engineering.sampleIntervalMs" type="number" min="1" max="60000" step="1" /><em>ms</em></span></label>
          <label v-if="electricalSource"><span>循环次数</span><span class="scene-project__number"><input v-model.number="engineering.loopCount" type="number" min="1" max="256" step="1" /><em>次</em></span></label>
          <label><span>工程速度</span><span class="scene-project__number"><input v-model.number="engineering.tempoBpm" type="number" min="20" max="400" step="1" /><em>BPM</em></span></label>
          <label><span>每小节拍数</span><span class="scene-project__number"><input v-model.number="engineering.beatsPerBar" type="number" min="1" max="16" step="1" /><em>拍</em></span></label>
          <label><span>拍号单位</span><select v-model.number="engineering.beatUnit"><option :value="2">二分音符</option><option :value="4">四分音符</option><option :value="8">八分音符</option><option :value="16">十六分音符</option></select></label>
          <label><span>漂移上限</span><span class="scene-project__number"><input v-model.number="engineering.maxDriftMs" type="number" min="10" max="2000" step="10" /><em>ms</em></span></label>
          <label><span>回读失效</span><span class="scene-project__number"><input v-model.number="engineering.staleReadbackMs" type="number" min="50" max="10000" step="50" /><em>ms</em></span></label>
        </div>
      </section>

      <section class="scene-project__targets" aria-labelledby="sceneTargetsTitle">
        <header><GitMerge :size="16" /><div><strong id="sceneTargetsTitle">目标映射</strong><span>{{ mappingLabel }}</span></div></header>
        <div v-if="electricalSource" class="scene-project__target-list">
          <label class="scene-project__target">
            <input v-model="targets.dglabEnabled" type="checkbox" role="switch" />
            <span><strong>DG-Lab 电击主机</strong><small>电刺激轨 · A/B</small></span>
            <select v-model="targets.dglabProfile" :disabled="!targets.dglabEnabled" aria-label="DG-Lab 协议"><option value="dglab.coyote.v4">V4</option><option value="dglab.coyote.v3">V3</option></select>
          </label>
          <label class="scene-project__target">
            <input v-model="targets.ycyEnabled" type="checkbox" role="switch" />
            <span><strong>YCY 电击主机</strong><small>电刺激轨 · A/B</small></span>
            <select v-model="targets.ycyProfile" :disabled="!targets.ycyEnabled" aria-label="YCY EMS 协议"><option value="ycy.ems.v2">EMS V2</option><option value="ycy.ems.v1">EMS V1</option></select>
          </label>
          <label class="scene-project__target">
            <input v-model="targets.cunzhiElectricalEnabled" type="checkbox" role="switch" />
            <span><strong>CUNZHI01 电击通道</strong><small>E 通道 · 载波待证实</small></span>
            <em data-tone="blocked">受限</em>
          </label>
          <label v-if="targets.cunzhiElectricalEnabled" class="scene-project__lossy">
            <input v-model="targets.allowCunzhiEnvelope" type="checkbox" />
            <span><strong>允许幅值轮廓预览</strong><small>丢弃频率、脉宽与相位；仍不可执行</small></span>
          </label>
        </div>
        <div v-else class="scene-project__recording-target"><Waves :size="18" /><span><strong>YCY 飞机杯</strong><small>当前录制事件自动映射到 A/B/C 动作轨</small></span></div>
      </section>
    </div>

    <details class="scene-project__linked">
      <summary><span><GitMerge :size="16" /><strong>联动动作轨</strong><small>{{ enabledActionTrackCount }} 类已加入</small></span><ChevronDown :size="16" /></summary>
      <div class="scene-project__linked-grid">
        <section>
          <label class="scene-project__linked-switch"><input v-model="linked.cup.enabled" type="checkbox" role="switch" :disabled="source === 'ycy'" /><span><strong>YCY 飞机杯</strong><small>{{ source === 'ycy' ? '由当前录制事件提供' : 'A/B/C 三电机速度' }}</small></span></label>
          <div class="scene-project__linked-fields" :data-disabled="!linked.cup.enabled || source === 'ycy'">
            <label v-for="channel in ['A', 'B', 'C']" :key="channel"><span>{{ channel }} 速度</span><span class="scene-project__number"><input v-model.number="linked.cup[channel]" type="number" min="0" max="100" step="1" :disabled="!linked.cup.enabled || source === 'ycy'" /><em>%</em></span></label>
            <label><span>持续时间</span><span class="scene-project__number"><input v-model.number="linked.cup.durationMs" type="number" min="50" max="60000" step="50" :disabled="!linked.cup.enabled || source === 'ycy'" /><em>ms</em></span></label>
          </div>
        </section>
        <section>
          <label class="scene-project__linked-switch"><input v-model="linked.enema.enabled" type="checkbox" role="switch" /><span><strong>YCY 灌肠机</strong><small>泵体动作与压力回读边界</small></span></label>
          <div class="scene-project__linked-fields" :data-disabled="!linked.enema.enabled">
            <label><span>泵体</span><select v-model="linked.enema.pump" :disabled="!linked.enema.enabled"><option value="peristaltic">蠕动泵</option><option value="extraction">抽水泵</option></select></label>
            <label><span>方向</span><select v-model="linked.enema.state" :disabled="!linked.enema.enabled"><option value="forward">正向</option><option v-if="linked.enema.pump === 'peristaltic'" value="reverse">反向</option><option value="stop">停止</option></select></label>
            <label><span>持续时间</span><span class="scene-project__number"><input v-model.number="linked.enema.durationMs" type="number" min="50" max="60000" step="50" :disabled="!linked.enema.enabled" /><em>ms</em></span></label>
          </div>
        </section>
        <section>
          <label class="scene-project__linked-switch"><input v-model="linked.cunzhiMotion.enabled" type="checkbox" role="switch" /><span><strong>CUNZHI01 M 通道</strong><small>相对强度动作轨 · 量程待校准</small></span></label>
          <div class="scene-project__linked-fields" :data-disabled="!linked.cunzhiMotion.enabled">
            <label><span>相对强度</span><span class="scene-project__number"><input v-model.number="linked.cunzhiMotion.valuePercent" type="number" min="0" max="100" step="1" :disabled="!linked.cunzhiMotion.enabled" /><em>%</em></span></label>
            <label><span>持续时间</span><span class="scene-project__number"><input v-model.number="linked.cunzhiMotion.durationMs" type="number" min="50" max="60000" step="50" :disabled="!linked.cunzhiMotion.enabled" /><em>ms</em></span></label>
          </div>
        </section>
      </div>
    </details>

    <footer class="scene-project__actions">
      <span :data-tone="localError || draftState.error || state.waveformProjectError ? 'blocked' : 'idle'" aria-live="polite">
        <TriangleAlert v-if="localError || draftState.error || state.waveformProjectError" :size="15" />
        <Clock3 v-else :size="15" />
        {{ localError || draftState.error || state.waveformProjectError || '同一单调时钟 · 回读校正 · 场景末端全零屏障' }}
      </span>
      <button type="button" class="native-button native-button--primary" :disabled="state.waveformProjectBusy || !draftState.project" @click="compilePreview">
        <LoaderCircle v-if="state.waveformProjectBusy" :size="15" class="spinning" /><Waves v-else :size="15" />
        {{ state.waveformProjectBusy ? '编译中' : '编译预览' }}
      </button>
    </footer>

    <section v-if="plan" class="scene-project__result" :data-tone="plan.status" aria-live="polite">
      <header>
        <component :is="statusIcon(plan.status)" :size="18" />
        <div><strong>{{ statusLabel(plan.status) }} · {{ plan.totalActions }} 个计划动作</strong><span>{{ formatDuration(plan.clock?.durationMs) }} · {{ plan.targets?.length || 0 }} 个逻辑目标 · 不含实体设备标识</span></div>
        <span><ShieldCheck :size="14" />末端全零</span>
      </header>
      <div class="scene-project__result-targets">
        <article v-for="target in plan.targets" :key="target.id" :data-tone="target.fidelity">
          <component :is="statusIcon(target.fidelity)" :size="16" />
          <div><strong>{{ targetLabel(target) }}</strong><span>{{ roleLabels[target.role] || target.role }} · {{ statusLabel(target.fidelity) }} · {{ target.actions.length }} 个动作</span><small v-if="target.diagnostics?.length">{{ diagnosticLabel(target.diagnostics[0]) }}</small></div>
        </article>
      </div>
    </section>
  </section>
</template>
