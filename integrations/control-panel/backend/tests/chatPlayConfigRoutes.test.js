const express = require('express');
const request = require('supertest');

jest.mock('../utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

jest.mock('../utils/http', () => ({
  sendError: jest.fn((res, code, message, status = 500) => res.status(status).json({ error: { code, message } })),
}));

jest.mock('../services/onboardingService', () => ({
  getOnboardingSummary: jest.fn(),
}));

jest.mock('../services/deviceSpiritService', () => ({
  buildCharacterBlock: jest.fn(() => ({ name: '小念', rules: [] })),
  listResolvedPlays: jest.fn(() => []),
  runTestPulse: jest.fn(),
  stopOutput: jest.fn(),
  onEmergencyStop: jest.fn(() => () => {}),
}));

jest.mock('../services/playRegistryService', () => ({
  renderForPrompt: jest.fn(() => ''),
}));

jest.mock('../services/safetyService', () => ({
  getConfig: jest.fn(() => ({ strengthMax: 50, voltageMax: 50, shockMax: 30 })),
  getStatus: jest.fn(() => ({ config: { strengthMax: 50, voltageMax: 50, shockMax: 30 }, cooldown: { allowed: true, remainingMs: 0 } })),
}));

jest.mock('../services/playDriverService', () => ({
  getCfg: jest.fn(),
  setCfg: jest.fn(),
  getStatus: jest.fn(() => null),
  isRunning: jest.fn(() => false),
  applyIntent: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  haltAll: jest.fn(),
  haltDevice: jest.fn(),
  onStart: jest.fn(() => () => {}),
  onPhase: jest.fn(() => () => {}),
  onTick: jest.fn(() => () => {}),
  onNarration: jest.fn(() => () => {}),
  onEnd: jest.fn(() => () => {}),
  onConfig: jest.fn(() => () => {}),
}));

const playDriver = require('../services/playDriverService');
const chatRouter = require('../routes/chat');

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/chat', chatRouter);
  return app;
}

describe('chat play-config routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns running false when no play driver is active for the session', async () => {
    playDriver.getCfg.mockReturnValue(null);

    const response = await request(makeApp())
      .get('/api/chat/play-config')
      .query({ sessionId: 'setup' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, running: false });
    expect(playDriver.getCfg).toHaveBeenCalledWith('setup');
  });

  it('returns the live config without losing zero or fractional threshold values', async () => {
    playDriver.getCfg.mockReturnValue({
      criticalPressure: 0,
      edgingHoldMs: 0,
      intentRampRate: 12.5,
      rawGapToStop: 0.1,
    });

    const response = await request(makeApp())
      .get('/api/chat/play-config')
      .query({ sessionId: 'setup' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      ok: true,
      running: true,
      criticalPressure: 0,
      edgingHoldMs: 0,
      intentRampRate: 12.5,
      rawGapToStop: 0.1,
    });
  });

  it('forwards inline slider patches to the running play driver', async () => {
    playDriver.setCfg.mockReturnValue({
      ok: true,
      applied: [
        { key: 'criticalPressure', value: 0 },
        { key: 'edgingHoldMs', value: 0 },
        { key: 'intentRampRate', value: 12.5 },
      ],
      ignored: [],
      config: {
        criticalPressure: 0,
        edgingHoldMs: 0,
        intentRampRate: 12.5,
      },
    });

    const response = await request(makeApp())
      .post('/api/chat/play-config')
      .send({
        sessionId: 'setup',
        criticalPressure: 0,
        edgingHoldMs: 0,
        intentRampRate: 12.5,
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      ok: true,
      applied: [
        { key: 'criticalPressure', value: 0 },
        { key: 'edgingHoldMs', value: 0 },
        { key: 'intentRampRate', value: 12.5 },
      ],
      ignored: [],
      config: {
        criticalPressure: 0,
        edgingHoldMs: 0,
        intentRampRate: 12.5,
      },
    });
    expect(playDriver.setCfg).toHaveBeenCalledWith('setup', expect.objectContaining({
      criticalPressure: 0,
      edgingHoldMs: 0,
      intentRampRate: 12.5,
    }));
  });

  it('forwards nested patches and returns 409 when the play is not running', async () => {
    playDriver.setCfg.mockReturnValue(false);

    const response = await request(makeApp())
      .post('/api/chat/play-config')
      .send({
        sessionId: 'setup',
        patch: { criticalPressure: 0.00001 },
      });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('PLAY_NOT_RUNNING');
    expect(playDriver.setCfg).toHaveBeenCalledWith('setup', { criticalPressure: 0.00001 });
  });
});
