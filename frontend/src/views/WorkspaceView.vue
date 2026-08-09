<script setup>
import { computed, nextTick, ref } from 'vue';
import { AudioLines, FileInput, FileJson, Mic, Square } from '@lucide/vue';
import DglabPulseReplayStudio from '../components/DglabPulseReplayStudio.vue';
import SceneProjectPanel from '../components/SceneProjectPanel.vue';
import WaveformStudio from '../components/WaveformStudio.vue';
import YcyReplayStudio from '../components/YcyReplayStudio.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const props = defineProps({
  source: {
    type: String,
    default: 'library',
    validator: (value) => ['library', 'ycy', 'dglab'].includes(value),
  },
});
const emit = defineEmits(['update:source', 'navigate']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const scenePanel = ref(null);
const sourcePanel = ref(null);

const sources = Object.freeze([
  { key: 'library', label: '波形库', shortLabel: '波形库', detail: '选择、生成和反馈', icon: AudioLines, component: WaveformStudio },
  { key: 'dglab', label: 'Pulse/JSON', shortLabel: '导入文件', detail: 'Pulse 或 JSON 文件', icon: FileInput, component: DglabPulseReplayStudio },
  { key: 'ycy', label: '音频录制', shortLabel: '音频录制', detail: '实时声音和动作记录', icon: Mic, component: YcyReplayStudio },
]);
const currentSource = computed(() => sources.find((item) => item.key === props.source) || sources[0]);
const activity = runtime.waveformActivity;
const device = runtime.selectedDevice;
const contextRows = computed(() => [
  {
    label: '设备',
    value: device.value ? runtime.helpers.deviceName(device.value) : '未选择设备',
    tone: runtime.helpers.deviceOnline(device.value) ? 'ok' : 'warn',
    repair: 'settings',
    section: 'devices',
  },
  {
    label: '控制',
    value: state.settings?.enabled ? '控制已开启' : '控制未开启',
    tone: state.settings?.enabled ? 'ok' : 'warn',
    repair: 'settings',
    section: 'devices',
  },
  {
    label: '安全',
    value: state.settings?.safetyConsentAccepted ? '边界已确认' : '等待安全确认',
    tone: state.settings?.safetyConsentAccepted ? 'ok' : 'warn',
    repair: 'settings',
    section: 'devices',
  },
  {
    label: '模型',
    value: runtime.aiReady.value ? '模型已配置' : '模型待配置',
    tone: runtime.aiReady.value ? 'ok' : 'warn',
    repair: 'settings',
    section: 'ai',
  },
]);
const activityTone = computed(() => activity.value.kind === 'idle' ? 'idle' : activity.value.outputActive ? 'warn' : 'ok');

async function stopCurrent() {
  if (activity.value.kind === 'audio') return runtime.stopYcyAudioFollow();
  if (activity.value.kind === 'scene-preview') return runtime.stopSceneProjectPreview();
  if (activity.value.kind === 'waveform') return runtime.stopWaveform();
  if (activity.value.kind === 'ycy') return runtime.stopYcyReplay();
  if (activity.value.kind === 'dglab') return runtime.stopDglabReplay();
  return false;
}

async function showSourcePanel(sourceKey = props.source) {
  if (sourceKey !== props.source) emit('update:source', sourceKey);
  await nextTick();
  if (sourcePanel.value) {
    sourcePanel.value.open = true;
    const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    sourcePanel.value.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }
}
</script>

<template>
  <section class="native-page waveform-workspace" data-testid="waveform-workspace">
    <header class="native-page__header waveform-workspace__header">
      <div>
        <span>WORKSPACE / WAVEFORM</span>
        <h1>波形工作台</h1>
        <p>从素材到设备联动，只编辑一条时间线。</p>
      </div>
      <button v-if="activity.kind !== 'idle'" type="button" class="native-button native-button--danger" :disabled="state.stopBusy || state.waveformBusy || state.ycyReplayBusy || state.dglabReplayBusy || state.ycyAudioStopping" @click="stopCurrent">
        <Square :size="15" /><span>{{ state.ycyAudioStopping ? '停止中' : '停止当前' }}</span>
      </button>
    </header>

    <section class="waveform-workspace__intake" aria-labelledby="waveformIntakeTitle">
      <header><FileInput :size="17" /><div><strong id="waveformIntakeTitle">素材池</strong><span>{{ currentSource.detail }} · 素材只服务当前时间线</span></div></header>
      <nav class="waveform-workspace__sources" aria-label="向时间线加入素材">
        <button v-for="item in sources" :key="item.key" type="button" :data-active="source === item.key" :aria-pressed="source === item.key" @click="showSourcePanel(item.key)">
          <component :is="item.icon" :size="15" />
          <strong>{{ item.label }}</strong>
        </button>
      </nav>
    </section>

    <div class="waveform-workspace__body">
      <main class="waveform-workspace__editor" :data-source="source">
        <SceneProjectPanel ref="scenePanel" :source="source" @request-materials="showSourcePanel" />
        <details ref="sourcePanel" class="waveform-workspace__source-panel" open>
          <summary><span><component :is="currentSource.icon" :size="16" /><strong>{{ currentSource.shortLabel }}</strong><small>素材入口与兼容工具</small></span><em>展开 / 收起</em></summary>
          <div>
            <KeepAlive>
              <component :is="currentSource.component" embedded intake-only />
            </KeepAlive>
          </div>
        </details>
      </main>

      <aside class="waveform-workspace__rail" aria-label="播放上下文">
        <section class="waveform-workspace__activity" :data-tone="activityTone" aria-live="polite">
          <span>当前会话</span>
          <strong>{{ activity.label }}</strong>
          <em>{{ activity.detail }}</em>
          <button v-if="activity.kind !== 'idle'" type="button" :disabled="state.stopBusy || state.ycyAudioStopping" @click="stopCurrent"><Square :size="14" /><span>停止当前会话</span></button>
        </section>

        <dl class="waveform-workspace__context">
          <div v-for="row in contextRows" :key="row.label" :data-tone="row.tone">
            <dt>{{ row.label }}</dt><dd>{{ row.value }}</dd>
            <button v-if="row.tone !== 'ok'" type="button" @click="emit('navigate', row.repair, row.section)">修复</button>
          </div>
        </dl>

        <section class="waveform-workspace__contract">
          <FileJson :size="16" />
          <div><strong>统一工程格式</strong><span>输入格式先归一，再按 DG-Lab、YCY 或 CUNZHI01 目标能力编译。</span></div>
        </section>
      </aside>
    </div>
  </section>
</template>
