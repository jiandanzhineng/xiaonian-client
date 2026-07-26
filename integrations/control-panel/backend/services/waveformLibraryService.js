'use strict';

const crypto = require('crypto');
const fileStorage = require('../utils/fileStorage');

const STORAGE_KEY = 'waveform-library';
const FEEDBACK_STORAGE_KEY = 'waveform-feedback';
const MAX_SAMPLE_COUNT = 4096;
const MAX_PULSE_FILE_BYTES = 2 * 1024 * 1024;

const SEED_WAVEFORMS = [
  {
    id: 'seed-soft-ramp',
    name: '平滑爬升',
    source: 'built-in-seed',
    samples: [0, 4, 9, 14, 20, 27, 35, 43, 50, 55, 58, 55, 47, 38, 28, 18, 10, 4, 0],
    bodyParts: ['手臂', '腿部'],
    accessories: ['贴片'],
    tags: ['轻柔', '入门', '长线'],
    rating: 3.8,
    recommendedMaxIntensity: 24,
    durationMs: 3800,
    frequencyMs: 90,
  },
  {
    id: 'seed-game-tick',
    name: '游戏短拍',
    source: 'built-in-seed',
    samples: [0, 46, 8, 0, 58, 10, 0, 42, 6, 0, 52, 8, 0, 30, 0],
    bodyParts: ['手臂', '腿部'],
    accessories: ['贴片', '震动'],
    tags: ['游戏', '短促', '反馈'],
    rating: 4,
    recommendedMaxIntensity: 30,
    durationMs: 1500,
    frequencyMs: 55,
  },
  {
    id: 'seed-breath-wave',
    name: '呼吸波',
    source: 'built-in-seed',
    samples: [8, 12, 18, 28, 38, 46, 52, 48, 40, 30, 20, 12, 8, 12, 20, 32, 45, 56, 50, 36, 22, 12],
    bodyParts: ['腹部', '腰部', '腿部'],
    accessories: ['贴片'],
    tags: ['陪读', '观影', '氛围'],
    rating: 3.9,
    recommendedMaxIntensity: 28,
    durationMs: 4400,
    frequencyMs: 110,
  },
  {
    id: 'seed-dual-pulse',
    name: '双拍脉冲',
    source: 'built-in-seed',
    samples: [0, 35, 62, 14, 0, 0, 30, 58, 12, 0, 0, 42, 70, 18, 0],
    bodyParts: ['手臂', '腿部'],
    accessories: ['贴片'],
    tags: ['节奏', '清晰', '双通道'],
    rating: 3.7,
    recommendedMaxIntensity: 32,
    durationMs: 1500,
    frequencyMs: 70,
  },
];

function clampNumber(value, min, max, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function cleanString(value, fallback = '', max = 120) {
  const text = String(value ?? '').trim();
  return (text || fallback).slice(0, max);
}

function cleanTags(items = []) {
  if (!Array.isArray(items)) return [];
  return [...new Set(items.map((item) => cleanString(item, '', 48)).filter(Boolean))];
}

function toArray(value) {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null || value === '' ? [] : [value];
}

function flattenSamples(input) {
  const source = Array.isArray(input) ? input : [];
  const flat = [];
  for (const item of source) {
    if (Array.isArray(item)) {
      for (const nested of item) flat.push(nested);
    } else {
      flat.push(item);
    }
  }
  return flat.slice(0, MAX_SAMPLE_COUNT).map((item) => clampNumber(item, 0, 100, 0));
}

function bucketSamples(samples, bucketCount = 24) {
  if (!samples.length) return Array(bucketCount).fill(0);
  const buckets = [];
  for (let i = 0; i < bucketCount; i += 1) {
    const start = Math.floor((i * samples.length) / bucketCount);
    const end = Math.max(start + 1, Math.floor(((i + 1) * samples.length) / bucketCount));
    const slice = samples.slice(start, end);
    const mean = slice.reduce((sum, value) => sum + value, 0) / slice.length;
    buckets.push(Math.round(mean / 10));
  }
  return buckets;
}

function extractFeatures(samplesInput = []) {
  const samples = flattenSamples(samplesInput);
  if (!samples.length) {
    return {
      length: 0,
      min: 0,
      max: 0,
      mean: 0,
      energy: 0,
      movement: 0,
      peakCount: 0,
      zeroCrossings: 0,
      buckets: bucketSamples([]),
    };
  }

  const min = Math.min(...samples);
  const max = Math.max(...samples);
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  const energy = Math.sqrt(samples.reduce((sum, value) => sum + (value / 100) ** 2, 0) / samples.length);
  let movement = 0;
  let peakCount = 0;
  let zeroCrossings = 0;
  let prevCentered = samples[0] - mean;
  for (let i = 1; i < samples.length; i += 1) {
    movement += Math.abs(samples[i] - samples[i - 1]);
    const centered = samples[i] - mean;
    if ((prevCentered < 0 && centered >= 0) || (prevCentered >= 0 && centered < 0)) zeroCrossings += 1;
    prevCentered = centered;
    if (i < samples.length - 1 && samples[i] > mean && samples[i] >= samples[i - 1] && samples[i] > samples[i + 1]) {
      peakCount += 1;
    }
  }

  return {
    length: samples.length,
    min: Math.round(min),
    max: Math.round(max),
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
  const durationMs = clampNumber(
    input.durationMs ?? playback.durationMs,
    500,
    30000,
    inferredDuration || 3000,
  );
  return {
    durationMs: Math.round(durationMs),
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
  const samples = flattenSamples(input.samples || input.points || input.data || []);
  const features = extractFeatures(samples);
  const playback = normalizePlayback(input, samples.length);
  const signature = input.signature || signatureForFeatures(features, playback);
  const id = cleanString(input.id, `wf_${signature}`, 80).replace(/[^a-zA-Z0-9:_-]+/g, '-');
  const existingLabels = input.labels && typeof input.labels === 'object' ? input.labels : {};
  const bodyParts = cleanTags([input.bodyPart, ...toArray(input.bodyParts), ...toArray(existingLabels.bodyParts)]);
  const accessories = cleanTags([input.accessory, ...toArray(input.accessories), ...toArray(existingLabels.accessories)]);
  const moodTags = cleanTags(input.moodTags || input.tags || existingLabels.moodTags || []);

  return {
    id,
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
      rating: clampNumber(input.rating ?? input.labels?.rating, 0, 5, 0),
      userMarked: Boolean(input.userMarked || input.labels?.userMarked),
    },
    safety: {
      previewOnly: input.previewOnly !== false,
      recommendedMaxIntensity: clampNumber(input.recommendedMaxIntensity, 1, 60, 30),
      requiresUserPreview: input.requiresUserPreview !== false,
    },
    updatedAt: input.updatedAt || new Date().toISOString(),
  };
}

function dedupeWaveforms(waveforms = []) {
  const groups = new Map();
  for (const item of Array.isArray(waveforms) ? waveforms : []) {
    const waveform = normalizeWaveform(item);
    const existing = groups.get(waveform.signature);
    if (!existing) {
      groups.set(waveform.signature, { canonical: waveform, duplicates: [] });
      continue;
    }
    existing.duplicates.push(waveform);
    if (waveform.labels.userMarked && !existing.canonical.labels.userMarked) {
      existing.canonical = waveform;
    } else if (waveform.labels.rating > existing.canonical.labels.rating) {
      existing.canonical = waveform;
    }
  }
  const uniqueWaveforms = Array.from(groups.values()).map((group) => group.canonical);
  const duplicates = Array.from(groups.values()).flatMap((group) => group.duplicates);
  return { uniqueWaveforms, duplicates, duplicateCount: duplicates.length };
}

function readLibrary() {
  try {
    const raw = fileStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.waveforms) ? parsed.waveforms.map(normalizeWaveform) : [];
  } catch (_) {
    return [];
  }
}

function getSeedWaveforms() {
  return SEED_WAVEFORMS.map((waveform) => normalizeWaveform({
    ...waveform,
    previewOnly: true,
    requiresUserPreview: true,
  }));
}

function readFeedback() {
  try {
    const raw = fileStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed?.feedback) ? parsed.feedback.map(normalizeFeedback) : [];
  } catch (_) {
    return [];
  }
}

function writeFeedback(feedback = []) {
  const normalized = (Array.isArray(feedback) ? feedback : []).map(normalizeFeedback);
  fileStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify({ feedback: normalized, updatedAt: new Date().toISOString() }, null, 2));
  return normalized;
}

function normalizeFeedback(input = {}) {
  return {
    id: cleanString(input.id, `fb_${crypto.randomBytes(8).toString('hex')}`, 80).replace(/[^a-zA-Z0-9:_-]+/g, '-'),
    waveformId: cleanString(input.waveformId || input.id, '', 80).replace(/[^a-zA-Z0-9:_-]+/g, '-'),
    rating: clampNumber(input.rating, 0, 5, 0),
    outcome: cleanString(input.outcome, 'rated', 48),
    bodyPart: cleanString(input.bodyPart, '', 48),
    accessory: cleanString(input.accessory, '', 48),
    tags: cleanTags(input.tags || []),
    intensity: clampNumber(input.intensity, 0, 100, 0),
    note: cleanString(input.note, '', 240),
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

function feedbackSummary(feedback = readFeedback()) {
  const groups = new Map();
  for (const item of Array.isArray(feedback) ? feedback : []) {
    const normalized = normalizeFeedback(item);
    if (!normalized.waveformId) continue;
    const group = groups.get(normalized.waveformId) || {
      waveformId: normalized.waveformId,
      count: 0,
      averageRating: 0,
      ratingTotal: 0,
      liked: 0,
      disliked: 0,
      tooStrong: 0,
      tooWeak: 0,
      tags: [],
      bodyParts: [],
      accessories: [],
    };
    group.count += 1;
    group.ratingTotal += normalized.rating;
    if (['liked', 'good', 'fit'].includes(normalized.outcome)) group.liked += 1;
    if (['disliked', 'skip', 'bad'].includes(normalized.outcome)) group.disliked += 1;
    if (normalized.outcome === 'tooStrong') group.tooStrong += 1;
    if (normalized.outcome === 'tooWeak') group.tooWeak += 1;
    group.tags = cleanTags([...group.tags, ...normalized.tags]);
    group.bodyParts = cleanTags([...group.bodyParts, normalized.bodyPart]);
    group.accessories = cleanTags([...group.accessories, normalized.accessory]);
    group.averageRating = Math.round((group.ratingTotal / group.count) * 10) / 10;
    groups.set(normalized.waveformId, group);
  }
  return Array.from(groups.values()).map(({ ratingTotal, ...group }) => group);
}

function writeLibrary(waveforms = []) {
  const { uniqueWaveforms } = dedupeWaveforms(waveforms);
  fileStorage.setItem(STORAGE_KEY, JSON.stringify({ waveforms: uniqueWaveforms, updatedAt: new Date().toISOString() }, null, 2));
  return uniqueWaveforms;
}

function importWaveforms(waveforms = []) {
  const current = readLibrary();
  const merged = [...current, ...(Array.isArray(waveforms) ? waveforms : [])];
  const result = dedupeWaveforms(merged);
  writeLibrary(result.uniqueWaveforms);
  return { ok: true, imported: Array.isArray(waveforms) ? waveforms.length : 0, ...result };
}

function scoreWaveform(waveform, context = {}) {
  const bodyPart = cleanString(context.bodyPart, '', 48).toLowerCase();
  const accessory = cleanString(context.accessory, '', 48).toLowerCase();
  const preferredTags = cleanTags(context.tags || []).map((tag) => tag.toLowerCase());
  const labels = waveform.labels || {};
  const bodyScore = bodyPart && labels.bodyParts?.map((tag) => tag.toLowerCase()).includes(bodyPart) ? 45 : 0;
  const accessoryScore = accessory && labels.accessories?.map((tag) => tag.toLowerCase()).includes(accessory) ? 28 : 0;
  const tagScore = preferredTags.filter((tag) => labels.moodTags?.map((item) => item.toLowerCase()).includes(tag)).length * 10;
  const ratingScore = Number(labels.rating || 0) * 6;
  const feedback = context.feedbackById?.get?.(waveform.id) || null;
  const feedbackScore = feedback
    ? (Number(feedback.averageRating || 0) * 8) + (Number(feedback.liked || 0) * 4) - (Number(feedback.disliked || 0) * 8) - (Number(feedback.tooStrong || 0) * 5)
    : 0;
  const smoothnessPenalty = Math.max(0, Number(waveform.features?.movement || 0) - 40) * 0.25;
  const score = bodyScore + accessoryScore + tagScore + ratingScore + feedbackScore - smoothnessPenalty;
  return Math.round(score * 10) / 10;
}

function collectWaveforms({ waveforms, includeSeeds = true } = {}) {
  const userWaveforms = Array.isArray(waveforms) ? waveforms : readLibrary();
  const seedWaveforms = includeSeeds ? getSeedWaveforms() : [];
  return dedupeWaveforms([...seedWaveforms, ...userWaveforms]).uniqueWaveforms;
}

function getWaveformById(id, { includeSeeds = true } = {}) {
  const targetId = cleanString(id, '', 80);
  if (!targetId) return null;
  return collectWaveforms({ includeSeeds }).find((waveform) => waveform.id === targetId) || null;
}

function recommendWaveforms({ waveforms, bodyPart = '', accessory = '', tags = [], limit = 6, includeSeeds = true, feedback } = {}) {
  const normalized = collectWaveforms({ waveforms, includeSeeds });
  const summaries = feedbackSummary(feedback === undefined ? readFeedback() : feedback);
  const feedbackById = new Map(summaries.map((item) => [item.waveformId, item]));
  const ranked = normalized
    .map((waveform) => ({
      ...waveform,
      feedback: feedbackById.get(waveform.id) || null,
      score: scoreWaveform(waveform, { bodyPart, accessory, tags, feedbackById }),
    }))
    .sort((a, b) => b.score - a.score || b.labels.rating - a.labels.rating || a.name.localeCompare(b.name))
    .slice(0, clampNumber(limit, 1, 20, 6));
  return { ok: true, recommendations: ranked };
}

function normalizedLabelList(items = []) {
  return (Array.isArray(items) ? items : [])
    .map((item) => String(item || '').trim().toLowerCase())
    .filter(Boolean);
}

function hasLabel(items = [], value = '') {
  const needle = String(value || '').trim().toLowerCase();
  if (!needle) return true;
  return normalizedLabelList(items).includes(needle);
}

function searchWaveforms({ query = '', waveforms, bodyPart = '', accessory = '', tags = [], limit = 12, includeSeeds = true, feedback } = {}) {
  const text = cleanString(query, '', 120).toLowerCase();
  const wantedTags = cleanTags(tags).map((tag) => tag.toLowerCase());
  const all = collectWaveforms({ waveforms, includeSeeds });
  const matched = all.filter((waveform) => {
    const labels = waveform.labels || {};
    const haystack = [
      waveform.id,
      waveform.name,
      waveform.source,
      waveform.brand,
      ...(labels.bodyParts || []),
      ...(labels.accessories || []),
      ...(labels.moodTags || []),
    ].map((item) => String(item || '').toLowerCase()).join(' ');
    const bodyOk = hasLabel(labels.bodyParts, bodyPart);
    const accessoryOk = hasLabel(labels.accessories, accessory);
    const moodTags = normalizedLabelList(labels.moodTags);
    const tagsOk = wantedTags.length === 0 || wantedTags.some((tag) => moodTags.includes(tag));
    const textOk = !text || haystack.includes(text);
    return bodyOk && accessoryOk && tagsOk && textOk;
  });
  const recommended = recommendWaveforms({ waveforms: matched, bodyPart, accessory, tags, limit, includeSeeds: false, feedback });
  return { ok: true, total: matched.length, waveforms: recommended.recommendations };
}

function recordWaveformFeedback(id, feedback = {}) {
  const waveformId = cleanString(id || feedback.waveformId, '', 80).replace(/[^a-zA-Z0-9:_-]+/g, '-');
  if (!waveformId) {
    const error = new Error('缺少 waveformId');
    error.code = 'WAVEFORM_ID_REQUIRED';
    error.status = 400;
    throw error;
  }
  const current = readFeedback();
  const next = normalizeFeedback({ ...feedback, waveformId });
  writeFeedback([...current, next]);
  return {
    ok: true,
    feedback: next,
    summary: feedbackSummary().find((item) => item.waveformId === waveformId) || null,
  };
}

function seededNumber(seed, index) {
  const hash = crypto.createHash('sha1').update(`${seed}:${index}`).digest();
  return hash[0] / 255;
}

function createDraftWaveform(input = {}) {
  const prompt = cleanString(input.prompt, '小念候选波形', 240);
  const durationMs = clampNumber(input.durationMs, 1000, 30000, 6000);
  const intensity = clampNumber(input.intensity, 5, 60, 28);
  const count = 96;
  const samples = [];
  for (let i = 0; i < count; i += 1) {
    const t = i / Math.max(1, count - 1);
    const slow = Math.sin(t * Math.PI * 2) * 0.5 + 0.5;
    const pulse = Math.sin(t * Math.PI * 12 + seededNumber(prompt, 0) * Math.PI) > 0.72 ? 1 : 0;
    const drift = seededNumber(prompt, i) * 0.18;
    samples.push(Math.round(Math.min(100, intensity * (0.42 + slow * 0.34 + pulse * 0.18 + drift))));
  }
  return normalizeWaveform({
    id: `draft_${crypto.createHash('sha1').update(`${prompt}:${durationMs}:${intensity}`).digest('hex').slice(0, 12)}`,
    name: cleanString(input.name, '小念候选波形', 80),
    source: 'xiaonian-draft',
    brand: cleanString(input.brand, '', 60),
    samples,
    bodyPart: input.bodyPart,
    accessory: input.accessory,
    tags: input.tags,
    durationMs,
    frequencyMs: input.frequencyMs,
    sourceFormat: 'xiaonian-generated-v1',
    recommendedMaxIntensity: Math.min(35, intensity),
    previewOnly: true,
    requiresUserPreview: true,
  });
}

function parseDungeonLabPulse(content, input = {}) {
  const text = String(content || '').trim();
  if (!text || Buffer.byteLength(text, 'utf8') > MAX_PULSE_FILE_BYTES) {
    const error = new Error(text ? '波形文件超过 2MB 限制。' : '波形文件为空。');
    error.code = text ? 'WAVEFORM_PULSE_FILE_TOO_LARGE' : 'WAVEFORM_PULSE_FILE_EMPTY';
    error.status = text ? 413 : 400;
    throw error;
  }
  if (!/^Dungeonlab\+pulse:/i.test(text)) {
    const error = new Error('不是有效的 DungeonLab .pulse 波形文件。');
    error.code = 'WAVEFORM_PULSE_FORMAT_INVALID';
    error.status = 400;
    throw error;
  }

  const payload = text.slice(text.indexOf(':') + 1);
  const samples = [];
  for (const section of payload.split('+section+')) {
    const slashIndex = section.indexOf('/');
    if (slashIndex < 0) continue;
    for (const token of section.slice(slashIndex + 1).split(',')) {
      const raw = token.trim().split('-', 1)[0];
      if (!raw) continue;
      const value = Number(raw);
      if (Number.isFinite(value)) samples.push(clampNumber(value, 0, 100, 0));
      if (samples.length >= MAX_SAMPLE_COUNT) break;
    }
    if (samples.length >= MAX_SAMPLE_COUNT) break;
  }
  if (!samples.length) {
    const error = new Error('波形文件中没有可用采样点。');
    error.code = 'WAVEFORM_PULSE_SAMPLES_MISSING';
    error.status = 400;
    throw error;
  }

  return normalizeWaveform({
    id: input.id,
    name: cleanString(input.name, '导入波形', 80),
    source: 'dglab-pulse-import',
    brand: 'DG-Lab',
    samples,
    bodyPart: input.bodyPart,
    accessory: input.accessory,
    tags: input.tags,
    rating: input.rating,
    durationMs: samples.length * 25,
    frequencyMs: input.frequencyMs,
    sourceFormat: 'dungeonlab-pulse',
    previewOnly: true,
    requiresUserPreview: true,
    recommendedMaxIntensity: clampNumber(input.recommendedMaxIntensity, 1, 35, 15),
  });
}

function labelWaveform(id, patch = {}) {
  const library = readLibrary();
  const targetId = cleanString(id, '', 80);
  const index = library.findIndex((waveform) => waveform.id === targetId);
  if (index < 0) {
    const error = new Error('未找到波形');
    error.code = 'WAVEFORM_NOT_FOUND';
    error.status = 404;
    throw error;
  }
  const current = library[index];
  const next = normalizeWaveform({
    ...current,
    bodyParts: cleanTags([...(current.labels.bodyParts || []), ...toArray(patch.bodyParts), patch.bodyPart]),
    accessories: cleanTags([...(current.labels.accessories || []), ...toArray(patch.accessories), patch.accessory]),
    tags: cleanTags([...(current.labels.moodTags || []), ...toArray(patch.tags)]),
    rating: patch.rating ?? current.labels.rating,
    userMarked: true,
  });
  library[index] = next;
  writeLibrary(library);
  return { ok: true, waveform: next };
}

module.exports = {
  STORAGE_KEY,
  FEEDBACK_STORAGE_KEY,
  extractFeatures,
  signatureForFeatures,
  normalizeWaveform,
  dedupeWaveforms,
  readLibrary,
  writeLibrary,
  importWaveforms,
  getSeedWaveforms,
  readFeedback,
  feedbackSummary,
  recommendWaveforms,
  searchWaveforms,
  getWaveformById,
  recordWaveformFeedback,
  createDraftWaveform,
  parseDungeonLabPulse,
  labelWaveform,
};
