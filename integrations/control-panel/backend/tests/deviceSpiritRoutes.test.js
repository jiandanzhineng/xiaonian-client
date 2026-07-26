'use strict';

const express = require('express');
const request = require('supertest');

jest.mock('../services/deviceSpiritService', () => ({
  getConfig: jest.fn(() => ({})),
  saveConfig: jest.fn((input) => input),
  runTestPulse: jest.fn(async (input) => ({ ok: true, ...input })),
  stopOutput: jest.fn(async () => ({ ok: true })),
  proposeCustomPlay: jest.fn(),
  listResolvedPlays: jest.fn(() => [{
    id: 'route-play',
    title: 'Route Play',
    deviceMap: {
      capability: 'strength',
      intensityRange: [10, 20],
      durationRange: [100, 200],
    },
  }]),
}));

const deviceSpiritService = require('../services/deviceSpiritService');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/device-spirit', require('../routes/deviceSpirit'));
  return app;
}

describe('deviceSpirit routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('forces test pulses to wait for confirmed automatic stop', async () => {
    const response = await request(createApp())
      .post('/api/device-spirit/test-pulse')
      .send({ deviceId: 'dev-1', sustain: true, waitForCompletion: false });

    expect(response.status).toBe(200);
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'dev-1',
      sustain: false,
      waitForCompletion: true,
    }));
  });

  it('waits for confirmed automatic stop on manual play shortcuts', async () => {
    const response = await request(createApp())
      .post('/api/device-spirit/play/route-play')
      .send({ deviceId: 'dev-1', intensity: 12, durationMs: 150 });

    expect(response.status).toBe(200);
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      capability: 'strength',
      sustain: false,
      waitForCompletion: true,
      route: 'manual-play-shortcut',
    }));
  });
});
