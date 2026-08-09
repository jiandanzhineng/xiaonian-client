<script setup>
import { computed, reactive, watch } from 'vue';
import { Check, Download, MessageCircleMore, PlugZap, RefreshCw, X } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const props = defineProps({ panel: { type: String, required: true } });
const emit = defineEmits(['close', 'provision', 'chat', 'navigate']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const device = runtime.selectedDevice;

const panelLabels = Object.freeze({ device: '设备状态', bridge: '链路与兼容', output: '设备输出', sensor: '感应输入', safety: '小念安全上限', model: '模型配置', commands: '指令记录' });
const data = computed(() => ({
  ...(device.value?.properties || {}),
  ...(device.value?.data || {}),
  ...(device.value?.state || {}),
  ...(device.value?.nativeState || {}),
}));
const output = computed(() => runtime.helpers.deviceOutput(device.value));
const capabilities = computed(() => Array.isArray(device.value?.capabilities) ? device.value.capabilities : Array.isArray(device.value?.bridgeCapabilities) ? device.value.bridgeCapabilities : []);
const commandEntries = computed(() => Array.isArray(state.auditEntries) ? state.auditEntries : []);
const safety = reactive({ strengthMax: 50, voltageMax: 20, maxDurationMs: 5000, cooldownMs: 3000 });

watch(() => state.settings, (settings) => {
  if (!settings) return;
  safety.strengthMax = Number(settings.strengthMax ?? 50);
  safety.voltageMax = Number(settings.voltageMax ?? 20);
  safety.maxDurationMs = Number(settings.maxDurationMs ?? 5000);
  safety.cooldownMs = Number(settings.cooldownMs ?? 3000);
}, { immediate: true });

watch(() => props.panel, (panel) => {
  if (panel === 'commands') void runtime.loadAudit(80);
}, { immediate: true });

function finite(keys) {
  for (const key of keys) {
    const value = Number(data.value[key]);
    if (Number.isFinite(value)) return value;
  }
  return null;
}

const sensors = computed(() => [
  { key: 'pressure', label: '气压', value: finite(['pressure', 'sphincterPressure', 'pressure0', 'airPressure']), unit: '' },
  { key: 'tiptoe', label: '踮脚', value: finite(['tiptoePressure', 'pressure1']), unit: '' },
  { key: 'weight', label: '重量', value: finite(['weight', 'weightGrams', 'load']), unit: 'g' },
  { key: 'distance', label: '距离', value: finite(['distance', 'distanceMm']), unit: 'mm' },
]);

function chooseDevice(event) {
  runtime.persistSelectedDevice(event.target.value);
}

async function saveSafety() {
  await runtime.saveSettings({
    strengthMax: Number(safety.strengthMax),
    voltageMax: Number(safety.voltageMax),
    maxDurationMs: Number(safety.maxDurationMs),
    cooldownMs: Number(safety.cooldownMs),
  });
}

function commandTitle(entry) {
  return String(entry?.kind || entry?.action || entry?.event || '设备记录');
}

function commandMeta(entry) {
  const parts = [entry?.deviceId, entry?.capability, entry?.source, entry?.reason].filter(Boolean);
  return parts.join(' · ') || '小念本地记录';
}
</script>

<template>
  <section class="flow-panel" :data-panel="panel" data-testid="flow-panel">
    <header class="flow-panel__head">
      <div><span>{{ panelLabels[panel] }}</span><strong>{{ panel === 'device' && device ? runtime.helpers.deviceName(device) : panelLabels[panel] }}</strong></div>
      <button type="button" class="flow-panel__close" :aria-label="`关闭${panelLabels[panel]}面板`" @click="emit('close')"><X :size="16" /></button>
    </header>

    <div v-if="panel === 'device'" class="flow-panel__device">
      <div class="flow-panel__device-card flow-panel__device-card--hero" :data-tone="runtime.helpers.deviceOnline(device) ? 'ok' : 'idle'">
        <span>{{ runtime.helpers.deviceOnline(device) ? '在线设备' : device ? '离线设备' : '尚无设备' }}</span>
        <strong>{{ device ? runtime.helpers.deviceName(device) : '等待主客户端接入设备' }}</strong>
        <em>{{ device?.id || '—' }}</em>
      </div>
      <div class="flow-panel__device-card"><span>设备类型</span><strong>{{ device?.type || device?.deviceType || '未识别' }}</strong><em>{{ capabilities.length ? `${capabilities.length} 项能力` : '暂无能力信息' }}</em></div>
      <div class="flow-panel__device-card"><span>链路</span><strong>{{ device?.transport || device?.connection?.transport || (runtime.helpers.deviceOnline(device) ? '主客户端' : '离线') }}</strong><em>{{ device?.connection?.summary || runtime.connection.value.label }}</em></div>
      <label class="flow-panel__picker"><span>控制目标</span><select :value="state.selectedDeviceId" :disabled="state.devices.length < 2" @change="chooseDevice"><option v-for="row in state.devices" :key="row.id" :value="row.id">{{ runtime.helpers.deviceName(row) }} · {{ row.online || row.connected ? '在线' : '离线' }}</option></select></label>
      <div class="flow-panel__buttons"><button type="button" @click="emit('navigate', 'settings', 'devices')"><PlugZap :size="14" />设备与控制</button><button type="button" :disabled="!device" @click="emit('chat')"><MessageCircleMore :size="14" />回到小念</button></div>
    </div>

    <div v-else-if="panel === 'bridge'" class="flow-panel__bridge">
      <div class="flow-panel__facts">
        <span><em>主客户端</em><strong>{{ state.status?.gatewayReachable ? '在线' : '待启动' }}</strong></span>
        <span><em>酒馆插件</em><strong>{{ state.pluginInstallAvailable ? '可部署' : '浏览器模式' }}</strong></span>
        <span><em>剧情模型</em><strong>{{ runtime.aiReady.value ? '已就绪' : '待配置' }}</strong></span>
        <span><em>安全保护</em><strong>{{ runtime.watchdog.value.label }}</strong></span>
      </div>
      <p>小念前端和酒馆插件共用本机小念服务；设备发现、配对、固件和传输仍由独立主客户端负责。</p>
      <div class="flow-panel__bridge-action">
        <div><span>酒馆部署</span><strong>安装到 SillyTavern 1.18.0</strong><em>选择酒馆目录后，由桌面端完成受管安装。</em></div>
        <button type="button" :disabled="!state.pluginInstallAvailable || state.pluginBusy" @click="runtime.installSillyTavernPlugin"><Download :size="14" />{{ state.pluginBusy ? '安装中' : '安装插件' }}</button>
      </div>
      <div class="flow-panel__bridge-action">
        <div><span>设备低层</span><strong>主客户端拥有发现与驱动</strong><em>本客户端只消费授权设备、快照、能力和安全调度结果。</em></div>
        <button type="button" @click="emit('provision')">查看交接</button>
      </div>
    </div>

    <div v-else-if="panel === 'model'" class="flow-panel__bridge">
      <div class="flow-panel__facts">
        <span><em>语言模型</em><strong>{{ state.settings?.deepseekConfigured ? '已配置' : '待配置' }}</strong></span>
        <span><em>语音/视觉</em><strong>{{ state.voiceConfig?.cloudConfigured ? '云端可用' : '待配置' }}</strong></span>
        <span><em>主动回合</em><strong>{{ state.settings?.proactiveEnabled ? '已开启' : '未开启' }}</strong></span>
        <span><em>上下文</em><strong>{{ runtime.aiReady.value ? '可用于对话' : '等待模型' }}</strong></span>
      </div>
      <p>模型状态是全局前置条件；对话、剧情、语音、看屏幕和设备动作被阻止时，都应从这里或原任务旁就地修复。</p>
      <div class="flow-panel__bridge-action">
        <div><span>模型密钥</span><strong>{{ state.settings?.deepseekConfigured ? '进程环境已检测' : '等待模型密钥' }}</strong><em>密钥只由小念 backend 进程读取，不进入前端、日志、截图或导出文件。</em></div>
        <button type="button" @click="emit('navigate', 'settings', 'ai')">打开模型设置</button>
      </div>
      <div class="flow-panel__bridge-action">
        <div><span>重新检测</span><strong>{{ state.refreshBusy ? '正在刷新' : '刷新运行状态' }}</strong><em>用于确认模型、语音视觉和主客户端连接是否恢复。</em></div>
        <button type="button" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="14" :class="{ spinning: state.refreshBusy }" />{{ state.refreshBusy ? '刷新中' : '立即刷新' }}</button>
      </div>
    </div>

    <div v-else-if="panel === 'output'" class="flow-panel__output">
      <div class="flow-panel__meter"><div><span>震动</span><strong>{{ output.strength }}</strong><em>/ {{ state.settings?.strengthMax ?? 255 }}</em></div><progress :value="output.strength" :max="Math.max(1, state.settings?.strengthMax || 255)"></progress></div>
      <div class="flow-panel__meter" data-tone="shock"><div><span>电击</span><strong>{{ output.shock ? output.voltage : 0 }}</strong><em>/ {{ state.settings?.voltageMax ?? 100 }} V</em></div><progress :value="output.shock ? output.voltage : 0" :max="Math.max(1, state.settings?.voltageMax || 100)"></progress></div>
      <div class="flow-panel__output-meta"><span><em>输出通道</em><strong>{{ capabilities.filter((item) => ['strength', 'shock'].includes(String(item).toLowerCase())).join(' / ') || '未识别' }}</strong></span><span><em>最长单次</em><strong>{{ state.settings?.maxDurationMs ?? '—' }} ms</strong></span><span><em>冷却</em><strong>{{ state.settings?.cooldownMs ?? '—' }} ms</strong></span></div>
      <p>短时通道测试位于设备与控制；任何非零输出都先经过安全确认、设备快照和 watchdog。</p>
      <div class="flow-panel__buttons"><button type="button" @click="emit('navigate', 'settings', 'devices')">打开设备与控制</button></div>
    </div>

    <div v-else-if="panel === 'sensor'" class="flow-panel__sensors">
      <article v-for="sensor in sensors" :key="sensor.key" :data-active="sensor.value !== null">
        <span>{{ sensor.label }}</span><strong>{{ sensor.value === null ? '—' : sensor.value }}</strong><em>{{ sensor.value === null ? '等待读数' : sensor.unit || '实时原值' }}</em>
        <progress :value="Math.max(0, Number(sensor.value || 0))" max="100"></progress>
      </article>
      <p>读数来自主客户端当前设备快照；校准、模拟和传感器量程仍由主客户端负责。</p>
    </div>

    <form v-else-if="panel === 'safety'" class="flow-panel__safety" @submit.prevent="saveSafety">
      <label><span>震动上限 {{ safety.strengthMax }}/255</span><input v-model.number="safety.strengthMax" type="range" min="0" max="255" step="1" /></label>
      <label><span>电击上限 {{ safety.voltageMax }}/100 V</span><input v-model.number="safety.voltageMax" type="range" min="0" max="100" step="1" /></label>
      <div class="flow-panel__safety-numbers"><label><span>最长输出</span><span><input v-model.number="safety.maxDurationMs" type="number" min="100" max="30000" step="100" /> ms</span></label><label><span>冷却</span><span><input v-model.number="safety.cooldownMs" type="number" min="0" max="60000" step="100" /> ms</span></label></div>
      <p>全局优先级最高：小念、酒馆、本地玩法和试运行都会遵守这条上限。</p>
      <div class="flow-panel__buttons"><button type="submit" :disabled="state.settingsBusy"><Check :size="14" />{{ state.settingsBusy ? '保存中' : '保存安全上限' }}</button><button type="button" @click="emit('navigate', 'settings', 'devices')">查看完整安全权限</button></div>
    </form>

    <div v-else class="flow-panel__commands">
      <div class="flow-panel__command-summary"><span><em>本地审计</em><strong>{{ commandEntries.length }}</strong></span><span><em>安全状态</em><strong>{{ runtime.watchdog.value.label }}</strong></span><button type="button" :disabled="state.auditBusy" @click="runtime.loadAudit(80)"><RefreshCw :size="14" :class="{ spinning: state.auditBusy }" />刷新</button></div>
      <p v-if="state.auditError" class="flow-panel__empty">{{ state.auditError }}</p>
      <ol v-if="commandEntries.length"><li v-for="(entry, index) in commandEntries.slice(0, 12)" :key="entry.id || `${entry.at}-${index}`"><time>{{ entry.at || entry.timestamp || '刚刚' }}</time><strong>{{ commandTitle(entry) }}</strong><span>{{ commandMeta(entry) }}</span><em :data-ok="entry.ok !== false">{{ entry.ok === false ? '失败' : '记录' }}</em></li></ol>
      <p v-else-if="!state.auditError" class="flow-panel__empty">还没有设备指令。对话、试运行、玩法或酒馆桥接触发后会在这里出现。</p>
    </div>
  </section>
</template>
