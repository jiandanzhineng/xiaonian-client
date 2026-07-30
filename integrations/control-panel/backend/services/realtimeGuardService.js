'use strict';

const { EventEmitter } = require('events');
const { performance } = require('perf_hooks');
const logger = require('../utils/logger');
const safetyService = require('./safetyService');

const SENSOR_KINDS = new Set(['sphincterPressure', 'tiptoePressure']);
const MAX_SAMPLES_PER_KIND = 32;
const MAX_DECISIONS = 100;

const bus = new EventEmitter();
bus.setMaxListeners(64);

const records = new Map();
const decisions = [];
const pendingStops = new Set();
let running = false;
let closing = false;
let dependencies = {};
let releaseSubscriptions = [];
let latchSequence = 0;

function wallNow() { return Date.now(); }
function monoNow() { return performance.now(); }

function configNow() {
  try {
    const config = typeof dependencies.getConfig === 'function'
      ? dependencies.getConfig()
      : safetyService.getConfig();
    return safetyService.normalizeRealtimeGuardConfig(config?.realtimeGuard);
  } catch (_) {
    return safetyService.normalizeRealtimeGuardConfig({});
  }
}

function getRecord(deviceId) {
  const id = String(deviceId || '').trim();
  if (!id) return null;
  if (!records.has(id)) {
    records.set(id, {
      deviceId: id,
      samples: new Map(),
      latest: new Map(),
      outputs: new Map(),
      staleTimer: null,
      retryTimer: null,
      latched: false,
      latch: null,
      reportingBoosted: false,
      stopping: false,
      stopAttemptCount: 0,
      stopRetryExhausted: false,
      stopConfirmedAt: 0,
      belowSince: 0,
      releasedAt: 0,
      connected: null,
      connectionChangedAt: 0,
      declaredSensorKinds: new Set(),
      latestTrend: null,
      latestDecision: null,
    });
  }
  return records.get(id);
}

function hasActiveOutput(record) {
  return [...record.outputs.values()].some((output) => output?.active);
}

function clearStaleTimer(record) {
  if (!record?.staleTimer) return;
  clearTimeout(record.staleTimer);
  record.staleTimer = null;
}

function clearRetryTimer(record) {
  if (!record?.retryTimer) return;
  clearTimeout(record.retryTimer);
  record.retryTimer = null;
}

function ensureReportingBoost(record) {
  if (record.reportingBoosted) return;
  const reportingService = dependencies.reportingService;
  if (typeof reportingService?.beginLiveMonitoring !== 'function') return;
  reportingService.beginLiveMonitoring(record.deviceId);
  record.reportingBoosted = true;
}

function releaseReportingBoost(record) {
  if (!record.reportingBoosted) return;
  record.reportingBoosted = false;
  const reportingService = dependencies.reportingService;
  if (typeof reportingService?.endLiveMonitoring !== 'function') return;
  reportingService.endLiveMonitoring(record.deviceId);
}

function latestTrustedReadings(record) {
  return [...record.latest.values()].filter((sample) => sample?.source === 'device' && sample?.trusted === true);
}

function expectedSensorKinds(record) {
  const expected = new Set(record?.declaredSensorKinds || []);
  try {
    const fromDevice = typeof dependencies.getExpectedSensorKinds === 'function'
      ? dependencies.getExpectedSensorKinds(record.deviceId)
      : dependencies.deviceService?.getExpectedSafetySensorKinds?.(record.deviceId);
    for (const kind of Array.isArray(fromDevice) ? fromDevice : []) {
      if (SENSOR_KINDS.has(kind)) expected.add(kind);
    }
  } catch (_) {}
  return [...expected];
}

function monitoredSensorKinds(record) {
  const expected = expectedSensorKinds(record);
  if (expected.length) return expected;
  return [...new Set(latestTrustedReadings(record).map((sample) => sample.kind))];
}

function currentConnectionState(record) {
  if (record.connected === true || record.connected === false) return record.connected;
  try {
    const device = dependencies.deviceService?.getDeviceById?.(record.deviceId);
    if (device?.connected === true || device?.connected === false) return device.connected;
  } catch (_) {}
  return null;
}

function sensorHealth(record, now, config) {
  const requiredKinds = monitoredSensorKinds(record);
  const byKind = new Map(latestTrustedReadings(record).map((sample) => [sample.kind, sample]));
  const missingKinds = requiredKinds.filter((kind) => !byKind.has(kind));
  const staleKinds = requiredKinds.filter((kind) => {
    const sample = byKind.get(kind);
    return sample && now - sample.receivedAt > config.staleAfterMs;
  });
  const readings = requiredKinds.map((kind) => byKind.get(kind)).filter(Boolean);
  return { requiredKinds, byKind, readings, missingKinds, staleKinds };
}

function recordDecision(record, input = {}) {
  const item = {
    id: `guard-${wallNow()}-${decisions.length + 1}`,
    deviceId: record.deviceId,
    at: wallNow(),
    ...input,
  };
  decisions.push(item);
  if (decisions.length > MAX_DECISIONS) decisions.splice(0, decisions.length - MAX_DECISIONS);
  record.latestDecision = item;
  try { bus.emit('decision', item); } catch (_) {}
  return item;
}

function median(values) {
  if (!values.length) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function estimateTrend(samples, config) {
  const usable = samples
    .filter((sample) => sample?.source === 'device' && Number.isFinite(sample.value) && Number.isFinite(sample.at))
    .sort((a, b) => a.at - b.at);
  if (usable.length < 2) {
    return { sampleCount: usable.length, currentPct: usable.at(-1)?.value ?? null, slopePctPerSecond: 0, monotonicRatio: 0, tteMs: null };
  }

  const slopes = [];
  for (let left = 0; left < usable.length - 1; left += 1) {
    for (let right = left + 1; right < usable.length; right += 1) {
      const dtMs = usable[right].at - usable[left].at;
      if (dtMs < 50) continue;
      slopes.push(((usable[right].value - usable[left].value) / dtMs) * 1000);
    }
  }
  const transitions = usable.slice(1).map((sample, index) => sample.value >= usable[index].value - 0.25);
  const monotonicRatio = transitions.length
    ? transitions.filter(Boolean).length / transitions.length
    : 0;
  const slopePctPerSecond = median(slopes);
  const currentPct = usable[usable.length - 1].value;
  const remainingPct = config.hardLimitPct - currentPct;
  const tteMs = slopePctPerSecond > 0 && remainingPct > 0
    ? (remainingPct / slopePctPerSecond) * 1000
    : null;
  return {
    sampleCount: usable.length,
    currentPct: Number(currentPct.toFixed(5)),
    slopePctPerSecond: Number(slopePctPerSecond.toFixed(5)),
    monotonicRatio: Number(monotonicRatio.toFixed(5)),
    tteMs: Number.isFinite(tteMs) ? Math.max(0, Math.round(tteMs)) : null,
  };
}

function predictiveMatch(trend, config) {
  const criteria = {
    enoughSamples: trend.sampleCount >= config.minSamples,
    inWarningZone: Number(trend.currentPct) >= config.warningLimitPct,
    risingFastEnough: Number(trend.slopePctPerSecond) >= config.minSlopePctPerSecond,
    sufficientlyMonotonic: Number(trend.monotonicRatio) >= config.minMonotonicRatio,
    withinHorizon: Number.isFinite(trend.tteMs) && trend.tteMs <= config.predictionHorizonMs,
  };
  return { matched: Object.values(criteria).every(Boolean), criteria };
}

function normalizeReading(event, sensorStream) {
  const deviceId = String(event?.deviceId || '').trim();
  const kind = String(event?.kind || '');
  if (!deviceId || !SENSOR_KINDS.has(kind)) return null;
  const trusted = event?.trusted === true && event?.source === 'device';
  if (!trusted) return null;
  const source = 'device';
  const rawValue = Number(event?.value);
  if (!Number.isFinite(rawValue)) return null;
  const scale = typeof sensorStream?.getMaxScale === 'function'
    ? sensorStream.getMaxScale(deviceId, kind)
    : 100;
  const value = typeof sensorStream?.normalizeValue === 'function'
    ? sensorStream.normalizeValue(rawValue, scale)
    : Math.max(0, Math.min(100, (Math.max(0, rawValue) / Math.max(1, Number(scale) || 100)) * 100));
  const receivedAt = Number(event?.receivedAt) || wallNow();
  const sourceAt = Number(event?.sourceAt ?? event?.at) || receivedAt;
  return {
    deviceId,
    kind,
    source,
    trusted,
    rawValue,
    value: Number(Number(value).toFixed(5)),
    scale: Number(scale) || 100,
    at: sourceAt,
    receivedAt,
  };
}

function releaseLatchIfRecovered(record, now = wallNow()) {
  if (!record.latched || !record.stopConfirmedAt) return false;
  const config = configNow();
  const health = sensorHealth(record, now, config);
  const sensorless = health.requiredKinds.length === 0;
  const allFresh = sensorless || (health.missingKinds.length === 0 && health.staleKinds.length === 0);
  const allBelow = allFresh && health.readings.every((sample) => sample.value <= config.recoveryLimitPct);
  const connectionState = currentConnectionState(record);
  const connectionReady = sensorless ? connectionState !== false : connectionState === true;
  if (!connectionReady || !allBelow) {
    record.belowSince = 0;
    return false;
  }
  if (!record.belowSince) record.belowSince = now;
  if (now - record.belowSince < config.recoveryHoldMs) return false;

  const previousLatch = record.latch;
  record.latched = false;
  record.latch = null;
  record.stopping = false;
  record.stopAttemptCount = 0;
  record.stopRetryExhausted = false;
  record.stopConfirmedAt = 0;
  record.belowSince = 0;
  record.releasedAt = now;
  releaseReportingBoost(record);
  recordDecision(record, {
    type: 'recovered',
    reason: 'recovery-and-satisfied',
    previousLatchId: previousLatch?.id || '',
  });
  return true;
}

function latchWithoutOutput(record, reason, details = {}) {
  if (!record.latched) {
    record.latched = true;
    record.latch = {
      id: `latch-${++latchSequence}`,
      at: wallNow(),
      reason,
      ...details,
    };
    record.stopConfirmedAt = wallNow();
    record.stopAttemptCount = 0;
    record.stopRetryExhausted = false;
    record.belowSince = 0;
    ensureReportingBoost(record);
    recordDecision(record, { type: 'blocked-before-output', reason, latchId: record.latch.id, ...details });
  }
  return record.latch;
}

function confirmedZeroResult(result) {
  if (!result || result.ok === false || !result.applied) return false;
  const expected = result.expectedState || result.applied.expected || {};
  const observed = result.applied.observed || result.applied.state || result.applied;
  const zeroKeys = Object.keys(expected).filter((key) => Number(expected[key]) === 0);
  return zeroKeys.length > 0 && zeroKeys.every((key) => Number(observed?.[key]) === 0);
}

function scheduleStopRetry(record, decision) {
  if (closing || !running) {
    decision.stopStatus = 'retry-cancelled';
    decision.nextStopRetryAt = null;
    return;
  }
  const config = configNow();
  if (record.stopAttemptCount >= config.stopRetryMaxAttempts) {
    record.stopRetryExhausted = true;
    decision.stopStatus = 'retry-exhausted';
    return;
  }
  clearRetryTimer(record);
  const delay = config.stopRetryDelayMs * Math.max(1, record.stopAttemptCount);
  decision.nextStopRetryAt = wallNow() + delay;
  record.retryTimer = setTimeout(() => {
    record.retryTimer = null;
    requestStop(record, decision);
  }, delay);
  record.retryTimer.unref?.();
}

function settleStop(record, decision, attempt, result, error) {
  record.stopping = false;
  const settledAt = wallNow();
  const attemptRecord = decision.stopAttempts.find((item) => item.attempt === attempt);
  if (confirmedZeroResult(result)) {
    clearRetryTimer(record);
    for (const output of record.outputs.values()) output.active = false;
    record.stopConfirmedAt = Number(result.applied.receivedAt) || settledAt;
    record.stopRetryExhausted = false;
    decision.stopConfirmedAt = record.stopConfirmedAt;
    decision.stopConfirmationMs = Math.max(0, record.stopConfirmedAt - decision.stopRequestedAt);
    decision.stopStatus = 'confirmed-zero';
    decision.nextStopRetryAt = null;
    if (attemptRecord) {
      attemptRecord.status = 'confirmed-zero';
      attemptRecord.settledAt = settledAt;
    }
    releaseLatchIfRecovered(record, settledAt);
  } else {
    const stopError = error?.message || result?.error || '设备停止未取得明确归零读回';
    const stopCode = error?.code || result?.code || 'DEVICE_STOP_UNCONFIRMED';
    decision.stopFailedAt = settledAt;
    decision.stopStatus = 'unconfirmed';
    decision.stopError = stopError;
    decision.stopCode = stopCode;
    if (attemptRecord) {
      attemptRecord.status = 'unconfirmed';
      attemptRecord.settledAt = settledAt;
      attemptRecord.error = stopError;
      attemptRecord.code = stopCode;
    }
    scheduleStopRetry(record, decision);
  }
  try { bus.emit('decision', decision); } catch (_) {}
}

function requestStop(record, decision, options = {}) {
  if (record.stopping || record.stopConfirmedAt) return decision;
  const config = configNow();
  if (record.stopRetryExhausted && options.force !== true) return decision;
  if (options.force === true && record.stopAttemptCount >= config.stopRetryMaxAttempts) {
    record.stopAttemptCount = 0;
    record.stopRetryExhausted = false;
  }
  clearRetryTimer(record);
  record.stopping = true;
  record.stopAttemptCount += 1;
  const attempt = record.stopAttemptCount;
  const requestedAt = wallNow();
  decision.stopStatus = 'pending';
  decision.stopAttempts.push({ attempt, requestedAt, status: 'pending' });

  if (typeof dependencies.stopOutput !== 'function') {
    settleStop(
      record,
      decision,
      attempt,
      null,
      Object.assign(new Error('实时守卫停止执行器不可用'), { code: 'REALTIME_GUARD_STOP_UNAVAILABLE' }),
    );
    return decision;
  }

  let stopResult;
  try {
    stopResult = dependencies.stopOutput({
      deviceId: record.deviceId,
      source: 'system',
      runEmergencyHooks: true,
      recordAudit: true,
      recordLocalEvidence: true,
      stopAttempts: 2,
      note: `实时守卫·${record.latch.reason}`,
    });
  } catch (error) {
    settleStop(record, decision, attempt, null, error);
    return decision;
  }

  const pending = Promise.resolve(stopResult)
    .then((result) => settleStop(record, decision, attempt, result, null))
    .catch((error) => settleStop(record, decision, attempt, null, error))
    .finally(() => pendingStops.delete(pending));
  pendingStops.add(pending);
  return decision;
}

function triggerStop(record, trigger = {}) {
  if (record.latched) {
    if (!record.stopConfirmedAt && !record.stopping && !record.retryTimer) {
      requestStop(record, record.latestDecision, { force: trigger.forceRetry === true });
    }
    return record.latestDecision;
  }
  clearStaleTimer(record);
  clearRetryTimer(record);
  record.latched = true;
  record.stopping = false;
  record.stopAttemptCount = 0;
  record.stopRetryExhausted = false;
  record.stopConfirmedAt = 0;
  record.belowSince = 0;
  ensureReportingBoost(record);
  record.latch = {
    id: `latch-${++latchSequence}`,
    at: wallNow(),
    reason: String(trigger.reason || 'realtime-guard'),
    kind: String(trigger.kind || ''),
    valuePct: Number.isFinite(Number(trigger.valuePct)) ? Number(trigger.valuePct) : null,
  };
  const stopRequestedAt = wallNow();
  const decision = recordDecision(record, {
    type: 'stop',
    reason: record.latch.reason,
    latchId: record.latch.id,
    kind: record.latch.kind,
    valuePct: record.latch.valuePct,
    trend: trigger.trend || null,
    criteria: trigger.criteria || null,
    sensorSourceAt: Number(trigger.sensorSourceAt) || null,
    sensorReceivedAt: Number(trigger.sensorReceivedAt) || null,
    guardReceivedAt: Number(trigger.guardReceivedAt) || stopRequestedAt,
    decisionAt: stopRequestedAt,
    sensorToDecisionMs: Number(trigger.sensorSourceAt)
      ? Math.max(0, stopRequestedAt - Number(trigger.sensorSourceAt))
      : null,
    bridgeToDecisionMs: Number(trigger.sensorReceivedAt)
      ? Math.max(0, stopRequestedAt - Number(trigger.sensorReceivedAt))
      : null,
    guardComputeMs: Number.isFinite(trigger.guardComputeMs) ? Number(trigger.guardComputeMs.toFixed(3)) : null,
    stopRequestedAt,
    stopStatus: 'pending',
    stopAttempts: [],
  });
  return requestStop(record, decision);
}

function evaluateRecord(record, sample) {
  const config = configNow();
  releaseLatchIfRecovered(record, sample.receivedAt);
  if (!config.enabled || record.latched || !hasActiveOutput(record)) return null;
  const started = monoNow();
  const trusted = latestTrustedReadings(record);
  const hard = trusted.find((reading) => reading.value >= config.hardLimitPct);
  if (hard) {
    return triggerStop(record, {
      reason: 'hard-limit',
      kind: hard.kind,
      valuePct: hard.value,
      sensorSourceAt: hard.at,
      sensorReceivedAt: hard.receivedAt,
      guardReceivedAt: sample.receivedAt,
      guardComputeMs: monoNow() - started,
    });
  }
  if (config.predictionMode === 'off') return null;

  const samples = record.samples.get(sample.kind) || [];
  const trend = estimateTrend(samples, config);
  record.latestTrend = { kind: sample.kind, ...trend, at: sample.receivedAt };
  const prediction = predictiveMatch(trend, config);
  if (!prediction.matched) return null;
  if (config.predictionMode === 'shadow') {
    return recordDecision(record, {
      type: 'prediction-shadow',
      reason: 'predicted-hard-limit',
      kind: sample.kind,
      valuePct: sample.value,
      trend,
      criteria: prediction.criteria,
    });
  }
  return triggerStop(record, {
    reason: 'predicted-hard-limit',
    kind: sample.kind,
    valuePct: sample.value,
    trend,
    criteria: prediction.criteria,
    sensorSourceAt: sample.at,
    sensorReceivedAt: sample.receivedAt,
    guardReceivedAt: wallNow(),
    guardComputeMs: monoNow() - started,
  });
}

function handleReading(event) {
  const sensorStream = dependencies.sensorStream;
  const sample = normalizeReading(event, sensorStream);
  if (!sample) return null;
  const config = configNow();
  if (sample.source === 'simulator' && config.ignoreSimulated) return null;
  const record = getRecord(sample.deviceId);
  record.latest.set(sample.kind, sample);
  const samples = record.samples.get(sample.kind) || [];
  samples.push(sample);
  const cutoff = sample.receivedAt - config.sampleWindowMs;
  const retained = samples.filter((item) => item.receivedAt >= cutoff).slice(-MAX_SAMPLES_PER_KIND);
  record.samples.set(sample.kind, retained);
  const decision = evaluateRecord(record, sample);
  scheduleStaleCheck(record);
  return decision;
}

function scheduleStaleCheck(record) {
  clearStaleTimer(record);
  const config = configNow();
  if (!config.enabled || record.latched || !hasActiveOutput(record)) return;
  const now = wallNow();
  const health = sensorHealth(record, now, config);
  if (health.requiredKinds.length === 0) return;
  if (health.missingKinds.length || health.staleKinds.length) {
    triggerStop(record, {
      reason: health.missingKinds.length ? 'sensor-missing' : 'sensor-stale',
      missingKinds: health.missingKinds,
      staleKinds: health.staleKinds,
    });
    return;
  }
  const firstExpiryAt = Math.min(...health.readings.map((sample) => sample.receivedAt + config.staleAfterMs));
  const delay = Math.max(1, firstExpiryAt - now);
  record.staleTimer = setTimeout(() => {
    record.staleTimer = null;
    if (!hasActiveOutput(record) || record.latched) return;
    const currentConfig = configNow();
    const currentHealth = sensorHealth(record, wallNow(), currentConfig);
    if (currentHealth.missingKinds.length || currentHealth.staleKinds.length) {
      const latestAt = currentHealth.readings.length
        ? Math.max(...currentHealth.readings.map((sample) => sample.receivedAt))
        : 0;
      triggerStop(record, {
        reason: currentHealth.missingKinds.length ? 'sensor-missing' : 'sensor-stale',
        sensorReceivedAt: latestAt || null,
      });
      return;
    }
    scheduleStaleCheck(record);
  }, delay);
  record.staleTimer.unref?.();
}

function handleActuatorCommand(event = {}) {
  const record = getRecord(event.deviceId);
  if (!record) return;
  for (const kind of Array.isArray(event.sensorKinds) ? event.sensorKinds : []) {
    if (SENSOR_KINDS.has(kind)) record.declaredSensorKinds.add(kind);
  }
  const channel = String(event.channel || 'output');
  if (event.clearAll) {
    for (const output of record.outputs.values()) output.active = false;
  } else {
    record.outputs.set(channel, {
      channel,
      active: event.active === true,
      value: Number.isFinite(Number(event.value)) ? Number(event.value) : null,
      at: Number(event.dispatchedAt || event.at) || wallNow(),
      source: String(event.source || 'device-service'),
    });
  }
  if (hasActiveOutput(record)) {
    if (record.latched && !record.stopConfirmedAt && event.confirmed === true) {
      triggerStop(record, { reason: 'confirmed-output-during-latch', forceRetry: true });
      return;
    }
    const latest = latestTrustedReadings(record).sort((a, b) => b.receivedAt - a.receivedAt)[0];
    if (latest) evaluateRecord(record, latest);
    scheduleStaleCheck(record);
  } else {
    clearStaleTimer(record);
  }
}

function handleConnectionChange(event = {}) {
  const record = getRecord(event.deviceId);
  if (!record) return;
  record.connected = event.connected === true ? true : (event.connected === false ? false : record.connected);
  record.connectionChangedAt = Number(event.at) || wallNow();
  if (event.connected === false && hasActiveOutput(record)) {
    triggerStop(record, { reason: 'device-offline' });
    return;
  }
  if (event.connected === true && record.latched && !record.stopConfirmedAt) {
    triggerStop(record, { reason: 'device-reconnected', forceRetry: true });
    return;
  }
  if (event.connected === true) releaseLatchIfRecovered(record);
}

function guardError(record, code, message) {
  const error = new Error(message);
  error.code = code;
  error.status = 409;
  error.deviceId = record.deviceId;
  error.guard = {
    latched: record.latched,
    latch: record.latch,
    stopConfirmedAt: record.stopConfirmedAt || null,
  };
  return error;
}

function assertOutputAllowed(event = {}) {
  if (event.active !== true) return { allowed: true, reason: 'not-starting-output' };
  const record = getRecord(event.deviceId);
  if (!record) return { allowed: true, reason: 'no-device-id' };
  releaseLatchIfRecovered(record);
  if (record.latched) {
    throw guardError(record, 'REALTIME_GUARD_LATCHED', '实时守卫尚未满足回落、冷却与归零恢复条件');
  }

  const config = configNow();
  if (!config.enabled) return { allowed: true, reason: 'guard-disabled' };
  const now = wallNow();
  const expected = expectedSensorKinds(record);
  const health = sensorHealth(record, now, config);
  const connectionState = currentConnectionState(record);
  if (expected.length > 0 && connectionState !== true) {
    latchWithoutOutput(record, 'device-offline-before-output', { connectionState });
    throw guardError(record, 'REALTIME_GUARD_DEVICE_OFFLINE', '设备未确认在线，已阻止新的设备输出');
  }
  if (expected.length > 0 && health.missingKinds.length > 0) {
    latchWithoutOutput(record, 'sensor-missing-before-output', { missingKinds: health.missingKinds });
    throw guardError(record, 'REALTIME_GUARD_SENSOR_MISSING', '必需传感器尚无可信真机读数，已阻止新的设备输出');
  }
  if (expected.length === 0 && health.readings.length === 0) {
    return { allowed: true, reason: 'device-declares-no-safety-sensors', monitored: false };
  }
  if (health.staleKinds.length > 0) {
    const latestAt = health.readings.length
      ? Math.max(...health.readings.map((sample) => sample.receivedAt))
      : 0;
    latchWithoutOutput(record, 'sensor-stale-before-output', {
      latestSensorAt: latestAt || null,
      staleKinds: health.staleKinds,
    });
    throw guardError(record, 'REALTIME_GUARD_SENSOR_STALE', '传感器状态已过期，已阻止新的设备输出');
  }
  const hard = health.readings.find((sample) => sample.value >= config.hardLimitPct);
  if (hard) {
    latchWithoutOutput(record, 'hard-limit-before-output', { kind: hard.kind, valuePct: hard.value });
    throw guardError(record, 'REALTIME_GUARD_LIMIT_REACHED', '当前传感器读数已到本地停止边界，已阻止新的设备输出');
  }
  if (config.predictionMode === 'enforce') {
    for (const sample of health.readings) {
      const trend = estimateTrend(record.samples.get(sample.kind) || [], config);
      const prediction = predictiveMatch(trend, config);
      if (!prediction.matched) continue;
      latchWithoutOutput(record, 'predicted-limit-before-output', { kind: sample.kind, valuePct: sample.value, trend });
      throw guardError(record, 'REALTIME_GUARD_PREDICTED_LIMIT', '传感器趋势即将到达本地停止边界，已阻止新的设备输出');
    }
  }
  return { allowed: true, reason: 'within-guard-boundary', monitored: true };
}

function start(options = {}) {
  if (running) return getStatus();
  closing = false;
  dependencies = {
    sensorStream: options.sensorStream,
    deviceService: options.deviceService,
    outputSafetyService: options.outputSafetyService,
    stopOutput: options.stopOutput,
    getConfig: options.getConfig,
    reportingService: options.reportingService,
  };
  const releases = [];
  if (typeof dependencies.sensorStream?.onTrustedReading === 'function') {
    releases.push(dependencies.sensorStream.onTrustedReading(handleReading));
  }
  if (typeof dependencies.deviceService?.onActuatorCommand === 'function') {
    releases.push(dependencies.deviceService.onActuatorCommand(handleActuatorCommand));
  }
  if (typeof dependencies.deviceService?.onConnectionChange === 'function') {
    releases.push(dependencies.deviceService.onConnectionChange(handleConnectionChange));
  }
  if (typeof dependencies.deviceService?.setOutputStartGuard === 'function') {
    releases.push(dependencies.deviceService.setOutputStartGuard(assertOutputAllowed));
  }
  if (typeof dependencies.outputSafetyService?.onStateChange === 'function') {
    releases.push(dependencies.outputSafetyService.onStateChange(handleActuatorCommand));
  }
  releaseSubscriptions = releases.filter((release) => typeof release === 'function');
  running = true;
  return getStatus();
}

async function shutdown(options = {}) {
  closing = true;
  const flush = options.flush !== false;
  if (flush) {
    for (const record of records.values()) {
      if (hasActiveOutput(record) && !record.latched) triggerStop(record, { reason: String(options.reason || 'shutdown') });
    }
    await Promise.allSettled([...pendingStops]);
  }
  for (const release of releaseSubscriptions.splice(0)) {
    try { release(); } catch (_) {}
  }
  for (const record of records.values()) {
    clearStaleTimer(record);
    clearRetryTimer(record);
    releaseReportingBoost(record);
  }
  running = false;
  dependencies = {};
  closing = false;
}

function compactRecord(record) {
  return {
    deviceId: record.deviceId,
    monitored: latestTrustedReadings(record).length > 0,
    activeOutput: hasActiveOutput(record),
    outputs: [...record.outputs.values()].map((output) => ({ ...output })),
    latest: [...record.latest.values()].map((sample) => ({ ...sample })),
    latched: record.latched,
    latch: record.latch ? { ...record.latch } : null,
    stopping: record.stopping,
    stopConfirmedAt: record.stopConfirmedAt || null,
    belowSince: record.belowSince || null,
    releasedAt: record.releasedAt || null,
    latestTrend: record.latestTrend ? { ...record.latestTrend } : null,
    latestDecision: record.latestDecision ? { ...record.latestDecision } : null,
  };
}

function getStatus(options = {}) {
  const includeDecisions = options.includeDecisions !== false;
  return {
    running,
    config: configNow(),
    devices: [...records.values()].map(compactRecord),
    decisions: includeDecisions ? decisions.slice(-20).map((decision) => ({ ...decision })) : undefined,
  };
}

function onDecision(handler) {
  if (typeof handler !== 'function') return () => {};
  bus.on('decision', handler);
  return () => bus.off('decision', handler);
}

function resetForTests() {
  for (const record of records.values()) {
    clearStaleTimer(record);
    clearRetryTimer(record);
  }
  records.clear();
  decisions.splice(0);
  pendingStops.clear();
  latchSequence = 0;
  closing = false;
}

module.exports = {
  start,
  shutdown,
  assertOutputAllowed,
  handleReading,
  handleActuatorCommand,
  handleConnectionChange,
  getStatus,
  onDecision,
  estimateTrend,
  predictiveMatch,
  __test: {
    resetForTests,
    getRecord,
    releaseLatchIfRecovered,
    triggerStop,
  },
};
