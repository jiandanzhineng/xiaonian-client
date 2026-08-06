<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ExternalLink, Play, Send, Trash2 } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['open-play', 'open-welcome']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const thread = ref(null);
const consentAccepted = ref(false);
const consentChecked = ref(false);
const consentSeconds = ref(5);
const selectedPlayId = ref('pressure-lock');
let consentTimer = null;

const plays = Object.freeze([
  { id: 'pressure-lock', title: '气压锁紧' },
  { id: 'pressure-pulse', title: '气压连击' },
  { id: 'pressure-edge-3stage', title: '气压三阶段' },
]);
const messages = runtime.messages;
const canSend = computed(() => state.backendOnline && runtime.aiReady.value && !state.chatPending && String(state.chatDraft || '').trim());
const selectedDeviceOnline = computed(() => runtime.helpers.deviceOnline(runtime.selectedDevice.value));

watch(() => [messages.value.length, Boolean(state.chatPending)], async () => {
  await nextTick();
  if (thread.value) thread.value.scrollTop = thread.value.scrollHeight;
});

function startConsentGate() {
  consentSeconds.value = 5;
  consentTimer = globalThis.setInterval(() => {
    consentSeconds.value = Math.max(0, consentSeconds.value - 1);
    if (consentSeconds.value === 0) {
      globalThis.clearInterval(consentTimer);
      consentTimer = null;
    }
  }, 1000);
}

function acceptConsent() {
  if (!consentChecked.value || consentSeconds.value > 0) return;
  consentAccepted.value = true;
}

async function submit() {
  if (!canSend.value) return;
  await runtime.sendChatDraft();
}

async function stopFromSlash(command) {
  state.chatDraft = command;
  await runtime.stopGame?.();
  await runtime.emergencyStop();
}

function openTavern() {
  if (typeof globalThis.window?.xiaonianDesktop?.openSillyTavern === 'function') {
    void globalThis.window.xiaonianDesktop.openSillyTavern();
    return;
  }
  runtime.notify('请在 SillyTavern 中打开已安装的小念酒馆插件', 'neutral');
}

onMounted(startConsentGate);
onBeforeUnmount(() => { if (consentTimer) globalThis.clearInterval(consentTimer); });
</script>

<template>
  <section class="console-card console-card--chat" data-testid="device-spirit-chat">
    <header class="console-card__head">
      <div><span>DEVICE COMPANION</span><h2>设备精灵</h2></div>
      <div class="console-card__head-actions"><span class="console-card__state" :data-tone="runtime.aiReady.value ? 'ok' : 'warn'">{{ runtime.aiReady.value ? '在线 · 就绪' : '请先配置模型' }}</span><button type="button" class="tavern-entry-button" @click="openTavern"><small>STORY</small><span>打开酒馆</span><ExternalLink :size="13" /></button></div>
    </header>

    <div class="play-strip" aria-label="本地玩法">
      <span>玩法</span>
      <select v-model="selectedPlayId"><option v-for="play in plays" :key="play.id" :value="play.id">{{ play.title }}</option></select>
      <button type="button" :disabled="!selectedDeviceOnline" @click="emit('open-play', selectedPlayId)"><Play :size="13" />开始玩法</button>
      <div class="play-strip__sensor-tools"><span>感应</span><button type="button" disabled title="传感器模拟由主客户端提供">握紧</button><button type="button" disabled title="传感器模拟由主客户端提供">放松</button><button type="button" disabled title="传感器模拟由主客户端提供">归零</button><em>{{ selectedDeviceOnline ? '实时感应' : '等待设备' }}</em></div>
    </div>

    <div v-if="!consentAccepted" class="chat-consent-card">
      <span>小念已待命</span>
      <strong>使用对话前，请先确认安全和免责声明。</strong>
      <p>小念可能根据剧情、语音、酒馆、屏幕内容或传感器状态建议设备动作；所有输出会经过安全上限和急停，但你仍需要确认设备属于你、场景合法合规、参与者明确同意，并先低强度试运行。</p>
      <div class="chat-consent-card__rules"><span>非医疗或法律建议</span><span>不适请立即暂停</span><span>屏幕观察需主动授权</span><span>密钥不回显</span></div>
      <label><input v-model="consentChecked" type="checkbox" :disabled="consentSeconds > 0" /><span>我已知晓并同意以上规则，再进入小念对话。</span></label>
      <div class="chat-consent-card__actions"><button type="button" :disabled="!consentChecked || consentSeconds > 0" @click="acceptConsent">{{ consentSeconds > 0 ? `请先阅读 ${consentSeconds}s` : '我已知晓，进入对话' }}</button><button type="button" @click="emit('open-welcome')">查看完整引导</button></div>
    </div>

    <template v-else>
      <div ref="thread" class="chat-thread" role="log" aria-live="polite">
        <p v-if="!state.chatLoaded" class="chat-empty">正在读取对话</p>
        <p v-else-if="messages.length === 0" class="chat-empty">把当前剧情、屏幕或一句话交给小念；她会按同一条设备安全链路行动。</p>
        <div v-for="(message, index) in messages" :key="`${index}-${message.createdAt || ''}`" class="chat-bubble" :data-role="message.role"><span>{{ message.proactive ? (message.sensor ? '感应回合' : '主动回合') : message.role === 'user' ? '我' : '精灵' }}</span><p>{{ message.pending ? '正在发送' : message.content }}</p></div>
        <div v-if="state.autopilot?.running" class="chat-bubble chat-bubble--pending" data-role="assistant"><span>精灵</span><p>正在生成</p></div>
      </div>

      <div class="chat-input-hint" aria-label="斜杠指令"><span>斜杠：</span><button type="button" @click="stopFromSlash('/shock-off 我受不了了')">/shock-off 暂停</button><button type="button" @click="stopFromSlash('/stop-all 终止')">/stop-all 终止</button><em>输入框直接敲 /shock-off 也行（小念会立刻收手）。</em></div>
      <form class="chat-input-row" @submit.prevent="submit"><textarea v-model="state.chatDraft" rows="2" maxlength="4000" placeholder="跟小念随便聊——撩她、调侃、聊剧情。她会自己看着办。也可以敲 /shock-off 暂停。" :disabled="!state.backendOnline || !runtime.aiReady.value || state.chatPending" @keydown.enter.exact.prevent="submit"></textarea><div><button type="button" :disabled="messages.length === 0 || state.chatPending" @click="runtime.clearHistory"><Trash2 :size="14" />清空对话</button><button type="submit" class="primary" :disabled="!canSend"><Send :size="14" />发送</button></div></form>
    </template>
  </section>
</template>
