'use strict';

const express = require('express');
const request = require('supertest');

const waveformLibrary = require('../services/waveformLibraryService');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/waveforms', require('../routes/waveforms'));
  return app;
}

describe('waveform library service', () => {
  it('extracts stable features and signatures from samples', () => {
    const waveform = waveformLibrary.normalizeWaveform({
      name: 'soft pulse',
      samples: [0, 20, 80, 20, 0, 40, 90, 40],
    });

    expect(waveform.features).toMatchObject({
      length: 8,
      min: 0,
      max: 90,
      peakCount: 2,
    });
    expect(waveform.signature).toHaveLength(16);
  });

  it('deduplicates by waveform signature and keeps the better labeled entry', () => {
    const result = waveformLibrary.dedupeWaveforms([
      { id: 'a', name: 'A', samples: [0, 50, 100, 50], rating: 2 },
      { id: 'b', name: 'B', samples: [0, 50, 100, 50], rating: 5, userMarked: true },
    ]);

    expect(result.duplicateCount).toBe(1);
    expect(result.uniqueWaveforms).toHaveLength(1);
    expect(result.uniqueWaveforms[0]).toMatchObject({ id: 'b', name: 'B' });
  });

  it('recommends by body part, accessory tags, and user rating', () => {
    const waveforms = [
      { id: 'low', name: 'generic', samples: [10, 20, 10], rating: 1 },
      { id: 'fit', name: 'fit', samples: [8, 30, 12, 28], bodyPart: '手臂', accessory: '贴片', tags: ['轻柔'], rating: 4 },
    ];

    const result = waveformLibrary.recommendWaveforms({
      waveforms,
      bodyPart: '手臂',
      accessory: '贴片',
      tags: ['轻柔'],
    });

    expect(result.recommendations[0].id).toBe('fit');
    expect(result.recommendations[0].score).toBeGreaterThan(result.recommendations[1].score);
  });

  it('ships safe seed waveforms for cold-start recommendations', () => {
    const seeds = waveformLibrary.getSeedWaveforms();

    expect(seeds.length).toBeGreaterThanOrEqual(4);
    expect(seeds.map((waveform) => waveform.id)).toEqual(expect.arrayContaining(['seed-game-tick', 'seed-breath-wave']));
    expect(seeds.every((waveform) => waveform.safety.previewOnly)).toBe(true);
  });

  it('uses user feedback as a local learning signal', () => {
    const waveforms = [
      { id: 'quiet', name: 'quiet', samples: [4, 8, 4], bodyPart: '手臂', rating: 1 },
      { id: 'learned', name: 'learned', samples: [10, 35, 10], bodyPart: '手臂', rating: 1 },
    ];

    const result = waveformLibrary.recommendWaveforms({
      waveforms,
      bodyPart: '手臂',
      includeSeeds: false,
      feedback: [
        { waveformId: 'learned', rating: 5, outcome: 'liked', bodyPart: '手臂' },
        { waveformId: 'quiet', rating: 1, outcome: 'disliked', bodyPart: '手臂' },
      ],
    });

    expect(result.recommendations[0]).toMatchObject({
      id: 'learned',
      feedback: expect.objectContaining({ count: 1, averageRating: 5, liked: 1 }),
    });
  });

  it('searches by query, tags, body part, and accessory without requiring stored waveforms', () => {
    const result = waveformLibrary.searchWaveforms({
      query: '游戏',
      bodyPart: '手臂',
      accessory: '贴片',
      tags: ['反馈'],
    });

    expect(result.ok).toBe(true);
    expect(result.waveforms[0].id).toBe('seed-game-tick');
  });

  it('creates XiaoNian draft waveforms as preview-only candidates', () => {
    const draft = waveformLibrary.createDraftWaveform({
      prompt: '紧张但轻量的游戏反馈',
      bodyPart: '手臂',
      accessory: '贴片',
      intensity: 48,
    });

    expect(draft.source).toBe('xiaonian-draft');
    expect(draft.samples.length).toBe(96);
    expect(draft.playback).toMatchObject({
      durationMs: 6000,
      sourceFormat: 'xiaonian-generated-v1',
    });
    expect(draft.safety).toMatchObject({
      previewOnly: true,
      requiresUserPreview: true,
      recommendedMaxIntensity: 35,
    });
    expect(draft.labels.bodyParts).toEqual(['手臂']);
  });

  it('imports DungeonLab pulse text as labeled preview-only samples', () => {
    const waveform = waveformLibrary.parseDungeonLabPulse(
      'Dungeonlab+pulse:meta/0-80,25-80,50-80,75-80+section+next/100-80,40-80',
      { name: '导入测试', bodyPart: '腿部', accessory: '贴片' },
    );

    expect(waveform).toMatchObject({
      name: '导入测试',
      source: 'dglab-pulse-import',
      brand: 'DG-Lab',
      samples: [0, 25, 50, 75, 100, 40],
      playback: {
        durationMs: 500,
        sourceFormat: 'dungeonlab-pulse',
      },
      safety: {
        previewOnly: true,
        recommendedMaxIntensity: 15,
      },
    });
    expect(waveform.labels.bodyParts).toEqual(['腿部']);
  });

  it('rejects non-pulse text instead of silently importing an empty waveform', () => {
    expect(() => waveformLibrary.parseDungeonLabPulse('not-a-pulse-file')).toThrow(
      expect.objectContaining({ code: 'WAVEFORM_PULSE_FORMAT_INVALID' }),
    );
  });
});

describe('waveform routes', () => {
  it('returns draft waveform without writing to a device', async () => {
    const res = await request(createApp())
      .post('/api/waveforms/draft')
      .send({ prompt: 'movie rhythm', intensity: 24 });

    expect(res.status).toBe(200);
    expect(res.body.waveform).toMatchObject({
      source: 'xiaonian-draft',
      safety: { previewOnly: true, requiresUserPreview: true },
    });
  });

  it('recommends from request-provided waveforms', async () => {
    const res = await request(createApp())
      .post('/api/waveforms/recommend')
      .send({
        bodyPart: '手臂',
        waveforms: [
          { id: 'a', samples: [0, 20, 0], bodyPart: '手臂', rating: 5 },
          { id: 'b', samples: [100, 0, 100], bodyPart: '腿部', rating: 1 },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.recommendations[0].id).toBe('a');
  });

  it('exposes seed waveforms and search as preview-only library operations', async () => {
    const seeds = await request(createApp()).get('/api/waveforms/seeds');
    expect(seeds.status).toBe(200);
    expect(seeds.body.waveforms[0].safety.previewOnly).toBe(true);

    const search = await request(createApp())
      .post('/api/waveforms/search')
      .send({ query: '游戏', bodyPart: '手臂', accessory: '贴片', tags: ['反馈'] });

    expect(search.status).toBe(200);
    expect(search.body.waveforms[0].id).toBe('seed-game-tick');
  });

  it('rejects invalid DungeonLab pulse uploads at the route boundary', async () => {
    const res = await request(createApp())
      .post('/api/waveforms/import-pulse')
      .send({ name: 'broken.pulse', content: 'not-a-pulse-file' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'WAVEFORM_PULSE_FORMAT_INVALID' });
  });

  it('returns a visual-only preview when no output device is selected', async () => {
    const res = await request(createApp())
      .post('/api/waveforms/preview')
      .send({ waveformId: 'seed-soft-ramp', intensity: 12, durationMs: 2000 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      previewToken: '',
      compatibility: {
        executable: false,
        simulated: false,
        deviceId: '',
      },
      safety: {
        requiresSecondConfirmation: true,
        intensity: 12,
        durationMs: 2000,
      },
    });
    expect(res.body.visualPoints).toHaveLength(64);
  });

  it('rejects waveform execution before looking up a device unless the confirmation phrase is present', async () => {
    const res = await request(createApp())
      .post('/api/waveforms/preview/execute')
      .send({ previewToken: 'not-issued' });

    expect(res.status).toBe(428);
    expect(res.body.error).toMatchObject({ code: 'WAVEFORM_PREVIEW_CONFIRMATION_REQUIRED' });
  });
});
