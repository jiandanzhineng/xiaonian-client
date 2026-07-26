'use strict';

const deviceTypeRegistry = require('../../devices/registry');
const protocolCatalog = require('./protocolCatalog');

const UNIVERSAL_CAPABILITIES = {
  strength: { key: 'strength', label: '强度', kind: 'output', safetyCritical: true },
  shock: { key: 'shock', label: '脉冲', kind: 'output', safetyCritical: true },
  dualChannelPulse: { key: 'dualChannelPulse', label: '双通道脉冲', kind: 'output', safetyCritical: true },
  vibration: { key: 'vibration', label: '振动', kind: 'output', safetyCritical: true },
  waveform: { key: 'waveform', label: '波形', kind: 'output', safetyCritical: true },
  sphincterPressure: { key: 'sphincterPressure', label: '气压', kind: 'sensor', safetyCritical: false },
  tiptoePressure: { key: 'tiptoePressure', label: '踮脚', kind: 'sensor', safetyCritical: false },
  sensor: { key: 'sensor', label: '传感器', kind: 'sensor', safetyCritical: false },
  buttonInput: { key: 'buttonInput', label: '按键', kind: 'input', safetyCritical: false },
  battery: { key: 'battery', label: '电量', kind: 'status', safetyCritical: false },
  reporting: { key: 'reporting', label: '上报', kind: 'status', safetyCritical: false },
};

const NATIVE_TYPES = new Set(deviceTypeRegistry.getAllDeviceTypes());

const ADAPTER_PROFILES = [
  {
    adapterId: 'native-control-panel',
    brand: 'ST-IoT',
    label: '原生设备',
    priority: 10,
    protocols: ['mqtt', 'ble-shadow'],
    protocolSourceIds: [],
    integrationStatus: 'native-ready',
    match(device) {
      return NATIVE_TYPES.has(String(device?.type || '').trim());
    },
    capabilityHints(device) {
      return deviceTypeRegistry.getDeviceCapabilities(String(device?.type || ''));
    },
    notes: ['沿用当前控制面板能力注册表；真实输出仍走现有安全链路。'],
  },
  {
    adapterId: 'yokonex-open',
    brand: 'YCY/Yokonex',
    label: 'Yokonex 兼容设备',
    priority: 30,
    protocols: ['bluetooth', 'im', 'websocket', 'http'],
    protocolSourceIds: ['ycy-yokonex-open-source'],
    integrationStatus: 'indexed-only',
    match(device) {
      const haystack = searchableText(device);
      return /\b(ycy|yokonex|yoko|异次元)\b/i.test(haystack);
    },
    capabilityHints() {
      return ['strength', 'vibration', 'waveform', 'sensor', 'battery', 'buttonInput'];
    },
    notes: ['按官方开源资料拆分为蓝牙、IM、WebSocket、HTTP 传输；第一阶段只做能力归一化，不自动执行远程代码。'],
  },
  {
    adapterId: 'dglab-coyote',
    brand: 'DG-Lab',
    label: '郊狼 / DG-Lab 兼容设备',
    priority: 40,
    protocols: ['bluetooth', 'websocket', 'http', 'app-bridge'],
    protocolSourceIds: ['dglab-bluetooth-protocol'],
    integrationStatus: 'indexed-only',
    match(device) {
      const haystack = searchableText(device);
      return /\b(dg-?lab|dungeon|coyote|郊狼|地牢实验室)\b/i.test(haystack);
    },
    capabilityHints() {
      return ['dualChannelPulse', 'waveform', 'vibration', 'sensor', 'battery', 'buttonInput'];
    },
    notes: ['适配时必须覆盖 V2/V3 协议差异、波形解释、传感器/按键/振动控制器；所有输出先进入编排器。'],
  },
];

function searchableText(device = {}) {
  const data = device.data && typeof device.data === 'object' ? device.data : {};
  return [
    device.id,
    device.name,
    device.nickname,
    device.type,
    data.brand,
    data.vendor,
    data.model,
    data.protocol,
    data.transport,
  ].map((item) => String(item || '')).join(' ');
}

function unique(items = []) {
  return [...new Set(items.map((item) => String(item || '').trim()).filter(Boolean))];
}

function getAdapterProfiles() {
  return ADAPTER_PROFILES
    .slice()
    .sort((a, b) => a.priority - b.priority)
    .map((profile) => ({
      adapterId: profile.adapterId,
      brand: profile.brand,
      label: profile.label,
      protocols: [...profile.protocols],
      protocolSources: profile.protocolSourceIds.map((id) => protocolCatalog.getSourceById(id)).filter(Boolean),
      integrationStatus: profile.integrationStatus,
      capabilities: profile.capabilityHints({}).map((key) => normalizeCapability(key)),
      notes: [...profile.notes],
    }));
}

function chooseAdapter(device = {}) {
  return ADAPTER_PROFILES
    .slice()
    .sort((a, b) => b.priority - a.priority)
    .find((profile) => {
      try { return !!profile.match(device); } catch (_) { return false; }
    }) || null;
}

function normalizeCapability(key) {
  const normalizedKey = String(key || '').trim();
  return UNIVERSAL_CAPABILITIES[normalizedKey] || {
    key: normalizedKey,
    label: normalizedKey,
    kind: 'custom',
    safetyCritical: false,
  };
}

function inferTransport(device = {}, adapter = null) {
  const data = device.data && typeof device.data === 'object' ? device.data : {};
  const explicit = String(data.transport || data.connection_source || data.protocol || '').trim();
  if (explicit) return explicit;
  if (adapter?.protocols?.includes('mqtt')) return 'mqtt';
  if (adapter?.protocols?.includes('bluetooth')) return 'bluetooth';
  return 'unknown';
}

function normalizeDevice(device = {}) {
  const adapter = chooseAdapter(device);
  const rawType = String(device.type || '').trim();
  const baseCapabilities = adapter ? adapter.capabilityHints(device) : [];
  const nativeCapabilities = rawType ? deviceTypeRegistry.getDeviceCapabilities(rawType) : [];
  const capabilities = unique([...baseCapabilities, ...nativeCapabilities]).map((key) => normalizeCapability(key));
  const outputCapabilities = capabilities.filter((item) => item.kind === 'output').map((item) => item.key);
  const sensorCapabilities = capabilities.filter((item) => item.kind === 'sensor').map((item) => item.key);
  const missingSafetyGate = outputCapabilities.length > 0 && !adapter;

  return {
    id: String(device.id || '').trim(),
    name: String(device.nickname || device.name || device.id || '未命名设备'),
    rawType,
    connected: !!device.connected,
    adapterId: adapter?.adapterId || 'generic-unknown',
    brand: adapter?.brand || 'Unknown',
    label: adapter?.label || '未知设备',
    transport: inferTransport(device, adapter),
    protocols: adapter ? [...adapter.protocols] : [],
    protocolSourceIds: adapter ? [...adapter.protocolSourceIds] : [],
    integrationStatus: adapter?.integrationStatus || 'read-only',
    capabilities,
    outputCapabilities,
    sensorCapabilities,
    safety: {
      requiresOrchestrator: outputCapabilities.length > 0,
      requiresExplicitConsent: outputCapabilities.length > 0,
      missingSafetyGate,
    },
    gaps: adapter ? [] : ['未命中品牌适配器，只能作为只读未知设备展示。'],
    notes: adapter ? [...adapter.notes] : [],
  };
}

function summarizeDevices(devices = []) {
  const normalized = (Array.isArray(devices) ? devices : []).map((device) => normalizeDevice(device));
  const brands = unique(normalized.map((device) => device.brand));
  const outputDeviceCount = normalized.filter((device) => device.outputCapabilities.length > 0).length;
  const sensorDeviceCount = normalized.filter((device) => device.sensorCapabilities.length > 0).length;
  return {
    ok: true,
    deviceCount: normalized.length,
    brands,
    outputDeviceCount,
    sensorDeviceCount,
    devices: normalized,
  };
}

module.exports = {
  UNIVERSAL_CAPABILITIES,
  getAdapterProfiles,
  getProtocolSources: protocolCatalog.getProtocolSources,
  getCoverageMatrix: protocolCatalog.getCoverageMatrix,
  normalizeCapability,
  normalizeDevice,
  summarizeDevices,
};
