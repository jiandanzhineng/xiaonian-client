'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');

const SEEDS = [
  { id: 'seed-breathe', name: '呼吸', tags: ['舒缓'], samples: [8, 12, 18, 26, 34, 42, 34, 26, 18, 12] },
  { id: 'seed-pulse', name: '脉冲', tags: ['节奏'], samples: [0, 42, 8, 48, 10, 54, 8, 46] },
  { id: 'seed-tide', name: '潮汐', tags: ['渐进'], samples: [4, 8, 14, 22, 34, 48, 58, 48, 34, 20, 10] },
];

function normalizeSamples(input) {
  if (!Array.isArray(input)) throw new XiaoNianError('WAVEFORM_SAMPLES_REQUIRED', '波形需要采样点', 400);
  const samples = input.slice(0, 512).map((value) => {
    const raw = typeof value === 'string' ? value.trim() : value;
    if (raw === '' || typeof raw === 'boolean' || !Number.isFinite(Number(raw))) {
      throw new XiaoNianError('WAVEFORM_SAMPLE_INVALID', '波形采样点必须是有限数字', 400);
    }
    return Math.round(Math.min(100, Math.max(0, Number(raw))));
  });
  if (samples.length < 2) throw new XiaoNianError('WAVEFORM_TOO_SHORT', '波形至少需要两个采样点', 400);
  return samples;
}

function normalizeWaveform(input = {}) {
  const samples = normalizeSamples(input.samples);
  const digest = crypto.createHash('sha1').update(JSON.stringify(samples)).digest('hex').slice(0, 12);
  return {
    id: String(input.id || `wf-${digest}`).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 80),
    name: String(input.name || `波形 ${digest.slice(0, 6)}`).trim().slice(0, 80),
    tags: [...new Set((Array.isArray(input.tags) ? input.tags : []).map((tag) => String(tag).trim().slice(0, 32)).filter(Boolean))],
    samples,
    previewOnly: true,
    updatedAt: new Date().toISOString(),
  };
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

  list({ query = '' } = {}) {
    const stored = this.store.read('waveforms', []);
    const rows = [...SEEDS.map(normalizeWaveform), ...(Array.isArray(stored) ? stored.map(normalizeWaveform) : [])];
    const unique = [...new Map(rows.map((row) => [row.id, row])).values()];
    const text = String(query || '').trim().toLowerCase();
    return text ? unique.filter((row) => `${row.name} ${row.tags.join(' ')}`.toLowerCase().includes(text)) : unique;
  }

  get(id) { return this.list().find((row) => row.id === String(id)) || null; }

  import(input = {}) {
    const items = Array.isArray(input.waveforms) ? input.waveforms : [input];
    const normalized = items.map(normalizeWaveform);
    const stored = this.store.read('waveforms', []);
    const next = [...new Map([...stored, ...normalized].map((row) => [row.id, row])).values()].slice(-200);
    this.store.write('waveforms', next);
    return { ok: true, imported: normalized.length, waveforms: normalized };
  }

  draft(input = {}) {
    const prompt = String(input.prompt || '小念波形').slice(0, 200);
    const points = Math.max(8, Math.min(96, Number(input.points) || 32));
    const intensity = Math.max(5, Math.min(60, Number(input.intensity) || 28));
    const phase = crypto.createHash('sha1').update(prompt).digest()[0] / 255 * Math.PI;
    const samples = Array.from({ length: points }, (_, index) => {
      const t = index / Math.max(1, points - 1);
      return Math.round(intensity * (0.3 + 0.5 * (Math.sin(t * Math.PI * 4 + phase) * 0.5 + 0.5)));
    });
    return normalizeWaveform({ name: input.name || '小念候选波形', tags: input.tags || ['候选'], samples });
  }

  async play(id, input = {}) {
    if (input.previewConfirmed !== true) throw new XiaoNianError('WAVEFORM_PREVIEW_REQUIRED', '请先预览并确认波形', 403);
    const waveform = this.get(id);
    if (!waveform) throw new XiaoNianError('WAVEFORM_NOT_FOUND', '未找到波形', 404);
    const config = this.settings.get();
    const requestedDuration = Number(input.durationMs || 3000);
    const durationMs = Math.min(config.maxDurationMs, Math.max(config.minDurationMs, Number.isFinite(requestedDuration) ? Math.round(requestedDuration) : 3000));
    const intensity = Math.min(config.strengthMax, Math.max(1, Math.round(Number(input.intensity) || Math.min(30, config.strengthMax))));
    const scale = intensity / 100;
    const samples = waveform.samples.length > 40
      ? Array.from({ length: 40 }, (_, i) => waveform.samples[Math.floor(i * waveform.samples.length / 40)])
      : waveform.samples;
    const first = Math.max(1, Math.round(samples[0] * scale));
    const started = await this.output.start({ deviceId: input.deviceId, capability: 'strength', value: first, durationMs, source: 'waveform' });
    const playbackId = `play-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const timers = [];
    samples.slice(1).forEach((sample, index) => {
      const timer = this.setTimeoutFn(() => {
        if (!this.playbacks.has(playbackId)) return;
        void this.output.updateActive({
          deviceId: started.deviceId,
          capability: 'strength',
          value: Math.round(sample * scale),
          scheduleId: started.scheduleId,
          source: 'waveform',
        }).catch(() => {});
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
    return { ok: true, playbackId, waveformId: id, deviceId: started.deviceId, durationMs, intensity };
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

module.exports = { SEEDS, WaveformService, normalizeSamples, normalizeWaveform };
