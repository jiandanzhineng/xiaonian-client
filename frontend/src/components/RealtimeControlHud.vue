<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { Activity, Gauge, Pause, RefreshCw, ShieldCheck } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['navigate']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const activeTab = ref('connection');
const armedTest = ref('');
const reportDelay = ref(1000);
const safety = reactive({ strengthMax: 50, voltageMax: 20, maxDurationMs: 5000, cooldownMs: 3000 });
let armTimer = null;

const tabs = Object.freeze([
  { key: 'connection', label: '连接' },
  { key: 'safety', label: '安全' },
  { key: 'test', label: '测试' },
  { key: 'records', label: '记录' },
]);
const device = runtime.selectedDevice;
const data = computed(() => ({
  ...(device.value?.properties || {}),
  ...(device.value?.data || {}),
  ...(device.value?.state || {}),
  ...(device.value?.nativeState || {}),
}));
const output = computed(() => runtime.helpers.deviceOutput(device.value));
const deviceLabel = computed(() => device.value ? runtime.helpers.deviceName(device.value) : '未选择设备');
const permissionStrength = computed(() => runtime.outputPermission('strength'));
const permissionShock = computed(() => runtime.outputPermission('shock'));
const auditEntries = computed(() => Array.isArray(state.auditEntries) ? state.auditEntries : []);
const repairTargets = Object.freeze({
  '小念服务未连接': 'settings',
  '主客户端未连接': 'devices',
  '设备状态尚未确认': 'devices',
  '设备控制未开启': 'settings',
  '安全确认未完成': 'settings',
  '安全保护不可用': 'settings',
  '未选择设备': 'devices',
  '设备离线': 'devices',
  '设备不支持当前通道': 'devices',
  '震动通道已关闭': 'settings',
  '电击通道已关闭': 'settings',
  '输出上限尚未确认': 'settings',
  '输出时长上限尚未确认': 'settings',
});

watch(() => state.settings, (settings) => {
  if (!settings) return;
  safety.strengthMax = Number(settings.strengthMax ?? 50);
  safety.voltageMax = Number(settings.voltageMax ?? 20);
  safety.maxDurationMs = Number(settings.maxDurationMs ?? 5000);
  safety.cooldownMs = Number(settings.cooldownMs ?? 3000);
  reportDelay.value = Number(settings.reportDelayMs ?? 1000);
}, { immediate: true });

watch(activeTab, (tab) => { if (tab === 'records') void runtime.loadAudit(); });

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

function percentage(metric) {
  return Math.min(100, Math.max(0, Math.round((Number(metric.value || 0) / Math.max(1, metric.max)) * 100)));
}

function selectDevice(event) {
  runtime.persistSelectedDevice(event.target.value);
}

async function applyReportDelay(value) {
  reportDelay.value = value;
  await runtime.setReportDelay(value);
}

async function saveSafety() {
  await runtime.saveSettings({
    strengthMax: Number(safety.strengthMax),
    voltageMax: Number(safety.voltageMax),
    maxDurationMs: Number(safety.maxDurationMs),
    cooldownMs: Number(safety.cooldownMs),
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
  await runtime.startManualOutput({ capability, value: Math.max(1, Math.min(capability === 'shock' ? 5 : 10, maximum)), durationMs: 500 });
}

function entryTitle(entry) {
  return String(entry?.kind || entry?.action || entry?.event || '设备记录');
}

function repairTarget(permission) {
  return repairTargets[permission?.reasons?.[0]] || 'settings';
}

function repairText(permission) {
  return repairTarget(permission) === 'devices' ? '查看设备状态' : '打开设置修复';
}

onMounted(() => runtime.loadAudit(40));
</script>

<template>
  <div class="native-control" data-testid="realtime-control-workspace">
    <header class="native-control__bar">
      <label><span>当前设备</span><select :value="state.selectedDeviceId" @change="selectDevice"><option value="">自动选择</option><option v-for="row in state.devices" :key="row.id" :value="row.id">{{ runtime.helpers.deviceName(row) }} · {{ row.online || row.connected ? '在线' : '离线' }}</option></select></label>
      <div class="native-control__status"><span :data-tone="runtime.helpers.deviceOnline(device) ? 'ok' : 'danger'"><i></i>{{ runtime.helpers.deviceOnline(device) ? '设备在线' : '设备离线' }}</span><span :data-tone="runtime.watchdog.value.tone"><ShieldCheck :size="15" />{{ runtime.watchdog.value.label }}</span></div>
      <button type="button" class="native-button" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="16" :class="{ spinning: state.refreshBusy }" />刷新</button>
    </header>

    <div class="native-control__live">
      <section>
        <header><div><Activity :size="19" /><span><strong>感应输入</strong><small>{{ state.eventsConnected ? '实时更新' : '等待连接' }}</small></span></div></header>
        <div v-if="sensorMetrics.length" class="native-control__meters"><label v-for="metric in sensorMetrics" :key="metric.key"><span>{{ metric.label }}</span><i><b :style="{ transform: `scaleX(${percentage(metric) / 100})` }"></b></i><strong>{{ metric.value }}</strong></label></div>
        <p v-else class="native-control__empty">尚未收到感应数据</p>
      </section>
      <section>
        <header><div><Gauge :size="19" /><span><strong>设备输出</strong><small>{{ output.strength || output.shock ? '输出进行中' : '当前归零' }}</small></span></div></header>
        <div class="native-control__meters"><label v-for="metric in outputMetrics" :key="metric.key"><span>{{ metric.label }}</span><i><b :style="{ transform: `scaleX(${percentage(metric) / 100})` }"></b></i><strong>{{ metric.value }}{{ metric.unit || '' }}</strong></label></div>
      </section>
    </div>

    <div class="native-control__tabs" role="tablist" aria-label="控制页面">
      <button v-for="tab in tabs" :key="tab.key" type="button" role="tab" :aria-selected="activeTab === tab.key" :data-active="activeTab === tab.key" @click="activeTab = tab.key">{{ tab.label }}</button>
    </div>

    <section v-if="activeTab === 'connection'" class="native-control__pane">
      <div class="native-control__pane-head"><div><h2>连接状态</h2><p>{{ runtime.connection.value.label }}</p></div><strong>{{ deviceLabel }}</strong></div>
      <div class="native-control__facts"><span><em>数据更新</em><strong>{{ state.lastSyncAt ? '刚刚' : '等待' }}</strong></span><span><em>采样间隔</em><strong>{{ reportDelay }} ms</strong></span><span><em>保护状态</em><strong>{{ runtime.watchdog.value.label }}</strong></span></div>
      <div class="native-control__rate"><span>采样间隔</span><div><button v-for="preset in [250, 500, 1000, 2000]" :key="preset" type="button" :data-active="reportDelay === preset" :disabled="!device" @click="applyReportDelay(preset)">{{ preset }}ms</button></div></div>
    </section>

    <form v-else-if="activeTab === 'safety'" class="native-control__pane" @submit.prevent="saveSafety">
      <div class="native-control__pane-head"><div><h2>输出边界</h2><p>所有控制入口共用</p></div><button type="submit" class="native-button native-button--primary" :disabled="state.settingsBusy">{{ state.settingsBusy ? '保存中' : '保存边界' }}</button></div>
      <div class="native-control__safety-grid">
        <label><span>震动上限</span><strong>{{ safety.strengthMax }} / 255</strong><input v-model.number="safety.strengthMax" type="range" min="0" max="255" /></label>
        <label><span>电压上限</span><strong>{{ safety.voltageMax }} / 100 V</strong><input v-model.number="safety.voltageMax" type="range" min="0" max="100" /></label>
        <label><span>最长输出</span><span><input v-model.number="safety.maxDurationMs" type="number" min="100" max="30000" step="100" /><b>ms</b></span></label>
        <label><span>冷却时间</span><span><input v-model.number="safety.cooldownMs" type="number" min="0" max="60000" step="100" /><b>ms</b></span></label>
      </div>
    </form>

    <section v-else-if="activeTab === 'test'" class="native-control__pane">
      <div class="native-control__pane-head"><div><h2>短时测试</h2><p>首次点击预备，四秒内再次点击才会输出 0.5 秒</p></div><button type="button" class="native-button native-button--danger" :disabled="state.stopBusy" @click="runtime.emergencyStop"><Pause :size="16" />全部停止</button></div>
      <div class="native-control__tests">
        <article>
          <div><strong>震动</strong><span>{{ permissionStrength.allowed ? '安全检查通过' : permissionStrength.reasons[0] }}</span></div>
          <button v-if="!permissionStrength.allowed" type="button" class="native-control__repair" @click="emit('navigate', repairTarget(permissionStrength))">{{ repairText(permissionStrength) }}</button>
          <button v-else type="button" :disabled="state.outputBusy" @click="runTest('strength')">{{ armedTest === 'strength' ? '再次点击确认' : '低强度测试' }}</button>
        </article>
        <article>
          <div><strong>电压</strong><span>{{ permissionShock.allowed ? '安全检查通过' : permissionShock.reasons[0] }}</span></div>
          <button v-if="!permissionShock.allowed" type="button" class="native-control__repair" @click="emit('navigate', repairTarget(permissionShock))">{{ repairText(permissionShock) }}</button>
          <button v-else type="button" :disabled="state.outputBusy" @click="runTest('shock')">{{ armedTest === 'shock' ? '再次点击确认' : '低电压测试' }}</button>
        </article>
      </div>
    </section>

    <section v-else class="native-control__pane">
      <div class="native-control__pane-head"><div><h2>最近记录</h2><p>{{ state.auditError || '本地安全审计' }}</p></div><button type="button" class="native-button" :disabled="state.auditBusy" @click="runtime.loadAudit(40)"><RefreshCw :size="15" />刷新</button></div>
      <ol v-if="auditEntries.length" class="native-control__logs"><li v-for="(entry, index) in auditEntries.slice(0, 12)" :key="entry.id || `${entry.at}-${index}`"><span><strong>{{ entryTitle(entry) }}</strong><time>{{ entry.at || entry.timestamp || '刚刚' }}</time></span><p>{{ [entry.capability, entry.source, entry.reason].filter(Boolean).join(' · ') || '本地事件' }}</p></li></ol><p v-else class="native-control__empty">暂无设备记录</p>
    </section>
  </div>
</template>
