<script setup>
import { computed, ref, watch } from 'vue';
import { MicOff, Volume2, VolumeX } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const selectedVoice = ref('');
const voiceSetupOpen = ref(false);
const voiceSaving = ref(false);

watch(() => state.voiceConfig?.voiceName, (value) => { selectedVoice.value = value || ''; }, { immediate: true });

const supportLabel = computed(() => runtime.voiceSupported()
  ? `${state.voices.length || '系统'} 个可用声音`
  : '当前环境不支持浏览器语音');
const cloudConfigured = computed(() => state.voiceConfig?.cloudConfigured === true);
const recordingDisabled = computed(() => !state.recording && (
  !state.backendOnline
  || !cloudConfigured.value
  || !runtime.voiceInputSupported()
  || state.recordingStarting
  || state.recordingFinalizing
  || state.transcribing
  || Boolean(state.chatPending)
));

async function saveVoice() {
  voiceSaving.value = true;
  try {
    await runtime.saveVoiceName(selectedVoice.value);
  } finally {
    voiceSaving.value = false;
  }
}

function toggleTts() {
  runtime.setTtsEnabled(!state.ttsEnabled);
}

function toggleRecording() {
  void runtime.toggleRecording();
}
</script>

<template>
  <section class="xn-tab xn-tab--voice" aria-label="小念语音">
    <div v-if="voiceSetupOpen" class="xn-voice-setup">
      <div class="xn-subview-head">
        <button type="button" @click="voiceSetupOpen = false">返回语音</button>
        <div><span>VOICE SETUP</span><strong>语音与视觉模型</strong></div>
        <em>{{ cloudConfigured ? '已配置' : '待配置' }}</em>
      </div>
      <div class="xn-config-card">
        <div class="xn-config-card__head">
          <strong>语音识别密钥</strong><span>{{ cloudConfigured ? '已配置' : '未配置' }}</span>
        </div>
        <input class="xn-config-input" type="password" autocomplete="off" disabled :placeholder="cloudConfigured ? '由小念进程安全提供' : '尚未配置语音服务'" />
        <div class="xn-config-grid">
          <label>
            <span>识别模型</span>
            <input :value="state.voiceConfig?.sttModel || 'whisper-large-v3-turbo'" disabled />
          </label>
          <label>
            <span>朗读方式</span>
            <select disabled><option>浏览器本地</option></select>
          </label>
          <label class="xn-config-grid__wide">
            <span>声音</span>
            <select v-model="selectedVoice" :disabled="!runtime.voiceSupported()">
              <option value="">系统默认 · {{ supportLabel }}</option>
              <option v-for="voice in state.voices" :key="`${voice.name}-${voice.lang}`" :value="voice.name">{{ voice.name }} · {{ voice.lang }}</option>
            </select>
          </label>
          <label class="xn-config-grid__wide">
            <span>视觉模型</span>
            <input :value="state.voiceConfig?.visionModel || '未配置'" disabled />
          </label>
        </div>
        <button type="button" class="xn-config-save" :disabled="voiceSaving || !runtime.voiceSupported()" @click="saveVoice">
          {{ voiceSaving ? '保存中' : '保存语音层' }}
        </button>
      </div>
    </div>

    <div v-else class="xn-voice-console">
      <div class="xn-voice-row">
        <button type="button" class="xn-voice-row__mic" :data-active="state.recording" :disabled="recordingDisabled" :title="cloudConfigured ? '录音并转成文字' : '语音识别尚未配置'" @click="toggleRecording">
          <MicOff :size="15" />{{ state.recording ? '停止识别' : state.transcribing ? '正在转写' : state.recordingStarting ? '正在授权' : state.recordingFinalizing ? '正在收尾' : '按下说话' }}
        </button>
        <button type="button" :data-active="state.ttsEnabled" @click="toggleTts">
          <Volume2 v-if="state.ttsEnabled" :size="15" /><VolumeX v-else :size="15" />{{ state.ttsEnabled ? '朗读开' : '朗读关' }}
        </button>
      </div>
      <div class="xn-voice-meta">
        <label class="xn-switch"><input v-model="state.voiceAutoSend" type="checkbox" /><span>识别后直接发送</span></label>
        <button type="button" class="xn-subview-entry" @click="voiceSetupOpen = true">
          <span>VOICE SETUP</span><strong>{{ cloudConfigured ? '调整语音' : '配置识别' }}</strong>
        </button>
      </div>
      <p class="xn-voice-note">{{ state.voiceStatus }}</p>
    </div>
  </section>
</template>
