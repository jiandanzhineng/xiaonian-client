'use strict';

const guard = require('../services/realtimeGuardService');

function createHarness(options = {}) {
  let trustedReadingHandler = null;
  let actuatorHandler = null;
  let connectionHandler = null;
  let outputGuard = null;
  const devices = new Map(Object.entries(options.devices || {
    'dev-a': { id: 'dev-a', type: 'CUNZHI01', connected: true },
  }));
  const stopOutput = options.stopOutput || jest.fn(async () => ({
    ok: true,
    expectedState: { power: 0, shock: 0, voltage: 0 },
    applied: {
      receivedAt: Date.now(),
      observed: { power: 0, shock: 0, voltage: 0 },
    },
  }));
  const reportingService = options.reportingService || {
    beginLiveMonitoring: jest.fn(),
    endLiveMonitoring: jest.fn(),
  };

  const sensorStream = {
    getMaxScale: jest.fn(() => 100),
    normalizeValue: jest.fn((value, scale) => Math.max(0, Math.min(100, (Number(value) / Number(scale || 100)) * 100))),
    onTrustedReading: jest.fn((handler) => {
      trustedReadingHandler = handler;
      return () => { trustedReadingHandler = null; };
    }),
  };
  const deviceService = {
    getDeviceById: jest.fn((deviceId) => devices.get(deviceId) || null),
    getExpectedSafetySensorKinds: jest.fn((deviceId) => (
      devices.get(deviceId)?.type === 'CUNZHI01'
        ? ['sphincterPressure', 'tiptoePressure']
        : []
    )),
    onActuatorCommand: jest.fn((handler) => {
      actuatorHandler = handler;
      return () => { actuatorHandler = null; };
    }),
    onConnectionChange: jest.fn((handler) => {
      connectionHandler = handler;
      return () => { connectionHandler = null; };
    }),
    setOutputStartGuard: jest.fn((handler) => {
      outputGuard = handler;
      return () => { outputGuard = null; };
    }),
  };
  const realtimeGuard = {
    enabled: true,
    predictionMode: 'off',
    hardLimitPct: 90,
    warningLimitPct: 70,
    recoveryLimitPct: 50,
    staleAfterMs: 1250,
    recoveryHoldMs: 250,
    stopRetryMaxAttempts: 3,
    stopRetryDelayMs: 250,
    ...options.config,
  };

  guard.start({
    sensorStream,
    deviceService,
    stopOutput,
    getConfig: () => ({ realtimeGuard }),
    reportingService,
  });

  function emitReading(deviceId, kind, value, overrides = {}) {
    return trustedReadingHandler?.({
      deviceId,
      kind,
      value,
      source: 'device',
      trusted: true,
      sourceAt: Date.now(),
      receivedAt: Date.now(),
      ...overrides,
    });
  }

  function startOutput(deviceId = 'dev-a') {
    const event = { deviceId, channel: 'strength', active: true, value: 40 };
    outputGuard(event);
    actuatorHandler({ ...event, dispatchedAt: Date.now() });
  }

  return {
    devices,
    stopOutput,
    reportingService,
    emitReading,
    startOutput,
    get outputGuard() { return outputGuard; },
    get connectionHandler() { return connectionHandler; },
  };
}

async function settlePromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function captureError(run) {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error('expected operation to throw');
}

describe('realtimeGuardService', () => {
  beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-07-28T00:00:00.000Z'));
    await guard.shutdown({ flush: false });
    guard.__test.resetForTests();
  });

  afterEach(async () => {
    await guard.shutdown({ flush: false });
    guard.__test.resetForTests();
    jest.useRealTimers();
  });

  it('fails closed before CUNZHI01 output when no trusted sensor history exists', () => {
    const harness = createHarness();

    expect(captureError(() => harness.outputGuard({ deviceId: 'dev-a', active: true, channel: 'strength', value: 20 })))
      .toMatchObject({ code: 'REALTIME_GUARD_SENSOR_MISSING' });
    expect(guard.getStatus().devices[0]).toMatchObject({ latched: true, activeOutput: false });
  });

  it('requires both declared sensor channels and rejects a stale channel', () => {
    const harness = createHarness();
    harness.emitReading('dev-a', 'sphincterPressure', 20);

    expect(captureError(() => harness.outputGuard({ deviceId: 'dev-a', active: true, channel: 'strength', value: 20 })))
      .toMatchObject({ code: 'REALTIME_GUARD_SENSOR_MISSING' });

    guard.__test.resetForTests();
    harness.emitReading('dev-a', 'sphincterPressure', 20);
    harness.emitReading('dev-a', 'tiptoePressure', 20);
    jest.advanceTimersByTime(1251);

    expect(captureError(() => harness.outputGuard({ deviceId: 'dev-a', active: true, channel: 'strength', value: 20 })))
      .toMatchObject({ code: 'REALTIME_GUARD_SENSOR_STALE' });
  });

  it('does not accept an untrusted caller-labelled device sample', () => {
    const harness = createHarness();

    guard.handleReading({
      deviceId: 'dev-a',
      kind: 'sphincterPressure',
      value: 10,
      source: 'device',
      trusted: false,
    });

    expect(captureError(() => harness.outputGuard({ deviceId: 'dev-a', active: true, channel: 'strength', value: 20 })))
      .toMatchObject({ code: 'REALTIME_GUARD_SENSOR_MISSING' });
  });

  it('isolates latches and readings between devices', () => {
    const harness = createHarness({
      devices: {
        'dev-a': { id: 'dev-a', type: 'CUNZHI01', connected: true },
        'dev-b': { id: 'dev-b', type: 'CUNZHI01', connected: true },
      },
    });
    harness.emitReading('dev-a', 'sphincterPressure', 95);
    harness.emitReading('dev-a', 'tiptoePressure', 20);
    harness.emitReading('dev-b', 'sphincterPressure', 25);
    harness.emitReading('dev-b', 'tiptoePressure', 30);

    expect(captureError(() => harness.outputGuard({ deviceId: 'dev-a', active: true, channel: 'strength', value: 20 })))
      .toMatchObject({ code: 'REALTIME_GUARD_LIMIT_REACHED' });
    expect(harness.outputGuard({ deviceId: 'dev-b', active: true, channel: 'strength', value: 20 }))
      .toMatchObject({ allowed: true, monitored: true });
  });

  it('stops an active output when a trusted reading reaches the hard limit', async () => {
    const harness = createHarness();
    harness.emitReading('dev-a', 'sphincterPressure', 20);
    harness.emitReading('dev-a', 'tiptoePressure', 20);
    harness.startOutput();

    harness.emitReading('dev-a', 'sphincterPressure', 92);
    await settlePromises();

    expect(harness.stopOutput).toHaveBeenCalledTimes(1);
    expect(harness.stopOutput).toHaveBeenCalledWith(expect.objectContaining({ deviceId: 'dev-a', source: 'system' }));
    expect(guard.getStatus().devices[0]).toMatchObject({
      latched: true,
      activeOutput: false,
      latestDecision: expect.objectContaining({ reason: 'hard-limit', stopStatus: 'confirmed-zero' }),
    });
  });

  it('stops when either required sensor goes stale during active output', async () => {
    const harness = createHarness();
    harness.emitReading('dev-a', 'sphincterPressure', 20);
    harness.emitReading('dev-a', 'tiptoePressure', 20);
    harness.startOutput();

    await jest.advanceTimersByTimeAsync(1251);
    await settlePromises();

    expect(harness.stopOutput).toHaveBeenCalledTimes(1);
    expect(guard.getStatus().devices[0].latestDecision).toMatchObject({ reason: 'sensor-stale' });
  });

  it('cancels guard-level stop retries during shutdown', async () => {
    const stopOutput = jest.fn(async () => { throw new Error('readback unavailable'); });
    const harness = createHarness({ stopOutput });
    harness.emitReading('dev-a', 'sphincterPressure', 20);
    harness.emitReading('dev-a', 'tiptoePressure', 20);
    harness.startOutput();
    harness.emitReading('dev-a', 'sphincterPressure', 95);
    await settlePromises();

    expect(stopOutput).toHaveBeenCalledTimes(1);
    await guard.shutdown({ flush: false });
    await jest.advanceTimersByTimeAsync(5000);
    expect(stopOutput).toHaveBeenCalledTimes(1);
  });

  it('boosts device reporting while latched so stale sensors can recover, and releases it after recovery', async () => {
    const harness = createHarness();
    harness.emitReading('dev-a', 'sphincterPressure', 20);
    harness.emitReading('dev-a', 'tiptoePressure', 20);
    harness.startOutput();

    await jest.advanceTimersByTimeAsync(1251);
    await settlePromises();

    expect(guard.getStatus().devices[0].latched).toBe(true);
    expect(harness.reportingService.beginLiveMonitoring).toHaveBeenCalledWith('dev-a');
    expect(harness.reportingService.endLiveMonitoring).not.toHaveBeenCalled();

    harness.emitReading('dev-a', 'sphincterPressure', 20);
    harness.emitReading('dev-a', 'tiptoePressure', 20);
    await jest.advanceTimersByTimeAsync(251);
    await settlePromises();
    harness.emitReading('dev-a', 'sphincterPressure', 20);
    harness.emitReading('dev-a', 'tiptoePressure', 20);

    expect(guard.getStatus().devices[0].latched).toBe(false);
    expect(harness.reportingService.endLiveMonitoring).toHaveBeenCalledWith('dev-a');
  });
});
