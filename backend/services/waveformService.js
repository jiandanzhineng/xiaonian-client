'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');

const MAX_SAMPLE_COUNT = 4096;
const MAX_PULSE_FILE_BYTES = 2 * 1024 * 1024;
const MAX_STORED_WAVEFORMS = 200;
const MAX_FEEDBACK_ITEMS = 1000;

const SEEDS = Object.freeze([
  { id: 'seed-breathe', name: '呼吸', source: 'built-in-seed', tags: ['舒缓'], bodyParts: ['腹部', '腰部'], accessories: ['震动'], samples: [8, 12, 18, 26, 34, 42, 34, 26, 18, 12], rating: 3.9, recommendedMaxIntensity: 28, durationMs: 3000, frequencyMs: 110 },
  { id: 'seed-pulse', name: '脉冲', source: 'built-in-seed', tags: ['节奏'], bodyParts: ['手臂', '腿部'], accessories: ['震动'], samples: [0, 42, 8, 48, 10, 54, 8, 46], rating: 4, recommendedMaxIntensity: 30, durationMs: 1800, frequencyMs: 55 },
  { id: 'seed-tide', name: '潮汐', source: 'built-in-seed', tags: ['渐进'], bodyParts: ['腹部', '腰部', '腿部'], accessories: ['震动'], samples: [4, 8, 14, 22, 34, 48, 58, 48, 34, 20, 10], rating: 3.8, recommendedMaxIntensity: 28, durationMs: 3800, frequencyMs: 90 },
  { id: 'seed-game-tick', name: '游戏短拍', source: 'built-in-seed', tags: ['游戏', '短促', '反馈'], bodyParts: ['手臂', '腿部'], accessories: ['贴片', '震动'], samples: [0, 46, 8, 0, 58, 10, 0, 42, 6, 0, 52, 8, 0, 30, 0], rating: 4, recommendedMaxIntensity: 30, durationMs: 1500, frequencyMs: 55 },
  { id: 'seed-dual-pulse', name: '双拍脉冲', source: 'built-in-seed', tags: ['节奏', '清晰', '双通道'], bodyParts: ['手臂', '腿部'], accessories: ['贴片'], samples: [0, 35, 62, 14, 0, 0, 30, 58, 12, 0, 0, 42, 70, 18, 0], rating: 3.7, recommendedMaxIntensity: 32, durationMs: 1500, frequencyMs: 70 },
]);

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function clampNumber(value, min, max, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function cleanString(value, fallback = '', max = 120) {
  const text = String(value ?? '').trim();
  return (text || fallback).slice(0, max);
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null || value === '' ? [] : [value];
}

function cleanTags(items = []) {
  return [...new Set(toArray(items).map((item) => cleanString(item, '', 48)).filter(Boolean))];
}

function normalizeSamples(input) {
  if (!Array.isArray(input)) throw new XiaoNianError('WAVEFORM_SAMPLES_REQUIRED', '波形需要采样点', 400);
  const flattened = [];
  for (const item of input) {
    if (Array.isArray(item)) flattened.push(...item);
    else flattened.push(item);
    if (flattened.length >= MAX_SAMPLE_COUNT) break;
  }
  const samples = flattened.slice(0, MAX_SAMPLE_COUNT).map((value) => {
    const raw = typeof value === 'string' ? value.trim() : value;
    if (raw === '' || typeof raw === 'boolean' || !Number.isFinite(Number(raw))) {
      throw new XiaoNianError('WAVEFORM_SAMPLE_INVALID', '波形采样点必须是有限数字', 400);
    }
    return Math.round(Math.min(100, Math.max(0, Number(raw))));
  });
  if (samples.length < 2) throw new XiaoNianError('WAVEFORM_TOO_SHORT', '波形至少需要两个采样点', 400);
  return samples;
}

function bucketSamples(samples, bucketCount = 24) {
  if (!samples.length) return Array(bucketCount).fill(0);
  return Array.from({ length: bucketCount }, (_, index) => {
    const start = Math.floor((index * samples.length) / bucketCount);
    const end = Math.max(start + 1, Math.floor(((index + 1) * samples.length) / bucketCount));
    const slice = samples.slice(start, end);
    return Math.round((slice.reduce((sum, value) => sum + value, 0) / slice.length) / 10);
  });
}

function extractFeatures(samplesInput = []) {
  const samples = normalizeSamples(samplesInput);
  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  const energy = Math.sqrt(samples.reduce((sum, value) => sum + (value / 100) ** 2, 0) / samples.length);
  let movement = 0;
  let peakCount = 0;
  let zeroCrossings = 0;
  let previousCentered = samples[0] - mean;
  for (let index = 1; index < samples.length; index += 1) {
    movement += Math.abs(samples[index] - samples[index - 1]);
    const centered = samples[index] - mean;
    if ((previousCentered < 0 && centered >= 0) || (previousCentered >= 0 && centered < 0)) zeroCrossings += 1;
    previousCentered = centered;
    if (index < samples.length - 1 && samples[index] > mean && samples[index] >= samples[index - 1] && samples[index] > samples[index + 1]) peakCount += 1;
  }
  return {
    length: samples.length,
    min,
    max,
    mean: Math.round(mean * 10) / 10,
    energy: Math.round(energy * 1000) / 1000,
    movement: Math.round((movement / Math.max(1, samples.length - 1)) * 10) / 10,
    peakCount,
    zeroCrossings,
    buckets: bucketSamples(samples),
  };
}

function normalizePlayback(input = {}, sampleCount = 0) {
  const playback = input.playback && typeof input.playback === 'object' ? input.playback : {};
  const inferredDuration = Math.max(500, Math.round(Number(sampleCount || 0) * 25));
  const durationMs = Math.round(clampNumber(input.durationMs ?? playback.durationMs, 500, 30000, inferredDuration || 3000));
  return {
    durationMs,
    frequencyMs: Math.round(clampNumber(input.frequencyMs ?? playback.frequencyMs, 10, 1000, 80)),
    sampleIntervalMs: sampleCount > 0 ? Math.round((durationMs / sampleCount) * 100) / 100 : 0,
    sourceFormat: cleanString(input.sourceFormat ?? playback.sourceFormat, 'samples-v1', 48),
  };
}

function signatureForFeatures(features = {}, playback = {}) {
  const stable = [
    features.length,
    features.min,
    features.max,
    Math.round(Number(features.mean || 0) / 5),
    Math.round(Number(features.movement || 0) / 5),
    Array.isArray(features.buckets) ? features.buckets.join('') : '',
    Math.round(Number(playback.durationMs || 0) / 250),
    Math.round(Number(playback.frequencyMs || 0) / 5),
  ].join('|');
  return crypto.createHash('sha1').update(stable).digest('hex').slice(0, 16);
}

function normalizeWaveform(input = {}) {
  const samples = normalizeSamples(input.samples || input.points || input.data || []);
  const features = extractFeatures(samples);
  const playback = normalizePlayback(input, samples.length);
  const signature = cleanString(input.signature, signatureForFeatures(features, playback), 40);
  const labels = input.labels && typeof input.labels === 'object' ? input.labels : {};
  const bodyParts = cleanTags([input.bodyPart, ...toArray(input.bodyParts), ...toArray(labels.bodyParts)]);
  const accessories = cleanTags([input.accessory, ...toArray(input.accessories), ...toArray(labels.accessories)]);
  const moodTags = cleanTags(input.moodTags || input.tags || labels.moodTags || []);
  const safety = input.safety && typeof input.safety === 'object' ? input.safety : {};
  const normalized = {
    id: cleanString(input.id, `wf-${signature}`, 80).replace(/[^a-zA-Z0-9:_-]+/g, '-'),
    name: cleanString(input.name, `波形 ${signature.slice(0, 6)}`, 80),
    source: cleanString(input.source, 'manual', 60),
    brand: cleanString(input.brand, '', 60),
    samples,
    features,
    playback,
    signature,
    labels: {
      bodyParts,
      accessories,
      moodTags,
      rating: Math.round(clampNumber(input.rating ?? labels.rating, 0, 5, 0) * 10) / 10,
      userMarked: Boolean(input.userMarked || labels.userMarked),
    },
    safety: {
      previewOnly: input.previewOnly !== false && safety.previewOnly !== false,
      recommendedMaxIntensity: Math.round(clampNumber(input.recommendedMaxIntensity ?? safety.recommendedMaxIntensity, 1, 60, 30)),
      requiresUserPreview: input.requiresUserPreview !== false && safety.requiresUserPreview !== false,
    },
    updatedAt: input.updatedAt || new Date().toISOString(),
  };
  return {
    ...normalized,
    tags: clone(moodTags),
    previewOnly: normalized.safety.previewOnly,
  };
}

function dedupeWaveforms(waveforms = []) {
  const groups = new Map();
  for (const input of Array.isArray(waveforms) ? waveforms : []) {
    const waveform = normalizeWaveform(input);
    const existing = groups.get(waveform.signature);
    if (!existing) {
      groups.set(waveform.signature, { canonical: waveform, duplicates: [] });
      continue;
    }
    existing.duplicates.push(waveform);
    if ((waveform.labels.userMarked && !existing.canonical.labels.userMarked)
      || waveform.labels.rating > existing.canonical.labels.rating) existing.canonical = waveform;
  }
  return {
    uniqueWaveforms: [...groups.values()].map((group) => group.canonical),
    duplicates: [...groups.values()].flatMap((group) => group.duplicates),
    duplicateCount: [...groups.values()].reduce((count, group) => count + group.duplicates.length, 0),
  };
}

function normalizeFeedback(input = {}) {
  return {
    id: cleanString(input.id, `fb-${crypto.randomBytes(8).toString('hex')}`, 80).replace(/[^a-zA-Z0-9:_-]+/g, '-'),
    waveformId: cleanString(input.waveformId || input.id, '', 80).replace(/[^a-zA-Z0-9:_-]+/g, '-'),
    rating: Math.round(clampNumber(input.rating, 0, 5, 0) * 10) / 10,
    outcome: cleanString(input.outcome, 'rated', 48),
    bodyPart: cleanString(input.bodyPart, '', 48),
    accessory: cleanString(input.accessory, '', 48),
    tags: cleanTags(input.tags || []),
    intensity: Math.round(clampNumber(input.intensity, 0, 100, 0)),
    note: cleanString(input.note, '', 240),
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

function summarizeFeedback(feedback = []) {
  const groups = new Map();
  for (const input of feedback) {
    const item = normalizeFeedback(input);
    if (!item.waveformId) continue;
    const group = groups.get(item.waveformId) || { waveformId: item.waveformId, count: 0, ratingTotal: 0, averageRating: 0, liked: 0, disliked: 0, tooStrong: 0, tooWeak: 0, tags: [], bodyParts: [], accessories: [] };
    group.count += 1;
    group.ratingTotal += item.rating;
    if (['liked', 'good', 'fit'].includes(item.outcome)) group.liked += 1;
    if (['disliked', 'skip', 'bad'].includes(item.outcome)) group.disliked += 1;
    if (item.outcome === 'tooStrong') group.tooStrong += 1;
    if (item.outcome === 'tooWeak') group.tooWeak += 1;
    group.tags = cleanTags([...group.tags, ...item.tags]);
    group.bodyParts = cleanTags([...group.bodyParts, item.bodyPart]);
    group.accessories = cleanTags([...group.accessories, item.accessory]);
    group.averageRating = Math.round((group.ratingTotal / group.count) * 10) / 10;
    groups.set(item.waveformId, group);
  }
  return [...groups.values()].map(({ ratingTotal, ...group }) => group);
}

function scoreWaveform(waveform, { bodyPart = '', accessory = '', tags = [], feedback } = {}) {
  const labels = waveform.labels || {};
  const lower = (items) => cleanTags(items).map((item) => item.toLowerCase());
  const bodyScore = bodyPart && lower(labels.bodyParts).includes(String(bodyPart).toLowerCase()) ? 45 : 0;
  const accessoryScore = accessory && lower(labels.accessories).includes(String(accessory).toLowerCase()) ? 28 : 0;
  const wanted = lower(tags);
  const tagScore = wanted.filter((tag) => lower(labels.moodTags).includes(tag)).length * 10;
  const ratingScore = Number(labels.rating || 0) * 6;
  const feedbackScore = feedback
    ? (Number(feedback.averageRating || 0) * 8) + (Number(feedback.liked || 0) * 4) - (Number(feedback.disliked || 0) * 8) - (Number(feedback.tooStrong || 0) * 5)
    : 0;
  const smoothnessPenalty = Math.max(0, Number(waveform.features?.movement || 0) - 40) * 0.25;
  return Math.round((bodyScore + accessoryScore + tagScore + ratingScore + feedbackScore - smoothnessPenalty) * 10) / 10;
}

function parseDungeonLabPulse(content, input = {}) {
  const text = String(content || '').trim();
  const bytes = Buffer.byteLength(text, 'utf8');
  if (!text) throw new XiaoNianError('WAVEFORM_PULSE_FILE_EMPTY', '波形文件为空', 400);
  if (bytes > MAX_PULSE_FILE_BYTES) throw new XiaoNianError('WAVEFORM_PULSE_FILE_TOO_LARGE', '波形文件超过 2MB 限制', 413);
  if (!/^Dungeonlab\+pulse:/i.test(text)) throw new XiaoNianError('WAVEFORM_PULSE_FORMAT_INVALID', '不是有效的 DungeonLab .pulse 波形文件', 400);
  const samples = [];
  for (const section of text.slice(text.indexOf(':') + 1).split('+section+')) {
    const slashIndex = section.indexOf('/');
    if (slashIndex < 0) continue;
    for (const token of section.slice(slashIndex + 1).split(',')) {
      const raw = token.trim().split('-', 1)[0];
      if (!raw) continue;
      const value = Number(raw);
      if (Number.isFinite(value)) samples.push(Math.round(clampNumber(value, 0, 100, 0)));
      if (samples.length >= MAX_SAMPLE_COUNT) break;
    }
    if (samples.length >= MAX_SAMPLE_COUNT) break;
  }
  if (samples.length < 2) throw new XiaoNianError('WAVEFORM_PULSE_SAMPLES_MISSING', '波形文件中没有足够的采样点', 400);
  return normalizeWaveform({
    ...input,
    name: cleanString(input.name, '导入波形', 80),
    source: 'dglab-pulse-import',
    brand: 'DG-Lab',
    samples,
    durationMs: samples.length * 25,
    sourceFormat: 'dungeonlab-pulse',
    recommendedMaxIntensity: clampNumber(input.recommendedMaxIntensity, 1, 35, 15),
    previewOnly: true,
    requiresUserPreview: true,
  });
}

class WaveformService {
  constructor({ store, outputScheduler, settings, setTimeoutFn = setTimeout, clearTimeoutFn = clearTimeout } = {}) {
    this.store = store;
    this.output = outputScheduler;
    this.settings = settings;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.playbacks = new Map();
  }

  stored() {
    const stored = this.store.read('waveforms', []);
    return Array.isArray(stored) ? stored.map(normalizeWaveform) : [];
  }

  write(waveforms) {
    const normalized = dedupeWaveforms(waveforms).uniqueWaveforms.slice(-MAX_STORED_WAVEFORMS);
    this.store.write('waveforms', normalized);
    return normalized;
  }

  feedbackItems() {
    const stored = this.store.read('waveform_feedback', []);
    return Array.isArray(stored) ? stored.map(normalizeFeedback) : [];
  }

  list({ query = '', bodyPart = '', accessory = '', tags = [], limit } = {}) {
    const combined = dedupeWaveforms([...SEEDS, ...this.stored()]).uniqueWaveforms;
    const text = cleanString(query, '', 120).toLowerCase();
    const wantedTags = cleanTags(tags).map((tag) => tag.toLowerCase());
    const summaries = new Map(summarizeFeedback(this.feedbackItems()).map((item) => [item.waveformId, item]));
    const matched = combined.filter((waveform) => {
      const labels = waveform.labels || {};
      const bodyOk = !bodyPart || labels.bodyParts.map((item) => item.toLowerCase()).includes(String(bodyPart).toLowerCase());
      const accessoryOk = !accessory || labels.accessories.map((item) => item.toLowerCase()).includes(String(accessory).toLowerCase());
      const moodTags = labels.moodTags.map((item) => item.toLowerCase());
      const tagsOk = !wantedTags.length || wantedTags.some((tag) => moodTags.includes(tag));
      const haystack = [waveform.id, waveform.name, waveform.source, waveform.brand, ...labels.bodyParts, ...labels.accessories, ...labels.moodTags].join(' ').toLowerCase();
      return bodyOk && accessoryOk && tagsOk && (!text || haystack.includes(text));
    }).map((waveform) => ({ ...waveform, feedback: summaries.get(waveform.id) || null, score: scoreWaveform(waveform, { bodyPart, accessory, tags, feedback: summaries.get(waveform.id) }) }));
    matched.sort((left, right) => right.score - left.score || right.labels.rating - left.labels.rating || left.name.localeCompare(right.name));
    const boundedLimit = limit === undefined ? matched.length : Math.round(clampNumber(limit, 1, 50, 12));
    return matched.slice(0, boundedLimit);
  }

  get(id) {
    return this.list().find((row) => row.id === String(id)) || null;
  }

  import(input = {}) {
    const items = Array.isArray(input.waveforms) ? input.waveforms : [input];
    const normalized = items.map(normalizeWaveform);
    const merged = dedupeWaveforms([...this.stored(), ...normalized]);
    const saved = this.write(merged.uniqueWaveforms);
    const bySignature = new Map(saved.map((waveform) => [waveform.signature, waveform]));
    return {
      ok: true,
      imported: normalized.length,
      duplicateCount: merged.duplicateCount,
      waveforms: normalized.map((waveform) => bySignature.get(waveform.signature) || waveform),
    };
  }

  importPulse(input = {}) {
    const waveform = parseDungeonLabPulse(input.content, input);
    const imported = this.import({ waveforms: [waveform] });
    return { ...imported, waveform: imported.waveforms[0] };
  }

  recommend(input = {}) {
    return { ok: true, recommendations: this.list({ ...input, limit: input.limit || 6 }) };
  }

  recordFeedback(id, input = {}) {
    const waveform = this.get(id);
    if (!waveform) throw new XiaoNianError('WAVEFORM_NOT_FOUND', '未找到波形', 404);
    const feedback = normalizeFeedback({ ...input, waveformId: waveform.id });
    const items = [...this.feedbackItems(), feedback].slice(-MAX_FEEDBACK_ITEMS);
    this.store.write('waveform_feedback', items);
    return { ok: true, feedback, summary: summarizeFeedback(items).find((item) => item.waveformId === waveform.id) || null };
  }

  label(id, patch = {}) {
    const stored = this.stored();
    const index = stored.findIndex((waveform) => waveform.id === String(id));
    if (index < 0) throw new XiaoNianError('WAVEFORM_NOT_FOUND', '只有已保存的自定义波形可以修改标签', 404);
    const current = stored[index];
    stored[index] = normalizeWaveform({
      ...current,
      bodyParts: cleanTags([...(current.labels.bodyParts || []), ...toArray(patch.bodyParts), patch.bodyPart]),
      accessories: cleanTags([...(current.labels.accessories || []), ...toArray(patch.accessories), patch.accessory]),
      tags: cleanTags([...(current.labels.moodTags || []), ...toArray(patch.tags)]),
      rating: patch.rating ?? current.labels.rating,
      userMarked: true,
      updatedAt: new Date().toISOString(),
    });
    const saved = this.write(stored);
    return { ok: true, waveform: saved.find((waveform) => waveform.id === stored[index].id) || stored[index] };
  }

  draft(input = {}) {
    const prompt = cleanString(input.prompt, '小念波形', 200);
    const points = Math.max(8, Math.min(96, Number(input.points) || 32));
    const intensity = Math.max(5, Math.min(60, Number(input.intensity) || 28));
    const durationMs = Math.round(clampNumber(input.durationMs, 1000, 30000, Math.max(1000, points * 80)));
    const phase = crypto.createHash('sha1').update(prompt).digest()[0] / 255 * Math.PI;
    const samples = Array.from({ length: points }, (_, index) => {
      const t = index / Math.max(1, points - 1);
      return Math.round(intensity * (0.3 + 0.5 * (Math.sin(t * Math.PI * 4 + phase) * 0.5 + 0.5)));
    });
    return normalizeWaveform({
      ...input,
      id: input.id || `draft-${crypto.createHash('sha1').update(`${prompt}:${points}:${intensity}`).digest('hex').slice(0, 12)}`,
      name: input.name || '小念候选波形',
      source: 'xiaonian-draft',
      sourceFormat: 'xiaonian-generated-v1',
      durationMs,
      samples,
      tags: input.tags || ['候选'],
      recommendedMaxIntensity: Math.min(35, intensity),
    });
  }

  async play(id, input = {}) {
    if (input.previewConfirmed !== true) throw new XiaoNianError('WAVEFORM_PREVIEW_REQUIRED', '请先预览并确认波形', 403);
    const waveform = this.get(id);
    if (!waveform) throw new XiaoNianError('WAVEFORM_NOT_FOUND', '未找到波形', 404);
    const config = this.settings.get();
    const requestedDuration = Number(input.durationMs ?? waveform.playback.durationMs);
    const durationMs = Math.min(config.maxDurationMs, Math.max(config.minDurationMs, Number.isFinite(requestedDuration) ? Math.round(requestedDuration) : waveform.playback.durationMs));
    const requestedIntensity = Number(input.intensity ?? waveform.safety.recommendedMaxIntensity);
    const intensity = Math.min(config.strengthMax, Math.max(1, Math.round(Number.isFinite(requestedIntensity) ? requestedIntensity : Math.min(30, config.strengthMax))));
    const scale = intensity / 100;
    const samples = waveform.samples.length > 40
      ? Array.from({ length: 40 }, (_, index) => waveform.samples[Math.floor(index * waveform.samples.length / 40)])
      : waveform.samples;
    const first = Math.max(1, Math.round(samples[0] * scale));
    const started = await this.output.start({ deviceId: input.deviceId, capability: 'strength', value: first, durationMs, source: 'waveform' });
    const playbackId = `play-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const timers = [];
    samples.slice(1).forEach((sample, index) => {
      const timer = this.setTimeoutFn(() => {
        if (!this.playbacks.has(playbackId)) return;
        void this.output.updateActive({ deviceId: started.deviceId, capability: 'strength', value: Math.round(sample * scale), scheduleId: started.scheduleId, source: 'waveform' }).catch(() => {});
      }, Math.round(((index + 1) * durationMs) / samples.length));
      timer?.unref?.();
      timers.push(timer);
    });
    const finalTimer = this.setTimeoutFn(() => {
      this.playbacks.delete(playbackId);
      void this.output.stop({ deviceId: started.deviceId, capability: 'strength', source: 'waveform-stop', expectedGeneration: started.scheduleId }).catch(() => {});
    }, durationMs);
    finalTimer?.unref?.();
    timers.push(finalTimer);
    this.playbacks.set(playbackId, { playbackId, waveformId: id, deviceId: started.deviceId, scheduleId: started.scheduleId, timers });
    return { ok: true, playbackId, waveformId: id, deviceId: started.deviceId, durationMs, intensity, playback: clone(waveform.playback), orchestration: 'generic-strength-samples' };
  }

  async stop(playbackId) {
    const playback = this.playbacks.get(String(playbackId));
    if (!playback) return { ok: true, stale: true };
    this.playbacks.delete(String(playbackId));
    for (const timer of playback.timers) this.clearTimeoutFn(timer);
    return this.output.stop({ deviceId: playback.deviceId, capability: 'strength', source: 'waveform-stop', expectedGeneration: playback.scheduleId });
  }

  shutdown() {
    for (const playback of this.playbacks.values()) for (const timer of playback.timers) this.clearTimeoutFn(timer);
    this.playbacks.clear();
  }
}

module.exports = {
  MAX_PULSE_FILE_BYTES,
  SEEDS,
  WaveformService,
  dedupeWaveforms,
  extractFeatures,
  normalizeSamples,
  normalizeWaveform,
  parseDungeonLabPulse,
  signatureForFeatures,
};
