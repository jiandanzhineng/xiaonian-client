'use strict';

const { WebSocket } = require('ws');

const fileStorage = require('../utils/fileStorage');
const dglabCompanionBridgeService = require('./dglabCompanionBridgeService');
const outputSafetyService = require('./outputSafetyService');

const STORAGE_KEY = 'third-party-bridges';
const DEFAULT_TIMEOUT_MS = 3500;
const DEFAULT_DIALECT = 'st-iot-bridge-v1';

const SUPPORTED_DIALECTS = {
  [DEFAULT_DIALECT]: {
    label: 'ST IoT Bridge v1',
    ack: 'ok-json',
  },
  'ycy-api-bridge': {
    label: 'YCY API-bridge WebSocket',
    ack: 'status-or-commandResult',
  },
  [dglabCompanionBridgeService.DIALECT]: {
    label: 'DG-Lab APP 伴生桥',
    ack: 'bind-state-and-forward',
  },
};

const SUPPORTED_ADAPTERS = {
  'dglab-coyote': {
    brand: 'DG-Lab',
    label: 'DG-Lab 第三方桥',
    capabilities: ['dualChannelPulse', 'waveform', 'vibration', 'sensor', 'buttonInput', 'battery'],
  },
  'yokonex-open': {
    brand: 'YCY/Yokonex',
    label: 'Yokonex 第三方桥',
    capabilities: ['strength', 'vibration', 'waveform', 'sensor', 'buttonInput', 'battery'],
  },
};

function cleanString(value, fallback = '', max = 160) {
  const text = String(value ?? '').trim();
  return (text || fallback).slice(0, max);
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function normalizeTransport(value) {
  const key = cleanString(value, 'mock', 24).toLowerCase();
  if (['mock', 'http', 'websocket'].includes(key)) return key;
  return 'mock';
}

function normalizeDialect(value) {
  const key = cleanString(value, DEFAULT_DIALECT, 80).toLowerCase();
  return SUPPORTED_DIALECTS[key] ? key : DEFAULT_DIALECT;
}

function safeId(value, fallback) {
  return cleanString(value, fallback, 90).replace(/[^a-zA-Z0-9:_-]+/g, '-');
}

function isLoopbackEndpoint(endpoint) {
  try {
    const url = new URL(endpoint);
    return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(url.hostname);
  } catch (_) {
    return false;
  }
}

function isPlainObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function bridgeAckMessage(body, fallback) {
  if (isPlainObject(body)) {
    if (typeof body.message === 'string' && body.message.trim()) return cleanString(body.message, fallback, 300);
    if (typeof body.error?.message === 'string' && body.error.message.trim()) {
      return cleanString(body.error.message, fallback, 300);
    }
    if (typeof body.error === 'string' && body.error.trim()) return cleanString(body.error, fallback, 300);
    if (typeof body.reason === 'string' && body.reason.trim()) return cleanString(body.reason, fallback, 300);
  }
  if (typeof body === 'string' && body.trim()) return cleanString(body, fallback, 300);
  return fallback;
}

function makeBridgeError(code, message, status = 502, body = undefined) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  if (body !== undefined) error.body = body;
  return error;
}

function isExplicitBridgeFailure(body) {
  if (!isPlainObject(body)) return false;
  if (body.ok === false || body.success === false) return true;
  if (['error', 'failed', 'failure'].includes(cleanString(body.status, '', 40).toLowerCase())) return true;
  return Boolean(body.error && body.ok !== true && body.success !== true);
}

function normalizeBridgeAck(transport, body, meta = {}, options = {}) {
  if (options.requireJson && !isPlainObject(body)) {
    throw makeBridgeError(
      'THIRD_PARTY_BRIDGE_ACK_INVALID',
      '第三方桥必须返回 JSON ack，例如 { "ok": true }。',
      502,
      body,
    );
  }
  if (isExplicitBridgeFailure(body)) {
    throw makeBridgeError(
      'THIRD_PARTY_BRIDGE_ACK_FAILED',
      bridgeAckMessage(body, '第三方桥明确返回失败'),
      502,
      body,
    );
  }

  const ack = {
    ok: true,
    transport,
    ...meta,
    body,
  };
  if (isPlainObject(body)) {
    for (const key of ['capabilities', 'state', 'device', 'devices', 'message']) {
      if (body[key] !== undefined) ack[key] = body[key];
    }
  }
  return ack;
}

function normalizeBridge(input = {}, index = 0, { publicOnly = true } = {}) {
  const adapterId = cleanString(input.adapterId, 'dglab-coyote', 80);
  const profile = SUPPORTED_ADAPTERS[adapterId] || {
    brand: cleanString(input.brand, 'Third-party', 80),
    label: cleanString(input.label, '第三方桥', 80),
    capabilities: [],
  };
  const dialect = normalizeDialect(input.dialect || input.protocolDialect);
  const hasTransport = input.transport !== undefined && input.transport !== null && input.transport !== '';
  const transport = dialect === dglabCompanionBridgeService.DIALECT && !hasTransport
    ? 'websocket'
    : normalizeTransport(input.transport);
  const endpoint = cleanString(input.endpoint || input.url, '', 300);
  const apiKey = cleanString(input.apiKey || input.token || '', '', 500);
  const authHeaderName = cleanString(input.authHeaderName, 'Authorization', 80);
  const id = safeId(input.id, `${adapterId}-bridge-${index + 1}`);

  return {
    id,
    adapterId,
    brand: cleanString(input.brand, profile.brand, 80),
    label: cleanString(input.label, profile.label, 80),
    transport,
    dialect,
    endpoint,
    enabled: input.enabled !== false,
    allowRemote: input.allowRemote === true,
    timeoutMs: clampNumber(input.timeoutMs, 500, 15000, DEFAULT_TIMEOUT_MS),
    stopCommandId: cleanString(input.stopCommandId, 'stop', 120),
    dglabMaxStrength: clampNumber(input.dglabMaxStrength || input.maxStrength, 1, 200, 200),
    capabilities: Array.isArray(input.capabilities) && input.capabilities.length
      ? [...new Set(input.capabilities.map((item) => cleanString(item, '', 80)).filter(Boolean))]
      : [...profile.capabilities],
    authHeaderName,
    apiKey: publicOnly ? '' : apiKey,
    apiKeySaved: apiKey.length > 0,
    safety: {
      requiresOrchestrator: true,
      requiresExplicitConsent: true,
      loopbackOnlyByDefault: true,
      realExecution: transport === 'mock' ? 'mock-only' : 'bridge-configured',
    },
  };
}

function readRawBridges() {
  try {
    const raw = fileStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.bridges) ? parsed.bridges : [];
  } catch (_) {
    return [];
  }
}

function writeRawBridges(bridges = []) {
  fileStorage.setItem(STORAGE_KEY, JSON.stringify({ bridges, updatedAt: new Date().toISOString() }, null, 2));
  return bridges;
}

function listBridges() {
  return readRawBridges().map((bridge, index) => normalizeBridge(bridge, index, { publicOnly: true }));
}

function listRawBridges() {
  return readRawBridges().map((bridge, index) => normalizeBridge(bridge, index, { publicOnly: false }));
}

function saveBridge(input = {}) {
  const raw = listRawBridges();
  const normalized = normalizeBridge(input, raw.length, { publicOnly: false });
  const index = raw.findIndex((bridge) => bridge.id === normalized.id);
  const current = index >= 0 ? raw[index] : null;
  const next = {
    ...normalized,
    apiKey: normalized.apiKey || current?.apiKey || '',
  };
  if (index >= 0) raw[index] = next;
  else raw.push(next);
  writeRawBridges(raw);
  return normalizeBridge(next, index >= 0 ? index : raw.length - 1, { publicOnly: true });
}

function bridgeCandidates(context = {}) {
  const inline = Array.isArray(context.thirdPartyBridges) ? context.thirdPartyBridges : [];
  return [...inline.map((bridge, index) => normalizeBridge(bridge, index, { publicOnly: false })), ...listRawBridges()];
}

function findBridgeForDevice(device = {}, context = {}) {
  const adapterId = cleanString(device.adapterId, '', 80);
  if (!adapterId || !SUPPORTED_ADAPTERS[adapterId]) return null;
  const capabilitySet = new Set(device.outputCapabilities || []);
  const candidates = bridgeCandidates(context)
    .filter((bridge) => bridge.enabled && bridge.adapterId === adapterId)
    .filter((bridge) => {
      const bridgeCaps = new Set(bridge.capabilities || []);
      return capabilitySet.size === 0 || [...capabilitySet].some((capability) => bridgeCaps.has(capability));
    });
  return candidates[0] || null;
}

function findBridgeById(id) {
  const key = safeId(id, '');
  if (!key) return null;
  return listRawBridges().find((bridge) => bridge.id === key) || null;
}

function buildBridgePayload(action = {}, device = {}, bridge = {}, context = {}) {
  return {
    protocol: 'st-iot-bridge.third-party.v1',
    bridgeId: bridge.id,
    adapterId: device.adapterId,
    brand: device.brand,
    deviceId: action.deviceId,
    action: action.action,
    capability: action.capability,
    commandId: cleanString(action.commandId || context.commandId || action.waveformId, '', 120),
    intensity: clampNumber(action.intensity, 0, 100, 0),
    durationMs: clampNumber(action.durationMs, 0, 30000, 0),
    waveformId: cleanString(action.waveformId, '', 120),
    channel: cleanString(action.channel || action.targetChannel || context.channel, '', 8),
    channels: Array.isArray(action.channels) ? action.channels.map((item) => cleanString(item, '', 8)).filter(Boolean) : undefined,
    waveformFrames: Array.isArray(action.waveformFrames) ? action.waveformFrames.slice(0, 120) : undefined,
    pulseFrames: Array.isArray(action.pulseFrames) ? action.pulseFrames.slice(0, 120) : undefined,
    frames: Array.isArray(action.frames) ? action.frames.slice(0, 120) : undefined,
    reason: cleanString(action.reason, '小念第三方桥输出', 180),
    source: cleanString(context.source || 'orchestrator', 'orchestrator', 80),
    requestedAt: new Date().toISOString(),
    safety: {
      orchestrated: true,
      explicitConfirmation: true,
      requiresHardStop: action.action !== 'stop',
      finalStopExpected: true,
    },
  };
}

function buildProbePayload(bridge = {}, context = {}) {
  const normalizedBridge = normalizeBridge(bridge, 0, { publicOnly: false });
  return {
    protocol: 'st-iot-bridge.third-party.v1',
    bridgeId: normalizedBridge.id,
    adapterId: normalizedBridge.adapterId,
    brand: normalizedBridge.brand,
    action: 'probe',
    capability: 'healthcheck',
    source: cleanString(context.source || 'control-panel', 'control-panel', 80),
    requestedAt: new Date().toISOString(),
    safety: {
      orchestrated: true,
      noDeviceOutput: true,
      explicitConfirmation: false,
      finalStopExpected: false,
    },
  };
}

function buildYcyApiBridgePayload(bridge = {}, payload = {}) {
  if (payload.action === 'probe') {
    return {
      type: 'getStatus',
      requestId: `${bridge.id || 'bridge'}:${Date.now()}`,
    };
  }
  const commandId = cleanString(
    payload.action === 'stop'
      ? (bridge.stopCommandId || payload.commandId || 'stop')
      : (payload.commandId || payload.waveformId),
    '',
    120,
  );
  if (!commandId) {
    throw makeBridgeError(
      'THIRD_PARTY_BRIDGE_COMMAND_REQUIRED',
      'YCY API-bridge 输出需要 commandId 或 waveformId 映射，不能把强度值虚构成命令。',
      400,
    );
  }
  return {
    type: 'sendCommand',
    commandId,
  };
}

function normalizeYcyApiBridgeAck(body, payload = {}) {
  if (!isPlainObject(body)) {
    throw makeBridgeError('THIRD_PARTY_BRIDGE_ACK_INVALID', 'YCY API-bridge 必须返回 JSON 消息。', 502, body);
  }
  const type = cleanString(body.type, '', 60);
  if (type === 'error' || isExplicitBridgeFailure(body)) {
    throw makeBridgeError('THIRD_PARTY_BRIDGE_ACK_FAILED', bridgeAckMessage(body, 'YCY API-bridge 返回失败'), 502, body);
  }
  if (payload.action === 'probe' && type === 'status') {
    const data = isPlainObject(body.data) ? body.data : {};
    if (data.isReady === false) {
      throw makeBridgeError('THIRD_PARTY_BRIDGE_ACK_FAILED', 'YCY API-bridge 已连接但未就绪', 502, body);
    }
    return {
      ok: true,
      transport: 'websocket',
      dialect: 'ycy-api-bridge',
      body,
      state: data,
      message: 'YCY API-bridge ready',
    };
  }
  if (payload.action !== 'probe' && type === 'commandResult') {
    if (body.success === false) {
      throw makeBridgeError('THIRD_PARTY_BRIDGE_ACK_FAILED', bridgeAckMessage(body, 'YCY API-bridge 命令执行失败'), 502, body);
    }
    return {
      ok: true,
      transport: 'websocket',
      dialect: 'ycy-api-bridge',
      body,
      commandId: cleanString(body.commandId || payload.commandId || payload.waveformId, '', 120),
      message: 'YCY API-bridge command accepted',
    };
  }
  return null;
}

async function postHttpBridge(bridge, payload) {
  if (!bridge.endpoint) {
    const error = new Error('第三方 HTTP 桥缺少 endpoint');
    error.code = 'THIRD_PARTY_BRIDGE_ENDPOINT_REQUIRED';
    error.status = 400;
    throw error;
  }
  if (!bridge.allowRemote && !isLoopbackEndpoint(bridge.endpoint)) {
    const error = new Error('第三方桥默认只允许 127.0.0.1/localhost；远程桥需要显式 allowRemote。');
    error.code = 'THIRD_PARTY_BRIDGE_REMOTE_DENIED';
    error.status = 403;
    throw error;
  }
  const headers = { 'Content-Type': 'application/json' };
  if (bridge.apiKey) {
    headers[bridge.authHeaderName || 'Authorization'] = bridge.authHeaderName === 'Authorization'
      ? `Bearer ${bridge.apiKey}`
      : bridge.apiKey;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), bridge.timeoutMs || DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(bridge.endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const contentType = response.headers.get('content-type') || '';
    let body = '';
    if (contentType.includes('application/json')) {
      try {
        body = await response.json();
      } catch (_) {
        throw makeBridgeError(
          'THIRD_PARTY_BRIDGE_ACK_INVALID',
          '第三方桥返回了无效 JSON ack。',
          502,
        );
      }
    } else {
      body = await response.text().catch(() => '');
    }
    if (!response.ok) {
      const message = typeof body?.error?.message === 'string'
        ? body.error.message
        : (typeof body?.message === 'string' ? body.message : `第三方桥 HTTP ${response.status}`);
      const error = new Error(message);
      error.code = 'THIRD_PARTY_BRIDGE_HTTP_FAILED';
      error.status = 502;
      throw error;
    }
    return normalizeBridgeAck('http', body, { status: response.status });
  } finally {
    clearTimeout(timer);
  }
}

function postWebSocketBridge(bridge, payload) {
  return new Promise((resolve, reject) => {
    if (!bridge.endpoint) {
      const error = new Error('第三方 WebSocket 桥缺少 endpoint');
      error.code = 'THIRD_PARTY_BRIDGE_ENDPOINT_REQUIRED';
      error.status = 400;
      reject(error);
      return;
    }
    if (!bridge.allowRemote && !isLoopbackEndpoint(bridge.endpoint)) {
      const error = new Error('第三方桥默认只允许 127.0.0.1/localhost；远程桥需要显式 allowRemote。');
      error.code = 'THIRD_PARTY_BRIDGE_REMOTE_DENIED';
      error.status = 403;
      reject(error);
      return;
    }
    let outboundPayload = payload;
    try {
      if (bridge.dialect === 'ycy-api-bridge') outboundPayload = buildYcyApiBridgePayload(bridge, payload);
    } catch (error) {
      reject(error);
      return;
    }
    const ws = new WebSocket(bridge.endpoint, {
      headers: bridge.apiKey ? { [bridge.authHeaderName || 'Authorization']: `Bearer ${bridge.apiKey}` } : undefined,
    });
    const timer = setTimeout(() => {
      try { ws.close(); } catch (_) {}
      const error = new Error('第三方 WebSocket 桥响应超时');
      error.code = 'THIRD_PARTY_BRIDGE_WS_TIMEOUT';
      error.status = 504;
      reject(error);
    }, bridge.timeoutMs || DEFAULT_TIMEOUT_MS);

    ws.once('open', () => {
      ws.send(JSON.stringify(outboundPayload));
    });
    ws.on('message', (data) => {
      const text = data.toString();
      try {
        const body = JSON.parse(text);
        const ack = bridge.dialect === 'ycy-api-bridge'
          ? normalizeYcyApiBridgeAck(body, payload)
          : normalizeBridgeAck('websocket', body, {}, { requireJson: true });
        if (!ack) return;
        clearTimeout(timer);
        try { ws.close(); } catch (_) {}
        resolve({
          ...ack,
          sent: outboundPayload,
        });
      } catch (error) {
        clearTimeout(timer);
        try { ws.close(); } catch (_) {}
        if (error?.code) {
          reject(error);
          return;
        }
        reject(makeBridgeError(
          'THIRD_PARTY_BRIDGE_ACK_INVALID',
          '第三方 WebSocket 桥必须返回 JSON ack，例如 { "ok": true }。',
          502,
          text,
        ));
      }
    });
    ws.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function sendBridgePayload(bridge, payload) {
  if (bridge.transport === 'mock') {
    return { ok: true, mocked: true, transport: 'mock', body: payload };
  }
  if (bridge.dialect === dglabCompanionBridgeService.DIALECT) {
    if (bridge.transport !== 'websocket') {
      throw makeBridgeError(
        'THIRD_PARTY_BRIDGE_TRANSPORT_UNSUPPORTED',
        'DG-Lab APP 伴生桥必须使用 WebSocket 传输。',
        400,
      );
    }
    if (!bridge.endpoint) {
      throw makeBridgeError('THIRD_PARTY_BRIDGE_ENDPOINT_REQUIRED', 'DG-Lab APP 伴生桥缺少 endpoint', 400);
    }
    if (!bridge.allowRemote && !isLoopbackEndpoint(bridge.endpoint)) {
      throw makeBridgeError('THIRD_PARTY_BRIDGE_REMOTE_DENIED', '第三方桥默认只允许 127.0.0.1/localhost；远程桥需要显式 allowRemote。', 403);
    }
    return dglabCompanionBridgeService.sendBridgePayload(bridge, payload);
  }
  if (bridge.transport === 'http') return postHttpBridge(bridge, payload);
  if (bridge.transport === 'websocket') return postWebSocketBridge(bridge, payload);
  const error = new Error(`不支持的第三方桥传输：${bridge.transport}`);
  error.code = 'THIRD_PARTY_BRIDGE_TRANSPORT_UNSUPPORTED';
  error.status = 400;
  throw error;
}

async function executeAction(action = {}, device = {}, bridge = {}, context = {}) {
  const normalizedBridge = normalizeBridge(bridge, 0, { publicOnly: false });
  const payload = buildBridgePayload(action, device, normalizedBridge, context);
  const result = await sendBridgePayload(normalizedBridge, payload);
  let scheduledStop = null;
  if (action.action !== 'stop' && Number(action.durationMs) > 0) {
    scheduledStop = outputSafetyService.schedule({
      deviceId: action.deviceId,
      channel: `third-party:${action.capability}`,
      durationMs: action.durationMs,
      ownerClientId: normalizedBridge.id,
      stop: async () => sendBridgePayload(normalizedBridge, buildBridgePayload({
        ...action,
        action: 'stop',
        intensity: 0,
        durationMs: 0,
        reason: '第三方桥硬停止',
      }, device, normalizedBridge, context)),
    });
  }
  return {
    ok: true,
    bridgeId: normalizedBridge.id,
    adapterId: device.adapterId,
    transport: normalizedBridge.transport,
    result,
    scheduledStop,
  };
}

async function probeBridge(input = {}, context = {}) {
  const normalizedBridge = normalizeBridge(input, 0, { publicOnly: false });
  const payload = buildProbePayload(normalizedBridge, context);
  const result = await sendBridgePayload(normalizedBridge, payload);
  return {
    ok: true,
    bridge: normalizeBridge(normalizedBridge, 0, { publicOnly: true }),
    result,
    checkedAt: new Date().toISOString(),
  };
}

module.exports = {
  STORAGE_KEY,
  SUPPORTED_ADAPTERS,
  SUPPORTED_DIALECTS,
  normalizeBridge,
  normalizeDialect,
  listBridges,
  listRawBridges,
  saveBridge,
  findBridgeById,
  findBridgeForDevice,
  buildBridgePayload,
  buildProbePayload,
  buildYcyApiBridgePayload,
  normalizeBridgeAck,
  normalizeYcyApiBridgeAck,
  probeBridge,
  executeAction,
  isLoopbackEndpoint,
};
