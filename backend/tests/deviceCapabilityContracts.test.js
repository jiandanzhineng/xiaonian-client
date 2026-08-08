'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { InMemoryControlPanelClient } = require('../services/inMemoryControlPanelClient');
const {
  GDDZ_DGLAB_CAPABILITIES,
  GDDZ_DGLAB_DEVICE_TYPE,
  GDDZ_YCY_CAPABILITIES,
  GDDZ_YCY_DEVICE_TYPE,
  YCY_CONTROLLER_PUBLIC_COMMIT,
  contractToDeviceTypeConfig,
  createDglabCoyoteContract,
  createGddzVirtualDglabDevice,
  createGddzVirtualYcyDevice,
  createYcyControllerPublicContract,
  validateCapabilityContract,
} = require('../services/deviceCapabilityContracts');
const { createTestRuntime } = require('./helpers');

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('GDDZ first-party YCY capability contracts', () => {
  test('records ycy-controller-public as first-party source without embedding tokens', () => {
    const contract = createYcyControllerPublicContract();
    const config = contractToDeviceTypeConfig(contract);

    assert.equal(contract.source.ownership, 'first-party-user-authorized');
    assert.equal(contract.source.commit, YCY_CONTROLLER_PUBLIC_COMMIT);
    assert.equal(contract.source.tokenPolicy, 'local-token-or-license-proof-never-persisted');
    assert.equal(config.type, GDDZ_YCY_DEVICE_TYPE);
    assert.deepEqual(config.capabilities, GDDZ_YCY_CAPABILITIES);
    assert.doesNotMatch(JSON.stringify(contract), /gh[pousr]_|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|token\\s*[:=]/i);
  });

  test('rejects duplicate capability ids and unsafe nonzero initial output', () => {
    const duplicate = createYcyControllerPublicContract();
    duplicate.capabilities = [...duplicate.capabilities, duplicate.capabilities[0]];
    assert.throws(
      () => validateCapabilityContract(duplicate),
      (error) => error.code === 'INVALID_DEVICE_CONTRACT',
    );

    const unsafe = createYcyControllerPublicContract();
    unsafe.initialData.speeds.A = 1;
    assert.throws(
      () => validateCapabilityContract(unsafe),
      (error) => error.code === 'UNSAFE_DEVICE_CONTRACT_DEFAULT',
    );
  });

  test('creates a virtual YCY device with all first-party outputs at zero', async () => {
    const device = createGddzVirtualYcyDevice({ id: 'virtual-ycy' });
    const client = new InMemoryControlPanelClient({ devices: [device] });
    const listed = (await client.listDevices())[0];
    const config = await client.getDeviceTypeConfig(GDDZ_YCY_DEVICE_TYPE);

    assert.equal(listed.id, 'virtual-ycy');
    assert.deepEqual(listed.data.speeds, { A: 0, B: 0, C: 0 });
    assert.deepEqual(listed.data.modes, { A: 0, B: 0, C: 0 });
    assert.equal(config.capabilityContract.source.ownership, 'first-party-user-authorized');
    assert.deepEqual(config.capabilities, GDDZ_YCY_CAPABILITIES);
  });

  test('virtual YCY speed and mode validate channels, ranges, and stop-all readback', async () => {
    const client = new InMemoryControlPanelClient({ devices: [createGddzVirtualYcyDevice({ id: 'virtual-ycy' })] });

    await client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'A', speedRaw: 12 });
    await client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'B', speedPercent: 50 });
    await client.invokeCapability('virtual-ycy', 'ycy.mode', 'set', { channel: 'C', mode: 7 });
    const active = await client.getDevice('virtual-ycy');
    assert.equal(active.data.speeds.A, 12);
    assert.equal(active.data.speeds.B, 20);
    assert.equal(active.data.speedPercents.B, 50);
    assert.equal(active.data.modes.C, 7);

    await client.invokeCapability('virtual-ycy', 'ycy.speed', 'stop', { channel: 'A' });
    const channelStopped = await client.getDevice('virtual-ycy');
    assert.equal(channelStopped.data.speeds.A, 0);
    assert.equal(channelStopped.data.speeds.B, 20);
    assert.equal(channelStopped.data.modes.C, 7);

    const stopped = await client.stopAll({ reason: 'gddz-ycy-contract-test' });
    assert.equal(stopped.ok, true);
    const safe = await client.getDevice('virtual-ycy');
    assert.deepEqual(safe.data.speeds, { A: 0, B: 0, C: 0 });
    assert.deepEqual(safe.data.speedPercents, { A: 0, B: 0, C: 0 });
    assert.deepEqual(safe.data.modes, { A: 0, B: 0, C: 0 });
  });

  test('invalid virtual YCY commands fail closed without mutating output state', async () => {
    const client = new InMemoryControlPanelClient({ devices: [createGddzVirtualYcyDevice({ id: 'virtual-ycy' })] });

    await assert.rejects(
      client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'D', speedRaw: 10 }),
      (error) => error.code === 'INVALID_YCY_CHANNEL',
    );
    await assert.rejects(
      client.invokeCapability('virtual-ycy', 'ycy.mode', 'set', { channel: 'A', mode: 8 }),
      (error) => error.code === 'INVALID_YCY_MODE',
    );
    await assert.rejects(
      client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'A', speedRaw: 41 }),
      (error) => error.code === 'INVALID_YCY_SPEED',
    );
    await assert.rejects(
      client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'A', speedRaw: 10, speedPercent: 50 }),
      (error) => error.code === 'AMBIGUOUS_YCY_SPEED',
    );
    await assert.rejects(
      client.invokeCapability('virtual-ycy', 'ycy.speed', 'launch', { channel: 'A', speedRaw: 10 }),
      (error) => error.code === 'INVALID_YCY_ACTION',
    );
    await assert.rejects(
      client.invokeCapability('virtual-ycy', 'ycy.battery', 'set', { level: 90 }),
      (error) => error.code === 'INVALID_YCY_ACTION',
    );

    const safe = await client.getDevice('virtual-ycy');
    assert.deepEqual(safe.data.speeds, { A: 0, B: 0, C: 0 });
    assert.deepEqual(safe.data.modes, { A: 0, B: 0, C: 0 });
    assert.equal(client.commands.some((entry) => entry.kind === 'capability'), false);
  });

  test('virtual YCY pattern, voice and audio sensor adapters reject hostile shapes', async () => {
    const client = new InMemoryControlPanelClient({ devices: [createGddzVirtualYcyDevice({ id: 'virtual-ycy' })] });

    await client.invokeCapability('virtual-ycy', 'ycy.pattern', 'start', { pattern: 'wave', durationMs: 250 });
    await client.invokeCapability('virtual-ycy', 'ycy.audioReactive', 'update', { intensity: 34, channels: ['A', 'C'] });
    const active = await client.getDevice('virtual-ycy');
    assert.deepEqual(active.data.pattern, { running: true, type: 'wave', durationMs: 250 });
    assert.deepEqual(active.data.audioReactive, { active: true, intensity: 34, channels: ['A', 'C'] });

    await assert.rejects(
      client.invokeCapability('virtual-ycy', 'ycy.pattern', 'start', { pattern: '../shell' }),
      (error) => error.code === 'INVALID_YCY_PATTERN',
    );
    await assert.rejects(
      client.invokeCapability('virtual-ycy', 'ycy.voiceClimax', 'update', { dimensions: { unknown: 1 } }),
      (error) => error.code === 'INVALID_YCY_VOICE_DIMENSIONS',
    );
    await assert.rejects(
      client.invokeCapability('virtual-ycy', 'ycy.audioReactive', 'update', { intensity: 101, channels: ['A'] }),
      (error) => error.code === 'INVALID_YCY_SCORE',
    );
    await client.invokeCapability('virtual-ycy', 'ycy.pattern', 'stop', {});
    const safe = await client.getDevice('virtual-ycy');
    assert.deepEqual(safe.data.speeds, { A: 0, B: 0, C: 0 });
    assert.equal(safe.data.pattern.running, false);
    assert.equal(safe.data.audioReactive.active, false);
  });

  test('voice climax and operation stop both force virtual YCY zero state', async () => {
    const client = new InMemoryControlPanelClient({ devices: [createGddzVirtualYcyDevice({ id: 'virtual-ycy' })] });

    await client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'A', speedRaw: 16 });
    await client.invokeCapability('virtual-ycy', 'ycy.mode', 'set', { channel: 'B', mode: 3 });
    await client.invokeCapability('virtual-ycy', 'ycy.voiceClimax', 'trigger', { score: 88, dimensions: { volume: 1 } });
    let safe = await client.getDevice('virtual-ycy');
    assert.deepEqual(safe.data.speeds, { A: 0, B: 0, C: 0 });
    assert.deepEqual(safe.data.modes, { A: 0, B: 0, C: 0 });

    await client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'C', speedRaw: 10 });
    await client.executeOperation('virtual-ycy', 'stop');
    safe = await client.getDevice('virtual-ycy');
    assert.deepEqual(safe.data.speeds, { A: 0, B: 0, C: 0 });
    assert.deepEqual(safe.data.modes, { A: 0, B: 0, C: 0 });
  });

  test('output scheduler rejects virtual YCY output until explicitly enabled', async () => {
    const { runtime, client } = createTestRuntime({ devices: [createGddzVirtualYcyDevice({ id: 'virtual-ycy' })] });

    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-ycy', capability: 'ycy.speed', channel: 'A', speedPercent: 50, durationMs: 100 }),
      (error) => error.code === 'YCY_DISABLED',
    );
    runtime.settings.save({ ycyEnabled: true });
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-ycy', capability: 'ycy.speed', channel: 'A', speedRaw: 10, speedPercent: 50, durationMs: 100 }),
      (error) => error.code === 'AMBIGUOUS_YCY_SPEED',
    );
    assert.equal(client.commands.some((entry) => entry.kind === 'capability'), false);
    await runtime.shutdown('test-complete');
  });

  test('output scheduler maps virtual YCY speed through watchdog, channel keying and auto-stop', async () => {
    const timers = [];
    const setTimeoutFn = (fn, ms) => {
      const timer = { fn, ms, cleared: false, unref() {} };
      timers.push(timer);
      return timer;
    };
    const clearTimeoutFn = (timer) => { timer.cleared = true; };
    const { runtime, client } = createTestRuntime({
      devices: [createGddzVirtualYcyDevice({ id: 'virtual-ycy' })],
      setTimeoutFn,
      clearTimeoutFn,
    });
    runtime.settings.save({ ycyEnabled: true, ycySpeedRawMax: 40, cooldownMs: 0 });

    const started = await runtime.outputScheduler.start({
      deviceId: 'virtual-ycy',
      capability: 'ycy.speed',
      channel: 'A',
      speedPercent: 50,
      durationMs: 100,
    });
    assert.equal(started.ok, true);
    assert.equal(started.channel, 'A');
    assert.equal(started.value, 20);
    assert.deepEqual(client.commands.slice(0, 2).map((row) => row.kind), ['watchdog-heartbeat', 'capability']);
    assert.equal(client.commands[1].capability, 'ycy.speed');
    assert.deepEqual(client.commands[1].input, { channel: 'A', speedRaw: 20, speedPercent: 50, durationMs: 100 });
    assert.equal((await client.getDevice('virtual-ycy')).data.speeds.A, 20);

    timers[0].fn();
    await tick();
    assert.equal((await client.getDevice('virtual-ycy')).data.speeds.A, 0);
    await runtime.shutdown('test-complete');
  });

  test('output scheduler maps virtual YCY mode and keeps channel cooldowns independent', async () => {
    const { runtime, client } = createTestRuntime({ devices: [createGddzVirtualYcyDevice({ id: 'virtual-ycy' })] });
    runtime.settings.save({ ycyEnabled: true, ycyModeMax: 7, cooldownMs: 1000 });

    await runtime.outputScheduler.start({ deviceId: 'virtual-ycy', capability: 'ycy.mode', channel: 'A', mode: 3, durationMs: 1000 });
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-ycy', capability: 'ycy.mode', channel: 'A', mode: 4, durationMs: 1000 }),
      (error) => error.code === 'OUTPUT_COOLDOWN',
    );
    await runtime.outputScheduler.start({ deviceId: 'virtual-ycy', capability: 'ycy.mode', channel: 'B', mode: 4, durationMs: 1000 });

    const active = await client.getDevice('virtual-ycy');
    assert.equal(active.data.modes.A, 3);
    assert.equal(active.data.modes.B, 4);
    await runtime.shutdown('test-complete');
    const safe = await client.getDevice('virtual-ycy');
    assert.deepEqual(safe.data.modes, { A: 0, B: 0, C: 0 });
  });
});

describe('GDDZ DG-Lab virtual capability contracts', () => {
  test('records DG-Lab official public references without copying transport runtime', () => {
    const contract = createDglabCoyoteContract();
    const config = contractToDeviceTypeConfig(contract);

    assert.equal(contract.source.ownership, 'third-party-official-public-reference');
    assert.equal(contract.source.licensePolicy, 'protocol-facts-only-no-third-party-source-copy');
    assert.equal(contract.source.preferredProtocol, 'v4');
    assert.equal(config.type, GDDZ_DGLAB_DEVICE_TYPE);
    assert.deepEqual(config.capabilities, GDDZ_DGLAB_CAPABILITIES);
    assert.deepEqual(contract.channels.map((channel) => channel.id), ['A', 'B']);
    assert.doesNotMatch(JSON.stringify(contract), /wss?:\/\/|targetId\\s*[:=]|clientId\\s*[:=]|gh[pousr]_|sk-(?:proj-)?[A-Za-z0-9_-]{20,}/i);
  });

  test('rejects unsafe DG-Lab initial output and creates all-zero virtual state', async () => {
    const unsafe = createDglabCoyoteContract();
    unsafe.initialData.strengths.A = 1;
    assert.throws(
      () => validateCapabilityContract(unsafe),
      (error) => error.code === 'UNSAFE_DEVICE_CONTRACT_DEFAULT',
    );

    const unsafePulse = createDglabCoyoteContract();
    unsafePulse.initialData.pulses.B.running = true;
    assert.throws(
      () => validateCapabilityContract(unsafePulse),
      (error) => error.code === 'UNSAFE_DEVICE_CONTRACT_DEFAULT',
    );

    const device = createGddzVirtualDglabDevice({ id: 'virtual-dglab' });
    const client = new InMemoryControlPanelClient({ devices: [device] });
    const listed = (await client.listDevices())[0];
    const config = await client.getDeviceTypeConfig(GDDZ_DGLAB_DEVICE_TYPE);

    assert.equal(listed.id, 'virtual-dglab');
    assert.deepEqual(listed.data.strengths, { A: 0, B: 0 });
    assert.equal(listed.data.pulses.A.running, false);
    assert.equal(listed.data.pulses.B.running, false);
    assert.equal(config.capabilityContract.source.ownership, 'third-party-official-public-reference');
  });

  test('virtual DG-Lab intensity, pulse, pairing and stop-all stay in the simulator', async () => {
    const client = new InMemoryControlPanelClient({ devices: [createGddzVirtualDglabDevice({ id: 'virtual-dglab' })] });

    await client.invokeCapability('virtual-dglab', 'dglab.intensity', 'set', { channel: 'A', value: 120 });
    await client.invokeCapability('virtual-dglab', 'dglab.intensity', 'add', { channel: 'B', value: 15 });
    await client.invokeCapability('virtual-dglab', 'dglab.intensity', 'reduce', { channel: 'B', value: 5 });
    await client.invokeCapability('virtual-dglab', 'dglab.pulse', 'append', {
      channel: 'A',
      frames: [[10, 0], [120, 45], { frequency: 240, intensity: 100 }],
      durationMs: 300,
    });
    await client.invokeCapability('virtual-dglab', 'dglab.websocketPairing', 'update', {
      protocol: 'v4',
      paired: true,
      clientCount: 1,
      targetId: 'do-not-persist-this-target-id',
      clientId: 'do-not-persist-this-client-id',
    });

    let active = await client.getDevice('virtual-dglab');
    assert.deepEqual(active.data.strengths, { A: 120, B: 10 });
    assert.equal(active.data.pulses.A.running, true);
    assert.equal(active.data.pulses.A.frames.length, 3);
    assert.equal(active.data.websocket.paired, true);
    assert.equal(active.data.websocket.targetIdPresent, true);
    assert.equal(JSON.stringify(active.data).includes('do-not-persist-this'), false);

    await client.invokeCapability('virtual-dglab', 'dglab.clear', 'stop', { channel: 'A' });
    active = await client.getDevice('virtual-dglab');
    assert.equal(active.data.strengths.A, 0);
    assert.equal(active.data.strengths.B, 10);
    assert.equal(active.data.pulses.A.running, false);

    await client.stopAll({ reason: 'gddz-dglab-contract-test' });
    const safe = await client.getDevice('virtual-dglab');
    assert.deepEqual(safe.data.strengths, { A: 0, B: 0 });
    assert.equal(safe.data.pulses.A.running, false);
    assert.equal(safe.data.pulses.B.running, false);
  });

  test('invalid virtual DG-Lab commands fail closed without mutating output state', async () => {
    const client = new InMemoryControlPanelClient({ devices: [createGddzVirtualDglabDevice({ id: 'virtual-dglab' })] });

    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.intensity', 'set', { channel: 'C', value: 10 }),
      (error) => error.code === 'INVALID_DGLAB_CHANNEL',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.intensity', 'set', { channel: 'A', value: 201 }),
      (error) => error.code === 'INVALID_DGLAB_INTENSITY',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.intensity', 'set', { channel: 'A', value: true }),
      (error) => error.code === 'INVALID_DGLAB_INTENSITY',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.intensity', 'reduce', { channel: 'A', value: 0 }),
      (error) => error.code === 'INVALID_DGLAB_INTENSITY_DELTA',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.intensity', 'temp', { channel: 'A', value: 10, durationMs: 'soon' }),
      (error) => error.code === 'INVALID_DGLAB_DURATION',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.pulse', 'append', { channel: 'A', frames: [[9, 20]] }),
      (error) => error.code === 'INVALID_DGLAB_WAVEFORM_FREQUENCY',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.pulse', 'append', { channel: 'A', frames: [{ frequency: 10, intensity: 101 }] }),
      (error) => error.code === 'INVALID_DGLAB_WAVEFORM_INTENSITY',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.pulse', 'append', { channel: 'A', version: 4, frames: [[10, 20]] }),
      (error) => error.code === 'INVALID_DGLAB_PULSE_VERSION',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.battery', 'set', { level: 90 }),
      (error) => error.code === 'INVALID_DGLAB_ACTION',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.websocketPairing', 'update', { protocol: 'v5' }),
      (error) => error.code === 'INVALID_DGLAB_PROTOCOL',
    );
    await assert.rejects(
      client.invokeCapability('virtual-dglab', 'dglab.websocketPairing', 'update', { clientCount: 'many' }),
      (error) => error.code === 'INVALID_DGLAB_CLIENT_COUNT',
    );

    const safe = await client.getDevice('virtual-dglab');
    assert.deepEqual(safe.data.strengths, { A: 0, B: 0 });
    assert.equal(safe.data.pulses.A.running, false);
    assert.equal(safe.data.pulses.B.running, false);
    assert.equal(client.commands.some((entry) => entry.kind === 'capability'), false);
  });

  test('output scheduler rejects DG-Lab intensity until explicitly enabled', async () => {
    const { runtime, client } = createTestRuntime({ devices: [createGddzVirtualDglabDevice({ id: 'virtual-dglab' })] });

    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.intensity', channel: 'A', value: 50, durationMs: 100 }),
      (error) => error.code === 'DGLAB_DISABLED',
    );
    await assert.rejects(
      runtime.outputScheduler.start({
        deviceId: 'virtual-dglab',
        capability: 'dglab.pulse',
        channel: 'A',
        frames: [{ frequency: 10, intensity: 20 }],
        durationMs: 100,
      }),
      (error) => error.code === 'DGLAB_DISABLED',
    );
    runtime.settings.save({ dglabEnabled: true });
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.intensity', channel: 'C', value: 50, durationMs: 100 }),
      (error) => error.code === 'INVALID_DGLAB_CHANNEL',
    );
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.intensity', channel: 'A', value: true, durationMs: 100 }),
      (error) => error.code === 'INVALID_DGLAB_INTENSITY',
    );
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.intensity', channel: 'A', value: 0, durationMs: 100 }),
      (error) => error.code === 'NON_POSITIVE_OUTPUT',
    );
    await assert.rejects(
      runtime.outputScheduler.start({
        deviceId: 'virtual-dglab',
        capability: 'dglab.pulse',
        channel: 'C',
        frames: [{ frequency: 10, intensity: 20 }],
        durationMs: 100,
      }),
      (error) => error.code === 'INVALID_DGLAB_CHANNEL',
    );
    await assert.rejects(
      runtime.outputScheduler.start({
        deviceId: 'virtual-dglab',
        capability: 'dglab.pulse',
        channel: 'A',
        frames: [{ frequency: 9, intensity: 20 }],
        durationMs: 100,
      }),
      (error) => error.code === 'INVALID_DGLAB_WAVEFORM_FREQUENCY',
    );
    await assert.rejects(
      runtime.outputScheduler.start({
        deviceId: 'virtual-dglab',
        capability: 'dglab.pulse',
        channel: 'A',
        version: 4,
        frames: [{ frequency: 10, intensity: 20 }],
        durationMs: 100,
      }),
      (error) => error.code === 'INVALID_DGLAB_PULSE_VERSION',
    );
    await assert.rejects(
      runtime.outputScheduler.start({
        deviceId: 'virtual-dglab',
        capability: 'dglab.pulse',
        channel: 'A',
        frames: [{ frequency: 10, intensity: 20 }],
        durationMs: 0,
      }),
      (error) => error.code === 'INVALID_DURATION',
    );
    await assert.rejects(
      runtime.outputScheduler.start({
        deviceId: 'virtual-dglab',
        capability: 'dglab.pulse',
        channel: 'A',
        frames: [{ frequency: 10, intensity: 0 }],
        durationMs: 100,
      }),
      (error) => error.code === 'NON_POSITIVE_OUTPUT',
    );
    await assert.rejects(
      runtime.outputScheduler.updateActive({ deviceId: 'virtual-dglab', capability: 'dglab.intensity', value: 30, scheduleId: 1 }),
      (error) => error.code === 'CAPABILITY_UNSUPPORTED',
    );
    assert.equal(client.commands.some((entry) => entry.kind === 'capability'), false);
    await runtime.shutdown('test-complete');
  });

  test('output scheduler maps virtual DG-Lab pulse through watchdog, channel keying and auto-stop', async () => {
    const timers = [];
    const setTimeoutFn = (fn, ms) => {
      const timer = { fn, ms, cleared: false, unref() {} };
      timers.push(timer);
      return timer;
    };
    const clearTimeoutFn = (timer) => { timer.cleared = true; };
    const { runtime, client } = createTestRuntime({
      devices: [createGddzVirtualDglabDevice({ id: 'virtual-dglab' })],
      setTimeoutFn,
      clearTimeoutFn,
    });
    runtime.settings.save({ dglabEnabled: true, cooldownMs: 0 });
    const frames = [{ frequency: 10, intensity: 20 }, { frequency: 120, intensity: 80 }];

    const started = await runtime.outputScheduler.start({
      deviceId: 'virtual-dglab',
      capability: 'dglab.pulse',
      channel: 'A',
      frames,
      version: 3,
      durationMs: 120,
    });
    assert.equal(started.ok, true);
    assert.equal(started.channel, 'A');
    assert.equal(started.value, 2);
    assert.equal(started.action, 'append');
    assert.deepEqual(client.commands.slice(0, 2).map((row) => row.kind), ['watchdog-heartbeat', 'capability']);
    assert.equal(client.commands[1].capability, 'dglab.pulse');
    assert.deepEqual(client.commands[1].input, { channel: 'A', frames, version: 3, durationMs: 120 });
    assert.equal((await client.getDevice('virtual-dglab')).data.pulses.A.running, true);
    assert.deepEqual((await client.getDevice('virtual-dglab')).data.pulses.A.frames, frames);

    timers[0].fn();
    await tick();
    const stopped = await client.getDevice('virtual-dglab');
    assert.equal(stopped.data.pulses.A.running, false);
    assert.deepEqual(stopped.data.pulses.A.frames, []);
    assert.equal(stopped.data.strengths.A, 0);
    await runtime.shutdown('test-complete');
  });

  test('output scheduler keeps DG-Lab pulse cooldowns independent and shutdown clears frames', async () => {
    const { runtime, client } = createTestRuntime({ devices: [createGddzVirtualDglabDevice({ id: 'virtual-dglab' })] });
    runtime.settings.save({ dglabEnabled: true, cooldownMs: 1000 });
    const frames = [{ frequency: 20, intensity: 30 }];

    await runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.pulse', channel: 'A', frames, durationMs: 1000 });
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.pulse', channel: 'A', frames, durationMs: 1000 }),
      (error) => error.code === 'OUTPUT_COOLDOWN',
    );
    await runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.pulse', channel: 'B', frames, durationMs: 1000 });

    const active = await client.getDevice('virtual-dglab');
    assert.equal(active.data.pulses.A.running, true);
    assert.equal(active.data.pulses.B.running, true);
    const shutdown = await runtime.shutdown('test-complete');
    assert.equal(shutdown.ok, true);
    const safe = await client.getDevice('virtual-dglab');
    assert.equal(safe.data.pulses.A.running, false);
    assert.deepEqual(safe.data.pulses.A.frames, []);
    assert.equal(safe.data.pulses.B.running, false);
    assert.deepEqual(safe.data.pulses.B.frames, []);
  });

  test('output scheduler maps virtual DG-Lab intensity through watchdog, channel keying and auto-stop', async () => {
    const timers = [];
    const setTimeoutFn = (fn, ms) => {
      const timer = { fn, ms, cleared: false, unref() {} };
      timers.push(timer);
      return timer;
    };
    const clearTimeoutFn = (timer) => { timer.cleared = true; };
    const { runtime, client } = createTestRuntime({
      devices: [createGddzVirtualDglabDevice({ id: 'virtual-dglab' })],
      setTimeoutFn,
      clearTimeoutFn,
    });
    runtime.settings.save({ dglabEnabled: true, dglabIntensityMax: 80, cooldownMs: 0 });

    const started = await runtime.outputScheduler.start({
      deviceId: 'virtual-dglab',
      capability: 'dglab.intensity',
      channel: 'A',
      value: 120,
      durationMs: 100,
    });
    assert.equal(started.ok, true);
    assert.equal(started.channel, 'A');
    assert.equal(started.value, 80);
    assert.equal(started.wasClamped, true);
    assert.deepEqual(client.commands.slice(0, 2).map((row) => row.kind), ['watchdog-heartbeat', 'capability']);
    assert.equal(client.commands[1].capability, 'dglab.intensity');
    assert.deepEqual(client.commands[1].input, { channel: 'A', value: 80, durationMs: 100 });
    assert.equal((await client.getDevice('virtual-dglab')).data.strengths.A, 80);

    timers[0].fn();
    await tick();
    assert.equal((await client.getDevice('virtual-dglab')).data.strengths.A, 0);
    await runtime.shutdown('test-complete');
  });

  test('output scheduler keeps DG-Lab channel cooldowns independent and shutdown stops all', async () => {
    const { runtime, client } = createTestRuntime({ devices: [createGddzVirtualDglabDevice({ id: 'virtual-dglab' })] });
    runtime.settings.save({ dglabEnabled: true, dglabIntensityMax: 200, cooldownMs: 1000 });

    await runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.intensity', channel: 'A', value: 60, durationMs: 1000 });
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.intensity', channel: 'A', value: 70, durationMs: 1000 }),
      (error) => error.code === 'OUTPUT_COOLDOWN',
    );
    await runtime.outputScheduler.start({ deviceId: 'virtual-dglab', capability: 'dglab.intensity', channel: 'B', value: 70, durationMs: 1000 });

    const active = await client.getDevice('virtual-dglab');
    assert.equal(active.data.strengths.A, 60);
    assert.equal(active.data.strengths.B, 70);
    await runtime.shutdown('test-complete');
    const safe = await client.getDevice('virtual-dglab');
    assert.deepEqual(safe.data.strengths, { A: 0, B: 0 });
  });

  test('virtual YCY and DG-Lab monitor streams emit history, updates and stop after close', async () => {
    const client = new InMemoryControlPanelClient({
      devices: [
        createGddzVirtualYcyDevice({ id: 'virtual-ycy' }),
        createGddzVirtualDglabDevice({ id: 'virtual-dglab' }),
      ],
    });
    const ycyEvents = [];
    const dglabEvents = [];
    const ycyStream = client.openMonitorStream('virtual-ycy', {
      onData: (data, event) => ycyEvents.push({ event, data }),
    });
    const dglabStream = client.openMonitorStream('virtual-dglab', {
      onData: (data, event) => dglabEvents.push({ event, data }),
    });
    await tick();

    assert.equal(ycyEvents[0].event, 'history');
    assert.deepEqual(ycyEvents[0].data.data.speeds, { A: 0, B: 0, C: 0 });
    assert.equal(dglabEvents[0].event, 'history');
    assert.deepEqual(dglabEvents[0].data.data.strengths, { A: 0, B: 0 });

    await client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'A', speedRaw: 16 });
    await client.invokeCapability('virtual-dglab', 'dglab.intensity', 'set', { channel: 'B', value: 90 });
    await tick();
    assert.equal(ycyEvents.at(-1).event, 'update');
    assert.equal(ycyEvents.at(-1).data.data.speeds.A, 16);
    assert.equal(dglabEvents.at(-1).event, 'update');
    assert.equal(dglabEvents.at(-1).data.data.strengths.B, 90);

    ycyStream.close();
    dglabStream.close();
    const ycyCount = ycyEvents.length;
    const dglabCount = dglabEvents.length;
    await client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'A', speedRaw: 0 });
    await client.invokeCapability('virtual-dglab', 'dglab.intensity', 'set', { channel: 'B', value: 0 });
    await tick();
    assert.equal(ycyEvents.length, ycyCount);
    assert.equal(dglabEvents.length, dglabCount);
  });

  test('virtual monitor streams never emit updates before initial history', async () => {
    const client = new InMemoryControlPanelClient({
      devices: [createGddzVirtualYcyDevice({ id: 'virtual-ycy' })],
    });
    const events = [];
    const stream = client.openMonitorStream('virtual-ycy', {
      onData: (data, event) => events.push({ event, data }),
    });
    await client.invokeCapability('virtual-ycy', 'ycy.speed', 'set', { channel: 'A', speedRaw: 8 });
    await tick();

    assert.equal(events[0].event, 'history');
    assert.equal(events[0].data.data.speeds.A, 8);
    assert.equal(events.length, 1);
    stream.close();
  });

  test('virtual monitor stream failures report errors without mutating device output', async () => {
    const client = new InMemoryControlPanelClient({
      devices: [createGddzVirtualDglabDevice({ id: 'virtual-dglab' })],
    });
    const events = [];
    const errors = [];
    client.failNextMonitorStream('virtual-dglab', { code: 'DGLAB_MONITOR_TEST_FAILURE', message: 'forced failure' });
    const stream = client.openMonitorStream('virtual-dglab', {
      onData: (data, event) => events.push({ event, data }),
      onError: (error) => errors.push(error),
    });
    await tick();

    assert.equal(errors.length, 1);
    assert.equal(errors[0].code, 'DGLAB_MONITOR_TEST_FAILURE');
    assert.deepEqual(events, []);
    assert.deepEqual((await client.getDevice('virtual-dglab')).data.strengths, { A: 0, B: 0 });

    await client.invokeCapability('virtual-dglab', 'dglab.intensity', 'set', { channel: 'A', value: 80 });
    await tick();
    assert.deepEqual(events, []);
    assert.equal((await client.getDevice('virtual-dglab')).data.strengths.A, 80);
    stream.close();
  });
});
