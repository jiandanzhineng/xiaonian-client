const express = require('express');
const http = require('http');
const request = require('supertest');

let mockOutputHandler = null;
let mockStatusHandler = null;
let mockErrorHandler = null;
const mockOffOutput = jest.fn();
const mockOffStatus = jest.fn();
const mockOffError = jest.fn();

jest.mock('../services/autoPilotService', () => ({
  status: jest.fn(() => ({
    enabled: false,
    busy: false,
    lastFireAt: 0,
    lastReplyAt: 0,
    fireCount: 0,
    proactiveEnabled: false,
    proactiveFireCount: 0,
    nextProactiveAt: 0,
    lastProactiveAt: 0,
    sessionId: 'setup',
    deviceId: '',
  })),
  setEnabled: jest.fn((enabled, deviceId = '') => ({
    enabled,
    busy: false,
    lastFireAt: 0,
    lastReplyAt: 0,
    fireCount: 0,
    proactiveEnabled: false,
    proactiveFireCount: 0,
    nextProactiveAt: 0,
    lastProactiveAt: 0,
    sessionId: 'setup',
    deviceId,
  })),
  setProactiveEnabled: jest.fn((enabled, deviceId = '') => ({
    enabled: false,
    busy: false,
    lastFireAt: 0,
    lastReplyAt: 0,
    fireCount: 0,
    proactiveEnabled: enabled,
    proactiveFireCount: 0,
    nextProactiveAt: enabled ? 123456 : 0,
    lastProactiveAt: 0,
    sessionId: 'setup',
    deviceId,
  })),
  onOutput: jest.fn((handler) => { mockOutputHandler = handler; return mockOffOutput; }),
  onStatus: jest.fn((handler) => { mockStatusHandler = handler; return mockOffStatus; }),
  onError: jest.fn((handler) => { mockErrorHandler = handler; return mockOffError; }),
}));

jest.mock('../utils/http', () => ({
  sendError: jest.fn((res, code, message, status = 500) => res.status(status).json({ error: { code, message } })),
}));

const autoPilot = require('../services/autoPilotService');
const autoPilotRouter = require('../routes/autoPilot');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/autopilot', autoPilotRouter);
  return app;
}

describe('autoPilot routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOutputHandler = null;
    mockStatusHandler = null;
    mockErrorHandler = null;
    mockOffOutput.mockClear();
    mockOffStatus.mockClear();
    mockOffError.mockClear();
  });

  it('returns the current autopilot runtime status', async () => {
    autoPilot.status.mockReturnValueOnce({
      enabled: true,
      busy: false,
      lastFireAt: 111,
      lastReplyAt: 222,
      fireCount: 3,
      proactiveEnabled: true,
      proactiveFireCount: 2,
      nextProactiveAt: 333,
      sessionId: 'setup',
      deviceId: 'dev-a',
    });

    const res = await request(createApp()).get('/api/autopilot/status');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      enabled: true,
      fireCount: 3,
      proactiveEnabled: true,
      proactiveFireCount: 2,
      sessionId: 'setup',
      deviceId: 'dev-a',
    });
  });

  it('toggles autopilot and binds it to the requested device', async () => {
    const res = await request(createApp())
      .post('/api/autopilot/toggle')
      .send({ enabled: true, deviceId: 'dev-a' })
      .set('Content-Type', 'application/json');

    expect(res.status).toBe(200);
    expect(autoPilot.setEnabled).toHaveBeenCalledWith(true, 'dev-a');
    expect(res.body).toMatchObject({
      ok: true,
      enabled: true,
      sessionId: 'setup',
      deviceId: 'dev-a',
    });
  });

  it('toggles proactive companion turns and binds them to the requested device', async () => {
    const res = await request(createApp())
      .post('/api/autopilot/proactive')
      .send({ enabled: true, deviceId: 'dev-a' })
      .set('Content-Type', 'application/json');

    expect(res.status).toBe(200);
    expect(autoPilot.setProactiveEnabled).toHaveBeenCalledWith(true, 'dev-a');
    expect(res.body).toMatchObject({
      ok: true,
      proactiveEnabled: true,
      sessionId: 'setup',
      deviceId: 'dev-a',
    });
  });

  it('streams autopilot output events with reply and commands', async () => {
    const app = createApp();
    const server = app.listen(0);
    const chunks = [];
    let emittedOutput = false;
    const port = server.address().port;

    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('SSE output timeout')), 1500);
        const req = http.get({
          hostname: '127.0.0.1',
          port,
          path: '/api/autopilot/stream',
          headers: { Accept: 'text/event-stream' },
        }, (res) => {
          res.on('data', (chunk) => {
            chunks.push(chunk.toString('utf8'));
            const body = chunks.join('');
            if (!emittedOutput && body.includes('event: status') && typeof mockOutputHandler === 'function') {
              emittedOutput = true;
              mockOutputHandler({
                at: 123,
                reply: '推进了一拍',
                commands: [{ name: 'set_output', args: { capability: 'strength', value: 64 } }],
                usedTools: 1,
              });
            }
            if (body.includes('event: output') && body.includes('推进了一拍')) {
              clearTimeout(timer);
              res.destroy();
              req.destroy();
              resolve();
            }
          });
          res.on('error', reject);
        });
        req.on('error', (error) => {
          if (emittedOutput && error.code === 'ECONNRESET') return;
          reject(error);
        });
      });
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }

    const body = chunks.join('');
    expect(autoPilot.onOutput).toHaveBeenCalledTimes(1);
    expect(body).toContain('event: status');
    expect(body).toContain('event: output');
    expect(body).toContain('set_output');
    expect(body).toContain('strength');
  });
});
