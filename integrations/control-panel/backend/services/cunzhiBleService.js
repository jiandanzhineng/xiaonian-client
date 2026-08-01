const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const deviceService = require('./deviceService');
const logger = require('./logService');

const DEFAULT_DEVICE_ID = process.env.CUNZHI_BLE_DEVICE_ID || 'CUNZHI01';
const DEFAULT_DEVICE_TYPE = 'CUNZHI01';
const DEFAULT_REPORT_DELAY_MS = 5000;
const SAFE_ACTIONS = new Set(['blink']);
const BLE_PROPERTY_LAYOUT = Object.freeze({
  ff11: ['sleep_time', 'u32'],
  ff12: ['battery', 'u32'],
  ff13: ['power', 'u32'],
  ff14: ['voltage', 'u32'],
  ff15: ['shock', 'u32'],
  ff16: ['delay', 'u32'],
  ff17: ['safe', 'u32'],
  ff18: ['pressure', 'f32'],
  ff19: ['pressure1', 'f32'],
  ff1a: ['report_delay_ms', 'u32'],
  ff1b: ['game_mode', 'u32'],
  ff1c: ['game_duration', 'u32'],
  ff1d: ['game_fly_dur', 'u32'],
  ff1e: ['game_e_vol', 'u32'],
  ff1f: ['game_e_dur', 'u32'],
  ff20: ['game_p1_thresh', 'u32'],
  ff21: ['game_p2_thresh', 'u32'],
  ff22: ['game_m_dur', 'u32'],
  ff23: ['game_m_power', 'u32'],
  ff24: ['game_m_step', 'u32'],
  ff25: ['game_cooldown', 'u32'],
  ff26: ['game_kegel_t', 'u32'],
});

const state = {
  child: null,
  stdoutReader: null,
  stderrReader: null,
  enabled: false,
  running: false,
  pythonBin: '',
  scriptPath: '',
  targetDeviceId: DEFAULT_DEVICE_ID,
  bridgeState: 'idle',
  lastError: null,
  lastEventAt: 0,
  lastReportAt: 0,
  lastCommand: null,
  pendingCommands: new Map(),
  commandSequence: 0,
  devices: new Map(),
  runtimeState: 'idle',
  runtimeReady: false,
  runtimeLastError: null,
  runtimeCheckedAt: 0,
};

let runtimeRepairPromise = null;

function pickPythonBin() {
  if (process.env.CUNZHI_BLE_PYTHON_BIN) return process.env.CUNZHI_BLE_PYTHON_BIN;
  const candidates = [
    path.resolve(__dirname, '..', '..', '.venv-ble', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python3'),
    path.resolve(__dirname, '..', '..', '.venv-mdns', 'bin', 'python3'),
    '/opt/homebrew/bin/python3',
    '/usr/bin/python3',
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || 'python3';
}

function getScriptPath() {
  const isPackaged = !!process.resourcesPath && process.env.NODE_ENV !== 'development';
  if (isPackaged) {
    return path.join(process.resourcesPath, 'inner-tools', 'cunzhi01_ble_bridge.py');
  }
  return path.resolve(__dirname, '..', 'inner-tools', 'cunzhi01_ble_bridge.py');
}

function shouldEnable() {
  if (process.env.CUNZHI_BLE_DISABLED === '1') return false;
  if (process.env.JEST_WORKER_ID) return false;
  return process.platform !== 'win32';
}

function iso(ts) {
  return ts ? new Date(ts).toISOString() : null;
}

function buildDeviceSnapshot(record) {
  return {
    deviceId: record.deviceId,
    deviceType: record.deviceType,
    bleName: record.bleName,
    bleAddress: record.bleAddress,
    connected: !!record.connected,
    reportDelayMs: record.reportDelayMs,
    notificationUuids: record.notificationUuids || [],
    rssi: record.rssi,
    characteristics: record.characteristics || {},
    lastSeen: iso(record.lastSeen),
  };
}

function status() {
  return {
    enabled: !!state.enabled,
    running: !!state.running,
    pid: state.child?.pid,
    pythonBin: state.pythonBin || '',
    scriptPath: state.scriptPath || '',
    targetDeviceId: state.targetDeviceId,
    state: state.bridgeState,
    lastError: state.lastError,
    lastEventAt: iso(state.lastEventAt),
    lastReportAt: iso(state.lastReportAt),
    lastCommand: state.lastCommand,
    devices: Array.from(state.devices.values()).map(buildDeviceSnapshot),
    runtime: {
      state: state.runtimeState,
      ready: state.runtimeReady,
      repairing: state.runtimeState === 'repairing',
      lastError: state.runtimeLastError,
      checkedAt: iso(state.runtimeCheckedAt),
    },
  };
}

function decodeCharacteristic(hexValue, encoding) {
  if (typeof hexValue !== 'string' || !/^[0-9a-f]+$/i.test(hexValue) || hexValue.length < 8) return null;
  try {
    const data = Buffer.from(hexValue, 'hex');
    if (data.length < 4) return null;
    const value = encoding === 'f32' ? data.readFloatLE(0) : data.readUInt32LE(0);
    return Number.isFinite(value) ? value : null;
  } catch (_) {
    return null;
  }
}

function decodeBleProperties(characteristics = {}) {
  const properties = {};
  for (const [characteristic, [property, encoding]] of Object.entries(BLE_PROPERTY_LAYOUT)) {
    const value = decodeCharacteristic(characteristics?.[characteristic], encoding);
    if (value !== null) properties[property] = value;
  }
  return properties;
}

function resetRuntimeState() {
  if (state.stdoutReader) {
    try { state.stdoutReader.close(); } catch (_) {}
    state.stdoutReader = null;
  }
  if (state.stderrReader) {
    try { state.stderrReader.close(); } catch (_) {}
    state.stderrReader = null;
  }
  state.child = null;
  state.running = false;
  for (const pending of state.pendingCommands.values()) {
    clearTimeout(pending.timer);
    const error = new Error('BLE 桥接已停止，命令未完成');
    error.code = 'BLE_BRIDGE_STOPPED';
    error.status = 503;
    pending.reject(error);
  }
  state.pendingCommands.clear();
}

function settlePendingCommand(event) {
  const requestId = event.request_id;
  if (!requestId) return;

  const pending = state.pendingCommands.get(requestId);
  if (!pending) return;

  clearTimeout(pending.timer);
  state.pendingCommands.delete(requestId);
  if (event.type === 'write_ack') {
    pending.resolve({ ok: true, transport: 'ble', ...event });
    return;
  }

  const error = new Error(event.message || 'BLE 写入失败');
  error.code = 'BLE_WRITE_FAILED';
  error.status = 502;
  pending.reject(error);
}

function trackDevice(event = {}) {
  const deviceId = String(event.device_id || state.targetDeviceId || DEFAULT_DEVICE_ID);
  const prev = state.devices.get(deviceId) || {
    deviceId,
    deviceType: DEFAULT_DEVICE_TYPE,
    bleName: '',
    bleAddress: '',
    connected: false,
    reportDelayMs: DEFAULT_REPORT_DELAY_MS,
    notificationUuids: [],
    rssi: null,
    characteristics: {},
    lastSeen: 0,
  };

  const next = {
    ...prev,
    deviceId,
    deviceType: event.device_type || prev.deviceType || DEFAULT_DEVICE_TYPE,
    bleName: event.ble_name || prev.bleName || '',
    bleAddress: event.ble_address || prev.bleAddress || '',
    connected: event.connected !== undefined ? !!event.connected : prev.connected,
    reportDelayMs: Number.isFinite(event.report_delay_ms)
      ? event.report_delay_ms
      : (prev.reportDelayMs || DEFAULT_REPORT_DELAY_MS),
    notificationUuids: Array.isArray(event.notification_uuids)
      ? event.notification_uuids.map((value) => String(value))
      : (prev.notificationUuids || []),
    rssi: event.rssi ?? prev.rssi ?? null,
    characteristics: {
      ...(prev.characteristics || {}),
      ...(event.characteristics || {}),
    },
    lastSeen: Date.now(),
  };

  state.devices.set(deviceId, next);
  return next;
}

function buildSyntheticReport(record, freshCharacteristics = {}) {
  const decoded = decodeBleProperties(freshCharacteristics);
  return {
    method: 'report',
    device_type: record.deviceType || DEFAULT_DEVICE_TYPE,
    transport: 'ble',
    connection_source: 'local-ble',
    ble_name: record.bleName,
    ble_address: record.bleAddress,
    ble_connected: true,
    ...decoded,
    ble: {
      name: record.bleName,
      address: record.bleAddress,
      rssi: record.rssi,
      characteristics: record.characteristics || {},
    },
  };
}

function injectReport(event) {
  const record = trackDevice({ ...event, connected: true });
  state.lastReportAt = Date.now();
  deviceService.handleDeviceMessage({
    topic: `/dpub/${record.deviceId}`,
    transport: 'ble',
    ingressSource: 'local-ble-bridge',
    trustedDeviceIngress: true,
    text: JSON.stringify(buildSyntheticReport(record, event.characteristics)),
  });
}

function markDisconnected(event = {}) {
  const deviceId = String(event.device_id || state.targetDeviceId || DEFAULT_DEVICE_ID);
  const record = state.devices.get(deviceId);
  if (record) {
    record.connected = false;
    record.lastSeen = Date.now();
    state.devices.set(deviceId, record);
  }
  try {
    deviceService.markDeviceOffline(deviceId);
  } catch (_) {}
}

function handleBridgeEvent(event) {
  state.lastEventAt = Date.now();
  if (event.type === 'write_ack' || event.type === 'write_error') {
    settlePendingCommand(event);
  }

  switch (event.type) {
    case 'ready':
      state.bridgeState = 'ready';
      state.lastError = null;
      break;
    case 'status':
      state.bridgeState = event.state || 'status';
      if (event.message) state.lastCommand = { type: 'status', message: event.message };
      break;
    case 'connected':
      state.bridgeState = 'connected';
      state.lastError = null;
      trackDevice({ ...event, connected: true });
      break;
    case 'notification_status':
      state.bridgeState = 'connected';
      trackDevice({ ...event, connected: true });
      break;
    case 'report':
      state.bridgeState = 'connected';
      state.lastError = null;
      injectReport(event);
      break;
    case 'disconnected':
      state.bridgeState = 'disconnected';
      if (event.message) state.lastError = event.message;
      markDisconnected(event);
      break;
    case 'write_ack':
      state.lastCommand = {
        type: event.type,
        deviceId: event.device_id,
        command: event.command,
        ok: true,
        at: iso(Date.now()),
      };
      break;
    case 'write_error':
      state.lastError = event.message || 'BLE write failed';
      state.lastCommand = {
        type: event.type,
        deviceId: event.device_id,
        command: event.command,
        ok: false,
        at: iso(Date.now()),
      };
      break;
    case 'error':
      state.bridgeState = event.state || 'error';
      state.lastError = event.message || 'BLE bridge error';
      break;
    default:
      logger.info('Ble', `Ignoring bridge event ${event.type || 'unknown'}`);
      break;
  }
}

function start() {
  state.enabled = shouldEnable();
  if (!state.enabled) {
    state.bridgeState = 'disabled';
    return status();
  }

  if (state.child && !state.child.killed) {
    return status();
  }

  const pythonBin = pickPythonBin();
  const scriptPath = getScriptPath();
  state.pythonBin = pythonBin;
  state.scriptPath = scriptPath;

  if (!fs.existsSync(scriptPath)) {
    state.bridgeState = 'error';
    state.lastError = `BLE bridge script not found: ${scriptPath}`;
    logger.warn('Ble', state.lastError);
    return status();
  }

  const child = spawn(
    pythonBin,
    [scriptPath, '--device-id', state.targetDeviceId],
    { stdio: ['pipe', 'pipe', 'pipe'] }
  );

  state.child = child;
  state.running = true;
  state.bridgeState = 'starting';
  state.lastError = null;

  state.stdoutReader = readline.createInterface({ input: child.stdout });
  state.stdoutReader.on('line', (line) => {
    const text = String(line || '').trim();
    if (!text) return;
    try {
      handleBridgeEvent(JSON.parse(text));
    } catch (_) {
      logger.warn('Ble', `BLE bridge emitted non-JSON line: ${text}`);
    }
  });

  state.stderrReader = readline.createInterface({ input: child.stderr });
  state.stderrBuffer = [];
  state.stderrReader.on('line', (line) => {
    const text = String(line || '').trim();
    if (!text) return;
    state.stderrBuffer.push(text);
    if (state.stderrBuffer.length > 100) state.stderrBuffer.shift();
    state.lastError = text;
    logger.warn('Ble', `BLE stderr - ${text}`);
  });

  function detectTccError(exitSignal) {
    const isSigabrt = exitSignal === 'SIGABRT' || exitSignal === 6;
    if (!isSigabrt) return null;
    if (process.platform !== 'darwin') return null;
    return {
      title: 'macOS 蓝牙权限被拒绝',
      detail: 'Python 进程缺少蓝牙权限（SIGABRT / TCC）。\n'
        + '方案一：打开 系统设置 → 隐私与安全性 → 蓝牙，确认 Python 已勾选。\n'
        + '如果列表中没有 Python，执行: tccutil reset Bluetooth org.python.python\n'
        + '方案二（推荐）：用 ESP32 做 BLE↔MQTT 网关，无需本机蓝牙权限。\n'
        + '  固件位置: integrations/control-panel/backend/inner-tools/firmware/cunzhi-mqtt-gateway/\n'
        + 'BLE 不可用时，MQTT 设备接入不受影响。',
    };
  }

  child.on('exit', (code, signal) => {
    const hadChild = state.child && state.child.pid === child.pid;
    if (!hadChild) return;
    const stderrLines = state.stderrBuffer || [];
    state.stderrBuffer = [];
    const tccError = detectTccError(signal);
    if (tccError) {
      state.runtimeState = 'permission-denied';
      state.runtimeReady = false;
      state.runtimeLastError = tccError.detail;
      state.lastError = tccError.detail;
      state.bridgeState = 'permission-denied';
      resetRuntimeState();
      logger.error('Ble', `BLE bridge terminated by macOS TCC (Bluetooth permission): ${tccError.title}`);
      return;
    }
    resetRuntimeState();
    state.bridgeState = 'stopped';
    if (code !== 0 && code !== null && !state.lastError) {
      state.lastError = `BLE bridge exited with code ${code}`;
    }
    logger.info('Ble', `BLE bridge exited (pid=${child.pid}, code=${code}, signal=${signal})`);
  });

  child.on('error', (error) => {
    state.lastError = error?.message || String(error);
    state.bridgeState = 'error';
    resetRuntimeState();
    logger.error('Ble', `BLE bridge process error - ${state.lastError}`);
  });

  logger.info('Ble', `Started BLE bridge (pid=${child.pid})`);
  return status();
}

function checkRuntime() {
  state.runtimeCheckedAt = Date.now();
  const pythonBin = pickPythonBin();
  if (!shouldEnable()) {
    state.runtimeState = 'disabled';
    state.runtimeReady = false;
    state.runtimeLastError = null;
    return { ready: false, disabled: true, pythonBin };
  }
  if (typeof spawnSync !== 'function') {
    state.runtimeState = 'unknown';
    state.runtimeReady = false;
    state.runtimeLastError = '无法执行 BLE 运行环境检查';
    return { ready: false, pythonBin, error: state.runtimeLastError };
  }
  const result = spawnSync(pythonBin, ['-c', 'import bleak'], { encoding: 'utf8' });
  const ready = !result.error && result.status === 0;
  state.runtimeState = ready ? 'ready' : 'missing';
  state.runtimeReady = ready;
  state.runtimeLastError = ready
    ? null
    : String(result.error?.message || result.stderr || 'BLE 运行环境缺失').trim();
  return { ready, pythonBin, error: state.runtimeLastError };
}

function ensureRuntimeAndStart(options = {}) {
  if (!shouldEnable()) return Promise.resolve(start());
  const runtime = checkRuntime();
  if (runtime.ready) return Promise.resolve(start());

  const autoRepair = options.forceRepair === true || process.env.CUNZHI_BLE_AUTO_REPAIR !== '0';
  if (!autoRepair) {
    state.bridgeState = 'runtime-missing';
    state.lastError = state.runtimeLastError;
    return Promise.resolve(status());
  }
  if (runtimeRepairPromise) return runtimeRepairPromise;

  const setupScript = path.resolve(__dirname, '..', '..', 'tools', 'setup-runtime.js');
  state.runtimeState = 'repairing';
  state.runtimeReady = false;
  state.bridgeState = 'repairing';
  state.lastError = '正在准备 BLE 运行环境';

  runtimeRepairPromise = new Promise((resolve) => {
    const child = spawn(process.execPath, [setupScript], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk) => { stderr += String(chunk || ''); });
    child.on('error', (error) => {
      state.runtimeState = 'error';
      state.runtimeLastError = error?.message || String(error);
      state.lastError = state.runtimeLastError;
      resolve(status());
    });
    child.on('exit', (code) => {
      const checked = checkRuntime();
      if (code === 0 && checked.ready) {
        state.lastError = null;
        resolve(start());
        return;
      }
      state.runtimeState = 'error';
      state.runtimeReady = false;
      state.runtimeLastError = String(stderr || checked.error || `BLE 运行环境修复失败 (${code})`).trim();
      state.lastError = state.runtimeLastError;
      resolve(status());
    });
  }).finally(() => {
    runtimeRepairPromise = null;
  });
  return runtimeRepairPromise;
}

const BLE_STOP_GRACE_MS = 3000;

function stop() {
  if (!state.child) {
    resetRuntimeState();
    state.bridgeState = state.enabled ? 'stopped' : 'disabled';
    return Promise.resolve(status());
  }

  const child = state.child;
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(killTimer);
      state.bridgeState = state.enabled ? 'stopped' : 'disabled';
      resolve(status());
    };

    child.once('exit', finish);

    const killTimer = setTimeout(() => {
      if (settled) return;
      logger.warn('Ble', `BLE bridge did not exit within ${BLE_STOP_GRACE_MS}ms, sending SIGKILL`);
      try {
        child.kill('SIGKILL');
      } catch (error) {
        state.lastError = error?.message || String(error);
      }
    }, BLE_STOP_GRACE_MS);

    try {
      child.kill('SIGTERM');
    } catch (error) {
      state.lastError = error?.message || String(error);
      logger.warn('Ble', `Failed to stop BLE bridge - ${state.lastError}`);
      finish();
    }
  });
}

function isBridgeReady() {
  return !!(
    state.enabled &&
    state.running &&
    state.child &&
    !state.child.killed &&
    state.child.stdin &&
    !state.child.stdin.destroyed
  );
}

function canHandleDevice(deviceId) {
  if (!isBridgeReady()) return false;

  const normalizedId = String(deviceId || '');
  const record = state.devices.get(normalizedId);
  if (record) return !!record.connected;

  return normalizedId === state.targetDeviceId && state.bridgeState === 'connected';
}

function sendCommand(command) {
  if (!isBridgeReady()) {
    const error = new Error('BLE 设备当前未连接');
    error.code = 'BLE_DEVICE_OFFLINE';
    error.status = 503;
    throw error;
  }

  state.lastCommand = {
    type: 'queued',
    deviceId: command.device_id,
    command: command.type,
    ok: null,
    at: iso(Date.now()),
  };
  state.child.stdin.write(`${JSON.stringify(command)}\n`);
  return {
    ok: true,
    transport: 'ble',
    deviceId: command.device_id,
    command: command.type,
  };
}

function sendCommandAndWait(command, timeoutMs = 5000) {
  if (!isBridgeReady()) {
    const error = new Error('BLE 设备当前未连接');
    error.code = 'BLE_DEVICE_OFFLINE';
    error.status = 503;
    throw error;
  }

  const requestId = `ble-${Date.now()}-${++state.commandSequence}`;
  const commandWithRequestId = { ...command, request_id: requestId };
  const safeTimeout = Math.max(1000, Math.min(15000, Number(timeoutMs) || 5000));

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      state.pendingCommands.delete(requestId);
      const error = new Error('等待 BLE 写入确认超时');
      error.code = 'BLE_WRITE_TIMEOUT';
      error.status = 504;
      reject(error);
    }, safeTimeout);

    state.pendingCommands.set(requestId, { resolve, reject, timer });
    try {
      sendCommand(commandWithRequestId);
    } catch (error) {
      clearTimeout(timer);
      state.pendingCommands.delete(requestId);
      reject(error);
    }
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getOtaWifiWaitMs() {
  const configured = Number(process.env.CUNZHI_BLE_OTA_WIFI_WAIT_MS);
  return Math.round(Math.max(1500, Math.min(20000, Number.isFinite(configured) ? configured : 6500)));
}

async function prepareDeviceForWifiOta(deviceId, options = {}) {
  if (!canHandleDevice(deviceId)) {
    const error = new Error('BLE 设备当前未连接，无法为 OTA 切换到 Wi-Fi');
    error.code = 'BLE_DEVICE_OFFLINE';
    error.status = 503;
    throw error;
  }

  const ack = await sendCommandAndWait({
    type: 'set_mode',
    device_id: String(deviceId),
    mode: 0,
  });
  const waitMs = Math.round(Math.max(1500, Math.min(20000,
    Number.isFinite(options.waitMs) ? options.waitMs : getOtaWifiWaitMs())));
  await sleep(waitMs);
  return { ...ack, mode: 'wifi', waitMs };
}

function publishDeviceMessage(deviceId, message = {}) {
  if (!canHandleDevice(deviceId)) return null;

  const safeMessage = message || {};
  if (safeMessage.method === 'ota_update') {
    let url;
    try {
      url = new URL(String(safeMessage.url || ''));
    } catch (_) {
      url = null;
    }
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      const error = new Error('OTA 固件地址必须是无认证信息的 HTTP 或 HTTPS 地址');
      error.code = 'BLE_OTA_URL_INVALID';
      error.status = 400;
      throw error;
    }
    return sendCommand({
      type: 'device_message',
      device_id: String(deviceId),
      message: {
        method: 'ota_update',
        url: url.toString(),
      },
    });
  }

  if (safeMessage.method === 'update') {
    const patch = { ...safeMessage };
    delete patch.method;
    delete patch.name;
    const keys = Object.keys(patch);

    if (keys.length === 0) {
      return { ok: true, transport: 'ble', skipped: true };
    }

    if (keys.length === 1 && keys[0] === 'report_delay_ms') {
      const ms = Math.round(Math.max(0, Math.min(99999, Number(patch.report_delay_ms) || 0)));
      return sendCommand({
        type: 'set_report_delay',
        device_id: String(deviceId),
        ms,
      });
    }

    const controlPatch = { ...patch };
    if (patch.report_delay_ms !== undefined) {
      const ms = Math.round(Math.max(0, Math.min(99999, Number(patch.report_delay_ms) || 0)));
      controlPatch.report_delay_ms = ms;
    }

    if (patch.power !== undefined) {
      controlPatch.power = Math.round(Math.max(0, Math.min(255, Number(patch.power) || 0)));
    }
    if (patch.voltage !== undefined) {
      controlPatch.voltage = Math.round(Math.max(0, Math.min(100, Number(patch.voltage) || 0)));
    }
    if (patch.shock !== undefined) {
      controlPatch.shock = patch.shock ? 1 : 0;
    }

    if (Object.keys(controlPatch).length === 0) {
      return { ok: true, transport: 'ble', skipped: true };
    }

    return sendCommand({
      type: 'device_message',
      device_id: String(deviceId),
      message: {
        method: 'update',
        ...controlPatch,
      },
    });
  }

  if (safeMessage.method === 'action') {
    const action = String(safeMessage.action || '').trim();
    if (!SAFE_ACTIONS.has(action)) {
      const error = new Error(`CUNZHI01 的 BLE action 暂不支持: ${action || 'unknown'}`);
      error.code = 'BLE_WRITE_NOT_IMPLEMENTED';
      error.status = 501;
      throw error;
    }
    return sendCommand({
      type: 'device_message',
      device_id: String(deviceId),
      message: {
        method: 'action',
        action,
      },
    });
  }

  const error = new Error('CUNZHI01 的 BLE 控制写入映射尚未验证，已先禁用危险指令');
  error.code = 'BLE_WRITE_NOT_IMPLEMENTED';
  error.status = 501;
  throw error;
}

function getBridgeRuntimeConfig() {
  return {
    enabled: shouldEnable(),
    pythonBin: pickPythonBin(),
    scriptPath: getScriptPath(),
    targetDeviceId: state.targetDeviceId,
  };
}

module.exports = {
  DEFAULT_DEVICE_ID,
  start,
  stop,
  status,
  canHandleDevice,
  prepareDeviceForWifiOta,
  publishDeviceMessage,
  getBridgeRuntimeConfig,
  checkRuntime,
  ensureRuntimeAndStart,
  decodeBleProperties,
};
