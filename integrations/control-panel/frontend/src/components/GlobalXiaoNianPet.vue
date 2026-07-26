<template>
  <div class="xn-pet" :data-open="petOpen ? 'true' : 'false'" :data-tone="petTone" :data-density="panelDensity" :style="petStyle">
    <button
      type="button"
      class="xn-pet__orb"
      :aria-expanded="petOpen ? 'true' : 'false'"
      aria-label="打开小念"
      @pointerdown="handlePetPointerDown"
      @pointermove="handlePetPointerMove"
      @pointerup="handlePetPointerUp"
      @pointercancel="handlePetPointerCancel"
      @keydown.enter.prevent="petOpen = !petOpen"
      @keydown.space.prevent="petOpen = !petOpen"
    >
      <span class="xn-pet__halo" aria-hidden="true"></span>
      <span class="xn-pet__face" aria-hidden="true">
        <span class="xn-pet__ear xn-pet__ear--left"></span>
        <span class="xn-pet__ear xn-pet__ear--right"></span>
        <span class="xn-pet__hair"></span>
        <span class="xn-pet__bang xn-pet__bang--left"></span>
        <span class="xn-pet__bang xn-pet__bang--right"></span>
        <span class="xn-pet__eye xn-pet__eye--left"></span>
        <span class="xn-pet__eye xn-pet__eye--right"></span>
        <span class="xn-pet__cheek xn-pet__cheek--left"></span>
        <span class="xn-pet__cheek xn-pet__cheek--right"></span>
        <span class="xn-pet__mouth"></span>
      </span>
      <span class="xn-pet__mini">
        <strong>{{ petHeadline }}</strong>
        <em>{{ petHint }}</em>
      </span>
    </button>

    <transition name="xn-panel">
      <section v-if="petOpen" class="xn-panel" aria-label="小念全局入口">
        <header class="xn-panel__head">
          <div>
            <span>XIAONIAN</span>
            <strong>{{ petHeadline }}</strong>
          </div>
          <div class="xn-panel__head-actions">
            <button type="button" class="xn-panel__close" :aria-pressed="displayTuningOpen" @click="displayTuningOpen = !displayTuningOpen">显示</button>
            <button type="button" class="xn-panel__close" aria-label="收起小念" @click="petOpen = false">收起</button>
          </div>
        </header>

        <div v-if="displayTuningOpen" class="xn-display-tuning" aria-label="小念面板显示设置">
          <div class="xn-display-tuning__row">
            <span>密度</span>
            <div class="xn-display-tuning__segments" role="group" aria-label="小念面板信息密度">
              <button type="button" :data-active="panelDensity === 'compact'" @click="setPanelDensity('compact')">紧凑</button>
              <button type="button" :data-active="panelDensity === 'roomy'" @click="setPanelDensity('roomy')">舒展</button>
            </div>
          </div>
          <label class="xn-display-tuning__row xn-display-tuning__opacity">
            <span>透明</span>
            <input v-model.number="panelOpacity" type="range" min="72" max="100" step="2" @input="savePetDisplay" />
            <output>{{ panelOpacity }}%</output>
          </label>
          <div class="xn-display-tuning__foot">
            <span>仅调整控制终端小念</span>
            <button type="button" title="恢复小念面板显示与位置" @click="resetPetDisplay">复位</button>
          </div>
        </div>

        <div v-if="showGuide" class="xn-guide">
          <button type="button" class="xn-guide__dismiss" aria-label="关闭首次提示" @click="dismissGuide">知道了</button>
          <strong>先看四项状态</strong>
          <span>设备、模型、闭环与屏幕一眼确认；语音和画面只在主动授权后启用。</span>
          <small>小念会常驻 WebUI 与酒馆 HUD；桌面级悬浮会由后续桌面端承接。</small>
        </div>

        <div class="xn-status-grid" aria-label="当前全局状态">
          <span :data-tone="activeDevice?.connected ? 'ok' : 'idle'" :title="activeDeviceLabel">
            <em>设备</em>
            <strong>{{ activeDevice?.connected ? '在线' : (activeDevice ? '离线' : '未接入') }}</strong>
          </span>
          <span :data-tone="aiReady ? 'ok' : 'warn'">
            <em>模型</em>
            <strong>{{ aiReady ? '就绪' : '待配置' }}</strong>
          </span>
          <span :data-tone="autoPilotStatus.enabled ? 'auto' : 'idle'">
            <em>闭环</em>
            <strong>{{ autoPilotLabel }}</strong>
          </span>
          <span :data-tone="screenWatchActive ? 'auto' : (screenContext ? 'ok' : 'idle')">
            <em>屏幕</em>
            <strong>{{ screenStateLabel }}</strong>
          </span>
        </div>

        <div class="xn-command-rail" aria-label="高优先级主控">
          <button type="button" class="xn-command-rail__stop" :disabled="stopping" @click="stopAll">
            <span>STOP</span>
            <strong>{{ stopping ? '暂停中' : '暂停设备' }}</strong>
          </button>
          <button
            type="button"
            :data-active="sensorLoopEnabled ? 'true' : 'false'"
            :disabled="!aiReady || !activeDevice?.connected || actionBusy === 'autopilot'"
            @click="toggleAutoPilot"
          >
            <span>SENSE</span>
            <strong>{{ sensorRailLabel }}</strong>
          </button>
          <button
            type="button"
            :data-active="proactiveEnabled ? 'true' : 'false'"
            :disabled="!aiReady || !activeDevice?.connected || actionBusy === 'proactive'"
            @click="toggleProactiveCompanion"
          >
            <span>AUTO</span>
            <strong>{{ proactiveRailLabel }}</strong>
          </button>
          <button type="button" :data-active="screenWatchActive ? 'true' : 'false'" @click="handleScreenRailClick">
            <span>VIEW</span>
            <strong>{{ screenRailLabel }}</strong>
          </button>
        </div>

        <div class="xn-tabs" role="tablist" aria-label="小念能力">
          <button type="button" role="tab" :aria-selected="activeTab === 'chat'" :data-active="activeTab === 'chat'" @click="activeTab = 'chat'">对话</button>
          <button type="button" role="tab" :aria-selected="activeTab === 'voice'" :data-active="activeTab === 'voice'" @click="activeTab = 'voice'">语音</button>
          <button type="button" role="tab" :aria-selected="activeTab === 'sense'" :data-active="activeTab === 'sense'" @click="activeTab = 'sense'">看屏幕</button>
          <button type="button" role="tab" :aria-selected="activeTab === 'link'" :data-active="activeTab === 'link'" @click="activeTab = 'link'">联动</button>
        </div>

        <div v-if="activeTab === 'chat'" class="xn-tab xn-tab--chat">
          <div ref="threadRef" class="xn-thread">
            <p v-if="messages.length === 0" class="xn-thread__empty">把当前页面、屏幕或一句话交给小念；她会按同一条设备安全链路行动。</p>
            <div v-for="(msg, index) in messages" :key="index" class="xn-bubble" :data-role="msg.role">
              <span>{{ msg.role === 'user' ? '我' : (msg.role === 'system' ? '状态' : '小念') }}</span>
              <p>{{ msg.content }}</p>
            </div>
            <p v-if="chatSending" class="xn-bubble xn-bubble--pending" data-role="assistant">
              <span>小念</span>
              <p>正在想这一拍</p>
            </p>
          </div>
          <div class="xn-chat-compose">
            <textarea
              v-model="draft"
              class="xn-input"
              rows="1"
              placeholder="和小念说一句"
              :disabled="chatSending || !aiReady"
              @keydown.enter.exact.prevent="sendChat"
            ></textarea>
            <button type="button" :disabled="!aiReady || chatSending || !draft.trim()" @click="sendChat">发送</button>
          </div>
        </div>

        <div v-else-if="activeTab === 'voice'" class="xn-tab xn-tab--voice">
          <div v-if="voiceSetupOpen" class="xn-voice-setup">
            <div class="xn-subview-head">
              <button type="button" @click="voiceSetupOpen = false">返回语音</button>
              <div><span>VOICE SETUP</span><strong>语音与视觉模型</strong></div>
              <em>{{ voiceConfig.groqApiKeySaved ? '已配置' : '待配置' }}</em>
            </div>
            <div class="xn-config-card">
              <div class="xn-config-card__head">
                <strong>语音识别密钥</strong>
                <span>{{ voiceConfig.groqApiKeySaved ? '已保存' : '未配置' }}</span>
              </div>
              <input v-model="voiceKeyDraft" class="xn-config-input" type="password" autocomplete="off" placeholder="粘贴自己的语音服务密钥，保存后不回显" />
              <div class="xn-config-grid">
                <label>
                  <span>识别模型</span>
                  <input v-model="voiceForm.sttModel" />
                </label>
                <label>
                  <span>朗读方式</span>
                  <select v-model="voiceForm.ttsMode">
                    <option value="browser">浏览器本地</option>
                    <option value="groq">Groq 云端</option>
                  </select>
                </label>
                <label v-if="voiceForm.ttsMode === 'groq'">
                  <span>朗读模型</span>
                  <input v-model="voiceForm.ttsModel" :disabled="voiceForm.ttsMode !== 'groq'" />
                </label>
                <label v-if="voiceForm.ttsMode === 'groq'">
                  <span>声音</span>
                  <input v-model="voiceForm.ttsVoice" :disabled="voiceForm.ttsMode !== 'groq'" />
                </label>
                <label class="xn-config-grid__wide">
                  <span>视觉模型</span>
                  <input v-model="voiceForm.visionModel" />
                </label>
              </div>
              <button type="button" class="xn-config-save" :disabled="voiceSaving" @click="saveVoiceConfig">
                {{ voiceSaving ? '保存中' : '保存语音层' }}
              </button>
            </div>
          </div>
          <div v-else class="xn-voice-console">
            <div class="xn-voice-row">
              <button type="button" class="xn-voice-row__mic" :data-active="recording ? 'true' : 'false'" :disabled="!voiceConfig.groqApiKeySaved || chatSending" @click="toggleRecording">
                {{ recording ? '停止识别' : '按下说话' }}
              </button>
              <button type="button" :data-active="ttsEnabled ? 'true' : 'false'" @click="ttsEnabled = !ttsEnabled">
                {{ ttsEnabled ? '朗读开' : '朗读关' }}
              </button>
            </div>
            <div class="xn-voice-meta">
              <label class="xn-switch">
                <input v-model="voiceAutoSend" type="checkbox" />
                <span>识别后直接发送</span>
              </label>
              <button type="button" class="xn-subview-entry" @click="voiceSetupOpen = true">
                <span>VOICE SETUP</span>
                <strong>{{ voiceConfig.groqApiKeySaved ? '调整语音' : '配置识别' }}</strong>
              </button>
            </div>
            <p class="xn-voice-note">{{ voiceStatus }}</p>
          </div>
        </div>

        <div v-else-if="activeTab === 'sense'" class="xn-tab xn-tab--sense">
          <div class="xn-screen-card" :data-watching="screenWatchActive ? 'true' : 'false'">
            <div class="xn-screen-card__head">
              <strong>{{ screenWatchActive ? '小念正在看' : '屏幕上下文' }}</strong>
              <span>{{ screenStateLabel }}</span>
            </div>
            <div class="xn-screen-consent" role="group" aria-label="屏幕授权模式">
              <button
                type="button"
                :data-active="screenConsentMode === 'single' ? 'true' : 'false'"
                :disabled="screenWatchActive"
                @click="screenConsentMode = 'single'"
              >
                仅看一帧
              </button>
              <button
                type="button"
                :data-active="screenConsentMode === 'watch' ? 'true' : 'false'"
                @click="screenConsentMode = 'watch'"
              >
                持续观察
              </button>
            </div>
            <p class="xn-screen-card__privacy">{{ screenConsentHint }}</p>
            <div class="xn-screen-actions">
              <button
                type="button"
                :class="{ 'xn-screen-actions__danger': screenWatchActive }"
                :disabled="!screenWatchActive && (!voiceConfig.groqApiKeySaved || screenBusy)"
                @click="runSelectedScreenMode"
              >
                {{ screenPrimaryActionText }}
              </button>
              <button type="button" :disabled="!screenContext" @click="clearScreenContext">清除</button>
            </div>
            <div class="xn-screen-options">
              <span class="xn-screen-options__label">VIEW SETUP</span>
              <label>
                <span>刷新</span>
                <select v-model.number="screenWatchIntervalMs" :disabled="screenWatchActive">
                  <option :value="12000">12 秒</option>
                  <option :value="20000">20 秒</option>
                  <option :value="30000">30 秒</option>
                </select>
              </label>
              <label class="xn-switch">
                <input v-model="screenContextAttached" type="checkbox" />
                <span>对话带画面</span>
              </label>
            </div>
            <p v-if="screenWatchStatus" class="xn-watch-status">{{ screenWatchStatus }}</p>
          </div>
          <div class="xn-play-modes" aria-label="小念屏幕玩法">
            <button type="button" @click="launchContextMode('video')">观影陪看</button>
            <button type="button" @click="launchContextMode('novel')">小说陪读</button>
            <button type="button" @click="launchContextMode('game')">游戏陪跑</button>
            <button type="button" @click="launchContextMode('web')">网页协助</button>
          </div>
          <div v-if="screenContext" class="xn-screen-result">
            <span>当前上下文</span>
            <p>{{ screenContext }}</p>
            <button type="button" :disabled="!aiReady || chatSending" @click="askWithScreenContext">带着这个问小念</button>
          </div>
          <p v-else class="xn-voice-note">画面摘要会随下一轮对话附带；设备控制仍受安全上限约束。</p>
        </div>

        <div v-else class="xn-tab xn-tab--link">
          <WaveformStudio
            v-if="waveformStudioOpen"
            :initial-device-id="activeDevice?.id"
            @close="waveformStudioOpen = false"
          />
          <div v-else-if="bridgeConfigOpen" class="xn-link-subview">
            <div class="xn-subview-head">
              <button type="button" @click="bridgeConfigOpen = false">返回联动</button>
              <div><span>DEVICE BRIDGE</span><strong>第三方设备桥</strong></div>
              <em>{{ bridgeConfigHint }}</em>
            </div>
            <div class="xn-config-card xn-config-card--bridge">
              <div class="xn-config-grid">
                <label>
                  <span>品牌</span>
                  <select v-model="bridgeForm.adapterId">
                    <option value="dglab-coyote">DG-Lab</option>
                    <option value="yokonex-open">Yokonex</option>
                  </select>
                </label>
                <label>
                  <span>传输</span>
                  <select v-model="bridgeForm.transport">
                    <option value="websocket">WebSocket</option>
                    <option value="http">HTTP</option>
                    <option value="mock">Mock</option>
                  </select>
                </label>
                <label>
                  <span>协议</span>
                  <select v-model="bridgeForm.dialect" :disabled="bridgeForm.transport !== 'websocket'">
                    <option value="st-iot-bridge-v1">ST Bridge</option>
                    <option value="ycy-api-bridge">YCY API-bridge</option>
                  </select>
                </label>
                <label>
                  <span>桥 ID</span>
                  <input v-model="bridgeForm.id" placeholder="如 dg-local" />
                </label>
                <label class="xn-config-grid__wide">
                  <span>Endpoint</span>
                  <input v-model="bridgeForm.endpoint" :placeholder="bridgeEndpointPlaceholder" />
                </label>
              </div>
              <input v-model="bridgeForm.apiKey" class="xn-config-input" type="password" autocomplete="off" placeholder="桥接 Token（可选，保存后不回显）" />
              <div class="xn-config-foot">
                <label class="xn-switch">
                  <input v-model="bridgeForm.allowRemote" type="checkbox" />
                  <span>允许远程桥</span>
                </label>
                <div class="xn-bridge-actions">
                  <button type="button" class="xn-config-save" :disabled="linkBusy === 'probe-bridge'" @click="probeThirdPartyBridge">
                    {{ linkBusy === 'probe-bridge' ? '探活中' : '探活' }}
                  </button>
                  <button type="button" class="xn-config-save" :disabled="linkBusy === 'save-bridge'" @click="saveThirdPartyBridge">
                    {{ linkBusy === 'save-bridge' ? '保存中' : '保存' }}
                  </button>
                </div>
              </div>
              <p v-if="bridgeProbeStatus" class="xn-voice-note">{{ bridgeProbeStatus }}</p>
            </div>
          </div>
          <template v-else>
          <div class="xn-link-card">
            <div>
              <strong>多设备联动</strong>
              <span>{{ adapterSummaryLine }}</span>
            </div>
            <button type="button" :disabled="linkBusy === 'scan'" @click="loadDeviceAdapters">
              {{ linkBusy === 'scan' ? '扫描中' : '扫描能力' }}
            </button>
          </div>
          <div v-if="adapterSummary?.devices?.length" class="xn-chip-row">
            <span v-for="device in adapterSummary.devices.slice(0, 4)" :key="device.id">
              {{ device.brand }} · {{ device.outputCapabilities?.length || 0 }}输出
            </span>
          </div>
          <div class="xn-chip-row xn-chip-row--compact">
            <button type="button" :disabled="linkBusy === 'coverage'" @click="loadAdapterCoverage">
              {{ adapterCoverageLine }}
            </button>
            <button type="button" :disabled="linkBusy === 'bridges'" @click="toggleBridgeConfig">
              {{ thirdPartyBridgeLine }}
            </button>
            <button type="button" :disabled="linkBusy === 'games'" @click="loadGameAdapterSummary">
              {{ gameAdapterLine }}
            </button>
          </div>
          <div class="xn-link-card">
            <div>
              <strong>输出预演</strong>
              <span>{{ orchestratorPlanLine }}</span>
            </div>
            <button type="button" :disabled="linkBusy === 'plan'" @click="previewOrchestration">
              {{ linkBusy === 'plan' ? '预演中' : '安全预演' }}
            </button>
          </div>
          <div class="xn-link-card xn-link-card--wave">
            <div>
              <strong>波形工作区</strong>
              <span>曲线、推荐、导入与低强度试用</span>
            </div>
            <button type="button" @click="waveformStudioOpen = true">打开</button>
          </div>
          </template>
        </div>
      </section>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'

const WaveformStudio = defineAsyncComponent(() => import('./WaveformStudio.vue'))

type PetMessage = { role: 'user' | 'assistant' | 'system'; content: string }
type ScreenConsentMode = 'single' | 'watch'

const PET_SESSION_ID = 'global-xiaonian'
const GUIDE_KEY = 'st_iot_xiaonian_pet_guide_seen'
const POSITION_KEY = 'st_iot_xiaonian_pet_position'
const DISPLAY_KEY = 'st_iot_xiaonian_pet_display'

const router = useRouter()
const route = useRoute()
const petOpen = ref(false)
const activeTab = ref<'chat' | 'voice' | 'sense' | 'link'>('chat')
const summary = ref<any>(null)
const messages = ref<PetMessage[]>([])
const draft = ref('')
const chatSending = ref(false)
const stopping = ref(false)
const actionBusy = ref('')
const threadRef = ref<HTMLElement | null>(null)
const showGuide = ref(false)
const displayTuningOpen = ref(false)
const voiceSetupOpen = ref(false)
const panelDensity = ref<'compact' | 'roomy'>('compact')
const panelOpacity = ref(94)
const screenContext = ref('')
const screenBusy = ref(false)
const screenContextAttached = ref(true)
const screenConsentMode = ref<ScreenConsentMode>('single')
const screenWatchActive = ref(false)
const screenWatchIntervalMs = ref(12000)
const screenWatchCount = ref(0)
const screenWatchStatus = ref('')
const ttsEnabled = ref(true)
const voiceAutoSend = ref(true)
const recording = ref(false)
const transcribing = ref(false)
const voiceSaving = ref(false)
const voiceKeyDraft = ref('')
const voiceStatus = ref('朗读默认使用本地浏览器声音；语音识别需要保存自己的语音服务密钥。')
const adapterSummary = ref<any>(null)
const adapterCoverage = ref<any>(null)
const thirdPartyBridges = ref<any>(null)
const gameAdapterSummary = ref<any>(null)
const bridgeConfigOpen = ref(false)
const orchestratorPlan = ref<any>(null)
const linkBusy = ref('')
const waveformStudioOpen = ref(false)
const bridgeForm = reactive({
  id: 'dg-local',
  adapterId: 'dglab-coyote',
  transport: 'websocket',
  dialect: 'st-iot-bridge-v1',
  endpoint: 'ws://127.0.0.1:8920/dglab',
  apiKey: '',
  allowRemote: false,
})
const bridgeProbeStatus = ref('')
const voiceConfig = reactive({
  groqApiKeySaved: false,
  sttModel: 'whisper-large-v3-turbo',
  sttLanguage: 'zh',
  sttPrompt: '',
  ttsMode: 'browser',
  ttsModel: 'canopylabs/orpheus-v1-english',
  ttsVoice: 'hannah',
  ttsFormat: 'wav',
  visionModel: 'qwen/qwen3.6-27b',
})
const voiceForm = reactive({
  sttModel: voiceConfig.sttModel,
  ttsMode: voiceConfig.ttsMode,
  ttsModel: voiceConfig.ttsModel,
  ttsVoice: voiceConfig.ttsVoice,
  visionModel: voiceConfig.visionModel,
})
const petPosition = reactive({ right: 18, bottom: 18 })
const petStyle = computed(() => ({
  right: `${petPosition.right}px`,
  bottom: `${petPosition.bottom}px`,
  '--xn-panel-opacity': String(panelOpacity.value / 100),
}))

let refreshTimer: number | null = null
const SUMMARY_REFRESH_INTERVAL_MS = 10000
let mediaRecorder: MediaRecorder | null = null
let audioStream: MediaStream | null = null
let audioChunks: Blob[] = []
let currentAudio: HTMLAudioElement | null = null
let discardRecordingOnStop = false
let screenWatchStream: MediaStream | null = null
let screenWatchTimer: number | null = null
let autoPilotEventSource: EventSource | null = null
let dragState: {
  active: boolean
  moved: boolean
  pointerId: number
  startX: number
  startY: number
  startRight: number
  startBottom: number
} | null = null

async function fetchJson<T>(url: string, init?: RequestInit) {
  const res = await fetch(url, init)
  const contentType = res.headers.get('content-type') || ''
  const payload = contentType.includes('application/json') ? await res.json().catch(() => null) : await res.text().catch(() => '')
  if (!res.ok) {
    const message = typeof payload?.error?.message === 'string'
      ? payload.error.message
      : (typeof payload?.message === 'string' ? payload.message : `请求失败（HTTP ${res.status}）`)
    throw new Error(message)
  }
  return payload as T
}

function apiPost(url: string, body: Record<string, any> | null) {
  return fetchJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  })
}

const devices = computed(() => Array.isArray(summary.value?.devices) ? summary.value.devices : [])
const activeDevice = computed(() => {
  const recommendedId = String(summary.value?.recommendedDevice?.id || '').trim()
  const recommended = recommendedId ? devices.value.find((device: any) => String(device?.id || '') === recommendedId) : null
  return recommended || devices.value.find((device: any) => !!device?.connected) || devices.value[0] || null
})
const aiConfig = computed(() => summary.value?.aiConfig || {})
const aiReady = computed(() => {
  const provider = String(aiConfig.value?.provider || '')
  if (provider === 'custom') return !!aiConfig.value?.apiKeySaved && !!aiConfig.value?.functionCalling && !!String(aiConfig.value?.baseUrl || '').trim()
  return !!aiConfig.value?.apiKeySaved && !!aiConfig.value?.functionCalling && !!String(aiConfig.value?.model || '').trim()
})
const autoPilotStatus = computed(() => summary.value?.autoPilot || {})
const sensorLoopEnabled = computed(() => !!autoPilotStatus.value?.enabled)
const proactiveEnabled = computed(() => !!autoPilotStatus.value?.proactiveEnabled)
const autoPilotRuntimeActive = computed(() => sensorLoopEnabled.value || proactiveEnabled.value)
const petTone = computed(() => {
  if (autoPilotRuntimeActive.value) return 'auto'
  if (activeDevice.value?.connected && aiReady.value) return 'ready'
  if (activeDevice.value?.connected) return 'warn'
  return 'idle'
})
const activeDeviceLabel = computed(() => {
  if (!activeDevice.value) return '未接入'
  const name = String(activeDevice.value?.name || activeDevice.value?.nickname || activeDevice.value?.id || '设备')
  return activeDevice.value.connected ? name : `${name} 离线`
})
const autoPilotLabel = computed(() => {
  if (autoPilotStatus.value?.yieldingToPlay) return '让位玩法'
  const sensorCount = Number(autoPilotStatus.value?.fireCount) || 0
  const proactiveCount = Number(autoPilotStatus.value?.proactiveFireCount) || 0
  if (sensorLoopEnabled.value && proactiveEnabled.value) return `体感 ${sensorCount} · 主动 ${proactiveCount}`
  if (sensorLoopEnabled.value) return sensorCount > 0 ? `体感 ${sensorCount}` : '体感监听'
  if (proactiveEnabled.value) return proactiveCount > 0 ? `主动 ${proactiveCount}` : '主动待命'
  return '待机'
})
const screenStateLabel = computed(() => {
  if (screenWatchActive.value) return `${Math.round(screenWatchIntervalMs.value / 1000)}秒巡看`
  if (screenContext.value) return '已看见'
  return '未授权'
})
const screenConsentHint = computed(() => {
  if (screenWatchActive.value) return '持续观察已开启：浏览器正在共享屏幕，小念会定时更新摘要；点“停止观察”会立刻释放屏幕流。'
  if (screenConsentMode.value === 'watch') return '持续观察需要浏览器屏幕共享授权；开启后状态会常驻显示，不会在你停止前暗中关闭提示。'
  return '仅看一帧只会请求一次屏幕共享，识别完成后立即释放，不会持续后台观察。'
})
const screenPrimaryActionText = computed(() => {
  if (screenWatchActive.value) return '停止观察'
  if (screenBusy.value) return '识别中'
  return screenConsentMode.value === 'watch' ? '授权持续观察' : '授权看一帧'
})
const sensorRailLabel = computed(() => sensorLoopEnabled.value ? '关闭体感' : '体感闭环')
const proactiveRailLabel = computed(() => proactiveEnabled.value ? '关闭主动' : '主动回合')
const screenRailLabel = computed(() => {
  if (screenWatchActive.value) return '停止观察'
  if (screenContext.value) return '已看屏幕'
  return '屏幕授权'
})
const adapterSummaryLine = computed(() => {
  if (!adapterSummary.value) return '未扫描'
  const count = Number(adapterSummary.value?.deviceCount || 0)
  const brands = Array.isArray(adapterSummary.value?.brands) ? adapterSummary.value.brands.join(' / ') : ''
  return count > 0 ? `${count} 台 · ${brands || '待识别'}` : '暂无设备'
})
const adapterCoverageLine = computed(() => {
  if (!adapterCoverage.value) return '协议覆盖'
  const blocked = Array.isArray(adapterCoverage.value?.matrix)
    ? adapterCoverage.value.matrix.filter((item: any) => item.realExecution === 'blocked').length
    : 0
  return blocked > 0 ? `协议 ${blocked} 待验证` : '协议就绪'
})
const thirdPartyBridgeLine = computed(() => {
  if (!thirdPartyBridges.value) return '第三方桥'
  const count = Array.isArray(thirdPartyBridges.value?.bridges) ? thirdPartyBridges.value.bridges.length : 0
  return count > 0 ? `桥 ${count} 个` : '桥待配置'
})
const bridgeConfigHint = computed(() => {
  if (bridgeForm.transport === 'mock') return '先跑通链路'
  if (bridgeForm.dialect === 'ycy-api-bridge') return 'YCY 命令桥'
  if (bridgeForm.transport === 'websocket') return bridgeForm.allowRemote ? 'WS 远程桥' : 'WS 本机桥'
  if (bridgeForm.allowRemote) return '远程已允许'
  return 'HTTP 兼容'
})
const bridgeEndpointPlaceholder = computed(() => {
  if (bridgeForm.transport === 'http') return 'http://127.0.0.1:8920/dglab'
  if (bridgeForm.transport === 'mock') return 'mock 模式无需 endpoint'
  return 'ws://127.0.0.1:8920/dglab'
})

watch(() => bridgeForm.adapterId, (adapterId) => {
  if (adapterId === 'yokonex-open' && bridgeForm.transport === 'websocket') {
    bridgeForm.dialect = 'ycy-api-bridge'
    if (!bridgeForm.endpoint || bridgeForm.endpoint.includes('/dglab')) bridgeForm.endpoint = 'ws://127.0.0.1:3001'
    return
  }
  if (bridgeForm.dialect === 'ycy-api-bridge') bridgeForm.dialect = 'st-iot-bridge-v1'
})
const gameAdapterLine = computed(() => {
  if (!gameAdapterSummary.value) return '玩法插件'
  const count = Number(gameAdapterSummary.value?.adapterCount || 0)
  return count > 0 ? `${count} 个插件事件` : '插件待接入'
})
const orchestratorPlanLine = computed(() => {
  if (!orchestratorPlan.value) return '只预演，不打设备'
  const ok = Number(orchestratorPlan.value?.actions?.length || 0)
  const rejected = Number(orchestratorPlan.value?.rejected?.length || 0)
  return rejected > 0 ? `${ok} 可执行 · ${rejected} 已拦截` : `${ok} 条安全计划`
})
const petHeadline = computed(() => {
  if (sensorLoopEnabled.value && proactiveEnabled.value) return '小念双闭环'
  if (sensorLoopEnabled.value) return '体感闭环中'
  if (proactiveEnabled.value) return '主动回合中'
  if (screenWatchActive.value) return '屏幕观察中'
  if (activeDevice.value?.connected && aiReady.value) return '小念在线'
  if (activeDevice.value?.connected) return '等剧情模型'
  return '等设备'
})
const petHint = computed(() => {
  if (autoPilotRuntimeActive.value) return autoPilotLabel.value
  if (screenWatchActive.value) return `${screenWatchCount.value || 0} 帧上下文`
  if (activeDevice.value?.connected && aiReady.value) return activeDeviceLabel.value
  if (activeDevice.value?.connected) return '保存模型后可控设备'
  return '去设备接入'
})

function currentPageContext() {
  const title = String(route.meta?.title || route.name || '当前页面')
  const path = route.fullPath || '/'
  const screen = screenContext.value && screenContextAttached.value ? `\n[小念刚刚看到的屏幕]\n${screenContext.value}` : ''
  const watching = screenWatchActive.value ? '\n[屏幕观察] 用户已手动开启持续观察；如果摘要不足，请提醒用户等待下一帧或重新授权。' : ''
  return `[当前页面] ${title} ${path}${screen}${watching}\n请把这作为上下文，不要复述技术名词；如果需要控制设备，必须遵守安全上限和当前玩法接管状态。`
}

function pushMessage(role: PetMessage['role'], content: string) {
  const text = String(content || '').trim()
  if (!text) return
  messages.value.push({ role, content: text })
  scrollThread()
}

function scrollThread() {
  nextTick(() => {
    const el = threadRef.value
    if (!el) return
    el.scrollTop = el.scrollHeight
  })
}

async function loadSummary() {
  try {
    summary.value = await fetchJson('/api/onboarding/summary')
    syncAutoPilotStream()
  } catch (_) {
    // 小念入口不能阻塞页面主流程；状态下次轮询自愈。
  }
}

function applyAutoPilotStatus(status: any) {
  summary.value = {
    ...(summary.value || {}),
    autoPilot: status || {},
  }
}

function closeAutoPilotStream() {
  if (!autoPilotEventSource) return
  try { autoPilotEventSource.close() } catch (_) {}
  autoPilotEventSource = null
}

function syncAutoPilotStream() {
  const status = autoPilotStatus.value
  const active = !!status?.enabled || !!status?.proactiveEnabled
  if (!active) {
    closeAutoPilotStream()
    return
  }
  if (autoPilotEventSource) return
  try {
    autoPilotEventSource = new EventSource('/api/autopilot/stream')
    autoPilotEventSource.addEventListener('status', (event: MessageEvent) => {
      try { applyAutoPilotStatus(JSON.parse(event.data)) } catch (_) {}
    })
    autoPilotEventSource.addEventListener('output', (event: MessageEvent) => {
      try { void onAutoPilotOutput(JSON.parse(event.data)) } catch (_) {}
    })
    autoPilotEventSource.addEventListener('fail', (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data)
        pushMessage('system', `自动运行暂缓：${payload?.message || '未知错误'}`)
      } catch (_) {}
    })
  } catch (_) {
    autoPilotEventSource = null
  }
}

function applyVoiceConfig(config: any) {
  if (!config || typeof config !== 'object') return
  voiceConfig.groqApiKeySaved = !!config.groqApiKeySaved
  voiceConfig.sttModel = String(config.sttModel || voiceConfig.sttModel)
  voiceConfig.sttLanguage = String(config.sttLanguage || voiceConfig.sttLanguage)
  voiceConfig.sttPrompt = String(config.sttPrompt || voiceConfig.sttPrompt)
  voiceConfig.ttsMode = String(config.ttsMode || 'browser') === 'groq' ? 'groq' : 'browser'
  voiceConfig.ttsModel = String(config.ttsModel || voiceConfig.ttsModel)
  voiceConfig.ttsVoice = String(config.ttsVoice || voiceConfig.ttsVoice)
  voiceConfig.ttsFormat = String(config.ttsFormat || voiceConfig.ttsFormat)
  voiceConfig.visionModel = String(config.visionModel || voiceConfig.visionModel)
  voiceForm.sttModel = voiceConfig.sttModel
  voiceForm.ttsMode = voiceConfig.ttsMode
  voiceForm.ttsModel = voiceConfig.ttsModel
  voiceForm.ttsVoice = voiceConfig.ttsVoice
  voiceForm.visionModel = voiceConfig.visionModel
}

async function loadVoiceConfig() {
  try {
    const res: any = await fetchJson('/api/voice/config')
    applyVoiceConfig(res?.config || res)
    voiceSetupOpen.value = !voiceConfig.groqApiKeySaved
  } catch (_) {
    voiceStatus.value = '语音配置读取失败；文字控制不受影响。'
  }
}

async function saveVoiceConfig() {
  voiceSaving.value = true
  try {
    const res: any = await apiPost('/api/voice/config', {
      groqApiKey: voiceKeyDraft.value,
      sttModel: voiceForm.sttModel,
      ttsMode: voiceForm.ttsMode,
      ttsModel: voiceForm.ttsModel,
      ttsVoice: voiceForm.ttsVoice,
      visionModel: voiceForm.visionModel,
    })
    applyVoiceConfig(res?.config || res)
    voiceKeyDraft.value = ''
    voiceStatus.value = voiceConfig.groqApiKeySaved ? '语音层已保存。开麦会使用你的密钥转写。' : '朗读可用本地浏览器；语音识别仍需密钥。'
    if (voiceConfig.groqApiKeySaved) voiceSetupOpen.value = false
    ElMessage.success('小念语音层已保存')
  } catch (error: any) {
    voiceStatus.value = error?.message || '语音层保存失败'
    ElMessage.error(voiceStatus.value)
  } finally {
    voiceSaving.value = false
  }
}

async function sendChat() {
  const text = draft.value.trim()
  if (!text || chatSending.value) return
  if (!aiReady.value) {
    activeTab.value = 'chat'
    ElMessage.warning('请先在设备接入页保存剧情模型')
    return
  }
  draft.value = ''
  pushMessage('user', text)
  chatSending.value = true
  try {
    const res: any = await fetchJson('/api/chat/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        sessionId: PET_SESSION_ID,
        deviceId: activeDevice.value?.id || '',
        systemReminder: currentPageContext(),
      }),
    })
    const reply = String(res?.reply || '(无回复)').trim()
    pushMessage('assistant', reply)
    if (Array.isArray(res?.commands) && res.commands.length) {
      const ok = res.commands.filter((cmd: any) => cmd?.result?.ok !== false).length
      const fail = Math.max(0, res.commands.length - ok)
      pushMessage('system', fail > 0
        ? `设备指令部分落地：成功 ${ok}，失败 ${fail}`
        : `设备指令已落地：${ok}/${res.commands.length}`)
      await loadSummary()
    }
    void speak(reply)
  } catch (error: any) {
    pushMessage('assistant', `没成：${error?.message || error}`)
  } finally {
    chatSending.value = false
  }
}

async function onAutoPilotOutput(payload: any) {
  const reply = String(payload?.reply || '').trim()
  const trigger = String(payload?.trigger || '').trim()
  const label = trigger === 'proactive' ? '主动回合' : '体感闭环'
  if (reply) {
    pushMessage('assistant', `【${label}】${reply}`)
    void speak(reply)
  }
  if (Array.isArray(payload?.commands) && payload.commands.length > 0) {
    const ok = payload.commands.filter((cmd: any) => cmd?.result?.ok !== false).length
    const fail = Math.max(0, payload.commands.length - ok)
    pushMessage('system', fail > 0
      ? `${label}设备指令部分落地：成功 ${ok}，失败 ${fail}`
      : `${label}设备指令已落地：${ok}/${payload.commands.length}`)
  }
  await loadSummary()
}

async function toggleAutoPilot() {
  if (!aiReady.value) {
    ElMessage.warning('请先保存剧情模型')
    return
  }
  if (!activeDevice.value?.connected) {
    ElMessage.warning('请先接入在线设备')
    return
  }
  actionBusy.value = 'autopilot'
  try {
    const next = !autoPilotStatus.value?.enabled
    const res: any = await apiPost('/api/autopilot/toggle', {
      enabled: next,
      deviceId: activeDevice.value?.id || '',
    })
    applyAutoPilotStatus(res)
    syncAutoPilotStream()
    pushMessage('system', next ? '体感闭环已开启：传感器变化会自动喂给小念。' : '体感闭环已关闭。')
  } catch (error: any) {
    ElMessage.error(error?.message || '体感闭环切换失败')
  } finally {
    actionBusy.value = ''
  }
}

async function toggleProactiveCompanion() {
  if (!aiReady.value) {
    ElMessage.warning('请先保存剧情模型')
    return
  }
  if (!activeDevice.value?.connected) {
    ElMessage.warning('请先接入在线设备')
    return
  }
  actionBusy.value = 'proactive'
  try {
    const next = !proactiveEnabled.value
    const res: any = await apiPost('/api/autopilot/proactive', {
      enabled: next,
      deviceId: activeDevice.value?.id || '',
    })
    applyAutoPilotStatus(res)
    syncAutoPilotStream()
    pushMessage('system', next ? '主动回合已开启：小念会由后端随机间隔自然开口，并遵守安全链路。' : '主动回合已关闭。')
  } catch (error: any) {
    ElMessage.error(error?.message || '主动回合切换失败')
  } finally {
    actionBusy.value = ''
  }
}

async function stopAll() {
  stopping.value = true
  try {
    await apiPost('/api/device-spirit/stop', { deviceId: activeDevice.value?.id || '' })
    pushMessage('system', '已请求暂停当前设备输出')
    await loadSummary()
    ElMessage.success('已暂停设备')
  } catch (error: any) {
    ElMessage.error(error?.message || '暂停失败')
  } finally {
    stopping.value = false
  }
}

async function speak(text: string) {
  if (!ttsEnabled.value) return
  const clean = String(text || '').replace(/^【[^】]+】/, '').trim()
  if (!clean) return
  stopSpeaking()
  if (voiceConfig.ttsMode === 'groq' && voiceConfig.groqApiKeySaved) {
    try {
      const res = await fetch('/api/voice/speech', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: clean.slice(0, 180) }),
      })
      if (!res.ok) throw new Error('云端朗读失败，已改用浏览器声音')
      const blob = await res.blob()
      currentAudio = new Audio(URL.createObjectURL(blob))
      currentAudio.onended = () => {
        if (currentAudio?.src) URL.revokeObjectURL(currentAudio.src)
        currentAudio = null
      }
      await currentAudio.play()
      return
    } catch (error: any) {
      voiceStatus.value = error?.message || '云端朗读失败，已改用浏览器声音'
    }
  }
  if ('speechSynthesis' in window) {
    const utterance = new SpeechSynthesisUtterance(clean.slice(0, 220))
    utterance.lang = 'zh-CN'
    utterance.rate = 1
    utterance.pitch = 1.04
    window.speechSynthesis.speak(utterance)
  }
}

function stopSpeaking() {
  try { window.speechSynthesis?.cancel() } catch (_) {}
  if (currentAudio) {
    try { currentAudio.pause(); URL.revokeObjectURL(currentAudio.src) } catch (_) {}
    currentAudio = null
  }
}

async function toggleRecording() {
  if (recording.value) {
    stopRecording()
    return
  }
  if (!voiceConfig.groqApiKeySaved) {
    activeTab.value = 'voice'
    voiceStatus.value = '请先保存自己的语音服务密钥，再让小念听你说话。'
    return
  }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    voiceStatus.value = '当前浏览器不支持录音，请换 Edge/Chrome 或使用文字输入。'
    ElMessage.warning(voiceStatus.value)
    return
  }
  try {
    audioStream = await navigator.mediaDevices.getUserMedia({ audio: true })
    audioChunks = []
    mediaRecorder = new MediaRecorder(audioStream)
    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) audioChunks.push(event.data)
    }
    mediaRecorder.onstop = () => {
      if (discardRecordingOnStop) {
        discardRecordingOnStop = false
        discardRecording()
        return
      }
      void submitRecording()
    }
    mediaRecorder.start()
    recording.value = true
    voiceStatus.value = '小念在听，点“停止识别”结束。'
  } catch (error: any) {
    voiceStatus.value = error?.message || '麦克风授权失败'
    ElMessage.warning(voiceStatus.value)
  }
}

function discardRecording() {
  try { audioStream?.getTracks().forEach((track) => track.stop()) } catch (_) {}
  audioStream = null
  mediaRecorder = null
  audioChunks = []
  transcribing.value = false
}

function stopRecording(discard = false) {
  discardRecordingOnStop = discard
  recording.value = false
  try {
    if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop()
    else if (discard) discardRecording()
  } catch (_) {
    if (discard) discardRecording()
    else void submitRecording()
  }
}

async function submitRecording() {
  discardRecordingOnStop = false
  try { audioStream?.getTracks().forEach((track) => track.stop()) } catch (_) {}
  audioStream = null
  mediaRecorder = null
  if (!audioChunks.length) {
    voiceStatus.value = '没有录到声音。'
    return
  }
  transcribing.value = true
  voiceStatus.value = '正在转成文字。'
  try {
    const blob = new Blob(audioChunks, { type: audioChunks[0]?.type || 'audio/webm' })
    const form = new FormData()
    form.append('audio', blob, 'xiaonian-voice.webm')
    const res: any = await fetchJson('/api/voice/transcribe', { method: 'POST', body: form })
    const text = String(res?.text || '').trim()
    if (!text) {
      voiceStatus.value = '没听清，可以再说一次。'
      return
    }
    draft.value = text
    voiceStatus.value = `听到了：${text}`
    if (voiceAutoSend.value) void sendChat()
  } catch (error: any) {
    voiceStatus.value = error?.message || '语音识别失败'
    ElMessage.error(voiceStatus.value)
  } finally {
    transcribing.value = false
    audioChunks = []
  }
}

function requireScreenPrerequisites() {
  if (!voiceConfig.groqApiKeySaved) {
    activeTab.value = 'voice'
    voiceStatus.value = '看屏幕需要视觉模型密钥，因为截图要交给模型理解。'
    return false
  }
  const getDisplayMedia = (navigator.mediaDevices as any)?.getDisplayMedia
  if (typeof getDisplayMedia !== 'function') {
    ElMessage.warning('当前环境不支持屏幕授权截图')
    return false
  }
  return true
}

async function requestScreenStream() {
  const getDisplayMedia = (navigator.mediaDevices as any)?.getDisplayMedia
  return getDisplayMedia.call(navigator.mediaDevices, { video: true, audio: false }) as Promise<MediaStream>
}

async function analyzeScreenStream(stream: MediaStream, prompt: string) {
  const video = document.createElement('video')
  video.srcObject = stream
  video.muted = true
  video.playsInline = true
  await video.play()
  await new Promise((resolve) => window.setTimeout(resolve, 220))

  const canvas = document.createElement('canvas')
  const width = Math.min(1280, video.videoWidth || 1280)
  const height = Math.max(1, Math.round(width * ((video.videoHeight || 720) / Math.max(1, video.videoWidth || 1280))))
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')?.drawImage(video, 0, 0, width, height)
  video.pause()
  video.srcObject = null

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  if (!blob) throw new Error('截图生成失败')
  const form = new FormData()
  form.append('image', blob, 'screen.jpg')
  form.append('prompt', prompt)
  const res: any = await fetchJson('/api/voice/vision', { method: 'POST', body: form })
  return String(res?.text || '').trim() || '已看屏幕，但没有识别出明显内容。'
}

async function captureScreenContext() {
  if (!requireScreenPrerequisites()) return
  screenBusy.value = true
  let stream: MediaStream | null = null
  try {
    stream = await requestScreenStream()
    screenContext.value = await analyzeScreenStream(
      stream,
      '请识别这张屏幕里用户正在浏览、阅读、观看或操作的内容，输出中文摘要，并列出小念接下来可以怎么配合，不超过 4 句。',
    )
    screenWatchStatus.value = '已更新一帧屏幕上下文。'
    pushMessage('system', `屏幕上下文已更新：${screenContext.value}`)
  } catch (error: any) {
    ElMessage.warning(error?.message || '看屏幕失败')
  } finally {
    try { stream?.getTracks().forEach((track) => track.stop()) } catch (_) {}
    screenBusy.value = false
  }
}

function clearScreenContext() {
  screenContext.value = ''
  screenWatchCount.value = 0
  screenWatchStatus.value = screenWatchActive.value ? '持续观察中，下一帧会重新生成上下文。' : '屏幕上下文已清空。'
}

function stopScreenWatch(message = '持续观察已停止。') {
  if (screenWatchTimer) window.clearInterval(screenWatchTimer)
  screenWatchTimer = null
  try { screenWatchStream?.getTracks().forEach((track) => track.stop()) } catch (_) {}
  screenWatchStream = null
  screenWatchActive.value = false
  if (message) screenWatchStatus.value = message
}

async function runScreenWatchTick() {
  if (!screenWatchActive.value || !screenWatchStream || screenBusy.value) return
  screenBusy.value = true
  try {
    const nextContext = await analyzeScreenStream(
      screenWatchStream,
      '你是小念的屏幕观察层。请用中文提炼当前屏幕的新上下文，适合网页、小说、B站/视频、游戏四类场景；只输出能帮助后续对话或游戏联动的变化点，不超过 3 句。',
    )
    if (!screenWatchActive.value || !screenWatchStream) return
    screenContext.value = nextContext
    screenWatchCount.value += 1
    screenWatchStatus.value = `持续观察中，已更新 ${screenWatchCount.value} 帧。`
  } catch (error: any) {
    stopScreenWatch(error?.message || '屏幕观察中断，已自动停止。')
    ElMessage.warning(screenWatchStatus.value)
  } finally {
    screenBusy.value = false
  }
}

function scheduleScreenWatch() {
  if (screenWatchTimer) window.clearInterval(screenWatchTimer)
  screenWatchTimer = window.setInterval(() => { void runScreenWatchTick() }, screenWatchIntervalMs.value)
}

async function startScreenWatch() {
  if (!requireScreenPrerequisites()) return
  screenBusy.value = true
  try {
    screenWatchStream = await requestScreenStream()
    screenWatchStream.getVideoTracks().forEach((track) => {
      track.addEventListener('ended', () => stopScreenWatch('系统屏幕共享已结束。'), { once: true })
    })
    screenWatchActive.value = true
    screenWatchCount.value = 0
    screenWatchStatus.value = `持续观察已开启，每 ${Math.round(screenWatchIntervalMs.value / 1000)} 秒更新一次。`
    scheduleScreenWatch()
    screenBusy.value = false
    await runScreenWatchTick()
    pushMessage('system', '你已授权小念持续观察屏幕；关闭前她会持续更新画面摘要，但不会暗中运行。')
  } catch (error: any) {
    stopScreenWatch('')
    ElMessage.warning(error?.message || '持续观察授权失败')
  } finally {
    screenBusy.value = false
  }
}

function toggleScreenWatch() {
  if (screenWatchActive.value) {
    stopScreenWatch()
    return
  }
  void startScreenWatch()
}

function runSelectedScreenMode() {
  if (screenWatchActive.value) {
    stopScreenWatch()
    return
  }
  if (screenConsentMode.value === 'watch') {
    void startScreenWatch()
    return
  }
  void captureScreenContext()
}

function handleScreenRailClick() {
  if (screenWatchActive.value) {
    stopScreenWatch()
    return
  }
  activeTab.value = 'sense'
}

function askWithScreenContext() {
  if (!screenContext.value) return
  draft.value = '结合你刚刚看到的屏幕，继续陪我推进剧情或帮我操作设备。'
  activeTab.value = 'chat'
  void sendChat()
}

function launchContextMode(mode: 'video' | 'novel' | 'game' | 'web') {
  const labels = {
    video: '观影陪看',
    novel: '小说陪读',
    game: '游戏陪跑',
    web: '网页协助',
  }
  const prompts = {
    video: '进入观影陪看模式：如果已有屏幕上下文，就结合视频/弹幕/节奏陪我吐槽和推进互动；如果没有看到屏幕，先提醒我点“看当前屏幕”。适合设备反馈时，只用安全链路轻量控制。',
    novel: '进入小说陪读模式：如果已有屏幕上下文，就结合文字氛围陪读、接戏、延展剧情；如果没有看到屏幕，先提醒我点“看当前屏幕”。不要复述工具名。',
    game: '进入游戏陪跑模式：如果已有屏幕上下文，就结合游戏状态提醒节奏、烘托紧张感；如果没有看到屏幕，先提醒我点“看当前屏幕”。设备反馈必须遵守安全上限。',
    web: '进入网页协助模式：如果已有屏幕上下文，就结合网页内容判断下一步；如果没有看到屏幕，先提醒我点“看当前屏幕”。',
  }
  draft.value = prompts[mode]
  activeTab.value = 'chat'
  void sendChat()
}

function dismissGuide() {
  showGuide.value = false
  try { localStorage.setItem(GUIDE_KEY, '1') } catch (_) {}
}

function go(path: string) {
  void router.push(path)
  petOpen.value = false
}

async function loadDeviceAdapters() {
  linkBusy.value = 'scan'
  try {
    adapterSummary.value = await fetchJson('/api/device-adapters/devices')
  } catch (error: any) {
    ElMessage.error(error?.message || '设备能力扫描失败')
  } finally {
    linkBusy.value = ''
  }
}

async function loadAdapterCoverage() {
  linkBusy.value = 'coverage'
  try {
    adapterCoverage.value = await fetchJson('/api/device-adapters/coverage')
  } catch (error: any) {
    ElMessage.error(error?.message || '协议覆盖读取失败')
  } finally {
    linkBusy.value = ''
  }
}

async function loadThirdPartyBridges() {
  linkBusy.value = 'bridges'
  try {
    thirdPartyBridges.value = await fetchJson('/api/device-adapters/third-party-bridges')
  } catch (error: any) {
    ElMessage.error(error?.message || '第三方桥读取失败')
  } finally {
    linkBusy.value = ''
  }
}

async function toggleBridgeConfig() {
  bridgeConfigOpen.value = !bridgeConfigOpen.value
  if (!thirdPartyBridges.value) await loadThirdPartyBridges()
  const first = Array.isArray(thirdPartyBridges.value?.bridges) ? thirdPartyBridges.value.bridges[0] : null
  if (first && bridgeConfigOpen.value) {
    bridgeForm.id = String(first.id || bridgeForm.id)
    bridgeForm.adapterId = String(first.adapterId || bridgeForm.adapterId)
    bridgeForm.transport = String(first.transport || bridgeForm.transport)
    bridgeForm.dialect = String(first.dialect || bridgeForm.dialect)
    bridgeForm.endpoint = String(first.endpoint || '')
    bridgeForm.apiKey = ''
    bridgeForm.allowRemote = !!first.allowRemote
  }
}

async function saveThirdPartyBridge() {
  linkBusy.value = 'save-bridge'
  try {
    const res: any = await apiPost('/api/device-adapters/third-party-bridges', {
      id: bridgeForm.id,
      adapterId: bridgeForm.adapterId,
      transport: bridgeForm.transport,
      dialect: bridgeForm.dialect,
      endpoint: bridgeForm.endpoint,
      apiKey: bridgeForm.apiKey,
      allowRemote: bridgeForm.allowRemote,
      enabled: true,
    })
    bridgeForm.apiKey = ''
    await loadThirdPartyBridges()
    ElMessage.success(res?.bridge?.transport === 'mock' ? '第三方桥 mock 槽已保存' : '第三方桥已保存')
  } catch (error: any) {
    ElMessage.error(error?.message || '第三方桥保存失败')
  } finally {
    linkBusy.value = ''
  }
}

async function probeThirdPartyBridge() {
  linkBusy.value = 'probe-bridge'
  try {
    const res: any = await apiPost('/api/device-adapters/third-party-bridges/probe', {
      id: bridgeForm.id,
      adapterId: bridgeForm.adapterId,
      transport: bridgeForm.transport,
      dialect: bridgeForm.dialect,
      endpoint: bridgeForm.endpoint,
      apiKey: bridgeForm.apiKey,
      allowRemote: bridgeForm.allowRemote,
      enabled: true,
    })
    bridgeProbeStatus.value = res?.result?.mocked
      ? 'Mock 探活通过。可以先用它验证编排链路。'
      : `探活通过：${String(res?.result?.dialect || res?.result?.transport || bridgeForm.transport)}`
    ElMessage.success('第三方桥探活通过')
  } catch (error: any) {
    bridgeProbeStatus.value = error?.message || '第三方桥探活失败'
    ElMessage.error(bridgeProbeStatus.value)
  } finally {
    linkBusy.value = ''
  }
}

async function loadGameAdapterSummary() {
  linkBusy.value = 'games'
  try {
    gameAdapterSummary.value = await fetchJson('/api/game-adapters/summary')
  } catch (error: any) {
    ElMessage.error(error?.message || '玩法插件读取失败')
  } finally {
    linkBusy.value = ''
  }
}

async function previewOrchestration() {
  linkBusy.value = 'plan'
  try {
    const onlineTargets = devices.value
      .filter((device: any) => device?.connected)
      .map((device: any) => ({ id: device.id, capability: 'pulse' }))
    if (!onlineTargets.length) {
      orchestratorPlan.value = { actions: [], rejected: [{ reason: '暂无在线设备' }] }
      ElMessage.warning('暂无在线设备可预演')
      return
    }
    orchestratorPlan.value = await apiPost('/api/orchestrator/plan', {
      intent: {
        source: 'ai',
        capability: 'pulse',
        intensity: 36,
        durationMs: 1200,
        targets: onlineTargets,
        reason: '小念联动页安全预演',
      },
      context: {
        devices: devices.value,
        limits: { maxIntensity: 42, maxDurationMs: 3000 },
      },
    })
  } catch (error: any) {
    ElMessage.error(error?.message || '安全预演失败')
  } finally {
    linkBusy.value = ''
  }
}

function clampPetPosition(right: number, bottom: number) {
  const maxRight = Math.max(8, window.innerWidth - 72)
  const maxBottom = Math.max(8, window.innerHeight - 72)
  petPosition.right = Math.max(8, Math.min(maxRight, Math.round(right)))
  petPosition.bottom = Math.max(8, Math.min(maxBottom, Math.round(bottom)))
}

function loadPetPosition() {
  try {
    const parsed = JSON.parse(localStorage.getItem(POSITION_KEY) || '{}')
    if (Number.isFinite(Number(parsed.right)) && Number.isFinite(Number(parsed.bottom))) {
      clampPetPosition(Number(parsed.right), Number(parsed.bottom))
    }
  } catch (_) {}
}

function savePetPosition() {
  try { localStorage.setItem(POSITION_KEY, JSON.stringify({ right: petPosition.right, bottom: petPosition.bottom })) } catch (_) {}
}

function loadPetDisplay() {
  try {
    const parsed = JSON.parse(localStorage.getItem(DISPLAY_KEY) || '{}')
    panelDensity.value = parsed.density === 'roomy' ? 'roomy' : 'compact'
    panelOpacity.value = Math.max(72, Math.min(100, Number.parseInt(parsed.opacity, 10) || 94))
  } catch (_) {
    panelDensity.value = 'compact'
    panelOpacity.value = 94
  }
}

function savePetDisplay() {
  panelOpacity.value = Math.max(72, Math.min(100, Number(panelOpacity.value) || 94))
  try {
    localStorage.setItem(DISPLAY_KEY, JSON.stringify({
      density: panelDensity.value,
      opacity: panelOpacity.value,
    }))
  } catch (_) {}
}

function setPanelDensity(value: 'compact' | 'roomy') {
  panelDensity.value = value
  savePetDisplay()
}

function resetPetDisplay() {
  panelDensity.value = 'compact'
  panelOpacity.value = 94
  clampPetPosition(18, 18)
  savePetDisplay()
  savePetPosition()
}

function handlePetPointerDown(event: PointerEvent) {
  if (event.button !== 0) return
  dragState = {
    active: true,
    moved: false,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startRight: petPosition.right,
    startBottom: petPosition.bottom,
  }
  try { (event.currentTarget as HTMLElement)?.setPointerCapture(event.pointerId) } catch (_) {}
}

function handlePetPointerMove(event: PointerEvent) {
  if (!dragState?.active || event.pointerId !== dragState.pointerId) return
  const dx = event.clientX - dragState.startX
  const dy = event.clientY - dragState.startY
  if (Math.abs(dx) + Math.abs(dy) > 6) dragState.moved = true
  if (!dragState.moved) return
  clampPetPosition(dragState.startRight - dx, dragState.startBottom - dy)
}

function handlePetPointerUp(event: PointerEvent) {
  if (!dragState?.active || event.pointerId !== dragState.pointerId) return
  const moved = dragState.moved
  dragState = null
  try { (event.currentTarget as HTMLElement)?.releasePointerCapture(event.pointerId) } catch (_) {}
  if (moved) {
    savePetPosition()
    return
  }
  petOpen.value = !petOpen.value
}

function handlePetPointerCancel(event: PointerEvent) {
  if (!dragState?.active || event.pointerId !== dragState.pointerId) return
  dragState = null
}

function handleWindowResize() {
  clampPetPosition(petPosition.right, petPosition.bottom)
}

watch(petOpen, (open) => {
  if (open && document.visibilityState !== 'hidden') void loadSummary()
})

watch(activeTab, (tab) => {
  if (tab === 'link' && !adapterSummary.value) void loadDeviceAdapters()
  if (tab === 'link' && !adapterCoverage.value) void loadAdapterCoverage()
  if (tab === 'link' && !thirdPartyBridges.value) void loadThirdPartyBridges()
  if (tab === 'link' && !gameAdapterSummary.value) void loadGameAdapterSummary()
})

function stopSummaryPolling() {
  if (!refreshTimer) return
  window.clearInterval(refreshTimer)
  refreshTimer = null
}

function startSummaryPolling() {
  if (document.visibilityState === 'hidden' || refreshTimer) return
  refreshTimer = window.setInterval(() => { void loadSummary() }, SUMMARY_REFRESH_INTERVAL_MS)
}

function handlePetVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    stopSummaryPolling()
    closeAutoPilotStream()
    return
  }
  void loadSummary()
  startSummaryPolling()
}

onMounted(async () => {
  try { showGuide.value = localStorage.getItem(GUIDE_KEY) !== '1' } catch (_) { showGuide.value = true }
  loadPetPosition()
  loadPetDisplay()
  await Promise.all([loadSummary(), loadVoiceConfig()])
  startSummaryPolling()
  document.addEventListener('visibilitychange', handlePetVisibilityChange)
  window.addEventListener('resize', handleWindowResize, { passive: true })
})

onUnmounted(() => {
  stopSummaryPolling()
  document.removeEventListener('visibilitychange', handlePetVisibilityChange)
  window.removeEventListener('resize', handleWindowResize)
  closeAutoPilotStream()
  stopScreenWatch('')
  stopRecording(true)
  stopSpeaking()
})
</script>

<style scoped>
.xn-pet {
  position: fixed;
  right: max(18px, env(safe-area-inset-right));
  bottom: max(18px, env(safe-area-inset-bottom));
  z-index: 1300;
  font-family: "SF Pro Rounded", "HarmonyOS Sans SC", "PingFang SC", sans-serif;
  color: #17313b;
}
.xn-pet__orb {
  position: relative;
  display: grid;
  grid-template-columns: 52px minmax(0, 132px);
  align-items: center;
  gap: 9px;
  min-width: 204px;
  min-height: 66px;
  padding: 7px 12px 7px 7px;
  border: 1px solid rgba(255,255,255,.72);
  border-radius: 999px;
  color: inherit;
  background:
    radial-gradient(90% 150% at 18% -20%, rgba(255,255,255,.95), rgba(255,255,255,.28) 48%, transparent 70%),
    linear-gradient(135deg, rgba(255,255,255,.7), rgba(222,245,241,.46)),
    rgba(255,255,255,.58);
  box-shadow:
    0 18px 44px rgba(31,54,66,.18),
    inset 0 1px 0 rgba(255,255,255,.9),
    inset 0 -1px rgba(64,98,108,.08);
  backdrop-filter: blur(24px) saturate(1.5) brightness(1.05);
  -webkit-backdrop-filter: blur(24px) saturate(1.5) brightness(1.05);
  cursor: pointer;
  overflow: hidden;
  touch-action: none;
  user-select: none;
}
.xn-pet__halo {
  position: absolute;
  inset: -40%;
  background: conic-gradient(from 140deg, rgba(52,199,154,.24), rgba(45,140,255,.2), rgba(255,178,75,.2), rgba(52,199,154,.24));
  filter: blur(18px);
  opacity: .76;
  animation: xnDrift 8s ease-in-out infinite alternate;
}
.xn-pet__face {
  position: relative;
  z-index: 1;
  display: block;
  width: 52px;
  height: 52px;
  border-radius: 20px 20px 22px 22px;
  background:
    radial-gradient(circle at 33% 35%, rgba(255,255,255,.72), transparent 16%),
    linear-gradient(180deg, #fff7ee 0%, #f7d7bf 68%, #efbea4 100%);
  box-shadow:
    0 12px 22px rgba(45,140,255,.2),
    inset 0 1px rgba(255,255,255,.78),
    inset 0 -1px rgba(149,78,54,.12);
  animation: xnFloat 4.6s ease-in-out infinite;
}
.xn-pet__face::after {
  content: '';
  position: absolute;
  left: 17px;
  top: 35px;
  width: 18px;
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(255,120,136,.18), rgba(255,120,136,.08));
}
.xn-pet__ear {
  position: absolute;
  top: -5px;
  width: 17px;
  height: 18px;
  border-radius: 12px 12px 6px 12px;
  background: linear-gradient(145deg, #7ed9f4, #2d8cff);
  box-shadow: inset 0 1px rgba(255,255,255,.42), 0 5px 10px rgba(45,140,255,.16);
}
.xn-pet__ear--left { left: 4px; transform: rotate(-18deg); }
.xn-pet__ear--right { right: 4px; transform: scaleX(-1) rotate(-18deg); }
.xn-pet__hair {
  position: absolute;
  inset: -2px 5px auto;
  height: 24px;
  border-radius: 18px 18px 10px 10px;
  background:
    radial-gradient(circle at 32% 82%, #2cc8b0 0 21%, transparent 22%),
    radial-gradient(circle at 56% 84%, #2a9de2 0 22%, transparent 23%),
    linear-gradient(135deg, #32d6b2, #2d8cff);
  box-shadow: inset 0 1px rgba(255,255,255,.34);
}
.xn-pet__bang {
  position: absolute;
  top: 13px;
  width: 14px;
  height: 16px;
  border-radius: 999px 999px 999px 4px;
  background: linear-gradient(180deg, #31d1b1, #2d8cff);
}
.xn-pet__bang--left { left: 15px; transform: rotate(16deg); }
.xn-pet__bang--right { right: 14px; transform: scaleX(-1) rotate(20deg); }
.xn-pet__eye {
  position: absolute;
  top: 27px;
  width: 7px;
  height: 9px;
  border-radius: 999px;
  background: #153449;
  box-shadow: inset 1px 1px rgba(255,255,255,.55);
  animation: xnBlink 5.6s ease-in-out infinite;
}
.xn-pet__eye--left { left: 17px; }
.xn-pet__eye--right { right: 17px; }
.xn-pet__cheek {
  position: absolute;
  top: 35px;
  width: 8px;
  height: 4px;
  border-radius: 999px;
  background: rgba(255,117,132,.3);
}
.xn-pet__cheek--left { left: 9px; }
.xn-pet__cheek--right { right: 9px; }
.xn-pet__mouth {
  position: absolute;
  left: 24px;
  top: 38px;
  width: 5px;
  height: 3px;
  border-radius: 0 0 999px 999px;
  border-bottom: 2px solid rgba(55,47,58,.64);
}
.xn-pet__mini {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  text-align: left;
}
.xn-pet__mini strong,
.xn-pet__mini em {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.xn-pet__mini strong { font-size: 13px; font-weight: 800; letter-spacing: .04em; }
.xn-pet__mini em { color: #607782; font-size: 11px; font-style: normal; }
.xn-pet[data-tone='auto'] .xn-pet__ear,
.xn-pet[data-tone='auto'] .xn-pet__hair,
.xn-pet[data-tone='auto'] .xn-pet__bang { filter: hue-rotate(34deg) saturate(1.08); }
.xn-pet[data-tone='warn'] .xn-pet__ear,
.xn-pet[data-tone='warn'] .xn-pet__hair,
.xn-pet[data-tone='warn'] .xn-pet__bang { filter: hue-rotate(128deg) saturate(1.2); }
.xn-pet[data-tone='idle'] .xn-pet__ear,
.xn-pet[data-tone='idle'] .xn-pet__hair,
.xn-pet[data-tone='idle'] .xn-pet__bang { filter: grayscale(.55) saturate(.7); }

.xn-panel {
  position: absolute;
  right: 0;
  bottom: 72px;
  width: min(390px, calc(100vw - 24px));
  max-height: min(720px, calc(100vh - 112px));
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid rgba(255,255,255,.72);
  border-radius: 26px;
  background:
    radial-gradient(120% 160% at 14% -28%, rgba(255,255,255,.96), rgba(255,255,255,.24) 52%, transparent 72%),
    radial-gradient(90% 90% at 100% 100%, rgba(45,140,255,.13), transparent 68%),
    linear-gradient(138deg, rgba(255,255,255,.74), rgba(236,248,247,.56)),
    rgba(255,255,255,.6);
  box-shadow:
    0 28px 66px rgba(31,54,66,.24),
    inset 0 1px 0 rgba(255,255,255,.92),
    inset 0 -18px 28px rgba(38,78,96,.06);
  backdrop-filter: blur(28px) saturate(1.58) contrast(1.04) brightness(1.05);
  -webkit-backdrop-filter: blur(28px) saturate(1.58) contrast(1.04) brightness(1.05);
  overflow: hidden;
  opacity: var(--xn-panel-opacity, .94);
}
.xn-panel__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.xn-panel__head div { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.xn-panel__head-actions {
  flex: 0 0 auto;
  display: flex !important;
  flex-direction: row !important;
  align-items: center;
  gap: 5px !important;
}
.xn-panel__head span {
  color: #087b75;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .18em;
  text-transform: uppercase;
}
.xn-panel__head strong { font-size: 18px; line-height: 1.1; }
.xn-panel__close,
.xn-tabs button,
.xn-command-rail button,
.xn-chat-compose button,
.xn-actions button,
.xn-shortcuts button,
.xn-voice-row button,
.xn-link-card button,
.xn-config-save,
.xn-screen-card button,
.xn-screen-result button {
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid rgba(120,140,160,.16);
  border-radius: 999px;
  background: rgba(255,255,255,.5);
  color: #1f4d7a;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.xn-panel__close { min-height: 28px; padding-inline: 10px; color: #607782; }
.xn-panel__close[aria-pressed='true'] {
  color: #0b6b53;
  border-color: rgba(52,199,154,.24);
  background: rgba(52,199,154,.13);
}
button:disabled {
  opacity: .56;
  cursor: not-allowed;
}
.xn-guide,
.xn-config-card,
.xn-screen-card,
.xn-screen-result,
.xn-link-card,
.xn-wave-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 9px 10px;
  border: 1px solid rgba(52,199,154,.2);
  border-radius: 18px;
  background: linear-gradient(135deg, rgba(52,199,154,.12), rgba(45,140,255,.08)), rgba(255,255,255,.42);
}
.xn-guide strong,
.xn-screen-card strong,
.xn-link-card strong,
.xn-config-card__head strong { font-size: 13px; }
.xn-screen-card[data-watching='true'] {
  border-color: rgba(45,140,255,.28);
  background: linear-gradient(135deg, rgba(45,140,255,.14), rgba(52,199,154,.1)), rgba(255,255,255,.46);
}
.xn-screen-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.xn-screen-card__head span {
  color: #1f4d7a;
  font-size: 11px;
  font-weight: 800;
}
.xn-screen-consent {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 4px;
  border: 1px solid rgba(120,140,160,.12);
  border-radius: 999px;
  background: rgba(255,255,255,.35);
}
.xn-screen-consent button {
  min-height: 30px;
  border-color: transparent;
  background: transparent;
}
.xn-screen-consent button[data-active='true'] {
  color: #0b6b53;
  border-color: rgba(52,199,154,.24);
  background: rgba(52,199,154,.16);
  box-shadow: inset 0 1px rgba(255,255,255,.54);
}
.xn-screen-card__privacy {
  padding: 7px 9px;
  border-radius: 13px;
  border: 1px solid rgba(230,161,58,.2);
  background: rgba(230,161,58,.1);
}
.xn-guide span,
.xn-guide small,
.xn-screen-card p,
.xn-screen-result p,
.xn-link-card span,
.xn-voice-note,
.xn-watch-status {
  margin: 0;
  color: #607782;
  font-size: 12px;
  line-height: 1.45;
}
.xn-guide small {
  display: block;
  padding-top: 2px;
  font-size: 11px;
  opacity: .82;
}
.xn-guide__dismiss {
  position: absolute;
  top: 8px;
  right: 8px;
  border: 0;
  background: transparent;
  color: #1f4d7a;
  font-size: 11px;
  cursor: pointer;
}
.xn-display-tuning {
  position: absolute;
  z-index: 6;
  top: 48px;
  right: 10px;
  width: min(228px, calc(100% - 20px));
  display: grid;
  gap: 6px;
  padding: 7px 9px;
  border: 1px solid rgba(255,255,255,.62);
  border-radius: 14px;
  background: rgba(244,252,250,.78);
  box-shadow: 0 14px 34px rgba(31,54,66,.16), inset 0 1px rgba(255,255,255,.78);
  backdrop-filter: blur(18px) saturate(1.35);
  -webkit-backdrop-filter: blur(18px) saturate(1.35);
}
.xn-display-tuning__row {
  display: grid;
  grid-template-columns: 38px minmax(0, 1fr);
  align-items: center;
  gap: 7px;
  color: #607782;
  font-size: 10px;
}
.xn-display-tuning__segments {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px;
  padding: 2px;
  border: 1px solid rgba(120,140,160,.12);
  border-radius: 9px;
  background: rgba(255,255,255,.22);
}
.xn-display-tuning__segments button,
.xn-display-tuning__foot button {
  min-height: 24px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #607782;
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}
.xn-display-tuning__segments button[data-active='true'] {
  color: #0b6b53;
  background: rgba(52,199,154,.14);
  box-shadow: inset 0 0 0 1px rgba(52,199,154,.16);
}
.xn-display-tuning__opacity {
  grid-template-columns: 38px minmax(0, 1fr) 32px;
}
.xn-display-tuning__opacity input { width: 100%; accent-color: #34c79a; }
.xn-display-tuning__opacity output { text-align: right; font-variant-numeric: tabular-nums; }
.xn-display-tuning__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #607782;
  font-size: 10px;
}
.xn-display-tuning__foot button {
  padding: 0 8px;
  border: 1px solid rgba(120,140,160,.12);
}
.xn-status-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0;
  min-height: 27px;
  padding: 3px 2px;
  border-block: 1px solid rgba(120,140,160,.1);
}
.xn-status-grid > span {
  position: relative;
  min-width: 0;
  display: grid;
  grid-template-columns: 6px minmax(0, 1fr);
  grid-template-rows: auto auto;
  align-items: center;
  column-gap: 4px;
  row-gap: 0;
  padding: 2px 5px;
}
.xn-status-grid > span + span { border-left: 1px solid rgba(120,140,160,.1); }
.xn-status-grid > span::before {
  content: '';
  grid-row: 1 / 3;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #a8b4ba;
  box-shadow: 0 0 0 2px rgba(168,180,186,.12);
}
.xn-status-grid em,
.xn-screen-result span,
.xn-config-grid span {
  color: #087b75;
  font-size: 10px;
  font-style: normal;
  font-weight: 800;
  letter-spacing: 0;
  text-transform: uppercase;
}
.xn-status-grid em,
.xn-status-grid strong { grid-column: 2; }
.xn-status-grid strong {
  min-width: 0;
  font-size: 10px;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.xn-status-grid > span[data-tone='ok']::before { background: #34c79a; box-shadow: 0 0 0 2px rgba(52,199,154,.14); }
.xn-status-grid > span[data-tone='warn']::before { background: #e6a13a; box-shadow: 0 0 0 2px rgba(230,161,58,.14); }
.xn-status-grid > span[data-tone='auto']::before { background: #2d8cff; box-shadow: 0 0 0 2px rgba(45,140,255,.14); }
.xn-command-rail {
  display: grid;
  grid-template-columns: 1.18fr repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  border: 1px solid rgba(120,140,160,.12);
  border-radius: 19px;
  background:
    linear-gradient(135deg, rgba(255,255,255,.5), rgba(232,248,245,.34)),
    rgba(255,255,255,.3);
  box-shadow: inset 0 1px rgba(255,255,255,.52);
}
.xn-command-rail button {
  min-width: 0;
  min-height: 37px;
  padding: 4px 5px;
  border-radius: 15px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  background: rgba(255,255,255,.42);
  box-shadow: none;
}
.xn-command-rail button span {
  color: #087b75;
  font-size: 8.5px;
  font-weight: 850;
  letter-spacing: .14em;
  line-height: 1;
  text-transform: uppercase;
}
.xn-command-rail button strong {
  max-width: 100%;
  color: #17313b;
  font-size: 11px;
  line-height: 1.08;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.xn-command-rail button[data-active='true'] {
  color: #0b6b53;
  border-color: rgba(52,199,154,.28);
  background: linear-gradient(135deg, rgba(52,199,154,.2), rgba(45,140,255,.11));
}
.xn-command-rail__stop {
  border-color: rgba(220,90,96,.24) !important;
  background: linear-gradient(135deg, rgba(220,90,96,.16), rgba(255,255,255,.44)) !important;
}
.xn-command-rail__stop span,
.xn-command-rail__stop strong { color: #9b2a2a !important; }
.xn-tabs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 3px;
  padding: 3px;
  border-radius: 999px;
  background: rgba(255,255,255,.35);
  border: 1px solid rgba(120,140,160,.12);
}
.xn-tabs button {
  min-width: 0;
  min-height: 27px;
  padding: 0 8px;
  background: transparent;
  border-color: transparent;
}
.xn-tabs button[data-active='true'] {
  color: #0b6b53;
  background: rgba(52,199,154,.16);
  border-color: rgba(52,199,154,.24);
  box-shadow: inset 0 1px rgba(255,255,255,.54);
}
.xn-tab { min-height: 0; display: flex; flex-direction: column; gap: 9px; }
.xn-thread {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 96px;
  max-height: 160px;
  overflow: auto;
  padding: 8px;
  border-radius: 15px;
  border: 1px solid rgba(120,140,160,.13);
  background: rgba(255,255,255,.34);
}
.xn-thread__empty {
  margin: auto 0;
  color: #607782;
  font-size: 12px;
  line-height: 1.45;
  text-align: center;
}
.xn-bubble {
  max-width: 86%;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  border-radius: 15px;
  background: rgba(255,255,255,.58);
}
.xn-bubble[data-role='user'] {
  align-self: flex-end;
  background: linear-gradient(135deg, rgba(52,199,154,.22), rgba(45,140,255,.14));
}
.xn-bubble[data-role='system'] {
  align-self: center;
  max-width: 96%;
  background: rgba(230,161,58,.12);
  border: 1px solid rgba(230,161,58,.18);
}
.xn-bubble span { color: #607782; font-size: 10px; letter-spacing: .12em; text-transform: uppercase; }
.xn-bubble p { margin: 0; font-size: 13px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
.xn-input {
  width: 100%;
  min-height: 40px;
  height: 40px;
  resize: none;
  border: 1px solid rgba(120,140,160,.16);
  border-radius: 14px;
  background: rgba(255,255,255,.52);
  color: #17313b;
  padding: 9px 10px;
  font: inherit;
  outline: none;
}
.xn-actions,
.xn-shortcuts,
.xn-voice-row,
.xn-play-modes,
.xn-screen-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.xn-chat-compose {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 58px;
  align-items: stretch;
  gap: 6px;
}
.xn-chat-compose button {
  min-height: 40px;
  padding: 0 10px;
  color: #fff;
  border-color: rgba(45,140,255,.28);
  border-radius: 14px;
  background: linear-gradient(135deg, #34c79a, #2d8cff);
  box-shadow: 0 8px 16px rgba(45,140,255,.16);
}
.xn-screen-actions button { flex: 1 1 84px; }
.xn-actions button { flex: 1 1 100%; }
.xn-screen-actions__danger {
  color: #9b2a2a !important;
  border-color: rgba(220,90,96,.24) !important;
  background: rgba(220,90,96,.12) !important;
  box-shadow: none !important;
}
.xn-screen-options {
  display: grid;
  grid-template-columns: auto 88px minmax(0, 1fr);
  align-items: center;
  gap: 6px;
  padding-top: 5px;
  border-top: 1px solid rgba(120,140,160,.11);
}
.xn-screen-options label:not(.xn-switch) {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 4px;
}
.xn-screen-options__label {
  color: #087b75;
  font-size: 8.5px;
  font-weight: 850;
  letter-spacing: .1em;
  white-space: nowrap;
}
.xn-screen-options span {
  color: #087b75;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .12em;
}
.xn-screen-options select {
  min-width: 0;
  min-height: 28px;
  width: 100%;
  border: 1px solid rgba(120,140,160,.16);
  border-radius: 9px;
  background: rgba(255,255,255,.56);
  color: #17313b;
  padding: 0 6px;
  font: inherit;
  font-size: 12px;
  outline: none;
}
.xn-link-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
}
.xn-link-card div {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.xn-link-card span {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.xn-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.xn-chip-row span,
.xn-chip-row button {
  flex: 1 1 120px;
  min-width: 0;
  padding: 7px 9px;
  border: 1px solid rgba(45,140,255,.14);
  border-radius: 999px;
  background: rgba(255,255,255,.4);
  color: #1f4d7a;
  font-size: 11px;
  font-weight: 800;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
}
.xn-chip-row--compact button {
  flex-basis: 0;
  min-height: 31px;
}
.xn-voice-row {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, .7fr);
}
.xn-voice-row button { width: 100%; }
.xn-voice-meta {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}
.xn-subview-entry {
  min-height: 32px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: 1px solid rgba(120,140,160,.14);
  border-radius: 11px;
  background: rgba(255,255,255,.38);
  color: #17313b;
  cursor: pointer;
}
.xn-subview-entry span,
.xn-subview-head span {
  color: #087b75;
  font-size: 8px;
  font-weight: 850;
  letter-spacing: .1em;
  white-space: nowrap;
}
.xn-subview-entry strong { font-size: 10px; white-space: nowrap; }
.xn-subview-head {
  min-height: 32px;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding-bottom: 5px;
  border-bottom: 1px solid rgba(120,140,160,.11);
}
.xn-subview-head button {
  min-height: 28px;
  padding: 0 9px;
  border: 1px solid rgba(120,140,160,.14);
  border-radius: 9px;
  background: rgba(255,255,255,.38);
  color: #1f4d7a;
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}
.xn-subview-head div { min-width: 0; display: grid; gap: 1px; }
.xn-subview-head strong {
  overflow: hidden;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.xn-subview-head em {
  color: #607782;
  font-size: 9px;
  font-style: normal;
  white-space: nowrap;
}
.xn-actions button:first-child,
.xn-config-save,
.xn-screen-card button,
.xn-screen-result button {
  color: #fff;
  border-color: rgba(45,140,255,.28);
  background: linear-gradient(135deg, #34c79a, #2d8cff);
  box-shadow: 0 10px 20px rgba(45,140,255,.18);
}
.xn-actions__safe {
  color: #9b2a2a !important;
  border-color: rgba(220,90,96,.24) !important;
  background: rgba(220,90,96,.12) !important;
  box-shadow: none !important;
}
.xn-shortcuts button { flex: 1 1 90px; }
.xn-play-modes button {
  flex: 1 1 0;
  min-width: 0;
  min-height: 30px;
  padding: 0 5px;
  border: 1px solid rgba(120,140,160,.14);
  border-radius: 14px;
  background: rgba(255,255,255,.42);
  color: #1f4d7a;
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}
.xn-voice-row__mic[data-active='true'] {
  color: #fff;
  border-color: rgba(220,90,96,.24);
  background: linear-gradient(135deg, #ff7d86, #c8324b);
}
.xn-switch {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #607782;
  font-size: 12px;
}
.xn-config-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.xn-config-card__head span {
  color: #1f4d7a;
  font-size: 11px;
}
.xn-config-input,
.xn-config-grid input,
.xn-config-grid select {
  min-width: 0;
  min-height: 32px;
  width: 100%;
  border: 1px solid rgba(120,140,160,.16);
  border-radius: 12px;
  background: rgba(255,255,255,.56);
  color: #17313b;
  padding: 0 9px;
  font: inherit;
  font-size: 12px;
  outline: none;
}
.xn-config-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.xn-config-grid__wide { grid-column: 1 / -1; }
.xn-config-grid label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.xn-bridge-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}
.xn-config-foot {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}
.xn-config-foot .xn-bridge-actions { min-width: 126px; }
.xn-screen-result { border-color: rgba(45,140,255,.2); }

/* Compact companion pass: XiaoNian should feel like a resident helper, not another console. */
.xn-panel {
  width: min(364px, calc(100vw - 24px));
  gap: 6px;
  padding: 8px;
}
.xn-panel__head strong {
  font-size: 16px;
}
.xn-panel__head span {
  font-size: 9px;
  letter-spacing: .2em;
}
.xn-guide {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 8px;
  padding: 6px 8px;
  border-color: rgba(120,140,160,.12);
  background: rgba(255,255,255,.28);
}
.xn-guide strong {
  grid-column: 1;
  font-size: 12px;
}
.xn-guide span {
  grid-column: 1 / -1;
  font-size: 11px;
  line-height: 1.3;
}
.xn-guide small {
  display: none;
}
.xn-guide__dismiss {
  position: static;
  grid-column: 2;
  grid-row: 1;
  align-self: start;
  padding: 0;
  white-space: nowrap;
}
.xn-status-grid {
  gap: 0;
}
.xn-status-grid span {
  min-height: 27px;
  gap: 3px;
  padding: 2px 5px;
}
.xn-status-grid em {
  font-size: 8px;
  letter-spacing: 0;
}
.xn-status-grid strong {
  font-size: 9px;
}
.xn-tabs {
  gap: 3px;
  padding: 3px;
}
.xn-tabs button {
  min-height: 27px;
  font-size: 11px;
}
.xn-tab {
  gap: 7px;
}
.xn-thread {
  min-height: 92px;
  max-height: 152px;
  padding: 8px;
}
.xn-thread__empty {
  font-size: 11px;
  line-height: 1.36;
}
.xn-input {
  min-height: 40px;
}
.xn-screen-card {
  gap: 5px;
  padding: 8px;
  border-radius: 15px;
}
.xn-screen-card__privacy {
  padding: 5px 7px;
  border-radius: 10px;
  font-size: 10px !important;
  line-height: 1.32 !important;
}
.xn-screen-consent { gap: 3px; padding: 3px; }
.xn-screen-consent button,
.xn-screen-actions button { min-height: 28px; padding-inline: 8px; font-size: 10px; }
.xn-play-modes {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 4px;
}
.xn-tab--link > .xn-link-card {
  min-height: 38px;
  padding: 5px 3px;
  border: 0;
  border-bottom: 1px solid rgba(120,140,160,.11);
  border-radius: 0;
  background: transparent;
}
.xn-tab--link > .xn-link-card button { min-height: 28px; padding-inline: 9px; font-size: 10px; }
.xn-tab--link > .xn-link-card strong { font-size: 11px; }
.xn-tab--link > .xn-link-card span { font-size: 10px; }
.xn-tab--link > .xn-chip-row:not(.xn-chip-row--compact) {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
}
.xn-tab--link > .xn-chip-row span { padding: 5px 7px; font-size: 9px; }
.xn-chip-row--compact {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
}
.xn-chip-row--compact button { min-height: 28px; padding: 0 5px; font-size: 9px; }
.xn-config-card { padding: 8px; border-radius: 15px; }
.xn-config-input,
.xn-config-grid input,
.xn-config-grid select { min-height: 30px; border-radius: 10px; font-size: 10px; }
.xn-config-grid { gap: 5px 6px; }
.xn-config-grid label { gap: 2px; }
.xn-config-save { min-height: 30px; }
.xn-voice-note { font-size: 10px; line-height: 1.35; }

.xn-pet[data-density='roomy'] .xn-panel {
  width: min(390px, calc(100vw - 24px));
  gap: 10px;
  padding: 12px;
}
.xn-pet[data-density='roomy'] .xn-status-grid { min-height: 31px; }
.xn-pet[data-density='roomy'] .xn-status-grid > span { padding-inline: 8px; }
.xn-pet[data-density='roomy'] .xn-tabs button { min-height: 30px; font-size: 12px; }
.xn-pet[data-density='roomy'] .xn-thread { min-height: 138px; max-height: 224px; padding: 10px; }
.xn-pet[data-density='roomy'] .xn-input { min-height: 58px; }

.xn-panel-enter-active,
.xn-panel-leave-active { transition: opacity .18s ease, transform .18s ease; }
.xn-panel-enter-from,
.xn-panel-leave-to { opacity: 0; transform: translateY(10px) scale(.98); }

@keyframes xnDrift {
  from { transform: translateX(-5%) rotate(0deg); }
  to { transform: translateX(5%) rotate(16deg); }
}
@keyframes xnFloat {
  0%, 100% { transform: translateY(0) rotate(-1deg); }
  50% { transform: translateY(-2px) rotate(1deg); }
}
@keyframes xnBlink {
  0%, 92%, 100% { transform: scaleY(1); }
  95% { transform: scaleY(.12); }
}

@media (prefers-color-scheme: dark) {
  .xn-pet { color: #f4fffd; }
  .xn-pet__orb,
  .xn-panel {
    border-color: rgba(202,255,246,.16);
    background:
      radial-gradient(120% 160% at 14% -28%, rgba(202,255,246,.16), rgba(202,255,246,.04) 52%, transparent 72%),
      linear-gradient(138deg, rgba(8,24,30,.86), rgba(10,36,48,.72)),
      rgba(8,24,30,.74);
    box-shadow: 0 26px 62px rgba(0,0,0,.38), inset 0 1px 0 rgba(226,255,250,.12);
  }
  .xn-pet__mini em,
  .xn-guide span,
  .xn-screen-card p,
  .xn-screen-result p,
  .xn-link-card span,
  .xn-voice-note,
  .xn-watch-status,
  .xn-thread__empty,
  .xn-switch { color: #a4bac3; }
  .xn-guide,
  .xn-display-tuning,
  .xn-display-tuning__segments,
  .xn-command-rail,
  .xn-config-card,
  .xn-screen-card,
  .xn-screen-result,
  .xn-link-card,
  .xn-wave-card,
  .xn-chip-row span,
  .xn-chip-row button,
  .xn-thread,
  .xn-tabs,
  .xn-command-rail button,
  .xn-input,
  .xn-bubble,
  .xn-play-modes button,
  .xn-config-input,
  .xn-config-grid input,
  .xn-config-grid select,
  .xn-screen-options select,
  .xn-panel__close,
  .xn-display-tuning__segments button,
  .xn-display-tuning__foot button,
  .xn-tabs button,
  .xn-command-rail button,
  .xn-shortcuts button,
  .xn-voice-row button,
  .xn-link-card button {
    color: #f4fffd;
    border-color: rgba(202,255,246,.1);
    background: rgba(255,255,255,.055);
  }
  .xn-bubble[data-role='user'] { background: linear-gradient(135deg, rgba(52,199,154,.18), rgba(45,140,255,.14)); }
  .xn-bubble[data-role='system'] { background: rgba(230,161,58,.16); border-color: rgba(230,161,58,.22); }
  .xn-command-rail button span { color: #8de7d2; }
  .xn-command-rail button strong { color: #f4fffd; }
}

@media (max-width: 620px) {
  .xn-pet {
    right: max(10px, env(safe-area-inset-right));
    bottom: max(10px, env(safe-area-inset-bottom));
  }
  .xn-pet__orb {
    min-width: 58px;
    grid-template-columns: 52px;
    padding: 8px;
  }
  .xn-pet__mini { display: none; }
  .xn-panel {
    right: -2px;
    bottom: 64px;
    width: calc(100vw - 20px);
    max-height: calc(100vh - 96px);
  }
  .xn-config-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .xn-status-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .xn-screen-options { grid-template-columns: auto 82px minmax(0, 1fr); }
  .xn-link-card { grid-template-columns: minmax(0, 1fr) auto; }
}
</style>
