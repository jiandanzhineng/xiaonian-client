'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const http = require('node:http');
const { afterEach, describe, test } = require('node:test');
const { registerShutdownSignals, startBackend } = require('../index');
const { WatchdogClient } = require('../services/watchdogClient');
const { confirmedStopAll, createTestRuntime } = require('./helpers');

const openServers = [];
afterEach(async () => {
  await Promise.all(openServers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
  return { promise, resolve, reject };
}

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('backend lifecycle', () => {
  test('watchdog uses one default 10 second refresh loop across repeated heartbeats', async () => {
    let heartbeatCount = 0;
    let unrefCount = 0;
    const intervalCalls = [];
    const cleared = [];
    const timer = { unref() { unrefCount += 1; } };
    const watchdog = new WatchdogClient({
      controlPanelClient: {
        async heartbeatWatchdog() {
          heartbeatCount += 1;
          return { ok: true, expiresAt: new Date(Date.now() + 30000).toISOString() };
        },
        stopAll: async () => confirmedStopAll(),
      },
      setIntervalFn(callback, delayMs) {
        intervalCalls.push({ callback, delayMs });
        return timer;
      },
      clearIntervalFn: (value) => cleared.push(value),
    });

    await Promise.all([watchdog.refresh(), watchdog.refresh()]);
    watchdog.startRefreshLoop();
    watchdog.startRefreshLoop();
    await watchdog.refresh();

    assert.equal(heartbeatCount, 2);
    assert.equal(watchdog.status().refreshMs, 10000);
    assert.equal(intervalCalls.length, 1);
    assert.equal(typeof intervalCalls[0].callback, 'function');
    assert.equal(intervalCalls[0].delayMs, 10000);
    assert.equal(unrefCount, 1);

    await watchdog.shutdown('test-complete');
    assert.deepEqual(cleared, [timer]);
  });

  test('watchdog accepts only positively confirmed future lease expirations', async (t) => {
    const now = Date.now();
    for (const [name, response] of [
      ['success-false', { success: false, expiresAt: new Date(now + 30000).toISOString() }],
      ['empty-object', {}],
      ['null', null],
      ['missing-expiration', { ok: true }],
      ['expired', { ok: true, expiresAt: new Date(now - 1).toISOString() }],
    ]) {
      await t.test(name, async () => {
        const watchdog = new WatchdogClient({
          controlPanelClient: {
            heartbeatWatchdog: async () => response,
            stopAll: async () => confirmedStopAll(),
          },
          now: () => now,
        });

        await assert.rejects(watchdog.refresh(), (error) => error.code === 'WATCHDOG_HEARTBEAT_FAILED');
        assert.equal(watchdog.status().state, 'idle');
        assert.equal(watchdog.status().valid, false);
        assert.equal(watchdog.status().expiresAt, null);
      });
    }
    await t.test('caps-overlong-expiration', async () => {
      const watchdog = new WatchdogClient({
        controlPanelClient: {
          heartbeatWatchdog: async () => ({ ok: true, expiresAt: new Date(now + 3600000).toISOString() }),
          stopAll: async () => confirmedStopAll(),
        },
        ttlSeconds: 5,
        now: () => now,
      });

      await watchdog.refresh();
      assert.equal(watchdog.status().valid, true);
      assert.equal(watchdog.status().expiresAt, new Date(now + 5000).toISOString());
      watchdog.block();
    });
  });

  test('a heartbeat completing after shutdown cannot reactivate the watchdog', async () => {
    const heartbeat = deferred();
    let intervalCount = 0;
    const watchdog = new WatchdogClient({
      controlPanelClient: {
        heartbeatWatchdog: () => heartbeat.promise,
        stopAll: async () => confirmedStopAll(),
      },
      setIntervalFn: () => { intervalCount += 1; return { unref() {} }; },
      clearIntervalFn: () => {},
    });
    const refresh = watchdog.refresh();
    await tick();
    await watchdog.shutdown('test-shutdown');
    heartbeat.resolve({ ok: true, expiresAt: new Date(Date.now() + 30000).toISOString() });
    await refresh;
    assert.equal(watchdog.status().state, 'shutdown');
    assert.equal(watchdog.status().valid, false);
    assert.equal(intervalCount, 0);
    await assert.rejects(watchdog.recover(), (error) => error.code === 'WATCHDOG_SHUT_DOWN');
  });

  test('a heartbeat completing after stop-all cannot recreate the refresh loop', async () => {
    const heartbeat = deferred();
    let intervalCount = 0;
    const watchdog = new WatchdogClient({
      controlPanelClient: {
        heartbeatWatchdog: () => heartbeat.promise,
        stopAll: async () => confirmedStopAll(),
      },
      setIntervalFn: () => { intervalCount += 1; return { unref() {} }; },
      clearIntervalFn: () => {},
    });
    const refresh = watchdog.refresh();
    await tick();
    await watchdog.stopAll('test-stop');
    heartbeat.resolve({ ok: true, expiresAt: new Date(Date.now() + 30000).toISOString() });
    await refresh;
    assert.equal(watchdog.status().state, 'idle');
    assert.equal(watchdog.status().valid, false);
    assert.equal(intervalCount, 0);
    await watchdog.shutdown('test-complete');
  });

  test('periodic heartbeat rejection is contained and still reaches the unsafe lock', async () => {
    let refreshCallback;
    let heartbeatCount = 0;
    let unsafeCount = 0;
    const watchdog = new WatchdogClient({
      controlPanelClient: {
        heartbeatWatchdog: async () => {
          heartbeatCount += 1;
          if (heartbeatCount === 1) return { ok: true, expiresAt: new Date(Date.now() + 30000).toISOString() };
          throw Object.assign(new Error('offline'), { code: 'CONTROL_PANEL_UNREACHABLE' });
        },
        stopAll: async () => confirmedStopAll(),
      },
      setIntervalFn: (callback) => { refreshCallback = callback; return { unref() {} }; },
      clearIntervalFn: () => {},
      onUnsafe: async () => { unsafeCount += 1; },
    });
    await watchdog.refresh();
    refreshCallback();
    await tick();
    await tick();
    assert.equal(watchdog.status().failures, 1);
    refreshCallback();
    await tick();
    await tick();
    assert.equal(watchdog.status().state, 'blocked');
    assert.equal(unsafeCount, 1);
    await watchdog.shutdown('test-complete');
  });

  test('recover racing shutdown never restores output acceptance', async () => {
    const { runtime, client } = createTestRuntime();
    const heartbeat = deferred();
    client.heartbeatWatchdog = () => heartbeat.promise;
    const recovery = runtime.outputScheduler.recoverWatchdog();
    await tick();
    const shutdown = runtime.shutdown('recovery-race');
    heartbeat.resolve({ ok: true, expiresAt: new Date(Date.now() + 30000).toISOString() });
    await assert.rejects(recovery, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    const result = await shutdown;
    assert.equal(result.ok, true);
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    assert.equal(runtime.watchdog.status().state, 'shutdown');
  });

  test('superseded watchdog unsafe outcomes cannot overwrite newer shutdown safety state', async (t) => {
    await t.test('late failure cannot relatch after confirmed shutdown', async () => {
      const { runtime, client } = createTestRuntime();
      const oldStop = deferred();
      const oldStopStarted = deferred();
      const stopAll = client.stopAll.bind(client);
      let stopAllCalls = 0;
      client.stopAll = async (options) => {
        stopAllCalls += 1;
        if (stopAllCalls === 1) {
          oldStopStarted.resolve();
          return oldStop.promise;
        }
        return stopAll(options);
      };

      const unsafe = runtime.outputScheduler.handleWatchdogUnsafe(new Error('old-heartbeat-failure')).then(
        (value) => ({ status: 'fulfilled', value }),
        (error) => ({ status: 'rejected', error }),
      );
      await oldStopStarted.promise;
      const shutdown = await runtime.shutdown('newer-confirmed-shutdown');
      assert.equal(shutdown.ok, true);
      assert.equal(runtime.outputScheduler.safetyStopRequired, false);

      oldStop.resolve({ success: false });
      const oldResult = await unsafe;
      assert.equal(oldResult.status, 'rejected');
      assert.equal(runtime.outputScheduler.safetyStopRequired, false);
      const audit = runtime.audit.list(20).find((entry) => entry.kind === 'watchdog-stop-all');
      assert.equal(audit.superseded, true);
    });

    await t.test('late success cannot clear a failed shutdown latch', async () => {
      const { runtime, client } = createTestRuntime();
      const oldStop = deferred();
      const oldStopStarted = deferred();
      let stopAllCalls = 0;
      client.stopAll = async () => {
        stopAllCalls += 1;
        if (stopAllCalls === 1) {
          oldStopStarted.resolve();
          return oldStop.promise;
        }
        return { success: false };
      };

      const unsafe = runtime.outputScheduler.handleWatchdogUnsafe(new Error('old-heartbeat-failure'));
      await oldStopStarted.promise;
      await assert.rejects(
        runtime.shutdown('newer-rejected-shutdown'),
        (error) => error.code === 'DEVICE_STOP_ALL_UNCONFIRMED',
      );
      assert.equal(runtime.outputScheduler.safetyStopRequired, true);

      oldStop.resolve(confirmedStopAll());
      const oldResult = await unsafe;
      assert.equal(oldResult.superseded, true);
      assert.equal(runtime.outputScheduler.safetyStopRequired, true);
      const audit = runtime.audit.list(20).find((entry) => entry.kind === 'watchdog-stop-all');
      assert.equal(audit.superseded, true);
    });
  });

  test('a superseded watchdog recovery cannot clear a newer failed shutdown latch', async () => {
    const { runtime, client } = createTestRuntime();
    runtime.outputScheduler.safetyStopRequired = true;
    const oldStop = deferred();
    const oldStopStarted = deferred();
    let stopAllCalls = 0;
    client.stopAll = async () => {
      stopAllCalls += 1;
      if (stopAllCalls === 1) {
        oldStopStarted.resolve();
        return oldStop.promise;
      }
      return { success: false };
    };

    const recovery = runtime.outputScheduler.recoverWatchdog();
    await oldStopStarted.promise;
    await assert.rejects(
      runtime.shutdown('newer-rejected-shutdown'),
      (error) => error.code === 'DEVICE_STOP_ALL_UNCONFIRMED',
    );
    assert.equal(runtime.outputScheduler.safetyStopRequired, true);

    oldStop.resolve(confirmedStopAll());
    await assert.rejects(recovery, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    assert.equal(runtime.outputScheduler.safetyStopRequired, true);
    const audit = runtime.audit.list(20).find((entry) => entry.kind === 'watchdog-recovery-stop-all');
    assert.equal(audit.ok, false);
    assert.equal(audit.superseded, true);
  });

  test('watchdog recovery cannot revive a request from before the unsafe generation', async () => {
    const { runtime, client } = createTestRuntime();
    const devices = deferred();
    const listStarted = deferred();
    const listDevices = client.listDevices.bind(client);
    let delayed = true;
    client.listDevices = async () => {
      if (!delayed) return listDevices();
      listStarted.resolve();
      await devices.promise;
      delayed = false;
      return listDevices();
    };
    const start = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 18, durationMs: 100 });
    await listStarted.promise;
    await runtime.outputScheduler.handleWatchdogUnsafe(new Error('heartbeat failed'));
    await runtime.outputScheduler.recoverWatchdog();
    devices.resolve();
    await assert.rejects(start, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    assert.equal(client.commands.filter((row) => row.kind === 'capability' && row.action !== 'stop').length, 0);
    await runtime.shutdown('test-complete');
  });

  test('shutdown waits for an in-flight write, compensates it, then sends stop-all', async () => {
    const { runtime, client } = createTestRuntime();
    const write = deferred();
    const writeStarted = deferred();
    const events = [];
    const invokeCapability = client.invokeCapability.bind(client);
    const stopAll = client.stopAll.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && input?.value === 33) {
        events.push('write-started');
        writeStarted.resolve();
        await write.promise;
        events.push('write-completed');
        return { ok: true };
      }
      events.push(`capability-${action}`);
      return invokeCapability(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      events.push('stop-all');
      return stopAll(options);
    };

    const start = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 33, durationMs: 100 });
    await writeStarted.promise;
    const shutdown = runtime.shutdown('write-race');
    write.resolve();
    await assert.rejects(start, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    const result = await shutdown;
    assert.equal(result.ok, true);
    assert.ok(events.indexOf('write-completed') < events.indexOf('capability-stop'));
    assert.ok(events.indexOf('capability-stop') < events.indexOf('stop-all'));
  });

  test('emergency stop fences an in-flight write and only reopens after a successful stop-all', async () => {
    const { runtime, client } = createTestRuntime();
    const write = deferred();
    const writeStarted = deferred();
    const events = [];
    const invokeCapability = client.invokeCapability.bind(client);
    const stopAll = client.stopAll.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && input?.value === 27) {
        events.push('write-started');
        writeStarted.resolve();
        await write.promise;
        events.push('write-completed');
        return { ok: true };
      }
      events.push(`capability-${action}`);
      return invokeCapability(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => { events.push('stop-all'); return stopAll(options); };

    const start = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 27, durationMs: 100 });
    await writeStarted.promise;
    const stopped = runtime.outputScheduler.emergencyStop('race-stop');
    write.resolve();
    await assert.rejects(start, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    await stopped;
    assert.ok(events.indexOf('write-completed') < events.indexOf('capability-stop'));
    assert.ok(events.indexOf('capability-stop') < events.indexOf('stop-all'));
    assert.equal(runtime.outputScheduler.acceptingOutput, true);
    await runtime.shutdown('test-complete');
  });

  test('emergency stop reaches stop-all after a bounded wait for a hung write', async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 100 });
    const releaseWrite = deferred();
    const writeStarted = deferred();
    const stopAllCalled = deferred();
    const invokeCapability = client.invokeCapability.bind(client);
    const stopAll = client.stopAll.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && input?.value === 29) {
        writeStarted.resolve();
        await releaseWrite.promise;
      }
      return invokeCapability(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      stopAllCalled.resolve();
      return stopAll(options);
    };

    const start = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 29, durationMs: 1000 });
    await writeStarted.promise;
    const stopped = runtime.outputScheduler.emergencyStop('hung-write-stop');
    const reachedStopAll = await Promise.race([
      stopAllCalled.promise.then(() => true),
      new Promise((resolve) => setTimeout(() => resolve(false), 500)),
    ]);

    assert.equal(reachedStopAll, true);
    await stopped;
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    assert.equal(runtime.audit.list(20).some((entry) => entry.kind === 'stop-all' && entry.pendingWritesTimedOut === true), true);

    releaseWrite.resolve();
    await assert.rejects(start, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    client.invokeCapability = invokeCapability;
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('a late fenced write escalates when its compensating stop is explicitly rejected', async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 100 });
    const releaseWrite = deferred();
    const writeStarted = deferred();
    const invokeCapability = client.invokeCapability.bind(client);
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && input?.value === 37) {
        writeStarted.resolve();
        await releaseWrite.promise;
        return invokeCapability(deviceId, capability, action, input);
      }
      if (action === 'stop') return { ok: false, error: { code: 'DEVICE_STOP_REJECTED' } };
      return invokeCapability(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      return stopAll(options);
    };

    const start = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 37, durationMs: 1000 });
    await writeStarted.promise;
    await runtime.outputScheduler.emergencyStop('late-write-stop');
    assert.equal(stopAllCalls, 1);

    releaseWrite.resolve();
    await assert.rejects(start, (error) => error.code === 'OUTPUT_COMPENSATION_FAILED');
    assert.equal(stopAllCalls, 2);
    assert.equal((await client.getDevice('motor-1')).data.power, 0);

    client.invokeCapability = invokeCapability;
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('watchdog recovery refuses to overtake a late write and retries after compensation', async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const releaseWrite = deferred();
    const writeStarted = deferred();
    const invokeCapability = client.invokeCapability.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && input?.value === 39) {
        writeStarted.resolve();
        await releaseWrite.promise;
        return invokeCapability(deviceId, capability, action, input);
      }
      if (action === 'stop') return { success: false };
      return invokeCapability(deviceId, capability, action, input);
    };

    const oldStart = runtime.outputScheduler.start({
      deviceId: 'motor-1', capability: 'strength', value: 39, durationMs: 1000,
    });
    await writeStarted.promise;
    const emergency = await runtime.outputScheduler.emergencyStop('held-write-stop');
    assert.equal(emergency.ok, false);
    assert.equal(runtime.outputScheduler.acceptingOutput, false);

    await assert.rejects(
      runtime.outputScheduler.recoverWatchdog(),
      (error) => error.code === 'OUTPUT_RECOVERY_PENDING',
    );
    assert.equal(runtime.outputScheduler.acceptingOutput, false);

    releaseWrite.resolve();
    await assert.rejects(oldStart, (error) => error.code === 'OUTPUT_COMPENSATION_FAILED');
    assert.equal(runtime.outputScheduler.safetyStopRequired, true);
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 5, durationMs: 100 }),
      (error) => error.code === 'OUTPUT_SHUTTING_DOWN',
    );

    client.invokeCapability = invokeCapability;
    await runtime.outputScheduler.recoverWatchdog();
    assert.equal(runtime.outputScheduler.acceptingOutput, true);
    await runtime.shutdown('test-complete');
  });

  test('watchdog recovery pending-write timeout fences and compensates the late write', { timeout: 1000 }, async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const writeStarted = deferred();
    const releaseWrite = deferred();
    const invokeCapability = client.invokeCapability.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && input?.value === 31) {
        writeStarted.resolve();
        await releaseWrite.promise;
      }
      return invokeCapability(deviceId, capability, action, input);
    };

    const staleStart = runtime.outputScheduler.start({
      deviceId: 'motor-1', capability: 'strength', value: 31, durationMs: 1000,
    });
    await writeStarted.promise;
    await assert.rejects(
      runtime.outputScheduler.recoverWatchdog(),
      (error) => error.code === 'OUTPUT_RECOVERY_PENDING',
    );
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    assert.equal(runtime.outputScheduler.safetyStopRequired, true);

    releaseWrite.resolve();
    await assert.rejects(staleStart, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    assert.equal((await client.getDevice('motor-1')).data.power, 0);
    assert.equal(client.commands.some((entry) => entry.kind === 'capability' && entry.action === 'stop'), true);
    client.invokeCapability = invokeCapability;
    await runtime.shutdown('test-complete');
  });

  test('watchdog recovery waits for an older compensating global stop before reopening output', async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const releaseWrite = deferred();
    const writeStarted = deferred();
    const compensationStopStarted = deferred();
    const releaseCompensationStop = deferred();
    const invokeCapability = client.invokeCapability.bind(client);
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && input?.value === 43) {
        writeStarted.resolve();
        await releaseWrite.promise;
        return invokeCapability(deviceId, capability, action, input);
      }
      if (action === 'stop') return { success: false };
      return invokeCapability(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 2) {
        compensationStopStarted.resolve();
        await releaseCompensationStop.promise;
      }
      return stopAll(options);
    };

    const oldStart = runtime.outputScheduler.start({
      deviceId: 'motor-1', capability: 'strength', value: 43, durationMs: 1000,
    });
    await writeStarted.promise;
    const emergency = await runtime.outputScheduler.emergencyStop('held-write-before-compensation');
    assert.equal(emergency.ok, false);

    releaseWrite.resolve();
    await compensationStopStarted.promise;
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    let recoverySettled = false;
    const recovery = runtime.outputScheduler.recoverWatchdog().finally(() => { recoverySettled = true; });
    await tick();
    await tick();
    assert.equal(recoverySettled, false, 'recovery must queue behind the older global stop transport');
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 5, durationMs: 100 }),
      (error) => error.code === 'OUTPUT_SHUTTING_DOWN',
    );

    releaseCompensationStop.resolve();
    await assert.rejects(oldStart, (error) => error.code === 'OUTPUT_COMPENSATION_FAILED');
    await recovery;
    const resumed = await runtime.outputScheduler.start({
      deviceId: 'motor-1', capability: 'strength', value: 5, durationMs: 100,
    });
    assert.equal(resumed.ok, true);
    assert.equal((await client.getDevice('motor-1')).data.power, 5);

    client.invokeCapability = invokeCapability;
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('a permanently pending compensation blocks recovery but not a later emergency stop', async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const releaseWrite = deferred();
    const writeStarted = deferred();
    const compensationStopStarted = deferred();
    const releaseCompensationStop = deferred();
    const invokeCapability = client.invokeCapability.bind(client);
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && input?.value === 47) {
        writeStarted.resolve();
        await releaseWrite.promise;
        return invokeCapability(deviceId, capability, action, input);
      }
      if (action === 'stop') return { success: false };
      return invokeCapability(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 2) {
        compensationStopStarted.resolve();
        await releaseCompensationStop.promise;
      }
      return stopAll(options);
    };

    const oldStart = runtime.outputScheduler.start({
      deviceId: 'motor-1', capability: 'strength', value: 47, durationMs: 1000,
    });
    await writeStarted.promise;
    const emergency = await runtime.outputScheduler.emergencyStop('held-write-before-stuck-compensation');
    assert.equal(emergency.ok, false);

    releaseWrite.resolve();
    await compensationStopStarted.promise;
    await assert.rejects(
      runtime.outputScheduler.recoverWatchdog(),
      (error) => error.code === 'OUTPUT_RECOVERY_PENDING',
    );
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    assert.equal(runtime.audit.list(20).some((entry) => (
      entry.kind === 'watchdog-recovery-blocked'
      && entry.code === 'OUTPUT_RECOVERY_PENDING'
      && entry.pendingWritesTimedOut === true
    )), true);

    const retriedEmergency = await runtime.outputScheduler.emergencyStop('fresh-stop-after-stuck-compensation');
    assert.equal(retriedEmergency.ok, false, 'the old write is still pending, so output must remain locked');
    assert.equal(retriedEmergency.stopAllConfirmed, true);
    assert.equal(stopAllCalls, 3, 'the newer emergency stop must reach a fresh stop-all transport');

    releaseCompensationStop.resolve();
    await assert.rejects(oldStart, (error) => error.code === 'OUTPUT_COMPENSATION_FAILED');
    client.invokeCapability = invokeCapability;
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('a permanently pending recovery safety stop cannot block a later emergency stop', { timeout: 1000 }, async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const recoveryStopStarted = deferred();
    const releaseRecoveryStop = deferred();
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (options?.reason === 'watchdog-recovery-safety-stop') {
        recoveryStopStarted.resolve();
        await releaseRecoveryStop.promise;
      }
      return stopAll(options);
    };
    runtime.outputScheduler.acceptingOutput = false;
    runtime.outputScheduler.safetyStopRequired = true;

    const recovery = runtime.outputScheduler.recoverWatchdog();
    await recoveryStopStarted.promise;
    await assert.rejects(recovery, (error) => (
      error.code === 'OUTPUT_RECOVERY_TIMEOUT'
      && error.details?.stage === 'stop-all'
    ));
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    assert.equal(runtime.outputScheduler.safetyStopRequired, true);

    const emergency = await runtime.outputScheduler.emergencyStop('fresh-stop-after-stuck-recovery-stop');
    assert.equal(emergency.stopAllConfirmed, true);
    assert.equal(stopAllCalls, 2, 'emergency stop must reach a fresh stop-all transport');

    releaseRecoveryStop.resolve();
    await tick();
    assert.notEqual(runtime.watchdog.status().state, 'active');
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('a permanently pending watchdog recovery cannot block emergency stop or reactivate late', { timeout: 1000 }, async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const recoveryHeartbeatStarted = deferred();
    const releaseRecoveryHeartbeat = deferred();
    const heartbeatWatchdog = client.heartbeatWatchdog.bind(client);
    const stopAll = client.stopAll.bind(client);
    let heartbeatCalls = 0;
    let stopAllCalls = 0;
    client.heartbeatWatchdog = async (options) => {
      heartbeatCalls += 1;
      if (heartbeatCalls === 1) recoveryHeartbeatStarted.resolve();
      await releaseRecoveryHeartbeat.promise;
      return heartbeatWatchdog(options);
    };
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      return stopAll(options);
    };
    const olderHeartbeat = runtime.watchdog.refresh();
    await recoveryHeartbeatStarted.promise;
    runtime.outputScheduler.acceptingOutput = false;

    const recovery = runtime.outputScheduler.recoverWatchdog();
    await assert.rejects(recovery, (error) => (
      error.code === 'OUTPUT_RECOVERY_TIMEOUT'
      && error.details?.stage === 'watchdog'
    ));
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    assert.equal(runtime.outputScheduler.safetyStopRequired, true);
    assert.equal(runtime.watchdog.status().state, 'blocked');

    const emergency = await runtime.outputScheduler.emergencyStop('fresh-stop-after-stuck-recovery-heartbeat');
    assert.equal(emergency.stopAllConfirmed, true);
    assert.equal(stopAllCalls, 1, 'emergency stop must not wait for the recovery heartbeat');

    releaseRecoveryHeartbeat.resolve();
    await olderHeartbeat;
    await tick();
    await tick();
    assert.equal(heartbeatCalls, 1, 'superseded recovery must not start a new heartbeat');
    assert.notEqual(runtime.watchdog.status().state, 'active');
    client.heartbeatWatchdog = heartbeatWatchdog;
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('a timed-out watchdog recovery can start a fresh heartbeat before the old one settles', { timeout: 1000 }, async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const firstHeartbeatStarted = deferred();
    const releaseFirstHeartbeat = deferred();
    const heartbeatWatchdog = client.heartbeatWatchdog.bind(client);
    let heartbeatCalls = 0;
    client.heartbeatWatchdog = async (options) => {
      heartbeatCalls += 1;
      if (heartbeatCalls === 1) {
        firstHeartbeatStarted.resolve();
        await releaseFirstHeartbeat.promise;
      }
      return heartbeatWatchdog(options);
    };

    const olderHeartbeat = runtime.watchdog.refresh();
    await firstHeartbeatStarted.promise;
    runtime.outputScheduler.acceptingOutput = false;
    await assert.rejects(
      runtime.outputScheduler.recoverWatchdog(),
      (error) => error.code === 'OUTPUT_RECOVERY_TIMEOUT',
    );

    const recovered = await runtime.outputScheduler.recoverWatchdog();
    assert.equal(recovered.ok, true);
    assert.equal(heartbeatCalls, 2, 'retry must start a new heartbeat attempt');
    assert.equal(runtime.outputScheduler.acceptingOutput, true);

    releaseFirstHeartbeat.resolve();
    await olderHeartbeat;
    await tick();
    assert.equal(heartbeatCalls, 2);
    assert.equal(runtime.watchdog.status().state, 'active');
    client.heartbeatWatchdog = heartbeatWatchdog;
    await runtime.shutdown('test-complete');
  });

  test('a start waiting before recovery timeout cannot write after a later recovery', { timeout: 1000 }, async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const firstHeartbeatStarted = deferred();
    const releaseFirstHeartbeat = deferred();
    const heartbeatWatchdog = client.heartbeatWatchdog.bind(client);
    let heartbeatCalls = 0;
    client.heartbeatWatchdog = async (options) => {
      heartbeatCalls += 1;
      if (heartbeatCalls === 1) {
        firstHeartbeatStarted.resolve();
        await releaseFirstHeartbeat.promise;
      }
      return heartbeatWatchdog(options);
    };

    const staleStart = runtime.outputScheduler.start({
      deviceId: 'motor-1', capability: 'strength', value: 28, durationMs: 100,
    });
    await firstHeartbeatStarted.promise;
    await assert.rejects(
      runtime.outputScheduler.recoverWatchdog(),
      (error) => error.code === 'OUTPUT_RECOVERY_TIMEOUT',
    );
    await runtime.outputScheduler.recoverWatchdog();

    releaseFirstHeartbeat.resolve();
    await assert.rejects(staleStart, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    assert.equal(heartbeatCalls, 2);
    assert.equal(client.commands.some((entry) => entry.kind === 'capability' && entry.action !== 'stop'), false);
    client.heartbeatWatchdog = heartbeatWatchdog;
    await runtime.shutdown('test-complete');
  });

  test('a permanently pending emergency stop cannot block a later emergency stop', { timeout: 1000 }, async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const firstStopStarted = deferred();
    const releaseFirstStop = deferred();
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 1) {
        firstStopStarted.resolve();
        await releaseFirstStop.promise;
      }
      return stopAll(options);
    };

    const firstEmergency = runtime.outputScheduler.emergencyStop('stuck-first-emergency');
    await firstStopStarted.promise;
    const secondEmergency = runtime.outputScheduler.emergencyStop('fresh-second-emergency');
    await assert.rejects(firstEmergency, (error) => error.code === 'OUTPUT_STOP_TIMEOUT');
    const stopped = await secondEmergency;
    assert.equal(stopped.stopAllConfirmed, true);
    assert.equal(stopAllCalls, 2, 'second emergency must issue a fresh stop-all');

    releaseFirstStop.resolve();
    await tick();
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('a permanently pending watchdog unsafe stop cannot block emergency stop', { timeout: 1000 }, async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const unsafeStopStarted = deferred();
    const releaseUnsafeStop = deferred();
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 1) {
        unsafeStopStarted.resolve();
        await releaseUnsafeStop.promise;
      }
      return stopAll(options);
    };

    const unsafe = runtime.outputScheduler.handleWatchdogUnsafe(new Error('heartbeat failed'));
    await unsafeStopStarted.promise;
    const emergency = runtime.outputScheduler.emergencyStop('fresh-stop-after-stuck-watchdog-stop');
    await assert.rejects(unsafe, (error) => error.code === 'OUTPUT_STOP_TIMEOUT');
    const stopped = await emergency;
    assert.equal(stopped.stopAllConfirmed, true);
    assert.equal(stopAllCalls, 2, 'emergency must issue a fresh stop-all');

    releaseUnsafeStop.resolve();
    await tick();
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('an old safety timeout cannot relatch after a newer confirmed shutdown', { timeout: 1000 }, async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const oldStopStarted = deferred();
    const releaseOldStop = deferred();
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 1) {
        oldStopStarted.resolve();
        await releaseOldStop.promise;
      }
      return stopAll(options);
    };

    const oldEmergency = runtime.outputScheduler.emergencyStop('old-stuck-stop');
    await oldStopStarted.promise;
    const shutdown = await runtime.shutdown('new-confirmed-shutdown');
    assert.equal(shutdown.ok, true);
    assert.equal(runtime.outputScheduler.safetyStopRequired, false);
    await assert.rejects(oldEmergency, (error) => error.code === 'OUTPUT_STOP_TIMEOUT');
    assert.equal(runtime.outputScheduler.safetyStopRequired, false);
    assert.equal(runtime.watchdog.status().state, 'shutdown');
    assert.equal(runtime.audit.list(20).some((entry) => (
      entry.kind === 'stop-all'
      && entry.reason === 'old-stuck-stop'
      && entry.superseded === true
    )), true);

    releaseOldStop.resolve();
    await tick();
    assert.equal(runtime.outputScheduler.safetyStopRequired, false);
  });

  test('watchdog unsafe waits for an in-flight write and reports a failed compensating stop before stop-all', async () => {
    const { runtime, client } = createTestRuntime();
    const write = deferred();
    const writeStarted = deferred();
    const events = [];
    const invokeCapability = client.invokeCapability.bind(client);
    const stopAll = client.stopAll.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && input?.value === 41) {
        events.push('write-started');
        writeStarted.resolve();
        await write.promise;
        events.push('write-completed');
        return invokeCapability(deviceId, capability, action, input);
      }
      if (action === 'stop') {
        events.push('compensating-stop-failed');
        throw Object.assign(new Error('compensating stop offline'), { code: 'CONTROL_PANEL_UNREACHABLE' });
      }
      return invokeCapability(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      events.push('stop-all');
      return stopAll(options);
    };

    const start = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 41, durationMs: 100 });
    await writeStarted.promise;
    const unsafe = runtime.outputScheduler.handleWatchdogUnsafe(new Error('heartbeat failed'));
    await tick();
    const stoppedBeforeWriteSettled = events.includes('stop-all');
    write.resolve();

    await assert.rejects(start, (error) => error.code === 'OUTPUT_COMPENSATION_FAILED');
    await unsafe;
    assert.equal(stoppedBeforeWriteSettled, false);
    assert.ok(events.indexOf('write-completed') < events.indexOf('compensating-stop-failed'));
    assert.ok(events.indexOf('compensating-stop-failed') < events.indexOf('stop-all'));
    assert.equal((await client.getDevice('motor-1')).data.power, 0);
    assert.equal(runtime.audit.list(20).some((entry) => entry.kind === 'compensating-stop' && entry.ok === false), true);

    client.invokeCapability = invokeCapability;
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('watchdog recovery waits until an emergency stop has completed', async () => {
    const { runtime, client } = createTestRuntime();
    const stopStarted = deferred();
    const releaseStop = deferred();
    const stopAll = client.stopAll.bind(client);
    client.stopAll = async (options) => {
      stopStarted.resolve();
      await releaseStop.promise;
      return stopAll(options);
    };

    const stopped = runtime.outputScheduler.emergencyStop('recover-during-stop');
    await stopStarted.promise;
    let recoverySettled = false;
    const recovery = runtime.outputScheduler.recoverWatchdog().finally(() => { recoverySettled = true; });
    await tick();
    await tick();
    const settledDuringStop = recoverySettled;
    const acceptingDuringStop = runtime.outputScheduler.acceptingOutput;
    releaseStop.resolve();
    await stopped;
    await recovery;
    assert.equal(settledDuringStop, false);
    assert.equal(acceptingDuringStop, false);
    assert.equal(runtime.outputScheduler.acceptingOutput, true);

    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('emergency stop cancels a request that was still resolving its target', async () => {
    const { runtime, client } = createTestRuntime();
    const devices = deferred();
    const listStarted = deferred();
    const listDevices = client.listDevices.bind(client);
    let delayed = true;
    client.listDevices = async () => {
      if (!delayed) return listDevices();
      listStarted.resolve();
      await devices.promise;
      delayed = false;
      return listDevices();
    };
    const start = runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 20, durationMs: 100 });
    await listStarted.promise;
    await runtime.outputScheduler.emergencyStop('resolve-race');
    devices.resolve();
    await assert.rejects(start, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    assert.equal(client.commands.filter((row) => row.kind === 'capability' && row.action !== 'stop').length, 0);
    await runtime.shutdown('test-complete');
  });

  test('a failed emergency stop leaves new output locked', async () => {
    const { runtime, client } = createTestRuntime();
    client.stopAll = async () => { throw Object.assign(new Error('offline'), { code: 'CONTROL_PANEL_UNREACHABLE' }); };
    await assert.rejects(runtime.outputScheduler.emergencyStop('failed-stop'));
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    assert.equal(runtime.audit.list(10).find((entry) => entry.kind === 'stop-all' && entry.reason === 'failed-stop').code, 'CONTROL_PANEL_UNREACHABLE');
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 10, durationMs: 100 }),
      (error) => error.code === 'OUTPUT_SHUTTING_DOWN',
    );
    client.stopAll = async () => confirmedStopAll();
    await runtime.shutdown('test-complete');
  });

  test('unconfirmed stop-all response shapes never reopen emergency output', async (t) => {
    for (const [name, response] of [
      ['success-false', { success: false }],
      ['bare-ok', { ok: true }],
      ['stale-readback', confirmedStopAll({ observedAt: '2000-01-01T00:00:00.000Z' })],
      ['future-readback', confirmedStopAll({ observedAt: new Date(Date.now() + 60_000).toISOString() })],
      ['missing-readback-token', confirmedStopAll({
        stopped: [{ deviceId: 'motor-1', eligible: true, commandSent: true, confirmed: true }],
        devices: [{ deviceId: 'motor-1', safe: true }],
      })],
      ['output-device-skipped', confirmedStopAll({
        skipped: [{ deviceId: 'motor-1', reason: 'offline' }],
      })],
      ['empty-object', {}],
      ['null', null],
    ]) {
      await t.test(name, async () => {
        const { runtime, client } = createTestRuntime();
        const stopAll = client.stopAll.bind(client);
        client.stopAll = async () => response;

        await assert.rejects(
          runtime.outputScheduler.emergencyStop(`unconfirmed-${name}`),
          (error) => error.code === 'DEVICE_STOP_ALL_UNCONFIRMED',
        );
        assert.equal(runtime.outputScheduler.acceptingOutput, false);
        assert.equal(runtime.audit.list(10).some((entry) => (
          entry.kind === 'stop-all' && entry.reason === `unconfirmed-${name}` && entry.ok === false
        )), true);

        client.stopAll = stopAll;
        await runtime.shutdown('test-complete');
      });
    }
  });

  test('recovery after a failed stop-all retries the safety stop before reopening output', async () => {
    const { runtime, client } = createTestRuntime();
    const stopAll = client.stopAll.bind(client);
    let stopCalls = 0;
    client.stopAll = async (options) => {
      stopCalls += 1;
      if (stopCalls === 1) {
        throw Object.assign(new Error('first stop-all failed'), { code: 'CONTROL_PANEL_UNREACHABLE' });
      }
      return stopAll(options);
    };

    await assert.rejects(runtime.outputScheduler.emergencyStop('failed-before-recovery'));
    assert.equal(runtime.outputScheduler.acceptingOutput, false);
    await runtime.outputScheduler.recoverWatchdog();

    assert.equal(stopCalls, 2);
    assert.equal(runtime.outputScheduler.acceptingOutput, true);
    assert.equal(client.commands.filter((entry) => entry.kind === 'stop-all').length, 1);
    client.stopAll = stopAll;
    await runtime.shutdown('test-complete');
  });

  test('runtime emergency stop cancels games and latches every automated source', async () => {
    const intervals = [];
    const cleared = [];
    const { runtime, client } = createTestRuntime({
      setIntervalFn(callback, delayMs) {
        const timer = { callback, delayMs, unref() {} };
        intervals.push(timer);
        return timer;
      },
      clearIntervalFn: (timer) => cleared.push(timer),
    });
    let chatCalls = 0;
    runtime.xiaonian.chat = async () => { chatCalls += 1; return { ok: true, message: { content: 'unexpected' } }; };
    runtime.settings.save({ proactiveEnabled: true });
    runtime.resumeAutomation('test-enable');
    runtime.games.start('roulette', { rounds: 1 });
    const proactiveTimer = intervals.find((timer) => timer.delayMs === 120000);
    const gameTimer = intervals.find((timer) => timer.delayMs === 1000);
    assert.ok(proactiveTimer);
    assert.ok(gameTimer);

    const stopped = await runtime.emergencyStop('test-emergency');
    assert.equal(stopped.ok, true);
    assert.equal(stopped.automationPaused, true);
    assert.equal(stopped.gameStopped, true);
    assert.equal(runtime.games.getState().running, false);
    assert.equal(runtime.autoPilot.status().paused, true);
    assert.ok(cleared.includes(proactiveTimer));
    assert.ok(cleared.includes(gameTimer));

    proactiveTimer.callback();
    gameTimer.callback();
    await tick();
    await tick();
    assert.equal(chatCalls, 0);
    assert.equal(client.commands.filter((command) => command.kind === 'capability' && !['stop', 'off'].includes(command.action)).length, 0);
    await assert.rejects(
      runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 10, durationMs: 50, source: 'proactive' }),
      (error) => error.code === 'AUTOMATION_PAUSED',
    );
    await runtime.shutdown('test-complete');
  });

  test('listen failure shuts down the runtime exactly once', async () => {
    const blocker = http.createServer();
    await new Promise((resolve) => blocker.listen(0, '127.0.0.1', resolve));
    openServers.push(blocker);
    const reasons = [];
    const runtime = { shutdown: async (reason) => { reasons.push(reason); return { ok: true }; } };
    await assert.rejects(
      startBackend({ runtime, port: blocker.address().port, shutdownTimeoutMs: 500 }),
      (error) => error.code === 'EADDRINUSE' && error.runtimeCleanup?.status === 'fulfilled',
    );
    assert.deepEqual(reasons, ['backend-listen-failed']);
  });

  test('active SSE is forcibly closed within the backend close deadline', async () => {
    const { runtime } = createTestRuntime();
    const backend = await startBackend({ runtime, port: 0 });
    const response = await fetch(`${backend.url}/api/events`);
    const reader = response.body.getReader();
    const first = await reader.read();
    assert.match(new TextDecoder().decode(first.value), /event: ready/);
    const startedAt = Date.now();
    const firstClose = backend.close('sse-close-test', 80);
    const secondClose = backend.close('ignored-second-reason', 80);
    assert.equal(firstClose, secondClose);
    const result = await firstClose;
    assert.equal(result.ok, true);
    assert.equal(result.server.closed, true);
    assert.equal(result.server.forced, true);
    assert.equal(result.server.timedOut, true);
    assert.ok(Date.now() - startedAt < 1000);
    try { await reader.cancel(); } catch (_) {}
  });

  test('backend close returns after its deadline and retries instead of caching a timeout', async () => {
    let shutdownCalls = 0;
    const runtime = {
      shutdown() {
        shutdownCalls += 1;
        if (shutdownCalls === 1) return new Promise(() => {});
        return Promise.resolve({ ok: true });
      },
    };
    const backend = await startBackend({ runtime, port: 0 });
    const startedAt = Date.now();
    const first = await backend.close('hung-runtime-close', 50);
    assert.equal(first.ok, false);
    assert.equal(first.shutdown.status, 'timeout');
    assert.ok(Date.now() - startedAt < 500);

    const retried = await backend.close('retry-runtime-close', 50);
    assert.equal(retried.ok, true);
    assert.equal(shutdownCalls, 2);
  });

  test('backend close retries a permanently pending nested stop-all with one fresh safety attempt', async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    const firstStop = deferred();
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 1) return firstStop.promise;
      return stopAll(options);
    };
    const backend = await startBackend({ runtime, port: 0 });

    const first = await backend.close('nested-stop-all-timeout', 40);
    assert.equal(first.ok, false);
    assert.equal(first.attempt, 1);
    assert.equal(first.shutdown.status, 'timeout');
    assert.equal(stopAllCalls, 1);

    const retried = await backend.close('nested-stop-all-retry', 500);
    assert.equal(retried.ok, true);
    assert.equal(retried.attempt, 2);
    assert.equal(retried.shutdown.status, 'fulfilled');
    assert.equal(retried.shutdown.value.attempt, 2);
    assert.equal(stopAllCalls, 2, 'retry must create exactly one new nested stop-all attempt');

    firstStop.resolve({ ok: false, error: { code: 'LATE_OLD_STOP_REJECTED' } });
    await tick();
    await tick();
    assert.equal(stopAllCalls, 2, 'the abandoned pending attempt must not schedule another stop-all');
    const shutdownAudit = runtime.audit.list(20).filter((entry) => entry.kind === 'shutdown-stop-all');
    const currentAudit = shutdownAudit.find((entry) => entry.attempt === 2);
    const lateAudit = shutdownAudit.find((entry) => entry.attempt === 1);
    assert.equal(currentAudit.ok, true);
    assert.equal(currentAudit.superseded, false);
    assert.equal(lateAudit.ok, false);
    assert.equal(lateAudit.superseded, true);
  });

  test('an active game cannot keep backend retry from reaching a fresh scheduler stop-all', async () => {
    const { runtime, client } = createTestRuntime({ shutdownFlushMs: 40 });
    runtime.games.start('roulette');
    const firstStop = deferred();
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 1) return firstStop.promise;
      return stopAll(options);
    };
    const backend = await startBackend({ runtime, port: 0 });

    const first = await backend.close('active-game-stop-timeout', 40);
    assert.equal(first.ok, false);
    assert.equal(first.shutdown.status, 'timeout');
    assert.equal(runtime.outputScheduler.shutdownAttempts, 1);

    const retried = await backend.close('active-game-stop-retry', 500);
    assert.equal(retried.ok, true);
    assert.equal(retried.attempt, 2);
    assert.equal(runtime.outputScheduler.shutdownAttempts, 2);
    assert.equal(stopAllCalls, 2);
    assert.equal(runtime.games.getState().running, false);

    firstStop.resolve(confirmedStopAll());
    await tick();
  });

  test('a late successful old shutdown audit cannot mask the current retry failure', async () => {
    const { runtime, client } = createTestRuntime();
    const firstStop = deferred();
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 1) return firstStop.promise;
      if (stopAllCalls === 2) return { success: false };
      return stopAll(options);
    };

    const oldShutdown = runtime.shutdown('old-shutdown-attempt');
    await tick();
    assert.equal(stopAllCalls, 1);
    await assert.rejects(
      runtime.shutdown('current-shutdown-retry', { retry: true }),
      (error) => error.code === 'DEVICE_STOP_ALL_UNCONFIRMED',
    );
    assert.equal(stopAllCalls, 2);

    firstStop.resolve(confirmedStopAll());
    const oldResult = await oldShutdown;
    assert.equal(oldResult.ok, true);
    const shutdownAudit = runtime.audit.list(20).filter((entry) => entry.kind === 'shutdown-stop-all');
    const currentAudit = shutdownAudit.find((entry) => entry.attempt === 2);
    const lateAudit = shutdownAudit.find((entry) => entry.attempt === 1);
    assert.equal(currentAudit.ok, false);
    assert.equal(currentAudit.superseded, false);
    assert.equal(lateAudit.ok, true);
    assert.equal(lateAudit.superseded, true);

    client.stopAll = stopAll;
    const recovered = await runtime.shutdown('test-complete', { retry: true });
    assert.equal(recovered.ok, true);
  });

  test('a delegated old game stop cannot overwrite a newer confirmed shutdown state', async () => {
    const { runtime, client } = createTestRuntime();
    runtime.games.start('roulette');
    const firstStop = deferred();
    const firstStopStarted = deferred();
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 1) {
        firstStopStarted.resolve();
        return firstStop.promise;
      }
      return stopAll(options);
    };

    const oldGameStop = runtime.games.stop('old-game-stop').then(
      (value) => ({ status: 'fulfilled', value }),
      (error) => ({ status: 'rejected', error }),
    );
    await firstStopStarted.promise;
    const shutdown = await runtime.shutdown('newer-runtime-shutdown');
    assert.equal(shutdown.ok, true);
    assert.equal(stopAllCalls, 2);
    assert.equal(runtime.outputScheduler.safetyStopRequired, false);

    firstStop.resolve({ success: false });
    const oldResult = await oldGameStop;
    assert.equal(oldResult.status, 'rejected');
    assert.equal(oldResult.error.code, 'DEVICE_STOP_ALL_UNCONFIRMED');
    assert.equal(runtime.outputScheduler.safetyStopRequired, false);
    const oldAudit = runtime.audit.list(20).find((entry) => (
      entry.kind === 'stop-all' && entry.reason === 'old-game-stop'
    ));
    assert.equal(oldAudit.ok, false);
    assert.equal(oldAudit.superseded, true);
  });

  test('runtime shutdown retry does not add a redundant direct stop-all after watchdog success', async () => {
    const { runtime, client } = createTestRuntime();
    const stopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      if (stopAllCalls === 1) return { ok: false, error: { code: 'STOP_REJECTED' } };
      if (stopAllCalls === 2) return stopAll(options);
      throw Object.assign(new Error('redundant third stop-all'), { code: 'REDUNDANT_STOP_ALL' });
    };

    await assert.rejects(
      runtime.shutdown('explicit-stop-rejected'),
      (error) => error.code === 'DEVICE_STOP_ALL_UNCONFIRMED',
    );
    assert.equal(stopAllCalls, 1);

    const retried = await runtime.shutdown('single-stop-retry', { retry: true });
    assert.equal(retried.ok, true);
    assert.equal(retried.stopAll.ok, true);
    assert.equal(retried.attempt, 2);
    assert.equal(stopAllCalls, 2, 'each shutdown attempt must invoke stop-all only once');
  });

  test('backend close reports stop-all failure while still closing the HTTP server', async () => {
    const { runtime, client } = createTestRuntime();
    const stopAll = client.stopAll.bind(client);
    let failStop = true;
    client.stopAll = async (options) => {
      if (failStop) throw Object.assign(new Error('main client offline'), { code: 'CONTROL_PANEL_UNREACHABLE' });
      return stopAll(options);
    };
    const backend = await startBackend({ runtime, port: 0 });
    const result = await backend.close('failed-stop-all', 500);
    assert.equal(result.ok, false);
    assert.equal(result.shutdown.status, 'rejected');
    assert.equal(result.shutdown.error.code, 'CONTROL_PANEL_UNREACHABLE');
    assert.equal(result.server.closed, true);
    assert.equal(runtime.audit.list(10).find((entry) => entry.kind === 'shutdown-stop-all').code, 'CONTROL_PANEL_UNREACHABLE');
    failStop = false;
    const retried = await backend.close('recovered-stop-all', 500);
    assert.equal(retried.ok, true);
  });

  test('backend close rejects success-false stop-all acknowledgement before Electron could exit', async () => {
    const { runtime, client } = createTestRuntime();
    const stopAll = client.stopAll.bind(client);
    client.stopAll = async () => ({ success: false });
    const backend = await startBackend({ runtime, port: 0 });

    const rejected = await backend.close('unconfirmed-backend-stop', 500);
    assert.equal(rejected.ok, false);
    assert.equal(rejected.shutdown.status, 'rejected');
    assert.equal(rejected.shutdown.error.code, 'DEVICE_STOP_ALL_UNCONFIRMED');
    assert.equal(rejected.server.closed, true);

    client.stopAll = stopAll;
    const retried = await backend.close('confirmed-backend-stop', 500);
    assert.equal(retried.ok, true);
  });

  test('backend close rejects malformed fulfilled shutdown outcomes', async (t) => {
    for (const [name, response] of [
      ['null', null],
      ['empty-object', {}],
      ['success-false', { success: false }],
    ]) {
      await t.test(name, async () => {
        const backend = await startBackend({
          runtime: { shutdown: async () => response },
          port: 0,
        });
        const result = await backend.close(`malformed-${name}`, 500);
        assert.equal(result.ok, false);
        assert.equal(result.shutdown.status, 'fulfilled');
        assert.equal(result.server.closed, true);
      });
    }
  });

  test('SIGINT and SIGTERM each close the backend and trigger stop-all', async (t) => {
    for (const signal of ['SIGINT', 'SIGTERM']) {
      await t.test(signal, async (t) => {
        const { runtime, client } = createTestRuntime();
        const backend = await startBackend({ runtime, port: 0 });
        const processLike = new EventEmitter();
        processLike.stderr = { write() {} };
        processLike.exitCodes = [];
        processLike.exit = (code) => { processLike.exitCodes.push(code); };
        const signals = registerShutdownSignals({ processLike, getBackend: async () => backend });
        t.after(async () => {
          signals.dispose();
          await backend.close('test-cleanup');
        });

        assert.equal(processLike.listenerCount(signal), 1);
        processLike.emit(signal);
        const result = await signals.wait();

        assert.equal(result.ok, true);
        assert.deepEqual(processLike.exitCodes, [0]);
        assert.equal(processLike.listenerCount(signal), 0);
        const stopAll = client.commands.find((row) => row.kind === 'stop-all');
        assert.equal(stopAll.reason, signal.toLowerCase());
      });
    }
  });

  test('a signal shutdown failure exits nonzero instead of reporting success', async () => {
    const processLike = new EventEmitter();
    let stderr = '';
    processLike.stderr = { write(value) { stderr += value; } };
    processLike.exitCodes = [];
    processLike.exit = (code) => { processLike.exitCodes.push(code); };
    const signals = registerShutdownSignals({
      processLike,
      getBackend: async () => ({ close: async () => ({ ok: false, shutdown: { status: 'rejected' }, server: { closed: true } }) }),
    });
    processLike.emit('SIGTERM');
    const result = await signals.wait();
    assert.equal(result.ok, false);
    assert.deepEqual(processLike.exitCodes, [1]);
    assert.match(stderr, /completed with failures/);
    signals.dispose();
  });

  test('signals exit nonzero for malformed fulfilled backend close outcomes', async (t) => {
    for (const [name, response] of [
      ['null', null],
      ['empty-object', {}],
      ['success-false', { success: false }],
    ]) {
      await t.test(name, async () => {
        const processLike = new EventEmitter();
        processLike.stderr = { write() {} };
        processLike.exitCodes = [];
        processLike.exit = (code) => { processLike.exitCodes.push(code); };
        const signals = registerShutdownSignals({
          processLike,
          getBackend: async () => ({ close: async () => response }),
        });
        processLike.emit('SIGTERM');
        const result = await signals.wait();
        assert.equal(result, response);
        assert.deepEqual(processLike.exitCodes, [1]);
        signals.dispose();
      });
    }
  });
});
