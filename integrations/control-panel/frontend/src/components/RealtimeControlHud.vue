<template>
  <div
    id="cp-realtime-control-hud"
    :class="{
      collapsed: isCollapsed,
      compact: isCompactViewport,
      streaming: streamPhase === 'connected',
    }"
  >
    <div class="cp-realtime-control-hud__shell">
      <button type="button" class="cp-realtime-control-hud__collapse" @click="toggleCollapsed">
        <span class="cp-realtime-control-hud__collapse-left">
          <span class="cp-realtime-control-hud__pulse"></span>
          <span>{{ isCompactViewport ? '酒馆真机' : '酒馆真机状态' }}</span>
        </span>
        <span class="cp-realtime-control-hud__collapse-right">
          <span class="cp-realtime-control-hud__collapse-note">{{ selectedDeviceLabel }}</span>
          <span class="cp-realtime-control-hud__chevron">⌃</span>
        </span>
      </button>

      <div class="cp-realtime-control-hud__body">
        <div class="cp-realtime-control-hud__topbar">
          <div>
            <div class="cp-realtime-control-hud__eyebrow">SillyTavern Bridge</div>
            <div class="cp-realtime-control-hud__title">酒馆真机状态</div>
          </div>
          <div class="cp-realtime-control-hud__topbar-status">
            <span class="cp-realtime-control-hud__badge" :data-tone="gatewayTone">
              {{ gatewayText }}
            </span>
            <div class="cp-realtime-control-hud__badge-note">{{ gatewayNote }}</div>
          </div>
        </div>

        <div class="cp-realtime-control-hud__grid">
          <section class="cp-realtime-control-hud__card cp-realtime-control-hud__card--hero">
            <div class="cp-realtime-control-hud__card-head">
              <div>
                <div class="cp-realtime-control-hud__card-title">当前目标</div>
                <div class="cp-realtime-control-hud__card-kicker">
                  {{ selectedDevice ? '酒馆桥接正在跟踪这台真机' : '等待真机接入' }}
                </div>
              </div>
              <span
                v-if="selectedDevice"
                class="cp-realtime-control-hud__badge"
                :data-tone="selectedDevice.connected ? 'ok' : 'danger'"
              >
                {{ selectedDevice.connected ? '已连接' : '未连接' }}
              </span>
            </div>

            <template v-if="selectedDevice">
              <div class="cp-realtime-control-hud__hero-head">
                <div>
                  <div class="cp-realtime-control-hud__hero-name">{{ selectedDeviceLabel }}</div>
                  <div class="cp-realtime-control-hud__hero-subline">
                    <span>{{ selectedDeviceTypeLabel }}</span>
                    <span class="cp-realtime-control-hud__dot"></span>
                    <span class="cp-realtime-control-hud__mono">{{ selectedDevice.id }}</span>
                  </div>
                </div>
                <div class="cp-realtime-control-hud__hero-glance">
                  <span class="cp-realtime-control-hud__hero-glance-label">当前页面</span>
                  <strong class="cp-realtime-control-hud__hero-glance-value">{{ currentPageTitle }}</strong>
                </div>
              </div>

              <div class="cp-realtime-control-hud__meta-row">
                <span class="cp-realtime-control-hud__meta-pill">{{ transportText }}</span>
                <span class="cp-realtime-control-hud__meta-pill">{{ streamText }}</span>
                <span class="cp-realtime-control-hud__meta-pill">
                  上报 {{ selectedDeviceState.report_delay_ms ?? '—' }}ms
                </span>
                <span class="cp-realtime-control-hud__meta-pill">更新 {{ lastUpdateText }}</span>
              </div>

              <div v-if="metricItems.length" class="cp-realtime-control-hud__metric-grid">
                <div
                  v-for="metric in metricItems"
                  :key="metric.label"
                  class="cp-realtime-control-hud__metric-card"
                  :data-tone="metric.tone"
                >
                  <span class="cp-realtime-control-hud__metric-label">{{ metric.label }}</span>
                  <strong class="cp-realtime-control-hud__metric-value">{{ metric.value }}</strong>
                </div>
              </div>
              <div v-else class="cp-realtime-control-hud__empty">
                设备已选中，但还没有收到关键实时字段。
              </div>
            </template>

            <div v-else class="cp-realtime-control-hud__empty">
              当前还没有可选设备，请先在设备管理或首次配网页面接入真机。
            </div>
          </section>

          <section class="cp-realtime-control-hud__card">
            <div class="cp-realtime-control-hud__card-head">
              <div>
                <div class="cp-realtime-control-hud__card-title">桥接会话</div>
                <div class="cp-realtime-control-hud__card-kicker" :data-tone="inlineNoticeTone">
                  {{ inlineNotice }}
                </div>
              </div>
            </div>

            <div class="cp-realtime-control-hud__panel-grid">
              <div class="cp-realtime-control-hud__panel">
                <div class="cp-realtime-control-hud__panel-top">
                  <div class="cp-realtime-control-hud__panel-title">设备选择</div>
                  <button type="button" class="cp-realtime-control-hud__btn cp-realtime-control-hud__btn--minor" @click="refreshAll">
                    刷新
                  </button>
                </div>
                <div class="cp-realtime-control-hud__form-row">
                  <select v-model="preferredDeviceId" class="cp-realtime-control-hud__select" @change="handleDevicePreferenceChange">
                    <option value="">跟随共享控制焦点</option>
                    <option v-for="device in deviceOptions" :key="device.id" :value="device.id">
                      {{ formatDeviceOption(device) }}
                    </option>
                  </select>
                </div>
                <div class="cp-realtime-control-hud__subactions">
                  <button type="button" class="cp-realtime-control-hud__btn" @click="followCurrentDevice">
                    锁定当前设备
                  </button>
                </div>
                <div class="cp-realtime-control-hud__panel-note">{{ deviceSelectionNote }}</div>
                <div class="cp-realtime-control-hud__panel-foot">
                  <span class="cp-realtime-control-hud__panel-label">状态上报</span>
                  <div v-if="supportsReporting" class="cp-realtime-control-hud__rate-group">
                    <button
                      v-for="preset in reportDelayPresets"
                      :key="preset"
                      type="button"
                      class="cp-realtime-control-hud__rate-btn"
                      :data-active="Number(selectedDeviceState.report_delay_ms) === preset"
                      @click="applyReportDelay(preset)"
                    >
                      {{ preset }}ms
                    </button>
                  </div>
                  <span v-else class="cp-realtime-control-hud__panel-note">
                    当前设备未开放刷新间隔调节
                  </span>
                </div>
              </div>

              <div class="cp-realtime-control-hud__panel">
                <div class="cp-realtime-control-hud__panel-top">
                  <div class="cp-realtime-control-hud__panel-title">控制归属</div>
                  <span class="cp-realtime-control-hud__badge" :data-tone="controllerOwnerTone">
                    {{ controllerOwnerBadge }}
                  </span>
                </div>
                <div class="cp-realtime-control-hud__owner-name">{{ controllerOwnerText }}</div>
                <div class="cp-realtime-control-hud__owner-meta">{{ controllerOwnerMeta }}</div>
                <div class="cp-realtime-control-hud__owner-note">{{ controllerOwnerNote }}</div>
                <div class="cp-realtime-control-hud__panel-note">{{ controllerAlignmentText }}</div>
                <div v-if="controllerHub?.activeBridgeSession" class="cp-realtime-control-hud__bridge-chip">
                  玩法桥接 · {{ controllerHub.activeBridgeSession.kind }} · {{ controllerHub.activeBridgeSession.lastAction || 'active' }}
                </div>
                <div class="cp-realtime-control-hud__subactions">
                  <button
                    type="button"
                    class="cp-realtime-control-hud__btn"
                    :disabled="anyBusy"
                    @click="claimControl"
                  >
                    声明当前控制
                  </button>
                  <button
                    type="button"
                    class="cp-realtime-control-hud__btn"
                    :disabled="anyBusy"
                    @click="releaseControl"
                  >
                    释放
                  </button>
                </div>
              </div>
            </div>

          </section>

          <section class="cp-realtime-control-hud__card">
            <div class="cp-realtime-control-hud__card-head">
              <div>
                <div class="cp-realtime-control-hud__card-title">桥接剧情上限</div>
                <div class="cp-realtime-control-hud__card-kicker">
                  这里只写入酒馆桥接，对桥接剧情调用和共享控制生效；不影响本页本地 AI 的“小念安全上限”。
                </div>
              </div>
            </div>

            <div class="cp-realtime-control-hud__limit-panel">
              <div class="cp-realtime-control-hud__slider-row">
                <div class="cp-realtime-control-hud__slider-copy">
                  <span>输出上限 {{ safetySettings.maxValue }} / 255</span>
                  <small>桥接剧情再高也会被截到这里，不会直接冲满档。</small>
                </div>
                <input v-model="safetySettings.maxValue" class="cp-realtime-control-hud__slider" type="range" min="0" max="255" :style="rangeVisualStyle(safetySettings.maxValue, 0, 255, '#83a8ff', '#6cf0c2')" />
                <div class="cp-realtime-control-hud__slider-scale">
                  <span>柔和</span>
                  <span>剧情调用封顶</span>
                  <span>255</span>
                </div>
              </div>
              <div class="cp-realtime-control-hud__slider-row">
                <div class="cp-realtime-control-hud__slider-copy">
                  <span>单次最长 {{ safetySettings.maxDurationMs }}ms</span>
                  <small>限制一笔桥接输出最多持续多久，避免剧情卡住时长拉太长。</small>
                </div>
                <input v-model="safetySettings.maxDurationMs" class="cp-realtime-control-hud__slider" type="range" min="100" max="30000" step="100" :style="rangeVisualStyle(safetySettings.maxDurationMs, 100, 30000, '#41c4ff', '#8e7dff')" />
                <div class="cp-realtime-control-hud__slider-scale">
                  <span>100ms</span>
                  <span>单次时长上限</span>
                  <span>30000ms</span>
                </div>
              </div>
              <div class="cp-realtime-control-hud__slider-row">
                <div class="cp-realtime-control-hud__slider-copy">
                  <span>冷却 {{ safetySettings.cooldownMs }}ms</span>
                  <small>两次桥接调用之间至少隔多久，越高越克制。</small>
                </div>
                <input v-model="safetySettings.cooldownMs" class="cp-realtime-control-hud__slider" type="range" min="0" max="60000" step="100" :style="rangeVisualStyle(safetySettings.cooldownMs, 0, 60000, '#ffb24b', '#ff668a')" />
                <div class="cp-realtime-control-hud__slider-scale">
                  <span>0ms</span>
                  <span>两次触发最小间隔</span>
                  <span>60000ms</span>
                </div>
              </div>
              <div class="cp-realtime-control-hud__subactions">
                <button type="button" class="cp-realtime-control-hud__btn" :disabled="safetySaving || anyBusy" @click="saveSafetySettings">
                  {{ safetySaving ? '保存中' : '保存桥接上限' }}
                </button>
                <span class="cp-realtime-control-hud__panel-note">{{ safetySettingsNote }}</span>
              </div>
            </div>
          </section>

          <section class="cp-realtime-control-hud__card">
            <div class="cp-realtime-control-hud__card-head">
              <div>
                <div class="cp-realtime-control-hud__card-title">低强度联调</div>
                <div class="cp-realtime-control-hud__card-kicker">只用于酒馆桥接排障；固定短时低输出，不会跟随上限增大。</div>
              </div>
            </div>
            <div class="cp-realtime-control-hud__test-grid">
              <div class="cp-realtime-control-hud__test-panel">
                <div class="cp-realtime-control-hud__test-title">震动 / 强度</div>
                <div class="cp-realtime-control-hud__test-note">固定 {{ strengthTestValue }} / {{ testDurationMs }}ms，完成后自动停止。</div>
                <div class="cp-realtime-control-hud__subactions">
                  <button type="button" class="cp-realtime-control-hud__btn" :disabled="!supportsStrength || anyBusy" @click="testStrength">轻震测试</button>
                  <button type="button" class="cp-realtime-control-hud__btn" :disabled="!supportsStrength || stopBusy" @click="stopStrength">停止震动</button>
                </div>
              </div>
              <div class="cp-realtime-control-hud__test-panel">
                <div class="cp-realtime-control-hud__test-title">电击 / 电刺激</div>
                <div class="cp-realtime-control-hud__test-note">固定 {{ shockTestValue }}V / {{ testDurationMs }}ms，完成后立即急停。</div>
                <div class="cp-realtime-control-hud__subactions">
                  <button type="button" class="cp-realtime-control-hud__btn" :disabled="!supportsShock || anyBusy" @click="testShock">低电击</button>
                  <button type="button" class="cp-realtime-control-hud__btn" :disabled="!supportsShock || stopBusy" @click="stopShock">急停电击</button>
                </div>
              </div>
            </div>
            <div class="cp-realtime-control-hud__capability-row">
              <span class="cp-realtime-control-hud__panel-label">已识别能力</span>
              <div v-if="selectedCapabilities.length" class="cp-realtime-control-hud__mini-pills">
                <span
                  v-for="capability in selectedCapabilities"
                  :key="capability"
                  class="cp-realtime-control-hud__mini-pill"
                >
                  {{ formatCapabilityLabel(capability) }}
                </span>
              </div>
              <span v-else class="cp-realtime-control-hud__panel-note">{{ capabilitySummary }}</span>
            </div>
          </section>

          <section class="cp-realtime-control-hud__card">
            <div class="cp-realtime-control-hud__card-head">
              <div>
                <div class="cp-realtime-control-hud__card-title">最近动作</div>
                <div class="cp-realtime-control-hud__card-kicker">{{ footerText }}</div>
              </div>
            </div>
            <div v-if="actionLogs.length" class="cp-realtime-control-hud__logs">
              <div v-for="entry in actionLogs" :key="entry.id" class="cp-realtime-control-hud__log">
                <div class="cp-realtime-control-hud__log-top">
                  <span class="cp-realtime-control-hud__log-title">{{ entry.title }}</span>
                  <span class="cp-realtime-control-hud__log-time">{{ formatTime(entry.ts) }}</span>
                </div>
                <div class="cp-realtime-control-hud__log-note">{{ entry.note }}</div>
              </div>
            </div>
            <div v-else class="cp-realtime-control-hud__empty">
              还没有本页联调记录。
            </div>
          </section>
        </div>

        <div class="cp-realtime-control-hud__actions">
          <button
            type="button"
            class="cp-realtime-control-hud__btn"
            :disabled="anyBusy"
            @click="refreshAll"
          >
            刷新全局
          </button>
          <button
            type="button"
            class="cp-realtime-control-hud__btn danger"
            :disabled="stopBusy"
            @click="stopAll"
          >
            全部停止
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useRoute } from 'vue-router'

interface DeviceItem {
  id: string
  name?: string | null
  nickname?: string | null
  type: string
  connected: boolean
  lastReport?: string | null
  data?: Record<string, any>
}

interface DeviceTypeConfig {
  name?: string
  capabilities?: string[]
  monitorData?: Array<{ key: string; name: string; unit?: string }>
  operations?: Array<{ key: string; name?: string }>
}

interface MetricItem {
  label: string
  value: string
  tone: 'ok' | 'warn' | 'danger' | 'muted'
}

interface ActionLogEntry {
  id: number
  title: string
  note: string
  ts: number
}

const HUD_COLLAPSED_KEY = 'cp_realtime_hud_collapsed'
const HUD_DEVICE_KEY = 'cp_realtime_hud_device_id'
const HUD_DEVICE_LOCK_KEY = 'cp_realtime_hud_device_locked'
const ACTIVE_DEVICE_SYNC_EVENT = 'cp:active-device-changed'
const ACTIVE_DEVICE_SYNC_SOURCE = 'realtime-hud'
const CONTROL_CLIENT_HEADERS = {
  'X-Control-Client': 'control-panel-hud',
  'X-Control-Channel': 'control-panel',
}
const reportDelayPresets = [250, 1000, 5000]

const route = useRoute()

const devices = ref<DeviceItem[]>([])
const deviceTypeConfigs = ref<Record<string, DeviceTypeConfig>>({})
const preferredDeviceId = ref('')
const hudDeviceLocked = ref(false)
const isCollapsed = ref(false)
const isCompactViewport = ref(false)
const commandBusy = ref(false)
const stopBusy = ref(false)
const actionLogs = ref<ActionLogEntry[]>([])
const safetySettings = ref({ maxValue: 50, maxDurationMs: 5000, cooldownMs: 3000, minDurationMs: 200 })
const safetySaving = ref(false)
const safetySettingsNote = ref('正在读取桥接安全上限。')
const liveState = ref<Record<string, any> | null>(null)
const lastUpdateAt = ref<number | null>(null)
const streamPhase = ref<'idle' | 'connecting' | 'connected' | 'retrying'>('idle')
const inlineNotice = ref('先选设备，再调刷新速度；这里不会改变震动或电击强度。')
const inlineNoticeTone = ref<'ok' | 'warn' | 'danger' | 'muted'>('muted')
const controllerHub = ref<any>(null)
const hudManualOverride = ref(false)

let refreshTimer: number | null = null
let eventSource: EventSource | null = null
let streamOpenedOnce = false
let resizeHandler: (() => void) | null = null

const deviceOptions = computed(() =>
  [...devices.value].sort((a, b) => {
    const onlineDelta = Number(b.connected) - Number(a.connected)
    if (onlineDelta) return onlineDelta
    return new Date(b.lastReport || 0).getTime() - new Date(a.lastReport || 0).getTime()
  }),
)

function isLocalBleShadowDevice(device: DeviceItem | null | undefined) {
  const data = device?.data || {}
  return data.transport === 'ble' || data.connection_source === 'local-ble'
}

function pickBestDevice(list: DeviceItem[]) {
  const online = list.find((device) => device.connected && !isLocalBleShadowDevice(device))
  if (online) return online
  const anyConnected = list.find((device) => device.connected)
  if (anyConnected) return anyConnected
  return list[0] || null
}

const selectedDevice = computed<DeviceItem | null>(() => {
  const preferred = preferredDeviceId.value
  if (preferred) {
    const matched = deviceOptions.value.find((device) => device.id === preferred)
    if (matched && hudDeviceLocked.value) return matched
    if (matched?.connected) return matched
    if (matched && !deviceOptions.value.some((device) => device.connected && device.id !== matched.id)) {
      return matched
    }
  }
  return pickBestDevice(deviceOptions.value)
})

const selectedDeviceConfig = computed<DeviceTypeConfig | null>(() => {
  const type = selectedDevice.value?.type
  return type ? deviceTypeConfigs.value[type] || null : null
})

const selectedDeviceState = computed<Record<string, any>>(() => ({
  ...(selectedDevice.value?.data || {}),
  ...(liveState.value || {}),
}))

const selectedCapabilities = computed(() => selectedDeviceConfig.value?.capabilities || [])
const selectedDeviceLabel = computed(() => {
  const device = selectedDevice.value
  if (!device) return '未选择设备'
  return String(device.nickname || device.name || device.id)
})

const selectedDeviceTypeLabel = computed(() => {
  const device = selectedDevice.value
  if (!device) return '未知类型'
  return selectedDeviceConfig.value?.name || device.type
})

const currentPageTitle = computed(() => String(route.meta.title || '控制台'))

const supportsStrength = computed(() => selectedCapabilities.value.includes('strength'))
const supportsShock = computed(() => selectedCapabilities.value.includes('shock'))
const supportsReporting = computed(() => selectedCapabilities.value.includes('reporting'))
const supportsStopOperation = computed(() =>
  Array.isArray(selectedDeviceConfig.value?.operations)
  && selectedDeviceConfig.value!.operations!.some((operation) => operation?.key === 'stop'),
)
const anyBusy = computed(() => commandBusy.value || stopBusy.value)
const strengthTestValue = computed(() => Math.max(0, Math.min(10, Number(safetySettings.value.maxValue) || 0)))
const shockTestValue = computed(() => Math.max(0, Math.min(5, Number(safetySettings.value.maxValue) || 0)))
const testDurationMs = computed(() => Math.max(100, Math.min(200, Number(safetySettings.value.maxDurationMs) || 100)))

const transportText = computed(() => {
  const transport = selectedDeviceState.value.transport || selectedDevice.value?.data?.transport
  if (transport === 'ble') return 'BLE 本地直连'
  if (transport === 'mqtt') return 'MQTT 网关链路'
  if (transport) return String(transport).toUpperCase()
  if (selectedDevice.value?.connected && !isLocalBleShadowDevice(selectedDevice.value)) return 'MQTT 网关链路'
  return '链路待识别'
})

const streamText = computed(() => {
  if (!selectedDevice.value) return '未选择实时流目标'
  if (streamPhase.value === 'connected') return '实时流已连接'
  if (streamPhase.value === 'connecting') return '实时流连接中'
  if (streamPhase.value === 'retrying') return '实时流重连中'
  return '实时流待建立'
})

const lastUpdateText = computed(() => {
  if (!lastUpdateAt.value) return '暂无'
  return formatTime(lastUpdateAt.value)
})

const gatewayTone = computed<'ok' | 'warn' | 'danger'>(() => {
  if (!devices.value.length) return 'danger'
  if (streamPhase.value === 'connected') return 'ok'
  if (selectedDevice.value?.connected) return 'warn'
  return 'danger'
})

const gatewayText = computed(() => {
  if (!devices.value.length) return '未发现设备'
  if (streamPhase.value === 'connected') return '实时同步中'
  if (selectedDevice.value?.connected) return '设备在线'
  return '设备离线'
})

const gatewayNote = computed(() => {
  if (!selectedDevice.value) return '控制端已加载，但当前没有目标设备。'
  return `${selectedDeviceTypeLabel.value} · ${transportText.value}`
})

const capabilitySummary = computed(() => {
  if (!selectedCapabilities.value.length) return '暂无能力映射'
  return selectedCapabilities.value.map(formatCapabilityLabel).join(' / ')
})

const metricItems = computed<MetricItem[]>(() => {
  const state = selectedDeviceState.value
  const metrics: MetricItem[] = []
  appendMetric(metrics, '括约压力', formatUnitValue(state.pressure, 'kPa'), metricToneByNumber(state.pressure, 14, 18))
  appendMetric(metrics, '踮脚压力', formatUnitValue(state.pressure1, 'kPa'), metricToneByNumber(state.pressure1, 14, 18))
  appendMetric(metrics, '震动功率', formatUnitValue(state.power, ''), state.power > 0 ? 'ok' : 'muted')
  appendMetric(metrics, '电击状态', state.shock === 1 ? '进行中' : state.shock === 0 ? '空闲' : null, state.shock === 1 ? 'warn' : 'muted')
  appendMetric(metrics, '电击电压', formatUnitValue(state.voltage, 'V'), state.voltage > 0 ? 'warn' : 'muted')
  appendMetric(metrics, '刷新间隔', formatUnitValue(state.report_delay_ms, 'ms'), state.report_delay_ms && Number(state.report_delay_ms) <= 500 ? 'ok' : 'muted')
  appendMetric(metrics, '蓝牙连接', state.ble_connected === true ? '已连' : state.ble_connected === false ? '未连' : null, state.ble_connected ? 'ok' : 'danger')
  return metrics
})

const footerText = computed(() => {
  if (!selectedDevice.value) return '等待设备接入。'
  return `${selectedDeviceLabel.value} · ${streamText.value} · 当前刷新间隔 ${selectedDeviceState.value.report_delay_ms ?? '—'}ms`
})

const controllerOwner = computed(() => controllerHub.value?.owner || null)
const viewerOwnsControl = computed(() => !!controllerHub.value?.viewerOwnsControl)
const controllerOwnerDeviceIds = computed<string[]>(() => {
  const many = Array.isArray(controllerOwner.value?.deviceIds)
    ? controllerOwner.value.deviceIds.map((id: any) => String(id || '').trim()).filter(Boolean)
    : []
  if (many.length) return [...new Set(many)]
  const single = String(controllerOwner.value?.deviceId || '').trim()
  return single ? [single] : []
})
const controllerOwnerDevices = computed<DeviceItem[]>(() => controllerOwnerDeviceIds.value
  .map((id) => devices.value.find((device) => device.id === id) || null)
  .filter(Boolean) as DeviceItem[])
const controllerOwnerDevice = computed<DeviceItem | null>(() => {
  return controllerOwnerDevices.value[0] || null
})
const controllerOwnerDeviceLabel = computed(() => {
  if (!controllerOwnerDeviceIds.value.length) return ''
  if (controllerOwnerDeviceIds.value.length === 1) {
    const device = controllerOwnerDevice.value
    return String(device?.nickname || device?.name || controllerOwnerDeviceIds.value[0])
  }
  return controllerOwnerDevices.value
    .map((device) => String(device.nickname || device.name || device.id))
    .join(' / ')
})
const controllerOwnerTone = computed<'ok' | 'warn' | 'danger'>(() => {
  if (!controllerOwner.value) return 'ok'
  if (viewerOwnsControl.value) return 'ok'
  if (controllerOwner.value.isBridgeSession) return 'danger'
  return 'warn'
})
const controllerOwnerBadge = computed(() => {
  if (!controllerOwner.value) return '当前空闲'
  if (viewerOwnsControl.value) return '本页控制中'
  if (controllerOwner.value.isBridgeSession) return '玩法占用中'
  return '其他端控制中'
})
const controllerOwnerText = computed(() => {
  if (!controllerOwner.value) return '当前没有活动控制者'
  return controllerOwner.value.label || controllerOwner.value.clientId || '未知控制者'
})
const controllerOwnerMeta = computed(() => {
  if (!controllerOwner.value) return '当前可以从酒馆、控制端或网页玩法任一侧接管'
  const parts = [controllerOwner.value.channel || 'local-gateway']
  if (controllerOwnerDeviceIds.value.length === 1) parts.push(`设备 ${controllerOwnerDeviceIds.value[0]}`)
  if (controllerOwnerDeviceIds.value.length > 1) parts.push(`设备 ${controllerOwnerDeviceIds.value.join(' / ')}`)
  return parts.join(' · ')
})
const controllerOwnerNote = computed(() => {
  if (!controllerOwner.value) return '这是统一真机控制网关。谁最后一次真实下发控制，谁就会显示在这里。'
  const when = controllerOwner.value.touchedAt ? formatTime(controllerOwner.value.touchedAt) : '刚刚'
  const action = controllerOwner.value.action || '最近有控制动作'
  if (viewerOwnsControl.value) {
    return `当前页面最近一次接管时间 ${when}，动作 ${action}。`
  }
  return `${controllerOwner.value.label || controllerOwner.value.clientId} 最近一次控制时间 ${when}，动作 ${action}。`
})
const controllerAlignmentText = computed(() => {
  const ownerDeviceIds = controllerOwnerDeviceIds.value
  const selectedDeviceId = String(selectedDevice.value?.id || '').trim()
  if (!ownerDeviceIds.length) return '如果别的页面或玩法接管真机，这里会直接提示最新的目标设备。'
  if (!selectedDeviceId) return `最近真实控制目标是 ${controllerOwnerDeviceLabel.value}。`
  if (ownerDeviceIds.includes(selectedDeviceId)) return 'HUD 当前聚焦设备与最近真实控制目标一致。'
  return `HUD 当前聚焦 ${selectedDeviceLabel.value}，但最近真实控制发生在 ${controllerOwnerDeviceLabel.value}。`
})
const deviceSelectionNote = computed(() => {
  if (!selectedDevice.value) return '当前没有可跟踪设备。'
  if (hudDeviceLocked.value) return `HUD 已固定到 ${selectedDeviceLabel.value}；如需跟随玩法或主页面切换，请把上方选择改回“跟随共享控制焦点”。`
  return '未手动固定时，HUD 会优先跟随主页面/玩法广播的当前控制设备；没有共享焦点时，才回退到最近在线设备。'
})

function appendMetric(list: MetricItem[], label: string, value: string | null, tone: MetricItem['tone']) {
  if (!value || value === '--') return
  list.push({ label, value, tone })
}

function metricToneByNumber(value: any, warnAt: number, dangerAt: number): MetricItem['tone'] {
  const num = Number(value)
  if (!Number.isFinite(num)) return 'muted'
  if (num >= dangerAt) return 'danger'
  if (num >= warnAt) return 'warn'
  return 'ok'
}

function formatCapabilityLabel(capability: string) {
  const map: Record<string, string> = {
    shock: '电击',
    strength: '震动',
    sphincterPressure: '括约压力',
    tiptoePressure: '踮脚压力',
    reporting: '上报频率',
    distance: '距离',
    buttonInput: '按钮输入',
    weight: '重量',
    lock: '锁控',
  }
  return map[capability] || capability
}

function formatUnitValue(value: any, unit: string) {
  if (value === undefined || value === null || value === '') return null
  const numeric = Number(value)
  const formatted = Number.isFinite(numeric)
    ? formatMetricNumber(numeric, unit)
    : String(value)
  return `${formatted}${unit ? ` ${unit}` : ''}`
}

function formatMetricNumber(value: number, unit: string) {
  if (unit === 'kPa') return value.toFixed(1)
  if (unit === 'ms' || unit === 'V') return String(Math.round(value))
  if (Number.isInteger(value)) return String(value)
  return value.toFixed(Math.abs(value) < 10 ? 2 : 1)
}

function formatTime(value: number | string | Date) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString()
}

function formatDeviceOption(device: DeviceItem) {
  const transport = isLocalBleShadowDevice(device) ? 'BLE' : 'MQTT/直连'
  return `${device.nickname || device.name || device.id} · ${transport} · ${device.connected ? '在线' : '离线'}`
}

function rangeVisualStyle(value: number, min: number, max: number, accent: string, accentStrong: string) {
  const lo = Number(min) || 0
  const hi = Number(max) || 1
  const span = Math.max(1e-6, hi - lo)
  const safe = Math.max(lo, Math.min(hi, Number(value) || lo))
  const fill = ((safe - lo) / span) * 100
  return {
    '--range-fill': `${fill.toFixed(2)}%`,
    '--range-accent': accent,
    '--range-accent-strong': accentStrong,
  }
}

function setInlineNotice(message: string, tone: 'ok' | 'warn' | 'danger' | 'muted' = 'muted') {
  inlineNotice.value = message
  inlineNoticeTone.value = tone
}

function savePreferredDevice() {
  try {
    localStorage.setItem(HUD_DEVICE_LOCK_KEY, hudDeviceLocked.value ? '1' : '0')
    localStorage.setItem(HUD_DEVICE_KEY, hudDeviceLocked.value ? preferredDeviceId.value : '')
  } catch {}
}

function broadcastPreferredDevice(deviceId: string, reason: string = 'selection') {
  const nextId = String(deviceId || '').trim()
  try {
    window.dispatchEvent(new CustomEvent(ACTIVE_DEVICE_SYNC_EVENT, {
      detail: {
        deviceId: nextId,
        source: ACTIVE_DEVICE_SYNC_SOURCE,
        reason,
      },
    }))
  } catch {}
}

function handleExternalActiveDevice(event: Event) {
  if (hudDeviceLocked.value) return
  const detail = (event as CustomEvent<any>)?.detail || {}
  if (detail.source === ACTIVE_DEVICE_SYNC_SOURCE) return
  const nextId = String(detail.deviceId || '').trim()
  if (nextId === String(preferredDeviceId.value || '').trim()) return
  if (nextId && !devices.value.some((device) => device.id === nextId)) return
  preferredDeviceId.value = nextId
}

function restoreHudState() {
  try {
    hudDeviceLocked.value = localStorage.getItem(HUD_DEVICE_LOCK_KEY) === '1'
    preferredDeviceId.value = hudDeviceLocked.value ? (localStorage.getItem(HUD_DEVICE_KEY) || '') : ''
    const collapsed = localStorage.getItem(HUD_COLLAPSED_KEY)
    isCollapsed.value = collapsed === '1'
  } catch {}
}

function isSetupRoute() {
  return route.path === '/setup' || route.path === '/guide' || route.path === '/provision'
}

function applyRouteDefaultCollapse() {
  if (isSetupRoute() && !hudManualOverride.value) {
    isCollapsed.value = true
  }
}

function updateViewportMode() {
  isCompactViewport.value = window.innerWidth <= 1180 || window.innerHeight <= 820
  try {
    const stored = localStorage.getItem(HUD_COLLAPSED_KEY)
    if (!stored && isCompactViewport.value) {
      isCollapsed.value = true
    }
  } catch {}
}

// 非设备精灵页保留自动展开；设备精灵页已内置真机输出/读数卡，HUD 默认不再抢首屏。
function expandOnRealtimeActivity() {
  if (isSetupRoute() && !hudManualOverride.value) {
    isCollapsed.value = true
    return
  }
  isCollapsed.value = false
  try { localStorage.setItem(HUD_COLLAPSED_KEY, '0') } catch {}
}

function toggleCollapsed() {
  hudManualOverride.value = true
  isCollapsed.value = !isCollapsed.value
  try {
    localStorage.setItem(HUD_COLLAPSED_KEY, isCollapsed.value ? '1' : '0')
  } catch {}
}

function pushActionLog(title: string, note: string) {
  actionLogs.value = [
    {
      id: Date.now() + Math.round(Math.random() * 1000),
      title,
      note,
      ts: Date.now(),
    },
    ...actionLogs.value,
  ].slice(0, 6)
}

function withControlHeaders(headers?: HeadersInit) {
  const normalized: Record<string, string> = { ...CONTROL_CLIENT_HEADERS }
  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      normalized[key] = value
    })
    return normalized
  }
  if (Array.isArray(headers)) {
    for (const [key, value] of headers) {
      normalized[String(key)] = String(value)
    }
    return normalized
  }
  if (headers && typeof headers === 'object') {
    for (const [key, value] of Object.entries(headers)) {
      normalized[key] = String(value)
    }
  }
  return normalized
}

function stringifyUnknown(value: unknown) {
  if (typeof value === 'string') return value
  if (value === undefined) return 'undefined'
  if (value === null) return 'null'
  if (value instanceof Error) return value.message || value.name || '未知错误'
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function getErrorMessage(error: unknown, fallback = '请求失败') {
  if (!error) return fallback
  if (error instanceof Error) {
    return error.message || fallback
  }
  if (typeof error === 'object') {
    const payload = error as Record<string, any>
    if (typeof payload.message === 'string' && payload.message.trim()) return payload.message
    if (typeof payload.error?.message === 'string' && payload.error.message.trim()) return payload.error.message
    if (typeof payload.error === 'string' && payload.error.trim()) return payload.error
  }
  const text = stringifyUnknown(error)
  return text && text !== '[object Object]' ? text : fallback
}

function getApiErrorMessage(data: any, status: number) {
  if (typeof data?.error?.message === 'string' && data.error.message.trim()) {
    return data.error.message
  }
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message
  }
  if (typeof data?.error === 'string' && data.error.trim()) {
    return data.error
  }
  return `请求失败（HTTP ${status}）`
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: withControlHeaders(options?.headers),
  })
  const text = await response.text()
  let data: any = {}

  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = { message: text }
    }
  }

  if (!response.ok) {
    throw new Error(getApiErrorMessage(data, response.status))
  }

  return data as T
}

async function loadDeviceTypeConfigs() {
  try {
    const result = await fetchJson<Record<string, DeviceTypeConfig>>('/api/device-types/configs')
    deviceTypeConfigs.value = result || {}
  } catch (error: any) {
    setInlineNotice(getErrorMessage(error, '设备类型配置加载失败。'), 'danger')
  }
}

async function loadControllerHubStatus({ silent = false } = {}) {
  try {
    controllerHub.value = await fetchJson('/api/controller-hub/status')
  } catch (error: any) {
    if (!silent) {
      setInlineNotice(getErrorMessage(error, '共享控制状态读取失败。'), 'danger')
    }
  }
}

function syncSafetySettings(value: Record<string, any>) {
  safetySettings.value = {
    maxValue: Number(value?.maxValue ?? safetySettings.value.maxValue),
    maxDurationMs: Number(value?.maxDurationMs ?? safetySettings.value.maxDurationMs),
    cooldownMs: Number(value?.cooldownMs ?? safetySettings.value.cooldownMs),
    minDurationMs: Number(value?.minDurationMs ?? safetySettings.value.minDurationMs),
  }
}

async function loadSafetySettings({ silent = false } = {}) {
  try {
    const result = await fetchJson<{ settings?: Record<string, any> }>('/api/onboarding/bridge/safety')
    syncSafetySettings(result.settings || {})
    safetySettingsNote.value = '已同步到酒馆桥接。'
  } catch (error: any) {
    safetySettingsNote.value = getErrorMessage(error, '桥接安全上限读取失败。')
    if (!silent) ElMessage.error(safetySettingsNote.value)
  }
}

async function saveSafetySettings() {
  safetySaving.value = true
  try {
    const result = await fetchJson<{ settings?: Record<string, any> }>('/api/onboarding/bridge/safety', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        maxValue: safetySettings.value.maxValue,
        maxDurationMs: safetySettings.value.maxDurationMs,
        cooldownMs: safetySettings.value.cooldownMs,
      }),
    })
    syncSafetySettings(result.settings || {})
    safetySettingsNote.value = '已保存，剧情调用会使用此上限。'
    pushActionLog('更新控制上限', `输出 ${safetySettings.value.maxValue} / 最长 ${safetySettings.value.maxDurationMs}ms / 冷却 ${safetySettings.value.cooldownMs}ms`)
    ElMessage.success('剧情控制上限已保存')
  } catch (error: any) {
    const message = getErrorMessage(error, '保存控制上限失败')
    safetySettingsNote.value = message
    ElMessage.error(message)
  } finally {
    safetySaving.value = false
  }
}

async function loadDevices({ silent = false } = {}) {
  try {
    const list = await fetchJson<DeviceItem[]>('/api/devices')
    devices.value = Array.isArray(list) ? list : []
    if (!preferredDeviceId.value && devices.value.length) {
      preferredDeviceId.value = pickBestDevice(deviceOptions.value)?.id || ''
    }
    if (preferredDeviceId.value && !devices.value.some((device) => device.id === preferredDeviceId.value)) {
      const missingDeviceId = preferredDeviceId.value
      preferredDeviceId.value = ''
      if (hudDeviceLocked.value) {
        hudDeviceLocked.value = false
        setInlineNotice(`原先固定的设备 ${missingDeviceId} 已不在当前列表，HUD 已切回跟随共享控制焦点。`, 'warn')
      }
    }
    const preferred = preferredDeviceId.value
      ? devices.value.find((device) => device.id === preferredDeviceId.value)
      : null
    const best = pickBestDevice(deviceOptions.value)
    if (preferred && !preferred.connected && best && best.id !== preferred.id && !hudDeviceLocked.value) {
      preferredDeviceId.value = best.id
      setInlineNotice(
        `已自动避开离线设备 ${preferred.id}，当前改为跟随在线设备 ${best.id}。`,
        'warn',
      )
    } else if (!silent) {
      setInlineNotice('设备列表与实时 HUD 已刷新。', 'ok')
    }
  } catch (error: any) {
    const message = getErrorMessage(error, '设备列表加载失败。')
    setInlineNotice(message, 'danger')
    if (!silent) {
      ElMessage.error(message)
    }
  }
}

function closeMonitorStream() {
  if (eventSource) {
    eventSource.close()
    eventSource = null
  }
  streamPhase.value = 'idle'
  streamOpenedOnce = false
  liveState.value = null
}

function openMonitorStream(deviceId: string) {
  if (!deviceId) {
    closeMonitorStream()
    return
  }

  if (eventSource) {
    eventSource.close()
  }

  streamPhase.value = 'connecting'
  streamOpenedOnce = false
  liveState.value = null

  const source = new EventSource(`/api/devices/${encodeURIComponent(deviceId)}/monitor-stream`)
  eventSource = source

  const applyPayload = (payload: any) => {
    if (!payload || typeof payload !== 'object') return
    if (payload.data && typeof payload.data === 'object') {
      liveState.value = { ...payload.data }
      lastUpdateAt.value = Date.now()
    }
  }

  source.onopen = () => {
    streamPhase.value = 'connected'
    streamOpenedOnce = true
    setInlineNotice('真机实时流已建立，控制端会保持高速刷新。', 'ok')
  }

  source.addEventListener('history', (event) => {
    try {
      applyPayload(JSON.parse(event.data))
    } catch {}
  })

  source.addEventListener('update', (event) => {
    try {
      applyPayload(JSON.parse(event.data))
    } catch {}
  })

  source.onerror = () => {
    streamPhase.value = streamOpenedOnce ? 'retrying' : 'connecting'
  }
}

async function refreshAll() {
  await Promise.all([loadDevices(), loadControllerHubStatus({ silent: true }), loadSafetySettings({ silent: true })])
  if (selectedDevice.value?.id) {
    openMonitorStream(selectedDevice.value.id)
  }
}

function followCurrentDevice() {
  preferredDeviceId.value = selectedDevice.value?.id || ''
  hudDeviceLocked.value = !!preferredDeviceId.value
  savePreferredDevice()
  setInlineNotice(
    preferredDeviceId.value ? `HUD 已固定到当前设备 ${preferredDeviceId.value}。` : '当前没有可固定设备。',
    preferredDeviceId.value ? 'ok' : 'warn',
  )
}

function handleDevicePreferenceChange(event: Event) {
  const value = String((event.target as HTMLSelectElement | null)?.value || preferredDeviceId.value || '').trim()
  preferredDeviceId.value = value
  hudDeviceLocked.value = !!value
  savePreferredDevice()
  setInlineNotice(
    hudDeviceLocked.value
      ? `HUD 已手动固定到 ${selectedDeviceLabel.value}。`
      : 'HUD 已切回跟随共享控制焦点。',
    hudDeviceLocked.value ? 'ok' : 'muted',
  )
}

async function postCapability(capability: string, action: string, input: Record<string, any>) {
  const device = selectedDevice.value
  if (!device) {
    throw new Error('当前没有可控设备')
  }
  return fetchJson<any>(`/api/devices/${encodeURIComponent(device.id)}/capabilities/${capability}/actions/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ input }),
  })
}

async function postOperation(operationKey: string, params: Record<string, any>) {
  const device = selectedDevice.value
  if (!device) {
    throw new Error('当前没有可控设备')
  }
  return fetchJson<any>(`/api/devices/${encodeURIComponent(device.id)}/operations/${operationKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ params }),
  })
}

function formatDispatchTransport(result: any) {
  const transport = String(result?.transport || result?.result?.transport || '').toLowerCase()
  if (transport === 'mqtt') return 'MQTT'
  if (transport === 'ble') return 'BLE'
  return transport ? transport.toUpperCase() : '未确认链路'
}

async function claimControl() {
  await withCommandBusy(async () => {
    await fetchJson('/api/controller-hub/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        detail: `manual-claim:${currentPageTitle.value}`,
        deviceId: selectedDevice.value?.id || '',
      }),
    })
    await loadControllerHubStatus()
    setInlineNotice('当前页面已声明控制权。', 'ok')
    ElMessage.success('当前页面已声明控制权')
  }).catch((error: any) => {
    ElMessage.error(getErrorMessage(error, '声明控制失败'))
  })
}

async function releaseControl() {
  await withCommandBusy(async () => {
    await fetchJson('/api/controller-hub/release', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    await loadControllerHubStatus()
    setInlineNotice('当前页面已释放控制声明。', 'muted')
    ElMessage.success('当前页面已释放控制声明')
  }).catch((error: any) => {
    ElMessage.error(getErrorMessage(error, '释放控制失败'))
  })
}

async function withCommandBusy<T>(task: () => Promise<T>) {
  commandBusy.value = true
  try {
    return await task()
  } finally {
    commandBusy.value = false
  }
}

async function withStopBusy<T>(task: () => Promise<T>) {
  stopBusy.value = true
  try {
    return await task()
  } finally {
    stopBusy.value = false
  }
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function applyOptimisticOutputStop(options: { includeVoltage?: boolean } = {}) {
  const nextState = {
    ...selectedDeviceState.value,
    power: 0,
    shock: 0,
  } as Record<string, any>
  if (options.includeVoltage !== false) {
    nextState.voltage = 0
  }
  liveState.value = nextState
  lastUpdateAt.value = Date.now()
}

async function runHardStopOutput() {
  if (supportsStopOperation.value) {
    await postOperation('stop', {})
    applyOptimisticOutputStop()
    return 'device.stop'
  }

  const jobs: Array<Promise<string>> = []
  if (supportsStrength.value) {
    jobs.push(postCapability('strength', 'stop', {}).then(() => 'strength.stop'))
  }
  if (supportsShock.value) {
    jobs.push(postCapability('shock', 'stop', {}).then(() => 'shock.stop'))
  }
  if (!jobs.length) {
    throw new Error('当前设备没有可停止的主动输出通道')
  }

  const results = await Promise.allSettled(jobs)
  const failed = results.find((result) => result.status === 'rejected') as PromiseRejectedResult | undefined
  if (failed) {
    throw failed.reason instanceof Error ? failed.reason : new Error(getErrorMessage(failed.reason, '全部停止失败'))
  }

  applyOptimisticOutputStop({ includeVoltage: supportsShock.value })
  return results
    .filter((result): result is PromiseFulfilledResult<string> => result.status === 'fulfilled')
    .map((result) => result.value)
    .join(' + ')
}

async function testStrength() {
  if (!supportsStrength.value) return
  await withCommandBusy(async () => {
    const startResult = await postCapability('strength', 'set', { value: strengthTestValue.value })
    pushActionLog('轻震测试', `固定强度 ${strengthTestValue.value}，经 ${formatDispatchTransport(startResult)} 下发，自动保持 ${testDurationMs.value}ms`)
    await wait(testDurationMs.value)
    await postCapability('strength', 'stop', {})
    liveState.value = {
      ...selectedDeviceState.value,
      power: 0,
    }
    lastUpdateAt.value = Date.now()
    ElMessage.success('轻震测试已完成')
  }).catch((error: any) => {
    const message = getErrorMessage(error, '轻震测试失败')
    ElMessage.error(message)
    pushActionLog('轻震测试失败', message)
  })
}

async function stopStrength() {
  if (!supportsStrength.value) return
  await withStopBusy(async () => {
    await postCapability('strength', 'stop', {})
    liveState.value = {
      ...selectedDeviceState.value,
      power: 0,
    }
    lastUpdateAt.value = Date.now()
    pushActionLog('停止震动', '已发送 strength.stop')
    ElMessage.success('已停止震动通道')
  }).catch((error: any) => {
    const message = getErrorMessage(error, '停止震动失败')
    ElMessage.error(message)
    pushActionLog('停止震动失败', message)
  })
}

async function testShock() {
  if (!supportsShock.value) return
  await withCommandBusy(async () => {
    const startResult = await postCapability('shock', 'start', { voltage: shockTestValue.value })
    pushActionLog('低电击测试', `固定 ${shockTestValue.value}V / ${testDurationMs.value}ms，经 ${formatDispatchTransport(startResult)} 下发`)
    await wait(testDurationMs.value)
    await runHardStopOutput()
    ElMessage.success('低电击测试已完成')
  }).catch((error: any) => {
    const message = getErrorMessage(error, '低电击测试失败')
    ElMessage.error(message)
    pushActionLog('低电击测试失败', message)
  })
}

async function stopShock() {
  if (!supportsShock.value) return
  await withStopBusy(async () => {
    const detail = await runHardStopOutput()
    pushActionLog('急停电击', `已发送 ${detail}`)
    ElMessage.success('已发送电击急停')
  }).catch((error: any) => {
    const message = getErrorMessage(error, '急停电击失败')
    ElMessage.error(message)
    pushActionLog('急停电击失败', message)
  })
}

async function applyReportDelay(ms: number) {
  if (!supportsReporting.value) return
  await withCommandBusy(async () => {
    await postCapability('reporting', 'setReportDelay', { ms })
    pushActionLog('调整刷新速度', `已切到 ${ms}ms`)
    setInlineNotice(`已将状态刷新速度切到 ${ms}ms。`, 'ok')
    ElMessage.success(`已将状态刷新速度切到 ${ms}ms`)
  }).catch((error: any) => {
    const message = getErrorMessage(error, '调整刷新速度失败')
    ElMessage.error(message)
    pushActionLog('调整刷新速度失败', message)
  })
}

async function stopAll() {
  await withStopBusy(async () => {
    const detail = await runHardStopOutput()
    pushActionLog('全部停止', `已对当前设备输出通道发送停止：${detail}`)
    ElMessage.success('已执行全部停止')
  }).catch((error: any) => {
    const message = getErrorMessage(error, '全部停止失败')
    ElMessage.error(message)
    pushActionLog('全部停止失败', message)
  })
}

watch(preferredDeviceId, () => {
  savePreferredDevice()
})

watch(hudDeviceLocked, () => {
  savePreferredDevice()
})

watch(
  () => selectedDevice.value?.id,
  (deviceId) => {
    if (!deviceId) {
      closeMonitorStream()
      if (hudDeviceLocked.value) broadcastPreferredDevice('', 'clear')
      return
    }
    openMonitorStream(deviceId)
    if (hudDeviceLocked.value) broadcastPreferredDevice(deviceId, 'hud-focus')
  },
  { immediate: false },
)

watch(
  () => route.fullPath,
  () => {
    hudManualOverride.value = false
    applyRouteDefaultCollapse()
    if (selectedDevice.value?.id) {
      setInlineNotice(`当前已切到 ${currentPageTitle.value}，HUD 仍持续跟踪真机。`, 'muted')
    }
  },
)

onMounted(async () => {
  restoreHudState()
  applyRouteDefaultCollapse()
  window.addEventListener(ACTIVE_DEVICE_SYNC_EVENT, handleExternalActiveDevice as EventListener)
  // 玩法/导演输出会让非设备精灵页自动展开；设备精灵页则交给页面内运行态卡展示，避免遮挡主任务。
  window.addEventListener('cp:play-started', expandOnRealtimeActivity)
  window.addEventListener('cp:device-active', expandOnRealtimeActivity)
  updateViewportMode()
  resizeHandler = () => updateViewportMode()
  window.addEventListener('resize', resizeHandler, { passive: true })
  window.addEventListener('orientationchange', resizeHandler, { passive: true })

  await Promise.all([loadDeviceTypeConfigs(), loadDevices({ silent: true }), loadControllerHubStatus({ silent: true }), loadSafetySettings({ silent: true })])
  if (selectedDevice.value?.id) {
    openMonitorStream(selectedDevice.value.id)
  }

  refreshTimer = window.setInterval(() => {
    Promise.all([
      loadDevices({ silent: true }),
      loadControllerHubStatus({ silent: true }),
    ]).catch(() => {})
  }, 3000)
})

onUnmounted(() => {
  window.removeEventListener(ACTIVE_DEVICE_SYNC_EVENT, handleExternalActiveDevice as EventListener)
  window.removeEventListener('cp:play-started', expandOnRealtimeActivity)
  window.removeEventListener('cp:device-active', expandOnRealtimeActivity)
  closeMonitorStream()
  if (refreshTimer) {
    window.clearInterval(refreshTimer)
    refreshTimer = null
  }
  if (resizeHandler) {
    window.removeEventListener('resize', resizeHandler)
    window.removeEventListener('orientationchange', resizeHandler)
    resizeHandler = null
  }
})
</script>

<style scoped>
#cp-realtime-control-hud {
  position: fixed;
  right: 16px;
  bottom: 20px;
  width: min(392px, calc(100vw - 24px));
  max-width: calc(100vw - 24px);
  z-index: 3000;
  pointer-events: none;
  color: #edf2ff;
  font-family: 'Avenir Next', 'PingFang SC', 'Helvetica Neue', sans-serif;
}

#cp-realtime-control-hud.collapsed {
  width: min(340px, calc(100vw - 24px));
}

.cp-realtime-control-hud__shell {
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  max-height: min(calc(100vh - 42px), 760px);
  overflow: hidden;
  border-radius: 20px;
  border: 1px solid rgba(99, 124, 209, 0.28);
  background:
    radial-gradient(circle at top left, rgba(80, 114, 196, 0.28), transparent 42%),
    radial-gradient(circle at bottom right, rgba(15, 103, 92, 0.18), transparent 30%),
    linear-gradient(180deg, rgba(9, 14, 26, 0.97), rgba(11, 18, 31, 0.95));
  box-shadow:
    0 24px 52px rgba(0, 0, 0, 0.34),
    inset 0 1px 0 rgba(255, 255, 255, 0.04);
  backdrop-filter: blur(20px);
}

#cp-realtime-control-hud.streaming .cp-realtime-control-hud__shell {
  box-shadow:
    0 0 0 1px rgba(135, 165, 255, 0.16),
    0 24px 52px rgba(0, 0, 0, 0.34),
    0 0 28px rgba(84, 124, 255, 0.12);
}

.cp-realtime-control-hud__collapse {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border: none;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.02));
  color: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.cp-realtime-control-hud__collapse:hover {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.08), rgba(255, 255, 255, 0.03));
}

.cp-realtime-control-hud__collapse-left,
.cp-realtime-control-hud__collapse-right {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.cp-realtime-control-hud__collapse-note {
  max-width: 128px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: rgba(214, 220, 239, 0.78);
  font-size: 11px;
}

.cp-realtime-control-hud__pulse {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  background: #80f0aa;
  box-shadow: 0 0 0 0 rgba(128, 240, 170, 0.35);
  animation: cp-hud-pulse 1.8s infinite;
}

.cp-realtime-control-hud__chevron {
  display: inline-block;
  transition: transform 0.18s ease;
}

#cp-realtime-control-hud.collapsed .cp-realtime-control-hud__chevron {
  transform: rotate(180deg);
}

.cp-realtime-control-hud__body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  padding: 0 14px 14px;
  overflow-y: auto;
  overscroll-behavior: contain;
}

#cp-realtime-control-hud.collapsed .cp-realtime-control-hud__body {
  display: none;
}

.cp-realtime-control-hud__topbar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding-top: 2px;
}

.cp-realtime-control-hud__topbar-status {
  display: grid;
  justify-items: end;
}

.cp-realtime-control-hud__eyebrow {
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(189, 202, 255, 0.64);
}

.cp-realtime-control-hud__title {
  margin-top: 4px;
  font-size: 16px;
  font-weight: 700;
  color: #f4f7ff;
}

.cp-realtime-control-hud__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: rgba(255, 255, 255, 0.05);
  color: #dce3ff;
  white-space: nowrap;
}

.cp-realtime-control-hud__badge[data-tone="ok"] {
  color: #9ff4bf;
  border-color: rgba(120, 225, 155, 0.3);
  background: rgba(32, 88, 53, 0.28);
}

.cp-realtime-control-hud__badge[data-tone="warn"] {
  color: #ffd591;
  border-color: rgba(255, 193, 94, 0.3);
  background: rgba(89, 58, 22, 0.28);
}

.cp-realtime-control-hud__badge[data-tone="danger"] {
  color: #ffb3b3;
  border-color: rgba(255, 108, 108, 0.32);
  background: rgba(98, 30, 30, 0.28);
}

.cp-realtime-control-hud__badge-note,
.cp-realtime-control-hud__card-kicker,
.cp-realtime-control-hud__owner-meta,
.cp-realtime-control-hud__owner-note,
.cp-realtime-control-hud__section-note,
.cp-realtime-control-hud__log-note,
.cp-realtime-control-hud__log-time,
.cp-realtime-control-hud__panel-note,
.cp-realtime-control-hud__test-note {
  font-size: 12px;
  color: rgba(205, 213, 236, 0.72);
}

.cp-realtime-control-hud__badge-note {
  margin-top: 6px;
  text-align: right;
  max-width: 170px;
  word-break: break-word;
}

.cp-realtime-control-hud__grid {
  display: grid;
  gap: 10px;
}

.cp-realtime-control-hud__card {
  border-radius: 16px;
  border: 1px solid rgba(118, 138, 206, 0.14);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.055), rgba(255, 255, 255, 0.03));
  padding: 12px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.02);
}

.cp-realtime-control-hud__card--hero {
  background:
    radial-gradient(circle at top right, rgba(128, 171, 255, 0.16), transparent 34%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.065), rgba(255, 255, 255, 0.03));
}

.cp-realtime-control-hud__card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.cp-realtime-control-hud__card-title {
  font-size: 11px;
  font-weight: 700;
  color: rgba(181, 195, 244, 0.74);
  text-transform: uppercase;
  letter-spacing: 0.12em;
}

.cp-realtime-control-hud__card-kicker {
  margin-top: 5px;
  line-height: 1.5;
}

.cp-realtime-control-hud__card-kicker[data-tone="ok"] {
  color: #9ff4bf;
}

.cp-realtime-control-hud__card-kicker[data-tone="warn"] {
  color: #ffd591;
}

.cp-realtime-control-hud__card-kicker[data-tone="danger"] {
  color: #ffb3b3;
}

.cp-realtime-control-hud__hero-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
}

.cp-realtime-control-hud__hero-name,
.cp-realtime-control-hud__owner-name {
  font-size: 15px;
  font-weight: 700;
  color: #f6f8ff;
}

.cp-realtime-control-hud__hero-subline {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-size: 12px;
  color: rgba(205, 213, 236, 0.72);
}

.cp-realtime-control-hud__dot {
  width: 4px;
  height: 4px;
  border-radius: 999px;
  background: rgba(205, 213, 236, 0.4);
}

.cp-realtime-control-hud__hero-glance {
  display: grid;
  gap: 4px;
  justify-items: end;
  text-align: right;
}

.cp-realtime-control-hud__hero-glance-label,
.cp-realtime-control-hud__panel-label,
.cp-realtime-control-hud__metric-label {
  font-size: 11px;
  color: rgba(181, 195, 244, 0.7);
  letter-spacing: 0.04em;
}

.cp-realtime-control-hud__hero-glance-value {
  font-size: 13px;
  color: #f5f8ff;
}

.cp-realtime-control-hud__meta-row,
.cp-realtime-control-hud__mini-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cp-realtime-control-hud__meta-row {
  margin-top: 12px;
}

.cp-realtime-control-hud__meta-pill,
.cp-realtime-control-hud__mini-pill,
.cp-realtime-control-hud__bridge-chip {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: rgba(255, 255, 255, 0.045);
  font-size: 11px;
  color: rgba(229, 234, 248, 0.86);
}

.cp-realtime-control-hud__metric-grid,
.cp-realtime-control-hud__panel-grid,
.cp-realtime-control-hud__test-grid {
  display: grid;
  gap: 10px;
}

.cp-realtime-control-hud__metric-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 12px;
}

.cp-realtime-control-hud__metric-card {
  min-width: 0;
  padding: 10px 11px;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
}

.cp-realtime-control-hud__metric-card[data-tone="ok"] {
  border-color: rgba(120, 225, 155, 0.22);
  background: rgba(32, 88, 53, 0.18);
}

.cp-realtime-control-hud__metric-card[data-tone="warn"] {
  border-color: rgba(255, 193, 94, 0.22);
  background: rgba(89, 58, 22, 0.18);
}

.cp-realtime-control-hud__metric-card[data-tone="danger"] {
  border-color: rgba(255, 108, 108, 0.22);
  background: rgba(98, 30, 30, 0.18);
}

.cp-realtime-control-hud__metric-value {
  display: block;
  margin-top: 6px;
  font-size: 14px;
  color: #f5f8ff;
}

.cp-realtime-control-hud__panel-grid,
.cp-realtime-control-hud__test-grid {
  margin-top: 12px;
}

.cp-realtime-control-hud__panel,
.cp-realtime-control-hud__test-panel,
.cp-realtime-control-hud__limit-panel {
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.07);
  background: rgba(4, 9, 20, 0.32);
  padding: 11px;
}

.cp-realtime-control-hud__panel-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.cp-realtime-control-hud__panel-title,
.cp-realtime-control-hud__test-title {
  font-size: 13px;
  font-weight: 700;
  color: #f7f9ff;
}

.cp-realtime-control-hud__owner-meta,
.cp-realtime-control-hud__owner-note,
.cp-realtime-control-hud__bridge-chip,
.cp-realtime-control-hud__panel-foot,
.cp-realtime-control-hud__capability-row {
  margin-top: 10px;
}

.cp-realtime-control-hud__owner-meta {
  margin-top: 6px;
}

.cp-realtime-control-hud__owner-note {
  line-height: 1.55;
}

.cp-realtime-control-hud__panel-foot {
  display: grid;
  gap: 8px;
}

.cp-realtime-control-hud__form-row {
  display: grid;
  gap: 8px;
  align-items: center;
  margin-top: 10px;
}

.cp-realtime-control-hud__select {
  min-height: 40px;
  width: 100%;
  border-radius: 12px;
  border: 1px solid rgba(112, 133, 204, 0.22);
  background: rgba(7, 11, 21, 0.92);
  color: #edf2ff;
  padding: 0 12px;
  font-size: 12px;
}

.cp-realtime-control-hud__select:focus {
  outline: none;
  border-color: rgba(144, 168, 255, 0.45);
  box-shadow: 0 0 0 1px rgba(144, 168, 255, 0.18);
}

.cp-realtime-control-hud__subactions,
.cp-realtime-control-hud__actions,
.cp-realtime-control-hud__rate-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cp-realtime-control-hud__subactions {
  margin-top: 10px;
}

.cp-realtime-control-hud__btn,
.cp-realtime-control-hud__rate-btn {
  min-height: 36px;
  padding: 0 12px;
  border-radius: 11px;
  border: 1px solid rgba(122, 146, 224, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: #eff4ff;
  font-size: 12px;
  font-weight: 600;
  transition: 0.18s ease;
}

.cp-realtime-control-hud__btn:hover:not(:disabled),
.cp-realtime-control-hud__rate-btn:hover:not(:disabled) {
  border-color: rgba(155, 177, 255, 0.42);
  background: rgba(118, 145, 255, 0.14);
}

.cp-realtime-control-hud__btn:disabled,
.cp-realtime-control-hud__rate-btn:disabled {
  opacity: 0.46;
  cursor: not-allowed;
}

.cp-realtime-control-hud__btn--minor {
  min-height: 32px;
  padding: 0 10px;
}

.cp-realtime-control-hud__btn.danger {
  border-color: rgba(255, 133, 133, 0.28);
  background: rgba(123, 34, 34, 0.24);
  color: #ffd7d7;
}

.cp-realtime-control-hud__rate-btn {
  min-height: 32px;
  padding: 0 11px;
  font-size: 11px;
}

.cp-realtime-control-hud__rate-btn[data-active="true"] {
  border-color: rgba(140, 187, 255, 0.4);
  background: rgba(78, 118, 225, 0.22);
  color: #f5f8ff;
}

.cp-realtime-control-hud__slider-row {
  display: grid;
  gap: 6px;
  margin-top: 10px;
}

.cp-realtime-control-hud__slider-copy {
  display: grid;
  gap: 4px;
}

.cp-realtime-control-hud__slider-row span {
  font-size: 12px;
  color: rgba(215, 223, 246, 0.82);
}

.cp-realtime-control-hud__slider-copy small {
  font-size: 11px;
  line-height: 1.45;
  color: rgba(181, 195, 244, 0.72);
}

.cp-realtime-control-hud__slider {
  --range-fill: 0%;
  --range-accent: #83a8ff;
  --range-accent-strong: #6cf0c2;
  width: 100%;
  appearance: none;
  -webkit-appearance: none;
  height: 24px;
  background: transparent;
  cursor: pointer;
}

.cp-realtime-control-hud__slider::-webkit-slider-runnable-track {
  height: 10px;
  border-radius: 999px;
  background:
    linear-gradient(
      90deg,
      var(--range-accent) 0%,
      var(--range-accent-strong) var(--range-fill),
      rgba(255, 255, 255, 0.08) var(--range-fill),
      rgba(255, 255, 255, 0.08) 100%
    );
  box-shadow: inset 0 1px 3px rgba(2, 8, 23, 0.42);
}

.cp-realtime-control-hud__slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 18px;
  height: 18px;
  margin-top: -4px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.92);
  background: linear-gradient(180deg, rgba(255,255,255,.96), rgba(214,224,252,.92));
  box-shadow: 0 4px 12px rgba(5, 10, 26, 0.42), 0 0 0 4px color-mix(in srgb, var(--range-accent) 18%, transparent);
}

.cp-realtime-control-hud__slider::-moz-range-track {
  height: 10px;
  border: 0;
  border-radius: 999px;
  background:
    linear-gradient(
      90deg,
      var(--range-accent) 0%,
      var(--range-accent-strong) var(--range-fill),
      rgba(255, 255, 255, 0.08) var(--range-fill),
      rgba(255, 255, 255, 0.08) 100%
    );
  box-shadow: inset 0 1px 3px rgba(2, 8, 23, 0.42);
}

.cp-realtime-control-hud__slider::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.92);
  background: linear-gradient(180deg, rgba(255,255,255,.96), rgba(214,224,252,.92));
  box-shadow: 0 4px 12px rgba(5, 10, 26, 0.42);
}

.cp-realtime-control-hud__slider-scale {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 10px;
  letter-spacing: 0.08em;
  color: rgba(181, 195, 244, 0.62);
  text-transform: uppercase;
}

.cp-realtime-control-hud__slider-scale span:nth-child(2) {
  flex: 1 1 auto;
  text-align: center;
  letter-spacing: 0.04em;
  text-transform: none;
}

.cp-realtime-control-hud__section-note {
  margin-top: 12px;
  line-height: 1.55;
}

.cp-realtime-control-hud__capability-row {
  display: grid;
  gap: 8px;
}

.cp-realtime-control-hud__actions {
  justify-content: space-between;
  padding-top: 2px;
}

.cp-realtime-control-hud__logs {
  display: grid;
  gap: 8px;
  margin-top: 12px;
}

.cp-realtime-control-hud__log {
  padding: 10px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(255, 255, 255, 0.03);
}

.cp-realtime-control-hud__log-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cp-realtime-control-hud__log-title {
  font-size: 12px;
  font-weight: 700;
  color: #f4f7ff;
}

.cp-realtime-control-hud__empty {
  margin-top: 12px;
  font-size: 12px;
  color: rgba(202, 209, 232, 0.68);
  line-height: 1.55;
}

.cp-realtime-control-hud__mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

@media (min-width: 720px) {
  .cp-realtime-control-hud__panel-grid,
  .cp-realtime-control-hud__test-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  #cp-realtime-control-hud {
    right: 8px;
    left: 8px;
    bottom: 8px;
    width: auto;
    max-width: none;
  }

  .cp-realtime-control-hud__shell {
    max-height: min(calc(100vh - 16px), 82vh);
  }

  .cp-realtime-control-hud__collapse-note {
    max-width: 88px;
  }

  .cp-realtime-control-hud__topbar,
  .cp-realtime-control-hud__hero-head,
  .cp-realtime-control-hud__card-head,
  .cp-realtime-control-hud__panel-top,
  .cp-realtime-control-hud__actions {
    flex-direction: column;
    align-items: flex-start;
  }

  .cp-realtime-control-hud__topbar-status,
  .cp-realtime-control-hud__hero-glance {
    justify-items: start;
    text-align: left;
  }

  .cp-realtime-control-hud__metric-grid {
    grid-template-columns: 1fr 1fr;
  }

  .cp-realtime-control-hud__actions {
    gap: 8px;
  }
}

@media (max-width: 440px) {
  .cp-realtime-control-hud__metric-grid {
    grid-template-columns: 1fr;
  }
}

@keyframes cp-hud-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(128, 240, 170, 0.35);
  }
  70% {
    box-shadow: 0 0 0 10px rgba(128, 240, 170, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(128, 240, 170, 0);
  }
}
</style>
