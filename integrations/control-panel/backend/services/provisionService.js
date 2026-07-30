const { spawn } = require('child_process');
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');

const bleService = require('./cunzhiBleService');
const deviceService = require('./deviceService');
const mdnsService = require('./mdnsService');
const mqttService = require('./mqttService');
const mqttClientService = require('./mqttClientService');
const networkService = require('./networkService');
const fileStorage = require('../utils/fileStorage');

const DEFAULT_SCAN_TIMEOUT = 4;
const MIN_SCAN_TIMEOUT = 1;
const MAX_SCAN_TIMEOUT = 15;
const DEFAULT_CONNECT_TIMEOUT = 45;
const MIN_CONNECT_TIMEOUT = 10;
const MAX_CONNECT_TIMEOUT = 120;
const DEFAULT_MQTT_PORT = 1883;
const DEFAULT_MQTT_ONLINE_WAIT_MS = 45_000;
const DEFAULT_MQTT_RECHECK_WAIT_MS = 8_000;
const MAX_MQTT_RECHECK_WAIT_MS = 30_000;
const MQTT_ONLINE_POLL_MS = 1_000;
const MQTT_LIVENESS_PROBE_TIMEOUT_MS = 1_200;
const MQTT_LIVENESS_PROBE_KEY = 'report_delay_ms';
const DEVICE_BINDINGS_KEY = 'provision_device_bindings';

const state = {
  sessions: new Map(),
  lastScan: null,
  bindings: new Map(),
  bindingsLoaded: false,
  activeApplications: new Set(),
  activeDeviceApplications: new Map(),
  activeRuntimeApplication: '',
};

function iso(value) {
  return value ? new Date(value).toISOString() : null;
}

function clampScanTimeout(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_SCAN_TIMEOUT;
  return Math.max(MIN_SCAN_TIMEOUT, Math.min(MAX_SCAN_TIMEOUT, number));
}

function clampConnectTimeout(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_CONNECT_TIMEOUT;
  return Math.max(MIN_CONNECT_TIMEOUT, Math.min(MAX_CONNECT_TIMEOUT, number));
}

function clampMqttRecheckWait(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_MQTT_RECHECK_WAIT_MS;
  return Math.max(0, Math.min(MAX_MQTT_RECHECK_WAIT_MS, number));
}

function normalizeString(value) {
  return String(value || '').trim();
}

function normalizePort(value) {
  const port = Number(value);
  if (!Number.isFinite(port)) return DEFAULT_MQTT_PORT;
  return Math.max(1, Math.min(65535, Math.round(port)));
}

function validateBrokerEndpoint(input = {}) {
  const protocol = normalizeString(input.protocol || 'mqtt').toLowerCase();
  const host = normalizeString(input.host);
  const port = normalizePort(input.port);

  if (protocol !== 'mqtt') {
    const error = new Error('当前设备首配仅支持 mqtt:// Broker 地址');
    error.code = 'PROVISION_INVALID_INPUT';
    error.status = 400;
    throw error;
  }
  if (!host || /[\s/@?#]/.test(host) || host.includes('://')) {
    const error = new Error('MQTT 主机地址无效');
    error.code = 'PROVISION_INVALID_INPUT';
    error.status = 400;
    throw error;
  }

  return { protocol, host, port };
}

function brokerEndpointUri(broker = {}) {
  return `${broker.protocol}://${broker.host}:${broker.port}`;
}

function maskSecret(value) {
  const text = String(value || '');
  return {
    set: text.length > 0,
    length: text.length,
  };
}

function parseBrokerUrl(url) {
  try {
    return new URL(url);
  } catch (_) {
    return null;
  }
}

function deriveBrokerRecommendation(ips = [], brokerStatus = {}, clientStatus = {}) {
  const clientUrl = parseBrokerUrl(clientStatus.url);
  const clientHost = clientUrl?.hostname || '';
  const clientPort = normalizePort(clientUrl?.port || brokerStatus.port || DEFAULT_MQTT_PORT);
  const lanIp = Array.isArray(ips) && ips.length > 0 ? ips[0].ip : '';
  const canReuseClientHost = clientHost && clientHost !== '127.0.0.1' && clientHost !== 'localhost';
  const host = canReuseClientHost ? clientHost : (lanIp || clientHost || '127.0.0.1');

  return {
    protocol: clientUrl?.protocol?.replace(':', '') || 'mqtt',
    host,
    port: clientPort,
    source: canReuseClientHost ? 'mqtt-client-url' : (lanIp ? 'network-interface' : 'fallback'),
    note: lanIp
      ? '推荐让设备连接本机局域网 IP 上的 MQTT Broker。'
      : '未解析到可用局域网 IPv4，当前只能回退到本机地址。',
  };
}

function getProvisionRuntimeConfig() {
  const bridgeRuntime = bleService.getBridgeRuntimeConfig();
  const isPackaged = !!process.resourcesPath && process.env.NODE_ENV !== 'development';
  const scriptPath = isPackaged
    ? path.join(process.resourcesPath, 'inner-tools', 'cunzhi01_blufi_provision.py')
    : path.resolve(__dirname, '..', 'inner-tools', 'cunzhi01_blufi_provision.py');

  return {
    enabled: !!bridgeRuntime.enabled,
    pythonBin: bridgeRuntime.pythonBin,
    scriptPath,
    available: !!bridgeRuntime.enabled && !!bridgeRuntime.pythonBin && fs.existsSync(scriptPath),
  };
}

function toProvisionDevice(device = {}, source = 'ble-bridge') {
  const normalized = {
    deviceId: normalizeString(device.deviceId || device.device_id),
    deviceType: normalizeString(device.deviceType || device.device_type || 'CUNZHI01'),
    bleName: normalizeString(device.bleName || device.ble_name),
    bleAddress: normalizeString(device.bleAddress || device.ble_address),
  };
  const binding = getDeviceBinding(normalized);
  return {
    ...normalized,
    rssi: Number.isFinite(device.rssi) ? device.rssi : null,
    connected: device.connected !== undefined ? !!device.connected : true,
    source,
    mqttDeviceId: binding?.mqttDeviceId || '',
  };
}

function normalizeUpper(value) {
  return normalizeString(value).toUpperCase();
}

function isPlaceholderDeviceId(deviceId, deviceType) {
  const id = normalizeUpper(deviceId);
  const type = normalizeUpper(deviceType);
  if (!id) return true;
  return !!type && id === type;
}

function normalizeBleAddress(value) {
  const address = normalizeString(value).toUpperCase();
  const compact = address.replace(/[:-]/g, '');
  return /^(?:[0-9A-F]{2}){3,8}$/.test(compact) ? compact : address;
}

function bindingKey(device = {}) {
  const bleAddress = normalizeBleAddress(device.bleAddress || device.ble_address);
  if (bleAddress) return `ble:${bleAddress}`;
  const deviceId = normalizeString(device.deviceId || device.device_id || device.bleDeviceId);
  const deviceType = normalizeString(device.deviceType || device.device_type);
  if (deviceId && !isPlaceholderDeviceId(deviceId, deviceType)) return `id:${normalizeUpper(deviceId)}`;
  return '';
}

function operationDeviceKey(device = {}) {
  const stableKey = bindingKey(device);
  if (stableKey) return stableKey;
  const deviceId = normalizeUpper(device.deviceId || device.device_id || device.bleDeviceId);
  const deviceType = normalizeUpper(device.deviceType || device.device_type);
  return deviceId || deviceType
    ? `unresolved:${deviceType || 'UNKNOWN'}:${deviceId || 'UNKNOWN'}`
    : '';
}

function loadBindings() {
  if (state.bindingsLoaded) return;
  state.bindingsLoaded = true;
  state.bindings.clear();
  try {
    const parsed = JSON.parse(fileStorage.getItem(DEVICE_BINDINGS_KEY) || '{}');
    for (const record of Array.isArray(parsed?.items) ? parsed.items : []) {
      const key = bindingKey(record);
      const mqttDeviceId = normalizeString(record?.mqttDeviceId);
      if (!key || !mqttDeviceId) continue;
      state.bindings.set(key, {
        bleAddress: normalizeBleAddress(record.bleAddress),
        bleDeviceId: normalizeString(record.bleDeviceId),
        deviceType: normalizeString(record.deviceType),
        mqttDeviceId,
        source: normalizeString(record.source) || 'local-binding',
        updatedAt: toTimestamp(record.updatedAt) || Date.now(),
      });
    }
  } catch (_) {}
}

function getDeviceBinding(device = {}) {
  loadBindings();
  const key = bindingKey(device);
  return key ? state.bindings.get(key) || null : null;
}

function saveDeviceBinding(device = {}, mqttDeviceId, source = 'fresh-mqtt-report') {
  const key = bindingKey(device);
  const normalizedMqttId = normalizeString(mqttDeviceId);
  if (!key || !normalizedMqttId) return null;
  loadBindings();
  const record = {
    bleAddress: normalizeBleAddress(device.bleAddress || device.ble_address),
    bleDeviceId: normalizeString(device.deviceId || device.device_id),
    deviceType: normalizeString(device.deviceType || device.device_type),
    mqttDeviceId: normalizedMqttId,
    source,
    updatedAt: Date.now(),
  };
  const nextBindings = new Map(state.bindings);
  nextBindings.set(key, record);
  try {
    fileStorage.setItem(DEVICE_BINDINGS_KEY, JSON.stringify({
      version: 1,
      items: Array.from(nextBindings.values()),
      updatedAt: Date.now(),
    }, null, 2));
  } catch (cause) {
    const error = new Error('设备已通过 MQTT 上线，但本机未能保存设备绑定，请释放磁盘空间或检查数据目录后重试');
    error.code = 'PROVISION_BINDING_PERSIST_FAILED';
    error.status = 500;
    error.cause = cause;
    throw error;
  }
  state.bindings = nextBindings;
  return record;
}

function toTimestamp(value) {
  if (!value) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

function isBleBackedDevice(device = {}) {
  const transport = normalizeString(device?.data?.transport).toLowerCase();
  const source = normalizeString(device?.data?.connection_source).toLowerCase();
  return transport === 'ble' || source === 'local-ble';
}

function deviceTransport(device = {}) {
  const data = device?.data && typeof device.data === 'object' ? device.data : {};
  if (data.virtual === true || device?.isVirtual === true) return 'virtual';
  const explicit = normalizeString(data.transport || data.connection_source || data.protocol).toLowerCase();
  if (explicit === 'local-ble' || explicit === 'ble-shadow') return 'ble';
  if (explicit) return explicit;
  // Persisted native records created before transport tagging are MQTT records.
  return device?.lastReport ? 'mqtt' : 'unknown';
}

function isMqttBackedDevice(device = {}) {
  return !isBleBackedDevice(device) && deviceTransport(device) === 'mqtt';
}

function listDevicesSnapshot() {
  if (typeof deviceService.listDevicesForApi === 'function') {
    return deviceService.listDevicesForApi();
  }
  const stateDevices = Array.isArray(deviceService?.state?.devices) ? deviceService.state.devices : [];
  return stateDevices.map((device) => deviceService.toApiDevice ? deviceService.toApiDevice(device) : device);
}

function getLastIngressReport(deviceId) {
  if (typeof deviceService.getLastDeviceDataReport !== 'function') return null;
  return deviceService.getLastDeviceDataReport(deviceId);
}

function isTrustedMqttReport(report = {}, options = {}) {
  const baselineSequence = Math.max(0, Number(options.baselineSequence) || 0);
  const sinceTs = Math.max(0, Number(options.sinceTs) || 0);
  const connectionEpoch = Math.max(0, Number(options.connectionEpoch) || 0);
  return !!(
    report
    && Number(report.sequence) > baselineSequence
    && Number(report.receivedAt) >= sinceTs
    && normalizeString(report?.message?.transport).toLowerCase() === 'mqtt'
    && report?.message?.trustedDeviceIngress === true
    && report?.message?.retained !== true
    && report?.message?.duplicate !== true
    && report?.message?.replayed !== true
    && (!connectionEpoch || Number(report?.message?.connectionEpoch) === connectionEpoch)
  );
}

function isMqttRuntimeOnline(device = {}) {
  const clientStatus = mqttClientService.status();
  if (!device?.connected || !clientStatus?.connected) return false;
  const report = getLastIngressReport(device.id);
  const offlineTimeout = Math.max(1_000, Number(deviceService?.state?.DEVICE_OFFLINE_TIMEOUT) || 60_000);
  return isTrustedMqttReport(report, {
    baselineSequence: Math.max(0, Number(report?.sequence) - 1),
    sinceTs: Date.now() - offlineTimeout,
    connectionEpoch: clientStatus.connectionEpoch,
  });
}

function toMqttCandidate(device = {}) {
  return {
    id: normalizeString(device.id),
    name: normalizeString(device.nickname || device.name),
    type: normalizeString(device.type),
    protocol: 'mqtt',
    connected: isMqttRuntimeOnline(device),
    lastReport: iso(toTimestamp(device.lastReport)),
  };
}

function listMqttCandidates(deviceType = '') {
  const expectedType = normalizeUpper(deviceType);
  return listDevicesSnapshot()
    .filter(isMqttBackedDevice)
    .filter((device) => !expectedType || normalizeUpper(device.type) === expectedType)
    .map(toMqttCandidate)
    .filter((device) => !!device.id)
    .sort((a, b) => toTimestamp(b.lastReport) - toTimestamp(a.lastReport));
}

function findDiscoveredDevice(deviceId) {
  const expectedId = normalizeUpper(deviceId);
  if (!expectedId) return null;
  return listDevicesSnapshot().find((device) => normalizeUpper(device.id) === expectedId) || null;
}

function findMqttCandidate(mqttDeviceId) {
  const expectedId = normalizeUpper(mqttDeviceId);
  if (!expectedId) return null;
  return listMqttCandidates().find((device) => normalizeUpper(device.id) === expectedId) || null;
}

function assertMqttTargetCompatible(device = {}, mqttDeviceId) {
  const normalizedId = normalizeString(mqttDeviceId);
  if (!normalizedId) return null;

  const discovered = findDiscoveredDevice(normalizedId);
  const candidate = findMqttCandidate(normalizedId);
  const binding = getDeviceBinding(device);
  const isSavedBinding = normalizeUpper(binding?.mqttDeviceId) === normalizeUpper(normalizedId);

  if (discovered && !isMqttBackedDevice(discovered)) {
    const protocol = deviceTransport(discovered);
    const error = new Error(`所选设备当前使用 ${protocol || '未知'} 链路，不属于 MQTT 接入`);
    error.code = 'PROVISION_MQTT_TARGET_INCOMPATIBLE';
    error.status = 409;
    throw error;
  }
  if (!candidate && !isSavedBinding) {
    const error = new Error('未在已发现的 MQTT 设备中找到该目标，请刷新设备列表后重试');
    error.code = 'PROVISION_MQTT_TARGET_NOT_FOUND';
    error.status = 404;
    throw error;
  }
  if (candidate && normalizeUpper(candidate.type) !== normalizeUpper(device.deviceType)) {
    const error = new Error(`所选设备型号 ${candidate.type || '未知'} 与当前 ${device.deviceType || '设备'} 不兼容`);
    error.code = 'PROVISION_MQTT_TARGET_INCOMPATIBLE';
    error.status = 409;
    throw error;
  }
  return candidate;
}

function updateSessionStage(session) {
  if (!session.wifi?.ssid) {
    session.stage = 'awaiting_wifi';
    return;
  }
  session.stage = 'ready_to_apply';
}

function sanitizeSession(session) {
  const applyRuntime = getProvisionRuntimeConfig();
  return {
    id: session.id,
    stage: session.stage,
    transport: session.transport,
    mqttTargetMode: session.mqttTargetMode || 'auto',
    createdAt: iso(session.createdAt),
    updatedAt: iso(session.updatedAt),
    device: { ...session.device },
    wifi: session.wifi ? {
      ssid: session.wifi.ssid,
      password: maskSecret(session.wifi.password),
    } : null,
    broker: session.broker ? {
      protocol: session.broker.protocol,
      host: session.broker.host,
      port: session.broker.port,
    } : null,
    apply: {
      supported: !!applyRuntime.available,
      lastAttemptAt: iso(session.apply?.lastAttemptAt),
      provisionedAt: iso(session.apply?.provisionedAt),
      lastError: session.apply?.lastError || null,
      lastResult: session.apply?.lastResult || null,
    },
    nextAction: session.stage === 'awaiting_wifi'
      ? 'wifi'
      : session.stage === 'completed'
        ? 'done'
        : session.stage === 'firmware_update_required'
          ? 'update_firmware'
        : session.stage === 'awaiting_mqtt'
          ? 'check_mqtt'
        : 'apply',
  };
}

function listBridgeDevices() {
  const bleStatus = bleService.status();
  return Array.isArray(bleStatus.devices)
    ? bleStatus.devices.map((device) => toProvisionDevice(device, 'ble-bridge'))
    : [];
}

function setLastScan(devices, source, scanTimeout) {
  state.lastScan = {
    at: Date.now(),
    source,
    scanTimeout,
    devices,
  };
  return state.lastScan;
}

function getLastScanSnapshot() {
  if (!state.lastScan) return null;
  return {
    at: iso(state.lastScan.at),
    source: state.lastScan.source,
    scanTimeout: state.lastScan.scanTimeout,
    total: state.lastScan.devices.length,
  };
}

function findCandidate(input = {}) {
  const deviceId = normalizeUpper(input.deviceId);
  const bleAddress = normalizeBleAddress(input.bleAddress);
  const pools = [
    ...(state.lastScan?.devices || []),
    ...listBridgeDevices(),
  ];

  if (bleAddress) {
    return pools.find((device) => (
      normalizeBleAddress(device.bleAddress) === bleAddress
      && (!deviceId || normalizeUpper(device.deviceId) === deviceId)
    )) || null;
  }
  if (!deviceId) return null;

  const matches = pools.filter((device) => normalizeUpper(device.deviceId) === deviceId);
  const unique = new Map();
  for (const device of matches) {
    const address = normalizeBleAddress(device.bleAddress);
    const key = address || `${normalizeUpper(device.deviceId)}:${normalizeUpper(device.bleName)}:${normalizeString(device.source)}`;
    if (!unique.has(key) || (!unique.get(key)?.connected && device.connected)) unique.set(key, device);
  }
  if (unique.size > 1) {
    const error = new Error('发现多台同型号 BLE 设备，请明确选择设备地址后继续');
    error.code = 'PROVISION_BLE_IDENTITY_AMBIGUOUS';
    error.status = 409;
    throw error;
  }
  return unique.values().next().value || null;
}

async function runBleScanOnce({ deviceId = '', scanTimeout = DEFAULT_SCAN_TIMEOUT } = {}) {
  const runtime = bleService.getBridgeRuntimeConfig();
  if (!runtime.enabled) {
    const error = new Error('当前平台未启用 BLE 首配扫描');
    error.code = 'BLE_SCAN_NOT_SUPPORTED';
    error.status = 501;
    throw error;
  }

  if (!runtime.scriptPath) {
    const error = new Error('BLE bridge script path is empty');
    error.code = 'BLE_SCAN_FAILED';
    error.status = 500;
    throw error;
  }

  const args = [runtime.scriptPath, '--scan-once', '--scan-timeout', String(scanTimeout)];
  if (normalizeString(deviceId)) {
    args.push('--device-id', normalizeString(deviceId));
  } else {
    args.push('--scan-all');
  }

  return await new Promise((resolve, reject) => {
    const child = spawn(runtime.pythonBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const stdoutLines = [];
    let stdoutBuffer = '';
    let stderr = '';
    let scanResult = null;
    let scanError = null;

    child.stdout.on('data', (chunk) => {
      const text = String(chunk || '');
      stdoutLines.push(text);
      stdoutBuffer += text;
      const parts = stdoutBuffer.split('\n');
      stdoutBuffer = parts.pop() || '';
      const lines = parts.map((line) => line.trim()).filter(Boolean);
      for (const line of lines) {
        try {
          const payload = JSON.parse(line);
          if (payload.type === 'scan_result') scanResult = payload;
          if (payload.type === 'error') scanError = payload;
        } catch (_) {}
      }
    });

    child.stderr.on('data', (chunk) => {
      stderr += String(chunk || '');
    });

    child.on('error', (error) => {
      const err = new Error(error?.message || String(error));
      err.code = 'BLE_SCAN_FAILED';
      err.status = 502;
      reject(err);
    });

    child.on('close', (code) => {
      const trailing = stdoutBuffer.trim();
      if (trailing) {
        try {
          const payload = JSON.parse(trailing);
          if (payload.type === 'scan_result') scanResult = payload;
          if (payload.type === 'error') scanError = payload;
        } catch (_) {}
      }

      if (scanResult) {
        const devices = Array.isArray(scanResult.devices)
          ? scanResult.devices.map((device) => toProvisionDevice(device, 'scan-once'))
          : [];
        resolve({
          devices,
          raw: stdoutLines.join(''),
        });
        return;
      }

      const message = scanError?.message
        || stderr.trim()
        || `BLE scan exited with code ${code}`;
      const err = new Error(message);
      err.code = scanError?.code || 'BLE_SCAN_FAILED';
      err.status = 502;
      reject(err);
    });
  });
}

async function getContext() {
  const [ips, brokerStatus, currentWifi] = await Promise.all([
    networkService.getIps().catch(() => []),
    mqttService.status().catch(() => ({ running: false, broker: 'unknown' })),
    networkService.getCurrentWifi().catch(() => null),
  ]);
  const clientStatus = mqttClientService.status();
  const bleStatus = bleService.status();
  const mdnsStatus = mdnsService.status();
  const runtime = getProvisionRuntimeConfig();
  const mqttDeviceRows = listDevicesSnapshot().filter(isMqttBackedDevice);
  const mqttDevices = listMqttCandidates();
  const knownBleDevices = listBridgeDevices().map((device) => {
    const boundMqttId = normalizeString(device.mqttDeviceId);
    const mqttDevice = boundMqttId
      ? mqttDeviceRows.find((item) => normalizeUpper(item.id) === normalizeUpper(boundMqttId))
      : null;
    return {
      ...device,
      mqttDeviceId: boundMqttId,
      mqttConnected: isMqttRuntimeOnline(mqttDevice),
      mqttLastReport: mqttDevice ? iso(toTimestamp(mqttDevice.lastReport)) : null,
    };
  });

  return {
    generatedAt: iso(Date.now()),
    transport: {
      acceptancePath: 'ble_or_mqtt',
      onboardingPath: 'ble',
      runtimePrimary: 'mqtt',
      fallback: 'ble',
      handoff: 'ble_to_mqtt',
    },
    ble: {
      enabled: !!bleStatus.enabled,
      running: !!bleStatus.running,
      bridgeState: bleStatus.state,
      targetDeviceId: bleStatus.targetDeviceId,
      knownDevices: knownBleDevices,
    },
    mdns: mdnsStatus,
    mqtt: {
      broker: brokerStatus,
      client: clientStatus,
      recommendation: deriveBrokerRecommendation(ips, brokerStatus, clientStatus),
      devices: mqttDevices,
    },
    network: {
      ips,
      currentWifi,
    },
    lastScan: getLastScanSnapshot(),
    limitations: [
      runtime.available
        ? '真实首配会通过标准 BLUFI 写入 Wi-Fi，并自动准备本机 MQTT 发现路径。'
        : '当前环境未找到可用的 BLUFI 首配运行时。',
      'MQTT 是完成首配后的日常主链路；BLE 负责发现、首次接入与断线恢复。',
    ],
  };
}

async function scanDevices(options = {}) {
  const deviceId = normalizeString(options.deviceId);
  const scanTimeout = clampScanTimeout(options.scanTimeout);
  const force = options.force === '1' || options.force === 'true' || options.force === true;

  // force=1 时跳过缓存，直接走真实 BLE 扫描；否则优先用桥接层缓存。
  if (!force) {
    const bridgeDevices = listBridgeDevices()
      .filter((device) => !deviceId || device.deviceId === deviceId);

    if (bridgeDevices.length > 0) {
      setLastScan(bridgeDevices, 'ble-bridge', scanTimeout);
      return {
        transport: 'ble',
        source: 'ble-bridge',
        scanTimeout,
        devices: bridgeDevices,
      };
    }
  }

  const result = await runBleScanOnce({ deviceId, scanTimeout });
  setLastScan(result.devices, 'scan-once', scanTimeout);
  return {
    transport: 'ble',
    source: 'scan-once',
    scanTimeout,
    devices: result.devices,
  };
}

function createSession(input = {}) {
  const candidate = findCandidate(input);
  const deviceId = normalizeString(input.deviceId || candidate?.deviceId);
  const bleAddress = normalizeString(input.bleAddress || candidate?.bleAddress);
  const bleName = normalizeString(input.bleName || candidate?.bleName);
  const requestedMqttDeviceId = normalizeString(input.mqttDeviceId);
  const boundMqttDeviceId = normalizeString(candidate?.mqttDeviceId);
  const mqttDeviceId = requestedMqttDeviceId || boundMqttDeviceId;

  if (!deviceId && !bleAddress) {
    const error = new Error('创建首配会话时至少需要 deviceId 或 bleAddress');
    error.code = 'PROVISION_INVALID_INPUT';
    error.status = 400;
    throw error;
  }

  const now = Date.now();
  const sessionDevice = {
    deviceId,
    deviceType: normalizeString(input.deviceType || candidate?.deviceType || 'CUNZHI01'),
    bleName,
    bleAddress,
    mqttDeviceId,
    source: candidate?.source || 'manual',
  };
  if (requestedMqttDeviceId) assertMqttTargetCompatible(sessionDevice, requestedMqttDeviceId);

  const session = {
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
    stage: 'awaiting_wifi',
    transport: 'ble',
    mqttTargetMode: requestedMqttDeviceId ? 'manual' : (boundMqttDeviceId ? 'bound' : 'auto'),
    device: sessionDevice,
    wifi: null,
    broker: null,
    apply: {
      lastAttemptAt: null,
      provisionedAt: null,
      lastError: null,
      lastResult: null,
    },
    mqttObservation: null,
  };

  state.sessions.set(session.id, session);
  return sanitizeSession(session);
}

function listSessions() {
  return Array.from(state.sessions.values()).map(sanitizeSession);
}

function getSessionById(sessionId) {
  const session = state.sessions.get(String(sessionId || ''));
  if (!session) {
    const error = new Error('首配会话不存在');
    error.code = 'PROVISION_SESSION_NOT_FOUND';
    error.status = 404;
    throw error;
  }
  return session;
}

function getSession(sessionId) {
  return sanitizeSession(getSessionById(sessionId));
}

function assertSessionIdle(sessionId) {
  const key = normalizeString(sessionId);
  const session = state.sessions.get(key);
  if (!session) return;
  const deviceKey = session ? operationDeviceKey(session.device) : '';
  const activeOwner = deviceKey ? state.activeDeviceApplications.get(deviceKey) : '';
  const runtimeOwner = normalizeString(state.activeRuntimeApplication);
  if (
    !state.activeApplications.has(key)
    && (!activeOwner || activeOwner === key)
    && (!runtimeOwner || runtimeOwner === key)
  ) return;
  if (!state.activeApplications.has(key) && session?.wifi) session.wifi.password = '';
  const error = new Error('这台设备正在连接 MQTT，请等待当前步骤完成');
  error.code = 'PROVISION_IN_PROGRESS';
  error.status = 409;
  throw error;
}

function acquireSessionOperation(sessionId) {
  const key = normalizeString(sessionId);
  assertSessionIdle(key);
  const session = getSessionById(key);
  const deviceKey = operationDeviceKey(session.device);
  state.activeApplications.add(key);
  if (deviceKey) state.activeDeviceApplications.set(deviceKey, key);
  state.activeRuntimeApplication = key;
  return () => {
    state.activeApplications.delete(key);
    if (deviceKey && state.activeDeviceApplications.get(deviceKey) === key) {
      state.activeDeviceApplications.delete(deviceKey);
    }
    if (state.activeRuntimeApplication === key) state.activeRuntimeApplication = '';
  };
}

function validBleFallbackStatus(status = {}) {
  return status?.enabled !== false
    && status?.running === true
    && status?.state !== 'error'
    && status?.state !== 'disabled'
    && status?.state !== 'runtime-missing';
}

function buildBleRecoveryError(originalError, recoveryStatus = {}, recoveryCause = null) {
  const recoveryMessage = normalizeString(recoveryCause?.message || recoveryStatus?.lastError);
  const error = new Error(recoveryMessage
    ? `MQTT 接管未完成，BLE 恢复也失败：${recoveryMessage}`
    : 'MQTT 接管未完成，BLE 恢复也失败；请检查蓝牙权限和本机运行环境');
  error.code = 'PROVISION_BLE_RECOVERY_FAILED';
  error.status = 503;
  error.details = {
    originalCode: originalError?.code || 'PROVISION_FAILED',
    originalMessage: originalError?.message || String(originalError || ''),
    recoveryState: normalizeString(recoveryStatus?.state) || 'unavailable',
    recoveryError: recoveryMessage || null,
  };
  error.cause = recoveryCause || originalError;
  return error;
}

function restoreBleFallback(originalError, options = {}) {
  let recoveryStatus = options.forceStart === true ? null : bleService.status();
  if (validBleFallbackStatus(recoveryStatus)) return recoveryStatus;
  try {
    recoveryStatus = bleService.start();
  } catch (recoveryCause) {
    throw buildBleRecoveryError(originalError, recoveryStatus, recoveryCause);
  }
  if (!validBleFallbackStatus(recoveryStatus)) {
    throw buildBleRecoveryError(originalError, recoveryStatus);
  }
  return recoveryStatus;
}

function invalidateProvisioningEvidence(session) {
  session.transport = 'ble';
  session.stationIp = '';
  session.mqttObservation = null;
  session.apply.provisionedAt = null;
  session.apply.lastError = null;
  session.apply.lastResult = null;
}

function updateWifi(sessionId, input = {}) {
  assertSessionIdle(sessionId);
  const session = getSessionById(sessionId);
  const ssid = normalizeString(input.ssid);
  const password = String(input.password || '');

  if (!ssid) {
    const error = new Error('Wi-Fi SSID 不能为空');
    error.code = 'PROVISION_INVALID_INPUT';
    error.status = 400;
    throw error;
  }

  session.wifi = { ssid, password };
  session.updatedAt = Date.now();
  invalidateProvisioningEvidence(session);
  updateSessionStage(session);
  return sanitizeSession(session);
}

function updateMqttTarget(sessionId, input = {}) {
  assertSessionIdle(sessionId);
  const session = getSessionById(sessionId);
  const mqttDeviceId = normalizeString(input.mqttDeviceId);
  const previousId = normalizeString(session.device.mqttDeviceId);

  if (mqttDeviceId) {
    assertMqttTargetCompatible(session.device, mqttDeviceId);
  }

  session.device.mqttDeviceId = mqttDeviceId;
  session.mqttTargetMode = mqttDeviceId ? 'manual' : 'auto';
  session.updatedAt = Date.now();
  session.apply.lastError = null;
  if (normalizeUpper(previousId) !== normalizeUpper(mqttDeviceId)) {
    const previousResult = session.apply.lastResult || {};
    const blufi = previousResult.blufi || previousResult?.error?.blufiResult || null;
    session.apply.lastResult = blufi ? { blufi } : null;
    session.transport = 'ble';
    if (session.apply.provisionedAt) {
      beginMqttObservation(session, Date.now());
      session.stage = 'awaiting_mqtt';
    } else {
      session.mqttObservation = null;
      updateSessionStage(session);
    }
  }
  return sanitizeSession(session);
}

async function connectWifiAndWaitForMqtt(sessionId, input = {}) {
  assertSessionIdle(sessionId);
  if (Object.prototype.hasOwnProperty.call(input, 'mqttDeviceId')) {
    updateMqttTarget(sessionId, { mqttDeviceId: input.mqttDeviceId });
  }
  updateWifi(sessionId, input);
  return applySession(sessionId);
}

function updateBroker(sessionId, input = {}) {
  assertSessionIdle(sessionId);
  const session = getSessionById(sessionId);
  const host = normalizeString(input.host);

  if (!host) {
    session.broker = null;
    session.updatedAt = Date.now();
    invalidateProvisioningEvidence(session);
    updateSessionStage(session);
    return sanitizeSession(session);
  }

  session.broker = validateBrokerEndpoint(input);
  session.updatedAt = Date.now();
  invalidateProvisioningEvidence(session);
  updateSessionStage(session);
  return sanitizeSession(session);
}

function removeSession(sessionId) {
  assertSessionIdle(sessionId);
  const ok = state.sessions.delete(String(sessionId || ''));
  if (!ok) {
    const error = new Error('首配会话不存在');
    error.code = 'PROVISION_SESSION_NOT_FOUND';
    error.status = 404;
    throw error;
  }
  return { ok: true };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureRuntimeReady() {
  const runtime = getProvisionRuntimeConfig();
  if (!runtime.enabled) {
    const error = new Error('当前平台未启用 BLUFI 首配');
    error.code = 'PROVISION_PLATFORM_NOT_SUPPORTED';
    error.status = 501;
    throw error;
  }

  if (!runtime.available) {
    const error = new Error('BLUFI 首配运行时缺失，请检查 Python 环境或脚本文件');
    error.code = 'PROVISION_RUNTIME_NOT_READY';
    error.status = 503;
    throw error;
  }

  let brokerStatus = await mqttService.status().catch(() => ({ running: false }));
  if (!brokerStatus.running) {
    try {
      brokerStatus = await mqttService.start({ bind: mqttService.DEFAULT_DEVICE_BIND, persist: true });
    } catch (innerError) {
      const error = new Error(`MQTT Broker 启动失败: ${innerError?.message || innerError}`);
      error.code = 'PROVISION_RUNTIME_NOT_READY';
      error.status = 503;
      throw error;
    }
  }

  let mdnsStatus = mdnsService.status();
  if (!mdnsStatus.running) {
    try {
      mdnsStatus = mdnsService.publish();
    } catch (innerError) {
      mdnsStatus = { running: false, error: innerError?.message || String(innerError) };
    }
  }

  return { runtime, brokerStatus, mdnsStatus };
}

async function waitForMqttClientReady(timeoutMs = 8_000) {
  if (typeof mqttClientService.init === 'function') mqttClientService.init();
  const deadline = Date.now() + timeoutMs;
  while (Date.now() <= deadline) {
    const status = mqttClientService.status();
    if (status?.connected) return status;
    if (Date.now() >= deadline) break;
    await sleep(Math.min(250, Math.max(1, deadline - Date.now())));
  }
  const status = mqttClientService.status();
  const error = new Error(status?.lastError
    ? `本机 MQTT 订阅连接失败：${status.lastError}`
    : '本机 MQTT 订阅尚未连接，无法确认设备上线');
  error.code = 'PROVISION_RUNTIME_NOT_READY';
  error.status = 503;
  throw error;
}

async function resolveBrokerEndpoint(session, brokerStatus) {
  if (session.broker) return session.broker;

  const ips = await networkService.getIps().catch(() => []);
  const recommendation = deriveBrokerRecommendation(ips, brokerStatus, mqttClientService.status());
  if (!recommendation.host || recommendation.host === '127.0.0.1' || recommendation.host === 'localhost') {
    const error = new Error('未找到可供真机访问的局域网 MQTT 地址');
    error.code = 'PROVISION_BROKER_ENDPOINT_UNAVAILABLE';
    error.status = 503;
    throw error;
  }

  return validateBrokerEndpoint(recommendation);
}

async function runProvisioningScript(session, runtime, connectTimeout, broker) {
  if (!normalizeString(session.device.bleAddress)) {
    const error = new Error('当前首配会话缺少 BLE 地址，无法连接 BLUFI 设备');
    error.code = 'PROVISION_INVALID_INPUT';
    error.status = 400;
    throw error;
  }

  const args = [
    runtime.scriptPath,
    '--ble-address', normalizeString(session.device.bleAddress),
    '--ssid', session.wifi.ssid,
    '--password-stdin',
    '--broker-uri', brokerEndpointUri(broker),
    '--connect-timeout', String(connectTimeout),
  ];
  if (normalizeString(session.device.bleName)) {
    args.push('--ble-name', normalizeString(session.device.bleName));
  }

  return await new Promise((resolve, reject) => {
    const password = String(session.wifi.password || '');
    session.wifi.password = '';
    const child = spawn(runtime.pythonBin, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdin.end(`${password}\n`);
    let stdoutBuffer = '';
    let stderr = '';
    let provisionResult = null;
    let helperError = null;

    const consumeLine = (line) => {
      const text = String(line || '').trim();
      if (!text) return;
      try {
        const payload = JSON.parse(text);
        if (payload.type === 'provision_result') provisionResult = payload;
        if (payload.type === 'error') helperError = payload;
      } catch (_) {}
    };

    child.stdout.on('data', (chunk) => {
      stdoutBuffer += String(chunk || '');
      const parts = stdoutBuffer.split('\n');
      stdoutBuffer = parts.pop() || '';
      parts.forEach(consumeLine);
    });

    child.stderr.on('data', (chunk) => {
      stderr += String(chunk || '');
    });

    child.on('error', (error) => {
      const wrapped = new Error(error?.message || String(error));
      wrapped.code = 'PROVISION_BLUFI_FAILED';
      wrapped.status = 502;
      reject(wrapped);
    });

    child.on('close', (code) => {
      consumeLine(stdoutBuffer);
      if (provisionResult?.ok) {
        resolve(provisionResult);
        return;
      }

      const message = helperError?.message
        || stderr.trim()
        || `BLUFI helper exited with code ${code}`;
      const error = new Error(message);
      error.code = helperError?.code || 'PROVISION_BLUFI_FAILED';
      error.status = 502;
      error.details = helperError?.details || null;
      reject(error);
    });
  });
}

function captureMqttBaseline(deviceType) {
  const expectedType = normalizeUpper(deviceType);
  const baseline = new Map();
  for (const device of listDevicesSnapshot()) {
    if (!isMqttBackedDevice(device)) continue;
    if (expectedType && normalizeUpper(device.type) !== expectedType) continue;
    const id = normalizeString(device.id);
    if (!id) continue;
    const report = getLastIngressReport(id);
    baseline.set(normalizeUpper(id), {
      connected: isMqttRuntimeOnline(device),
      sequence: Math.max(0, Number(report?.sequence) || 0),
    });
  }
  return baseline;
}

function beginMqttObservation(session, startedAt = Date.now()) {
  session.mqttObservation = {
    startedAt,
    baseline: captureMqttBaseline(session?.device?.deviceType),
    connectionEpoch: Math.max(0, Number(mqttClientService.status()?.connectionEpoch) || 0),
  };
  return session.mqttObservation;
}

function expectedMqttDeviceId(session) {
  const explicit = normalizeString(session?.device?.mqttDeviceId);
  if (explicit) {
    return {
      id: explicit,
      source: session?.mqttTargetMode === 'manual' ? 'user-selection' : 'local-binding',
    };
  }
  const binding = getDeviceBinding(session?.device || {});
  if (binding?.mqttDeviceId) return { id: binding.mqttDeviceId, source: binding.source || 'local-binding' };
  const deviceId = normalizeString(session?.device?.deviceId);
  const deviceType = normalizeString(session?.device?.deviceType);
  return isPlaceholderDeviceId(deviceId, deviceType)
    ? null
    : { id: deviceId, source: 'device-id' };
}

function buildIdentityAmbiguousError(devices) {
  const ids = devices.map((device) => normalizeString(device.id)).filter(Boolean);
  const error = new Error(`同时发现多台同型号 MQTT 设备上线（${ids.join('、')}），无法确认当前 BLE 真机身份`);
  error.code = 'PROVISION_MQTT_IDENTITY_AMBIGUOUS';
  error.status = 409;
  error.details = { candidateDeviceIds: ids };
  return error;
}

function buildIdentityConfirmationRequiredError(device) {
  const deviceId = normalizeString(device?.id);
  const error = new Error(`发现新的 MQTT 设备 ${deviceId}，请在“MQTT 目标设备”中明确选择后再检查上线`);
  error.code = 'PROVISION_MQTT_IDENTITY_CONFIRMATION_REQUIRED';
  error.status = 409;
  error.details = { candidateDeviceIds: deviceId ? [deviceId] : [] };
  return error;
}

async function confirmMqttCandidateLiveness(device, options = {}) {
  const deviceId = normalizeString(device?.id);
  const connectionEpoch = Math.max(0, Number(options.connectionEpoch) || 0);
  const deadline = Number(options.deadline);
  const remainingMs = Number.isFinite(deadline)
    ? Math.max(50, deadline - Date.now())
    : MQTT_LIVENESS_PROBE_TIMEOUT_MS;
  const timeoutMs = Math.min(MQTT_LIVENESS_PROBE_TIMEOUT_MS, remainingMs);

  try {
    const probe = await deviceService.probeDeviceProperty(deviceId, MQTT_LIVENESS_PROBE_KEY, {
      connectionEpoch,
      timeoutMs,
    });
    const clientStatus = mqttClientService.status();
    if (!clientStatus?.connected) {
      const error = new Error('本机 MQTT 订阅已断开，无法确认设备当前在线');
      error.code = 'PROVISION_RUNTIME_NOT_READY';
      error.status = 503;
      throw error;
    }
    if (connectionEpoch && Number(clientStatus.connectionEpoch) !== connectionEpoch) {
      const error = new Error('本机 MQTT 连接已重新建立，本轮设备活性确认已失效；请重新检查');
      error.code = 'PROVISION_MQTT_CONNECTION_CHANGED';
      error.status = 503;
      throw error;
    }
    return probe;
  } catch (cause) {
    if (cause?.code === 'PROVISION_RUNTIME_NOT_READY' || cause?.code === 'PROVISION_MQTT_CONNECTION_CHANGED') {
      throw cause;
    }
    const error = new Error(`已发现设备 ${deviceId}，但未收到本轮 MQTT 只读应答，未执行链路接管`);
    error.code = 'PROVISION_MQTT_LIVENESS_NOT_CONFIRMED';
    error.status = 504;
    error.details = {
      deviceId,
      key: MQTT_LIVENESS_PROBE_KEY,
      connectionEpoch,
      causeCode: cause?.code || 'MQTT_PROBE_FAILED',
    };
    error.cause = cause;
    throw error;
  }
}

async function waitForDeviceMqttOnline(session, options = {}) {
  const sinceTs = Number(options.sinceTs) || Date.now();
  const requestedTimeout = Number(options.timeoutMs);
  const timeoutMs = Number.isFinite(requestedTimeout)
    ? Math.max(0, requestedTimeout)
    : DEFAULT_MQTT_ONLINE_WAIT_MS;
  const baseline = options.baseline instanceof Map ? options.baseline : new Map();
  const observationEpoch = Math.max(0, Number(options.connectionEpoch) || 0);
  const deadline = Date.now() + timeoutMs;
  const expectedType = normalizeString(session?.device?.deviceType);
  let expected = expectedMqttDeviceId(session);

  while (Date.now() <= deadline) {
    const clientStatus = mqttClientService.status();
    if (!clientStatus?.connected) {
      const error = new Error('本机 MQTT 订阅已断开，无法确认设备当前在线');
      error.code = 'PROVISION_RUNTIME_NOT_READY';
      error.status = 503;
      throw error;
    }
    if (observationEpoch && Number(clientStatus.connectionEpoch) !== observationEpoch) {
      const error = new Error('本机 MQTT 连接已重新建立，本轮旧观察窗口已失效；请重新检查设备上线状态');
      error.code = 'PROVISION_MQTT_CONNECTION_CHANGED';
      error.status = 503;
      throw error;
    }

    const devices = listDevicesSnapshot()
      .filter((device) => {
        if (!device?.connected || !isMqttBackedDevice(device)) return false;
        if (expectedType && normalizeUpper(device.type) !== normalizeUpper(expectedType)) return false;
        const report = getLastIngressReport(device.id);
        const previous = baseline.get(normalizeUpper(device.id));
        return isTrustedMqttReport(report, {
          baselineSequence: previous?.sequence,
          sinceTs,
          connectionEpoch: observationEpoch || clientStatus.connectionEpoch,
        });
      })
      .sort((a, b) => (
        Number(getLastIngressReport(b.id)?.receivedAt || 0)
        - Number(getLastIngressReport(a.id)?.receivedAt || 0)
      ));

    if (expected) {
      const exact = devices.find((device) => normalizeUpper(device.id) === normalizeUpper(expected.id));
      if (exact) {
        const liveness = await confirmMqttCandidateLiveness(exact, {
          connectionEpoch: observationEpoch || clientStatus.connectionEpoch,
          deadline,
        });
        return { device: exact, identitySource: expected.source, liveness };
      }
    } else {
      const eligible = devices.filter((device) => !baseline.get(normalizeUpper(device.id))?.connected);
      if (eligible.length > 1) throw buildIdentityAmbiguousError(eligible);
      if (eligible.length === 1) throw buildIdentityConfirmationRequiredError(eligible[0]);
    }

    if (Date.now() >= deadline) break;
    await sleep(Math.min(MQTT_ONLINE_POLL_MS, Math.max(1, deadline - Date.now())));
  }

  return null;
}

function completeSession(session, mqttDevice, blufiResult = null, identitySource = 'mqtt-report') {
  const previousResult = session.apply?.lastResult || {};
  const mqttDeviceId = normalizeString(mqttDevice?.id);
  try {
    const binding = saveDeviceBinding(session.device, mqttDeviceId, identitySource);
    if (!binding) {
      const error = new Error('无法取得稳定的设备身份，已停止 MQTT 切换；请重新扫描设备后再试');
      error.code = 'PROVISION_DEVICE_IDENTITY_REQUIRED';
      error.status = 409;
      throw error;
    }
  } catch (error) {
    session.device.mqttDeviceId = mqttDeviceId;
    session.mqttTargetMode = 'manual';
    error.details = {
      ...(error.details || {}),
      mqttDeviceId,
      blufiResult,
    };
    throw error;
  }
  session.stage = 'completed';
  session.transport = 'mqtt';
  session.updatedAt = Date.now();
  session.device.mqttDeviceId = mqttDeviceId;
  session.mqttTargetMode = identitySource === 'user-selection' ? 'manual' : 'bound';
  session.apply.lastError = null;
  session.apply.lastResult = {
    blufi: blufiResult || previousResult.blufi || previousResult?.error?.blufiResult || null,
    mqttDevice,
    identitySource,
    observedAt: iso(Date.now()),
    ingressSequence: Number(getLastIngressReport(mqttDeviceId)?.sequence) || null,
  };
  session.mqttObservation = null;
}

async function checkMqttOnline(sessionId, timeoutOrOptions = DEFAULT_MQTT_RECHECK_WAIT_MS) {
  const key = normalizeString(sessionId);
  const options = typeof timeoutOrOptions === 'number'
    ? { timeoutMs: timeoutOrOptions }
    : (timeoutOrOptions || {});
  const timeoutMs = clampMqttRecheckWait(options.timeoutMs);
  if (Object.prototype.hasOwnProperty.call(options, 'mqttDeviceId')) {
    updateMqttTarget(key, { mqttDeviceId: options.mqttDeviceId });
  }
  const release = acquireSessionOperation(key);
  try {
    const session = getSessionById(key);
    if (!session.wifi?.ssid || !session.apply?.provisionedAt || !session.mqttObservation) {
      const error = new Error('首配参数未填写完整，无法检查 MQTT 上线状态');
      error.code = 'PROVISION_NOT_READY';
      error.status = 400;
      throw error;
    }

    const clientStatus = await waitForMqttClientReady(Math.min(8_000, Math.max(1, timeoutMs)));
    if (Number(session.mqttObservation.connectionEpoch) !== Number(clientStatus.connectionEpoch)) {
      beginMqttObservation(session, Date.now());
    }
    const checkedAt = Date.now();
    const matched = await waitForDeviceMqttOnline(session, {
      sinceTs: session.mqttObservation.startedAt,
      baseline: session.mqttObservation.baseline,
      connectionEpoch: session.mqttObservation.connectionEpoch,
      timeoutMs,
    });
    if (!matched) {
      session.stage = 'awaiting_mqtt';
      session.updatedAt = Date.now();
      session.apply.lastError = 'Wi-Fi 已写入设备，正在等待设备通过 MQTT 回到控制端';
      return {
        ok: true,
        session: sanitizeSession(session),
        mqtt: { observed: false, checkedAt: iso(checkedAt) },
      };
    }

    try {
      completeSession(session, matched.device, null, matched.identitySource);
    } catch (error) {
      try {
        restoreBleFallback(error);
        session.transport = 'ble';
      } catch (recoveryError) {
        session.transport = 'unavailable';
        session.updatedAt = Date.now();
        session.apply.lastError = recoveryError.message;
        session.apply.lastResult = {
          ...(session.apply.lastResult || {}),
          recovery: recoveryError.details,
        };
        throw recoveryError;
      }
      throw error;
    }
    if (bleService.status().running) bleService.stop();
    return {
      ok: true,
      session: sanitizeSession(session),
      device: matched.device,
      mqtt: {
        observed: true,
        observedAt: iso(Date.now()),
        identitySource: matched.identitySource,
      },
    };
  } finally {
    release();
  }
}

async function checkMqttForDevice(input = {}, timeoutMs = DEFAULT_MQTT_RECHECK_WAIT_MS) {
  const candidate = findCandidate(input);
  const deviceId = normalizeString(input.deviceId || candidate?.deviceId);
  const deviceType = normalizeString(input.deviceType || candidate?.deviceType || 'CUNZHI01');
  if (!deviceId && !deviceType) {
    const error = new Error('缺少设备信息，无法检查 MQTT 回连状态');
    error.code = 'PROVISION_INVALID_INPUT';
    error.status = 400;
    throw error;
  }

  const device = {
    deviceId,
    deviceType,
    bleAddress: normalizeString(input.bleAddress || candidate?.bleAddress),
    mqttDeviceId: '',
  };
  const binding = getDeviceBinding(device);
  if (!binding?.mqttDeviceId) {
    return {
      ok: true,
      device: null,
      mqtt: { observed: false, checkedAt: iso(Date.now()), reason: 'binding_required' },
    };
  }
  const requestedMqttDeviceId = normalizeString(input.mqttDeviceId);
  if (requestedMqttDeviceId && normalizeUpper(requestedMqttDeviceId) !== normalizeUpper(binding.mqttDeviceId)) {
    const error = new Error('该 MQTT 目标尚未与当前 BLE 设备完成验证绑定');
    error.code = 'PROVISION_MQTT_TARGET_INCOMPATIBLE';
    error.status = 409;
    throw error;
  }
  device.mqttDeviceId = binding.mqttDeviceId;
  assertMqttTargetCompatible(device, binding.mqttDeviceId);

  const boundedTimeoutMs = clampMqttRecheckWait(timeoutMs);
  const clientStatus = await waitForMqttClientReady(Math.min(8_000, Math.max(1, boundedTimeoutMs)));
  const checkedAt = Date.now();
  const baseline = captureMqttBaseline(deviceType);
  const matched = await waitForDeviceMqttOnline({ device, mqttTargetMode: 'bound' }, {
    sinceTs: checkedAt,
    baseline,
    connectionEpoch: clientStatus.connectionEpoch,
    timeoutMs: boundedTimeoutMs,
  });
  return {
    ok: true,
    device: matched?.device || null,
    mqtt: { observed: !!matched, checkedAt: iso(checkedAt) },
  };
}

async function applySessionUnlocked(sessionId) {
  const session = getSessionById(sessionId);
  updateSessionStage(session);

  if (!session.wifi?.ssid) {
    const error = new Error('首配参数未填写完整，无法下发到设备');
    error.code = 'PROVISION_NOT_READY';
    error.status = 400;
    throw error;
  }

  const connectTimeout = clampConnectTimeout(session.connectTimeout);
  const applyStartedAt = Date.now();
  session.apply.lastAttemptAt = applyStartedAt;
  session.apply.provisionedAt = null;
  session.apply.lastError = null;
  session.apply.lastResult = null;
  session.updatedAt = applyStartedAt;
  session.transport = 'ble';
  session.stationIp = '';
  session.mqttObservation = null;

  let runtimeReady = null;
  let brokerEndpoint = null;
  let blufiResult = null;
  let shouldResumeBle = false;
  let handoffError = null;

  try {
    runtimeReady = await ensureRuntimeReady();
    brokerEndpoint = await resolveBrokerEndpoint(session, runtimeReady.brokerStatus);
    runtimeReady.brokerStatus = await mqttService.start({
      port: brokerEndpoint.port,
      bind: brokerEndpoint.host,
      persist: true,
    });
    await waitForMqttClientReady();
    shouldResumeBle = !!bleService.status().running;
    beginMqttObservation(session, applyStartedAt);

    if (shouldResumeBle) {
      bleService.stop();
      await sleep(500);
    }

    blufiResult = await runProvisioningScript(
      session,
      runtimeReady.runtime,
      connectTimeout,
      brokerEndpoint,
    );
    session.apply.provisionedAt = Date.now();
    session.apply.lastResult = { blufi: blufiResult };
    session.stationIp = normalizeString(blufiResult?.wifi_status?.extras?.station_ip);
    const brokerAcknowledged = blufiResult?.broker_config?.acknowledged === true;
    const mdnsReady = !!mdnsService.status()?.running;
    if (!brokerAcknowledged && !mdnsReady) {
      const error = new Error('设备已连上 Wi-Fi，但本机局域网发现服务未就绪，设备无法找到 MQTT Broker');
      error.code = 'PROVISION_MQTT_DISCOVERY_UNAVAILABLE';
      error.status = 503;
      error.details = { blufiResult };
      session.stage = 'awaiting_mqtt';
      throw error;
    }
    const matched = await waitForDeviceMqttOnline(session, {
      sinceTs: session.mqttObservation.startedAt,
      baseline: session.mqttObservation.baseline,
      connectionEpoch: session.mqttObservation.connectionEpoch,
    });

    if (!matched) {
      const error = new Error('Wi-Fi 已写入设备，但在 45 秒内未观察到设备通过 MQTT 上线');
      error.code = 'PROVISION_MQTT_NOT_OBSERVED';
      error.status = 504;
      error.details = { blufiResult };
      session.stage = 'awaiting_mqtt';
      throw error;
    }

    completeSession(session, matched.device, blufiResult, matched.identitySource);
    shouldResumeBle = false;

    return {
      ok: true,
      session: sanitizeSession(session),
      device: matched.device,
      blufi: blufiResult,
      mqtt: {
        observed: true,
        observedAt: iso(Date.now()),
        identitySource: matched.identitySource,
      },
      mdns: runtimeReady.mdnsStatus,
      broker: runtimeReady.brokerStatus,
    };
  } catch (error) {
    handoffError = error;
    if (session.apply.provisionedAt) {
      session.stage = 'awaiting_mqtt';
    } else {
      session.mqttObservation = null;
      updateSessionStage(session);
    }
    session.transport = shouldResumeBle ? 'recovering' : 'ble';
    session.updatedAt = Date.now();
    session.apply.lastError = error?.message || String(error);
    session.apply.lastResult = error?.details
      ? { error: error.details }
      : (blufiResult ? { blufi: blufiResult } : null);
    throw error;
  } finally {
    if (session.wifi) session.wifi.password = '';
    if (shouldResumeBle) {
      try {
        restoreBleFallback(handoffError, { forceStart: true });
        session.transport = 'ble';
      } catch (recoveryError) {
        session.transport = 'unavailable';
        session.updatedAt = Date.now();
        session.apply.lastError = recoveryError.message;
        session.apply.lastResult = {
          ...(session.apply.lastResult || {}),
          recovery: recoveryError.details,
        };
        throw recoveryError;
      }
    }
  }
}

async function applySession(sessionId) {
  const key = normalizeString(sessionId);
  const release = acquireSessionOperation(key);
  try {
    return await applySessionUnlocked(key);
  } finally {
    release();
  }
}

function resetForTests() {
  state.sessions.clear();
  state.lastScan = null;
  state.bindings.clear();
  state.bindingsLoaded = false;
  state.activeApplications.clear();
  state.activeDeviceApplications.clear();
  state.activeRuntimeApplication = '';
}

module.exports = {
  getContext,
  scanDevices,
  createSession,
  listSessions,
  getSession,
  updateWifi,
  updateMqttTarget,
  connectWifiAndWaitForMqtt,
  updateBroker,
  applySession,
  checkMqttOnline,
  checkMqttForDevice,
  removeSession,
  resetForTests,
};
