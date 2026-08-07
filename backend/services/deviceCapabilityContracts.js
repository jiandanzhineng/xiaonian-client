'use strict';

const { XiaoNianError } = require('../errors');

const GDDZ_DEVICE_CONTRACT_VERSION = 'gddz.device-contract.v1';
const YCY_CONTROLLER_PUBLIC_COMMIT = 'd9aadfafcd7cd6aab17be8c25f0d80aa113ae16f';
const GDDZ_YCY_DEVICE_TYPE = 'GDDZ_YCY_FJB_VIRTUAL';

const YCY_CHANNELS = Object.freeze(['A', 'B', 'C']);
const YCY_PATTERN_TYPES = Object.freeze(['wave', 'pulse', 'escalate', 'random', 'combo', 'script']);
const YCY_VOICE_DIMENSIONS = Object.freeze(['volume', 'pitch', 'density', 'urgency', 'sustain']);

const YCY_SPEED_RAW_RANGE = Object.freeze({ min: 0, max: 40 });
const YCY_SPEED_PERCENT_RANGE = Object.freeze({ min: 0, max: 100 });
const YCY_MODE_RANGE = Object.freeze({ min: 0, max: 7 });
const YCY_SCORE_RANGE = Object.freeze({ min: 0, max: 100 });

const GDDZ_YCY_CAPABILITIES = Object.freeze([
  'ycy.speed',
  'ycy.mode',
  'ycy.stopAll',
  'ycy.battery',
  'ycy.pattern',
  'ycy.voiceClimax',
  'ycy.audioReactive',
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

function validateCapabilityContract(contract) {
  if (!contract || typeof contract !== 'object') throw new XiaoNianError('INVALID_DEVICE_CONTRACT', 'contract is required', 400);
  for (const field of ['version', 'id', 'brand', 'model', 'type']) {
    if (!String(contract[field] || '').trim()) throw new XiaoNianError('INVALID_DEVICE_CONTRACT', `${field} is required`, 400);
  }
  uniqueStrings((contract.capabilities || []).map((item) => item.id), 'capabilities');
  const channelIds = uniqueStrings((contract.channels || []).map((item) => item.id), 'channels');
  for (const channel of contract.channels || []) {
    assertRange(channel.speedRange, `channel ${channel.id} speedRange`);
    assertRange(channel.percentRange, `channel ${channel.id} percentRange`);
    assertRange(channel.modeRange, `channel ${channel.id} modeRange`);
  }
  const data = contract.initialData || {};
  for (const channel of channelIds) {
    if (Number(data.speeds?.[channel] || 0) !== 0 || Number(data.speedPercents?.[channel] || 0) !== 0 || Number(data.modes?.[channel] || 0) !== 0) {
      throw new XiaoNianError('UNSAFE_DEVICE_CONTRACT_DEFAULT', 'initial YCY output state must be all zero', 400, { channel });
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

module.exports = {
  GDDZ_DEVICE_CONTRACT_VERSION,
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
  createGddzVirtualYcyDevice,
  createYcyControllerPublicContract,
  createYcyZeroData,
  normalizeYcyAction,
  normalizeYcyChannel,
  normalizeYcyChannelList,
  normalizeYcyMode,
  normalizeYcyPatternType,
  normalizeYcyScore,
  normalizeYcySpeedRaw,
  normalizeYcyVoiceDimensions,
  stopYcyChannelData,
  stopYcyData,
  validateCapabilityContract,
  ycySpeedPercentFromRaw,
};
