<script setup>
import { computed, ref } from 'vue';
import { AudioLines, FileJson, Mic, Square, Zap } from '@lucide/vue';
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

const sources = Object.freeze([
  { key: 'library', label: '波形库', detail: '查找、生成、导入与反馈', icon: AudioLines, component: WaveformStudio },
  { key: 'ycy', label: '音频与录制', detail: 'YCY 采集与事件输入', icon: Mic, component: YcyReplayStudio },
  { key: 'dglab', label: 'Pulse 文件', detail: 'DG-Lab 格式导入适配器', icon: Zap, component: DglabPulseReplayStudio },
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
const targetFlowLabel = computed(() => scenePanel.value?.mappingLabel || '等待可编译输入');
const targetFlowActive = computed(() => Boolean(state.waveformProjectPlan?.targets?.length));

async function stopCurrent() {
  if (activity.value.kind === 'audio') return runtime.stopYcyAudioFollow();
  if (activity.value.kind === 'waveform') return runtime.stopWaveform();
  if (activity.value.kind === 'ycy') return runtime.stopYcyReplay();
  if (activity.value.kind === 'dglab') return runtime.stopDglabReplay();
  return false;
}
</script>

<template>
  <section class="native-page waveform-workspace" data-testid="waveform-workspace">
    <header class="native-page__header waveform-workspace__header">
      <div>
        <span>WORKSPACE / WAVEFORM</span>
        <h1>波形工作台</h1>
        <p>统一内容、工程时间线、设备映射与播放所有权。</p>
      </div>
      <button v-if="activity.kind !== 'idle'" type="button" class="native-button native-button--danger" :disabled="state.stopBusy || state.waveformBusy || state.ycyReplayBusy || state.dglabReplayBusy || state.ycyAudioStopping" @click="stopCurrent">
        <Square :size="15" /><span>{{ state.ycyAudioStopping ? '停止中' : '停止当前' }}</span>
      </button>
    </header>

    <nav class="waveform-workspace__sources" aria-label="波形输入">
      <button v-for="item in sources" :key="item.key" type="button" :data-active="source === item.key" :aria-current="source === item.key ? 'page' : undefined" @click="emit('update:source', item.key)">
        <component :is="item.icon" :size="17" />
        <span><strong>{{ item.label }}</strong><small>{{ item.detail }}</small></span>
      </button>
    </nav>

    <div class="waveform-workspace__flow" aria-label="当前波形流程">
      <span data-active="true"><i>01</i><strong>输入</strong><em>{{ currentSource.label }}</em></span>
      <span :data-active="state.waveformsLoaded || state.ycyReplayImport || state.dglabReplayImport ? 'true' : 'false'"><i>02</i><strong>预览</strong><em>结构与时间线</em></span>
      <span :data-active="targetFlowActive ? 'true' : 'false'"><i>03</i><strong>目标</strong><em :title="targetFlowLabel">{{ targetFlowLabel }}</em></span>
      <span :data-active="activity.kind !== 'idle' ? 'true' : 'false'"><i>04</i><strong>会话</strong><em>{{ activity.label }}</em></span>
    </div>

    <div class="waveform-workspace__body">
      <main class="waveform-workspace__editor" :data-source="source">
        <KeepAlive>
          <component :is="currentSource.component" embedded />
        </KeepAlive>
        <SceneProjectPanel ref="scenePanel" :source="source" />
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
