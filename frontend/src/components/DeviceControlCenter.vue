<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import {
  Activity,
  Bot,
  Check,
  Gauge,
  History,
  LockKeyhole,
  Pause,
  RadioTower,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Usb,
  WifiOff,
  X,
} from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const props = defineProps({
  mode: {
    type: String,
    default: 'settings',
    validator: (value) => ['settings', 'diagnostics'].includes(value),
  },
});
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const deviceSelect = ref(null);
const safetySection = ref(null);
const consentDialog = ref(null);
const armedTest = ref('');
const reportDelay = ref(1000);
const samplingPolicies = Object.freeze([
  {
    key: 'active-low-latency',
    label: '活跃低延迟',
    description: '编排、调试或观察设备时优先最快反馈',
    delayMs: 250,
    outcome: '最快回读',
  },
  {
    key: 'daily-balanced',
    label: '日常均衡',
    description: '普通对话、设置同步与低资源占用之间取平衡',
    delayMs: 1000,
    outcome: '顺滑跟随',
  },
  {
    key: 'idle-power-save',
    label: '闲置省电',
    description: '暂时不用设备时降低后台采样压力',
    delayMs: 2000,
    outcome: '省电待命',
  },
]);
const form = reactive({
  enabled: false,
  consent: false,
  strengthEnabled: false,
  shockEnabled: false,
  ycyEnabled: false,
  dglabEnabled: false,
  strengthMax: 50,
  voltageMax: 20,
  maxDurationMs: 5000,
  cooldownMs: 3000,
});
let armTimer = null;

const devices = computed(() => Array.isArray(state.devices) ? state.devices : []);
const onlineDevices = runtime.onlineDevices;
const device = runtime.selectedDevice;
const deviceOnline = computed(() => runtime.helpers.deviceOnline(device.value));
const deviceLabel = computed(() => device.value ? runtime.helpers.deviceName(device.value) : '未选择设备');
const data = computed(() => ({
  ...(device.value?.properties || {}),
  ...(device.value?.data || {}),
  ...(device.value?.state || {}),
  ...(device.value?.nativeState || {}),
}));
const output = computed(() => runtime.helpers.deviceOutput(device.value));
const outputActive = computed(() => output.value.strength > 0 || output.value.shock === true);
const capabilities = computed(() => {
  const source = device.value?.capabilities || device.value?.bridgeCapabilities;
  return Array.isArray(source) ? source.map(String).slice(0, 8) : [];
});
const auditEntries = computed(() => Array.isArray(state.auditEntries) ? state.auditEntries : []);
const permissionStrength = computed(() => runtime.outputPermission('strength'));
const permissionShock = computed(() => runtime.outputPermission('shock'));
const requiredVersion = computed(() => state.settings?.safetyConsentRequiredVersion || state.status?.safetyConsentRequiredVersion || '');
const consentStatus = computed(() => {
  if (state.settings?.safetyConsentAccepted === true) return `已确认 ${requiredVersion.value || '当前版本'}`;
  if (form.consent) return '待保存确认';
  return '未确认';
});

watch(() => state.settings, (settings) => {
  if (!settings) return;
  Object.assign(form, {
    enabled: settings.enabled === true,
    consent: settings.safetyConsentAccepted === true,
    strengthEnabled: settings.strengthEnabled === true,
    shockEnabled: settings.shockEnabled === true,
    ycyEnabled: settings.ycyEnabled === true,
    dglabEnabled: settings.dglabEnabled === true,
    strengthMax: Number(settings.strengthMax ?? 50),
    voltageMax: Number(settings.voltageMax ?? 20),
    maxDurationMs: Number(settings.maxDurationMs ?? 5000),
    cooldownMs: Number(settings.cooldownMs ?? 3000),
  });
  reportDelay.value = Number(settings.reportDelayMs ?? 1000);
}, { immediate: true });

function finite(keys) {
  for (const key of keys) {
    const value = Number(data.value[key]);
    if (Number.isFinite(value)) return value;
  }
  return null;
}

const sensorMetrics = computed(() => [
  { key: 'pressure', label: '气压', value: finite(['pressure', 'sphincterPressure', 'pressure0']), max: 100 },
  { key: 'tiptoe', label: '踮脚', value: finite(['tiptoePressure', 'pressure1']), max: 100 },
].filter((item) => item.value !== null));
const outputMetrics = computed(() => [
  { key: 'strength', label: '震动', value: output.value.strength, max: Math.max(1, Number(state.settings?.strengthMax || 255)) },
  { key: 'shock', label: '电压', value: output.value.shock ? output.value.voltage : 0, max: Math.max(1, Number(state.settings?.voltageMax || 100)), unit: 'V' },
]);
const activeSamplingPolicy = computed(() => samplingPolicies.find((policy) => policy.delayMs === reportDelay.value) || {
  key: 'custom',
  label: '自定义采样',
  description: '保留主客户端或旧设置给出的采样间隔',
  delayMs: reportDelay.value,
  outcome: '手动覆盖',
});

const capabilityLabels = Object.freeze({
  strength: '震动',
  shock: '电压',
  pressure: '气压',
  reporting: '实时数据',
  'ycy.speed': 'YCY 速度',
  'ycy.mode': 'YCY 模式',
  'dglab.intensity': 'DG-Lab 强度',
  'dglab.pulse': 'DG-Lab 波形',
});

function capabilityLabel(capability) {
  return capabilityLabels[capability] || '扩展能力';
}

function percentage(metric) {
  return Math.min(100, Math.max(0, Math.round((Number(metric.value || 0) / Math.max(1, metric.max)) * 100)));
}

function selectDevice(event) {
  runtime.persistSelectedDevice(event.target.value);
}

async function applyReportDelay(value) {
  const previous = reportDelay.value;
  reportDelay.value = value;
  if (!await runtime.setReportDelay(value)) reportDelay.value = previous;
}

async function applySamplingPolicy(policy) {
  await applyReportDelay(policy.delayMs);
}

function openConsentDialog() {
  consentDialog.value?.showModal();
}

function handleConsentDialogClose() {
  form.consent = consentDialog.value?.returnValue === 'confirm'
    ? true
    : state.settings?.safetyConsentAccepted === true;
}

async function revokeConsent() {
  const previous = form.consent;
  form.consent = false;
  const next = await runtime.saveSettings({ safetyConsentVersion: '' });
  if (!next) form.consent = previous;
}

async function saveSafety() {
  if (form.enabled && !form.consent) {
    runtime.notify('开启设备控制前需要完成安全确认', 'danger');
    openConsentDialog();
    return;
  }
  await runtime.saveSettings({
    enabled: form.enabled,
    safetyConsentVersion: form.consent ? requiredVersion.value : '',
    strengthEnabled: form.strengthEnabled,
    shockEnabled: form.shockEnabled,
    ycyEnabled: form.ycyEnabled,
    dglabEnabled: form.dglabEnabled,
    strengthMax: Number(form.strengthMax),
    voltageMax: Number(form.voltageMax),
    maxDurationMs: Number(form.maxDurationMs),
    cooldownMs: Number(form.cooldownMs),
  });
}

async function runTest(capability) {
  if (armedTest.value !== capability) {
    armedTest.value = capability;
    globalThis.clearTimeout(armTimer);
    armTimer = globalThis.setTimeout(() => { armedTest.value = ''; }, 4000);
    return;
  }
  armedTest.value = '';
  globalThis.clearTimeout(armTimer);
  const maximum = capability === 'shock' ? Number(state.settings?.voltageMax || 0) : Number(state.settings?.strengthMax || 0);
  await runtime.startManualOutput({
    capability,
    value: Math.max(1, Math.min(capability === 'shock' ? 5 : 10, maximum)),
    durationMs: 500,
  });
}

function repairText(permission) {
  const reason = permission?.reasons?.[0] || '';
  if (reason === '主客户端未连接' || reason === '设备状态尚未确认') return '同步设备状态';
  if (reason === '未选择设备' || reason === '设备离线' || reason === '设备不支持当前通道') return '检查目标设备';
  return '检查安全权限';
}

async function repairPermission(permission) {
  const reason = permission?.reasons?.[0] || '';
  if (reason === '主客户端未连接' || reason === '设备状态尚未确认') {
    await runtime.refresh();
    return;
  }
  if (reason === '未选择设备' || reason === '设备离线' || reason === '设备不支持当前通道') {
    deviceSelect.value?.focus();
    return;
  }
  safetySection.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  safetySection.value?.focus?.({ preventScroll: true });
}

function entryTitle(entry) {
  return String(entry?.kind || entry?.action || entry?.event || '设备记录');
}

onMounted(() => {
  if (props.mode === 'diagnostics') runtime.loadAudit(40);
});
onBeforeUnmount(() => globalThis.clearTimeout(armTimer));
</script>

<template>
  <div class="control-center" :data-mode="props.mode" :data-testid="props.mode === 'settings' ? 'device-control-settings' : 'device-diagnostics'">
    <section class="control-center__device" aria-labelledby="controlCenterDeviceTitle">
      <div class="control-center__device-copy">
        <span class="control-center__device-icon" :data-tone="deviceOnline ? 'ok' : 'idle'"><Usb v-if="device" :size="20" /><WifiOff v-else :size="20" /></span>
        <div><small>当前控制目标</small><strong id="controlCenterDeviceTitle">{{ deviceLabel }}</strong><em>{{ deviceOnline ? '已授权并在线' : device ? '授权记录当前离线' : '等待主客户端授权设备' }}</em></div>
      </div>

      <label v-if="props.mode === 'settings'" class="control-center__picker">
        <span>选择设备</span>
        <select ref="deviceSelect" :value="state.selectedDeviceId" :disabled="!devices.length" @change="selectDevice">
          <option value="">{{ devices.length ? '自动选择' : '暂无已授权设备' }}</option>
          <option v-for="row in devices" :key="runtime.helpers.deviceId(row)" :value="runtime.helpers.deviceId(row)">{{ runtime.helpers.deviceName(row) }} · {{ runtime.helpers.deviceOnline(row) ? '在线' : '离线' }}</option>
        </select>
      </label>
      <div v-else class="control-center__diagnostic-target"><span>诊断目标</span><strong>{{ deviceLabel }}</strong><em>控制目标只在“设备与控制”中修改</em></div>

      <div class="control-center__status" aria-label="控制目标状态">
        <span :data-tone="deviceOnline ? 'ok' : 'danger'"><i></i>{{ deviceOnline ? '设备在线' : '设备离线' }}</span>
        <span :data-tone="runtime.watchdog.value.tone"><ShieldCheck :size="15" />{{ runtime.watchdog.value.label }}</span>
        <span :data-tone="runtime.aiReady.value ? 'ok' : 'warn'"><Bot :size="15" />{{ runtime.aiReady.value ? '模型就绪' : '模型待配置' }}</span>
      </div>
    </section>

    <section v-if="!state.status?.gatewayReachable" class="control-center__handoff" role="status">
      <LockKeyhole :size="20" />
      <div><strong>设备连接由主客户端管理</strong><span>请在主客户端完成发现、配对、连接与固件管理；小念只读取授权结果并执行安全调度。</span></div>
      <button type="button" class="native-button" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="15" :class="{ spinning: state.refreshBusy }" />{{ state.refreshBusy ? '同步中' : '同步授权状态' }}</button>
    </section>

    <section v-if="props.mode === 'diagnostics'" class="control-center__live" aria-label="实时输入与输出">
      <article>
        <header><Activity :size="18" /><span><strong>感应输入</strong><small>{{ state.eventsConnected ? '实时更新' : '等待连接' }}</small></span></header>
        <div v-if="sensorMetrics.length" class="control-center__meters"><label v-for="metric in sensorMetrics" :key="metric.key"><span>{{ metric.label }}</span><i><b :style="{ transform: `scaleX(${percentage(metric) / 100})` }"></b></i><strong>{{ runtime.helpers.formatMetricValue(metric.value) }}</strong></label></div>
        <p v-else>设备上线后在这里显示实时传感读数。</p>
      </article>
      <article>
        <header><Gauge :size="18" /><span><strong>设备输出</strong><small>{{ outputActive ? '输出进行中' : '当前归零' }}</small></span></header>
        <div class="control-center__meters"><label v-for="metric in outputMetrics" :key="metric.key"><span>{{ metric.label }}</span><i><b :style="{ transform: `scaleX(${percentage(metric) / 100})` }"></b></i><strong>{{ metric.value }}{{ metric.unit || '' }}</strong></label></div>
      </article>
    </section>

    <section v-if="props.mode === 'diagnostics' && capabilities.length" class="control-center__capabilities" aria-label="当前设备可用能力">
      <span>可用能力</span><div><em v-for="capability in capabilities" :key="capability">{{ capabilityLabel(capability) }}</em></div>
    </section>

    <div v-if="props.mode === 'settings'" class="control-center__workbench">
      <form ref="safetySection" class="control-center__safety" tabindex="-1" aria-labelledby="controlCenterSafetyTitle" @submit.prevent="saveSafety">
        <header class="control-center__section-head">
          <div><span>设备权限</span><h2 id="controlCenterSafetyTitle">安全与输出边界</h2><p>所有对话、玩法、波形和兼容入口共用这一份权限。</p></div>
          <button type="submit" class="native-button native-button--primary" :disabled="state.settingsBusy || !state.settings"><Check :size="15" />{{ state.settingsBusy ? '保存中' : '保存安全设置' }}</button>
        </header>

        <label class="control-center__master-switch"><span><strong>设备控制总开关</strong><small>{{ form.enabled ? '允许已授权设备进入安全调度' : '所有非零输出保持关闭' }}</small></span><input v-model="form.enabled" role="switch" type="checkbox" /></label>

        <div class="control-center__consent" :data-ready="form.consent ? 'true' : 'false'">
          <ShieldAlert :size="18" />
          <span><strong>安全确认</strong><small>{{ consentStatus }}</small></span>
          <button type="button" @click="openConsentDialog">{{ form.consent ? '重新查看条款' : '查看并确认' }}</button>
          <button v-if="state.settings?.safetyConsentAccepted" type="button" class="danger" :disabled="state.settingsBusy" @click="revokeConsent"><X :size="13" />撤销</button>
        </div>

        <fieldset class="control-center__channels" :disabled="!form.enabled">
          <legend>设备通道权限</legend>
          <label><span><strong>震动通道</strong><small>手动、玩法与 AI 输出</small></span><input v-model="form.strengthEnabled" role="switch" type="checkbox" /></label>
          <label><span><strong>电击通道</strong><small>手动、玩法与 AI 输出</small></span><input v-model="form.shockEnabled" role="switch" type="checkbox" /></label>
          <label><span><strong>YCY/Yokonex</strong><small>录制、跟随与虚拟输出</small></span><input v-model="form.ycyEnabled" role="switch" type="checkbox" /></label>
          <label><span><strong>DG-Lab/郊狼</strong><small>Pulse 与强度映射</small></span><input v-model="form.dglabEnabled" role="switch" type="checkbox" /></label>
        </fieldset>

        <fieldset class="control-center__limits">
          <legend>输出边界</legend>
          <label><span>震动上限</span><strong>{{ form.strengthMax }} / 255</strong><input v-model.number="form.strengthMax" type="range" min="0" max="255" /></label>
          <label><span>电压上限</span><strong>{{ form.voltageMax }} / 100 V</strong><input v-model.number="form.voltageMax" type="range" min="0" max="100" /></label>
          <label><span>最长输出</span><span><input v-model.number="form.maxDurationMs" type="number" min="100" max="30000" step="100" /><b>ms</b></span></label>
          <label><span>冷却时间</span><span><input v-model.number="form.cooldownMs" type="number" min="0" max="60000" step="100" /><b>ms</b></span></label>
        </fieldset>
      </form>

      <aside class="control-center__operations">
        <section aria-labelledby="controlCenterTestTitle">
          <header class="control-center__section-head"><div><span>设备验证</span><h2 id="controlCenterTestTitle">短时通道测试</h2><p>首次点击预备，四秒内再次点击输出 0.5 秒。</p></div><button type="button" class="control-center__stop" :disabled="state.stopBusy" aria-label="全部停止" @click="runtime.emergencyStop"><Pause :size="17" /></button></header>
          <div class="control-center__tests">
            <article><div><strong>震动</strong><span>{{ permissionStrength.allowed ? '安全检查通过' : permissionStrength.reasons[0] }}</span></div><button v-if="!permissionStrength.allowed" type="button" @click="repairPermission(permissionStrength)">{{ repairText(permissionStrength) }}</button><button v-else type="button" :disabled="state.outputBusy" @click="runTest('strength')">{{ armedTest === 'strength' ? '再次点击确认' : '低强度测试' }}</button></article>
            <article><div><strong>电压</strong><span>{{ permissionShock.allowed ? '安全检查通过' : permissionShock.reasons[0] }}</span></div><button v-if="!permissionShock.allowed" type="button" @click="repairPermission(permissionShock)">{{ repairText(permissionShock) }}</button><button v-else type="button" :disabled="state.outputBusy" @click="runTest('shock')">{{ armedTest === 'shock' ? '再次点击确认' : '低电压测试' }}</button></article>
          </div>
        </section>
      </aside>
    </div>

    <section v-if="props.mode === 'diagnostics'" class="control-center__operations control-center__operations--diagnostics" aria-label="采样诊断">
      <section aria-labelledby="controlCenterSamplingTitle">
        <header class="control-center__section-head"><div><span>实时状态</span><h2 id="controlCenterSamplingTitle">采样与同步</h2><p>{{ runtime.connection.value.label }}</p></div><RadioTower :size="19" /></header>
        <div class="control-center__facts"><span><em>在线设备</em><strong>{{ onlineDevices.length }} 台</strong></span><span><em>更新状态</em><strong>{{ state.lastSyncAt ? '刚刚' : '等待' }}</strong></span><span><em>采样策略</em><strong>{{ activeSamplingPolicy.label }}</strong><small>{{ reportDelay }} ms · {{ activeSamplingPolicy.outcome }}</small></span></div>
        <div class="control-center__sampling-policy" aria-label="诊断采样策略">
          <button v-for="policy in samplingPolicies" :key="policy.key" type="button" :data-active="activeSamplingPolicy.key === policy.key" :aria-pressed="activeSamplingPolicy.key === policy.key" :disabled="!device" @click="applySamplingPolicy(policy)">
            <span><strong>{{ policy.label }}</strong><small>{{ policy.description }}</small></span>
            <em>{{ policy.delayMs }} ms</em>
          </button>
        </div>
        <p class="control-center__sampling-note">普通工作区由系统按活跃/闲置自动解释采样需求；这里保留为高级诊断覆盖，用意图选择策略，实际毫秒值只作为工程翻译。</p>
      </section>
    </section>

    <details v-if="props.mode === 'diagnostics'" class="control-center__history" @toggle="$event.currentTarget.open && runtime.loadAudit(40)">
      <summary><History :size="17" /><span><strong>最近控制记录</strong><small>{{ state.auditError || `${auditEntries.length} 条本地安全记录` }}</small></span><RefreshCw :size="15" /></summary>
      <ol v-if="auditEntries.length"><li v-for="(entry, index) in auditEntries.slice(0, 12)" :key="entry.id || `${entry.at}-${index}`"><span><strong>{{ entryTitle(entry) }}</strong><time>{{ entry.at || entry.timestamp || '刚刚' }}</time></span><p>{{ [entry.capability, entry.source, entry.reason].filter(Boolean).join(' · ') || '本地事件' }}</p></li></ol>
      <p v-else class="control-center__history-empty">还没有设备控制记录。</p>
    </details>

    <dialog v-if="props.mode === 'settings'" ref="consentDialog" class="xn-dialog" aria-labelledby="controlCenterConsentTitle" @close="handleConsentDialogClose">
      <form method="dialog">
        <div class="xn-dialog__icon"><ShieldAlert :size="22" /></div>
        <h2 id="controlCenterConsentTitle">确认设备安全</h2>
        <p>版本 {{ requiredVersion || '当前版本' }}。确认前请检查设备佩戴状态、当前输出上限、急停触达和主客户端连接。确认不会绕过每次输出的 watchdog、时长、通道和自动停止校验。</p>
        <div class="xn-dialog__actions"><button value="cancel">取消</button><button class="primary" value="confirm">确认</button></div>
      </form>
    </dialog>
  </div>
</template>
