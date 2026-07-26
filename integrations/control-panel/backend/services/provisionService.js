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

const DEFAULT_SCAN_TIMEOUT = 4;
const MIN_SCAN_TIMEOUT = 1;
const MAX_SCAN_TIMEOUT = 15;
const DEFAULT_CONNECT_TIMEOUT = 45;
const MIN_CONNECT_TIMEOUT = 10;
const MAX_CONNECT_TIMEOUT = 120;
const DEFAULT_MQTT_PORT = 1883;
const DEFAULT_MQTT_ONLINE_WAIT_MS = 45_000;
const DEFAULT_MQTT_RECHECK_WAIT_MS = 8_000;
const MQTT_ONLINE_POLL_MS = 1_000;

const state = {
  sessions: new Map(),
  lastScan: null,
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
  return {
    deviceId: normalizeString(device.deviceId || device.device_id),
    deviceType: normalizeString(device.deviceType || device.device_type || 'CUNZHI01'),
    bleName: normalizeString(device.bleName || device.ble_name),
    bleAddress: normalizeString(device.bleAddress || device.ble_address),
    rssi: Number.isFinite(device.rssi) ? device.rssi : null,
    connected: device.connected !== undefined ? !!device.connected : true,
    source,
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

function listDevicesSnapshot() {
  if (typeof deviceService.listDevicesForApi === 'function') {
    return deviceService.listDevicesForApi();
  }
  const stateDevices = Array.isArray(deviceService?.state?.devices) ? deviceService.state.devices : [];
  return stateDevices.map((device) => deviceService.toApiDevice ? deviceService.toApiDevice(device) : device);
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
  const deviceId = normalizeString(input.deviceId);
  const bleAddress = normalizeString(input.bleAddress).toUpperCase();
  const pools = [
    ...(state.lastScan?.devices || []),
    ...listBridgeDevices(),
  ];

  return pools.find((device) => {
    if (deviceId && normalizeString(device.deviceId) === deviceId) return true;
    if (bleAddress && normalizeString(device.bleAddress).toUpperCase() === bleAddress) return true;
    return false;
  }) || null;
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
  const mqttDevices = listDevicesSnapshot()
    .filter((device) => !!device?.connected && !isBleBackedDevice(device))
    .map((device) => ({
      id: normalizeString(device.id),
      type: normalizeString(device.type),
      lastReport: iso(toTimestamp(device.lastReport)),
    }));

  return {
    generatedAt: iso(Date.now()),
    transport: {
      acceptancePath: 'ble_or_mqtt',
      onboardingPath: 'ble',
    },
    ble: {
      enabled: !!bleStatus.enabled,
      running: !!bleStatus.running,
      bridgeState: bleStatus.state,
      targetDeviceId: bleStatus.targetDeviceId,
      knownDevices: listBridgeDevices(),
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
      'BLE 已连接的真机可直接用于控制与剧情联动；MQTT 是脱离本机蓝牙后的可选无线接入方式。',
    ],
  };
}

async function scanDevices(options = {}) {
  const deviceId = normalizeString(options.deviceId);
  const scanTimeout = clampScanTimeout(options.scanTimeout);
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

  if (!deviceId && !bleAddress) {
    const error = new Error('创建首配会话时至少需要 deviceId 或 bleAddress');
    error.code = 'PROVISION_INVALID_INPUT';
    error.status = 400;
    throw error;
  }

  const now = Date.now();
  const session = {
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
    stage: 'awaiting_wifi',
    transport: 'ble',
    device: {
      deviceId,
      deviceType: normalizeString(input.deviceType || candidate?.deviceType || 'CUNZHI01'),
      bleName,
      bleAddress,
      source: candidate?.source || 'manual',
    },
    wifi: null,
    broker: null,
    apply: {
      lastAttemptAt: null,
      lastError: null,
      lastResult: null,
    },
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

function updateWifi(sessionId, input = {}) {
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
  session.apply.lastError = null;
  session.apply.lastResult = null;
  updateSessionStage(session);
  return sanitizeSession(session);
}

async function connectWifiAndWaitForMqtt(sessionId, input = {}) {
  updateWifi(sessionId, input);
  return applySession(sessionId);
}

function updateBroker(sessionId, input = {}) {
  const session = getSessionById(sessionId);
  const host = normalizeString(input.host);

  if (!host) {
    session.broker = null;
    session.updatedAt = Date.now();
    session.apply.lastError = null;
    session.apply.lastResult = null;
    updateSessionStage(session);
    return sanitizeSession(session);
  }

  session.broker = validateBrokerEndpoint(input);
  session.updatedAt = Date.now();
  session.apply.lastError = null;
  session.apply.lastResult = null;
  updateSessionStage(session);
  return sanitizeSession(session);
}

function removeSession(sessionId) {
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
    const child = spawn(runtime.pythonBin, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    child.stdin.end(`${String(session.wifi.password || '')}\n`);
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

async function waitForDeviceMqttOnline(session, sinceTs, knownDeviceIds = new Set(), timeoutMs = DEFAULT_MQTT_ONLINE_WAIT_MS) {
  const deadline = Date.now() + timeoutMs;
  const expectedId = normalizeString(session?.device?.deviceId);
  const expectedType = normalizeString(session?.device?.deviceType);
  const canTrustExpectedId = !isPlaceholderDeviceId(expectedId, expectedType);

  while (Date.now() < deadline) {
    const devices = listDevicesSnapshot()
      .filter((device) => {
        if (!device?.connected) return false;
        if (toTimestamp(device.lastReport) < sinceTs) return false;
        if (expectedType && normalizeUpper(device.type) !== normalizeUpper(expectedType)) return false;
        if (isBleBackedDevice(device)) return false;
        return true;
      })
      .sort((a, b) => toTimestamp(b.lastReport) - toTimestamp(a.lastReport));

    if (canTrustExpectedId) {
      const exact = devices.find((device) => normalizeString(device.id) === expectedId);
      if (exact) return exact;
    }

    const newcomer = devices.find((device) => !knownDeviceIds.has(normalizeString(device.id)));
    if (newcomer) {
      return newcomer;
    }

    if (devices.length === 1) {
      return devices[0];
    }

    await sleep(MQTT_ONLINE_POLL_MS);
  }

  return null;
}

function completeSession(session, mqttDevice, blufiResult = null) {
  const previousResult = session.apply?.lastResult || {};
  session.stage = 'completed';
  session.updatedAt = Date.now();
  session.apply.lastError = null;
  session.apply.lastResult = {
    blufi: blufiResult || previousResult.blufi || previousResult?.error?.blufiResult || null,
    mqttDevice,
    observedAt: iso(Date.now()),
  };
}

async function checkMqttOnline(sessionId, timeoutMs = DEFAULT_MQTT_RECHECK_WAIT_MS) {
  const session = getSessionById(sessionId);
  if (!session.wifi?.ssid) {
    const error = new Error('首配参数未填写完整，无法检查 MQTT 上线状态');
    error.code = 'PROVISION_NOT_READY';
    error.status = 400;
    throw error;
  }

  const checkedAt = Date.now();
  const mqttDevice = await waitForDeviceMqttOnline(session, checkedAt - 2_000, new Set(), timeoutMs);
  if (!mqttDevice) {
    session.stage = 'awaiting_mqtt';
    session.updatedAt = Date.now();
    session.apply.lastError = 'Wi-Fi 已写入设备，正在等待设备通过 MQTT 回到控制端';
    return {
      ok: true,
      session: sanitizeSession(session),
      mqtt: { observed: false, checkedAt: iso(checkedAt) },
    };
  }

  completeSession(session, mqttDevice);
  return {
    ok: true,
    session: sanitizeSession(session),
    device: mqttDevice,
    mqtt: { observed: true, observedAt: iso(Date.now()) },
  };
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

  const checkedAt = Date.now();
  const mqttDevice = await waitForDeviceMqttOnline({ device: { deviceId, deviceType } }, checkedAt - 2_000, new Set(), timeoutMs);
  return {
    ok: true,
    device: mqttDevice || null,
    mqtt: { observed: !!mqttDevice, checkedAt: iso(checkedAt) },
  };
}

async function applySession(sessionId) {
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
  session.apply.lastError = null;
  session.apply.lastResult = null;
  session.updatedAt = applyStartedAt;

  const runtimeReady = await ensureRuntimeReady();
  const brokerEndpoint = await resolveBrokerEndpoint(session, runtimeReady.brokerStatus);
  runtimeReady.brokerStatus = await mqttService.start({
    port: brokerEndpoint.port,
    bind: brokerEndpoint.host,
    persist: true,
  });
  const bleWasRunning = !!bleService.status().running;
  let shouldResumeBle = bleWasRunning;
  const knownMqttDeviceIds = new Set(
    listDevicesSnapshot()
      .filter((device) => normalizeUpper(device.type) === normalizeUpper(session.device.deviceType))
      .filter((device) => !isBleBackedDevice(device))
      .map((device) => normalizeString(device.id))
      .filter(Boolean)
  );

  try {
    if (bleWasRunning) {
      bleService.stop();
      await sleep(500);
    }

    const blufiResult = await runProvisioningScript(
      session,
      runtimeReady.runtime,
      connectTimeout,
      brokerEndpoint,
    );
    const mqttDevice = await waitForDeviceMqttOnline(session, applyStartedAt, knownMqttDeviceIds);

    if (!mqttDevice) {
      const error = new Error('Wi-Fi 已写入设备，但在 45 秒内未观察到设备通过 MQTT 上线');
      error.code = 'PROVISION_MQTT_NOT_OBSERVED';
      error.status = 504;
      error.details = { blufiResult };
      session.stage = 'awaiting_mqtt';
      throw error;
    }

    completeSession(session, mqttDevice, blufiResult);
    shouldResumeBle = false;

    return {
      ok: true,
      session: sanitizeSession(session),
      device: mqttDevice,
      blufi: blufiResult,
      mqtt: {
        observed: true,
        observedAt: iso(Date.now()),
      },
      mdns: runtimeReady.mdnsStatus,
      broker: runtimeReady.brokerStatus,
    };
  } catch (error) {
    session.updatedAt = Date.now();
    session.apply.lastError = error?.message || String(error);
    session.apply.lastResult = error?.details ? { error: error.details } : null;
    throw error;
  } finally {
    if (shouldResumeBle) {
      try { bleService.start(); } catch (_) {}
    }
  }
}

function resetForTests() {
  state.sessions.clear();
  state.lastScan = null;
}

module.exports = {
  getContext,
  scanDevices,
  createSession,
  listSessions,
  getSession,
  updateWifi,
  connectWifiAndWaitForMqtt,
  updateBroker,
  applySession,
  checkMqttOnline,
  checkMqttForDevice,
  removeSession,
  resetForTests,
};
