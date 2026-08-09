const DGLAB_REPLAY_CAPABILITIES = Object.freeze(['dglab.pulse']);
const DGLAB_PULSE_FIELDS = Object.freeze(new Set([
  'id',
  'name',
  'channel',
  'frames',
  'waveform',
  'samples',
  'data',
  'durationMs',
  'frequency',
  'frequencyHz',
  'version',
  'tags',
  'source',
]));

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function finite(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function finiteOrNull(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function unique(values) {
  return [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))];
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function unsupportedFields(source = {}) {
  return Object.keys(source).filter((field) => !DGLAB_PULSE_FIELDS.has(field));
}

function sampleRows(source = {}) {
  const waveform = asObject(source.waveform) || {};
  const rows = source.samples ?? source.data ?? waveform.samples;
  return Array.isArray(rows) ? rows : [];
}

export function parseDglabPulseImport(value) {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  const envelope = !Array.isArray(parsed) && asObject(parsed?.pulse) ? parsed : null;
  if (envelope) {
    const envelopeUnknown = Object.keys(envelope).filter((field) => field !== 'pulse');
    if (envelopeUnknown.length) throw new TypeError(`DG-Lab pulse 包含不支持的字段：${envelopeUnknown.join(', ')}`);
  }
  const pulse = Array.isArray(parsed)
    ? { samples: parsed }
    : asObject(envelope?.pulse) || asObject(parsed);
  if (!pulse) throw new TypeError('DG-Lab pulse 必须是 JSON 对象或采样数组');
  const unknown = unsupportedFields(pulse);
  if (unknown.length) throw new TypeError(`DG-Lab pulse 包含不支持的字段：${unknown.join(', ')}`);
  if (pulse.frames !== undefined) {
    if (!Array.isArray(pulse.frames) || pulse.frames.length < 1) throw new TypeError('DG-Lab pulse 至少需要 1 个 frame');
  } else if (sampleRows(pulse).length < 2) {
    throw new TypeError('DG-Lab pulse 至少需要 2 个采样或 1 个 frame');
  }
  return clone(pulse);
}

export function formatDglabReplayDuration(durationMs) {
  const ms = Math.max(0, Math.round(finite(durationMs, 0)));
  if (ms >= 60_000) return `${Math.round(ms / 6000) / 10} 分`;
  return `${Math.round(ms / 100) / 10} 秒`;
}

export function dglabPulseLocalSummary(pulse = {}) {
  const frames = Array.isArray(pulse.frames) ? pulse.frames : [];
  const samples = sampleRows(pulse);
  const frameCount = frames.length || samples.length;
  const inferredDurationMs = Math.max(500, (frameCount || 1) * 100);
  const durationMs = pulse.durationMs === undefined ? inferredDurationMs : finiteOrNull(pulse.durationMs);
  const rawDefaultFrequency = pulse.frequency ?? pulse.frequencyHz;
  const defaultFrequencyHz = rawDefaultFrequency === undefined ? 25 : finiteOrNull(rawDefaultFrequency);
  const normalizedFrames = frames.map((frame) => {
    const source = Array.isArray(frame) ? { frequency: frame[0], intensity: frame[1] } : asObject(frame) || {};
    return {
      frequency: finiteOrNull(source.frequency ?? source.freq ?? source.f ?? defaultFrequencyHz),
      intensity: finiteOrNull(source.intensity ?? source.strength ?? source.s ?? source.value),
    };
  });
  const frequencyValues = (frames.length
    ? normalizedFrames.map((frame) => frame.frequency)
    : samples.map(() => defaultFrequencyHz)).filter(Number.isFinite);
  const amplitudeValues = (frames.length
    ? normalizedFrames.map((frame) => frame.intensity)
    : samples.map(finiteOrNull)).filter(Number.isFinite);
  const frequencyMin = frequencyValues.length ? Math.min(...frequencyValues) : null;
  const frequencyMax = frequencyValues.length ? Math.max(...frequencyValues) : null;
  const amplitudeMin = amplitudeValues.length ? Math.min(...amplitudeValues) : null;
  const amplitudeMax = amplitudeValues.length ? Math.max(...amplitudeValues) : null;
  return {
    name: String(pulse.name || '未命名 DG-Lab pulse').trim(),
    channel: String(pulse.channel || 'A').trim().toUpperCase(),
    frameCount,
    frequencyLabel: frequencyMin === null ? '待校验 Hz' : frequencyMin === frequencyMax ? `${frequencyMin} Hz` : `${frequencyMin}-${frequencyMax} Hz`,
    frameIntervalLabel: durationMs === null ? '待校验 ms/帧' : `${Math.round((durationMs / Math.max(1, frameCount)) * 10) / 10} ms/帧`,
    amplitudeLabel: amplitudeMin === null ? '待校验' : amplitudeMin === amplitudeMax ? String(amplitudeMin) : `${amplitudeMin}-${amplitudeMax}`,
    durationLabel: durationMs === null ? '待校验' : formatDglabReplayDuration(durationMs),
  };
}

export function dglabReplayCapabilities(plan = {}) {
  const actions = Array.isArray(plan.actions) ? plan.actions : [];
  const capabilities = unique(actions.map((action) => action?.capability))
    .filter((capability) => DGLAB_REPLAY_CAPABILITIES.includes(capability));
  return capabilities.length ? capabilities : ['dglab.pulse'];
}

export function summarizeDglabReplayPlan(plan = {}) {
  const actions = Array.isArray(plan.actions) ? plan.actions : [];
  const channels = unique(actions.map((action) => action?.channel));
  const capabilities = dglabReplayCapabilities(plan);
  return {
    actionCount: Math.max(actions.length, Math.round(finite(plan.actionCount, 0))),
    channels,
    capabilityLabels: capabilities.map(() => 'Pulse'),
    frameCount: Math.max(0, Math.round(finite(plan.frameCount, 0))),
    durationMs: Math.max(0, Math.round(finite(plan.durationMs, 0))),
    durationLabel: formatDglabReplayDuration(plan.durationMs),
    requiresPreview: plan.requiresUserPreview === true || plan.previewOnly === true,
  };
}
