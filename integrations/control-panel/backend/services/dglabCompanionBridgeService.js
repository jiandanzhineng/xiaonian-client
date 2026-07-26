'use strict';

const { WebSocket } = require('ws');

const DIALECT = 'dglab-app-companion';
const DGLAB_PAIRING_PREFIX = 'https://www.dungeon-lab.com/app-download.php#DGLAB-SOCKET#';
const DEFAULT_TIMEOUT_MS = 3500;
const MAX_PULSE_FRAMES = 100;
const MAX_DGLAB_MESSAGE_BYTES = 4096;

const sessions = new Map();

function cleanString(value, fallback = '', max = 160) {
  const text = String(value ?? '').trim();
  return (text || fallback).slice(0, max);
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function makeDglabError(code, message, status = 502, body = undefined) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  if (body !== undefined) error.body = body;
  return error;
}

function parseJson(data) {
  try {
    return JSON.parse(Buffer.isBuffer(data) ? data.toString('utf8') : String(data));
  } catch (_) {
    return null;
  }
}

function parseBindMessage(body = {}) {
  if (!body || typeof body !== 'object' || body.type !== 'bind') return null;
  const message = cleanString(body.message, '', 40);
  const clientId = cleanString(body.clientId, '', 120);
  const targetId = cleanString(body.targetId, '', 120);
  return {
    type: 'bind',
    clientId,
    targetId,
    message,
    intro: message === 'targetId' && !!clientId,
    bound: message === '200' && !!clientId && !!targetId,
    failed: ['400', '401'].includes(message),
  };
}

function parseStrengthReport(message) {
  const text = cleanString(message, '', 120);
  if (!text.startsWith('strength-')) return null;
  const parts = text.replace('strength-', '').split('+');
  if (parts.length !== 4) return null;
  const [a, b, aLimit, bLimit] = parts.map((item) => Number.parseInt(item, 10));
  if (![a, b, aLimit, bLimit].every(Number.isFinite)) return null;
  return {
    channelA: a,
    channelB: b,
    limitA: aLimit,
    limitB: bLimit,
  };
}

function convertWaveFrequency(inputFreq) {
  const value = clampNumber(inputFreq, 10, 1000, 10);
  if (value <= 100) return value;
  if (value <= 600) return Math.floor((value - 100) / 5) + 100;
  return Math.floor((value - 600) / 10) + 200;
}

function byteHex(value) {
  return clampNumber(value, 0, 255, 0).toString(16).toUpperCase().padStart(2, '0');
}

function frameObjectToHex(frame, index) {
  if (!frame || typeof frame !== 'object') {
    throw makeDglabError('DGLAB_COMPANION_WAVEFORM_FRAME_INVALID', `DG-Lab 波形第 ${index} 帧必须是 HEX 字符串或帧对象。`, 400);
  }
  const freqs = Array.isArray(frame.freqs) ? frame.freqs : [];
  const strengths = Array.isArray(frame.strengths) ? frame.strengths : [];
  if (freqs.length !== 4 || strengths.length !== 4) {
    throw makeDglabError('DGLAB_COMPANION_WAVEFORM_FRAME_INVALID', `DG-Lab 波形第 ${index} 帧必须包含 4 组频率和 4 组强度。`, 400);
  }
  const freqHex = freqs.map((freq, groupIndex) => {
    const raw = Number(freq);
    if (!Number.isFinite(raw) || raw < 10 || raw > 1000) {
      throw makeDglabError('DGLAB_COMPANION_WAVEFORM_FRAME_INVALID', `DG-Lab 波形第 ${index} 帧第 ${groupIndex + 1} 组频率超出 10-1000。`, 400);
    }
    return byteHex(convertWaveFrequency(raw));
  }).join('');
  const strengthHex = strengths.map((strength, groupIndex) => {
    const raw = Number(strength);
    if (!Number.isFinite(raw) || raw < 0 || raw > 100) {
      throw makeDglabError('DGLAB_COMPANION_WAVEFORM_FRAME_INVALID', `DG-Lab 波形第 ${index} 帧第 ${groupIndex + 1} 组强度超出 0-100。`, 400);
    }
    return byteHex(raw);
  }).join('');
  return `${freqHex}${strengthHex}`;
}

function normalizePulseFrames(input) {
  const source = Array.isArray(input) ? input : [];
  if (!source.length) {
    throw makeDglabError(
      'DGLAB_COMPANION_WAVEFORM_FRAMES_REQUIRED',
      'DG-Lab 伴生桥发送波形需要显式 waveformFrames/frames，不能只给 waveformId 后虚构波形。',
      400,
    );
  }

  const frames = source.slice(0, MAX_PULSE_FRAMES).map((frame, index) => {
    if (typeof frame === 'string') {
      const hex = frame.trim().toUpperCase();
      if (!/^[0-9A-F]{16}$/.test(hex)) {
        throw makeDglabError('DGLAB_COMPANION_WAVEFORM_FRAME_INVALID', `DG-Lab 波形第 ${index + 1} 帧必须是 8 字节 HEX。`, 400);
      }
      return hex;
    }
    return frameObjectToHex(frame, index + 1);
  });

  return {
    frames,
    originalCount: source.length,
    truncated: source.length > frames.length,
  };
}

function normalizeChannel(input, fallback = 'A') {
  const key = cleanString(input, fallback, 8).toUpperCase();
  if (key === '1' || key === 'A') return { letter: 'A', number: 1 };
  if (key === '2' || key === 'B') return { letter: 'B', number: 2 };
  return normalizeChannel(fallback, 'A');
}

function channelsFromPayload(payload = {}) {
  const explicit = payload.channels || payload.channel || payload.targetChannel;
  const raw = Array.isArray(explicit) ? explicit : [explicit].filter((item) => item !== undefined && item !== null && item !== '');
  const normalized = raw.flatMap((item) => {
    const key = cleanString(item, '', 8).toUpperCase();
    if (key === 'AB' || key === 'BA' || key === 'ALL') return [normalizeChannel('A'), normalizeChannel('B')];
    return [normalizeChannel(key)];
  });
  const channels = normalized.length
    ? normalized
    : (payload.action === 'stop' ? [normalizeChannel('A'), normalizeChannel('B')] : [normalizeChannel('A')]);
  const seen = new Set();
  return channels.filter((channel) => {
    if (seen.has(channel.letter)) return false;
    seen.add(channel.letter);
    return true;
  });
}

function dglabModeValue(mode) {
  const key = cleanString(mode, 'set', 20).toLowerCase();
  if (key === 'decrease' || key === 'down') return 0;
  if (key === 'increase' || key === 'up') return 1;
  return 2;
}

function dglabStrengthValue(payload = {}, bridge = {}) {
  const maxStrength = clampNumber(bridge.dglabMaxStrength || bridge.maxStrength, 1, 200, 200);
  const raw = payload.dglabValue ?? payload.strengthValue ?? payload.value ?? payload.intensity;
  const number = Number(raw);
  if (!Number.isFinite(number)) return 0;
  const directDglabValue = payload.dglabValue !== undefined || payload.strengthValue !== undefined || number > 100;
  const value = directDglabValue ? number : number * 2;
  return clampNumber(value, 0, maxStrength, 0);
}

function waveformFramesFromPayload(payload = {}) {
  if (Array.isArray(payload.waveformFrames)) return payload.waveformFrames;
  if (Array.isArray(payload.pulseFrames)) return payload.pulseFrames;
  if (Array.isArray(payload.frames)) return payload.frames;
  if (Array.isArray(payload.waveform?.frames)) return payload.waveform.frames;
  return [];
}

function buildDglabCompanionMessages(payload = {}, bridge = {}) {
  const action = cleanString(payload.action, 'set', 24).toLowerCase();
  if (action === 'probe') return { messages: [], meta: { noDeviceOutput: true } };

  if (action === 'stop') {
    return {
      messages: ['clear-1', 'clear-2', 'strength-1+2+0', 'strength-2+2+0'],
      meta: { hardStop: true },
    };
  }

  const capability = cleanString(payload.capability, 'strength', 40);
  const channels = channelsFromPayload(payload);

  if (capability === 'waveform') {
    const normalized = normalizePulseFrames(waveformFramesFromPayload(payload));
    const value = dglabStrengthValue(payload, bridge);
    const messages = channels.flatMap((channel) => [
      `clear-${channel.number}`,
      `strength-${channel.number}+2+${value}`,
      `pulse-${channel.letter}:${JSON.stringify(normalized.frames)}`,
    ]);
    return {
      messages,
      meta: {
        strengthValue: value,
        frameCount: normalized.frames.length,
        originalFrameCount: normalized.originalCount,
        truncated: normalized.truncated,
      },
    };
  }

  const value = dglabStrengthValue(payload, bridge);
  const mode = dglabModeValue(payload.mode);
  return {
    messages: channels.map((channel) => `strength-${channel.number}+${mode}+${value}`),
    meta: { strengthValue: value, mode },
  };
}

function buildPairingUrl(endpoint, clientId) {
  const id = cleanString(clientId, '', 160);
  if (!id) return '';
  try {
    const url = new URL(endpoint);
    const wsUrl = `${url.protocol}//${url.host}/${encodeURIComponent(id)}`;
    return `${DGLAB_PAIRING_PREFIX}${wsUrl}`;
  } catch (_) {
    return `${DGLAB_PAIRING_PREFIX}${cleanString(endpoint, '', 300).replace(/\/$/, '')}/${encodeURIComponent(id)}`;
  }
}

function sessionKey(bridge = {}) {
  return `${cleanString(bridge.id, 'dglab-companion', 120)}::${cleanString(bridge.endpoint, '', 300)}`;
}

class DGLabCompanionSession {
  constructor(bridge = {}) {
    this.updateBridge(bridge);
    this.ws = null;
    this.connectPromise = null;
    this.clientId = '';
    this.targetId = '';
    this.bound = false;
    this.lastError = null;
    this.lastBody = null;
    this.strength = null;
    this.boundWaiters = [];
  }

  updateBridge(bridge = {}) {
    this.bridge = { ...bridge };
    this.bridgeId = cleanString(bridge.id, 'dglab-companion', 120);
    this.endpoint = cleanString(bridge.endpoint, '', 300);
    this.timeoutMs = clampNumber(bridge.timeoutMs, 500, 15000, DEFAULT_TIMEOUT_MS);
  }

  isOpen() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  publicState() {
    const connected = this.isOpen();
    return {
      connected,
      ready: connected && this.bound,
      bound: this.bound,
      clientId: this.clientId,
      targetId: this.targetId,
      pairingUrl: buildPairingUrl(this.endpoint, this.clientId),
      strength: this.strength,
      lastMessage: this.lastBody,
      message: this.bound ? 'DG-Lab APP 已绑定' : (this.clientId ? '等待 DG-Lab APP 绑定' : '等待伴生桥连接'),
    };
  }

  async connect() {
    if (this.isOpen() && this.clientId) return this.publicState();
    if (this.connectPromise) return this.connectPromise;
    if (!this.endpoint) {
      throw makeDglabError('DGLAB_COMPANION_ENDPOINT_REQUIRED', 'DG-Lab 伴生桥缺少 WebSocket endpoint。', 400);
    }

    this.connectPromise = new Promise((resolve, reject) => {
      let settled = false;
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.connectPromise = null;
        fn(value);
      };
      const timer = setTimeout(() => {
        this.close('connect-timeout');
        finish(reject, makeDglabError('DGLAB_COMPANION_BIND_INTRO_TIMEOUT', 'DG-Lab 伴生桥连接后没有返回 clientId。', 504));
      }, this.timeoutMs);

      const headers = this.bridge.apiKey
        ? { [this.bridge.authHeaderName || 'Authorization']: `Bearer ${this.bridge.apiKey}` }
        : undefined;
      this.ws = new WebSocket(this.endpoint, { headers });

      this.ws.on('message', (data) => {
        const body = parseJson(data);
        this.handleMessage(body);
        if (!settled && this.clientId) finish(resolve, this.publicState());
      });
      this.ws.once('open', () => {});
      this.ws.once('error', (error) => {
        this.lastError = error;
        finish(reject, error);
      });
      this.ws.once('close', () => {
        const wasSettled = settled;
        this.ws = null;
        this.bound = false;
        this.targetId = '';
        this.notifyBoundWaiters();
        if (!wasSettled) {
          finish(reject, makeDglabError('DGLAB_COMPANION_SOCKET_CLOSED', 'DG-Lab 伴生桥连接已断开。', 502));
        }
      });
    });

    return this.connectPromise;
  }

  handleMessage(body) {
    if (!body || typeof body !== 'object') return;
    this.lastBody = body;
    const bind = parseBindMessage(body);
    if (bind?.intro) {
      this.clientId = bind.clientId;
      return;
    }
    if (bind?.bound) {
      this.clientId = bind.clientId;
      this.targetId = bind.targetId;
      this.bound = true;
      this.notifyBoundWaiters();
      return;
    }
    if (bind?.failed) {
      this.lastError = makeDglabError('DGLAB_COMPANION_BIND_FAILED', `DG-Lab APP 绑定失败：${bind.message}`, 409, body);
      this.notifyBoundWaiters();
      return;
    }
    if (body.type === 'msg') {
      const report = parseStrengthReport(body.message);
      if (report) this.strength = report;
    }
  }

  waitForBound(timeoutMs = this.timeoutMs) {
    if (this.bound) return Promise.resolve(this.publicState());
    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject, timer: null };
      waiter.timer = setTimeout(() => {
        this.boundWaiters = this.boundWaiters.filter((item) => item !== waiter);
        reject(makeDglabError(
          'DGLAB_COMPANION_NOT_BOUND',
          'DG-Lab 伴生桥已连接，但 APP 尚未绑定。请先用探活返回的绑定地址扫码/打开。',
          409,
          this.publicState(),
        ));
      }, clampNumber(timeoutMs, 100, 15000, this.timeoutMs));
      this.boundWaiters.push(waiter);
    });
  }

  notifyBoundWaiters() {
    const waiters = this.boundWaiters.splice(0);
    for (const waiter of waiters) {
      clearTimeout(waiter.timer);
      if (this.bound) waiter.resolve(this.publicState());
      else waiter.reject(this.lastError || makeDglabError('DGLAB_COMPANION_NOT_BOUND', 'DG-Lab APP 尚未绑定。', 409));
    }
  }

  sendProtocolMessage(message) {
    if (!this.isOpen()) {
      throw makeDglabError('DGLAB_COMPANION_SOCKET_CLOSED', 'DG-Lab 伴生桥未连接。', 502);
    }
    if (!this.bound || !this.clientId || !this.targetId) {
      throw makeDglabError('DGLAB_COMPANION_NOT_BOUND', 'DG-Lab APP 尚未绑定，不能输出。', 409, this.publicState());
    }
    const envelope = {
      type: 'msg',
      clientId: this.clientId,
      targetId: this.targetId,
      message,
    };
    const text = JSON.stringify(envelope);
    if (Buffer.byteLength(text, 'utf8') > MAX_DGLAB_MESSAGE_BYTES) {
      throw makeDglabError('DGLAB_COMPANION_PAYLOAD_TOO_LARGE', 'DG-Lab 单条消息超过协议长度限制，请减少波形帧数。', 400);
    }
    this.ws.send(text);
    return envelope;
  }

  close(reason = 'manual-close') {
    this.lastError = reason;
    this.bound = false;
    this.targetId = '';
    this.notifyBoundWaiters();
    if (this.ws) {
      try { this.ws.close(); } catch (_) {}
    }
    this.ws = null;
    this.connectPromise = null;
  }
}

function getSession(bridge = {}) {
  const key = sessionKey(bridge);
  for (const [existingKey, session] of sessions) {
    if (session.bridgeId === cleanString(bridge.id, 'dglab-companion', 120) && existingKey !== key) {
      session.close('replaced');
      sessions.delete(existingKey);
    }
  }
  const existing = sessions.get(key);
  if (existing) {
    existing.updateBridge(bridge);
    return existing;
  }
  const session = new DGLabCompanionSession(bridge);
  sessions.set(key, session);
  return session;
}

async function probeBridge(bridge = {}) {
  const session = getSession(bridge);
  await session.connect();
  const state = session.publicState();
  return {
    ok: true,
    transport: 'websocket',
    dialect: DIALECT,
    ready: state.ready,
    state,
    pairingUrl: state.pairingUrl,
    message: state.ready ? 'DG-Lab APP 已绑定' : 'DG-Lab 伴生桥在线，等待 APP 绑定',
  };
}

async function executeBridgePayload(bridge = {}, payload = {}) {
  const session = getSession(bridge);
  const built = buildDglabCompanionMessages(payload, bridge);
  await session.connect();
  if (!session.bound) await session.waitForBound(Math.min(session.timeoutMs, 1500));
  const sent = built.messages.map((message) => session.sendProtocolMessage(message));
  return {
    ok: true,
    transport: 'websocket',
    dialect: DIALECT,
    sent: sent.map((item) => item.message),
    envelopes: sent,
    meta: built.meta,
    state: session.publicState(),
    message: payload.action === 'stop' ? 'DG-Lab 已发送归零停止' : 'DG-Lab 指令已发送',
  };
}

async function sendBridgePayload(bridge = {}, payload = {}) {
  if (payload.action === 'probe') return probeBridge(bridge);
  return executeBridgePayload(bridge, payload);
}

async function closeAll() {
  for (const session of sessions.values()) session.close('close-all');
  sessions.clear();
}

module.exports = {
  DIALECT,
  MAX_PULSE_FRAMES,
  MAX_DGLAB_MESSAGE_BYTES,
  buildDglabCompanionMessages,
  buildPairingUrl,
  closeAll,
  convertWaveFrequency,
  dglabStrengthValue,
  normalizePulseFrames,
  parseBindMessage,
  parseStrengthReport,
  probeBridge,
  sendBridgePayload,
  _sessions: sessions,
};
