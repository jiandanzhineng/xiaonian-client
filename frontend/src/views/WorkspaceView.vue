<script setup>
import { computed, nextTick, onActivated, ref, watch } from 'vue';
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
const handledWorkspaceFocusRequestId = ref(0);

const sources = Object.freeze([
  { key: 'library', label: '波形库', shortLabel: '波形库', detail: '选择、生成和反馈', icon: AudioLines, component: WaveformStudio },
  { key: 'dglab', label: '导入文件', shortLabel: '导入文件', detail: '波形文件适配器', icon: FileInput, component: DglabPulseReplayStudio },
  { key: 'ycy', label: '录制动作', shortLabel: '录制动作', detail: '实时声音和动作记录', icon: Mic, component: YcyReplayStudio },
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

async function askXiaonianFromWorkspace(payload) {
  const prompt = typeof payload === 'string' ? payload : payload?.prompt;
  state.chatDraft = String(prompt || '').trim().slice(0, 4000);
  state.chatDraftContext = payload?.context
    ? { ...payload.context, kind: 'workspace', createdAt: Date.now() }
    : null;
  emit('navigate', 'xiaonian');
  await nextTick();
}

async function applyWorkspaceFocusRequest() {
  const request = state.workspaceFocusRequest;
  if (!request?.id || handledWorkspaceFocusRequestId.value === request.id) return;
  if (request.sourceKey && request.sourceKey !== props.source && sources.some((item) => item.key === request.sourceKey)) {
    emit('update:source', request.sourceKey);
    await nextTick();
  }
  await nextTick();
  const handled = await scenePanel.value?.focusWorkspaceObject?.(request);
  if (handled) handledWorkspaceFocusRequestId.value = request.id;
}

watch(() => state.workspaceFocusRequest?.id, () => { void applyWorkspaceFocusRequest(); }, { flush: 'post' });
onActivated(() => { void applyWorkspaceFocusRequest(); });
</script>

<template>
  <section class="native-page waveform-workspace" data-testid="waveform-workspace">
    <div class="waveform-workspace__body">
      <main class="waveform-workspace__editor" :data-source="source">
        <SceneProjectPanel ref="scenePanel" :source="source" @request-materials="showSourcePanel" @ask-xiaonian="askXiaonianFromWorkspace" />
        <details ref="sourcePanel" class="waveform-workspace__source-panel">
          <summary><span><component :is="currentSource.icon" :size="16" /><strong>{{ currentSource.shortLabel }}</strong><small>加入统一时间线</small></span><em>展开 / 收起</em></summary>
          <div>
            <KeepAlive>
              <component :is="currentSource.component" embedded intake-only />
            </KeepAlive>
          </div>
        </details>
      </main>
    </div>
  </section>
</template>
