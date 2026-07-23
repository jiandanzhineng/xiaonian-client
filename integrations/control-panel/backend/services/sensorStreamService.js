'use strict';

// 传感器数据流：把 CUNZHI01（sphincterPressure / tiptoePressure）的实时读数
// 集中到内存里，让 chat.js 在送 LLM 之前能拿到「最近 X 秒发生了什么」。
// 玩法库里的 custom-sensor-0X 系列就是基于这套流。

const logger = require('./logService');

const RECENT_WINDOW_MS = 30 * 1000;       // 只保留最近 30s 的事件
const MAX_RECENT_EVENTS = 32;             // 至多 32 条
const MAX_RECENT_SAMPLES = 60;            // 读数原始样本至多 60 条
const CHANGE_DELTA_THRESHOLD = 3;         // 变化超过 3 才记一条 change 事件（避免抖动噪音）

const state = {
  events: [],                             // [{ at, kind, deviceId, value, prevValue, delta, source }]
  samples: [],                            // [{ at, kind, deviceId, value }]
  perDevice: new Map(),                   // deviceId -> { sphincterPressure, tiptoePressure, lastUpdateAt }
  // LLM 已经消费到哪个事件序号（避免重复注入同样状态）
  consumedIndex: 0,
};

function nowMs() { return Date.now(); }

function appendEvent(evt) {
  state.events.push(evt);
  if (state.events.length > MAX_RECENT_EVENTS) {
    state.events.splice(0, state.events.length - MAX_RECENT_EVENTS);
  }
}

function appendSample(s) {
  state.samples.push(s);
  if (state.samples.length > MAX_RECENT_SAMPLES) {
    state.samples.splice(0, state.samples.length - MAX_RECENT_SAMPLES);
  }
}

function getDeviceSnapshot(deviceId) {
  return state.perDevice.get(deviceId) || {
    sphincterPressure: 0,
    tiptoePressure: 0,
    lastUpdateAt: 0,
  };
}

function setDeviceSnapshot(deviceId, kind, value) {
  const cur = getDeviceSnapshot(deviceId);
  cur[kind] = value;
  cur.lastUpdateAt = nowMs();
  state.perDevice.set(deviceId, cur);
}

// 接收一个 raw sensor 读数，必要时产出一条 change 事件。
// payload: { deviceId, kind: 'sphincterPressure'|'tiptoePressure'|'simulated', value: number, source?: 'device'|'simulator' }
function recordReading(payload) {
  const deviceId = String(payload?.deviceId || '').trim();
  if (!deviceId) return null;
  const kind = String(payload?.kind || '');
  if (!['sphincterPressure', 'tiptoePressure'].includes(kind)) return null;
  const value = Math.max(0, Math.min(100, Math.round(Number(payload?.value) || 0)));
  const source = ['device', 'simulator'].includes(payload?.source) ? payload.source : 'device';
  const prev = getDeviceSnapshot(deviceId);
  const prevValue = prev[kind] ?? 0;
  setDeviceSnapshot(deviceId, kind, value);
  appendSample({ at: nowMs(), kind, deviceId, value, source });
  // 仅当变化超过阈值才记 change 事件（其它只更 sample）
  const delta = value - prevValue;
  if (Math.abs(delta) >= CHANGE_DELTA_THRESHOLD || prev.lastUpdateAt === 0) {
    const evt = {
      at: nowMs(),
      kind,
      deviceId,
      value,
      prevValue,
      delta,
      source,
    };
    appendEvent(evt);
    return evt;
  }
  return null;
}

function getRecentEvents({ sinceMs = 0, deviceId = '', limit = 16 } = {}) {
  const cutoff = nowMs() - RECENT_WINDOW_MS;
  const out = state.events
    .filter((e) => e.at >= cutoff && e.at >= sinceMs)
    .filter((e) => !deviceId || e.deviceId === deviceId)
    .slice(-limit);
  return out;
}

function getUnconsumedEvents({ deviceId = '' } = {}) {
  const out = state.events.slice(state.consumedIndex);
  return deviceId ? out.filter((e) => e.deviceId === deviceId) : out;
}

function markConsumedUpToIndex(idx) {
  if (typeof idx === 'number' && Number.isFinite(idx) && idx >= 0) {
    state.consumedIndex = Math.max(state.consumedIndex, Math.min(idx, state.events.length));
  }
}

function markAllConsumed() {
  state.consumedIndex = state.events.length;
}

function getSnapshot() {
  return {
    now: nowMs(),
    recentWindowMs: RECENT_WINDOW_MS,
    eventCount: state.events.length,
    consumedIndex: state.consumedIndex,
    devices: Array.from(state.perDevice.entries()).map(([id, snap]) => ({ deviceId: id, ...snap })),
    events: state.events.slice(-MAX_RECENT_EVENTS),
    samples: state.samples.slice(-MAX_RECENT_SAMPLES),
  };
}

function reset() {
  state.events = [];
  state.samples = [];
  state.perDevice = new Map();
  state.consumedIndex = 0;
  logger.info('sensor-stream', 'reset');
  return { ok: true, at: nowMs() };
}

module.exports = {
  recordReading,
  getRecentEvents,
  getUnconsumedEvents,
  markConsumedUpToIndex,
  markAllConsumed,
  getSnapshot,
  getDeviceSnapshot,
  reset,
  RECENT_WINDOW_MS,
  MAX_RECENT_EVENTS,
};
