import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createXiaoNianRuntime } from '../../frontend/src/runtime.mjs';

function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

function speechHarness() {
  const spoken = [];
  let canceled = 0;
  class Utterance {
    constructor(text) {
      this.text = text;
      this.lang = '';
      this.voice = null;
    }
  }
  const windowRef = {
    SpeechSynthesisUtterance: Utterance,
    speechSynthesis: {
      getVoices: () => [{ name: 'Test Voice', lang: 'zh-CN' }],
      cancel: () => { canceled += 1; },
      speak: (utterance) => spoken.push(utterance),
    },
  };
  return { windowRef, spoken, canceled: () => canceled };
}

test('refresh hydrates game and provisioning handoff state without touching a device', async () => {
  const calls = [];
  const api = {
    health: async () => ({ ok: true, gatewayReachable: true }),
    settings: async () => ({ ok: true, settings: { enabled: false } }),
    devices: async () => ({ ok: true, devices: [] }),
    watchdog: async () => ({ ok: true, watchdog: { state: 'idle', valid: false } }),
    autopilot: async () => ({ ok: true, enabled: false }),
    gameState: async () => {
      calls.push('game-state');
      return { running: true, type: 'roulette', phase: 'active' };
    },
    gameContext: async () => {
      calls.push('game-context');
      return { ok: true, running: true, summary: '当前玩法：roulette' };
    },
    provisionStatus: async () => {
      calls.push('provision-status');
      return { ok: true, available: false, owner: 'control-panel', code: 'PROVISION_NOT_AVAILABLE' };
    },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage: null });

  await runtime.refresh();

  assert.deepEqual(calls, ['game-state', 'game-context', 'provision-status']);
  assert.equal(runtime.state.gameState.type, 'roulette');
  assert.equal(runtime.state.gameContext.running, true);
  assert.equal(runtime.state.gameError, '');
  assert.equal(runtime.state.provisionStatus.available, false);
  assert.equal(runtime.state.provisionStatus.owner, 'control-panel');
  assert.match(runtime.state.provisionStatus.message, /主客户端/);
  assert.equal(runtime.state.provisionBusy, false);

  const handoff = await runtime.provisionStatus();
  assert.equal(handoff.available, false);
  assert.equal(calls.at(-1), 'provision-status');
  assert.equal(runtime.state.provisionBusy, false);
  runtime.dispose();
});

test('refresh treats structured offline device snapshots as stale state, not output permission', async () => {
  const api = {
    health: async () => ({ ok: true, gatewayReachable: false, lastError: '未找到兼容的主客户端' }),
    settings: async () => ({
      ok: true,
      settings: {
        enabled: true,
        safetyConsentAccepted: true,
        strengthEnabled: true,
        strengthMax: 30,
        minDurationMs: 200,
        maxDurationMs: 1000,
      },
    }),
    devices: async () => ({
      ok: true,
      gatewayReachable: false,
      lastError: '未找到兼容的主客户端',
      error: { code: 'CONTROL_PANEL_NOT_FOUND', message: '未找到兼容的主客户端' },
      devices: [],
    }),
    watchdog: async () => ({ ok: true, watchdog: { state: 'idle', valid: false } }),
    autopilot: async () => ({ ok: true, enabled: false }),
    gameState: async () => ({ running: false, phase: 'idle' }),
    gameContext: async () => ({ ok: true, running: false }),
    provisionStatus: async () => ({ ok: true, available: false, owner: 'control-panel' }),
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage: null });

  await runtime.refresh();

  assert.equal(runtime.state.backendOnline, true);
  assert.equal(runtime.state.status.gatewayReachable, false);
  assert.equal(runtime.state.devicesFresh, false);
  assert.deepEqual(runtime.state.devices, []);
  const permission = runtime.outputPermission('strength');
  assert.equal(permission.allowed, false);
  assert.equal(permission.reasons.includes('主客户端未连接'), true);
  assert.equal(permission.reasons.includes('设备状态尚未确认'), true);
  runtime.dispose();
});

test('runtime game actions refresh backend-owned state and audit loads separately', async () => {
  const actions = [];
  let game = { running: false, type: '', phase: 'idle', config: {} };
  const api = {
    audit: async (limit) => ({ entries: [{ id: 'latest', kind: 'game', limit }] }),
    gameState: async () => ({ ...game }),
    gameContext: async () => ({ ok: true, running: game.running, type: game.type, phase: game.phase }),
    startGame: async (input) => {
      actions.push(['start', input]);
      game = { running: true, type: input.type, phase: 'active', config: input.config || {} };
      return { ok: true, state: { ...game } };
    },
    adjustGame: async (config) => {
      actions.push(['adjust', config]);
      game = { ...game, config: { ...game.config, ...config } };
      return { ok: true, state: { ...game } };
    },
    triggerGame: async (event, data) => {
      actions.push(['trigger', event, data]);
      game = { ...game, phase: event };
      return { ok: true, state: { ...game } };
    },
    stopGame: async () => {
      actions.push(['stop']);
      game = { running: false, type: '', phase: 'idle', config: {} };
      return { ok: true };
    },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage: null });

  assert.deepEqual(await runtime.loadAudit(12), [{ id: 'latest', kind: 'game', limit: 12 }]);
  assert.equal(runtime.state.auditBusy, false);
  assert.equal(runtime.state.auditError, '');

  await runtime.startGame({ type: 'roulette', config: { rounds: 2 }, deviceId: 'virtual-only' });
  assert.equal(runtime.state.gameState.running, true);
  await runtime.adjustGame({ rounds: 3 });
  assert.equal(runtime.state.gameState.config.rounds, 3);
  await runtime.triggerGame('reward', { marker: 'manual' });
  assert.equal(runtime.state.gameContext.phase, 'reward');
  await runtime.stopGame();
  assert.equal(runtime.state.gameState.running, false);
  assert.equal(runtime.state.gameBusy, false);
  assert.equal(runtime.state.gameError, '');
  assert.deepEqual(actions, [
    ['start', { type: 'roulette', config: { rounds: 2 }, deviceId: 'virtual-only' }],
    ['adjust', { rounds: 3 }],
    ['trigger', 'reward', { marker: 'manual' }],
    ['stop'],
  ]);
  runtime.dispose();
});

test('runtime game and audit failures remain explicit and clear their busy state', async () => {
  const runtime = createXiaoNianRuntime({
    api: {
      audit: async () => { throw new Error('审计服务离线'); },
      provisionStatus: async () => { throw new Error('交接状态离线'); },
      startGame: async () => { throw new Error('玩法启动被拒绝'); },
    },
    windowRef: {},
    storage: null,
  });

  assert.equal(await runtime.loadAudit(), null);
  assert.equal(runtime.state.auditBusy, false);
  assert.equal(runtime.state.auditError, '审计服务离线');
  assert.equal((await runtime.provisionStatus()).available, false);
  assert.equal(runtime.state.provisionBusy, false);
  assert.equal(runtime.state.provisionError, '交接状态离线');
  assert.equal(await runtime.startGame({ type: 'roulette' }), null);
  assert.equal(runtime.state.gameBusy, false);
  assert.equal(runtime.state.gameError, '玩法启动被拒绝');
  runtime.dispose();
});

function manualOutputHarness({ startError = null, stopError = null } = {}) {
  const starts = [];
  const stops = [];
  let refreshes = 0;
  const device = { id: 'device-1', name: '测试设备', online: true, capabilities: ['strength', 'shock'] };
  const settings = {
    enabled: true,
    safetyConsentAccepted: true,
    strengthEnabled: true,
    shockEnabled: true,
    strengthMax: 30,
    voltageMax: 8,
    minDurationMs: 200,
    maxDurationMs: 1000,
  };
  const api = {
    async startOutput(input) {
      starts.push(input);
      if (startError) throw startError;
      return { ok: true, output: input };
    },
    async stopOutput(input) {
      stops.push(input);
      if (stopError) throw stopError;
      return { ok: true };
    },
    async health() { refreshes += 1; return { ok: true, gatewayReachable: true }; },
    async settings() { return { ok: true, settings }; },
    async devices() { return { ok: true, devices: [device] }; },
    async watchdog() { return { ok: true, watchdog: { state: 'idle', valid: false } }; },
    async autopilot() { return { ok: true, enabled: false }; },
    async gameState() { return { running: false, phase: 'idle' }; },
    async gameContext() { return { ok: true, running: false }; },
    async provisionStatus() { return { ok: true, available: false, owner: 'control-panel' }; },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage: null });
  Object.assign(runtime.state, {
    backendOnline: true,
    devicesFresh: true,
    status: { gatewayReachable: true, watchdog: { state: 'idle', valid: false } },
    settings,
    devices: [device],
    selectedDeviceId: device.id,
  });
  return { api, device, refreshes: () => refreshes, runtime, starts, stops };
}

test('manual output enforces the safety envelope, calls the backend, and refreshes state', async () => {
  const harness = manualOutputHarness();

  const started = await harness.runtime.startManualOutput({ capability: 'strength', value: 99, durationMs: 50 });
  assert.equal(started.ok, true);
  assert.deepEqual(harness.starts, [{ deviceId: 'device-1', capability: 'strength', value: 30, durationMs: 200 }]);
  assert.equal(harness.refreshes(), 1);
  assert.equal(harness.runtime.state.outputBusy, false);

  assert.equal(await harness.runtime.stopManualOutput('shock'), true);
  assert.deepEqual(harness.stops, [{ deviceId: 'device-1', capability: 'shock' }]);
  assert.equal(harness.refreshes(), 2);
  assert.equal(harness.runtime.state.outputBusy, false);
  harness.runtime.dispose();
});

test('manual output refuses unsafe starts and clears busy state after backend failures', async () => {
  const blocked = manualOutputHarness();
  blocked.runtime.state.settings.safetyConsentAccepted = false;
  assert.equal(await blocked.runtime.startManualOutput({ capability: 'strength', value: 10, durationMs: 500 }), null);
  assert.equal(blocked.starts.length, 0);
  assert.match(blocked.runtime.state.notice.message, /安全确认未完成/);
  assert.equal(blocked.runtime.state.outputBusy, false);
  blocked.runtime.dispose();

  const failed = manualOutputHarness({ startError: new Error('输出启动被拒绝'), stopError: new Error('输出停止未确认') });
  assert.equal(await failed.runtime.startManualOutput({ capability: 'shock', value: 5, durationMs: 500 }), null);
  assert.equal(failed.runtime.state.outputBusy, false);
  assert.match(failed.runtime.state.notice.message, /输出启动被拒绝/);
  assert.equal(await failed.runtime.stopManualOutput('shock'), false);
  assert.equal(failed.runtime.state.outputBusy, false);
  assert.equal(failed.refreshes(), 1, 'a failed start does not refresh; stop always reconciles once');
  assert.match(failed.runtime.state.notice.message, /输出停止未确认/);
  failed.runtime.dispose();
});

test('chat replies follow the original runtime speech toggle', async () => {
  const speech = speechHarness();
  const api = {
    chat: async ({ message }) => ({ message: { role: 'assistant', content: `回复:${message}` } }),
    validateSpeech: async (text) => ({ text }),
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: speech.windowRef, storage: null });
  runtime.state.voiceConfig = { mode: 'browser', voiceName: 'Test Voice' };
  runtime.state.voices = speech.windowRef.speechSynthesis.getVoices();

  assert.equal(await runtime.sendChat('你好'), true);
  assert.equal(speech.spoken.length, 1);
  assert.equal(speech.spoken[0].text, '回复:你好');
  assert.equal(speech.spoken[0].voice.name, 'Test Voice');

  runtime.setTtsEnabled(false);
  assert.equal(runtime.state.ttsEnabled, false);
  assert.equal(speech.canceled(), 2, 'starting speech and disabling TTS each cancel prior speech');
  assert.equal(await runtime.sendChat('静音'), true);
  assert.equal(speech.spoken.length, 1);
});

test('disabling TTS while validation is pending cancels the pending utterance', async () => {
  const speech = speechHarness();
  let releaseValidation;
  const validation = new Promise((resolve) => { releaseValidation = resolve; });
  const api = {
    chat: async () => ({ message: { role: 'assistant', content: '稍后朗读' } }),
    validateSpeech: async () => validation,
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: speech.windowRef, storage: null });
  const pending = runtime.sendChat('等待');
  await Promise.resolve();
  runtime.setTtsEnabled(false);
  releaseValidation({ text: '不应朗读' });

  assert.equal(await pending, true);
  assert.equal(speech.spoken.length, 0);
});

function recordingHarness({ delayedStop = false } = {}) {
  const streams = [];
  const pendingStops = [];
  class Recorder {
    constructor(stream) {
      this.stream = stream;
      this.state = 'inactive';
      this.mimeType = 'audio/webm';
      this.ondataavailable = null;
      this.onstop = null;
    }

    start() {
      this.state = 'recording';
    }

    stop() {
      this.state = 'inactive';
      const finish = () => {
        this.ondataavailable?.({ data: new Blob(['voice'], { type: 'audio/webm' }) });
        this.onstop?.();
      };
      if (delayedStop) pendingStops.push(finish);
      else finish();
    }
  }
  const navigatorRef = {
    mediaDevices: {
      async getUserMedia() {
        const track = { stopped: 0, stop() { this.stopped += 1; } };
        const stream = { track, getTracks: () => [track] };
        streams.push(stream);
        return stream;
      },
    },
  };
  return { MediaRecorderImpl: Recorder, navigatorRef, pendingStops, streams };
}

test('MediaRecorder transcription fills the shared draft, optionally sends, and releases tracks', async () => {
  const media = recordingHarness();
  const transcriptions = [];
  const chats = [];
  const api = {
    transcribeAudio: async (blob, options) => {
      transcriptions.push({ blob, options });
      return { text: transcriptions.length === 1 ? '填入草稿' : '直接发送' };
    },
    chat: async (input) => {
      chats.push(input);
      return { message: { role: 'assistant', content: '收到' } };
    },
  };
  const runtime = createXiaoNianRuntime({
    api,
    windowRef: {},
    navigatorRef: media.navigatorRef,
    MediaRecorderImpl: media.MediaRecorderImpl,
    storage: null,
  });
  runtime.state.backendOnline = true;
  runtime.state.voiceConfig = { cloudConfigured: true };
  runtime.state.ttsEnabled = false;
  runtime.state.voiceAutoSend = false;

  assert.equal(await runtime.toggleRecording(), true);
  assert.equal(runtime.state.recording, true);
  assert.equal(media.streams[0].track.stopped, 0);
  assert.equal(await runtime.toggleRecording(), true);
  await flush();

  assert.equal(media.streams[0].track.stopped, 1);
  assert.equal(transcriptions.length, 1);
  assert.equal(transcriptions[0].blob.type, 'audio/webm');
  assert.equal(await transcriptions[0].blob.text(), 'voice');
  assert.equal(transcriptions[0].options.signal instanceof AbortSignal, true);
  assert.equal(runtime.state.chatDraft, '填入草稿');
  assert.equal(chats.length, 0);

  runtime.state.voiceAutoSend = true;
  assert.equal(await runtime.toggleRecording(), true);
  assert.equal(await runtime.toggleRecording(), true);
  await flush();

  assert.equal(media.streams[1].track.stopped, 1);
  assert.equal(chats.length, 1);
  assert.equal(chats[0].message, '直接发送');
  assert.equal(runtime.state.chatDraft, '');

  assert.equal(await runtime.toggleRecording(), true);
  runtime.dispose();
  assert.equal(media.streams[2].track.stopped > 0, true);
  assert.equal(transcriptions.length, 2, 'disposing an active recording discards it');
});

test('a delayed MediaRecorder stop keeps the finalize lock and cannot consume a later session', async () => {
  const media = recordingHarness({ delayedStop: true });
  const blobs = [];
  const runtime = createXiaoNianRuntime({
    api: {
      async transcribeAudio(blob) {
        blobs.push(await blob.text());
        return { text: `识别${blobs.length}` };
      },
    },
    windowRef: {},
    navigatorRef: media.navigatorRef,
    MediaRecorderImpl: media.MediaRecorderImpl,
    storage: null,
  });
  runtime.state.backendOnline = true;
  runtime.state.voiceConfig = { cloudConfigured: true };
  runtime.state.voiceAutoSend = false;

  assert.equal(await runtime.toggleRecording(), true);
  assert.equal(runtime.stopRecording(), true);
  assert.equal(runtime.state.recording, false);
  assert.equal(runtime.state.recordingFinalizing, true);
  assert.equal(await runtime.toggleRecording(), false, 'a second recorder cannot start before old onstop');
  assert.equal(media.streams.length, 1);

  const oldStop = media.pendingStops[0];
  oldStop();
  await flush();
  assert.deepEqual(blobs, ['voice']);
  assert.equal(runtime.state.recordingFinalizing, false);

  assert.equal(await runtime.toggleRecording(), true);
  assert.equal(runtime.state.recording, true);
  assert.equal(media.streams[1].track.stopped, 0);
  oldStop();
  await flush();
  assert.equal(runtime.state.recording, true, 'the stale callback cannot finalize the new recorder');
  assert.equal(media.streams[1].track.stopped, 0, 'the stale callback cannot stop the new stream');
  assert.deepEqual(blobs, ['voice'], 'the stale callback cannot submit the new chunks');

  assert.equal(runtime.stopRecording(), true);
  media.pendingStops[1]();
  await flush();
  assert.deepEqual(blobs, ['voice', 'voice']);
  assert.equal(media.streams[1].track.stopped, 1);
  runtime.dispose();
});

function screenHarness() {
  const streams = [];
  const intervals = [];
  const analyzed = [];
  let nextTimerId = 1;
  const navigatorRef = {
    mediaDevices: {
      async getDisplayMedia(options) {
        const listeners = new Map();
        const track = {
          stopped: 0,
          stop() { this.stopped += 1; },
          addEventListener(type, listener) { listeners.set(type, listener); },
          end() { listeners.get('ended')?.(); },
        };
        const stream = {
          options,
          track,
          getTracks: () => [track],
          getVideoTracks: () => [track],
        };
        streams.push(stream);
        return stream;
      },
    },
  };
  const documentRef = {
    createElement(kind) {
      if (kind === 'video') {
        return {
          srcObject: null,
          muted: false,
          playsInline: false,
          videoWidth: 1920,
          videoHeight: 1080,
          async play() {},
          pause() {},
        };
      }
      if (kind === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => ({ drawImage() {} }),
          toBlob: (callback, type) => callback(new Blob(['frame'], { type })),
        };
      }
      throw new Error(`unexpected element: ${kind}`);
    },
  };
  const timers = {
    setTimeoutFn(callback) { callback(); return 1; },
    clearTimeoutFn() {},
    setIntervalFn(callback, delay) {
      const timer = { id: nextTimerId++, callback, delay, cleared: false };
      intervals.push(timer);
      return timer.id;
    },
    clearIntervalFn(id) {
      const timer = intervals.find((entry) => entry.id === id);
      if (timer) timer.cleared = true;
    },
  };
  const api = {
    async analyzeImage(blob, prompt, options) {
      analyzed.push({ blob, prompt, options });
      return { text: `摘要${analyzed.length}` };
    },
  };
  return { analyzed, api, documentRef, intervals, navigatorRef, streams, timers };
}

test('single-frame and continuous screen observation refresh explicitly and clean every track and timer', async () => {
  const screen = screenHarness();
  const chats = [];
  screen.api.chat = async (input) => {
    chats.push(input);
    return { message: { role: 'assistant', content: '继续' } };
  };
  const runtime = createXiaoNianRuntime({
    api: screen.api,
    windowRef: {},
    navigatorRef: screen.navigatorRef,
    documentRef: screen.documentRef,
    storage: null,
    screenFrameDelayMs: 0,
    ...screen.timers,
  });
  runtime.state.backendOnline = true;
  runtime.state.voiceConfig = { cloudConfigured: true };
  runtime.state.ttsEnabled = false;

  assert.equal(await runtime.captureScreenContext(), true);
  assert.deepEqual(screen.streams[0].options, { video: true, audio: false });
  assert.equal(screen.streams[0].track.stopped, 1);
  assert.equal(screen.analyzed[0].blob.type, 'image/jpeg');
  assert.match(screen.analyzed[0].prompt, /识别这张屏幕/);
  assert.equal(runtime.state.screenContext, '摘要1');

  await runtime.sendChat('结合画面');
  assert.match(chats[0].message, /结合画面[\s\S]*\[小念刚刚看到的屏幕\][\s\S]*摘要1/);
  runtime.state.screenContextAttached = false;
  await runtime.sendChat('不要画面');
  assert.equal(chats[1].message, '不要画面');
  runtime.state.screenContextAttached = true;
  assert.equal(await runtime.askWithScreenContext(), true);
  assert.match(chats[2].message, /结合你刚刚看到的屏幕[\s\S]*摘要1/);
  assert.equal(runtime.state.chatDraft, '');

  runtime.state.screenConsentMode = 'watch';
  assert.equal(await runtime.startScreenWatch(), true);
  assert.equal(runtime.state.screenWatchActive, true);
  assert.equal(runtime.state.screenWatchCount, 1);
  assert.equal(screen.intervals[0].delay, 12000);
  assert.equal(screen.streams[1].track.stopped, 0);

  screen.intervals[0].callback();
  await flush();
  assert.equal(runtime.state.screenWatchCount, 2);
  assert.equal(runtime.state.screenContext, '摘要3');

  runtime.stopScreenWatch();
  assert.equal(screen.intervals[0].cleared, true);
  assert.equal(screen.streams[1].track.stopped, 1);
  assert.equal(runtime.state.screenWatchActive, false);

  assert.equal(await runtime.startScreenWatch(), true);
  runtime.dispose();
  assert.equal(screen.intervals[1].cleared, true);
  assert.equal(screen.streams[2].track.stopped, 1);
  assert.equal(runtime.state.screenWatchActive, false);
});

test('stopping screen watch during frame warm-up prevents the stale frame upload', async () => {
  const screen = screenHarness();
  const frameCallbacks = [];
  const runtime = createXiaoNianRuntime({
    api: screen.api,
    windowRef: {},
    navigatorRef: screen.navigatorRef,
    documentRef: screen.documentRef,
    storage: null,
    screenFrameDelayMs: 220,
    ...screen.timers,
    setTimeoutFn(callback) { frameCallbacks.push(callback); return frameCallbacks.length; },
  });
  runtime.state.backendOnline = true;
  runtime.state.voiceConfig = { cloudConfigured: true };

  const starting = runtime.startScreenWatch();
  await flush();
  assert.equal(runtime.state.screenWatchActive, true);
  assert.equal(frameCallbacks.length, 1);

  runtime.stopScreenWatch();
  frameCallbacks[0]();
  assert.equal(await starting, false);
  assert.equal(screen.analyzed.length, 0);
  assert.equal(screen.streams[0].track.stopped, 1);
  assert.equal(screen.intervals[0].cleared, true);
  runtime.dispose();
});

function ycyReplayHarness({ ycyEnabled = true, ycyPause = { paused: false, remainingMs: 0, pauseUntil: null, reason: '' } } = {}) {
  const imported = [];
  const played = [];
  const stopped = [];
  const timers = [];
  const device = { id: 'ycy-1', name: 'YCY 虚拟设备', online: true, capabilities: ['ycy.speed', 'ycy.mode'] };
  const settings = {
    enabled: true,
    safetyConsentAccepted: true,
    ycyEnabled,
    ycySpeedRawMax: 20,
    ycyModeMax: 7,
    minDurationMs: 200,
    maxDurationMs: 2000,
  };
  const api = {
    async ycyMappings() {
      return { ok: true, recordings: [] };
    },
    async importYcyRecording(input) {
      imported.push(input);
      return {
        ok: true,
        recording: { id: 'rec-1', name: input.name || '导入录制', events: input.events },
        compiledReplay: {
          requiresUserPreview: true,
          previewOnly: true,
          actionCount: 2,
          durationMs: 900,
          actions: [
            { capability: 'ycy.speed', channel: 'A' },
            { capability: 'ycy.mode', channel: 'A' },
          ],
        },
      };
    },
    async playYcyRecording(input) {
      played.push(input);
      return { ok: true, playbackId: 'play-1', durationMs: 900 };
    },
    async stopYcyReplay(playbackId) {
      stopped.push(playbackId);
      return { ok: true };
    },
    async health() { return { ok: true, gatewayReachable: true, ycyPause }; },
    async settings() { return { ok: true, settings }; },
    async devices() { return { ok: true, devices: [device] }; },
    async watchdog() { return { ok: true, watchdog: { state: 'idle', valid: false } }; },
    async autopilot() { return { ok: true, enabled: false }; },
    async gameState() { return { running: false, phase: 'idle' }; },
    async gameContext() { return { ok: true, running: false }; },
    async provisionStatus() { return { ok: true, available: false, owner: 'control-panel' }; },
  };
  const runtime = createXiaoNianRuntime({
    api,
    windowRef: {},
    storage: null,
    setTimeoutFn(callback, delay) {
      const timer = { callback, delay, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimeoutFn(timer) {
      if (timer) timer.cleared = true;
    },
  });
  Object.assign(runtime.state, {
    backendOnline: true,
    devicesFresh: true,
    status: { gatewayReachable: true, watchdog: { state: 'idle', valid: false } },
    settings,
    devices: [device],
    selectedDeviceId: device.id,
  });
  return { device, imported, played, runtime, stopped, timers };
}

test('runtime imports and confirms first-party YCY recordings through the replay seam', async () => {
  const harness = ycyReplayHarness();

  const imported = await harness.runtime.importYcyRecordingJson('{"name":"demo","events":[{"atMs":0,"channel":"A","speedRaw":4},{"atMs":450,"channel":"A","speedRaw":0}]}');
  assert.equal(imported.recording.id, 'rec-1');
  assert.equal(harness.imported.length, 1);
  assert.deepEqual(harness.imported[0], { name: 'demo', events: [{ atMs: 0, channel: 'A', speedRaw: 4 }, { atMs: 450, channel: 'A', speedRaw: 0 }] });
  assert.equal(harness.runtime.state.ycyReplayBusy, false);
  assert.equal(harness.runtime.state.ycyReplayImport.recording.id, 'rec-1');

  const permission = harness.runtime.ycyReplayPermission(harness.device);
  assert.equal(permission.allowed, true);
  assert.deepEqual(permission.capabilities, ['ycy.speed', 'ycy.mode']);

  const played = await harness.runtime.playYcyReplay({ device: harness.device });
  assert.equal(played.playbackId, 'play-1');
  assert.deepEqual(harness.played, [{ recordingId: 'rec-1', deviceId: 'ycy-1', previewConfirmed: true }]);
  assert.equal(harness.runtime.state.ycyReplayPlayback.playbackId, 'play-1');
  assert.ok(harness.timers.some((timer) => timer.delay === 1250));

  assert.equal(await harness.runtime.stopYcyReplay(), true);
  assert.deepEqual(harness.stopped, ['play-1']);
  assert.equal(harness.runtime.state.ycyReplayPlayback, null);
  harness.runtime.dispose();
});

test('runtime refuses YCY replay before import or while the YCY channel is disabled', async () => {
  const noImport = ycyReplayHarness();
  assert.equal(await noImport.runtime.playYcyReplay({ device: noImport.device }), null);
  assert.equal(noImport.played.length, 0);
  assert.match(noImport.runtime.state.notice.message, /请先导入/);
  noImport.runtime.dispose();

  const disabled = ycyReplayHarness({ ycyEnabled: false });
  await disabled.runtime.importYcyRecordingJson('{"events":[{"atMs":0,"channel":"A","speedRaw":4},{"atMs":450,"channel":"A","speedRaw":0}]}');
  assert.equal(disabled.runtime.ycyReplayPermission(disabled.device).allowed, false);
  assert.equal(await disabled.runtime.playYcyReplay({ device: disabled.device }), null);
  assert.equal(disabled.played.length, 0);
  assert.match(disabled.runtime.state.notice.message, /YCY\/Yokonex 通道已关闭/);
  disabled.runtime.dispose();
});

test('runtime keeps timed YCY pause visible and refuses replay without leaking internals', async () => {
  const paused = ycyReplayHarness({
    ycyPause: {
      paused: true,
      remainingMs: 22_000,
      pauseUntil: '2026-08-08T12:00:22.000Z',
      reason: 'runtime-test',
      targetDeviceId: 'secret-target-should-not-render',
    },
  });
  await paused.runtime.refresh();
  await paused.runtime.importYcyRecordingJson('{"events":[{"atMs":0,"channel":"A","speedRaw":4},{"atMs":450,"channel":"A","speedRaw":0}]}');

  const permission = paused.runtime.ycyReplayPermission(paused.device);
  assert.equal(permission.allowed, false);
  assert.deepEqual(permission.reasons, ['YCY/Yokonex 定时暂停中']);
  assert.equal(await paused.runtime.playYcyReplay({ device: paused.device }), null);
  assert.equal(paused.played.length, 0);
  assert.match(paused.runtime.state.notice.message, /定时暂停/);
  assert.doesNotMatch(JSON.stringify(permission), /secret-target|targetDeviceId|runtime-test/);
  paused.runtime.dispose();
});

function dglabReplayHarness({ dglabEnabled = true, deviceCapabilities = ['dglab.pulse', 'dglab.intensity'] } = {}) {
  const previews = [];
  const played = [];
  const stopped = [];
  const timers = [];
  const device = { id: 'dg-1', name: 'DG-Lab 虚拟设备', online: true, capabilities: deviceCapabilities };
  const settings = {
    enabled: true,
    safetyConsentAccepted: true,
    dglabEnabled,
    dglabIntensityMax: 90,
    minDurationMs: 200,
    maxDurationMs: 2000,
  };
  const api = {
    async previewDglabPulse(input) {
      previews.push(input);
      return {
        ok: true,
        brand: 'DG-Lab',
        name: input.name || 'DG-Lab pulse',
        requiresUserPreview: true,
        previewOnly: true,
        actionCount: 2,
        frameCount: input.frames?.length || input.samples?.length || 0,
        durationMs: 800,
        actions: [
          { capability: 'dglab.pulse', channel: input.channel || 'A' },
          { capability: 'dglab.clear', channel: input.channel || 'A' },
        ],
      };
    },
    async playDglabPulse(input) {
      played.push(input);
      return { ok: true, playbackId: 'dg-play-1', durationMs: 800 };
    },
    async stopDglabReplay(playbackId) {
      stopped.push(playbackId);
      return { ok: true };
    },
    async health() { return { ok: true, gatewayReachable: true }; },
    async settings() { return { ok: true, settings }; },
    async devices() { return { ok: true, devices: [device] }; },
    async watchdog() { return { ok: true, watchdog: { state: 'idle', valid: false } }; },
    async autopilot() { return { ok: true, enabled: false }; },
    async gameState() { return { running: false, phase: 'idle' }; },
    async gameContext() { return { ok: true, running: false }; },
    async provisionStatus() { return { ok: true, available: false, owner: 'control-panel' }; },
  };
  const runtime = createXiaoNianRuntime({
    api,
    windowRef: {},
    storage: null,
    setTimeoutFn(callback, delay) {
      const timer = { callback, delay, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimeoutFn(timer) {
      if (timer) timer.cleared = true;
    },
  });
  Object.assign(runtime.state, {
    backendOnline: true,
    devicesFresh: true,
    status: { gatewayReachable: true, watchdog: { state: 'idle', valid: false } },
    settings,
    devices: [device],
    selectedDeviceId: device.id,
  });
  return { device, played, previews, runtime, stopped, timers };
}

test('runtime previews and confirms DG-Lab pulse replay through the backend seam', async () => {
  const harness = dglabReplayHarness();

  const preview = await harness.runtime.previewDglabPulseJson('{"name":"demo","channel":"A","frames":[{"frequency":25,"intensity":12}],"durationMs":800}');
  assert.equal(preview.brand, 'DG-Lab');
  assert.deepEqual(harness.previews, [{ name: 'demo', channel: 'A', frames: [{ frequency: 25, intensity: 12 }], durationMs: 800 }]);
  assert.equal(harness.runtime.state.dglabReplayBusy, false);
  assert.equal(harness.runtime.state.dglabReplayImport.pulse.name, 'demo');

  const permission = harness.runtime.dglabReplayPermission(harness.device);
  assert.equal(permission.allowed, true);
  assert.deepEqual(permission.capabilities, ['dglab.pulse']);

  const played = await harness.runtime.playDglabPulseReplay({ device: harness.device });
  assert.equal(played.playbackId, 'dg-play-1');
  assert.deepEqual(harness.played, [{
    pulse: { name: 'demo', channel: 'A', frames: [{ frequency: 25, intensity: 12 }], durationMs: 800 },
    deviceId: 'dg-1',
    previewConfirmed: true,
  }]);
  assert.equal(harness.runtime.state.dglabReplayPlayback.playbackId, 'dg-play-1');
  assert.ok(harness.timers.some((timer) => timer.delay === 1150));

  assert.equal(await harness.runtime.stopDglabReplay(), true);
  assert.deepEqual(harness.stopped, ['dg-play-1']);
  assert.equal(harness.runtime.state.dglabReplayPlayback, null);
  harness.runtime.dispose();
});

test('runtime refuses DG-Lab replay before preview or when the channel is unavailable', async () => {
  const noPreview = dglabReplayHarness();
  assert.equal(await noPreview.runtime.playDglabPulseReplay({ device: noPreview.device }), null);
  assert.equal(noPreview.played.length, 0);
  assert.match(noPreview.runtime.state.notice.message, /请先预览/);
  noPreview.runtime.dispose();

  const disabled = dglabReplayHarness({ dglabEnabled: false });
  await disabled.runtime.previewDglabPulseJson('{"frames":[{"frequency":25,"intensity":12}]}');
  assert.equal(disabled.runtime.dglabReplayPermission(disabled.device).allowed, false);
  assert.equal(await disabled.runtime.playDglabPulseReplay({ device: disabled.device }), null);
  assert.equal(disabled.played.length, 0);
  assert.match(disabled.runtime.state.notice.message, /DG-Lab 通道已关闭/);
  disabled.runtime.dispose();

  const unsupported = dglabReplayHarness({ deviceCapabilities: ['strength'] });
  await unsupported.runtime.previewDglabPulseJson('{"frames":[{"frequency":25,"intensity":12}]}');
  assert.equal(unsupported.runtime.dglabReplayPermission(unsupported.device).allowed, false);
  assert.equal(await unsupported.runtime.playDglabPulseReplay({ device: unsupported.device }), null);
  assert.equal(unsupported.played.length, 0);
  assert.match(unsupported.runtime.state.notice.message, /设备不支持当前通道/);
  unsupported.runtime.dispose();
});

test('one waveform owner blocks every sibling replay until the active session stops', async () => {
  const ycy = ycyReplayHarness();
  await ycy.runtime.importYcyRecordingJson('{"events":[{"atMs":0,"channel":"A","speedRaw":4},{"atMs":450,"channel":"A","speedRaw":0}]}');
  ycy.runtime.state.dglabReplayPlayback = { playbackId: 'already-playing' };

  assert.equal(ycy.runtime.waveformActivity.value.kind, 'dglab');
  assert.match(ycy.runtime.waveformOwnershipBlocker('ycy'), /导入波形正在回放/);
  assert.equal(await ycy.runtime.playYcyReplay({ device: ycy.device }), null);
  assert.equal(ycy.played.length, 0);
  assert.match(ycy.runtime.state.notice.message, /请先停止当前会话/);

  ycy.runtime.state.dglabReplayPlayback = null;
  assert.equal(ycy.runtime.waveformOwnershipBlocker('ycy'), '');
  assert.equal((await ycy.runtime.playYcyReplay({ device: ycy.device })).playbackId, 'play-1');
  ycy.runtime.dispose();
});

test('runtime stores plan-only waveform compilation and clears stale results on failure', async () => {
  const calls = [];
  let fail = false;
  const project = { version: 'xiaonian.waveform-project.v1', durationMs: 100, tracks: [] };
  const bindings = [{ role: 'electrical.primary', profileId: 'ycy.ems.v2' }];
  const api = {
    async waveformProjectProfiles() {
      return { ok: true, profiles: [{ id: 'ycy.ems.v2', deviceFamily: 'electrical' }] };
    },
    async normalizeWaveformProject(input) {
      calls.push(['normalize', input]);
      return { ok: true, project: { ...input, id: 'normalized-project' } };
    },
    async compileWaveformProject(input, targetBindings) {
      calls.push(['compile', input, targetBindings]);
      if (fail) throw new Error('编译器拒绝当前目标');
      return { ok: true, plan: { id: 'plan-1', status: 'full', previewOnly: true, executionReady: false, targets: [] } };
    },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage: null });

  assert.equal((await runtime.loadWaveformProjectProfiles()).length, 1);
  assert.equal(runtime.state.waveformProjectProfilesLoaded, true);
  assert.equal((await runtime.normalizeWaveformProject(project)).id, 'normalized-project');
  const plan = await runtime.compileWaveformProject(project, bindings);
  assert.equal(plan.previewOnly, true);
  assert.equal(plan.executionReady, false);
  assert.equal(runtime.state.waveformProjectPlan.id, 'plan-1');
  assert.equal(runtime.state.waveformProjectBusy, false);

  fail = true;
  assert.equal(await runtime.compileWaveformProject(project, bindings), null);
  assert.equal(runtime.state.waveformProjectPlan, null);
  assert.match(runtime.state.waveformProjectError, /编译器拒绝当前目标/);
  assert.equal(runtime.state.waveformProjectBusy, false);
  assert.deepEqual(calls, [
    ['normalize', project],
    ['compile', project, bindings],
    ['compile', project, bindings],
  ]);
  runtime.dispose();
});

function scenePreviewHarness() {
  const calls = [];
  const intervals = [];
  let clock = 0;
  const scene = {
    id: 'scene-visible-draft',
    name: '前端编排检查',
    totalDurationMs: 1000,
  };
  function runPatch(patch = {}) {
    return {
      ok: true,
      runId: 'scene-run-1',
      sceneId: scene.id,
      sceneVersion: 'xiaonian.scene-project.v2',
      leaseId: 'lease-1',
      leaseActive: true,
      status: 'running',
      logicalNowMs: 0,
      totalDurationMs: 1000,
      finalZeroAcknowledged: false,
      dispatch: 'scene-v2-virtual-runner-no-device-write',
      previewOnly: true,
      executionReady: false,
      outputTargets: [{
        targetKey: 'dg-a',
        slotId: 'dg-1',
        endpointId: 'electrical.pulse',
        channel: 'A',
        active: false,
        zero: true,
        valuePercent: 0,
      }],
      ...patch,
    };
  }
  const api = {
    async startSceneV2Preview(input, options) {
      calls.push(['start', input, options]);
      return { ok: true, run: runPatch() };
    },
    async advanceSceneV2Preview(runId, logicalAtMs, options) {
      calls.push(['advance', runId, logicalAtMs, options]);
      const completed = logicalAtMs >= 1000;
      return {
        ok: true,
        run: runPatch({
          status: completed ? 'completed' : 'running',
          leaseActive: !completed,
          logicalNowMs: logicalAtMs,
          finalZeroAcknowledged: completed,
          outputTargets: [{
            targetKey: 'dg-a',
            slotId: 'dg-1',
            endpointId: 'electrical.pulse',
            channel: 'A',
            active: !completed,
            zero: completed,
            valuePercent: completed ? 0 : 35,
          }],
        }),
      };
    },
    async stopSceneV2Preview(runId, reason, options) {
      calls.push(['stop', runId, reason, options]);
      return {
        ok: true,
        run: runPatch({
          status: 'stopped',
          leaseActive: false,
          reason,
          logicalNowMs: 500,
          finalZeroAcknowledged: true,
          outputTargets: [{
            targetKey: 'dg-a',
            slotId: 'dg-1',
            endpointId: 'electrical.pulse',
            channel: 'A',
            active: false,
            zero: true,
            valuePercent: 0,
          }],
        }),
      };
    },
  };
  const runtime = createXiaoNianRuntime({
    api,
    windowRef: {},
    storage: null,
    now: () => clock,
    setIntervalFn(callback, delay) {
      const timer = { callback, delay, cleared: false };
      intervals.push(timer);
      return timer;
    },
    clearIntervalFn(timer) {
      if (timer) timer.cleared = true;
    },
  });
  return {
    api,
    calls,
    intervals,
    runtime,
    scene,
    advanceClock(ms) { clock += ms; },
  };
}

test('scene project preview starts, advances, stops and clears its virtual timer', async () => {
  const harness = scenePreviewHarness();
  const started = await harness.runtime.startSceneProjectPreview(harness.scene);

  assert.equal(started.status, 'running');
  assert.equal(harness.runtime.state.sceneProjectPreview.runId, 'scene-run-1');
  assert.equal(harness.runtime.waveformActivity.value.kind, 'scene-preview');
  assert.deepEqual(harness.calls[0], ['start', harness.scene, { expectedSceneId: harness.scene.id, revision: harness.scene.id }]);
  assert.equal(harness.intervals.length, 1);
  assert.equal(harness.intervals[0].delay, 250);

  harness.advanceClock(500);
  harness.intervals[0].callback();
  await flush();
  assert.deepEqual(harness.calls[1], ['advance', 'scene-run-1', 500, { leaseId: 'lease-1' }]);
  assert.equal(harness.runtime.state.sceneProjectPreview.logicalNowMs, 500);
  assert.equal(harness.runtime.state.sceneProjectPreview.outputTargets[0].valuePercent, 35);

  assert.equal(await harness.runtime.stopSceneProjectPreview('manual-runtime-test'), true);
  assert.equal(harness.intervals[0].cleared, true);
  assert.deepEqual(harness.calls.at(-1), ['stop', 'scene-run-1', 'manual-runtime-test', { leaseId: 'lease-1' }]);
  assert.equal(harness.runtime.state.sceneProjectPreview.status, 'stopped');
  assert.equal(harness.runtime.state.sceneProjectPreview.finalZeroAcknowledged, true);
  assert.equal(harness.runtime.state.sceneProjectPreview.outputTargets.every((target) => target.zero === true), true);
  harness.runtime.dispose();
});

test('scene project preview treats immediate restart after completion as a stale stop intent', async () => {
  const harness = scenePreviewHarness();

  await harness.runtime.startSceneProjectPreview(harness.scene);
  harness.advanceClock(1000);
  harness.intervals[0].callback();
  await flush();
  assert.equal(harness.runtime.state.sceneProjectPreview.status, 'completed');
  assert.equal(harness.runtime.state.sceneProjectPreview.finalZeroAcknowledged, true);

  const guarded = await harness.runtime.startSceneProjectPreview(harness.scene);
  assert.equal(guarded.status, 'stopped');
  assert.deepEqual(harness.calls.at(-1), ['stop', 'scene-run-1', 'recent-scene-preview-stop-intent', { leaseId: 'lease-1' }]);
  assert.equal(harness.calls.filter((entry) => entry[0] === 'start').length, 1);

  harness.advanceClock(1300);
  const restarted = await harness.runtime.startSceneProjectPreview(harness.scene);
  assert.equal(restarted.status, 'running');
  assert.equal(harness.calls.filter((entry) => entry[0] === 'start').length, 2);
  harness.runtime.dispose();
});

test('scene project preview ignores stale advance responses after manual stop', async () => {
  const harness = scenePreviewHarness();
  let resolveAdvance;
  harness.api.advanceSceneV2Preview = async (runId, logicalAtMs, options) => {
    harness.calls.push(['advance-pending', runId, logicalAtMs, options]);
    await new Promise((resolve) => { resolveAdvance = resolve; });
    return {
      ok: true,
      run: {
        ...harness.runtime.state.sceneProjectPreview,
        runId,
        leaseId: 'lease-1',
        status: 'running',
        logicalNowMs,
        finalZeroAcknowledged: false,
        outputTargets: [{
          targetKey: 'dg-a',
          slotId: 'dg-1',
          endpointId: 'electrical.pulse',
          channel: 'A',
          active: true,
          zero: false,
          valuePercent: 45,
        }],
      },
    };
  };

  await harness.runtime.startSceneProjectPreview(harness.scene);
  harness.advanceClock(500);
  harness.intervals[0].callback();
  await flush();
  assert.deepEqual(harness.calls.at(-1), ['advance-pending', 'scene-run-1', 500, { leaseId: 'lease-1' }]);

  assert.equal(await harness.runtime.stopSceneProjectPreview('manual-stop-during-advance'), true);
  assert.equal(harness.runtime.state.sceneProjectPreview.status, 'stopped');
  assert.equal(harness.runtime.state.sceneProjectPreview.finalZeroAcknowledged, true);

  resolveAdvance();
  await flush();
  await flush();
  assert.equal(harness.runtime.state.sceneProjectPreview.status, 'stopped');
  assert.equal(harness.runtime.state.sceneProjectPreview.finalZeroAcknowledged, true);
  assert.equal(harness.runtime.state.sceneProjectPreview.outputTargets.every((target) => target.zero === true), true);
  harness.runtime.dispose();
});

test('scene project preview owns the workspace and blocks sibling replay until stopped', async () => {
  const ycy = ycyReplayHarness();
  await ycy.runtime.importYcyRecordingJson('{"events":[{"atMs":0,"channel":"A","speedRaw":4},{"atMs":450,"channel":"A","speedRaw":0}]}');
  ycy.runtime.state.sceneProjectPreview = {
    status: 'running',
    runId: 'scene-run-1',
    logicalNowMs: 100,
    totalDurationMs: 1000,
    outputTargets: [],
  };

  assert.equal(ycy.runtime.waveformActivity.value.kind, 'scene-preview');
  assert.match(ycy.runtime.waveformOwnershipBlocker('ycy'), /场景编排检查中/);
  assert.equal(await ycy.runtime.playYcyReplay({ device: ycy.device }), null);
  assert.equal(ycy.played.length, 0);
  assert.match(ycy.runtime.state.notice.message, /请先停止当前会话/);

  ycy.runtime.state.sceneProjectPreview = null;
  assert.equal(ycy.runtime.waveformOwnershipBlocker('ycy'), '');
  ycy.runtime.dispose();
});

test('clearing a waveform project preview stops a stale running scene preview', async () => {
  const harness = scenePreviewHarness();
  await harness.runtime.startSceneProjectPreview(harness.scene);

  harness.runtime.state.sceneProjectPreviewError = '旧错误';
  harness.runtime.clearWaveformProjectPreview();
  await flush();

  assert.equal(harness.runtime.state.sceneProjectPreviewError, '');
  assert.deepEqual(harness.calls.at(-1), ['stop', 'scene-run-1', 'scene-draft-changed', { leaseId: 'lease-1' }]);
  assert.equal(harness.runtime.state.sceneProjectPreview.status, 'stopped');
  assert.equal(harness.runtime.state.sceneProjectPreview.finalZeroAcknowledged, true);
  assert.equal(harness.intervals[0].cleared, true);
  harness.runtime.dispose();
});
