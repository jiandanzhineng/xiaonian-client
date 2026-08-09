<script setup>
import { computed, reactive, ref, watch } from 'vue';
import SettingsPanel from './SettingsPanel.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const view = ref('overview');
const bridgeForm = reactive({
  id: 'dg-local',
  adapterId: 'dglab-coyote',
  transport: 'websocket',
  dialect: 'st-iot-bridge-v1',
  endpoint: 'ws://127.0.0.1:8920/dglab',
  apiKey: '',
  allowRemote: false,
});
const adapterSummaryLine = computed(() => state.devicesFresh
  ? `${state.devices.length} 个设备 · ${runtime.onlineDevices.value.length} 在线`
  : '设备能力尚未确认');
const adapterCoverageLine = computed(() => state.devicesFresh ? '适配器状态已读取' : '适配器状态');
const gameAdapterLine = computed(() => state.game?.running ? '玩法正在运行' : '玩法插件');
const waveformActivity = runtime.waveformActivity;
const desktopWorkspaceAvailable = computed(() => typeof globalThis.window?.xiaonianDesktop?.navigateMainWindow === 'function');
const bridgeConfigHint = computed(() => {
  if (bridgeForm.transport === 'mock') return '先跑通链路';
  if (bridgeForm.dialect === 'ycy-api-bridge') return 'YCY 命令桥';
  if (bridgeForm.transport === 'websocket') return bridgeForm.allowRemote ? 'WS 远程桥' : 'WS 本机桥';
  if (bridgeForm.allowRemote) return '远程已允许';
  return 'HTTP 兼容';
});
const bridgeEndpointPlaceholder = computed(() => {
  if (bridgeForm.transport === 'http') return 'http://127.0.0.1:8920/dglab';
  if (bridgeForm.transport === 'mock') return 'mock 模式无需 endpoint';
  return 'ws://127.0.0.1:8920/dglab';
});

watch(() => bridgeForm.adapterId, (adapterId) => {
  if (adapterId === 'yokonex-open' && bridgeForm.transport === 'websocket') {
    bridgeForm.dialect = 'ycy-api-bridge';
    if (!bridgeForm.endpoint || bridgeForm.endpoint.includes('/dglab')) bridgeForm.endpoint = 'ws://127.0.0.1:3001';
    return;
  }
  if (bridgeForm.dialect === 'ycy-api-bridge') bridgeForm.dialect = 'st-iot-bridge-v1';
});

function outputCapabilities(device) {
  return (device?.capabilities || device?.bridgeCapabilities || []).filter((item) => ['strength', 'shock', 'waveform'].includes(item)).length;
}

async function openWaveformWorkspace(source) {
  const result = await globalThis.window?.xiaonianDesktop?.navigateMainWindow?.(`workspace.waveform.${source}`);
  if (result?.ok === false) runtime.notify('波形工作区暂时无法打开', 'danger');
}
</script>

<template>
  <section class="xn-tab xn-tab--link" aria-label="小念设备联动">
    <SettingsPanel v-if="view === 'settings'" @close="view = 'overview'" />
    <div v-else-if="view === 'bridge'" class="xn-link-subview">
      <div class="xn-subview-head">
        <button type="button" @click="view = 'overview'">返回联动</button>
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
            <button type="button" class="xn-config-save" disabled title="等待主客户端">探活</button>
            <button type="button" class="xn-config-save" disabled title="等待主客户端">保存</button>
          </div>
        </div>
        <p class="xn-voice-note xn-bridge-handoff" role="status">等待主客户端：第三方设备桥的真机探活、保存与连接均由主客户端提供。</p>
      </div>
    </div>
    <template v-else>
      <div class="xn-link-card">
        <div>
          <strong>多设备联动</strong>
          <span>{{ adapterSummaryLine }}</span>
        </div>
        <button type="button" :disabled="state.refreshBusy" @click="runtime.refresh()">{{ state.refreshBusy ? '扫描中' : '扫描能力' }}</button>
      </div>

      <div v-if="state.devices.length" class="xn-chip-row">
        <span v-for="device in state.devices.slice(0, 4)" :key="runtime.helpers.deviceId(device)">
          {{ device.type || runtime.helpers.deviceName(device) }} · {{ outputCapabilities(device) }}输出
        </span>
      </div>

      <div class="xn-chip-row xn-chip-row--compact">
        <button type="button" disabled>{{ adapterCoverageLine }}</button>
        <button type="button" @click="view = 'bridge'">第三方桥</button>
        <button type="button" disabled>{{ gameAdapterLine }}</button>
      </div>

      <div class="xn-link-card">
        <div><strong>输出预演</strong><span>安全上限与联动共用同一后端</span></div>
        <button type="button" @click="view = 'settings'">安全设置</button>
      </div>

      <div class="xn-link-card xn-link-card--wave xn-link-card--workspace">
        <div><strong>波形工作区</strong><span>{{ waveformActivity.label }} · 完整编辑在小念客户端</span></div>
        <button v-if="waveformActivity.kind !== 'idle'" type="button" class="xn-link-card__stop" :disabled="state.stopBusy" @click="runtime.emergencyStop">STOP</button>
      </div>
      <div class="xn-workspace-handoff" aria-label="打开波形工作区">
        <button type="button" :disabled="!desktopWorkspaceAvailable" title="在小念客户端打开图库与生成" @click="openWaveformWorkspace('library')">图库与生成</button>
        <button type="button" :disabled="!desktopWorkspaceAvailable" title="在小念客户端打开 YCY 音频与录制" @click="openWaveformWorkspace('ycy')">YCY 音频与录制</button>
        <button type="button" :disabled="!desktopWorkspaceAvailable" title="在小念客户端打开 DG-Lab Pulse" @click="openWaveformWorkspace('dglab')">DG-Lab Pulse</button>
      </div>
    </template>
  </section>
</template>
