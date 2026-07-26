'use strict';

const http = require('http');
const { WebSocketServer } = require('ws');

const dglabCompanionBridgeService = require('../services/dglabCompanionBridgeService');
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

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function createDglabServer(options = {}) {
  const received = [];
  const server = http.createServer();
  const wss = new WebSocketServer({ server });
  const clients = new Set();
  const clientId = options.clientId || 'dg-client-1';
  const targetId = options.targetId || 'dg-app-1';

  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.on('close', () => clients.delete(ws));
    ws.send(JSON.stringify({
      type: 'bind',
      clientId,
      targetId: '',
      message: 'targetId',
    }));
    if (options.autoBind) {
      setTimeout(() => {
        ws.send(JSON.stringify({
          type: 'bind',
          clientId,
          targetId,
          message: '200',
        }));
      }, options.bindDelayMs || 0);
    }
    ws.on('message', (data) => {
      const body = JSON.parse(data.toString());
      received.push(body);
      if (options.onMessage) options.onMessage(body, ws);
    });
  });

  const port = await listen(server);
  return {
    endpoint: `ws://127.0.0.1:${port}`,
    received,
    close: async () => {
      for (const client of clients) {
        try { client.terminate(); } catch (_) {}
      }
      wss.close();
      await closeServer(server);
    },
  };
}

describe('dglabCompanionBridgeService', () => {
  afterEach(async () => {
    await dglabCompanionBridgeService.closeAll();
    await outputSafetyService.flush('test-cleanup');
  });

  it('parses DG-Lab bind and strength messages from the AstrBot APP protocol', () => {
    expect(dglabCompanionBridgeService.parseBindMessage({
      type: 'bind',
      clientId: 'client',
      targetId: '',
      message: 'targetId',
    })).toMatchObject({
      intro: true,
      clientId: 'client',
    });

    expect(dglabCompanionBridgeService.parseBindMessage({
      type: 'bind',
      clientId: 'client',
      targetId: 'app',
      message: '200',
    })).toMatchObject({
      bound: true,
      clientId: 'client',
      targetId: 'app',
    });

    expect(dglabCompanionBridgeService.parseStrengthReport('strength-3+4+200+180')).toEqual({
      channelA: 3,
      channelB: 4,
      limitA: 200,
      limitB: 180,
    });
  });

  it('reports waiting for APP bind separately from ready during probe', async () => {
    const server = await createDglabServer();
    try {
      const result = await thirdPartyBridgeService.probeBridge({
        id: 'dg-companion-waiting',
        adapterId: 'dglab-coyote',
        transport: 'websocket',
        dialect: 'dglab-app-companion',
        endpoint: server.endpoint,
        timeoutMs: 700,
      });

      expect(result.result).toMatchObject({
        ok: true,
        dialect: 'dglab-app-companion',
        ready: false,
        state: {
          connected: true,
          ready: false,
          clientId: 'dg-client-1',
        },
      });
      expect(result.result.pairingUrl).toContain('DGLAB-SOCKET');
      expect(server.received).toEqual([]);
    } finally {
      await server.close();
    }
  });

  it('rejects output before the DG-Lab APP is bound', async () => {
    const server = await createDglabServer();
    try {
      await expect(thirdPartyBridgeService.executeAction({
        deviceId: 'dg',
        action: 'set',
        capability: 'dualChannelPulse',
        intensity: 20,
        durationMs: 0,
      }, {
        adapterId: 'dglab-coyote',
        brand: 'DG-Lab',
      }, {
        id: 'dg-companion-unbound',
        adapterId: 'dglab-coyote',
        transport: 'websocket',
        dialect: 'dglab-app-companion',
        endpoint: server.endpoint,
        timeoutMs: 300,
      })).rejects.toMatchObject({
        code: 'DGLAB_COMPANION_NOT_BOUND',
        status: 409,
      });
      expect(server.received).toEqual([]);
    } finally {
      await server.close();
    }
  });

  it('translates strength output into exact DG-Lab strength-channel+mode+value messages', async () => {
    const server = await createDglabServer({ autoBind: true });
    try {
      const result = await thirdPartyBridgeService.executeAction({
        deviceId: 'dg',
        action: 'set',
        capability: 'dualChannelPulse',
        channel: 'B',
        intensity: 37,
        durationMs: 0,
      }, {
        adapterId: 'dglab-coyote',
        brand: 'DG-Lab',
      }, {
        id: 'dg-companion-strength',
        adapterId: 'dglab-coyote',
        transport: 'websocket',
        dialect: 'dglab-app-companion',
        endpoint: server.endpoint,
        timeoutMs: 700,
      });

      await delay(20);
      expect(result.result).toMatchObject({
        ok: true,
        dialect: 'dglab-app-companion',
        sent: ['strength-2+2+74'],
      });
      expect(server.received.map((item) => item.message)).toEqual(['strength-2+2+74']);
    } finally {
      await server.close();
    }
  });

  it('sends stop as clear queues plus zero strength for both DG-Lab channels', async () => {
    const server = await createDglabServer({ autoBind: true });
    try {
      await thirdPartyBridgeService.executeAction({
        deviceId: 'dg',
        action: 'stop',
        capability: 'dualChannelPulse',
        intensity: 0,
        durationMs: 0,
      }, {
        adapterId: 'dglab-coyote',
        brand: 'DG-Lab',
      }, {
        id: 'dg-companion-stop',
        adapterId: 'dglab-coyote',
        transport: 'websocket',
        dialect: 'dglab-app-companion',
        endpoint: server.endpoint,
        timeoutMs: 700,
      });

      await delay(20);
      expect(server.received.map((item) => item.message)).toEqual([
        'clear-1',
        'clear-2',
        'strength-1+2+0',
        'strength-2+2+0',
      ]);
    } finally {
      await server.close();
    }
  });

  it('requires explicit pulse frames for waveform output and never invents waveformId data', async () => {
    await expect(thirdPartyBridgeService.executeAction({
      deviceId: 'dg',
      action: 'set',
      capability: 'waveform',
      waveformId: 'soft-ramp',
      intensity: 20,
      durationMs: 0,
    }, {
      adapterId: 'dglab-coyote',
      brand: 'DG-Lab',
    }, {
      id: 'dg-companion-wave-missing',
      adapterId: 'dglab-coyote',
      transport: 'websocket',
      dialect: 'dglab-app-companion',
      endpoint: 'ws://127.0.0.1:1',
      timeoutMs: 300,
    })).rejects.toMatchObject({
      code: 'DGLAB_COMPANION_WAVEFORM_FRAMES_REQUIRED',
      status: 400,
    });
  });

  it('sends explicit waveform frames as pulse-A/B payloads and caps frame count', async () => {
    const server = await createDglabServer({ autoBind: true });
    const frames = Array.from({ length: 105 }, (_, index) => {
      const value = (index % 255).toString(16).toUpperCase().padStart(2, '0');
      return `${value}${value}${value}${value}01020304`;
    });

    try {
      const result = await thirdPartyBridgeService.executeAction({
        deviceId: 'dg',
        action: 'set',
        capability: 'waveform',
        channel: 'A',
        waveformFrames: frames,
        intensity: 20,
        durationMs: 0,
      }, {
        adapterId: 'dglab-coyote',
        brand: 'DG-Lab',
      }, {
        id: 'dg-companion-wave',
        adapterId: 'dglab-coyote',
        transport: 'websocket',
        dialect: 'dglab-app-companion',
        endpoint: server.endpoint,
        timeoutMs: 700,
      });

      await delay(20);
      expect(result.result.meta).toMatchObject({
        strengthValue: 40,
        frameCount: 100,
        originalFrameCount: 105,
        truncated: true,
      });
      expect(server.received[0].message).toBe('clear-1');
      expect(server.received[1].message).toBe('strength-1+2+40');
      expect(server.received[2].message).toMatch(/^pulse-A:\[/);
      expect(JSON.parse(server.received[2].message.replace('pulse-A:', ''))).toHaveLength(100);
    } finally {
      await server.close();
    }
  });

  it('can convert explicit frame objects into DG-Lab HEX frames', () => {
    const result = dglabCompanionBridgeService.normalizePulseFrames([{
      freqs: [10, 100, 600, 1000],
      strengths: [0, 25, 50, 100],
    }]);

    expect(result.frames).toEqual(['0A64C8F000193264']);
  });
});
