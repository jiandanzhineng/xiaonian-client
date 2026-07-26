'use strict';

const express = require('express');
const http = require('http');
const request = require('supertest');
const { WebSocketServer } = require('ws');

const thirdPartyBridgeService = require('../services/thirdPartyBridgeService');
const outputSafetyService = require('../services/outputSafetyService');

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
}

function closeServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/device-adapters', require('../routes/deviceAdapters'));
  return app;
}

describe('thirdPartyBridgeService', () => {
  afterEach(async () => {
    await outputSafetyService.flush('test-cleanup');
  });

  it('normalizes bridge configs without exposing secrets in public mode', () => {
    const publicBridge = thirdPartyBridgeService.normalizeBridge({
      id: 'dg-local',
      adapterId: 'dglab-coyote',
      transport: 'http',
      endpoint: 'http://127.0.0.1:8920/dglab',
      apiKey: 'secret',
    });

    expect(publicBridge).toMatchObject({
      id: 'dg-local',
      adapterId: 'dglab-coyote',
      brand: 'DG-Lab',
      transport: 'http',
      dialect: 'st-iot-bridge-v1',
      apiKey: '',
      apiKeySaved: true,
      safety: { requiresOrchestrator: true, loopbackOnlyByDefault: true },
    });

    const rawBridge = thirdPartyBridgeService.normalizeBridge(publicBridge, 0, { publicOnly: false });
    expect(rawBridge.apiKey).toBe('');
  });

  it('keeps loopback as the default executable endpoint boundary', () => {
    expect(thirdPartyBridgeService.isLoopbackEndpoint('http://127.0.0.1:8920/dglab')).toBe(true);
    expect(thirdPartyBridgeService.isLoopbackEndpoint('ws://localhost:8920/dglab')).toBe(true);
    expect(thirdPartyBridgeService.isLoopbackEndpoint('https://example.com/dglab')).toBe(false);
  });

  it('builds a brand-neutral bridge payload from orchestrator actions', () => {
    const payload = thirdPartyBridgeService.buildBridgePayload({
      deviceId: 'dg',
      action: 'set',
      capability: 'waveform',
      intensity: 45,
      durationMs: 1200,
      waveformId: 'wf01',
      reason: 'game beat',
    }, {
      adapterId: 'dglab-coyote',
      brand: 'DG-Lab',
    }, {
      id: 'mock-dg',
    }, {
      source: 'game',
    });

    expect(payload).toMatchObject({
      protocol: 'st-iot-bridge.third-party.v1',
      bridgeId: 'mock-dg',
      adapterId: 'dglab-coyote',
      brand: 'DG-Lab',
      deviceId: 'dg',
      action: 'set',
      capability: 'waveform',
      intensity: 45,
      durationMs: 1200,
      waveformId: 'wf01',
      source: 'game',
      safety: {
        orchestrated: true,
        explicitConfirmation: true,
        requiresHardStop: true,
        finalStopExpected: true,
      },
    });
  });

  it('builds a no-output probe payload for bridge health checks', () => {
    const payload = thirdPartyBridgeService.buildProbePayload({
      id: 'dg-probe',
      adapterId: 'dglab-coyote',
      transport: 'mock',
    }, { source: 'test' });

    expect(payload).toMatchObject({
      protocol: 'st-iot-bridge.third-party.v1',
      bridgeId: 'dg-probe',
      adapterId: 'dglab-coyote',
      action: 'probe',
      capability: 'healthcheck',
      source: 'test',
      safety: {
        noDeviceOutput: true,
        explicitConfirmation: false,
        finalStopExpected: false,
      },
    });
  });

  it('probes a loopback HTTP bridge with the configured auth header', async () => {
    let received = null;
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => { body += chunk.toString(); });
      req.on('end', () => {
        received = {
          method: req.method,
          auth: req.headers['x-bridge-key'],
          payload: JSON.parse(body),
        };
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ ok: true, action: received.payload.action }));
      });
    });
    const port = await listen(server);

    try {
      const result = await thirdPartyBridgeService.probeBridge({
        id: 'dg-http',
        adapterId: 'dglab-coyote',
        transport: 'http',
        endpoint: `http://127.0.0.1:${port}/bridge`,
        apiKey: 'secret-token',
        authHeaderName: 'X-Bridge-Key',
      }, { source: 'jest' });

      expect(result).toMatchObject({
        ok: true,
        bridge: { id: 'dg-http', apiKey: '', apiKeySaved: true },
        result: { transport: 'http', status: 200, body: { ok: true, action: 'probe' } },
      });
      expect(received).toMatchObject({
        method: 'POST',
        auth: 'secret-token',
        payload: {
          action: 'probe',
          adapterId: 'dglab-coyote',
          safety: { noDeviceOutput: true },
        },
      });
    } finally {
      await closeServer(server);
    }
  });

  it('rejects HTTP bridge acknowledgements that explicitly fail', async () => {
    const server = http.createServer((req, res) => {
      req.resume();
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: false, message: 'device offline' }));
    });
    const port = await listen(server);

    try {
      await expect(thirdPartyBridgeService.probeBridge({
        id: 'dg-http-fail',
        adapterId: 'dglab-coyote',
        transport: 'http',
        endpoint: `http://127.0.0.1:${port}/bridge`,
      })).rejects.toMatchObject({
        code: 'THIRD_PARTY_BRIDGE_ACK_FAILED',
        status: 502,
        message: 'device offline',
      });
    } finally {
      await closeServer(server);
    }
  });

  it('preserves successful bridge capabilities, state, and device ack details', async () => {
    const server = http.createServer((req, res) => {
      req.resume();
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({
        ok: true,
        capabilities: ['waveform', 'battery'],
        state: { connected: true, output: 0 },
        device: { id: 'dg-main', family: 'coyote-v3' },
      }));
    });
    const port = await listen(server);

    try {
      const result = await thirdPartyBridgeService.probeBridge({
        id: 'dg-http-rich',
        adapterId: 'dglab-coyote',
        transport: 'http',
        endpoint: `http://127.0.0.1:${port}/bridge`,
      });

      expect(result.result).toMatchObject({
        ok: true,
        transport: 'http',
        capabilities: ['waveform', 'battery'],
        state: { connected: true, output: 0 },
        device: { id: 'dg-main', family: 'coyote-v3' },
      });
    } finally {
      await closeServer(server);
    }
  });

  it('probes a loopback WebSocket bridge and receives its acknowledgement', async () => {
    let received = null;
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    wss.on('connection', (ws) => {
      ws.on('message', (data) => {
        received = JSON.parse(data.toString());
        ws.send(JSON.stringify({ ok: true, action: received.action, bridgeId: received.bridgeId }));
      });
    });
    const port = await listen(server);

    try {
      const result = await thirdPartyBridgeService.probeBridge({
        id: 'yoko-ws',
        adapterId: 'yokonex-open',
        transport: 'websocket',
        endpoint: `ws://127.0.0.1:${port}/bridge`,
      });

      expect(result).toMatchObject({
        ok: true,
        bridge: { id: 'yoko-ws', adapterId: 'yokonex-open' },
        result: { transport: 'websocket', body: { ok: true, action: 'probe', bridgeId: 'yoko-ws' } },
      });
      expect(received).toMatchObject({
        action: 'probe',
        adapterId: 'yokonex-open',
        safety: { noDeviceOutput: true },
      });
    } finally {
      wss.close();
      await closeServer(server);
    }
  });

  it('probes a YCY API-bridge websocket by waiting for status instead of the connect push', async () => {
    const received = [];
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    wss.on('connection', (ws) => {
      ws.send(JSON.stringify({ type: 'connected', clientId: 'browser-client' }));
      ws.on('message', (data) => {
        const payload = JSON.parse(data.toString());
        received.push(payload);
        if (payload.type === 'getStatus') {
          ws.send(JSON.stringify({
            type: 'status',
            data: {
              isReady: true,
              wsConnected: true,
              imConnected: true,
            },
          }));
        }
      });
    });
    const port = await listen(server);

    try {
      const result = await thirdPartyBridgeService.probeBridge({
        id: 'ycy-api',
        adapterId: 'yokonex-open',
        transport: 'websocket',
        dialect: 'ycy-api-bridge',
        endpoint: `ws://127.0.0.1:${port}/bridge`,
      });

      expect(result).toMatchObject({
        ok: true,
        bridge: { id: 'ycy-api', dialect: 'ycy-api-bridge' },
        result: {
          transport: 'websocket',
          dialect: 'ycy-api-bridge',
          state: {
            isReady: true,
            wsConnected: true,
            imConnected: true,
          },
          sent: { type: 'getStatus' },
        },
      });
      expect(received).toEqual([expect.objectContaining({ type: 'getStatus' })]);
    } finally {
      wss.close();
      await closeServer(server);
    }
  });

  it('rejects a YCY API-bridge probe when the bridge is connected but not ready', async () => {
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    wss.on('connection', (ws) => {
      ws.send(JSON.stringify({ type: 'connected', clientId: 'browser-client' }));
      ws.on('message', () => {
        ws.send(JSON.stringify({
          type: 'status',
          data: {
            isReady: false,
            wsConnected: true,
            imConnected: false,
          },
        }));
      });
    });
    const port = await listen(server);

    try {
      await expect(thirdPartyBridgeService.probeBridge({
        id: 'ycy-not-ready',
        adapterId: 'yokonex-open',
        transport: 'websocket',
        dialect: 'ycy-api-bridge',
        endpoint: `ws://127.0.0.1:${port}/bridge`,
      })).rejects.toMatchObject({
        code: 'THIRD_PARTY_BRIDGE_ACK_FAILED',
        status: 502,
        message: 'YCY API-bridge 已连接但未就绪',
      });
    } finally {
      wss.close();
      await closeServer(server);
    }
  });

  it('executes YCY API-bridge commands with a mapped command id', async () => {
    const received = [];
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    wss.on('connection', (ws) => {
      ws.send(JSON.stringify({ type: 'connected', clientId: 'browser-client' }));
      ws.on('message', (data) => {
        const payload = JSON.parse(data.toString());
        received.push(payload);
        if (payload.type === 'sendCommand') {
          ws.send(JSON.stringify({ type: 'commandResult', commandId: payload.commandId, success: true }));
        }
      });
    });
    const port = await listen(server);

    try {
      const result = await thirdPartyBridgeService.executeAction({
        deviceId: 'yoko',
        action: 'set',
        capability: 'waveform',
        intensity: 20,
        durationMs: 0,
        waveformId: 'game_tick',
      }, {
        adapterId: 'yokonex-open',
        brand: 'YCY/Yokonex',
      }, {
        id: 'ycy-api',
        adapterId: 'yokonex-open',
        transport: 'websocket',
        dialect: 'ycy-api-bridge',
        endpoint: `ws://127.0.0.1:${port}/bridge`,
      });

      expect(result).toMatchObject({
        ok: true,
        bridgeId: 'ycy-api',
        result: {
          dialect: 'ycy-api-bridge',
          commandId: 'game_tick',
          sent: { type: 'sendCommand', commandId: 'game_tick' },
        },
      });
      expect(received).toEqual([{ type: 'sendCommand', commandId: 'game_tick' }]);
    } finally {
      wss.close();
      await closeServer(server);
    }
  });

  it('rejects YCY API-bridge output without an explicit command mapping', async () => {
    await expect(thirdPartyBridgeService.executeAction({
      deviceId: 'yoko',
      action: 'set',
      capability: 'strength',
      intensity: 20,
      durationMs: 0,
    }, {
      adapterId: 'yokonex-open',
      brand: 'YCY/Yokonex',
    }, {
      id: 'ycy-api',
      adapterId: 'yokonex-open',
      transport: 'websocket',
      dialect: 'ycy-api-bridge',
      endpoint: 'ws://127.0.0.1:8920/bridge',
    })).rejects.toMatchObject({
      code: 'THIRD_PARTY_BRIDGE_COMMAND_REQUIRED',
      status: 400,
    });
  });

  it('rejects WebSocket bridge acknowledgements that explicitly fail', async () => {
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    wss.on('connection', (ws) => {
      ws.once('message', () => {
        ws.send(JSON.stringify({ ok: false, message: 'pairing required' }));
      });
    });
    const port = await listen(server);

    try {
      await expect(thirdPartyBridgeService.probeBridge({
        id: 'yoko-ws-fail',
        adapterId: 'yokonex-open',
        transport: 'websocket',
        endpoint: `ws://127.0.0.1:${port}/bridge`,
      })).rejects.toMatchObject({
        code: 'THIRD_PARTY_BRIDGE_ACK_FAILED',
        status: 502,
        message: 'pairing required',
      });
    } finally {
      wss.close();
      await closeServer(server);
    }
  });

  it('rejects non-JSON WebSocket bridge acknowledgements', async () => {
    const server = http.createServer();
    const wss = new WebSocketServer({ server });
    wss.on('connection', (ws) => {
      ws.once('message', () => {
        ws.send('ok');
      });
    });
    const port = await listen(server);

    try {
      await expect(thirdPartyBridgeService.probeBridge({
        id: 'yoko-ws-text',
        adapterId: 'yokonex-open',
        transport: 'websocket',
        endpoint: `ws://127.0.0.1:${port}/bridge`,
      })).rejects.toMatchObject({
        code: 'THIRD_PARTY_BRIDGE_ACK_INVALID',
        status: 502,
      });
    } finally {
      wss.close();
      await closeServer(server);
    }
  });

  it('maps bridge ack failures through the device adapter probe route', async () => {
    const server = http.createServer((req, res) => {
      req.resume();
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: false, message: 'not paired' }));
    });
    const port = await listen(server);

    try {
      const res = await request(createApp())
        .post('/api/device-adapters/third-party-bridges/probe')
        .send({
          id: 'dg-http-route-fail',
          adapterId: 'dglab-coyote',
          transport: 'http',
          endpoint: `http://127.0.0.1:${port}/bridge`,
        });

      expect(res.status).toBe(502);
      expect(res.body.error).toMatchObject({
        code: 'THIRD_PARTY_BRIDGE_ACK_FAILED',
        message: 'not paired',
      });
    } finally {
      await closeServer(server);
    }
  });

  it('blocks remote bridge probes unless the user explicitly allows remote endpoints', async () => {
    await expect(thirdPartyBridgeService.probeBridge({
      id: 'remote-dg',
      adapterId: 'dglab-coyote',
      transport: 'http',
      endpoint: 'https://example.com/dglab',
    })).rejects.toMatchObject({
      code: 'THIRD_PARTY_BRIDGE_REMOTE_DENIED',
      status: 403,
    });
  });

  it('executes mock bridge actions without touching native deviceSpirit', async () => {
    const result = await thirdPartyBridgeService.executeAction({
      deviceId: 'dg',
      action: 'set',
      capability: 'waveform',
      intensity: 20,
      durationMs: 300,
      waveformId: 'wf01',
    }, {
      adapterId: 'dglab-coyote',
      brand: 'DG-Lab',
    }, {
      id: 'mock-dg',
      adapterId: 'dglab-coyote',
      transport: 'mock',
      enabled: true,
    });

    expect(result).toMatchObject({
      ok: true,
      bridgeId: 'mock-dg',
      transport: 'mock',
      result: { mocked: true },
      scheduledStop: expect.objectContaining({ deviceId: 'dg' }),
    });
  });
});
