<script setup>
import { computed } from 'vue';
import { AudioLines, FileJson, Mic, Square, Zap } from '@lucide/vue';
import DglabPulseReplayStudio from '../components/DglabPulseReplayStudio.vue';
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

const sources = Object.freeze([
  { key: 'library', label: '图库与生成', detail: '推荐、导入、生成与反馈', icon: AudioLines, component: WaveformStudio },
  { key: 'ycy', label: 'YCY 音频与录制', detail: '麦克风跟随与事件回放', icon: Mic, component: YcyReplayStudio },
  { key: 'dglab', label: 'DG-Lab Pulse', detail: '帧、频率与强度语义', icon: Zap, component: DglabPulseReplayStudio },
]);
const currentSource = computed(() => sources.find((item) => item.key === props.source) || sources[0]);
const activity = runtime.waveformActivity;
const device = runtime.selectedDevice;
const contextRows = computed(() => [
  {
    label: '设备',
    value: device.value ? runtime.helpers.deviceName(device.value) : '未选择设备',
    tone: runtime.helpers.deviceOnline(device.value) ? 'ok' : 'warn',
    repair: 'devices',
  },
  {
    label: '控制',
    value: state.settings?.enabled ? '控制已开启' : '控制未开启',
    tone: state.settings?.enabled ? 'ok' : 'warn',
    repair: 'devices',
  },
  {
    label: '安全',
    value: state.settings?.safetyConsentAccepted ? '边界已确认' : '等待安全确认',
    tone: state.settings?.safetyConsentAccepted ? 'ok' : 'warn',
    repair: 'devices',
  },
  {
    label: '模型',
    value: runtime.aiReady.value ? '模型已配置' : '模型待配置',
    tone: runtime.aiReady.value ? 'ok' : 'warn',
    repair: 'settings',
  },
]);
const activityTone = computed(() => activity.value.kind === 'idle' ? 'idle' : activity.value.outputActive ? 'warn' : 'ok');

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
        <h1>波形工作区</h1>
        <p>一个时间线、一个目标映射、一个播放所有者。</p>
      </div>
      <button v-if="activity.kind !== 'idle'" type="button" class="native-button native-button--danger" :disabled="state.stopBusy || state.waveformBusy || state.ycyReplayBusy || state.dglabReplayBusy || state.ycyAudioStopping" @click="stopCurrent">
        <Square :size="15" /><span>{{ state.ycyAudioStopping ? '停止中' : '停止当前' }}</span>
      </button>
    </header>

    <nav class="waveform-workspace__sources" aria-label="波形来源">
      <button v-for="item in sources" :key="item.key" type="button" :data-active="source === item.key" :aria-current="source === item.key ? 'page' : undefined" @click="emit('update:source', item.key)">
        <component :is="item.icon" :size="17" />
        <span><strong>{{ item.label }}</strong><small>{{ item.detail }}</small></span>
      </button>
    </nav>

    <div class="waveform-workspace__flow" aria-label="当前波形流程">
      <span data-active="true"><i>01</i><strong>来源</strong><em>{{ currentSource.label }}</em></span>
      <span :data-active="state.waveformsLoaded || state.ycyReplayImport || state.dglabReplayImport ? 'true' : 'false'"><i>02</i><strong>预览</strong><em>结构与时间线</em></span>
      <span :data-active="device ? 'true' : 'false'"><i>03</i><strong>映射</strong><em :title="device ? runtime.helpers.deviceName(device) : undefined">{{ device ? runtime.helpers.compactDeviceName(device) : '等待设备' }}</em></span>
      <span :data-active="activity.kind !== 'idle' ? 'true' : 'false'"><i>04</i><strong>播放</strong><em>{{ activity.label }}</em></span>
    </div>

    <div class="waveform-workspace__body">
      <main class="waveform-workspace__editor" :data-source="source">
        <KeepAlive>
          <component :is="currentSource.component" embedded />
        </KeepAlive>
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
            <button v-if="row.tone !== 'ok'" type="button" @click="emit('navigate', row.repair)">修复</button>
          </div>
        </dl>

        <section class="waveform-workspace__contract">
          <FileJson :size="16" />
          <div><strong>来源适配</strong><span>文件和品牌语义在预览阶段归一；设备写入仍经过同一安全调度。</span></div>
        </section>
      </aside>
    </div>
  </section>
</template>
