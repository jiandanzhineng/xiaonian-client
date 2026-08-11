<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  AudioLines,
  CircleStop,
  Eye,
  Gamepad2,
  MessageCircleMore,
  Mic,
  Monitor,
  SendHorizontal,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['navigate']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const messages = runtime.messages;
const thread = ref(null);
const composer = ref(null);
const clearArmed = ref(false);
let clearTimer = null;

const role = computed(() => state.roleCardCurrent || {});
const roleName = computed(() => String(role.value.name || '小念').trim() || '小念');
const openingLine = computed(() => String(role.value.openingLine || '今天想一起做什么？'));
const device = runtime.selectedDevice;
const deviceOnline = computed(() => runtime.helpers.deviceOnline(device.value));
const deviceName = computed(() => device.value ? runtime.helpers.deviceName(device.value) : '未授权设备');
const workspaceDraftContext = computed(() => (
  state.chatDraftContext?.kind === 'workspace' ? state.chatDraftContext : null
));
const workspaceRepairIntent = computed(() => workspaceDraftContext.value?.repairIntent || null);
const workspaceAnchor = computed(() => workspaceDraftContext.value?.anchor || null);
const workspaceReturnLabel = computed(() => (workspaceAnchor.value?.kind === 'track' ? '定位轨道' : '回工作区'));
const canSend = computed(() => (
  state.backendOnline
  && runtime.aiReady.value
  && !state.chatPending
  && String(state.chatDraft || '').trim()
));
const voiceBusy = computed(() => (
  state.recordingStarting || state.recordingFinalizing || state.transcribing
));
const canRecord = computed(() => (
  state.recording
  || (
    state.backendOnline
    && state.voiceConfig?.cloudConfigured === true
    && runtime.voiceInputSupported()
    && !voiceBusy.value
    && !state.chatPending
  )
));
const quickPrompts = Object.freeze([
  '陪我聊聊现在的状态',
  '结合当前设备给我一个安全建议',
  '继续刚才的剧情',
]);
const contextModes = Object.freeze([
  { key: 'video', label: '观影', icon: Monitor },
  { key: 'novel', label: '陪读', icon: MessageCircleMore },
  { key: 'game', label: '游戏', icon: Gamepad2 },
  { key: 'web', label: '网页', icon: Sparkles },
]);

watch(() => [messages.value.length, Boolean(state.chatPending)], async () => {
  await nextTick();
  if (thread.value) thread.value.scrollTop = thread.value.scrollHeight;
});

watch(() => state.chatDraft, (draft) => {
  if (!String(draft || '').trim() && state.chatDraftContext?.kind === 'workspace') {
    state.chatDraftContext = null;
  }
});

async function submit() {
  if (!canSend.value) return;
  const sent = await runtime.sendChatDraft();
  if (sent) state.chatDraftContext = null;
}

function usePrompt(prompt) {
  state.chatDraftContext = null;
  state.chatDraft = prompt;
  nextTick(() => composer.value?.focus());
}

function dismissDraftContext() {
  state.chatDraftContext = null;
  nextTick(() => composer.value?.focus());
}

function returnToWorkspace() {
  const context = workspaceDraftContext.value;
  if (context?.anchor) {
    state.workspaceFocusRequest = {
      id: Date.now(),
      sourceKey: context.anchor.sourceKey || context.sourceKey || 'library',
      anchor: context.anchor,
      repairIntent: context.repairIntent || null,
    };
  }
  emit('navigate', 'workspace', '', { source: context?.anchor?.sourceKey || context?.sourceKey || 'library' });
}

async function captureOnce() {
  state.screenConsentMode = 'single';
  await runtime.runSelectedScreenMode();
}

async function toggleScreenWatch() {
  if (state.screenWatchActive) {
    runtime.stopScreenWatch();
    return;
  }
  state.screenConsentMode = 'watch';
  await runtime.runSelectedScreenMode();
}

function toggleTts() {
  runtime.setTtsEnabled(!state.ttsEnabled);
}

function clearConversation() {
  if (!clearArmed.value) {
    clearArmed.value = true;
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => { clearArmed.value = false; }, 4000);
    return;
  }
  clearArmed.value = false;
  clearTimeout(clearTimer);
  void runtime.clearHistory();
}

onMounted(() => { void runtime.loadRoleCardCurrent(); });
onBeforeUnmount(() => clearTimeout(clearTimer));
</script>

<template>
  <section class="native-page companion-view" data-testid="companion-view">
    <div class="companion-workspace">
      <section class="companion-conversation" aria-label="小念对话工作区">
        <header class="companion-conversation__head">
          <div class="companion-avatar" aria-hidden="true"><span>念</span><i :data-online="state.backendOnline && runtime.aiReady.value"></i></div>
          <div class="companion-identity">
            <span>当前角色</span>
            <h1>{{ roleName }}</h1>
            <p>{{ runtime.aiReady.value ? runtime.automationLabel.value : '等待模型配置' }}</p>
          </div>
          <div class="companion-head-actions">
            <button type="button" :title="state.ttsEnabled ? '关闭小念朗读' : '开启小念朗读'" :aria-label="state.ttsEnabled ? '关闭小念朗读' : '开启小念朗读'" :data-active="state.ttsEnabled" @click="toggleTts">
              <Volume2 v-if="state.ttsEnabled" :size="17" /><VolumeX v-else :size="17" />
            </button>
            <button type="button" :title="clearArmed ? '再次点击确认清空' : '清空对话'" :aria-label="clearArmed ? '再次点击确认清空' : '清空对话'" :data-danger="clearArmed" :disabled="messages.length === 0 || state.chatPending" @click="clearConversation"><Trash2 :size="17" /></button>
          </div>
        </header>

        <div ref="thread" class="companion-thread" role="log" aria-live="polite" aria-relevant="additions">
          <div v-if="!state.chatLoaded" class="companion-thread__loading"><i></i><span>正在读取对话</span></div>
          <div v-else-if="messages.length === 0" class="companion-thread__empty">
            <div class="companion-thread__portrait" aria-hidden="true">念</div>
            <span>{{ roleName }}</span>
            <strong>{{ openingLine }}</strong>
            <div class="companion-prompts" aria-label="对话建议">
              <button v-for="prompt in quickPrompts" :key="prompt" type="button" :disabled="!state.backendOnline || !runtime.aiReady.value" @click="usePrompt(prompt)">{{ prompt }}</button>
            </div>
          </div>
          <article v-for="(message, index) in messages" :key="`${index}-${message.createdAt || ''}`" class="companion-message" :data-role="message.role" :data-pending="message.pending">
            <span>{{ message.proactive ? (message.sensor ? '感应回合' : '主动回合') : message.role === 'user' ? '我' : message.role === 'system' ? '状态' : roleName }}</span>
            <p>{{ message.pending ? '正在发送' : message.content }}</p>
          </article>
          <article v-if="state.autopilot?.running" class="companion-message" data-role="assistant" data-pending="true"><span>{{ roleName }}</span><p>正在回应</p></article>
        </div>

        <footer class="companion-compose">
          <div class="companion-compose__context">
            <span :data-tone="runtime.connection.value.tone"><i></i>{{ runtime.connection.value.label }}</span>
            <label v-if="state.screenContext"><input v-model="state.screenContextAttached" type="checkbox" /><span>附带当前画面</span></label>
            <em v-if="state.voiceStatus && (state.recording || voiceBusy)">{{ state.voiceStatus }}</em>
          </div>
          <section v-if="workspaceDraftContext" class="companion-compose__handoff" aria-label="来自工作区的草稿上下文">
            <div>
              <span>来自工作区</span>
              <strong>{{ workspaceDraftContext.track }}</strong>
              <small>{{ workspaceDraftContext.waveform }} · {{ workspaceDraftContext.devices }} 设备 · {{ workspaceDraftContext.enabledTracks }} 轨 · {{ workspaceDraftContext.countdown }}</small>
              <p v-if="workspaceRepairIntent" class="companion-compose__handoff-repair"><b>{{ workspaceRepairIntent.label }}</b><em>{{ workspaceRepairIntent.detail }}</em></p>
            </div>
            <button type="button" :aria-label="workspaceAnchor?.label ? `${workspaceReturnLabel}：${workspaceAnchor.label}` : '回工作区'" @click="returnToWorkspace">{{ workspaceReturnLabel }}</button>
            <button type="button" @click="dismissDraftContext">只保留文字</button>
          </section>
          <form @submit.prevent="submit">
            <button type="button" class="companion-compose__tool" :data-active="state.recording" :disabled="!canRecord" :title="state.recording ? '停止语音识别' : '开始语音识别'" :aria-label="state.recording ? '停止语音识别' : '开始语音识别'" @click="runtime.toggleRecording">
              <CircleStop v-if="state.recording" :size="18" /><Mic v-else :size="18" />
            </button>
            <button type="button" class="companion-compose__tool" :data-active="Boolean(state.screenContext)" :disabled="state.screenBusy || !state.backendOnline || !state.voiceConfig?.cloudConfigured || !runtime.screenSupported()" title="看当前屏幕一帧" aria-label="看当前屏幕一帧" @click="captureOnce"><Eye :size="18" /></button>
            <textarea ref="composer" v-model="state.chatDraft" rows="1" maxlength="4000" placeholder="和小念说点什么" :disabled="!state.backendOnline || !runtime.aiReady.value || state.chatPending" @keydown.enter.exact.prevent="submit"></textarea>
            <button type="submit" class="companion-compose__send" :disabled="!canSend" title="发送" aria-label="发送"><SendHorizontal :size="19" /></button>
          </form>
          <p v-if="!runtime.aiReady.value">模型尚未配置。<button type="button" @click="emit('navigate', 'settings', 'ai')">前往设置</button></p>
          <p v-else-if="!state.backendOnline">小念服务未连接，消息会保留在输入框。</p>
          <p v-else>Enter 发送，Shift + Enter 换行</p>
        </footer>
      </section>

      <aside class="companion-context" aria-label="小念当前上下文">
        <section class="companion-context__role">
          <header><Sparkles :size="16" /><span>人物</span></header>
          <strong>{{ roleName }}</strong>
          <p>{{ role.persona || '住在你身边、尊重边界的陪伴角色。' }}</p>
          <button type="button" @click="emit('navigate', 'settings', 'ai')"><Settings2 :size="15" />打开设置</button>
        </section>

        <section class="companion-context__status">
          <header><ShieldCheck :size="16" /><span>当前状态</span></header>
          <button type="button" @click="emit('navigate', 'settings', 'devices')"><i :data-tone="deviceOnline ? 'ok' : 'idle'"></i><span><strong>{{ deviceName }}</strong><small>{{ deviceOnline ? '设备在线' : '没有在线设备' }}</small></span></button>
          <div><i :data-tone="runtime.watchdog.value.tone"></i><span><strong>{{ runtime.watchdog.value.label }}</strong><small>{{ runtime.watchdog.value.detail }}</small></span></div>
          <div><i :data-tone="state.screenWatchActive ? 'ok' : state.screenContext ? 'info' : 'idle'"></i><span><strong>{{ runtime.screenStateLabel.value }}</strong><small>{{ state.screenWatchActive ? state.screenWatchStatus : '画面只在明确授权后读取' }}</small></span></div>
        </section>

        <section class="companion-context__modes">
          <header><AudioLines :size="16" /><span>一起做</span></header>
          <div>
            <button v-for="mode in contextModes" :key="mode.key" type="button" :disabled="!state.backendOnline || !runtime.aiReady.value || state.chatPending" @click="runtime.launchContextMode(mode.key)"><component :is="mode.icon" :size="16" /><span>{{ mode.label }}</span></button>
          </div>
        </section>

        <section class="companion-context__capture">
          <header><Eye :size="16" /><span>屏幕</span></header>
          <div>
            <button type="button" :disabled="state.screenBusy || state.screenWatchActive || !state.backendOnline || !state.voiceConfig?.cloudConfigured || !runtime.screenSupported()" @click="captureOnce"><Eye :size="15" />看一帧</button>
            <button type="button" :data-active="state.screenWatchActive" :disabled="!state.screenWatchActive && (state.screenBusy || !state.backendOnline || !state.voiceConfig?.cloudConfigured || !runtime.screenSupported())" @click="toggleScreenWatch"><CircleStop v-if="state.screenWatchActive" :size="15" /><Monitor v-else :size="15" />{{ state.screenWatchActive ? '停止观察' : '持续观察' }}</button>
          </div>
        </section>
      </aside>
    </div>
  </section>
</template>
