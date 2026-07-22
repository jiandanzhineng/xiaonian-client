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
        <div class="console-hero__guide">
          <div class="console-hero__kicker">当前状态</div>
          <div class="console-hero__headline">
            <h2>{{ currentGuide.title }}</h2>
            <el-tag :type="currentGuide.tone" effect="plain" round>{{ currentGuide.status }}</el-tag>
          </div>
          <p>{{ currentGuide.description }}</p>
          <div class="console-actions">
            <el-button type="primary" :loading="guideBusy" @click="runCurrentGuideAction">{{ currentGuide.primaryLabel }}</el-button>
            <el-button v-if="currentGuide.secondaryLabel" @click="runCurrentGuideSecondaryAction">{{ currentGuide.secondaryLabel }}</el-button>
          </div>
        </div>
        <div class="console-hero__metrics">
          <div v-for="item in heroMetrics" :key="item.label" class="metric-tile" :data-tone="item.tone">
            <span>{{ item.label }}</span>
            <strong>{{ item.value }}</strong>
          </div>
        </div>
      </section>
    </div>

    <SetupFlowCard :current-step="currentFlowStep" class="setup-flow" />

    <section v-if="provisionExpanded" id="provision-flow" class="setup-provision">
      <ProvisionWizardView
        embedded
        :theme="effectiveTheme"
        @collapse="closeProvision"
        @provisioned="handleProvisioned"
        @return-to-access="handleProvisioned"
      />
    </section>

    <main class="console-grid">
      <div class="liquid-scene liquid-scene--grid" aria-hidden="true"></div>
      <section id="device-check-card" class="console-card console-card--device-session">
        <div class="console-card__head">
          <div>
            <div class="console-card__eyebrow">REAL DEVICE</div>
            <h2>当前真机</h2>
          </div>
          <el-tag :type="recommendedDevice?.connected ? 'success' : 'warning'" effect="plain" round>
            {{ recommendedDevice?.connected ? '在线' : '未接入' }}
          </el-tag>
        </div>

        <template v-if="recommendedDevice">
          <div class="device-identity">
            <div>
              <strong>{{ recommendedDevice.name }}</strong>
              <span class="mono">{{ recommendedDevice.id }}</span>
            </div>
            <span class="device-identity__type">{{ recommendedDevice.type || '未知型号' }}</span>
          </div>
          <div class="device-stat-row">
            <span>连接 <strong>{{ recommendedDevice.transport || 'MQTT' }}</strong></span>
            <span>上报 <strong>{{ recommendedDevice.preview?.report_delay_ms ?? '—' }} ms</strong></span>
            <span>在线 <strong>{{ onlineCount }} 台</strong></span>
          </div>

          <div class="device-session__test">
            <div>
              <div class="console-card__eyebrow">DEVICE CHECK</div>
              <h3>真机联调</h3>
              <p>低风险短脉冲会自动回停；停止指令可单独验证。</p>
            </div>
            <div class="console-actions">
              <el-button type="primary" :loading="busy === 'test-pulse'" @click="testPulse">低风险测试</el-button>
              <el-button type="danger" plain :loading="busy === 'stop'" @click="stopAll">立即停止</el-button>
            </div>
          </div>

          <div class="console-actions console-actions--bottom">
            <el-button @click="openProvision">重新配网</el-button>
            <el-button @click="router.push('/devices')">设备管理</el-button>
          </div>
        </template>
        <div v-else class="empty-state empty-state--onboarding">
          <strong>还没有可控真机</strong>
          <p>新设备先在本页完成首次接入。设备上线后会自动回到这里，继续真机联调和剧情桥接。</p>
          <div class="console-actions">
            <el-button type="primary" @click="openProvision">开始首次接入</el-button>
            <el-button :loading="loading" @click="refreshAll">刷新状态</el-button>
          </div>
        </div>
      </section>

      <section id="bridge-config-card" class="console-card console-card--bridge">
        <div class="console-card__head">
          <div>
            <div class="console-card__eyebrow">SILLYTAVERN BRIDGE</div>
            <h2>剧情桥接与模型</h2>
          </div>
          <el-tag :type="readiness.bridgeConfigured && readiness.bridgeEnabled ? 'success' : 'warning'" effect="plain" round>
            {{ readiness.bridgeConfigured && readiness.bridgeEnabled ? '已对齐' : '待配置' }}
          </el-tag>
        </div>

        <div class="bridge-facts">
          <div><span>桥接</span><strong>{{ bridgeStatus.enabled ? '已启用' : '未启用' }}</strong></div>
          <div><span>控制目标</span><strong class="mono">{{ bridgeSettings.defaultDeviceId || '—' }}</strong></div>
          <div><span>网关</span><strong :class="{ mono: true }">{{ bridgeSettings.gatewayUrl || '—' }}</strong></div>
          <div><span>插件</span><strong>{{ bridgeDoctor.ok ? '检查通过' : '需要处理' }}</strong></div>
        </div>

        <div class="console-actions console-actions--bottom">
          <el-button v-if="!readiness.serverPluginsEnabled" :loading="busy === 'enable-plugins'" @click="enableServerPlugins">启用插件</el-button>
          <el-button type="primary" :disabled="!recommendedDevice" :loading="busy === 'apply-bridge-enabled'" @click="applyBridge(true)">写入并启用</el-button>
        </div>

        <section class="bridge-model setup-anchor" id="ai-config-card">
          <div class="bridge-model__head">
            <div>
              <div class="console-card__eyebrow">STORY MODEL</div>
              <h3>剧情模型</h3>
            </div>
            <el-tag :type="aiConfigTagType" effect="plain" round>{{ aiConfigStatusText }}</el-tag>
          </div>
          <div class="model-form">
            <el-select v-model="aiForm.provider" aria-label="模型服务" @change="onAiProviderChange">
              <el-option v-for="item in aiProviderOptions" :key="item.id" :label="item.label" :value="item.id" />
            </el-select>
            <el-input v-model="aiForm.model" :placeholder="selectedAiProvider.defaultModel || '模型名称'" @input="markAiDirty" />
            <el-input v-model="aiForm.apiKey" type="password" show-password placeholder="API Key" @input="markAiDirty" />
            <el-input v-if="selectedAiProvider.baseUrlField" v-model="aiForm.baseUrl" placeholder="兼容接口地址" @input="markAiDirty" />
          </div>
          <div class="model-footer">
            <span>{{ aiConfig.apiKeySaved ? '密钥已安全保存' : '填写密钥后保存' }}</span>
            <div class="console-actions">
              <el-button type="primary" :loading="busy === 'save-ai'" @click="saveAiConfig">保存配置</el-button>
              <el-button @click="syncAiFormFromSummary(true)">读取</el-button>
            </div>
          </div>
        </section>
      </section>
    </main>

    <div class="setup-info-grid">
      <SetupTransportCard />
      <SetupInstallCard />
    </div>

    <SetupFaqCard class="setup-faq" />

    <details class="console-details">
      <summary>运行细节与安装检查</summary>
      <div class="details-grid">
        <div v-for="item in gatewayFacts" :key="item.label" class="detail-item">
          <span>{{ item.label }}</span><strong :class="{ mono: item.mono }">{{ item.value }}</strong>
        </div>
        <div v-for="item in bridgeInstallFacts" :key="item.label" class="detail-item">
          <span>{{ item.label }}</span><strong :class="{ mono: item.mono }">{{ item.value }}</strong>
        </div>
      </div>
      <div v-if="bridgeDoctor.checks?.length" class="checks-row">
        <el-tag v-for="c in bridgeDoctor.checks" :key="c.name" size="small" :type="c.ok ? 'success' : 'danger'" effect="plain" round>{{ c.name }}</el-tag>
      </div>
    </details>
  </div>
</template>

<script setup lang="ts">
import { LiquidGlass } from '@ybouane/liquidglass'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import ProvisionWizardView from './ProvisionWizardView.vue'
import SetupFlowCard from '../components/setup/SetupFlowCard.vue'
import SetupTransportCard from '../components/setup/SetupTransportCard.vue'
import SetupInstallCard from '../components/setup/SetupInstallCard.vue'
import SetupFaqCard from '../components/setup/SetupFaqCard.vue'

const router = useRouter()
const route = useRoute()

const summary = ref<any>(null)
const loading = ref(false)
const fixLoading = ref(false)
const guideBusy = ref(false)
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
  { id: 'openai', label: 'OpenAI', defaultModel: 'gpt-4-turbo', baseUrlField: '', keyOptional: false },
  { id: 'openrouter', label: 'OpenRouter', defaultModel: 'openrouter/auto', baseUrlField: '', keyOptional: false },
  { id: 'deepseek', label: 'DeepSeek', defaultModel: 'deepseek-v4-flash', baseUrlField: '', keyOptional: false },
  { id: 'siliconflow', label: 'SiliconFlow', defaultModel: 'deepseek-ai/DeepSeek-V3', baseUrlField: '', keyOptional: false },
  { id: 'aimlapi', label: 'AIMLAPI', defaultModel: 'chatgpt-4o-latest', baseUrlField: '', keyOptional: false },
  { id: 'xai', label: 'xAI', defaultModel: 'grok-3-beta', baseUrlField: '', keyOptional: false },
  { id: 'custom', label: '自定义兼容接口', defaultModel: '', baseUrlField: 'custom_url', keyOptional: true },
]

const readiness = computed(() => summary.value?.readiness || {})
const recommendedDevice = computed(() => summary.value?.recommendedDevice || null)
const devices = computed(() => summary.value?.devices || [])
const onlineCount = computed(() => devices.value.filter((d: any) => d.connected).length)
const bridge = computed(() => summary.value?.bridge || {})
const bridgeSettings = computed(() => bridge.value?.settings?.settings || {})
const bridgeStatus = computed(() => bridge.value?.status || {})
const bridgeDoctor = computed(() => bridge.value?.doctor || {})
const auditPass = computed(() => String(bridge.value?.audit?.overall || '').toLowerCase() === 'pass')
const ctx = computed(() => summary.value?.context || {})
const aiConfig = computed(() => summary.value?.aiConfig || {})
const currentWifi = computed(() => ctx.value?.network?.currentWifi?.ssid || '')
const bleProvisionAvailable = computed(() => !!ctx.value?.ble?.enabled)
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
const selectedAiProvider = computed(() =>
  aiProviderOptions.value.find((item: any) => item.id === aiForm.provider) || aiProviderOptions.value[0] || AI_PROVIDER_FALLBACKS[0],
)
const aiCurrentProviderLabel = computed(() => String(aiConfig.value?.providerLabel || selectedAiProvider.value?.label || 'OpenAI'))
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

const heroMetrics = computed(() => [
  {
    label: '在线设备',
    value: `${onlineCount.value} 台`,
    tone: onlineCount.value > 0 ? 'ok' : 'warn',
  },
  {
    label: '桥接状态',
    value: readiness.value.bridgeReachable ? '可用' : '待完成',
    tone: readiness.value.bridgeReachable ? 'ok' : 'warn',
  },
  {
    label: '真机验证',
    value: readiness.value.strictAuditPass ? '通过' : '待验证',
    tone: readiness.value.strictAuditPass ? 'ok' : 'warn',
  },
  {
    label: '剧情模型',
    value: aiConfigReady.value ? '已配置' : '待填写',
    tone: aiConfigReady.value ? 'ok' : 'neutral',
  },
])
const heroContextItems = computed(() => [
  { label: '当前 Wi-Fi', value: currentWifi.value || '未识别', mono: false },
  { label: '网关地址', value: summary.value?.gatewayBaseUrl || '—', mono: true },
  { label: '默认设备', value: recommendedDevice.value?.id || '待选择', mono: true },
])
const gatewayFacts = computed(() => [
  {
    label: 'MQTT 服务',
    value: ctx.value?.mqtt?.broker?.running
      ? '本机托管'
      : (ctx.value?.mqtt?.client?.connected ? '已连接' : '未连接'),
    mono: false,
  },
  { label: '局域网发现', value: ctx.value?.mdns?.running ? '已发布' : '未发布', mono: false },
  { label: '当前 Wi-Fi', value: currentWifi.value || '—', mono: false },
  { label: '网关地址', value: summary.value?.gatewayBaseUrl || '—', mono: true },
])
const bridgeOverviewItems = computed(() => [
  {
    label: '桥接状态',
    value: bridgeStatus.value.enabled === true ? '已启用' : '未启用',
    tone: bridgeStatus.value.enabled === true ? 'ok' : 'warn',
    mono: false,
  },
  {
    label: '默认设备',
    value: bridgeSettings.value.defaultDeviceId || '—',
    tone: bridgeSettings.value.defaultDeviceId ? 'neutral' : 'warn',
    mono: true,
  },
  {
    label: '剧情模型',
    value: aiConfigStatusText.value,
    tone: aiConfigReady.value ? 'ok' : 'warn',
    mono: false,
  },
  {
    label: '交付检查',
    value: auditPass.value ? '通过' : '未通过',
    tone: auditPass.value ? 'ok' : 'warn',
    mono: false,
  },
])
const bridgeInstallFacts = computed(() => [
  { label: 'SillyTavern 目录', value: bridge.value?.sillyTavern?.dir || '未检测到', mono: true },
  { label: '服务端插件支持', value: bridge.value?.sillyTavern?.serverPlugins?.enabled ? '已开启' : '未开启', mono: false },
  { label: '桥接服务文件', value: bridge.value?.sillyTavern?.pluginFiles?.server ? '已就位' : '未找到', mono: false },
  { label: '界面扩展文件', value: bridge.value?.sillyTavern?.pluginFiles?.ui ? '已就位' : '未找到', mono: false },
  { label: '桥接接口', value: bridge.value?.bridgeBaseUrl || '—', mono: true },
])
const bridgeRuntimeFacts = computed(() => [
  { label: '网关地址', value: bridgeSettings.value.gatewayUrl || '未写入', mono: true },
  { label: '默认设备', value: bridgeSettings.value.defaultDeviceId || '—', mono: true },
  { label: '桥接状态', value: bridgeStatus.value.enabled === true ? '启用' : '关闭', mono: false },
  { label: '剧情模型', value: aiConfigReady.value ? '已保存，可直接联动' : '待填写，可在下方直接配置', mono: false },
  { label: '安装检查', value: bridgeDoctor.value.ok ? '通过' : '未通过', mono: false },
  { label: '交付检查', value: auditPass.value ? '通过' : '未通过', mono: false },
])

const dashboardSummary = computed(() => {
  if (readiness.value.installReadyWithoutModel) {
    return aiConfigReady.value
      ? '设备接入、桥接、真机测试和剧情模型配置均已就绪，可以直接开始剧情联动。'
      : '设备接入、桥接和真机测试已经准备完成，下一步补充剧情模型连接信息即可。'
  }
  const p: string[] = []
  if (readiness.value.gatewayReady) p.push('网关已准备')
  if (readiness.value.deviceReady) p.push(`真机 ×${onlineCount.value}`)
  if (readiness.value.bridgeReachable) p.push('桥接可用')
  if (p.length) return `${p.join(' · ')}，继续按下方提示完成剩余步骤。`
  return '从这里完成设备接入、桥接配置和真机测试；如果还没有在线设备，请先做首次配网。'
})

const currentGuide = computed(() => {
  if (!readiness.value.deviceReady) {
    return {
      tone: bleProvisionAvailable.value ? 'warning' : 'danger',
      status: bleProvisionAvailable.value ? '需要接入设备' : '需要一台在线设备',
      title: bleProvisionAvailable.value ? '先把设备接入到当前电脑' : '先让设备出现在设备列表里',
      description: bleProvisionAvailable.value
        ? `现在还没有检测到可用设备。请前往首次配网，把蓝灯设备接入${currentWifi.value ? `当前 Wi‑Fi（${currentWifi.value}）` : '当前 Wi‑Fi'}，接入成功后再回来继续。`
        : '当前这台电脑无法直接完成蓝牙首配，请先在支持 BLE 的环境完成接入，或确认设备已经通过 MQTT 上线。',
      primaryLabel: '开始首次接入',
      primaryAction: 'goto-provision',
      secondaryLabel: '刷新状态',
      secondaryAction: 'refresh',
    }
  }

  if (!readiness.value.gatewayReady) {
    return {
      tone: 'warning',
      status: '需要准备网关',
      title: '先把电脑端网关准备好',
      description: '设备已经在线，接下来只要把本机的 MQTT 与局域网发现服务准备好，酒馆桥接就能继续。',
      primaryLabel: '准备网关服务',
      primaryAction: 'prepare-gateway',
      secondaryLabel: '打开网络设置',
      secondaryAction: 'goto-network',
    }
  }

  if (!readiness.value.serverPluginsEnabled) {
    return {
      tone: 'warning',
      status: '需要开启插件支持',
      title: '先开启酒馆的服务端插件支持',
      description: '桥接文件已经放到位，但酒馆还没有打开服务端插件支持。开启后就能继续写入桥接配置。',
      primaryLabel: '查看剧情桥接',
      primaryAction: 'focus-bridge-config',
      secondaryLabel: '刷新状态',
      secondaryAction: 'refresh',
    }
  }

  if (!readiness.value.bridgeConfigured || !readiness.value.bridgeEnabled || !readiness.value.reportingReady) {
    return {
      tone: 'warning',
      status: '需要写入桥接',
      title: '把当前设备设为酒馆默认控制目标',
      description: '现在需要把网关地址、默认设备和自动上报策略一起写入，让剧情控制可以直接落到这台真机上。',
      primaryLabel: '查看剧情桥接',
      primaryAction: 'focus-bridge-config',
      secondaryLabel: '刷新状态',
      secondaryAction: 'refresh',
    }
  }

  if (!readiness.value.strictAuditPass) {
    return {
      tone: 'warning',
      status: '待完成验证',
      title: '真机联调尚未完成',
      description: '在下方联调区执行一次低风险测试，并单独确认停止指令生效。',
      primaryLabel: '查看真机联调',
      primaryAction: 'focus-device-check',
      secondaryLabel: '刷新状态',
      secondaryAction: 'refresh',
    }
  }

  if (!aiConfigReady.value) {
    return {
      tone: 'warning',
      status: '需要配置剧情模型',
      title: '补充剧情模型连接信息',
      description: '设备链路已经就绪。请在下方填写模型服务、模型名称和 API Key，保存后会自动同步到酒馆。',
      primaryLabel: '填写 AI 配置',
      primaryAction: 'focus-ai-config',
      secondaryLabel: '打开酒馆高级设置',
      secondaryAction: 'open-sillytavern',
    }
  }

  return {
    tone: 'success',
    status: '可以开始剧情联动',
    title: '设备与剧情模型都已就绪',
    description: '现在可以直接打开酒馆开始对话。如需微调预设或高级参数，再到酒馆里继续调整即可。',
    primaryLabel: '打开酒馆',
    primaryAction: 'open-sillytavern',
    secondaryLabel: '刷新状态',
    secondaryAction: 'refresh',
  }
})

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
  aiForm.model = String(providerMeta?.defaultModel || '')
  aiForm.baseUrl = providerMeta?.baseUrlField ? aiForm.baseUrl : ''
  markAiDirty()
}

function scrollToAiConfig() {
  document.getElementById('ai-config-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function scrollToDeviceCheck() {
  document.getElementById('device-check-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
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
  scrollToSection('device-check-card')
}

async function refreshAll(silent = false, forceAiSync = false) {
  loading.value = true
  if (!silent) pageError.value = ''
  try {
    summary.value = await fetchJson('/api/onboarding/summary')
    syncAiFormFromSummary(forceAiSync)
    if (!silent) setNotice('状态已更新。', 'success')
  } catch (e: any) {
    pageError.value = e?.message || '加载失败'
  } finally {
    loading.value = false
  }
}

function liquidGlassConfig(options: Record<string, number>) {
  return JSON.stringify({
    blurAmount: 0.04,
    refraction: 0.9,
    chromAberration: 0.045,
    edgeHighlight: 0.62,
    specular: 0.68,
    fresnel: 0.98,
    distortion: 0.004,
    cornerRadius: 8,
    zRadius: 22,
    opacity: 0.98,
    saturation: 0.12,
    tintStrength: 0.06,
    brightness: 0.06,
    shadowOpacity: 0.36,
    shadowSpread: 18,
    shadowOffsetY: 8,
    ...options,
  })
}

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
    heroRef.value.style.setProperty('--glass-light-x', `${pendingHeroPointer.x.toFixed(1)}%`)
    heroRef.value.style.setProperty('--glass-light-y', `${pendingHeroPointer.y.toFixed(1)}%`)
    heroRef.value.style.setProperty('--glass-light-opacity', '1')
  })
}

function resetHeroPointer() {
  pendingHeroPointer = null
  if (heroPointerFrame !== null) {
    window.cancelAnimationFrame(heroPointerFrame)
    heroPointerFrame = null
  }
  heroRef.value?.style.setProperty('--glass-light-opacity', '.42')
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
        blurAmount: 0.03,
        refraction: 1.02,
        chromAberration: 0.055,
        edgeHighlight: 0.78,
        specular: 0.84,
        fresnel: 1,
        saturation: 0.24,
        brightness: 0.16,
        shadowOpacity: 0.5,
      }
    : {
        blurAmount: 0.05,
        refraction: 0.9,
        edgeHighlight: 0.64,
        specular: 0.7,
        saturation: 0.1,
        brightness: 0.04,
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

async function run(key: string, fn: () => Promise<any>, okMsg: string | ((result: any) => string)) {
  busy.value = key
  notice.value = { text: '', type: 'info' }
  pageError.value = ''
  try {
    const result = await fn()
    const message = typeof okMsg === 'function' ? okMsg(result) : okMsg
    setNotice(message, 'success')
    ElMessage.success(message)
    await refreshAll(true)
  } catch (e: any) {
    setNotice(e?.message || '失败', 'error')
    ElMessage.error(e?.message || '失败')
  } finally {
    busy.value = ''
  }
}

const prepareGateway = () => run('prepare-gateway', () => apiPost('/api/onboarding/prepare-gateway', {}), '网关服务已准备完成。')
const enableServerPlugins = () => run('enable-plugins', () => apiPost('/api/onboarding/enable-server-plugins', {}), '酒馆的服务端插件支持已开启。')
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
  () => apiPost('/api/onboarding/bridge/test-pulse', { deviceId: recommendedDevice.value?.id || '' }),
  (result) => `低风险测试已发出，实际链路：${formatDispatchTransport(result)}。`,
)
const stopAll = () => run('stop', () => apiPost('/api/onboarding/bridge/stop', { deviceId: recommendedDevice.value?.id || '' }), '停止指令已发出。')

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

async function dispatchGuideAction(action: string) {
  switch (action) {
    case 'goto-provision':
      await openProvision()
      return
    case 'goto-devices':
      await router.push('/devices')
      return
    case 'goto-network':
      await router.push('/network')
      return
    case 'prepare-gateway':
      await prepareGateway()
      return
    case 'enable-plugins':
      await enableServerPlugins()
      return
    case 'apply-bridge-enabled':
      await applyBridge(true)
      return
    case 'apply-bridge-disabled':
      await applyBridge(false)
      return
    case 'test-pulse':
      await testPulse()
      return
    case 'stop':
      await stopAll()
      return
    case 'focus-ai-config':
      scrollToAiConfig()
      return
    case 'focus-device-check':
      scrollToDeviceCheck()
      return
    case 'focus-device-access':
      if (recommendedDevice.value) scrollToSection('device-check-card')
      else await openProvision()
      return
    case 'focus-bridge-config':
      scrollToSection('bridge-config-card')
      return
    case 'open-sillytavern':
      window.open('http://127.0.0.1:8001/', '_blank', 'noopener')
      return
    case 'refresh':
    default:
      await refreshAll()
  }
}

function openSillyTavern() {
  return dispatchGuideAction('open-sillytavern')
}

async function runCurrentGuideAction() {
  guideBusy.value = true
  try {
    await dispatchGuideAction(currentGuide.value.primaryAction)
  } finally {
    guideBusy.value = false
  }
}

async function runCurrentGuideSecondaryAction() {
  if (!currentGuide.value.secondaryAction) return
  guideBusy.value = true
  try {
    await dispatchGuideAction(currentGuide.value.secondaryAction)
  } finally {
    guideBusy.value = false
  }
}

/** 一键修复：按顺序执行 准备网关 → 应用桥接设置 → 低风险测试 */
async function fixAll() {
  fixLoading.value = true
  pageError.value = ''
  notice.value = { text: '', type: 'info' }

  const steps = [
    { label: '准备网关',  fn: () => apiPost('/api/onboarding/prepare-gateway', {}) },
    { label: '写入桥接',   fn: () => apiPost('/api/onboarding/bridge/apply', { deviceId: recommendedDevice.value?.id || '', enabled: true }) },
    { label: '低风险测试', fn: () => apiPost('/api/onboarding/bridge/test-pulse', { deviceId: recommendedDevice.value?.id || '' }) },
  ]

  const fails: string[] = []
  for (const step of steps) {
    try {
      await step.fn()
    } catch (e: any) {
      fails.push(`${step.label}: ${e?.message || '失败'}`)
    }
  }

  fixLoading.value = false

  if (fails.length) {
    setNotice(fails.join('；'), 'error')
  } else {
    setNotice('基础接入已经处理完成。接下来可在下方补充剧情模型连接信息，或打开酒馆继续细调。', 'success')
    ElMessage.success('基础接入已经处理完成。')
  }

  await refreshAll(true, true)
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
  await initializeLiquidGlass()
  if (route.query.step === 'provision') await openProvision()
  timer = window.setInterval(() => refreshAll(true), 5000)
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
  --line: rgba(255, 255, 255, 0.82);
  --paper: rgba(255, 255, 255, 0.56);
  --soft: rgba(239, 247, 248, 0.66);
  --accent: #087b75;
  width: 100%;
  max-width: 1240px;
  margin: 0 auto;
  padding: 22px 24px 132px;
  box-sizing: border-box;
  color: var(--ink);
  font-family: 'Source Han Sans SC', 'PingFang SC', 'Helvetica Neue', sans-serif;
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background:
    linear-gradient(118deg, rgba(255,255,255,.82) 0 17%, transparent 43%),
    linear-gradient(42deg, rgba(157,218,211,.16) 0 26%, transparent 50%),
    linear-gradient(145deg, #e8f1f5 0%, #f8fbfc 46%, #e7eaf8 100%);
  border: 1px solid rgba(255, 255, 255, 0.86);
  border-radius: 12px;
}

.setup-page::before,
.setup-page::after {
  content: '';
  position: absolute;
  pointer-events: none;
  z-index: -1;
}

.setup-page::before {
  inset:0;
  opacity:.16;
  background:
    repeating-linear-gradient(90deg, transparent 0 74px, rgba(255,255,255,.17) 75px 76px),
    repeating-linear-gradient(0deg, transparent 0 74px, rgba(255,255,255,.13) 75px 76px);
}

.setup-page::after {
  width:62%;
  height:100%;
  top:-44%;
  right:-18%;
  transform:rotate(24deg);
  background:linear-gradient(90deg, transparent, rgba(255,255,255,.62), transparent);
  filter:blur(22px);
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

.setup-page.webgl-glass-active .console-hero::after {
  display:block;
  opacity:.64;
}

.setup-page.webgl-glass-active .console-hero__guide,
.setup-page.webgl-glass-active .metric-tile {
  background:rgba(255,255,255,.07);
  backdrop-filter:none;
  -webkit-backdrop-filter:none;
}

.setup-page.webgl-glass-active .console-hero__headline h2,
.setup-page.webgl-glass-active .metric-tile strong { color:#17313b; text-shadow:0 1px rgba(255,255,255,.68); }
.setup-page.webgl-glass-active .console-hero__guide p { color:#365560; }

.console-header,
.console-header__actions,
.console-hero__headline,
.console-actions,
.console-card__head,
.model-footer,
.device-identity,
.device-stat-row,
.checks-row {
  display: flex;
  align-items: center;
}

.console-header {
  justify-content: space-between;
  min-height: 44px;
  margin-bottom: 16px;
  position: sticky;
  top: 0;
  z-index: 3;
  padding: 10px 12px;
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
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0;
}

.console-header h1 {
  margin: 2px 0 0;
  font-size: 23px;
  line-height: 1.1;
  font-weight: 650;
}

.console-header__actions,
.console-actions,
.checks-row {
  gap: 8px;
  flex-wrap: wrap;
}

.setup-page :deep(.el-button) {
  min-height: 34px;
  border-color: rgba(255, 255, 255, 0.9);
  background: rgba(255, 255, 255, 0.44);
  color: #294954;
  backdrop-filter: blur(16px) saturate(1.3);
  -webkit-backdrop-filter: blur(16px) saturate(1.3);
  box-shadow: inset 0 1px rgba(255,255,255,.82), inset 0 -1px rgba(48, 79, 86, .07), 0 5px 14px rgba(39,68,75,.08);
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
  box-shadow: 0 10px 18px rgba(8, 105, 99, 0.26), inset 0 1px rgba(255,255,255,.32), inset 0 -1px rgba(3,59,55,.15);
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
  --glass-light-opacity: .42;
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(390px, 0.8fr);
  position: relative;
  border: 1px solid rgba(255, 255, 255, 0.88);
  background: rgba(255, 255, 255, 0.5);
  backdrop-filter: blur(28px) saturate(1.45) contrast(1.03) brightness(1.05);
  -webkit-backdrop-filter: blur(28px) saturate(1.45) contrast(1.03) brightness(1.05);
  color: var(--ink);
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 24px 52px rgba(45, 69, 84, 0.14), inset 0 1px rgba(255, 255, 255, 0.94), inset 0 -1px rgba(89, 121, 132, .1);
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

.console-hero::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 3;
  pointer-events: none;
  padding: 1px;
  border-radius: inherit;
  background: conic-gradient(from 205deg at 50% 50%, rgba(255, 232, 209, .72), rgba(185, 219, 255, .58) 15%, rgba(205, 255, 232, .58) 31%, rgba(255, 255, 247, .68) 48%, rgba(249, 206, 239, .52) 66%, rgba(181, 209, 255, .7) 83%, rgba(255, 232, 209, .72));
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  opacity: .72;
  filter: url("#setup-liquid-glass-edge");
}

.console-hero > .console-hero__guide,
.console-hero > .console-hero__metrics { position:relative; z-index:2; }

.console-hero__guide { padding: 24px 26px; background: rgba(255, 255, 255, 0.12); }
.console-hero__kicker { color: #52777a; }
.console-hero__headline { gap: 10px; margin-top: 6px; }
.console-hero__headline h2 { margin: 0; font-size: 20px; line-height: 1.3; font-weight: 650; }
.console-hero__guide p { max-width: 650px; margin: 9px 0 16px; color: #516b77; font-size: 13px; line-height: 1.65; }
.console-hero :deep(.el-tag) { background: rgba(255,255,255,.52); border-color: rgba(255,255,255,.9); backdrop-filter:blur(12px); }

.console-hero__metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-left: 1px solid rgba(255,255,255,.62);
}

.metric-tile { min-height: 80px; padding: 18px; border-bottom: 1px solid rgba(255,255,255,.68); border-right: 1px solid rgba(255,255,255,.68); background:rgba(255,255,255,.16); backdrop-filter:blur(10px); }
.metric-tile:nth-child(2n) { border-right: 0; }
.metric-tile:nth-last-child(-n+2) { border-bottom: 0; }
.metric-tile span { display:block; color:#617983; font-size:12px; }
.metric-tile strong { display:block; margin-top:8px; color:var(--ink); font-size:17px; font-weight:650; }
.metric-tile[data-tone='ok'] { background:rgba(184, 237, 223, .38); }
.metric-tile[data-tone='warn'] { background:rgba(252, 227, 179, .36); }
.metric-tile[data-tone='neutral'] { background:rgba(200, 219, 247, .36); }

.console-grid { display:grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items:stretch; gap:14px; margin-top:14px; }
.setup-provision {
  position:relative;
  z-index:1;
  margin-top:14px;
  padding:20px;
  border:1px solid rgba(255,255,255,.88);
  border-radius:8px;
  background:rgba(255,255,255,.52);
  backdrop-filter:blur(24px) saturate(1.4);
  -webkit-backdrop-filter:blur(24px) saturate(1.4);
  box-shadow:0 18px 42px rgba(42,68,76,.1), inset 0 1px rgba(255,255,255,.9);
}
.console-card { border:1px solid var(--line); border-radius:8px; background:var(--paper); backdrop-filter:blur(22px) saturate(1.28) contrast(1.03); -webkit-backdrop-filter:blur(22px) saturate(1.28) contrast(1.03); padding:20px; box-shadow:0 16px 34px rgba(52, 79, 88, .1), inset 0 1px rgba(255,255,255,.76); }
.console-card__head,
.bridge-model__head { justify-content:space-between; gap:16px; }
.console-card h2 { margin:3px 0 0; font-size:16px; line-height:1.25; font-weight:650; }
.console-card h3 { margin:3px 0 0; font-size:15px; line-height:1.25; font-weight:650; }
.console-card__eyebrow { color:var(--accent); }

/* The physical-device session is the primary interactive glass layer. */
.console-card--device-session {
  position:relative;
  display:flex;
  flex-direction:column;
  overflow:hidden;
  background:
    linear-gradient(116deg, rgba(255,255,255,.25) 0%, rgba(255,255,255,.06) 24%, transparent 53%),
    var(--paper);
  box-shadow:0 20px 42px rgba(52,79,88,.13), inset 0 1px rgba(255,255,255,.85), inset 0 -1px rgba(73,109,116,.12), inset 1px 0 rgba(255,255,255,.12);
}

.console-card--device-session::before,
.console-card--device-session::after {
  content:'';
  position:absolute;
  pointer-events:none;
}

.console-card--device-session::before {
  inset:0;
  z-index:0;
  background:linear-gradient(180deg, rgba(255,255,255,.2), transparent 34%);
  background-repeat:no-repeat;
  opacity:.66;
}

.console-card--device-session::after {
  inset:0;
  z-index:0;
  padding:1px;
  border-radius:inherit;
  background:conic-gradient(from 205deg at 50% 50%, rgba(255,232,209,.62), rgba(185,219,255,.52) 15%, rgba(205,255,232,.52) 31%, rgba(255,255,247,.62) 48%, rgba(249,206,239,.46) 66%, rgba(181,209,255,.64) 83%, rgba(255,232,209,.62));
  -webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;
  mask-composite:exclude;
  filter:none;
}

.console-card--device-session > * { position:relative; z-index:1; }

/* Bridge and model form one continuous story-control surface. */
.console-card--bridge {
  position:relative;
  overflow:hidden;
  background:
    linear-gradient(142deg, rgba(255,255,255,.14), transparent 42%),
    var(--paper);
  box-shadow:0 18px 40px rgba(52,79,88,.12), inset 0 1px rgba(255,255,255,.76), inset 1px 0 rgba(255,255,255,.1);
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
  background:linear-gradient(180deg, rgba(255,255,255,.16), transparent 30%);
  background-repeat:no-repeat;
  opacity:.58;
}

.console-card--bridge::after {
  inset:0;
  z-index:0;
  padding:1px;
  border-radius:inherit;
  background:linear-gradient(128deg, rgba(255,255,255,.82), rgba(147,255,229,.35) 28%, transparent 50%, rgba(134,187,255,.34) 76%, rgba(255,255,255,.66));
  -webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite:xor;
  mask-composite:exclude;
  filter:none;
}

.console-card--bridge > * { position:relative; z-index:1; }

.device-identity { justify-content:space-between; gap:16px; margin-top:22px; padding:0 0 14px; border-bottom:1px solid rgba(107,133,140,.16); }
.device-identity strong, .device-identity span { display:block; }
.device-identity strong { font-size:17px; line-height:1.3; }
.device-identity .mono { margin-top:6px; font-size:12px; color:var(--muted); }
.device-identity__type { color:var(--muted); font-size:12px; }
.device-stat-row { gap:12px; flex-wrap:wrap; padding-top:13px; color:var(--muted); font-size:12px; }
.device-stat-row span { padding-right:12px; border-right:1px solid rgba(107,133,140,.18); }
.device-stat-row span:last-child { border-right:0; }
.device-stat-row strong { margin-left:3px; color:var(--ink); font-weight:650; }
.empty-state { margin-top:22px; padding:18px; color:var(--muted); background:var(--soft); border:1px solid rgba(255,255,255,.7); border-radius:6px; }
.empty-state--onboarding { display:flex; align-items:flex-start; flex-direction:column; gap:10px; }
.empty-state--onboarding strong { color:var(--ink); font-size:15px; }
.empty-state--onboarding p { max-width:430px; margin:0; font-size:12px; line-height:1.6; }
.device-session__test { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; margin-top:18px; padding:15px 0 0; border-top:1px solid rgba(107,133,140,.16); }
.device-session__test p { margin:5px 0 0; color:var(--muted); font-size:12px; line-height:1.55; }
.console-actions--bottom { margin-top:20px; }
.console-card--device-session .console-actions--bottom { margin-top:auto; padding-top:20px; }

.bridge-facts { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:0 18px; margin-top:16px; }
.bridge-facts div { display:flex; justify-content:space-between; gap:12px; min-width:0; padding:10px 0; border-bottom:1px solid rgba(107,133,140,.16); font-size:12px; }
.bridge-facts span { color:var(--muted); white-space:nowrap; }
.bridge-facts strong { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:right; font-weight:600; }

.bridge-model { margin-top:18px; padding-top:16px; border-top:1px solid rgba(107,133,140,.16); }
.bridge-model__head { display:flex; align-items:center; }

.model-form { display:grid; grid-template-columns:1fr 1.2fr 1.4fr; gap:8px; margin-top:16px; }
.model-form :deep(.el-select) { width:100%; }
.model-form :deep(.el-input__wrapper), .model-form :deep(.el-select__wrapper) { min-height:34px; border-radius:5px; background:rgba(255,255,255,.56); box-shadow:0 0 0 1px rgba(255,255,255,.78) inset, 0 2px 8px rgba(44,73,80,.04); }
.model-footer { justify-content:space-between; gap:12px; margin-top:12px; color:var(--muted); font-size:12px; }

.console-details { margin-top:14px; border-top:1px solid rgba(107,133,140,.2); color:var(--muted); }
.console-details summary { cursor:pointer; padding:15px 2px; font-size:13px; font-weight:600; }
.details-grid { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:0 18px; padding:0 0 12px; }
.detail-item { display:flex; justify-content:space-between; gap:10px; padding:7px 0; border-bottom:1px solid rgba(255,255,255,.58); font-size:12px; }
.detail-item strong { color:var(--ink); min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; text-align:right; }
.checks-row { padding:4px 0 16px; }
.setup-anchor { scroll-margin-top:84px; }

.setup-flow { margin-top: 16px; }
.setup-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; margin-top: 14px; }
.setup-faq { margin-top: 14px; }
@media (max-width: 920px) { .setup-info-grid { grid-template-columns: 1fr; } }

/* Dark theme — 新插入分块在 WebGL/CSS 回退下保持一致对比 */
.setup-page[data-external-theme='dark'] .setup-flow .flow-step,
.setup-page[data-external-theme='dark'] .console-card--install .install-card,
.setup-page[data-external-theme='dark'] .console-card--transport,
.setup-page[data-external-theme='dark'] .console-card--faq,
.setup-page[data-external-theme='dark'] .console-card--faq .setup-faq {
  background: rgba(8, 33, 39, 0.42);
  border-color: rgba(202, 255, 246, 0.22);
  box-shadow: 0 0 0 1px rgba(125, 255, 231, 0.04), 0 14px 30px rgba(0, 0, 0, 0.28), inset 0 1px rgba(225, 255, 250, 0.12);
  color: var(--ink);
}
.setup-page[data-external-theme='dark'] .console-card--install .install-card__title,
.setup-page[data-external-theme='dark'] .flow-step__body h3,
.setup-page[data-external-theme='dark'] .console-card--transport .transport-row strong,
.setup-page[data-external-theme='dark'] .console-card--faq :deep(.el-collapse-item__header) { color: #effaf8; }
.setup-page[data-external-theme='dark'] .flow-step__body p,
.setup-page[data-external-theme='dark'] .console-card--install .install-card ol,
.setup-page[data-external-theme='dark'] .console-card--install .install-note,
.setup-page[data-external-theme='dark'] .console-card--transport .transport-row,
.setup-page[data-external-theme='dark'] .console-card--transport .transport-note,
.setup-page[data-external-theme='dark'] .console-card--faq :deep(.el-collapse-item__content) { color: #b8d0cb; }
.setup-page[data-external-theme='dark'] .flow-step[data-state='active'] {
  background: linear-gradient(150deg, rgba(18, 191, 166, 0.22), rgba(22, 99, 157, 0.16));
  border-color: rgba(125, 255, 231, 0.55);
}
.setup-page[data-external-theme='dark'] .setup-faq :deep(.el-collapse-item__header) { border-bottom-color: rgba(202, 255, 246, 0.12); }
.setup-page[data-external-theme='dark'] .console-card--install .install-card code,
.setup-page[data-external-theme='dark'] .console-card--faq .setup-faq code,
.setup-page[data-external-theme='dark'] .console-card--install .install-note code { background: rgba(8, 33, 39, 0.6); color: #98e0d2; }

.mono { font-family:Menlo, Monaco, Consolas, monospace; word-break:break-all; }

@media (max-width: 1040px) {
  .console-hero { grid-template-columns:1fr; }
  .console-hero__metrics { border-left:0; border-top:1px solid rgba(255,255,255,.62); }
}

@media (max-width: 760px) {
  .setup-page { padding:16px 14px 120px; }
  .setup-provision { padding:16px; }
  .console-hero__guide, .console-card { padding:16px; }
  .console-header { align-items:flex-start; }
  .console-grid { grid-template-columns:1fr; }
  .bridge-facts, .details-grid { grid-template-columns:1fr; }
  .model-form { grid-template-columns:1fr; }
  .model-footer { align-items:flex-start; flex-direction:column; }
  .device-session__test { align-items:flex-start; flex-direction:column; }
}

@media (max-width: 500px) {
  .console-header__actions { justify-content:flex-end; }
  .console-hero__metrics { grid-template-columns:1fr 1fr; }
  .metric-tile { min-height:68px; padding:14px; }
  .device-identity { align-items:flex-start; flex-direction:column; }
}

/* A single effective theme drives the page, embedded wizard, and WebGL material. */
.setup-page[data-external-theme='dark'] {
  --ink: #effaf8;
  --muted: #a7c2bd;
  --line: rgba(196, 255, 244, .25);
  --paper: rgba(8, 33, 39, .48);
  --soft: rgba(25, 74, 76, .36);
  --accent: #7ae7d2;
  background:linear-gradient(145deg, #0d1619 0%, #132023 47%, #171a29 100%) !important;
  border-color:rgba(207, 255, 247, .22) !important;
}
.setup-page[data-external-theme='dark']::before,
.setup-page[data-external-theme='dark']::after { display:none; }
.setup-page[data-external-theme='dark'] .liquid-scene--hero { background:repeating-linear-gradient(90deg, transparent 0 92px, rgba(99,224,202,.14) 93px 94px), repeating-linear-gradient(0deg, transparent 0 76px, rgba(103,151,211,.12) 77px 78px), linear-gradient(90deg, rgba(30,171,145,.2), transparent 34%, rgba(67,96,181,.2) 70%, rgba(180,82,146,.1)), linear-gradient(145deg, #061517, #0a2828 47%, #17192d); }
.setup-page[data-external-theme='dark'] .console-header { background:rgba(7,25,32,.36); border-color:rgba(206,255,245,.28); backdrop-filter:blur(28px) saturate(1.52); -webkit-backdrop-filter:blur(28px) saturate(1.52); box-shadow:0 10px 28px rgba(0,0,0,.32), inset 0 1px rgba(226,255,250,.24), 0 0 22px rgba(66,223,204,.08); }
.setup-page[data-external-theme='dark'] :deep(.el-button) { color:#d8fffa; background:rgba(191,255,241,.08); border-color:rgba(208,255,248,.28); box-shadow:inset 0 1px rgba(225,255,250,.2), inset 0 -1px rgba(0,0,0,.26), 0 5px 14px rgba(0,0,0,.22); }
.setup-page[data-external-theme='dark'] :deep(.el-button:hover) { color:#f4fffd; background:rgba(194,255,244,.18); border-color:rgba(218,255,250,.62); }
.setup-page[data-external-theme='dark'] :deep(.el-button--primary) { border-color:rgba(175,255,237,.54); background:linear-gradient(135deg, rgba(14,191,166,.96), rgba(22,99,157,.92)); color:#fff; }
.setup-page[data-external-theme='dark'] .console-hero { background:linear-gradient(132deg, rgba(7,55,61,.48), rgba(8,31,43,.44)) !important; border-color:rgba(217,255,249,.8) !important; box-shadow:0 0 0 1px rgba(126,250,228,.2), 0 0 38px rgba(62,226,203,.2), 0 24px 52px rgba(0,0,0,.38), inset 0 1px rgba(250,255,254,.72), inset 0 -1px rgba(8,61,73,.4) !important; }
.setup-page[data-external-theme='dark'].webgl-glass-active .console-hero { background:transparent !important; border-color:transparent !important; box-shadow:none !important; }
.setup-page[data-external-theme='dark'] .console-hero__headline h2,
.setup-page[data-external-theme='dark'] .metric-tile strong { color:#f8fffe !important; text-shadow:0 1px 2px rgba(0,0,0,.72); }
.setup-page[data-external-theme='dark'] .console-hero__guide p { color:#dcf2ee !important; text-shadow:0 1px 2px rgba(0,0,0,.5); }
.setup-page[data-external-theme='dark'] .console-card,
.setup-page[data-external-theme='dark'] .setup-provision { background:rgba(8,33,39,.48); border-color:rgba(202,255,246,.22); box-shadow:0 16px 34px rgba(0,0,0,.3), inset 0 1px rgba(225,255,250,.14); }
.setup-page[data-external-theme='dark'] .console-card--device-session { background:rgba(3,32,40,.42); border-color:rgba(202,255,246,.46); box-shadow:0 0 0 1px rgba(125,255,231,.08), 0 0 17px rgba(61,229,204,.11), 0 24px 48px rgba(0,0,0,.38), inset 0 1px rgba(244,255,253,.38), inset 0 -1px rgba(5,54,68,.52), inset 1px 0 rgba(197,255,244,.13); }
.setup-page[data-external-theme='dark'] .console-card--bridge { background:rgba(3,30,40,.4); border-color:rgba(202,255,246,.42); box-shadow:0 0 0 1px rgba(125,255,231,.07), 0 0 15px rgba(61,229,204,.09), 0 24px 48px rgba(0,0,0,.37), inset 0 1px rgba(244,255,253,.34), inset 0 -1px rgba(5,54,68,.48), inset 1px 0 rgba(197,255,244,.11); }
.setup-page[data-external-theme='dark'] .console-card__eyebrow { color:#7cf0d6; }
.setup-page[data-external-theme='dark'] .device-identity .mono,
.setup-page[data-external-theme='dark'] .device-identity__type,
.setup-page[data-external-theme='dark'] .device-stat-row,
.setup-page[data-external-theme='dark'] .device-session__test p,
.setup-page[data-external-theme='dark'] .model-footer,
.setup-page[data-external-theme='dark'] .console-details { color:var(--muted); }
.setup-page[data-external-theme='dark'] .device-stat-row strong,
.setup-page[data-external-theme='dark'] .bridge-facts strong,
.setup-page[data-external-theme='dark'] .detail-item strong { color:var(--ink); }
.setup-page[data-external-theme='dark'] .model-form :deep(.el-input__wrapper),
.setup-page[data-external-theme='dark'] .model-form :deep(.el-select__wrapper) { color:var(--ink); background:rgba(0,0,0,.22); box-shadow:0 0 0 1px rgba(255,255,255,.16) inset, 0 3px 10px rgba(0,0,0,.16); }
.setup-page[data-external-theme='dark'] .console-header__eyebrow,
.setup-page[data-external-theme='dark'] .console-hero__kicker { color:#98d5ca; }
.setup-page[data-external-theme='dark'] :deep(.el-button--primary) { box-shadow:0 0 0 1px rgba(158,255,237,.13), 0 0 24px rgba(56,226,201,.2), inset 0 1px rgba(238,255,252,.38), inset 0 -1px rgba(0,25,37,.35); }
.setup-page[data-external-theme='dark'] :deep(.el-button--primary:hover) { color:#fff; background:linear-gradient(135deg, rgba(18,205,179,.98), rgba(22,111,168,.94)); }
.setup-page[data-external-theme='dark'] .console-hero::before { background:radial-gradient(280px circle at var(--glass-light-x) var(--glass-light-y), rgba(194,255,244,.38), rgba(75,229,206,.16) 30%, transparent 70%); }
.setup-page[data-external-theme='dark'] .console-hero::after { padding:1px; background:linear-gradient(128deg, rgba(250,255,253,.98), rgba(105,255,226,.72) 28%, rgba(255,255,255,.2) 49%, rgba(130,189,255,.74) 77%, rgba(249,252,255,.94)); opacity:1; }
.setup-page[data-external-theme='dark'].webgl-glass-active .console-hero::after { opacity:.58; }
.setup-page[data-external-theme='dark'] .console-hero__guide { background:linear-gradient(105deg, rgba(2,30,38,.74), rgba(5,42,49,.54)); backdrop-filter:blur(11px) saturate(1.22); -webkit-backdrop-filter:blur(11px) saturate(1.22); }
.setup-page[data-external-theme='dark'].webgl-glass-active .console-hero__guide { background:linear-gradient(105deg, rgba(2,30,38,.2), rgba(5,42,49,.08)); backdrop-filter:none; -webkit-backdrop-filter:none; }
.setup-page[data-external-theme='dark'] .console-hero :deep(.el-tag) { background:rgba(190,255,243,.1); border-color:rgba(201,255,247,.42); }
.setup-page[data-external-theme='dark'] .console-hero__metrics { border-color:rgba(204,255,247,.2); }
.setup-page[data-external-theme='dark'] .metric-tile { border-color:rgba(204,255,247,.18); background:rgba(7,43,51,.4); }
.setup-page[data-external-theme='dark'] .metric-tile span { color:#c4dfda; text-shadow:0 1px 2px rgba(0,0,0,.44); }
.setup-page[data-external-theme='dark'] .metric-tile[data-tone='ok'] { background:rgba(23,136,112,.3); }
.setup-page[data-external-theme='dark'] .metric-tile[data-tone='warn'] { background:rgba(159,108,32,.28); }
.setup-page[data-external-theme='dark'] .metric-tile[data-tone='neutral'] { background:rgba(52,91,157,.28); }
.setup-page[data-external-theme='dark'].webgl-glass-active .metric-tile { background:rgba(7,43,51,.12); }
.setup-page[data-external-theme='dark'].webgl-glass-active .metric-tile[data-tone='ok'] { background:rgba(23,136,112,.14); }
.setup-page[data-external-theme='dark'].webgl-glass-active .metric-tile[data-tone='warn'] { background:rgba(159,108,32,.13); }
.setup-page[data-external-theme='dark'].webgl-glass-active .metric-tile[data-tone='neutral'] { background:rgba(52,91,157,.13); }
.setup-page[data-external-theme='dark'] .setup-provision { background:rgba(3,31,40,.12); border-color:rgba(202,255,246,.25); box-shadow:0 0 0 1px rgba(125,255,231,.03), 0 20px 44px rgba(0,0,0,.22), inset 0 1px rgba(238,255,252,.14); }
.setup-page[data-external-theme='dark'] .console-card--device-session,
.setup-page[data-external-theme='dark'] .console-card--bridge { backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); -webkit-backdrop-filter:blur(28px) saturate(1.7) contrast(1.08) brightness(1.04); }
.setup-page[data-external-theme='dark'] .console-card--device-session::before { opacity:.84; }
.setup-page[data-external-theme='dark'] .console-card--device-session::after { padding:1px; background:linear-gradient(126deg, rgba(246,255,253,.86), rgba(94,255,222,.54) 27%, rgba(255,255,255,.12) 46%, rgba(118,178,255,.52) 76%, rgba(247,249,255,.8)); opacity:.9; }
.setup-page[data-external-theme='dark'] .console-card--bridge::before { opacity:.74; }
.setup-page[data-external-theme='dark'] .console-card--bridge::after { background:linear-gradient(128deg, rgba(244,255,252,.8), rgba(92,255,222,.45) 28%, rgba(255,255,255,.1) 48%, rgba(121,180,255,.44) 77%, rgba(246,249,255,.72)); opacity:.85; }
.setup-page[data-external-theme='dark'] .device-identity,
.setup-page[data-external-theme='dark'] .device-session__test,
.setup-page[data-external-theme='dark'] .bridge-facts div,
.setup-page[data-external-theme='dark'] .bridge-model { border-color:rgba(201,255,246,.14); }
.setup-page[data-external-theme='dark'] .device-stat-row span { border-color:rgba(255,255,255,.14); }
.setup-page[data-external-theme='dark'] .empty-state { background:rgba(255,255,255,.04); border-color:rgba(255,255,255,.13); }
.setup-page[data-external-theme='dark'] .console-details { border-color:rgba(255,255,255,.14); }
.setup-page[data-external-theme='dark'] .detail-item { border-color:rgba(255,255,255,.1); }
.setup-page[data-external-theme='light'] {
  --ink: #17313b;
  --muted: #5e7580;
  --line: rgba(255, 255, 255, .82);
  --paper: rgba(255, 255, 255, .56);
  --soft: rgba(239, 247, 248, .66);
  --accent: #087b75;
  color: var(--ink);
  background:
    linear-gradient(118deg, rgba(255,255,255,.82) 0 17%, transparent 43%),
    linear-gradient(42deg, rgba(157,218,211,.16) 0 26%, transparent 50%),
    linear-gradient(145deg, #e8f1f5 0%, #f8fbfc 46%, #e7eaf8 100%) !important;
  border-color: rgba(255,255,255,.86) !important;
}

.setup-page[data-external-theme='light']::before,
.setup-page[data-external-theme='light']::after { display:block; }
.setup-page[data-external-theme='light'] .console-header { background:rgba(255,255,255,.42); border-color:rgba(255,255,255,.86); box-shadow:0 10px 24px rgba(50,82,94,.1), inset 0 1px rgba(255,255,255,.86); }
.setup-page[data-external-theme='light'] :deep(.el-button) { color:#294954; background:rgba(255,255,255,.44); border-color:rgba(255,255,255,.9); }
.setup-page[data-external-theme='light'] .console-hero { background:rgba(255,255,255,.42) !important; border-color:rgba(255,255,255,.94) !important; box-shadow:0 24px 52px rgba(45,69,84,.16), inset 0 1px rgba(255,255,255,.96), inset 0 -1px rgba(72,106,119,.12) !important; }
.setup-page[data-external-theme='light'].webgl-glass-active .console-hero { background:transparent !important; border-color:transparent !important; box-shadow:none !important; }
.setup-page[data-external-theme='light'] .console-hero__guide,
.setup-page[data-external-theme='light'] .metric-tile { background:rgba(255,255,255,.14); }
.setup-page[data-external-theme='light'].webgl-glass-active .console-hero__guide,
.setup-page[data-external-theme='light'].webgl-glass-active .metric-tile { background:rgba(255,255,255,.07); }
.setup-page[data-external-theme='light'] .console-hero__headline h2,
.setup-page[data-external-theme='light'] .metric-tile strong { color:#17313b !important; text-shadow:0 1px rgba(255,255,255,.68); }
.setup-page[data-external-theme='light'] .console-hero__guide p { color:#365560 !important; }
.setup-page[data-external-theme='light'] .console-card,
.setup-page[data-external-theme='light'] .setup-provision { background:rgba(255,255,255,.56); border-color:rgba(255,255,255,.82); box-shadow:0 16px 34px rgba(52,79,88,.1), inset 0 1px rgba(255,255,255,.76); }
.setup-page[data-external-theme='light'] .console-card--device-session,
.setup-page[data-external-theme='light'] .console-card--bridge { background:linear-gradient(142deg, rgba(255,255,255,.22), transparent 42%), rgba(255,255,255,.56); }
</style>
