'use strict';

const { XiaoNianError } = require('../errors');

const GDDZ_DEVICE_CONTRACT_VERSION = 'gddz.device-contract.v1';
const YCY_CONTROLLER_PUBLIC_COMMIT = 'd9aadfafcd7cd6aab17be8c25f0d80aa113ae16f';
const GDDZ_YCY_DEVICE_TYPE = 'GDDZ_YCY_FJB_VIRTUAL';
const GDDZ_DGLAB_DEVICE_TYPE = 'GDDZ_DGLAB_COYOTE_VIRTUAL';

const YCY_CHANNELS = Object.freeze(['A', 'B', 'C']);
const YCY_PATTERN_TYPES = Object.freeze(['wave', 'pulse', 'escalate', 'random', 'combo', 'script']);
const YCY_VOICE_DIMENSIONS = Object.freeze(['volume', 'pitch', 'density', 'urgency', 'sustain']);
const DGLAB_CHANNELS = Object.freeze(['A', 'B']);
const DGLAB_PROTOCOLS = Object.freeze(['v3', 'v4']);

const YCY_SPEED_RAW_RANGE = Object.freeze({ min: 0, max: 40 });
const YCY_SPEED_PERCENT_RANGE = Object.freeze({ min: 0, max: 100 });
const YCY_MODE_RANGE = Object.freeze({ min: 0, max: 7 });
const YCY_SCORE_RANGE = Object.freeze({ min: 0, max: 100 });
const DGLAB_INTENSITY_RANGE = Object.freeze({ min: 0, max: 200 });
const DGLAB_WAVEFORM_FREQUENCY_RANGE = Object.freeze({ min: 10, max: 240 });
const DGLAB_WAVEFORM_INTENSITY_RANGE = Object.freeze({ min: 0, max: 100 });

const GDDZ_YCY_CAPABILITIES = Object.freeze([
  'ycy.speed',
  'ycy.mode',
  'ycy.stopAll',
  'ycy.battery',
  'ycy.pattern',
  'ycy.voiceClimax',
  'ycy.audioReactive',
]);
const GDDZ_DGLAB_CAPABILITIES = Object.freeze([
  'dglab.intensity',
  'dglab.pulse',
  'dglab.clear',
  'dglab.stopAll',
  'dglab.battery',
  'dglab.websocketPairing',
]);

const YCY_CAPABILITY_ACTIONS = Object.freeze({
  'ycy.speed': Object.freeze(['set', 'stop']),
  'ycy.mode': Object.freeze(['set', 'stop']),
  'ycy.stopAll': Object.freeze(['stop']),
  'ycy.battery': Object.freeze([]),
  'ycy.pattern': Object.freeze(['start', 'stop']),
  'ycy.voiceClimax': Object.freeze(['update', 'trigger', 'stop']),
  'ycy.audioReactive': Object.freeze(['start', 'update', 'stop']),
});
const DGLAB_CAPABILITY_ACTIONS = Object.freeze({
  'dglab.intensity': Object.freeze(['set', 'add', 'reduce', 'temp', 'stop']),
  'dglab.pulse': Object.freeze(['append', 'start', 'stop']),
  'dglab.clear': Object.freeze(['stop']),
  'dglab.stopAll': Object.freeze(['stop']),
  'dglab.battery': Object.freeze([]),
  'dglab.websocketPairing': Object.freeze(['update', 'clear']),
});

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function uniqueStrings(values, field) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new XiaoNianError('INVALID_DEVICE_CONTRACT', `${field} must be a non-empty array`, 400);
  }
  const seen = new Set();
  for (const value of values) {
    const normalized = String(value || '').trim();
    if (!normalized) throw new XiaoNianError('INVALID_DEVICE_CONTRACT', `${field} contains an empty id`, 400);
    if (seen.has(normalized)) throw new XiaoNianError('INVALID_DEVICE_CONTRACT', `${field} contains duplicate id ${normalized}`, 400);
    seen.add(normalized);
  }
  return [...seen];
}

function assertRange(range, field) {
  if (!range || !Number.isFinite(Number(range.min)) || !Number.isFinite(Number(range.max))) {
    throw new XiaoNianError('INVALID_DEVICE_CONTRACT', `${field} must define finite min and max`, 400);
  }
  if (Number(range.min) > Number(range.max)) {
    throw new XiaoNianError('INVALID_DEVICE_CONTRACT', `${field} min must be <= max`, 400);
  }
}

function normalizeYcyChannel(channel) {
  const normalized = String(channel || '').trim().toUpperCase();
  if (!YCY_CHANNELS.includes(normalized)) {
    throw new XiaoNianError('INVALID_YCY_CHANNEL', 'YCY channel must be A, B or C', 400, { channel });
  }
  return normalized;
}

function normalizeDglabChannel(channel) {
  const normalized = String(channel || '').trim().toUpperCase();
  if (!DGLAB_CHANNELS.includes(normalized)) {
    throw new XiaoNianError('INVALID_DGLAB_CHANNEL', 'DG-Lab channel must be A or B', 400, { channel });
  }
  return normalized;
}

function normalizeYcyMode(mode) {
  const value = Number(mode);
  if (!Number.isInteger(value) || value < YCY_MODE_RANGE.min || value > YCY_MODE_RANGE.max) {
    throw new XiaoNianError('INVALID_YCY_MODE', 'YCY mode must be an integer from 0 to 7', 400, { mode });
  }
  return value;
}

function firstDefined(input, fields) {
  for (const field of fields) {
    if (input[field] !== undefined) return { field, value: input[field] };
  }
  return null;
}

function normalizeRangeNumber(value, range, code, message, detailsField) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < range.min || number > range.max) {
    throw new XiaoNianError(code, message, 400, { [detailsField]: value });
  }
  return number;
}

function normalizeYcySpeedRaw(input = {}) {
  const raw = firstDefined(input, ['speedRaw', 'rawSpeed', 'speed']);
  const percent = firstDefined(input, ['speedPercent', 'percent', 'value']);
  if (raw) {
    const rawValue = Math.round(normalizeRangeNumber(raw.value, YCY_SPEED_RAW_RANGE, 'INVALID_YCY_SPEED', 'YCY raw speed must be between 0 and 40', raw.field));
    if (percent) {
      const percentValue = normalizeRangeNumber(percent.value, YCY_SPEED_PERCENT_RANGE, 'INVALID_YCY_SPEED', 'YCY speed percent must be between 0 and 100', percent.field);
      const percentAsRaw = Math.round((percentValue / YCY_SPEED_PERCENT_RANGE.max) * YCY_SPEED_RAW_RANGE.max);
      if (rawValue !== percentAsRaw) {
        throw new XiaoNianError('AMBIGUOUS_YCY_SPEED', 'YCY raw speed and percent describe different output values', 400, {
          rawField: raw.field,
          percentField: percent.field,
        });
      }
    }
    return rawValue;
  }
  if (percent) {
    const percentValue = normalizeRangeNumber(percent.value, YCY_SPEED_PERCENT_RANGE, 'INVALID_YCY_SPEED', 'YCY speed percent must be between 0 and 100', percent.field);
    return Math.round((percentValue / YCY_SPEED_PERCENT_RANGE.max) * YCY_SPEED_RAW_RANGE.max);
  }
  throw new XiaoNianError('INVALID_YCY_SPEED', 'YCY speed requires raw speed or percent', 400);
}

function ycySpeedPercentFromRaw(speedRaw) {
  return Math.round((Number(speedRaw) / YCY_SPEED_RAW_RANGE.max) * YCY_SPEED_PERCENT_RANGE.max);
}

function normalizeYcyAction(capability, action) {
  const normalized = String(action || '').trim();
  const allowed = YCY_CAPABILITY_ACTIONS[capability] || [];
  if (!allowed.includes(normalized)) {
    throw new XiaoNianError('INVALID_YCY_ACTION', `${capability} does not support action ${normalized || '<empty>'}`, 400, {
      capability,
      action,
      allowed,
    });
  }
  return normalized;
}

function normalizeDglabAction(capability, action) {
  const normalized = String(action || '').trim();
  const allowed = DGLAB_CAPABILITY_ACTIONS[capability] || [];
  if (!allowed.includes(normalized)) {
    throw new XiaoNianError('INVALID_DGLAB_ACTION', `${capability} does not support action ${normalized || '<empty>'}`, 400, {
      capability,
      action,
      allowed,
    });
  }
  return normalized;
}

function normalizeYcyPatternType(pattern) {
  const normalized = String(pattern || '').trim();
  if (!YCY_PATTERN_TYPES.includes(normalized)) {
    throw new XiaoNianError('INVALID_YCY_PATTERN', 'YCY pattern must be wave, pulse, escalate, random, combo or script', 400, {
      pattern,
    });
  }
  return normalized;
}

function normalizeYcyScore(value, field = 'score') {
  return normalizeRangeNumber(value ?? 0, YCY_SCORE_RANGE, 'INVALID_YCY_SCORE', 'YCY score must be between 0 and 100', field);
}

function normalizeYcyVoiceDimensions(dimensions = {}) {
  if (dimensions === null || typeof dimensions !== 'object' || Array.isArray(dimensions)) {
    throw new XiaoNianError('INVALID_YCY_VOICE_DIMENSIONS', 'YCY voice dimensions must be an object', 400);
  }
  const normalized = {};
  for (const [name, value] of Object.entries(dimensions)) {
    if (!YCY_VOICE_DIMENSIONS.includes(name)) {
      throw new XiaoNianError('INVALID_YCY_VOICE_DIMENSIONS', 'YCY voice dimensions contain an unsupported field', 400, { field: name });
    }
    normalized[name] = normalizeYcyScore(value, name);
  }
  return normalized;
}

function normalizeYcyChannelList(channels) {
  if (channels === undefined) return undefined;
  const list = Array.isArray(channels) ? channels : [channels];
  return uniqueStrings(list.map((item) => normalizeYcyChannel(item)), 'audioReactive.channels');
}

function normalizeDglabNumber(value, range, code, message, field) {
  const raw = typeof value === 'string' ? value.trim() : value;
  if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean') {
    throw new XiaoNianError(code, message, 400, { [field]: value });
  }
  return normalizeRangeNumber(raw, range, code, message, field);
}

function normalizeDglabIntensity(value, field = 'intensity') {
  return Math.round(normalizeDglabNumber(value, DGLAB_INTENSITY_RANGE, 'INVALID_DGLAB_INTENSITY', 'DG-Lab intensity must be between 0 and 200', field));
}

function normalizeDglabIntensityDelta(value, field = 'delta') {
  const delta = Math.round(normalizeDglabNumber(value, { min: 1, max: DGLAB_INTENSITY_RANGE.max }, 'INVALID_DGLAB_INTENSITY_DELTA', 'DG-Lab intensity delta must be between 1 and 200', field));
  if (delta <= 0 || delta > DGLAB_INTENSITY_RANGE.max) {
    throw new XiaoNianError('INVALID_DGLAB_INTENSITY_DELTA', 'DG-Lab intensity delta must be between 1 and 200', 400, { [field]: value });
  }
  return delta;
}

function normalizeDglabWaveformFrequency(value, field = 'frequency') {
  return Math.round(normalizeDglabNumber(value, DGLAB_WAVEFORM_FREQUENCY_RANGE, 'INVALID_DGLAB_WAVEFORM_FREQUENCY', 'DG-Lab waveform frequency must be between 10 and 240', field));
}

function normalizeDglabWaveformIntensity(value, field = 'waveformIntensity') {
  return Math.round(normalizeDglabNumber(value, DGLAB_WAVEFORM_INTENSITY_RANGE, 'INVALID_DGLAB_WAVEFORM_INTENSITY', 'DG-Lab waveform intensity must be between 0 and 100', field));
}

function normalizeDglabProtocol(protocol = 'v4') {
  const normalized = String(protocol || '').trim().toLowerCase();
  if (!DGLAB_PROTOCOLS.includes(normalized)) {
    throw new XiaoNianError('INVALID_DGLAB_PROTOCOL', 'DG-Lab protocol must be v3 or v4', 400, { protocol });
  }
  return normalized;
}

function normalizeDglabPulseFrame(frame, index = 0) {
  const source = Array.isArray(frame)
    ? { frequency: frame[0], intensity: frame[1] }
    : frame;
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new XiaoNianError('INVALID_DGLAB_PULSE_FRAME', 'DG-Lab pulse frame must be an object or [frequency, intensity]', 400, { index });
  }
  return {
    frequency: normalizeDglabWaveformFrequency(source.frequency ?? source.freq ?? source.f, `frames[${index}].frequency`),
    intensity: normalizeDglabWaveformIntensity(source.intensity ?? source.strength ?? source.s ?? source.value, `frames[${index}].intensity`),
  };
}

function normalizeDglabPulseFrames(frames) {
  const rows = Array.isArray(frames) ? frames : [];
  if (rows.length < 1 || rows.length > 64) {
    throw new XiaoNianError('INVALID_DGLAB_PULSE_FRAMES', 'DG-Lab pulse frames require 1 to 64 entries', 400);
  }
  return rows.map((frame, index) => normalizeDglabPulseFrame(frame, index));
}

function normalizeDglabDurationMs(value, field = 'durationMs', fallback = 1000) {
  const raw = value === undefined ? fallback : value;
  return Math.round(normalizeDglabNumber(raw, { min: 50, max: 30_000 }, 'INVALID_DGLAB_DURATION', 'DG-Lab duration must be between 50 and 30000 ms', field));
}

function normalizeDglabClientCount(value, field = 'clientCount') {
  const raw = value === undefined ? 0 : value;
  return Math.round(normalizeDglabNumber(raw, { min: 0, max: 16 }, 'INVALID_DGLAB_CLIENT_COUNT', 'DG-Lab client count must be between 0 and 16', field));
}

function normalizeDglabPulseVersion(value, field = 'version') {
  const version = Math.round(normalizeDglabNumber(value === undefined ? 3 : value, { min: 2, max: 3 }, 'INVALID_DGLAB_PULSE_VERSION', 'DG-Lab pulse version must be 2 or 3', field));
  if (![2, 3].includes(version)) {
    throw new XiaoNianError('INVALID_DGLAB_PULSE_VERSION', 'DG-Lab pulse version must be 2 or 3', 400, { [field]: value });
  }
  return version;
}

function createYcyControllerPublicContract() {
  return {
    version: GDDZ_DEVICE_CONTRACT_VERSION,
    id: 'gddz.ycy-controller-public.v1',
    source: {
      ownership: 'first-party-user-authorized',
      repository: 'https://github.com/MrLing1202/ycy-controller-public',
      commit: YCY_CONTROLLER_PUBLIC_COMMIT,
      tokenPolicy: 'local-token-or-license-proof-never-persisted',
    },
    brand: 'YCY/Yokonex',
    model: 'YCY-FJB',
    type: GDDZ_YCY_DEVICE_TYPE,
    displayName: 'GDDZ YCY/Yokonex virtual FJB',
    channels: YCY_CHANNELS.map((id) => ({ id, speedRange: YCY_SPEED_RAW_RANGE, percentRange: YCY_SPEED_PERCENT_RANGE, modeRange: YCY_MODE_RANGE })),
    capabilities: [
      {
        id: 'ycy.speed',
        kind: 'output',
        channels: YCY_CHANNELS,
        input: { channel: 'A|B|C', speedRaw: YCY_SPEED_RAW_RANGE, speedPercent: YCY_SPEED_PERCENT_RANGE, durationMs: 'required for nonzero physical output' },
        readback: 'data.speeds[channel] and data.speedPercents[channel]',
        safety: ['watchdog', 'safetyConsent', 'channelLimit', 'cooldown', 'autoStop', 'finalZero'],
        schedulerStatus: 'blocked-until-explicit-ycy-mapper',
      },
      {
        id: 'ycy.mode',
        kind: 'output',
        channels: YCY_CHANNELS,
        input: { channel: 'A|B|C', mode: YCY_MODE_RANGE, durationMs: 'required for nonzero physical output' },
        readback: 'data.modes[channel]',
        safety: ['watchdog', 'safetyConsent', 'modeAllowlist', 'autoStop', 'finalZero'],
        schedulerStatus: 'blocked-until-explicit-ycy-mapper',
      },
      { id: 'ycy.stopAll', kind: 'safety', input: { reason: 'string' }, readback: 'all speeds and modes are zero' },
      { id: 'ycy.battery', kind: 'sensor', input: {}, readback: 'data.battery' },
      { id: 'ycy.pattern', kind: 'gameplay', patterns: YCY_PATTERN_TYPES, readback: 'data.pattern' },
      { id: 'ycy.voiceClimax', kind: 'safety-sensor', dimensions: YCY_VOICE_DIMENSIONS, readback: 'data.voice' },
      { id: 'ycy.audioReactive', kind: 'sensor-gameplay', channels: YCY_CHANNELS, readback: 'data.audioReactive' },
    ],
    initialData: createYcyZeroData(),
  };
}

function createDglabCoyoteContract() {
  return {
    version: GDDZ_DEVICE_CONTRACT_VERSION,
    id: 'gddz.dglab-coyote.v1',
    source: {
      ownership: 'third-party-official-public-reference',
      repositories: [
        'https://github.com/dungeonlab-open/dglab-bluetooth-protocol',
        'https://github.com/dungeonlab-open/dglab-kit',
        'https://github.com/dungeonlab-open/dglab-kit-python',
        'https://github.com/dungeonlab-open/dglab-websocket-server',
      ],
      licensePolicy: 'protocol-facts-only-no-third-party-source-copy',
      preferredProtocol: 'v4',
    },
    brand: 'DG-Lab',
    model: 'Coyote V3/V4',
    type: GDDZ_DGLAB_DEVICE_TYPE,
    displayName: 'GDDZ DG-Lab Coyote virtual device',
    channels: DGLAB_CHANNELS.map((id) => ({
      id,
      intensityRange: DGLAB_INTENSITY_RANGE,
      waveformFrequencyRange: DGLAB_WAVEFORM_FREQUENCY_RANGE,
      waveformIntensityRange: DGLAB_WAVEFORM_INTENSITY_RANGE,
    })),
    capabilities: [
      {
        id: 'dglab.intensity',
        kind: 'output',
        channels: DGLAB_CHANNELS,
        input: { channel: 'A|B', value: DGLAB_INTENSITY_RANGE, mode: 'set|add|reduce|temp', durationMs: 'required for nonzero physical output' },
        readback: 'data.strengths[channel]',
        safety: ['watchdog', 'safetyConsent', 'channelLimit', 'cooldown', 'autoStop', 'finalZero'],
        schedulerStatus: 'blocked-until-explicit-dglab-mapper',
      },
      {
        id: 'dglab.pulse',
        kind: 'waveform',
        channels: DGLAB_CHANNELS,
        input: { channel: 'A|B', frames: [{ frequency: DGLAB_WAVEFORM_FREQUENCY_RANGE, intensity: DGLAB_WAVEFORM_INTENSITY_RANGE }] },
        readback: 'data.pulses[channel]',
        safety: ['preview', 'watchdog', 'safetyConsent', 'autoStop', 'finalZero'],
        schedulerStatus: 'blocked-until-replay-compiler',
      },
      { id: 'dglab.clear', kind: 'safety', input: { channel: 'optional A|B' }, readback: 'channel pulse inactive and strength zero' },
      { id: 'dglab.stopAll', kind: 'safety', input: { reason: 'string' }, readback: 'all strengths zero and pulses inactive' },
      { id: 'dglab.battery', kind: 'sensor', input: {}, readback: 'data.battery' },
      { id: 'dglab.websocketPairing', kind: 'transport-status', protocol: DGLAB_PROTOCOLS, readback: 'data.websocket' },
    ],
    initialData: createDglabZeroData(),
  };
}

function createYcyZeroData() {
  const speeds = {};
  const speedPercents = {};
  const modes = {};
  for (const channel of YCY_CHANNELS) {
    speeds[channel] = 0;
    speedPercents[channel] = 0;
    modes[channel] = 0;
  }
  return {
    speeds,
    speedPercents,
    modes,
    battery: { level: null, icon: 'unknown' },
    pattern: { running: false, type: null },
    voice: { score: 0, triggered: false, dimensions: Object.fromEntries(YCY_VOICE_DIMENSIONS.map((name) => [name, 0])) },
    audioReactive: { active: false, intensity: 0 },
  };
}

function createDglabZeroData() {
  const strengths = {};
  const pulses = {};
  for (const channel of DGLAB_CHANNELS) {
    strengths[channel] = 0;
    pulses[channel] = { running: false, frames: [], version: 3 };
  }
  return {
    strengths,
    pulses,
    battery: { level: null, icon: 'unknown' },
    websocket: { protocol: 'v4', paired: false, clientCount: 0, targetIdPresent: false },
  };
}

function validateCapabilityContract(contract) {
  if (!contract || typeof contract !== 'object') throw new XiaoNianError('INVALID_DEVICE_CONTRACT', 'contract is required', 400);
  for (const field of ['version', 'id', 'brand', 'model', 'type']) {
    if (!String(contract[field] || '').trim()) throw new XiaoNianError('INVALID_DEVICE_CONTRACT', `${field} is required`, 400);
  }
  uniqueStrings((contract.capabilities || []).map((item) => item.id), 'capabilities');
  const channelIds = uniqueStrings((contract.channels || []).map((item) => item.id), 'channels');
  for (const channel of contract.channels || []) {
    const rangeFields = ['speedRange', 'percentRange', 'modeRange', 'intensityRange', 'waveformFrequencyRange', 'waveformIntensityRange'];
    const present = rangeFields.filter((field) => channel[field] !== undefined);
    if (!present.length) throw new XiaoNianError('INVALID_DEVICE_CONTRACT', `channel ${channel.id} must define at least one output range`, 400);
    for (const field of present) assertRange(channel[field], `channel ${channel.id} ${field}`);
  }
  const data = contract.initialData || {};
  for (const channel of channelIds) {
    if (Number(data.speeds?.[channel] || 0) !== 0 || Number(data.speedPercents?.[channel] || 0) !== 0 || Number(data.modes?.[channel] || 0) !== 0) {
      throw new XiaoNianError('UNSAFE_DEVICE_CONTRACT_DEFAULT', 'initial YCY output state must be all zero', 400, { channel });
    }
    if (Number(data.strengths?.[channel] || 0) !== 0) {
      throw new XiaoNianError('UNSAFE_DEVICE_CONTRACT_DEFAULT', 'initial DG-Lab output state must be all zero', 400, { channel });
    }
    if (data.pulses?.[channel]?.running === true) {
      throw new XiaoNianError('UNSAFE_DEVICE_CONTRACT_DEFAULT', 'initial DG-Lab pulse state must be inactive', 400, { channel });
    }
  }
  return clone(contract);
}

function contractToDeviceTypeConfig(contract) {
  const safe = validateCapabilityContract(contract);
  return {
    type: safe.type,
    name: safe.displayName || safe.type,
    brand: safe.brand,
    model: safe.model,
    capabilities: safe.capabilities.map((item) => item.id),
    operations: [{ id: 'stop', capability: 'ycy.stopAll' }],
    capabilityContract: safe,
  };
}

function createGddzVirtualYcyDevice({ id = 'gddz-ycy-virtual-1', connected = true, data = {} } = {}) {
  const contract = createYcyControllerPublicContract();
  const baseData = clone(contract.initialData);
  const mergedData = {
    ...baseData,
    ...clone(data),
    speeds: { ...baseData.speeds, ...(clone(data.speeds) || {}) },
    speedPercents: { ...baseData.speedPercents, ...(clone(data.speedPercents) || {}) },
    modes: { ...baseData.modes, ...(clone(data.modes) || {}) },
  };
  return {
    id,
    type: contract.type,
    brand: contract.brand,
    model: contract.model,
    name: contract.displayName,
    connected,
    capabilities: contract.capabilities.map((item) => item.id),
    data: mergedData,
    capabilityContract: validateCapabilityContract({ ...contract, initialData: mergedData }),
  };
}

function createGddzVirtualDglabDevice({ id = 'gddz-dglab-virtual-1', connected = true, data = {} } = {}) {
  const contract = createDglabCoyoteContract();
  const baseData = clone(contract.initialData);
  const mergedData = {
    ...baseData,
    ...clone(data),
    strengths: { ...baseData.strengths, ...(clone(data.strengths) || {}) },
    pulses: { ...baseData.pulses, ...(clone(data.pulses) || {}) },
    websocket: { ...baseData.websocket, ...(clone(data.websocket) || {}) },
  };
  return {
    id,
    type: contract.type,
    brand: contract.brand,
    model: contract.model,
    name: contract.displayName,
    connected,
    capabilities: contract.capabilities.map((item) => item.id),
    data: mergedData,
    capabilityContract: validateCapabilityContract({ ...contract, initialData: mergedData }),
  };
}

function stopYcyData(data = {}) {
  const next = clone(data) || {};
  next.speeds = { ...(next.speeds || {}) };
  next.speedPercents = { ...(next.speedPercents || {}) };
  next.modes = { ...(next.modes || {}) };
  for (const channel of YCY_CHANNELS) {
    next.speeds[channel] = 0;
    next.speedPercents[channel] = 0;
    next.modes[channel] = 0;
  }
  next.pattern = { ...(next.pattern || {}), running: false, type: null };
  next.audioReactive = { ...(next.audioReactive || {}), active: false, intensity: 0 };
  return next;
}

function stopYcyChannelData(data = {}, capability, channel) {
  const normalizedChannel = normalizeYcyChannel(channel);
  const next = clone(data) || {};
  if (capability === 'ycy.speed') {
    next.speeds = { ...(next.speeds || {}), [normalizedChannel]: 0 };
    next.speedPercents = { ...(next.speedPercents || {}), [normalizedChannel]: 0 };
    return next;
  }
  if (capability === 'ycy.mode') {
    next.modes = { ...(next.modes || {}), [normalizedChannel]: 0 };
    return next;
  }
  return stopYcyData(next);
}

function stopDglabData(data = {}) {
  const next = clone(data) || {};
  next.strengths = { ...(next.strengths || {}) };
  next.pulses = { ...(next.pulses || {}) };
  for (const channel of DGLAB_CHANNELS) {
    next.strengths[channel] = 0;
    next.pulses[channel] = { ...(next.pulses[channel] || {}), running: false, frames: [] };
  }
  return next;
}

function stopDglabChannelData(data = {}, channel) {
  const normalizedChannel = normalizeDglabChannel(channel);
  const next = clone(data) || {};
  next.strengths = { ...(next.strengths || {}), [normalizedChannel]: 0 };
  next.pulses = { ...(next.pulses || {}) };
  next.pulses[normalizedChannel] = { ...(next.pulses[normalizedChannel] || {}), running: false, frames: [] };
  return next;
}

module.exports = {
  DGLAB_CAPABILITY_ACTIONS,
  DGLAB_CHANNELS,
  DGLAB_INTENSITY_RANGE,
  DGLAB_PROTOCOLS,
  DGLAB_WAVEFORM_FREQUENCY_RANGE,
  DGLAB_WAVEFORM_INTENSITY_RANGE,
  GDDZ_DEVICE_CONTRACT_VERSION,
  GDDZ_DGLAB_CAPABILITIES,
  GDDZ_DGLAB_DEVICE_TYPE,
  YCY_CAPABILITY_ACTIONS,
  GDDZ_YCY_CAPABILITIES,
  GDDZ_YCY_DEVICE_TYPE,
  YCY_CHANNELS,
  YCY_CONTROLLER_PUBLIC_COMMIT,
  YCY_MODE_RANGE,
  YCY_PATTERN_TYPES,
  YCY_SCORE_RANGE,
  YCY_SPEED_PERCENT_RANGE,
  YCY_SPEED_RAW_RANGE,
  YCY_VOICE_DIMENSIONS,
  contractToDeviceTypeConfig,
  createDglabCoyoteContract,
  createDglabZeroData,
  createGddzVirtualDglabDevice,
  createGddzVirtualYcyDevice,
  createYcyControllerPublicContract,
  createYcyZeroData,
  normalizeDglabAction,
  normalizeDglabChannel,
  normalizeDglabIntensity,
  normalizeDglabIntensityDelta,
  normalizeDglabProtocol,
  normalizeDglabClientCount,
  normalizeDglabDurationMs,
  normalizeDglabPulseVersion,
  normalizeDglabPulseFrames,
  normalizeYcyAction,
  normalizeYcyChannel,
  normalizeYcyChannelList,
  normalizeYcyMode,
  normalizeYcyPatternType,
  normalizeYcyScore,
  normalizeYcySpeedRaw,
  normalizeYcyVoiceDimensions,
  stopDglabChannelData,
  stopDglabData,
  stopYcyChannelData,
  stopYcyData,
  validateCapabilityContract,
  ycySpeedPercentFromRaw,
};
