'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { InMemoryControlPanelClient } = require('../services/inMemoryControlPanelClient');
const { createTestRuntime, ycyDevice } = require('./helpers');

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

function createTimerHarness() {
  const timers = [];
  return {
    timers,
    setTimeoutFn(callback, delay) {
      const timer = { callback, delay, cleared: false, unref() {} };
      timers.push(timer);
      return timer;
    },
    clearTimeoutFn(timer) {
      if (timer) timer.cleared = true;
    },
    async runNext(delay) {
      const timer = timers.find((item) => !item.cleared && item.delay === delay);
      assert.ok(timer, `expected an active ${delay}ms timer`);
      timer.cleared = true;
      timer.callback();
      await tick();
      await tick();
    },
  };
}

function audioRuntime(options = {}) {
  const result = createTestRuntime({
    devices: [ycyDevice('audio-ycy')],
    ycyAudioSessionIdFactory: () => options.sessionId || 'audio-session-1',
    ...options,
  });
  result.runtime.settings.save({
    ycyEnabled: true,
    ycySpeedRawMax: 20,
    minDurationMs: 50,
    maxDurationMs: 5000,
    cooldownMs: options.cooldownMs ?? 0,
  });
  return result;
}

async function openAudioSession(runtime, input = {}) {
  const preview = await runtime.outputScheduler.createYcyAudioPreview(input);
  return runtime.outputScheduler.openYcyAudioSession({
    previewId: preview.preview.previewId,
    source: input.source,
  });
}

describe('scheduler-owned YCY live audio follow', () => {
  test('preview confirmation and an explicit compatible device are required without writing output', async () => {
    const { runtime, client } = audioRuntime();

    await assert.rejects(
      runtime.outputScheduler.openYcyAudioSession({}),
      (error) => error.code === 'YCY_AUDIO_PREVIEW_REQUIRED',
    );
    await assert.rejects(
      runtime.outputScheduler.createYcyAudioPreview({
        channels: ['A'],
      }),
      (error) => error.code === 'YCY_AUDIO_DEVICE_REQUIRED',
    );
    await assert.rejects(
      runtime.outputScheduler.createYcyAudioPreview({
        deviceId: 'audio-ycy',
      }),
      (error) => error.code === 'YCY_AUDIO_CHANNEL_REQUIRED',
    );
    assert.equal(client.commands.length, 0);
    assert.equal(runtime.outputScheduler.listYcyAudioSessions().length, 0);
  });

  test('fractional, coercible, and unsafe sample sequences fail before output', async () => {
    const { runtime, client } = audioRuntime();
    const opened = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A'],
    });
    for (const sequence of [1.5, '1', Number.MAX_SAFE_INTEGER + 1]) {
      await assert.rejects(
        async () => runtime.outputScheduler.updateYcyAudioSession({
          sessionId: opened.session.sessionId, sequence, speedRaw: 10,
        }),
        (error) => error.code === 'YCY_AUDIO_SEQUENCE_INVALID',
      );
    }
    assert.equal(client.commands.length, 0);
    await runtime.outputScheduler.stopYcyAudioSession({ sessionId: opened.session.sessionId });
  });

  test('a session reserves channels, clamps updates, tolerates dropped sequences and stops at explicit zero', async () => {
    let now = 1000;
    const { runtime, client } = audioRuntime({ cooldownMs: 1000, now: () => now });
    const opened = await openAudioSession(runtime, {
      deviceId: 'audio-ycy',
      channels: ['A', 'B'],
      writeHz: 10,
      maxDurationMs: 20_000,
    });

    assert.deepEqual(opened.session.channels, ['A', 'B']);
    assert.equal(opened.session.sessionId, 'audio-session-1');
    assert.equal(client.commands.length, 0, 'opening a session is output-free');
    await assert.rejects(
      runtime.outputScheduler.start({
        deviceId: 'audio-ycy', capability: 'ycy.speed', channel: 'A', speedRaw: 5, durationMs: 100,
      }),
      (error) => error.code === 'YCY_AUDIO_CHANNEL_RESERVED',
    );
    await assert.rejects(
      openAudioSession(runtime, {
        deviceId: 'audio-ycy', channels: ['B'],
      }),
      (error) => error.code === 'YCY_AUDIO_CHANNEL_BUSY',
    );

    const first = await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId,
      sequence: 1,
      speedRaw: 40,
    });
    assert.equal(first.speedRaw, 20);
    assert.equal(first.wasClamped, true);
    let device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, B: device.data.speeds.B }, { A: 20, B: 20 });

    now += 100;
    const afterDrop = await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId,
      sequence: 3,
      speedRaw: 8,
    });
    assert.equal(afterDrop.sequence, 3);
    await assert.rejects(
      runtime.outputScheduler.updateYcyAudioSession({
        sessionId: opened.session.sessionId,
        sequence: 3,
        speedRaw: 9,
      }),
      (error) => error.code === 'YCY_AUDIO_SAMPLE_REPLAYED',
    );

    const stopped = await runtime.outputScheduler.stopYcyAudioSession({
      sessionId: opened.session.sessionId,
      reason: 'test-explicit-stop',
    });
    assert.equal(stopped.ok, true);
    device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, B: device.data.speeds.B }, { A: 0, B: 0 });
    await assert.rejects(
      runtime.outputScheduler.updateYcyAudioSession({
        sessionId: opened.session.sessionId,
        sequence: 4,
        speedRaw: 10,
      }),
      (error) => error.code === 'YCY_AUDIO_SESSION_STALE',
    );
  });

  test('stream loss closes the session and returns every reserved virtual channel to zero', async () => {
    const timers = createTimerHarness();
    const { runtime, client } = audioRuntime({
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
    });
    const opened = await openAudioSession(runtime, {
      deviceId: 'audio-ycy',
      channels: ['A', 'B'],
      writeHz: 10,
      maxDurationMs: 20_000,
    });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId,
      sequence: 1,
      speedRaw: 12,
    });

    await timers.runNext(300);
    const device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, B: device.data.speeds.B }, { A: 0, B: 0 });
    assert.equal(runtime.outputScheduler.listYcyAudioSessions().length, 0);
    assert.equal(runtime.audit.list(100).some((entry) => entry.kind === 'ycy-audio-session-stop' && entry.reason === 'stream-timeout'), true);
  });

  test('maximum duration and a timed pause independently invalidate live sessions at zero', async () => {
    const timers = createTimerHarness();
    const { runtime, client } = audioRuntime({
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
      ycyAudioSessionIdFactory: (() => {
        const ids = ['maximum-session', 'pause-session'];
        return () => ids.shift();
      })(),
    });
    const maximum = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A'], maxDurationMs: 1000,
    });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: maximum.session.sessionId, sequence: 1, speedRaw: 12,
    });

    await timers.runNext(1000);
    let device = await client.getDevice('audio-ycy');
    assert.equal(device.data.speeds.A, 0);
    assert.equal(runtime.outputScheduler.getYcyAudioSession(maximum.session.sessionId), null);
    assert.equal(runtime.audit.list(100).some((entry) => entry.kind === 'ycy-audio-session-stop' && entry.reason === 'maximum-duration'), true);

    const paused = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A', 'B'],
    });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: paused.session.sessionId, sequence: 1, speedRaw: 10,
    });
    const pause = await runtime.outputScheduler.pauseYcy({
      durationMs: 1000, deviceId: 'audio-ycy', reason: 'test-audio-pause',
    });
    assert.equal(pause.pause.paused, true);
    device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, B: device.data.speeds.B }, { A: 0, B: 0 });
    await assert.rejects(
      runtime.outputScheduler.updateYcyAudioSession({
        sessionId: paused.session.sessionId, sequence: 2, speedRaw: 10,
      }),
      (error) => error.code === 'YCY_AUDIO_SESSION_STALE',
    );
  });

  test('a channel remains reserved until its asynchronous stop finishes', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    let releaseStop;
    let markStopStarted;
    let stopWasBlocked = false;
    const stopStarted = new Promise((resolve) => { markStopStarted = resolve; });
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'stop' && input.channel === 'A' && !stopWasBlocked) {
        stopWasBlocked = true;
        markStopStarted();
        await new Promise((resolve) => { releaseStop = resolve; });
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    const ids = ['race-session-1', 'race-session-2'];
    const { runtime } = audioRuntime({
      controlPanelClient: client,
      ycyAudioSessionIdFactory: () => ids.shift(),
    });
    const first = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A'],
    });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: first.session.sessionId, sequence: 1, speedRaw: 8,
    });

    const stopping = runtime.outputScheduler.stopYcyAudioSession({ sessionId: first.session.sessionId });
    await stopStarted;
    await assert.rejects(
      openAudioSession(runtime, {
        deviceId: 'audio-ycy', channels: ['A'],
      }),
      (error) => error.code === 'YCY_AUDIO_CHANNEL_BUSY',
    );
    releaseStop();
    await stopping;
    const second = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A'],
    });
    assert.equal(second.session.sessionId, 'race-session-2');
    await runtime.outputScheduler.stopYcyAudioSession({ sessionId: second.session.sessionId });
  });

  test('a partial two-channel update failure rolls the successful channel back to zero', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'set' && input.channel === 'B') {
        const error = new Error('injected B-channel write failure');
        error.code = 'INJECTED_B_WRITE_FAILURE';
        throw error;
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client });
    const opened = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A', 'B'],
    });

    await assert.rejects(
      runtime.outputScheduler.updateYcyAudioSession({
        sessionId: opened.session.sessionId, sequence: 1, speedRaw: 14,
      }),
      (error) => error.code === 'INJECTED_B_WRITE_FAILURE',
    );
    const device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, B: device.data.speeds.B }, { A: 0, B: 0 });
    assert.equal(runtime.outputScheduler.listYcyAudioSessions().length, 0);
  });

  test('an unconfirmed channel stop escalates to stop-all and leaves the virtual device at zero', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    const originalStopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'stop') {
        return { ok: false, error: { code: 'INJECTED_STOP_REJECTION' } };
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    client.stopAll = async (...args) => {
      stopAllCalls += 1;
      return originalStopAll(...args);
    };
    let now = 1000;
    const { runtime } = audioRuntime({ controlPanelClient: client, now: () => now });
    const opened = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A'],
    });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10,
    });
    now += 1000;
    runtime.outputScheduler.admitYcyAudioSample({
      sessionId: opened.session.sessionId, sequence: 2,
    });

    const stopped = await runtime.outputScheduler.stopYcyAudioSession({ sessionId: opened.session.sessionId });
    assert.equal(stopped.ok, true);
    assert.equal(stopped.preliminaryStop.escalated, true);
    const device = await client.getDevice('audio-ycy');
    assert.equal(device.data.speeds.A, 0);
    assert.equal(stopAllCalls, 1, 'one confirmed global fallback must replace repeated channel stops');
    assert.equal(runtime.outputScheduler.listYcyAudioSessions().length, 0);
    assert.equal(runtime.audit.list(100).some((entry) => (
      entry.kind === 'stop-all'
      && entry.reason === 'manual-audio-follow-stop-preliminary-stop-failed'
      && entry.ok === true
    )), true);
  });

  test('an empty YCY channel-stop response escalates once instead of reporting false zero', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    const originalStopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'stop') return null;
      return originalInvoke(deviceId, capability, action, input);
    };
    client.stopAll = async (...args) => {
      stopAllCalls += 1;
      return originalStopAll(...args);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client });
    const opened = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A'],
    });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10,
    });

    const stopped = await runtime.outputScheduler.stopYcyAudioSession({ sessionId: opened.session.sessionId });
    assert.equal(stopped.ok, true);
    assert.equal(stopped.preliminaryStop.escalated, true);
    assert.equal(stopAllCalls, 1);
    assert.equal((await client.getDevice('audio-ycy')).data.speeds.A, 0);
    assert.equal(runtime.outputScheduler.outputs.size, 0);
  });

  test('a later serialized channel-stop failure preserves one confirmed global fallback', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    const originalStopAll = client.stopAll.bind(client);
    let channelStopCalls = 0;
    let stopAllCalls = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'stop') {
        channelStopCalls += 1;
        if (channelStopCalls === 2) return { success: false };
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      return originalStopAll(options);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client });
    const opened = await openAudioSession(runtime, { deviceId: 'audio-ycy', channels: ['A'] });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10,
    });

    const stopped = await runtime.outputScheduler.stopYcyAudioSession({ sessionId: opened.session.sessionId });
    assert.equal(stopped.ok, true);
    assert.equal(stopped.incomplete, false);
    assert.equal(stopped.preliminaryStop.ok, true);
    assert.equal(stopped.fallbackStop.stopAllConfirmed, true);
    assert.equal(stopped.fallbackStop.incomplete, false);
    assert.equal(stopAllCalls, 1, 'the confirmed fallback must be returned instead of triggering a renderer retry');
    assert.equal((await client.getDevice('audio-ycy')).data.speeds.A, 0);
    assert.equal(runtime.outputScheduler.outputs.size, 0);
    const audit = runtime.audit.list(20).find((entry) => entry.kind === 'ycy-audio-session-stop');
    assert.equal(audit.preliminaryStopAllConfirmed, false);
    assert.equal(audit.fallbackStopAllConfirmed, true);
  });

  test('a confirmed preliminary global fallback bounds a real pending write without repeated stop-all', async () => {
    let now = 1000;
    let releaseWrite;
    let markWriteStarted;
    const writeStarted = new Promise((resolve) => { markWriteStarted = resolve; });
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    const originalStopAll = client.stopAll.bind(client);
    let stopAllCalls = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'set' && input.channel === 'A' && input.speedRaw === 15) {
        markWriteStarted();
        await new Promise((resolve) => { releaseWrite = resolve; });
      }
      if (capability === 'ycy.speed' && action === 'stop') return { success: false };
      return originalInvoke(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      return originalStopAll(options);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client, now: () => now, shutdownFlushMs: 100 });
    const opened = await openAudioSession(runtime, { deviceId: 'audio-ycy', channels: ['A'], writeHz: 20 });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10,
    });
    now += 50;
    const update = runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 2, speedRaw: 15,
    });
    await writeStarted;

    let closeSettled = false;
    const closing = runtime.outputScheduler.stopYcyAudioSession({ sessionId: opened.session.sessionId })
      .then((value) => { closeSettled = true; return { status: 'fulfilled', value }; },
        (error) => { closeSettled = true; return { status: 'rejected', error }; });
    let closeOutcome;
    let updateOutcome;
    try {
      await new Promise((resolve) => setTimeout(resolve, 160));
      assert.equal(closeSettled, true, 'confirmed global fallback must not queue another stop behind the hanging write');
      closeOutcome = await closing;
      assert.equal(closeOutcome.status, 'fulfilled');
      assert.equal(closeOutcome.value.ok, false);
      assert.equal(closeOutcome.value.incomplete, true);
      assert.equal(closeOutcome.value.preliminaryStop.stopAllConfirmed, true);
      assert.equal(stopAllCalls, 1);
      assert.equal(runtime.outputScheduler.acceptingOutput, false);
    } finally {
      releaseWrite?.();
      [updateOutcome, closeOutcome] = await Promise.all([
        update.then((value) => ({ status: 'fulfilled', value }), (error) => ({ status: 'rejected', error })),
        closing,
      ]);
    }
    assert.equal(updateOutcome.status, 'rejected');
    assert.equal(updateOutcome.error.code, 'OUTPUT_COMPENSATION_FAILED');
    assert.equal(stopAllCalls, 2, 'late write compensation owns the only final retry');
    assert.equal((await client.getDevice('audio-ycy')).data.speeds.A, 0);
    assert.equal(runtime.outputScheduler.ycyAudioChannelOwners.size, 0);
  });

  test('a session close superseded by shutdown cannot issue a later global stop', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    const originalStopAll = client.stopAll.bind(client);
    let markOldStopStarted;
    let resolveOldStop;
    const oldStopStarted = new Promise((resolve) => { markOldStopStarted = resolve; });
    const releaseOldStop = new Promise((resolve) => { resolveOldStop = resolve; });
    let channelStopCalls = 0;
    let stopAllCalls = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'stop') {
        channelStopCalls += 1;
        if (channelStopCalls === 1) {
          markOldStopStarted();
          await releaseOldStop;
          return { success: false };
        }
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      stopAllCalls += 1;
      return originalStopAll(options);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client });
    const opened = await openAudioSession(runtime, { deviceId: 'audio-ycy', channels: ['A'] });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10,
    });

    const closing = runtime.outputScheduler.stopYcyAudioSession({ sessionId: opened.session.sessionId });
    await oldStopStarted;
    const shutdown = await runtime.shutdown('newer-backend-shutdown');
    assert.equal(shutdown.ok, true);
    assert.equal(stopAllCalls, 1);

    resolveOldStop();
    const closed = await closing;
    assert.equal(closed.ok, false);
    assert.equal(closed.incomplete, true);
    assert.equal(closed.superseded, true);
    assert.equal(stopAllCalls, 1, 'the superseded close must leave the newer shutdown as sole stop-all owner');
    const audit = runtime.audit.list(30).find((entry) => entry.kind === 'ycy-audio-session-stop');
    assert.equal(audit.superseded, true);
  });

  test('an emergency stop fences an in-flight update and the stale session cannot restart output', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    let releaseWrite;
    let writeStarted;
    const started = new Promise((resolve) => { writeStarted = resolve; });
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'set') {
        writeStarted();
        await new Promise((resolve) => { releaseWrite = resolve; });
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client });
    const opened = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A'],
    });
    const update = runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10,
    });
    await started;
    const emergency = runtime.emergencyStop('test-live-audio-emergency');
    releaseWrite();

    await assert.rejects(update, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    await emergency;
    const device = await client.getDevice('audio-ycy');
    assert.equal(device.data.speeds.A, 0);
    await assert.rejects(
      runtime.outputScheduler.updateYcyAudioSession({
        sessionId: opened.session.sessionId, sequence: 2, speedRaw: 10,
      }),
      (error) => error.code === 'YCY_AUDIO_SESSION_STALE',
    );
  });

  test('a preview grant is short-lived, one-time, and binds the session device, channels, and rate', async () => {
    let now = 1000;
    const ids = ['preview-grant-1', 'preview-grant-expiring', 'preview-grant-cancellable'];
    const { runtime, client } = audioRuntime({ now: () => now, ycyAudioPreviewIdFactory: () => ids.shift() });
    const granted = await runtime.outputScheduler.createYcyAudioPreview({
      deviceId: 'audio-ycy', channels: ['A', 'C'], writeHz: 20, maxDurationMs: 12_000,
    });
    assert.deepEqual(granted.preview.channels, ['A', 'C']);
    assert.equal(client.commands.length, 0);

    await assert.rejects(
      runtime.outputScheduler.openYcyAudioSession({ previewId: 'unknown-preview' }),
      (error) => error.code === 'YCY_AUDIO_PREVIEW_INVALID',
    );
    const opened = await runtime.outputScheduler.openYcyAudioSession({ previewId: granted.preview.previewId });
    assert.deepEqual(opened.session.channels, ['A', 'C']);
    assert.equal(opened.session.writeHz, 20);
    assert.equal(opened.session.maxDurationMs, 12_000);
    await assert.rejects(
      runtime.outputScheduler.openYcyAudioSession({ previewId: granted.preview.previewId }),
      (error) => error.code === 'YCY_AUDIO_PREVIEW_INVALID',
    );
    await runtime.outputScheduler.stopYcyAudioSession({ sessionId: opened.session.sessionId });

    const expiring = await runtime.outputScheduler.createYcyAudioPreview({ deviceId: 'audio-ycy', channels: ['B'] });
    now += 30_000;
    await assert.rejects(
      runtime.outputScheduler.openYcyAudioSession({ previewId: expiring.preview.previewId }),
      (error) => error.code === 'YCY_AUDIO_PREVIEW_INVALID',
    );

    const cancellable = await runtime.outputScheduler.createYcyAudioPreview({ deviceId: 'audio-ycy', channels: ['C'] });
    const cancelled = await runtime.outputScheduler.cancelYcyAudioPreview({ previewId: cancellable.preview.previewId, reason: 'user-cancelled' });
    assert.equal(cancelled.cancelled, true);
    await assert.rejects(
      runtime.outputScheduler.openYcyAudioSession({ previewId: cancellable.preview.previewId }),
      (error) => error.code === 'YCY_AUDIO_PREVIEW_INVALID',
    );
  });

  test('backend rate and in-flight limits reject sample floods while stop invalidates immediately', async () => {
    let now = 1000;
    let releaseWrite;
    let markWriteStarted;
    let blockWrite = false;
    const writeStarted = new Promise((resolve) => { markWriteStarted = resolve; });
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (blockWrite && capability === 'ycy.speed' && action === 'set') {
        markWriteStarted();
        await new Promise((resolve) => { releaseWrite = resolve; });
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client, now: () => now });
    const opened = await openAudioSession(runtime, { deviceId: 'audio-ycy', channels: ['A', 'C'], writeHz: 10 });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 1, speedRaw: 6,
    });
    let device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, C: device.data.speeds.C }, { A: 6, C: 6 });
    now += 100;
    blockWrite = true;
    const pending = runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 2, speedRaw: 10,
    });
    await writeStarted;
    const flood = await Promise.allSettled(Array.from({ length: 8 }, (_, index) => (
      runtime.outputScheduler.updateYcyAudioSession({
        sessionId: opened.session.sessionId, sequence: index + 3, speedRaw: 10,
      })
    )));
    assert.equal(flood.every((entry) => entry.status === 'rejected' && entry.reason.code === 'YCY_AUDIO_SAMPLE_BUSY'), true);

    const stopping = runtime.outputScheduler.stopYcyAudioSession({ sessionId: opened.session.sessionId });
    assert.equal(runtime.outputScheduler.getYcyAudioSession(opened.session.sessionId), null);
    await tick();
    device = await client.getDevice('audio-ycy');
    assert.deepEqual(
      { A: device.data.speeds.A, C: device.data.speeds.C },
      { A: 0, C: 0 },
      'stop must zero every reserved channel before the pending write settles',
    );
    await assert.rejects(
      runtime.outputScheduler.updateYcyAudioSession({ sessionId: opened.session.sessionId, sequence: 20, speedRaw: 10 }),
      (error) => error.code === 'YCY_AUDIO_SESSION_STALE',
    );
    releaseWrite();
    await assert.rejects(pending, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    await stopping;
    device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, C: device.data.speeds.C }, { A: 0, C: 0 });

    client.invokeCapability = originalInvoke;
    const rateSession = await openAudioSession(runtime, { deviceId: 'audio-ycy', channels: ['A'], writeHz: 10 });
    await runtime.outputScheduler.updateYcyAudioSession({ sessionId: rateSession.session.sessionId, sequence: 1, speedRaw: 6 });
    now += 50;
    await assert.rejects(
      runtime.outputScheduler.updateYcyAudioSession({ sessionId: rateSession.session.sessionId, sequence: 2, speedRaw: 7 }),
      (error) => error.code === 'YCY_AUDIO_RATE_LIMITED' && error.details.retryAfterMs === 50,
    );
    now += 50;
    await runtime.outputScheduler.updateYcyAudioSession({ sessionId: rateSession.session.sessionId, sequence: 2, speedRaw: 7 });
    await runtime.outputScheduler.stopYcyAudioSession({ sessionId: rateSession.session.sessionId });
    device = await client.getDevice('audio-ycy');
    assert.equal(device.data.speeds.A, 0);
  });

  test('a timed pause compensates a late in-flight write and cannot be reactivated', async () => {
    let now = 1000;
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    let releaseWrite;
    let markWriteStarted;
    let blockWrite = false;
    const writeStarted = new Promise((resolve) => { markWriteStarted = resolve; });
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (blockWrite && capability === 'ycy.speed' && action === 'set' && input.channel === 'A') {
        markWriteStarted();
        await new Promise((resolve) => { releaseWrite = resolve; });
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client, now: () => now });
    const opened = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A', 'C'], writeHz: 20,
    });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10,
    });
    let device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, C: device.data.speeds.C }, { A: 10, C: 10 });
    now += 50;
    blockWrite = true;
    const update = runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 2, speedRaw: 15,
    });
    await writeStarted;
    let pauseSettled = false;
    const pausing = runtime.outputScheduler.pauseYcy({ durationMs: 1000, deviceId: 'audio-ycy' });
    pausing.finally(() => { pauseSettled = true; });
    await tick();
    assert.equal(pauseSettled, false, 'pause must wait until the late write is compensated');
    device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, C: device.data.speeds.C }, { A: 0, C: 0 }, 'pause must issue a preliminary stop before awaiting the late write');
    assert.deepEqual(
      [...runtime.outputScheduler.ycyAudioChannelOwners.entries()].sort(),
      [
        ['audio-ycy:ycy.speed:A', opened.session.sessionId],
        ['audio-ycy:ycy.speed:C', opened.session.sessionId],
      ],
      'the stale multi-channel write must retain every reservation until compensation finishes',
    );
    releaseWrite();
    await assert.rejects(update, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    await pausing;
    await tick();
    device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, C: device.data.speeds.C }, { A: 0, C: 0 });
    assert.equal(runtime.outputScheduler.listYcyAudioSessions().length, 0);
    assert.equal(runtime.outputScheduler.ycyAudioChannelOwners.size, 0);
  });

  test('a timed pause reports incomplete escalation when a write remains pending after global stop-all', async () => {
    let now = 1000;
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    const originalStopAll = client.stopAll.bind(client);
    let releaseWrite;
    let markWriteStarted;
    let rejectYcyStop = false;
    const writeStarted = new Promise((resolve) => { markWriteStarted = resolve; });
    let markStopAllCalled;
    const stopAllCalled = new Promise((resolve) => { markStopAllCalled = resolve; });
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (rejectYcyStop && capability === 'ycy.stopAll') {
        rejectYcyStop = false;
        return { ok: false, error: { code: 'TEST_YCY_STOP_REJECTED' } };
      }
      if (capability === 'ycy.speed' && action === 'set' && input.channel === 'A' && input.speedRaw === 15) {
        markWriteStarted();
        await new Promise((resolve) => { releaseWrite = resolve; });
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      const result = await originalStopAll(options);
      markStopAllCalled();
      return result;
    };
    const { runtime } = audioRuntime({ controlPanelClient: client, now: () => now, shutdownFlushMs: 40 });
    const opened = await openAudioSession(runtime, {
      deviceId: 'audio-ycy', channels: ['A', 'C'], writeHz: 20,
    });
    await runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10,
    });
    let device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, C: device.data.speeds.C }, { A: 10, C: 10 });

    now += 50;
    const update = runtime.outputScheduler.updateYcyAudioSession({
      sessionId: opened.session.sessionId, sequence: 2, speedRaw: 15,
    });
    await writeStarted;
    rejectYcyStop = true;
    const pausing = runtime.outputScheduler.pauseYcy({
      durationMs: 1000, deviceId: 'audio-ycy', reason: 'test-incomplete-pause-escalation',
    });
    await stopAllCalled;
    await assert.rejects(pausing, (error) => (
      error.code === 'YCY_PAUSE_STOP_ESCALATION_FAILED'
      && error.details.stopAllCode === 'DEVICE_STOP_ALL_INCOMPLETE'
    ));

    const audit = runtime.audit.list(30);
    const stopAudit = audit.find((entry) => entry.kind === 'stop-all' && entry.reason === 'ycy-timed-pause-stop-failed');
    const pauseAudit = audit.find((entry) => entry.kind === 'ycy-timed-pause' && entry.reason === 'test-incomplete-pause-escalation');
    assert.equal(stopAudit.ok, false);
    assert.equal(stopAudit.pendingWritesTimedOut, true);
    assert.equal(pauseAudit.ok, false);
    assert.equal(pauseAudit.escalationOk, false);
    assert.equal(pauseAudit.escalationCode, 'DEVICE_STOP_ALL_INCOMPLETE');
    assert.equal(runtime.outputScheduler.acceptingOutput, false, 'incomplete escalation must keep output locked');
    device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, C: device.data.speeds.C }, { A: 0, C: 0 });

    releaseWrite();
    await assert.rejects(update, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    await tick();
    device = await client.getDevice('audio-ycy');
    assert.deepEqual({ A: device.data.speeds.A, C: device.data.speeds.C }, { A: 0, C: 0 });
    assert.equal(runtime.outputScheduler.ycyAudioChannelOwners.size, 0);

    client.invokeCapability = originalInvoke;
    client.stopAll = originalStopAll;
    await runtime.shutdown('test-complete');
  });

  test('ordinary YCY output and live-session open acquire one atomic channel owner', async () => {
    const { runtime, client } = audioRuntime();
    const preview = await runtime.outputScheduler.createYcyAudioPreview({ deviceId: 'audio-ycy', channels: ['A'] });
    const originalLease = runtime.outputScheduler.watchdog.ensureLease.bind(runtime.outputScheduler.watchdog);
    let releaseLease;
    let markLeaseStarted;
    const leaseStarted = new Promise((resolve) => { markLeaseStarted = resolve; });
    runtime.outputScheduler.watchdog.ensureLease = async () => {
      markLeaseStarted();
      await new Promise((resolve) => { releaseLease = resolve; });
      return originalLease();
    };
    const ordinary = runtime.outputScheduler.start({
      deviceId: 'audio-ycy', capability: 'ycy.speed', channel: 'A', speedRaw: 8, durationMs: 500,
    });
    await leaseStarted;
    const opening = runtime.outputScheduler.openYcyAudioSession({ previewId: preview.preview.previewId });
    await tick();
    assert.equal(runtime.outputScheduler.listYcyAudioSessions().length, 0);
    releaseLease();
    await ordinary;
    await assert.rejects(opening, (error) => error.code === 'YCY_AUDIO_CHANNEL_BUSY');
    assert.equal(runtime.outputScheduler.ycyAudioChannelOwners.size, 0);
    const current = runtime.outputScheduler.outputs.get('audio-ycy:ycy.speed:A');
    assert.equal(current.active, true);
    assert.equal(current.liveSessionId, undefined);
    await runtime.outputScheduler.stop({ deviceId: 'audio-ycy', capability: 'ycy.speed', channel: 'A' });
    const device = await client.getDevice('audio-ycy');
    assert.equal(device.data.speeds.A, 0);
  });

  test('a pending timed pause prevents an ordinary YCY start from writing after watchdog delay', async () => {
    const { runtime, client } = audioRuntime();
    const originalLease = runtime.outputScheduler.watchdog.ensureLease.bind(runtime.outputScheduler.watchdog);
    let releaseLease;
    let markLeaseStarted;
    const leaseStarted = new Promise((resolve) => { markLeaseStarted = resolve; });
    runtime.outputScheduler.watchdog.ensureLease = async () => {
      markLeaseStarted();
      await new Promise((resolve) => { releaseLease = resolve; });
      return originalLease();
    };
    const start = runtime.outputScheduler.start({
      deviceId: 'audio-ycy', capability: 'ycy.speed', channel: 'A', speedRaw: 8, durationMs: 500,
    });
    await leaseStarted;
    const pausing = runtime.outputScheduler.pauseYcy({ durationMs: 1000, deviceId: 'audio-ycy' });
    releaseLease();

    await assert.rejects(start, (error) => error.code === 'YCY_TEMPORARY_PAUSE_ACTIVE');
    await pausing;
    const device = await client.getDevice('audio-ycy');
    assert.equal(device.data.speeds.A, 0);
    assert.equal(client.commands.some((entry) => entry.kind === 'capability' && entry.capability === 'ycy.speed' && entry.action === 'set'), false);
  });

  test('shutdown invalidates previews, sessions, owners, and timers without physical output', async () => {
    const timers = createTimerHarness();
    const ids = ['preview-open', 'preview-pending'];
    const { runtime } = audioRuntime({
      setTimeoutFn: timers.setTimeoutFn,
      clearTimeoutFn: timers.clearTimeoutFn,
      ycyAudioPreviewIdFactory: () => ids.shift(),
    });
    const openedPreview = await runtime.outputScheduler.createYcyAudioPreview({ deviceId: 'audio-ycy', channels: ['A', 'C'] });
    await runtime.outputScheduler.openYcyAudioSession({ previewId: openedPreview.preview.previewId });
    await runtime.outputScheduler.createYcyAudioPreview({ deviceId: 'audio-ycy', channels: ['B'] });

    await runtime.outputScheduler.shutdown('test-audio-shutdown');
    assert.equal(runtime.outputScheduler.ycyAudioPreviews.size, 0);
    assert.equal(runtime.outputScheduler.ycyAudioSessions.size, 0);
    assert.equal(runtime.outputScheduler.ycyAudioChannelOwners.size, 0);
    assert.equal(timers.timers.every((timer) => timer.cleared), true);
  });

  test('shutdown waits past its warning deadline and performs final stop after a late sample write', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    const originalStopAll = client.stopAll.bind(client);
    const events = [];
    let releaseWrite;
    let markWriteStarted;
    const writeStarted = new Promise((resolve) => { markWriteStarted = resolve; });
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'set') {
        events.push('set-start');
        markWriteStarted();
        await new Promise((resolve) => { releaseWrite = resolve; });
        events.push('set-finish');
      } else if (capability === 'ycy.speed' && action === 'stop') events.push('channel-stop');
      return originalInvoke(deviceId, capability, action, input);
    };
    client.stopAll = async (options) => {
      events.push(`stop-all:${options.reason}`);
      return originalStopAll(options);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client, shutdownFlushMs: 100 });
    const opened = await openAudioSession(runtime, { deviceId: 'audio-ycy', channels: ['A'] });
    const update = runtime.outputScheduler.updateYcyAudioSession({ sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10 });
    await writeStarted;
    let shutdownSettled = false;
    const shutdown = runtime.shutdown('late-audio-shutdown').finally(() => { shutdownSettled = true; });
    await new Promise((resolve) => setTimeout(resolve, 130));
    assert.equal(shutdownSettled, false, 'shutdown must not return while a nonzero write can still arrive');
    assert.equal(events.some((entry) => entry.includes('pending-write-timeout')), true);

    releaseWrite();
    await assert.rejects(update, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    const result = await shutdown;
    assert.equal(result.ok, true);
    assert.ok(events.lastIndexOf('channel-stop') < events.lastIndexOf('stop-all:late-audio-shutdown'));
    const device = await client.getDevice('audio-ycy');
    assert.equal(device.data.speeds.A, 0);
  });

  test('a hung shutdown attempt returns blocked and a later retry confirms final zero', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('audio-ycy')] });
    const originalInvoke = client.invokeCapability.bind(client);
    let releaseWrite;
    let markWriteStarted;
    const writeStarted = new Promise((resolve) => { markWriteStarted = resolve; });
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.speed' && action === 'set') {
        markWriteStarted();
        await new Promise((resolve) => { releaseWrite = resolve; });
      }
      return originalInvoke(deviceId, capability, action, input);
    };
    const { runtime } = audioRuntime({ controlPanelClient: client, shutdownFlushMs: 100 });
    const opened = await openAudioSession(runtime, { deviceId: 'audio-ycy', channels: ['A'] });
    const update = runtime.outputScheduler.updateYcyAudioSession({ sessionId: opened.session.sessionId, sequence: 1, speedRaw: 10 });
    await writeStarted;

    const first = await runtime.shutdown('hung-audio-shutdown');
    assert.equal(first.ok, false);
    assert.equal(first.attempt, 1);
    assert.equal(first.pendingWrites.timedOut, true);

    releaseWrite();
    await assert.rejects(update, (error) => error.code === 'OUTPUT_SHUTTING_DOWN');
    const retried = await runtime.shutdown('hung-audio-shutdown-retry');
    assert.equal(retried.ok, true);
    assert.equal(retried.attempt, 2);
    assert.equal((await client.getDevice('audio-ycy')).data.speeds.A, 0);
  });
});
