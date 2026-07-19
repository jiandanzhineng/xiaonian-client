const deviceService = require('./deviceService');

const FAST_REPORT_MS = 250;
const BALANCED_REPORT_MS = 1000;
const DEEP_IDLE_REPORT_MS = 5000;
const FAST_HOLD_MS = 60_000;
const DEEP_IDLE_HOLD_MS = 300_000;

const records = new Map();

function getRecord(deviceId) {
  if (!records.has(deviceId)) {
    records.set(deviceId, {
      deviceId,
      monitorCount: 0,
      lastActivityAt: 0,
      currentDelayMs: null,
      timer: null,
    });
  }
  return records.get(deviceId);
}

function clearTimer(record) {
  if (record.timer) {
    clearTimeout(record.timer);
    record.timer = null;
  }
}

function setReportDelay(record, reportDelayMs) {
  if (record.currentDelayMs === reportDelayMs) return true;

  // A missing device is normal during unit tests and must not fabricate UI state.
  if (typeof deviceService.getDeviceById !== 'function' || !deviceService.getDeviceById(record.deviceId)) {
    return false;
  }

  try {
    deviceService.invokeDeviceCapability(record.deviceId, 'reporting', 'setReportDelay', { ms: reportDelayMs });
    record.currentDelayMs = reportDelayMs;
    return true;
  } catch (_) {
    return false;
  }
}

function schedule(record, delayMs) {
  clearTimer(record);
  record.timer = setTimeout(() => {
    record.timer = null;
    reconcile(record.deviceId);
  }, Math.max(250, delayMs));
  record.timer.unref?.();
}

function reconcile(deviceId) {
  const record = records.get(deviceId);
  if (!record) return;

  if (record.monitorCount > 0) {
    setReportDelay(record, FAST_REPORT_MS);
    return;
  }

  const inactiveForMs = Date.now() - record.lastActivityAt;
  if (inactiveForMs < FAST_HOLD_MS) {
    setReportDelay(record, FAST_REPORT_MS);
    schedule(record, FAST_HOLD_MS - inactiveForMs);
    return;
  }

  if (inactiveForMs < DEEP_IDLE_HOLD_MS) {
    setReportDelay(record, BALANCED_REPORT_MS);
    schedule(record, DEEP_IDLE_HOLD_MS - inactiveForMs);
    return;
  }

  setReportDelay(record, DEEP_IDLE_REPORT_MS);
}

function noteDeviceActivity(deviceId) {
  if (!deviceId) return false;
  const record = getRecord(deviceId);
  record.lastActivityAt = Date.now();
  setReportDelay(record, FAST_REPORT_MS);
  schedule(record, FAST_HOLD_MS);
  return true;
}

function beginLiveMonitoring(deviceId) {
  if (!deviceId) return false;
  const record = getRecord(deviceId);
  record.monitorCount += 1;
  record.lastActivityAt = Date.now();
  clearTimer(record);
  setReportDelay(record, FAST_REPORT_MS);
  return true;
}

function endLiveMonitoring(deviceId) {
  const record = records.get(deviceId);
  if (!record) return false;
  record.monitorCount = Math.max(0, record.monitorCount - 1);
  if (record.monitorCount === 0) {
    record.lastActivityAt = Date.now();
    schedule(record, FAST_HOLD_MS);
  }
  return true;
}

function getStrategy() {
  return {
    fastReportMs: FAST_REPORT_MS,
    balancedReportMs: BALANCED_REPORT_MS,
    deepIdleReportMs: DEEP_IDLE_REPORT_MS,
    fastHoldMs: FAST_HOLD_MS,
    deepIdleHoldMs: DEEP_IDLE_HOLD_MS,
  };
}

function cleanup() {
  for (const record of records.values()) clearTimer(record);
  records.clear();
}

module.exports = {
  beginLiveMonitoring,
  cleanup,
  endLiveMonitoring,
  getStrategy,
  noteDeviceActivity,
};
