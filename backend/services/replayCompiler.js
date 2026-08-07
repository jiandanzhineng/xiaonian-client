'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');
const {
  DGLAB_WAVEFORM_FREQUENCY_RANGE,
  DGLAB_WAVEFORM_INTENSITY_RANGE,
  YCY_CONTROLLER_PUBLIC_COMMIT,
  normalizeDglabChannel,
  normalizeDglabDurationMs,
  normalizeDglabPulseFrames,
  normalizeDglabPulseVersion,
  normalizeYcyChannel,
  normalizeYcyChannelList,
  normalizeYcyMode,
  normalizeYcySpeedRaw,
  ycySpeedPercentFromRaw,
} = require('./deviceCapabilityContracts');

const YCY_SOURCE = Object.freeze({
  repository: 'https://github.com/MrLing1202/ycy-controller-public',
  commit: YCY_CONTROLLER_PUBLIC_COMMIT,
  ownership: 'first-party-user-authorized',
});

const DGLAB_SOURCE = Object.freeze({
  ownership: 'third-party-official-public-reference',
  protocolFactsOnly: true,
});

const MAX_SCAN_STRING_BYTES = 64 * 1024;
const MAX_OBJECT_KEYS = 128;
const MAX_YCY_EVENTS = 512;
const MAX_REPLAY_ACTIONS = 1024;
const MAX_DGLAB_SAMPLE_COUNT = 4096;
const MAX_DGLAB_FRAME_COUNT = 64;
const MAX_REPLAY_DURATION_MS = 3_600_000;
const SECRET_KEY_RE = /(?:api[_-]?key|token|secret|password|authorization|bearer|access[_-]?key|license(?:key)?|remote[_-]?tunnel|tunnel[_-]?url|base[_-]?url)/i;
const RAW_IDENTIFIER_KEY_RE = /^(?:deviceId|targetId|clientId|socketId|pairingCode|bluetoothAddress|bleAddress|mac|uuid)$/i;
const SECRET_VALUE_RE = /(gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[0-9A-Za-z-]{10,}|-----BEGIN (?:RSA |OPENSSH |EC |DSA |)PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/;
const REMOTE_TUNNEL_RE = /localhost\.run|ngrok|cloudflared|remote\s*tunnel/i;
const EXECUTABLE_TEXT_RE = /\b(?:function|eval|require|import|process|child_process|exec|spawn|setSpeed)\s*(?:\(|\.|=>|['"])/i;
const YCY_EVENT_FIELDS = new Set([
  'index', 'atMs', 'timeMs', 't', 'channel', 'channels', 'speedRaw', 'rawSpeed',
  'speed', 'speedPercent', 'percent', 'value', 'mode', 'durationMs',
]);
const DGLAB_FIELDS = new Set([
  'id', 'name', 'channel', 'frames', 'waveform', 'samples', 'data', 'durationMs',
  'frequency', 'frequencyHz', 'version', 'tags', 'source',
]);

function cleanString(value, fallback = '', max = 120) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (text || fallback).slice(0, max);
}

function finite(value, field, { min = -Infinity, max = Infinity, fallback } = {}) {
  const raw = typeof value === 'string' ? value.trim() : value;
  if ((raw === '' || raw === null || raw === undefined) && fallback !== undefined) return fallback;
  if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean' || !Number.isFinite(Number(raw))) {
    throw new XiaoNianError('REPLAY_INVALID_NUMBER', `${field} must be a finite number`, 400, { field });
  }
  return Math.max(min, Math.min(max, Number(raw)));
}

function integer(value, field, limits) {
  return Math.round(finite(value, field, limits));
}

function assertKnownFields(input, allowed, code) {
  const unknown = Object.keys(input || {}).filter((key) => !allowed.has(key));
  if (unknown.length) throw new XiaoNianError(code, 'Replay input contains unsupported fields', 400, { fields: unknown });
}

function assertReplayInputSafe(value, path = 'input', depth = 0) {
  if (depth > 8) throw new XiaoNianError('REPLAY_INPUT_TOO_DEEP', 'Replay input is nested too deeply', 400, { path });
  if (typeof value === 'string') {
    if (Buffer.byteLength(value, 'utf8') > MAX_SCAN_STRING_BYTES) {
      throw new XiaoNianError('REPLAY_INPUT_TOO_LARGE', 'Replay input string is too large', 413, { path, maxBytes: MAX_SCAN_STRING_BYTES });
    }
    if (SECRET_VALUE_RE.test(value)) throw new XiaoNianError('REPLAY_SECRET_VALUE_REJECTED', 'Replay input rejected a secret-shaped value', 400, { path });
    if (REMOTE_TUNNEL_RE.test(value)) throw new XiaoNianError('REPLAY_REMOTE_TUNNEL_REJECTED', 'Replay input rejected a remote tunnel value', 400, { path });
    if (EXECUTABLE_TEXT_RE.test(value)) throw new XiaoNianError('REPLAY_EXECUTABLE_TEXT_REJECTED', 'Replay input rejected executable script text', 400, { path });
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    if (value.length > MAX_DGLAB_SAMPLE_COUNT) throw new XiaoNianError('REPLAY_INPUT_TOO_LARGE', 'Replay input array is too large', 413, { path });
    value.forEach((item, index) => assertReplayInputSafe(item, `${path}[${index}]`, depth + 1));
    return;
  }
  const entries = Object.entries(value);
  if (entries.length > MAX_OBJECT_KEYS) {
    throw new XiaoNianError('REPLAY_INPUT_TOO_LARGE', 'Replay input has too many fields', 413, { path, maxKeys: MAX_OBJECT_KEYS });
  }
  for (const [key, item] of entries) {
    if (SECRET_KEY_RE.test(key)) throw new XiaoNianError('REPLAY_SECRET_FIELD_REJECTED', 'Replay input rejected a secret or remote tunnel field', 400, { path: `${path}.${key}` });
    if (RAW_IDENTIFIER_KEY_RE.test(key)) throw new XiaoNianError('REPLAY_IDENTIFIER_FIELD_REJECTED', 'Replay compiler does not accept raw device or pairing identifiers', 400, { path: `${path}.${key}` });
    assertReplayInputSafe(item, `${path}.${key}`, depth + 1);
  }
}

function normalizeAtMs(value, index) {
  return integer(value, `events[${index}].atMs`, { min: 0, max: MAX_REPLAY_DURATION_MS, fallback: index * 100 });
}

function normalizeActionDuration(value, fallback = 100) {
  return integer(value, 'durationMs', { min: 50, max: 30_000, fallback: Math.max(50, fallback) });
}

function normalizeYcyEventChannels(event, recordingChannels, index) {
  const channels = event.channels !== undefined
    ? normalizeYcyChannelList(event.channels)
    : event.channel !== undefined
      ? [normalizeYcyChannel(event.channel)]
      : recordingChannels;
  if (!channels || channels.length === 0) {
    throw new XiaoNianError('REPLAY_CHANNEL_REQUIRED', 'YCY replay events require a channel or recording channel list', 400, { index });
  }
  return channels;
}

function normalizeYcyReplayEvents(input = {}) {
  const rows = input.events ?? input.steps;
  if (!Array.isArray(rows) || rows.length < 2 || rows.length > MAX_YCY_EVENTS) {
    throw new XiaoNianError('REPLAY_YCY_EVENTS_INVALID', 'YCY replay requires 2 to 512 events', 400);
  }
  const recordingChannels = normalizeYcyChannelList(input.channels) || [];
  return rows.map((event, index) => {
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      throw new XiaoNianError('REPLAY_YCY_EVENT_INVALID', 'YCY replay event must be an object', 400, { index });
    }
    assertReplayInputSafe(event, `events[${index}]`);
    assertKnownFields(event, YCY_EVENT_FIELDS, 'REPLAY_YCY_EVENT_FIELD_UNSUPPORTED');
    const hasSpeed = ['speedRaw', 'rawSpeed', 'speed', 'speedPercent', 'percent', 'value'].some((field) => event[field] !== undefined);
    const hasMode = event.mode !== undefined;
    if (!hasSpeed && !hasMode) {
      throw new XiaoNianError('REPLAY_YCY_EVENT_EMPTY', 'YCY replay event must contain speed or mode', 400, { index });
    }
    return {
      index,
      atMs: normalizeAtMs(event.atMs ?? event.timeMs ?? event.t, index),
      durationMs: event.durationMs,
      channels: normalizeYcyEventChannels(event, recordingChannels, index),
      speedRaw: hasSpeed ? normalizeYcySpeedRaw(event) : undefined,
      mode: hasMode ? normalizeYcyMode(event.mode) : undefined,
    };
  }).sort((left, right) => left.atMs - right.atMs || left.index - right.index);
}

function durationUntilNext(events, index) {
  const current = events[index];
  const next = events.find((event, candidateIndex) => candidateIndex > index && event.atMs > current.atMs);
  return next ? next.atMs - current.atMs : 100;
}

function actionId(planId, atMs, capability, channel, suffix) {
  return `${planId}:${String(atMs).padStart(7, '0')}:${capability}:${channel}:${suffix}`;
}

function sortActions(actions) {
  const capabilityRank = { 'ycy.speed': 1, 'ycy.mode': 2, 'dglab.pulse': 3, 'dglab.clear': 4 };
  const channelRank = { A: 1, B: 2, C: 3 };
  actions.sort((left, right) => (
    left.atMs - right.atMs
    || (capabilityRank[left.capability] || 99) - (capabilityRank[right.capability] || 99)
    || (channelRank[left.channel] || 99) - (channelRank[right.channel] || 99)
    || left.id.localeCompare(right.id)
  ));
  return actions;
}

function ycyActionsForEvent(planId, event, durationMs) {
  const actions = [];
  for (const channel of event.channels) {
    if (event.speedRaw !== undefined) {
      const speedPercent = ycySpeedPercentFromRaw(event.speedRaw);
      const set = event.speedRaw > 0;
      actions.push({
        id: actionId(planId, event.atMs, 'ycy.speed', channel, set ? 'set' : 'stop'),
        atMs: event.atMs,
        capability: 'ycy.speed',
        action: set ? 'set' : 'stop',
        channel,
        value: event.speedRaw,
        input: set ? { channel, speedRaw: event.speedRaw, speedPercent, durationMs } : { channel },
        ...(set ? { durationMs } : {}),
        dispatch: 'plan-only-requires-outputScheduler',
      });
    }
    if (event.mode !== undefined) {
      const set = event.mode > 0;
      actions.push({
        id: actionId(planId, event.atMs, 'ycy.mode', channel, set ? 'set' : 'stop'),
        atMs: event.atMs,
        capability: 'ycy.mode',
        action: set ? 'set' : 'stop',
        channel,
        value: event.mode,
        input: set ? { channel, mode: event.mode, durationMs } : { channel },
        ...(set ? { durationMs } : {}),
        dispatch: 'plan-only-requires-outputScheduler',
      });
    }
  }
  return actions;
}

function boundedDglabSamples(input) {
  if (!Array.isArray(input)) throw new XiaoNianError('REPLAY_DGLAB_SAMPLES_REQUIRED', 'DG-Lab waveform replay requires samples or frames', 400);
  if (input.length < 2) throw new XiaoNianError('REPLAY_DGLAB_SAMPLES_TOO_SHORT', 'DG-Lab waveform replay requires at least two samples', 400);
  const rows = input.slice(0, MAX_DGLAB_SAMPLE_COUNT).map((value, index) => integer(value, `samples[${index}]`, {
    min: DGLAB_WAVEFORM_INTENSITY_RANGE.min,
    max: DGLAB_WAVEFORM_INTENSITY_RANGE.max,
  }));
  if (rows.length <= MAX_DGLAB_FRAME_COUNT) return rows;
  return Array.from({ length: MAX_DGLAB_FRAME_COUNT }, (_, index) => rows[Math.floor((index * rows.length) / MAX_DGLAB_FRAME_COUNT)]);
}

function dglabFramesFromInput(input = {}) {
  if (input.frames !== undefined) return normalizeDglabPulseFrames(input.frames);
  const waveform = input.waveform && typeof input.waveform === 'object' && !Array.isArray(input.waveform) ? input.waveform : {};
  const samples = boundedDglabSamples(input.samples ?? input.data ?? waveform.samples);
  const frequency = integer(input.frequency ?? input.frequencyHz ?? 25, 'frequency', {
    min: DGLAB_WAVEFORM_FREQUENCY_RANGE.min,
    max: DGLAB_WAVEFORM_FREQUENCY_RANGE.max,
  });
  return normalizeDglabPulseFrames(samples.map((intensity) => ({ frequency, intensity })));
}

function planIdFor(kind, input) {
  const seed = JSON.stringify({ kind, input });
  return `replay-${kind}-${crypto.createHash('sha1').update(seed).digest('hex').slice(0, 12)}`;
}

class ReplayCompiler {
  compileYcyRecording(input = {}) {
    assertReplayInputSafe(input);
    const events = normalizeYcyReplayEvents(input);
    const planId = cleanString(input.id, planIdFor('ycy', events), 80).replace(/[^a-zA-Z0-9:_-]+/g, '-');
    const actions = [];
    events.forEach((event, index) => {
      const durationMs = normalizeActionDuration(event.durationMs, durationUntilNext(events, index));
      actions.push(...ycyActionsForEvent(planId, event, durationMs));
    });
    if (actions.length > MAX_REPLAY_ACTIONS) {
      throw new XiaoNianError('REPLAY_ACTION_LIMIT_EXCEEDED', 'Replay compiler produced too many actions', 413, { actionCount: actions.length, max: MAX_REPLAY_ACTIONS });
    }
    const sorted = sortActions(actions);
    const inferredDurationMs = Math.max(500, ...sorted.map((action) => action.atMs + (action.durationMs || 0)));
    const requestedDurationMs = input.durationMs === undefined
      ? undefined
      : integer(input.durationMs, 'durationMs', { min: 500, max: MAX_REPLAY_DURATION_MS });
    const durationMs = Math.max(requestedDurationMs ?? inferredDurationMs, inferredDurationMs);
    return {
      ok: true,
      kind: 'cross-brand-replay-plan',
      brand: 'YCY/Yokonex',
      source: YCY_SOURCE,
      sourceFormat: 'ycy-recording-replay-v1',
      id: planId,
      name: cleanString(input.name, 'YCY replay plan', 80),
      durationMs,
      actionCount: sorted.length,
      actions: sorted,
      requiresUserPreview: true,
      previewOnly: true,
      dispatch: 'plan-only-no-device-write',
      safety: ['preview', 'outputScheduler', 'watchdog', 'autoStop', 'finalZero'],
    };
  }

  compileDglabPulse(input = {}) {
    assertReplayInputSafe(input);
    assertKnownFields(input, DGLAB_FIELDS, 'REPLAY_DGLAB_FIELD_UNSUPPORTED');
    const channel = normalizeDglabChannel(input.channel || 'A');
    const frames = dglabFramesFromInput(input);
    const version = normalizeDglabPulseVersion(input.version);
    const durationMs = normalizeDglabDurationMs(input.durationMs, 'durationMs', Math.max(500, frames.length * 100));
    const planId = cleanString(input.id, planIdFor('dglab', { channel, frames, version, durationMs }), 80).replace(/[^a-zA-Z0-9:_-]+/g, '-');
    const actions = [
      {
        id: actionId(planId, 0, 'dglab.pulse', channel, 'append'),
        atMs: 0,
        capability: 'dglab.pulse',
        action: 'append',
        channel,
        input: { channel, frames, version, durationMs },
        durationMs,
        dispatch: 'plan-only-requires-replay-player',
      },
      {
        id: actionId(planId, durationMs, 'dglab.clear', channel, 'stop'),
        atMs: durationMs,
        capability: 'dglab.clear',
        action: 'stop',
        channel,
        input: { channel },
        dispatch: 'plan-only-requires-replay-player',
      },
    ];
    return {
      ok: true,
      kind: 'cross-brand-replay-plan',
      brand: 'DG-Lab',
      source: DGLAB_SOURCE,
      sourceFormat: 'dglab-pulse-preview-v1',
      id: planId,
      name: cleanString(input.name, 'DG-Lab pulse replay plan', 80),
      durationMs,
      actionCount: actions.length,
      frameCount: frames.length,
      actions,
      requiresUserPreview: true,
      previewOnly: true,
      dispatch: 'plan-only-no-device-write',
      safety: ['preview', 'replayCompiler', 'outputScheduler-gate', 'watchdog', 'autoStop', 'finalZero'],
    };
  }
}

module.exports = {
  DGLAB_SOURCE,
  MAX_REPLAY_ACTIONS,
  ReplayCompiler,
  YCY_SOURCE,
  assertReplayInputSafe,
};
