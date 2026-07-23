<template>
  <div ref="setupPageRef" class="setup-page" :data-external-theme="effectiveTheme">
    <svg class="liquid-glass-filter" aria-hidden="true" focusable="false">
      <defs>
        <filter id="setup-liquid-glass-edge" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.012" numOctaves="2" seed="19" result="noise" />
          <feGaussianBlur in="noise" stdDeviation="2.4" result="soft-noise" />
          <feDisplacementMap in="SourceGraphic" in2="soft-noise" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>
    </svg>
    <header class="console-header">
      <div>
        <div class="console-header__eyebrow">DEVICE ACCESS</div>
        <h1>设备接入</h1>
      </div>
      <div class="console-header__actions">
        <el-tag :type="overallReadyTone" effect="plain" round>{{ overallReadyText }}</el-tag>
        <el-button :loading="loading" @click="refreshAll">刷新</el-button>
      </div>
    </header>

    <el-alert v-if="pageError" :title="pageError" type="error" :closable="false" show-icon class="page-alert" />
    <el-alert v-if="notice.text" :title="notice.text" :type="notice.type" :closable="false" show-icon class="page-alert" />

    <div ref="heroGlassRootRef" class="hero-glass-stage">
      <div class="liquid-scene liquid-scene--hero" aria-hidden="true"></div>
      <section
        ref="heroRef"
        class="console-hero"
        @pointermove="handleHeroPointerMove"
        @pointerleave="resetHeroPointer"
      >
        <div class="hero-band" aria-hidden="true"></div>
        <div class="hero-specular" aria-hidden="true"></div>
        <div class="hero-rim" aria-hidden="true"></div>
        <div class="hero-host">
          <div class="hero-guide">
            <div class="hero-guide__kicker">SETUP FLOW</div>
            <h2>将设备接入本机<span class="hero-tag">{{ heroTagText }}</span></h2>
            <p>首次接入请使用蓝牙完成配对。配对完成后设备自动切换至局域网，以维持稳定连接；安全设置随配置同步生效，全程受控。</p>
            <div class="hero-actions">
              <el-button type="primary" @click="openProvision">
                {{ recommendedDevice ? '重新配网' : '开始首次接入' }}
              </el-button>
              <el-button :disabled="!recommendedDevice?.connected" :loading="busy === 'test-pulse'" @click="testPulse">发送试运行</el-button>
            </div>
          </div>
          <div class="hero-metrics" aria-label="状态概览">
            <div class="metric-tile" :data-state="metricTone(0)">
              <div class="metric-tile__head">
                <span class="metric-tile__label">在线设备</span>
                <span class="metric-tile__status">{{ metricLabel(0) }}</span>
              </div>
              <strong>{{ onlineCount }} 台</strong>
              <em>{{ metricHint(0) }}</em>
            </div>
            <div class="metric-tile" :data-state="metricTone(1)">
              <div class="metric-tile__head">
                <span class="metric-tile__label">桥接状态</span>
                <span class="metric-tile__status">{{ metricLabel(1) }}</span>
              </div>
              <strong>{{ bridgeStatus.enabled ? '可用' : '待启用' }}</strong>
              <em>{{ metricHint(1) }}</em>
            </div>
            <div class="metric-tile" :data-state="metricTone(2)">
              <div class="metric-tile__head">
                <span class="metric-tile__label">真机验证</span>
                <span class="metric-tile__status">{{ metricLabel(2) }}</span>
              </div>
              <strong>{{ readiness.strictAuditPass ? '通过' : '待验证' }}</strong>
              <em>{{ metricHint(2) }}</em>
            </div>
            <div class="metric-tile" :data-state="metricTone(3)">
              <div class="metric-tile__head">
                <span class="metric-tile__label">剧情模型</span>
                <span class="metric-tile__status">{{ metricLabel(3) }}</span>
              </div>
              <strong>{{ aiConfigReady ? '已配置' : '待配置' }}</strong>
              <em>{{ metricHint(3) }}</em>
            </div>
          </div>
        </div>

        <ol class="hero-stepper" :aria-label="`当前进度 ${currentFlowStep + 1} / ${heroFlowSteps.length}`">
          <li
            v-for="(step, idx) in heroFlowSteps"
            :key="step.title"
            class="hero-stepper__item"
            :data-state="stepState(idx)"
          >
            <span class="hero-stepper__dot" aria-hidden="true">
              <el-icon v-if="stepState(idx) === 'done'" :size="11"><component :is="step.icon" /></el-icon>
            </span>
            <span class="hero-stepper__label">{{ step.title }}</span>
            <span v-if="idx < heroFlowSteps.length - 1" class="hero-stepper__rail" aria-hidden="true" />
          </li>
        </ol>
      </section>
    </div>

    <section v-if="provisionExpanded" id="provision-flow" class="setup-provision">
      <ProvisionWizardView
        embedded
        :theme="effectiveTheme"
        @collapse="closeProvision"
        @provisioned="handleProvisioned"
        @return-to-access="handleProvisioned"
      />
    </section>

    <main class="console-grid console-grid--chat-first">
      <section id="setup-chat-card" class="console-card console-card--chat">
        <div class="console-card__head">
          <div>
            <div class="console-card__eyebrow">DEVICE COMPANION</div>
            <h2>设备精灵</h2>
          </div>
          <div class="head-actions">
            <el-button size="small" plain :loading="busy === 'open-st'" @click="openSillyTavern">
              <el-icon><Link /></el-icon>
              <span>打开酒馆</span>
            </el-button>
            <el-tag :type="aiConfigReady ? 'success' : 'warning'" effect="plain" round>
              {{ aiConfigReady ? '在线 · 就绪' : '请先保存模型' }}
            </el-tag>
          </div>
        </div>
        <p class="chat-context">设备精灵是面向真机的 AI 角色扮演助手，剧情推进中可直接调用 set_output / stop_output 控制真机设备。下方为真机状态条与近期指令轨迹。</p>

        <div class="device-rail" role="status" aria-label="当前真机状态">
          <template v-if="recommendedDevice">
            <div class="device-rail__main">
              <span class="device-rail__title">{{ recommendedDevice.name }}</span>
              <span class="mono device-rail__id">{{ recommendedDevice.id }}</span>
            </div>
            <div class="device-rail__meta">
              <span class="device-mode-chip" :data-state="recommendedDevice.connected ? 'on' : 'off'">
                <span class="device-mode-chip__dot" aria-hidden="true"></span>
                {{ recommendedDevice.connected ? '在线 · 实时' : '离线 · 待机' }}
              </span>
              <span class="device-mode-chip" data-state="info">
                <el-icon :size="12"><Connection /></el-icon>
                {{ recommendedDevice.transport || 'MQTT' }} 通道
              </span>
              <span class="device-mode-chip" data-state="info">
                {{ recommendedDevice.type || '未知型号' }}
              </span>
            </div>
            <div class="device-rail__actions">
              <el-button size="small" type="primary" plain :loading="busy === 'test-pulse'" :disabled="!recommendedDevice.connected" @click="testPulse">试运行</el-button>
              <el-button size="small" type="danger" plain :loading="busy === 'stop'" @click="stopAll">急停</el-button>
            </div>
          </template>
          <div v-else class="device-rail__empty">
            <span>尚无真机接入</span>
            <el-button size="small" type="primary" plain @click="openProvision">开始配对</el-button>
          </div>
        </div>

        <div class="command-timeline" aria-label="近期控制指令">
          <div class="command-timeline__head">
            <span class="command-timeline__label">近期指令</span>
            <span class="command-timeline__count">{{ deviceCommands.length }} 条</span>
            <span class="command-timeline__hint" v-if="deviceCommands.length === 0">对话或试运行触发后，指令会按时间倒序出现于此。</span>
          </div>
          <ul v-if="deviceCommands.length > 0" class="command-timeline__list">
            <li v-for="cmd in deviceCommands" :key="cmd.id" class="command-row" :data-source="cmd.source" :data-status="cmd.status">
              <span class="command-row__time">{{ formatCommandTime(cmd.timestamp) }}</span>
              <span class="command-row__source">{{ commandSourceLabel(cmd.source) }}</span>
              <span class="command-row__action">{{ cmd.action }}</span>
              <span class="command-row__param">{{ commandParamLabel(cmd) }}</span>
              <span class="command-row__status" :data-state="cmd.status === 'failed' ? 'fail' : 'ok'">
                {{ cmd.status === 'failed' ? '失败' : cmd.transport.toUpperCase() }}
              </span>
            </li>
          </ul>
        </div>

        <div class="chat-chips" aria-label="推荐动作">
          <span class="chat-chips__label">动作</span>
          <el-button round size="small" :disabled="!recommendedDevice?.connected || chatSending || busy === 'test-pulse'" :loading="busy === 'test-pulse'" @click="quickChip('帮我发一次试运行')">试运行</el-button>
          <el-button round size="small" type="danger" plain :disabled="!recommendedDevice?.connected || chatSending || busy === 'stop'" :loading="busy === 'stop'" @click="quickChip('立刻停')">立刻停</el-button>
          <el-button round size="small" :disabled="!aiConfigReady" @click="quickChip('在线几台？')">在线设备</el-button>
          <el-button round size="small" :disabled="!aiConfigReady" @click="quickChip('当前设备电量多少？')">设备电量</el-button>
          <el-button round size="small" :disabled="!aiConfigReady" @click="quickChip('说下当前状态')">当前状态</el-button>
        </div>

        <div class="chat-chips chat-chips--games" aria-label="本地玩法">
          <span class="chat-chips__label">玩法</span>
          <el-button round size="small" plain :disabled="!aiConfigReady" @click="quickChip('玩气压寸止')">气压寸止</el-button>
          <el-button round size="small" plain :disabled="!aiConfigReady" @click="quickChip('玩气压寸止3阶段')">寸止 3 阶段</el-button>
          <el-button round size="small" plain :disabled="!aiConfigReady" @click="quickChip('玩提肛训练')">提肛训练</el-button>
          <el-button round size="small" plain :disabled="!aiConfigReady" @click="quickChip('玩喝水解锁')">喝水解锁</el-button>
          <el-button round size="small" plain :disabled="!aiConfigReady" @click="quickChip('玩女仆惩罚')">女仆惩罚</el-button>
          <el-button round size="small" plain :disabled="!aiConfigReady" @click="quickChip('玩俯卧撑')">俯卧撑</el-button>
        </div>

        <div class="chat-thread" ref="chatThreadRef">
          <p v-if="chatMessages.length === 0" class="chat-empty">暂无对话。点击上方操作或玩法，或在输入框内开始。</p>
          <div
            v-for="(msg, idx) in chatMessages"
            :key="idx"
            class="chat-bubble"
            :data-role="msg.role"
          >
            <span class="chat-bubble__role">{{ msg.role === 'user' ? '我' : '精灵' }}</span>
            <span class="chat-bubble__text">{{ msg.content }}</span>
          </div>
          <p v-if="chatSending" class="chat-bubble chat-bubble--pending" data-role="assistant">
            <span class="chat-bubble__role">精灵</span>
            <span class="chat-bubble__text">正在生成</span>
          </p>
        </div>

        <div class="chat-input-row">
          <el-input
            v-model="chatDraft"
            type="textarea"
            :rows="2"
            :autosize="{ minRows: 2, maxRows: 5 }"
            placeholder="输入指令。例如：让精灵把输出拉到 80。"
            :disabled="!aiConfigReady || chatSending"
            @keydown.enter.exact.prevent="chatSend"
          />
          <div class="chat-actions">
            <el-button :disabled="chatMessages.length === 0 || chatSending" @click="chatClear">清空对话</el-button>
            <el-button type="primary" :loading="chatSending" :disabled="!aiConfigReady || !chatDraft.trim()" @click="chatSend">发送</el-button>
          </div>
        </div>
      </section>

      <section id="bridge-config-card" class="console-card console-card--bridge">
        <div class="console-card__head">
          <div>
            <div class="console-card__eyebrow">STORY BRIDGE</div>
            <h2>酒馆桥接</h2>
          </div>
          <el-tag :type="readiness.bridgeConfigured && readiness.bridgeEnabled ? 'success' : 'warning'" effect="plain" round>
            {{ readiness.bridgeConfigured && readiness.bridgeEnabled ? '已对齐' : '待配置' }}
          </el-tag>
        </div>

        <div class="bridge-section">
          <h3 class="bridge-section__title">桥接状态</h3>
          <div class="bridge-facts">
            <div><span>插件</span><strong>{{ bridge?.reachable ? '在线' : '离线' }}</strong></div>
            <div><span>桥接</span><strong>{{ bridgeStatus.enabled ? '已启用' : '尚未启用' }}</strong></div>
            <div><span>控制目标</span><strong class="mono">{{ bridgeSettings.defaultDeviceId || '—' }}</strong></div>
            <div><span>网关</span><strong :class="{ mono: true }">{{ bridgeSettings.gatewayUrl || '—' }}</strong></div>
          </div>
          <p class="bridge-section__hint" v-if="!bridge?.reachable">酒馆未启动。设备精灵与真机控制不受影响，可在「设备精灵」卡中正常对话与试运行。</p>
          <p class="bridge-section__hint" v-else>酒馆桥接插件在线；此面板为参考控制台，主控制流仍在酒馆内进行。</p>
        </div>

        <div class="bridge-divider" aria-hidden="true"></div>

        <div class="bridge-section" id="ai-config-card">
          <h3 class="bridge-section__title">剧情模型（设备精灵）</h3>
          <p class="bridge-section__hint">设备精灵使用您自己的 API Key，与酒馆配置相互独立。</p>
          <div class="model-form">
            <el-select v-model="aiForm.provider" aria-label="模型服务" @change="onAiProviderChange">
              <el-option v-for="item in aiProviderOptions" :key="item.id" :label="item.label" :value="item.id" />
            </el-select>
            <el-input v-model="aiForm.model" :placeholder="selectedAiProvider.defaultModel || '模型名称'" @input="markAiDirty" />
            <div v-if="selectedAiProviderModels.length" class="model-candidates" role="list" aria-label="可选模型">
              <button
                v-for="m in selectedAiProviderModels"
                :key="m"
                type="button"
                class="model-chip"
                :class="{ active: aiForm.model === m }"
                @click="aiForm.model = m; markAiDirty()"
              >{{ m }}</button>
            </div>
            <el-input v-model="aiForm.apiKey" type="password" show-password placeholder="API Key" @input="markAiDirty" />
            <el-input v-if="selectedAiProvider.baseUrlField" v-model="aiForm.baseUrl" placeholder="兼容接口地址" @input="markAiDirty" />
          </div>
          <div class="bridge-section__actions bridge-section__actions--row">
            <span class="bridge-section__hint">{{ aiConfig.apiKeySaved ? 'API Key 已安全保存' : '请填写 API Key 后保存' }}</span>
            <el-button type="primary" :loading="busy === 'save-ai'" @click="saveAiConfig">保存配置</el-button>
          </div>
        </div>

        <div class="bridge-divider" aria-hidden="true"></div>

        <div class="bridge-section" id="safety-config-card">
          <h3 class="bridge-section__title">输出安全（酒馆侧）</h3>
          <p class="bridge-section__hint">酒馆插件通过此组上限对输出做钳制；设备精灵侧的钳制由「剧情模型」保存时同步生效。</p>
          <div class="model-form safety-form">
            <div class="safety-field">
              <span class="safety-field__label">输出上限</span>
              <el-input-number v-model="safetyForm.maxValue" :min="1" :max="255" :step="1" size="small" controls-position="right" />
              <span class="safety-field__unit">0–255</span>
            </div>
            <div class="safety-field">
              <span class="safety-field__label">最短持续</span>
              <el-input-number v-model="safetyForm.minDurationMs" :min="0" :max="30000" :step="100" size="small" controls-position="right" />
              <span class="safety-field__unit">毫秒</span>
            </div>
            <div class="safety-field">
              <span class="safety-field__label">最长持续</span>
              <el-input-number v-model="safetyForm.maxDurationMs" :min="100" :max="30000" :step="100" size="small" controls-position="right" />
              <span class="safety-field__unit">毫秒</span>
            </div>
            <div class="safety-field">
              <span class="safety-field__label">冷却时间</span>
              <el-input-number v-model="safetyForm.cooldownMs" :min="0" :max="60000" :step="100" size="small" controls-position="right" />
              <span class="safety-field__unit">毫秒</span>
            </div>
          </div>
          <div class="bridge-section__actions bridge-section__actions--row">
            <span class="bridge-section__hint">{{ safetyLoaded ? '当前值已与酒馆对齐' : '酒馆未响应，安全上限为只读' }}</span>
            <el-button type="primary" :loading="busy === 'save-safety'" :disabled="!safetyLoaded" @click="saveSafety">保存安全上限</el-button>
          </div>
        </div>
      </section>


    </main>

    <div class="setup-info-grid">
      <SetupInstallCard />
      <SetupFaqCard class="setup-faq" />
    </div>

    <p class="setup-footer-tag">
      <span class="setup-footer-tag__dot" aria-hidden="true"></span>
      v{{ __APP_VERSION__ }} · Liquid Glass calibration
    </p>
  </div>
</template>

<script setup lang="ts">
import { LiquidGlass } from '@ybouane/liquidglass'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Check, Monitor, Connection, Link, Operation, Reading, VideoPlay } from '@element-plus/icons-vue'
import { useRoute, useRouter } from 'vue-router'
import ProvisionWizardView from './ProvisionWizardView.vue'
import SetupInstallCard from '../components/setup/SetupInstallCard.vue'
import SetupFaqCard from '../components/setup/SetupFaqCard.vue'

const router = useRouter()
const route = useRoute()

// 设备精灵 · 剧本对话状态
const CHAT_SESSION_ID = 'setup'
const checkIcon = Check
const chatDraft = ref('')
const chatSending = ref(false)
const chatMessages = ref<Array<{ role: 'user' | 'assistant'; content: string }>>([])
const chatThreadRef = ref<HTMLElement | null>(null)
const deviceCommands = ref<Array<{ id: string; timestamp: string; source: string; deviceId: string; action: string; params: Record<string, any>; transport: string; status: string; note?: string }>>([])

function commandSourceLabel(source: string) {
  if (source === 'ai') return 'AI 角色'
  if (source === 'manual') return '手动'
  if (source === 'system') return '系统'
  if (source === 'bridge') return '酒馆'
  return source || '未知'
}

function commandParamLabel(cmd: any) {
  const params = cmd?.params || {}
  const value = params.value ?? params.capability?.value
  const duration = params.durationMs
  const cap = cmd?.action?.split('.')?.[0] || params.capability || ''
  if (value !== undefined && duration !== undefined) return `${cap} · ${value} / ${duration}ms`
  if (value !== undefined) return `${cap} · ${value}`
  return cap || '—'
}

function formatCommandTime(ts: string) {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ts
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

async function loadDeviceCommands() {
  try {
    const res: any = await fetchJson('/api/device-spirit/commands?limit=20')
    if (Array.isArray(res?.commands)) deviceCommands.value = res.commands
  } catch (_) { /* best-effort */ }
}

const summary = ref<any>(null)
const loading = ref(false)
const busy = ref('')
const pageError = ref('')
const notice = ref<{ text: string; type: 'success' | 'warning' | 'info' | 'error' }>({ text: '', type: 'info' })
const setupPageRef = ref<HTMLElement | null>(null)
const heroGlassRootRef = ref<HTMLElement | null>(null)
const heroRef = ref<HTMLElement | null>(null)
const provisionExpanded = ref(false)
type ThemeMode = 'light' | 'dark'
const systemThemeMedia = window.matchMedia('(prefers-color-scheme: dark)')
const effectiveTheme = ref<ThemeMode>(systemThemeMedia.matches ? 'dark' : 'light')

let timer: number | null = null
let liquidGlassRebuildTimer: number | null = null
let liquidGlassRequest = 0
let heroPointerFrame: number | null = null
let pendingHeroPointer: { x: number; y: number } | null = null
let liquidGlassInstances: Array<{ destroy: () => void }> = []
let themeObserver: MutationObserver | null = null

const EXTERNAL_THEME_ATTRIBUTES = [
  'data-darkreader-scheme',
  'data-theme',
  'data-color-scheme',
  'data-theme-mode',
  'data-color-mode',
]

const AI_PROVIDER_FALLBACKS = [
  { id: 'openai', label: 'OpenAI', defaultModel: 'gpt-4-turbo', models: ['gpt-4-turbo', 'gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'], baseUrlField: '', keyOptional: false },
  { id: 'openrouter', label: 'OpenRouter', defaultModel: 'openrouter/auto', models: ['openrouter/auto', 'anthropic/claude-3.5-sonnet', 'meta-llama/llama-3.1-405b-instruct', 'google/gemini-2.0-flash-exp:free'], baseUrlField: '', keyOptional: false },
  { id: 'deepseek', label: 'DeepSeek', defaultModel: 'deepseek-v4-flash', models: ['deepseek-v4-flash', 'deepseek-chat', 'deepseek-reasoner'], baseUrlField: '', keyOptional: false },
  { id: 'siliconflow', label: 'SiliconFlow', defaultModel: 'deepseek-ai/DeepSeek-V3', models: ['deepseek-ai/DeepSeek-V3', 'deepseek-ai/DeepSeek-V3-Flash', 'deepseek-ai/DeepSeek-R1', 'deepseek-ai/DeepSeek-V2.5', 'Qwen/Qwen2.5-72B-Instruct', 'Qwen/Qwen2.5-32B-Instruct'], baseUrlField: '', keyOptional: false },
  { id: 'aimlapi', label: 'AIMLAPI', defaultModel: 'chatgpt-4o-latest', models: ['chatgpt-4o-latest', 'gpt-4o', 'claude-3-5-sonnet-latest', 'gemini-2.0-flash'], baseUrlField: '', keyOptional: false },
  { id: 'xai', label: 'xAI', defaultModel: 'grok-3-beta', models: ['grok-3-beta', 'grok-2', 'grok-2-mini'], baseUrlField: '', keyOptional: false },
  { id: 'custom', label: '自定义兼容接口', defaultModel: '', models: [], baseUrlField: 'custom_url', keyOptional: true },
]

const readiness = computed(() => summary.value?.readiness || {})
const recommendedDevice = computed(() => summary.value?.recommendedDevice || null)
const devices = computed(() => summary.value?.devices || [])
const onlineCount = computed(() => devices.value.filter((d: any) => d.connected).length)
const bridge = computed(() => summary.value?.bridge || {})
const bridgeSettings = computed(() => bridge.value?.settings?.settings || {})
const bridgeStatus = computed(() => bridge.value?.status || {})
const bridgeDoctor = computed(() => bridge.value?.doctor || {})
const aiConfig = computed(() => summary.value?.aiConfig || {})
const aiProviderOptions = computed(() => {
  const providers = aiConfig.value?.providers
  return Array.isArray(providers) && providers.length ? providers : AI_PROVIDER_FALLBACKS
})
const aiForm = reactive({
  provider: 'openai',
  model: '',
  apiKey: '',
  baseUrl: '',
})
const aiFormDirty = ref(false)
const selectedAiProviderModels = computed(() => (Array.isArray(selectedAiProvider.value?.models) ? selectedAiProvider.value.models : []))
const selectedAiProvider = computed(() =>
  aiProviderOptions.value.find((item: any) => item.id === aiForm.provider) || aiProviderOptions.value[0] || AI_PROVIDER_FALLBACKS[0],
)
const aiConfigReady = computed(() => {
  const provider = String(aiConfig.value?.provider || '')
  const hasModel = String(aiConfig.value?.model || '').trim().length > 0
  const functionCalling = aiConfig.value?.functionCalling === true

  if (provider === 'custom') {
    return hasModel && String(aiConfig.value?.baseUrl || '').trim().length > 0 && functionCalling
  }

  return hasModel && !!aiConfig.value?.apiKeySaved && functionCalling
})
const aiConfigStatusText = computed(() => aiConfigReady.value ? '已保存' : '待填写')
const aiConfigTagType = computed(() => aiConfigReady.value ? 'success' : 'warning')
const overallReadyText = computed(() => readiness.value.installReadyWithoutModel ? '基本就绪' : '还差几步')
const overallReadyTone = computed(() => readiness.value.installReadyWithoutModel ? 'success' : 'warning')
const currentFlowStep = computed(() => {
  if (!readiness.value.deviceReady) return 0
  if (!readiness.value.gatewayReady) return 1
  if (!readiness.value.bridgeConfigured || !readiness.value.bridgeEnabled) return 2
  if (!readiness.value.strictAuditPass) return 3
  if (!aiConfigReady.value) return 4
  return 5
})

const heroFlowSteps = [
  { title: '启动终端', desc: '本服务已就绪',     icon: Monitor },
  { title: '接入真机', desc: '设备在线',         icon: Connection },
  { title: '真机验证', desc: '发送试运行',         icon: Operation },
  { title: '剧情模型', desc: 'API Key & 模型名', icon: Reading },
  { title: '开始剧情', desc: '打开酒馆',         icon: VideoPlay },
]

const heroTagText = computed(() => {
  if (recommendedDevice.value?.connected) return '已连接'
  if (readiness.value.deviceReady) return '待配对'
  return '待接入'
})

function metricTone(idx: number): 'ok' | 'warn' | 'idle' {
  if (idx === 0) return onlineCount.value > 0 ? 'ok' : 'idle'
  if (idx === 1) return bridge.value?.reachable ? (bridgeStatus.value?.enabled ? 'ok' : 'warn') : 'idle'
  if (idx === 2) return readiness.value.strictAuditPass ? 'ok' : 'warn'
  if (idx === 3) return aiConfigReady.value ? 'ok' : 'warn'
  return 'idle'
}

function metricHint(idx: number): string {
  if (idx === 0) return onlineCount.value > 0 ? '设备已上线' : '请先接入设备'
  if (idx === 1) return bridgeStatus.value?.enabled ? '桥接已启用' : '请启用桥接'
  if (idx === 2) return readiness.value.strictAuditPass ? '已通过试运行' : '请完成真机验证'
  if (idx === 3) return aiConfigReady.value ? '模型与密钥已保存' : '请填写您的模型与密钥'
  return ''
}

function metricLabel(idx: number): string {
  const tone = metricTone(idx)
  if (tone === 'ok') return '已就绪'
  if (tone === 'warn') return '待处理'
  return '未启用'
}

function stepState(idx: number): 'done' | 'active' | 'pending' {
  if (currentFlowStep.value < 0) return 'pending'
  if (idx < currentFlowStep.value) return 'done'
  if (idx === currentFlowStep.value) return 'active'
  return 'pending'
}


function setNotice(msg: string, type: 'success' | 'warning' | 'info' | 'error' = 'info') {
  notice.value = { text: msg, type }
}

function getApiError(data: any, status: number) {
  if (typeof data?.error?.message === 'string' && data.error.message.trim()) return data.error.message
  if (typeof data?.message === 'string' && data.message.trim()) return data.message
  if (typeof data?.error === 'string' && data.error.trim()) return data.error
  return `请求失败（HTTP ${status}）`
}

async function fetchJson<T>(url: string, init?: RequestInit) {
  const res = await fetch(url, init)
  const contentType = res.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => '')
  if (!res.ok) throw new Error(getApiError(payload, res.status))
  return payload as T
}

function apiPost(url: string, body: Record<string, any> | null) {
  return fetchJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  })
}

function syncAiFormFromSummary(force = false) {
  if (!force && aiFormDirty.value) return

  const provider = String(aiConfig.value?.provider || 'openai')
  const providerMeta = aiProviderOptions.value.find((item: any) => item.id === provider) || AI_PROVIDER_FALLBACKS[0]

  aiForm.provider = provider
  aiForm.model = String(aiConfig.value?.model || providerMeta?.defaultModel || '')
  aiForm.baseUrl = String(aiConfig.value?.baseUrl || '')
  aiForm.apiKey = ''
  aiFormDirty.value = false
}

function markAiDirty() {
  aiFormDirty.value = true
}

function onAiProviderChange(providerId: string) {
  const providerMeta = aiProviderOptions.value.find((item: any) => item.id === providerId) || AI_PROVIDER_FALLBACKS[0]
  aiForm.provider = providerId
  const candidates = Array.isArray(providerMeta?.models) ? providerMeta.models : []
  const currentModel = String(aiForm.model || '').trim()
  aiForm.model = (candidates.length && currentModel && !candidates.includes(currentModel))
    ? String(providerMeta?.defaultModel || candidates[0] || '')
    : String(providerMeta?.defaultModel || currentModel || '')
  aiForm.baseUrl = providerMeta?.baseUrlField ? aiForm.baseUrl : ''
  markAiDirty()
}

function scrollToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

async function openProvision() {
  provisionExpanded.value = true
  if (route.query.step !== 'provision') {
    await router.replace({ path: '/setup', query: { ...route.query, step: 'provision' } })
  }
  await nextTick()
  document.getElementById('provision-flow')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function closeProvision() {
  provisionExpanded.value = false
  if (route.query.step === 'provision') {
    const { step: _step, ...query } = route.query
    await router.replace({ path: '/setup', query })
  }
}

async function handleProvisioned() {
  await refreshAll(true, true)
  scrollToSection('setup-chat-card')
}

async function refreshAll(silent = false, forceAiSync = false) {
  loading.value = true
  if (!silent) pageError.value = ''
  try {
    summary.value = await fetchJson('/api/onboarding/summary')
    syncAiFormFromSummary(forceAiSync)
    await loadSafety()
    if (!silent) setNotice('状态已更新。', 'success')
  } catch (e: any) {
    pageError.value = e?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

// 设备精灵 · 后端 chat.js 已注入当前真机 + 6 个本地玩法 + CUNZHI01 能力，
// 这里只负责发消息、清空、滚动 + 芯片触发。
async function chatLoadHistory() {
  try {
    const res = await fetch(`/api/chat/history?sessionId=${encodeURIComponent(CHAT_SESSION_ID)}`)
    if (!res.ok) return
    const data = await res.json()
    if (Array.isArray(data?.history)) {
      chatMessages.value = data.history
      chatScrollBottom()
    }
  } catch (_) { /* best-effort */ }
}

function chatScrollBottom() {
  nextTick(() => {
    const el = chatThreadRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

async function chatSend() {
  const text = chatDraft.value.trim()
  if (!text || chatSending.value) return
  if (!aiConfigReady.value) {
    ElMessage.warning('请先在「剧情模型」保存 API Key 后再发起对话')
    return
  }
  chatMessages.value.push({ role: 'user', content: text })
  chatDraft.value = ''
  chatSending.value = true
  chatScrollBottom()
  try {
    const res = await fetch('/api/chat/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: text, sessionId: CHAT_SESSION_ID }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data?.error?.message || data?.message || `HTTP ${res.status}`)
    chatMessages.value.push({ role: 'assistant', content: data.reply || '(无回复)' })
    if (Array.isArray(data?.commands) && data.commands.length > 0) {
      await loadDeviceCommands()
    }
  } catch (e: any) {
    chatMessages.value.push({ role: 'assistant', content: `没成：${e?.message || e}` })
  } finally {
    chatSending.value = false
    chatScrollBottom()
  }
}

async function chatClear() {
  try {
    await fetch(`/api/chat/history?sessionId=${encodeURIComponent(CHAT_SESSION_ID)}`, { method: 'DELETE' })
  } catch (_) { /* best-effort */ }
  chatMessages.value = []
}

// 芯片触发：试运行 / 立刻停直接调底层，其他填入输入框后由模型回答。
function quickChip(prompt: string) {
  if (!aiConfigReady.value) {
    ElMessage.warning('请先在「剧情模型」保存 API Key 后再发起对话')
    return
  }
  if (prompt === '帮我发一次试运行') { void testPulse(); return }
  if (prompt === '立刻停') { void stopAll(); return }
  chatDraft.value = prompt
  void chatSend()
}

function liquidGlassConfig(options: Record<string, number>) {
  // Liquid Glass: a single dominant light from above, a calm centre,
  // and only the slightest refraction. Too much specular / chroma makes the
  // panel read as plastic, not glass — keep the values quiet.
  return JSON.stringify({
    blurAmount: 0.04,
    refraction: 0.62,
    chromAberration: 0.022,
    edgeHighlight: 0.16,
    specular: 0.58,
    fresnel: 0.78,
    distortion: 0.0018,
    cornerRadius: 22,
    zRadius: 22,
    opacity: 0.94,
    saturation: 0.06,
    tintStrength: 0.04,
    brightness: 0.04,
    shadowOpacity: 0.22,
    shadowSpread: 22,
    shadowOffsetY: 10,
    ...options,
  })
}

// CSS-side pointer glow — eased so the highlight glides instead of snapping.
// The WebGL LiquidGlass material already follows the pointer for refraction;
// this only drives the soft `::before` halo on top of the hero, so the two
// systems reinforce each other instead of fighting.
function handleHeroPointerMove(event: PointerEvent) {
  const hero = heroRef.value
  if (!hero) return
  const rect = hero.getBoundingClientRect()
  pendingHeroPointer = {
    x: ((event.clientX - rect.left) / rect.width) * 100,
    y: ((event.clientY - rect.top) / rect.height) * 100,
  }
  if (heroPointerFrame !== null) return
  heroPointerFrame = window.requestAnimationFrame(() => {
    heroPointerFrame = null
    if (!pendingHeroPointer || !heroRef.value) return
    const heroEl = heroRef.value
    const currentX = parseFloat(heroEl.style.getPropertyValue('--glass-light-x')) || 50
    const currentY = parseFloat(heroEl.style.getPropertyValue('--glass-light-y')) || 30
    const nextX = currentX + (pendingHeroPointer.x - currentX) * 0.35
    const nextY = currentY + (pendingHeroPointer.y - currentY) * 0.35
    heroEl.style.setProperty('--glass-light-x', `${nextX.toFixed(1)}%`)
    heroEl.style.setProperty('--glass-light-y', `${nextY.toFixed(1)}%`)
    heroEl.style.setProperty('--glass-light-opacity', '.95')
  })
}

function resetHeroPointer() {
  pendingHeroPointer = null
  if (heroPointerFrame !== null) {
    window.cancelAnimationFrame(heroPointerFrame)
    heroPointerFrame = null
  }
  heroRef.value?.style.setProperty('--glass-light-opacity', '.28')
}

async function initializeLiquidGlass() {
  const request = ++liquidGlassRequest
  liquidGlassInstances.forEach((instance) => instance.destroy())
  liquidGlassInstances = []
  setupPageRef.value?.classList.remove('webgl-glass-active')
  await nextTick()

  const page = setupPageRef.value
  const glassRoot = heroGlassRootRef.value
  const hero = heroRef.value
  if (!page || !glassRoot || !hero || !window.WebGLRenderingContext) return

  const darkTheme = effectiveTheme.value === 'dark'
  hero.dataset.config = liquidGlassConfig(darkTheme
    ? {
        // Dark: a touch more refraction so the panel feels like it sits above a
        // deep plate, but the edge stays calm — no rainbow ring.
        blurAmount: 0.04,
        refraction: 0.68,
        chromAberration: 0.026,
        edgeHighlight: 0.20,
        specular: 0.66,
        fresnel: 0.82,
        saturation: 0.12,
        brightness: 0.08,
        shadowOpacity: 0.32,
      }
    : {
        // Light: even calmer — the panel should look like it floats on white.
        blurAmount: 0.05,
        refraction: 0.55,
        edgeHighlight: 0.14,
        specular: 0.52,
        saturation: 0.04,
        brightness: 0.02,
      })

  try {
    const heroGlass = await LiquidGlass.init({ root: glassRoot, glassElements: [hero] })
    if (request !== liquidGlassRequest) {
      heroGlass.destroy()
      return
    }
    liquidGlassInstances = [heroGlass]
    page.classList.add('webgl-glass-active')
  } catch (error) {
    liquidGlassInstances.forEach((instance) => instance.destroy())
    liquidGlassInstances = []
    console.warn('Liquid glass enhancement is unavailable; using the CSS material fallback.', error)
  }
}

async function run(key: string, fn: () => Promise<any>, okMsg: string | ((result: any) => string), opts: { skipRefresh?: boolean } = {}) {
  busy.value = key
  notice.value = { text: '', type: 'info' }
  pageError.value = ''
  try {
    const result = await fn()
    const message = typeof okMsg === 'function' ? okMsg(result) : okMsg
    setNotice(message, 'success')
    ElMessage.success(message)
    if (!opts.skipRefresh) await refreshAll(true)
    if (key === 'test-pulse' || key === 'stop') await loadDeviceCommands()
  } catch (e: any) {
    setNotice(e?.message || '失败', 'error')
    ElMessage.error(e?.message || '失败')
  } finally {
    busy.value = ''
  }
}

const applyBridge = (enabled: boolean) => run(
  enabled ? 'apply-bridge-enabled' : 'apply-bridge-disabled',
  () => apiPost('/api/onboarding/bridge/apply', { deviceId: recommendedDevice.value?.id || '', enabled }),
  enabled ? '桥接设置已写入并启用。' : '桥接设置已写入。',
)
function formatDispatchTransport(result: any) {
  const transport = String(result?.transport || result?.result?.transport || '').toLowerCase()
  if (transport === 'mqtt') return 'MQTT'
  if (transport === 'ble') return 'BLE'
  return transport ? transport.toUpperCase() : '未确认链路'
}

const testPulse = () => run(
  'test-pulse',
  () => apiPost('/api/device-spirit/test-pulse', { deviceId: recommendedDevice.value?.id || '' }),
  (result) => `试运行已发出，链路：${formatDispatchTransport(result)}。`,
)
const stopAll = () => run(
  'stop',
  () => apiPost('/api/device-spirit/stop', { deviceId: recommendedDevice.value?.id || '' }),
  (result) => result?.transport === 'noop' ? '当前无真机在线，急停已记为 noop。' : `停止指令已发出，链路：${formatDispatchTransport(result)}。`,
)

async function openSillyTavern() {
  busy.value = 'open-st'
  try {
    const res: any = await apiPost('/api/install/sillytavern/open', {})
    if (res?.reachable) {
      setNotice(`酒馆已打开：${res.url}`, 'success')
      ElMessage.success(`酒馆已打开：${res.url}`)
    } else {
      const hint = res?.installDir
        ? `未检测到酒馆运行；已为您打开安装目录 ${res.installDir}，请双击 Start 脚本后再点「打开酒馆」。`
        : '未检测到酒馆运行，请先安装并启动 SillyTavern。'
      setNotice(hint, 'warning')
      ElMessage.warning(hint)
    }
  } catch (e: any) {
    ElMessage.error(e?.message || '打开酒馆失败')
  } finally {
    busy.value = ''
  }
}

async function saveAiConfig() {
  busy.value = 'save-ai'
  notice.value = { text: '', type: 'info' }
  pageError.value = ''
  try {
    await apiPost('/api/onboarding/ai-config/save', {
      provider: aiForm.provider,
      model: aiForm.model,
      apiKey: aiForm.apiKey,
      baseUrl: aiForm.baseUrl,
    })
    setNotice('剧情模型配置已同步到酒馆。', 'success')
    ElMessage.success('剧情模型配置已同步到酒馆。')
    aiForm.apiKey = ''
    aiFormDirty.value = false
    await refreshAll(true, true)
  } catch (e: any) {
    setNotice(e?.message || '保存失败', 'error')
    ElMessage.error(e?.message || '保存失败')
  } finally {
    busy.value = ''
  }
}

// 输出安全：与酒馆 bridge /settings 实时对齐
const safetyForm = reactive({
  maxValue: 20,
  minDurationMs: 200,
  maxDurationMs: 800,
  cooldownMs: 1500,
})
const safetyLoaded = ref(false)

async function loadSafety() {
  try {
    const res: any = await fetchJson('/api/onboarding/bridge/safety')
    const s = res?.settings || {}
    if (Number.isFinite(Number(s.maxValue))) safetyForm.maxValue = Number(s.maxValue)
    if (Number.isFinite(Number(s.minDurationMs))) safetyForm.minDurationMs = Number(s.minDurationMs)
    if (Number.isFinite(Number(s.maxDurationMs))) safetyForm.maxDurationMs = Number(s.maxDurationMs)
    if (Number.isFinite(Number(s.cooldownMs))) safetyForm.cooldownMs = Number(s.cooldownMs)
    safetyLoaded.value = true
  } catch (_) {
    safetyLoaded.value = false
  }
}

async function saveSafety() {
  busy.value = 'save-safety'
  notice.value = { text: '', type: 'info' }
  try {
    await apiPost('/api/onboarding/bridge/safety', {
      maxValue: safetyForm.maxValue,
      minDurationMs: safetyForm.minDurationMs,
      maxDurationMs: safetyForm.maxDurationMs,
      cooldownMs: safetyForm.cooldownMs,
    })
    ElMessage.success('输出安全上限已同步到酒馆。')
    setNotice('输出安全上限已同步到酒馆。', 'success')
    await loadSafety()
  } catch (e: any) {
    ElMessage.error(e?.message || '保存失败')
    setNotice(e?.message || '保存失败', 'error')
  } finally {
    busy.value = ''
  }
}

function normalizeTheme(value: string): ThemeMode | '' {
  const normalized = value.trim().toLowerCase()
  if (['dark', 'dark-mode', 'theme-dark', 'dark-theme'].includes(normalized)) return 'dark'
  if (['light', 'light-mode', 'theme-light', 'light-theme'].includes(normalized)) return 'light'
  return ''
}

function detectEffectiveTheme(): ThemeMode {
  const roots = [document.documentElement, document.body].filter(Boolean)
  for (const node of roots) {
    for (const attribute of EXTERNAL_THEME_ATTRIBUTES) {
      const theme = normalizeTheme(node.getAttribute(attribute) || '')
      if (theme) return theme
    }
    for (const className of node.classList) {
      const theme = normalizeTheme(className)
      if (theme) return theme
    }
  }

  for (const node of roots) {
    const theme = normalizeTheme(window.getComputedStyle(node).colorScheme || '')
    if (theme) return theme
  }
  return systemThemeMedia.matches ? 'dark' : 'light'
}

function scheduleLiquidGlassRebuild() {
  if (!setupPageRef.value) return
  if (liquidGlassRebuildTimer) window.clearTimeout(liquidGlassRebuildTimer)
  liquidGlassRebuildTimer = window.setTimeout(() => {
    liquidGlassRebuildTimer = null
    void initializeLiquidGlass()
  }, 100)
}

function syncExternalTheme(rebuildGlass = true) {
  const page = setupPageRef.value
  if (!page) return
  const nextTheme = detectEffectiveTheme()
  if (nextTheme === effectiveTheme.value) return
  effectiveTheme.value = nextTheme
  if (rebuildGlass) scheduleLiquidGlassRebuild()
}

function handleSystemThemeChange() {
  syncExternalTheme()
}

onMounted(async () => {
  syncExternalTheme(false)
  themeObserver = new MutationObserver(() => syncExternalTheme())
  const observerOptions = { attributes: true, attributeFilter: [...EXTERNAL_THEME_ATTRIBUTES, 'class', 'style'] }
  themeObserver.observe(document.documentElement, observerOptions)
  themeObserver.observe(document.body, observerOptions)
  systemThemeMedia.addEventListener('change', handleSystemThemeChange)
  await refreshAll(false, true)
  await loadDeviceCommands()
  await initializeLiquidGlass()
  if (aiConfigReady.value) await chatLoadHistory()
  if (route.query.step === 'provision') await openProvision()
  timer = window.setInterval(() => { void refreshAll(true); void loadDeviceCommands() }, 5000)
})

watch(() => route.query.step, async (step) => {
  if (step === 'provision' && !provisionExpanded.value) await openProvision()
})

onUnmounted(() => {
  if (timer) { window.clearInterval(timer); timer = null }
  if (liquidGlassRebuildTimer) { window.clearTimeout(liquidGlassRebuildTimer); liquidGlassRebuildTimer = null }
  if (heroPointerFrame !== null) { window.cancelAnimationFrame(heroPointerFrame); heroPointerFrame = null }
  systemThemeMedia.removeEventListener('change', handleSystemThemeChange)
  themeObserver?.disconnect()
  themeObserver = null
  liquidGlassRequest += 1
  liquidGlassInstances.forEach((instance) => instance.destroy())
  liquidGlassInstances = []
})
</script>

<style scoped>
.setup-page {
  --ink: #17313b;
  --muted: #5e7580;
  --line: rgba(255, 255, 255, .5);
  --paper: rgba(255, 255, 255, 0.56);
  --soft: rgba(239, 247, 248, 0.66);
  --accent: #087b75;
  /* Type scale — 8 steps, 3 line-heights, 3 weights. glass-style. */
  --t-eyebrow: 11px;
  --t-caption: 12px;
  --t-body-sm: 13px;
  --t-body: 14px;
  --t-title-sm: 15px;
  --t-title: 17px;
  --t-display: 22px;
  --t-page: 28px;
  --lh-tight: 1.25;
  --lh-snug: 1.35;
  --lh-body: 1.55;
  --fw-eyebrow: 700;
  --fw-title: 600;
  --fw-display: 650;
  /* Spacing scale — 4px base. */
  --s-1: 4px;
  --s-2: 8px;
  --s-3: 12px;
  --s-4: 16px;
  --s-5: 20px;
  --s-6: 24px;
  --s-7: 32px;
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding: var(--s-5) var(--s-6) 132px;
  box-sizing: border-box;
  color: var(--ink);
  font-family: 'Source Han Sans SC', 'PingFang SC', 'Helvetica Neue', sans-serif;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  /* Hybrid page tint — frosted glass on top, Honor halos underneath.
     Four soft color washes at the corners (peach, mint, lavender,
     amber) provide the ambient light source for the cards; a near-
     neutral base gradient keeps the page readable. The previous
     all-neutral version felt cold, so this is the deliberate
     frosted + halo blend the design called for. */
  background:
    /* Honor-style colored halos at the four corners act as the ambient
       light source. The glass cards (glass vocabulary) sit on top and
       the corner colors diffuse through their transparency — that is
       what the all-neutral version was missing. No neon halos, no
       conic rings on this page. */
    radial-gradient(60% 50% at 4% 6%, rgba(255, 188, 165, .44) 0%, rgba(255, 188, 165, 0) 62%),
    radial-gradient(56% 50% at 96% 4%, rgba(140, 218, 208, .42) 0%, rgba(140, 218, 208, 0) 62%),
    radial-gradient(52% 48% at 6% 96%, rgba(192, 178, 232, .34) 0%, rgba(192, 178, 232, 0) 62%),
    radial-gradient(60% 54% at 96% 96%, rgba(255, 210, 145, .36) 0%, rgba(255, 210, 145, 0) 62%),
    linear-gradient(180deg, #f1f4f9 0%, #eceff4 45%, #e3e7ee 100%);
  border: 1px solid rgba(255, 255, 255, .28);
  border-radius: 24px;
  box-shadow: 0 1px 0 rgba(255,255,255,.35) inset, 0 30px 60px -30px rgba(31,57,68,.18);
}

.setup-page::before,
.setup-page::after {
  content: '';
  position: absolute;
  pointer-events: none;
  z-index: -1;
}

/* A very subtle top vignette to anchor the hero card visually. The corner
   color halos above do the heavy lifting; this only adds a soft white
   wash that gently tints the very top edge. */
.setup-page::before {
  inset: 0;
  background: radial-gradient(48% 22% at 50% 0%, rgba(255,255,255,.42) 0%, rgba(255,255,255,0) 70%);
  opacity: .42;
}

/* ::after is intentionally empty in light mode. The colored corner halos
   already provide all the ambient color the cards need to feel "lit". */
.setup-page::after {
  inset: 0;
  background: transparent;
  filter: none;
  opacity: 0;
}

.liquid-glass-filter { position: absolute; width: 0; height: 0; overflow: hidden; }
.liquid-scene { display:none; pointer-events:none; }

.hero-glass-stage {
  position:relative;
  isolation:isolate;
}

.setup-page.webgl-glass-active {
  isolation:isolate;
}

.setup-page.webgl-glass-active .hero-glass-stage > .liquid-scene {
  display:block;
  position:absolute;
  inset:-10px;
  z-index:0;
  overflow:hidden;
  border-radius:12px;
}

.setup-page.webgl-glass-active > :not(.liquid-scene):not(.liquid-glass-filter) {
  position:relative;
  z-index:1;
}

.setup-page.webgl-glass-active .hero-glass-stage > .console-hero {
  position:relative;
  z-index:1;
}

.liquid-scene--hero {
  background:
    /* Honor halos sit on top of the WebGL grid; the WebGL material
       refracts the colored washes so the glass picks up the ambient
       light instead of looking flat. */
    radial-gradient(70% 55% at 4% 8%, rgba(255, 188, 165, .55) 0%, rgba(255, 188, 165, 0) 60%),
    radial-gradient(65% 55% at 96% 6%, rgba(140, 218, 208, .5) 0%, rgba(140, 218, 208, 0) 60%),
    radial-gradient(60% 55% at 6% 96%, rgba(192, 178, 232, .42) 0%, rgba(192, 178, 232, 0) 60%),
    radial-gradient(70% 60% at 96% 96%, rgba(255, 210, 145, .46) 0%, rgba(255, 210, 145, 0) 60%),
    repeating-linear-gradient(90deg, transparent 0 92px, rgba(57,112,122,.16) 93px 94px),
    repeating-linear-gradient(0deg, transparent 0 76px, rgba(82,119,142,.12) 77px 78px),
    linear-gradient(90deg, rgba(40,177,151,.18), transparent 34%, rgba(83,111,192,.16) 70%, rgba(185,98,159,.08)),
    linear-gradient(145deg, #dbe9e8, #eef4f4 46%, #e4e8f3);
}

.setup-page.webgl-glass-active .console-hero {
  isolation:isolate;
  overflow:visible !important;
  background:transparent !important;
  border-color:transparent !important;
  backdrop-filter:none !important;
  -webkit-backdrop-filter:none !important;
  box-shadow:none !important;
}

.setup-page.webgl-glass-active .console-hero__guide,

.setup-page.webgl-glass-active .console-hero__guide p { color:#365560; }

.console-header,
.console-header__actions,
.console-hero__headline,
.console-actions,
.console-card__head,
.model-footer,
.checks-row {
  display: flex;
  align-items: center;
}

.console-header {
  justify-content: space-between;
  min-height: 44px;
  margin-bottom: var(--s-4);
  position: sticky;
  top: 0;
  z-index: 3;
  padding: var(--s-2) var(--s-3);
  border: 1px solid rgba(255,255,255,.86);
  border-radius: 8px;
  background: rgba(255, 255, 255, .42);
  backdrop-filter: blur(24px) saturate(1.45);
  -webkit-backdrop-filter: blur(24px) saturate(1.45);
  box-shadow: 0 10px 24px rgba(50, 82, 94, .1), inset 0 1px rgba(255,255,255,.86);
}

.console-header__eyebrow,
.console-card__eyebrow,
.console-hero__kicker {
  color: var(--muted);
  font-size: var(--t-eyebrow);
  font-weight: var(--fw-eyebrow);
  letter-spacing: .12em;
}

.console-header h1 {
  margin: 2px 0 0;
  font-size: var(--t-page);
  line-height: var(--lh-tight);
  font-weight: var(--fw-display);
  letter-spacing: -.01em;
}

.console-header__actions,
.console-actions,
.checks-row {
  gap: var(--s-2);
  flex-wrap: wrap;
}

.setup-page :deep(.el-button) {
  min-height: 34px;
  border-color: rgba(255, 255, 255, 0.5);
  background: rgba(255, 255, 255, 0.44);
  color: #294954;
  backdrop-filter: blur(16px) saturate(1.3);
  -webkit-backdrop-filter: blur(16px) saturate(1.3);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.35), inset 0 -1px rgba(48, 79, 86, .07), 0 5px 14px rgba(39,68,75,.08);
}

.setup-page :deep(.el-button:hover) {
  border-color: rgba(255, 255, 255, 0.92);
  background: rgba(255, 255, 255, 0.7);
  color: #05766e;
}

.setup-page :deep(.el-button--primary) {
  border-color: rgba(255,255,255,.42);
  background: linear-gradient(135deg, rgba(12, 136, 120, .94), rgba(7, 103, 98, .88));
  color: #fff;
  box-shadow: 0 10px 18px rgba(8, 105, 99, 0.26), inset 0 1px 0 rgba(255,255,255,.32), inset 0 -1px rgba(3,59,55,.15);
}

.setup-page :deep(.el-button--primary:hover) {
  border-color: rgba(255,255,255,.68);
  background: linear-gradient(135deg, rgba(15, 150, 131, .98), rgba(6, 105, 99, .94));
  color: #fff;
}

.page-alert { margin-bottom: 12px; }
.page-alert :deep(.el-alert) { border-radius: 6px; }

.console-hero {
  --glass-light-x: 28%;
  --glass-light-y: 12%;
  --glass-light-opacity: .28;
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: auto auto;
  position: relative;
  border: 1px solid rgba(255, 255, 255, 0.88);
  background: rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(28px) saturate(1.45) contrast(1.03) brightness(1.05);
  -webkit-backdrop-filter: blur(28px) saturate(1.45) contrast(1.03) brightness(1.05);
  color: var(--ink);
  border-radius: 22px;
  overflow: hidden;
  box-shadow: 0 24px 52px rgba(45, 69, 84, 0.14), inset 0 0 0 1px rgba(255, 255, 255, .22), inset 0 1px 0 rgba(255, 255, 255, .35), inset 0 -1px rgba(89, 121, 132, .12);
}

.console-hero::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:radial-gradient(260px circle at var(--glass-light-x) var(--glass-light-y), rgba(255,255,255,.52), rgba(184,240,235,.2) 28%, transparent 68%);
  opacity:var(--glass-light-opacity);
  mix-blend-mode:screen;
  transition:opacity .18s ease;
  z-index:1;
}

/* Liquid Glass hero — three thin layers on top of the
   colored halo. .hero-band is the slow-moving colored band
   (refracted light), .hero-specular is the top edge highlight,
   .hero-rim is the rim line that traces the glass edge. */
.hero-band {
  position:absolute;
  inset:-12px;
  z-index:0;
  pointer-events:none;
  border-radius:24px;
  background:
    linear-gradient(108deg,
      rgba(255,255,255,0) 0%,
      rgba(255,255,255,.42) 28%,
      rgba(168,206,244,.22) 46%,
      rgba(76,134,206,.18) 58%,
      rgba(255,255,255,.36) 78%,
      rgba(255,255,255,0) 100%),
    radial-gradient(48% 70% at 50% 118%, rgba(36,82,148,.32), transparent 72%);
  mix-blend-mode:screen;
  opacity:.74;
  filter:blur(.5px);
}
.hero-specular {
  position:absolute;
  inset:0;
  z-index:3;
  pointer-events:none;
  border-radius:inherit;
  background:
    radial-gradient(72% 14% at 50% -6%, rgba(255,255,255,.86) 0%, rgba(255,255,255,.32) 26%, rgba(255,255,255,0) 58%),
    radial-gradient(28% 12% at 26% 0%, rgba(255,255,255,.42), rgba(255,255,255,0) 62%);
  mix-blend-mode:screen;
  opacity:.9;
}
.hero-rim {
  position:absolute;
  inset:0;
  z-index:4;
  pointer-events:none;
  border-radius:inherit;
  padding: 1px;
  background:linear-gradient(145deg,
    rgba(255,255,255,.78) 0%,
    rgba(196,224,246,.46) 22%,
    rgba(166,196,228,.18) 50%,
    rgba(206,226,244,.38) 76%,
    rgba(255,255,255,.74) 100%);
  -webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;
          mask-composite:exclude;
  opacity:.42;
}

.console-hero > .console-hero__guide { position:relative; z-index:2; }

.console-hero :deep(.el-tag) { background: rgba(255,255,255,.52); border-color: rgba(255,255,255,.9); backdrop-filter:blur(12px); }

/* Two-column hero host — guide on the left, 2x2 metrics on the right,
   matching the Liquid Glass demo's visual rhythm. */
.hero-host {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: 1.2fr .8fr;
  gap: var(--s-5);
  padding: var(--s-6);
  border-bottom: 1px solid rgba(255,255,255,.5);
}
.hero-guide { display: flex; flex-direction: column; gap: var(--s-2); padding: var(--s-1) var(--s-2) var(--s-1) 0; }
.hero-guide__kicker { color:#52777a; font-size: var(--t-eyebrow); font-weight: var(--fw-eyebrow); letter-spacing:.12em; text-transform:uppercase; }
.hero-guide h2 {
  margin: 0;
  font-size: var(--t-display);
  line-height: var(--lh-snug);
  font-weight: var(--fw-display);
  letter-spacing: -.005em;
  color: var(--ink);
}
.hero-tag {
  display: inline-block;
  margin-left: var(--s-2);
  padding: var(--s-1) var(--s-2);
  border-radius: 999px;
  font-size: var(--t-eyebrow);
  font-weight: var(--fw-eyebrow);
  background: rgba(120,225,155,.22);
  color: #0c5a3a;
  border: 1px solid rgba(120,225,155,.34);
  vertical-align: middle;
  letter-spacing: .12em;
}
.hero-guide p { margin: var(--s-1) 0 var(--s-1); color: #516b77; font-size: var(--t-body-sm); line-height: var(--lh-body); max-width: 460px; }
.hero-actions { display: flex; gap: var(--s-2); flex-wrap: wrap; margin-top: var(--s-2); }

/* 2x2 metrics grid, separated by hairlines, the way the demo does it. */
.hero-metrics {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-left: 1px solid rgba(120,140,160,.22);
  align-self: stretch;
}
.metric-tile {
  padding: var(--s-4);
  border-bottom: 1px solid rgba(120,140,160,.22);
  border-right: 1px solid rgba(120,140,160,.22);
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
  min-width: 0;
  min-height: 116px;
  transition: background .18s ease;
}
.metric-tile__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-2);
}
.metric-tile__label { font-size: var(--t-eyebrow); font-weight: var(--fw-title); letter-spacing: .04em; color: #617983; text-transform: uppercase; }
.metric-tile__status {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: .02em;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(155, 177, 183, .18);
  color: #5e7580;
  white-space: nowrap;
  flex-shrink: 0;
}
.metric-tile:hover { background: rgba(255,255,255,.18); }
.setup-page[data-external-theme='dark'] .metric-tile:hover { background: rgba(255,255,255,.04); }
.metric-tile:nth-child(2n) { border-right: 0; }
.metric-tile:nth-last-child(-n+2) { border-bottom: 0; }

.metric-tile strong { font-size: var(--t-title); font-weight: var(--fw-display); color: var(--ink); line-height: var(--lh-tight); }
.metric-tile em { font-style: normal; font-size: var(--t-eyebrow); line-height: var(--lh-body); color: #7d939a; }
.metric-tile[data-state='ok'] .metric-tile__label { color: #0c6a52; }
.metric-tile[data-state='warn'] .metric-tile__label { color: #8a5a18; }
.metric-tile[data-state='ok'] strong { color: #0b6b53; }
.metric-tile[data-state='warn'] strong { color: #8a5a18; }
.metric-tile[data-state='ok'] .metric-tile__status { background: rgba(52, 199, 154, .18); color: #0b6b53; }
.metric-tile[data-state='warn'] .metric-tile__status { background: rgba(230, 161, 58, .18); color: #8a5a18; }


/* Hero-bottom stepper: a single thin progress ribbon across the full
   width of the panel. */
.hero-stepper {
  grid-column: 1 / -1;
  list-style: none;
  margin: 0;
  padding: var(--s-4) var(--s-6) var(--s-5);
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: var(--s-2);
  position: relative;
  border-top: 1px solid rgba(255,255,255,.55);
  background: linear-gradient(180deg, rgba(255,255,255,.18), rgba(255,255,255,.06) 60%, rgba(255,255,255,0));
  backdrop-filter: blur(8px) saturate(1.15);
  -webkit-backdrop-filter: blur(8px) saturate(1.15);
}
.hero-stepper__item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--s-2);
  font-size: var(--t-caption);
  color: var(--muted);
  text-align: center;
  min-width: 0;
}
.hero-stepper__dot {
  position: relative;
  z-index: 1;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: rgba(255,255,255,.55);
  border: 1px solid rgba(255,255,255,.85);
  box-shadow: inset 0 1px rgba(255,255,255,.9), 0 1px 4px rgba(45,69,84,.08);
  color: #1c8a7e;
  transition: background .25s ease, border-color .25s ease, transform .25s ease, box-shadow .25s ease;
}
.hero-stepper__item[data-state='done'] .hero-stepper__dot {
  background: linear-gradient(150deg, rgba(15,150,131,.95), rgba(7,103,98,.9));
  border-color: rgba(255,255,255,.65);
  color: #fff;
  box-shadow: 0 4px 10px rgba(8,105,99,.22), inset 0 1px rgba(255,255,255,.4);
}
.hero-stepper__item[data-state='active'] .hero-stepper__dot {
  background: linear-gradient(150deg, #fff, #e9f5f3);
  border-color: rgba(15,150,131,.85);
  transform: scale(1.15);
  box-shadow: 0 0 0 3px rgba(15,150,131,.18), 0 6px 14px rgba(8,105,99,.22), inset 0 1px rgba(255,255,255,.95);
}
.hero-stepper__item[data-state='active'] { color: var(--ink); font-weight: var(--fw-title); }
.hero-stepper__item[data-state='pending'] .hero-stepper__dot { color: #9bb1b7; }
.hero-stepper__label { letter-spacing: .12em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.hero-stepper__rail {
  position: absolute;
  top: 25px; /* dot center */
  left: calc(50% + 14px);
  right: calc(-50% + 14px);
  height: 1.5px;
  background: linear-gradient(90deg, rgba(15,150,131,.5), rgba(15,150,131,.18));
  z-index: 0;
}
.hero-stepper__item[data-state='pending'] + .hero-stepper__item .hero-stepper__rail,
.hero-stepper__item:not([data-state='done']) .hero-stepper__rail { background: linear-gradient(90deg, rgba(107,133,140,.3), rgba(107,133,140,.12)); }
.hero-stepper__item:last-child .hero-stepper__rail { display: none; }


.console-grid {
  display:grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items:stretch;
  gap: var(--s-5);
  margin-top: var(--s-5);
}
/* chat-first layout: 顶部是 chat 大卡（跨两列），下面是 bridge 紧凑小卡。设备状态条已合并进 chat 卡。 */
.console-grid--chat-first {
  grid-template-areas:
    "chat chat"
    "bridge bridge";
  grid-template-rows: minmax(560px, auto) auto;
  row-gap: var(--s-4);
}
.console-grid--chat-first > .console-card--chat { grid-area: chat; }
.console-grid--chat-first > .console-card--bridge { grid-area: bridge; }
.setup-provision {
  position:relative;
  z-index:1;
  margin-top: var(--s-4);
  padding: var(--s-5);
  border:1px solid rgba(255,255,255,.52);
  border-radius:20px;
  background:rgba(255,255,255,.52);
  backdrop-filter:blur(24px) saturate(1.4);
  -webkit-backdrop-filter:blur(24px) saturate(1.4);
  box-shadow:0 18px 42px rgba(42,68,76,.1), inset 0 0 0 1px rgba(255,255,255,.2), inset 0 1px 0 rgba(255,255,255,.38);
}
.console-card { border:1px solid var(--line); border-radius:18px; background:var(--paper); backdrop-filter:blur(22px) saturate(1.28) contrast(1.03); -webkit-backdrop-filter:blur(22px) saturate(1.28) contrast(1.03); padding: var(--s-6); box-shadow:0 16px 34px rgba(52, 79, 88, .1), inset 0 0 0 1px rgba(255,255,255,.2), inset 0 1px 0 rgba(255,255,255,.4), inset 0 -1px rgba(73,109,116,.1); transition: transform .25s ease, box-shadow .25s ease; }
.console-card:hover { transform: translateY(-1px); box-shadow:0 22px 42px rgba(52, 79, 88, .14), inset 0 0 0 1px rgba(255,255,255,.24), inset 0 1px 0 rgba(255,255,255,.45), inset 0 -1px rgba(73,109,116,.1); }
.console-card__head { justify-content:space-between; gap: var(--s-4); align-items:flex-start; }
.console-card__head .head-actions { display:flex; align-items:center; gap: var(--s-2); flex-shrink: 0; }
.console-card__head .head-actions :deep(.el-button) { padding: 4px 10px; }
.console-card__head .head-actions :deep(.el-button .el-icon) { margin-right: 4px; font-size: 14px; }

.console-card h2 {
  margin:2px 0 0;
  font-size: var(--t-title);
  line-height: var(--lh-snug);
  font-weight: var(--fw-title);
  letter-spacing:-.01em;
  color:var(--ink);
}
.console-card h3 {
  margin:3px 0 0;
  font-size: var(--t-title-sm);
  line-height: var(--lh-snug);
  font-weight: var(--fw-title);
  color:var(--ink);
}
.console-card__eyebrow { color:var(--accent); }

/* Chat card — primary interactive surface, full-width on top.
   The chat takes the full first row so the conversational companion
   is the visual anchor of the page; the device + bridge cards below
   are compact "status" cards next to each other. */
.console-card--chat { display: flex; flex-direction: column; gap: var(--s-3); padding: var(--s-5) var(--s-6); }
.console-card--chat .chat-context { margin: 0; color: var(--muted); font-size: var(--t-caption); line-height: var(--lh-body); max-width: 720px; }
.console-card--chat .chat-chips { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2); }
.console-card--chat .chat-chips__label { font-size: var(--t-eyebrow); font-weight: var(--fw-title); letter-spacing: .12em; color: var(--accent); margin-right: var(--s-2); text-transform: uppercase; }
.console-card--chat .chat-thread {
  flex: 1 1 auto;
  min-height: 280px;
  max-height: 420px;
  overflow-y: auto;
  border: 1px solid rgba(120, 140, 160, .22);
  background: rgba(255, 255, 255, .42);
  border-radius: 14px;
  padding: var(--s-4);
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
  backdrop-filter: blur(12px) saturate(1.18);
  -webkit-backdrop-filter: blur(12px) saturate(1.18);
}
.setup-page[data-external-theme='dark'] .console-card--chat .chat-thread { background: rgba(8, 24, 30, .42); border-color: rgba(202, 255, 246, .18); }
.console-card--chat .chat-empty { color: var(--muted); font-size: var(--t-caption); text-align: center; margin: auto 0; padding: var(--s-4) 0; }
.console-card--chat .chat-bubble { display: flex; flex-direction: column; gap: 2px; padding: 10px 14px; border-radius: 14px; max-width: 78%; line-height: var(--lh-body); }
.console-card--chat .chat-bubble[data-role='user'] { align-self: flex-end; background: linear-gradient(135deg, rgba(8, 123, 117, .22), rgba(34, 96, 164, .18)); color: #17313b; }
.console-card--chat .chat-bubble[data-role='assistant'], .console-card--chat .chat-bubble--pending { align-self: flex-start; background: rgba(255, 255, 255, .58); color: var(--ink); }
.setup-page[data-external-theme='dark'] .console-card--chat .chat-bubble[data-role='user'] { background: linear-gradient(135deg, rgba(14, 191, 166, .28), rgba(22, 99, 157, .22)); color: #f4fffd; }
.setup-page[data-external-theme='dark'] .console-card--chat .chat-bubble[data-role='assistant'], .setup-page[data-external-theme='dark'] .console-card--chat .chat-bubble--pending { background: rgba(255, 255, 255, .06); color: var(--ink); }
.console-card--chat .chat-bubble__role { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; opacity: .7; }
.console-card--chat .chat-bubble__text { white-space: pre-wrap; word-break: break-word; font-size: var(--t-body); }
.console-card--chat .chat-input-row { display: flex; flex-direction: column; gap: var(--s-2); }
.console-card--chat .chat-actions { display: flex; justify-content: flex-end; gap: var(--s-2); }

/* Compact mode for the bridge card when chat-first layout is active. */
.console-grid--chat-first .console-card--bridge { padding: var(--s-4) var(--s-5); }

/* Device status rail — sits inside the chat card. */
.device-rail {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1.6fr) auto;
  align-items: center;
  gap: var(--s-3);
  padding: var(--s-3) var(--s-4);
  border: 1px solid rgba(120, 140, 160, .22);
  border-radius: 14px;
  background:
    linear-gradient(118deg, rgba(120, 218, 208, .12), rgba(255, 255, 255, .34) 50%, rgba(34, 96, 164, .08)),
    rgba(255, 255, 255, .48);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .34), 0 6px 16px rgba(45, 69, 84, .08);
}
.device-rail__main { display: flex; flex-direction: column; min-width: 0; }
.device-rail__title { font-size: var(--t-title-sm); font-weight: var(--fw-title); color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.device-rail__id { font-size: var(--t-eyebrow); color: var(--muted); margin-top: 2px; }
.device-rail__meta { display: flex; flex-wrap: wrap; gap: var(--s-2); min-width: 0; }
.device-rail__actions { display: flex; gap: var(--s-2); flex-shrink: 0; }
.device-rail__empty { display: flex; align-items: center; justify-content: space-between; gap: var(--s-3); grid-column: 1 / -1; color: var(--muted); font-size: var(--t-caption); }
.setup-page[data-external-theme='dark'] .device-rail { background: linear-gradient(118deg, rgba(52, 199, 154, .12), rgba(8, 24, 30, .42) 50%, rgba(34, 96, 164, .12)), rgba(8, 24, 30, .42); border-color: rgba(202, 255, 246, .18); box-shadow: inset 0 0 0 1px rgba(202, 255, 246, .12), 0 6px 16px rgba(0, 0, 0, .28); }

/* Recent command timeline — also inside the chat card. */
.command-timeline { display: flex; flex-direction: column; gap: var(--s-2); }
.command-timeline__head { display: flex; align-items: baseline; gap: var(--s-3); }
.command-timeline__label { font-size: var(--t-eyebrow); font-weight: var(--fw-title); letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
.command-timeline__count { font-size: var(--t-eyebrow); color: var(--muted); }
.command-timeline__hint { font-size: var(--t-caption); color: var(--muted); }
.command-timeline__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--s-1); max-height: 168px; overflow-y: auto; }
.command-row { display: grid; grid-template-columns: 84px 60px 1fr 1fr 56px; align-items: center; gap: var(--s-2); padding: 6px 10px; border-radius: 8px; background: rgba(255, 255, 255, .42); border: 1px solid rgba(120, 140, 160, .14); font-size: var(--t-caption); }
.command-row__time { font-variant-numeric: tabular-nums; color: var(--muted); white-space: nowrap; }
.command-row__source { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); }
.command-row[data-source='ai'] .command-row__source { color: #6c4ec9; }
.command-row[data-source='system'] .command-row__source { color: #8a5a18; }
.command-row__action { font-family: Menlo, Monaco, Consolas, monospace; color: var(--ink); font-weight: var(--fw-title); }
.command-row__param { color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.command-row__status { text-align: center; font-size: 10px; letter-spacing: .08em; padding: 2px 6px; border-radius: 999px; background: rgba(52, 199, 154, .18); color: #0b6b53; }
.command-row__status[data-state='fail'] { background: rgba(230, 90, 90, .18); color: #9b2a2a; }
.setup-page[data-external-theme='dark'] .command-row { background: rgba(8, 24, 30, .42); border-color: rgba(202, 255, 246, .12); }
.setup-page[data-external-theme='dark'] .command-row__action { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .command-row__status { background: rgba(52, 199, 154, .22); color: #9ff4bf; }
.setup-page[data-external-theme='dark'] .command-row__status[data-state='fail'] { background: rgba(230, 90, 90, .24); color: #f6a5a5; }

/* Bridge and model form one continuous story-control surface. */
.console-card--bridge {
  position:relative;
  overflow:hidden;
  background:
    linear-gradient(142deg, rgba(255,255,255,.14), transparent 42%),
    var(--paper);
  box-shadow:0 18px 40px rgba(52,79,88,.12), inset 0 0 0 1px rgba(255,255,255,.22), inset 0 1px 0 rgba(255,255,255,.4), inset 0 -1px rgba(73,109,116,.14);
}

.console-card--bridge::before,
.console-card--bridge::after {
  content:'';
  position:absolute;
  pointer-events:none;
}

.console-card--bridge::before {
  inset:0;
  z-index:0;
  background:linear-gradient(160deg, rgba(255,255,255,.2) 0%, rgba(255,255,255,.04) 38%, transparent 70%);
  background-repeat:no-repeat;
  opacity:.85;
}

.console-card--bridge > * { position:relative; z-index:1; }


.device-mode-row { display: flex; flex-wrap: wrap; gap: var(--s-2); margin-top: var(--s-4); }
.device-mode-chip {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  padding: var(--s-1) var(--s-2);
  border-radius: 999px;
  font-size: var(--t-eyebrow);
  font-weight: var(--fw-title);
  letter-spacing: .12em;
  background: rgba(255, 255, 255, .45);
  color: #2f4855;
  border: 1px solid rgba(120, 140, 160, .22);
  backdrop-filter: blur(10px) saturate(1.2);
  -webkit-backdrop-filter: blur(10px) saturate(1.2);
}
.device-mode-chip__dot { width: 6px; height: 6px; border-radius: 50%; background: #9bb1b7; box-shadow: 0 0 4px rgba(155, 177, 183, .45); }
.device-mode-chip[data-state='on'] { background: rgba(120, 225, 155, .22); color: #0b5e3a; border-color: rgba(120, 225, 155, .38); }
.device-mode-chip[data-state='on'] .device-mode-chip__dot { background: #34c79a; box-shadow: 0 0 6px rgba(52, 199, 154, .6); }
.device-mode-chip[data-state='off'] { background: rgba(255, 255, 255, .4); color: #6a8086; }
.device-mode-chip[data-state='info'] { background: rgba(174, 198, 240, .18); color: #1f4d7a; border-color: rgba(120, 158, 200, .28); }
.empty-state { margin-top: var(--s-5); padding: var(--s-5); color:var(--muted); background:var(--soft); border:1px solid rgba(255,255,255,.7); border-radius:6px; }
/* Next-step rail: appears the moment strictAuditPass flips true. */
.setup-page[data-external-theme='dark'] 
/* Next-step rail: appears the moment strictAuditPass flips true. */
.setup-page[data-external-theme='dark'] 
.console-actions--bottom { margin-top: var(--s-5); }
.console-card--device-session .console-actions--bottom,
.console-card--bridge .console-actions--bottom { margin-top:auto; padding-top:var(--s-5); border-top: 1px solid rgba(107, 133, 140, .14); }
.bridge-card__footer { justify-content: flex-end; gap: var(--s-2); }


.bridge-facts { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap: 0 var(--s-5); margin-top: var(--s-4); }
.bridge-facts div { display:flex; justify-content:space-between; gap: var(--s-3); min-width:0; padding: var(--s-2) 0; border-bottom:1px solid rgba(107,133,140,.14); font-size: var(--t-body-sm); align-items: center; }
.bridge-facts div:last-child { border-bottom: 0; }
.bridge-facts span { color:var(--muted); white-space:nowrap; font-size: var(--t-caption); }
.bridge-facts strong { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:right; font-weight: var(--fw-title); color: var(--ink); font-size: var(--t-body-sm); }

/* 输出安全表单：2x2 数值栅格，与剧情模型同节奏 */
.safety-form { display:grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-3); margin-top: var(--s-3); }
.safety-field { display:flex; align-items:center; gap: var(--s-2); padding: var(--s-2) var(--s-3); border: 1px solid var(--line); border-radius: 12px; background: var(--soft); }
.safety-field__label { font-size: var(--t-eyebrow); font-weight: var(--fw-title); color: var(--muted); white-space: nowrap; }
.safety-field__unit { font-size: var(--t-eyebrow); color: var(--muted); }
.safety-field :deep(.el-input-number) { flex: 1; min-width: 0; }
.safety-field :deep(.el-input-number .el-input__wrapper) { padding: 1px 6px; background: rgba(255, 255, 255, 0.5); }
@media (max-width: 720px) { .safety-form { grid-template-columns: 1fr; } }
.setup-page[data-external-theme='dark'] .safety-field { background: rgba(0, 30, 40, 0.3); border-color: rgba(202, 255, 246, 0.18); }


.model-form { display:grid; grid-template-columns:1fr; gap: var(--s-2); margin-top: var(--s-1); }
.model-form :deep(.el-select) { width:100%; }
.model-form :deep(.el-input__wrapper), .model-form :deep(.el-select__wrapper) { min-height:34px; border-radius:5px; background:rgba(255,255,255,.56); box-shadow:0 0 0 1px rgba(255,255,255,.78) inset, 0 2px 8px rgba(44,73,80,.04); }
/* .model-footer is no longer used */



.setup-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-5); margin-top: var(--s-5); }
@media (max-width: 920px) { .setup-info-grid { grid-template-columns: 1fr; } }


/* The bridge card is a single glass surface that now contains both
   the bridge facts AND the model form (the model card is gone).
   The two sections are split by a hairline divider; each section
   has its own title and primary action. */
.console-card--bridge { display:flex; flex-direction:column; }
.bridge-section { display:flex; flex-direction:column; gap: var(--s-2); }
.bridge-section__title {
  margin:0 0 2px;
  font-size: var(--t-eyebrow);
  line-height: var(--lh-snug);
  font-weight: var(--fw-title);
  letter-spacing:.08em;
  text-transform:uppercase;
  color:var(--muted);
}
.bridge-divider {
  position: relative;
  height: 1px;
  margin: var(--s-5) 0 var(--s-5);
  background: linear-gradient(90deg, transparent, rgba(107,133,140,.26) 12%, rgba(107,133,140,.26) 88%, transparent);
}
.bridge-divider::after {
  content: '';
  position: absolute;
  left: 50%;
  top: -3px;
  transform: translateX(-50%);
  width: 36px;
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(90deg, rgba(120, 218, 208, .55), rgba(80, 158, 200, .45));
  opacity: .55;
  filter: blur(.2px);
}
.bridge-section__actions {
  display:flex;
  align-items:center;
  justify-content:flex-end;
  gap: var(--s-2);
  margin-top: var(--s-1);
}
.bridge-section__actions--row {
  justify-content:space-between;
  margin-top: var(--s-2);
}
.bridge-section__hint {
  color:var(--muted);
  font-size: var(--t-caption);
}
.bridge-section .bridge-facts { margin-top:0; }
.console-card--bridge > .bridge-section:last-of-type .model-form { flex:1 1 auto; }

.transport-hint { margin: var(--s-4) 0 0; color:var(--muted); font-size: var(--t-caption); line-height: var(--lh-body); }
/* Slot content for SetupInstallCard — the install verification tags
   that the parent injects via the #advanced slot. */

/* Dark theme — 暗色下的内嵌卡片在 WebGL/CSS 回退下保持一致对比 */
.setup-page[data-external-theme='dark'] .console-card--install .install-card,
.setup-page[data-external-theme='dark'] .console-card--faq,
.setup-page[data-external-theme='dark'] .console-card--faq .setup-faq {
  background: rgba(8, 33, 39, 0.42);
  border-color: rgba(202, 255, 246, 0.22);
  box-shadow: 0 0 0 1px rgba(125, 255, 231, 0.04), 0 14px 30px rgba(0, 0, 0, 0.28), inset 0 1px rgba(225, 255, 250, 0.12);
  color: var(--ink);
}
.setup-page[data-external-theme='dark'] .console-card--install .install-card__title,
.setup-page[data-external-theme='dark'] .console-card--faq :deep(.el-collapse-item__header) { color: #effaf8; }
.setup-page[data-external-theme='dark'] .console-card--install .install-card ol,
.setup-page[data-external-theme='dark'] .console-card--install .install-note,
.setup-page[data-external-theme='dark'] .console-card--faq :deep(.el-collapse-item__content) { color: #b8d0cb; }
.setup-page[data-external-theme='dark'] .setup-faq :deep(.el-collapse-item__header) { border-bottom-color: rgba(202, 255, 246, 0.12); }
.setup-page[data-external-theme='dark'] .console-card--install .install-card code,
.setup-page[data-external-theme='dark'] .console-card--faq .setup-faq code,
.setup-page[data-external-theme='dark'] .console-card--install .install-note code { background: rgba(8, 33, 39, 0.6); color: #98e0d2; }

.mono { font-family:Menlo, Monaco, Consolas, monospace; word-break:break-all; }

.setup-footer-tag {
  margin: var(--s-6) var(--s-1) var(--s-2);
  display: flex;
  align-items: center;
  gap: var(--s-2);
  font-size: var(--t-eyebrow);
  letter-spacing: .12em;
  color: var(--muted);
  opacity: .8;
}
.setup-footer-tag__dot {
  width: 6px; height: 6px; border-radius: 50%;
  background: linear-gradient(135deg, #34c79a, #0c8a7e);
  box-shadow: 0 0 6px rgba(52,199,154,.55);
}
.setup-page[data-external-theme='dark'] .setup-footer-tag { color: #8fb0aa; }
.setup-page[data-external-theme='dark'] .setup-footer-tag__dot { background: linear-gradient(135deg, #6ee7b9, #0fae94); box-shadow: 0 0 6px rgba(110,231,185,.6); }

@media (max-width: 1040px) {
  .console-hero { grid-template-columns:1fr; }
  .console-grid { grid-template-columns: 1fr; }
  .hero-host { grid-template-columns: 1fr; gap: var(--s-4); padding: var(--s-5); }
  .hero-metrics { border-left: 0; border-top: 1px solid rgba(120,140,160,.22); }
  .metric-tile { border-right: 0; }
  .hero-band { opacity: .5; }
}

@media (max-width: 760px) {
  .setup-page { padding: var(--s-4) var(--s-3) 120px; }
  .setup-provision { padding: var(--s-4); }
  .console-hero { grid-template-columns:1fr; }
  .console-hero__guide, .console-card { padding: var(--s-4); }
  .console-header { align-items:flex-start; }
  .console-grid { grid-template-columns:1fr; }
  .bridge-facts { grid-template-columns:1fr; }
  .model-footer { align-items:flex-start; flex-direction:column; }
  /* Tighten the hero stepper: smaller dots and labels, but keep the rail
     continuous so the 5-step story still reads. */
  .hero-stepper { padding: var(--s-3) var(--s-4) var(--s-4); gap: var(--s-1); }
  .hero-stepper__dot { width:18px; height:18px; }
  .hero-stepper__rail { top: 21px; }
  .hero-stepper__label { font-size: var(--t-eyebrow); line-height: var(--lh-tight);; }
}

@media (max-width: 500px) {
  .console-header__actions { justify-content:flex-end; }
  /* On very narrow screens the 5 labels get cramped; show only the
     active step's label so the rail still tells the story. */
  .hero-stepper__item:not([data-state='active']) .hero-stepper__label { visibility:hidden; }
  .hero-stepper__item[data-state='active'] .hero-stepper__label { visibility:visible; }
}

/* A single effective theme drives the page, embedded wizard, and WebGL material. */
.setup-page[data-external-theme='dark'] {
  --ink: #effaf8;
  --muted: #a7c2bd;
  --line: rgba(196, 255, 244, .25);
  --paper: rgba(8, 33, 39, .48);
  --soft: rgba(25, 74, 76, .36);
  --accent: #7ae7d2;
  /* Dark variant of the same Honor halos — lower opacity so the deep
     base still reads as night. The glass cards on top refract the
     same colored light, just dimmer. */
  background:
    radial-gradient(60% 50% at 4% 6%, rgba(255, 130, 100, .18) 0%, rgba(255, 130, 100, 0) 62%),
    radial-gradient(56% 50% at 96% 4%, rgba(80, 200, 180, .22) 0%, rgba(80, 200, 180, 0) 62%),
    radial-gradient(52% 48% at 6% 96%, rgba(150, 130, 220, .2) 0%, rgba(150, 130, 220, 0) 62%),
    radial-gradient(60% 54% at 96% 96%, rgba(230, 170, 90, .18) 0%, rgba(230, 170, 90, 0) 62%),
    linear-gradient(145deg, #0d1619 0%, #132023 47%, #171a29 100%) !important;
  border-color:rgba(207, 255, 247, .22) !important;
}
.setup-page[data-external-theme='dark']::before,
.setup-page[data-external-theme='dark']::after { display:none; }
.setup-page[data-external-theme='dark'] .liquid-scene--hero { background:radial-gradient(70% 55% at 4% 8%, rgba(255, 130, 100, .26) 0%, rgba(255, 130, 100, 0) 60%), radial-gradient(65% 55% at 96% 6%, rgba(80, 200, 180, .3) 0%, rgba(80, 200, 180, 0) 60%), radial-gradient(60% 55% at 6% 96%, rgba(150, 130, 220, .24) 0%, rgba(150, 130, 220, 0) 60%), radial-gradient(70% 60% at 96% 96%, rgba(230, 170, 90, .24) 0%, rgba(230, 170, 90, 0) 60%), repeating-linear-gradient(90deg, transparent 0 92px, rgba(99,224,202,.14) 93px 94px), repeating-linear-gradient(0deg, transparent 0 76px, rgba(103,151,211,.12) 77px 78px), linear-gradient(90deg, rgba(30,171,145,.2), transparent 34%, rgba(67,96,181,.2) 70%, rgba(180,82,146,.1)), linear-gradient(145deg, #061517, #0a2828 47%, #17192d); }
.setup-page[data-external-theme='dark'] .console-header { background:rgba(7,25,32,.36); border-color:rgba(206,255,245,.18); backdrop-filter:blur(28px) saturate(1.45); -webkit-backdrop-filter:blur(28px) saturate(1.45); box-shadow:0 10px 28px rgba(0,0,0,.32), inset 0 1px 0 rgba(226,255,250,.16), inset 0 0 0 1px rgba(220,250,245,.1); }
.setup-page[data-external-theme='dark'] :deep(.el-button) { color:#d8fffa; background:rgba(191,255,241,.08); border-color:rgba(208,255,248,.22); box-shadow:inset 0 1px 0 rgba(225,255,250,.18), inset 0 -1px rgba(0,0,0,.26), 0 5px 14px rgba(0,0,0,.22); }
.setup-page[data-external-theme='dark'] :deep(.el-button:hover) { color:#f4fffd; background:rgba(194,255,244,.18); border-color:rgba(218,255,250,.62); }
.setup-page[data-external-theme='dark'] :deep(.el-button--primary) { border-color:rgba(175,255,237,.54); background:linear-gradient(135deg, rgba(14,191,166,.96), rgba(22,99,157,.92)); color:#fff; }
.setup-page[data-external-theme='dark'] .console-hero { background:linear-gradient(132deg, rgba(7,55,61,.5), rgba(8,31,43,.46)) !important; border-color:rgba(217,255,249,.22) !important; box-shadow:0 0 0 1px rgba(126,250,228,.03), 0 28px 56px rgba(0,0,0,.55), inset 0 0 0 1px rgba(220,250,245,.12), inset 0 1px 0 rgba(220,250,245,.2), inset 0 -1px rgba(8,61,73,.4) !important; }
.setup-page[data-external-theme='dark'] .hero-band { background: linear-gradient(108deg, rgba(8,30,52,0) 0%, rgba(160,242,236,.36) 28%, rgba(78,176,250,.22) 48%, rgba(40,108,200,.2) 60%, rgba(150,232,242,.28) 80%, rgba(8,30,52,0) 100%), radial-gradient(48% 70% at 50% 118%, rgba(20,68,146,.34), transparent 72%); opacity:.7; }
.setup-page[data-external-theme='dark'] .hero-specular { background: radial-gradient(78% 18% at 50% -8%, rgba(232,255,251,.62) 0%, rgba(178,238,230,.18) 28%, rgba(255,255,255,0) 60%), radial-gradient(36% 14% at 24% 0%, rgba(198,244,236,.32), rgba(255,255,255,0) 64%); opacity:.6; }
.setup-page[data-external-theme='dark'] .hero-rim { background: linear-gradient(145deg, rgba(232,255,251,.62) 0%, rgba(120,216,206,.42) 22%, rgba(98,158,212,.22) 50%, rgba(186,212,232,.38) 76%, rgba(240,255,253,.6) 100%); opacity:.66; }
.setup-page[data-external-theme='dark'].webgl-glass-active .console-hero { background:transparent !important; border-color:transparent !important; box-shadow:none !important; }
.setup-page[data-external-theme='dark'] .console-hero__intro h2,
.setup-page[data-external-theme='dark'] .console-hero__head p { color:#dcf2ee !important; text-shadow:0 1px 2px rgba(0,0,0,.5); }
.setup-page[data-external-theme='dark'] .hero-guide__kicker { color: #98d5ca; }
.setup-page[data-external-theme='dark'] .hero-guide h2 { color: #f4fffd; text-shadow: 0 1px 2px rgba(0,0,0,.5); }
.setup-page[data-external-theme='dark'] .hero-tag { background: rgba(120,225,155,.18); color: #9ff4bf; border-color: rgba(120,225,155,.34); }
.setup-page[data-external-theme='dark'] .hero-guide p { color: #b6d3cd; }
.setup-page[data-external-theme='dark'] .hero-metrics { border-left-color: rgba(204,255,247,.18); }
.setup-page[data-external-theme='dark'] .metric-tile { border-color: rgba(204,255,247,.16); }
.setup-page[data-external-theme='dark'] .metric-tile span { color: #98c7bd; }
.setup-page[data-external-theme='dark'] .metric-tile strong { color: #f4fffd; }
.setup-page[data-external-theme='dark'] .metric-tile em { color: #8fb0aa; }
.setup-page[data-external-theme='dark'] .metric-tile[data-state='ok'] span,
.setup-page[data-external-theme='dark'] .metric-tile[data-state='ok'] strong { color: #9ff4bf; }
.setup-page[data-external-theme='dark'] .metric-tile[data-state='warn'] span,
.setup-page[data-external-theme='dark'] .metric-tile[data-state='warn'] strong { color: #ffd591; }
.setup-page[data-external-theme='dark'] .metric-tile[data-state='ok']::before { background: #6ee7b9; box-shadow: 0 0 6px rgba(110,231,185,.5); }
.setup-page[data-external-theme='dark'] .metric-tile[data-state='warn']::before { background: #f3b65c; box-shadow: 0 0 6px rgba(243,182,92,.5); }
.setup-page[data-external-theme='dark'] .console-card,
.setup-page[data-external-theme='dark'] .setup-provision { background:rgba(8,33,39,.48); border-color:rgba(202,255,246,.22); box-shadow:0 16px 34px rgba(0,0,0,.3), inset 0 1px rgba(225,255,250,.14); }
.setup-page[data-external-theme='dark'] .console-card--device-session { background:rgba(3,32,40,.48); border-color:rgba(202,255,246,.18); box-shadow:0 0 0 1px rgba(125,255,231,.03), 0 24px 48px rgba(0,0,0,.5), inset 0 0 0 1px rgba(220,250,245,.12), inset 0 1px 0 rgba(220,250,245,.18), inset 0 -1px rgba(5,54,68,.5); }
.setup-page[data-external-theme='dark'] .console-card--bridge { background:rgba(3,30,40,.46); border-color:rgba(202,255,246,.16); box-shadow:0 0 0 1px rgba(125,255,231,.03), 0 24px 48px rgba(0,0,0,.48), inset 0 0 0 1px rgba(220,250,245,.12), inset 0 1px 0 rgba(220,250,245,.18), inset 0 -1px rgba(5,54,68,.48); }
.setup-page[data-external-theme='dark'] .console-card__eyebrow { color:#7cf0d6; }
.setup-page[data-external-theme='dark'] .device-identity .mono,
.setup-page[data-external-theme='dark'] .model-form :deep(.el-input__wrapper),
.setup-page[data-external-theme='dark'] .model-form :deep(.el-select__wrapper) { color:var(--ink); background:rgba(0,0,0,.22); box-shadow:0 0 0 1px rgba(255,255,255,.16) inset, 0 3px 10px rgba(0,0,0,.16); }
.model-candidates { display:flex; flex-wrap:wrap; gap:6px; margin-top:6px; }
.model-chip {
  font-size: 12px;
  line-height: 1;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255,255,255,.6);
  background: rgba(255,255,255,.5);
  color: var(--ink, #2c4950);
  cursor: pointer;
  transition: background .12s ease, border-color .12s ease, transform .12s ease;
  font-family: inherit;
}
.model-chip:hover { background: rgba(255,255,255,.75); border-color: rgba(255,255,255,.85); }
.model-chip.active { background: linear-gradient(180deg, rgba(58,141,184,.95), rgba(40,108,148,.95)); color: #fff; border-color: rgba(58,141,184,.6); }
.setup-page[data-external-theme='dark'] .model-chip { background: rgba(255,255,255,.08); color: #e9eef2; border-color: rgba(255,255,255,.18); }
.setup-page[data-external-theme='dark'] .model-chip:hover { background: rgba(255,255,255,.16); }


.setup-page[data-external-theme='dark'] .bridge-section__title { color:#9ed5ca; }
.setup-page[data-external-theme='dark'] .bridge-section__hint { color:#a7c2bd; }
.setup-page[data-external-theme='dark'] .bridge-divider { background:linear-gradient(90deg, transparent, rgba(202,255,246,.18) 14%, rgba(202,255,246,.18) 86%, transparent); }
.setup-page[data-external-theme='dark'] .bridge-section__actions--row { border-top-color:rgba(202,255,246,.14); }
.setup-page[data-external-theme='dark'] .console-header__eyebrow,
.setup-page[data-external-theme='dark'] .console-hero__kicker { color:#98d5ca; }
.setup-page[data-external-theme='dark'] :deep(.el-button--primary) { box-shadow:0 0 0 1px rgba(158,255,237,.12), 0 10px 20px rgba(0,0,0,.3), inset 0 1px 0 rgba(238,255,252,.32), inset 0 -1px rgba(0,25,37,.35); }
.setup-page[data-external-theme='dark'] :deep(.el-button--primary:hover) { color:#fff; background:linear-gradient(135deg, rgba(18,205,179,.98), rgba(22,111,168,.94)); }
.setup-page[data-external-theme='dark'] .console-hero::before { background:radial-gradient(280px circle at var(--glass-light-x) var(--glass-light-y), rgba(194,255,244,.38), rgba(75,229,206,.16) 30%, transparent 70%); }

.setup-page[data-external-theme='dark'] .console-hero__guide { background:linear-gradient(105deg, rgba(2,30,38,.74), rgba(5,42,49,.54)); backdrop-filter:blur(11px) saturate(1.22); -webkit-backdrop-filter:blur(11px) saturate(1.22); }
.setup-page[data-external-theme='dark'].webgl-glass-active .console-hero__guide { background:linear-gradient(105deg, rgba(2,30,38,.2), rgba(5,42,49,.08)); backdrop-filter:none; -webkit-backdrop-filter:none; }
.setup-page[data-external-theme='dark'] .console-hero :deep(.el-tag) { background:rgba(190,255,243,.1); border-color:rgba(201,255,247,.42); }
.setup-page[data-external-theme='dark'] .setup-provision { background:rgba(3,31,40,.12); border-color:rgba(202,255,246,.16); box-shadow:0 0 0 1px rgba(125,255,231,.03), 0 20px 44px rgba(0,0,0,.4), inset 0 0 0 1px rgba(220,250,245,.1), inset 0 1px 0 rgba(238,255,252,.16); }
.setup-page[data-external-theme='dark'] .console-card--device-session,
.setup-page[data-external-theme='dark'] .console-card--bridge { backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); -webkit-backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); }
.setup-page[data-external-theme='dark'] .console-card--device-session::before { opacity:.84; }
.setup-page[data-external-theme='dark'] .console-card--bridge::before { opacity:.74; }
.setup-page[data-external-theme='dark'] .device-mode-chip { background: rgba(255, 255, 255, .05); color: #c4dad4; border-color: rgba(204, 255, 247, .18); }
.setup-page[data-external-theme='dark'] .device-mode-chip[data-state='on'] { background: rgba(120, 225, 155, .16); color: #9ff4bf; border-color: rgba(120, 225, 155, .36); }
.setup-page[data-external-theme='dark'] .device-mode-chip[data-state='info'] { background: rgba(120, 158, 200, .16); color: #b5d2f1; border-color: rgba(120, 158, 200, .32); }

/* Dark theme equivalents for the new layout pieces. */
.setup-page[data-external-theme='dark'] .console-card--model { background:rgba(3,30,40,.46) !important; border-color:rgba(202,255,246,.16); box-shadow:0 0 0 1px rgba(125,255,231,.03), 0 24px 48px rgba(0,0,0,.48), inset 0 0 0 1px rgba(220,250,245,.12), inset 0 1px 0 rgba(220,250,245,.18), inset 0 -1px rgba(5,54,68,.48); }
.setup-page[data-external-theme='dark'] .console-card--model::before { opacity:.74; }
.setup-page[data-external-theme='dark'] .console-card--bridge,
.setup-page[data-external-theme='dark'] .console-card--model { backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); -webkit-backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); }
.setup-page[data-external-theme='dark'] .transport-hint { color:#9eb6b1; }

.setup-page[data-external-theme='light'] {
  /* Same glass-style vocabulary as the base, just a touch warmer and crisper
     so an external "light" theme still reads as a brighter plane. */
  --ink: #17313b;
  --muted: #5e7580;
  --line: rgba(255, 255, 255, .5);
  --paper: rgba(255, 255, 255, .62);
  --soft: rgba(239, 247, 248, .72);
  --accent: #087b75;
  color: var(--ink);
  background:
    radial-gradient(60% 50% at 4% 6%, rgba(255, 188, 165, .44) 0%, rgba(255, 188, 165, 0) 62%),
    radial-gradient(56% 50% at 96% 4%, rgba(140, 218, 208, .42) 0%, rgba(140, 218, 208, 0) 62%),
    radial-gradient(52% 48% at 6% 96%, rgba(192, 178, 232, .34) 0%, rgba(192, 178, 232, 0) 62%),
    radial-gradient(60% 54% at 96% 96%, rgba(255, 210, 145, .36) 0%, rgba(255, 210, 145, 0) 62%),
    linear-gradient(180deg, #f1f4f9 0%, #eceff4 45%, #e3e7ee 100%);
  border-color: rgba(255,255,255,.5);
}

.setup-page[data-external-theme='light']::before,
.setup-page[data-external-theme='light']::after { display:block; }
.setup-page[data-external-theme='light'] .console-header { background:rgba(255,255,255,.48); border-color:rgba(255,255,255,.52); box-shadow:0 10px 24px rgba(50,82,94,.1), inset 0 0 0 1px rgba(255,255,255,.22), inset 0 1px 0 rgba(255,255,255,.38); }
.setup-page[data-external-theme='light'] :deep(.el-button) { color:#294954; background:rgba(255,255,255,.48); border-color:rgba(255,255,255,.92); }
.setup-page[data-external-theme='light'] .console-hero { background:rgba(255,255,255,.48); border-color:rgba(255,255,255,.48); box-shadow:0 24px 52px rgba(45,69,84,.16), inset 0 0 0 1px rgba(255,255,255,.26), inset 0 1px 0 rgba(255,255,255,.4), inset 0 -1px rgba(72,106,119,.12); }
.setup-page[data-external-theme='light'].webgl-glass-active .console-hero { background:transparent; border-color:transparent; box-shadow:none; }
.setup-page[data-external-theme='light'] .console-hero__guide { background:rgba(255,255,255,.18); }
.setup-page[data-external-theme='light'].webgl-glass-active .console-hero__guide { background:rgba(255,255,255,.07); }
.setup-page[data-external-theme='light'] .console-hero__intro h2 { color:#17313b; text-shadow:0 1px rgba(255,255,255,.68); }
.setup-page[data-external-theme='light'] .console-hero__head p { color:#365560; }
.setup-page[data-external-theme='light'] .hero-guide h2 { color: #17313b; }
.setup-page[data-external-theme='light'] .hero-guide p { color: #365560; }
.setup-page[data-external-theme='light'] .hero-metrics { border-left-color: rgba(118,138,148,.22); }
.setup-page[data-external-theme='light'] .metric-tile { border-color: rgba(118,138,148,.22); }
.setup-page[data-external-theme='light'] .metric-tile span { color: #4a626a; }
.setup-page[data-external-theme='light'] .metric-tile strong { color: #17313b; }
.setup-page[data-external-theme='light'] .metric-tile em { color: #5e7580; }
.setup-page[data-external-theme='light'] .console-card,
.setup-page[data-external-theme='light'] .setup-provision { background:rgba(255,255,255,.6); border-color:rgba(255,255,255,.5); box-shadow:0 16px 34px rgba(52,79,88,.1), inset 0 0 0 1px rgba(255,255,255,.22), inset 0 1px 0 rgba(255,255,255,.4); }
.setup-page[data-external-theme='light'] .console-card--bridge { background:linear-gradient(142deg, rgba(255,255,255,.26), transparent 42%), rgba(255,255,255,.6); }
</style>
