'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const http = require('node:http');
const { afterEach, describe, test } = require('node:test');
const { registerShutdownSignals, startBackend } = require('../index');
const { WatchdogClient } = require('../services/watchdogClient');
const { createTestRuntime } = require('./helpers');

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
        stopAll: async () => ({ ok: true }),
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

  test('a heartbeat completing after shutdown cannot reactivate the watchdog', async () => {
    const heartbeat = deferred();
    let intervalCount = 0;
    const watchdog = new WatchdogClient({
      controlPanelClient: {
        heartbeatWatchdog: () => heartbeat.promise,
        stopAll: async () => ({ ok: true }),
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
        stopAll: async () => ({ ok: true }),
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
        stopAll: async () => ({ ok: true }),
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
    client.stopAll = async () => ({ ok: true });
    await runtime.shutdown('test-complete');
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

  test('backend close reports stop-all failure while still closing the HTTP server', async () => {
    const { runtime, client } = createTestRuntime();
    client.stopAll = async () => { throw Object.assign(new Error('main client offline'), { code: 'CONTROL_PANEL_UNREACHABLE' }); };
    const backend = await startBackend({ runtime, port: 0 });
    const result = await backend.close('failed-stop-all', 500);
    assert.equal(result.ok, false);
    assert.equal(result.shutdown.status, 'rejected');
    assert.equal(result.shutdown.error.code, 'CONTROL_PANEL_UNREACHABLE');
    assert.equal(result.server.closed, true);
    assert.equal(runtime.audit.list(10).find((entry) => entry.kind === 'shutdown-stop-all').code, 'CONTROL_PANEL_UNREACHABLE');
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
});
