'use strict';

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
  getOnboardingSummary: jest.fn(async () => ({
    devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
    recommendedDevice: { id: 'dev-a' },
  })),
}));

jest.mock('../services/deviceSpiritService', () => ({
  getRawConfig: jest.fn(() => ({ apiKeySaved: true, apiKey: 'test-key', model: 'test-model' })),
  buildCharacterBlock: jest.fn(() => ({
    name: 'XiaoNian',
    persona: 'test',
    style: 'short',
    rules: ['stay in character'],
  })),
  listResolvedPlays: jest.fn(() => [{
    id: 'pressure-edging',
    title: 'Pressure play',
    deviceMap: { capability: 'strength', intensityRange: [20, 60] },
  }]),
  runTestPulse: jest.fn(async (options = {}) => ({
    ok: true,
    deviceId: options.deviceId || 'dev-a',
    value: options.value,
    durationMs: options.durationMs || 1200,
  })),
  stopOutput: jest.fn(async (options = {}) => {
    if (options.runEmergencyHooks !== false && typeof mockEmergencyHandler === 'function') {
      mockEmergencyHandler(options);
    }
    return { ok: true, deviceId: options.deviceId || 'dev-a', transport: 'mqtt' };
  }),
  recordCommand: jest.fn(),
  proposeCustomPlay: jest.fn(),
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
  renderForPrompt: jest.fn((plays = []) => plays.map((play) => `- ${play.id}`).join('\n')),
}));

jest.mock('../services/safetyService', () => ({
  getStatus: jest.fn(() => ({
    config: { strengthMax: 50, voltageMax: 50, shockMax: 30 },
    cooldown: { allowed: true, remainingMs: 0 },
  })),
  getConfig: jest.fn(() => ({ strengthMax: 50, voltageMax: 50, shockMax: 30 })),
}));

jest.mock('../services/sensorStreamService', () => ({
  getNormalizedTrustedSnapshot: jest.fn(() => ({ devices: [] })),
  getNormalizedSnapshot: jest.fn(() => ({ devices: [] })),
  getSnapshot: jest.fn(() => ({ devices: [] })),
  getUnconsumedEvents: jest.fn(() => []),
  markAllConsumed: jest.fn(),
}));

jest.mock('../services/playDriverService', () => ({
  isRunning: jest.fn(() => false),
  applyIntent: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  haltDevice: jest.fn(),
  haltAll: jest.fn(),
  getStatus: jest.fn(() => null),
  getCfg: jest.fn(() => null),
  onStart: jest.fn(() => () => {}),
  onPhase: jest.fn(() => () => {}),
  onTick: jest.fn(() => () => {}),
  onNarration: jest.fn(() => () => {}),
  onEnd: jest.fn(() => () => {}),
  onConfig: jest.fn(() => () => {}),
}));

const chat = require('../routes/chat');
const deviceSpiritService = require('../services/deviceSpiritService');
const onboardingService = require('../services/onboardingService');
const playDriver = require('../services/playDriverService');
const turnControl = require('../services/aiTurnControlService');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function waitUntil(predicate, attempts = 80) {
  for (let i = 0; i < attempts; i += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setImmediate(resolve));
  }
  throw new Error('condition was not reached');
}

function turnArgs(overrides = {}) {
  return {
    sid: 'setup',
    message: 'take control',
    aiConfig: { apiKey: 'test-key', model: 'test-model' },
    summary: {
      devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
      recommendedDevice: { id: 'dev-a' },
    },
    ...overrides,
  };
}

describe('chat turn cancellation', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    turnControl.__test.reset();
    chat.__test.clearAllDirector();
    chat.endPlaySession('setup');
  });

  afterEach(() => {
    global.fetch = originalFetch;
    chat.__test.clearAllDirector();
    chat.endPlaySession('setup');
    turnControl.__test.reset();
  });

  it('aborts a delayed model request when an emergency stop invalidates the device', async () => {
    let requestSignal = null;
    global.fetch = jest.fn((_url, init = {}) => new Promise((resolve, reject) => {
      requestSignal = init.signal;
      init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      void resolve;
    }));

    const turn = chat.runTurnInternal(turnArgs());
    await waitUntil(() => requestSignal !== null);
    await deviceSpiritService.stopOutput({ deviceId: 'dev-a', source: 'manual' });

    await expect(turn).rejects.toMatchObject({ code: 'AI_TURN_CANCELLED' });
    expect(requestSignal.aborted).toBe(true);
    expect(deviceSpiritService.runTestPulse).not.toHaveBeenCalled();
  });

  it('registers manual cancellation before the asynchronous device summary preflight', async () => {
    const summary = deferred();
    onboardingService.getOnboardingSummary.mockImplementationOnce(() => summary.promise);
    global.fetch = jest.fn();

    const app = express();
    app.use(express.json());
    app.use('/api/chat', chat);
    const sendRequest = request(app)
      .post('/api/chat/send')
      .send({ message: 'take control', sessionId: 'setup', deviceId: 'dev-a' })
      .then((response) => response);

    await waitUntil(() => onboardingService.getOnboardingSummary.mock.calls.length === 1);
    await deviceSpiritService.stopOutput({ deviceId: 'dev-a', source: 'manual' });
    summary.resolve({
      devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
      recommendedDevice: { id: 'dev-a' },
    });

    const response = await sendRequest;
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('CHAT_TURN_CANCELLED');
    expect(global.fetch).not.toHaveBeenCalled();
    expect(deviceSpiritService.runTestPulse).not.toHaveBeenCalled();
  });

  it('registers automatic cancellation before its asynchronous device summary preflight', async () => {
    const summary = deferred();
    onboardingService.getOnboardingSummary.mockImplementationOnce(() => summary.promise);
    global.fetch = jest.fn();

    const turn = chat.autoPilotTurn({
      sid: 'setup',
      deviceId: 'dev-a',
      trigger: 'sensor',
      message: 'sensor changed',
      systemReminder: '',
    });
    await waitUntil(() => onboardingService.getOnboardingSummary.mock.calls.length === 1);

    turnControl.invalidateTurns({ sessionId: 'setup', kinds: ['sensor'], reason: 'sensor-autopilot-disabled' });
    summary.resolve({
      devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
      recommendedDevice: { id: 'dev-a' },
    });

    await expect(turn).rejects.toMatchObject({ code: 'AI_TURN_CANCELLED' });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(deviceSpiritService.runTestPulse).not.toHaveBeenCalled();
  });

  it('rejects a tool result that finishes after emergency stop and confirms zero again', async () => {
    const pulse = deferred();
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [{
              id: 'late-output',
              type: 'function',
              function: {
                name: 'set_output',
                arguments: JSON.stringify({ deviceId: 'dev-a', capability: 'strength', value: 64 }),
              },
            }],
          },
        }],
      }),
    }));
    deviceSpiritService.runTestPulse.mockImplementationOnce(() => pulse.promise);

    const outputs = [];
    const off = chat.__test.onOutput((event) => outputs.push(event));
    const turn = chat.runTurnInternal(turnArgs());
    await waitUntil(() => deviceSpiritService.runTestPulse.mock.calls.length === 1);

    await deviceSpiritService.stopOutput({ deviceId: 'dev-a', source: 'manual' });
    pulse.resolve({ ok: true, deviceId: 'dev-a', value: 64, durationMs: 1200 });

    await expect(turn).rejects.toMatchObject({ code: 'AI_TURN_CANCELLED' });
    off();
    expect(deviceSpiritService.stopOutput).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'dev-a',
      source: 'system',
      runEmergencyHooks: false,
      note: expect.stringContaining('stale AI turn'),
    }));
    expect(outputs.filter((event) => Number(event.value) > 0)).toEqual([]);
  });

  it('waits for a stale model turn to cancel before starting a local play', async () => {
    const model = deferred();
    let requestSignal = null;
    global.fetch = jest.fn((_url, init = {}) => {
      requestSignal = init.signal;
      return model.promise;
    });

    const turn = chat.runTurnInternal(turnArgs());
    await waitUntil(() => requestSignal !== null);

    const app = express();
    app.use(express.json());
    app.use('/api/chat', chat);
    const startRequest = request(app)
      .post('/api/chat/start-play')
      .send({ sessionId: 'setup', playId: 'pressure-edging', deviceId: 'dev-a' })
      .then((response) => response);

    await waitUntil(() => requestSignal.aborted === true);
    model.resolve({
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [{
              id: 'stale-after-handoff',
              type: 'function',
              function: { name: 'set_output', arguments: JSON.stringify({ value: 90 }) },
            }],
          },
        }],
      }),
    });

    await expect(turn).rejects.toMatchObject({ code: 'AI_TURN_CANCELLED' });
    const response = await startRequest;

    expect(response.status).toBe(200);
    expect(deviceSpiritService.runTestPulse).not.toHaveBeenCalled();
    expect(playDriver.start).toHaveBeenCalledWith('setup');
  });

  it('cancels a delayed local-play narration when the play ends', async () => {
    let requestSignal = null;
    global.fetch = jest.fn((_url, init = {}) => new Promise((resolve, reject) => {
      requestSignal = init.signal;
      init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      void resolve;
    }));

    const narration = chat.autoPilotTurn({
      sid: 'setup',
      deviceId: 'dev-a',
      narrationMode: true,
      message: 'describe the current beat',
      systemReminder: '',
    });
    const narrationStopped = expect(narration).rejects.toMatchObject({ code: 'AI_TURN_CANCELLED' });
    await waitUntil(() => requestSignal !== null);

    const app = express();
    app.use(express.json());
    app.use('/api/chat', chat);
    const response = await request(app)
      .post('/api/chat/end-play')
      .send({ sessionId: 'setup' });

    expect(response.status).toBe(200);
    await narrationStopped;
    expect(requestSignal.aborted).toBe(true);
    expect(deviceSpiritService.runTestPulse).not.toHaveBeenCalled();
  });

  it('allows only the newest manual generation to execute tools', async () => {
    const staleModel = deferred();
    let staleSignal = null;
    global.fetch = jest.fn()
      .mockImplementationOnce((_url, init = {}) => {
        staleSignal = init.signal;
        return staleModel.promise;
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{
                id: 'new-output',
                type: 'function',
                function: { name: 'set_output', arguments: JSON.stringify({ value: 40 }) },
              }],
            },
          }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: 'new reply' } }] }),
      });

    const staleTurn = chat.runTurnInternal(turnArgs({ message: 'old request' }));
    await waitUntil(() => staleSignal !== null);
    const newest = await chat.runTurnInternal(turnArgs({ message: 'new request' }));

    staleModel.resolve({
      ok: true,
      json: async () => ({
        choices: [{
          message: {
            role: 'assistant',
            content: '',
            tool_calls: [{
              id: 'old-output',
              type: 'function',
              function: { name: 'set_output', arguments: JSON.stringify({ value: 90 }) },
            }],
          },
        }],
      }),
    });

    await expect(staleTurn).rejects.toMatchObject({ code: 'AI_TURN_CANCELLED' });
    expect(staleSignal.aborted).toBe(true);
    expect(newest.reply).toBe('new reply');
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledTimes(1);
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({ value: 40 }));
  });
});
