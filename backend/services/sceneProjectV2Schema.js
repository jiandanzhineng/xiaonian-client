'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');

const SCENE_PROJECT_V2_VERSION = 'xiaonian.scene-project.v2';
const MAX_SCENE_DURATION_MS = 3_600_000;
const MAX_DEVICE_SLOTS = 64;
const MAX_TRACKS = 160;
const MAX_CLIPS_PER_TRACK = 128;
const MAX_POINTS_PER_CLIP = 2048;
const MAX_TOTAL_POINTS = 16_384;
const MAX_OBJECT_KEYS = 160;
const MAX_SCAN_STRING_BYTES = 64 * 1024;

const PROJECT_FIELDS = new Set([
  'version', 'id', 'name', 'totalDurationMs', 'timing', 'countdown',
  'deviceSlots', 'tracks', 'policies',
]);
const TIMING_FIELDS = new Set(['tempoBpm', 'beatsPerBar', 'beatUnit']);
const COUNTDOWN_FIELDS = new Set(['enabled', 'label', 'totalMs']);
const POLICY_FIELDS = new Set(['disconnect', 'sampling']);
const SAMPLING_FIELDS = new Set(['mode', 'activeLatency', 'idlePower']);
const SLOT_FIELDS = new Set([
  'id', 'label', 'profileId', 'role', 'instanceIndex', 'optional',
]);
const TRACK_FIELDS = new Set([
  'id', 'name', 'kind', 'slotId', 'endpointId', 'channel', 'clips',
  'required',
]);
const CLIP_FIELDS = new Set([
  'id', 'label', 'startMs', 'durationMs', 'loopCount', 'points', 'events',
]);
const POINT_FIELDS = new Set([
  'atMs', 'valuePercent', 'frequencyHz', 'pulseWidthUs',
]);
const EVENT_FIELDS = new Set([
  'atMs', 'durationMs', 'valuePercent', 'state', 'modeIndex',
  'flowPercent', 'airPercent', 'temperatureC',
]);

const DISCONNECT_POLICIES = Object.freeze(['stop-scene', 'pause-scene-stop-target', 'stop-target-continue-safe']);
const SECRET_KEY_RE = /(?:api[_-]?key|token|secret|password|authorization|bearer|access[_-]?key|license(?:key)?|encryption[_-]?key|bluetoothAddress|bleAddress|mac|uuid|deviceId|targetId|clientId|socketId|pairingCode)/i;
const SECRET_VALUE_RE = /(gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[0-9A-Za-z-]{10,}|-----BEGIN (?:RSA |OPENSSH |EC |DSA |)PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/;
const REMOTE_ENDPOINT_RE = /(?:https?|wss?):\/\/|localhost\.run|ngrok|cloudflared|remote\s*tunnel/i;
const EXECUTABLE_TEXT_RE = /\b(?:function|eval|require|import|process|child_process|exec|spawn|setTimeout|invokeCapability)\s*(?:\(|\.|=>|['"])/i;

function endpoint(id, direction, trackKinds, fields = {}) {
  return Object.freeze({
    id,
    direction,
    trackKinds: Object.freeze(trackKinds),
    channels: Object.freeze(fields.channels || []),
    beginnerControls: Object.freeze(fields.beginnerControls || []),
    engineering: Object.freeze(fields.engineering || []),
    range: Object.freeze(fields.range || {}),
    unit: fields.unit || null,
    evidence: fields.evidence || 'profile',
  });
}

const DEVICE_PROFILE_CATALOG = Object.freeze({
  'dglab.coyote.v2': Object.freeze({
    id: 'dglab.coyote.v2',
    brand: 'DG-Lab',
    family: 'electrical-host',
    generation: 'V2',
    evidence: 'official-public-protocol',
    acceptance: 'protocol-fact',
    outputs: Object.freeze({
      'electrical.pulse': endpoint('electrical.pulse', 'output', ['electrical'], {
        channels: ['A', 'B'],
        beginnerControls: ['target', 'strength', 'rhythm', 'clip-duration', 'loop', 'total-countdown'],
        engineering: ['strengthRaw0To2047', 'x', 'y', 'z', 'periodMs'],
      }),
    }),
    sensors: Object.freeze({}),
  }),
  'dglab.coyote.v3': Object.freeze({
    id: 'dglab.coyote.v3',
    brand: 'DG-Lab',
    family: 'electrical-host',
    generation: 'V3',
    evidence: 'official-public-protocol',
    acceptance: 'protocol-fact',
    outputs: Object.freeze({
      'electrical.pulse': endpoint('electrical.pulse', 'output', ['electrical'], {
        channels: ['A', 'B'],
        beginnerControls: ['target', 'strength', 'rhythm', 'clip-duration', 'loop', 'total-countdown'],
        engineering: ['frequencyInput10To240', 'waveformStrength0To100', 'packetWindow100ms', 'readbackSequence'],
      }),
    }),
    sensors: Object.freeze({}),
  }),
  'dglab.coyote.v4': Object.freeze({
    id: 'dglab.coyote.v4',
    brand: 'DG-Lab',
    family: 'electrical-host',
    generation: 'V4',
    evidence: 'current-xiaonian-compiler-profile',
    acceptance: 'output-free-contract-fact',
    outputs: Object.freeze({
      'electrical.pulse': endpoint('electrical.pulse', 'output', ['electrical'], {
        channels: ['A', 'B'],
        beginnerControls: ['target', 'strength', 'rhythm', 'clip-duration', 'loop', 'total-countdown'],
        engineering: ['frequencyInput10To240', 'waveformStrength0To100', 'packetWindow100ms', 'readbackSequence'],
      }),
    }),
    sensors: Object.freeze({}),
  }),
  'ycy.ems.v1': Object.freeze({
    id: 'ycy.ems.v1',
    brand: 'YCY/Yokonex',
    family: 'electrical-host',
    generation: 'EMS V1',
    evidence: 'official-public-protocol',
    acceptance: 'protocol-fact',
    outputs: Object.freeze({
      'electrical.pulse': endpoint('electrical.pulse', 'output', ['electrical'], {
        channels: ['A', 'B'],
        beginnerControls: ['target', 'strength', 'rhythm', 'clip-duration', 'loop', 'total-countdown'],
        engineering: ['frequencyHz1To100', 'pulseWidthUs0To100', 'strengthRaw1To276'],
      }),
    }),
    sensors: Object.freeze({}),
  }),
  'ycy.ems.v2': Object.freeze({
    id: 'ycy.ems.v2',
    brand: 'YCY/Yokonex',
    family: 'electrical-host',
    generation: 'EMS V2',
    evidence: 'official-public-protocol',
    acceptance: 'protocol-fact',
    outputs: Object.freeze({
      'electrical.pulse': endpoint('electrical.pulse', 'output', ['electrical'], {
        channels: ['A', 'B'],
        beginnerControls: ['target', 'strength', 'rhythm', 'clip-duration', 'loop', 'total-countdown'],
        engineering: ['frequencyHz1To100', 'pulseWidthUs0To100', 'strengthRaw1To276', 'realtimeCadence100ms'],
      }),
      'feedback.motor': endpoint('feedback.motor', 'output', ['actuator'], {
        channels: ['M'],
        beginnerControls: ['target', 'feedback', 'clip-duration', 'loop'],
        engineering: ['status0Off1On17To19PresetVibration', 'avoidWhenMotionSensorActive'],
      }),
    }),
    sensors: Object.freeze({
      'step.count': endpoint('step.count', 'sensor', ['sensor'], {
        beginnerControls: ['status-near-action'],
        engineering: ['queryType0x05', 'resetPauseResumeControl'],
      }),
      'motion.imu': endpoint('motion.imu', 'sensor', ['sensor'], {
        beginnerControls: ['status-near-action'],
        engineering: ['queryType0x06', 'sixAxisRawValues', 'appCalculatesAngle'],
      }),
    }),
  }),
  'ycy.cup.v1': Object.freeze({
    id: 'ycy.cup.v1',
    brand: 'YCY/Yokonex',
    family: 'cup',
    generation: 'official toy/cup protocol',
    evidence: 'official-public-protocol',
    acceptance: 'protocol-fact',
    outputs: Object.freeze({
      'cup.motor.speed': endpoint('cup.motor.speed', 'output', ['actuator'], {
        channels: ['A', 'B', 'C'],
        beginnerControls: ['target', 'speed', 'clip-duration', 'loop', 'total-countdown'],
        engineering: ['productReportedMotorCount', 'speedLevel0To20'],
      }),
      'cup.motor.mode': endpoint('cup.motor.mode', 'output', ['actuator'], {
        channels: ['A', 'B', 'C'],
        beginnerControls: ['target', 'pattern', 'clip-duration', 'loop'],
        engineering: ['productReportedModeCount', 'fixedModeMask'],
      }),
    }),
    sensors: Object.freeze({}),
  }),
  'ycy.cup.v2.candidate': Object.freeze({
    id: 'ycy.cup.v2.candidate',
    brand: 'YCY/Yokonex',
    family: 'cup',
    generation: 'candidate V2',
    evidence: 'third-party-or-first-party-candidate-pending-official',
    acceptance: 'blocked-pending-official-or-hardware',
    outputs: Object.freeze({
      'cup.rotation': endpoint('cup.rotation', 'output', ['actuator'], {
        channels: ['A'],
        beginnerControls: ['target', 'rotation', 'clip-duration', 'loop'],
      }),
      'cup.suction': endpoint('cup.suction', 'output', ['actuator'], {
        channels: ['B'],
        beginnerControls: ['target', 'suction', 'clip-duration', 'loop'],
      }),
      'cup.vibration': endpoint('cup.vibration', 'output', ['actuator'], {
        channels: ['C'],
        beginnerControls: ['target', 'vibration', 'clip-duration', 'loop'],
      }),
    }),
    sensors: Object.freeze({}),
  }),
  'ycy.cup.v3.candidate': Object.freeze({
    id: 'ycy.cup.v3.candidate',
    brand: 'YCY/Yokonex',
    family: 'cup',
    generation: 'candidate V3',
    evidence: 'candidate-pending-official-or-first-party-confirmation',
    acceptance: 'blocked-pending-official-or-hardware',
    outputs: Object.freeze({
      'cup.rotation': endpoint('cup.rotation', 'output', ['actuator'], { channels: ['A'] }),
      'cup.suction': endpoint('cup.suction', 'output', ['actuator'], { channels: ['B'] }),
      'cup.vibration': endpoint('cup.vibration', 'output', ['actuator'], { channels: ['C'] }),
    }),
    sensors: Object.freeze({}),
  }),
  'ycy.enema.v1': Object.freeze({
    id: 'ycy.enema.v1',
    brand: 'YCY/Yokonex',
    family: 'enema',
    generation: 'Enema V1',
    evidence: 'official-public-protocol',
    acceptance: 'protocol-fact-no-credential-material',
    outputs: Object.freeze({
      'pump.peristaltic': endpoint('pump.peristaltic', 'output', ['actuator'], {
        beginnerControls: ['target', 'direction', 'clip-duration', 'loop', 'total-countdown'],
        engineering: ['wholeSecondsTransportDuration'],
      }),
      'pump.extraction': endpoint('pump.extraction', 'output', ['actuator'], {
        beginnerControls: ['target', 'direction', 'clip-duration', 'loop', 'total-countdown'],
        engineering: ['wholeSecondsTransportDuration'],
      }),
    }),
    sensors: Object.freeze({
      'pressure.dual': endpoint('pressure.dual', 'sensor', ['sensor'], {
        beginnerControls: ['status-near-action'],
        engineering: ['approxReport200ms'],
      }),
    }),
  }),
  'ycy.enema.v2.candidate': Object.freeze({
    id: 'ycy.enema.v2.candidate',
    brand: 'YCY/Yokonex',
    family: 'enema',
    generation: 'candidate later/GCQ-like enema',
    evidence: 'third-party-mirror-pending-official-or-hardware',
    acceptance: 'blocked-pending-official-or-hardware',
    outputs: Object.freeze({
      'pump.peristaltic': endpoint('pump.peristaltic', 'output', ['actuator']),
      'pump.extraction': endpoint('pump.extraction', 'output', ['actuator']),
      'pump.air': endpoint('pump.air', 'output', ['actuator'], {
        beginnerControls: ['target', 'air-speed', 'clip-duration', 'loop'],
      }),
      'pump.water': endpoint('pump.water', 'output', ['actuator'], {
        beginnerControls: ['target', 'flow', 'clip-duration', 'loop'],
      }),
    }),
    sensors: Object.freeze({
      'pressure.dual': endpoint('pressure.dual', 'sensor', ['sensor']),
      'water.temperature': endpoint('water.temperature', 'sensor', ['sensor'], {
        beginnerControls: ['status-near-action'],
      }),
    }),
  }),
  'cunzhi01.v1': Object.freeze({
    id: 'cunzhi01.v1',
    brand: 'CUNZHI01',
    family: 'hybrid-edging',
    generation: 'first-party',
    evidence: 'first-party-user-authorized-hardware-repo',
    acceptance: 'first-party-protocol-fact',
    outputs: Object.freeze({
      'electrical.envelope': endpoint('electrical.envelope', 'output', ['electrical'], {
        channels: ['E'],
        beginnerControls: ['target', 'strength-envelope', 'clip-duration', 'loop', 'total-countdown'],
        engineering: ['voltage0To100', 'safe36vDefault', 'carrierFrequencyUnproven'],
      }),
      'vibration.power': endpoint('vibration.power', 'output', ['actuator'], {
        channels: ['M'],
        beginnerControls: ['target', 'vibration', 'clip-duration', 'loop'],
        engineering: ['power0To255'],
      }),
    }),
    sensors: Object.freeze({
      'pressure.kegel': endpoint('pressure.kegel', 'sensor', ['sensor'], {
        channels: ['pressure'],
        beginnerControls: ['status-near-action', 'capture-current-threshold'],
        engineering: ['adcResistance0To99999', 'kegelOrEdgingThresholdSource', 'reportDelayAutoActiveLowLatencyIdleBackoff'],
      }),
      'tiptoe.pressure': endpoint('tiptoe.pressure', 'sensor', ['sensor'], {
        channels: ['pressure1'],
        beginnerControls: ['status-near-action', 'capture-current-threshold'],
        engineering: ['heelPressure0To99999', 'tiptoeThresholdSource', 'reportDelayAutoActiveLowLatencyIdleBackoff'],
      }),
      'firmware.game-mode': endpoint('firmware.game-mode', 'sensor', ['sensor'], {
        channels: ['game_mode'],
        beginnerControls: ['status-near-action'],
        engineering: ['0Stop1Edging2TiptoeKegel', 'writeParamsBeforeMode', 'firmware100msTask'],
      }),
    }),
  }),
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function stableId(prefix, value) {
  return `${prefix}-${crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16)}`;
}

function cleanText(value, fallback, max) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (text || fallback).slice(0, max);
}

function finite(value, field, { min = -Infinity, max = Infinity, fallback } = {}) {
  const raw = typeof value === 'string' ? value.trim() : value;
  if ((raw === '' || raw === null || raw === undefined) && fallback !== undefined) return fallback;
  const number = Number(raw);
  if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean' || !Number.isFinite(number)) {
    throw new XiaoNianError('SCENE_V2_INVALID_NUMBER', `${field} must be a finite number`, 400, { field });
  }
  if (number < min || number > max) {
    throw new XiaoNianError('SCENE_V2_NUMBER_OUT_OF_RANGE', `${field} is outside its supported range`, 400, {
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
    throw new XiaoNianError('SCENE_V2_INTEGER_REQUIRED', `${field} must be an integer`, 400, { field });
  }
  return number;
}

function normalizeId(value, fallback, field) {
  const id = cleanText(value, fallback, 80);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(id)) {
    throw new XiaoNianError('SCENE_V2_INVALID_ID', `${field} must use stable ASCII identifier characters`, 400, { field });
  }
  return id;
}

function assertKnownFields(input, allowed, code, path) {
  const unknown = Object.keys(input || {}).filter((key) => !allowed.has(key));
  if (unknown.length) throw new XiaoNianError(code, `${path} contains unsupported fields`, 400, { path, fields: unknown });
}

function assertSceneInputSafe(value, path = 'scene', depth = 0) {
  if (depth > 12) throw new XiaoNianError('SCENE_V2_TOO_DEEP', 'Scene project is nested too deeply', 400, { path });
  if (typeof value === 'string') {
    if (Buffer.byteLength(value, 'utf8') > MAX_SCAN_STRING_BYTES) {
      throw new XiaoNianError('SCENE_V2_TOO_LARGE', 'Scene project string is too large', 413, { path });
    }
    if (SECRET_VALUE_RE.test(value)) throw new XiaoNianError('SCENE_V2_SECRET_REJECTED', 'Scene project rejected a secret-shaped value', 400, { path });
    if (REMOTE_ENDPOINT_RE.test(value)) throw new XiaoNianError('SCENE_V2_ENDPOINT_REJECTED', 'Scene project rejected a remote endpoint', 400, { path });
    if (EXECUTABLE_TEXT_RE.test(value)) throw new XiaoNianError('SCENE_V2_EXECUTABLE_REJECTED', 'Scene project rejected executable text', 400, { path });
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    if (value.length > MAX_TOTAL_POINTS) throw new XiaoNianError('SCENE_V2_TOO_LARGE', 'Scene project array is too large', 413, { path });
    value.forEach((item, index) => assertSceneInputSafe(item, `${path}[${index}]`, depth + 1));
    return;
  }
  const entries = Object.entries(value);
  if (entries.length > MAX_OBJECT_KEYS) throw new XiaoNianError('SCENE_V2_TOO_LARGE', 'Scene project object has too many fields', 413, { path });
  for (const [key, item] of entries) {
    if (SECRET_KEY_RE.test(key)) throw new XiaoNianError('SCENE_V2_SECRET_FIELD_REJECTED', 'Scene project rejected a credential or physical identifier field', 400, { path: `${path}.${key}` });
    assertSceneInputSafe(item, `${path}.${key}`, depth + 1);
  }
}

function normalizeTiming(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('SCENE_V2_TIMING_INVALID', 'timing must be an object', 400);
  }
  assertKnownFields(input, TIMING_FIELDS, 'SCENE_V2_TIMING_FIELD_UNSUPPORTED', 'timing');
  const tempoBpm = finite(input.tempoBpm, 'timing.tempoBpm', { min: 20, max: 400, fallback: 120 });
  const beatsPerBar = integer(input.beatsPerBar, 'timing.beatsPerBar', { min: 1, max: 16, fallback: 4 });
  const beatUnit = [2, 4, 8, 16].includes(Number(input.beatUnit ?? 4))
    ? Number(input.beatUnit ?? 4)
    : (() => { throw new XiaoNianError('SCENE_V2_BEAT_UNIT_INVALID', 'timing.beatUnit must be 2, 4, 8 or 16', 400); })();
  const beatDurationMs = (60_000 / tempoBpm) * (4 / beatUnit);
  return {
    tempoBpm,
    beatsPerBar,
    beatUnit,
    beatDurationMs: Number(beatDurationMs.toFixed(6)),
    barDurationMs: Number((beatDurationMs * beatsPerBar).toFixed(6)),
  };
}

function normalizeCountdown(input = {}, totalDurationMs) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('SCENE_V2_COUNTDOWN_INVALID', 'countdown must be an object', 400);
  }
  assertKnownFields(input, COUNTDOWN_FIELDS, 'SCENE_V2_COUNTDOWN_FIELD_UNSUPPORTED', 'countdown');
  const enabled = input.enabled !== false;
  const totalMs = integer(input.totalMs, 'countdown.totalMs', {
    min: 50,
    max: MAX_SCENE_DURATION_MS,
    fallback: totalDurationMs,
  });
  if (totalMs < totalDurationMs) {
    throw new XiaoNianError('SCENE_V2_COUNTDOWN_TOO_SHORT', 'countdown.totalMs cannot be shorter than the scene duration', 400, {
      totalMs,
      totalDurationMs,
    });
  }
  return {
    enabled,
    label: cleanText(input.label, '总倒计时', 40),
    totalMs,
  };
}

function normalizePolicies(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('SCENE_V2_POLICIES_INVALID', 'policies must be an object', 400);
  }
  assertKnownFields(input, POLICY_FIELDS, 'SCENE_V2_POLICY_FIELD_UNSUPPORTED', 'policies');
  const disconnect = String(input.disconnect || 'stop-scene');
  if (!DISCONNECT_POLICIES.includes(disconnect)) {
    throw new XiaoNianError('SCENE_V2_DISCONNECT_POLICY_INVALID', 'Unsupported disconnect policy', 400, { disconnect });
  }
  const samplingInput = input.sampling || {};
  if (!samplingInput || typeof samplingInput !== 'object' || Array.isArray(samplingInput)) {
    throw new XiaoNianError('SCENE_V2_SAMPLING_INVALID', 'policies.sampling must be an object', 400);
  }
  assertKnownFields(samplingInput, SAMPLING_FIELDS, 'SCENE_V2_SAMPLING_FIELD_UNSUPPORTED', 'policies.sampling');
  return {
    clock: 'monotonic',
    ownership: 'single-scene-lease',
    disconnect,
    sampling: {
      mode: 'automatic-active-lowest-safe-idle-backoff',
      activeLatency: cleanText(samplingInput.activeLatency, 'lowest-safe-latency', 64),
      idlePower: cleanText(samplingInput.idlePower, 'power-saving-backoff', 64),
      userFacingToggle: false,
    },
    lateActionPolicy: 'fence-and-stop-scene',
    finalZeroRequired: true,
  };
}

function profileEndpoint(profile, endpointId) {
  return profile.outputs[endpointId] || profile.sensors[endpointId] || null;
}

function normalizeSlot(slot, index) {
  const path = `deviceSlots[${index}]`;
  if (!slot || typeof slot !== 'object' || Array.isArray(slot)) {
    throw new XiaoNianError('SCENE_V2_SLOT_INVALID', `${path} must be an object`, 400, { path });
  }
  assertKnownFields(slot, SLOT_FIELDS, 'SCENE_V2_SLOT_FIELD_UNSUPPORTED', path);
  const profileId = String(slot.profileId || '').trim();
  const profile = DEVICE_PROFILE_CATALOG[profileId];
  if (!profile) throw new XiaoNianError('SCENE_V2_PROFILE_UNSUPPORTED', `${path}.profileId is unsupported`, 400, { path, profileId });
  const id = normalizeId(slot.id, `slot-${index + 1}`, `${path}.id`);
  const instanceIndex = integer(slot.instanceIndex, `${path}.instanceIndex`, { min: 1, max: 999, fallback: index + 1 });
  const role = normalizeId(slot.role, profile.family, `${path}.role`);
  return {
    id,
    label: cleanText(slot.label, `${profile.brand} ${profile.generation} ${instanceIndex}`, 80),
    localInstanceId: stableId('local-instance', { id, profileId, instanceIndex }),
    profileId,
    role,
    instanceIndex,
    optional: slot.optional === true,
    profile: clone(profile),
  };
}

function normalizeChannel(value, endpoint, field) {
  if (endpoint.channels.length === 0) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      throw new XiaoNianError('SCENE_V2_CHANNEL_NOT_SUPPORTED', `${field} is not supported by this endpoint`, 400, { field });
    }
    return null;
  }
  const channel = String(value || '').trim();
  if (!endpoint.channels.includes(channel)) {
    throw new XiaoNianError('SCENE_V2_CHANNEL_UNSUPPORTED', `${field} is not supported by this endpoint`, 400, {
      field,
      channel: value,
      supported: endpoint.channels,
    });
  }
  return channel;
}

function normalizePoint(point, path, previousAtMs) {
  if (!point || typeof point !== 'object' || Array.isArray(point)) {
    throw new XiaoNianError('SCENE_V2_POINT_INVALID', `${path} must be an object`, 400, { path });
  }
  assertKnownFields(point, POINT_FIELDS, 'SCENE_V2_POINT_FIELD_UNSUPPORTED', path);
  const atMs = integer(point.atMs, `${path}.atMs`, { min: 0, max: MAX_SCENE_DURATION_MS });
  if (previousAtMs !== null && atMs <= previousAtMs) {
    throw new XiaoNianError('SCENE_V2_TIME_NOT_MONOTONIC', `${path}.atMs must be greater than the previous point`, 400, { path });
  }
  return {
    atMs,
    valuePercent: finite(point.valuePercent, `${path}.valuePercent`, { min: 0, max: 100 }),
    frequencyHz: point.frequencyHz === undefined ? null : finite(point.frequencyHz, `${path}.frequencyHz`, { min: 1, max: 1000 }),
    pulseWidthUs: point.pulseWidthUs === undefined ? null : finite(point.pulseWidthUs, `${path}.pulseWidthUs`, { min: 0, max: 10_000 }),
  };
}

function normalizeEvent(event, path, previousAtMs) {
  if (!event || typeof event !== 'object' || Array.isArray(event)) {
    throw new XiaoNianError('SCENE_V2_EVENT_INVALID', `${path} must be an object`, 400, { path });
  }
  assertKnownFields(event, EVENT_FIELDS, 'SCENE_V2_EVENT_FIELD_UNSUPPORTED', path);
  const atMs = integer(event.atMs, `${path}.atMs`, { min: 0, max: MAX_SCENE_DURATION_MS });
  if (previousAtMs !== null && atMs <= previousAtMs) {
    throw new XiaoNianError('SCENE_V2_TIME_NOT_MONOTONIC', `${path}.atMs must be greater than the previous event`, 400, { path });
  }
  const normalized = {
    atMs,
    durationMs: event.durationMs === undefined ? null : integer(event.durationMs, `${path}.durationMs`, { min: 1, max: MAX_SCENE_DURATION_MS }),
  };
  if (event.valuePercent !== undefined) normalized.valuePercent = finite(event.valuePercent, `${path}.valuePercent`, { min: 0, max: 100 });
  if (event.state !== undefined) normalized.state = cleanText(event.state, 'stop', 40);
  if (event.modeIndex !== undefined) normalized.modeIndex = integer(event.modeIndex, `${path}.modeIndex`, { min: 0, max: 255 });
  if (event.flowPercent !== undefined) normalized.flowPercent = finite(event.flowPercent, `${path}.flowPercent`, { min: 0, max: 100 });
  if (event.airPercent !== undefined) normalized.airPercent = finite(event.airPercent, `${path}.airPercent`, { min: 0, max: 100 });
  if (event.temperatureC !== undefined) normalized.temperatureC = finite(event.temperatureC, `${path}.temperatureC`, { min: 0, max: 60 });
  return normalized;
}

function normalizeClip(clip, track, endpoint, trackIndex, clipIndex) {
  const path = `tracks[${trackIndex}].clips[${clipIndex}]`;
  if (!clip || typeof clip !== 'object' || Array.isArray(clip)) {
    throw new XiaoNianError('SCENE_V2_CLIP_INVALID', `${path} must be an object`, 400, { path });
  }
  assertKnownFields(clip, CLIP_FIELDS, 'SCENE_V2_CLIP_FIELD_UNSUPPORTED', path);
  const durationMs = integer(clip.durationMs, `${path}.durationMs`, { min: 1, max: MAX_SCENE_DURATION_MS });
  const normalized = {
    id: normalizeId(clip.id, `clip-${clipIndex + 1}`, `${path}.id`),
    label: cleanText(clip.label, `片段 ${clipIndex + 1}`, 60),
    startMs: integer(clip.startMs, `${path}.startMs`, { min: 0, max: MAX_SCENE_DURATION_MS, fallback: 0 }),
    durationMs,
    loopCount: integer(clip.loopCount, `${path}.loopCount`, { min: 1, max: 512, fallback: 1 }),
  };
  if (track.kind === 'electrical') {
    if (!Array.isArray(clip.points) || clip.points.length === 0 || clip.points.length > MAX_POINTS_PER_CLIP) {
      throw new XiaoNianError('SCENE_V2_POINTS_INVALID', `${path}.points must contain 1 to ${MAX_POINTS_PER_CLIP} points`, 400, { path });
    }
    let previousAtMs = null;
    normalized.points = clip.points.map((point, pointIndex) => {
      const item = normalizePoint(point, `${path}.points[${pointIndex}]`, previousAtMs);
      previousAtMs = item.atMs;
      return item;
    });
    if (normalized.points[0].atMs !== 0) throw new XiaoNianError('SCENE_V2_CLIP_ORIGIN_REQUIRED', `${path} must begin at 0 ms`, 400, { path });
    if (normalized.points.at(-1).atMs >= durationMs) throw new XiaoNianError('SCENE_V2_POINT_OUTSIDE_CLIP', `${path} contains a point at or beyond its duration`, 400, { path });
  } else if (track.kind === 'actuator') {
    if (!Array.isArray(clip.events) || clip.events.length === 0 || clip.events.length > MAX_POINTS_PER_CLIP) {
      throw new XiaoNianError('SCENE_V2_EVENTS_INVALID', `${path}.events must contain 1 to ${MAX_POINTS_PER_CLIP} events`, 400, { path });
    }
    let previousAtMs = null;
    normalized.events = clip.events.map((event, eventIndex) => {
      const item = normalizeEvent(event, `${path}.events[${eventIndex}]`, previousAtMs);
      previousAtMs = item.atMs;
      return item;
    });
    if (normalized.events[0].atMs !== 0) throw new XiaoNianError('SCENE_V2_CLIP_ORIGIN_REQUIRED', `${path} must begin at 0 ms`, 400, { path });
    if (normalized.events.at(-1).atMs >= durationMs) throw new XiaoNianError('SCENE_V2_EVENT_OUTSIDE_CLIP', `${path} contains an event at or beyond its duration`, 400, { path });
  } else {
    throw new XiaoNianError('SCENE_V2_SENSOR_TRACK_UNSCHEDULED', 'Sensor tracks are observed by capability policy, not scheduled clips', 400, {
      trackId: track.id,
      endpointId: endpoint.id,
    });
  }
  normalized.loopDurationMs = normalized.durationMs * normalized.loopCount;
  normalized.endMs = normalized.startMs + normalized.loopDurationMs;
  return normalized;
}

function normalizeTrack(track, trackIndex, slotsById) {
  const path = `tracks[${trackIndex}]`;
  if (!track || typeof track !== 'object' || Array.isArray(track)) {
    throw new XiaoNianError('SCENE_V2_TRACK_INVALID', `${path} must be an object`, 400, { path });
  }
  assertKnownFields(track, TRACK_FIELDS, 'SCENE_V2_TRACK_FIELD_UNSUPPORTED', path);
  const kind = String(track.kind || '').trim();
  if (!['electrical', 'actuator', 'sensor'].includes(kind)) {
    throw new XiaoNianError('SCENE_V2_TRACK_KIND_INVALID', `${path}.kind is unsupported`, 400, { kind });
  }
  const slotId = normalizeId(track.slotId, '', `${path}.slotId`);
  const slot = slotsById.get(slotId);
  if (!slot) throw new XiaoNianError('SCENE_V2_SLOT_MISSING', `${path}.slotId does not match a device slot`, 400, { slotId });
  const endpointId = normalizeId(track.endpointId, '', `${path}.endpointId`);
  const endpointInfo = profileEndpoint(DEVICE_PROFILE_CATALOG[slot.profileId], endpointId);
  if (!endpointInfo) {
    throw new XiaoNianError('SCENE_V2_ENDPOINT_UNSUPPORTED', `${path}.endpointId is not available on the selected device generation`, 400, {
      slotId,
      profileId: slot.profileId,
      endpointId,
    });
  }
  if (!endpointInfo.trackKinds.includes(kind)) {
    throw new XiaoNianError('SCENE_V2_TRACK_ENDPOINT_MISMATCH', `${path}.kind does not match endpoint capabilities`, 400, {
      kind,
      endpointId,
      acceptedKinds: endpointInfo.trackKinds,
    });
  }
  const normalized = {
    id: normalizeId(track.id, `track-${trackIndex + 1}`, `${path}.id`),
    name: cleanText(track.name, `轨道 ${trackIndex + 1}`, 80),
    kind,
    slotId,
    localInstanceId: slot.localInstanceId,
    profileId: slot.profileId,
    endpointId,
    channel: normalizeChannel(track.channel, endpointInfo, `${path}.channel`),
    required: track.required !== false,
    endpoint: clone(endpointInfo),
  };
  if (!Array.isArray(track.clips) || track.clips.length === 0 || track.clips.length > MAX_CLIPS_PER_TRACK) {
    throw new XiaoNianError('SCENE_V2_CLIPS_INVALID', `${path}.clips must contain 1 to ${MAX_CLIPS_PER_TRACK} clips`, 400, { path });
  }
  normalized.clips = track.clips.map((clip, clipIndex) => normalizeClip(clip, normalized, endpointInfo, trackIndex, clipIndex));
  normalized.targetKey = [
    normalized.localInstanceId,
    normalized.endpointId,
    normalized.channel || 'unit',
  ].join(':');
  return normalized;
}

function clipEnd(track) {
  return Math.max(...track.clips.map((clip) => clip.endMs));
}

function diagnosticsForSlots(slots) {
  return slots
    .filter((slot) => String(slot.profile.acceptance || '').startsWith('blocked'))
    .map((slot) => ({
      code: 'SCENE_V2_PROFILE_EVIDENCE_BLOCKED',
      severity: 'warning',
      slotId: slot.id,
      profileId: slot.profileId,
      message: 'This generation is represented for planning only until official or hardware evidence exists.',
    }));
}

function normalizeSceneProjectV2(input = {}) {
  assertSceneInputSafe(input);
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('SCENE_V2_INVALID', 'Scene project must be an object', 400);
  }
  assertKnownFields(input, PROJECT_FIELDS, 'SCENE_V2_FIELD_UNSUPPORTED', 'scene');
  if (input.version !== undefined && input.version !== SCENE_PROJECT_V2_VERSION) {
    throw new XiaoNianError('SCENE_V2_VERSION_UNSUPPORTED', 'Scene project version is unsupported', 400, { version: input.version });
  }
  if (!Array.isArray(input.deviceSlots) || input.deviceSlots.length === 0 || input.deviceSlots.length > MAX_DEVICE_SLOTS) {
    throw new XiaoNianError('SCENE_V2_SLOTS_INVALID', `Scene requires 1 to ${MAX_DEVICE_SLOTS} device slots`, 400);
  }
  if (!Array.isArray(input.tracks) || input.tracks.length === 0 || input.tracks.length > MAX_TRACKS) {
    throw new XiaoNianError('SCENE_V2_TRACKS_INVALID', `Scene requires 1 to ${MAX_TRACKS} tracks`, 400);
  }
  const deviceSlots = input.deviceSlots.map(normalizeSlot);
  const slotsById = new Map();
  const localKeys = new Set();
  for (const slot of deviceSlots) {
    if (slotsById.has(slot.id)) throw new XiaoNianError('SCENE_V2_DUPLICATE_SLOT', `Duplicate device slot ${slot.id}`, 400, { slotId: slot.id });
    slotsById.set(slot.id, slot);
    const localKey = `${slot.profileId}:${slot.instanceIndex}`;
    if (localKeys.has(localKey)) throw new XiaoNianError('SCENE_V2_DUPLICATE_LOCAL_INSTANCE', 'Duplicate local device instance binding', 400, { slotId: slot.id });
    localKeys.add(localKey);
  }
  const tracks = input.tracks.map((track, trackIndex) => normalizeTrack(track, trackIndex, slotsById));
  const ids = new Set();
  let totalPoints = 0;
  for (const track of tracks) {
    if (ids.has(track.id)) throw new XiaoNianError('SCENE_V2_DUPLICATE_TRACK', `Duplicate track ${track.id}`, 400, { trackId: track.id });
    ids.add(track.id);
    totalPoints += track.clips.reduce((sum, clip) => sum + (
      track.kind === 'electrical' ? clip.points.length * clip.loopCount : clip.events.length * clip.loopCount
    ), 0);
  }
  if (totalPoints > MAX_TOTAL_POINTS) {
    throw new XiaoNianError('SCENE_V2_TOO_LARGE', 'Scene contains too many expanded points', 413, { totalPoints, max: MAX_TOTAL_POINTS });
  }
  const inferredDurationMs = Math.max(...tracks.map(clipEnd));
  const totalDurationMs = input.totalDurationMs === undefined
    ? Math.max(50, inferredDurationMs)
    : integer(input.totalDurationMs, 'totalDurationMs', { min: 50, max: MAX_SCENE_DURATION_MS });
  if (inferredDurationMs > totalDurationMs) {
    throw new XiaoNianError('SCENE_V2_TRACK_OUTSIDE_DURATION', 'A track extends beyond the scene duration', 400, {
      inferredDurationMs,
      totalDurationMs,
    });
  }
  const timing = normalizeTiming(input.timing || {});
  const countdown = normalizeCountdown(input.countdown || {}, totalDurationMs);
  const policies = normalizePolicies(input.policies || {});
  const outputTargets = tracks
    .filter((track) => track.endpoint.direction === 'output')
    .map((track) => ({
      targetKey: track.targetKey,
      slotId: track.slotId,
      localInstanceId: track.localInstanceId,
      profileId: track.profileId,
      endpointId: track.endpointId,
      channel: track.channel,
    }));
  const uniqueOutputTargets = [...new Map(outputTargets.map((target) => [target.targetKey, target])).values()]
    .sort((left, right) => left.targetKey.localeCompare(right.targetKey));
  const canonicalSeed = {
    name: cleanText(input.name, '未命名场景', 120),
    totalDurationMs,
    timing,
    countdown,
    deviceSlots: deviceSlots.map(({ id, profileId, role, instanceIndex, optional }) => ({ id, profileId, role, instanceIndex, optional })),
    tracks: tracks.map(({ id, slotId, endpointId, channel, clips }) => ({ id, slotId, endpointId, channel, clips })),
    policies,
  };
  return {
    version: SCENE_PROJECT_V2_VERSION,
    id: normalizeId(input.id, stableId('scene-v2', canonicalSeed), 'id'),
    name: canonicalSeed.name,
    totalDurationMs,
    timing,
    countdown,
    deviceSlots,
    deviceInstanceBindings: deviceSlots.map((slot) => ({
      slotId: slot.id,
      localInstanceId: slot.localInstanceId,
      profileId: slot.profileId,
      role: slot.role,
      instanceIndex: slot.instanceIndex,
      outputEndpointIds: Object.keys(slot.profile.outputs),
      sensorEndpointIds: Object.keys(slot.profile.sensors),
    })),
    tracks,
    policies,
    outputTargets: uniqueOutputTargets,
    barriers: [{
      kind: 'scene-final-zero',
      logicalAtMs: totalDurationMs,
      outputTargets: uniqueOutputTargets,
      requireStopAcknowledgement: true,
      requireFinalZeroReadback: true,
      onFailure: 'remain-dangerous-and-escalate',
    }],
    diagnostics: diagnosticsForSlots(deviceSlots),
    previewOnly: true,
    executionReady: false,
    dispatch: 'scene-contract-only-no-device-write',
    exportSafe: true,
  };
}

module.exports = {
  DEVICE_PROFILE_CATALOG,
  MAX_SCENE_DURATION_MS,
  SCENE_PROJECT_V2_VERSION,
  assertSceneInputSafe,
  normalizeSceneProjectV2,
};
