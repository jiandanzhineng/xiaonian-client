'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { InMemoryControlPanelClient } = require('../services/inMemoryControlPanelClient');
const {
  GDDZ_YCY_CAPABILITIES,
  GDDZ_YCY_DEVICE_TYPE,
  YCY_CONTROLLER_PUBLIC_COMMIT,
  contractToDeviceTypeConfig,
  createGddzVirtualYcyDevice,
  createYcyControllerPublicContract,
  validateCapabilityContract,
} = require('../services/deviceCapabilityContracts');
const { createTestRuntime } = require('./helpers');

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

  test('output scheduler still rejects ycy.* until an explicit safe mapper exists', async () => {
    const { runtime, client } = createTestRuntime({ devices: [createGddzVirtualYcyDevice({ id: 'virtual-ycy' })] });

    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'virtual-ycy', capability: 'ycy.speed', channel: 'A', value: 20, durationMs: 100 }),
      (error) => error.code === 'CAPABILITY_UNSUPPORTED',
    );
    assert.equal(client.commands.some((entry) => entry.kind === 'capability'), false);
    await runtime.shutdown('test-complete');
  });
});
