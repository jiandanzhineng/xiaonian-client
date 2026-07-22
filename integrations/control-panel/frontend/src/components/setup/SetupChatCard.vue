<template>
  <article id="setup-chat-card" class="console-card console-card--chat">
    <div class="console-card__head">
      <div>
        <div class="console-card__eyebrow">DEVICE COPILOT</div>
        <h2>调试对话</h2>
      </div>
      <el-tag :type="aiConfigReady ? 'success' : 'warning'" effect="plain" round>
        {{ aiConfigReady ? '已就绪' : '请先保存剧情模型' }}
      </el-tag>
    </div>
    <p class="bridge-section__hint">在本页面直接与模型对话，已注入当前设备能力与系统提示，上下文保留 20 轮后自动压缩。</p>

    <div class="chat-thread" ref="threadRef">
      <p v-if="messages.length === 0" class="chat-empty">没有历史消息。试着问一句「当前在线设备有几台？」</p>
      <div
        v-for="(msg, idx) in messages"
        :key="idx"
        class="chat-bubble"
        :data-role="msg.role"
      >
        <span class="chat-bubble__role">{{ msg.role === 'user' ? '你' : '模型' }}</span>
        <span class="chat-bubble__text">{{ msg.content }}</span>
      </div>
      <p v-if="sending" class="chat-bubble chat-bubble--pending" data-role="assistant">
        <span class="chat-bubble__role">模型</span>
        <span class="chat-bubble__text">正在生成…</span>
      </p>
    </div>

    <div class="chat-input-row">
      <el-input
        v-model="draft"
        type="textarea"
        :rows="2"
        :autosize="{ minRows: 2, maxRows: 5 }"
        placeholder="向模型提问，例如：刚才那一发是哪个设备执行的？"
        :disabled="!aiConfigReady || sending"
        @keydown.enter.exact.prevent="send"
      />
      <div class="chat-actions">
        <el-button :disabled="messages.length === 0 || sending" @click="clearHistory">清空</el-button>
        <el-button type="primary" :loading="sending" :disabled="!aiConfigReady || !draft.trim()" @click="send">发送</el-button>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'

const props = defineProps<{
  aiConfigReady: boolean
  sessionId?: string
}>()

const sessionId = computed(() => props.sessionId || 'default')
const draft = ref('')
const sending = ref(false)
const messages = ref<Array<{ role: 'user' | 'assistant'; content: string }>>([])
const threadRef = ref<HTMLElement | null>(null)

function scrollToBottom() {
  nextTick(() => {
    const el = threadRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

async function loadHistory() {
  try {
    const res: any = await fetch(`/api/chat/history?sessionId=${encodeURIComponent(sessionId.value)}`)
    if (!res.ok) return
    const data = await res.json()
    if (Array.isArray(data?.history)) {
      messages.value = data.history
      scrollToBottom()
    }
  } catch (_) { /* best-effort */ }
}

async function send() {
  const text = draft.value.trim()
  if (!text || sending.value) return
  if (!props.aiConfigReady) {
    ElMessage.warning('请先在「剧情模型」中保存 API Key 后再发起对话')
    return
  }
  messages.value.push({ role: 'user', content: text })
  draft.value = ''
  sending.value = true
  scrollToBottom()
  try {
    const res = await fetch('/api/chat/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, sessionId: sessionId.value }),
    })
    const data: any = await res.json()
    if (!res.ok) {
      throw new Error(data?.error?.message || data?.message || `HTTP ${res.status}`)
    }
    messages.value.push({ role: 'assistant', content: data.reply || '(无回复)' })
  } catch (e: any) {
    messages.value.push({ role: 'assistant', content: `请求失败：${e?.message || e}` })
  } finally {
    sending.value = false
    scrollToBottom()
  }
}

async function clearHistory() {
  try {
    await fetch(`/api/chat/history?sessionId=${encodeURIComponent(sessionId.value)}`, { method: 'DELETE' })
  } catch (_) { /* best-effort */ }
  messages.value = []
}

watch(() => props.aiConfigReady, (ready) => {
  if (ready && messages.value.length === 0) loadHistory()
})

onMounted(() => {
  if (props.aiConfigReady) loadHistory()
})
</script>

<style scoped>
.console-card--chat .chat-thread {
  margin-top: var(--s-3, 16px);
  max-height: 320px;
  overflow-y: auto;
  border: 1px solid rgba(255, 255, 255, .12);
  background: rgba(8, 24, 30, .32);
  border-radius: 10px;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.setup-page[data-external-theme='light'] .console-card--chat .chat-thread {
  background: rgba(255, 255, 255, .42);
  border-color: rgba(118, 138, 148, .22);
}
.chat-empty {
  color: var(--muted, #a7c2bd);
  font-size: var(--t-eyebrow, 11px);
  margin: 0;
  text-align: center;
}
.chat-bubble {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 12px;
  border-radius: 10px;
  max-width: 80%;
}
.chat-bubble[data-role='user'] {
  align-self: flex-end;
  background: linear-gradient(135deg, rgba(14, 191, 166, .28), rgba(22, 99, 157, .22));
  color: #f4fffd;
}
.setup-page[data-external-theme='light'] .chat-bubble[data-role='user'] {
  background: linear-gradient(135deg, rgba(8, 123, 117, .22), rgba(34, 96, 164, .18));
  color: #17313b;
}
.chat-bubble[data-role='assistant'],
.chat-bubble--pending {
  align-self: flex-start;
  background: rgba(255, 255, 255, .08);
  color: var(--ink, #effaf8);
}
.setup-page[data-external-theme='light'] .chat-bubble[data-role='assistant'],
.setup-page[data-external-theme='light'] .chat-bubble--pending {
  background: rgba(255, 255, 255, .55);
  color: #17313b;
}
.chat-bubble__role {
  font-size: 10px;
  letter-spacing: .12em;
  text-transform: uppercase;
  opacity: .7;
}
.chat-bubble__text {
  white-space: pre-wrap;
  line-height: 1.5;
  word-break: break-word;
}
.chat-input-row {
  margin-top: var(--s-3, 16px);
  display: flex;
  flex-direction: column;
  gap: var(--s-2, 8px);
}
.chat-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--s-2, 8px);
}
</style>
