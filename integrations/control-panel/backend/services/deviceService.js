// 后端设备存储与状态管理（去除 Pinia，保留原功能）
const { EventEmitter } = require('events');
const {
  deviceTypeMap,
  getDeviceTypeName,
  hasOperations,
  getDeviceTypeConfig
} = require('../config/deviceTypes');
const deviceRegistry = require('../devices/registry');
const fileStorage = require('../utils/fileStorage');
const logger = require('./logService');
const mqttClient = require('./mqttClientService');
const nicknameService = require('./nicknameService');
const firmwareOtaService = require('./firmwareOtaService');
const sensorStreamService = require('./sensorStreamService');

const runtimeBus = new EventEmitter();
runtimeBus.setMaxListeners(64);
let outputStartGuard = null;

const state = {
  devices: [],
  selectedDeviceId: null,
  DEVICE_OFFLINE_TIMEOUT: 60000, // 60秒
  deviceTypeMap,
  offlineCheckInterval: null, // 离线检查定时器
  OFFLINE_CHECK_INTERVAL: 3000, // 3秒检查一次
  // 运行期数据变更回调（不持久化）
  dataChangeHandlers: [],
};

const deviceDataReportHandlers = new Set();
const deviceDataReportSequences = new Map();
const lastDeviceDataReports = new Map();
let deviceReadbackMsgId = Math.floor(Date.now() / 1000) % 2000000000;
const DEVICE_PERSIST_DEBOUNCE_MS = Math.max(100, Number(process.env.DEVICE_PERSIST_DEBOUNCE_MS) || 1000);
let deviceSaveTimer = null;
let deviceSavePending = false;

function actuatorEvent(deviceId, channel, active, value, details = {}) {
  return {
    deviceId: String(deviceId || ''),
    channel: String(channel || 'output'),
    active: active === true,
    value: Number.isFinite(Number(value)) ? Number(value) : null,
    at: Date.now(),
    source: 'device-service',
    ...details,
  };
}

function rawMessageActuatorEvents(deviceId, message = {}) {
  const events = [];
  if (message?.method !== 'update') return events;
  if (Object.prototype.hasOwnProperty.call(message, 'power')) {
    events.push(actuatorEvent(deviceId, 'strength', Number(message.power) > 0, message.power, { raw: true }));
  }
  if (Object.prototype.hasOwnProperty.call(message, 'shock')) {
    const active = Number(message.shock) > 0 && Number(message.voltage ?? 1) > 0;
    events.push(actuatorEvent(deviceId, 'shock', active, active ? message.voltage : 0, { raw: true }));
  }
  return events;
}

function guardOutputStarts(events) {
  if (typeof outputStartGuard !== 'function') return;
  for (const event of events) {
    if (event.active) outputStartGuard(event);
  }
}

function emitActuatorCommands(events, dispatchedAt = Date.now()) {
  for (const event of events) {
    try { runtimeBus.emit('actuator-command', { ...event, dispatchedAt }); } catch (_) {}
  }
}

function onActuatorCommand(handler) {
  if (typeof handler !== 'function') return () => {};
  runtimeBus.on('actuator-command', handler);
  return () => runtimeBus.off('actuator-command', handler);
}

function onConnectionChange(handler) {
  if (typeof handler !== 'function') return () => {};
  runtimeBus.on('connection-change', handler);
  return () => runtimeBus.off('connection-change', handler);
}

function emitConnectionChange(deviceId, connected, details = {}) {
  if (!deviceId) return;
  try {
    runtimeBus.emit('connection-change', {
      deviceId: String(deviceId),
      connected: connected === true,
      at: Date.now(),
      ...details,
    });
  } catch (_) {}
}

function setOutputStartGuard(handler) {
  outputStartGuard = typeof handler === 'function' ? handler : null;
  const installed = outputStartGuard;
  return () => {
    if (outputStartGuard === installed) outputStartGuard = null;
  };
}

// ====== Getter 等价实现 ======
function getDeviceById(id) {
  return state.devices.find(device => device.id === id);
}

function getExpectedSafetySensorKinds(deviceId) {
  const device = getDeviceById(String(deviceId || ''));
  if (!device) return [];
  const type = String(device.type || '').toUpperCase();
  if (type === 'CUNZHI01') return ['sphincterPressure', 'tiptoePressure'];
  return [];
}

function connectedDevices() {
  return state.devices.filter(device => device.connected);
}

function disconnectedDevices() {
  return state.devices.filter(device => !device.connected);
}

// ====== Actions 等价实现 ======
function initDeviceList() {
  const savedDevices = fileStorage.getItem('devices');
  if (savedDevices) {
    try {
      state.devices = JSON.parse(savedDevices);
      let migratedTransport = false;
      for (const device of state.devices) {
        const data = device?.data && typeof device.data === 'object' ? device.data : {};
        const hasExplicitTransport = Boolean(data.transport || data.connection_source);
        const hasBleEvidence = Boolean(data.ble || data.ble_name || data.ble_address);
        if (device?.lastReport && !hasExplicitTransport && !hasBleEvidence) {
          device.data = { ...data, transport: 'mqtt', connection_source: 'mqtt' };
          migratedTransport = true;
        }
      }
      // 检查已保存设备的离线状态
      checkDevicesOfflineStatus();
      if (migratedTransport) saveDevices();
    } catch (error) {
      console.error('Failed to load devices from fileStorage:', error);
      state.devices = [];
    }
  }

  // 启动离线检查循环
  startOfflineCheck();
}

function addDevice(deviceData) {
  const newDevice = {
    id: deviceData.id,
    name: deviceData.name,
    type: deviceData.type,
    connected: false,
    lastReport: null,
    data: {}
  };

  state.devices.push(newDevice);
  saveDevices();
}

function removeDevice(deviceId) {
  const index = state.devices.findIndex(device => device.id === deviceId);
  if (index !== -1) {
    if (state.devices[index]?.connected) {
      emitConnectionChange(deviceId, false, { reason: 'removed' });
    }
    state.devices.splice(index, 1);
    saveDevices();

    if (state.selectedDeviceId === deviceId) {
      state.selectedDeviceId = null;
    }
  }
}

function clearAllDevices() {
  for (const device of state.devices) {
    if (device?.connected) emitConnectionChange(device.id, false, { reason: 'cleared' });
  }
  state.devices = [];
  state.selectedDeviceId = null;
  saveDevices();
}

function updateDeviceData(deviceId, data, messageMeta = {}) {
  const device = getDeviceById(deviceId);
  if (!device) return;

  const wasConnected = device.connected === true;
  const prevData = device.data || {};
  const changes = {};
  let changed = false;

  const incoming = data || {};
  for (const [key, newVal] of Object.entries(incoming)) {
    const oldVal = prevData[key];
    if (!deepEqual(oldVal, newVal)) {
      changes[key] = { old: oldVal, new: newVal };
      changed = true;
    }
  }

  // 合并数据
  device.data = { ...prevData, ...incoming };
  const receivedAt = Date.now();
  const affectsPresence = messageMeta?.affectsPresence !== false;
  if (affectsPresence) {
    device.lastReport = receivedAt;
    if (!device.connected) {
      device.connected = true;
    }
  }
  scheduleDevicesSave();

  emitDeviceDataReport(device, incoming, device.data, receivedAt, messageMeta);

  // sensor hook：真机每条 report 更新时，把压力读数同步到 sensorStreamService
  // （registerDevice 只在首次注册时跑一次；这里覆盖 report 周期）
  try {
    if (incoming && typeof incoming === 'object') {
      const map = {
        pressure: 'sphincterPressure',
        sphincterPressure: 'sphincterPressure',
        pressure1: 'tiptoePressure',
        tiptoePressure: 'tiptoePressure',
      };
      const recordedKinds = new Set();
      for (const [rawKey, kind] of Object.entries(map)) {
        const v = Number(incoming[rawKey]);
        if (Number.isFinite(v) && Object.prototype.hasOwnProperty.call(incoming, rawKey) && !recordedKinds.has(kind)) {
          recordedKinds.add(kind);
          sensorStreamService.recordReading({
            deviceId: device.id,
            kind,
            value: v,
            source: 'device',
            sourceAt: receivedAt,
            trusted: messageMeta?.trustedDeviceIngress === true
              && messageMeta?.retained !== true
              && messageMeta?.duplicate !== true
              && messageMeta?.replayed !== true,
          });
        }
      }
    }
  } catch (_) { /* best-effort */ }

  if (affectsPresence && !wasConnected) {
    emitConnectionChange(device.id, true, {
      reason: 'report',
      transport: String(messageMeta?.transport || device.data?.transport || ''),
    });
  }

  // 若有差异则触发回调
  if (changed && state.dataChangeHandlers.length) {
    try {
      emitDeviceDataChange(device, changes, prevData, device.data);
    } catch (e) {
      logger.warn('Device', '触发数据变更回调失败');
    }
  }
}

// 把传输层「已连接」标记清成离线态。断连后这些字段若停在 true/旧值，
// 会和顶层 connected=false 互相矛盾，让接口看起来仍然在线。
// 返回是否真的改动过，供调用方决定要不要落盘。
function clearTransportConnectionFlags(device) {
  if (!device || !device.data || typeof device.data !== 'object') return false;
  let changed = false;
  if (device.data.ble_connected === true) {
    device.data.ble_connected = false;
    changed = true;
  }
  // rssi 是瞬时量，断连后留旧值同样有误导性。
  if (device.data.ble && typeof device.data.ble === 'object' && device.data.ble.rssi !== null) {
    device.data.ble.rssi = null;
    changed = true;
  }
  return changed;
}

function markDeviceOffline(deviceId) {
  const device = getDeviceById(deviceId);
  if (!device) return;
  // 注意不要只在 connected 为真时才清标记：已经处于
  // 「connected=false 但 ble_connected=true」错位状态的设备也必须被收敛，
  // 否则那份矛盾状态会一直留在接口里。
  const flagsChanged = clearTransportConnectionFlags(device);
  if (device.connected) {
    device.connected = false;
    saveDevices();
    emitConnectionChange(deviceId, false, { reason: 'report-timeout' });
    console.log(`设备 ${deviceId} 超过${state.DEVICE_OFFLINE_TIMEOUT/1000}秒未上报，已标记为离线`);
    return;
  }
  if (flagsChanged) saveDevices();
}

function checkDevicesOfflineStatus() {
  const currentTime = Date.now();
  state.devices.forEach(device => {
    if (device.connected && device.lastReport) {
      const timeSinceLastReport = currentTime - device.lastReport;
      if (timeSinceLastReport > state.DEVICE_OFFLINE_TIMEOUT) {
        markDeviceOffline(device.id);
      }
      return;
    }
    // 已经是 connected=false 却仍带着 ble_connected=true 的设备（例如进程重启前
    // 就已错位、或断连事件先于标记清理到达）在这里一并收敛，避免矛盾状态长期驻留。
    if (!device.connected && clearTransportConnectionFlags(device)) saveDevices();
  });
}

function startOfflineCheck() {
  if (state.offlineCheckInterval) {
    return; // 已经启动了
  }

  state.offlineCheckInterval = setInterval(() => {
    checkDevicesOfflineStatus();
  }, state.OFFLINE_CHECK_INTERVAL);
  if (typeof state.offlineCheckInterval.unref === 'function') state.offlineCheckInterval.unref();

  console.log(`离线检查循环已启动，每${state.OFFLINE_CHECK_INTERVAL/1000}秒检查一次`);
}

function stopOfflineCheck() {
  if (state.offlineCheckInterval) {
    clearInterval(state.offlineCheckInterval);
    state.offlineCheckInterval = null;
    console.log('离线检查循环已停止');
  }
}

function selectDevice(deviceId) {
  state.selectedDeviceId = deviceId;
}

function saveDevices() {
  if (deviceSaveTimer) {
    clearTimeout(deviceSaveTimer);
    deviceSaveTimer = null;
  }
  deviceSavePending = false;
  try {
    fileStorage.setItem('devices', JSON.stringify(state.devices));
    return true;
  } catch (error) {
    console.error('Failed to save devices to fileStorage:', error);
    return false;
  }
}

function scheduleDevicesSave() {
  deviceSavePending = true;
  if (deviceSaveTimer) return;
  deviceSaveTimer = setTimeout(() => {
    deviceSaveTimer = null;
    if (deviceSavePending) saveDevices();
  }, DEVICE_PERSIST_DEBOUNCE_MS);
  deviceSaveTimer.unref?.();
}

function flushPendingDeviceSave() {
  if (!deviceSavePending && !deviceSaveTimer) return false;
  return saveDevices();
}

function cleanup() {
  stopOfflineCheck();
  flushPendingDeviceSave();
}

// ====== 数据变更回调机制 ======
function deepEqual(a, b) {
  if (a === b) return true;
  if (a == null || b == null) return false;
  const ta = typeof a;
  const tb = typeof b;
  if (ta !== 'object' || tb !== 'object') return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch (_) {
    return false;
  }
}

function onDeviceDataChange(handler) {
  if (typeof handler !== 'function') return () => {};
  state.dataChangeHandlers.push(handler);
  logger.debug('Device', '设备数据变更回调已注册');
  return () => {
    const index = state.dataChangeHandlers.indexOf(handler);
    if (index >= 0) state.dataChangeHandlers.splice(index, 1);
  };
}

function emitDeviceDataReport(device, incomingData, nextData, receivedAt = Date.now(), messageMeta = {}) {
  if (!device?.id) return null;
  const deviceId = String(device.id);
  const sequence = (deviceDataReportSequences.get(deviceId) || 0) + 1;
  deviceDataReportSequences.set(deviceId, sequence);
  const report = {
    deviceId,
    sequence,
    receivedAt,
    incomingData: { ...(incomingData || {}) },
    nextData: { ...(nextData || {}) },
    message: { ...(messageMeta || {}) },
  };
  lastDeviceDataReports.set(deviceId, report);
  for (const handler of deviceDataReportHandlers) {
    try { handler(report); } catch (_) {}
  }
  return report;
}

function onDeviceDataReport(handler) {
  if (typeof handler !== 'function') return () => {};
  deviceDataReportHandlers.add(handler);
  return () => deviceDataReportHandlers.delete(handler);
}

function getDeviceDataReportCursor(deviceId) {
  return deviceDataReportSequences.get(String(deviceId || '')) || 0;
}

function getLastDeviceDataReport(deviceId) {
  const report = lastDeviceDataReports.get(String(deviceId || ''));
  if (!report) return null;
  return {
    ...report,
    incomingData: { ...(report.incomingData || {}) },
    nextData: { ...(report.nextData || {}) },
    message: { ...(report.message || {}) },
  };
}

function valuesMatch(actual, expected, tolerance = 0) {
  if (typeof expected === 'number' && Number.isFinite(expected)) {
    const number = Number(actual);
    return Number.isFinite(number) && Math.abs(number - expected) <= tolerance;
  }
  return actual === expected;
}

function stateMatchesExpected(actualState, expectedState, tolerance = 0) {
  return Object.entries(expectedState || {}).every(([key, expected]) => (
    Object.prototype.hasOwnProperty.call(actualState || {}, key)
      && valuesMatch(actualState[key], expected, tolerance)
  ));
}

function pickObservedState(actualState, expectedState) {
  return Object.fromEntries(
    Object.keys(expectedState || {}).map((key) => [key, actualState?.[key]]),
  );
}

function waitForDeviceState(deviceId, expectedState = {}, options = {}) {
  const normalizedDeviceId = String(deviceId || '').trim();
  const expected = { ...(expectedState || {}) };
  const expectedKeys = Object.keys(expected);
  if (!normalizedDeviceId || expectedKeys.length === 0) {
    const error = new Error('等待设备状态需要 deviceId 和至少一个目标字段');
    error.code = 'DEVICE_STATE_ACK_INVALID';
    error.status = 400;
    return Promise.reject(error);
  }

  const afterSequence = Math.max(0, Number(options.afterSequence) || 0);
  const timeoutMs = Math.max(50, Math.min(10000, Number(options.timeoutMs) || 1800));
  const tolerance = Math.max(0, Number(options.tolerance) || 0);
  const accumulateReports = options.accumulateReports === true;
  const acceptedMessageIds = new Set(
    (Array.isArray(options.acceptedMessageIds) ? options.acceptedMessageIds : [])
      .map((value) => Number(value))
      .filter((value) => Number.isSafeInteger(value) && value >= 0),
  );
  const expectedMessageKeys = new Map(
    Object.entries(options.expectedMessageKeys || {})
      .map(([msgId, key]) => [Number(msgId), String(key || '')])
      .filter(([msgId, key]) => Number.isSafeInteger(msgId) && msgId >= 0 && key.length > 0),
  );
  let lastObserved = null;
  let lastReported = null;
  let lastReportedFields = [];
  const explicitObserved = {};
  const explicitSequences = {};

  return new Promise((resolve, reject) => {
    let settled = false;
    let timer = null;

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      deviceDataReportHandlers.delete(handleReport);
      if (timer) clearTimeout(timer);
      fn(value);
    };

    const handleReport = (report) => {
      if (!report || report.deviceId !== normalizedDeviceId || report.sequence <= afterSequence) return;
      const reportMsgId = Number(report.message?.msgId);
      if (acceptedMessageIds.size > 0 && !acceptedMessageIds.has(reportMsgId)) return;
      const expectedMessageKey = expectedMessageKeys.get(reportMsgId);
      if (expectedMessageKey && report.message?.key !== expectedMessageKey) return;
      const incomingData = report.incomingData && typeof report.incomingData === 'object'
        ? report.incomingData
        : {};
      lastObserved = pickObservedState(report.nextData, expected);
      const incomingFields = expectedKeys.filter((key) => (
        Object.prototype.hasOwnProperty.call(incomingData, key)
      ));

      if (accumulateReports) {
        for (const key of incomingFields) {
          explicitObserved[key] = incomingData[key];
          explicitSequences[key] = report.sequence;
        }
        lastReported = pickObservedState(explicitObserved, expected);
        lastReportedFields = expectedKeys.filter((key) => (
          Object.prototype.hasOwnProperty.call(explicitObserved, key)
        ));
        if (lastReportedFields.length !== expectedKeys.length) return;
        if (!stateMatchesExpected(explicitObserved, expected, tolerance)) return;
      } else {
        lastReported = pickObservedState(incomingData, expected);
        lastReportedFields = incomingFields;
        if (!stateMatchesExpected(incomingData, expected, tolerance)) return;
      }

      finish(resolve, {
        deviceId: normalizedDeviceId,
        sequence: report.sequence,
        receivedAt: report.receivedAt,
        expected,
        observed: accumulateReports ? pickObservedState(explicitObserved, expected) : lastReported,
        explicitFields: [...expectedKeys],
        explicitSequences: accumulateReports ? { ...explicitSequences } : undefined,
        messageIds: acceptedMessageIds.size > 0 ? [...acceptedMessageIds] : undefined,
      });
    };

    deviceDataReportHandlers.add(handleReport);
    handleReport(lastDeviceDataReports.get(normalizedDeviceId));
    if (settled) return;

    timer = setTimeout(() => {
      const current = getDeviceById(normalizedDeviceId)?.data || {};
      const error = new Error(`设备 ${normalizedDeviceId} 未在 ${timeoutMs}ms 内回报目标状态`);
      error.code = 'DEVICE_STATE_ACK_TIMEOUT';
      error.status = 504;
      error.deviceId = normalizedDeviceId;
      error.expected = expected;
      error.observed = lastObserved || pickObservedState(current, expected);
      error.reported = lastReported;
      error.reportedFields = [...lastReportedFields];
      error.explicitSequences = { ...explicitSequences };
      error.messageIds = acceptedMessageIds.size > 0 ? [...acceptedMessageIds] : [];
      error.afterSequence = afterSequence;
      finish(reject, error);
    }, timeoutMs);
  });
}

// 原始消息监听（供 Bridge 等订阅，覆盖真实 MQTT 与虚拟设备注入两条来源）
const rawMessageHandlers = [];
function onDeviceRawMessage(handler) {
  if (typeof handler === 'function') rawMessageHandlers.push(handler);
}
function emitRawMessage(deviceId, payload) {
  for (const h of rawMessageHandlers) {
    try { h({ deviceId, payload }); } catch (_) {}
  }
}

function emitDeviceDataChange(device, changes, prevData, nextData) {
  for (const fn of state.dataChangeHandlers) {
    try {
      fn({ deviceId: device.id, device, changes, prevData, nextData });
    } catch (e) {
      logger.warn('Device', '设备数据变更回调执行错误');
    }
  }
}

// 可选：提供只读快照（避免外部直接修改内部 state）
function getStateSnapshot() {
  return {
    devices: JSON.parse(JSON.stringify(state.devices)),
    selectedDeviceId: state.selectedDeviceId,
    DEVICE_OFFLINE_TIMEOUT: state.DEVICE_OFFLINE_TIMEOUT,
    OFFLINE_CHECK_INTERVAL: state.OFFLINE_CHECK_INTERVAL,
  };
}

async function handleDeviceMessage(message) {
  try {
    // 支持 mqttClientService 的回调对象：{ topic, payload, text, packet }
    const topic = message?.topic;
    if (typeof topic !== 'string') return;

    // 检查是否是 dpub 设备主题格式: /dpub/XXXX
    const topicMatch = topic.match(/^\/dpub\/(.+)$/);
    if (!topicMatch) {
      // logger.debug('Device', '忽略非设备主题');
      return; // 不是设备topic，忽略
    }
    const deviceId = topicMatch[1];

    // 解析消息内容（优先使用 text，其次 payload Buffer）
    let payloadObj;
    const rawText = typeof message?.text === 'string' ? message.text : (message?.payload ? message.payload.toString('utf8') : '');
    try {
      payloadObj = JSON.parse(rawText);
    } catch (e) {
      logger.error('Device', `解析MQTT消息失败: ${e?.message || e}`);
      return;
    }

    // Only the local ingress envelope decides provenance. Payload fields cannot
    // turn a virtual or unknown source into a physical MQTT/BLE report.
    const requestedTransport = String(message?.transport || '').trim().toLowerCase();
    const ingressTransport = ['mqtt', 'ble', 'virtual', 'mock', 'websocket', 'http'].includes(requestedTransport)
      ? requestedTransport
      : 'unknown';
    const trustedDeviceIngress = message?.trustedDeviceIngress === true
      && (ingressTransport === 'mqtt' || ingressTransport === 'ble');
    const connectionSource = ingressTransport === 'ble'
      ? 'local-ble'
      : ingressTransport === 'mqtt'
        ? 'mqtt'
        : ingressTransport;
    const connectionPatch = {
      transport: ingressTransport,
      connection_source: connectionSource,
      virtual: ingressTransport === 'virtual' || ingressTransport === 'mock',
    };

    // Retained and replayed MQTT frames are historical delivery artifacts, not
    // authoritative device state. Drop them before creation, merge, or broadcast.
    if (
      ingressTransport === 'mqtt'
      && (
        message?.packet?.retain === true
        || message?.packet?.dup === true
        || message?.replayed === true
      )
    ) {
      logger.debug('Device', '忽略 MQTT 保留、重复或重放帧');
      return;
    }

    // 检查设备是否已存在
    let device = getDeviceById(deviceId);

    if (
      (ingressTransport === 'virtual' || ingressTransport === 'mock')
      && device
      && device.data?.virtual !== true
    ) {
      logger.warn('Device', `忽略与实体设备 ID 冲突的虚拟消息: ${deviceId}`);
      return;
    }

    if (!device) {
      // 设备不存在，自动添加（仅在 report 消息时添加）
      if (payloadObj.method === 'report') {
        const devType = payloadObj.device_type || 'base';
        const deviceData = {
          id: deviceId,
          name: `${getDeviceTypeName(devType)}-${String(deviceId).slice(-4)}`,
          type: devType,
        };
        addDevice(deviceData);
        logger.info('Device', '自动添加设备');
        device = getDeviceById(deviceId);
      } else {
        // 非 report 消息且设备不存在
        return;
      }
    }

    // 对于 report 消息：按原样合并数据（移除 method）
    const messageMeta = {
      method: String(payloadObj.method || ''),
      msgId: Number.isSafeInteger(Number(payloadObj.msg_id)) ? Number(payloadObj.msg_id) : undefined,
      transport: ingressTransport,
      ingressSource: String(message?.ingressSource || ''),
      trustedDeviceIngress,
      connectionEpoch: Math.max(0, Number(message?.connectionEpoch) || 0),
      retained: message?.packet?.retain === true,
      duplicate: message?.packet?.dup === true,
      replayed: message?.replayed === true,
      qos: Number.isFinite(Number(message?.packet?.qos)) ? Number(message.packet.qos) : undefined,
      packetMessageId: Number.isSafeInteger(Number(message?.packet?.messageId))
        ? Number(message.packet.messageId)
        : undefined,
      affectsPresence: message?.packet?.retain !== true
        && message?.packet?.dup !== true
        && message?.replayed !== true
        && (
        trustedDeviceIngress
        || ingressTransport === 'virtual'
        || ingressTransport === 'mock'
      ),
    };

    if (payloadObj.method === 'report') {
      const updateData = { ...payloadObj, ...connectionPatch };
      delete updateData.method; // 移除 method 字段
      delete updateData.msg_id;
      updateDeviceData(deviceId, updateData, messageMeta);
    } else if (payloadObj.method === 'ota_status') {
      firmwareOtaService.recordOtaStatus(deviceId, payloadObj);
    } else if (payloadObj.method === 'update') {
      // 对于 update 消息：仅按 key/value 更新对应属性
      const { key, value } = payloadObj || {};
      if (typeof key === 'string' && key.length > 0) {
        updateDeviceData(deviceId, { [key]: value, ...connectionPatch }, { ...messageMeta, key });
      } else {
        const updateData = { ...payloadObj, ...connectionPatch };
        delete updateData.method; // 移除 method 字段
        delete updateData.msg_id;
        updateDeviceData(deviceId, updateData, messageMeta);
      }
    }
    // report/update 已在 updateDeviceData 中更新；其它设备消息仍维持在线时间。
    if (
      device
      && messageMeta.affectsPresence
      && payloadObj.method !== 'report'
      && payloadObj.method !== 'update'
    ) {
      device.lastReport = Date.now();
      if (!device.connected) {
        logger.info('Device', '设备已连接');
        device.connected = true;
      }
      scheduleDevicesSave();
    }
    // 向原始消息订阅者广播（Bridge 用于 onMessage / 消息类能力事件）
    emitRawMessage(deviceId, payloadObj);
  } catch (error) {
    logger.error('Device', '处理设备消息失败');
  }
}
// ====== API 适配器与业务方法（供路由层调用） ======
function toApiDevice(device) {
  if (!device) return null;
  const last = device.lastReport ? new Date(device.lastReport).toISOString() : null;
  const nickname = nicknameService.getNickname(device.id);
  return {
    id: device.id,
    name: device.name,
    nickname: nickname,
    type: device.type,
    connected: !!device.connected,
    lastReport: last,
    data: device.data || {},
  };
}

function listDevicesForApi() {
  return state.devices.map(d => toApiDevice(d));
}

function getDeviceForApi(id) {
  const dev = getDeviceById(id);
  return dev ? toApiDevice(dev) : null;
}

function updateDeviceMeta(id, patch = {}) {
  const dev = getDeviceById(id);
  if (!dev) return null;
  if (typeof patch.name === 'string') {
    dev.name = patch.name;
  }
  saveDevices();
  return dev;
}

function tryPublishViaBle(deviceId, message) {
  try {
    const bleService = require('./cunzhiBleService');
    if (bleService && bleService.canHandleDevice(deviceId)) {
      return bleService.publishDeviceMessage(deviceId, message);
    }
  } catch (error) {
    if (error?.code) throw error;
  }
  return null;
}

function isLocalBleShadowDevice(device) {
  return !!(
    device &&
    device.data &&
    (device.data.transport === 'ble' || device.data.connection_source === 'local-ble')
  );
}

function publishViaMqtt(deviceId, message) {
  const topic = `/drecv/${deviceId}`;
  mqttClient.publish(topic, message);
  return { ok: true, topic, message, transport: 'mqtt' };
}

function publishToDevice(deviceId, message, options = {}) {
  if (String(options.transport || '').trim().toLowerCase() === 'mqtt') {
    return publishViaMqtt(deviceId, message);
  }
  const device = getDeviceById(deviceId);
  const bleResult = tryPublishViaBle(deviceId, message);
  if (bleResult) return bleResult;
  if (isLocalBleShadowDevice(device)) {
    const error = new Error('BLE 设备当前未连接，已阻止回退到错误的 MQTT 设备 ID');
    error.code = 'BLE_DEVICE_OFFLINE';
    error.status = 503;
    throw error;
  }
  return publishViaMqtt(deviceId, message);
}

function notifyDeviceUpdate(id, patch = {}) {
  const runtimePatch = { ...patch };
  delete runtimePatch.name;
  const payload = { method: 'update', ...runtimePatch };
  if (Object.keys(runtimePatch).length === 0) {
    return { ok: true, skipped: true, message: payload };
  }
  return dispatchDeviceMessage(id, payload);
}

function publishDeviceAction(id, action, payload = {}) {
  const message = { method: 'action', action, ...payload };
  return dispatchDeviceMessage(id, message);
}

function publishDeviceMessage(id, message = {}) {
  return dispatchDeviceMessage(id, message || {});
}

function dispatchDeviceMessage(deviceId, message = {}) {
  const events = rawMessageActuatorEvents(deviceId, message);
  guardOutputStarts(events);
  const result = publishToDevice(deviceId, message);
  emitActuatorCommands(events);
  return result;
}

function nextDeviceReadbackMessageId() {
  deviceReadbackMsgId = (deviceReadbackMsgId + 1) % 2000000000;
  if (deviceReadbackMsgId <= 0) deviceReadbackMsgId = 1;
  return deviceReadbackMsgId;
}

function probeMqttDeviceExistence(deviceId, options = {}) {
  const normalizedDeviceId = String(deviceId || '').trim();
  if (!normalizedDeviceId) {
    const error = new Error('MQTT 探测需要设备 ID');
    error.code = 'DEVICE_PROBE_INVALID';
    error.status = 400;
    return Promise.reject(error);
  }

  const timeoutMs = Math.max(1000, Math.min(15000, Number(options.timeoutMs) || 5000));
  const afterSequence = Math.max(0, getDeviceDataReportCursor(normalizedDeviceId));
  const msgId = nextDeviceReadbackMessageId();
  const probeKey = 'report_delay_ms';

  return new Promise((resolve, reject) => {
    let timer = null;
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      deviceDataReportHandlers.delete(handleReport);
      if (timer) clearTimeout(timer);
      fn(value);
    };

    const handleReport = (report) => {
      const message = report?.message || {};
      if (!report || report.deviceId !== normalizedDeviceId || report.sequence <= afterSequence) return;
      if (Number(message.msgId) !== msgId) return;
      if (message.transport !== 'mqtt' || message.trustedDeviceIngress !== true) return;
      if (message.retained === true || message.duplicate === true || message.replayed === true) return;

      const device = getDeviceById(normalizedDeviceId);
      finish(resolve, {
        ok: true,
        found: true,
        device: device ? toApiDevice(device) : null,
        msgId,
        sequence: report.sequence,
        receivedAt: report.receivedAt,
      });
    };

    deviceDataReportHandlers.add(handleReport);
    // Also check if device already exists (was auto-registered between call and now)
    const existing = getDeviceById(normalizedDeviceId);
    if (existing) {
      finish(resolve, {
        ok: true,
        found: true,
        device: toApiDevice(existing),
        msgId,
        sequence: getDeviceDataReportCursor(normalizedDeviceId),
        receivedAt: Date.now(),
      });
      return;
    }

    timer = setTimeout(() => {
      finish(resolve, {
        ok: true,
        found: false,
        msgId,
        deviceId: normalizedDeviceId,
        timeoutMs,
      });
    }, timeoutMs);

    try {
      publishViaMqtt(normalizedDeviceId, {
        method: 'get',
        key: probeKey,
        msg_id: msgId,
      });
    } catch (error) {
      finish(reject, error);
    }
  });
}

function probeDeviceProperty(deviceId, key = 'report_delay_ms', options = {}) {
  const normalizedDeviceId = String(deviceId || '').trim();
  const normalizedKey = String(key || '').trim();
  if (!normalizedDeviceId || !normalizedKey) {
    const error = new Error('设备活性探测需要 deviceId 和属性名');
    error.code = 'DEVICE_PROBE_INVALID';
    error.status = 400;
    return Promise.reject(error);
  }

  const timeoutMs = Math.max(50, Math.min(5000, Number(options.timeoutMs) || 1200));
  const afterSequence = Math.max(
    getDeviceDataReportCursor(normalizedDeviceId),
    Number(options.afterSequence) || 0,
  );
  const expectedEpoch = Math.max(0, Number(options.connectionEpoch) || 0);
  const msgId = nextDeviceReadbackMessageId();

  return new Promise((resolve, reject) => {
    let timer = null;
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      deviceDataReportHandlers.delete(handleReport);
      if (timer) clearTimeout(timer);
      fn(value);
    };
    const handleReport = (report) => {
      const message = report?.message || {};
      if (!report || report.deviceId !== normalizedDeviceId || report.sequence <= afterSequence) return;
      if (Number(message.msgId) !== msgId || message.key !== normalizedKey) return;
      if (message.transport !== 'mqtt' || message.trustedDeviceIngress !== true) return;
      if (message.retained === true || message.duplicate === true || message.replayed === true) return;
      if (expectedEpoch && Number(message.connectionEpoch) !== expectedEpoch) return;
      if (!Object.prototype.hasOwnProperty.call(report.incomingData || {}, normalizedKey)) return;
      finish(resolve, {
        deviceId: normalizedDeviceId,
        key: normalizedKey,
        value: report.incomingData[normalizedKey],
        msgId,
        sequence: report.sequence,
        receivedAt: report.receivedAt,
        message: { ...message },
      });
    };

    deviceDataReportHandlers.add(handleReport);
    timer = setTimeout(() => {
      const error = new Error(`设备 ${normalizedDeviceId} 未回应本轮 MQTT 活性探测`);
      error.code = 'DEVICE_PROBE_TIMEOUT';
      error.status = 504;
      error.deviceId = normalizedDeviceId;
      error.key = normalizedKey;
      error.msgId = msgId;
      finish(reject, error);
    }, timeoutMs);

    try {
      publishToDevice(normalizedDeviceId, {
        method: 'get',
        key: normalizedKey,
        msg_id: msgId,
      }, { transport: 'mqtt' });
    } catch (error) {
      finish(reject, error);
    }
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readBackDeviceState(deviceId, expectedState = {}, options = {}) {
  const normalizedDeviceId = String(deviceId || '').trim();
  const expected = { ...(expectedState || {}) };
  const keys = [...new Set(Object.keys(expected).filter(Boolean))];
  if (!normalizedDeviceId || keys.length === 0) {
    const error = new Error('主动读回需要 deviceId 和至少一个目标字段');
    error.code = 'DEVICE_READBACK_INVALID';
    error.status = 400;
    throw error;
  }

  const totalTimeoutMs = Math.max(100, Math.min(10000, Number(options.timeoutMs) || 1800));
  const requestedSettleMs = Math.max(0, Math.min(1000, Number(options.settleMs) || 0));
  const settleMs = Math.min(requestedSettleMs, totalTimeoutMs - 50);
  const waitTimeoutMs = Math.max(50, totalTimeoutMs - settleMs);
  const afterSequence = Math.max(0, Number(options.afterSequence) || 0);
  if (settleMs > 0) await delay(settleMs);

  const requests = keys.map((key) => ({
    key,
    msgId: nextDeviceReadbackMessageId(),
  }));
  const pending = waitForDeviceState(normalizedDeviceId, expected, {
    afterSequence,
    timeoutMs: waitTimeoutMs,
    tolerance: options.tolerance,
    accumulateReports: true,
    acceptedMessageIds: requests.map((request) => request.msgId),
    expectedMessageKeys: Object.fromEntries(requests.map((request) => [request.msgId, request.key])),
  });
  const deliveries = [];
  const publishErrors = [];

  for (const request of requests) {
    try {
      deliveries.push(publishToDevice(normalizedDeviceId, {
        method: 'get',
        key: request.key,
        msg_id: request.msgId,
      }));
    } catch (error) {
      publishErrors.push({
        key: request.key,
        msgId: request.msgId,
        code: error?.code || 'DEVICE_READBACK_DISPATCH_FAILED',
        error: error?.message || String(error),
      });
    }
  }

  try {
    const applied = await pending;
    return {
      ...applied,
      readback: {
        settleMs,
        waitTimeoutMs,
        requests,
        deliveryCount: deliveries.length,
        publishErrors,
      },
    };
  } catch (error) {
    error.readback = {
      settleMs,
      waitTimeoutMs,
      requests,
      deliveryCount: deliveries.length,
      publishErrors,
    };
    throw error;
  }
}

function deleteDeviceById(id) {
  const before = state.devices.length;
  removeDevice(id);
  const after = state.devices.length;
  return after < before;
}

function clearDevices() {
  clearAllDevices();
  return true;
}

function getDeviceTypesForApi() {
  return { ...state.deviceTypeMap };
}

// ====== 设备操作相关功能 ======
function devicePublishFn(deviceId, message) {
  return dispatchDeviceMessage(deviceId, message);
}

function createDispatchTracer() {
  const deliveries = [];
  return {
    publish(deviceId, message) {
      const delivery = devicePublishFn(deviceId, message);
      if (delivery) deliveries.push(delivery);
      return delivery;
    },
    summary() {
      const transports = [...new Set(deliveries.map((delivery) => delivery?.transport).filter(Boolean))];
      return {
        transport: transports.length === 1 ? transports[0] : (transports.length ? transports.join('+') : 'unknown'),
        deliveryCount: deliveries.length,
      };
    },
  };
}

function executeDeviceOperation(deviceId, operationKey, params = {}) {
  const device = getDeviceById(deviceId);
  if (!device) {
    const error = new Error('设备不存在');
    error.code = 'DEVICE_NOT_FOUND';
    throw error;
  }
  const deviceType = deviceRegistry.getDeviceType(device.type);
  try {
    const trace = createDispatchTracer();
    deviceType.invokeOperation(deviceId, operationKey, params, trace.publish);
    return { success: true, message: '操作执行成功', ...trace.summary() };
  } catch (error) {
    const wrappedError = new Error(`操作执行失败: ${error.message}`);
    wrappedError.code = error.code || 'OPERATION_FAILED';
    throw wrappedError;
  }
}

function invokeDeviceCapability(deviceId, capabilityKey, actionName, input = {}) {
  const device = getDeviceById(deviceId);
  if (!device) {
    const error = new Error('设备不存在');
    error.code = 'DEVICE_NOT_FOUND';
    throw error;
  }
  const deviceType = deviceRegistry.getDeviceType(device.type);
  const trace = createDispatchTracer();
  deviceType.invokeCapability(deviceId, capabilityKey, actionName, input || {}, trace.publish);
  return { ok: true, ...trace.summary() };
}

function invokeDeviceClose(deviceId) {
  const device = getDeviceById(deviceId);
  if (!device) return;
  const deviceType = deviceRegistry.getDeviceType(device.type);
  try {
    deviceType.invokeClose(deviceId, devicePublishFn);
  } catch (_) {}
}

// 获取设备类型配置
function getDeviceTypeConfigForApi(type) {
  return getDeviceTypeConfig(type);
}

function deviceHasOperations(deviceId) {
  const device = getDeviceById(deviceId);
  return device ? hasOperations(device.type) : false;
}

function deviceHasCapabilities(deviceId, capabilities = []) {
  const device = getDeviceById(deviceId);
  return device ? deviceRegistry.hasCapabilities(device.type, capabilities) : false;
}

module.exports = {
  // 状态与快照
  state,
  getStateSnapshot,
  // Getter 对应
  getDeviceById,
  connectedDevices,
  disconnectedDevices,
  // Actions 对应
  initDeviceList,
  addDevice,
  removeDevice,
  clearAllDevices,
  updateDeviceData,
  markDeviceOffline,
  checkDevicesOfflineStatus,
  startOfflineCheck,
  stopOfflineCheck,
  selectDevice,
  saveDevices,
  flushPendingDeviceSave,
  cleanup,
  // 数据变更回调
  onDeviceDataChange,
  onDeviceDataReport,
  onDeviceRawMessage,
  onActuatorCommand,
  onConnectionChange,
  setOutputStartGuard,
  getExpectedSafetySensorKinds,
  getDeviceDataReportCursor,
  getLastDeviceDataReport,
  waitForDeviceState,
  readBackDeviceState,
  probeDeviceProperty,
  // 新增：MQTT消息处理
  handleDeviceMessage,
  // MQTT 设备探测
  probeMqttDeviceExistence,
  nextDeviceReadbackMessageId,
  // API 适配器与业务方法
  toApiDevice,
  listDevicesForApi,
  getDeviceForApi,
  updateDeviceMeta,
  notifyDeviceUpdate,
  publishDeviceAction,
  publishDeviceMessage,
  deleteDeviceById,
  clearDevices,
  getDeviceTypesForApi,
  // 设备操作和监控数据相关
  executeDeviceOperation,
  invokeDeviceCapability,
  invokeDeviceClose,
  devicePublishFn,
  getDeviceTypeConfigForApi,
  deviceHasOperations,
  deviceHasCapabilities,
}
