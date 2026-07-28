const deviceService = require('./deviceService');

const FAST_REPORT_MS = 100;
const BALANCED_REPORT_MS = 1000;
const DEEP_IDLE_REPORT_MS = 5000;
const FAST_HOLD_MS = 60_000;
const DEEP_IDLE_HOLD_MS = 300_000;
const CONFIRM_RETRY_BASE_MS = 1_000;
const CONFIRM_RETRY_MAX_MS = 5_000;
const CONFIRM_TIMEOUT_MS = 1_800;
const DEFAULT_LEASE_TTL_MS = 10_000;
const MIN_LEASE_TTL_MS = 1_000;
const MAX_LEASE_TTL_MS = 120_000;

const records = new Map();
let unsubscribeDeviceReports = null;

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
      leases: new Map(),
      timer: null,
      leaseTimer: null,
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

function clearLeaseTimer(record) {
  if (record.leaseTimer) {
    clearTimeout(record.leaseTimer);
    record.leaseTimer = null;
  }
}

function normalizeLeaseTtlMs(value) {
  const parsed = Math.round(Number(value) || DEFAULT_LEASE_TTL_MS);
  return Math.max(MIN_LEASE_TTL_MS, Math.min(MAX_LEASE_TTL_MS, parsed));
}

function pruneExpiredLeases(record, at = Date.now()) {
  let removed = 0;
  for (const [leaseId, expiresAt] of record.leases.entries()) {
    if (expiresAt > at) continue;
    record.leases.delete(leaseId);
    removed += 1;
  }
  return removed;
}

function liveLeaseCount(record, at = Date.now()) {
  pruneExpiredLeases(record, at);
  return record.leases.size;
}

function hasLiveDemand(record, at = Date.now()) {
  return record.monitorCount > 0 || liveLeaseCount(record, at) > 0;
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

function reportingStatus(record, registered = hasLiveDemand(record)) {
  const leaseCount = liveLeaseCount(record);
  return {
    registered,
    deviceId: record.deviceId,
    monitorCount: record.monitorCount,
    leaseCount,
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

function scheduleLeaseExpiry(record) {
  clearLeaseTimer(record);
  pruneExpiredLeases(record);
  if (record.leases.size === 0) return;
  const nextExpiry = Math.min(...record.leases.values());
  record.leaseTimer = setTimeout(() => {
    record.leaseTimer = null;
    const removed = pruneExpiredLeases(record);
    if (removed > 0 && !hasLiveDemand(record)) record.lastActivityAt = Date.now();
    reconcile(record.deviceId);
    scheduleLeaseExpiry(record);
  }, Math.max(50, nextExpiry - Date.now()));
  record.leaseTimer.unref?.();
}

function reconcile(deviceId) {
  const record = records.get(deviceId);
  if (!record) return;

  pruneExpiredLeases(record);
  if (hasLiveDemand(record)) {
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
  const firstDemand = !hasLiveDemand(record);
  record.monitorCount += 1;
  record.lastActivityAt = Date.now();
  clearTimer(record);
  return {
    ...setReportDelay(record, FAST_REPORT_MS, { force: firstDemand }),
    registered: true,
  };
}

function endLiveMonitoring(deviceId) {
  const record = records.get(deviceId);
  if (!record) return false;
  record.monitorCount = Math.max(0, record.monitorCount - 1);
  if (!hasLiveDemand(record)) {
    record.lastActivityAt = Date.now();
    reconcile(deviceId);
  }
  return true;
}

function touchLiveLease(deviceId, leaseId, ttlMs = DEFAULT_LEASE_TTL_MS) {
  const targetId = String(deviceId || '').trim();
  const key = String(leaseId || '').trim();
  if (!targetId || !key) return null;
  const record = getRecord(targetId);
  const firstDemand = !hasLiveDemand(record);
  const ttl = normalizeLeaseTtlMs(ttlMs);
  record.leases.set(key, Date.now() + ttl);
  record.lastActivityAt = Date.now();
  clearTimer(record);
  scheduleLeaseExpiry(record);
  return {
    ...setReportDelay(record, FAST_REPORT_MS, { force: firstDemand }),
    registered: true,
    leaseId: key,
    leaseTtlMs: ttl,
  };
}

function releaseLiveLease(deviceId, leaseId) {
  const targetId = String(deviceId || '').trim();
  const key = String(leaseId || '').trim();
  const record = records.get(targetId);
  if (!record || !key) return false;
  const removed = record.leases.delete(key);
  scheduleLeaseExpiry(record);
  if (removed && !hasLiveDemand(record)) {
    record.lastActivityAt = Date.now();
    reconcile(targetId);
  }
  return removed;
}

function observeDeviceReport(report = {}) {
  const deviceId = String(report.deviceId || '').trim();
  const incoming = report.incomingData && typeof report.incomingData === 'object'
    ? report.incomingData
    : {};
  if (!deviceId || !Object.prototype.hasOwnProperty.call(incoming, 'report_delay_ms')) return false;
  const observed = Math.round(Number(incoming.report_delay_ms));
  if (!Number.isFinite(observed)) return false;
  const record = records.get(deviceId);
  if (!record) return false;

  record.currentDelayMs = observed;
  if (record.desiredDelayMs === null || observed === record.desiredDelayMs) return true;

  record.confirmedAt = 0;
  record.confirmedSequence = 0;
  setReportDelay(record, record.desiredDelayMs, { force: true });
  return true;
}

function start() {
  if (unsubscribeDeviceReports) return true;
  if (typeof deviceService.onDeviceDataReport !== 'function') return false;
  unsubscribeDeviceReports = deviceService.onDeviceDataReport(observeDeviceReport);
  return typeof unsubscribeDeviceReports === 'function';
}

function getStrategy() {
  return {
    fastReportMs: FAST_REPORT_MS,
    balancedReportMs: BALANCED_REPORT_MS,
    deepIdleReportMs: DEEP_IDLE_REPORT_MS,
    fastHoldMs: FAST_HOLD_MS,
    deepIdleHoldMs: DEEP_IDLE_HOLD_MS,
    defaultLeaseTtlMs: DEFAULT_LEASE_TTL_MS,
    minLeaseTtlMs: MIN_LEASE_TTL_MS,
    maxLeaseTtlMs: MAX_LEASE_TTL_MS,
  };
}

function getReportingStatus(deviceId) {
  const record = records.get(deviceId);
  return record ? reportingStatus(record) : null;
}

function waitForFastReporting(deviceId, timeoutMs = CONFIRM_TIMEOUT_MS + 400) {
  const targetId = String(deviceId || '').trim();
  const timeout = Math.max(100, Math.min(5_000, Math.round(Number(timeoutMs) || 0)));
  const deadline = Date.now() + timeout;
  return new Promise((resolve) => {
    const check = () => {
      const status = getReportingStatus(targetId);
      if (status?.confirmed === true && status.desiredDelayMs === FAST_REPORT_MS) {
        resolve(status);
        return;
      }
      if (Date.now() >= deadline) {
        resolve(status);
        return;
      }
      const timer = setTimeout(check, 25);
      timer.unref?.();
    };
    check();
  });
}

function cleanup() {
  if (unsubscribeDeviceReports) {
    try { unsubscribeDeviceReports(); } catch (_) {}
    unsubscribeDeviceReports = null;
  }
  for (const record of records.values()) {
    clearTimer(record);
    clearLeaseTimer(record);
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
  observeDeviceReport,
  releaseLiveLease,
  start,
  touchLiveLease,
  waitForFastReporting,
};
