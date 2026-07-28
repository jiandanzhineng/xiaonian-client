const express = require('express');
const request = require('supertest');
let mockEmergencyHandler = null;

jest.mock('fs', () => ({
  existsSync: jest.fn(() => false),
  mkdirSync: jest.fn(),
  readFileSync: jest.fn(() => ''),
  writeFileSync: jest.fn(),
  unlinkSync: jest.fn(),
}));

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
  getRawConfig: jest.fn(() => ({ apiKeySaved: false, apiKey: '' })),
  listResolvedPlays: jest.fn(() => []),
  runTestPulse: jest.fn(async (options = {}) => ({
    ok: true,
    deviceId: options.deviceId || 'dev-a',
    value: options.value || 40,
    durationMs: options.durationMs || 1200,
  })),
  stopOutput: jest.fn(async (options = {}) => {
    if (typeof mockEmergencyHandler === 'function') mockEmergencyHandler(options);
    return { ok: true, deviceId: options.deviceId || 'dev-a', transport: 'mqtt' };
  }),
  onEmergencyStop: jest.fn((handler) => {
    mockEmergencyHandler = handler;
    return () => { mockEmergencyHandler = null; };
  }),
}));

jest.mock('../services/playRegistryService', () => ({
  PLAY_DEFINITIONS: {},
  getPlay: jest.fn(() => null),
  listPlays: jest.fn(() => []),
  applyOverrides: jest.fn((plays) => plays),
  getPlayParamsDefaults: jest.fn(() => ({})),
}));

jest.mock('../services/safetyService', () => ({
  getConfig: jest.fn(() => ({ strengthMax: 50, voltageMax: 50, shockMax: 30 })),
  setLastTriggerAt: jest.fn(),
  recordAudit: jest.fn(() => ({ ok: true })),
}));

jest.mock('../services/playDriverService', () => ({
  isRunning: jest.fn(() => false),
  applyIntent: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  haltDevice: jest.fn(),
  haltAll: jest.fn(),
}));

const onboardingService = require('../services/onboardingService');
const deviceSpiritService = require('../services/deviceSpiritService');
const safetyService = require('../services/safetyService');
const playDriver = require('../services/playDriverService');
const chatRouter = require('../routes/chat');

describe('chat slash commands', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    chatRouter.endPlaySession('setup');
    onboardingService.getOnboardingSummary.mockResolvedValue({
      devices: [
        { id: 'dev-a', connected: true, type: 'CUNZHI01' },
        { id: 'dev-b', connected: true, type: 'CUNZHI01' },
      ],
      recommendedDevice: { id: 'dev-b' },
    });
  });

  it('allows /stop-all without AI config and targets the requested device', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/chat', chatRouter);

    const response = await request(app)
      .post('/api/chat/send')
      .send({
        message: '/stop-all',
        sessionId: 'setup',
        deviceId: 'dev-a',
      });

    expect(response.status).toBe(200);
    expect(deviceSpiritService.stopOutput).toHaveBeenCalledWith(expect.objectContaining({
      source: 'manual',
      note: 'chat.stop-all',
      deviceId: 'dev-a',
      recordAudit: true,
    }));
    expect(safetyService.setLastTriggerAt).toHaveBeenCalledWith(0);
    expect(response.body.reply).toContain('已急停');
  });

  it.each([
    ['停', 'direct-stop'],
    ['不要了', 'stop-phrase'],
    ['我真的受不了了', 'distress'],
    ['太疼，马上停', 'distress'],
  ])('stops deterministic natural-language safety phrase %s before AI config', async (message, reason) => {
    const app = express();
    app.use(express.json());
    app.use('/api/chat', chatRouter);

    const response = await request(app)
      .post('/api/chat/send')
      .send({ message, sessionId: 'setup', deviceId: 'dev-a' });

    expect(response.status).toBe(200);
    expect(deviceSpiritService.stopOutput).toHaveBeenCalledWith(expect.objectContaining({
      source: 'manual',
      note: `chat.natural-stop:${reason}`,
      deviceId: 'dev-a',
      recordAudit: true,
    }));
    expect(response.body.commands[0]).toMatchObject({
      name: 'emergency_stop',
      args: { cmd: 'natural-stop' },
    });
  });

  it.each([
    '不要停',
    '别停下来',
    '别松手',
    '不许动',
    '不要本地玩法，你自己掌控',
  ])('does not misclassify explicit continuation or mode switch %s', (message) => {
    expect(chatRouter.__test.immediateStopIntent(message)).toBeNull();
  });

  it('clears the stale play session binding after slash stop so the next turn can follow the new device', async () => {
    chatRouter.__test.startPlaySession('setup', {
      id: 'pressure-edging',
      title: '气压寸止',
      deviceMap: { capability: 'strength', intensityRange: [20, 60] },
    }, 'dev-a');

    const app = express();
    app.use(express.json());
    app.use('/api/chat', chatRouter);

    const response = await request(app)
      .post('/api/chat/send')
      .send({
        message: '/stop-all',
        sessionId: 'setup',
        deviceId: 'dev-a',
      });

    expect(response.status).toBe(200);
    expect(
      chatRouter.__test.resolveTurnDeviceId({
        sid: 'setup',
        deviceIdHint: 'dev-b',
        summary: {
          recommendedDevice: { id: 'dev-b' },
          devices: [
            { id: 'dev-a', connected: true },
            { id: 'dev-b', connected: true },
          ],
        },
      }),
    ).toBe('dev-b');
  });

  it('only halts the targeted device when starting a new play', async () => {
    deviceSpiritService.listResolvedPlays.mockReturnValue([
      {
        id: 'pressure-edging',
        title: '气压寸止',
        deviceMap: { capability: 'strength', intensityRange: [20, 60] },
      },
    ]);

    const app = express();
    app.use(express.json());
    app.use('/api/chat', chatRouter);

    const response = await request(app)
      .post('/api/chat/start-play')
      .send({
        sessionId: 'setup',
        playId: 'pressure-edging',
        deviceId: 'dev-a',
      });

    expect(response.status).toBe(200);
    expect(playDriver.haltDevice).toHaveBeenCalledWith('dev-a');
    expect(playDriver.haltAll).not.toHaveBeenCalled();
    expect(playDriver.start).toHaveBeenCalledWith('setup');
  });

  it('binds the recommended online device when start-play omits deviceId', async () => {
    deviceSpiritService.listResolvedPlays.mockReturnValue([
      {
        id: 'pressure-edging',
        title: '气压寸止',
        deviceMap: { capability: 'strength', intensityRange: [20, 60] },
      },
    ]);

    const app = express();
    app.use(express.json());
    app.use('/api/chat', chatRouter);

    const response = await request(app)
      .post('/api/chat/start-play')
      .send({
        sessionId: 'setup',
        playId: 'pressure-edging',
      });

    expect(response.status).toBe(200);
    expect(playDriver.haltDevice).toHaveBeenCalledWith('dev-b');
    expect(response.body.play.deviceId).toBe('dev-b');
  });

  it('falls back to another online device when the recommended device is offline', async () => {
    onboardingService.getOnboardingSummary.mockResolvedValue({
      devices: [
        { id: 'dev-a', connected: true, type: 'CUNZHI01' },
        { id: 'dev-b', connected: false, type: 'CUNZHI01' },
      ],
      recommendedDevice: { id: 'dev-b' },
    });
    deviceSpiritService.listResolvedPlays.mockReturnValue([
      {
        id: 'pressure-edging',
        title: '气压寸止',
        deviceMap: { capability: 'strength', intensityRange: [20, 60] },
      },
    ]);

    const app = express();
    app.use(express.json());
    app.use('/api/chat', chatRouter);

    const response = await request(app)
      .post('/api/chat/start-play')
      .send({
        sessionId: 'setup',
        playId: 'pressure-edging',
      });

    expect(response.status).toBe(200);
    expect(playDriver.haltDevice).toHaveBeenCalledWith('dev-a');
    expect(response.body.play.deviceId).toBe('dev-a');
  });

  it('rejects start-play when the explicit deviceId does not exist', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/chat', chatRouter);

    const response = await request(app)
      .post('/api/chat/start-play')
      .send({
        sessionId: 'setup',
        playId: 'pressure-edging',
        deviceId: 'missing-dev',
      });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('DEVICE_NOT_FOUND');
    expect(playDriver.start).not.toHaveBeenCalled();
  });

  it('resolves turn device to an online fallback when the recommended device is offline', () => {
    expect(
      chatRouter.__test.resolveTurnDeviceId({
        sid: 'setup',
        summary: {
          recommendedDevice: { id: 'dev-b' },
          devices: [
            { id: 'dev-a', connected: true },
            { id: 'dev-b', connected: false },
          ],
        },
      }),
    ).toBe('dev-a');
  });

  it('stops lingering director output before handing the same device to a non-driver play', async () => {
    deviceSpiritService.listResolvedPlays.mockReturnValue([
      {
        id: 'maid-punishment',
        title: '女仆惩罚',
        deviceMap: { capability: 'shock', intensityRange: [12, 36] },
      },
    ]);

    await chatRouter.__test.executeDeviceSpiritTool(
      'set_output',
      { capability: 'strength', value: 64, durationMs: 1200 },
      [{ id: 'dev-a', connected: true }],
      'setup',
      'dev-a',
    );

    jest.clearAllMocks();

    const app = express();
    app.use(express.json());
    app.use('/api/chat', chatRouter);

    const response = await request(app)
      .post('/api/chat/start-play')
      .send({
        sessionId: 'setup',
        playId: 'maid-punishment',
        deviceId: 'dev-a',
      });

    expect(response.status).toBe(200);
    expect(deviceSpiritService.stopOutput).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'dev-a',
      source: 'system',
      recordAudit: false,
      note: '玩法接管前清理导演保持',
    }));
    expect(playDriver.start).not.toHaveBeenCalled();
  });
});
