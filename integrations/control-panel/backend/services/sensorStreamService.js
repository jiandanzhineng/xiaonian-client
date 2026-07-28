'use strict';

// 传感器数据流：把 CUNZHI01（sphincterPressure / tiptoePressure）的实时读数
// 集中到内存里，让 chat.js 在送 LLM 之前能拿到「最近 X 秒发生了什么」。
// 玩法库里的 custom-sensor-0X 系列就是基于这套流。

const logger = require('./logService');
const { EventEmitter } = require('events');

const RECENT_WINDOW_MS = 30 * 1000;       // 只保留最近 30s 的事件
const MAX_RECENT_EVENTS = 32;             // 至多 32 条
const MAX_RECENT_SAMPLES = 60;            // 读数原始样本至多 60 条
const CHANGE_DELTA_THRESHOLD = 3;         // 变化超过 3 才记一条 change 事件（避免抖动噪音）
const NORMALIZED_PERCENT_DIGITS = 5;      // 百分比折算精度：让寸止阈值与 UI 细化到 0.00001%
const simHolds = new Map();                   // deviceId|kind -> holdUntil(ms)：手动注入值在 ttl 内压过真机周期上报

const state = {
  events: [],                             // [{ at, kind, deviceId, value, prevValue, delta, source }]
  samples: [],                            // [{ at, kind, deviceId, value }]
  perDevice: new Map(),                   // deviceId -> { sphincterPressure, tiptoePressure, lastUpdateAt }
  trustedPerDevice: new Map(),            // 真机安全/AI 快照，不受仿真 hold 覆盖
  maxScales: new Map(),                   // deviceId|kind -> 归一化上限（默认 100），玩法引擎会按它折算到 0-100
  // LLM 已经消费到哪个事件序号（避免重复注入同样状态）
  consumedIndex: 0,
};

// 实时事件总线：每次 recordReading（含 sub-threshold 样本）都会 emit 'reading'，
// 让 SSE 直播与 autoPilot 能拿到「每一拍」的变化（可视化跳动 + 自动闭环触发）。
const bus = new EventEmitter();
bus.setMaxListeners(64);

function nowMs() { return Date.now(); }

function appendEvent(evt) {
  state.events.push(evt);
  if (state.events.length > MAX_RECENT_EVENTS) {
    const removed = state.events.length - MAX_RECENT_EVENTS;
    state.events.splice(0, removed);
    // consumedIndex is relative to the retained ring buffer, so left-trim it too.
    state.consumedIndex = Math.max(0, state.consumedIndex - removed);
  }
  state.consumedIndex = Math.min(state.consumedIndex, state.events.length);
}

function appendSample(s) {
  state.samples.push(s);
  if (state.samples.length > MAX_RECENT_SAMPLES) {
    state.samples.splice(0, state.samples.length - MAX_RECENT_SAMPLES);
  }
}

function maxScaleKey(deviceId, kind) { return deviceId + '|' + kind; }
function getMaxScale(deviceId, kind) { const v = state.maxScales.get(maxScaleKey(deviceId, kind)); return Number.isFinite(v) && v > 0 ? v : 100; }
function normalizeValue(value, maxScale) {
  const max = Math.max(1, Number(maxScale) || 100);
  return Math.max(0, Math.min(100, Number((((Math.max(0, Number(value) || 0) / max) * 100)).toFixed(NORMALIZED_PERCENT_DIGITS))));
}
function sanitizeRawValue(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  // 保留 0.1 精度，且只做非负钳制；归一化上限只作为玩法折算尺，不应反过来改写原始读数。
  return Math.max(0, Number(num.toFixed(1)));
}
function sanitizeDisplayValue(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  // 显示层保留真机浮点细节；安全、玩法与 AI 事件继续使用上方去噪后的 value。
  return Math.max(0, Number(num.toFixed(3)));
}
function setMaxScale(deviceId, kind, max) {
  const m = Math.max(20, Math.min(500, Number((Number(max) || 100).toFixed(1))));
  state.maxScales.set(maxScaleKey(deviceId, kind), m);
  bus.emit('scale', { deviceId, kind, maxScale: m, at: nowMs() });
  return m;
}
function getDeviceSnapshot(deviceId) {
  return state.perDevice.get(deviceId) || {
    sphincterPressure: 0,
    tiptoePressure: 0,
    sphincterPressureAt: 0,
    tiptoePressureAt: 0,
    lastUpdateAt: 0,
  };
}

function getTrustedDeviceSnapshot(deviceId) {
  return state.trustedPerDevice.get(deviceId) || {
    sphincterPressure: 0,
    tiptoePressure: 0,
    sphincterPressureAt: 0,
    tiptoePressureAt: 0,
    lastUpdateAt: 0,
  };
}

function normalizeDeviceSnapshot(deviceId, snap) {
  const maxSphincterPressure = getMaxScale(deviceId, 'sphincterPressure');
  const maxTiptoePressure = getMaxScale(deviceId, 'tiptoePressure');
  return {
    deviceId,
    sphincterPressure: normalizeValue(snap.sphincterPressure, maxSphincterPressure),
    tiptoePressure: normalizeValue(snap.tiptoePressure, maxTiptoePressure),
    rawSphincterPressure: snap.sphincterPressure,
    rawTiptoePressure: snap.tiptoePressure,
    maxSphincterPressure,
    maxTiptoePressure,
    sphincterPressureAt: Number(snap.sphincterPressureAt) || 0,
    tiptoePressureAt: Number(snap.tiptoePressureAt) || 0,
    lastUpdateAt: snap.lastUpdateAt,
  };
}

function getNormalizedDeviceSnapshot(deviceId) {
  return normalizeDeviceSnapshot(deviceId, getDeviceSnapshot(deviceId));
}

function getNormalizedTrustedDeviceSnapshot(deviceId) {
  return {
    ...normalizeDeviceSnapshot(deviceId, getTrustedDeviceSnapshot(deviceId)),
    trusted: true,
  };
}

function setDeviceSnapshot(deviceId, kind, value, receivedAt = nowMs()) {
  const cur = getDeviceSnapshot(deviceId);
  cur[kind] = value;
  cur[`${kind}At`] = receivedAt;
  cur.lastUpdateAt = receivedAt;
  state.perDevice.set(deviceId, cur);
}

function setTrustedDeviceSnapshot(deviceId, kind, value, receivedAt = nowMs()) {
  const cur = getTrustedDeviceSnapshot(deviceId);
  cur[kind] = value;
  cur[`${kind}At`] = receivedAt;
  cur.lastUpdateAt = receivedAt;
  state.trustedPerDevice.set(deviceId, cur);
}

// 接收一个 raw sensor 读数，必要时产出一条 change 事件。
// payload: { deviceId, kind: 'sphincterPressure'|'tiptoePressure'|'simulated', value: number, source?: 'device'|'simulator' }
function recordReading(payload) {
  const receivedAt = nowMs();
  const deviceId = String(payload?.deviceId || '').trim();
  if (!deviceId) return null;
  const kind = String(payload?.kind || '');
  if (!['sphincterPressure', 'tiptoePressure'].includes(kind)) return null;
  const rawValue = Number(payload?.value);
  if (!Number.isFinite(rawValue)) return null;
  const requestedSource = String(payload?.source || '').trim().toLowerCase();
  const trusted = requestedSource === 'device' && payload?.trusted === true;
  const source = trusted ? 'device' : 'simulator';
  const value = sanitizeRawValue(rawValue);
  const candidateSourceAt = Number(payload?.sourceAt ?? payload?.at);
  const sourceAt = Number.isFinite(candidateSourceAt) && Math.abs(candidateSourceAt - receivedAt) <= RECENT_WINDOW_MS
    ? candidateSourceAt
    : receivedAt;
  const reading = {
    at: sourceAt,
    sourceAt,
    receivedAt,
    deviceId,
    kind,
    value,
    displayValue: sanitizeDisplayValue(rawValue),
    source,
    trusted,
  };

  // Safety consumers receive the trusted physical sample before simulator display holds.
  // This keeps test/demo injection from hiding a real threshold crossing.
  if (trusted) {
    setTrustedDeviceSnapshot(deviceId, kind, value, receivedAt);
    bus.emit('trusted-reading', {
      ...reading,
      deviceSnapshot: getTrustedDeviceSnapshot(deviceId),
    });
  }

  const holdKey = deviceId + '|' + kind;
  // 手动注入（simulator）记一个 hold 窗口，压住真机 250ms 周期上报；device 源在 hold 期内跳过
  if (source === 'simulator' && Number.isFinite(Number(payload?.value))) {
    simHolds.set(holdKey, receivedAt + Math.max(500, Math.min(20000, Number(payload?.ttlMs) || 2500)));
  } else if (simHolds.get(holdKey) && simHolds.get(holdKey) > receivedAt) {
    return null; // hold 只影响展示/玩法快照；可信安全流已在上方独立送达
  } else if (simHolds.get(holdKey)) {
    simHolds.delete(holdKey);
  }
  const prev = getDeviceSnapshot(deviceId);
  const prevValue = prev[kind] ?? 0;
  const wasUninitialized = prev.lastUpdateAt === 0;
  setDeviceSnapshot(deviceId, kind, value, receivedAt);
  appendSample(reading);

  // 不论是否越过变化阈值，都对外广播这一拍（样本身），供前端实时仪表与自动闭环订阅。
  const snapshot = getDeviceSnapshot(deviceId);
  bus.emit('reading', {
    ...reading,
    deviceSnapshot: snapshot,
  });

  // 仅当变化超过阈值才记 change 事件（其它只更 sample）
  const delta = value - prevValue;
  if (Math.abs(delta) >= CHANGE_DELTA_THRESHOLD || wasUninitialized) {
    const evt = {
      ...reading,
      prevValue,
      delta,
    };
    appendEvent(evt);
    bus.emit('change', evt);
    return evt;
  }
  return null;
}

function getRecentEvents({ sinceMs = 0, deviceId = '', limit = 16, trustedOnly = false } = {}) {
  const cutoff = nowMs() - RECENT_WINDOW_MS;
  const out = state.events
    .filter((e) => e.at >= cutoff && e.at >= sinceMs)
    .filter((e) => !deviceId || e.deviceId === deviceId)
    .filter((e) => !trustedOnly || e.trusted === true)
    .slice(-limit);
  return out;
}

function getUnconsumedEvents({ deviceId = '', trustedOnly = false } = {}) {
  const out = state.events.slice(state.consumedIndex);
  return out
    .filter((e) => !deviceId || e.deviceId === deviceId)
    .filter((e) => !trustedOnly || e.trusted === true);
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
    devices: Array.from(state.perDevice.entries()).map(([id, snap]) => ({ deviceId: id, ...snap, maxSphincterPressure: getMaxScale(id, 'sphincterPressure'), maxTiptoePressure: getMaxScale(id, 'tiptoePressure') })),
    events: state.events.slice(-MAX_RECENT_EVENTS),
    samples: state.samples.slice(-MAX_RECENT_SAMPLES),
  };
}

function getNormalizedSnapshot() {
  return {
    now: nowMs(),
    recentWindowMs: RECENT_WINDOW_MS,
    eventCount: state.events.length,
    consumedIndex: state.consumedIndex,
    devices: Array.from(state.perDevice.keys()).map((id) => getNormalizedDeviceSnapshot(id)),
    events: state.events.slice(-MAX_RECENT_EVENTS),
    samples: state.samples.slice(-MAX_RECENT_SAMPLES),
  };
}

function getTrustedSnapshot() {
  return {
    now: nowMs(),
    recentWindowMs: RECENT_WINDOW_MS,
    devices: Array.from(state.trustedPerDevice.entries()).map(([id, snap]) => ({
      deviceId: id,
      ...snap,
      maxSphincterPressure: getMaxScale(id, 'sphincterPressure'),
      maxTiptoePressure: getMaxScale(id, 'tiptoePressure'),
      trusted: true,
    })),
    events: state.events.filter((event) => event.trusted === true).slice(-MAX_RECENT_EVENTS),
    samples: state.samples.filter((sample) => sample.trusted === true).slice(-MAX_RECENT_SAMPLES),
  };
}

function getNormalizedTrustedSnapshot() {
  return {
    now: nowMs(),
    recentWindowMs: RECENT_WINDOW_MS,
    devices: Array.from(state.trustedPerDevice.keys()).map((id) => getNormalizedTrustedDeviceSnapshot(id)),
    events: state.events.filter((event) => event.trusted === true).slice(-MAX_RECENT_EVENTS),
    samples: state.samples.filter((sample) => sample.trusted === true).slice(-MAX_RECENT_SAMPLES),
  };
}

function reset(deviceId = '') {
  const targetId = String(deviceId || '').trim();
  if (targetId) {
    let retainedConsumed = 0;
    const nextEvents = [];
    state.events.forEach((evt, index) => {
      if (evt?.deviceId === targetId) return;
      nextEvents.push(evt);
      if (index < state.consumedIndex) retainedConsumed += 1;
    });
    state.events = nextEvents;
    state.samples = state.samples.filter((sample) => sample?.deviceId !== targetId);
    state.perDevice.delete(targetId);
    state.trustedPerDevice.delete(targetId);
    state.consumedIndex = retainedConsumed;
    for (const holdKey of Array.from(simHolds.keys())) {
      if (holdKey.startsWith(targetId + '|')) simHolds.delete(holdKey);
    }
    bus.emit('reset', { at: nowMs(), deviceId: targetId });
    logger.info('sensor-stream', `reset ${targetId}`);
    return { ok: true, at: nowMs(), deviceId: targetId };
  }
  state.events = [];
  state.samples = [];
  state.perDevice = new Map();
  state.trustedPerDevice = new Map();
  state.consumedIndex = 0;
  simHolds.clear();
  bus.emit('reset', { at: nowMs() });
  logger.info('sensor-stream', 'reset');
  return { ok: true, at: nowMs() };
}

// 订阅实时读数（每条样本一拍）。返回取消订阅函数。
function onReading(handler) {
  if (typeof handler !== 'function') return () => {};
  bus.on('reading', handler);
  return () => bus.off('reading', handler);
}
function onTrustedReading(handler) {
  if (typeof handler !== 'function') return () => {};
  bus.on('trusted-reading', handler);
  return () => bus.off('trusted-reading', handler);
}
function onChange(handler) {
  if (typeof handler !== 'function') return () => {};
  bus.on('change', handler);
  return () => bus.off('change', handler);
}
function onReset(handler) {
  if (typeof handler !== 'function') return () => {};
  bus.on('reset', handler);
  return () => bus.off('reset', handler);
}

function holdSimValue(deviceId, kind, value, ttlMs) { return recordReading({ deviceId, kind, value, source: 'simulator', ttlMs }); }
function clearHolds() { simHolds.clear(); }

function onScale(handler) { if (typeof handler !== 'function') return () => {}; bus.on('scale', handler); return () => { try { bus.off('scale', handler); } catch (_) {} }; }
module.exports = { holdSimValue, clearHolds, getMaxScale, setMaxScale, normalizeValue, onScale,
  recordReading,
  getRecentEvents,
  getUnconsumedEvents,
  markConsumedUpToIndex,
  markAllConsumed,
  getSnapshot,
  getDeviceSnapshot,
  getNormalizedSnapshot,
  getNormalizedDeviceSnapshot,
  getTrustedSnapshot,
  getTrustedDeviceSnapshot,
  getNormalizedTrustedSnapshot,
  getNormalizedTrustedDeviceSnapshot,
  onReading,
  onTrustedReading,
  onChange,
  onReset,
  reset,
  RECENT_WINDOW_MS,
  MAX_RECENT_EVENTS,
};
