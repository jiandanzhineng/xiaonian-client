'use strict';

// 自动闭环驾驶舱：当「传感器读数产生显著变化（越过 sensörStreamService 的变化阈值）」时，
// 自动跑一轮 LLM 对话（复用 routes/chat.js 的 autoPilotTurn，与人工 /send 完全相同的
// director 路线 + 传感器上下文注入 + 安全门），由小念按实时读数自由导演剧情并主动调 set_output 控制真机。
// 输出（回复 + 下发指令）通过 onOutput 事件总线推给 SSE，前端实时收。
//
// 触发节流：1) 读数连拍时先 debounce 合并；2) 两轮之间最小间隔；3) AI 已配置；4) 有真机在线；
// 5) 存在「尚未喂给 LLM」的传感器事件；6) 本轮 busy 时不重入。

const { EventEmitter } = require('events');
const sensorStream = require('./sensorStreamService');
const deviceSpiritService = require('./deviceSpiritService');
const playDriver = require('./playDriverService');
const reportingService = require('./reportingService');
const aiTurnControl = require('./aiTurnControlService');
const logger = require('../utils/logger');

const AUTOPILOT_MIN_INTERVAL_MS = 6000;  // 两轮自动回合之间最小间隔
const AUTOPILOT_DEBOUNCE_MS = 1500;     // 读数稳定后再触发（合并连续 report）
const AUTOPILOT_PROACTIVE_MIN_MS = 45_000; // 小念主动回合：随机最短间隔
const AUTOPILOT_PROACTIVE_MAX_MS = 135_000; // 小念主动回合：随机最长间隔
const AUTOPILOT_PROACTIVE_POSTPONE_MS = 18_000; // 忙碌/玩法占用时短暂顺延
const AUTOPILOT_SESSION = 'setup';      // 与前端 /send 使用的同一会话，保证剧情连续

const bus = new EventEmitter();
bus.setMaxListeners(64);

const state = {
  enabled: false,
  busy: false,
  lastFireAt: 0,
  lastReplyAt: 0,
  fireCount: 0,
  proactiveEnabled: false,
  proactiveFireCount: 0,
  lastProactiveAt: 0,
  nextProactiveAt: 0,
  proactiveTimer: null,
  debounceTimer: null,
  deviceId: '',
  reportingDeviceId: '',
};

let attached = false;
let detachSensor = null;

function aiConfigured() {
  try {
    const c = deviceSpiritService.getRawConfig() || {};
    return Boolean(c.apiKeySaved && c.apiKey);
  } catch (_) { return false; }
}

function hasConnectedDevice(deviceId = '') {
  try {
    const deviceService = require('./deviceService');
    const list = typeof deviceService.listDevicesForApi === 'function' ? deviceService.listDevicesForApi() : [];
    const targetId = String(deviceId || '').trim();
    return Array.isArray(list) && list.some((d) => d && d.connected && (!targetId || d.id === targetId));
  } catch (_) { return true; }
}

function resolveConnectedDeviceId(deviceId = '') {
  const targetId = String(deviceId || '').trim();
  try {
    const deviceService = require('./deviceService');
    const list = typeof deviceService.listDevicesForApi === 'function' ? deviceService.listDevicesForApi() : [];
    if (!Array.isArray(list)) return targetId;
    if (targetId && list.some((d) => d && d.connected && d.id === targetId)) return targetId;
    const online = list.find((d) => d && d.connected && d.id);
    return String(online?.id || targetId || '').trim();
  } catch (_) {
    return targetId;
  }
}

function reconcileTargetDevice() {
  if (!state.enabled && !state.proactiveEnabled) {
    syncReportingLease('');
    return '';
  }
  const resolved = resolveConnectedDeviceId(state.deviceId);
  if (resolved !== state.deviceId) {
    logger.info('autoPilot', `rebind target device ${state.deviceId || '(empty)'} -> ${resolved || '(none)'}`);
    state.deviceId = resolved;
  }
  syncReportingLease(state.deviceId);
  return state.deviceId;
}

function syncReportingLease(deviceId = '') {
  const targetId = String(deviceId || '').trim();
  if (state.reportingDeviceId === targetId) return;
  if (state.reportingDeviceId) {
    try { reportingService.endLiveMonitoring(state.reportingDeviceId); } catch (_) {}
    state.reportingDeviceId = '';
  }
  if (!targetId) return;
  try {
    const registration = reportingService.beginLiveMonitoring(targetId);
    if (registration?.registered === true || registration === true) state.reportingDeviceId = targetId;
  } catch (error) {
    logger.warn('autoPilot', `failed to acquire realtime reporting for ${targetId}`, error?.message || error);
  }
}

function compactManualPlayStatus(status, fallbackDeviceId = '') {
  const source = status && typeof status === 'object' ? status : {};
  return {
    sid: String(source.sid || AUTOPILOT_SESSION),
    playId: String(source.playId || '').trim(),
    title: String(source.title || '本地玩法').trim() || '本地玩法',
    deviceId: String(source.deviceId || fallbackDeviceId || '').trim(),
  };
}

function findManualPlayForTarget(deviceId = '') {
  const targetId = String(deviceId || '').trim();
  try {
    if (!playDriver) return null;
    const statuses = typeof playDriver.listStatuses === 'function' ? playDriver.listStatuses() : [];
    const running = Array.isArray(statuses) ? statuses.filter((s) => s && s.running !== false) : [];
    if (targetId) {
      const sameDevice = running.find((s) => String(s.deviceId || '').trim() === targetId);
      if (sameDevice) return compactManualPlayStatus(sameDevice, targetId);
    }
    const setupRunning = typeof playDriver.isRunning === 'function' && playDriver.isRunning(AUTOPILOT_SESSION);
    if (setupRunning) {
      const setupStatus =
        (typeof playDriver.getStatus === 'function' ? playDriver.getStatus(AUTOPILOT_SESSION) : null)
        || running.find((s) => String(s.sid || '').trim() === AUTOPILOT_SESSION)
        || null;
      const setupDeviceId = String(setupStatus?.deviceId || '').trim();
      if (!targetId || !setupDeviceId || setupDeviceId === targetId) {
        return compactManualPlayStatus(setupStatus || { sid: AUTOPILOT_SESSION, running: true }, targetId);
      }
    }
    if (!targetId && running[0]) return compactManualPlayStatus(running[0], targetId);
    return null;
  } catch (_) {
    return null;
  }
}

function isManualPlayActiveForTarget(deviceId = '') {
  return !!findManualPlayForTarget(deviceId);
}

function proactiveDelay() {
  return Math.round(AUTOPILOT_PROACTIVE_MIN_MS + Math.random() * (AUTOPILOT_PROACTIVE_MAX_MS - AUTOPILOT_PROACTIVE_MIN_MS));
}

function clearProactiveTimer() {
  if (state.proactiveTimer) {
    clearTimeout(state.proactiveTimer);
    state.proactiveTimer = null;
  }
}

function scheduleProactiveTurn(delayMs = proactiveDelay()) {
  clearProactiveTimer();
  if (!state.proactiveEnabled) {
    state.nextProactiveAt = 0;
    return;
  }
  const safeDelay = Math.max(1000, Number(delayMs) || AUTOPILOT_PROACTIVE_POSTPONE_MS);
  state.nextProactiveAt = Date.now() + safeDelay;
  state.proactiveTimer = setTimeout(() => {
    state.proactiveTimer = null;
    void tryProactiveFire();
  }, safeDelay);
  bus.emit('status', status());
}

function compactSensorSnapshot(deviceId = '') {
  try {
    const snapshot = sensorStream.getNormalizedTrustedSnapshot
      ? sensorStream.getNormalizedTrustedSnapshot()
      : (sensorStream.getNormalizedSnapshot ? sensorStream.getNormalizedSnapshot() : sensorStream.getSnapshot());
    const targetId = String(deviceId || '').trim();
    const devices = Array.isArray(snapshot?.devices) ? snapshot.devices : [];
    const filtered = targetId ? devices.filter((d) => String(d?.deviceId || '').trim() === targetId) : devices;
    return filtered.slice(0, 3).map((d) => {
      const rawSp = Number(d.rawSphincterPressure ?? d.sphincterPressure) || 0;
      const rawTt = Number(d.rawTiptoePressure ?? d.tiptoePressure) || 0;
      const maxSp = Number(d.maxSphincterPressure) || 100;
      const maxTt = Number(d.maxTiptoePressure) || 100;
      const sp = Number(d.sphincterPressure) || 0;
      const tt = Number(d.tiptoePressure) || 0;
      return `设备 ${String(d.deviceId || '').slice(-6) || '当前'}：气压=${sp}/100（原始 ${rawSp}/${maxSp}），踮脚=${tt}/100（原始 ${rawTt}/${maxTt}）`;
    });
  } catch (_) {
    return [];
  }
}

function compactRecentSensorEvents(deviceId = '') {
  try {
    const events = sensorStream.getRecentEvents({
      deviceId: String(deviceId || '').trim(),
      limit: 6,
      trustedOnly: true,
    });
    if (!Array.isArray(events)) return [];
    return events.map((e) => {
      const kindLabel = e.kind === 'sphincterPressure' ? '气压' : (e.kind === 'tiptoePressure' ? '踮脚' : String(e.kind || '感应'));
      const arrow = Number(e.delta) > 0 ? '上升' : (Number(e.delta) < 0 ? '回落' : '持平');
      return `${kindLabel} ${e.prevValue}→${e.value}（${arrow} ${Math.abs(Number(e.delta) || 0)}）`;
    });
  } catch (_) {
    return [];
  }
}

function buildProactiveReminder(deviceId = '') {
  const snapshotLines = compactSensorSnapshot(deviceId);
  const eventLines = compactRecentSensorEvents(deviceId);
  const sensorBlock = snapshotLines.length > 0
    ? snapshotLines.join('\n')
    : '暂无可用读数快照。没有读数时，只能轻量推进气氛，不要虚构体感突变。';
  const eventBlock = eventLines.length > 0
    ? eventLines.join('\n')
    : '最近没有明显变化；可以用等待、观察、轻声试探推进，但不要写成剧烈变化。';
  return [
    '小念主动回合：用户暂时没有发消息。',
    'capability=strength',
    '【设备当前读数快照】',
    sensorBlock,
    '【最近体感变化】',
    eventBlock,
    '【主动规则】',
    '你可以按时间自然开口推进一小步；如果读数升高、回落或持续稳定，就把它写成剧情里的客观变化。',
    '需要改变体感时必须同步调用 set_output 或 stop_output；没有明显读数变化时只做轻量、短促、可停止的输出意图。',
    '本地玩法运行时你必须让位；任何输出都不能绕过安全上限、冷却和急停。',
  ].join('\n');
}

function canRunTurn() {
  reconcileTargetDevice();
  if (!aiConfigured()) return false;
  if (!hasConnectedDevice(state.deviceId)) return false;
  if (isManualPlayActiveForTarget(state.deviceId)) {
    logger.info('autoPilot', `skip fire: manual play is controlling ${state.deviceId || AUTOPILOT_SESSION}`);
    return false;
  }
  return true;
}

async function runAutoTurn({ trigger, message, systemReminder = '' }) {
  state.busy = true;
  state.lastFireAt = Date.now();
  bus.emit('status', status());
  try {
    // 懒加载 routes/chat，避免模块加载期循环依赖。
    const chat = require('../routes/chat');
    const out = await chat.autoPilotTurn({
      sid: AUTOPILOT_SESSION,
      deviceId: state.deviceId || '',
      message,
      systemReminder,
      trigger,
    });
    if (out && out.ok) {
      state.fireCount += 1;
      if (trigger === 'proactive') {
        state.proactiveFireCount += 1;
        state.lastProactiveAt = Date.now();
      }
      state.lastReplyAt = Date.now();
      bus.emit('output', {
        at: Date.now(),
        trigger,
        reply: String(out.reply || ''),
        commands: Array.isArray(out.commands) ? out.commands : [],
        usedTools: Number(out.usedTools) || 0,
        historyLength: out.historyLength,
      });
    } else {
      bus.emit('error', { at: Date.now(), trigger, message: (out && out.error) || 'AUTOPILOT_TURN_FAILED' });
    }
  } catch (e) {
    if (!aiTurnControl.isCancellationError(e)) {
      bus.emit('error', { at: Date.now(), trigger, message: e?.message || String(e) });
      logger.warn('autoPilot', 'turn failed', e?.message || e);
    }
  } finally {
    state.busy = false;
    bus.emit('status', status());
  }
}

async function tryFire() {
  if (!state.enabled || state.busy) return;
  const now = Date.now();
  if (now - state.lastFireAt < AUTOPILOT_MIN_INTERVAL_MS) return;
  if (!canRunTurn()) return;
  const filter = state.deviceId ? { deviceId: state.deviceId } : {};
  const unconsumed = sensorStream.getUnconsumedEvents({ ...filter, trustedOnly: true });
  if (!Array.isArray(unconsumed) || unconsumed.length === 0) return;

  await runAutoTurn({
    trigger: 'sensor',
    message: '实时读数已变化，请按当前状态推进剧情。',
  });
}

async function tryProactiveFire() {
  if (!state.proactiveEnabled) return;
  const now = Date.now();
  const tooSoon = now - state.lastFireAt < AUTOPILOT_MIN_INTERVAL_MS;
  if (state.busy || tooSoon || !canRunTurn()) {
    scheduleProactiveTurn(AUTOPILOT_PROACTIVE_POSTPONE_MS + Math.round(Math.random() * 9000));
    return;
  }
  await runAutoTurn({
    trigger: 'proactive',
    message: '小念主动回合：用户暂时没有发消息，请自然主动开口。',
    systemReminder: buildProactiveReminder(state.deviceId),
  });
  if (state.proactiveEnabled) {
    scheduleProactiveTurn();
  }
}

function scheduleFire() {
  if (!state.enabled) return;
  if (state.debounceTimer) clearTimeout(state.debounceTimer);
  state.debounceTimer = setTimeout(() => {
    state.debounceTimer = null;
    void tryFire();
  }, AUTOPILOT_DEBOUNCE_MS);
}

function attach() {
  if (attached) return;
  attached = true;
  detachSensor = sensorStream.onChange((event) => {
    if (state.enabled && event?.trusted === true) scheduleFire();
  });
}

function setEnabled(enabled, deviceId = '') {
  if (!enabled) {
    aiTurnControl.invalidateTurns({
      sessionId: AUTOPILOT_SESSION,
      kinds: ['sensor'],
      reason: 'sensor-autopilot-disabled',
    });
  }
  state.enabled = Boolean(enabled);
  state.deviceId = (state.enabled || state.proactiveEnabled) ? resolveConnectedDeviceId(deviceId || state.deviceId || '') : '';
  if (state.enabled) {
    attach();
  } else if (state.debounceTimer) {
    clearTimeout(state.debounceTimer);
    state.debounceTimer = null;
  }
  reconcileTargetDevice();
  bus.emit('status', status());
  return status();
}

function setProactiveEnabled(enabled, deviceId = '') {
  if (!enabled) {
    aiTurnControl.invalidateTurns({
      sessionId: AUTOPILOT_SESSION,
      kinds: ['proactive'],
      reason: 'proactive-autopilot-disabled',
    });
  }
  state.proactiveEnabled = Boolean(enabled);
  state.deviceId = (state.enabled || state.proactiveEnabled) ? resolveConnectedDeviceId(deviceId || state.deviceId || '') : '';
  if (state.proactiveEnabled) {
    scheduleProactiveTurn();
  } else {
    clearProactiveTimer();
    state.nextProactiveAt = 0;
  }
  reconcileTargetDevice();
  bus.emit('status', status());
  return status();
}

function isEnabled() { return state.enabled; }

function status() {
  reconcileTargetDevice();
  const active = state.enabled || state.proactiveEnabled;
  const yieldedPlay = active ? findManualPlayForTarget(state.deviceId) : null;
  return {
    enabled: state.enabled,
    busy: state.busy,
    lastFireAt: state.lastFireAt,
    lastReplyAt: state.lastReplyAt,
    fireCount: state.fireCount,
    proactiveEnabled: state.proactiveEnabled,
    proactiveFireCount: state.proactiveFireCount,
    lastProactiveAt: state.lastProactiveAt,
    nextProactiveAt: state.proactiveEnabled ? state.nextProactiveAt : 0,
    proactiveMinMs: AUTOPILOT_PROACTIVE_MIN_MS,
    proactiveMaxMs: AUTOPILOT_PROACTIVE_MAX_MS,
    sessionId: AUTOPILOT_SESSION,
    deviceId: state.deviceId,
    reportingDeviceId: state.reportingDeviceId,
    yieldingToPlay: !!yieldedPlay,
    yieldPlay: yieldedPlay,
    controlState: active
      ? (state.busy ? 'busy' : (yieldedPlay ? 'yielding-to-local-play' : (state.enabled && state.proactiveEnabled ? 'watching-sensors-and-idle' : (state.enabled ? 'watching-sensors' : 'waiting-idle'))))
      : 'idle',
  };
}

function onOutput(handler) {
  if (typeof handler !== 'function') return () => {};
  bus.on('output', handler);
  return () => bus.off('output', handler);
}
function onStatus(handler) {
  if (typeof handler !== 'function') return () => {};
  bus.on('status', handler);
  return () => bus.off('status', handler);
}
function onError(handler) {
  if (typeof handler !== 'function') return () => {};
  bus.on('error', handler);
  return () => bus.off('error', handler);
}

function shutdown() {
  aiTurnControl.invalidateTurns({
    sessionId: AUTOPILOT_SESSION,
    kinds: ['sensor', 'proactive'],
    reason: 'autopilot-shutdown',
  });
  state.enabled = false;
  state.proactiveEnabled = false;
  state.busy = false;
  if (state.debounceTimer) clearTimeout(state.debounceTimer);
  state.debounceTimer = null;
  clearProactiveTimer();
  state.nextProactiveAt = 0;
  syncReportingLease('');
  state.deviceId = '';
  if (typeof detachSensor === 'function') detachSensor();
  detachSensor = null;
  attached = false;
  bus.emit('status', status());
}

module.exports = {
  setEnabled,
  setProactiveEnabled,
  isEnabled,
  status,
  onOutput,
  onStatus,
  onError,
  shutdown,
  AUTOPILOT_MIN_INTERVAL_MS,
  AUTOPILOT_DEBOUNCE_MS,
  AUTOPILOT_PROACTIVE_MIN_MS,
  AUTOPILOT_PROACTIVE_MAX_MS,
};
