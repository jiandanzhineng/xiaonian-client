const logger = require('../utils/logger');

const DEFAULT_DURATION_MS = 5000;
const MAX_DURATION_MS = Math.max(100, Math.min(5000, Number(process.env.OUTPUT_HARD_STOP_MAX_MS) || DEFAULT_DURATION_MS));
const pendingStops = new Map();
let sequence = 0;

function safeLog(level, message, details) {
  try {
    if (typeof logger[level] === 'function') logger[level](message, details);
  } catch (_) {}
}

async function notifySettled(pending, result) {
  if (typeof pending.onSettled !== 'function') return;
  try {
    await pending.onSettled(result);
  } catch (error) {
    safeLog('warn', '设备硬停止收尾失败', {
      deviceId: pending.deviceId,
      channel: pending.channel,
      error: error?.message || String(error),
    });
  }
}

function keyFor(deviceId, channel) {
  return `${String(deviceId || '')}\u0000${String(channel || 'output')}`;
}

function durationFromRequest(req) {
  const headerValue = req.get('X-Control-Duration-Ms');
  const bodyValue = req.body?.durationMs ?? req.body?.params?.durationMs ?? req.body?.input?.durationMs;
  const requested = Number(headerValue ?? bodyValue ?? DEFAULT_DURATION_MS);
  if (!Number.isFinite(requested) || requested <= 0) return DEFAULT_DURATION_MS;
  return Math.max(50, Math.min(MAX_DURATION_MS, Math.round(requested)));
}

function cancel(deviceId, channel) {
  const key = keyFor(deviceId, channel);
  const pending = pendingStops.get(key);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingStops.delete(key);
  return true;
}

function cancelDevice(deviceId) {
  let cancelled = 0;
  for (const pending of [...pendingStops.values()]) {
    if (pending.deviceId !== deviceId) continue;
    clearTimeout(pending.timer);
    pendingStops.delete(pending.key);
    cancelled += 1;
  }
  return cancelled;
}

function hasPendingDevice(deviceId) {
  return [...pendingStops.values()].some((pending) => pending.deviceId === deviceId);
}

async function executeStop(pending, reason) {
  try {
    const result = await pending.stop();
    safeLog('info', '设备硬停止已执行', {
      deviceId: pending.deviceId,
      channel: pending.channel,
      reason,
      ownerClientId: pending.ownerClientId,
    });
    await notifySettled(pending, { ok: true, result, reason });
    return { ok: true, deviceId: pending.deviceId, channel: pending.channel, result };
  } catch (error) {
    safeLog('error', '设备硬停止执行失败', {
      deviceId: pending.deviceId,
      channel: pending.channel,
      reason,
      error: error?.message || String(error),
    });
    await notifySettled(pending, { ok: false, error, reason });
    return { ok: false, deviceId: pending.deviceId, channel: pending.channel, error: error?.message || String(error) };
  }
}

function schedule({ deviceId, channel, durationMs, ownerClientId = '', stop, onSettled }) {
  if (!deviceId || typeof stop !== 'function') throw new TypeError('deviceId and stop are required');
  const delay = Math.max(50, Math.min(MAX_DURATION_MS, Math.round(Number(durationMs) || DEFAULT_DURATION_MS)));
  const key = keyFor(deviceId, channel);
  cancel(deviceId, channel);

  const pending = {
    id: ++sequence,
    key,
    deviceId,
    channel,
    ownerClientId,
    stop,
    onSettled,
    dueAt: Date.now() + delay,
    timer: null,
  };
  pending.timer = setTimeout(async () => {
    if (pendingStops.get(key)?.id !== pending.id) return;
    pendingStops.delete(key);
    await executeStop(pending, 'deadline');
  }, delay);
  if (typeof pending.timer.unref === 'function') pending.timer.unref();
  pendingStops.set(key, pending);
  return { deviceId, channel, durationMs: delay, dueAt: new Date(pending.dueAt).toISOString() };
}

async function flush(reason = 'shutdown') {
  const records = [...pendingStops.values()];
  pendingStops.clear();
  for (const pending of records) clearTimeout(pending.timer);
  return Promise.all(records.map((pending) => executeStop(pending, reason)));
}

function pendingCount() {
  return pendingStops.size;
}

module.exports = {
  DEFAULT_DURATION_MS,
  MAX_DURATION_MS,
  durationFromRequest,
  schedule,
  cancel,
  cancelDevice,
  hasPendingDevice,
  flush,
  pendingCount,
};
