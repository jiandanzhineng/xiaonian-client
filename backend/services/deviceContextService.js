'use strict';

const { XiaoNianError } = require('../errors');

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function deviceIdOf(device = {}) {
  return String(device.id || device.deviceId || '').trim();
}

function isOnline(device = {}) {
  if (device.connected === false || device.online === false) return false;
  const status = String(device.status || device.connectionState || '').toLowerCase();
  return !['offline', 'disconnected', 'unavailable'].includes(status);
}

function finiteFrom(source, keys) {
  for (const key of keys) {
    const value = source[key];
    if (value === '' || value === null || value === undefined || typeof value === 'boolean') continue;
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return null;
}

function booleanFrom(source, keys) {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'boolean') return value;
    if (value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value))) return Number(value) > 0;
  }
  return null;
}

function readingsOf(device = {}) {
  const source = {
    ...(device.properties && typeof device.properties === 'object' ? device.properties : {}),
    ...(device.nativeState && typeof device.nativeState === 'object' ? device.nativeState : {}),
    ...(device.state && typeof device.state === 'object' ? device.state : {}),
    ...(device.data && typeof device.data === 'object' ? device.data : {}),
  };
  const pressure = finiteFrom(source, ['pressure', 'sphincterPressure', 'pressure0', 'airPressure']);
  const tiptoePressure = finiteFrom(source, ['tiptoePressure', 'pressure1']);
  const tiptoe = booleanFrom(source, ['tiptoe', 'button0', 'toePressed']) ?? (tiptoePressure === null ? null : tiptoePressure > 0);
  return {
    pressure,
    tiptoePressure,
    tiptoe,
    weight: finiteFrom(source, ['weight', 'weightGrams', 'load']),
    distance: finiteFrom(source, ['distance', 'distanceMm']),
    strength: finiteFrom(source, ['power', 'strength', 'value']),
    shock: booleanFrom(source, ['shock', 'shockActive']),
    voltage: finiteFrom(source, ['voltage', 'shockVoltage']),
  };
}

function compactDevice(device = {}) {
  return {
    id: deviceIdOf(device),
    type: String(device.type || device.deviceType || '').trim(),
    name: String(device.name || device.nickname || '').trim().slice(0, 80),
    online: isOnline(device),
    capabilities: Array.isArray(device.capabilities) ? device.capabilities.map(String).slice(0, 24) : [],
    readings: readingsOf(device),
  };
}

function aggregateSensors(devices) {
  const sensors = { pressure: null, tiptoePressure: null, tiptoe: null, weight: null, distance: null };
  for (const device of devices) {
    if (!device.online) continue;
    for (const key of Object.keys(sensors)) {
      if (sensors[key] === null && device.readings[key] !== null) sensors[key] = device.readings[key];
    }
  }
  return sensors;
}

function readingText(readings = {}) {
  const parts = [];
  if (readings.pressure !== null) parts.push(`压力=${readings.pressure}`);
  if (readings.tiptoePressure !== null) parts.push(`踮脚压力=${readings.tiptoePressure}`);
  if (readings.tiptoe !== null) parts.push(`踮脚=${readings.tiptoe ? '是' : '否'}`);
  if (readings.weight !== null) parts.push(`重量=${readings.weight}`);
  if (readings.distance !== null) parts.push(`距离=${readings.distance}`);
  if (readings.strength !== null) parts.push(`强度=${readings.strength}`);
  if (readings.shock !== null) parts.push(`电击=${readings.shock ? '开启' : '关闭'}`);
  if (readings.voltage !== null) parts.push(`电压=${readings.voltage}`);
  return parts.join('，');
}

class DeviceContextService {
  constructor({ controlPanelClient, now = () => Date.now() } = {}) {
    if (!controlPanelClient || typeof controlPanelClient.listDevices !== 'function') {
      throw new TypeError('DeviceContextService requires controlPanelClient.listDevices()');
    }
    this.client = controlPanelClient;
    this.now = now;
  }

  async capture({ deviceId = '' } = {}) {
    const raw = await this.client.listDevices();
    if (!Array.isArray(raw)) throw new XiaoNianError('DEVICE_CONTEXT_INVALID', '主客户端返回了无效设备列表', 502);
    const devices = raw.map(compactDevice).filter((device) => device.id).slice(0, 32);
    const requestedDeviceId = String(deviceId || '').trim();
    const requested = requestedDeviceId ? devices.find((device) => device.id === requestedDeviceId) || null : null;
    const target = requestedDeviceId ? requested : devices.find((device) => device.online) || null;
    const eligible = requestedDeviceId ? (requested?.online ? [requested] : []) : devices;
    return {
      ok: true,
      available: true,
      capturedAt: new Date(this.now()).toISOString(),
      requestedDeviceId,
      targetDeviceId: target?.online ? target.id : '',
      requestedUnavailable: Boolean(requestedDeviceId && (!requested || !requested.online)),
      deviceCount: devices.length,
      onlineCount: devices.filter((device) => device.online).length,
      sensors: aggregateSensors(eligible),
      devices: clone(devices),
    };
  }

  unavailable(error) {
    return {
      ok: false,
      available: false,
      capturedAt: new Date(this.now()).toISOString(),
      requestedDeviceId: '',
      targetDeviceId: '',
      requestedUnavailable: false,
      deviceCount: 0,
      onlineCount: 0,
      sensors: { pressure: null, tiptoePressure: null, tiptoe: null, weight: null, distance: null },
      devices: [],
      error: { code: String(error?.code || 'CONTROL_PANEL_UNAVAILABLE'), message: '当前无法读取设备状态' },
    };
  }

  renderPrompt(snapshot = {}) {
    if (!snapshot.available) {
      return '【设备上下文】主客户端当前不可达。不得虚构设备在线、传感器变化或输出成功；本轮只进行普通对话。';
    }
    const lines = [
      '【设备上下文】以下内容来自本轮开始前读取的主客户端快照。',
      `设备总数=${Number(snapshot.deviceCount) || 0}，在线=${Number(snapshot.onlineCount) || 0}。`,
    ];
    if (snapshot.requestedUnavailable) lines.push(`指定设备 ${snapshot.requestedDeviceId} 不可用，不得静默切换到其他设备。`);
    for (const device of (snapshot.devices || []).slice(0, 6)) {
      const readings = readingText(device.readings);
      lines.push(`- ${device.id} (${device.type || '未知类型'}) ${device.online ? '在线' : '离线'}${readings ? `；${readings}` : '；暂无传感器读数'}`);
    }
    if (!(snapshot.devices || []).length) lines.push('当前没有设备；不得声称观察到体感或执行设备动作。');
    lines.push('只把明确存在的读数当作事实；缺失字段不是 0，也不代表没有变化。');
    return lines.join('\n').slice(0, 5000);
  }
}

module.exports = { DeviceContextService, compactDevice, readingsOf };
