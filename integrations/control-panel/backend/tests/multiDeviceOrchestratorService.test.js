'use strict';

const express = require('express');
const request = require('supertest');

jest.mock('../services/deviceSpiritService', () => ({
  runTestPulse: jest.fn(async (input) => ({ ok: true, mocked: true, input })),
  stopOutput: jest.fn(async (input) => ({ ok: true, mocked: true, input })),
}));

const orchestrator = require('../services/multiDeviceOrchestratorService');
const deviceSpiritService = require('../services/deviceSpiritService');
const outputSafetyService = require('../services/outputSafetyService');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/orchestrator', require('../routes/orchestrator'));
  return app;
}

const devices = [
  { id: 'native', name: '寸止玩法设备', type: 'CUNZHI01', connected: true },
  { id: 'dg', name: 'DG-Lab Coyote', type: 'COYOTE', connected: true },
  { id: 'unknown', name: 'Unknown', type: 'UNKNOWN', connected: true },
];

describe('multiDeviceOrchestratorService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await outputSafetyService.flush('test-cleanup');
  });

  it('plans AI autonomous output across multiple device brands with hard clamps', () => {
    const plan = orchestrator.planIntent({
      source: 'ai',
      capability: 'pulse',
      intensity: 99,
      durationMs: 99999,
      targets: [{ id: 'native' }, { id: 'dg', capability: 'waveform', waveformId: 'wf01' }],
    }, {
      devices,
      limits: { maxIntensity: 42, maxDurationMs: 3000 },
      nowMs: Date.parse('2026-07-25T00:00:00.000Z'),
    });

    expect(plan.ok).toBe(true);
    expect(plan.mode).toBe('autonomous');
    expect(plan.actions).toHaveLength(2);
    expect(plan.actions[0]).toMatchObject({
      deviceId: 'native',
      capability: 'shock',
      intensity: 42,
      durationMs: 3000,
    });
    expect(plan.actions[1]).toMatchObject({
      deviceId: 'dg',
      capability: 'waveform',
      waveformId: 'wf01',
      intensity: 42,
    });
  });

  it('makes AI yield when a local play session owns the device rhythm', () => {
    const plan = orchestrator.planIntent({
      source: 'ai',
      deviceId: 'native',
      intensity: 30,
    }, {
      devices,
      localPlayActive: true,
    });

    expect(plan.ok).toBe(true);
    expect(plan.mode).toBe('yielded-to-local-play');
    expect(plan.actions).toEqual([]);
    expect(plan.rejected[0].reason).toMatch(/本地玩法运行中/);
  });

  it('allows local play and manual sources while local play is active', () => {
    const plan = orchestrator.planIntent({
      source: 'play',
      deviceId: 'native',
      capability: 'strength',
      intensity: 26,
      durationMs: 800,
    }, {
      devices,
      localPlayActive: true,
    });

    expect(plan.mode).toBe('local-play');
    expect(plan.actions[0]).toMatchObject({
      deviceId: 'native',
      capability: 'strength',
      intensity: 26,
      durationMs: 800,
    });
  });

  it('plans emergency stop for every output capability on the target device', () => {
    const plan = orchestrator.planIntent({
      source: 'emergency',
      kind: 'stop',
      deviceId: 'native',
      reason: '用户暂停',
    }, { devices });

    expect(plan.priority).toBe(100);
    expect(plan.actions.map((action) => action.action)).toEqual(['stop', 'stop']);
    expect(plan.actions.map((action) => action.capability)).toEqual(expect.arrayContaining(['strength', 'shock']));
  });

  it('rejects unknown devices instead of pretending they are controllable', () => {
    const plan = orchestrator.planIntent({
      source: 'ai',
      deviceId: 'unknown',
      capability: 'waveform',
      intensity: 20,
    }, { devices });

    expect(plan.ok).toBe(false);
    expect(plan.actions).toEqual([]);
    expect(plan.rejected[0].reason).toMatch(/不支持请求的输出能力/);
  });

  it('rejects a device owned by another controller unless the intent is emergency stop', () => {
    const conflict = orchestrator.planIntent({
      source: 'ai',
      deviceId: 'native',
      intensity: 20,
    }, {
      devices,
      requesterId: 'global-xiaonian',
      activeOwner: { clientId: 'sillytavern-bridge', deviceId: 'native' },
    });

    expect(conflict.ok).toBe(false);
    expect(conflict.rejected[0].reason).toMatch(/占用/);

    const stop = orchestrator.planIntent({
      source: 'emergency',
      kind: 'stop',
      deviceId: 'native',
    }, {
      devices,
      requesterId: 'global-xiaonian',
      activeOwner: { clientId: 'sillytavern-bridge', deviceId: 'native' },
    });
    expect(stop.actions.length).toBeGreaterThan(0);
  });

  it('builds an executable native-only plan and rejects unfinished brand executors', () => {
    const plan = orchestrator.planIntent({
      source: 'ai',
      capability: 'pulse',
      intensity: 35,
      durationMs: 900,
      targets: [{ id: 'native' }, { id: 'dg' }],
    }, { devices });

    const execution = orchestrator.buildExecutionPlan(plan, { devices });
    expect(execution.executable).toHaveLength(1);
    expect(execution.thirdPartyExecutable).toHaveLength(0);
    expect(execution.executable[0]).toMatchObject({
      deviceId: 'native',
      nativeCapability: 'shock',
    });
    expect(execution.rejected[0]).toMatchObject({
      deviceId: 'dg',
      reason: expect.stringContaining('协议执行器尚未接入'),
    });
  });

  it('routes non-native brands through an explicitly configured third-party bridge', () => {
    const plan = orchestrator.planIntent({
      source: 'ai',
      deviceId: 'dg',
      capability: 'waveform',
      waveformId: 'wf01',
      intensity: 28,
      durationMs: 900,
    }, { devices });

    const execution = orchestrator.buildExecutionPlan(plan, {
      devices,
      thirdPartyBridges: [
        { id: 'mock-dg', adapterId: 'dglab-coyote', transport: 'mock', enabled: true },
      ],
    });

    expect(execution.executable).toHaveLength(0);
    expect(execution.thirdPartyExecutable).toHaveLength(1);
    expect(execution.thirdPartyExecutable[0]).toMatchObject({
      deviceId: 'dg',
      adapterId: 'dglab-coyote',
      bridge: expect.objectContaining({ id: 'mock-dg', transport: 'mock' }),
    });
  });

  it('executes native actions through deviceSpirit only when explicitly invoked', async () => {
    const result = await orchestrator.executeIntent({
      source: 'ai',
      deviceId: 'native',
      capability: 'strength',
      intensity: 40,
      durationMs: 1200,
    }, { devices });

    expect(result.executed).toBe(1);
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'native',
      capability: 'strength',
      value: 102,
      durationMs: 1200,
      source: 'ai',
      waitForCompletion: true,
      route: 'orchestrator',
    }));
  });

  it('executes emergency stops through the native stop path', async () => {
    const result = await orchestrator.executeIntent({
      source: 'emergency',
      kind: 'stop',
      deviceId: 'native',
    }, { devices });

    expect(result.executed).toBe(2);
    expect(deviceSpiritService.stopOutput).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'native',
      source: 'manual',
      note: expect.any(String),
    }));
  });

  it('executes confirmed third-party bridge actions through the orchestrator', async () => {
    const result = await orchestrator.executeIntent({
      source: 'ai',
      deviceId: 'dg',
      capability: 'waveform',
      waveformId: 'wf01',
      intensity: 30,
      durationMs: 800,
    }, {
      devices,
      thirdPartyBridges: [
        { id: 'mock-dg', adapterId: 'dglab-coyote', transport: 'mock', enabled: true },
      ],
    });

    expect(result.executed).toBe(1);
    expect(result.thirdPartyExecuted).toBe(1);
    expect(result.results[0]).toMatchObject({
      ok: true,
      deviceId: 'dg',
      bridgeId: 'mock-dg',
      adapterId: 'dglab-coyote',
    });
    expect(result.results[0].result.result.body).toMatchObject({
      protocol: 'st-iot-bridge.third-party.v1',
      action: 'set',
      waveformId: 'wf01',
      safety: { orchestrated: true, finalStopExpected: true },
    });
  });
});

describe('orchestrator route', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await outputSafetyService.flush('test-cleanup');
  });

  it('returns a plan preview without executing device output', async () => {
    const res = await request(createApp())
      .post('/api/orchestrator/plan')
      .send({
        intent: { source: 'ai', deviceId: 'dg', capability: 'waveform', intensity: 88 },
        context: { devices, limits: { maxIntensity: 33 } },
      });

    expect(res.status).toBe(200);
    expect(res.body.actions[0]).toMatchObject({
      deviceId: 'dg',
      capability: 'waveform',
      intensity: 33,
    });
    expect(res.body.audit.safety).toBe('planned-only');
    expect(deviceSpiritService.runTestPulse).not.toHaveBeenCalled();
  });

  it('requires an explicit confirmation phrase before executing output', async () => {
    const res = await request(createApp())
      .post('/api/orchestrator/execute')
      .send({
        intent: { source: 'ai', deviceId: 'native', capability: 'strength', intensity: 20 },
        context: { devices },
      });

    expect(res.status).toBe(428);
    expect(deviceSpiritService.runTestPulse).not.toHaveBeenCalled();
  });

  it('executes confirmed native output through the orchestrator path', async () => {
    const res = await request(createApp())
      .post('/api/orchestrator/execute')
      .send({
        confirm: orchestrator.EXECUTE_CONFIRMATION,
        intent: { source: 'ai', deviceId: 'native', capability: 'strength', intensity: 20, durationMs: 500 },
        context: { devices },
      });

    expect(res.status).toBe(200);
    expect(res.body.executed).toBe(1);
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledTimes(1);
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      waitForCompletion: true,
    }));
  });

  it('executes confirmed third-party bridge output when a bridge is provided', async () => {
    const res = await request(createApp())
      .post('/api/orchestrator/execute')
      .send({
        confirm: orchestrator.EXECUTE_CONFIRMATION,
        intent: { source: 'ai', deviceId: 'dg', capability: 'waveform', waveformId: 'wf01', intensity: 20, durationMs: 500 },
        context: {
          devices,
          thirdPartyBridges: [
            { id: 'mock-dg', adapterId: 'dglab-coyote', transport: 'mock', enabled: true },
          ],
        },
      });

    expect(res.status).toBe(200);
    expect(res.body.executed).toBe(1);
    expect(res.body.thirdPartyExecuted).toBe(1);
    expect(deviceSpiritService.runTestPulse).not.toHaveBeenCalled();
  });
});
