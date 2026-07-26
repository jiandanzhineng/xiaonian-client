'use strict';

const express = require('express');
const request = require('supertest');

const gameAdapterService = require('../services/gameAdapterService');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/game-adapters', require('../routes/gameAdapters'));
  return app;
}

const devices = [
  { id: 'native', name: '寸止玩法设备', type: 'CUNZHI01', connected: true },
  { id: 'dg', name: 'DG-Lab Coyote', type: 'COYOTE', connected: true },
];

describe('gameAdapterService', () => {
  it('exposes game adapters as event-only plugins', () => {
    const catalog = gameAdapterService.getCatalog();
    const tft = catalog.find((adapter) => adapter.id === 'tft-yokonex-inspired');

    expect(tft).toMatchObject({
      title: 'TFT 对局适配',
      inputs: expect.arrayContaining(['screen-vision', 'ocr', 'local-game-state']),
      events: expect.arrayContaining(['round-start', 'hp-drop', 'loss']),
      safety: { emitsIntentOnly: true, directDeviceOutput: false },
    });

    expect(catalog.find((adapter) => adapter.id === 'bilibili-companion')).toMatchObject({
      inputs: expect.arrayContaining(['browser-media-state', 'danmaku-summary']),
      safety: { emitsIntentOnly: true, directDeviceOutput: false },
    });
  });

  it('publishes a plugin schema that forbids direct device output', () => {
    const summary = gameAdapterService.summarizeCatalog();

    expect(summary.schema.eventContract).toMatchObject({
      directDeviceOutput: false,
      nextHop: '/api/game-adapters/events/plan',
    });
    expect(summary.modes).toEqual(expect.arrayContaining(['desktop', 'video', 'novel', 'game', 'web']));
    expect(summary.inputs).toEqual(expect.arrayContaining(['screen-vision', 'local-game-state', 'danmaku-summary']));
  });

  it('normalizes event confidence and severity', () => {
    const event = gameAdapterService.normalizeGameEvent({
      adapterId: 'tft-yokonex-inspired',
      kind: 'hp-drop',
      confidence: 1.4,
      severity: 180,
      screenContext: 'health changed',
    });

    expect(event).toMatchObject({
      adapterId: 'tft-yokonex-inspired',
      kind: 'hp-drop',
      confidence: 1,
      severity: 100,
      screenContext: 'health changed',
    });
  });

  it('plans a game event through the multi-device orchestrator', () => {
    const result = gameAdapterService.planGameEvent({
      adapterId: 'tft-yokonex-inspired',
      kind: 'hp-drop',
      severity: 70,
    }, {
      devices,
      targetDeviceIds: ['native', 'dg'],
      limits: { maxIntensity: 40, maxDurationMs: 2000 },
    });

    expect(result.ok).toBe(true);
    expect(result.plan.actions).toHaveLength(2);
    expect(result.plan.actions[0]).toMatchObject({
      deviceId: 'native',
      capability: 'shock',
      intensity: 40,
    });
    expect(result.plan.actions[1]).toMatchObject({
      deviceId: 'dg',
      capability: 'dualChannelPulse',
      intensity: 40,
    });
  });

  it('uses waveform capability when the event carries a waveform id', () => {
    const result = gameAdapterService.planGameEvent({
      kind: 'climax',
      waveformId: 'wf-drama',
    }, {
      devices,
      targetDeviceIds: ['dg'],
      limits: { maxIntensity: 35 },
    });

    expect(result.plan.actions[0]).toMatchObject({
      deviceId: 'dg',
      capability: 'waveform',
      waveformId: 'wf-drama',
      intensity: 35,
    });
  });
});

describe('game adapter routes', () => {
  it('returns catalog', async () => {
    const res = await request(createApp()).get('/api/game-adapters/catalog');

    expect(res.status).toBe(200);
    expect(res.body.adapters.map((adapter) => adapter.id)).toEqual(expect.arrayContaining([
      'screen-companion',
      'tft-yokonex-inspired',
      'media-rhythm',
      'desktop-activity',
      'bilibili-companion',
    ]));
  });

  it('returns schema and summary for third-party plugin authors', async () => {
    const schema = await request(createApp()).get('/api/game-adapters/schema');
    expect(schema.status).toBe(200);
    expect(schema.body.schema.safety).toMatchObject({ emitsIntentOnly: true, screenCaptureDefault: 'off' });

    const summary = await request(createApp()).get('/api/game-adapters/summary');
    expect(summary.status).toBe(200);
    expect(summary.body.events).toEqual(expect.arrayContaining(['danmaku-spike', 'hp-drop', 'tension-rise']));
  });

  it('returns an event plan preview', async () => {
    const res = await request(createApp())
      .post('/api/game-adapters/events/plan')
      .send({
        event: { kind: 'loss', severity: 90 },
        context: { devices, targetDeviceIds: ['native'], limits: { maxIntensity: 44 } },
      });

    expect(res.status).toBe(200);
    expect(res.body.plan.actions[0]).toMatchObject({
      deviceId: 'native',
      intensity: 44,
    });
  });
});
