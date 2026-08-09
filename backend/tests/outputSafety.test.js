'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { confirmedStopAll, createTestRuntime } = require('./helpers');

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe('watchdog and output safety', () => {
  test('heartbeat succeeds before the first nonzero device command', async () => {
    const { runtime, client } = createTestRuntime();
    await runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 12, durationMs: 100 });
    assert.deepEqual(client.commands.slice(0, 2).map((row) => row.kind), ['watchdog-heartbeat', 'capability']);
    await runtime.shutdown('test-complete');
  });

  test('a confirmed but too-short watchdog lease cannot authorize output', async () => {
    const { runtime, client } = createTestRuntime();
    client.heartbeatWatchdog = async () => ({
      ok: true,
      expiresAt: new Date(Date.now() + 1000).toISOString(),
    });

    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 12, durationMs: 100 }),
      (error) => error.code === 'WATCHDOG_HEARTBEAT_FAILED',
    );
    assert.equal(client.commands.some((entry) => entry.kind === 'capability' && entry.action !== 'stop'), false);
    runtime.watchdog.block();
    client.stopAll = async () => confirmedStopAll();
    await runtime.shutdown('test-complete');
  });

  test('an old automatic stop cannot stop a newer output generation', async () => {
    const timers = [];
    const setTimeoutFn = (fn, ms) => {
      const timer = { fn, ms, cleared: false, unref() {} };
      timers.push(timer);
      return timer;
    };
    const clearTimeoutFn = (timer) => { timer.cleared = true; };
    const { runtime, client } = createTestRuntime({ setTimeoutFn, clearTimeoutFn });
    await runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 10, durationMs: 100 });
    const oldTimer = timers[0];
    await runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 35, durationMs: 200 });
    oldTimer.fn();
    await tick();
    assert.equal((await client.getDevice('motor-1')).data.power, 35);
    await runtime.shutdown('test-complete');
  });

  test('two heartbeat failures lock new output and issue stop-all', async () => {
    const { runtime, client } = createTestRuntime();
    client.failNextHeartbeats(2);
    await assert.rejects(runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 10, durationMs: 100 }), (error) => error.code === 'WATCHDOG_HEARTBEAT_FAILED');
    await assert.rejects(runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 10, durationMs: 100 }), (error) => error.code === 'WATCHDOG_HEARTBEAT_FAILED');
    assert.equal(runtime.watchdog.status().state, 'blocked');
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    assert.equal(client.commands.at(-1).kind, 'stop-all');
    await runtime.shutdown('test-complete');
  });

  test('malformed and non-positive AI output fails closed', async () => {
    const { runtime, client } = createTestRuntime();
    for (const value of [undefined, '', true, 'abc', -1, 0, Number.POSITIVE_INFINITY]) {
      await assert.rejects(runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value, durationMs: 100, source: 'ai' }));
    }
    assert.equal(client.commands.some((row) => row.kind === 'capability'), false);
    await runtime.shutdown('test-complete');
  });

  test('short output stops independently of watchdog expiry', async () => {
    const { runtime, client } = createTestRuntime();
    await runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 16, durationMs: 50 });
    assert.equal((await client.getDevice('motor-1')).data.power, 16);
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal((await client.getDevice('motor-1')).data.power, 0);
    assert.equal(runtime.watchdog.status().valid, true);
    await runtime.shutdown('test-complete');
  });

  test('an active waveform update rechecks device availability before writing', async () => {
    const { runtime, client } = createTestRuntime();
    const started = await runtime.outputScheduler.start({
      deviceId: 'motor-1',
      capability: 'strength',
      value: 16,
      durationMs: 1000,
      source: 'waveform',
    });
    client.devices.get('motor-1').connected = false;

    await assert.rejects(
      runtime.outputScheduler.updateActive({
        deviceId: 'motor-1',
        capability: 'strength',
        value: 24,
        scheduleId: started.scheduleId,
        source: 'waveform',
      }),
      (error) => error.code === 'DEVICE_NOT_AVAILABLE',
    );
    assert.equal(client.commands.filter((row) => row.kind === 'capability' && row.action !== 'stop').length, 1);
    await runtime.shutdown('test-complete');
  });

  test('an active waveform update requires a valid watchdog lease before writing', async () => {
    const { runtime, client } = createTestRuntime();
    const started = await runtime.outputScheduler.start({
      deviceId: 'motor-1',
      capability: 'strength',
      value: 17,
      durationMs: 1000,
      source: 'waveform',
    });
    runtime.watchdog.expiresAtMs = 0;
    client.failNextHeartbeats(1);

    await assert.rejects(
      runtime.outputScheduler.updateActive({
        deviceId: 'motor-1',
        capability: 'strength',
        value: 25,
        scheduleId: started.scheduleId,
        source: 'waveform',
      }),
      (error) => error.code === 'WATCHDOG_HEARTBEAT_FAILED',
    );
    assert.equal(client.commands.filter((row) => row.kind === 'capability' && row.action !== 'stop').length, 1);
    await runtime.shutdown('test-complete');
  });

  test('automatic-stop failure escalates to stop-all and leaves the device at zero', async () => {
    const timers = [];
    const setTimeoutFn = (fn, ms) => {
      const timer = { fn, ms, unref() {} };
      timers.push(timer);
      return timer;
    };
    const { runtime, client } = createTestRuntime({ setTimeoutFn, clearTimeoutFn: () => {} });
    await runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 14, durationMs: 100 });
    const invokeCapability = client.invokeCapability.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'stop') throw Object.assign(new Error('stop failed'), { code: 'CONTROL_PANEL_UNREACHABLE' });
      return invokeCapability(deviceId, capability, action, input);
    };
    timers[0].fn();
    await tick();
    await tick();
    const failure = runtime.audit.list(20).find((entry) => entry.kind === 'auto-stop' && entry.ok === false);
    assert.equal(failure.code, 'CONTROL_PANEL_UNREACHABLE');
    assert.equal((await client.getDevice('motor-1')).data.power, 0);
    assert.equal(client.commands.some((entry) => entry.kind === 'stop-all'), true);
    assert.equal(runtime.outputScheduler.outputs.size, 0);
    client.invokeCapability = invokeCapability;
    await runtime.shutdown('test-complete');
  });

  test('an explicitly rejected channel stop escalates to stop-all', async () => {
    const { runtime, client } = createTestRuntime();
    await runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 14, durationMs: 1000 });
    const invokeCapability = client.invokeCapability.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'stop') return { ok: false, error: { code: 'DEVICE_STOP_REJECTED' } };
      return invokeCapability(deviceId, capability, action, input);
    };

    await assert.rejects(
      runtime.outputScheduler.stop({ deviceId: 'motor-1', capability: 'strength' }),
      (error) => error.code === 'DEVICE_STOP_UNCONFIRMED',
    );
    assert.equal(client.commands.some((entry) => entry.kind === 'stop-all'), true);
    assert.equal((await client.getDevice('motor-1')).data.power, 0);
    assert.equal(runtime.audit.list(20).some((entry) => entry.kind === 'stop' && entry.ok === false), true);
    client.invokeCapability = invokeCapability;
    await runtime.shutdown('test-complete');
  });

  test('an empty channel-stop response cannot mark a nonzero device inactive', async () => {
    const { runtime, client } = createTestRuntime();
    await runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 14, durationMs: 1000 });
    const invokeCapability = client.invokeCapability.bind(client);
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'stop') return null;
      return invokeCapability(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      return stopAll(options);
    };

    await assert.rejects(
      runtime.outputScheduler.stop({ deviceId: 'motor-1', capability: 'strength' }),
      (error) => error.code === 'DEVICE_STOP_UNCONFIRMED',
    );
    assert.equal(stopAllCalls, 1);
    assert.equal((await client.getDevice('motor-1')).data.power, 0);
    assert.equal(runtime.outputScheduler.outputs.size, 0);

    client.invokeCapability = invokeCapability;
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('automatic-stop failure pauses game output until explicit automation recovery', async () => {
    const timers = [];
    const setTimeoutFn = (fn, ms) => {
      const timer = { fn, ms, unref() {} };
      timers.push(timer);
      return timer;
    };
    const { runtime, client } = createTestRuntime({ setTimeoutFn, clearTimeoutFn: () => {} });
    await runtime.outputScheduler.start({
      deviceId: 'motor-1',
      capability: 'strength',
      value: 19,
      durationMs: 100,
      source: 'manual-game',
    });
    const invokeCapability = client.invokeCapability.bind(client);
    let failChannelStops = true;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'stop' && failChannelStops) {
        throw Object.assign(new Error('automatic stop failed'), { code: 'CONTROL_PANEL_UNREACHABLE' });
      }
      return invokeCapability(deviceId, capability, action, input);
    };

    timers[0].fn();
    await tick();
    await tick();
    await assert.rejects(
      runtime.outputScheduler.start({
        deviceId: 'motor-1',
        capability: 'strength',
        value: 21,
        durationMs: 100,
        source: 'manual-game',
      }),
      (error) => error.code === 'AUTOMATION_PAUSED',
    );

    failChannelStops = false;
    runtime.resumeAutomation('settings-saved');
    const resumed = await runtime.outputScheduler.start({
      deviceId: 'motor-1',
      capability: 'strength',
      value: 21,
      durationMs: 100,
      source: 'manual-game',
    });
    assert.equal(resumed.ok, true);
    client.invokeCapability = invokeCapability;
    await runtime.shutdown('test-complete');
  });

  test('concurrent starts on one device channel cannot both pass the cooldown boundary', async () => {
    const { runtime, client } = createTestRuntime();
    runtime.settings.save({ cooldownMs: 1000 });
    const firstWriteStarted = deferred();
    const releaseFirstWrite = deferred();
    const secondWriteStarted = deferred();
    const invokeCapability = client.invokeCapability.bind(client);
    let nonzeroWrites = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && Number(input?.value) > 0) {
        nonzeroWrites += 1;
        if (nonzeroWrites === 1) {
          firstWriteStarted.resolve();
          await releaseFirstWrite.promise;
        } else {
          secondWriteStarted.resolve();
        }
      }
      return invokeCapability(deviceId, capability, action, input);
    };

    const first = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 24, durationMs: 100 });
    await firstWriteStarted.promise;
    const second = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 28, durationMs: 100 })
      .then((value) => ({ status: 'fulfilled', value }), (error) => ({ status: 'rejected', error }));
    const secondReachedUpstreamEarly = await Promise.race([
      secondWriteStarted.promise.then(() => true),
      tick().then(() => false),
    ]);
    releaseFirstWrite.resolve();
    await first;
    const secondResult = await second;

    assert.equal(secondReachedUpstreamEarly, false);
    assert.equal(secondResult.status, 'rejected');
    assert.equal(secondResult.error?.code, 'OUTPUT_COOLDOWN');
    assert.equal(nonzeroWrites, 1);
    client.invokeCapability = invokeCapability;
    await runtime.shutdown('test-complete');
  });

  test('a queued start refreshes its device snapshot before the nonzero write', async () => {
    const { runtime, client } = createTestRuntime();
    const firstWriteStarted = deferred();
    const releaseFirstWrite = deferred();
    const secondInitialSnapshot = deferred();
    const listDevices = client.listDevices.bind(client);
    const invokeCapability = client.invokeCapability.bind(client);
    let listCalls = 0;
    client.listDevices = async () => {
      const devices = await listDevices();
      listCalls += 1;
      if (listCalls === 2) secondInitialSnapshot.resolve();
      return devices;
    };
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && Number(input?.value) === 26) {
        firstWriteStarted.resolve();
        await releaseFirstWrite.promise;
      }
      return invokeCapability(deviceId, capability, action, input);
    };

    const first = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 26, durationMs: 1000 });
    await firstWriteStarted.promise;
    const second = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 31, durationMs: 1000 });
    await secondInitialSnapshot.promise;
    client.devices.get('motor-1').connected = false;
    releaseFirstWrite.resolve();

    await first;
    await assert.rejects(second, (error) => error.code === 'DEVICE_NOT_AVAILABLE');
    assert.equal(client.commands.filter((row) => row.kind === 'capability' && row.action !== 'stop').length, 1);
    client.listDevices = listDevices;
    client.invokeCapability = invokeCapability;
    await runtime.shutdown('test-complete');
  });

  test('a channel stop waits behind an in-flight start and leaves the channel at zero', async () => {
    const { runtime, client } = createTestRuntime();
    const writeStarted = deferred();
    const releaseWrite = deferred();
    const invokeCapability = client.invokeCapability.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && Number(input?.value) === 32) {
        writeStarted.resolve();
        await releaseWrite.promise;
      }
      return invokeCapability(deviceId, capability, action, input);
    };

    const start = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 32, durationMs: 100 });
    await writeStarted.promise;
    let stopSettled = false;
    const stop = runtime.outputScheduler.stop({ deviceId: 'motor-1', capability: 'strength' })
      .finally(() => { stopSettled = true; });
    await tick();
    const stopSettledBeforeWrite = stopSettled;
    releaseWrite.resolve();
    await start;
    await stop;

    assert.equal(stopSettledBeforeWrite, false);
    assert.equal((await client.getDevice('motor-1')).data.power, 0);
    client.invokeCapability = invokeCapability;
    await runtime.shutdown('test-complete');
  });
});
