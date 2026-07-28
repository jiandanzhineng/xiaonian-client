const deviceService = require('./deviceService');

const FAST_REPORT_MS = 100;
const BALANCED_REPORT_MS = 1000;
const DEEP_IDLE_REPORT_MS = 5000;
const FAST_HOLD_MS = 60_000;
const DEEP_IDLE_HOLD_MS = 300_000;
const CONFIRM_RETRY_BASE_MS = 1_000;
const CONFIRM_RETRY_MAX_MS = 5_000;
const CONFIRM_TIMEOUT_MS = 1_800;

const records = new Map();

function getRecord(deviceId) {
  if (!records.has(deviceId)) {
    records.set(deviceId, {
      deviceId,
      monitorCount: 0,
      lastActivityAt: 0,
      currentDelayMs: null,
      desiredDelayMs: null,
      pendingDelayMs: null,
      retryCount: 0,
      lastAttemptAt: 0,
      confirmedAt: 0,
      confirmedSequence: 0,
      attemptToken: 0,
      timer: null,
      retryTimer: null,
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

function clearRetryTimer(record) {
  if (record.retryTimer) {
    clearTimeout(record.retryTimer);
    record.retryTimer = null;
  }
}

function scheduleConfirmationRetry(record) {
  clearRetryTimer(record);
  const retryMs = Math.min(
    CONFIRM_RETRY_MAX_MS,
    CONFIRM_RETRY_BASE_MS * Math.max(1, 2 ** Math.min(record.retryCount - 1, 3)),
  );
  record.retryTimer = setTimeout(() => {
    record.retryTimer = null;
    reconcile(record.deviceId);
  }, retryMs);
  record.retryTimer.unref?.();
}

function reportingStatus(record, registered = record.monitorCount > 0) {
  return {
    registered,
    deviceId: record.deviceId,
    desiredDelayMs: record.desiredDelayMs,
    observedDelayMs: record.currentDelayMs,
    pending: record.pendingDelayMs !== null,
    confirmed: record.pendingDelayMs === null
      && record.desiredDelayMs !== null
      && record.currentDelayMs === record.desiredDelayMs
      && record.confirmedAt > 0,
    confirmedAt: record.confirmedAt || null,
    confirmedSequence: record.confirmedSequence || null,
  };
}

function setReportDelay(record, reportDelayMs, { force = false } = {}) {
  record.desiredDelayMs = reportDelayMs;
  if (!force && reportingStatus(record).confirmed) {
    return reportingStatus(record);
  }
  if (record.pendingDelayMs === reportDelayMs) {
    return reportingStatus(record);
  }

  const device = typeof deviceService.getDeviceById === 'function'
    ? deviceService.getDeviceById(record.deviceId)
    : null;
  if (!device || device.connected === false) {
    record.pendingDelayMs = null;
    record.currentDelayMs = null;
    record.confirmedAt = 0;
    record.confirmedSequence = 0;
    if (record.monitorCount > 0) {
      record.retryCount += 1;
      scheduleConfirmationRetry(record);
    }
    return reportingStatus(record);
  }

  const afterSequence = typeof deviceService.getDeviceDataReportCursor === 'function'
    ? deviceService.getDeviceDataReportCursor(record.deviceId)
    : 0;
  const attemptToken = ++record.attemptToken;
  record.pendingDelayMs = reportDelayMs;
  record.lastAttemptAt = Date.now();
  record.retryCount += 1;
  clearRetryTimer(record);

  const confirmation = typeof deviceService.waitForDeviceState === 'function'
    ? deviceService.waitForDeviceState(
      record.deviceId,
      { report_delay_ms: reportDelayMs },
      { afterSequence, timeoutMs: CONFIRM_TIMEOUT_MS },
    )
    : Promise.reject(new Error('Device readback is unavailable'));

  try {
    deviceService.invokeDeviceCapability(record.deviceId, 'reporting', 'setReportDelay', { ms: reportDelayMs });
  } catch (_) {
    confirmation.catch(() => {});
    if (record.attemptToken === attemptToken) record.pendingDelayMs = null;
    scheduleConfirmationRetry(record);
    return reportingStatus(record);
  }

  confirmation.then((result) => {
    if (record.attemptToken !== attemptToken) return;
    record.currentDelayMs = reportDelayMs;
    record.pendingDelayMs = null;
    record.retryCount = 0;
    record.confirmedAt = Number(result?.receivedAt) || Date.now();
    record.confirmedSequence = Number(result?.sequence) || 0;
    clearRetryTimer(record);
    if (record.desiredDelayMs !== reportDelayMs) reconcile(record.deviceId);
  }).catch(() => {
    if (record.attemptToken !== attemptToken) return;
    record.pendingDelayMs = null;
    record.currentDelayMs = null;
    record.confirmedAt = 0;
    record.confirmedSequence = 0;
    scheduleConfirmationRetry(record);
  });
  return reportingStatus(record);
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
  if (!deviceId) return null;
  const record = getRecord(deviceId);
  record.lastActivityAt = Date.now();
  const status = setReportDelay(record, FAST_REPORT_MS);
  schedule(record, FAST_HOLD_MS);
  return status;
}

function beginLiveMonitoring(deviceId) {
  if (!deviceId) return null;
  const record = getRecord(deviceId);
  const firstMonitor = record.monitorCount === 0;
  record.monitorCount += 1;
  record.lastActivityAt = Date.now();
  clearTimer(record);
  return {
    ...setReportDelay(record, FAST_REPORT_MS, { force: firstMonitor }),
    registered: true,
  };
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

function getReportingStatus(deviceId) {
  const record = records.get(deviceId);
  return record ? reportingStatus(record) : null;
}

function cleanup() {
  for (const record of records.values()) {
    clearTimer(record);
    clearRetryTimer(record);
  }
  records.clear();
}

module.exports = {
  beginLiveMonitoring,
  cleanup,
  endLiveMonitoring,
  getReportingStatus,
  getStrategy,
  noteDeviceActivity,
};
