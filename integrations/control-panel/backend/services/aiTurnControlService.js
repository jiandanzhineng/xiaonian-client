'use strict';

const activeTurns = new Map();
let nextGeneration = 0;

function clean(value, fallback = '') {
  const text = String(value || '').trim();
  return text || fallback;
}

function cancellationError(reason = 'invalidated') {
  const error = new Error(`AI turn cancelled: ${clean(reason, 'invalidated')}`);
  error.code = 'AI_TURN_CANCELLED';
  error.status = 409;
  error.cancelled = true;
  error.reason = clean(reason, 'invalidated');
  return error;
}

function normalizeKinds(value) {
  if (value === undefined || value === null) return null;
  const source = Array.isArray(value) ? value : [value];
  return new Set(source.map((item) => clean(item)).filter(Boolean));
}

function matches(entry, filter = {}) {
  const sessionId = clean(filter.sessionId);
  const deviceId = clean(filter.deviceId);
  const kinds = normalizeKinds(filter.kinds ?? filter.kind);
  if (sessionId && entry.sessionId !== sessionId) return false;
  if (deviceId && entry.deviceId !== deviceId) return false;
  if (kinds && !kinds.has(entry.kind)) return false;
  return true;
}

function invalidateEntry(entry, reason) {
  if (!entry || !entry.current) return false;
  entry.current = false;
  entry.reason = clean(reason, 'invalidated');
  try { entry.controller.abort(cancellationError(entry.reason)); } catch (_) {}
  return true;
}

function invalidateTurns(filter = {}) {
  const reason = clean(filter.reason, 'invalidated');
  let invalidated = 0;
  for (const entry of activeTurns.values()) {
    if (matches(entry, filter) && invalidateEntry(entry, reason)) invalidated += 1;
  }
  return { invalidated, reason };
}

function beginTurn(options = {}) {
  const sessionId = clean(options.sessionId, 'default');
  const deviceId = clean(options.deviceId);
  const kind = clean(options.kind, 'manual');
  const supersede = options.supersede === undefined ? 'kind' : options.supersede;
  if (supersede !== false) {
    invalidateTurns({
      sessionId,
      ...(supersede === 'session' ? {} : { kinds: [kind] }),
      reason: 'superseded',
    });
  }

  const generation = ++nextGeneration;
  const id = `${generation}:${sessionId}:${kind}`;
  const controller = new AbortController();
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });
  const token = Object.freeze({
    id,
    generation,
    sessionId,
    deviceId,
    kind,
    signal: controller.signal,
  });
  activeTurns.set(id, {
    id,
    token,
    generation,
    sessionId,
    deviceId,
    kind,
    controller,
    current: true,
    reason: '',
    done,
    resolveDone,
  });
  return token;
}

function entryFor(token) {
  if (!token || typeof token !== 'object') return null;
  const entry = activeTurns.get(String(token.id || ''));
  if (!entry || entry.token !== token) return null;
  return entry;
}

function isTurnCurrent(token) {
  const entry = entryFor(token);
  return !!entry && entry.current && !entry.controller.signal.aborted;
}

function bindTurnDevice(token, deviceId = '') {
  const entry = entryFor(token);
  if (!entry || !entry.current) return false;
  entry.deviceId = clean(deviceId);
  return true;
}

function hasActiveTurns(filter = {}) {
  return activeEntries(filter).some((entry) => entry.current);
}

function assertTurnCurrent(token) {
  const entry = entryFor(token);
  if (!entry) throw cancellationError('finished-or-unknown');
  if (!entry.current || entry.controller.signal.aborted) {
    throw cancellationError(entry.reason || entry.controller.signal.reason?.reason || 'invalidated');
  }
  return token;
}

function finishTurn(token) {
  const entry = entryFor(token);
  if (!entry) return false;
  activeTurns.delete(entry.id);
  entry.current = false;
  entry.reason = entry.reason || 'finished';
  try { entry.resolveDone(); } catch (_) {}
  return true;
}

function activeEntries(filter = {}) {
  return Array.from(activeTurns.values()).filter((entry) => matches(entry, filter));
}

async function waitForTurns(filter = {}, options = {}) {
  const entries = activeEntries(filter);
  if (entries.length === 0) return { settled: true, waited: 0, remaining: 0 };

  const timeoutMs = Math.max(0, Number(options.timeoutMs) || 0);
  let timer = null;
  const allDone = Promise.all(entries.map((entry) => entry.done)).then(() => true);
  const settled = timeoutMs > 0
    ? await Promise.race([
      allDone,
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(false), timeoutMs);
        if (typeof timer?.unref === 'function') timer.unref();
      }),
    ])
    : await allDone;
  if (timer) clearTimeout(timer);

  const ids = new Set(entries.map((entry) => entry.id));
  const remaining = Array.from(activeTurns.values()).filter((entry) => ids.has(entry.id)).length;
  return { settled: settled === true && remaining === 0, waited: entries.length, remaining };
}

function isCancellationError(error) {
  return error?.code === 'AI_TURN_CANCELLED' || error?.cancelled === true;
}

function reset() {
  for (const entry of activeTurns.values()) {
    invalidateEntry(entry, 'test-reset');
    try { entry.resolveDone(); } catch (_) {}
  }
  activeTurns.clear();
  nextGeneration = 0;
}

module.exports = {
  beginTurn,
  invalidateTurns,
  assertTurnCurrent,
  isTurnCurrent,
  bindTurnDevice,
  hasActiveTurns,
  finishTurn,
  waitForTurns,
  isCancellationError,
  cancellationError,
  __test: {
    reset,
    activeCount: (filter = {}) => activeEntries(filter).length,
  },
};
