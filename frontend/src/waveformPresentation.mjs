const CHART_LEFT = 8;
const CHART_RIGHT = 312;
const CHART_TOP = 16;
const CHART_BOTTOM = 100;
const AREA_BOTTOM = 104;
const MAX_SAMPLE_COUNT = 4096;
const MINI_BUCKET_COUNT = 12;

function finiteNumber(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function roundOne(value) {
  return Math.round(value * 10) / 10;
}

function normalizeSamples(input) {
  if (!Array.isArray(input)) return [];
  const samples = [];
  for (const item of input) {
    const candidates = Array.isArray(item) ? item : [item];
    for (const candidate of candidates) {
      const parsed = finiteNumber(candidate);
      if (parsed !== null) samples.push(clamp(parsed, 0, 100));
      if (samples.length >= MAX_SAMPLE_COUNT) return samples;
    }
  }
  return samples;
}

function deriveFeatures(samples) {
  if (!samples.length) return { max: 0, mean: 0, movement: 0, peakCount: 0 };
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  let maximum = samples[0];
  let movement = 0;
  let peakCount = 0;
  for (let index = 1; index < samples.length; index += 1) {
    maximum = Math.max(maximum, samples[index]);
    movement += Math.abs(samples[index] - samples[index - 1]);
    if (
      index < samples.length - 1
      && samples[index] > mean
      && samples[index] >= samples[index - 1]
      && samples[index] > samples[index + 1]
    ) peakCount += 1;
  }
  return {
    max: roundOne(maximum),
    mean: roundOne(mean),
    movement: roundOne(movement / Math.max(1, samples.length - 1)),
    peakCount,
  };
}

function normalizedMetric(value, fallback, { maximum = 100, integer = false } = {}) {
  const parsed = finiteNumber(value);
  const bounded = clamp(parsed === null ? fallback : parsed, 0, maximum);
  return integer ? Math.round(bounded) : roundOne(bounded);
}

function chartPaths(samples) {
  if (!samples.length) return { linePath: '', areaPath: '' };
  const linePath = samples.map((sample, index) => {
    const ratio = index / Math.max(1, samples.length - 1);
    const x = roundOne(CHART_LEFT + (ratio * (CHART_RIGHT - CHART_LEFT)));
    const y = roundOne(CHART_BOTTOM - ((sample / 100) * (CHART_BOTTOM - CHART_TOP)));
    return `${index === 0 ? 'M' : 'L'}${x},${y}`;
  }).join(' ');
  return {
    linePath,
    areaPath: `${linePath} L${CHART_RIGHT},${AREA_BOTTOM} L${CHART_LEFT},${AREA_BOTTOM} Z`,
  };
}

function deriveBuckets(samples) {
  if (!samples.length) return [];
  return Array.from({ length: MINI_BUCKET_COUNT }, (_, index) => {
    const start = Math.floor((index * samples.length) / MINI_BUCKET_COUNT);
    const end = Math.max(start + 1, Math.floor(((index + 1) * samples.length) / MINI_BUCKET_COUNT));
    const slice = samples.slice(start, end);
    const average = slice.reduce((sum, value) => sum + value, 0) / slice.length;
    return roundOne(average / 10);
  });
}

function normalizeBuckets(input, samples) {
  if (!Array.isArray(input) || input.length === 0) return deriveBuckets(samples);
  let validCount = 0;
  const buckets = input.slice(0, MINI_BUCKET_COUNT).map((value) => {
    const parsed = finiteNumber(value);
    if (parsed === null) return 0;
    validCount += 1;
    return roundOne(clamp(parsed, 0, 10));
  });
  return validCount > 0 ? buckets : deriveBuckets(samples);
}

function formatDuration(value) {
  const parsed = finiteNumber(value);
  const milliseconds = parsed === null ? 0 : clamp(parsed, 0, Number.MAX_SAFE_INTEGER);
  if (milliseconds === 0) return '0s';
  return `${roundOne(milliseconds / 1000)}s`;
}

/**
 * Builds the complete, side-effect-free presentation model consumed by the
 * original WaveformStudio chart, metrics and mini-wave list.
 */
export function createWaveformPresentation(waveform = {}) {
  const source = waveform && typeof waveform === 'object' && !Array.isArray(waveform) ? waveform : {};
  const samples = normalizeSamples(source.samples);
  const derived = deriveFeatures(samples);
  const features = source.features && typeof source.features === 'object' && !Array.isArray(source.features)
    ? source.features
    : {};
  const playback = source.playback && typeof source.playback === 'object' && !Array.isArray(source.playback)
    ? source.playback
    : {};
  const paths = chartPaths(samples);

  return {
    ...paths,
    metrics: {
      max: normalizedMetric(features.max, derived.max),
      mean: normalizedMetric(features.mean, derived.mean),
      movement: normalizedMetric(features.movement, derived.movement),
      peakCount: normalizedMetric(features.peakCount, derived.peakCount, { maximum: MAX_SAMPLE_COUNT, integer: true }),
      duration: formatDuration(playback.durationMs ?? source.durationMs),
    },
    buckets: normalizeBuckets(features.buckets, samples),
  };
}

function bodyPartValues(waveform) {
  if (!waveform || typeof waveform !== 'object' || Array.isArray(waveform)) return [];
  const nested = waveform.labels && typeof waveform.labels === 'object' && !Array.isArray(waveform.labels)
    ? waveform.labels.bodyParts
    : [];
  return [waveform.bodyParts, nested]
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .map((value) => String(value ?? '').trim().toLocaleLowerCase())
    .filter(Boolean);
}

export function filterWaveformsByBodyPart(waveforms, bodyPart = '') {
  const rows = Array.isArray(waveforms) ? waveforms : [];
  const target = String(bodyPart ?? '').trim().toLocaleLowerCase();
  if (!target) return rows.slice();
  return rows.filter((waveform) => bodyPartValues(waveform).includes(target));
}
