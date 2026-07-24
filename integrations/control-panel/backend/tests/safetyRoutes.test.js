const express = require('express');
const request = require('supertest');

jest.mock('../utils/http', () => ({
  sendError: jest.fn((res, code, message, status = 500) => res.status(status).json({ error: { code, message } })),
}));

jest.mock('../services/safetyService', () => ({
  setConfig: jest.fn((input = {}) => ({
    enabled: true,
    deviceId: 'dev-a',
    voltageMax: 50,
    strengthMax: 0,
    shockMax: 0,
    durationMaxMs: 200,
    durationMinMs: 200,
    cooldownMs: 200,
    capability: 'strength',
    ...input,
  })),
  getConfig: jest.fn(() => ({ enabled: true })),
  getStatus: jest.fn(() => ({ config: { enabled: true }, cooldown: { allowed: true, remainingMs: 0 } })),
  listAudit: jest.fn(() => []),
  clearAudit: jest.fn(() => ({ ok: true })),
  recordAudit: jest.fn((entry) => entry),
}));

jest.mock('../services/deviceSpiritService', () => ({
  stopOutput: jest.fn(async () => ({ ok: true, deviceId: 'dev-a', transport: 'mqtt' })),
}));

jest.mock('../services/playDriverService', () => ({
  reclampAll: jest.fn(),
}));

const safetyService = require('../services/safetyService');
const playDriver = require('../services/playDriverService');
const safetyRouter = require('../routes/safety');

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/safety', safetyRouter);
  return app;
}

describe('safety routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('reclamps running local plays when strength ceiling changes', async () => {
    const response = await request(makeApp())
      .post('/api/safety/config')
      .send({ strengthMax: 1, voltageMax: 80 });

    expect(response.status).toBe(200);
    expect(playDriver.reclampAll).toHaveBeenCalledWith(3);
  });

  it('treats strengthMax=0 as an explicit ceiling instead of falling back to voltageMax', async () => {
    safetyService.setConfig.mockReturnValueOnce({
      enabled: true,
      voltageMax: 80,
      strengthMax: 0,
      shockMax: 0,
      durationMaxMs: 200,
      durationMinMs: 200,
      cooldownMs: 200,
      capability: 'strength',
    });

    const response = await request(makeApp())
      .post('/api/safety/config')
      .send({ strengthMax: 0, voltageMax: 80 });

    expect(response.status).toBe(200);
    expect(playDriver.reclampAll).toHaveBeenCalledWith(0);
  });
});
