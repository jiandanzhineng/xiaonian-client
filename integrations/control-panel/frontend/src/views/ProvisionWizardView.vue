<template>
  <div
    class="provision-page"
    :class="{ 'provision-page--embedded': embedded }"
    :data-effective-theme="theme"
  >
    <el-card v-if="!embedded" shadow="never" class="hero-card">
      <div class="hero-header">
        <div>
          <h2>首次配网</h2>
          <p class="hero-desc">
            BLE 用于发现设备与写入 Wi-Fi；完成后设备会通过原生 MQTT 通道接入控制端。
            BLE 直连保留为本机联调与故障排查路径。
          </p>
        </div>
        <div class="hero-tags">
          <el-tag :type="mqttDevice || bleConnected ? 'success' : 'warning'" effect="plain">当前链路：{{ currentTransportLabel }}</el-tag>
          <el-tag type="info" effect="plain">MQTT：局域网运行</el-tag>
        </div>
      </div>

      <div class="hero-actions">
        <el-button :icon="Refresh" :loading="contextLoading" @click="refreshContext">
          {{ contextLoading ? '刷新中...' : '刷新环境' }}
        </el-button>
        <el-button
          type="primary"
          :icon="Search"
          :loading="scanLoading"
          :disabled="!bleAvailable"
          @click="scanDevices"
        >
          {{ scanLoading ? '扫描中...' : '扫描待配网设备' }}
        </el-button>
        <el-button v-if="mqttDevice" type="success" disabled>MQTT 已连接</el-button>
        <el-button v-else-if="bleConnected" type="primary" :loading="sessionBusy" @click="prepareMqttConnection">
          {{ sessionBusy ? '正在准备...' : mqttConnectActionText }}
        </el-button>
        <el-button v-if="bleConnected" plain @click="useConnectedBle">
          继续使用 BLE
        </el-button>
        <el-button :icon="Monitor" @click="router.push('/devices')">返回设备管理</el-button>
      </div>
    </el-card>

    <section v-else class="embedded-toolbar">
      <div>
        <div class="embedded-toolbar__eyebrow">DEVICE ONBOARDING</div>
        <h3>接入第一步</h3>
        <p>BLE 负责首次接入与排查；设备完成 Wi-Fi 配置后，会通过原生 MQTT 通道进入正常运行。</p>
        <div class="embedded-status">
          <el-tag :type="mqttDevice || bleConnected ? 'success' : 'danger'" effect="plain">当前链路 {{ currentTransportLabel }}</el-tag>
          <el-tag effect="plain">Wi-Fi {{ context?.network?.currentWifi?.ssid || '未识别' }}</el-tag>
          <el-tag :type="context?.mqtt?.broker?.running || context?.mqtt?.client?.connected ? 'success' : 'warning'" effect="plain">
            网关 MQTT {{ context?.mqtt?.broker?.running ? '已就绪' : (context?.mqtt?.client?.connected ? '已连接' : '待启动') }}
          </el-tag>
          <el-tag :type="mqttDevice ? 'success' : 'warning'" effect="plain">设备 MQTT {{ mqttDevice ? `在线 · ${mqttDevice.id}` : '未上线' }}</el-tag>
        </div>
      </div>
      <div class="embedded-toolbar__actions">
        <div class="hero-actions">
          <el-button :icon="Refresh" :loading="contextLoading" @click="refreshContext">
            {{ contextLoading ? '刷新中...' : '刷新环境' }}
          </el-button>
          <el-button
            type="primary"
            :icon="Search"
            :loading="scanLoading"
            :disabled="!bleAvailable"
            @click="scanDevices"
          >
            {{ scanLoading ? '扫描中...' : '扫描设备' }}
          </el-button>
          <el-button v-if="mqttDevice" type="success" disabled>MQTT 已连接</el-button>
          <el-button v-else-if="bleConnected" type="primary" :loading="sessionBusy" @click="prepareMqttConnection">
            {{ sessionBusy ? '正在准备...' : mqttConnectActionText }}
          </el-button>
          <el-button v-if="bleConnected" plain @click="useConnectedBle">继续使用 BLE</el-button>
        </div>
        <el-button text @click="emit('collapse')">收起</el-button>
      </div>
    </section>

    <el-alert
      v-if="pageError"
      :title="pageError"
      type="error"
      :closable="false"
      show-icon
      class="page-alert"
    />

    <el-alert
      v-if="bleConnected"
      title="设备当前通过 BLE 连接，控制与剧情联动可用；连接 MQTT 后可改用局域网运行。"
      type="success"
      :closable="false"
      show-icon
      class="page-alert"
    />

    <el-alert
      v-if="mqttDevice"
      :title="`设备已通过 MQTT 在线：${mqttDevice.id}。后续控制会以所选设备的实际传输链路为准。`"
      type="success"
      :closable="false"
      show-icon
      class="page-alert"
    />

    <el-alert
      v-if="applyNotice"
      :title="applyNotice"
      type="warning"
      :closable="false"
      show-icon
      class="page-alert"
    />

    <el-alert
      v-if="!bleAvailable"
      title="当前环境未启用 BLE 首配扫描，无法在这台机器上直接完成首次配网。"
      type="warning"
      :closable="false"
      show-icon
      class="page-alert"
    />

    <el-card shadow="never" class="device-card">
      <template #header>
        <div class="section-title-row">
          <span>待配网设备</span>
          <span class="muted">
            {{ scanMetaText }}
          </span>
        </div>
      </template>

      <el-table
        :data="scannedDevices"
        style="width: 100%"
        empty-text="还没有扫描到待配网设备"
        v-loading="scanLoading"
      >
        <el-table-column prop="deviceId" label="设备 ID" min-width="140" />
        <el-table-column prop="bleName" label="BLE 名称" min-width="140" />
        <el-table-column prop="rssi" label="RSSI" width="90">
          <template #default="{ row }">
            {{ row.rssi ?? '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="source" label="来源" width="110">
          <template #default="{ row }">
            <el-tag size="small" effect="plain">{{ formatScanSource(row.source) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140">
          <template #default="{ row }">
            <el-button type="primary" link :disabled="provisionActionInProgress()" @click="startProvision(row)">连接 MQTT</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card shadow="never" class="wizard-card">
      <template #header>
        <div class="section-title-row">
          <span>接入步骤</span>
          <div class="session-actions">
            <el-select
              v-if="sessions.length && !embedded"
              v-model="selectedSessionId"
              placeholder="切换已有会话"
              clearable
              size="small"
              class="session-select"
              :disabled="provisionActionInProgress()"
              @change="handleSessionChange"
            >
              <el-option
                v-for="session in sessions"
                :key="session.id"
                :label="buildSessionLabel(session)"
                :value="session.id"
              />
            </el-select>
            <el-button
              v-if="currentSession && !embedded"
              link
              type="danger"
              :disabled="provisionActionInProgress()"
              @click="removeCurrentSession"
            >
              删除当前会话
            </el-button>
          </div>
        </div>
      </template>

      <el-steps :active="activeStep" finish-status="success" align-center class="wizard-steps">
        <el-step title="扫描设备" description="识别蓝灯待配网设备" />
        <el-step title="填写 Wi-Fi" description="写入设备要连接的网络" />
        <el-step title="确认环境" description="检查电脑端 MQTT 与 mDNS" />
        <el-step title="等待上线" description="写入后观察设备通过 MQTT 上线" />
      </el-steps>

      <div v-if="!currentSession" class="session-prompt">从上方设备列表选择一台设备，继续填写网络信息。</div>

      <template v-else>
        <el-alert
          v-if="currentSession.apply.lastError"
          :title="currentSession.apply.lastError"
          type="warning"
          :closable="false"
          show-icon
          class="page-alert"
        />

        <el-alert
          v-if="currentSession.stage === 'awaiting_mqtt'"
          title="Wi-Fi 已成功写入设备，正在等待设备通过 MQTT 上线"
          type="info"
          :closable="false"
          show-icon
          class="page-alert"
        />

        <el-alert
          v-if="currentSession.stage === 'completed' && !mqttDevice"
          title="MQTT 连接已中断；请重新连接，或返回设备管理恢复 BLE。"
          type="warning"
          :closable="false"
          show-icon
          class="page-alert"
        />

        <section class="wizard-form-card">
          <div class="wizard-form-card__head section-title-row">
            <span>接入参数</span>
            <el-tag :type="sessionStageTagType" size="small">{{ sessionStageText }}</el-tag>
          </div>

          <div class="form-section">
            <div class="form-section-title">网络连接</div>
            <p class="muted form-help">{{ wifiHintText }}</p>
            <el-form label-position="top">
              <el-form-item label="MQTT 目标设备" :error="mqttTargetError">
                <el-select
                  v-model="selectedMqttTarget"
                  class="mqtt-target-select"
                  :loading="contextLoading || mqttTargetLoading"
                  :disabled="applyLoading || mqttCheckLoading"
                  @change="saveMqttTarget"
                >
                  <el-option label="使用已验证绑定（推荐）" :value="AUTO_MQTT_TARGET" />
                  <el-option
                    v-for="device in compatibleMqttDevices"
                    :key="device.id"
                    :label="mqttCandidateLabel(device)"
                    :value="device.id"
                  >
                    <span class="mqtt-option__name">{{ device.name || device.id }}</span>
                    <span class="mqtt-option__meta">{{ device.connected ? '在线' : '离线' }} · {{ device.id }}</span>
                  </el-option>
                </el-select>
                <p class="muted form-help mqtt-target-help">{{ mqttTargetHint }}</p>
              </el-form-item>
              <el-form-item label="SSID">
                <el-input v-model="wifiForm.ssid" placeholder="输入设备要连接的 Wi-Fi 名称">
                  <template #append>
                    <el-button @click="fillCurrentWifi" :disabled="!context?.network?.currentWifi?.ssid">使用当前 Wi-Fi</el-button>
                  </template>
                </el-input>
              </el-form-item>
              <el-form-item label="密码">
                <el-input v-model="wifiForm.password" type="password" show-password autocomplete="new-password" placeholder="输入 Wi-Fi 密码" />
              </el-form-item>
              <p class="muted form-help">确认后，控制端会自动准备本机 MQTT 与局域网发现服务，通过 BLE 下发 Wi-Fi，并等待设备以 MQTT 上线。</p>
              <el-alert
                v-if="applyLoading"
                :title="applyProgress || '正在接入，请保持设备靠近电脑并等待结果。'"
                type="info"
                :closable="false"
                show-icon
                class="apply-progress"
              />
              <div class="inline-actions">
                <el-button
                  v-if="currentSession.stage !== 'awaiting_mqtt' && (currentSession.stage !== 'completed' || !mqttDevice)"
                  type="primary"
                  :loading="applyLoading"
                  :disabled="!canConnectMqtt"
                  @click="connectWifiAndWaitForMqtt"
                >
                  {{ applyLoading ? '正在连接...' : '连接 MQTT' }}
                </el-button>
                <el-button
                  v-if="currentSession.stage === 'awaiting_mqtt'"
                  type="primary"
                  :loading="mqttCheckLoading"
                  :disabled="mqttTargetLoading"
                  @click="checkMqttOnline"
                >
                  {{ mqttCheckLoading ? '检查中...' : '检查 MQTT 上线' }}
                </el-button>
                <el-button @click="returnToDeviceAccess">刷新接入状态</el-button>
              </div>
            </el-form>
          </div>

          <div v-if="!embedded" class="form-section">
            <div class="form-section-title">MQTT 运行环境</div>
            <p class="muted form-help">原固件通过 <code>easysmart.local</code> 发现本机 Broker，不需要手动填写 MQTT 地址。请确保电脑与设备使用同一 Wi-Fi。</p>
            <el-descriptions :column="2" border size="small">
              <el-descriptions-item label="本机 Broker">{{ formatBrokerStatus(context?.mqtt?.broker) }}</el-descriptions-item>
              <el-descriptions-item label="局域网发布">{{ formatMdnsStatus(context?.mdns) }}</el-descriptions-item>
            </el-descriptions>
          </div>

        </section>
      </template>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Monitor, Refresh, Search } from '@element-plus/icons-vue'

const props = withDefaults(defineProps<{
  embedded?: boolean
  theme?: 'light' | 'dark'
}>(), {
  embedded: false,
  theme: 'light',
})

const emit = defineEmits<{
  collapse: []
  provisioned: []
  returnToAccess: []
}>()

interface NetworkIp {
  interface: string;
  ip: string;
  cidr: number;
}

interface CurrentWifi {
  ssid: string;
  source: string;
}

interface ProvisionDevice {
  deviceId: string;
  deviceType: string;
  bleName: string;
  bleAddress: string;
  rssi: number | null;
  connected: boolean;
  source: string;
  mqttDeviceId?: string;
  mqttConnected?: boolean;
  mqttLastReport?: string | null;
}

interface SecretMask {
  set: boolean;
  length: number;
}

interface ProvisionBroker {
  protocol: string;
  host: string;
  port: number;
}

interface ProvisionSession {
  id: string;
  stage: string;
  transport: string;
  mqttTargetMode: 'auto' | 'bound' | 'manual';
  createdAt: string | null;
  updatedAt: string | null;
  device: ProvisionDevice;
  wifi: {
    ssid: string;
    password: SecretMask;
  } | null;
  broker: ProvisionBroker | null;
  apply: {
    supported: boolean;
    lastAttemptAt: string | null;
    lastError: string | null;
    lastResult?: any;
  };
  nextAction: string;
}

interface ProvisionContext {
  ble: {
    enabled: boolean;
    running: boolean;
    bridgeState: string;
    targetDeviceId: string;
    knownDevices: ProvisionDevice[];
  };
  mqtt: {
    broker: {
      running: boolean;
      broker?: string;
      port?: number;
    };
    client: {
      connected: boolean;
      connecting: boolean;
      url?: string;
      clientId?: string;
      lastError?: string | null;
    };
    recommendation: {
      protocol: string;
      host: string;
      port: number;
      source: string;
      note: string;
    };
    devices?: Array<{
      id: string;
      name: string;
      type: string;
      protocol: string;
      connected: boolean;
      lastReport: string | null;
    }>;
  };
  mdns: {
    running: boolean;
    ip?: string;
    pid?: number;
  };
  network: {
    ips: NetworkIp[];
    currentWifi: CurrentWifi | null;
  };
  limitations: string[];
}

interface ScanResponse {
  transport: string;
  source: string;
  scanTimeout: number;
  devices: ProvisionDevice[];
}

const router = useRouter()

const context = ref<ProvisionContext | null>(null)
const sessions = ref<ProvisionSession[]>([])
const currentSession = ref<ProvisionSession | null>(null)
const scannedDevices = ref<ProvisionDevice[]>([])
const selectedSessionId = ref('')
const contextLoading = ref(false)
const scanLoading = ref(false)
const sessionBusy = ref(false)
const applyLoading = ref(false)
const mqttCheckLoading = ref(false)
const mqttTargetLoading = ref(false)
const applyProgress = ref('')
const pageError = ref('')
const applyNotice = ref('')
const mqttTargetError = ref('')
const scanSource = ref('')
const scanTimeout = ref<number | null>(null)
let applyProgressTimers: number[] = []
let contextRefreshTimer: number | null = null
let contextRefreshRequest: Promise<void> | null = null
const CONTEXT_REFRESH_INTERVAL_MS = 2_000
const AUTO_MQTT_TARGET = '__auto__'
const selectedMqttTarget = ref(AUTO_MQTT_TARGET)
const selectedBleDeviceKey = ref('')

const wifiForm = reactive({
  ssid: '',
  password: '',
})

const bleAvailable = computed(() => !!context.value?.ble?.enabled)
const knownBleDevice = computed(() => {
  const devices = scannedDevices.value
  const sessionKey = currentSession.value ? bleDeviceKey(currentSession.value.device) : ''
  if (sessionKey) {
    const sessionDevice = devices.find((device) => bleDeviceKey(device) === sessionKey)
    if (sessionDevice) return sessionDevice
  }
  if (selectedBleDeviceKey.value) {
    const selected = devices.find((device) => bleDeviceKey(device) === selectedBleDeviceKey.value)
    if (selected) return selected
  }
  return devices.length === 1 ? devices[0] : null
})
const bleConnected = computed(() => !!knownBleDevice.value?.connected && context.value?.ble?.bridgeState === 'connected')
const targetMqttDeviceId = computed(() => {
  const session = currentSession.value
  if (session) {
    if (session.stage !== 'completed') return ''
    return String(session.apply?.lastResult?.mqttDevice?.id || session.device?.mqttDeviceId || '').trim()
  }
  return String(knownBleDevice.value?.mqttDeviceId || '').trim()
})
const mqttDevice = computed(() => {
  const targetId = targetMqttDeviceId.value.toUpperCase()
  if (!targetId) return null
  const device = context.value?.mqtt?.devices?.find((item) => String(item.id || '').toUpperCase() === targetId)
  return device?.connected ? device : null
})
const mqttConnectActionText = computed(() => targetMqttDeviceId.value ? '重新连接 MQTT' : '连接 MQTT')
const currentTransportLabel = computed(() => mqttDevice.value ? 'MQTT 已连接' : (bleConnected.value ? 'BLE 已连接' : '未连接'))
const canConnectMqtt = computed(() => !!wifiForm.ssid.trim() && wifiForm.password.length > 0 && !applyLoading.value && !mqttTargetLoading.value)
const mqttTargetRequestId = computed(() => selectedMqttTarget.value === AUTO_MQTT_TARGET ? '' : selectedMqttTarget.value)
const compatibleMqttDevices = computed(() => {
  const deviceType = String(currentSession.value?.device?.deviceType || knownBleDevice.value?.deviceType || '').toUpperCase()
  return (context.value?.mqtt?.devices || []).filter((device) => !deviceType || String(device.type || '').toUpperCase() === deviceType)
})
const selectedMqttCandidate = computed(() => {
  const targetId = mqttTargetRequestId.value.toUpperCase()
  if (!targetId) return null
  return compatibleMqttDevices.value.find((device) => String(device.id || '').toUpperCase() === targetId) || null
})
const mqttTargetHint = computed(() => {
  if (!mqttTargetRequestId.value) {
    return '自动模式只使用已验证绑定；首次发现设备时，请在这里明确选择一次。'
  }
  const name = selectedMqttCandidate.value?.name || mqttTargetRequestId.value
  const availability = selectedMqttCandidate.value?.connected ? '当前在线' : '当前离线'
  return `已选择 ${name}（${availability}）；收到这台设备本轮的新上报后才会切换为 MQTT。`
})

const activeStep = computed(() => {
  if (!currentSession.value) return 0
  switch (currentSession.value.stage) {
    case 'awaiting_wifi':
      return 1
    case 'ready_to_apply':
    case 'firmware_update_required':
      return 3
    case 'awaiting_mqtt':
      return 3
    case 'completed':
      return mqttDevice.value ? 4 : 3
    default:
      return 0
  }
})

const sessionStageText = computed(() => {
  const stage = currentSession.value?.stage
  if (stage === 'awaiting_wifi') return '待填写 Wi-Fi'
  if (stage === 'ready_to_apply') return '可开始首配'
  if (stage === 'awaiting_mqtt') return 'Wi-Fi 已写入，等待 MQTT 上线'
  if (stage === 'firmware_update_required') return '需要升级设备固件'
  if (stage === 'completed') return mqttDevice.value ? 'MQTT 已上线' : 'MQTT 已断开'
  return '未开始'
})

const sessionStageTagType = computed<'info' | 'warning' | 'success'>(() => {
  const stage = currentSession.value?.stage
  if (stage === 'ready_to_apply' || (stage === 'completed' && mqttDevice.value)) return 'success'
  if (stage === 'completed') return 'warning'
  if (stage === 'firmware_update_required') return 'warning'
  return 'info'
})

const sessionSummaryText = computed(() => {
  if (!currentSession.value) return ''
  return `当前会话：${currentSession.value.device.deviceId || currentSession.value.device.bleAddress || '未命名设备'}，阶段：${sessionStageText.value}`
})

const wifiHintText = computed(() => {
  const ssid = context.value?.network?.currentWifi?.ssid
  if (ssid) return `已检测到当前电脑连接的 Wi-Fi：${ssid}。大多数情况下只需要补一次密码。`
  return '如果设备要跟当前电脑处于同一局域网，请填写这台电脑当前连接的 Wi-Fi。'
})

const scanMetaText = computed(() => {
  if (!scannedDevices.value.length) return '先点击“扫描待配网设备”开始'
  const source = formatScanSource(scanSource.value || scannedDevices.value[0]?.source)
  const timeout = scanTimeout.value ? `，扫描窗口 ${scanTimeout.value}s` : ''
  return `共 ${scannedDevices.value.length} 台，来源：${source}${timeout}`
})

function formatBridgeState(state?: string) {
  const map: Record<string, string> = {
    idle: '空闲',
    starting: '启动中',
    ready: '就绪',
    scanning: '扫描中',
    connected: '已连接',
    disconnected: '已断开',
    stopped: '已停止',
    disabled: '已禁用',
    error: '异常',
  }
  return map[state || 'idle'] || state || '未知'
}

function formatBrokerStatus(broker?: ProvisionContext['mqtt']['broker']) {
  if (!broker) return '未知'
  if (!broker.running) return '未运行'
  return `${broker.broker || 'mqtt'} · 端口 ${broker.port || 1883}`
}

function formatMqttClientStatus(client?: ProvisionContext['mqtt']['client']) {
  if (!client) return '未知'
  if (client.connected) return `已连接${client.url ? ` · ${client.url}` : ''}`
  if (client.connecting) return '连接中'
  return client.lastError ? `未连接 · ${client.lastError}` : '未连接'
}

function formatMdnsStatus(mdns?: ProvisionContext['mdns']) {
  if (!mdns?.running) return '未发布'
  return mdns.ip ? `已发布 · ${mdns.ip}` : '已发布'
}

function formatScanSource(source?: string) {
  if (source === 'ble-bridge') return '实时 BLE'
  if (source === 'scan-once') return '一次性扫描'
  return source || '未知'
}

function mqttCandidateLabel(device: NonNullable<ProvisionContext['mqtt']['devices']>[number]) {
  const name = device.name || device.id
  return `${name} · ${device.connected ? '在线' : '离线'} · ${device.id}`
}

function normalizeBleAddress(value?: string) {
  const address = String(value || '').trim().toUpperCase()
  const compact = address.replace(/[:-]/g, '')
  return /^(?:[0-9A-F]{2}){3,8}$/.test(compact) ? compact : address
}

function bleDeviceKey(device?: Partial<ProvisionDevice>) {
  const address = normalizeBleAddress(device?.bleAddress)
  if (address) return `ble:${address}`
  const deviceId = String(device?.deviceId || '').trim().toUpperCase()
  const deviceType = String(device?.deviceType || '').trim().toUpperCase()
  return deviceId || deviceType ? `unresolved:${deviceType}:${deviceId}` : ''
}

function buildSessionLabel(session: ProvisionSession) {
  const target = session.device.deviceId || session.device.bleAddress || session.id.slice(0, 8)
  const stage = session.stage === 'completed'
    ? (isSessionMqttOnline(session) ? 'MQTT 在线' : 'MQTT 待恢复')
    : sessionStageTextFor(session.stage)
  return `${target} · ${stage}`
}

function isSessionMqttOnline(session: ProvisionSession) {
  const targetId = String(session.apply?.lastResult?.mqttDevice?.id || session.device?.mqttDeviceId || '').toUpperCase()
  return !!targetId && !!context.value?.mqtt?.devices?.some((device) => (
    String(device.id || '').toUpperCase() === targetId && device.connected
  ))
}

function sessionStageTextFor(stage: string) {
  if (stage === 'awaiting_wifi') return '待 Wi-Fi'
  if (stage === 'ready_to_apply') return '可首配'
  if (stage === 'awaiting_mqtt') return '等待 MQTT'
  if (stage === 'firmware_update_required') return '需升级固件'
  if (stage === 'completed') return '已完成'
  return stage || '未知'
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  const contentType = res.headers.get('content-type') || ''
  const isJson = contentType.includes('application/json')
  const payload = isJson ? await res.json().catch(() => null) : await res.text().catch(() => '')

  if (!res.ok || (payload && typeof payload === 'object' && 'error' in payload && payload.error)) {
    const error = new Error(
      (payload as any)?.error?.message
      || (payload as any)?.message
      || (typeof payload === 'string' && payload)
      || `请求失败 (${res.status})`
    )
    ;(error as any).code = (payload as any)?.error?.code || `HTTP_${res.status}`
    ;(error as any).status = res.status
    throw error
  }

  return payload as T
}

function returnToDeviceAccess() {
  if (props.embedded) {
    emit('returnToAccess')
    return
  }
  router.push('/devices')
}

function useConnectedBle() {
  if (!bleConnected.value) return
  ElMessage.success('BLE 设备已就绪')
  emit('provisioned')
  if (!props.embedded) router.push('/devices')
}

function prefillWifiSsidFromContext(force = false) {
  const currentSsid = context.value?.network?.currentWifi?.ssid || ''
  if (!currentSsid) return
  if (force || !wifiForm.ssid) {
    wifiForm.ssid = currentSsid
  }
}

function fillCurrentWifi() {
  prefillWifiSsidFromContext(true)
}

function syncFormsFromSession(session: ProvisionSession) {
  wifiForm.ssid = session.wifi?.ssid || ''
  wifiForm.password = ''
  if (!session.wifi?.ssid) {
    prefillWifiSsidFromContext()
  }
  selectedMqttTarget.value = session.device.mqttDeviceId || AUTO_MQTT_TARGET
  selectedBleDeviceKey.value = bleDeviceKey(session.device)
  mqttTargetError.value = ''
}

function mergeKnownDevicesIntoScanList() {
  const knownDevices = context.value?.ble?.knownDevices || []
  const knownByKey = new Map<string, ProvisionDevice>()
  for (const item of knownDevices) {
    const key = bleDeviceKey(item) || `source:${item.deviceId}:${item.source}`
    knownByKey.set(key, item)
  }

  const merged = new Map<string, ProvisionDevice>()
  for (const item of scannedDevices.value) {
    const key = bleDeviceKey(item) || `source:${item.deviceId}:${item.source}`
    const live = knownByKey.get(key)
    merged.set(key, live
      ? { ...item, ...live }
      : { ...item, connected: false, mqttConnected: false })
  }
  for (const item of knownDevices) {
    const key = bleDeviceKey(item) || `source:${item.deviceId}:${item.source}`
    if (!merged.has(key)) merged.set(key, item)
  }
  scannedDevices.value = Array.from(merged.values())
  if (!selectedBleDeviceKey.value && scannedDevices.value.length === 1) {
    selectedBleDeviceKey.value = bleDeviceKey(scannedDevices.value[0])
  }
}

async function refreshContext(options: { silent?: boolean } = {}) {
  if (contextRefreshRequest) return contextRefreshRequest
  const silent = options.silent === true
  const request = (async () => {
    if (!silent) {
      contextLoading.value = true
      pageError.value = ''
    }
    try {
      context.value = await requestJson<ProvisionContext>('/api/provision/context')
      prefillWifiSsidFromContext()
      mergeKnownDevicesIntoScanList()
    } catch (error: any) {
      if (!silent) pageError.value = error?.message || '环境信息获取失败'
    } finally {
      if (!silent) contextLoading.value = false
    }
  })()
  contextRefreshRequest = request
  try {
    await request
  } finally {
    if (contextRefreshRequest === request) contextRefreshRequest = null
  }
}

function provisionActionInProgress() {
  return scanLoading.value
    || sessionBusy.value
    || applyLoading.value
    || mqttCheckLoading.value
    || mqttTargetLoading.value
}

function stopContextPolling() {
  if (contextRefreshTimer === null) return
  window.clearInterval(contextRefreshTimer)
  contextRefreshTimer = null
}

function startContextPolling() {
  if (contextRefreshTimer !== null || document.hidden) return
  contextRefreshTimer = window.setInterval(() => {
    if (document.hidden || provisionActionInProgress()) return
    void refreshContext({ silent: true })
  }, CONTEXT_REFRESH_INTERVAL_MS)
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopContextPolling()
    return
  }
  if (!provisionActionInProgress()) void refreshContext({ silent: true })
  startContextPolling()
}

async function loadSessions(sessionId?: string) {
  const data = await requestJson<{ total: number; items: ProvisionSession[] }>('/api/provision/sessions')
  sessions.value = [...data.items].sort((a, b) => {
    const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime()
    const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime()
    return bTime - aTime
  })

  const targetId = sessionId || selectedSessionId.value || sessions.value[0]?.id || ''
  if (!targetId) {
    currentSession.value = null
    selectedSessionId.value = ''
    return
  }
  await loadSession(targetId)
}

async function loadSession(sessionId: string) {
  const session = await requestJson<ProvisionSession>(`/api/provision/sessions/${encodeURIComponent(sessionId)}`)
  currentSession.value = session
  selectedSessionId.value = session.id
  syncFormsFromSession(session)
}

async function scanDevices() {
  if (!bleAvailable.value) return
  scanLoading.value = true
  pageError.value = ''
  applyNotice.value = ''
  try {
    const data = await requestJson<ScanResponse>('/api/provision/devices')
    scannedDevices.value = data.devices || []
    scanSource.value = data.source
    scanTimeout.value = data.scanTimeout
    mergeKnownDevicesIntoScanList()
    ElMessage.success(scannedDevices.value.length ? `已扫描到 ${scannedDevices.value.length} 台设备` : '扫描完成，暂未发现设备')
  } catch (error: any) {
    pageError.value = error?.message || '扫描失败'
  } finally {
    scanLoading.value = false
  }
}

async function startProvision(device: ProvisionDevice) {
  sessionBusy.value = true
  selectedBleDeviceKey.value = bleDeviceKey(device)
  pageError.value = ''
  applyNotice.value = ''
  try {
    const session = await requestJson<ProvisionSession>('/api/provision/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: device.deviceId,
        bleAddress: device.bleAddress,
        bleName: device.bleName,
        deviceType: device.deviceType,
        mqttDeviceId: device.mqttDeviceId || '',
      }),
    })
    await loadSessions(session.id)
    ElMessage.success('请填写 Wi-Fi 密码后连接 MQTT')
    return session
  } catch (error: any) {
    pageError.value = error?.message || '创建首配会话失败'
    return null
  } finally {
    sessionBusy.value = false
  }
}

async function saveMqttTarget() {
  if (!currentSession.value) return
  const editingSessionId = currentSession.value.id
  const confirmedTarget = currentSession.value.device.mqttDeviceId || AUTO_MQTT_TARGET
  mqttTargetLoading.value = true
  mqttTargetError.value = ''
  applyNotice.value = ''
  try {
    const session = await requestJson<ProvisionSession>(
      `/api/provision/sessions/${encodeURIComponent(currentSession.value.id)}/mqtt-target`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mqttDeviceId: mqttTargetRequestId.value }),
      }
    )
    if (currentSession.value?.id === editingSessionId) {
      currentSession.value = session
      selectedMqttTarget.value = session.device.mqttDeviceId || AUTO_MQTT_TARGET
    }
    const index = sessions.value.findIndex((item) => item.id === session.id)
    if (index >= 0) sessions.value[index] = session
  } catch (error: any) {
    if (currentSession.value?.id === editingSessionId) {
      selectedMqttTarget.value = confirmedTarget
    }
    mqttTargetError.value = error?.message || 'MQTT 目标保存失败'
  } finally {
    mqttTargetLoading.value = false
  }
}

async function prepareMqttConnection() {
  const device = knownBleDevice.value
  if (!device) {
    pageError.value = '请先扫描并连接一台 BLE 设备'
    return
  }
  const address = String(device.bleAddress || '').toUpperCase()
  const matchingSession = sessions.value.find((session) => {
    if (address) return String(session.device.bleAddress || '').toUpperCase() === address
    return session.device.deviceId === device.deviceId
  })
  if (matchingSession) {
    await loadSession(matchingSession.id)
    ElMessage.info('请确认 Wi-Fi 密码后连接 MQTT')
    return
  }
  await startProvision(device)
}

async function connectWifiAndWaitForMqtt() {
  if (!currentSession.value) return
  const operationSessionId = currentSession.value.id
  const operationMqttTarget = mqttTargetRequestId.value
  applyLoading.value = true
  startApplyProgress()
  pageError.value = ''
  applyNotice.value = ''
  try {
    const result = await requestJson<any>(
      `/api/provision/sessions/${encodeURIComponent(operationSessionId)}/connect`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ssid: wifiForm.ssid,
          password: wifiForm.password,
          mqttDeviceId: operationMqttTarget,
        }),
      }
    )
    const stillViewingOperation = currentSession.value?.id === operationSessionId
    await loadSessions(stillViewingOperation ? operationSessionId : currentSession.value?.id)
    await refreshContext()
    if (result?.mqtt?.observed && stillViewingOperation) {
      ElMessage.success('MQTT 已连接')
      emit('provisioned')
    }
  } catch (error: any) {
    const stillViewingOperation = currentSession.value?.id === operationSessionId
    await loadSessions(stillViewingOperation ? operationSessionId : currentSession.value?.id)
    if (!stillViewingOperation) return
    if (error?.code === 'PROVISION_MQTT_NOT_OBSERVED') {
      applyNotice.value = error?.message || 'Wi-Fi 已写入，但暂未观察到 MQTT 上线'
      ElMessage.warning(applyNotice.value)
    } else if (error?.code === 'PROVISION_FIRMWARE_BROKER_CONFIG_REQUIRED') {
      applyNotice.value = error?.message || '设备固件需要升级后才能保存 MQTT 地址'
      ElMessage.warning(applyNotice.value)
    } else if (
      error?.code === 'PROVISION_MQTT_IDENTITY_AMBIGUOUS'
      || error?.code === 'PROVISION_MQTT_IDENTITY_CONFIRMATION_REQUIRED'
    ) {
      await refreshContext()
      applyNotice.value = '已发现兼容设备。请在“MQTT 目标设备”中明确选择本机设备，再检查 MQTT 上线；无需重复写入 Wi-Fi。'
      ElMessage.warning(applyNotice.value)
    } else if (error?.code === 'PROVISION_MQTT_DISCOVERY_UNAVAILABLE') {
      applyNotice.value = error?.message || '局域网发现服务未就绪，请保持电脑与设备在同一 Wi-Fi 后重试。'
      ElMessage.warning(applyNotice.value)
    } else if (error?.code === 'PROVISION_IN_PROGRESS') {
      applyNotice.value = error?.message || '当前连接仍在进行，请稍候。'
      ElMessage.info(applyNotice.value)
    } else {
      pageError.value = error?.message || '接入失败'
    }
  } finally {
    wifiForm.password = ''
    applyLoading.value = false
    clearApplyProgress()
  }
}

function clearApplyProgress() {
  for (const timer of applyProgressTimers) window.clearTimeout(timer)
  applyProgressTimers = []
  applyProgress.value = ''
}

function startApplyProgress() {
  clearApplyProgress()
  applyProgress.value = '正在准备本机 MQTT，并确认设备可访问的局域网地址...'
  applyProgressTimers = [
    window.setTimeout(() => {
      applyProgress.value = '正在通过 BLE 写入 Wi-Fi；设备可能会短暂断开并重新接入网络。'
    }, 3_500),
    window.setTimeout(() => {
      applyProgress.value = 'Wi-Fi 已下发，正在等待设备通过 MQTT 回到控制端，最多约 45 秒。'
    }, 12_000),
  ]
}

async function checkMqttOnline() {
  const operationSessionId = currentSession.value?.id || ''
  const operationDeviceKey = bleDeviceKey(knownBleDevice.value || undefined)
  const operationMqttTarget = mqttTargetRequestId.value
  mqttCheckLoading.value = true
  pageError.value = ''
  applyNotice.value = ''
  try {
    const url = operationSessionId
      ? `/api/provision/sessions/${encodeURIComponent(operationSessionId)}/check-mqtt`
      : '/api/provision/check-mqtt'
    const device = knownBleDevice.value
    const result = await requestJson<any>(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(operationSessionId ? {
        mqttDeviceId: operationMqttTarget,
      } : {
        deviceId: device?.deviceId || '',
        deviceType: device?.deviceType || '',
        bleAddress: device?.bleAddress || '',
        mqttDeviceId: device?.mqttDeviceId || '',
      }),
    })
    const stillViewingOperation = operationSessionId
      ? currentSession.value?.id === operationSessionId
      : bleDeviceKey(knownBleDevice.value || undefined) === operationDeviceKey
    if (operationSessionId) {
      await loadSessions(stillViewingOperation ? operationSessionId : currentSession.value?.id)
    }
    if (result?.mqtt?.observed && stillViewingOperation) {
      await refreshContext()
      ElMessage.success(`设备已通过 MQTT 上线${result.device?.id ? `：${result.device.id}` : ''}`)
      emit('provisioned')
      return
    }
    if (!stillViewingOperation) return
    applyNotice.value = 'Wi-Fi 已写入，设备暂未通过 MQTT 回到控制端。请确认设备与电脑处于同一网络后再检查，无需重复写入 Wi-Fi。'
    ElMessage.info('暂未观察到 MQTT 上线')
  } catch (error: any) {
    const stillViewingOperation = operationSessionId
      ? currentSession.value?.id === operationSessionId
      : bleDeviceKey(knownBleDevice.value || undefined) === operationDeviceKey
    if (!stillViewingOperation) return
    if (
      error?.code === 'PROVISION_MQTT_IDENTITY_AMBIGUOUS'
      || error?.code === 'PROVISION_MQTT_IDENTITY_CONFIRMATION_REQUIRED'
    ) {
      await refreshContext()
      applyNotice.value = '请先在“MQTT 目标设备”中明确选择本机设备，再重新检查；无需重复写入 Wi-Fi。'
      ElMessage.warning(applyNotice.value)
    } else {
      pageError.value = error?.message || 'MQTT 上线检查失败'
    }
  } finally {
    mqttCheckLoading.value = false
  }
}

async function removeCurrentSession() {
  if (!currentSession.value) return
  sessionBusy.value = true
  pageError.value = ''
  try {
    await requestJson(`/api/provision/sessions/${encodeURIComponent(currentSession.value.id)}`, {
      method: 'DELETE',
    })
    currentSession.value = null
    selectedSessionId.value = ''
    await loadSessions()
    ElMessage.success('首配会话已删除')
  } catch (error: any) {
    pageError.value = error?.message || '删除会话失败'
  } finally {
    sessionBusy.value = false
  }
}

async function handleSessionChange(sessionId: string) {
  if (!sessionId) {
    currentSession.value = null
    return
  }
  try {
    await loadSession(sessionId)
  } catch (error: any) {
    pageError.value = error?.message || '会话切换失败'
  }
}

onMounted(async () => {
  document.addEventListener('visibilitychange', handleVisibilityChange)
  startContextPolling()
  await refreshContext()
  try {
    await loadSessions()
  } catch (error: any) {
    pageError.value = error?.message || '首配会话读取失败'
  }
})

onUnmounted(() => {
  clearApplyProgress()
  stopContextPolling()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<style scoped>
.provision-page {
  width: 100%;
  max-width: 1180px;
  margin: 20px auto;
  padding: 0 16px 24px;
  box-sizing: border-box;
}

.hero-card,
.summary-card,
.device-card,
.wizard-card,
.inner-card {
  border-radius: 14px;
}

.hero-card {
  margin-bottom: 16px;
}

.provision-page--embedded {
  max-width: none;
  margin: 0;
  padding: 0;
  --el-card-bg-color: rgba(255, 255, 255, .58);
  --el-card-border-color: rgba(255, 255, 255, .86);
  --el-border-color: rgba(143, 174, 184, .2);
  --el-border-color-lighter: rgba(143, 174, 184, .16);
  --el-fill-color-blank: rgba(255, 255, 255, .58);
  --el-fill-color: rgba(231, 243, 244, .54);
  --el-fill-color-light: rgba(237, 247, 248, .58);
  --el-fill-color-lighter: rgba(243, 249, 250, .62);
  --el-fill-color-extra-light: rgba(248, 252, 253, .7);
  --el-text-color-primary: #17313b;
  --el-text-color-regular: #395662;
  --el-text-color-secondary: #607983;
  --el-table-bg-color: rgba(255, 255, 255, .36);
  --el-table-tr-bg-color: rgba(255, 255, 255, .28);
  --el-table-header-bg-color: rgba(208, 233, 232, .48);
  --el-table-row-hover-bg-color: rgba(178, 234, 224, .28);
  --el-table-border-color: rgba(143, 174, 184, .18);
  --el-table-text-color: #385561;
  --el-table-header-text-color: #4f7479;
  --el-table-current-row-bg-color: rgba(178, 234, 224, .32);
}

.embedded-toolbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
  margin-bottom: 16px;
  padding: 18px 20px;
  border: 1px solid rgba(255, 255, 255, .86);
  border-radius: 8px;
  background: rgba(255, 255, 255, .48);
  box-shadow: inset 0 1px rgba(255, 255, 255, .9), 0 12px 26px rgba(56, 85, 95, .08);
}

.embedded-toolbar__eyebrow {
  color: #087c70;
  font-size: 11px;
  font-weight: 700;
}

.embedded-toolbar h3 {
  margin: 4px 0 0;
  color: #182c37;
  font-size: 17px;
}

.embedded-toolbar p {
  max-width: 640px;
  margin: 6px 0 0;
  color: #667983;
  font-size: 13px;
  line-height: 1.55;
}

.embedded-status {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 10px;
}

.provision-page--embedded .hero-actions {
  margin-top: 0;
}

.provision-page--embedded :deep(.el-card) {
  background: var(--el-card-bg-color);
  border-color: var(--el-card-border-color);
  backdrop-filter: blur(20px) saturate(1.25);
  -webkit-backdrop-filter: blur(20px) saturate(1.25);
  box-shadow: inset 0 1px rgba(255, 255, 255, .86), 0 12px 28px rgba(56, 85, 95, .08);
}

.provision-page--embedded :deep(.el-descriptions__label.el-descriptions__cell.is-bordered-label) {
  background: rgba(210, 234, 233, .44) !important;
  color: #4f7479 !important;
}

.provision-page--embedded :deep(.el-descriptions__content.el-descriptions__cell.is-bordered-content) {
  background: rgba(255, 255, 255, .3) !important;
  color: #385561 !important;
}

.provision-page--embedded :deep(.el-table th.el-table__cell) {
  background: rgba(210, 234, 233, .44) !important;
  color: #4f7479 !important;
}

.provision-page--embedded :deep(.el-table td.el-table__cell) {
  background: rgba(255, 255, 255, .28) !important;
  color: #385561 !important;
}

.provision-page--embedded :deep(.el-input__wrapper),
.provision-page--embedded :deep(.el-select__wrapper),
.provision-page--embedded :deep(.el-input-number) {
  background: rgba(255, 255, 255, .62) !important;
  box-shadow: 0 0 0 1px rgba(143, 174, 184, .22) inset !important;
}

.embedded-toolbar__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.hero-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.hero-header h2 {
  margin: 0 0 8px;
  font-size: 24px;
  color: #303133;
}

.hero-desc {
  margin: 0;
  max-width: 720px;
  line-height: 1.7;
  color: #606266;
}

.hero-tags,
.hero-actions,
.session-actions,
.inline-actions,
.ip-list {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.hero-actions {
  margin-top: 18px;
}

.page-alert {
  margin-bottom: 16px;
}

.summary-card,
.device-card {
  margin-bottom: 16px;
}

.section-title-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.inline-note,
.muted,
.form-help {
  color: #909399;
}

.inline-note {
  margin-left: 8px;
}

.limitations {
  margin-top: 16px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f8fafc;
}

.limitations-title {
  margin-bottom: 8px;
  font-weight: 600;
  color: #303133;
}

.limitations ul {
  margin: 0;
  padding-left: 18px;
  color: #606266;
  line-height: 1.7;
}

.wizard-steps {
  margin-bottom: 20px;
}

.session-prompt { padding: 10px 0 2px; color: #71858d; font-size: 13px; text-align: center; }

.session-select {
  min-width: 220px;
}

.mqtt-target-select {
  width: 100%;
}

.mqtt-option__name,
.mqtt-option__meta {
  display: inline-block;
  max-width: 52%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}

.mqtt-option__meta {
  float: right;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  text-align: right;
}

.mqtt-target-help {
  width: 100%;
  margin: 6px 0 0;
  line-height: 1.5;
}

.form-section {
  padding: 14px 0 18px;
  border-bottom: 1px solid #ebeef5;
}

.form-section-last {
  border-bottom: none;
  padding-bottom: 0;
}

.wizard-form-card {
  padding-top: 18px;
  border-top: 1px solid #e5eef0;
}

.wizard-form-card__head {
  margin-bottom: 4px;
}

.form-section-title {
  margin-bottom: 14px;
  font-weight: 600;
  color: #303133;
}

@media (max-width: 768px) {
  .provision-page {
    padding: 0 12px 20px;
  }

  .hero-header h2 {
    font-size: 22px;
  }

  .embedded-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }

  .embedded-toolbar__actions {
    align-items: flex-start;
    flex-direction: column;
  }

}

.provision-page--embedded[data-effective-theme='dark'] {
    --el-card-bg-color: rgba(3, 31, 40, .4);
    --el-card-border-color: rgba(202, 255, 246, .24);
    --el-border-color-lighter: rgba(202, 255, 246, .14);
    --el-fill-color-blank: rgba(3, 31, 40, .4);
    --el-fill-color: rgba(19, 75, 78, .32);
    --el-fill-color-light: rgba(34, 91, 93, .3);
    --el-fill-color-lighter: rgba(37, 89, 92, .24);
    --el-fill-color-extra-light: rgba(37, 89, 92, .18);
    --el-text-color-primary: #effaf8;
    --el-text-color-regular: #d1e9e4;
    --el-text-color-secondary: #a7c2bd;
    --el-border-color: rgba(202, 255, 246, .18);
    --el-table-bg-color: rgba(3, 31, 40, .2);
    --el-table-tr-bg-color: rgba(3, 31, 40, .18);
    --el-table-header-bg-color: rgba(102, 177, 166, .13);
    --el-table-row-hover-bg-color: rgba(107, 235, 211, .09);
    --el-table-border-color: rgba(202, 255, 246, .14);
    --el-table-text-color: #d1e9e4;
    --el-table-header-text-color: #a7d8ce;
    --el-table-current-row-bg-color: rgba(107, 235, 211, .12);
    --el-empty-fill-color-0: rgba(135, 231, 214, .1);
    --el-empty-fill-color-1: rgba(135, 231, 214, .14);
    --el-empty-fill-color-2: rgba(135, 231, 214, .18);
    --el-empty-fill-color-3: rgba(135, 231, 214, .22);
    --el-empty-fill-color-4: rgba(135, 231, 214, .26);
    --el-empty-fill-color-5: rgba(135, 231, 214, .3);
    --el-empty-fill-color-6: rgba(135, 231, 214, .34);
    --el-empty-fill-color-7: rgba(135, 231, 214, .38);
    --el-empty-fill-color-8: rgba(135, 231, 214, .42);
    --el-empty-fill-color-9: rgba(135, 231, 214, .46);
    color: #effaf8;
}

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-card) {
    backdrop-filter: blur(22px) saturate(1.4);
    -webkit-backdrop-filter: blur(22px) saturate(1.4);
    box-shadow: inset 0 1px rgba(236, 255, 251, .18), 0 12px 30px rgba(0, 0, 0, .18);
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-descriptions__body),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-descriptions__table),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-descriptions__cell) {
    border-color: rgba(202, 255, 246, .14) !important;
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-descriptions__label.el-descriptions__cell.is-bordered-label) {
    background: rgba(101, 179, 169, .13) !important;
    color: #a7d8ce !important;
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-descriptions__content.el-descriptions__cell.is-bordered-content) {
    background: rgba(3, 31, 40, .18) !important;
    color: #dff5f0 !important;
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-table),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-table__inner-wrapper),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-table tr),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-table th.el-table__cell),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-table td.el-table__cell) {
    background: transparent !important;
    color: inherit;
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-table__inner-wrapper::before) {
    background-color: rgba(202, 255, 246, .14);
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-table th.el-table__cell) {
    background: rgba(101, 179, 169, .13) !important;
    color: #a7d8ce !important;
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-table td.el-table__cell) {
    background: rgba(3, 31, 40, .18) !important;
    color: #dff5f0 !important;
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-input__wrapper),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-select__wrapper),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-input-number) {
    background: rgba(2, 24, 32, .5) !important;
    box-shadow: 0 0 0 1px rgba(202, 255, 246, .2) inset !important;
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-input__inner),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-select__selected-item),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-input-number__decrease),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-input-number__increase) {
    color: #effaf8 !important;
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-step__title),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-step__description) {
    color: #bdded8 !important;
  }

.provision-page--embedded[data-effective-theme='dark'] :deep(.el-step__line) {
    background-color: rgba(202, 255, 246, .26);
  }

.provision-page--embedded[data-effective-theme='dark'] .embedded-toolbar {
    border-color: rgba(202, 255, 246, .3);
    background: rgba(3, 31, 40, .3);
    box-shadow: inset 0 1px rgba(236, 255, 251, .26);
  }

.provision-page--embedded[data-effective-theme='dark'] .embedded-toolbar__eyebrow { color: #7cf0d6; }
.provision-page--embedded[data-effective-theme='dark'] .embedded-toolbar h3 { color: #effaf8; }
.provision-page--embedded[data-effective-theme='dark'] .embedded-toolbar p,
.provision-page--embedded[data-effective-theme='dark'] .inline-note,
.provision-page--embedded[data-effective-theme='dark'] .muted,
.provision-page--embedded[data-effective-theme='dark'] .form-help { color: #a7c2bd; }
.provision-page--embedded[data-effective-theme='dark'] .limitations { background: rgba(255, 255, 255, .04); }
.provision-page--embedded[data-effective-theme='dark'] .limitations-title,
.provision-page--embedded[data-effective-theme='dark'] .form-section-title { color: #effaf8; }
.provision-page--embedded[data-effective-theme='dark'] .limitations ul { color: #a7c2bd; }
.provision-page--embedded[data-effective-theme='dark'] .form-section { border-color: rgba(202, 255, 246, .14); }
.provision-page--embedded[data-effective-theme='dark'] .wizard-form-card { border-color: rgba(202, 255, 246, .16); }
.provision-page--embedded[data-effective-theme='dark'] .session-prompt { color: #a7c2bd; }
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-form-item__label),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-empty__description p),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-collapse-item__header),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-collapse-item__content) { color: #bdded8 !important; }
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-step__head.is-wait .el-step__icon),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-step__head.is-process .el-step__icon) {
    border-color: rgba(202, 255, 246, .48);
    background: rgba(3, 31, 40, .72);
    color: #dff5f0;
  }
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-step__head.is-wait .el-step__line-inner),
.provision-page--embedded[data-effective-theme='dark'] :deep(.el-step__head.is-process .el-step__line-inner) { border-color: #70ead4; }
</style>
