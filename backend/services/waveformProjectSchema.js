'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');

const WAVEFORM_PROJECT_VERSION = 'xiaonian.waveform-project.v1';
const MAX_PROJECT_DURATION_MS = 3_600_000;
const MAX_TRACKS = 32;
const MAX_CLIPS_PER_TRACK = 128;
const MAX_EVENTS_PER_TRACK = 2048;
const MAX_TOTAL_POINTS = 8192;
const MAX_SCAN_STRING_BYTES = 64 * 1024;
const MAX_OBJECT_KEYS = 128;

const PROJECT_FIELDS = new Set(['version', 'id', 'name', 'timing', 'durationMs', 'tracks', 'policies']);
const TIMING_FIELDS = new Set(['tempoBpm', 'beatsPerBar', 'beatUnit']);
const POLICY_FIELDS = new Set(['maxDriftMs', 'staleReadbackMs', 'disconnect']);
const TRACK_FIELDS = new Set(['id', 'name', 'kind', 'role', 'channel', 'clips', 'actuator', 'events', 'required']);
const CLIP_FIELDS = new Set(['id', 'startMs', 'durationMs', 'loopCount', 'frames']);
const FRAME_FIELDS = new Set(['atMs', 'amplitudePercent', 'frequencyHz', 'pulseWidthUs', 'phaseDegrees']);
const EVENT_FIELDS = new Set(['atMs', 'durationMs', 'valuePercent', 'state', 'modeIndex']);
const ACTUATOR_TYPES = Object.freeze([
  'vibration.speed',
  'vibration.mode',
  'pump.peristaltic',
  'pump.extraction',
  'generic.strength',
]);
const DISCONNECT_POLICIES = Object.freeze(['stop-scene', 'pause-and-stop-target']);
const SECRET_KEY_RE = /(?:api[_-]?key|token|secret|password|authorization|bearer|access[_-]?key|license(?:key)?|encryption[_-]?key|bluetoothAddress|bleAddress|mac|uuid|deviceId|targetId|clientId|socketId|pairingCode)/i;
const SECRET_VALUE_RE = /(gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[0-9A-Za-z-]{10,}|-----BEGIN (?:RSA |OPENSSH |EC |DSA |)PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/;
const REMOTE_ENDPOINT_RE = /(?:https?|wss?):\/\/|localhost\.run|ngrok|cloudflared|remote\s*tunnel/i;
const EXECUTABLE_TEXT_RE = /\b(?:function|eval|require|import|process|child_process|exec|spawn|setTimeout|invokeCapability)\s*(?:\(|\.|=>|['"])/i;

function cleanText(value, fallback, max) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (text || fallback).slice(0, max);
}

function finite(value, field, { min = -Infinity, max = Infinity, fallback } = {}) {
  const raw = typeof value === 'string' ? value.trim() : value;
  if ((raw === '' || raw === null || raw === undefined) && fallback !== undefined) return fallback;
  const number = Number(raw);
  if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean' || !Number.isFinite(number)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_INVALID_NUMBER', `${field} must be a finite number`, 400, { field });
  }
  if (number < min || number > max) {
    throw new XiaoNianError('WAVEFORM_PROJECT_NUMBER_OUT_OF_RANGE', `${field} is outside its supported range`, 400, {
      field,
      min,
      max,
      value: number,
    });
  }
  return number;
}

function integer(value, field, limits) {
  const number = finite(value, field, limits);
  if (!Number.isInteger(number)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_INTEGER_REQUIRED', `${field} must be an integer`, 400, { field });
  }
  return number;
}

function assertKnownFields(input, allowed, code, path) {
  const unknown = Object.keys(input || {}).filter((key) => !allowed.has(key));
  if (unknown.length) throw new XiaoNianError(code, `${path} contains unsupported fields`, 400, { path, fields: unknown });
}

function assertProjectInputSafe(value, path = 'project', depth = 0) {
  if (depth > 10) throw new XiaoNianError('WAVEFORM_PROJECT_TOO_DEEP', 'Waveform project is nested too deeply', 400, { path });
  if (typeof value === 'string') {
    if (Buffer.byteLength(value, 'utf8') > MAX_SCAN_STRING_BYTES) {
      throw new XiaoNianError('WAVEFORM_PROJECT_TOO_LARGE', 'Waveform project string is too large', 413, { path });
    }
    if (SECRET_VALUE_RE.test(value)) throw new XiaoNianError('WAVEFORM_PROJECT_SECRET_REJECTED', 'Waveform project rejected a secret-shaped value', 400, { path });
    if (REMOTE_ENDPOINT_RE.test(value)) throw new XiaoNianError('WAVEFORM_PROJECT_ENDPOINT_REJECTED', 'Waveform project rejected a remote endpoint', 400, { path });
    if (EXECUTABLE_TEXT_RE.test(value)) throw new XiaoNianError('WAVEFORM_PROJECT_EXECUTABLE_REJECTED', 'Waveform project rejected executable text', 400, { path });
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    if (value.length > MAX_TOTAL_POINTS) throw new XiaoNianError('WAVEFORM_PROJECT_TOO_LARGE', 'Waveform project array is too large', 413, { path });
    value.forEach((item, index) => assertProjectInputSafe(item, `${path}[${index}]`, depth + 1));
    return;
  }
  const entries = Object.entries(value);
  if (entries.length > MAX_OBJECT_KEYS) throw new XiaoNianError('WAVEFORM_PROJECT_TOO_LARGE', 'Waveform project object has too many fields', 413, { path });
  for (const [key, item] of entries) {
    if (SECRET_KEY_RE.test(key)) throw new XiaoNianError('WAVEFORM_PROJECT_SECRET_FIELD_REJECTED', 'Waveform project rejected a credential or device identifier field', 400, { path: `${path}.${key}` });
    assertProjectInputSafe(item, `${path}.${key}`, depth + 1);
  }
}

function normalizeId(value, fallback, field) {
  const id = cleanText(value, fallback, 64);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(id)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_INVALID_ID', `${field} must use stable ASCII identifier characters`, 400, { field });
  }
  return id;
}

function normalizeTiming(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_TIMING_INVALID', 'timing must be an object', 400);
  }
  assertKnownFields(input, TIMING_FIELDS, 'WAVEFORM_PROJECT_TIMING_FIELD_UNSUPPORTED', 'timing');
  const tempoBpm = finite(input.tempoBpm, 'timing.tempoBpm', { min: 20, max: 400, fallback: 120 });
  const beatsPerBar = integer(input.beatsPerBar, 'timing.beatsPerBar', { min: 1, max: 16, fallback: 4 });
  const beatUnit = [2, 4, 8, 16].includes(Number(input.beatUnit ?? 4))
    ? Number(input.beatUnit ?? 4)
    : (() => { throw new XiaoNianError('WAVEFORM_PROJECT_BEAT_UNIT_INVALID', 'timing.beatUnit must be 2, 4, 8 or 16', 400); })();
  const beatDurationMs = (60_000 / tempoBpm) * (4 / beatUnit);
  return {
    tempoBpm,
    beatsPerBar,
    beatUnit,
    beatDurationMs: Number(beatDurationMs.toFixed(6)),
    barDurationMs: Number((beatDurationMs * beatsPerBar).toFixed(6)),
  };
}

function normalizePolicies(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_POLICIES_INVALID', 'policies must be an object', 400);
  }
  assertKnownFields(input, POLICY_FIELDS, 'WAVEFORM_PROJECT_POLICY_FIELD_UNSUPPORTED', 'policies');
  const disconnect = String(input.disconnect || 'stop-scene');
  if (!DISCONNECT_POLICIES.includes(disconnect)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_DISCONNECT_POLICY_INVALID', 'Unsupported disconnect policy', 400, { disconnect });
  }
  return {
    clock: 'monotonic',
    maxDriftMs: integer(input.maxDriftMs, 'policies.maxDriftMs', { min: 10, max: 2000, fallback: 100 }),
    staleReadbackMs: integer(input.staleReadbackMs, 'policies.staleReadbackMs', { min: 50, max: 10_000, fallback: 500 }),
    disconnect,
    finalZeroRequired: true,
  };
}

function normalizeChannel(value, field) {
  const channel = String(value || '').trim().toUpperCase();
  if (!/^[A-H]$/.test(channel)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_CHANNEL_INVALID', `${field} must be a channel from A to H`, 400, { field, channel: value });
  }
  return channel;
}

function normalizeElectricalFrame(frame, path, previousAtMs) {
  if (!frame || typeof frame !== 'object' || Array.isArray(frame)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_FRAME_INVALID', `${path} must be an object`, 400, { path });
  }
  assertKnownFields(frame, FRAME_FIELDS, 'WAVEFORM_PROJECT_FRAME_FIELD_UNSUPPORTED', path);
  const atMs = integer(frame.atMs, `${path}.atMs`, { min: 0, max: MAX_PROJECT_DURATION_MS });
  if (previousAtMs !== null && atMs <= previousAtMs) {
    throw new XiaoNianError('WAVEFORM_PROJECT_TIME_NOT_MONOTONIC', `${path}.atMs must be greater than the previous frame`, 400, { path });
  }
  const amplitudePercent = finite(frame.amplitudePercent, `${path}.amplitudePercent`, { min: 0, max: 100 });
  const frequencyHz = finite(frame.frequencyHz, `${path}.frequencyHz`, { min: 1, max: 1000 });
  const pulseWidthUs = frame.pulseWidthUs === undefined
    ? null
    : finite(frame.pulseWidthUs, `${path}.pulseWidthUs`, { min: 0, max: 10_000 });
  const periodMs = 1000 / frequencyHz;
  const phaseDegrees = finite(frame.phaseDegrees, `${path}.phaseDegrees`, { min: 0, max: 360, fallback: 0 });
  const dutyCyclePercent = pulseWidthUs === null ? null : (pulseWidthUs / (periodMs * 1000)) * 100;
  if (dutyCyclePercent !== null && dutyCyclePercent > 100) {
    throw new XiaoNianError('WAVEFORM_PROJECT_DUTY_CYCLE_INVALID', `${path} pulse width exceeds one carrier period`, 400, { path });
  }
  return {
    atMs,
    amplitudePercent,
    frequencyHz,
    periodMs: Number(periodMs.toFixed(6)),
    pulseWidthUs,
    pulseWidthMs: pulseWidthUs === null ? null : Number((pulseWidthUs / 1000).toFixed(6)),
    dutyCyclePercent: dutyCyclePercent === null ? null : Number(dutyCyclePercent.toFixed(6)),
    phaseDegrees,
    phaseOffsetMs: Number(((phaseDegrees / 360) * periodMs).toFixed(6)),
  };
}

function normalizeClip(clip, trackIndex, clipIndex) {
  const path = `tracks[${trackIndex}].clips[${clipIndex}]`;
  if (!clip || typeof clip !== 'object' || Array.isArray(clip)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_CLIP_INVALID', `${path} must be an object`, 400, { path });
  }
  assertKnownFields(clip, CLIP_FIELDS, 'WAVEFORM_PROJECT_CLIP_FIELD_UNSUPPORTED', path);
  if (!Array.isArray(clip.frames) || clip.frames.length === 0 || clip.frames.length > MAX_EVENTS_PER_TRACK) {
    throw new XiaoNianError('WAVEFORM_PROJECT_FRAMES_INVALID', `${path}.frames must contain 1 to ${MAX_EVENTS_PER_TRACK} frames`, 400, { path });
  }
  let previousAtMs = null;
  const frames = clip.frames.map((frame, frameIndex) => {
    const normalized = normalizeElectricalFrame(frame, `${path}.frames[${frameIndex}]`, previousAtMs);
    previousAtMs = normalized.atMs;
    return normalized;
  });
  if (frames[0].atMs !== 0) throw new XiaoNianError('WAVEFORM_PROJECT_CLIP_ORIGIN_REQUIRED', `${path} must begin at 0 ms`, 400, { path });
  const durationMs = integer(clip.durationMs, `${path}.durationMs`, { min: 1, max: MAX_PROJECT_DURATION_MS });
  if (frames.at(-1).atMs >= durationMs) {
    throw new XiaoNianError('WAVEFORM_PROJECT_FRAME_OUTSIDE_CLIP', `${path} contains a frame at or beyond its duration`, 400, { path });
  }
  return {
    id: normalizeId(clip.id, `clip-${clipIndex + 1}`, `${path}.id`),
    startMs: integer(clip.startMs, `${path}.startMs`, { min: 0, max: MAX_PROJECT_DURATION_MS, fallback: 0 }),
    durationMs,
    loopCount: integer(clip.loopCount, `${path}.loopCount`, { min: 1, max: 128, fallback: 1 }),
    frames,
  };
}

function normalizeActuatorEvent(event, actuator, trackIndex, eventIndex) {
  const path = `tracks[${trackIndex}].events[${eventIndex}]`;
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_EVENT_INVALID', `${path} must be an object`, 400, { path });
  }
  assertKnownFields(event, EVENT_FIELDS, 'WAVEFORM_PROJECT_EVENT_FIELD_UNSUPPORTED', path);
  const normalized = {
    atMs: integer(event.atMs, `${path}.atMs`, { min: 0, max: MAX_PROJECT_DURATION_MS }),
    durationMs: event.durationMs === undefined
      ? null
      : integer(event.durationMs, `${path}.durationMs`, { min: 1, max: MAX_PROJECT_DURATION_MS }),
  };
  if (['vibration.speed', 'generic.strength'].includes(actuator)) {
    normalized.valuePercent = finite(event.valuePercent, `${path}.valuePercent`, { min: 0, max: 100 });
  } else if (actuator === 'vibration.mode') {
    normalized.modeIndex = integer(event.modeIndex, `${path}.modeIndex`, { min: 0, max: 255 });
  } else {
    const allowed = actuator === 'pump.peristaltic' ? ['stop', 'forward', 'reverse'] : ['stop', 'forward'];
    normalized.state = String(event.state || '').trim();
    if (!allowed.includes(normalized.state)) {
      throw new XiaoNianError('WAVEFORM_PROJECT_ACTUATOR_STATE_INVALID', `${path}.state is unsupported`, 400, { path, allowed });
    }
  }
  return normalized;
}

function normalizeTrack(track, trackIndex) {
  const path = `tracks[${trackIndex}]`;
  if (!track || typeof track !== 'object' || Array.isArray(track)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_TRACK_INVALID', `${path} must be an object`, 400, { path });
  }
  assertKnownFields(track, TRACK_FIELDS, 'WAVEFORM_PROJECT_TRACK_FIELD_UNSUPPORTED', path);
  const kind = String(track.kind || '').trim();
  if (!['electrical', 'actuator'].includes(kind)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_TRACK_KIND_INVALID', `${path}.kind must be electrical or actuator`, 400, { path });
  }
  const normalized = {
    id: normalizeId(track.id, `track-${trackIndex + 1}`, `${path}.id`),
    name: cleanText(track.name, `Track ${trackIndex + 1}`, 80),
    kind,
    role: normalizeId(track.role, '', `${path}.role`),
    required: track.required !== false,
  };
  if (kind === 'electrical') {
    normalized.channel = normalizeChannel(track.channel, `${path}.channel`);
    if (!Array.isArray(track.clips) || track.clips.length === 0 || track.clips.length > MAX_CLIPS_PER_TRACK) {
      throw new XiaoNianError('WAVEFORM_PROJECT_CLIPS_INVALID', `${path}.clips must contain 1 to ${MAX_CLIPS_PER_TRACK} clips`, 400, { path });
    }
    normalized.clips = track.clips.map((clip, clipIndex) => normalizeClip(clip, trackIndex, clipIndex));
    const clipIds = new Set();
    for (const clip of normalized.clips) {
      if (clipIds.has(clip.id)) throw new XiaoNianError('WAVEFORM_PROJECT_DUPLICATE_ID', `${path} contains duplicate clip id ${clip.id}`, 400);
      clipIds.add(clip.id);
    }
  } else {
    const actuator = String(track.actuator || '').trim();
    if (!ACTUATOR_TYPES.includes(actuator)) {
      throw new XiaoNianError('WAVEFORM_PROJECT_ACTUATOR_INVALID', `${path}.actuator is unsupported`, 400, { actuator });
    }
    normalized.actuator = actuator;
    if (actuator.startsWith('vibration.')) normalized.channel = normalizeChannel(track.channel, `${path}.channel`);
    if (!Array.isArray(track.events) || track.events.length === 0 || track.events.length > MAX_EVENTS_PER_TRACK) {
      throw new XiaoNianError('WAVEFORM_PROJECT_EVENTS_INVALID', `${path}.events must contain 1 to ${MAX_EVENTS_PER_TRACK} events`, 400, { path });
    }
    let previousAtMs = null;
    normalized.events = track.events.map((event, eventIndex) => {
      const result = normalizeActuatorEvent(event, actuator, trackIndex, eventIndex);
      if (previousAtMs !== null && result.atMs <= previousAtMs) {
        throw new XiaoNianError('WAVEFORM_PROJECT_TIME_NOT_MONOTONIC', `${path}.events must have strictly increasing atMs`, 400, { path });
      }
      previousAtMs = result.atMs;
      return result;
    });
  }
  return normalized;
}

function endOfTrack(track) {
  if (track.kind === 'electrical') {
    return Math.max(...track.clips.map((clip) => clip.startMs + (clip.durationMs * clip.loopCount)));
  }
  return Math.max(...track.events.map((event) => event.atMs + (event.durationMs || 1)));
}

function normalizeWaveformProject(input = {}) {
  assertProjectInputSafe(input);
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_INVALID', 'Waveform project must be an object', 400);
  }
  assertKnownFields(input, PROJECT_FIELDS, 'WAVEFORM_PROJECT_FIELD_UNSUPPORTED', 'project');
  if (input.version !== undefined && input.version !== WAVEFORM_PROJECT_VERSION) {
    throw new XiaoNianError('WAVEFORM_PROJECT_VERSION_UNSUPPORTED', 'Waveform project version is unsupported', 400, { version: input.version });
  }
  if (!Array.isArray(input.tracks) || input.tracks.length === 0 || input.tracks.length > MAX_TRACKS) {
    throw new XiaoNianError('WAVEFORM_PROJECT_TRACKS_INVALID', `Project must contain 1 to ${MAX_TRACKS} tracks`, 400);
  }
  const tracks = input.tracks.map(normalizeTrack);
  const ids = new Set();
  for (const track of tracks) {
    if (ids.has(track.id)) throw new XiaoNianError('WAVEFORM_PROJECT_DUPLICATE_ID', `Project contains duplicate track id ${track.id}`, 400);
    ids.add(track.id);
  }
  const totalPoints = tracks.reduce((count, track) => count + (track.kind === 'electrical'
    ? track.clips.reduce((sum, clip) => sum + (clip.frames.length * clip.loopCount), 0)
    : track.events.length), 0);
  if (totalPoints > MAX_TOTAL_POINTS) {
    throw new XiaoNianError('WAVEFORM_PROJECT_TOO_LARGE', 'Waveform project contains too many expanded points', 413, { totalPoints, max: MAX_TOTAL_POINTS });
  }
  const inferredDurationMs = Math.max(...tracks.map(endOfTrack));
  const durationMs = input.durationMs === undefined
    ? Math.max(50, inferredDurationMs)
    : integer(input.durationMs, 'durationMs', { min: 50, max: MAX_PROJECT_DURATION_MS });
  if (inferredDurationMs > durationMs) {
    throw new XiaoNianError('WAVEFORM_PROJECT_TRACK_OUTSIDE_DURATION', 'A track extends beyond the project duration', 400, { inferredDurationMs, durationMs });
  }
  const canonical = {
    version: WAVEFORM_PROJECT_VERSION,
    name: cleanText(input.name, 'Untitled waveform scene', 100),
    timing: normalizeTiming(input.timing || {}),
    durationMs,
    tracks,
    policies: normalizePolicies(input.policies || {}),
  };
  for (const track of canonical.tracks) {
    if (track.kind !== 'electrical') continue;
    for (const clip of track.clips) {
      clip.endMs = clip.startMs + (clip.durationMs * clip.loopCount);
      clip.loopDurationMs = clip.durationMs * clip.loopCount;
    }
  }
  const generatedId = `scene-${crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex').slice(0, 16)}`;
  return {
    ...canonical,
    id: normalizeId(input.id, generatedId, 'id'),
    pointCount: totalPoints,
    roles: [...new Set(tracks.map((track) => track.role))].sort(),
    exportSafe: true,
    dispatch: 'project-only-no-device-write',
  };
}

module.exports = {
  ACTUATOR_TYPES,
  MAX_PROJECT_DURATION_MS,
  MAX_TOTAL_POINTS,
  WAVEFORM_PROJECT_VERSION,
  assertProjectInputSafe,
  normalizeWaveformProject,
};
