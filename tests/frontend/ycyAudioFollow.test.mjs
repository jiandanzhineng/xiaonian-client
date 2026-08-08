import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createXiaoNianRuntime } from '../../frontend/src/runtime.mjs';

function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

function audioHarness({ getUserMedia, resume } = {}) {
  const streams = [];
  const intervals = [];
  const contexts = [];
  class AudioContextMock {
    constructor() {
      this.closed = 0;
      this.source = { connected: null, disconnected: 0, connect: (target) => { this.source.connected = target; }, disconnect: () => { this.source.disconnected += 1; } };
      this.analyser = {
        fftSize: 512,
        smoothingTimeConstant: 0,
        getFloatTimeDomainData(buffer) { buffer.fill(0.25); },
      };
      contexts.push(this);
    }
    async resume() { await resume?.(); }
    createAnalyser() { return this.analyser; }
    createMediaStreamSource() { return this.source; }
    async close() { this.closed += 1; }
  }
  const defaultGetUserMedia = async () => {
    const track = { stopped: 0, stop() { this.stopped += 1; } };
    const stream = { track, getTracks: () => [track] };
    streams.push(stream);
    return stream;
  };
  return {
    AudioContextImpl: AudioContextMock,
    navigatorRef: { mediaDevices: { getUserMedia: getUserMedia || defaultGetUserMedia } },
    streams,
    intervals,
    contexts,
    setIntervalFn(callback, delay) {
      const timer = { callback, delay, cleared: false };
      intervals.push(timer);
      return timer;
    },
    clearIntervalFn(timer) { if (timer) timer.cleared = true; },
  };
}

function runtimeHarness({ audio = audioHarness(), apiOverrides = {}, now = Date.now, windowRef = {} } = {}) {
  const calls = { previews: [], previewCancels: [], opens: [], samples: [], stops: [], stopAll: 0 };
  const device = { id: 'audio-ycy', name: '虚拟役次元', online: true, capabilities: ['ycy.speed', 'ycy.stopAll'] };
  const settings = {
    enabled: true,
    safetyConsentAccepted: true,
    ycyEnabled: true,
    ycySpeedRawMax: 20,
    minDurationMs: 50,
    maxDurationMs: 5000,
  };
  const api = {
    async createYcyAudioPreview(input) {
      calls.previews.push(input);
      return { ok: true, preview: { previewId: 'preview-1', ...input } };
    },
    async cancelYcyAudioPreview(previewId, reason) { calls.previewCancels.push({ previewId, reason }); return { ok: true }; },
    async openYcyAudioFollow(previewId) {
      calls.opens.push(previewId);
      const input = calls.previews.at(-1);
      return { ok: true, session: { sessionId: 'session-1', deviceId: device.id, channels: input.channels, writeHz: input.writeHz, maxDurationMs: input.maxDurationMs } };
    },
    async updateYcyAudioFollow(sessionId, input, options) {
      calls.samples.push({ sessionId, input, options });
      return { ok: true, runtimeDispatch: { speedRaw: 10 } };
    },
    async stopYcyAudioFollow(sessionId, reason) { calls.stops.push({ sessionId, reason }); return { ok: true }; },
    async stopAll() { calls.stopAll += 1; return { ok: true }; },
    async health() { return { ok: true, gatewayReachable: true, watchdog: { state: 'idle', valid: false } }; },
    async settings() { return { ok: true, settings }; },
    async devices() { return { ok: true, devices: [device] }; },
    async watchdog() { return { ok: true, watchdog: { state: 'idle', valid: false } }; },
    async autopilot() { return { ok: true, running: false }; },
    async gameState() { return { running: false, phase: 'idle' }; },
    async gameContext() { return { ok: true, running: false }; },
    async provisionStatus() { return { ok: true, available: false, owner: 'control-panel' }; },
    ...apiOverrides,
  };
  const runtime = createXiaoNianRuntime({
    api,
    navigatorRef: audio.navigatorRef,
    AudioContextImpl: audio.AudioContextImpl,
    windowRef,
    storage: null,
    setIntervalFn: audio.setIntervalFn,
    clearIntervalFn: audio.clearIntervalFn,
    now,
  });
  Object.assign(runtime.state, {
    backendOnline: true,
    devicesFresh: true,
    status: { gatewayReachable: true, watchdog: { state: 'idle', valid: false }, ycyPause: { paused: false } },
    settings,
    devices: [device],
    selectedDeviceId: device.id,
  });
  return { api, audio, calls, device, runtime };
}

describe('desktop YCY microphone preview and follow lifecycle', () => {
  test('preview is output-free, second confirmation opens a session, and normal stop releases all local resources', async () => {
    const harness = runtimeHarness();

    assert.equal(await harness.runtime.startYcyAudioPreview({ device: harness.device, channels: ['A', 'B'], writeHz: 10 }), true);
    assert.equal(harness.runtime.state.ycyAudioPreviewing, true);
    assert.equal(harness.runtime.state.ycyAudioFollowing, false);
    assert.equal(harness.calls.previews.length, 1);
    assert.equal(harness.calls.opens.length, 0);
    assert.equal(harness.calls.samples.length, 0);
    assert.equal(harness.runtime.state.ycyAudioLevel, 0.25);

    assert.equal(await harness.runtime.startYcyAudioFollow({
      sensitivity: 3,
    }), true);
    assert.equal(harness.calls.opens.length, 1);
    assert.equal(harness.calls.opens[0], 'preview-1');
    assert.equal(harness.runtime.state.ycyAudioFollowing, true);
    assert.equal(harness.runtime.state.outputBusy, true);

    harness.audio.intervals[0].callback();
    await flush();
    assert.equal(harness.calls.samples.length, 1);
    assert.equal(harness.calls.samples[0].input.sequence, 1);
    assert.equal(harness.calls.samples[0].input.sensitivity, 3);

    assert.equal(await harness.runtime.stopYcyAudioFollow(), true);
    assert.deepEqual(harness.calls.stops, [{ sessionId: 'session-1', reason: 'manual-audio-follow-stop' }]);
    assert.equal(harness.audio.streams[0].track.stopped, 1);
    assert.equal(harness.audio.intervals[0].cleared, true);
    assert.equal(harness.runtime.state.ycyAudioFollowing, false);
    assert.equal(harness.runtime.state.outputBusy, false);
    harness.runtime.dispose();
  });

  test('confirmed incomplete session close does not send a redundant global stop', async (t) => {
    for (const [name, stopEvidence] of [
      ['preliminary fallback', { preliminaryStop: { stopAllConfirmed: true } }],
      ['later fallback', { preliminaryStop: { ok: true }, fallbackStop: { stopAllConfirmed: true } }],
    ]) {
      await t.test(name, async () => {
        const harness = runtimeHarness({
          apiOverrides: {
            async stopYcyAudioFollow(sessionId, reason) {
              harness.calls.stops.push({ sessionId, reason });
              return { ok: false, incomplete: true, ...stopEvidence };
            },
          },
        });
        await harness.runtime.startYcyAudioPreview({ device: harness.device, channels: ['A'], writeHz: 10 });
        await harness.runtime.startYcyAudioFollow({ sensitivity: 2 });

        assert.equal(await harness.runtime.stopYcyAudioFollow(), false);
        assert.equal(harness.calls.stopAll, 0);
        assert.match(harness.runtime.state.ycyAudioStatus, /全局停止已确认/);
        assert.equal(harness.runtime.state.ycyAudioFollowing, false);
        harness.runtime.dispose();
      });
    }
  });

  test('permission denial and delayed permission after cancellation cannot create a preview or session', async () => {
    const denied = runtimeHarness({ audio: audioHarness({ getUserMedia: async () => { throw new Error('Permission denied'); } }) });
    assert.equal(await denied.runtime.startYcyAudioPreview(), false);
    assert.equal(denied.runtime.state.ycyAudioPreviewing, false);
    assert.match(denied.runtime.state.ycyAudioError, /Permission denied/);
    assert.equal(denied.calls.opens.length, 0);
    denied.runtime.dispose();

    let resolvePermission;
    const pendingPermission = new Promise((resolve) => { resolvePermission = resolve; });
    const delayedAudio = audioHarness({ getUserMedia: async () => pendingPermission });
    const delayed = runtimeHarness({ audio: delayedAudio });
    const starting = delayed.runtime.startYcyAudioPreview();
    assert.equal(delayed.runtime.state.ycyAudioStarting, true);
    assert.equal(await delayed.runtime.stopYcyAudioFollow(), true);
    const track = { stopped: 0, stop() { this.stopped += 1; } };
    resolvePermission({ track, getTracks: () => [track] });
    assert.equal(await starting, false);
    assert.equal(track.stopped, 1);
    assert.equal(delayed.runtime.state.ycyAudioPreviewing, false);
    assert.equal(delayed.calls.opens.length, 0);
    delayed.runtime.dispose();
  });

  test('stopping an output-free preview revokes its unused backend grant', async () => {
    const harness = runtimeHarness();
    assert.equal(await harness.runtime.startYcyAudioPreview(), true);
    assert.equal(await harness.runtime.stopYcyAudioFollow({ reason: 'preview-user-stop' }), true);
    assert.deepEqual(harness.calls.previewCancels, [{ previewId: 'preview-1', reason: 'preview-user-stop' }]);
    assert.equal(harness.calls.opens.length, 0);
    assert.equal(harness.audio.streams[0].track.stopped, 1);
    harness.runtime.dispose();
  });

  test('cancellation while AudioContext resume is pending cannot revive the microphone preview', async () => {
    let releaseResume;
    const resumePending = new Promise((resolve) => { releaseResume = resolve; });
    const audio = audioHarness({ resume: async () => resumePending });
    const harness = runtimeHarness({ audio });

    const starting = harness.runtime.startYcyAudioPreview();
    await flush();
    assert.equal(harness.runtime.state.ycyAudioStarting, true);
    assert.equal(await harness.runtime.stopYcyAudioFollow(), true);
    releaseResume();

    assert.equal(await starting, false);
    assert.equal(harness.runtime.state.ycyAudioPreviewing, false);
    assert.equal(harness.audio.streams[0].track.stopped, 1);
    assert.equal(harness.audio.contexts[0].closed, 1);
    assert.equal(harness.audio.intervals.length, 0);
    assert.equal(harness.calls.previews.length, 0);
    harness.runtime.dispose();
  });

  test('cancellation while the one-time preview grant is pending releases local media', async () => {
    let releasePreview;
    const previewPending = new Promise((resolve) => { releasePreview = resolve; });
    const harness = runtimeHarness({
      apiOverrides: {
        async createYcyAudioPreview() { return previewPending; },
      },
    });

    const starting = harness.runtime.startYcyAudioPreview();
    await flush();
    assert.equal(harness.runtime.state.ycyAudioStarting, true);
    assert.equal(await harness.runtime.stopYcyAudioFollow(), true);
    releasePreview({ ok: true, preview: { previewId: 'late-preview', writeHz: 10 } });

    assert.equal(await starting, false);
    assert.equal(harness.runtime.state.ycyAudioPreviewing, false);
    assert.equal(harness.audio.streams[0].track.stopped, 1);
    assert.equal(harness.audio.contexts[0].closed, 1);
    assert.equal(harness.audio.intervals.length, 0);
    assert.deepEqual(harness.calls.previewCancels, [{ previewId: 'late-preview', reason: 'stale-preview-stop' }]);
    harness.runtime.dispose();
  });

  test('an unsupported analyser releases permission resources without opening a session', async () => {
    const audio = audioHarness();
    let context;
    audio.AudioContextImpl = class UnsupportedAudioContext {
      constructor() { this.closed = 0; context = this; }
      async resume() {}
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      async close() { this.closed += 1; }
    };
    const harness = runtimeHarness({ audio });

    assert.equal(await harness.runtime.startYcyAudioPreview(), false);
    assert.match(harness.runtime.state.ycyAudioError, /不支持麦克风电平分析/);
    assert.equal(harness.audio.streams[0].track.stopped, 1);
    assert.equal(context.closed, 1);
    assert.equal(harness.calls.opens.length, 0);
    harness.runtime.dispose();
  });

  test('sample requests never overlap and an emergency stop invalidates a late response before global stop', async () => {
    let releaseSample;
    const samplePending = new Promise((resolve) => { releaseSample = resolve; });
    const harness = runtimeHarness({
      apiOverrides: {
        async updateYcyAudioFollow(sessionId, input, options) {
          harness.calls.samples.push({ sessionId, input, options });
          return samplePending;
        },
      },
    });
    assert.equal(await harness.runtime.startYcyAudioPreview(), true);
    assert.equal(await harness.runtime.startYcyAudioFollow({ device: harness.device, channels: ['A'], writeHz: 20 }), true);

    harness.audio.intervals[0].callback();
    harness.audio.intervals[0].callback();
    await flush();
    assert.equal(harness.calls.samples.length, 1, 'a second sample waits for the in-flight request');
    const emergency = harness.runtime.emergencyStop();
    assert.equal(harness.audio.streams[0].track.stopped, 1, 'local capture stops before awaiting global stop');
    releaseSample({ ok: true, runtimeDispatch: { speedRaw: 20 } });
    await emergency;
    await flush();
    assert.equal(harness.calls.stopAll, 1);
    assert.equal(harness.runtime.state.ycyAudioFollowing, false);
    assert.equal(harness.runtime.state.ycyAudioSession, null);
    assert.equal(harness.runtime.state.outputBusy, false);
    harness.runtime.dispose();
  });

  test('server rate-limit backpressure delays the next sample without ending the live session', async () => {
    let now = 1000;
    let sampleCalls = 0;
    const rateLimited = Object.assign(new Error('sample arrived early'), {
      code: 'YCY_AUDIO_RATE_LIMITED',
      details: { retryAfterMs: 75 },
    });
    const harness = runtimeHarness({
      now: () => now,
      apiOverrides: {
        async updateYcyAudioFollow(sessionId, input, options) {
          harness.calls.samples.push({ sessionId, input, options });
          sampleCalls += 1;
          if (sampleCalls === 1) throw rateLimited;
          return { ok: true, runtimeDispatch: { speedRaw: 10 } };
        },
      },
    });

    await harness.runtime.startYcyAudioPreview({ device: harness.device, channels: ['A'], writeHz: 20 });
    await harness.runtime.startYcyAudioFollow({ sensitivity: 2 });
    await flush();
    assert.equal(harness.calls.samples.length, 1);
    assert.equal(harness.runtime.state.ycyAudioFollowing, true);
    assert.equal(harness.audio.streams[0].track.stopped, 0);
    assert.deepEqual(harness.calls.stops, []);

    now += 74;
    harness.audio.intervals[0].callback();
    await flush();
    assert.equal(harness.calls.samples.length, 1, 'retry must honor the server backoff');

    now += 1;
    harness.audio.intervals[0].callback();
    await flush();
    assert.equal(harness.calls.samples.length, 2);
    assert.equal(harness.calls.samples[1].input.sequence, 2, 'rate-limited samples are dropped, not replayed');
    assert.equal(harness.runtime.state.ycyAudioSession.active, true);

    await harness.runtime.stopYcyAudioFollow();
    assert.deepEqual(harness.calls.stops, [{ sessionId: 'session-1', reason: 'manual-audio-follow-stop' }]);
    harness.runtime.dispose();
  });

  test('successful response completion anchors the next sample interval', async () => {
    let now = 1000;
    let releaseFirstSample;
    let sampleCalls = 0;
    const firstSample = new Promise((resolve) => { releaseFirstSample = resolve; });
    const harness = runtimeHarness({
      now: () => now,
      apiOverrides: {
        async updateYcyAudioFollow(sessionId, input, options) {
          harness.calls.samples.push({ sessionId, input, options });
          sampleCalls += 1;
          if (sampleCalls === 1) return firstSample;
          return { ok: true, runtimeDispatch: { speedRaw: 10 } };
        },
      },
    });

    await harness.runtime.startYcyAudioPreview({ device: harness.device, channels: ['A'], writeHz: 20 });
    await harness.runtime.startYcyAudioFollow({ sensitivity: 2 });
    assert.equal(harness.calls.samples.length, 1);

    now += 100;
    releaseFirstSample({ ok: true, runtimeDispatch: { speedRaw: 10 } });
    await flush();

    now += 49;
    harness.audio.intervals[0].callback();
    await flush();
    assert.equal(harness.calls.samples.length, 1, 'network delay must not consume the server pacing interval');

    now += 1;
    harness.audio.intervals[0].callback();
    await flush();
    assert.equal(harness.calls.samples.length, 2);
    assert.equal(harness.calls.samples[1].input.sequence, 2);

    await harness.runtime.stopYcyAudioFollow();
    harness.runtime.dispose();
  });

  test('dispose stops an active backend session and clears the analyser loop', async () => {
    const harness = runtimeHarness();
    await harness.runtime.startYcyAudioPreview();
    await harness.runtime.startYcyAudioFollow({ device: harness.device });

    harness.runtime.dispose();
    await flush();
    assert.equal(harness.audio.streams[0].track.stopped, 1);
    assert.equal(harness.audio.intervals[0].cleared, true);
    assert.deepEqual(harness.calls.stops, [{ sessionId: 'session-1', reason: 'renderer-dispose' }]);
  });

  test('sample failure and browser offline both stop local capture and the backend session', async () => {
    const failed = runtimeHarness({
      apiOverrides: {
        async updateYcyAudioFollow() { throw new Error('sample transport offline'); },
      },
    });
    await failed.runtime.startYcyAudioPreview();
    await failed.runtime.startYcyAudioFollow({ device: failed.device, writeHz: 20 });
    failed.audio.intervals[0].callback();
    await flush();
    await flush();
    assert.match(failed.runtime.state.ycyAudioError, /sample transport offline/);
    assert.equal(failed.audio.streams[0].track.stopped, 1);
    assert.deepEqual(failed.calls.stops, [{ sessionId: 'session-1', reason: 'sample-update-failed' }]);
    assert.equal(failed.runtime.state.ycyAudioFollowing, false);
    failed.runtime.dispose();

    const listeners = {};
    const windowRef = {
      addEventListener(name, listener) { listeners[name] = listener; },
      removeEventListener(name) { delete listeners[name]; },
      document: {
        hidden: false,
        addEventListener() {},
        removeEventListener() {},
      },
    };
    let offlineStopAttempts = 0;
    let offlineStopAllAttempts = 0;
    const offline = runtimeHarness({
      windowRef,
      apiOverrides: {
        async stopYcyAudioFollow() {
          offlineStopAttempts += 1;
          throw new Error('browser network offline');
        },
        async stopAll() {
          offlineStopAllAttempts += 1;
          throw new Error('global stop unreachable');
        },
      },
    });
    await offline.runtime.initialize();
    await offline.runtime.startYcyAudioPreview();
    await offline.runtime.startYcyAudioFollow({ device: offline.device });
    listeners.offline();
    await flush();
    await flush();
    assert.equal(offline.runtime.state.backendOnline, false);
    assert.equal(offline.audio.streams[0].track.stopped, 1);
    assert.equal(offlineStopAttempts, 1);
    assert.equal(offlineStopAllAttempts, 1);
    assert.match(offline.runtime.state.ycyAudioStatus, /global stop unreachable/);
    assert.equal(offline.runtime.state.ycyAudioFollowing, false);
    offline.runtime.dispose();
  });
});
