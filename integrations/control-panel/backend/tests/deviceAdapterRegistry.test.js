'use strict';

const express = require('express');
const request = require('supertest');

const adapterRegistry = require('../services/deviceAdapters/registry');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/device-adapters', require('../routes/deviceAdapters'));
  return app;
}

describe('device adapter registry', () => {
  it('keeps existing control-panel devices on the native adapter', () => {
    const device = adapterRegistry.normalizeDevice({
      id: 'dcda0cfa2734',
      name: '寸止玩法设备-2734',
      type: 'CUNZHI01',
      connected: true,
      data: { transport: 'mqtt', pressure: 12, pressure1: 7 },
    });

    expect(device.adapterId).toBe('native-control-panel');
    expect(device.brand).toBe('ST-IoT');
    expect(device.transport).toBe('mqtt');
    expect(device.outputCapabilities).toEqual(expect.arrayContaining(['strength', 'shock']));
    expect(device.sensorCapabilities).toEqual(expect.arrayContaining(['sphincterPressure', 'tiptoePressure']));
    expect(device.safety.requiresOrchestrator).toBe(true);
    expect(device.gaps).toEqual([]);
  });

  it('recognizes YCY/Yokonex candidates without emitting output commands', () => {
    const device = adapterRegistry.normalizeDevice({
      id: 'yoko-001',
      name: 'YCY Yokonex 兼容设备',
      type: 'YOKONEX',
      connected: false,
      data: { protocol: 'websocket' },
    });

    expect(device.adapterId).toBe('yokonex-open');
    expect(device.protocols).toEqual(expect.arrayContaining(['bluetooth', 'im', 'websocket', 'http']));
    expect(device.outputCapabilities).toEqual(expect.arrayContaining(['strength', 'vibration', 'waveform']));
    expect(device.safety.requiresExplicitConsent).toBe(true);
    expect(device.protocolSourceIds).toEqual(['ycy-yokonex-open-source']);
    expect(device.integrationStatus).toBe('indexed-only');
  });

  it('recognizes DG-Lab/Coyote candidates and exposes waveform-oriented abilities', () => {
    const device = adapterRegistry.normalizeDevice({
      id: 'dg-lab-v3',
      name: '郊狼 V3',
      type: 'COYOTE',
      connected: true,
      data: { vendor: 'DG-Lab' },
    });

    expect(device.adapterId).toBe('dglab-coyote');
    expect(device.outputCapabilities).toEqual(expect.arrayContaining(['dualChannelPulse', 'vibration', 'waveform']));
    expect(device.capabilities.find((cap) => cap.key === 'battery')).toMatchObject({ kind: 'status' });
    expect(device.protocolSourceIds).toEqual(['dglab-bluetooth-protocol']);
  });

  it('summarizes multiple brands for future multi-device orchestration', () => {
    const summary = adapterRegistry.summarizeDevices([
      { id: 'native', type: 'CUNZHI01' },
      { id: 'yoko', name: 'Yokonex' },
      { id: 'dg', name: 'DG-Lab Coyote' },
    ]);

    expect(summary.ok).toBe(true);
    expect(summary.deviceCount).toBe(3);
    expect(summary.brands).toEqual(expect.arrayContaining(['ST-IoT', 'YCY/Yokonex', 'DG-Lab']));
    expect(summary.outputDeviceCount).toBe(3);
  });

  it('keeps unknown devices read-only until an adapter exists', () => {
    const device = adapterRegistry.normalizeDevice({ id: 'mystery', type: 'UNKNOWN_SENSOR' });

    expect(device.adapterId).toBe('generic-unknown');
    expect(device.outputCapabilities).toEqual([]);
    expect(device.safety.requiresOrchestrator).toBe(false);
    expect(device.gaps[0]).toMatch(/未命中品牌适配器/);
  });
});

describe('device adapter routes', () => {
  it('exposes adapter catalog', async () => {
    const res = await request(createApp()).get('/api/device-adapters/catalog');

    expect(res.status).toBe(200);
    expect(res.body.adapters.map((item) => item.adapterId)).toEqual(expect.arrayContaining([
      'native-control-panel',
      'yokonex-open',
      'dglab-coyote',
    ]));
    const yokonex = res.body.adapters.find((item) => item.adapterId === 'yokonex-open');
    expect(yokonex.integrationStatus).toBe('indexed-only');
    expect(yokonex.protocolSources[0]).toMatchObject({
      repo: 'YCY-YOKONEX/YCY-YOKONEX-OpenSource',
      license: 'NOASSERTION',
    });
  });

  it('exposes protocol coverage without unlocking unverified real execution', async () => {
    const res = await request(createApp()).get('/api/device-adapters/coverage');

    expect(res.status).toBe(200);
    expect(res.body.safety).toMatchObject({ directExecutionAllowed: false });
    expect(res.body.matrix).toEqual(expect.arrayContaining([
      expect.objectContaining({
        brand: 'YCY/Yokonex',
        transports: expect.arrayContaining(['bluetooth', 'im', 'websocket', 'http']),
        realExecution: 'blocked',
      }),
      expect.objectContaining({
        brand: 'DG-Lab',
        deviceFamilies: expect.arrayContaining(['coyote-v2', 'coyote-v3', 'edging-sensor', 'vibrate-controller']),
        capabilities: expect.arrayContaining(['dualChannelPulse', 'waveform', 'vibration', 'sensor']),
        realExecution: 'blocked',
      }),
      expect.objectContaining({
        brand: 'Game Adapter Reference',
        capabilities: expect.arrayContaining(['gameEvent', 'ocr', 'screenContext']),
      }),
    ]));
  });

  it('exposes configurable third-party bridge slots without leaking secrets', async () => {
    const res = await request(createApp()).get('/api/device-adapters/third-party-bridges');

    expect(res.status).toBe(200);
    expect(res.body.supportedAdapters).toMatchObject({
      'dglab-coyote': expect.objectContaining({ brand: 'DG-Lab' }),
      'yokonex-open': expect.objectContaining({ brand: 'YCY/Yokonex' }),
    });
    expect(res.body.supportedDialects).toMatchObject({
      'st-iot-bridge-v1': expect.objectContaining({ ack: 'ok-json' }),
      'ycy-api-bridge': expect.objectContaining({ ack: 'status-or-commandResult' }),
    });
    expect(Array.isArray(res.body.bridges)).toBe(true);
    expect(res.body.bridges.every((bridge) => !bridge.apiKey)).toBe(true);
  });

  it('probes a temporary third-party bridge without touching live devices', async () => {
    const res = await request(createApp())
      .post('/api/device-adapters/third-party-bridges/probe')
      .send({
        id: 'mock-dg',
        adapterId: 'dglab-coyote',
        transport: 'mock',
        apiKey: 'secret',
      });

    expect(res.status).toBe(200);
    expect(res.body.bridge).toMatchObject({
      id: 'mock-dg',
      apiKey: '',
      apiKeySaved: true,
    });
    expect(res.body.result).toMatchObject({
      mocked: true,
      body: {
        action: 'probe',
        safety: { noDeviceOutput: true },
      },
    });
  });

  it('normalizes posted devices without touching live devices', async () => {
    const res = await request(createApp())
      .post('/api/device-adapters/normalize')
      .send({ devices: [{ id: 'dg', name: 'DG-Lab Coyote' }] });

    expect(res.status).toBe(200);
    expect(res.body.devices[0]).toMatchObject({
      adapterId: 'dglab-coyote',
      brand: 'DG-Lab',
    });
  });
});
