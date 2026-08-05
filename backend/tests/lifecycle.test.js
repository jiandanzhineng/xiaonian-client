'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { afterEach, describe, test } = require('node:test');
const { startBackend } = require('../index');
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
});
