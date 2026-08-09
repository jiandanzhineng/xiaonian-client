<script setup>
import { computed, nextTick, ref } from 'vue';
import { AudioLines, FileInput, Mic, Square } from '@lucide/vue';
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
        <details ref="sourcePanel" class="waveform-workspace__source-panel">
          <summary><span><component :is="currentSource.icon" :size="16" /><strong>{{ currentSource.shortLabel }}</strong><small>素材入口与兼容工具</small></span><em>展开 / 收起</em></summary>
          <div>
            <KeepAlive>
              <component :is="currentSource.component" embedded intake-only />
            </KeepAlive>
          </div>
        </details>
        <SceneProjectPanel ref="scenePanel" :source="source" @request-materials="showSourcePanel" />
      </main>
    </div>
  </section>
</template>
