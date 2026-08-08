'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');
const {
  YCY_CHANNELS,
  YCY_CONTROLLER_PUBLIC_COMMIT,
  YCY_PATTERN_TYPES,
  YCY_VOICE_DIMENSIONS,
  normalizeYcyChannel,
  normalizeYcyChannelList,
  normalizeYcyPatternType,
  normalizeYcyScore,
  normalizeYcySpeedRaw,
  normalizeYcyVoiceDimensions,
  ycySpeedPercentFromRaw,
} = require('./deviceCapabilityContracts');

const SOURCE = Object.freeze({
  repository: 'https://github.com/MrLing1202/ycy-controller-public',
  commit: YCY_CONTROLLER_PUBLIC_COMMIT,
  ownership: 'first-party-user-authorized',
});

const SECRET_KEY_RE = /(?:api[_-]?key|token|secret|password|authorization|bearer|access[_-]?key|license(?:key)?|remote[_-]?tunnel|tunnel[_-]?url|base[_-]?url)/i;
const SECRET_VALUE_RE = /(gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[0-9A-Za-z-]{10,}|-----BEGIN (?:RSA |OPENSSH |EC |DSA |)PRIVATE KEY-----|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})/;
const MAX_SCAN_STRING_BYTES = 64 * 1024;
const MAX_OBJECT_KEYS = 128;
const PERSONA_FIELDS = new Set([
  'name', 'persona', 'description', 'prompt', 'style', 'narrativeStyle',
  'intensity', 'maxIntensity', 'openingLine', 'rules', 'rhythm', 'rest',
  'channelWeights', 'preferredPatterns', 'sourceName',
]);
const PATTERN_FIELDS = new Set([
  'id', 'name', 'type', 'pattern', 'durationMs', 'frequencyMs', 'intensity',
  'speedRaw', 'rawSpeed', 'speed', 'speedPercent', 'percent', 'value', 'points',
  'channels', 'steps', 'script', 'tags', 'bodyPart', 'bodyParts', 'accessory', 'source',
]);
const SCRIPT_STEP_FIELDS = new Set(['atMs', 'timeMs', 't', 'channel', 'speedRaw', 'rawSpeed', 'speed', 'speedPercent', 'percent', 'value', 'mode', 'durationMs']);
const RECORDING_FIELDS = new Set(['id', 'name', 'events', 'steps', 'durationMs', 'tags', 'channels', 'source']);
const FEEDBACK_FIELDS = new Set(['outcome', 'rating', 'waveformId', 'patternId', 'recordingId', 'intensity', 'note', 'tags', 'bodyPart', 'accessory']);
const VOICE_FIELDS = new Set(['score', 'dimensions', 'threshold', 'holdMs', 'sustainMs', 'cooldownMs', 'triggered', 'source', ...YCY_VOICE_DIMENSIONS]);
const AUDIO_FIELDS = new Set(['intensity', 'value', 'rms', 'channels', 'sensitivity', 'writeHz', 'attackMs', 'releaseMs', 'durationMs', 'source', 'previewConfirmed', 'deviceId']);
const FEEDBACK_OUTCOMES = new Set(['liked', 'disliked', 'tooStrong', 'tooWeak', 'neutral', 'climax', 'skip', 'good', 'bad']);

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function cleanString(value, fallback = '', max = 120) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (text || fallback).slice(0, max);
}

function finite(value, field, { min = -Infinity, max = Infinity, fallback } = {}) {
  const raw = typeof value === 'string' ? value.trim() : value;
  if ((raw === '' || raw === null || raw === undefined) && fallback !== undefined) return fallback;
  if (raw === '' || raw === null || raw === undefined || typeof raw === 'boolean' || !Number.isFinite(Number(raw))) {
    throw new XiaoNianError('YCY_FEATURE_INVALID_NUMBER', `${field} 必须是有限数字`, 400, { field });
  }
  return Math.max(min, Math.min(max, Number(raw)));
}

function integer(value, field, limits) {
  return Math.round(finite(value, field, limits));
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null || value === '' ? [] : [value];
}

function cleanTags(value) {
  return [...new Set(toArray(value).map((item) => cleanString(item, '', 48)).filter(Boolean))].slice(0, 16);
}

function assertNoSecrets(value, path = 'input', depth = 0) {
  if (depth > 8) throw new XiaoNianError('YCY_FEATURE_INPUT_TOO_DEEP', 'YCY 功能输入嵌套过深', 400, { path });
  if (typeof value === 'string') {
    if (Buffer.byteLength(value, 'utf8') > MAX_SCAN_STRING_BYTES) {
      throw new XiaoNianError('YCY_FEATURE_INPUT_TOO_LARGE', 'YCY 功能输入字符串过大', 413, { path, maxBytes: MAX_SCAN_STRING_BYTES });
    }
    if (SECRET_VALUE_RE.test(value)) throw new XiaoNianError('YCY_SECRET_VALUE_REJECTED', 'YCY 导入拒绝包含密钥形态的值', 400, { path });
    if (/localhost\.run|ngrok|cloudflared|remote\s*tunnel/i.test(value)) {
      throw new XiaoNianError('YCY_REMOTE_TUNNEL_REJECTED', 'YCY 导入拒绝远程隧道配置', 400, { path });
    }
    return;
  }
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    if (value.length > 2048) throw new XiaoNianError('YCY_FEATURE_INPUT_TOO_LARGE', 'YCY 功能输入数组过大', 413, { path });
    value.forEach((item, index) => assertNoSecrets(item, `${path}[${index}]`, depth + 1));
    return;
  }
  const entries = Object.entries(value);
  if (entries.length > MAX_OBJECT_KEYS) {
    throw new XiaoNianError('YCY_FEATURE_INPUT_TOO_LARGE', 'YCY 功能输入字段过多', 413, { path, maxKeys: MAX_OBJECT_KEYS });
  }
  for (const [key, item] of entries) {
    if (SECRET_KEY_RE.test(key)) throw new XiaoNianError('YCY_SECRET_FIELD_REJECTED', 'YCY 导入拒绝密钥或远程隧道字段', 400, { path: `${path}.${key}` });
    assertNoSecrets(item, `${path}.${key}`, depth + 1);
  }
}

function assertKnownFields(input, allowed, code) {
  const unknown = Object.keys(input || {}).filter((key) => !allowed.has(key));
  if (unknown.length) throw new XiaoNianError(code, 'YCY 功能输入包含不支持字段', 400, { fields: unknown });
}

function normalizeChannelWeights(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const normalized = {};
  for (const [channel, value] of Object.entries(input)) {
    const key = normalizeYcyChannel(channel);
    normalized[key] = Math.round(finite(value, `channelWeights.${key}`, { min: 0, max: 100 }) * 100) / 100;
  }
  return normalized;
}

function normalizePersonaIntensity(input = {}) {
  const value = input.intensity ?? input.maxIntensity;
  if (value === undefined) return 'auto';
  const text = String(value).trim();
  if (['auto', 'low', 'medium', 'high'].includes(text)) return text;
  const numeric = finite(value, 'intensity', { min: 0, max: 100 });
  if (numeric <= 30) return 'low';
  if (numeric <= 70) return 'medium';
  return 'high';
}

function valueOrEmpty(...values) {
  for (const value of values) {
    const text = cleanString(value, '', 1000);
    if (text) return text;
  }
  return '';
}

function normalizeScriptStep(step, index) {
  if (!step || typeof step !== 'object' || Array.isArray(step)) {
    throw new XiaoNianError('YCY_PATTERN_SCRIPT_INVALID', 'YCY script steps 必须是对象数组', 400, { index });
  }
  assertNoSecrets(step, `steps[${index}]`);
  assertKnownFields(step, SCRIPT_STEP_FIELDS, 'YCY_PATTERN_SCRIPT_FIELD_UNSUPPORTED');
  const atMs = integer(step.atMs ?? step.timeMs ?? step.t ?? index * 100, `steps[${index}].atMs`, { min: 0, max: 3_600_000 });
  const normalized = { atMs };
  if (step.channel !== undefined) normalized.channel = normalizeYcyChannel(step.channel);
  if (step.speedRaw !== undefined || step.rawSpeed !== undefined || step.speed !== undefined || step.speedPercent !== undefined || step.percent !== undefined || step.value !== undefined) {
    normalized.speedRaw = normalizeYcySpeedRaw(step);
    normalized.speedPercent = ycySpeedPercentFromRaw(normalized.speedRaw);
  }
  if (step.mode !== undefined) normalized.mode = integer(step.mode, `steps[${index}].mode`, { min: 0, max: 7 });
  if (step.durationMs !== undefined) normalized.durationMs = integer(step.durationMs, `steps[${index}].durationMs`, { min: 50, max: 30_000 });
  if (normalized.speedRaw === undefined && normalized.mode === undefined) {
    throw new XiaoNianError('YCY_PATTERN_SCRIPT_EMPTY_STEP', 'YCY script step 至少需要 speed 或 mode', 400, { index });
  }
  return normalized;
}

function intensityPercent(input = {}, fallback = 50) {
  if (input.speedRaw !== undefined || input.rawSpeed !== undefined || input.speed !== undefined) {
    return ycySpeedPercentFromRaw(normalizeYcySpeedRaw(input));
  }
  if (input.speedPercent !== undefined || input.percent !== undefined || input.value !== undefined || input.intensity !== undefined) {
    return normalizeYcyScore(input.speedPercent ?? input.percent ?? input.value ?? input.intensity, 'intensity');
  }
  return normalizeYcyScore(fallback, 'intensity');
}

function patternSamples(type, input = {}) {
  if (type === 'script') {
    if (input.script !== undefined) {
      throw new XiaoNianError('YCY_PATTERN_SCRIPT_EXECUTABLE_REJECTED', 'YCY script 只接受声明式 steps，不接受可执行脚本文本', 400);
    }
    if (!Array.isArray(input.steps) || input.steps.length < 2 || input.steps.length > 96) {
      throw new XiaoNianError('YCY_PATTERN_SCRIPT_INVALID', 'YCY script 只接受 2 到 96 个声明式 steps', 400);
    }
    return input.steps.map((step, index) => normalizeScriptStep(step, index).speedPercent ?? 0);
  }
  const points = integer(input.points ?? 32, 'points', { min: 8, max: 96 });
  const max = intensityPercent(input, 55);
  return Array.from({ length: points }, (_, index) => {
    const t = points <= 1 ? 0 : index / (points - 1);
    if (type === 'wave') return Math.round(max * (0.35 + 0.65 * ((Math.sin(t * Math.PI * 2) + 1) / 2)));
    if (type === 'pulse') return index % 2 === 0 ? 0 : Math.round(max);
    if (type === 'escalate') return Math.round(max * t);
    if (type === 'random') return Math.round(max * (((index * 37) % 100) / 100));
    if (type === 'combo') return Math.round(max * ([0, 0.8, 0.25, 1, 0.35, 0.6][index % 6]));
    return Math.round(max * 0.5);
  });
}

function normalizeRecordingEvents(input = {}) {
  const events = input.events ?? input.steps;
  if (!Array.isArray(events) || events.length < 2 || events.length > 512) {
    throw new XiaoNianError('YCY_RECORDING_EVENTS_INVALID', 'YCY 录制需要 2 到 512 个事件', 400);
  }
  return events.map((event, index) => normalizeScriptStep(event, index))
    .sort((left, right) => left.atMs - right.atMs)
    .map((event, index) => ({ ...event, index }));
}

function dimensionsFromInput(input = {}) {
  const nested = input.dimensions && typeof input.dimensions === 'object' && !Array.isArray(input.dimensions)
    ? input.dimensions
    : {};
  const dimensions = { ...nested };
  for (const key of YCY_VOICE_DIMENSIONS) if (input[key] !== undefined) dimensions[key] = input[key];
  return normalizeYcyVoiceDimensions(dimensions);
}

function scoreFromDimensions(dimensions) {
  const values = Object.values(dimensions).map(Number).filter(Number.isFinite);
  if (!values.length) return 0;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

class YcyFeatureMapper {
  constructor({ store, personaService, waveformService, replayCompiler, audit, now = () => Date.now() } = {}) {
    if (!store || typeof store.read !== 'function' || typeof store.write !== 'function') {
      throw new TypeError('YcyFeatureMapper requires a store');
    }
    this.store = store;
    this.persona = personaService;
    this.waveforms = waveformService;
    this.replayCompiler = replayCompiler || null;
    this.audit = audit || null;
    this.now = now;
  }

  timestamp() { return new Date(this.now()).toISOString(); }

  record(feature, entry = {}) {
    this.audit?.record({ kind: 'ycy-feature-map', ok: true, feature, source: SOURCE.repository, ...entry });
  }

  importPersonality(input = {}) {
    assertNoSecrets(input);
    assertKnownFields(input, PERSONA_FIELDS, 'YCY_PERSONALITY_FIELD_UNSUPPORTED');
    const name = cleanString(input.name, '小念 YCY 模式', 40);
    const persona = valueOrEmpty(input.persona, input.description, input.prompt) || '融合 ycy-controller-public 的第一方互动人格，主动但不越过设备安全边界。';
    const style = valueOrEmpty(input.style, input.narrativeStyle) || '贴近当下反馈，简洁、拟人化，不暴露内部协议。';
    const rules = [
      ...toArray(input.rules).map((rule) => cleanString(rule, '', 240)).filter(Boolean),
      'YCY/Yokonex 设备输出只能作为结构化计划，必须经过小念安全调度器。',
      '声音寸止、音频跟随和反馈只能降低或停止风险，不能扩大安全上限。',
    ].slice(0, 12);
    const saved = this.persona.save({
      name,
      persona,
      style,
      intensity: normalizePersonaIntensity(input),
      openingLine: cleanString(input.openingLine, '', 240),
      rules: rules.length ? rules : undefined,
    });
    const mapping = {
      source: SOURCE,
      importedAt: this.timestamp(),
      sourceName: cleanString(input.sourceName, 'ycy-controller-public personality', 80),
      rhythm: clone(input.rhythm && typeof input.rhythm === 'object' && !Array.isArray(input.rhythm) ? input.rhythm : {}),
      rest: clone(input.rest && typeof input.rest === 'object' && !Array.isArray(input.rest) ? input.rest : {}),
      channelWeights: normalizeChannelWeights(input.channelWeights),
      preferredPatterns: cleanTags(input.preferredPatterns),
      persona: saved,
    };
    this.store.write('ycy_feature_personality', mapping);
    this.record('personality', { personaName: saved.name });
    return { ok: true, source: SOURCE, persona: saved, mapping };
  }

  importPattern(input = {}) {
    assertNoSecrets(input);
    assertKnownFields(input, PATTERN_FIELDS, 'YCY_PATTERN_FIELD_UNSUPPORTED');
    const type = normalizeYcyPatternType(input.pattern || input.type || 'wave');
    const samples = patternSamples(type, input);
    const channels = normalizeYcyChannelList(input.channels) || [...YCY_CHANNELS];
    const name = cleanString(input.name, `YCY ${type} pattern`, 80);
    const waveformInput = {
      id: cleanString(input.id, `ycy-pattern-${type}-${crypto.createHash('sha1').update(`${name}:${samples.join(',')}`).digest('hex').slice(0, 10)}`, 80),
      name,
      source: 'ycy-controller-public-pattern',
      brand: 'YCY/Yokonex',
      samples,
      durationMs: integer(input.durationMs ?? Math.max(500, samples.length * 80), 'durationMs', { min: 500, max: 30_000 }),
      frequencyMs: integer(input.frequencyMs ?? 80, 'frequencyMs', { min: 10, max: 1000 }),
      sourceFormat: 'ycy-pattern-v1',
      bodyParts: cleanTags(input.bodyParts || input.bodyPart),
      accessories: cleanTags(input.accessory || ['YCY/Yokonex']),
      tags: cleanTags(['YCY/Yokonex', 'pattern', type, ...cleanTags(input.tags)]),
      recommendedMaxIntensity: Math.min(35, Math.max(1, Math.round(Math.max(...samples) * 0.6))),
      previewOnly: true,
      requiresUserPreview: true,
    };
    const imported = this.waveforms.import({ waveforms: [waveformInput] });
    const waveform = imported.waveforms[0];
    const mapping = {
      ok: true,
      source: SOURCE,
      feature: 'pattern',
      patternType: type,
      channels,
      waveform,
      duplicateCount: imported.duplicateCount,
      dispatch: 'preview-required',
      outputPath: 'waveformService -> outputScheduler',
    };
    this.record('pattern', { patternType: type, waveformId: waveform.id });
    return mapping;
  }

  importRecording(input = {}) {
    assertNoSecrets(input);
    assertKnownFields(input, RECORDING_FIELDS, 'YCY_RECORDING_FIELD_UNSUPPORTED');
    const events = normalizeRecordingEvents(input);
    const speedSamples = events.filter((event) => event.speedPercent !== undefined).map((event) => event.speedPercent);
    const durationMs = integer(input.durationMs ?? Math.max(...events.map((event) => event.atMs), 500), 'durationMs', { min: 500, max: 3_600_000 });
    const recording = {
      id: cleanString(input.id, `ycy-rec-${crypto.createHash('sha1').update(JSON.stringify(events)).digest('hex').slice(0, 12)}`, 80),
      name: cleanString(input.name, 'YCY 录制回放', 80),
      source: SOURCE,
      importedAt: this.timestamp(),
      durationMs,
      tags: cleanTags(['YCY/Yokonex', 'recording', ...cleanTags(input.tags)]),
      channels: normalizeYcyChannelList(input.channels) || [...new Set(events.map((event) => event.channel).filter(Boolean))],
      events,
      dispatch: 'replay-plan-only',
      outputPath: 'future replay compiler -> outputScheduler',
    };
    const rows = this.store.read('ycy_feature_recordings', []);
    this.store.write('ycy_feature_recordings', [...(Array.isArray(rows) ? rows : []), recording].slice(-100));
    let waveform = null;
    if (speedSamples.length >= 2) {
      waveform = this.waveforms.import({
        waveforms: [{
          id: `${recording.id}-speed`,
          name: `${recording.name} speed`,
          source: 'ycy-controller-public-recording',
          brand: 'YCY/Yokonex',
          samples: speedSamples,
          durationMs: Math.min(durationMs, 30_000),
          sourceFormat: 'ycy-recording-v1',
          tags: recording.tags,
          accessories: ['YCY/Yokonex'],
          recommendedMaxIntensity: Math.min(35, Math.max(1, Math.round(Math.max(...speedSamples) * 0.6))),
          previewOnly: true,
          requiresUserPreview: true,
        }],
      }).waveforms[0];
    }
    const compiledReplay = this.replayCompiler?.compileYcyRecording(recording) || null;
    this.record('recording', {
      recordingId: recording.id,
      eventCount: events.length,
      waveformId: waveform?.id,
      replayActionCount: compiledReplay?.actionCount,
    });
    return { ok: true, source: SOURCE, recording, waveform, compiledReplay };
  }

  recordFeedback(input = {}) {
    assertNoSecrets(input);
    assertKnownFields(input, FEEDBACK_FIELDS, 'YCY_FEEDBACK_FIELD_UNSUPPORTED');
    const outcome = cleanString(input.outcome, 'neutral', 48);
    if (!FEEDBACK_OUTCOMES.has(outcome)) throw new XiaoNianError('YCY_FEEDBACK_OUTCOME_UNSUPPORTED', 'YCY 反馈结果不受支持', 400, { outcome });
    const feedback = {
      id: `ycy-fb-${crypto.randomBytes(8).toString('hex')}`,
      source: SOURCE,
      createdAt: this.timestamp(),
      outcome,
      rating: Math.round(finite(input.rating ?? 0, 'rating', { min: 0, max: 5 }) * 10) / 10,
      waveformId: cleanString(input.waveformId, '', 80),
      patternId: cleanString(input.patternId, '', 80),
      recordingId: cleanString(input.recordingId, '', 80),
      intensity: integer(input.intensity ?? 0, 'intensity', { min: 0, max: 100 }),
      note: cleanString(input.note, '', 240),
      tags: cleanTags(input.tags),
      bodyPart: cleanString(input.bodyPart, '', 48),
      accessory: cleanString(input.accessory, '', 48),
      safetyEffect: ['tooStrong', 'disliked', 'skip', 'bad'].includes(outcome) ? 'decrease-future-recommendations' : 'preference-signal-only',
    };
    const rows = this.store.read('ycy_feature_feedback', []);
    this.store.write('ycy_feature_feedback', [...(Array.isArray(rows) ? rows : []), feedback].slice(-1000));
    let waveformFeedback = null;
    if (feedback.waveformId && this.waveforms.get(feedback.waveformId)) {
      waveformFeedback = this.waveforms.recordFeedback(feedback.waveformId, feedback);
    }
    this.record('feedback', { outcome, waveformId: feedback.waveformId });
    return { ok: true, source: SOURCE, feedback, waveformFeedback };
  }

  mapVoiceClimax(input = {}) {
    assertNoSecrets(input);
    assertKnownFields(input, VOICE_FIELDS, 'YCY_VOICE_FIELD_UNSUPPORTED');
    const dimensions = dimensionsFromInput(input);
    const score = input.score === undefined ? scoreFromDimensions(dimensions) : Math.round(normalizeYcyScore(input.score, 'score'));
    const threshold = integer(input.threshold ?? 80, 'threshold', { min: 1, max: 100 });
    const holdMs = integer(input.holdMs ?? 500, 'holdMs', { min: 0, max: 600_000 });
    const sustainMs = integer(input.sustainMs ?? 0, 'sustainMs', { min: 0, max: 600_000 });
    const triggered = input.triggered === true || (score >= threshold && sustainMs >= holdMs);
    const event = {
      source: SOURCE,
      feature: 'voice-climax',
      at: this.timestamp(),
      capability: 'ycy.voiceClimax',
      action: triggered ? 'trigger' : 'update',
      input: { score, dimensions, triggered },
      threshold,
      holdMs,
      sustainMs,
      cooldownMs: integer(input.cooldownMs ?? 3000, 'cooldownMs', { min: 0, max: 600_000 }),
      safetyPlan: triggered
        ? { type: 'stop-all', reason: 'ycy-voice-climax', dispatch: 'requires-runtime.emergencyStop' }
        : { type: 'observe-only', reason: 'below-threshold' },
      dispatch: 'plan-only-no-device-write',
    };
    this.store.append('ycy_feature_events', event, 500);
    this.record('voice-climax', { triggered, score });
    return { ok: true, event };
  }

  mapAudioReactive(input = {}, { persist = true } = {}) {
    assertNoSecrets(input);
    assertKnownFields(input, AUDIO_FIELDS, 'YCY_AUDIO_FIELD_UNSUPPORTED');
    const rms = input.rms === undefined ? undefined : finite(input.rms, 'rms', { min: 0, max: 1 });
    const sensitivity = Math.round(finite(input.sensitivity ?? 1, 'sensitivity', { min: 0, max: 10 }) * 100) / 100;
    const baseIntensity = normalizeYcyScore(input.intensity ?? input.value ?? (rms === undefined ? 0 : rms * 100), 'intensity');
    const intensity = Math.round(Math.min(100, baseIntensity * sensitivity));
    const channels = normalizeYcyChannelList(input.channels) || [...YCY_CHANNELS];
    const writeHz = integer(input.writeHz ?? 10, 'writeHz', { min: 1, max: 20 });
    const durationMs = integer(input.durationMs ?? Math.max(50, Math.round(1000 / writeHz)), 'durationMs', { min: 50, max: 2000 });
    const speedRaw = Math.round((intensity / 100) * 40);
    const event = {
      source: SOURCE,
      feature: 'audio-reactive',
      at: this.timestamp(),
      capability: 'ycy.audioReactive',
      action: 'update',
      input: {
        intensity,
        channels,
        sensitivity,
        writeHz,
        attackMs: integer(input.attackMs ?? 80, 'attackMs', { min: 10, max: 5000 }),
        releaseMs: integer(input.releaseMs ?? 160, 'releaseMs', { min: 10, max: 5000 }),
      },
      suggestedOutput: intensity > 0 ? {
        capability: 'ycy.speed',
        channels,
        speedRaw,
        speedPercent: ycySpeedPercentFromRaw(speedRaw),
        durationMs,
        dispatch: 'requires-outputScheduler',
      } : null,
      dispatch: 'plan-only-no-device-write',
    };
    if (persist) {
      this.store.append('ycy_feature_events', event, 500);
      this.record('audio-reactive', { intensity, channels });
    }
    return { ok: true, event };
  }

  getRecording(id) {
    const recordingId = String(id || '').trim();
    if (!recordingId) throw new XiaoNianError('YCY_RECORDING_ID_REQUIRED', '需要 YCY 录制 ID', 400);
    const recordings = this.store.read('ycy_feature_recordings', []);
    return (Array.isArray(recordings) ? recordings : []).find((recording) => recording.id === recordingId) || null;
  }

  listMappings() {
    return {
      ok: true,
      source: SOURCE,
      patternTypes: [...YCY_PATTERN_TYPES],
      channels: [...YCY_CHANNELS],
      personality: this.store.read('ycy_feature_personality', null),
      recordings: this.store.read('ycy_feature_recordings', []).slice(-20),
      feedback: this.store.read('ycy_feature_feedback', []).slice(-20),
      events: this.store.read('ycy_feature_events', []).slice(-20),
      safety: 'YCY service mappings are plan/import/sensor artifacts. Nonzero physical output still requires outputScheduler, watchdog, consent, auto-stop and hardware readback.',
    };
  }
}

module.exports = {
  SOURCE,
  YcyFeatureMapper,
  assertNoSecrets,
  normalizeRecordingEvents,
  patternSamples,
};
