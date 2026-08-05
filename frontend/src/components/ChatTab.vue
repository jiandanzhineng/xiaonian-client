<script setup>
import { computed, nextTick, useTemplateRef, watch } from 'vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const messages = runtime.messages;
const draft = computed({
  get: () => state.chatDraft,
  set: (value) => { state.chatDraft = value; },
});
const threadRef = useTemplateRef('threadRef');

const canSend = computed(() => state.backendOnline && runtime.aiReady.value && !state.chatPending && draft.value.trim());

watch(() => [messages.value.length, Boolean(state.chatPending)], async () => {
  await nextTick();
  if (threadRef.value) threadRef.value.scrollTop = threadRef.value.scrollHeight;
});

async function submit() {
  const content = draft.value.trim();
  if (!content) return;
  await runtime.sendChatDraft();
}

</script>

<template>
  <section class="xn-tab xn-tab--chat" aria-label="小念对话">
    <div ref="threadRef" class="xn-thread" role="log" aria-live="polite" aria-relevant="additions">
      <p v-if="!state.chatLoaded" class="xn-thread__empty">正在读取对话</p>
      <p v-else-if="messages.length === 0" class="xn-thread__empty">把当前页面、屏幕或一句话交给小念；她会按同一条设备安全链路行动。</p>
      <div v-for="(message, index) in messages" :key="`${index}-${message.createdAt || ''}`" class="xn-bubble" :class="{ 'xn-bubble--pending': message.pending }" :data-role="message.role">
        <span>{{ message.proactive ? (message.sensor ? '感应回合' : '主动回合') : message.role === 'user' ? '我' : message.role === 'system' ? '状态' : '小念' }}</span>
        <p>{{ message.pending ? '正在发送' : message.content }}</p>
      </div>
      <div v-if="state.autopilot?.running" class="xn-bubble xn-bubble--pending" data-role="assistant"><span>小念</span><p>正在想这一拍</p></div>
    </div>

    <form class="xn-chat-compose" @submit.prevent="submit">
      <textarea v-model="draft" class="xn-input" rows="1" maxlength="4000" placeholder="和小念说一句" :disabled="!state.backendOnline || !runtime.aiReady.value || state.chatPending" @keydown.enter.exact.prevent="submit"></textarea>
      <button type="submit" :disabled="!canSend">发送</button>
    </form>
  </section>
</template>
