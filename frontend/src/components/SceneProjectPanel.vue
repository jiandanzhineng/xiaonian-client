<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import {
  Activity,
  Ban,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Copy,
  FolderClock,
  GitMerge,
  History,
  Layers3,
  LoaderCircle,
  MessageCircleMore,
  Minus,
  PackageOpen,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Scissors,
  Square,
  Star,
  Trash2,
  TriangleAlert,
  Undo2,
  Waves,
} from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';
import {
  buildWorkspaceBindings,
  buildWorkspaceSceneProjectV2,
  buildWorkspaceWaveformProject,
  scenePreviewTargetDisplay,
  sceneEngineeringSummary,
  sceneTrackEditKey,
  summarizeWorkspaceSceneProjectV2,
} from '../waveformProjectDraft.mjs';
import {
  WORKBENCH_PROJECT_VERSION_LIMIT,
  addWorkbenchProjectVersion,
  createWorkbenchProjectVersion,
  projectSnapshotToWorkspaceState,
  readWorkbenchProjectVersionStore,
} from '../workbenchProjectVersions.mjs';
import { createMaterialClipReference } from '../workbenchMaterialRecords.mjs';

const props = defineProps({
  source: {
    type: String,
    required: true,
    validator: (value) => ['library', 'ycy', 'dglab'].includes(value),
  },
});
const emit = defineEmits(['request-materials', 'ask-xiaonian']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const localError = ref('');

const engineering = reactive({
  strengthPercent: 100,
  speedPercent: 100,
  channel: 'A',
  channels: { A: true, B: true },
  frequencyHz: 25,
  pulseWidthUs: 50,
  phaseDegrees: 0,
  sampleIntervalMs: 100,
  loopCount: 1,
  loopDurationMs: 8000,
  totalDurationMs: 0,
  tempoBpm: 120,
  beatsPerBar: 4,
  beatUnit: 4,
  maxDriftMs: 100,
  staleReadbackMs: 500,
});

const fleet = reactive({
  dglab: { 'dglab.coyote.v4': 1, 'dglab.coyote.v3': 0 },
  ycyEms: { 'ycy.ems.v2': 1, 'ycy.ems.v1': 0 },
  cunzhi: { 'cunzhi01.first-party': 0 },
  cup: { 'ycy.cup.v1': 0, 'ycy.cup.v2.candidate': 0, 'ycy.cup.v3.candidate': 0 },
  enema: { 'ycy.enema.v1': 0, 'ycy.enema.v2.candidate': 0 },
});

const targets = reactive({
  allowCunzhiEnvelope: false,
});

const linked = reactive({
  cup: { A: 40, B: 20, C: 0, durationMs: 1000 },
  enema: { pump: 'peristaltic', state: 'forward', durationMs: 1000 },
  cunzhiMotion: { enabled: false, valuePercent: 30, durationMs: 1000 },
});
const trackCellOverrides = reactive({});
const selectedTrackBySource = reactive({});
const selectedTrackKey = ref('');
const selectedClipByTrack = reactive({});
const timelineDrag = ref(null);
const previewActionPressIntent = ref('start');
const previewStopIntentGuardUntil = ref(0);
const MIN_TIMELINE_CLIP_MS = 500;
const MAX_TIMELINE_LOOP_MS = 60_000;
const TIMELINE_MAGNETIC_SNAP_MIN_MS = 120;
const TIMELINE_MAGNETIC_SNAP_MAX_MS = 360;
const TIMELINE_DRAG_EXTEND_MIN_MS = 60_000;
const TIMELINE_DRAG_EXTEND_MAX_MS = 3_600_000;
const TIMELINE_CLIP_RHYTHM_MAX_TICKS = 12;
const PREVIEW_TARGET_VISIBLE_LIMIT = 12;
const PREVIEW_STOP_INTENT_GUARD_MS = 1200;

function selectedWaveformForMaterialContext() {
  const rows = Array.isArray(state.waveforms) ? state.waveforms : [];
  return rows.find((waveform) => waveform?.id === state.selectedWaveformId) || rows[0] || null;
}

function sourceHasOwnTimelineMaterial(source) {
  if (source === 'library') return true;
  if (source === 'dglab') {
    return Boolean(state.dglabReplayImport?.pulse)
      || selectedWaveformForMaterialContext()?.playback?.sourceFormat === 'dungeonlab-pulse';
  }
  if (source === 'ycy') {
    const recording = state.ycyReplayImport?.recording;
    return Boolean(recording && (Array.isArray(recording.events) || Array.isArray(recording.steps)));
  }
  return false;
}

const timelineSource = computed(() => (sourceHasOwnTimelineMaterial(props.source) ? props.source : 'library'));
const sourceIsIntakeOnly = computed(() => props.source !== timelineSource.value);
const electricalSource = computed(() => timelineSource.value !== 'ycy');
const electricalProfiles = computed(() => {
  if (!electricalSource.value) return [];
  return [
    ...selectedProfiles('dglab'),
    ...selectedProfiles('ycyEms'),
    ...selectedProfiles('cunzhi'),
  ].filter((profileId) => !candidateProfiles.has(profileId));
});
const linkedForProject = computed(() => ({
  cup: { ...linked.cup, enabled: profileCount('cup', 'ycy.cup.v1') > 0 },
  enema: { ...linked.enema, enabled: profileCount('enema', 'ycy.enema.v1') > 0 },
  cunzhiMotion: { ...linked.cunzhiMotion, enabled: familyCount('cunzhi') > 0 },
}));
const draftState = computed(() => {
  try {
    const project = buildWorkspaceWaveformProject({ source: timelineSource.value, state, engineering, linked: linkedForProject.value });
    const bindings = buildWorkspaceBindings({
      project,
      electricalTargets: electricalProfiles.value,
      allowCunzhiEnvelope: targets.allowCunzhiEnvelope,
    });
    return { project, bindings, error: '' };
  } catch (error) {
    return { project: null, bindings: [], error: error?.message || '当前波形还不能加入时间线' };
  }
});
const sceneSlots = computed(() => {
  const rows = [];
  for (const card of fleetCards) {
    for (const profile of card.profiles) {
      const count = profile.profileId === 'ycy.cup.v1' && timelineSource.value === 'ycy' && state.ycyReplayImport
        ? Math.max(1, profileCount(card.key, profile.profileId))
        : profileCount(card.key, profile.profileId);
      for (let index = 1; index <= count; index += 1) {
        rows.push({
          id: `${card.key}-${profile.profileId.replaceAll('.', '-')}-${index}`,
          label: `${profile.label} #${index}`,
          profileId: profile.profileId === 'cunzhi01.first-party' ? 'cunzhi01.v1' : profile.profileId,
          role: profile.slotRole === 'electrical-host' ? 'electrical-host' : profile.slotRole,
          instanceIndex: index,
          blocked: profile.blocked === true,
        });
      }
    }
  }
  return rows;
});
const sceneDraft = computed(() => {
  try {
    if (!draftState.value.project) return { scene: null, summary: null, error: draftState.value.error };
    const scene = buildWorkspaceSceneProjectV2({
      project: draftState.value.project,
      slots: sceneSlots.value,
      allowCunzhiEnvelope: targets.allowCunzhiEnvelope,
      trackEdits: matrixTrackEdits.value,
    });
    return { scene, summary: summarizeWorkspaceSceneProjectV2(scene), error: '' };
  } catch (error) {
    return { scene: null, summary: null, error: error?.message || '当前组合还不能做编排检查' };
  }
});
const previewRun = computed(() => state.sceneProjectPreview);
const previewProgress = computed(() => {
  const run = previewRun.value;
  const total = Math.max(1, Number(run?.totalDurationMs) || 1);
  return Math.min(1, Math.max(0, (Number(run?.logicalNowMs) || 0) / total));
});
const previewRemainingMs = computed(() => Math.max(0, (Number(previewRun.value?.totalDurationMs) || 0) - (Number(previewRun.value?.logicalNowMs) || 0)));
const previewOutputTargets = computed(() => (Array.isArray(previewRun.value?.outputTargets) ? previewRun.value.outputTargets : []));
const previewTargets = computed(() => previewOutputTargets.value.slice(0, PREVIEW_TARGET_VISIBLE_LIMIT));
const previewTargetOverflowCount = computed(() => Math.max(0, previewOutputTargets.value.length - PREVIEW_TARGET_VISIBLE_LIMIT));
const timelineProjectDuration = computed(() => {
  const project = draftState.value.project;
  return Math.max(
    Number(sceneDraft.value.summary?.countdownMs) || 0,
    Number(project?.durationMs) || 0,
    1,
  );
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
const mappingLabel = computed(() => {
  if (plan.value) return `${plan.value.targets?.length || 0} 条设备轨道 · ${statusLabel(plan.value.status)}`;
  if (sceneDraft.value.summary) return `${sceneDraft.value.summary.trackCount} 条同步轨道 · ${sceneDraft.value.summary.slotCount} 个设备实例`;
  if (timelineRows.value.length) return `${timelineRows.value.length} 条时间线轨道 · ${activeSlotCount.value} 个设备实例`;
  return '等待波形';
});

const profileLabels = Object.freeze({
  'dglab.coyote.v3': 'DG-Lab V3 电击主机',
  'dglab.coyote.v4': 'DG-Lab V4 电击主机',
  'ycy.ems.v1': 'YCY EMS V1 电击主机',
  'ycy.ems.v2': 'YCY EMS V2 电击主机',
  'cunzhi01.first-party': 'CUNZHI01 主机',
  'cunzhi01.v1': 'CUNZHI01 主机',
  'ycy.cup.v1': 'YCY 飞机杯 V1',
  'ycy.cup.v2.candidate': 'YCY 飞机杯 V2',
  'ycy.cup.v3.candidate': 'YCY 飞机杯 V3',
  'ycy.enema.v1': 'YCY 灌肠机 V1',
  'ycy.enema.v2.candidate': 'YCY 灌肠机 V2',
});
const roleLabels = Object.freeze({
  'electrical.primary': '电刺激',
  'cup.primary': '杯体动作',
  'enema.primary': '泵体动作',
  'cunzhi.motion': '震动动作',
});
const diagnosticLabels = Object.freeze({
  CUNZHI01_CARRIER_SEMANTICS_UNPROVEN: '载波频率与脉宽语义尚未证实，已阻断。',
  CUNZHI01_ENVELOPE_ONLY: '仅保留强弱轮廓，频率、脉宽与相位会丢失。',
  CUNZHI01_STRENGTH_CALIBRATION_REQUIRED: 'M 震动动作仍需目标量程校准。',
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

function formatCompactDuration(value) {
  const milliseconds = Number(value) || 0;
  if (milliseconds >= 60_000) {
    const minutes = Math.floor(milliseconds / 60_000);
    const seconds = Math.round((milliseconds % 60_000) / 1000);
    return seconds ? `${minutes}m${seconds}s` : `${minutes}m`;
  }
  if (milliseconds >= 1000) return `${(milliseconds / 1000).toFixed(milliseconds % 1000 ? 1 : 0)}s`;
  return `${Math.round(milliseconds)}ms`;
}

function strengthLabel(value) {
  const percent = Number(value) || 100;
  if (percent <= 30) return '轻触';
  if (percent <= 55) return '轻柔';
  if (percent <= 80) return '舒适';
  if (percent <= 105) return '明显';
  if (percent <= 130) return '推进';
  return '强烈';
}

function speedLabel(value) {
  const percent = Number(value) || 100;
  if (percent <= 40) return '慢推';
  if (percent <= 70) return '舒缓';
  if (percent <= 105) return '平稳';
  if (percent <= 145) return '紧凑';
  if (percent <= 175) return '追赶';
  return '快速';
}

const trackLoopDurationPresets = Object.freeze([250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000, 12_000, 16_000, 24_000, 30_000, 60_000]);
const startOffsetPresets = Object.freeze([0, 250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000, 12_000, 16_000, 30_000, 60_000]);
const strengthPresets = Object.freeze([
  { value: 15, label: '轻触' },
  { value: 35, label: '轻柔' },
  { value: 55, label: '舒适' },
  { value: 75, label: '起伏' },
  { value: 95, label: '明显' },
  { value: 115, label: '推进' },
  { value: 135, label: '强烈' },
  { value: 150, label: '峰值' },
]);
const speedPresets = Object.freeze([
  { value: 25, label: '慢推' },
  { value: 45, label: '舒缓' },
  { value: 65, label: '呼吸' },
  { value: 85, label: '平稳' },
  { value: 105, label: '跟拍' },
  { value: 125, label: '紧凑' },
  { value: 150, label: '追赶' },
  { value: 175, label: '快速' },
  { value: 200, label: '冲刺' },
]);
const actuatorPercentPresets = Object.freeze([
  { value: 0, label: '关闭' },
  { value: 15, label: '轻触' },
  { value: 25, label: '轻柔' },
  { value: 40, label: '舒适' },
  { value: 55, label: '起伏' },
  { value: 70, label: '明显' },
  { value: 85, label: '推进' },
  { value: 100, label: '峰值' },
]);
const sourceFallbackLabels = Object.freeze({
  library: '波形库',
  dglab: '导入文件',
  ycy: '录制动作',
});
const sourceStatusLabels = Object.freeze({
  library: '波形库',
  dglab: '导入入口',
  ycy: '录制入口',
});
const intakeProjectionMessages = Object.freeze({
  library: '从波形池拖轨道。',
  dglab: '导入后回时间线。',
  ycy: '录制后回时间线。',
});
const sourceChoices = Object.freeze([
  { key: 'library', label: '波形库', detail: '生成与收藏' },
  { key: 'dglab', label: '导入文件', detail: '文件适配' },
  { key: 'ycy', label: '录制动作', detail: '声音记录' },
]);
const loopCountOptions = Object.freeze([
  { value: 1, label: '一次' },
  { value: 2, label: '2 次' },
  { value: 3, label: '3 次' },
  { value: 4, label: '4 次' },
  { value: 5, label: '5 次' },
  { value: 6, label: '6 次' },
  { value: 8, label: '8 次' },
  { value: 10, label: '10 次' },
  { value: 12, label: '12 次' },
  { value: 16, label: '16 次' },
  { value: 24, label: '24 次' },
  { value: 32, label: '32 次' },
  { value: 48, label: '48 次' },
  { value: 64, label: '64 次' },
]);
const loopDurationPresets = Object.freeze([250, 500, 750, 1000, 1500, 2000, 3000, 4000, 6000, 8000, 12_000, 16_000, 24_000, 30_000, 45_000, 60_000, 90_000, 120_000, 180_000]);
const MATERIAL_PREVIEW_BAR_COUNT = 10;
const COLLAPSED_MATERIAL_CARD_LIMIT = 18;
const MATERIAL_RECORDS_STORAGE_KEY = 'xiaonian.signalLoom.materialRecords.v1';

function stringList(value) {
  return Array.isArray(value)
    ? value.map((item) => String(item || '').trim()).filter(Boolean).slice(0, 80)
    : [];
}

function readMaterialRecordState() {
  try {
    const raw = globalThis.localStorage?.getItem(MATERIAL_RECORDS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      order: stringList(parsed.order),
      hiddenIds: stringList(parsed.hiddenIds),
      favoriteIds: stringList(parsed.favoriteIds),
    };
  } catch (_) {
    return { order: [], hiddenIds: [], favoriteIds: [] };
  }
}

function writeMaterialRecordState(snapshot) {
  try {
    globalThis.localStorage?.setItem(MATERIAL_RECORDS_STORAGE_KEY, JSON.stringify({
      version: 1,
      order: stringList(snapshot.order),
      hiddenIds: stringList(snapshot.hiddenIds),
      favoriteIds: stringList(snapshot.favoriteIds),
      updatedAt: new Date().toISOString(),
    }));
  } catch (_) {}
}

const persistedMaterialRecords = readMaterialRecordState();
const materialWorkbench = reactive({
  expanded: false,
  order: persistedMaterialRecords.order,
  hiddenIds: persistedMaterialRecords.hiddenIds,
  favoriteIds: persistedMaterialRecords.favoriteIds,
  previewId: '',
  previewIntentId: '',
  previewIntentSource: '',
  selectedIds: [],
  dragId: '',
  dropId: '',
  timelineDragIds: [],
  timelineDropTrackKey: '',
  lastMovedId: '',
  lastAssignedSummary: '',
});
watch(() => [
  materialWorkbench.order.join('|'),
  materialWorkbench.hiddenIds.join('|'),
  materialWorkbench.favoriteIds.join('|'),
], () => writeMaterialRecordState(materialWorkbench), { flush: 'post' });

function materialFavoriteById(id) {
  return materialWorkbench.favoriteIds.includes(String(id || ''));
}
const countdownPresets = Object.freeze([
  { value: 0, label: '自动' },
  { value: 5_000, label: '5 秒' },
  { value: 10_000, label: '10 秒' },
  { value: 15_000, label: '15 秒' },
  { value: 30_000, label: '30 秒' },
  { value: 45_000, label: '45 秒' },
  { value: 60_000, label: '1 分' },
  { value: 90_000, label: '1.5 分' },
  { value: 120_000, label: '2 分' },
  { value: 180_000, label: '3 分' },
  { value: 300_000, label: '5 分' },
  { value: 600_000, label: '10 分' },
  { value: 900_000, label: '15 分' },
  { value: 1_800_000, label: '30 分' },
]);
const customPresetValues = reactive({
  trackDurationMs: [],
  trackStartMs: [],
  trackLoopCount: [],
  globalDurationMs: [],
  countdownMs: [],
  strengthPercent: [],
  speedPercent: [],
  actuatorPercent: [],
});
const hiddenPresetValues = reactive({
  trackDurationMs: [],
  trackStartMs: [],
  trackLoopCount: [],
  globalDurationMs: [],
  countdownMs: [],
  strengthPercent: [],
  speedPercent: [],
  actuatorPercent: [],
});
const cupPresets = Object.freeze([
  { key: 'gentle', label: '轻柔', values: [28, 18, 10] },
  { key: 'balanced', label: '均衡', values: [48, 36, 24] },
  { key: 'wave', label: '起伏', values: [62, 26, 46] },
]);
const cupChannels = Object.freeze(['A', 'B', 'C']);
const candidateProfiles = new Set([
  'ycy.cup.v2.candidate',
  'ycy.cup.v3.candidate',
  'ycy.enema.v2.candidate',
]);
const cunzhiProfileIds = new Set(['cunzhi01.first-party', 'cunzhi01.v1']);
const fleetLimits = Object.freeze({
  dglab: { min: 0, max: 4, perProfileMax: 4 },
  ycyEms: { min: 0, max: 4, perProfileMax: 4 },
  cunzhi: { min: 0, max: 2, perProfileMax: 2 },
  cup: { min: 0, max: 3, perProfileMax: 3 },
  enema: { min: 0, max: 3, perProfileMax: 3 },
});
const fleetCards = Object.freeze([
  // Workspace object model: 品牌、品类、实例、通道分四层。CUNZHI01 是独立品牌，
  // devices are never called materials; only waveforms, recordings and imports are materials.
  {
    key: 'dglab',
    label: 'DG-Lab 电击主机',
    shortLabel: 'DG 电击',
    detail: '每台主机都有 A/B 两条电刺激轨道',
    profiles: [
      { profileId: 'dglab.coyote.v4', label: 'DG-Lab V4', badge: '已确认', role: 'electrical.primary', slotRole: 'electrical-host', detail: 'A/B 双轨' },
      { profileId: 'dglab.coyote.v3', label: 'DG-Lab V3', badge: '已确认', role: 'electrical.primary', slotRole: 'electrical-host', detail: 'A/B 双轨' },
    ],
  },
  {
    key: 'ycyEms',
    label: 'YCY/Yokonex EMS',
    shortLabel: 'YCY EMS',
    detail: '品牌下可添加多台 EMS；杯体/灌肠是另两个品类',
    profiles: [
      { profileId: 'ycy.ems.v2', label: 'YCY EMS V2', badge: '已确认', role: 'electrical.primary', slotRole: 'electrical-host', detail: 'A/B + 反馈/步数/IMU' },
      { profileId: 'ycy.ems.v1', label: 'YCY EMS V1', badge: '已确认', role: 'electrical.primary', slotRole: 'electrical-host', detail: 'A/B 双轨' },
    ],
  },
  {
    key: 'cunzhi',
    label: 'CUNZHI01',
    shortLabel: 'CUNZHI01',
    detail: '独立品牌；电输出、震动与压力感应分轨显示',
    profiles: [
      { profileId: 'cunzhi01.first-party', label: 'CUNZHI01 V1', badge: '第一方', role: 'electrical.primary', slotRole: 'hybrid', detail: 'E/M/压力分离' },
    ],
  },
  {
    key: 'cup',
    label: 'YCY 飞机杯',
    shortLabel: 'YCY 杯',
    detail: '当前官方证据按 A/B/C 电机中性命名',
    profiles: [
      { profileId: 'ycy.cup.v1', label: 'YCY 飞机杯 V1 三通道', badge: '官方', role: 'cup.primary', slotRole: 'cup', detail: 'A/B/C 中性电机；显示名后续可由用户自定义' },
      { profileId: 'ycy.cup.v2.candidate', label: 'YCY 飞机杯 V2 三通道', badge: '功能映射待核验', role: 'cup.primary', slotRole: 'cup', detail: '同协议三通道可复用，功能名待官方/硬件映射', blocked: true },
      { profileId: 'ycy.cup.v3.candidate', label: 'YCY 飞机杯 V3 三通道', badge: '功能映射待核验', role: 'cup.primary', slotRole: 'cup', detail: '同协议三通道可复用，功能名待官方/硬件映射', blocked: true },
    ],
  },
  {
    key: 'enema',
    label: 'YCY 灌肠机',
    shortLabel: 'YCY 灌肠',
    detail: 'YCY 灌肠机 V1 只有泵体方向与时长，后续功能待证据',
    profiles: [
      { profileId: 'ycy.enema.v1', label: 'YCY 灌肠机 V1', badge: '官方', role: 'enema.primary', slotRole: 'enema', detail: '泵体/压力/电量' },
      { profileId: 'ycy.enema.v2.candidate', label: 'YCY 灌肠机 V2', badge: '功能映射待核验', role: 'enema.primary', slotRole: 'enema', detail: '流速/水温/充气待官方/硬件映射', blocked: true },
    ],
  },
]);
const projectTemplates = Object.freeze([
  {
    key: 'dual-dg-ycy-cunzhi',
    label: '多主机同台',
    kicker: '一页联动',
    detail: '两台 DG-Lab、一台 YCY EMS、一台 YCY 飞机杯与 CUNZHI01 同台。',
    lesson: 'CUNZHI01 保留电输出、震动、压力输入、踮脚输入和玩法状态。',
    waveform: [22, 58, 38, 82, 28, 68, 46, 74],
    chips: ['DG1/2', 'EMS', '杯ABC', 'C01感应'],
    engineering: {
      strengthPercent: 78,
      speedPercent: 102,
      channels: { A: true, B: true },
      frequencyHz: 30,
      pulseWidthUs: 52,
      loopDurationMs: 5000,
      loopCount: 4,
      totalDurationMs: 28_000,
      tempoBpm: 104,
    },
    fleet: {
      dglab: { 'dglab.coyote.v4': 2, 'dglab.coyote.v3': 0 },
      ycyEms: { 'ycy.ems.v2': 1, 'ycy.ems.v1': 0 },
      cunzhi: { 'cunzhi01.first-party': 1 },
      cup: { 'ycy.cup.v1': 1, 'ycy.cup.v2.candidate': 0, 'ycy.cup.v3.candidate': 0 },
      enema: { 'ycy.enema.v1': 0, 'ycy.enema.v2.candidate': 0 },
    },
    targets: { allowCunzhiEnvelope: false },
    linked: {
      cup: { A: 52, B: 24, C: 38, durationMs: 2500 },
      enema: { pump: 'peristaltic', state: 'forward', durationMs: 1000 },
      cunzhiMotion: { enabled: true, valuePercent: 34, durationMs: 1800 },
    },
    edits: [
      { family: 'dglab', profileId: 'dglab.coyote.v4', index: 1, endpointId: 'electrical.pulse', channel: 'A', startMs: 0, durationMs: 5000, loopCount: 4, countdownIncluded: true },
      { family: 'dglab', profileId: 'dglab.coyote.v4', index: 1, endpointId: 'electrical.pulse', channel: 'B', startMs: 1250, durationMs: 2500, loopCount: 6, countdownIncluded: true },
      { family: 'dglab', profileId: 'dglab.coyote.v4', index: 2, endpointId: 'electrical.pulse', channel: 'A', startMs: 500, durationMs: 3500, loopCount: 5, countdownIncluded: true },
      { family: 'dglab', profileId: 'dglab.coyote.v4', index: 2, endpointId: 'electrical.pulse', channel: 'B', startMs: 2500, durationMs: 3000, loopCount: 4, countdownIncluded: false },
      { family: 'ycyEms', profileId: 'ycy.ems.v2', endpointId: 'electrical.pulse', channel: 'A', startMs: 750, durationMs: 4000, loopCount: 4, countdownIncluded: true },
      { family: 'ycyEms', profileId: 'ycy.ems.v2', endpointId: 'electrical.pulse', channel: 'B', startMs: 1750, durationMs: 2500, loopCount: 5, countdownIncluded: false },
      { family: 'cup', profileId: 'ycy.cup.v1', endpointId: 'cup.motor.speed', channel: 'A', startMs: 0, durationMs: 2500, loopCount: 6, countdownIncluded: true },
      { family: 'cup', profileId: 'ycy.cup.v1', endpointId: 'cup.motor.speed', channel: 'B', startMs: 1000, durationMs: 2000, loopCount: 5, countdownIncluded: false },
      { family: 'cup', profileId: 'ycy.cup.v1', endpointId: 'cup.motor.speed', channel: 'C', startMs: 500, durationMs: 3500, loopCount: 4, countdownIncluded: true },
      { family: 'cunzhi', profileId: 'cunzhi01.first-party', endpointId: 'vibration.power', channel: 'M', startMs: 3000, durationMs: 1800, loopCount: 6, countdownIncluded: false },
    ],
    selected: { family: 'dglab', profileId: 'dglab.coyote.v4', index: 2, endpointId: 'electrical.pulse', channel: 'A' },
  },
  {
    key: 'tri-device-stagger',
    label: '三设备错峰',
    kicker: '联动模板',
    detail: 'DG-Lab 铺底，YCY EMS 延后回应，CUNZHI01 保留输出、感应和状态轨。',
    lesson: 'E 电输出默认等证据，M 震动可编排，压力/踮脚/玩法状态只读入场。',
    waveform: [18, 74, 32, 88, 42, 64, 26, 78],
    chips: ['DG A/B', 'YCY A/B', 'C01 E/M', '压/踮'],
    engineering: {
      strengthPercent: 88,
      speedPercent: 96,
      channels: { A: true, B: true },
      frequencyHz: 32,
      pulseWidthUs: 55,
      loopDurationMs: 6000,
      loopCount: 3,
      totalDurationMs: 24_000,
      tempoBpm: 96,
    },
    fleet: {
      dglab: { 'dglab.coyote.v4': 1, 'dglab.coyote.v3': 0 },
      ycyEms: { 'ycy.ems.v2': 1, 'ycy.ems.v1': 0 },
      cunzhi: { 'cunzhi01.first-party': 1 },
      cup: { 'ycy.cup.v1': 0, 'ycy.cup.v2.candidate': 0, 'ycy.cup.v3.candidate': 0 },
      enema: { 'ycy.enema.v1': 0, 'ycy.enema.v2.candidate': 0 },
    },
    targets: { allowCunzhiEnvelope: false },
    linked: {
      cup: { A: 40, B: 20, C: 0, durationMs: 1000 },
      enema: { pump: 'peristaltic', state: 'forward', durationMs: 1000 },
      cunzhiMotion: { enabled: true, valuePercent: 36, durationMs: 1500 },
    },
    edits: [
      { family: 'dglab', profileId: 'dglab.coyote.v4', endpointId: 'electrical.pulse', channel: 'A', startMs: 0, durationMs: 6000, loopCount: 3, countdownIncluded: true },
      { family: 'dglab', profileId: 'dglab.coyote.v4', endpointId: 'electrical.pulse', channel: 'B', startMs: 1500, durationMs: 3000, loopCount: 6, countdownIncluded: true },
      { family: 'ycyEms', profileId: 'ycy.ems.v2', endpointId: 'electrical.pulse', channel: 'A', startMs: 0, durationMs: 4000, loopCount: 4, countdownIncluded: true },
      { family: 'ycyEms', profileId: 'ycy.ems.v2', endpointId: 'electrical.pulse', channel: 'B', startMs: 1000, durationMs: 2000, loopCount: 5, countdownIncluded: false },
      { family: 'cunzhi', profileId: 'cunzhi01.first-party', endpointId: 'vibration.power', channel: 'M', startMs: 3000, durationMs: 1500, loopCount: 6, countdownIncluded: false },
    ],
    selected: { family: 'ycyEms', profileId: 'ycy.ems.v2', endpointId: 'electrical.pulse', channel: 'B' },
  },
  {
    key: 'enema-dual-host',
    label: '灌肠 + 双主机',
    kicker: '工程模板',
    detail: 'YCY 灌肠机 V1 只显示已证明泵体能力，同时保留 DG-Lab 与 YCY EMS 双主机。',
    lesson: '泵体轨、A/B 波形轨共用一条倒计时，但每条轨仍可独立循环。',
    waveform: [20, 40, 66, 36, 72, 42, 58, 28],
    chips: ['DG A/B', 'YCY A/B', '泵体'],
    engineering: {
      strengthPercent: 72,
      speedPercent: 84,
      channels: { A: true, B: true },
      frequencyHz: 24,
      pulseWidthUs: 50,
      loopDurationMs: 5000,
      loopCount: 4,
      totalDurationMs: 30_000,
      tempoBpm: 88,
    },
    fleet: {
      dglab: { 'dglab.coyote.v4': 1, 'dglab.coyote.v3': 0 },
      ycyEms: { 'ycy.ems.v2': 1, 'ycy.ems.v1': 0 },
      cunzhi: { 'cunzhi01.first-party': 0 },
      cup: { 'ycy.cup.v1': 0, 'ycy.cup.v2.candidate': 0, 'ycy.cup.v3.candidate': 0 },
      enema: { 'ycy.enema.v1': 1, 'ycy.enema.v2.candidate': 0 },
    },
    targets: { allowCunzhiEnvelope: false },
    linked: {
      cup: { A: 40, B: 20, C: 0, durationMs: 1000 },
      enema: { pump: 'peristaltic', state: 'forward', durationMs: 4000 },
      cunzhiMotion: { enabled: false, valuePercent: 30, durationMs: 1000 },
    },
    edits: [
      { family: 'dglab', profileId: 'dglab.coyote.v4', endpointId: 'electrical.pulse', channel: 'A', startMs: 0, durationMs: 5000, loopCount: 4, countdownIncluded: true },
      { family: 'dglab', profileId: 'dglab.coyote.v4', endpointId: 'electrical.pulse', channel: 'B', startMs: 2500, durationMs: 2500, loopCount: 5, countdownIncluded: true },
      { family: 'ycyEms', profileId: 'ycy.ems.v2', endpointId: 'electrical.pulse', channel: 'A', startMs: 1000, durationMs: 4500, loopCount: 4, countdownIncluded: true },
      { family: 'ycyEms', profileId: 'ycy.ems.v2', endpointId: 'electrical.pulse', channel: 'B', startMs: 0, durationMs: 3000, loopCount: 6, countdownIncluded: false },
      { family: 'enema', profileId: 'ycy.enema.v1', endpointId: 'pump.peristaltic', channel: null, startMs: 4000, durationMs: 4000, loopCount: 3, countdownIncluded: true },
    ],
    selected: { family: 'enema', profileId: 'ycy.enema.v1', endpointId: 'pump.peristaltic', channel: null },
  },
  {
    key: 'cup-with-ems',
    label: '杯体 + 电击',
    kicker: '学习模板',
    detail: 'YCY 飞机杯 V1 保留 A/B/C 中性电机名，和 YCY EMS A/B 轨同步。',
    lesson: '先看电机轨和电刺激轨如何共享时间，再替换某一条轨道波形。',
    waveform: [12, 38, 76, 44, 82, 52, 70, 24],
    chips: ['EMS', '杯ABC', '可加DG'],
    engineering: {
      strengthPercent: 64,
      speedPercent: 110,
      channels: { A: true, B: true },
      frequencyHz: 28,
      pulseWidthUs: 45,
      loopDurationMs: 4500,
      loopCount: 4,
      totalDurationMs: 20_000,
      tempoBpm: 118,
    },
    fleet: {
      dglab: { 'dglab.coyote.v4': 0, 'dglab.coyote.v3': 0 },
      ycyEms: { 'ycy.ems.v2': 1, 'ycy.ems.v1': 0 },
      cunzhi: { 'cunzhi01.first-party': 0 },
      cup: { 'ycy.cup.v1': 1, 'ycy.cup.v2.candidate': 0, 'ycy.cup.v3.candidate': 0 },
      enema: { 'ycy.enema.v1': 0, 'ycy.enema.v2.candidate': 0 },
    },
    targets: { allowCunzhiEnvelope: false },
    linked: {
      cup: { A: 58, B: 28, C: 44, durationMs: 2500 },
      enema: { pump: 'peristaltic', state: 'forward', durationMs: 1000 },
      cunzhiMotion: { enabled: false, valuePercent: 30, durationMs: 1000 },
    },
    edits: [
      { family: 'ycyEms', profileId: 'ycy.ems.v2', endpointId: 'electrical.pulse', channel: 'A', startMs: 0, durationMs: 4500, loopCount: 4, countdownIncluded: true },
      { family: 'ycyEms', profileId: 'ycy.ems.v2', endpointId: 'electrical.pulse', channel: 'B', startMs: 750, durationMs: 3000, loopCount: 5, countdownIncluded: true },
      { family: 'cup', profileId: 'ycy.cup.v1', endpointId: 'cup.motor.speed', channel: 'A', startMs: 0, durationMs: 2500, loopCount: 6, countdownIncluded: true },
      { family: 'cup', profileId: 'ycy.cup.v1', endpointId: 'cup.motor.speed', channel: 'B', startMs: 1000, durationMs: 2000, loopCount: 5, countdownIncluded: false },
      { family: 'cup', profileId: 'ycy.cup.v1', endpointId: 'cup.motor.speed', channel: 'C', startMs: 500, durationMs: 3500, loopCount: 4, countdownIncluded: true },
    ],
    selected: { family: 'cup', profileId: 'ycy.cup.v1', endpointId: 'cup.motor.speed', channel: 'A' },
  },
]);
const activeTemplateKey = ref('');
const WORKSPACE_HISTORY_LIMIT = 24;
const WORKSPACE_HISTORY_COALESCE_MS = 900;
const workspaceHistory = reactive({
  undoStack: [],
  redoStack: [],
  lastAction: '还没有修改',
  ariaMessage: '还没有可撤销的工作台修改',
  restoring: false,
  suspendAuto: false,
});
const projectVersionState = reactive({
  panelOpen: false,
  nameDraft: '当前编排',
  versions: [],
  lastSavedAt: '',
  message: '本地版本未保存',
  error: '',
});
const canUndoWorkspace = computed(() => workspaceHistory.undoStack.length > 0);
const canRedoWorkspace = computed(() => workspaceHistory.redoStack.length > 0);
const workspaceHistoryDisplayText = computed(() => compactWorkspaceHistoryLabel(workspaceHistory.lastAction));
const latestWorkbenchProjectVersion = computed(() => projectVersionState.versions[0] || null);
const workbenchProjectVersionCount = computed(() => projectVersionState.versions.length);
const workbenchProjectVersionButtonLabel = computed(() => {
  if (projectVersionState.error) return '版本需修复';
  if (!latestWorkbenchProjectVersion.value) return '保存版本';
  return `版本 ${workbenchProjectVersionCount.value}`;
});
const workbenchProjectVersionStatus = computed(() => {
  if (projectVersionState.error) return projectVersionState.error;
  if (!latestWorkbenchProjectVersion.value) return '仅保存在本机，不含设备授权';
  return `${formatVersionTimestamp(latestWorkbenchProjectVersion.value.createdAt)} · ${workbenchProjectVersionCount.value} 个本地版本`;
});

function clonePlain(value) {
  return JSON.parse(JSON.stringify(value ?? null));
}

function compactWorkspaceHistoryLabel(label) {
  const raw = String(label || '').trim();
  if (!raw || raw === '还没有修改') return '未修改';
  const prefix = raw.startsWith('已撤销：') ? '撤' : raw.startsWith('已重做：') ? '重' : '刚';
  const action = raw.replace(/^(刚刚：|已撤销：|已重做：)/, '');
  if (/套用/.test(action)) return `${prefix} 套模板`;
  if (/复制片段/.test(action)) return `${prefix} 复制片段`;
  if (/拆分片段/.test(action)) return `${prefix} 拆分片段`;
  if (/删除片段/.test(action)) return `${prefix} 删除片段`;
  if (/调整片段长度|片段时长/.test(action)) return `${prefix} 调长度`;
  if (/起点/.test(action)) return `${prefix} 调起点`;
  if (/循环/.test(action)) return `${prefix} 调循环`;
  if (/顺序/.test(action)) return `${prefix} 调顺序`;
  if (/加入/.test(action)) return `${prefix} 加波形`;
  if (/移出|隐藏/.test(action)) return `${prefix} 移波形`;
  if (/恢复/.test(action)) return `${prefix} 恢复`;
  if (/档位/.test(action)) return `${prefix} 改档位`;
  return `${prefix} 已修改`;
}

function replaceReactiveObject(target, source) {
  for (const key of Object.keys(target)) delete target[key];
  for (const [key, value] of Object.entries(source || {})) target[key] = clonePlain(value);
}

function snapshotWorkspaceState() {
  return {
    engineering: clonePlain(engineering),
    fleet: clonePlain(fleet),
    targets: clonePlain(targets),
    linked: clonePlain(linked),
    trackCellOverrides: clonePlain(trackCellOverrides),
    selectedTrackKey: selectedTrackKey.value,
    selectedTrackBySource: clonePlain(selectedTrackBySource),
    selectedClipByTrack: clonePlain(selectedClipByTrack),
    materialWorkbench: {
      expanded: materialWorkbench.expanded,
      order: clonePlain(materialWorkbench.order),
      hiddenIds: clonePlain(materialWorkbench.hiddenIds),
      favoriteIds: clonePlain(materialWorkbench.favoriteIds),
      previewId: materialWorkbench.previewId,
      selectedIds: clonePlain(materialWorkbench.selectedIds),
      lastMovedId: materialWorkbench.lastMovedId,
      lastAssignedSummary: materialWorkbench.lastAssignedSummary,
    },
    customPresetValues: clonePlain(customPresetValues),
    hiddenPresetValues: clonePlain(hiddenPresetValues),
    activeTemplateKey: activeTemplateKey.value,
  };
}

function workbenchProjectSnapshotContext() {
  return {
    source: timelineSource.value,
    mappingLabel: mappingLabel.value,
    selectedTrack: selectedTrackHeadline.value,
    devices: activeSlotCount.value,
    enabledTracks: activeEditableTrackCount.value,
    blockers: blockedTrackCount.value,
    countdown: totalCountdownLabel(),
  };
}

function loadWorkbenchProjectVersions() {
  try {
    const store = readWorkbenchProjectVersionStore(globalThis.localStorage);
    projectVersionState.versions = store.versions;
    projectVersionState.lastSavedAt = store.versions[0]?.createdAt || '';
    projectVersionState.message = store.versions.length
      ? `已载入 ${store.versions.length} 个本地版本`
      : '本地版本未保存';
    projectVersionState.error = '';
  } catch (error) {
    projectVersionState.versions = [];
    projectVersionState.lastSavedAt = '';
    projectVersionState.error = `${error?.message || '本地版本读取失败'}。可清理本地版本后重新保存。`;
    projectVersionState.message = '版本读取失败';
  }
}

function formatVersionTimestamp(value) {
  const date = new Date(value || '');
  if (Number.isNaN(date.getTime())) return '时间未知';
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  const hour = `${date.getHours()}`.padStart(2, '0');
  const minute = `${date.getMinutes()}`.padStart(2, '0');
  return `${month}-${day} ${hour}:${minute}`;
}

function saveWorkbenchProjectVersion() {
  try {
    const version = createWorkbenchProjectVersion({
      name: projectVersionState.nameDraft,
      snapshot: snapshotWorkspaceState(),
      context: workbenchProjectSnapshotContext(),
      now: Date.now(),
    });
    const store = addWorkbenchProjectVersion(globalThis.localStorage, version);
    projectVersionState.versions = store.versions;
    projectVersionState.lastSavedAt = version.createdAt;
    projectVersionState.nameDraft = version.name;
    projectVersionState.message = `已保存：${version.name}`;
    projectVersionState.error = '';
    workspaceHistory.lastAction = `刚刚：保存版本`;
    workspaceHistory.ariaMessage = `已保存本地项目版本：${version.name}`;
  } catch (error) {
    projectVersionState.error = `${error?.message || '本地版本保存失败'}。请保留当前页面后重试。`;
    projectVersionState.message = '保存失败';
  }
}

function restoreWorkbenchProjectVersion(version) {
  if (!version?.project) return;
  try {
    const before = snapshotWorkspaceState();
    const restored = projectSnapshotToWorkspaceState(version.project);
    restoreWorkspaceSnapshot(restored);
    const after = snapshotWorkspaceState();
    if (!workspaceSnapshotsEqual(before, after)) pushWorkspaceHistory(`恢复版本 ${version.name}`, before, after);
    projectVersionState.message = `已恢复：${version.name}`;
    projectVersionState.error = '';
  } catch (error) {
    projectVersionState.error = `${error?.message || '本地版本恢复失败'}。当前编排未被替换。`;
    projectVersionState.message = '恢复失败';
  }
}

function restoreWorkspaceSnapshot(snapshot) {
  workspaceHistory.restoring = true;
  try {
    replaceReactiveObject(engineering, snapshot?.engineering);
    replaceReactiveObject(fleet, snapshot?.fleet);
    replaceReactiveObject(targets, snapshot?.targets);
    replaceReactiveObject(linked, snapshot?.linked);
    replaceReactiveObject(trackCellOverrides, snapshot?.trackCellOverrides);
    replaceReactiveObject(selectedTrackBySource, snapshot?.selectedTrackBySource);
    replaceReactiveObject(selectedClipByTrack, snapshot?.selectedClipByTrack);
    replaceReactiveObject(customPresetValues, snapshot?.customPresetValues);
    replaceReactiveObject(hiddenPresetValues, snapshot?.hiddenPresetValues);
    const materialSnapshot = snapshot?.materialWorkbench || {};
    materialWorkbench.expanded = materialSnapshot.expanded === true;
    materialWorkbench.order = stringList(materialSnapshot.order);
    materialWorkbench.hiddenIds = stringList(materialSnapshot.hiddenIds);
    materialWorkbench.favoriteIds = stringList(materialSnapshot.favoriteIds);
    materialWorkbench.previewId = String(materialSnapshot.previewId || '');
    materialWorkbench.selectedIds = stringList(materialSnapshot.selectedIds);
    materialWorkbench.lastMovedId = String(materialSnapshot.lastMovedId || '');
    materialWorkbench.lastAssignedSummary = String(materialSnapshot.lastAssignedSummary || '');
    materialWorkbench.previewIntentId = '';
    materialWorkbench.previewIntentSource = '';
    materialWorkbench.timelineDragIds = [];
    materialWorkbench.timelineDropTrackKey = '';
    materialWorkbench.dragId = '';
    materialWorkbench.dropId = '';
    activeTemplateKey.value = String(snapshot?.activeTemplateKey || '');
    selectedTrackKey.value = String(snapshot?.selectedTrackKey || '');
    localError.value = '';
  } finally {
    workspaceHistory.restoring = false;
  }
}

function workspaceSnapshotsEqual(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function withWorkspaceHistorySuspended(mutator) {
  const previous = workspaceHistory.suspendAuto;
  workspaceHistory.suspendAuto = true;
  try {
    return mutator();
  } finally {
    workspaceHistory.suspendAuto = previous;
  }
}

function pushWorkspaceHistory(label, before, after, options = {}) {
  const now = Date.now();
  const last = workspaceHistory.undoStack.at(-1);
  const coalesceKey = options.coalesceKey || '';
  if (coalesceKey && last?.coalesceKey === coalesceKey && now - last.updatedAt <= WORKSPACE_HISTORY_COALESCE_MS) {
    last.label = label;
    last.after = after;
    last.updatedAt = now;
  } else {
    workspaceHistory.undoStack.push({ label, before, after, coalesceKey, updatedAt: now });
    if (workspaceHistory.undoStack.length > WORKSPACE_HISTORY_LIMIT) workspaceHistory.undoStack.shift();
  }
  workspaceHistory.redoStack = [];
  workspaceHistory.lastAction = `刚刚：${label}`;
  workspaceHistory.ariaMessage = workspaceHistory.lastAction;
}

function commitWorkspaceMutation(label, mutator, options = {}) {
  if (workspaceHistory.restoring || workspaceHistory.suspendAuto) return mutator();
  const before = snapshotWorkspaceState();
  const result = withWorkspaceHistorySuspended(mutator);
  const after = snapshotWorkspaceState();
  if (!workspaceSnapshotsEqual(before, after)) pushWorkspaceHistory(label, before, after, options);
  return result;
}

function undoWorkspaceAction() {
  const entry = workspaceHistory.undoStack.pop();
  if (!entry) return;
  restoreWorkspaceSnapshot(entry.before);
  workspaceHistory.redoStack.push(entry);
  workspaceHistory.lastAction = `已撤销：${entry.label}`;
  workspaceHistory.ariaMessage = workspaceHistory.lastAction;
}

function redoWorkspaceAction() {
  const entry = workspaceHistory.redoStack.pop();
  if (!entry) return;
  restoreWorkspaceSnapshot(entry.after);
  workspaceHistory.undoStack.push({ ...entry, updatedAt: Date.now() });
  workspaceHistory.lastAction = `已重做：${entry.label}`;
  workspaceHistory.ariaMessage = workspaceHistory.lastAction;
}

function trackFieldHistoryLabel(field) {
  if (field === 'enabled') return '启用状态';
  if (field === 'countdownIncluded') return '倒计时';
  if (field === 'materialId') return '波形';
  if (field === 'startMs') return '起点';
  if (field === 'durationMs') return '片段';
  if (field === 'loopCount') return '循环';
  return '轨道';
}

function engineeringHistoryLabel(field) {
  const labels = {
    strengthPercent: '全局强弱',
    speedPercent: '全局速度',
    loopCount: '全局循环',
    loopDurationMs: '全局片段',
    totalDurationMs: '总倒计时',
    frequencyHz: '脉冲频率',
    pulseWidthUs: '脉冲宽度',
    phaseDegrees: '相位偏移',
    sampleIntervalMs: '采样间隔',
    tempoBpm: '节拍速度',
    beatsPerBar: '每小节拍数',
    beatUnit: '拍号单位',
    maxDriftMs: '漂移上限',
    staleReadbackMs: '回读失效',
  };
  return labels[field] || '工程参数';
}

function linkedHistoryLabel(group, field = '') {
  if (group === 'cup') return field === 'durationMs' ? '杯体持续时间' : '杯体电机';
  if (group === 'enema') return field === 'action' ? '灌肠动作' : '灌肠持续时间';
  if (group === 'cunzhiMotion') return field === 'valuePercent' ? 'CUNZHI01 震动强弱' : 'CUNZHI01 震动持续时间';
  return '联动动作';
}

function askXiaonianAboutWorkspace() {
  emit('ask-xiaonian', {
    prompt: xiaonianWorkspacePrompt.value,
    context: xiaonianWorkspaceContext.value,
  });
}

function fleetCard(key) {
  return fleetCards.find((card) => card.key === key);
}

function profileMeta(profileId) {
  return fleetCards.flatMap((card) => card.profiles.map((profile) => ({ ...profile, groupKey: card.key })))
    .find((profile) => profile.profileId === profileId) || null;
}

function profileCount(key, profileId) {
  return Math.max(0, Number(fleet[key]?.[profileId]) || 0);
}

function familyCount(key) {
  return Object.values(fleet[key] || {}).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
}

function selectedProfiles(key) {
  return Object.entries(fleet[key] || {})
    .filter(([, count]) => Number(count) > 0)
    .map(([profileId]) => profileId);
}

function clampProfileCount(key, profileId, value = fleet[key]?.[profileId]) {
  const limits = fleetLimits[key] || { min: 0, max: 1, perProfileMax: 1 };
  const currentWithoutProfile = Object.entries(fleet[key] || {})
    .filter(([id]) => id !== profileId)
    .reduce((sum, [, count]) => sum + Math.max(0, Number(count) || 0), 0);
  const maxByFamily = Math.max(limits.min, limits.max - currentWithoutProfile);
  const max = Math.min(limits.perProfileMax, maxByFamily);
  fleet[key][profileId] = Math.min(max, Math.max(limits.min, Math.round(Number(value) || 0)));
}

function changeProfileCount(key, profileId, delta) {
  const profile = profileMeta(profileId);
  commitWorkspaceMutation(`调整 ${profile?.label || profileId} 数量`, () => {
    clampProfileCount(key, profileId, profileCount(key, profileId) + delta);
  }, { coalesceKey: `fleet:${key}:${profileId}` });
}

function applyFleetPreset(fleetPreset) {
  for (const [family, profiles] of Object.entries(fleetPreset || {})) {
    for (const [profileId, count] of Object.entries(profiles)) {
      if (fleet[family] && Object.hasOwn(fleet[family], profileId)) {
        fleet[family][profileId] = count;
        clampProfileCount(family, profileId);
      }
    }
  }
}

function slotIdForTemplateTrack(track) {
  const index = Math.max(1, Math.round(Number(track.index) || 1));
  return `${track.family}-${String(track.profileId || '').replaceAll('.', '-')}-${index}`;
}

function templateTrackEditKey(track) {
  return sceneTrackEditKey(slotIdForTemplateTrack(track), track.endpointId, track.channel || null);
}

function resetTrackOverrides() {
  for (const key of Object.keys(trackCellOverrides)) delete trackCellOverrides[key];
}

function applyTemplateEngineering(template) {
  for (const [key, value] of Object.entries(template.engineering || {})) {
    if (key === 'channels') {
      engineering.channels = { A: value?.A === true, B: value?.B === true };
    } else if (Object.hasOwn(engineering, key)) {
      engineering[key] = value;
    }
  }
}

function applyTemplateLinked(template) {
  for (const [group, values] of Object.entries(template.linked || {})) {
    if (linked[group]) Object.assign(linked[group], values);
  }
}

function rememberTemplatePresetValues(template) {
  for (const edit of template.edits || []) {
    addPresetValue('trackDurationMs', edit.durationMs);
    addPresetValue('trackStartMs', edit.startMs || 0);
    addPresetValue('trackLoopCount', edit.loopCount || 1);
  }
  if (template.engineering?.totalDurationMs !== undefined) addPresetValue('countdownMs', template.engineering.totalDurationMs);
  if (template.engineering?.strengthPercent !== undefined) addPresetValue('strengthPercent', template.engineering.strengthPercent);
  if (template.engineering?.speedPercent !== undefined) addPresetValue('speedPercent', template.engineering.speedPercent);
}

function applyProjectTemplate(template) {
  commitWorkspaceMutation(`套用 ${template.label}`, () => {
    applyFleetPreset(template.fleet);
    applyTemplateEngineering(template);
    applyTemplateLinked(template);
    targets.allowCunzhiEnvelope = template.targets?.allowCunzhiEnvelope === true;
    resetTrackOverrides();
    for (const track of template.edits || []) {
      trackCellOverrides[templateTrackEditKey(track)] = {
        enabled: track.enabled !== false,
        materialId: track.materialId || selectedMaterialId.value,
        startMs: track.startMs || 0,
        durationMs: track.durationMs || engineering.loopDurationMs,
        loopCount: track.loopCount || engineering.loopCount,
        countdownIncluded: track.countdownIncluded !== false,
      };
    }
    rememberTemplatePresetValues(template);
    activeTemplateKey.value = template.key;
    const selected = template.selected ? templateTrackEditKey(template.selected) : '';
    const selectedKey = selected || templateTrackEditKey((template.edits || [])[0] || {});
    if (selectedKey) selectedTrackBySource[timelineSource.value] = selectedKey;
    selectedTrackKey.value = selectedKey;
  });
}

function countText(count) {
  return `${Number(count) || 0} 台`;
}

function totalCountdownLabel() {
  return engineering.totalDurationMs ? formatControlDuration(engineering.totalDurationMs) : '随时间线';
}

function secondsInputValue(milliseconds) {
  const seconds = (Number(milliseconds) || 0) / 1000;
  return Math.round(seconds * 100) / 100;
}

function secondsRangeMax(milliseconds, fallbackMaxMs = MAX_TIMELINE_LOOP_MS, hardMaxMs = 3_600_000) {
  return secondsInputValue(Math.min(hardMaxMs, Math.max(fallbackMaxMs, Number(milliseconds) || 0)));
}

function timelineRowStartRangeSeconds(row) {
  return secondsInputValue(Math.min(
    3_600_000,
    Math.max(60_000, timelineProjectDuration.value, timelineRowTotalMs(row)),
  ));
}

function trackCellStartRangeSeconds(cell) {
  return secondsInputValue(Math.min(
    3_600_000,
    Math.max(60_000, timelineProjectDuration.value, trackCellTotalMs(cell)),
  ));
}

function formatControlDuration(value) {
  const milliseconds = Number(value) || 0;
  if (milliseconds >= 60_000) return formatDuration(milliseconds);
  return `${secondsInputValue(milliseconds)} 秒`;
}

function formatControlCompactDuration(value) {
  const milliseconds = Number(value) || 0;
  if (milliseconds >= 60_000) return formatCompactDuration(milliseconds);
  return `${secondsInputValue(milliseconds)}s`;
}

function millisecondsFromSeconds(value, fallback = 0) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds)) return fallback;
  return normalizeTimelineMs(seconds * 1000, { fallback });
}

function normalizeTimelineInteger(value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const numeric = Number(value);
  const resolved = Number.isFinite(numeric) ? numeric : fallback;
  return Math.min(max, Math.max(min, Math.round(resolved)));
}

function normalizeTimelineMs(value, options = {}) {
  const {
    fallback = 0,
    min = 0,
    max = 3_600_000,
  } = options;
  return normalizeTimelineInteger(value, fallback, min, max);
}

function normalizeTimelineLoopCount(value, fallback = 1) {
  return normalizeTimelineInteger(value, fallback, 1, 512);
}

function clampMilliseconds(value, min, max) {
  return normalizeTimelineMs(value, { min, max });
}

function updateTrackCellSeconds(cell, field, seconds, minMs = 0, maxMs = 3_600_000) {
  updateTrackCell(cell, field, clampMilliseconds(millisecondsFromSeconds(seconds, trackCellValue(cell, field)), minMs, maxMs));
}

function updateTrackCellLoopCount(cell, value) {
  updateTrackCell(cell, 'loopCount', normalizeTimelineLoopCount(value));
}

function updateEngineeringSeconds(field, seconds, minMs = 0, maxMs = 3_600_000) {
  commitWorkspaceMutation(engineeringHistoryLabel(field), () => {
    engineering[field] = clampMilliseconds(millisecondsFromSeconds(seconds, engineering[field]), minMs, maxMs);
  }, { coalesceKey: `engineering:${field}` });
}

function updateEngineeringMilliseconds(field, value, minMs = 0, maxMs = 3_600_000) {
  commitWorkspaceMutation(engineeringHistoryLabel(field), () => {
    engineering[field] = clampMilliseconds(value, minMs, maxMs);
  }, { coalesceKey: `engineering:${field}` });
}

function updateEngineeringCount(field, value) {
  commitWorkspaceMutation(engineeringHistoryLabel(field), () => {
    engineering[field] = normalizeTimelineLoopCount(value);
  }, { coalesceKey: `engineering:${field}` });
}

function updateEngineeringNumber(field, value, min, max) {
  commitWorkspaceMutation(engineeringHistoryLabel(field), () => {
    engineering[field] = Math.min(max, Math.max(min, Math.round(Number(value) || min)));
  }, { coalesceKey: `engineering:${field}` });
}

function updateEngineeringPercent(field, value, min = 0, max = 200) {
  commitWorkspaceMutation(engineeringHistoryLabel(field), () => {
    engineering[field] = Math.min(max, Math.max(min, Math.round(Number(value) || 0)));
  }, { coalesceKey: `engineering:${field}` });
}

function updateCupChannelPercent(channel, value) {
  commitWorkspaceMutation(`杯体 ${channel} 电机`, () => {
    linked.cup[channel] = Math.min(100, Math.max(0, Math.round(Number(value) || 0)));
  }, { coalesceKey: `linked:cup:${channel}` });
}

function updateCunzhiMotionPercent(value) {
  commitWorkspaceMutation(linkedHistoryLabel('cunzhiMotion', 'valuePercent'), () => {
    linked.cunzhiMotion.valuePercent = Math.min(100, Math.max(0, Math.round(Number(value) || 0)));
  }, { coalesceKey: 'linked:cunzhiMotion:valuePercent' });
}

function updateCunzhiMotionEnabled(value) {
  commitWorkspaceMutation('CUNZHI01 M 震动动作', () => {
    linked.cunzhiMotion.enabled = value === true;
  }, { coalesceKey: 'linked:cunzhiMotion:enabled' });
}

function updateEnemaCalibration(field, value) {
  commitWorkspaceMutation(field === 'pump' ? '灌肠泵体' : '灌肠方向', () => {
    linked.enema[field] = String(value || '');
  }, { coalesceKey: `linked:enema:${field}` });
}

function updateCunzhiEnvelopePreviewAllowed(value) {
  commitWorkspaceMutation('CUNZHI01 强弱轮廓预览', () => {
    targets.allowCunzhiEnvelope = value === true;
  }, { coalesceKey: 'targets:cunzhi-envelope' });
}

function selectedTrackIsCupMotor(cell) {
  return cell?.endpointId === 'cup.motor.speed' && cupChannels.includes(cell.channel);
}

function selectedTrackIsEnemaPump(cell) {
  return cell?.endpointId === 'pump.peristaltic' || cell?.endpointId === 'pump.extraction';
}

function selectedTrackIsCunzhiMotion(cell) {
  return cell?.endpointId === 'vibration.power';
}

function selectedCupChannel(cell) {
  return cupChannels.includes(cell?.channel) ? cell.channel : 'A';
}

function selectedCupChannelPercent(cell) {
  return linked.cup[selectedCupChannel(cell)] || 0;
}

function selectedTrackDomainLabel(cell) {
  if (selectedTrackIsCupMotor(cell)) return `${selectedCupChannel(cell)} 电机`;
  if (selectedTrackIsEnemaPump(cell)) return cell.endpointId === 'pump.extraction' ? '抽水泵' : '蠕动泵';
  if (selectedTrackIsCunzhiMotion(cell)) return 'M 震动';
  return '';
}

function presetBaseValues(kind) {
  if (kind === 'trackDurationMs') return trackLoopDurationPresets;
  if (kind === 'trackStartMs') return startOffsetPresets;
  if (kind === 'trackLoopCount') return loopCountOptions.map((item) => item.value);
  if (kind === 'globalDurationMs') return loopDurationPresets;
  if (kind === 'countdownMs') return countdownPresets.map((item) => item.value);
  if (kind === 'strengthPercent') return strengthPresets.map((item) => item.value);
  if (kind === 'speedPercent') return speedPresets.map((item) => item.value);
  if (kind === 'actuatorPercent') return actuatorPercentPresets.map((item) => item.value);
  return [];
}

function normalizePresetValue(kind, value) {
  if (kind === 'trackLoopCount') return Math.min(512, Math.max(1, Math.round(Number(value) || 1)));
  if (kind === 'strengthPercent') return Math.min(150, Math.max(10, Math.round(Number(value) || 10)));
  if (kind === 'speedPercent') return Math.min(200, Math.max(25, Math.round(Number(value) || 25)));
  if (kind === 'actuatorPercent') return Math.min(100, Math.max(0, Math.round(Number(value) || 0)));
  const min = kind === 'trackDurationMs' ? MIN_TIMELINE_CLIP_MS : 0;
  const max = kind === 'trackDurationMs' ? MAX_TIMELINE_LOOP_MS : 3_600_000;
  return clampMilliseconds(value, min, max);
}

function presetValues(kind) {
  const hidden = new Set(hiddenPresetValues[kind] || []);
  return [...new Set([...presetBaseValues(kind), ...(customPresetValues[kind] || [])])]
    .map((value) => normalizePresetValue(kind, value))
    .filter((value) => !hidden.has(value))
    .sort((left, right) => left - right)
    .slice(0, 48);
}

function isPresetVisible(kind, value) {
  return presetValues(kind).includes(normalizePresetValue(kind, value));
}

function addPresetValue(kind, value) {
  commitWorkspaceMutation('更新档位库', () => {
    const normalized = normalizePresetValue(kind, value);
    const hidden = hiddenPresetValues[kind] || [];
    const hiddenIndex = hidden.indexOf(normalized);
    if (hiddenIndex >= 0) hidden.splice(hiddenIndex, 1);
    const base = presetBaseValues(kind);
    const custom = customPresetValues[kind] || [];
    if (!base.includes(normalized) && !custom.includes(normalized)) custom.push(normalized);
  }, { coalesceKey: `preset:${kind}:add` });
}

function removePresetValue(kind, value) {
  commitWorkspaceMutation('更新档位库', () => {
    const normalized = normalizePresetValue(kind, value);
    const custom = customPresetValues[kind] || [];
    const customIndex = custom.indexOf(normalized);
    if (customIndex >= 0) {
      custom.splice(customIndex, 1);
      return;
    }
    const hidden = hiddenPresetValues[kind] || [];
    if (presetBaseValues(kind).includes(normalized) && !hidden.includes(normalized)) hidden.push(normalized);
  }, { coalesceKey: `preset:${kind}:remove` });
}

function previewStatusLabel(run) {
  if (!run) return '未开始';
  if (run.status === 'running') return '检查中';
  if (run.finalZeroAcknowledged) return '已归零';
  if (run.status === 'stopped') return '已停止';
  if (run.status === 'completed') return '已完成';
  return run.status || '未知';
}

function profileShortLabel(profileId) {
  if (profileId === 'dglab.coyote.v4') return 'V4';
  if (profileId === 'dglab.coyote.v3') return 'V3';
  if (profileId === 'ycy.ems.v2') return 'EMS V2';
  if (profileId === 'ycy.ems.v1') return 'EMS V1';
  if (profileId === 'ycy.cup.v1') return '飞机杯V1';
  if (profileId === 'ycy.cup.v2.candidate') return '飞机杯V2';
  if (profileId === 'ycy.cup.v3.candidate') return '飞机杯V3';
  if (profileId === 'ycy.enema.v1') return '灌肠V1';
  if (profileId === 'ycy.enema.v2.candidate') return '灌肠V2';
  if (profileId === 'cunzhi01.first-party' || profileId === 'cunzhi01.v1') return 'C01 V1';
  return 'V1';
}

function indexedSlots(key, role, profileId, count, labelFactory, fields = {}) {
  return Array.from({ length: Math.max(0, Number(count) || 0) }, (_, index) => ({
    key: `${key}-${index + 1}`,
    role,
    profileId,
    instance: index + 1,
    label: labelFactory(index + 1),
    ...fields,
  }));
}

const displaySlots = computed(() => {
  const cupCount = timelineSource.value === 'ycy' && state.ycyReplayImport
    ? Math.max(1, profileCount('cup', 'ycy.cup.v1'))
    : profileCount('cup', 'ycy.cup.v1');
  const slotRows = [];
  for (const card of fleetCards) {
    for (const profile of card.profiles) {
      const count = profile.profileId === 'ycy.cup.v1' ? cupCount : profileCount(card.key, profile.profileId);
      const role = profile.role;
      const profileId = profile.profileId === 'cunzhi01.first-party' ? 'cunzhi01.first-party' : profile.profileId;
      const labelFactory = (index) => `${profile.label} #${index}`;
      const common = {
        blocked: profile.blocked === true,
        blockedReason: profile.blocked ? `${profile.detail}；小念暂不生成执行轨道。` : '',
        groupKey: card.key,
        slotRole: profile.slotRole,
      };
      if (card.key === 'cunzhi') {
        slotRows.push(...indexedSlots('cunzhi', role, profileId, count, (index) => `CUNZHI01 V1 #${index}`, {
          ...common,
          channelOverride: 'E',
          singleElectricalLane: true,
        }));
        continue;
      }
      if (card.key === 'dglab' || card.key === 'ycyEms') {
        slotRows.push(...indexedSlots(card.key, role, profileId, count, (index) => `${profile.label} #${index}`, common));
        continue;
      }
      slotRows.push(...indexedSlots(card.key, role, profileId, count, labelFactory, common));
    }
  }
  return [
    ...slotRows,
  ];
});
const activeSlotCount = computed(() => sceneSlots.value.length);

function applyCupPreset(preset) {
  commitWorkspaceMutation(`杯体动作 ${preset.label}`, () => {
    [linked.cup.A, linked.cup.B, linked.cup.C] = preset.values;
  });
}

function cupPresetActive(preset) {
  return [linked.cup.A, linked.cup.B, linked.cup.C].every((value, index) => value === preset.values[index]);
}

function setEnemaAction(action) {
  commitWorkspaceMutation(linkedHistoryLabel('enema', 'action'), () => {
    if (action === 'drain') {
      linked.enema.pump = 'extraction';
      linked.enema.state = 'forward';
      return;
    }
    linked.enema.pump = 'peristaltic';
    linked.enema.state = 'forward';
  }, { coalesceKey: 'linked:enema:action' });
}

function enemaActionActive(action) {
  return action === 'drain'
    ? linked.enema.pump === 'extraction'
    : linked.enema.pump === 'peristaltic' && linked.enema.state === 'forward';
}

const sourceMaterialOptions = computed(() => {
  const rows = draftState.value.project?.materials?.waveforms || [];
  return rows.map((item, index) => ({
    value: item.id,
    label: item.label || '波形',
    selected: item.selected === true,
    sourceLabel: item.sourceLabel || materialSourceLabel(item),
    recordKind: item.recordKind || 'library',
    materialVersion: item.materialVersion || '',
    signature: item.signature || '',
    similarityKey: item.similarityKey || item.dedupeKey || item.signature || '',
    dedupeKey: item.dedupeKey || item.similarityKey || item.signature || '',
    source: item.source || null,
    provenance: item.provenance || null,
    preview: item.preview || null,
    favorite: materialFavoriteById(item.id),
    bodyLabel: materialBodyLabel(item),
    durationLabel: materialDurationLabel(item),
    qualityLabel: materialQualityLabel(item),
    previewHint: materialPreviewHint(item),
    waveformBars: materialPreviewBars(item, index),
    tracks: Array.isArray(item.tracks) ? item.tracks : [],
  }));
});

const materialDuplicateGroupSizes = computed(() => {
  const counts = new Map();
  for (const item of sourceMaterialOptions.value) {
    const key = item.dedupeKey || item.similarityKey || item.signature;
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
});

watch(sourceMaterialOptions, (items) => {
  const validIds = new Set(items.map((item) => item.value));
  materialWorkbench.order = materialWorkbench.order.filter((id) => validIds.has(id));
  materialWorkbench.hiddenIds = materialWorkbench.hiddenIds.filter((id) => validIds.has(id));
  if (materialWorkbench.previewId && !validIds.has(materialWorkbench.previewId)) materialWorkbench.previewId = '';
  if (materialWorkbench.previewIntentId && !validIds.has(materialWorkbench.previewIntentId)) clearMaterialNaturalPreview();
  materialWorkbench.selectedIds = materialWorkbench.selectedIds.filter((id) => validIds.has(id));
  if (materialWorkbench.dragId && !validIds.has(materialWorkbench.dragId)) materialWorkbench.dragId = '';
  if (materialWorkbench.dropId && !validIds.has(materialWorkbench.dropId)) materialWorkbench.dropId = '';
  materialWorkbench.timelineDragIds = materialWorkbench.timelineDragIds.filter((id) => validIds.has(id));
  if (materialWorkbench.lastMovedId && !validIds.has(materialWorkbench.lastMovedId)) materialWorkbench.lastMovedId = '';
}, { immediate: true });

watch(() => props.source, () => {
  materialWorkbench.lastMovedId = '';
  materialWorkbench.lastAssignedSummary = '';
  materialWorkbench.selectedIds = [];
  materialWorkbench.expanded = false;
  materialWorkbench.timelineDragIds = [];
  materialWorkbench.timelineDropTrackKey = '';
  clearMaterialNaturalPreview();
  clearMaterialDragState();
});

function normalizedMaterialOrderIds() {
  const sourceIds = sourceMaterialOptions.value.map((item) => item.value);
  const sourceIdSet = new Set(sourceIds);
  const explicit = materialWorkbench.order.filter((id) => sourceIdSet.has(id));
  return [...explicit, ...sourceIds.filter((id) => !explicit.includes(id))];
}

const orderedSourceMaterialOptions = computed(() => {
  const byId = new Map(sourceMaterialOptions.value.map((item) => [item.value, item]));
  return normalizedMaterialOrderIds().map((id) => byId.get(id)).filter(Boolean);
});

const materialOptions = computed(() => orderedSourceMaterialOptions.value.filter((item) => !materialWorkbench.hiddenIds.includes(item.value)));
const sourceMaterialCount = computed(() => sourceMaterialOptions.value.length);
const hiddenMaterialCount = computed(() => materialWorkbench.hiddenIds.length);
const activePreviewMaterialId = computed(() => materialWorkbench.previewIntentId || materialWorkbench.previewId);
const previewingMaterial = computed(() => orderedSourceMaterialOptions.value.find((item) => item.value === activePreviewMaterialId.value) || null);
const pinnedPreviewingMaterial = computed(() => orderedSourceMaterialOptions.value.find((item) => item.value === materialWorkbench.previewId) || null);

const selectedMaterialId = computed(() => {
  const rows = materialOptions.value;
  return rows.find((item) => item.selected)?.value || rows[0]?.value || 'current';
});

function clipTimingForTrack(track) {
  const clip = track?.clips?.[0];
  if (clip) {
    return {
      durationMs: Number(clip.durationMs) || 1000,
      loopCount: Number(clip.loopCount) || 1,
      startMs: Number(clip.startMs) || 0,
    };
  }
  const event = track?.events?.[0];
  return {
    durationMs: Number(event?.durationMs) || 1000,
    loopCount: 1,
    startMs: Number(event?.atMs) || 0,
  };
}

function trackCellKey(slot, endpointId, channel = null) {
  return sceneTrackEditKey(slot.id, endpointId, channel);
}

function trackCellEdit(cell) {
  if (!cell?.key) return {};
  return trackCellOverrides[cell.key] || {};
}

function normalizedClipId(value, fallback = 'clip') {
  return String(value || fallback)
    .toLowerCase()
    .replace(/[^a-z0-9._:-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || fallback;
}

function normalizeTrackClip(cell, clip = {}, index = 0) {
  return {
    id: normalizedClipId(clip.id, `${cell.key}-clip-${index + 1}`),
    materialId: String(clip.materialId || cell.materialId || 'current'),
    ...(clip.materialVersion ? { materialVersion: String(clip.materialVersion).slice(0, 80) } : {}),
    ...(clip.frozen === true ? { frozen: true } : {}),
    ...(clip.fallback && typeof clip.fallback === 'object' ? { fallback: clip.fallback } : {}),
    startMs: normalizeTimelineMs(clip.startMs ?? cell.startMs, { fallback: cell.startMs || 0 }),
    durationMs: normalizeTimelineMs(clip.durationMs ?? cell.durationMs, { fallback: cell.durationMs || MIN_TIMELINE_CLIP_MS, min: MIN_TIMELINE_CLIP_MS, max: MAX_TIMELINE_LOOP_MS }),
    loopCount: normalizeTimelineLoopCount(clip.loopCount ?? cell.loopCount),
  };
}

function materialTrackForCell(material, cell) {
  if (!material || !cell || cell.kind !== 'electrical') return null;
  return (material.tracks || []).find((track) => (track.channel || 'A') === (cell.channel || 'A'))
    || (material.tracks || [])[0]
    || null;
}

function sourceTrackForCell(cell) {
  if (!cell?.editable || cell.blocked || cell.kind !== 'electrical') return null;
  const project = draftState.value.project;
  const sourceTracks = Array.isArray(project?.tracks) ? project.tracks : [];
  return sourceTracks.find((track) => (
    track.kind === 'electrical'
    && track.role === 'electrical.primary'
    && (track.channel || 'A') === (cell.channel || 'A')
  )) || sourceTracks.find((track) => track.kind === 'electrical' && track.role === 'electrical.primary') || null;
}

function materialTrackForClip(cell, clip) {
  if (!cell?.editable || cell.blocked || cell.kind !== 'electrical') return null;
  const material = orderedSourceMaterialOptions.value.find((item) => item.value === clip?.materialId);
  return materialTrackForCell(material, cell) || sourceTrackForCell(cell);
}

function framesForTimelineClip(cell, clip) {
  const track = materialTrackForClip(cell, clip);
  const sourceClip = track?.clips?.[0];
  return Array.isArray(sourceClip?.frames) ? sourceClip.frames : [];
}

function frameAtLocalMs(frames, localMs) {
  if (!frames.length) return null;
  let frame = frames[0];
  for (const candidate of frames) {
    if (Number(candidate.atMs) > localMs) break;
    frame = candidate;
  }
  return frame;
}

function clipAmplitudeAtMs(cell, clip, globalMs) {
  const startMs = Math.max(0, Number(clip?.startMs) || 0);
  const durationMs = Math.max(1, Number(clip?.durationMs) || 1);
  const loopCount = Math.max(1, Number(clip?.loopCount) || 1);
  const activeMs = durationMs * loopCount;
  if (globalMs < startMs || globalMs >= startMs + activeMs) return null;
  const localMs = Math.min(durationMs - 1, Math.max(0, (globalMs - startMs) % durationMs));
  const frame = frameAtLocalMs(framesForTimelineClip(cell, clip), localMs);
  return frame ? Math.min(100, Math.max(0, Number(frame.amplitudePercent) || 0)) : null;
}

function trackCellClips(cell) {
  if (!cell?.editable || cell.blocked) return [];
  const edit = trackCellEdit(cell);
  if (Array.isArray(edit.clips) && edit.clips.length) {
    return edit.clips.map((clip, index) => normalizeTrackClip(cell, clip, index));
  }
  return [normalizeTrackClip(cell, {
    id: `${cell.key}:base`,
    materialId: edit.materialId ?? cell.materialId,
    startMs: edit.startMs ?? cell.startMs,
    durationMs: edit.durationMs ?? cell.durationMs,
    loopCount: edit.loopCount ?? cell.loopCount,
  })];
}

function syncTrackCellEditFromClips(cell, edit, clips) {
  const normalizedClips = (Array.isArray(clips) ? clips : [])
    .map((clip, index) => normalizeTrackClip(cell, clip, index));
  edit.clips = normalizedClips;
  const first = normalizedClips[0] || normalizeTrackClip(cell, {}, 0);
  edit.materialId = first.materialId;
  edit.startMs = first.startMs;
  edit.durationMs = first.durationMs;
  edit.loopCount = first.loopCount;
  return normalizedClips;
}

function firstTrackCellClip(cell) {
  return trackCellClips(cell)[0] || null;
}

function selectedClipIndexForCell(cell) {
  const clips = trackCellClips(cell);
  if (!clips.length) return 0;
  const index = Math.max(0, Math.round(Number(selectedClipByTrack[cell.key]) || 0));
  return Math.min(clips.length - 1, index);
}

function selectedClipForCell(cell) {
  const clips = trackCellClips(cell);
  return clips[selectedClipIndexForCell(cell)] || clips[0] || null;
}

function trackCellValue(cell, field) {
  const edit = trackCellEdit(cell);
  if (field === 'enabled') return edit.enabled !== false;
  if (field === 'countdownIncluded') return edit.countdownIncluded !== false;
  if (['materialId', 'startMs', 'durationMs', 'loopCount'].includes(field)) {
    const clip = selectedClipForCell(cell);
    if (clip && clip[field] !== undefined) return clip[field];
  }
  return edit[field] ?? cell[field];
}

function updateTrackCell(cell, field, value) {
  if (!cell.editable) return;
  commitWorkspaceMutation(`${cell.slotLabel || '轨道'} ${cell.label} ${trackFieldHistoryLabel(field)}`, () => {
    const edit = { ...trackCellEdit(cell) };
    if (field === 'enabled') edit.enabled = value === true;
    else if (field === 'countdownIncluded') edit.countdownIncluded = value === true;
    else if (['materialId', 'startMs', 'durationMs', 'loopCount'].includes(field)) {
      const clips = trackCellClips(cell);
      const index = selectedClipIndexForCell(cell);
      const target = { ...(clips[index] || clips[0] || normalizeTrackClip(cell, {}, 0)) };
      if (field === 'materialId') target.materialId = String(value || cell.materialId || 'current');
      else if (field === 'loopCount') target.loopCount = normalizeTimelineLoopCount(value);
      else if (field === 'durationMs') target.durationMs = normalizeTimelineMs(value, { fallback: MIN_TIMELINE_CLIP_MS, min: MIN_TIMELINE_CLIP_MS, max: MAX_TIMELINE_LOOP_MS });
      else target[field] = normalizeTimelineMs(value);
      clips[index] = normalizeTrackClip(cell, target, index);
      syncTrackCellEditFromClips(cell, edit, clips);
    } else edit[field] = normalizeTimelineMs(value);
    trackCellOverrides[cell.key] = edit;
  }, { coalesceKey: `track:${cell.key}:${field}` });
}

function trackCellTone(cell) {
  if (cell.blocked) return 'blocked';
  if (!cell.editable) return 'readonly';
  if (!trackCellValue(cell, 'enabled')) return 'idle';
  return 'active';
}

function materialLabelForCell(cell) {
  if (cell.kind === 'sensor') return '输入状态';
  if (cell.blocked) return '待证据';
  if (Array.isArray(cell.materialOptions)) {
    const selected = cell.materialOptions.find((item) => item.value === trackCellValue(cell, 'materialId'));
    if (selected?.label) return selected.label;
  }
  if (cell.material) return cell.material;
  if (cell.materialLabel) return cell.materialLabel;
  if (timelineSource.value === 'dglab') return '导入波形';
  if (timelineSource.value === 'ycy') return '动作录制';
  return '当前波形';
}

function materialLabelForClip(cell, clip) {
  if (!clip?.materialId || !Array.isArray(cell?.materialOptions)) return materialLabelForCell(cell);
  return cell.materialOptions.find((item) => item.value === clip.materialId)?.label || materialLabelForCell(cell);
}

function trackCellMaterialHeading(cell) {
  if (!cell) return '波形';
  if (cell.kind === 'electrical') return cell.endpointId === 'electrical.envelope' ? '强弱轮廓' : '波形';
  if (String(cell.endpointId || '').startsWith('cup.')) return '杯体动作';
  if (String(cell.endpointId || '').startsWith('pump.')) return '泵体动作';
  if (cell.endpointId === 'vibration.power') return '震动曲线';
  if (cell.kind === 'sensor') return '输入状态';
  return '动作曲线';
}

function materialOptionLabelForTrack(track) {
  if (track.kind === 'electrical') return materialLabelForCell({ kind: track.kind });
  if (track.role === 'cup.primary') return '当前杯体动作';
  if (track.role === 'enema.primary') return '当前泵体动作';
  if (track.role === 'cunzhi.motion') return '当前震动';
  return '当前动作曲线';
}

function compactTrackBadgeLabel(label = '') {
  const normalized = String(label || '').replace(/\s*通道$/, '').trim();
  const direct = {
    'E 电输出': 'E',
    'E 强弱轮廓': 'E',
    'M 震动': 'M',
    '括约肌压力': '内压',
    '踮脚压力': '脚压',
    '固件玩法': '玩法',
    '双压力': '双压',
    '蠕动泵': '蠕泵',
    '抽水泵': '抽水',
    '待证据': '待证',
  };
  if (direct[normalized]) return direct[normalized];
  const motor = normalized.match(/^([ABC])\s*电机(速度|模式)$/);
  if (motor) return `${motor[1]}${motor[2] === '速度' ? '速' : '式'}`;
  if (/^[A-Z]$/.test(normalized)) return normalized;
  return normalized.slice(0, 3);
}

function optionsForTrackMaterial(track) {
  if (track.kind !== 'electrical' || orderedSourceMaterialOptions.value.length === 0) {
    return [{ value: 'current', label: materialOptionLabelForTrack(track) }];
  }
  return orderedSourceMaterialOptions.value;
}

function matrixCellForTrack(slot, track, endpointId, channel = track.channel || null, label = '') {
  const timing = clipTimingForTrack(track);
  const options = optionsForTrackMaterial(track);
  const materialId = track.kind === 'electrical' ? selectedMaterialId.value : 'current';
  const material = options.find((item) => item.value === materialId) || options[0];
  return {
    key: trackCellKey(slot, endpointId, channel),
    slotId: slot.id,
    slotLabel: slot.label,
    endpointId,
    channel,
    label,
    kind: track.kind,
    role: track.role,
    sourceTrack: track,
    material: material?.label || materialLabelForCell({ kind: track.kind }),
    materialId: material?.value || 'current',
    materialOptions: options,
    countdownIncluded: true,
    editable: true,
    blocked: false,
    ...timing,
  };
}

function sensorMatrixCell(slot, label, detail) {
  return {
    key: `${slot.id}:sensor:${label}`,
    slotId: slot.id,
    slotLabel: slot.label,
    label,
    detail,
    kind: 'sensor',
    material: '输入状态',
    editable: false,
    blocked: false,
    durationMs: 0,
    loopCount: 0,
    startMs: 0,
  };
}

const trackMatrixRows = computed(() => {
  const project = draftState.value.project;
  const rows = [];
  if (!project) return rows;
  const electricalTracks = project.tracks.filter((track) => track.kind === 'electrical' && track.role === 'electrical.primary');
  const actuatorTracks = project.tracks.filter((track) => track.kind === 'actuator');
  for (const slot of sceneSlots.value) {
    const cells = [];
    if (slot.blocked) {
      cells.push({
        key: `${slot.id}:blocked`,
        slotId: slot.id,
        slotLabel: slot.label,
        label: '待证据',
        detail: '该设备资料存在，但小念功能映射待核验，不生成执行轨道。',
        kind: 'blocked',
        material: '待证据',
        editable: false,
        blocked: true,
        durationMs: 0,
        loopCount: 0,
        startMs: 0,
      });
    } else if (['dglab.coyote.v3', 'dglab.coyote.v4', 'ycy.ems.v1', 'ycy.ems.v2'].includes(slot.profileId)) {
      for (const track of electricalTracks) cells.push(matrixCellForTrack(slot, track, 'electrical.pulse', track.channel || 'A', `${track.channel || 'A'} 通道`));
    } else if (cunzhiProfileIds.has(slot.profileId)) {
      if (targets.allowCunzhiEnvelope && electricalTracks[0]) cells.push(matrixCellForTrack(slot, electricalTracks[0], 'electrical.envelope', 'E', 'E 强弱轮廓'));
      else cells.push({
        key: trackCellKey(slot, 'electrical.envelope', 'E'),
        slotId: slot.id,
        slotLabel: slot.label,
        endpointId: 'electrical.envelope',
        channel: 'E',
        label: 'E 强弱轮廓',
        detail: '频率语义未证实，需在设备翻译与校准里显式允许仅预览强弱轮廓。',
        kind: 'blocked',
        material: '需显式允许',
        editable: false,
        blocked: true,
        durationMs: 0,
        loopCount: 0,
        startMs: 0,
      });
      for (const track of actuatorTracks.filter((item) => item.role === 'cunzhi.motion')) cells.push(matrixCellForTrack(slot, track, 'vibration.power', 'M', 'M 震动'));
      cells.push(sensorMatrixCell(slot, '括约肌压力', '输入阈值，后续支持捕获当前值。'));
      cells.push(sensorMatrixCell(slot, '踮脚压力', '输入阈值，后续支持捕获当前值。'));
      cells.push(sensorMatrixCell(slot, '固件玩法', '只读状态，不能替代小念调度权限。'));
    } else if (slot.profileId === 'ycy.cup.v1') {
      for (const track of actuatorTracks.filter((item) => item.role === 'cup.primary')) {
        const endpointId = track.actuator === 'vibration.mode' ? 'cup.motor.mode' : 'cup.motor.speed';
        const suffix = track.actuator === 'vibration.mode' ? '模式' : '速度';
        cells.push(matrixCellForTrack(slot, track, endpointId, track.channel || null, `${track.channel || ''} 电机${suffix}`.trim()));
      }
    } else if (slot.profileId === 'ycy.enema.v1') {
      for (const track of actuatorTracks.filter((item) => item.role === 'enema.primary')) {
        const endpointId = track.actuator === 'pump.extraction' ? 'pump.extraction' : 'pump.peristaltic';
        cells.push(matrixCellForTrack(slot, track, endpointId, null, track.actuator === 'pump.extraction' ? '抽水泵' : '蠕动泵'));
      }
      cells.push(sensorMatrixCell(slot, '双压力', '输入状态，YCY 灌肠机 V1 不显示流速/水温/充气。'));
    }
    if (cells.length) rows.push({ key: slot.id, label: slot.label, profileId: slot.profileId, cells });
  }
  return rows;
});

const matrixTrackEdits = computed(() => {
  const edits = {};
  for (const row of trackMatrixRows.value) {
    for (const cell of row.cells) {
      if (!cell.editable) continue;
      const edit = trackCellEdit(cell);
      if (!Object.keys(edit).length) continue;
      edits[cell.key] = {
        enabled: edit.enabled !== false,
        ...(edit.materialId === undefined ? {} : { materialId: edit.materialId }),
        ...(edit.startMs === undefined ? {} : { startMs: edit.startMs }),
        ...(edit.durationMs === undefined ? {} : { durationMs: edit.durationMs }),
        ...(edit.loopCount === undefined ? {} : { loopCount: edit.loopCount }),
        ...(edit.countdownIncluded === undefined ? {} : { countdownIncluded: edit.countdownIncluded }),
        ...(Array.isArray(edit.clips) && edit.clips.length ? { clips: trackCellClips(cell) } : {}),
      };
    }
  }
  return edits;
});

const boardTrackItems = computed(() => trackMatrixRows.value.flatMap((row) => row.cells.map((cell) => ({ row, cell }))));
const selectedTrack = computed(() => {
  const items = boardTrackItems.value;
  if (items.length === 0) return null;
  return items.find((item) => item.cell.key === selectedTrackKey.value)
    || items.find((item) => item.cell.editable)
    || items[0];
});
const selectedTrackClip = computed(() => (
  selectedTrack.value?.cell?.editable && !selectedTrack.value.cell.blocked
    ? selectedClipForCell(selectedTrack.value.cell)
    : null
));
const selectedTrackClipIndex = computed(() => (
  selectedTrack.value?.cell?.editable && !selectedTrack.value.cell.blocked
    ? selectedClipIndexForCell(selectedTrack.value.cell)
    : 0
));
const selectedTrackClipLabel = computed(() => {
  const cell = selectedTrack.value?.cell;
  if (!cell?.editable || cell.blocked || !selectedTrackClip.value) return '轨道';
  const clips = trackCellClips(cell);
  if (clips.length <= 1) return '片段 1';
  return `片段 ${selectedTrackClipIndex.value + 1}/${clips.length}`;
});
const selectedTrackClipCount = computed(() => {
  const cell = selectedTrack.value?.cell;
  return cell?.editable && !cell.blocked ? trackCellClips(cell).length : 0;
});
const selectedTrackClipActiveMs = computed(() => {
  const clip = selectedTrackClip.value;
  return Math.max(0, Number(clip?.durationMs) || 0) * Math.max(1, Number(clip?.loopCount) || 1);
});
const canSplitSelectedTrackClip = computed(() => (
  selectedTrack.value?.cell?.editable
  && !selectedTrack.value.cell.blocked
  && selectedTrackClipActiveMs.value >= MIN_TIMELINE_CLIP_MS * 2
));
const canDeleteSelectedTrackClip = computed(() => selectedTrackClipCount.value > 1);
const selectedClipActionSummary = computed(() => {
  const cell = selectedTrack.value?.cell;
  const clip = selectedTrackClip.value;
  if (!cell?.editable || cell.blocked || !clip) return '未选中可编辑片段';
  return `${selectedTrackClipLabel.value} · ${formatControlDuration(selectedTrackClipActiveMs.value)} · ${materialLabelForClip(cell, clip)}`;
});
const selectedObjectLens = computed(() => {
  const current = selectedTrack.value;
  const cell = current?.cell;
  if (!current || !cell) return null;
  const clip = selectedTrackClip.value;
  const editableClip = Boolean(cell.editable && !cell.blocked && clip);
  const durationMs = editableClip ? Math.max(0, Number(clip.durationMs) || 0) : 0;
  const loopCount = editableClip ? Math.max(1, Number(clip.loopCount) || 1) : 0;
  const startMs = editableClip ? Math.max(0, Number(clip.startMs) || 0) : 0;
  const activeMs = durationMs * Math.max(1, loopCount || 1);
  const totalMs = editableClip ? trackCellTotalMs(cell) : 0;
  const previewPoints = editableClip ? timelineClipPreviewPoints(cell, clip) : '';
  const material = editableClip ? materialLabelForClip(cell, clip) : materialLabelForCell(cell);
  const rhythmSummary = editableClip ? timelineClipRhythmSummary(clip) : '';
  const state = cell.blocked ? '待证据' : (!cell.editable ? '只读输入' : trackCellStateLabel(cell));
  const detail = cell.blocked
    ? (cell.detail || '该能力等待证据后才可编排。')
    : (!cell.editable ? (cell.detail || '输入状态会参与闭环判断。') : `${trackCellStartLine(cell)} · ${trackCellTimingLine(cell)}`);
  return {
    tone: trackCellTone(cell),
    device: current.row.label,
    deviceShort: selectedTrackCompactRowLabel.value,
    lane: cell.label,
    state,
    detail,
    clipLabel: editableClip ? selectedTrackClipLabel.value : '轨道',
    material,
    rhythmSummary,
    previewPoints,
    hasPreview: previewPoints.length > 0,
    metrics: [
      { key: 'start', label: '起点', value: editableClip ? formatControlDuration(startMs) : '—' },
      { key: 'duration', label: '片段', value: editableClip ? formatControlDuration(durationMs) : '—' },
      { key: 'loop', label: '循环', value: editableClip ? `${loopCount} 次` : '—' },
      { key: 'total', label: '轨道', value: editableClip ? formatControlDuration(totalMs || activeMs) : trackCellKindLabel(cell) },
    ],
    ariaLabel: `${current.row.label} ${cell.label} ${editableClip ? selectedTrackClipLabel.value : '轨道'}，${material}${rhythmSummary ? `，${rhythmSummary}` : ''}，${detail}`,
  };
});
const activeEditableTrackCount = computed(() => boardTrackItems.value.filter(({ cell }) => cell.editable && !cell.blocked && trackCellValue(cell, 'enabled')).length);
const blockedTrackCount = computed(() => boardTrackItems.value.filter(({ cell }) => cell.blocked).length);
const selectedTrackMaterialId = computed(() => {
  if (selectedTrack.value?.cell?.editable && !selectedTrack.value.cell.blocked) {
    return trackCellValue(selectedTrack.value.cell, 'materialId');
  }
  return selectedMaterialId.value;
});
const materialShelfItems = computed(() => {
  const options = materialOptions.value;
  if (sourceMaterialCount.value > 0 && options.length === 0) {
    return [{
      value: 'restore-hidden',
      label: '已移出当前工作台',
      detail: `${hiddenMaterialCount.value} 条波形仍在波形库，点击即可恢复到当前工作台。`,
      sourceLabel: '本地整理层',
      bodyLabel: '源波形保留',
      durationLabel: '可恢复',
      qualityLabel: '安全',
      previewHint: '恢复隐藏波形，不会输出设备。',
      waveformBars: materialPreviewBars(null, 0),
      selected: false,
      disabled: false,
      restoreAll: true,
    }];
  }
  if (options.length === 0) {
    const fallbackLabel = sourceFallbackLabels[timelineSource.value] || sourceFallbackLabels[props.source] || '等待波形';
    return [{
      value: 'pending',
      label: fallbackLabel,
      detail: draftState.value.error || '从任一来源补一条波形后，它会留在这里并可分配到轨道。',
      sourceLabel: sourceFallbackLabels[props.source] || fallbackLabel,
      bodyLabel: '体感待生成',
      durationLabel: '时长待定',
      qualityLabel: '无波形',
      previewHint: '补波形后才可缩略预览，不会输出设备。',
      waveformBars: materialPreviewBars(null, 0),
      selected: true,
      disabled: true,
    }];
  }
  return options.map((item, index) => ({
    ...item,
    detail: materialShelfDetail(item, index),
    selected: selectedTrackMaterialId.value === item.value || (!selectedTrackMaterialId.value && item.selected === true),
    disabled: false,
  }));
});
const selectedBatchMaterials = computed(() => {
  const selectedIds = new Set(materialWorkbench.selectedIds);
  return materialShelfItems.value.filter((item) => selectedIds.has(item.value) && !item.disabled && !item.restoreAll);
});
const selectedBatchMaterialCount = computed(() => selectedBatchMaterials.value.length);
const materialBatchAssignmentHint = computed(() => {
  if (!selectedBatchMaterialCount.value) return '单击小卡选中；拖到某条时间线即可追加片段。';
  return `已选 ${selectedBatchMaterialCount.value} 张 · 拖到同一条时间线会按落点叠放 ${selectedBatchMaterialCount.value} 段；再点小卡取消。`;
});
const materialDisplayItems = computed(() => {
  const items = materialShelfItems.value;
  if (materialWorkbench.expanded || items.length <= COLLAPSED_MATERIAL_CARD_LIMIT) return items;
  const picked = [];
  const pushUnique = (item) => {
    if (!item || picked.some((entry) => entry.value === item.value)) return;
    picked.push(item);
  };
  for (const item of items) {
    if (item.restoreAll || item.selected || materialPreviewing(item) || materialSelectedForBatch(item) || materialFavorite(item)) pushUnique(item);
  }
  for (const item of items) {
    if (picked.length >= COLLAPSED_MATERIAL_CARD_LIMIT) break;
    pushUnique(item);
  }
  return picked;
});
const remainingMaterialCardCount = computed(() => Math.max(0, materialShelfItems.value.length - materialDisplayItems.value.length));
const currentMaterialLabel = computed(() => materialShelfItems.value.find((item) => item.selected)?.label || materialOptions.value[0]?.label || sourceFallbackLabels[timelineSource.value] || '波形池');
const materialShelfHint = computed(() => {
  if (materialWorkbench.dragId) return '拖动波形卡到目标位置即可重排；松手后仍只改变当前工作台顺序。';
  if (materialWorkbench.timelineDragIds.length) return '拖到某条时间线，松手后按落点追加或叠放片段。';
  if (pinnedPreviewingMaterial.value) return `正在缩略预览 ${pinnedPreviewingMaterial.value.label}，只看波形和体感，不输出设备。`;
  if (materialWorkbench.expanded) return selectedBatchMaterialCount.value ? materialBatchAssignmentHint.value : '单击小卡选中；拖到时间线追加/叠放，预览或移出仍在这里。';
  if (!sourceIsIntakeOnly.value) return '单击选中，拖到可接收的时间线追加/叠放；杯体、灌肠和震动使用各自动作曲线。';
  return `${sourceFallbackLabels[props.source]}入口已打开；当前时间线继续使用${sourceFallbackLabels[timelineSource.value]}，加入后再拖到时间线。`;
});
const materialShelfStatus = computed(() => {
  const base = sourceIsIntakeOnly.value ? sourceStatusLabels[props.source] || '波形入口' : currentMaterialLabel.value;
  if (materialWorkbench.dragId) return '拖动中 · 放到目标波形即可重排';
  if (materialWorkbench.timelineDragIds.length) return `拖入时间线 · ${materialWorkbench.timelineDragIds.length} 段`;
  if (pinnedPreviewingMaterial.value) return '预览中 · 不输出';
  if (materialWorkbench.lastAssignedSummary) return materialWorkbench.lastAssignedSummary;
  const moved = orderedSourceMaterialOptions.value.find((item) => item.value === materialWorkbench.lastMovedId);
  if (moved) return '已调整顺序';
  if (selectedBatchMaterialCount.value) return `已选 ${selectedBatchMaterialCount.value} · 拖到时间线`;
  if (materialWorkbench.expanded) return '展开管理';
  if (sourceIsIntakeOnly.value) return base;
  if (sourceMaterialCount.value === 0) return base;
  if (hiddenMaterialCount.value > 0) return `${materialOptions.value.length}/${sourceMaterialCount.value} · 隐藏`;
  return `${materialOptions.value.length} 个 · 可拖`;
});
const trackDurationChoices = computed(() => presetValues('trackDurationMs'));
const trackStartChoices = computed(() => presetValues('trackStartMs'));
const globalDurationChoices = computed(() => presetValues('globalDurationMs'));
const loopCountChoices = computed(() => presetValues('trackLoopCount').map((value) => ({ value, label: value === 1 ? '一次' : `${value} 次` })));
const countdownChoices = computed(() => presetValues('countdownMs').map((value) => ({ value, label: value ? formatDuration(value) : '自动' })));
function percentPresetLabel(presets, value, fallback) {
  return presets.find((item) => item.value === value)?.label || fallback(value);
}
const strengthPresetChoices = computed(() => presetValues('strengthPercent').map((value) => ({ value, label: `${percentPresetLabel(strengthPresets, value, strengthLabel)} · ${value}%` })));
const speedPresetChoices = computed(() => presetValues('speedPercent').map((value) => ({ value, label: `${percentPresetLabel(speedPresets, value, speedLabel)} · ${value}%` })));
const actuatorPercentChoices = computed(() => presetValues('actuatorPercent').map((value) => {
  const preset = actuatorPercentPresets.find((item) => item.value === value);
  return { value, label: preset ? `${preset.label} · ${value}%` : `${value}%` };
}));
const selectedTrackHeadline = computed(() => {
  if (!selectedTrack.value) return '等待轨道';
  return `${selectedTrack.value.row.label} · ${selectedTrack.value.cell.label}`;
});
const selectedTrackCompactRowLabel = computed(() => {
  const row = selectedTrack.value?.row;
  if (!row) return '等待设备';
  if (row.profileId === 'ycy.cup.v1') return row.label.replace(/^YCY 飞机杯 V1 三通道/, '飞机杯V1');
  return row.label;
});
const selectedTrackDisplayHeadline = computed(() => {
  if (!selectedTrack.value) return '等待轨道';
  return `${selectedTrackCompactRowLabel.value} · ${selectedTrack.value.cell.label}`;
});
const selectedTrackMeta = computed(() => {
  if (!selectedTrack.value) return '加入波形和设备后可直接编辑';
  const cell = selectedTrack.value.cell;
  if (cell.blocked) return cell.detail || '等待证据后启用';
  if (!cell.editable) return cell.detail || '输入状态会参与闭环判断';
  return `${trackCellTimingLine(cell)} · ${trackCellStartLine(cell)}`;
});
const xiaonianWorkspaceAnchor = computed(() => {
  const current = selectedTrack.value;
  if (!current) {
    return {
      kind: 'workspace',
      sourceKey: timelineSource.value,
      label: '波形工作台',
    };
  }
  return {
    kind: 'track',
    sourceKey: timelineSource.value,
    trackKey: current.cell.key,
    label: `${current.row.label} · ${current.cell.label}`,
    device: current.row.label,
    lane: current.cell.label,
    blocked: Boolean(current.cell.blocked),
    editable: Boolean(current.cell.editable),
  };
});
const xiaonianWorkspaceRepairIntent = computed(() => {
  const current = selectedTrack.value;
  if (!current) {
    return {
      kind: 'select-track',
      label: '先定位轨道',
      detail: '回到工作区后先选择一条可编辑通道。',
    };
  }
  if (current.cell.blocked) {
    return {
      kind: 'resolve-blocker',
      label: '查看阻断',
      detail: current.cell.detail || '这条轨道等待官方、第一方或硬件证据。',
    };
  }
  if (!current.cell.editable) {
    return {
      kind: 'inspect-state',
      label: '查看状态',
      detail: current.cell.detail || '这是输入或状态轨道，用于闭环判断。',
    };
  }
  if (sourceIsIntakeOnly.value) {
    return {
      kind: 'add-material',
      label: '加入波形',
      detail: '波形加入后回到同一时间线，再拖到当前轨道。',
    };
  }
  return {
    kind: 'tune-track',
    label: '继续微调',
    detail: '回到该轨道后可直接调值、拖片段、换波形或检查编排。',
  };
});
const commandHeroProjection = computed(() => {
  if (previewRun.value?.status === 'running') {
    return {
      tone: 'running',
      stateLabel: '正在检查',
      message: '播放头正在跑一遍，不启动硬件，停止后要看到虚拟归零。',
      nextAction: '下一步：观察目标轨道变化；需要中断就点停止检查。',
    };
  }
  if (state.sceneProjectPreviewBusy) {
    return {
      tone: 'busy',
      stateLabel: '检查中',
      message: '正在比对兼容、阻断和最终归零，不启动硬件。',
      nextAction: '下一步：等检查结果；顶部 STOP 始终保留。',
    };
  }
  if (blockedTrackCount.value > 0) {
    return {
      tone: 'blocked',
      stateLabel: '需要修复',
      message: `${blockedTrackCount.value} 处待证据，先点阻断轨道。`,
      nextAction: '下一步：看原因再检查；未映射轨道不执行。',
    };
  }
  if (sourceIsIntakeOnly.value) {
    return {
      tone: 'intake',
      stateLabel: '加入波形',
      message: intakeProjectionMessages[props.source] || '加入后回时间线。',
      nextAction: '下一步：导入或录制后拖到目标轨道，不开第二个播放面板。',
    };
  }
  if (selectedTrack.value?.cell?.editable) {
    return {
      tone: 'ready',
      stateLabel: '可继续',
      message: '可调值、拖片段、换波形。',
      nextAction: '下一步：确认当前轨道后检查编排；需要波形就补充。',
    };
  }
  return {
    tone: 'idle',
    stateLabel: '先选轨道',
    message: '设备、波形、阻断和修复都留在这页，不用来回翻状态。',
    nextAction: '下一步：点一条 A/B 或 typed 通道，小念会把原因放在旁边。',
  };
});
const commandHeroMessage = computed(() => commandHeroProjection.value.message);
const xiaonianWorkspaceContext = computed(() => ({
  kind: 'workspace',
  source: materialSourceLabel(),
  sourceKey: props.source,
  anchor: xiaonianWorkspaceAnchor.value,
  repairIntent: xiaonianWorkspaceRepairIntent.value,
  track: selectedTrackHeadline.value,
  trackState: selectedTrackMeta.value,
  waveform: currentMaterialLabel.value,
  devices: activeSlotCount.value,
  enabledTracks: activeEditableTrackCount.value,
  countdown: totalCountdownLabel(),
  blockers: blockedTrackCount.value,
  judgment: commandHeroProjection.value.stateLabel,
  message: commandHeroProjection.value.message,
}));
const xiaonianWorkspacePrompt = computed(() => [
  '小念，帮我看一下当前波形工作台怎么继续调。',
  `当前来源：${xiaonianWorkspaceContext.value.source}；当前轨道：${xiaonianWorkspaceContext.value.track}。`,
  `轨道状态：${xiaonianWorkspaceContext.value.trackState}。`,
  `当前波形：${xiaonianWorkspaceContext.value.waveform}；设备：${xiaonianWorkspaceContext.value.devices} 个实例；启用轨道：${xiaonianWorkspaceContext.value.enabledTracks} 条；倒计时：${xiaonianWorkspaceContext.value.countdown}；阻断：${xiaonianWorkspaceContext.value.blockers} 处。`,
  `你的当前判断：${xiaonianWorkspaceContext.value.judgment}，${xiaonianWorkspaceContext.value.message}`,
  `定位对象：${xiaonianWorkspaceContext.value.anchor.label}；建议修复：${xiaonianWorkspaceContext.value.repairIntent.label}，${xiaonianWorkspaceContext.value.repairIntent.detail}`,
  '请用普通用户听得懂的话告诉我下一步怎么做；不要直接控制任何设备，只给我可撤销的调整建议。',
].join('\n'));
const previewActionState = computed(() => {
  if (previewRun.value?.status === 'running') return 'running';
  if (state.sceneProjectPreviewBusy) return 'busy';
  return sceneDraft.value.scene ? 'ready' : 'disabled';
});
const previewActionDisabled = computed(() => {
  if (previewRun.value?.status === 'running') return false;
  return state.sceneProjectPreviewBusy || !sceneDraft.value.scene;
});

watch(() => previewRun.value?.status || 'idle', (status, previous) => {
  if (previous === 'running' && status !== 'running') {
    previewStopIntentGuardUntil.value = Date.now() + PREVIEW_STOP_INTENT_GUARD_MS;
    previewActionPressIntent.value = 'start';
  }
});

watch(boardTrackItems, (items) => {
  if (items.length === 0) return;
  const validKeys = new Set(items.map((item) => item.cell.key));
  for (const key of Object.keys(selectedClipByTrack)) {
    if (!validKeys.has(key)) delete selectedClipByTrack[key];
  }
  const rememberedKey = selectedTrackBySource[timelineSource.value];
  if (rememberedKey && items.some((item) => item.cell.key === rememberedKey)) {
    selectedTrackKey.value = rememberedKey;
  } else if (!items.some((item) => item.cell.key === selectedTrackKey.value)) {
    selectedTrackKey.value = (items.find((item) => item.cell.editable) || items[0]).cell.key;
  }
  for (const { cell } of items) {
    const clips = trackCellClips(cell);
    if (!clips.length) continue;
    selectedClipByTrack[cell.key] = selectedClipIndexForCell(cell);
  }
}, { immediate: true });
watch(selectedTrackKey, (key) => {
  if (key) selectedTrackBySource[timelineSource.value] = key;
});

async function focusWorkspaceObject(request = {}) {
  const anchor = request.anchor || request;
  const trackKey = String(anchor?.trackKey || request.trackKey || '');
  if (!trackKey) return false;
  const target = boardTrackItems.value.find((item) => item.cell.key === trackKey);
  if (!target) {
    runtime.notify('没有找到这条轨道，可能已经切换了来源或模板。', 'warning');
    return false;
  }
  selectedTrackBySource[timelineSource.value] = target.cell.key;
  selectedTrackKey.value = target.cell.key;
  selectedClipByTrack[target.cell.key] = Math.max(0, Math.round(Number(anchor?.clipIndex || request.clipIndex) || 0));
  await nextTick();
  const nodes = Array.from(globalThis.document?.querySelectorAll?.('.scene-project__lane[data-track-key]') || []);
  const element = nodes.find((node) => node.getAttribute('data-track-key') === target.cell.key);
  const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  element?.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' });
  element?.focus?.({ preventScroll: true });
  runtime.notify(`已定位 ${target.row.label} · ${target.cell.label}`, 'good');
  return true;
}

function materialShelfDetail(item, index) {
  if (timelineSource.value === 'library') return `片段 ${index + 1}`;
  if (timelineSource.value === 'dglab') return 'Pulse 片段';
  if (timelineSource.value === 'ycy') return '录制片段';
  return item.detail || '可分配到当前轨道';
}

function materialSourceLabel() {
  if (timelineSource.value === 'dglab') return '导入文件';
  if (timelineSource.value === 'ycy') return '录制动作';
  return '波形库';
}

function materialTrackClips(item) {
  return (Array.isArray(item?.tracks) ? item.tracks : [])
    .flatMap((track) => (Array.isArray(track?.clips) ? track.clips : []));
}

function materialSampleValues(item) {
  const clips = materialTrackClips(item);
  const values = [];
  for (const clip of clips) {
    if (Array.isArray(clip.frames)) {
      values.push(...clip.frames.map((frame) => Number(frame?.amplitudePercent)).filter(Number.isFinite));
    }
    if (Array.isArray(clip.points)) {
      values.push(...clip.points.map((point) => Number(point?.valuePercent)).filter(Number.isFinite));
    }
    if (Array.isArray(clip.events)) {
      values.push(...clip.events.map((event) => Number(event?.valuePercent)).filter(Number.isFinite));
    }
  }
  return values;
}

function materialPreviewBars(item, index = 0) {
  const values = materialSampleValues(item);
  const fallback = [
    [22, 48, 74, 36, 68, 44, 82, 30, 58, 70],
    [30, 54, 38, 76, 42, 86, 50, 62, 34, 72],
    [18, 40, 66, 82, 46, 72, 28, 60, 78, 36],
  ][index % 3];
  if (!values.length) return fallback;
  return Array.from({ length: MATERIAL_PREVIEW_BAR_COUNT }, (_, bucket) => {
    const start = Math.floor((bucket * values.length) / MATERIAL_PREVIEW_BAR_COUNT);
    const end = Math.max(start + 1, Math.floor(((bucket + 1) * values.length) / MATERIAL_PREVIEW_BAR_COUNT));
    const slice = values.slice(start, end);
    const average = slice.reduce((sum, value) => sum + value, 0) / slice.length;
    return Math.max(12, Math.min(96, Math.round(12 + average * 0.84)));
  });
}

function materialBodyLabel(item) {
  const values = materialSampleValues(item);
  if (!values.length) return `体感 ${strengthLabel(engineering.strengthPercent)}`;
  const peak = Math.max(...values);
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return `体感 ${strengthLabel(peak * 0.55 + average * 0.45)}`;
}

function materialDurationMs(item) {
  const totals = materialTrackClips(item).map((clip) => {
    const startMs = Number(clip?.startMs) || 0;
    const durationMs = Number(clip?.durationMs) || 0;
    const loopCount = Number(clip?.loopCount) || 1;
    return startMs + durationMs * loopCount;
  });
  return Math.max(...totals, Number(engineering.loopDurationMs) * Number(engineering.loopCount) || 0);
}

function materialDurationLabel(item) {
  return `时长 ${formatCompactDuration(materialDurationMs(item))}`;
}

function materialQualityLabel(item) {
  const count = materialSampleValues(item).length;
  if (!count) return '无波形';
  if (count >= 48) return `${count} 点 · 高密度`;
  if (count >= 12) return `${count} 点 · 可编辑`;
  return `${count} 点 · 轻量`;
}

function materialMiniQualityLabel(item) {
  const count = materialSampleValues(item).length;
  if (!count) return '无波形';
  if (count >= 48) return `${count}点高密`;
  if (count >= 12) return `${count}点`;
  return `${count}点轻量`;
}

function materialMiniBodyLabel(item) {
  return (item.bodyLabel || materialBodyLabel(item))
    .replace(/\s+/g, '')
    .replace('轻柔', '柔')
    .replace('舒适', '舒')
    .replace('适中', '中')
    .replace('强烈', '强')
    .replace('爆发', '爆');
}

function materialMiniMetaLabel(item) {
  const duration = formatCompactDuration(materialDurationMs(item));
  return `${materialMiniBodyLabel(item)} · ${duration} · ${materialMiniQualityLabel(item)}${materialFavorite(item) ? ' · 收藏' : ''}`;
}

function materialMiniTitleLabel(item) {
  return String(item?.label || '波形')
    .replace(/^同形样本\s*/, '同形')
    .replace(/\s+/g, '');
}

function materialPreviewHint(item) {
  if (!item) return '缩略预览，不输出设备';
  return '缩略预览 · 不输出设备';
}

function materialChipState(item) {
  if (item.restoreAll) return 'restore';
  if (item.disabled) return 'empty';
  if (item.selected) return 'selected';
  return 'available';
}

function materialChipActionLabel(item) {
  if (item.restoreAll) return '恢复';
  if (item.disabled) return '补波形';
  if (materialSelectedForBatch(item)) return '已选';
  if (item.selected) return '当前片段';
  if (materialPreviewing(item)) return '预览';
  if (materialFavorite(item)) return '已收藏';
  if (selectedTrack.value?.cell?.editable && !selectedTrack.value.cell.blocked) return '拖入';
  return '可拖';
}

function materialChipAriaLabel(item) {
  if (item.restoreAll) return `${item.label}，${item.detail}，${materialChipActionLabel(item)}`;
  const reorderHint = canReorderShelfMaterial(item) ? '拖动可调整顺序，Alt 加方向键也可以移动，' : '';
  const previewState = materialPreviewing(item) ? '当前正在不输出设备预览，' : '';
  const favoriteState = materialFavorite(item) ? '已收藏，' : '';
  const duplicateState = materialDuplicateHint(item) ? `${materialDuplicateHint(item)}，` : '';
  return `${item.label}，${item.sourceLabel || '波形'}，${favoriteState}${duplicateState}${item.bodyLabel || '体感待定'}，${item.durationLabel || '时长待定'}，${item.previewHint || '缩略预览不输出设备'}，${previewState}${reorderHint}${materialChipActionLabel(item)}`;
}

function materialFavorite(item) {
  return !item?.disabled && !item?.restoreAll && materialFavoriteById(item.value);
}

function materialDuplicateCount(item) {
  if (!item || item.disabled || item.restoreAll) return 0;
  const key = item.dedupeKey || item.similarityKey || item.signature;
  if (!key) return 0;
  return materialDuplicateGroupSizes.value.get(key) || 0;
}

function materialDuplicateHint(item) {
  const count = materialDuplicateCount(item);
  return count > 1 ? `同形${count}` : '';
}

function toggleMaterialFavorite(item) {
  if (item.disabled || item.restoreAll) return;
  commitWorkspaceMutation(`${materialFavorite(item) ? '取消收藏' : '收藏'} ${item.label}`, () => {
    materialWorkbench.lastAssignedSummary = '';
    const id = String(item.value || '');
    if (!id) return;
    if (materialFavoriteById(id)) {
      materialWorkbench.favoriteIds = materialWorkbench.favoriteIds.filter((value) => value !== id);
      materialWorkbench.lastMovedId = '';
      materialWorkbench.lastAssignedSummary = `${item.label} · 已取消收藏`;
      return;
    }
    materialWorkbench.favoriteIds = [id, ...materialWorkbench.favoriteIds.filter((value) => value !== id)].slice(0, 80);
    materialWorkbench.lastMovedId = '';
    materialWorkbench.lastAssignedSummary = `${item.label} · 已收藏`;
  });
}

function resolveShelfMaterialPlaceholder(item) {
  if (item.restoreAll) {
    restoreHiddenMaterials();
    return;
  }
  if (item.disabled) {
    emit('request-materials', props.source);
    return;
  }
}

function toggleMaterialPoolExpanded() {
  materialWorkbench.expanded = !materialWorkbench.expanded;
  if (!materialWorkbench.expanded) materialWorkbench.selectedIds = [];
}

function materialSelectedForBatch(item) {
  return !item.disabled && !item.restoreAll && materialWorkbench.selectedIds.includes(item.value);
}

function toggleMaterialBatchSelection(item, checked = !materialSelectedForBatch(item)) {
  if (item.disabled || item.restoreAll) return;
  materialWorkbench.lastAssignedSummary = '';
  if (checked) {
    if (!materialWorkbench.selectedIds.includes(item.value)) materialWorkbench.selectedIds.push(item.value);
    return;
  }
  materialWorkbench.selectedIds = materialWorkbench.selectedIds.filter((id) => id !== item.value);
}

function clearMaterialBatchSelection() {
  materialWorkbench.lastAssignedSummary = '';
  materialWorkbench.selectedIds = [];
}

function activateShelfMaterial(item) {
  if (!item.disabled && !item.restoreAll) {
    toggleMaterialBatchSelection(item);
    return;
  }
  resolveShelfMaterialPlaceholder(item);
}

function trackAcceptsMaterial(cell, material) {
  if (!cell?.editable || cell.blocked) return false;
  if (cell.kind !== 'electrical') return false;
  return Array.isArray(cell.materialOptions) && cell.materialOptions.some((option) => option.value === material.value);
}

function materialById(id) {
  return materialShelfItems.value.find((item) => item.value === id)
    || orderedSourceMaterialOptions.value.find((item) => item.value === id)
    || null;
}

function clipDefaultsFromMaterial(material, cell) {
  const sourceClip = materialTrackForCell(material, cell)?.clips?.[0];
  return {
    durationMs: Math.max(MIN_TIMELINE_CLIP_MS, Number(sourceClip?.durationMs) || Number(trackCellValue(cell, 'durationMs')) || MIN_TIMELINE_CLIP_MS),
    loopCount: Math.max(1, Math.min(512, Number(sourceClip?.loopCount) || Number(trackCellValue(cell, 'loopCount')) || 1)),
  };
}

function clipEndMs(clip) {
  return (Number(clip?.startMs) || 0) + (Number(clip?.durationMs) || 0) * (Number(clip?.loopCount) || 1);
}

function timelineClipRhythmTicks(clip) {
  const durationMs = Math.max(1, Number(clip?.durationMs) || 1);
  const loopCount = Math.max(1, Math.round(Number(clip?.loopCount) || 1));
  const activeMs = Math.max(1, durationMs * loopCount);
  const markers = [];
  const maxInnerTicks = Math.max(0, TIMELINE_CLIP_RHYTHM_MAX_TICKS - 2);
  for (let loop = 1; loop < loopCount && markers.length < maxInnerTicks; loop += 1) {
    markers.push({
      key: `loop-${loop}`,
      kind: 'loop',
      position: `${((loop * durationMs) / activeMs) * 100}%`,
      label: `第 ${loop + 1} 圈`,
    });
  }
  const tickInterval = durationMs >= 4000 ? durationMs / 4 : durationMs >= 1500 ? durationMs / 2 : durationMs;
  for (let atMs = tickInterval; atMs < activeMs; atMs += tickInterval) {
    if (markers.length >= maxInnerTicks) break;
    const localAt = atMs % durationMs;
    const nearLoopBoundary = localAt < 1 || Math.abs(localAt - durationMs) < 1;
    if (nearLoopBoundary) continue;
    markers.push({
      key: `beat-${Math.round(atMs)}`,
      kind: 'beat',
      position: `${(atMs / activeMs) * 100}%`,
      label: `节奏 ${formatControlCompactDuration(atMs)}`,
    });
  }
  return [
    { key: 'edge-start', kind: 'edge', position: '0%', label: '片段开始' },
    ...markers
    .sort((left, right) => parseFloat(left.position) - parseFloat(right.position))
    .slice(0, maxInnerTicks),
    { key: 'edge-end', kind: 'edge', position: '100%', label: '片段结束' },
  ];
}

function timelineClipRhythmSummary(clip) {
  const startMs = Math.max(0, Number(clip?.startMs) || 0);
  const durationMs = Math.max(1, Number(clip?.durationMs) || 1);
  const loopCount = Math.max(1, Math.round(Number(clip?.loopCount) || 1));
  const activeMs = durationMs * loopCount;
  return `起止 ${formatControlCompactDuration(startMs)}-${formatControlCompactDuration(startMs + activeMs)} · 每圈 ${formatControlCompactDuration(durationMs)} · 循环 ${loopCount} 次`;
}

function timelineClipVisibleRhythmSummary(clip) {
  const startMs = Math.max(0, Number(clip?.startMs) || 0);
  const durationMs = Math.max(1, Number(clip?.durationMs) || 1);
  const loopCount = Math.max(1, Math.round(Number(clip?.loopCount) || 1));
  const activeMs = durationMs * loopCount;
  const span = `${formatControlCompactDuration(startMs)}-${formatControlCompactDuration(startMs + activeMs)}`;
  if (loopCount <= 1) return `${span} · 1圈`;
  return `${span} · ${formatControlCompactDuration(durationMs)}×${loopCount}`;
}

function timelineClipStackState(clips) {
  const rows = [];
  const rowByClipIndex = [];
  let overlapCount = 0;
  let maxSameStartCount = 1;
  const ordered = clips
    .map((clip, index) => ({
      index,
      startMs: Math.max(0, Number(clip?.startMs) || 0),
      endMs: Math.max(0, clipEndMs(clip)),
    }))
    .sort((left, right) => left.startMs - right.startMs || left.endMs - right.endMs || left.index - right.index);
  for (const item of ordered) {
    let row = rows.findIndex((endMs) => item.startMs >= endMs);
    if (row < 0) row = rows.length;
    rows[row] = Math.max(item.endMs, item.startMs + MIN_TIMELINE_CLIP_MS);
    rowByClipIndex[item.index] = row;
  }
  for (let index = 0; index < ordered.length; index += 1) {
    const item = ordered[index];
    const sameStartCount = ordered.filter((candidate) => candidate.startMs === item.startMs).length;
    maxSameStartCount = Math.max(maxSameStartCount, sameStartCount);
    for (let nextIndex = index + 1; nextIndex < ordered.length; nextIndex += 1) {
      const other = ordered[nextIndex];
      if (item.startMs < other.endMs && other.startMs < item.endMs) overlapCount += 1;
    }
  }
  const rowCount = Math.max(1, rows.length);
  const hasOverlap = overlapCount > 0 || rowCount > 1;
  const sameStart = maxSameStartCount > 1;
  const label = !hasOverlap
    ? '单层'
    : (sameStart ? `同起点叠放 ${maxSameStartCount} 段` : `叠放 ${rowCount} 层`);
  return {
    rowByClipIndex,
    rowCount,
    hasOverlap,
    overlapCount,
    maxSameStartCount,
    sameStart,
    label,
    shortLabel: hasOverlap ? (sameStart ? `同起点 ${maxSameStartCount}` : `${rowCount} 层`) : '单层',
    policy: hasOverlap ? '预演保留覆盖' : '顺序播放',
    ariaLabel: hasOverlap
      ? `${label}，${overlapCount} 处重叠，预演保留覆盖关系；物理输出策略仍需编排检查与设备绑定证据`
      : '单层时间线，无重叠片段',
  };
}

function timelineClipLayoutRows(clips) {
  const { rowByClipIndex, rowCount } = timelineClipStackState(clips);
  return { rowByClipIndex, rowCount };
}

function appendMaterialsToTrackCell(cell, materials, startMs = null) {
  const accepted = materials.filter((material) => trackAcceptsMaterial(cell, material));
  if (!accepted.length) return 0;
  const existing = trackCellClips(cell);
  const lastEnd = Math.max(0, ...existing.map(clipEndMs));
  const explicitDrop = startMs !== null && startMs !== undefined;
  const dropStartMs = explicitDrop
    ? Math.max(0, Math.round(Number(startMs) || 0))
    : null;
  let cursor = !explicitDrop
    ? lastEnd + (existing.length ? 250 : 0)
    : dropStartMs;
  const added = accepted.map((material, index) => {
    const defaults = clipDefaultsFromMaterial(material, cell);
    const clipStartMs = explicitDrop ? dropStartMs : cursor;
    const reference = createMaterialClipReference({
      material,
      clip: { startMs: clipStartMs, durationMs: defaults.durationMs, loopCount: defaults.loopCount },
      frozen: false,
    });
    const clip = normalizeTrackClip(cell, {
      id: `${cell.key}:${material.value}:${Date.now().toString(36)}:${index}`,
      materialId: reference.materialId,
      materialVersion: reference.materialVersion,
      frozen: reference.frozen,
      fallback: reference.fallback,
      startMs: clipStartMs,
      durationMs: defaults.durationMs,
      loopCount: defaults.loopCount,
    }, existing.length + index);
    if (!explicitDrop) cursor = clipEndMs(clip) + 250;
    return clip;
  });
  const clips = [...existing, ...added];
  const edit = { ...trackCellEdit(cell), clips };
  syncTrackCellEditFromClips(cell, edit, clips);
  trackCellOverrides[cell.key] = edit;
  return added.length;
}

function materialTimelineDragItems(item) {
  if (item?.disabled || item?.restoreAll) return [];
  const selectedIds = materialWorkbench.selectedIds.includes(item.value)
    ? materialWorkbench.selectedIds
    : [item.value];
  return selectedIds.map(materialById).filter((entry) => entry && !entry.disabled && !entry.restoreAll);
}

function startMaterialTimelineDrag(event, item) {
  const items = materialTimelineDragItems(item);
  if (!items.length) return;
  if (!materialWorkbench.selectedIds.includes(item.value)) {
    materialWorkbench.selectedIds = [item.value];
  }
  materialWorkbench.timelineDragIds = items.map((entry) => entry.value);
  materialWorkbench.timelineDropTrackKey = '';
  materialWorkbench.dragId = '';
  materialWorkbench.dropId = '';
  materialWorkbench.previewId = '';
  clearMaterialNaturalPreview();
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copyMove';
    event.dataTransfer.setData('application/x-xiaonian-materials', materialWorkbench.timelineDragIds.join('|'));
    event.dataTransfer.setData('text/plain', materialWorkbench.timelineDragIds.join('|'));
  }
}

function finishMaterialTimelineDrag() {
  materialWorkbench.timelineDragIds = [];
  materialWorkbench.timelineDropTrackKey = '';
}

function timelineDragMaterialsFromEvent(event) {
  const encoded = event?.dataTransfer?.getData?.('application/x-xiaonian-materials') || '';
  const ids = encoded ? encoded.split('|').filter(Boolean) : materialWorkbench.timelineDragIds;
  return ids.map(materialById).filter(Boolean);
}

function timelineDropMsFromEvent(row, event) {
  const canvas = event?.currentTarget;
  const rect = canvas?.getBoundingClientRect?.();
  if (!rect?.width) return null;
  const ratio = Math.min(1, Math.max(0, ((event.clientX || rect.left) - rect.left) / rect.width));
  return snapTimelineMs(ratio * Math.max(1, timelineProjectDuration.value, timelineRowTotalMs(row)), timelineProjectDuration.value);
}

function timelineRowDropState(row) {
  if (!materialWorkbench.timelineDragIds.length) return 'none';
  if (materialWorkbench.timelineDropTrackKey === row?.cellKey) return 'target';
  const cell = timelineRowCell(row);
  const materials = materialWorkbench.timelineDragIds.map(materialById).filter(Boolean);
  return materials.some((material) => trackAcceptsMaterial(cell, material)) ? 'available' : 'blocked';
}

function toggleGroupBadgeChannel(badge, event) {
  event?.stopPropagation?.();
  const cell = trackCellByKey(badge?.cellKey);
  if (!cell?.editable || cell.blocked) return;
  selectedTrackKey.value = cell.key;
  updateTrackCell(cell, 'enabled', !trackCellValue(cell, 'enabled'));
}

function profileControlLabel(profile) {
  return String(profile?.label || profile?.profileId || '设备');
}

function enterTimelineMaterialDrop(row) {
  if (!materialWorkbench.timelineDragIds.length) return;
  materialWorkbench.timelineDropTrackKey = row?.cellKey || '';
}

function leaveTimelineMaterialDrop(row) {
  if (materialWorkbench.timelineDropTrackKey === row?.cellKey) materialWorkbench.timelineDropTrackKey = '';
}

function dropMaterialOnTimeline(row, event) {
  const cell = timelineRowCell(row);
  const materials = timelineDragMaterialsFromEvent(event).filter((material) => trackAcceptsMaterial(cell, material));
  if (!cell?.editable || cell.blocked || !materials.length) {
    finishMaterialTimelineDrag();
    return;
  }
  const startMs = timelineDropMsFromEvent(row, event);
  commitWorkspaceMutation(`加入 ${materials.length} 段波形`, () => {
    const added = appendMaterialsToTrackCell(cell, materials, startMs);
    if (!added) return;
    selectedTrackKey.value = cell.key;
    selectedClipByTrack[cell.key] = Math.max(0, trackCellClips(cell).length - added);
    materialWorkbench.lastAssignedSummary = `已加入 ${added} 段`;
    const addedIds = new Set(materials.map((material) => material.value));
    materialWorkbench.selectedIds = materialWorkbench.selectedIds.filter((id) => !addedIds.has(id));
    materialWorkbench.timelineDragIds = [];
    materialWorkbench.timelineDropTrackKey = '';
  });
}

function previewSelectedMaterials() {
  const first = materialShelfItems.value.find((item) => materialSelectedForBatch(item));
  if (!first) return;
  clearMaterialNaturalPreview();
  materialWorkbench.lastAssignedSummary = '';
  materialWorkbench.previewId = first.value;
}

function hideSelectedShelfMaterials() {
  const selectedIds = [...materialWorkbench.selectedIds];
  if (!selectedIds.length) return;
  commitWorkspaceMutation(`移出 ${selectedIds.length} 个波形`, () => {
    for (const item of materialShelfItems.value) {
      if (selectedIds.includes(item.value)) hideShelfMaterial(item);
    }
    materialWorkbench.selectedIds = [];
  });
}

function canReorderShelfMaterial(item) {
  return !item.disabled && !item.restoreAll && materialOptions.value.length > 1;
}

function canMoveShelfMaterial(item, direction) {
  if (!canReorderShelfMaterial(item)) return false;
  const values = materialOptions.value.map((entry) => entry.value);
  const index = values.indexOf(item.value);
  if (index < 0) return false;
  return direction < 0 ? index > 0 : index < values.length - 1;
}

function moveShelfMaterial(item, direction) {
  if (!canMoveShelfMaterial(item, direction)) return;
  commitWorkspaceMutation(`调整 ${item.label} 顺序`, () => {
    materialWorkbench.lastAssignedSummary = '';
    materialWorkbench.previewId = '';
    const visibleIds = materialOptions.value.map((entry) => entry.value);
    const currentIndex = visibleIds.indexOf(item.value);
    const targetId = visibleIds[currentIndex + direction];
    const nextOrder = normalizedMaterialOrderIds().filter((id) => id !== item.value);
    const targetIndex = nextOrder.indexOf(targetId);
    nextOrder.splice(direction < 0 ? targetIndex : targetIndex + 1, 0, item.value);
    materialWorkbench.order = nextOrder;
    materialWorkbench.lastMovedId = item.value;
  }, { coalesceKey: 'material:order' });
}

function reorderShelfMaterial(dragId, targetId) {
  if (!dragId || !targetId || dragId === targetId) return false;
  const material = orderedSourceMaterialOptions.value.find((item) => item.value === dragId);
  return commitWorkspaceMutation(`调整 ${material?.label || '波形'} 顺序`, () => {
    materialWorkbench.lastAssignedSummary = '';
    materialWorkbench.previewId = '';
    const visibleIds = materialOptions.value.map((entry) => entry.value);
    const fromIndex = visibleIds.indexOf(dragId);
    const targetIndex = visibleIds.indexOf(targetId);
    if (fromIndex < 0 || targetIndex < 0) return false;
    const nextOrder = normalizedMaterialOrderIds().filter((id) => id !== dragId);
    nextOrder.splice(Math.min(targetIndex, nextOrder.length), 0, dragId);
    materialWorkbench.order = nextOrder;
    materialWorkbench.lastMovedId = dragId;
    return true;
  }, { coalesceKey: 'material:order' });
}

function clearMaterialDragState() {
  materialWorkbench.dragId = '';
  materialWorkbench.dropId = '';
}

function materialDragging(item) {
  return canReorderShelfMaterial(item) && materialWorkbench.dragId === item.value;
}

function materialDropTarget(item) {
  return canReorderShelfMaterial(item) && materialWorkbench.dropId === item.value && materialWorkbench.dragId !== item.value;
}

function materialLastMoved(item) {
  return !materialWorkbench.dragId && canReorderShelfMaterial(item) && materialWorkbench.lastMovedId === item.value;
}

function startMaterialDrag(event, item) {
  if (!canReorderShelfMaterial(item)) return;
  materialWorkbench.previewId = '';
  clearMaterialNaturalPreview();
  materialWorkbench.dragId = item.value;
  materialWorkbench.dropId = item.value;
  event.dataTransfer?.setData('application/x-xiaonian-material-order', item.value);
  event.dataTransfer?.setData('text/plain', item.value);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function enterMaterialDrop(item) {
  if (!materialWorkbench.dragId || !canReorderShelfMaterial(item)) return;
  materialWorkbench.dropId = item.value;
}

function dropShelfMaterial(event, item) {
  if (!materialWorkbench.dragId) return;
  const dragId = event.dataTransfer?.getData('application/x-xiaonian-material-order') || materialWorkbench.dragId;
  reorderShelfMaterial(dragId, item.value);
  clearMaterialDragState();
}

function finishMaterialDrag() {
  clearMaterialDragState();
}

function startMaterialPointerReorder(event, item) {
  if (!canReorderShelfMaterial(item)) return;
  if (event.button !== undefined && event.button !== 0) return;
  materialWorkbench.previewId = '';
  clearMaterialNaturalPreview();
  materialWorkbench.dragId = item.value;
  materialWorkbench.dropId = item.value;
  event.currentTarget?.setPointerCapture?.(event.pointerId);
  event.preventDefault();
}

function moveMaterialPointerReorder(event) {
  if (!materialWorkbench.dragId || typeof document === 'undefined') return;
  const element = document.elementFromPoint(event.clientX, event.clientY);
  const chip = element?.closest?.('.scene-project__material-mini-item');
  const targetId = chip?.dataset?.materialId;
  if (!targetId) return;
  const target = materialOptions.value.find((item) => item.value === targetId);
  if (target) enterMaterialDrop(target);
}

function finishMaterialPointerReorder(event) {
  if (!materialWorkbench.dragId) return;
  if (materialWorkbench.dropId && materialWorkbench.dropId !== materialWorkbench.dragId) {
    reorderShelfMaterial(materialWorkbench.dragId, materialWorkbench.dropId);
  }
  event.currentTarget?.releasePointerCapture?.(event.pointerId);
  clearMaterialDragState();
}

function cancelMaterialPointerReorder(event) {
  event.currentTarget?.releasePointerCapture?.(event.pointerId);
  clearMaterialDragState();
}

function handleMaterialReorderKeydown(event, item) {
  if (!event.altKey || !canReorderShelfMaterial(item)) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault();
    moveShelfMaterial(item, -1);
  }
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault();
    moveShelfMaterial(item, 1);
  }
}

function hideShelfMaterial(item) {
  if (item.disabled || item.restoreAll || materialWorkbench.hiddenIds.includes(item.value)) return;
  commitWorkspaceMutation(`移出 ${item.label}`, () => {
    materialWorkbench.lastAssignedSummary = '';
    const cell = selectedTrack.value?.cell;
    if (cell?.editable && !cell.blocked && trackCellValue(cell, 'materialId') === item.value) {
      updateTrackCell(cell, 'materialId', item.value);
    }
    materialWorkbench.hiddenIds.push(item.value);
    if (materialWorkbench.previewId === item.value) materialWorkbench.previewId = '';
    if (materialWorkbench.previewIntentId === item.value) clearMaterialNaturalPreview();
    materialWorkbench.selectedIds = materialWorkbench.selectedIds.filter((id) => id !== item.value);
  });
}

function restoreHiddenMaterials() {
  commitWorkspaceMutation('恢复隐藏波形', () => {
    materialWorkbench.lastAssignedSummary = '';
    materialWorkbench.hiddenIds = [];
  });
}

function materialPreviewing(item) {
  return !item.disabled && !item.restoreAll && activePreviewMaterialId.value === item.value;
}

function toggleMaterialPreview(item) {
  if (item.disabled || item.restoreAll) return;
  clearMaterialNaturalPreview();
  materialWorkbench.previewId = materialWorkbench.previewId === item.value ? '' : item.value;
}

function startMaterialNaturalPreview(item, source = 'hover') {
  if (item.disabled || item.restoreAll || materialWorkbench.dragId) return;
  materialWorkbench.previewIntentId = item.value;
  materialWorkbench.previewIntentSource = source;
}

function clearMaterialNaturalPreview(item = null) {
  if (item && materialWorkbench.previewIntentId !== item.value) return;
  materialWorkbench.previewIntentId = '';
  materialWorkbench.previewIntentSource = '';
}

function materialPreviewIntent(item) {
  return !item.disabled && !item.restoreAll && materialWorkbench.previewIntentId === item.value;
}

function handleMaterialCardKeydown(event, item) {
  if (event.key === 'Escape') {
    event.preventDefault();
    clearMaterialNaturalPreview();
    return;
  }
  handleMaterialReorderKeydown(event, item);
}

function rowHasSelectedTrack(row) {
  if (Array.isArray(row?.rows)) {
    return row.rows.some((item) => item.cellKey === selectedTrack.value?.cell?.key);
  }
  return row.cells.some((cell) => cell.key === selectedTrack.value?.cell?.key);
}

function trackCellKindLabel(cell) {
  if (cell.blocked) return '待证据';
  if (cell.kind === 'electrical') return '波形';
  if (cell.kind === 'actuator') return '动作';
  if (cell.kind === 'sensor') return '输入';
  return '状态';
}

function trackCellStateLabel(cell) {
  if (cell.blocked) return '已阻断';
  if (!cell.editable) return '只读';
  return trackCellValue(cell, 'enabled') ? '启用中' : '已停用';
}

function trackCellSummaryLine(cell) {
  if (cell.blocked) return cell.detail || '等待官方、第一方或硬件证据';
  if (!cell.editable) return cell.detail || '输入状态，不参与输出轨道';
  const clips = trackCellClips(cell);
  const material = clips.length > 1 ? `${clips.length} 段波形` : materialLabelForCell(cell);
  return `${material} · ${trackCellValue(cell, 'countdownIncluded') ? '计入倒计时' : '独立计时'}`;
}

function trackCellTimingLine(cell) {
  if (!cell.editable || cell.blocked) return trackCellStateLabel(cell);
  const clips = trackCellClips(cell);
  if (clips.length > 1) return `${clips.length} 段 · 共 ${formatControlDuration(trackCellTotalMs(cell))}`;
  return `${formatControlDuration(trackCellValue(cell, 'durationMs'))} × ${trackCellValue(cell, 'loopCount')} · 共 ${formatControlDuration(trackCellTotalMs(cell))}`;
}

function trackCellBusValue(cell) {
  if (!cell?.editable || cell.blocked) return trackCellStateLabel(cell || {});
  const clips = trackCellClips(cell);
  if (clips.length > 1) return `${clips.length} 段`;
  return `${formatControlCompactDuration(trackCellValue(cell, 'durationMs'))} × ${trackCellValue(cell, 'loopCount')}`;
}

function trackCellStartValue(cell) {
  if (!cell?.editable || cell.blocked) return trackCellKindLabel(cell || {});
  return formatControlDuration(trackCellValue(cell, 'startMs'));
}

function trackCellLoopValue(cell) {
  if (!cell?.editable || cell.blocked) return trackCellStateLabel(cell || {});
  return `${trackCellValue(cell, 'loopCount')} 次`;
}

function trackCellCountdownValue(cell) {
  if (!cell?.editable || cell.blocked) return trackCellStateLabel(cell || {});
  return trackCellValue(cell, 'countdownIncluded') ? '计入' : '独立';
}

function timelineRowCell(row) {
  return trackCellByKey(row?.cellKey);
}

function timelineRowEditable(row) {
  const cell = timelineRowCell(row);
  return Boolean(cell?.editable && !cell.blocked);
}

function timelineRowCurrentValue(row) {
  if (!row?.cellKey || row.blockedReason) return '待证据';
  return trackCellBusValue(timelineRowCell(row));
}

function timelineRowMaterial(row) {
  const cell = timelineRowCell(row);
  if (!cell || row.blockedReason) return '待证据';
  const clips = trackCellClips(cell);
  if (clips.length > 1) return `${clips.length} 段波形`;
  return materialLabelForCell(cell);
}

function timelineRowStartValue(row) {
  const cell = timelineRowCell(row);
  if (!cell || row.blockedReason) return '阻断';
  return trackCellStartValue(cell);
}

function timelineRowLoopValue(row) {
  const cell = timelineRowCell(row);
  if (!cell || row.blockedReason) return '阻断';
  return trackCellLoopValue(cell);
}

function timelineRowCountdownValue(row) {
  const cell = timelineRowCell(row);
  if (!cell || row.blockedReason) return '阻断';
  return trackCellCountdownValue(cell);
}

function timelineRowStackValue(row) {
  if (!row?.stack?.hasOverlap) return '单层';
  return row.stack.shortLabel;
}

function trackCellStartLine(cell) {
  if (!cell.editable || cell.blocked) return trackCellKindLabel(cell);
  return `起点 ${formatControlDuration(trackCellValue(cell, 'startMs'))}`;
}

function trackCellTotalMs(cell) {
  const clips = trackCellClips(cell);
  if (clips.length) {
    return Math.max(0, ...clips.map((clip) => (
      (Number(clip.startMs) || 0) + (Number(clip.durationMs) || 0) * (Number(clip.loopCount) || 1)
    )));
  }
  return (Number(trackCellValue(cell, 'startMs')) || 0)
    + (Number(trackCellValue(cell, 'durationMs')) || 0) * (Number(trackCellValue(cell, 'loopCount')) || 1);
}

function trackCellByKey(key) {
  return boardTrackItems.value.find((item) => item.cell.key === key)?.cell || null;
}

function timelineClipsForCell(cellKey, projectDuration) {
  const cell = trackCellByKey(cellKey);
  if (!cell?.editable || cell.blocked) return [];
  const clips = trackCellClips(cell);
  const layout = timelineClipStackState(clips);
  const totalMs = Math.max(
    1,
    Number(projectDuration) || 0,
    ...clips.map((clip) => (Number(clip.startMs) || 0) + (Number(clip.durationMs) || 1) * (Number(clip.loopCount) || 1)),
  );
  return clips.map((clip, index) => {
    const startMs = Math.max(0, Number(clip.startMs) || 0);
    const durationMs = Math.max(1, Number(clip.durationMs) || 1);
    const loopCount = Math.max(1, Number(clip.loopCount) || 1);
    const activeMs = durationMs * loopCount;
    const left = Math.min(96, Math.max(0, (startMs / totalMs) * 100));
    const width = Math.max(6, Math.min(100 - left, (activeMs / totalMs) * 100));
    const material = materialLabelForClip(cell, clip);
    const previewPoints = timelineClipPreviewPoints(cell, clip);
    const rhythmTicks = timelineClipRhythmTicks(clip);
    const rhythmSummary = timelineClipRhythmSummary(clip);
    const visibleRhythmSummary = timelineClipVisibleRhythmSummary(clip);
    return {
      key: clip.id || `${cell.key}-clip-${index + 1}`,
      index,
      selected: selectedClipIndexForCell(cell) === index,
      layoutRow: layout.rowByClipIndex[index] || 0,
      layoutRows: layout.rowCount,
      overlapCount: layout.overlapCount,
      stackDepth: layout.rowCount,
      stackLabel: layout.hasOverlap ? layout.label : '',
      style: { left: `${left}%`, width: `${width}%`, '--clip-row': `${layout.rowByClipIndex[index] || 0}` },
      startMs,
      activeMs,
      endMs: startMs + activeMs,
      label: material,
      detail: `${formatControlCompactDuration(durationMs)}×${loopCount} @${formatControlCompactDuration(startMs)}`,
      rhythmSummary,
      visibleRhythmSummary,
      rhythmTicks,
      previewPoints,
      hasPreview: previewPoints.length > 0,
      ariaLabel: `${cell.slotLabel} ${cell.label} 第 ${index + 1} 段，${material}，${rhythmSummary}，片段 ${formatControlDuration(durationMs)}${layout.hasOverlap ? `，${layout.ariaLabel}` : ''}`,
    };
  });
}

function timelineClipRowCount(clips) {
  return Math.max(1, ...clips.map((clip) => Number(clip.layoutRows) || Number(clip.layoutRow) + 1 || 1));
}

function timelineClipStackFromRenderedClips(clips) {
  const stackDepth = Math.max(1, ...clips.map((clip) => Number(clip.stackDepth) || Number(clip.layoutRows) || 1));
  const overlapCount = Math.max(0, ...clips.map((clip) => Number(clip.overlapCount) || 0));
  const sameStartCountByMs = new Map();
  for (const clip of clips) {
    const startMs = Number(clip.startMs) || 0;
    sameStartCountByMs.set(startMs, (sameStartCountByMs.get(startMs) || 0) + 1);
  }
  const maxSameStartCount = Math.max(1, ...sameStartCountByMs.values());
  const hasOverlap = overlapCount > 0 || stackDepth > 1;
  const sameStart = maxSameStartCount > 1;
  const label = !hasOverlap ? '单层' : (sameStart ? `同起点叠放 ${maxSameStartCount} 段` : `叠放 ${stackDepth} 层`);
  return {
    hasOverlap,
    depth: stackDepth,
    overlapCount,
    sameStart,
    maxSameStartCount,
    label,
    shortLabel: hasOverlap ? (sameStart ? `同起点 ${maxSameStartCount}` : `${stackDepth} 层`) : '单层',
    policy: hasOverlap ? '预演保留覆盖' : '顺序播放',
    ariaLabel: hasOverlap
      ? `${label}，${overlapCount} 处重叠，预演保留覆盖关系；物理输出策略仍需编排检查与设备绑定证据`
      : '单层时间线，无重叠片段',
  };
}

function timelineRowDurationSeconds(row) {
  const cell = timelineRowCell(row);
  return secondsInputValue(trackCellValue(cell, 'durationMs'));
}

function timelineRowStartSeconds(row) {
  const cell = timelineRowCell(row);
  return secondsInputValue(trackCellValue(cell, 'startMs'));
}

function timelineRowLoopCount(row) {
  const cell = timelineRowCell(row);
  return cell?.editable && !cell.blocked ? trackCellValue(cell, 'loopCount') : 0;
}

function updateTimelineRowDurationSeconds(row, seconds) {
  const cell = timelineRowCell(row);
  if (!cell?.editable || cell.blocked) return;
  updateTrackCellSeconds(cell, 'durationMs', seconds, MIN_TIMELINE_CLIP_MS, MAX_TIMELINE_LOOP_MS);
}

function updateTimelineRowStartSeconds(row, seconds) {
  const cell = timelineRowCell(row);
  if (!cell?.editable || cell.blocked) return;
  updateTrackCellSeconds(cell, 'startMs', seconds, 0, 3_600_000);
}

function updateTimelineRowLoopCount(row, value) {
  const cell = timelineRowCell(row);
  if (!cell?.editable || cell.blocked) return;
  updateTrackCellLoopCount(cell, value);
}

function timelineRowPresetField(kind) {
  if (kind === 'trackLoopCount') return 'loopCount';
  if (kind === 'trackStartMs') return 'startMs';
  return 'durationMs';
}

function addTimelineRowPreset(row, kind) {
  const cell = timelineRowCell(row);
  if (!cell?.editable || cell.blocked) return;
  addPresetValue(kind, trackCellValue(cell, timelineRowPresetField(kind)));
}

function removeTimelineRowPreset(row, kind) {
  const cell = timelineRowCell(row);
  if (!cell?.editable || cell.blocked) return;
  removePresetValue(kind, trackCellValue(cell, timelineRowPresetField(kind)));
}

function timelineRowPresetVisible(row, kind) {
  const cell = timelineRowCell(row);
  if (!cell?.editable || cell.blocked) return false;
  return isPresetVisible(kind, trackCellValue(cell, timelineRowPresetField(kind)));
}

function clampTimelineMs(value, min, max) {
  return normalizeTimelineMs(value, { min, max });
}

function snapTimelineMs(value, totalMs) {
  const step = totalMs > 30_000 ? 500 : 100;
  return Math.round((Number(value) || 0) / step) * step;
}

function timelineMagneticSnapThreshold(totalMs) {
  const visibleWindow = Math.max(1, Number(totalMs) || 1);
  return Math.min(
    TIMELINE_MAGNETIC_SNAP_MAX_MS,
    Math.max(TIMELINE_MAGNETIC_SNAP_MIN_MS, Math.round(visibleWindow * 0.012)),
  );
}

function timelineSnapAnchorsForCell(cell, activeClipIndex = -1) {
  const clips = trackCellClips(cell);
  const anchors = [
    { value: 0, kind: 'start', label: '开头' },
    { value: Math.max(0, timelineProjectDuration.value || 0), kind: 'playhead', label: '播放窗' },
  ];
  clips.forEach((clip, index) => {
    if (index === activeClipIndex) return;
    const startMs = Math.max(0, Number(clip.startMs) || 0);
    const endMs = Math.max(startMs, clipEndMs(clip));
    anchors.push({ value: startMs, kind: 'clip-start', label: `片段 ${index + 1} 起点` });
    anchors.push({ value: endMs, kind: 'clip-end', label: `片段 ${index + 1} 终点` });
  });
  const seen = new Set();
  return anchors
    .filter((anchor) => Number.isFinite(anchor.value))
    .sort((left, right) => left.value - right.value)
    .filter((anchor) => {
      const key = `${anchor.value}:${anchor.kind}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function resolveTimelineMagneticSnap(cell, proposedMs, totalMs, activeClipIndex = -1, edge = 'start') {
  const raw = normalizeTimelineMs(proposedMs);
  const gridValue = snapTimelineMs(raw, totalMs);
  const threshold = timelineMagneticSnapThreshold(totalMs);
  let best = null;
  for (const anchor of timelineSnapAnchorsForCell(cell, activeClipIndex)) {
    const distance = Math.abs(anchor.value - raw);
    if (distance > threshold) continue;
    if (!best || distance < best.distance) {
      best = { ...anchor, distance };
    }
  }
  if (!best) {
    return {
      value: gridValue,
      magnetic: false,
      label: '网格',
      edge,
    };
  }
  return {
    value: normalizeTimelineMs(best.value),
    magnetic: true,
    label: best.label,
    kind: best.kind,
    edge,
  };
}

function timelineDragExtensionHorizonMs(drag) {
  const visibleWindowMs = Math.max(1, Number(drag?.totalMs) || 1);
  const activeMs = Math.max(MIN_TIMELINE_CLIP_MS, Number(drag?.activeMs) || MIN_TIMELINE_CLIP_MS);
  const currentEndMs = Math.max(0, Number(drag?.startMs) || 0) + activeMs;
  return Math.min(
    TIMELINE_DRAG_EXTEND_MAX_MS,
    Math.max(TIMELINE_DRAG_EXTEND_MIN_MS, visibleWindowMs, currentEndMs + visibleWindowMs),
  );
}

function timelineSnapGuideForRow(row) {
  const drag = timelineDrag.value;
  if (!drag || drag.cellKey !== row?.cellKey || !drag.snap?.magnetic) return null;
  const totalMs = Math.max(1, drag.totalMs || timelineProjectDuration.value || timelineRowTotalMs(row));
  const ratio = Math.min(1, Math.max(0, (Number(drag.snap.value) || 0) / totalMs));
  const edgeLabel = drag.snap.edge === 'end' ? '终点' : '起点';
  return {
    position: ratio,
    label: `吸附 ${edgeLabel} · ${drag.snap.label}`,
    valueLabel: formatControlDuration(drag.snap.value),
  };
}

function cleanupTimelineDrag() {
  if (typeof window === 'undefined') return;
  window.removeEventListener('pointermove', handleTimelinePointerMove);
  window.removeEventListener('pointerup', endTimelinePointerDrag);
  window.removeEventListener('pointercancel', endTimelinePointerDrag);
}

function updateTrackClip(cell, clipIndex, fields, label = '片段') {
  if (!cell?.editable || cell.blocked) return;
  const index = normalizeTimelineInteger(clipIndex, 0);
  commitWorkspaceMutation(`${cell.slotLabel || '轨道'} ${cell.label} ${label}`, () => {
    const edit = { ...trackCellEdit(cell) };
    const clips = trackCellClips(cell);
    const target = { ...(clips[index] || clips[0] || normalizeTrackClip(cell, {}, 0)), ...fields };
    target.startMs = normalizeTimelineMs(target.startMs);
    target.durationMs = normalizeTimelineMs(target.durationMs, { fallback: MIN_TIMELINE_CLIP_MS, min: MIN_TIMELINE_CLIP_MS, max: MAX_TIMELINE_LOOP_MS });
    target.loopCount = normalizeTimelineLoopCount(target.loopCount);
    target.materialId = String(target.materialId || cell.materialId || 'current');
    clips[index] = normalizeTrackClip(cell, target, index);
    syncTrackCellEditFromClips(cell, edit, clips);
    trackCellOverrides[cell.key] = edit;
  }, { coalesceKey: `track:${cell.key}:clip:${clipIndex}` });
}

function replaceTrackCellClips(cell, clips, selectedIndex, label) {
  if (!cell?.editable || cell.blocked) return;
  commitWorkspaceMutation(`${cell.slotLabel || '轨道'} ${cell.label} ${label}`, () => {
    const edit = { ...trackCellEdit(cell) };
    const normalizedClips = syncTrackCellEditFromClips(cell, edit, clips);
    if (!normalizedClips.length) return;
    selectedTrackKey.value = cell.key;
    selectedClipByTrack[cell.key] = Math.min(
      normalizedClips.length - 1,
      Math.max(0, Math.round(Number(selectedIndex) || 0)),
    );
    trackCellOverrides[cell.key] = edit;
  });
}

function copySelectedTrackClip(cell) {
  if (!cell?.editable || cell.blocked) return;
  const clips = trackCellClips(cell);
  if (!clips.length) return;
  const index = selectedClipIndexForCell(cell);
  const sourceClip = clips[index] || clips[0];
  const copyClip = normalizeTrackClip(cell, {
    ...sourceClip,
    id: `copy-${Date.now().toString(36)}-${index}`,
    startMs: clipEndMs(sourceClip) + 250,
  }, index + 1);
  replaceTrackCellClips(cell, [
    ...clips.slice(0, index + 1),
    copyClip,
    ...clips.slice(index + 1),
  ], index + 1, '复制片段');
}

function splitSelectedTrackClip(cell) {
  if (!cell?.editable || cell.blocked) return;
  const clips = trackCellClips(cell);
  if (!clips.length) return;
  const index = selectedClipIndexForCell(cell);
  const sourceClip = clips[index] || clips[0];
  const activeMs = Math.max(0, clipEndMs(sourceClip) - (Number(sourceClip.startMs) || 0));
  if (activeMs < MIN_TIMELINE_CLIP_MS * 2) return;
  const firstDurationMs = Math.max(MIN_TIMELINE_CLIP_MS, Math.round(activeMs / 2));
  const secondDurationMs = Math.max(MIN_TIMELINE_CLIP_MS, activeMs - firstDurationMs);
  const stamp = Date.now().toString(36);
  const firstClip = normalizeTrackClip(cell, {
    ...sourceClip,
    id: `split-${stamp}-${index}-a`,
    durationMs: firstDurationMs,
    loopCount: 1,
  }, index);
  const secondClip = normalizeTrackClip(cell, {
    ...sourceClip,
    id: `split-${stamp}-${index}-b`,
    startMs: (Number(sourceClip.startMs) || 0) + firstDurationMs,
    durationMs: secondDurationMs,
    loopCount: 1,
  }, index + 1);
  replaceTrackCellClips(cell, [
    ...clips.slice(0, index),
    firstClip,
    secondClip,
    ...clips.slice(index + 1),
  ], index + 1, '拆分片段');
}

function deleteSelectedTrackClip(cell) {
  if (!cell?.editable || cell.blocked) return;
  const clips = trackCellClips(cell);
  if (clips.length <= 1) return;
  const index = selectedClipIndexForCell(cell);
  const nextClips = clips.filter((_, clipIndex) => clipIndex !== index);
  replaceTrackCellClips(cell, nextClips, Math.min(index, nextClips.length - 1), '删除片段');
}

function beginTimelineClipInteraction(row, mode, event, clipIndex = 0) {
  const cell = trackCellByKey(row?.cellKey);
  if (!cell?.editable || cell.blocked || event?.button > 0) return;
  selectTimelineRow(row, clipIndex);
  const canvas = event.currentTarget?.closest?.('.scene-project__lane-canvas');
  const rect = canvas?.getBoundingClientRect?.();
  if (!rect?.width) return;
  const clip = trackCellClips(cell)[Math.max(0, Math.round(Number(clipIndex) || 0))] || firstTrackCellClip(cell);
  const startMs = Math.max(0, Number(clip?.startMs) || 0);
  const durationMs = Math.max(MIN_TIMELINE_CLIP_MS, Number(clip?.durationMs) || MIN_TIMELINE_CLIP_MS);
  const loopCount = Math.max(1, Number(clip?.loopCount) || 1);
  const activeMs = durationMs * loopCount;
  timelineDrag.value = {
    pointerId: event.pointerId,
    cellKey: cell.key,
    clipIndex: Math.max(0, Math.round(Number(clipIndex) || 0)),
    mode,
    startX: event.clientX,
    canvasWidth: rect.width,
    totalMs: Math.max(timelineProjectDuration.value, startMs + activeMs, activeMs, 1),
    startMs,
    durationMs,
    loopCount,
    activeMs,
    lastStartMs: startMs,
    lastDurationMs: durationMs,
    snap: null,
  };
  event.currentTarget?.setPointerCapture?.(event.pointerId);
  if (typeof window !== 'undefined') {
    cleanupTimelineDrag();
    window.addEventListener('pointermove', handleTimelinePointerMove);
    window.addEventListener('pointerup', endTimelinePointerDrag, { once: true });
    window.addEventListener('pointercancel', endTimelinePointerDrag, { once: true });
  }
  event.preventDefault();
}

function handleTimelinePointerMove(event) {
  const drag = timelineDrag.value;
  if (!drag || (drag.pointerId !== undefined && event.pointerId !== drag.pointerId)) return;
  const cell = trackCellByKey(drag.cellKey);
  if (!cell?.editable || cell.blocked) {
    endTimelinePointerDrag();
    return;
  }
  const rawDeltaMs = ((event.clientX - drag.startX) / drag.canvasWidth) * drag.totalMs;
  const minActiveMs = MIN_TIMELINE_CLIP_MS * drag.loopCount;
  const maxActiveMs = MAX_TIMELINE_LOOP_MS * drag.loopCount;
  let nextStartMs = drag.startMs;
  let nextDurationMs = drag.durationMs;
  let snap = null;

  if (drag.mode === 'move') {
    const maxStartMs = Math.max(0, timelineDragExtensionHorizonMs(drag) - drag.activeMs);
    const proposedStartMs = clampTimelineMs(drag.startMs + rawDeltaMs, 0, maxStartMs);
    snap = resolveTimelineMagneticSnap(cell, proposedStartMs, drag.totalMs, drag.clipIndex, 'start');
    nextStartMs = clampTimelineMs(snap.value, 0, maxStartMs);
  } else if (drag.mode === 'resize-start') {
    const fixedEndMs = drag.startMs + drag.activeMs;
    const proposedStartMs = clampTimelineMs(drag.startMs + rawDeltaMs, 0, fixedEndMs - minActiveMs);
    snap = resolveTimelineMagneticSnap(cell, proposedStartMs, drag.totalMs, drag.clipIndex, 'start');
    nextStartMs = clampTimelineMs(snap.value, 0, fixedEndMs - minActiveMs);
    nextDurationMs = clampTimelineMs((fixedEndMs - nextStartMs) / drag.loopCount, MIN_TIMELINE_CLIP_MS, MAX_TIMELINE_LOOP_MS);
  } else if (drag.mode === 'resize-end') {
    const proposedEndMs = clampTimelineMs(drag.startMs + drag.activeMs + rawDeltaMs, drag.startMs + minActiveMs, drag.startMs + maxActiveMs);
    snap = resolveTimelineMagneticSnap(cell, proposedEndMs, Math.max(drag.totalMs, proposedEndMs), drag.clipIndex, 'end');
    const snappedEndMs = clampTimelineMs(snap.value, drag.startMs + minActiveMs, drag.startMs + maxActiveMs);
    const nextActiveMs = Math.max(minActiveMs, snappedEndMs - drag.startMs);
    nextDurationMs = clampTimelineMs(nextActiveMs / drag.loopCount, MIN_TIMELINE_CLIP_MS, MAX_TIMELINE_LOOP_MS);
  }
  drag.snap = snap && snap.magnetic
    ? {
      ...snap,
      value: drag.mode === 'resize-end' ? nextStartMs + nextDurationMs * drag.loopCount : nextStartMs,
    }
    : null;

  if (nextStartMs !== drag.lastStartMs) {
    updateTrackClip(cell, drag.clipIndex, { startMs: nextStartMs }, '移动片段');
    drag.lastStartMs = nextStartMs;
  }
  if (nextDurationMs !== drag.lastDurationMs) {
    updateTrackClip(cell, drag.clipIndex, { durationMs: nextDurationMs }, '调整片段长度');
    drag.lastDurationMs = nextDurationMs;
  }
}

function endTimelinePointerDrag() {
  cleanupTimelineDrag();
  timelineDrag.value = null;
}

function timelineRowTotalMs(row) {
  const cell = trackCellByKey(row?.cellKey);
  if (!cell?.editable || cell.blocked) return 0;
  return trackCellTotalMs(cell);
}

function selectTimelineRow(row, clipIndex = null) {
  if (!row?.cellKey) return;
  selectedTrackKey.value = row.cellKey;
  if (clipIndex !== null && clipIndex !== undefined) {
    const cell = trackCellByKey(row.cellKey);
    const clips = trackCellClips(cell);
    selectedClipByTrack[row.cellKey] = Math.min(Math.max(0, Math.round(Number(clipIndex) || 0)), Math.max(0, clips.length - 1));
  }
}

function projectForCompatibilityCheck(project) {
  const { materials, ...portableProject } = project || {};
  return portableProject;
}

function timelineClipPreviewPoints(cell, clip) {
  const frames = framesForTimelineClip(cell, clip);
  if (frames.length === 0) return '';
  const clipDuration = Math.max(1, Number(clip?.durationMs) || 1);
  const sampleCount = Math.min(28, Math.max(6, frames.length));
  const points = [];
  for (let index = 0; index < sampleCount; index += 1) {
    const localAt = sampleCount === 1 ? 0 : (index / (sampleCount - 1)) * Math.max(1, clipDuration - 1);
    const frame = frameAtLocalMs(frames, localAt) || frames[0];
    const x = (index / Math.max(1, sampleCount - 1)) * 100;
    const y = 22 - (Math.min(100, Math.max(0, Number(frame.amplitudePercent) || 0)) * 0.18);
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return points.join(' ');
}

function electricalPointsForCell(cell, projectDuration) {
  const clips = trackCellClips(cell);
  const duration = Math.max(
    1,
    Number(projectDuration) || 1,
    ...clips.map((clip) => clipEndMs(clip)),
  );
  if (clips.length === 0 || !clips.some((clip) => framesForTimelineClip(cell, clip).length > 0)) return '';
  const sampleCount = Math.min(220, Math.max(
    24,
    clips.length * 24,
    ...clips.map((clip) => framesForTimelineClip(cell, clip).length * Math.max(1, Number(clip.loopCount) || 1)),
  ));
  const points = [];
  for (let index = 0; index < sampleCount; index += 1) {
    const globalAt = sampleCount === 1 ? 0 : (index / (sampleCount - 1)) * duration;
    const amplitudes = clips
      .map((clip) => clipAmplitudeAtMs(cell, clip, globalAt))
      .filter((value) => value !== null);
    const amplitude = amplitudes.length ? Math.max(...amplitudes) : 0;
    const x = (globalAt / duration) * 1000;
    const y = 70 - (amplitude * 0.55);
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
  const projectDuration = timelineProjectDuration.value;
  for (const matrixRow of trackMatrixRows.value) {
    for (const cell of matrixRow.cells || []) {
      const cellKey = cell.key;
      const sourceTrack = cell.sourceTrack || null;
      const rowBlockedReason = cell.blocked ? (cell.detail || '该轨道等待证据后启用。') : '';
      const trackMeta = cell.kind === 'sensor'
        ? '只读输入'
        : (roleLabels[cell.role] || roleLabels[sourceTrack?.role] || trackCellKindLabel(cell));
      const clips = rowBlockedReason || !cell.editable ? [] : timelineClipsForCell(cellKey, projectDuration);
      const actuatorTrack = sourceTrack || (cell.kind === 'actuator' ? { id: cell.key, events: [] } : null);
      const sensorBlocks = cell.kind === 'sensor'
        ? [{
          key: `${cell.key}:readonly`,
          left: '0%',
          width: '100%',
          label: cell.detail || cell.material || '只读输入',
        }]
        : [];
      rows.push({
        key: `${matrixRow.key}:${cell.key}`,
        slotId: matrixRow.slotId || matrixRow.key,
        cellKey,
        label: matrixRow.label,
        detail: cell.detail || trackMeta,
        trackLabel: cell.label || trackMeta,
        trackMeta,
        kind: rowBlockedReason ? 'blocked' : cell.kind,
        endpointId: cell?.endpointId || '',
        clips,
        clipRows: timelineClipRowCount(clips),
        stack: timelineClipStackFromRenderedClips(clips),
        points: rowBlockedReason ? '' : (cell.kind === 'electrical' ? electricalPointsForCell(cell, project.durationMs) : ''),
        blocks: rowBlockedReason ? [] : (cell.kind === 'actuator' ? actuatorBlocks(actuatorTrack, project.durationMs) : sensorBlocks),
        blockedReason: rowBlockedReason,
      });
    }
  }
  return rows;
});
const timelineGroups = computed(() => {
  const groups = [];
  const bySlotId = new Map();
  for (const row of timelineRows.value) {
    const groupKey = row.slotId || row.key;
    if (!bySlotId.has(groupKey)) {
      const group = {
        key: groupKey,
        label: row.label,
        detail: row.blockedReason ? '功能映射待核验' : '同一设备实例的轨道一起调整',
        channels: [],
        rows: [],
      };
      bySlotId.set(groupKey, group);
      groups.push(group);
    }
    const group = bySlotId.get(groupKey);
    group.rows.push(row);
    if (row.trackLabel && !group.channels.includes(row.trackLabel)) {
      group.channels.push(row.trackLabel);
    }
  }
  for (const group of groups) {
    const editableRows = group.rows.filter((row) => {
      const cell = trackCellByKey(row.cellKey);
      return cell?.editable && !cell.blocked && trackCellValue(cell, 'enabled');
    });
    const blockedCount = group.rows.filter((row) => row.kind === 'blocked' || row.blockedReason).length;
    const windowMs = Math.max(0, ...group.rows.map((row) => timelineRowTotalMs(row)));
    group.activeCount = editableRows.length;
    group.blockedCount = blockedCount;
    group.windowLabel = windowMs ? formatDuration(windowMs) : '待证据';
    if (group.rows.some((row) => row.blockedReason)) {
      group.detail = '功能映射待核验';
    } else {
      const firstMeta = group.rows.find((row) => row.trackMeta)?.trackMeta || '轨道';
      const channelText = group.channels.length > 1
        ? group.channels.map((item) => item.replace(' 通道', '')).join('/')
        : (group.channels[0] || firstMeta).replace(' 通道', '');
      group.detail = `${group.rows.length} 轨 · ${channelText} 独立`;
    }
    group.statusLine = `${group.windowLabel}同步窗 · ${group.activeCount}条启用${group.blockedCount > 0 ? ` · ${group.blockedCount}处阻断` : ''}`;
    group.badges = group.rows.map((row) => {
      const cell = trackCellByKey(row.cellKey);
      const value = row.blockedReason ? '待证据' : trackCellBusValue(cell);
      const enabled = Boolean(cell?.editable && !cell.blocked && trackCellValue(cell, 'enabled'));
      const material = cell?.editable && !cell.blocked
        ? materialLabelForCell(cell)
        : '待证据';
      const start = cell?.editable && !cell.blocked
        ? trackCellStartValue(cell)
        : '阻断';
      const loop = cell?.editable && !cell.blocked
        ? trackCellLoopValue(cell)
        : trackCellStateLabel(cell || {});
      const countdown = cell?.editable && !cell.blocked
        ? trackCellCountdownValue(cell)
        : '阻断';
      const meta = cell?.editable && !cell.blocked
        ? `${material} · 起点 ${start} · ${loop} · ${countdown}`
        : (row.blockedReason || row.trackMeta || row.detail);
      return {
        key: row.key,
        cellKey: row.cellKey,
        label: row.trackLabel || row.detail,
        shortLabel: compactTrackBadgeLabel(row.trackLabel || row.detail),
        value,
        material,
        start,
        loop,
        countdown,
        kind: row.kind,
        enabled,
        toggleable: Boolean(cell?.editable && !cell.blocked),
        blocked: row.kind === 'blocked',
        meta,
        style: row.clips?.[0]?.style || { left: '0%', width: row.kind === 'blocked' ? '100%' : '0%' },
        row,
      };
    });
    delete group.channels;
  }
  return groups;
});
const timelineMarks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((position) => ({
  position,
  label: formatDuration(timelineProjectDuration.value * position),
})));

async function compilePreview() {
  localError.value = '';
  if (!draftState.value.project) {
    localError.value = draftState.value.error;
    return;
  }
  const result = await runtime.compileWaveformProject(projectForCompatibilityCheck(draftState.value.project), draftState.value.bindings);
  if (!result) localError.value = state.waveformProjectError || '兼容性检查未完成';
}

async function startVirtualPreview() {
  localError.value = '';
  await nextTick();
  if (!sceneDraft.value.scene) {
    localError.value = sceneDraft.value.error || '请先生成可检查的设备联动';
    return;
  }
  await runtime.startSceneProjectPreview(sceneDraft.value.scene);
}

async function stopVirtualPreview() {
  await runtime.stopSceneProjectPreview();
}

function capturePreviewActionIntent() {
  const intent = previewRun.value?.status === 'running' ? 'stop' : 'start';
  previewActionPressIntent.value = intent;
  if (intent === 'stop') {
    previewStopIntentGuardUntil.value = Date.now() + PREVIEW_STOP_INTENT_GUARD_MS;
  }
}

function capturePreviewKeyboardIntent(event) {
  if (event.key === 'Enter' || event.key === ' ') capturePreviewActionIntent();
}

async function handlePreviewAction(intent = previewActionPressIntent.value) {
  const wasStopIntent = intent === 'stop' || Date.now() < previewStopIntentGuardUntil.value;
  if (previewRun.value?.status === 'running' || (wasStopIntent && previewRun.value?.runId)) {
    previewStopIntentGuardUntil.value = Date.now() + PREVIEW_STOP_INTENT_GUARD_MS;
    try {
      await stopVirtualPreview();
    } finally {
      previewActionPressIntent.value = 'start';
    }
    return;
  }
  if (wasStopIntent) {
    previewStopIntentGuardUntil.value = 0;
    previewActionPressIntent.value = 'start';
    return;
  }
  if (state.sceneProjectPreviewBusy) return;
  previewActionPressIntent.value = 'start';
  await startVirtualPreview();
}

watch(
  [() => timelineSource.value, engineering, targets, linked, fleet, trackCellOverrides],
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
  loadWorkbenchProjectVersions();
});
onUnmounted(() => {
  endTimelinePointerDrag();
});

defineExpose({ mappingLabel, focusWorkspaceObject });
</script>

<template>
  <section class="scene-project" data-testid="scene-project-panel" :data-timeline-dragging="timelineDrag || materialWorkbench.timelineDragIds.length ? 'true' : 'false'">
    <section class="scene-project__surface" aria-labelledby="sceneProjectCommandTitle">
      <section class="scene-project__command-hero" data-layout="compact-task-spine" aria-label="小念任务指挥区与不输出设备检查">
        <div class="scene-project__command-focus">
          <div
            class="scene-project__command-title-row"
            aria-label="小念当前判断与下一步"
            aria-live="polite"
          >
            <span class="scene-project__command-kicker">小念正在陪伴</span>
            <h2 id="sceneProjectCommandTitle">波形工作台</h2>
            <span class="scene-project__command-safe"><ShieldCheck :size="14" /> 不输出设备</span>
            <span
              class="scene-project__xiaonian-projection"
              :data-tone="commandHeroProjection.tone"
            >
              <strong>小念</strong>
              <em>{{ commandHeroProjection.stateLabel }}</em>
              <span class="scene-project__xiaonian-main">{{ commandHeroProjection.message }}</span>
            </span>
          </div>
          <small class="scene-project__xiaonian-next">{{ commandHeroProjection.nextAction }}</small>
        </div>
        <div class="scene-project__command-track" aria-label="当前轨道">
          <span>正在编辑</span>
          <strong :aria-label="selectedTrackHeadline">{{ selectedTrackDisplayHeadline }}</strong>
          <small>{{ selectedTrackMeta }}</small>
        </div>
        <dl class="scene-project__command-stats" aria-label="当前波形、设备、轨道和倒计时">
          <div><dt>波形</dt><dd>{{ currentMaterialLabel }}</dd></div>
          <div><dt>设备</dt><dd>{{ activeSlotCount }} 实例</dd></div>
          <div><dt>轨道</dt><dd>{{ activeEditableTrackCount }} 启用</dd></div>
          <div><dt>倒计时</dt><dd>{{ totalCountdownLabel() }}</dd></div>
          <div :data-tone="blockedTrackCount > 0 ? 'warn' : 'safe'"><dt>{{ blockedTrackCount > 0 ? '阻断' : '检查' }}</dt><dd>{{ blockedTrackCount > 0 ? `${blockedTrackCount} 处` : '可预演' }}</dd></div>
        </dl>
        <div class="scene-project__command-actions">
          <button type="button" class="native-button native-button--primary scene-project__state-button" :data-state="previewActionState" :aria-busy="state.sceneProjectPreviewBusy && previewRun?.status !== 'running' ? 'true' : 'false'" :disabled="previewActionDisabled" @pointerdown="capturePreviewActionIntent" @keydown="capturePreviewKeyboardIntent" @click="handlePreviewAction">
            <Square v-if="previewRun?.status === 'running'" :size="14" />
            <LoaderCircle v-else-if="state.sceneProjectPreviewBusy" :size="14" class="spinning" />
            <Play v-else :size="14" />
            {{ previewRun?.status === 'running' ? '停止检查' : (state.sceneProjectPreviewBusy ? '检查中' : '检查编排') }}
          </button>
          <span class="scene-project__command-secondary-row">
            <button type="button" class="scene-project__command-secondary scene-project__command-chat" @click="askXiaonianAboutWorkspace"><MessageCircleMore :size="13" />问小念</button>
            <button type="button" class="scene-project__command-secondary" @click="emit('request-materials', source)">补充波形</button>
          </span>
        </div>
      </section>

      <section class="scene-project__board" data-layout="timeline-theater" aria-labelledby="trackBoardTitle">
        <header><GitMerge :size="17" /><div><strong id="trackBoardTitle">设备联动</strong><span>先确定设备，再在同一张时间线里分配波形、循环、起点和倒计时。</span></div></header>
        <div class="scene-project__board-shell" data-layout="canvas-dominant-stage">
          <div class="scene-project__device-stage">
            <section class="scene-project__timeline" data-layout="timeline-theater-canvas" aria-labelledby="timelineTitle">
              <header>
                <Layers3 :size="17" />
                <div><strong id="timelineTitle">时间线</strong><span>{{ mappingLabel }}</span></div>
                <section class="scene-project__timeline-toolbar" aria-label="时间线工具栏" :data-version-open="projectVersionState.panelOpen ? 'true' : 'false'">
                  <span class="scene-project__history-dock" aria-label="工作台撤销与重做">
                    <span class="scene-project__history-live" role="status" aria-live="polite" :aria-label="workspaceHistory.ariaMessage">
                      <Clock3 :size="11" aria-hidden="true" />
                      <em>{{ workspaceHistoryDisplayText }}</em>
                    </span>
                    <span class="scene-project__history-buttons">
                      <button type="button" class="scene-project__timeline-tool" :disabled="!canUndoWorkspace" :aria-label="canUndoWorkspace ? `撤销 ${workspaceHistory.undoStack[workspaceHistory.undoStack.length - 1]?.label}` : '没有可撤销操作'" title="撤销上一项工作台修改" @click="undoWorkspaceAction"><Undo2 :size="12" aria-hidden="true" /><span>撤销</span></button>
                      <button type="button" class="scene-project__timeline-tool" :disabled="!canRedoWorkspace" :aria-label="canRedoWorkspace ? `重做 ${workspaceHistory.redoStack[workspaceHistory.redoStack.length - 1]?.label}` : '没有可重做操作'" title="重做上一项工作台修改" @click="redoWorkspaceAction"><Redo2 :size="12" aria-hidden="true" /><span>重做</span></button>
                    </span>
                  </span>
                  <button type="button" class="scene-project__timeline-tool scene-project__timeline-tool--version" :aria-expanded="projectVersionState.panelOpen" :aria-label="`${workbenchProjectVersionButtonLabel}，${workbenchProjectVersionStatus}`" title="保存或恢复本机项目版本" @click="projectVersionState.panelOpen = !projectVersionState.panelOpen">
                    <FolderClock :size="12" aria-hidden="true" />
                    <span>{{ workbenchProjectVersionButtonLabel }}</span>
                  </button>
                </section>
                <button v-if="!timelineRows.length" type="button" @click="emit('request-materials', source)">打开波形库</button>
              </header>
              <section v-if="projectVersionState.panelOpen" class="scene-project__version-panel" aria-label="本地项目版本" :data-state="projectVersionState.error ? 'error' : (latestWorkbenchProjectVersion ? 'saved' : 'empty')">
                <header>
                  <span><History :size="13" aria-hidden="true" /><strong>项目版本</strong><small>{{ workbenchProjectVersionStatus }}</small></span>
                  <button type="button" class="scene-project__version-retry" @click="loadWorkbenchProjectVersions">重新读取</button>
                </header>
                <p v-if="projectVersionState.error" class="scene-project__version-message" role="alert">{{ projectVersionState.error }}</p>
                <p v-else class="scene-project__version-message" role="status" aria-live="polite">{{ projectVersionState.message }} · 最多保留 {{ WORKBENCH_PROJECT_VERSION_LIMIT }} 个</p>
                <div class="scene-project__version-save">
                  <label>
                    <span>名称</span>
                    <input v-model="projectVersionState.nameDraft" type="text" maxlength="40" autocomplete="off" aria-label="本地项目版本名称" />
                  </label>
                  <button type="button" class="scene-project__version-save-button" @click="saveWorkbenchProjectVersion"><Save :size="13" aria-hidden="true" />保存本机版本</button>
                </div>
                <p class="scene-project__version-privacy">本机保存；不会保存设备授权、密钥、聊天或物理设备标识。</p>
                <ol v-if="projectVersionState.versions.length" class="scene-project__version-list" aria-label="已保存的本地项目版本">
                  <li v-for="version in projectVersionState.versions" :key="version.id">
                    <span>
                      <strong>{{ version.name }}</strong>
                      <small>{{ formatVersionTimestamp(version.createdAt) }} · {{ version.summaryText }}</small>
                    </span>
                    <button type="button" @click="restoreWorkbenchProjectVersion(version)"><RotateCcw :size="12" aria-hidden="true" />恢复</button>
                  </li>
                </ol>
                <p v-else class="scene-project__version-empty">还没有本地版本。保存后可在本机恢复。</p>
              </section>
              <section class="scene-project__material-shelf" :data-expanded="materialWorkbench.expanded ? 'true' : 'false'" :data-has-selection="selectedBatchMaterialCount ? 'true' : 'false'" aria-label="统一波形池">
                <header>
                  <div class="scene-project__material-title" :title="materialShelfHint" :aria-label="`波形池，${materialShelfHint}`"><PackageOpen :size="16" /><strong>波形池</strong><small>{{ materialShelfHint }}</small></div>
                  <div class="scene-project__material-header-tools">
                    <em class="scene-project__material-status">{{ materialShelfStatus }}</em>
                    <button v-if="hiddenMaterialCount > 0" type="button" class="scene-project__material-restore-all" @click="restoreHiddenMaterials">恢复隐藏</button>
                    <button type="button" class="scene-project__material-expand" :data-active="materialWorkbench.expanded" :aria-expanded="materialWorkbench.expanded" aria-label="展开或收起波形池管理" @click="toggleMaterialPoolExpanded">
                      {{ materialWorkbench.expanded ? '收起' : (remainingMaterialCardCount ? `更多 ${remainingMaterialCardCount}` : '管理') }}
                    </button>
                    <div v-if="selectedBatchMaterialCount" class="scene-project__material-batch-actions" aria-label="已选波形快捷操作">
                      <span><strong>选 {{ selectedBatchMaterialCount }}</strong><small>{{ materialBatchAssignmentHint }}</small></span>
                      <button type="button" :disabled="selectedBatchMaterialCount === 0" @click="previewSelectedMaterials">预览</button>
                      <button type="button" :disabled="selectedBatchMaterialCount === 0" @click="hideSelectedShelfMaterials">移出</button>
                      <button type="button" :disabled="selectedBatchMaterialCount === 0" @click="clearMaterialBatchSelection">清空</button>
                    </div>
                    <nav v-else class="scene-project__source-adapters" data-layout="compact-intake-chips" aria-label="补充波形来源">
                      <button v-for="item in sourceChoices" :key="item.key" type="button" class="scene-project__source-adapter-chip" :data-active="source === item.key" :aria-current="source === item.key ? 'true' : undefined" :aria-label="`${item.label}，${item.detail}，${source === item.key ? '当前来源' : '加入统一时间线'}`" @click="emit('request-materials', item.key)">
                        <span class="scene-project__source-adapter-mark" aria-hidden="true"></span>
                        <strong>{{ item.label }}</strong><small>{{ item.detail }}</small><em>{{ source === item.key ? '当前' : '添加' }}</em>
                      </button>
                    </nav>
                  </div>
                </header>
                <div class="scene-project__material-mini-rail" :data-expanded="materialWorkbench.expanded" role="list" aria-label="当前可用波形小卡片">
                  <article
                    v-for="item in materialDisplayItems"
                    :key="`mini-${item.value}`"
                    class="scene-project__material-mini-item"
                    :data-material-id="item.value"
                    :data-state="materialChipState(item)"
                    :data-batch-selected="materialSelectedForBatch(item) ? 'true' : 'false'"
                    :data-dragging="materialDragging(item) ? 'true' : 'false'"
                    :data-drop-target="materialDropTarget(item) ? 'true' : 'false'"
                    :data-last-moved="materialLastMoved(item) ? 'true' : 'false'"
                    :data-preview-intent="materialPreviewIntent(item) ? (materialWorkbench.previewIntentSource || 'natural') : 'none'"
                    :data-favorite="materialFavorite(item) ? 'true' : 'false'"
                    :data-duplicate="materialDuplicateHint(item) ? 'true' : 'false'"
                    :aria-grabbed="materialDragging(item) ? 'true' : 'false'"
                    role="listitem"
                    @dragenter.prevent="enterMaterialDrop(item)"
                    @dragover.prevent="enterMaterialDrop(item)"
                    @drop.prevent="dropShelfMaterial($event, item)"
                  >
                    <button
                      v-if="canReorderShelfMaterial(item)"
                      type="button"
                      class="scene-project__material-grip scene-project__material-grip--mini"
                      draggable="true"
                      :aria-label="`拖动 ${item.label} 调整波形顺序，Alt 加方向键也可以移动`"
                      aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown"
                      @dragstart="startMaterialDrag($event, item)"
                      @dragend="finishMaterialDrag"
                      @pointerdown="startMaterialPointerReorder($event, item)"
                      @pointermove="moveMaterialPointerReorder"
                      @pointerup="finishMaterialPointerReorder"
                      @pointercancel="cancelMaterialPointerReorder"
                      @keydown="handleMaterialReorderKeydown($event, item)"
                    >
                      <span class="scene-project__material-grip-dots" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>
                    </button>
                    <button
                      v-if="!item.disabled && !item.restoreAll"
                      type="button"
                      class="scene-project__material-favorite"
                      :data-active="materialFavorite(item) ? 'true' : 'false'"
                      :aria-pressed="materialFavorite(item) ? 'true' : 'false'"
                      :aria-label="`${materialFavorite(item) ? '取消收藏' : '收藏'} ${item.label}`"
                      @click.stop="toggleMaterialFavorite(item)"
                    >
                      <Star :size="10" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      class="scene-project__material-mini-card"
                      :draggable="!item.disabled && !item.restoreAll"
                      :data-state="materialChipState(item)"
                      :data-preview="materialPreviewing(item) ? 'true' : 'false'"
                      :data-preview-intent="materialPreviewIntent(item) ? (materialWorkbench.previewIntentSource || 'natural') : 'none'"
                      :data-batch-selected="materialSelectedForBatch(item) ? 'true' : 'false'"
                      :data-duplicate="materialDuplicateHint(item) ? 'true' : 'false'"
                      :aria-pressed="materialWorkbench.expanded ? materialSelectedForBatch(item) : item.selected && !item.disabled"
                      :aria-label="materialChipAriaLabel(item)"
                      :title="item.previewHint"
                      @dragstart="startMaterialTimelineDrag($event, item)"
                      @dragend="finishMaterialTimelineDrag"
                      @pointerenter="startMaterialNaturalPreview(item, 'hover')"
                      @pointerleave="clearMaterialNaturalPreview(item)"
                      @pointerdown="startMaterialNaturalPreview(item, 'press')"
                      @pointerup="clearMaterialNaturalPreview(item)"
                      @pointercancel="clearMaterialNaturalPreview(item)"
                      @focus="startMaterialNaturalPreview(item, 'focus')"
                      @blur="clearMaterialNaturalPreview(item)"
                      @click="activateShelfMaterial(item)"
                      @keydown="handleMaterialCardKeydown($event, item)"
                    >
                      <span class="scene-project__material-mini-wave" aria-hidden="true">
                        <i v-for="(height, index) in item.waveformBars" :key="`${item.value}-mini-bar-${index}`" :style="{ height: `${height}%` }"></i>
                      </span>
                      <span class="scene-project__material-mini-copy">
                        <span><strong :title="item.label">{{ materialMiniTitleLabel(item) }}</strong><em>{{ materialChipActionLabel(item) }}</em></span>
                        <span class="scene-project__material-mini-meta" aria-label="波形小卡参数">
                          <small>{{ materialMiniMetaLabel(item) }}</small>
                          <small v-if="materialDuplicateHint(item)" class="scene-project__material-duplicate-note">{{ materialDuplicateHint(item) }}</small>
                        </span>
                        <span v-if="materialPreviewing(item)" class="scene-project__material-preview-note">预览 · 不输出</span>
                      </span>
                    </button>
                  </article>
                </div>
              </section>
              <section class="scene-project__fleet-strip" data-layout="compact-routing-rail" aria-label="设备增减与真实品类">
                <header>
                  <strong>设备</strong>
                  <small>设备同步轨道</small>
                </header>
                <div class="scene-project__fleet-strip-list">
                  <article v-for="item in fleetCards" :key="`strip-${item.key}`" class="scene-project__fleet-strip-card" :data-active="familyCount(item.key) > 0" :aria-label="`${item.label}，${item.detail}，当前 ${countText(familyCount(item.key))}`">
                    <span class="scene-project__fleet-strip-title">
                      <strong :data-short-label="item.shortLabel || item.label">{{ item.label }}</strong>
                      <small>{{ countText(familyCount(item.key)) }}</small>
                    </span>
                    <div class="scene-project__fleet-strip-profiles">
                      <span v-for="profile in item.profiles" :key="`strip-${profile.profileId}`" class="scene-project__fleet-strip-profile" :data-active="profileCount(item.key, profile.profileId) > 0" :data-blocked="profile.blocked === true">
                        <button type="button" :disabled="profileCount(item.key, profile.profileId) <= fleetLimits[item.key].min" :aria-label="`减少${profileControlLabel(profile)} 数量`" @click="changeProfileCount(item.key, profile.profileId, -1)"><Minus :size="12" /></button>
                        <button type="button" class="scene-project__fleet-strip-main" :disabled="familyCount(item.key) >= fleetLimits[item.key].max || profileCount(item.key, profile.profileId) >= fleetLimits[item.key].perProfileMax" :aria-label="`增加${profileControlLabel(profile)}，当前 ${profileCount(item.key, profile.profileId)} 台，${profile.blocked ? '功能映射待核验' : profile.detail}`" @click="changeProfileCount(item.key, profile.profileId, 1)">
                          <strong>{{ profileShortLabel(profile.profileId) }}</strong>
                          <small>{{ profileCount(item.key, profile.profileId) }}</small>
                        </button>
                        <button type="button" :disabled="familyCount(item.key) >= fleetLimits[item.key].max || profileCount(item.key, profile.profileId) >= fleetLimits[item.key].perProfileMax" :aria-label="`增加${profileControlLabel(profile)} 数量`" @click="changeProfileCount(item.key, profile.profileId, 1)"><Plus :size="12" /></button>
                      </span>
                    </div>
                  </article>
                </div>
              </section>
              <div v-if="timelineRows.length" class="scene-project__ruler" aria-hidden="true">
                <span></span><i v-for="mark in timelineMarks" :key="mark.position" :style="{ '--timeline-position': mark.position }">{{ mark.label }}</i>
              </div>
              <div v-if="timelineRows.length" class="scene-project__lanes" aria-label="设备时间窗与通道选择">
                <article v-for="group in timelineGroups" :key="group.key" class="scene-project__lane-group" :data-active="rowHasSelectedTrack(group) ? 'true' : 'false'">
                  <header class="scene-project__lane-group-head" data-layout="compact-score-head">
                    <span class="scene-project__lane-group-title"><strong>{{ group.label }}</strong><small>{{ group.detail }}</small></span>
                    <span class="scene-project__lane-group-status">
                      <em>设备时间窗</em>
                      <strong>{{ group.windowLabel }}</strong>
                      <small>{{ group.activeCount }} 启用 · {{ group.rows.length }} 轨{{ group.blockedCount > 0 ? ` · ${group.blockedCount} 阻断` : '' }}</small>
                    </span>
                    <span class="scene-project__lane-group-channels" aria-label="设备通道摘要">
                      <button
                        v-for="badge in group.badges"
                        :key="`head-${badge.key}`"
                        type="button"
                        class="scene-project__lane-group-channel"
                        :disabled="!badge.toggleable"
                        :data-kind="badge.kind"
                        :data-enabled="badge.enabled ? 'true' : 'false'"
                        :data-selected="selectedTrack?.cell?.key === badge.cellKey"
                        :aria-pressed="badge.enabled ? 'true' : 'false'"
                        :aria-label="`${group.label} ${badge.label} ${badge.value}，${badge.enabled ? '已启用，点击停用' : '已停用，点击启用'}。${badge.meta}`"
                        @click="toggleGroupBadgeChannel(badge, $event)"
                      >
                        <strong :title="badge.label">{{ badge.shortLabel || badge.label.replace(' 通道', '') }}</strong>
                        <small>{{ badge.value }}</small>
                        <em>{{ badge.enabled ? '启用' : (badge.blocked ? '待证据' : '停用') }}</em>
                      </button>
                    </span>
                  </header>
                  <div class="scene-project__lane-stack scene-project__lane-stack--nle" :aria-label="`${group.label} 轨道时间线`">
                    <article v-for="row in group.rows" :key="row.key" class="scene-project__lane" :data-kind="row.kind" :data-endpoint="row.endpointId || undefined" :data-drop-state="timelineRowDropState(row)" :data-snap-state="timelineSnapGuideForRow(row) ? 'magnetic' : 'none'" :data-track-key="row.cellKey || undefined" :data-selected="selectedTrack?.cell?.key === row.cellKey" :data-clickable="row.cellKey ? 'true' : 'false'" :data-clip-rows="row.clipRows || 1" :data-overlap="row.stack?.hasOverlap ? 'true' : 'false'" :data-overlap-count="row.stack?.overlapCount || 0" :data-stack-depth="row.stack?.depth || 1" :style="{ '--clip-rows': row.clipRows || 1 }" :role="row.cellKey ? 'group' : undefined" :aria-label="row.cellKey ? `${row.label} ${row.trackLabel || row.detail} 轨道，${row.stack?.ariaLabel || '单层时间线'}，点击选择后在右侧检查器编辑` : undefined" :tabindex="row.cellKey ? 0 : undefined" @click="selectTimelineRow(row)" @keydown.enter.prevent="selectTimelineRow(row)" @keydown.space.prevent="selectTimelineRow(row)">
                      <header>
                        <component :is="row.kind === 'electrical' ? Waves : Activity" :size="15" />
                        <span><strong>{{ row.trackLabel || row.detail }}</strong><small>{{ row.trackMeta || row.label }}</small></span>
                        <em class="scene-project__lane-current">{{ timelineRowCurrentValue(row) }}</em>
                        <span class="scene-project__lane-inline-meta" :aria-label="`轨道参数：波形 ${timelineRowMaterial(row)}，起点 ${timelineRowStartValue(row)}，循环 ${timelineRowLoopValue(row)}，倒计时 ${timelineRowCountdownValue(row)}，叠放 ${timelineRowStackValue(row)}`">
                          <small><em>波形</em><strong>{{ timelineRowMaterial(row) }}</strong></small>
                          <small><em>起点</em><strong>{{ timelineRowStartValue(row) }}</strong></small>
                          <small><em>循环</em><strong>{{ timelineRowLoopValue(row) }}</strong></small>
                          <small><em>倒计时</em><strong>{{ timelineRowCountdownValue(row) }}</strong></small>
                          <span
                            class="scene-project__lane-inline-stack"
                            :data-active="row.stack?.hasOverlap ? 'true' : 'false'"
                            role="status"
                            :aria-label="row.stack?.ariaLabel || '单层时间线，无重叠片段'"
                          ><em>叠放</em><strong>{{ timelineRowStackValue(row) }}</strong></span>
                        </span>
                      </header>
                      <div class="scene-project__lane-canvas" @dragenter.prevent="enterTimelineMaterialDrop(row)" @dragover.prevent="enterTimelineMaterialDrop(row)" @dragleave="leaveTimelineMaterialDrop(row)" @drop.prevent.stop="dropMaterialOnTimeline(row, $event)">
                        <span v-if="row.stack?.hasOverlap" class="scene-project__lane-stack-badge" role="status" :aria-label="row.stack.ariaLabel">
                          <strong>{{ row.stack.shortLabel }}</strong>
                          <em>{{ row.stack.policy }}</em>
                        </span>
                        <span v-if="timelineSnapGuideForRow(row)" class="scene-project__snap-guide" role="status" :aria-label="`${timelineSnapGuideForRow(row).label}，${timelineSnapGuideForRow(row).valueLabel}`" :style="{ '--snap-position': `${timelineSnapGuideForRow(row).position * 100}%` }">
                          <strong>{{ timelineSnapGuideForRow(row).label }}</strong>
                          <em>{{ timelineSnapGuideForRow(row).valueLabel }}</em>
                        </span>
                        <svg v-if="row.kind === 'electrical'" class="scene-project__lane-waveform" viewBox="0 0 1000 80" preserveAspectRatio="none" role="img" :aria-label="`${row.label} 多片段强弱曲线，按当前时间线片段叠加显示`">
                          <line v-for="y in [15, 42, 69]" :key="y" x1="0" :y1="y" x2="1000" :y2="y" />
                          <polyline class="scene-project__lane-waveform-line" :data-rendered-clips="row.clips.length" :points="row.points" />
                        </svg>
                        <span v-else-if="row.kind === 'blocked'" class="scene-project__blocked-lane"><em>{{ row.blockedReason }}</em></span>
                        <template v-else>
                          <span v-for="block in row.blocks" :key="block.key" :style="{ left: block.left, width: block.width }"><em>{{ block.label }}</em></span>
                        </template>
                        <button v-for="clip in row.clips" :key="clip.key" type="button" class="scene-project__lane-clip" :data-clip-index="clip.index" :data-layout-row="clip.layoutRow" :data-layout-rows="clip.layoutRows" :data-overlap-count="clip.overlapCount || 0" :data-stack-depth="clip.stackDepth || 1" :data-start-ms="clip.startMs" :data-active-ms="clip.activeMs" :data-selected="clip.selected ? 'true' : 'false'" :style="clip.style" :aria-label="clip.ariaLabel" @pointerdown.stop="beginTimelineClipInteraction(row, 'move', $event, clip.index)" @click.stop="selectTimelineRow(row, clip.index)">
                          <span class="scene-project__clip-handle" data-edge="start" aria-hidden="true" @pointerdown.stop="beginTimelineClipInteraction(row, 'resize-start', $event, clip.index)"></span>
                          <span class="scene-project__clip-content">
                            <svg v-if="clip.hasPreview" class="scene-project__clip-waveform" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
                              <polyline :points="clip.previewPoints" />
                            </svg>
                            <span v-if="clip.rhythmTicks.length" class="scene-project__clip-rhythm" aria-hidden="true">
                              <i v-for="tick in clip.rhythmTicks" :key="tick.key" :data-kind="tick.kind" :style="{ '--rhythm-position': tick.position }"></i>
                            </span>
                            <strong>{{ clip.label }}</strong>
                            <em>{{ clip.visibleRhythmSummary }}</em>
                          </span>
                          <span class="scene-project__clip-handle" data-edge="end" aria-hidden="true" @pointerdown.stop="beginTimelineClipInteraction(row, 'resize-end', $event, clip.index)"></span>
                        </button>
                        <i v-if="previewRun" class="scene-project__playhead" :style="{ left: `${previewProgress * 100}%` }" aria-hidden="true"></i>
                      </div>
                    </article>
                  </div>
                </article>
              </div>
                <div v-else class="scene-project__empty">
                <Waves :size="22" />
                <div><strong>先加入一条波形</strong><span>{{ draftState.error || '从下方打开波形库、导入文件或加入录制。' }}</span></div>
              </div>
              <details class="scene-project__templates scene-project__template-rail" data-layout="compact-template-rail" aria-labelledby="projectTemplateTitle">
                <summary aria-label="展开或收起推荐工程">
                  <span><Layers3 :size="16" /><strong id="projectTemplateTitle">推荐工程</strong><small>透明模板 · 写入时间线</small></span>
                  <span class="scene-project__template-summary-values" aria-label="推荐工程模板摘要">
                    <em>{{ projectTemplates.length }} 个</em>
                    <em>{{ activeTemplateKey ? '已套用' : '可拆' }}</em>
                  </span>
                  <ChevronDown :size="15" />
                </summary>
                <div class="scene-project__template-rail-grid" role="list" aria-label="透明工程模板">
                  <button v-for="template in projectTemplates" :key="template.key" type="button" class="scene-project__template-chip" :data-active="activeTemplateKey === template.key" :aria-pressed="activeTemplateKey === template.key" :aria-label="`${template.label}，${template.detail}，写入 ${template.chips.join('、')}，${template.lesson}，不是黑盒播放`" @click="applyProjectTemplate(template)">
                    <span class="scene-project__template-kicker">{{ template.kicker }}</span>
                    <strong>{{ template.label }}</strong>
                    <small>{{ template.detail }}</small>
                    <span class="scene-project__template-wave" aria-hidden="true">
                      <i v-for="(height, index) in template.waveform" :key="`${template.key}-wave-${index}`" :style="{ height: `${height}%` }"></i>
                    </span>
                    <span class="scene-project__template-chips" aria-label="模板会写入的轨道">
                      <em v-for="chip in template.chips" :key="`${template.key}-${chip}`">{{ chip }}</em>
                    </span>
                    <span class="scene-project__template-lesson">{{ template.lesson }}</span>
                  </button>
                </div>
              </details>
            </section>

              <div v-if="timelineSource === 'ycy'" class="scene-project__recording-target"><Waves :size="18" /><span><strong>YCY 飞机杯三通道录制</strong><small>当前录制会自动占用一个飞机杯设备实例，显示名后续可自定义。</small></span></div>

          </div>

          <aside class="scene-project__sidecar" data-layout="selected-object-dock" aria-label="选中对象、全局默认和编排检查">
            <section v-if="selectedTrack" class="scene-project__track-editor" :data-tone="trackCellTone(selectedTrack.cell)" aria-live="polite">
              <header>
                <span :aria-label="selectedTrack.row.label">{{ selectedTrackCompactRowLabel }}</span>
                <strong>{{ selectedTrack.cell.label }}</strong>
                <small>{{ selectedTrackClipLabel }} · {{ trackCellSummaryLine(selectedTrack.cell) }}</small>
              </header>
              <section
                v-if="selectedObjectLens"
                class="scene-project__selected-object-lens"
                data-layout="selected-object-lens"
                :data-tone="selectedObjectLens.tone"
                :aria-label="selectedObjectLens.ariaLabel"
              >
                <header>
                  <span><em>{{ selectedObjectLens.clipLabel }}</em><strong>{{ selectedObjectLens.deviceShort }} · {{ selectedObjectLens.lane }}</strong></span>
                  <small>{{ selectedObjectLens.state }}</small>
                </header>
                <div class="scene-project__object-wave" role="img" :aria-label="`选中对象波形，${selectedObjectLens.material}`">
                  <svg v-if="selectedObjectLens.hasPreview" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
                    <polyline :points="selectedObjectLens.previewPoints" />
                  </svg>
                  <span v-else>{{ selectedObjectLens.material }}</span>
                </div>
                <dl class="scene-project__object-metrics" aria-label="选中对象具体参数">
                  <div v-for="metric in selectedObjectLens.metrics" :key="metric.key">
                    <dt>{{ metric.label }}</dt>
                    <dd>{{ metric.value }}</dd>
                  </div>
                </dl>
                <p v-if="selectedObjectLens.rhythmSummary" class="scene-project__object-rhythm">{{ selectedObjectLens.material }} · {{ selectedObjectLens.rhythmSummary }}</p>
                <p v-else>{{ selectedObjectLens.material }} · {{ selectedObjectLens.detail }}</p>
              </section>
              <p v-if="selectedTrack.cell.blocked" class="scene-project__track-blocker"><TriangleAlert :size="15" />{{ selectedTrack.cell.detail || '该能力等待官方、第一方或硬件证据。' }}</p>
              <p v-else-if="!selectedTrack.cell.editable" class="scene-project__track-readonly"><Activity :size="15" />{{ selectedTrack.cell.detail || '这是输入或状态轨道，后续用于触发、学习和闭环判断。' }}</p>
              <template v-else>
                <div class="scene-project__track-state-chip">
                  <span><strong>{{ trackCellStateLabel(selectedTrack.cell) }}</strong><small>{{ trackCellStartLine(selectedTrack.cell) }} · {{ trackCellTimingLine(selectedTrack.cell) }}</small></span>
                  <em>开关在设备标题右侧</em>
                </div>
                <div class="scene-project__clip-actions" aria-label="选中片段操作">
                  <span><strong>{{ selectedClipActionSummary }}</strong><small>拖片段定位置；这里只处理选中对象。</small></span>
                  <div role="group" aria-label="选中片段快捷命令">
                    <button type="button" @click="copySelectedTrackClip(selectedTrack.cell)"><Copy :size="13" aria-hidden="true" />复制片段</button>
                    <button type="button" :disabled="!canSplitSelectedTrackClip" @click="splitSelectedTrackClip(selectedTrack.cell)"><Scissors :size="13" aria-hidden="true" />拆分片段</button>
                    <button type="button" class="scene-project__clip-action-danger" :disabled="!canDeleteSelectedTrackClip" @click="deleteSelectedTrackClip(selectedTrack.cell)"><Trash2 :size="13" aria-hidden="true" />删除片段</button>
                  </div>
                </div>
                <div class="scene-project__track-editor-stack">
                  <section v-if="selectedTrackIsCupMotor(selectedTrack.cell)" class="scene-project__track-domain-panel" aria-label="选中杯体电机动作">
                    <header><strong>杯体动作</strong><small>{{ selectedTrackDomainLabel(selectedTrack.cell) }} · 三通道协议，功能名按证据映射。</small></header>
                    <div class="scene-project__segments">
                      <button v-for="preset in cupPresets" :key="preset.key" type="button" :data-active="cupPresetActive(preset)" @click="applyCupPreset(preset)">{{ preset.label }}</button>
                    </div>
                    <section class="scene-project__value-picker scene-project__value-picker--compact">
                      <header>
                        <span><em>{{ selectedCupChannel(selectedTrack.cell) }} 电机</em><strong>{{ selectedCupChannelPercent(selectedTrack.cell) }}%</strong><small>当前值直接调；档位只管理常用值。</small></span>
                        <div class="scene-project__value-stepper">
                          <input class="scene-project__value-range" type="range" min="0" max="100" step="1" :value="selectedCupChannelPercent(selectedTrack.cell)" :aria-label="`拖动调整 YCY 飞机杯 ${selectedCupChannel(selectedTrack.cell)} 电机`" @input="updateCupChannelPercent(selectedCupChannel(selectedTrack.cell), $event.target.value)" />
                          <label><span>%</span><input type="number" inputmode="numeric" min="0" max="100" step="1" :value="selectedCupChannelPercent(selectedTrack.cell)" @input="updateCupChannelPercent(selectedCupChannel(selectedTrack.cell), $event.target.value)" /></label>
                        </div>
                      </header>
                      <details class="scene-project__preset-drawer">
                        <summary><span>常用档</span><em>电机值</em><ChevronDown :size="14" /></summary>
                        <div class="scene-project__preset-tools">
                          <button type="button" @click="addPresetValue('actuatorPercent', selectedCupChannelPercent(selectedTrack.cell))">存当前</button>
                          <button type="button" :disabled="!isPresetVisible('actuatorPercent', selectedCupChannelPercent(selectedTrack.cell))" @click="removePresetValue('actuatorPercent', selectedCupChannelPercent(selectedTrack.cell))">移出</button>
                        </div>
                        <div class="scene-project__preset-cloud">
                          <button v-for="preset in actuatorPercentChoices" :key="preset.value" type="button" :data-active="selectedCupChannelPercent(selectedTrack.cell) === preset.value" @click="updateCupChannelPercent(selectedCupChannel(selectedTrack.cell), preset.value)">{{ preset.label }}</button>
                        </div>
                      </details>
                    </section>
                  </section>
                  <section v-if="selectedTrackIsEnemaPump(selectedTrack.cell)" class="scene-project__track-domain-panel" aria-label="选中灌肠机泵体动作">
                    <header><strong>灌肠动作</strong><small>V1 只显示已证明泵体/方向/时长，不露出未证实流速水温。</small></header>
                    <div class="scene-project__segments">
                      <button type="button" :data-active="enemaActionActive('infuse')" @click="setEnemaAction('infuse')">注入</button>
                      <button type="button" :data-active="enemaActionActive('drain')" @click="setEnemaAction('drain')">排出</button>
                    </div>
                    <details class="scene-project__device-tuning">
                      <summary><span>泵体校准</span><ChevronDown :size="14" /></summary>
                      <div class="scene-project__linked-fields">
                        <label><span>泵体</span><select :value="linked.enema.pump" @change="updateEnemaCalibration('pump', $event.target.value)"><option value="peristaltic">蠕动泵</option><option value="extraction">抽水泵</option></select></label>
                        <label><span>方向</span><select :value="linked.enema.state" @change="updateEnemaCalibration('state', $event.target.value)"><option value="forward">正向</option><option v-if="linked.enema.pump === 'peristaltic'" value="reverse">反向</option><option value="stop">停止</option></select></label>
                      </div>
                    </details>
                  </section>
                  <section v-if="selectedTrackIsCunzhiMotion(selectedTrack.cell)" class="scene-project__track-domain-panel" aria-label="选中 CUNZHI01 震动动作">
                    <header><strong>CUNZHI01 震动</strong><small>M 震动独立于 E 电输出、压力输入和踮脚输入。</small></header>
                    <section class="scene-project__value-picker scene-project__value-picker--compact">
                      <header>
                        <span><em>震动强弱</em><strong>{{ linked.cunzhiMotion.valuePercent }}%</strong><small>当前值直接改；档位只管理常用值。</small></span>
                        <div class="scene-project__value-stepper">
                          <input class="scene-project__value-range" type="range" min="0" max="100" step="1" :value="linked.cunzhiMotion.valuePercent" aria-label="拖动调整 CUNZHI01 震动强弱" @input="updateCunzhiMotionPercent($event.target.value)" />
                          <label><span>%</span><input type="number" inputmode="numeric" min="0" max="100" step="1" :value="linked.cunzhiMotion.valuePercent" @input="updateCunzhiMotionPercent($event.target.value)" /></label>
                        </div>
                      </header>
                      <details class="scene-project__preset-drawer">
                        <summary><span>常用档</span><em>震动</em><ChevronDown :size="14" /></summary>
                        <div class="scene-project__preset-tools">
                          <button type="button" @click="addPresetValue('actuatorPercent', linked.cunzhiMotion.valuePercent)">存当前</button>
                          <button type="button" :disabled="!isPresetVisible('actuatorPercent', linked.cunzhiMotion.valuePercent)" @click="removePresetValue('actuatorPercent', linked.cunzhiMotion.valuePercent)">移出</button>
                        </div>
                        <div class="scene-project__preset-cloud">
                          <button v-for="preset in actuatorPercentChoices" :key="preset.value" type="button" :data-active="linked.cunzhiMotion.valuePercent === preset.value" @click="updateCunzhiMotionPercent(preset.value)">{{ preset.label }}</button>
                        </div>
                      </details>
                    </section>
                  </section>
                  <label v-if="selectedTrack.cell.materialOptions?.length > 1" class="scene-project__clip-source">
                    <span><em>{{ trackCellMaterialHeading(selectedTrack.cell) }}</em><strong>{{ materialLabelForClip(selectedTrack.cell, selectedTrackClip) }}</strong></span>
                    <select :value="trackCellValue(selectedTrack.cell, 'materialId')" :aria-label="`${selectedTrack.row.label} ${selectedTrack.cell.label} 更换当前片段波形`" @change="updateTrackCell(selectedTrack.cell, 'materialId', $event.target.value)">
                      <option v-for="material in selectedTrack.cell.materialOptions" :key="material.value" :value="material.value">{{ material.label }}</option>
                    </select>
                  </label>
                  <p v-else class="scene-project__single-material"><strong>{{ trackCellMaterialHeading(selectedTrack.cell) }}</strong><span>{{ materialLabelForCell(selectedTrack.cell) }}</span></p>
                  <section class="scene-project__value-picker">
                    <header>
                      <span><em>片段</em><strong>{{ formatControlDuration(trackCellValue(selectedTrack.cell, 'durationMs')) }}</strong><small>外层直接微调；档位只放进展开库。</small></span>
                      <div class="scene-project__value-stepper">
                        <input class="scene-project__value-range" type="range" min="0.5" max="60" step="0.25" :value="secondsInputValue(trackCellValue(selectedTrack.cell, 'durationMs'))" aria-label="拖动调整选中轨道片段时长" @input="updateTrackCellSeconds(selectedTrack.cell, 'durationMs', $event.target.value, MIN_TIMELINE_CLIP_MS, MAX_TIMELINE_LOOP_MS)" />
                        <label><span>秒</span><input type="number" inputmode="decimal" min="0.5" max="60" step="0.25" :value="secondsInputValue(trackCellValue(selectedTrack.cell, 'durationMs'))" @input="updateTrackCellSeconds(selectedTrack.cell, 'durationMs', $event.target.value, MIN_TIMELINE_CLIP_MS, MAX_TIMELINE_LOOP_MS)" /></label>
                      </div>
                    </header>
                    <details class="scene-project__preset-drawer">
                      <summary><span>常用档</span><em>片段</em><ChevronDown :size="14" /></summary>
                      <div class="scene-project__preset-tools">
                        <button type="button" @click="addPresetValue('trackDurationMs', trackCellValue(selectedTrack.cell, 'durationMs'))">存当前</button>
                        <button type="button" :disabled="!isPresetVisible('trackDurationMs', trackCellValue(selectedTrack.cell, 'durationMs'))" @click="removePresetValue('trackDurationMs', trackCellValue(selectedTrack.cell, 'durationMs'))">移出</button>
                      </div>
                      <div class="scene-project__preset-cloud">
                        <button v-for="duration in trackDurationChoices" :key="duration" type="button" :data-active="Number(trackCellValue(selectedTrack.cell, 'durationMs')) === duration" @click="updateTrackCell(selectedTrack.cell, 'durationMs', duration)">{{ formatDuration(duration) }}</button>
                      </div>
                    </details>
                  </section>
                  <section class="scene-project__value-picker">
                    <header>
                      <span><em>循环</em><strong>{{ trackCellValue(selectedTrack.cell, 'loopCount') }} 次</strong><small>直接填次数；展开只管理常用档。</small></span>
                      <div class="scene-project__value-stepper">
                        <input class="scene-project__value-range" type="range" min="1" max="512" step="1" :value="trackCellValue(selectedTrack.cell, 'loopCount')" aria-label="拖动调整选中轨道循环次数" @input="updateTrackCellLoopCount(selectedTrack.cell, $event.target.value)" />
                        <label><span>次</span><input type="number" inputmode="numeric" min="1" max="512" step="1" :value="trackCellValue(selectedTrack.cell, 'loopCount')" @input="updateTrackCellLoopCount(selectedTrack.cell, $event.target.value)" /></label>
                      </div>
                    </header>
                    <details class="scene-project__preset-drawer">
                      <summary><span>常用档</span><em>循环</em><ChevronDown :size="14" /></summary>
                      <div class="scene-project__preset-tools">
                        <button type="button" @click="addPresetValue('trackLoopCount', trackCellValue(selectedTrack.cell, 'loopCount'))">存当前</button>
                        <button type="button" :disabled="!isPresetVisible('trackLoopCount', trackCellValue(selectedTrack.cell, 'loopCount'))" @click="removePresetValue('trackLoopCount', trackCellValue(selectedTrack.cell, 'loopCount'))">移出</button>
                      </div>
                      <div class="scene-project__preset-cloud">
                        <button v-for="count in loopCountChoices" :key="count.value" type="button" :data-active="Number(trackCellValue(selectedTrack.cell, 'loopCount')) === count.value" @click="updateTrackCellLoopCount(selectedTrack.cell, count.value)">{{ count.label }}</button>
                      </div>
                    </details>
                  </section>
                  <section class="scene-project__value-picker">
                    <header>
                      <span><em>起点</em><strong>{{ formatControlDuration(trackCellValue(selectedTrack.cell, 'startMs')) }}</strong><small>拖片段改起点，拉两端改长度。</small></span>
                      <div class="scene-project__value-stepper">
                        <input class="scene-project__value-range" type="range" min="0" :max="trackCellStartRangeSeconds(selectedTrack.cell)" step="0.25" :value="secondsInputValue(trackCellValue(selectedTrack.cell, 'startMs'))" aria-label="拖动调整选中轨道起点" @input="updateTrackCellSeconds(selectedTrack.cell, 'startMs', $event.target.value, 0, 3_600_000)" />
                        <label><span>秒</span><input type="number" inputmode="decimal" min="0" max="3600" step="0.25" :value="secondsInputValue(trackCellValue(selectedTrack.cell, 'startMs'))" @input="updateTrackCellSeconds(selectedTrack.cell, 'startMs', $event.target.value, 0, 3_600_000)" /></label>
                      </div>
                    </header>
                    <details class="scene-project__preset-drawer">
                      <summary><span>起点档</span><em>常用起点</em><ChevronDown :size="14" /></summary>
                      <div class="scene-project__preset-tools">
                        <button type="button" @click="addPresetValue('trackStartMs', trackCellValue(selectedTrack.cell, 'startMs'))">存当前</button>
                        <button type="button" :disabled="!isPresetVisible('trackStartMs', trackCellValue(selectedTrack.cell, 'startMs'))" @click="removePresetValue('trackStartMs', trackCellValue(selectedTrack.cell, 'startMs'))">移出</button>
                      </div>
                      <div class="scene-project__preset-cloud">
                        <button v-for="offset in trackStartChoices" :key="offset" type="button" :data-active="Number(trackCellValue(selectedTrack.cell, 'startMs')) === offset" @click="updateTrackCell(selectedTrack.cell, 'startMs', offset)">{{ formatDuration(offset) }}</button>
                      </div>
                    </details>
                  </section>
                </div>
                <label class="scene-project__editor-countdown">
                  <span><strong>倒计时</strong><small>决定这个轨道是否拉长整场不输出设备检查</small></span>
                  <input type="checkbox" role="switch" :checked="trackCellValue(selectedTrack.cell, 'countdownIncluded')" :aria-label="`${selectedTrack.row.label} ${selectedTrack.cell.label} 是否计入总倒计时`" @change="updateTrackCell(selectedTrack.cell, 'countdownIncluded', $event.target.checked)" />
                  <em>{{ trackCellValue(selectedTrack.cell, 'countdownIncluded') ? '计入' : '独立' }}</em>
                </label>
                <small class="scene-project__track-total">当前轨道共 {{ formatControlDuration(trackCellTotalMs(selectedTrack.cell)) }}</small>
              </template>
            </section>

            <section class="scene-project__default-dock" data-layout="compact-defaults" aria-label="全局默认值">
              <header class="scene-project__default-head">
                <span><strong>全局默认</strong><small>低优先级默认值，选中轨道可覆盖。</small></span>
                <span class="scene-project__default-summary" aria-label="当前全局默认">
                  <em>强 {{ engineering.strengthPercent }}%</em>
                  <em>速 {{ engineering.speedPercent }}%</em>
                  <em>{{ totalCountdownLabel() }}</em>
                </span>
              </header>
              <div class="scene-project__default-chip-strip" aria-label="强弱、速度、循环、片段与倒计时默认值">
                <section class="scene-project__value-picker scene-project__value-picker--feel">
                  <header>
                    <span><em>强弱</em><strong :title="`${strengthLabel(engineering.strengthPercent)} · ${engineering.strengthPercent}%`">{{ engineering.strengthPercent }}%</strong><small>滑动粗调，也能直接输入百分比。</small></span>
                    <div class="scene-project__value-stepper">
                      <input class="scene-project__value-range" type="range" min="10" max="150" step="1" :value="engineering.strengthPercent" aria-label="拖动调整强弱手感" @input="updateEngineeringPercent('strengthPercent', $event.target.value, 10, 150)" />
                      <label><span>%</span><input type="number" inputmode="numeric" min="10" max="150" step="1" :value="engineering.strengthPercent" @input="updateEngineeringPercent('strengthPercent', $event.target.value, 10, 150)" /></label>
                    </div>
                  </header>
                  <details class="scene-project__preset-drawer">
                    <summary><span>常用档</span><em>强弱</em><ChevronDown :size="14" /></summary>
                    <div class="scene-project__preset-tools">
                      <button type="button" @click="addPresetValue('strengthPercent', engineering.strengthPercent)">存当前</button>
                      <button type="button" :disabled="!isPresetVisible('strengthPercent', engineering.strengthPercent)" @click="removePresetValue('strengthPercent', engineering.strengthPercent)">移出</button>
                    </div>
                    <div class="scene-project__preset-cloud">
                      <button v-for="preset in strengthPresetChoices" :key="preset.value" type="button" :data-active="engineering.strengthPercent === preset.value" @click="updateEngineeringPercent('strengthPercent', preset.value, 10, 150)">{{ preset.label }}</button>
                    </div>
                  </details>
                </section>
                <section class="scene-project__value-picker scene-project__value-picker--feel">
                  <header>
                    <span><em>速度</em><strong :title="`${speedLabel(engineering.speedPercent)} · ${engineering.speedPercent}%`">{{ engineering.speedPercent }}%</strong><small>滑动粗调，也能直接输入百分比。</small></span>
                    <div class="scene-project__value-stepper">
                      <input class="scene-project__value-range" type="range" min="25" max="200" step="1" :value="engineering.speedPercent" aria-label="拖动调整节奏速度" @input="updateEngineeringPercent('speedPercent', $event.target.value, 25, 200)" />
                      <label><span>%</span><input type="number" inputmode="numeric" min="25" max="200" step="1" :value="engineering.speedPercent" @input="updateEngineeringPercent('speedPercent', $event.target.value, 25, 200)" /></label>
                    </div>
                  </header>
                  <details class="scene-project__preset-drawer">
                    <summary><span>常用档</span><em>速度</em><ChevronDown :size="14" /></summary>
                    <div class="scene-project__preset-tools">
                      <button type="button" @click="addPresetValue('speedPercent', engineering.speedPercent)">存当前</button>
                      <button type="button" :disabled="!isPresetVisible('speedPercent', engineering.speedPercent)" @click="removePresetValue('speedPercent', engineering.speedPercent)">移出</button>
                    </div>
                    <div class="scene-project__preset-cloud">
                      <button v-for="preset in speedPresetChoices" :key="preset.value" type="button" :data-active="engineering.speedPercent === preset.value" @click="updateEngineeringPercent('speedPercent', preset.value, 25, 200)">{{ preset.label }}</button>
                    </div>
                  </details>
                </section>
                <section v-if="electricalSource" class="scene-project__value-picker">
                  <header>
                    <span><em>循环</em><strong>{{ engineering.loopCount }} 次</strong><small>全局默认；单轨可覆盖。</small></span>
                    <div class="scene-project__value-stepper">
                      <input class="scene-project__value-range" type="range" min="1" max="512" step="1" :value="engineering.loopCount" aria-label="拖动调整全局循环次数" @input="updateEngineeringCount('loopCount', $event.target.value)" />
                      <label><span>次</span><input type="number" inputmode="numeric" min="1" max="512" step="1" :value="engineering.loopCount" @input="updateEngineeringCount('loopCount', $event.target.value)" /></label>
                    </div>
                  </header>
                  <details class="scene-project__preset-drawer">
                    <summary><span>常用档</span><em>循环</em><ChevronDown :size="14" /></summary>
                    <div class="scene-project__preset-tools">
                      <button type="button" @click="addPresetValue('trackLoopCount', engineering.loopCount)">存当前</button>
                      <button type="button" :disabled="!isPresetVisible('trackLoopCount', engineering.loopCount)" @click="removePresetValue('trackLoopCount', engineering.loopCount)">移出</button>
                    </div>
                    <div class="scene-project__preset-cloud">
                      <button v-for="count in loopCountChoices" :key="count.value" type="button" :data-active="engineering.loopCount === count.value" @click="updateEngineeringCount('loopCount', count.value)">{{ count.label }}</button>
                    </div>
                  </details>
                </section>
                <section v-if="electricalSource" class="scene-project__value-picker">
                  <header>
                    <span><em>片段时长</em><strong>{{ formatControlDuration(engineering.loopDurationMs) }}</strong><small>全局默认；单轨可覆盖。</small></span>
                    <div class="scene-project__value-stepper">
                      <input class="scene-project__value-range" type="range" min="0.05" :max="secondsRangeMax(engineering.loopDurationMs, 180_000)" step="0.25" :value="secondsInputValue(engineering.loopDurationMs)" aria-label="拖动调整全局片段时长" @input="updateEngineeringSeconds('loopDurationMs', $event.target.value, 50, 3_600_000)" />
                      <label><span>秒</span><input type="number" inputmode="decimal" min="0.05" max="3600" step="0.25" :value="secondsInputValue(engineering.loopDurationMs)" @input="updateEngineeringSeconds('loopDurationMs', $event.target.value, 50, 3_600_000)" /></label>
                    </div>
                  </header>
                  <details class="scene-project__preset-drawer">
                    <summary><span>常用档</span><em>片段</em><ChevronDown :size="14" /></summary>
                    <div class="scene-project__preset-tools">
                      <button type="button" @click="addPresetValue('globalDurationMs', engineering.loopDurationMs)">存当前</button>
                      <button type="button" :disabled="!isPresetVisible('globalDurationMs', engineering.loopDurationMs)" @click="removePresetValue('globalDurationMs', engineering.loopDurationMs)">移出</button>
                    </div>
                    <div class="scene-project__preset-cloud">
                      <button v-for="duration in globalDurationChoices" :key="duration" type="button" :data-active="engineering.loopDurationMs === duration" @click="updateEngineeringMilliseconds('loopDurationMs', duration, 50, 3_600_000)">{{ formatDuration(duration) }}</button>
                    </div>
                  </details>
                </section>
                <section class="scene-project__value-picker">
                  <header>
                    <span><em>倒计时</em><strong>{{ totalCountdownLabel() }}</strong><small>可自动跟随，也可直接设定。</small></span>
                    <div class="scene-project__value-stepper">
                      <input class="scene-project__value-range" type="range" min="0" :max="secondsRangeMax(engineering.totalDurationMs, 1_800_000)" step="1" :value="secondsInputValue(engineering.totalDurationMs)" aria-label="拖动调整总倒计时" @input="updateEngineeringSeconds('totalDurationMs', $event.target.value, 0, 3_600_000)" />
                      <label><span>秒</span><input type="number" inputmode="decimal" min="0" max="3600" step="1" :value="secondsInputValue(engineering.totalDurationMs)" @input="updateEngineeringSeconds('totalDurationMs', $event.target.value, 0, 3_600_000)" /></label>
                    </div>
                  </header>
                  <details class="scene-project__preset-drawer">
                    <summary><span>常用档</span><em>倒计时</em><ChevronDown :size="14" /></summary>
                    <div class="scene-project__preset-tools">
                      <button type="button" @click="addPresetValue('countdownMs', engineering.totalDurationMs)">存当前</button>
                      <button type="button" :disabled="!isPresetVisible('countdownMs', engineering.totalDurationMs)" @click="removePresetValue('countdownMs', engineering.totalDurationMs)">移出</button>
                    </div>
                    <div class="scene-project__preset-cloud">
                      <button v-for="preset in countdownChoices" :key="preset.value" type="button" :data-active="engineering.totalDurationMs === preset.value" @click="updateEngineeringMilliseconds('totalDurationMs', preset.value, 0, 3_600_000)">{{ preset.label }}</button>
                    </div>
                  </details>
                </section>
              </div>
              <aside class="scene-project__translation-strip scene-project__default-translation" aria-label="设备翻译">
                <span><em>翻译</em><strong>{{ summary.frequencyHz || '—' }} Hz · {{ summary.periodMs ? summary.periodMs.toFixed(1) : '—' }} ms</strong><small>系统把手感换算到目标主机能力</small></span>
                <span><em>循环</em><strong>{{ formatControlDuration(engineering.loopDurationMs) }} × {{ engineering.loopCount }}</strong><small>每台 A/B 或 typed 轨道仍可单独改</small></span>
                <span><em>倒计时</em><strong>{{ totalCountdownLabel() }}</strong><small>可被单个轨道拉长或独立计时</small></span>
              </aside>
            </section>

            <details class="scene-project__sidecar-panel scene-project__review-dock" :open="['running', 'stopped', 'completed'].includes(previewRun?.status) || !!(state.sceneProjectPreviewError || localError || draftState.error || state.waveformProjectError || plan)">
              <summary>
                <span><strong>检查</strong><small>编排、兼容、归零同一处看</small></span>
                <span class="scene-project__sidecar-summary-values scene-project__review-summary-values" aria-label="当前编排与兼容检查摘要">
                  <em>{{ previewStatusLabel(previewRun) }}</em>
                  <em>{{ formatDuration(previewRemainingMs) }}</em>
                  <em>{{ sceneDraft.summary ? `${sceneDraft.summary.slotCount} 设备` : '待设备' }}</em>
                  <em>{{ sceneDraft.summary ? `${sceneDraft.summary.outputCount} 轨` : '待轨道' }}</em>
                  <em v-if="sceneDraft.summary?.candidateSlotCount > 0" data-tone="blocked">待证据 {{ sceneDraft.summary.candidateSlotCount }}</em>
                </span>
                <ChevronDown :size="15" />
              </summary>
              <section class="scene-project__review-body" aria-label="编排检查与类型兼容性">
                <section class="scene-project__preview" :data-status="previewRun?.status || 'idle'" aria-labelledby="scenePreviewTitle">
                  <header>
                    <div><strong id="scenePreviewTitle">编排</strong><span>同步、阻断、最终归零；真实启动仍需主客户端授权回读。</span></div>
                    <button v-if="previewRun?.status === 'running'" type="button" class="native-button native-button--danger scene-project__state-button" data-state="running" :aria-busy="state.sceneProjectPreviewBusy ? 'true' : 'false'" @click="stopVirtualPreview">
                      <Square :size="14" />停止检查
                    </button>
                  </header>
                  <div class="scene-project__preview-meter" role="img" :aria-label="`不输出设备编排检查进度 ${Math.round(previewProgress * 100)}%`">
                    <span :style="{ width: `${previewProgress * 100}%` }"></span>
                  </div>
                  <div class="scene-project__preview-grid">
                    <span><em>状态</em><strong>{{ previewStatusLabel(previewRun) }}</strong></span>
                    <span><em>当前时间</em><strong>{{ formatDuration(previewRun?.logicalNowMs || 0) }}</strong></span>
                    <span><em>剩余时间</em><strong>{{ formatDuration(previewRemainingMs) }}</strong></span>
                    <span><em>最终归零</em><strong>{{ previewRun?.finalZeroAcknowledged ? '已确认' : '待检查' }}</strong></span>
                  </div>
                  <div v-if="previewTargets.length" class="scene-project__preview-targets" aria-label="不输出设备目标状态">
                    <span v-for="target in previewTargets" :key="target.targetKey" :data-zero="target.zero === true">
                      <strong>{{ scenePreviewTargetDisplay(sceneDraft.scene, target).label }}</strong><small>{{ scenePreviewTargetDisplay(sceneDraft.scene, target).value }}</small>
                    </span>
                    <span v-if="previewTargetOverflowCount" class="scene-project__preview-target-overflow" data-zero="false">
                      <strong>还有 {{ previewTargetOverflowCount }} 个目标</strong><small>展开完整检查时继续保留，不再静默隐藏</small>
                    </span>
                  </div>
                  <p v-if="state.sceneProjectPreviewError"><TriangleAlert :size="14" />{{ state.sceneProjectPreviewError }}</p>
                </section>
                <section class="scene-project__compatibility scene-project__sync" aria-label="类型兼容性与设备实例摘要">
                  <header><GitMerge :size="16" /><div><strong>兼容</strong><span>设备实例、轨道、倒计时和末端归零都在当前草稿里检查。</span></div></header>
                <div v-if="sceneDraft.summary" class="scene-project__sync-grid">
                  <span><em>设备实例</em><strong>{{ sceneDraft.summary.slotCount }}</strong></span>
                  <span><em>输出轨道</em><strong>{{ sceneDraft.summary.outputCount }}</strong></span>
                  <span><em>总倒计时</em><strong>{{ formatDuration(sceneDraft.summary.countdownMs) }}</strong></span>
                  <span><em>待证据</em><strong>{{ sceneDraft.summary.candidateSlotCount }}</strong></span>
                </div>
                <div v-if="sceneDraft.summary" class="scene-project__sync-slots" aria-label="同步设备实例摘要">
                  <span v-for="slot in sceneDraft.summary.slotRows.slice(0, 4)" :key="slot.id" :data-blocked="slot.optional">
                    <strong>{{ slot.label }}</strong><small>{{ slot.detail }}</small>
                  </span>
                  <span v-if="sceneDraft.summary.slotRows.length > 4"><strong>更多设备实例</strong><small>共 {{ sceneDraft.summary.slotRows.length }} 个</small></span>
                </div>
                <p v-else><TriangleAlert :size="15" />{{ sceneDraft.error || '等待可检查的设备与轨道' }}</p>
                <footer class="scene-project__actions">
                  <span :data-tone="localError || draftState.error || state.waveformProjectError ? 'blocked' : 'idle'" aria-live="polite">
                    <TriangleAlert v-if="localError || draftState.error || state.waveformProjectError" :size="15" />
                    <Clock3 v-else :size="15" />
                    {{ localError || draftState.error || state.waveformProjectError || '类型检查只提示兼容差异，不会启动实体设备。' }}
                  </span>
                  <button type="button" class="native-button native-button--primary" :disabled="state.waveformProjectBusy || !draftState.project" @click="compilePreview">
                    <LoaderCircle v-if="state.waveformProjectBusy" :size="15" class="spinning" /><ShieldCheck v-else :size="15" />
                    {{ state.waveformProjectBusy ? '检查中' : '检查类型兼容性' }}
                  </button>
                </footer>
                <section v-if="plan" class="scene-project__result" :data-tone="plan.status" aria-live="polite">
                  <header>
                    <component :is="statusIcon(plan.status)" :size="18" />
                    <div><strong>{{ statusLabel(plan.status) }} · {{ plan.targets?.length || 0 }} 类目标</strong><span>{{ formatDuration(plan.clock?.durationMs) }} · 仅生成类型预览 · 不含实体设备标识</span></div>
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
              </section>
            </details>

          </aside>
        </div>
        </section>

    </section>

    <details class="scene-project__advanced">
      <summary><span><SlidersHorizontal :size="16" /><strong>设备翻译与校准</strong><small>同一工作面里的范围、单位和证据；不是另一个专家模式</small></span><ChevronDown :size="16" /></summary>
      <div class="scene-project__metrics" aria-label="工程参数摘要">
        <span><em>脉冲频率</em><strong>{{ summary.frequencyHz || '—' }} Hz</strong></span>
        <span><em>脉冲周期</em><strong>{{ summary.periodMs ? summary.periodMs.toFixed(2) : '—' }} ms</strong></span>
        <span><em>脉冲宽度</em><strong>{{ summary.pulseWidthUs || '—' }} us</strong></span>
        <span><em>片段时长</em><strong>{{ summary.clipDurationMs ? formatDuration(summary.clipDurationMs) : '—' }}</strong></span>
        <span><em>每拍时长</em><strong>{{ formatDuration(summary.beatDurationMs) }}</strong></span>
        <span><em>倒计时</em><strong>{{ totalCountdownLabel() }}</strong></span>
      </div>
      <div class="scene-project__advanced-layout">
        <section>
          <header><SlidersHorizontal :size="15" /><strong>波形与时钟</strong></header>
          <div class="scene-project__fields">
            <label v-if="electricalSource"><span>脉冲频率</span><span class="scene-project__number"><input :value="engineering.frequencyHz" type="number" min="1" max="240" step="1" @input="updateEngineeringNumber('frequencyHz', $event.target.value, 1, 240)" /><em>Hz</em></span></label>
            <label v-if="electricalSource"><span>脉冲宽度</span><span class="scene-project__number"><input :value="engineering.pulseWidthUs" type="number" min="0" max="100" step="1" @input="updateEngineeringNumber('pulseWidthUs', $event.target.value, 0, 100)" /><em>us</em></span></label>
            <label v-if="electricalSource"><span>相位偏移</span><span class="scene-project__number"><input :value="engineering.phaseDegrees" type="number" min="0" max="360" step="1" @input="updateEngineeringNumber('phaseDegrees', $event.target.value, 0, 360)" /><em>deg</em></span></label>
            <label v-if="electricalSource"><span>采样间隔</span><span class="scene-project__number"><input :value="engineering.sampleIntervalMs" type="number" min="1" max="60000" step="1" @input="updateEngineeringNumber('sampleIntervalMs', $event.target.value, 1, 60000)" /><em>ms</em></span></label>
            <label v-if="electricalSource"><span>片段时长</span><span class="scene-project__number"><input :value="engineering.loopDurationMs" type="number" min="50" max="3600000" step="50" @input="updateEngineeringMilliseconds('loopDurationMs', $event.target.value, 50, 3600000)" /><em>ms</em></span></label>
            <label><span>总倒计时</span><span class="scene-project__number"><input :value="engineering.totalDurationMs" type="number" min="0" max="3600000" step="1000" @input="updateEngineeringMilliseconds('totalDurationMs', $event.target.value, 0, 3600000)" /><em>ms</em></span></label>
            <label><span>节拍速度</span><span class="scene-project__number"><input :value="engineering.tempoBpm" type="number" min="20" max="400" step="1" @input="updateEngineeringNumber('tempoBpm', $event.target.value, 20, 400)" /><em>BPM</em></span></label>
            <label><span>每小节拍数</span><span class="scene-project__number"><input :value="engineering.beatsPerBar" type="number" min="1" max="16" step="1" @input="updateEngineeringNumber('beatsPerBar', $event.target.value, 1, 16)" /><em>拍</em></span></label>
            <label><span>拍号单位</span><select :value="engineering.beatUnit" @change="updateEngineeringNumber('beatUnit', $event.target.value, 2, 16)"><option :value="2">二分音符</option><option :value="4">四分音符</option><option :value="8">八分音符</option><option :value="16">十六分音符</option></select></label>
            <label><span>漂移上限</span><span class="scene-project__number"><input :value="engineering.maxDriftMs" type="number" min="10" max="2000" step="10" @input="updateEngineeringNumber('maxDriftMs', $event.target.value, 10, 2000)" /><em>ms</em></span></label>
            <label><span>回读失效</span><span class="scene-project__number"><input :value="engineering.staleReadbackMs" type="number" min="50" max="10000" step="50" @input="updateEngineeringNumber('staleReadbackMs', $event.target.value, 50, 10000)" /><em>ms</em></span></label>
          </div>
          <p class="scene-project__sampling-policy">运行时采样由系统自动处理：活跃时优先最低安全延迟，闲置时自动回退省电；这里不再提供无意义的手动采样模式开关。</p>
        </section>
        <section v-if="electricalSource">
          <header><GitMerge :size="15" /><strong>代际证据</strong></header>
          <div class="scene-project__profile-summary">
            <span v-for="profileId in electricalProfiles" :key="profileId"><strong>{{ profileShortLabel(profileId) }}</strong><small>{{ profileLabels[profileId] || profileId }}</small></span>
            <span v-if="!electricalProfiles.length"><strong>无电刺激主机</strong><small>在设备联动中增加 DG-Lab、YCY EMS 或 CUNZHI01</small></span>
          </div>
          <label v-if="familyCount('cunzhi') > 0" class="scene-project__lossy"><input :checked="targets.allowCunzhiEnvelope" type="checkbox" @change="updateCunzhiEnvelopePreviewAllowed($event.target.checked)" /><span><strong>仅预览 CUNZHI01 强弱轮廓</strong><small>频率、脉宽与相位会丢失，仍不可执行</small></span></label>
        </section>
      </div>
    </details>

  </section>
</template>
