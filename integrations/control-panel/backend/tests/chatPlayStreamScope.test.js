const express = require('express');
const http = require('http');

const mockPlayHandlers = {
  start: new Set(),
  phase: new Set(),
  tick: new Set(),
  narration: new Set(),
  end: new Set(),
  config: new Set(),
};

function mockRegisterPlayHandler(kind, handler) {
  mockPlayHandlers[kind].add(handler);
  return () => mockPlayHandlers[kind].delete(handler);
}

function emitPlay(kind, payload) {
  for (const handler of Array.from(mockPlayHandlers[kind] || [])) {
    handler(payload);
  }
}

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
  stopOutput: jest.fn(async () => ({ ok: true })),
  onEmergencyStop: jest.fn(() => () => {}),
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
  getStatus: jest.fn(() => ({ config: { strengthMax: 50, voltageMax: 50, shockMax: 30 }, cooldown: { allowed: true, remainingMs: 0 } })),
}));

jest.mock('../services/playDriverService', () => ({
  getStatus: jest.fn((sid) => (sid === 'setup'
    ? {
        sid: 'setup',
        playId: 'pressure-edging',
        title: '气压寸止',
        capability: 'strength',
        deviceId: 'dev-a',
        phaseIndex: 1,
        phaseName: '收紧',
        totalPhases: 4,
        intensity: 20,
        ceiling: 140,
        running: true,
        tick: 41,
        sensor: { sphincterPressure: 79 },
        looping: true,
      }
    : null)),
  getCfg: jest.fn((sid) => (sid === 'setup'
    ? {
        intentTarget: 20,
        ceiling: 140,
        baselinePressure: 79,
        criticalPressure: 20,
        edgingDwellMs: 1500,
        edgingHoldMs: 0,
        rampRate: 2,
        intentRampRate: 25,
        lowPressureDelay: 5,
        maxMotorIntensity: 50,
        gradualIncrease: 2,
        sensitivity: 1,
      }
    : null)),
  onStart: jest.fn((handler) => mockRegisterPlayHandler('start', handler)),
  onPhase: jest.fn((handler) => mockRegisterPlayHandler('phase', handler)),
  onTick: jest.fn((handler) => mockRegisterPlayHandler('tick', handler)),
  onNarration: jest.fn((handler) => mockRegisterPlayHandler('narration', handler)),
  onEnd: jest.fn((handler) => mockRegisterPlayHandler('end', handler)),
  onConfig: jest.fn((handler) => mockRegisterPlayHandler('config', handler)),
  isRunning: jest.fn(() => false),
  applyIntent: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  haltAll: jest.fn(),
  haltDevice: jest.fn(),
}));

const chatRouter = require('../routes/chat');

async function collectSse(path, trigger, settleMs = 80) {
  const app = express();
  app.use('/api/chat', chatRouter);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  return await new Promise((resolve, reject) => {
    const port = server.address().port;
    let text = '';
    let done = false;
    let req = null;

    const finish = (error) => {
      if (done) return;
      done = true;
      try { req?.destroy(); } catch (_) {}
      server.close(() => {
        if (error && error.code !== 'ECONNRESET') reject(error);
        else resolve(text);
      });
    };

    req = http.get({ host: '127.0.0.1', port, path }, (res) => {
      res.setEncoding('utf8');
      res.on('data', (chunk) => { text += String(chunk || ''); });
      setTimeout(async () => {
        try {
          if (typeof trigger === 'function') await trigger();
        } catch (error) {
          finish(error);
          return;
        }
        setTimeout(() => finish(), settleMs);
      }, 20);
    });

    req.on('error', finish);
  });
}

describe('chat play-stream session scoping', () => {
  beforeEach(() => {
    Object.values(mockPlayHandlers).forEach((set) => set.clear());
    jest.clearAllMocks();
  });

  it('matches stream payloads to the requested session id', () => {
    expect(chatRouter.__test.matchesPlayStreamSid('setup', { sid: 'setup' })).toBe(true);
    expect(chatRouter.__test.matchesPlayStreamSid('setup', { sid: 'other' })).toBe(false);
    expect(chatRouter.__test.matchesPlayStreamSid('setup', null)).toBe(false);
    expect(chatRouter.__test.matchesPlayStreamOutput('setup', { sid: 'setup', deviceId: 'dev-a' })).toBe(true);
    expect(chatRouter.__test.matchesPlayStreamOutput('setup', { sid: 'setup', deviceId: 'dev-z' })).toBe(false);
    expect(chatRouter.__test.matchesPlayStreamOutput('setup', { sid: 'other', deviceId: 'dev-a' })).toBe(false);
    expect(chatRouter.__test.matchesPlayStreamOutput('setup', { deviceId: 'dev-a' })).toBe(true);
    expect(chatRouter.__test.matchesPlayStreamOutput('setup', { deviceId: 'dev-z' })).toBe(false);
  });

  it('replays only the requested session snapshot and ignores foreign tick events', async () => {
    const text = await collectSse('/api/chat/play-stream?sessionId=setup', async () => {
      emitPlay('tick', {
        sid: 'other',
        playId: 'foreign-play',
        title: '别串台',
        capability: 'strength',
        deviceId: 'dev-z',
        phaseIndex: 2,
        phaseName: '乱入',
        totalPhases: 4,
        intensity: 88,
        ceiling: 140,
        running: true,
        tick: 9,
      });
      emitPlay('tick', {
        sid: 'setup',
        playId: 'pressure-edging',
        title: '气压寸止',
        capability: 'strength',
        deviceId: 'dev-a',
        phaseIndex: 1,
        phaseName: '收紧',
        totalPhases: 4,
        intensity: 22,
        ceiling: 140,
        running: true,
        tick: 42,
      });
    });

    expect(text).toContain('event: hello');
    expect(text).toContain('event: start');
    expect(text).toContain('event: config');
    expect(text).toContain('"sid":"setup"');
    expect(text).toContain('"playId":"pressure-edging"');
    expect(text).toContain('"criticalPressure":20');
    expect(text).toContain('"tick":42');
    expect(text).not.toContain('"sid":"other"');
    expect(text).not.toContain('foreign-play');
    expect(text).not.toContain('别串台');
  });

  it('does not replay another session snapshot when the sid differs', async () => {
    const text = await collectSse('/api/chat/play-stream?sessionId=other', async () => {
      emitPlay('tick', {
        sid: 'setup',
        playId: 'pressure-edging',
        title: '气压寸止',
        capability: 'strength',
        deviceId: 'dev-a',
        phaseIndex: 1,
        phaseName: '收紧',
        totalPhases: 4,
        intensity: 22,
        ceiling: 140,
        running: true,
        tick: 42,
      });
    });

    expect(text).toContain('event: hello');
    expect(text).not.toContain('event: start');
    expect(text).not.toContain('event: config');
    expect(text).not.toContain('event: tick');
    expect(text).not.toContain('"sid":"setup"');
  });

  it('filters device-output events to the requested play session and bound device', async () => {
    const text = await collectSse('/api/chat/play-stream?sessionId=setup', async () => {
      chatRouter.__test.emitOutput({
        sid: 'other',
        deviceId: 'dev-a',
        capability: 'strength',
        value: 99,
        ceiling: 140,
        route: 'director',
      });
      chatRouter.__test.emitOutput({
        sid: 'setup',
        deviceId: 'dev-z',
        capability: 'strength',
        value: 66,
        ceiling: 140,
        route: 'director',
      });
      chatRouter.__test.emitOutput({
        deviceId: 'dev-z',
        capability: 'strength',
        value: 55,
        ceiling: 140,
        route: 'legacy',
      });
      chatRouter.__test.emitOutput({
        deviceId: 'dev-a',
        capability: 'strength',
        value: 33,
        ceiling: 140,
        route: 'legacy',
      });
      chatRouter.__test.emitOutput({
        sid: 'setup',
        deviceId: 'dev-a',
        capability: 'strength',
        value: 44,
        ceiling: 140,
        route: 'director',
      });
    });

    expect(text).toContain('event: device-output');
    expect(text).toContain('"value":33');
    expect(text).toContain('"value":44');
    expect(text).not.toContain('"value":99');
    expect(text).not.toContain('"value":66');
    expect(text).not.toContain('"value":55');
  });
});
