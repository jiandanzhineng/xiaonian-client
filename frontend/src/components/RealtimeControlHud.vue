<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { ChevronDown, Pause, RefreshCw } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const collapsed = ref(false);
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
const deviceLabel = computed(() => device.value ? runtime.helpers.deviceName(device.value) : '等待设备');
const permissionStrength = computed(() => runtime.outputPermission('strength'));
const permissionShock = computed(() => runtime.outputPermission('shock'));
const auditEntries = computed(() => Array.isArray(state.auditEntries) ? state.auditEntries : []);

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
  { key: 'shock', label: '电击', value: output.value.shock ? output.value.voltage : 0, max: Math.max(1, Number(state.settings?.voltageMax || 100)) },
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

onMounted(() => runtime.loadAudit(40));
</script>

<template>
  <div id="cp-realtime-control-hud" :class="{ collapsed, streaming: state.eventsConnected }" data-testid="realtime-control-hud">
    <div class="cp-realtime-control-hud__shell">
      <button type="button" class="cp-realtime-control-hud__collapse" :aria-expanded="!collapsed" @click="collapsed = !collapsed">
        <span><i :data-tone="runtime.connection.value.tone"></i>酒馆桥接</span><span><em>{{ deviceLabel }}</em><ChevronDown :size="15" /></span>
      </button>

      <div v-if="!collapsed" class="cp-realtime-control-hud__body">
        <section class="cp-realtime-control-hud__hero">
          <div class="cp-realtime-control-hud__identity"><div><strong>{{ deviceLabel }}</strong><span>{{ device?.type || device?.deviceType || '未识别设备' }}<i></i><em>{{ device?.id || '—' }}</em></span></div><div><b :data-tone="runtime.helpers.deviceOnline(device) ? 'ok' : 'danger'">{{ runtime.helpers.deviceOnline(device) ? '已连接' : '未连接' }}</b><small>小念实时控制</small></div></div>

          <div class="cp-realtime-control-hud__live-grid">
            <div><h3>感应输入</h3><p v-if="!sensorMetrics.length">尚未收到感应字段</p><label v-for="metric in sensorMetrics" :key="metric.key"><span>{{ metric.label }}</span><i><b :style="{ transform: `scaleX(${percentage(metric) / 100})` }"></b></i><strong>{{ metric.value }}</strong></label></div>
            <div><h3>设备输出</h3><label v-for="metric in outputMetrics" :key="metric.key"><span>{{ metric.label }}</span><i><b :style="{ transform: `scaleX(${percentage(metric) / 100})` }"></b></i><strong>{{ metric.value }}</strong></label></div>
          </div>

          <div class="cp-realtime-control-hud__telemetry"><span><em>电量</em><strong>{{ finite(['battery', 'batteryPercent']) ?? '—' }}%</strong></span><span><em>采样</em><strong>{{ reportDelay }}ms</strong></span><span><em>链路</em><strong>{{ runtime.connection.value.label }}</strong></span><span><em>更新</em><strong>{{ state.lastSyncAt ? '刚刚' : '等待' }}</strong></span></div>
        </section>

        <details class="cp-realtime-control-hud__advanced" open>
          <summary><span>调整层</span><small>连接 · 安全 · 测试 · 记录</small><ChevronDown :size="14" /></summary>
          <div class="cp-realtime-control-hud__adjuster">
            <div class="cp-realtime-control-hud__tabs" role="tablist"><button v-for="tab in tabs" :key="tab.key" type="button" role="tab" :aria-selected="activeTab === tab.key" :data-active="activeTab === tab.key" @click="activeTab = tab.key">{{ tab.label }}</button></div>

            <section v-if="activeTab === 'connection'" class="cp-realtime-control-hud__pane">
              <header><div><h3>桥接会话</h3><p :data-tone="runtime.connection.value.tone">{{ runtime.connection.value.label }}</p></div><span>{{ runtime.watchdog.value.label }}</span></header>
              <div class="cp-realtime-control-hud__device-line"><select :value="state.selectedDeviceId" @change="selectDevice"><option value="">跟随当前设备</option><option v-for="row in state.devices" :key="row.id" :value="row.id">{{ runtime.helpers.deviceName(row) }} · {{ row.online || row.connected ? '在线' : '离线' }}</option></select><button type="button" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="13" />刷新</button></div>
              <div class="cp-realtime-control-hud__rate"><span>采样速度</span><div><button v-for="preset in [250, 500, 1000, 2000]" :key="preset" type="button" :data-active="reportDelay === preset" :disabled="!device" @click="applyReportDelay(preset)">{{ preset }}ms</button></div></div>
              <p>小念和酒馆可同时控制当前设备；所有调用都经过同一套安全限制和自动停止。</p>
            </section>

            <form v-else-if="activeTab === 'safety'" class="cp-realtime-control-hud__pane" @submit.prevent="saveSafety">
              <header><div><h3>桥接剧情上限</h3><p>小念、酒馆和玩法共用。</p></div></header>
              <label class="cp-realtime-control-hud__slider"><span>震动强度 {{ safety.strengthMax }} / 255</span><input v-model.number="safety.strengthMax" type="range" min="0" max="255" /></label>
              <label class="cp-realtime-control-hud__slider"><span>电击电压 {{ safety.voltageMax }} / 100 V</span><input v-model.number="safety.voltageMax" type="range" min="0" max="100" /></label>
              <div class="cp-realtime-control-hud__inline-fields"><label><span>最长输出</span><input v-model.number="safety.maxDurationMs" type="number" min="100" max="30000" step="100" /></label><label><span>冷却</span><input v-model.number="safety.cooldownMs" type="number" min="0" max="60000" step="100" /></label><button type="submit" :disabled="state.settingsBusy">保存</button></div>
            </form>

            <section v-else-if="activeTab === 'test'" class="cp-realtime-control-hud__pane">
              <header><div><h3>低强试运行</h3><p>首次点击预备，四秒内再次点击才会输出 0.5 秒。</p></div></header>
              <div class="cp-realtime-control-hud__test"><article><div><strong>震动通道</strong><span>{{ permissionStrength.allowed ? '安全检查通过' : permissionStrength.reasons[0] }}</span></div><button type="button" :disabled="!permissionStrength.allowed || state.outputBusy" @click="runTest('strength')">{{ armedTest === 'strength' ? '再次点击确认' : '低强试运行' }}</button></article><article><div><strong>电击通道</strong><span>{{ permissionShock.allowed ? '安全检查通过' : permissionShock.reasons[0] }}</span></div><button type="button" :disabled="!permissionShock.allowed || state.outputBusy" @click="runTest('shock')">{{ armedTest === 'shock' ? '再次点击确认' : '低压试运行' }}</button></article></div>
              <button type="button" class="cp-realtime-control-hud__stop" :disabled="state.stopBusy" @click="runtime.emergencyStop"><Pause :size="14" />全部停止</button>
            </section>

            <section v-else class="cp-realtime-control-hud__pane">
              <header><div><h3>最近记录</h3><p>{{ state.auditError || '小念本地审计记录' }}</p></div><button type="button" :disabled="state.auditBusy" @click="runtime.loadAudit(40)"><RefreshCw :size="13" />刷新</button></header>
              <ol v-if="auditEntries.length" class="cp-realtime-control-hud__logs"><li v-for="(entry, index) in auditEntries.slice(0, 12)" :key="entry.id || `${entry.at}-${index}`"><span><strong>{{ entryTitle(entry) }}</strong><time>{{ entry.at || entry.timestamp || '刚刚' }}</time></span><p>{{ [entry.deviceId, entry.capability, entry.source, entry.reason].filter(Boolean).join(' · ') || '本地事件' }}</p></li></ol><p v-else class="cp-realtime-control-hud__empty">暂无设备记录。</p>
            </section>
          </div>
        </details>

        <div class="cp-realtime-control-hud__footer"><button type="button" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="14" />刷新全部</button><button type="button" class="danger" :disabled="state.stopBusy" @click="runtime.emergencyStop"><Pause :size="14" />全部停止</button></div>
      </div>
    </div>
  </div>
</template>
