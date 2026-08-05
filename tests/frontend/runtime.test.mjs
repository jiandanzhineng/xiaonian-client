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
