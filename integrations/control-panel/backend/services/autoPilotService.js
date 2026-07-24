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
const logger = require('../utils/logger');

const AUTOPILOT_MIN_INTERVAL_MS = 6000;  // 两轮自动回合之间最小间隔
const AUTOPILOT_DEBOUNCE_MS = 1500;     // 读数稳定后再触发（合并连续 report）
const AUTOPILOT_SESSION = 'setup';      // 与前端 /send 使用的同一会话，保证剧情连续

const bus = new EventEmitter();
bus.setMaxListeners(64);

const state = {
  enabled: false,
  busy: false,
  lastFireAt: 0,
  lastReplyAt: 0,
  fireCount: 0,
  debounceTimer: null,
  deviceId: '',
};

let attached = false;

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
  if (!state.enabled) return '';
  const resolved = resolveConnectedDeviceId(state.deviceId);
  if (resolved !== state.deviceId) {
    logger.info('autoPilot', `rebind target device ${state.deviceId || '(empty)'} -> ${resolved || '(none)'}`);
    state.deviceId = resolved;
  }
  return state.deviceId;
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

async function tryFire() {
  if (!state.enabled || state.busy) return;
  const now = Date.now();
  if (now - state.lastFireAt < AUTOPILOT_MIN_INTERVAL_MS) return;
  if (!aiConfigured()) return;
  reconcileTargetDevice();
  if (!hasConnectedDevice(state.deviceId)) return;
  if (isManualPlayActiveForTarget(state.deviceId)) {
    logger.info('autoPilot', `skip fire: manual play is controlling ${state.deviceId || AUTOPILOT_SESSION}`);
    return;
  }
  const filter = state.deviceId ? { deviceId: state.deviceId } : {};
  const unconsumed = sensorStream.getUnconsumedEvents(filter);
  if (!Array.isArray(unconsumed) || unconsumed.length === 0) return;

  state.busy = true;
  state.lastFireAt = now;
  bus.emit('status', status());
  try {
    // 懒加载 routes/chat，避免模块加载期循环依赖。
    const chat = require('../routes/chat');
    const out = await chat.autoPilotTurn({
      sid: AUTOPILOT_SESSION,
      deviceId: state.deviceId || '',
      message: '实时读数已变化，请按当前状态推进剧情。',
    });
    if (out && out.ok) {
      state.fireCount += 1;
      state.lastReplyAt = Date.now();
      bus.emit('output', {
        at: Date.now(),
        reply: String(out.reply || ''),
        commands: Array.isArray(out.commands) ? out.commands : [],
        usedTools: Number(out.usedTools) || 0,
        historyLength: out.historyLength,
      });
    } else {
      bus.emit('error', { at: Date.now(), message: (out && out.error) || 'AUTOPILOT_TURN_FAILED' });
    }
  } catch (e) {
    bus.emit('error', { at: Date.now(), message: e?.message || String(e) });
    logger.warn('autoPilot', 'turn failed', e?.message || e);
  } finally {
    state.busy = false;
    bus.emit('status', status());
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
  sensorStream.onChange(() => { if (state.enabled) scheduleFire(); });
}

function setEnabled(enabled, deviceId = '') {
  state.enabled = Boolean(enabled);
  state.deviceId = state.enabled ? resolveConnectedDeviceId(deviceId || state.deviceId || '') : '';
  if (state.enabled) {
    attach();
  } else if (state.debounceTimer) {
    clearTimeout(state.debounceTimer);
    state.debounceTimer = null;
  }
  bus.emit('status', status());
  return status();
}

function isEnabled() { return state.enabled; }

function status() {
  reconcileTargetDevice();
  const yieldedPlay = state.enabled ? findManualPlayForTarget(state.deviceId) : null;
  return {
    enabled: state.enabled,
    busy: state.busy,
    lastFireAt: state.lastFireAt,
    lastReplyAt: state.lastReplyAt,
    fireCount: state.fireCount,
    sessionId: AUTOPILOT_SESSION,
    deviceId: state.deviceId,
    yieldingToPlay: !!yieldedPlay,
    yieldPlay: yieldedPlay,
    controlState: state.enabled
      ? (state.busy ? 'busy' : (yieldedPlay ? 'yielding-to-local-play' : 'watching-sensors'))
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

module.exports = {
  setEnabled,
  isEnabled,
  status,
  onOutput,
  onStatus,
  onError,
  AUTOPILOT_MIN_INTERVAL_MS,
  AUTOPILOT_DEBOUNCE_MS,
};
