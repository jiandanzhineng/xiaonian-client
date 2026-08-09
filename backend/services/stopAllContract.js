'use strict';

const STOP_ALL_CONTRACT_ID = 'xiaonian.stop-all.v1';
const STOP_ALL_READBACK_MAX_AGE_MS = 60_000;
const STOP_ALL_READBACK_MAX_FUTURE_SKEW_MS = 5_000;

function positiveAcknowledgement(result) {
  return Boolean(
    result
    && typeof result === 'object'
    && result.ok !== false
    && result.success !== false
    && (result.ok === true || result.success === true),
  );
}

function isConfirmedStopAll(result, {
  now = Date.now(),
  maxAgeMs = STOP_ALL_READBACK_MAX_AGE_MS,
  maxFutureSkewMs = STOP_ALL_READBACK_MAX_FUTURE_SKEW_MS,
} = {}) {
  if (!positiveAcknowledgement(result) || result.contract !== STOP_ALL_CONTRACT_ID) return false;
  if (!Array.isArray(result.stopped) || !Array.isArray(result.skipped)) return false;
  const readback = result.readback;
  if (!readback || readback.allZero !== true || !Array.isArray(readback.devices)) return false;
  if (!Number.isInteger(readback.deviceCount) || readback.deviceCount !== readback.devices.length) return false;
  const observedAt = Date.parse(readback.observedAt);
  if (
    !Number.isFinite(observedAt)
    || observedAt < now - maxAgeMs
    || observedAt > now + maxFutureSkewMs
  ) return false;

  const readbackIds = new Set();
  for (const device of readback.devices) {
    const deviceId = String(device?.deviceId || '').trim();
    const token = device?.token;
    const hasToken = (
      (typeof token === 'string' && token.trim().length > 0)
      || (typeof token === 'number' && Number.isFinite(token))
    );
    if (!deviceId || device?.safe !== true || !hasToken || readbackIds.has(deviceId)) return false;
    readbackIds.add(deviceId);
  }
  const stoppedIds = new Set();
  for (const device of result.stopped) {
    const deviceId = String(device?.deviceId || '').trim();
    if (
      !deviceId
      || device?.eligible !== true
      || device?.confirmed !== true
      || device?.commandSent !== true
      || stoppedIds.has(deviceId)
      || !readbackIds.has(deviceId)
    ) return false;
    stoppedIds.add(deviceId);
  }
  const skippedIds = new Set();
  for (const device of result.skipped) {
    const deviceId = String(device?.deviceId || '').trim();
    if (
      !deviceId
      || device?.outputEligible !== false
      || device?.reason !== 'no-output-capability'
      || skippedIds.has(deviceId)
      || readbackIds.has(deviceId)
    ) return false;
    skippedIds.add(deviceId);
  }
  return stoppedIds.size === readbackIds.size;
}

function createStopAllConfirmation({
  mode = 'native',
  clientId = 'xiaonian-client',
  reason = 'client-request',
  trigger = 'client-request',
  stopped = [],
  skipped = [],
  devices = [],
  observedAt = new Date().toISOString(),
} = {}) {
  return {
    ok: true,
    contract: STOP_ALL_CONTRACT_ID,
    mode,
    trigger,
    clientId,
    reason,
    stopped,
    skipped,
    readback: {
      allZero: true,
      observedAt,
      deviceCount: devices.length,
      devices,
    },
  };
}

module.exports = {
  STOP_ALL_CONTRACT_ID,
  STOP_ALL_READBACK_MAX_AGE_MS,
  STOP_ALL_READBACK_MAX_FUTURE_SKEW_MS,
  createStopAllConfirmation,
  isConfirmedStopAll,
  positiveAcknowledgement,
};
