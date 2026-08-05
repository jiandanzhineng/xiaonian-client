'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { DEEPSEEK_BASE_URL, DEEPSEEK_MODEL } = require('../services/xiaonianService');
const { GROQ_API_BASE, PROVIDER_TIMEOUT_MS, STT_MODEL, VISION_MODEL, VoiceService } = require('../services/voiceService');
const { createTestRuntime } = require('./helpers');

describe('XiaoNian product services', () => {
  test('DeepSeek always uses the official endpoint, fixed model and process-only key', async () => {
    const previous = process.env.DEEPSEEK_API_KEY;
    process.env.DEEPSEEK_API_KEY = 'temporary-test-key';
    let request;
    const fetchImpl = async (url, options) => {
      request = { url, body: JSON.parse(options.body), authorization: options.headers.Authorization };
      return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '你好，我在。' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const { runtime, store } = createTestRuntime({ fetchImpl });
    try {
      const result = await runtime.xiaonian.chat({ message: '你好' });
      assert.equal(result.message.content, '你好，我在。');
      assert.equal(request.url, `${DEEPSEEK_BASE_URL}/chat/completions`);
      assert.equal(request.body.model, DEEPSEEK_MODEL);
      assert.match(request.authorization, /^Bearer /);
      assert.equal(JSON.stringify([...store.values.values()]).includes('temporary-test-key'), false);
    } finally {
      if (previous === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = previous;
      await runtime.shutdown('test-complete');
    }
  });

  test('settings reject attempts to persist provider secrets', () => {
    const { runtime } = createTestRuntime();
    assert.throws(() => runtime.settings.save({ deepseekApiKey: 'must-not-save' }), (error) => error.code === 'SECRET_PERSISTENCE_DISABLED');
  });

  test('model tools require and preserve the trusted device target', async () => {
    const { runtime, client } = createTestRuntime();
    const call = (args) => ({
      function: {
        name: 'set_device_strength',
        arguments: JSON.stringify({ value: 9, durationMs: 50, ...args }),
      },
    });
    runtime.settings.save({ proactiveEnabled: true });
    try {
      await assert.rejects(runtime.xiaonian.executeTool(call({}), 'ai'), (error) => error.code === 'AI_TOOL_DEVICE_REQUIRED');
      await assert.rejects(
        runtime.xiaonian.executeTool(call({ deviceId: 'shock-1' }), 'proactive', { targetDeviceId: 'motor-1' }),
        (error) => error.code === 'AI_TOOL_TARGET_MISMATCH',
      );
      await assert.rejects(
        runtime.xiaonian.executeTool(call({}), 'proactive', { targetUnavailable: true, requireDeviceId: true }),
        (error) => error.code === 'AI_TOOL_TARGET_UNAVAILABLE',
      );
      const result = await runtime.xiaonian.executeTool(call({}), 'proactive', { targetDeviceId: 'motor-1' });
      assert.equal(result.deviceId, 'motor-1');
      assert.equal(client.commands.some((command) => command.kind === 'capability' && command.deviceId === 'shock-1'), false);
    } finally {
      await runtime.shutdown('test-complete');
    }
  });

  test('waveforms require preview confirmation and use the shared scheduler', async () => {
    const { runtime, client } = createTestRuntime();
    const waveform = runtime.waveforms.list()[0];
    await assert.rejects(runtime.waveforms.play(waveform.id, { deviceId: 'motor-1' }), (error) => error.code === 'WAVEFORM_PREVIEW_REQUIRED');
    const result = await runtime.waveforms.play(waveform.id, { deviceId: 'motor-1', previewConfirmed: true, durationMs: 100, intensity: 12 });
    assert.equal(result.ok, true);
    assert.equal(client.commands[0].kind, 'watchdog-heartbeat');
    await runtime.shutdown('test-complete');
  });

  test('voice settings remain browser-only and never accept a cloud mode', () => {
    const { runtime } = createTestRuntime();
    assert.equal(runtime.voice.speak({ text: '测试' }).mode, 'browser');
    assert.throws(() => runtime.voice.saveConfig({ mode: 'cloud' }), (error) => error.code === 'VOICE_MODE_UNSUPPORTED');
    assert.throws(
      () => runtime.voice.saveConfig({ GROQ_API_KEY: 'must-not-persist' }),
      (error) => error.code === 'VOICE_PROVIDER_KEY_PERSISTENCE_DISABLED',
    );
  });

  test('voice transcription and screen vision use a process-only provider key', async () => {
    const requests = [];
    const fetchImpl = async (url, options) => {
      requests.push({ url, options });
      const payload = url.endsWith('/audio/transcriptions')
        ? { text: '识别后的文字' }
        : { choices: [{ message: { content: '屏幕摘要' } }] };
      return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const voice = new VoiceService(null, { fetchImpl, providerKey: 'test-key' });

    const transcribed = await voice.transcribe({ buffer: Buffer.from('audio'), mimeType: 'audio/webm', filename: '../../voice.exe' });
    const analyzed = await voice.analyzeImage({ buffer: Buffer.from('image'), mimeType: 'image/jpeg', prompt: '概括画面' });

    assert.equal(transcribed.text, '识别后的文字');
    assert.equal(transcribed.model, STT_MODEL);
    assert.equal(analyzed.text, '屏幕摘要');
    assert.equal(analyzed.model, VISION_MODEL);
    assert.deepEqual(requests.map((entry) => entry.url), [
      `${GROQ_API_BASE}/audio/transcriptions`,
      `${GROQ_API_BASE}/chat/completions`,
    ]);
    assert.ok(requests.every((entry) => /^Bearer /.test(entry.options.headers.Authorization)));
    assert.equal(requests[0].options.body.get('file').name, 'voice.webm');
    assert.equal(Object.keys(voice).includes('providerKey'), false);
    assert.equal(JSON.stringify(voice).includes('test-key'), false);
    assert.equal(JSON.stringify(voice.getConfig()).includes('test-key'), false);
  });

  test('voice cloud features fail closed without a process key or valid media', async () => {
    const voice = new VoiceService(null, { providerKey: '', fetchImpl: async () => { throw new Error('must not fetch'); } });
    assert.equal(voice.getConfig().cloudConfigured, false);
    await assert.rejects(
      voice.transcribe({ buffer: Buffer.from('audio'), mimeType: 'audio/webm' }),
      (error) => error.code === 'VOICE_PROVIDER_KEY_REQUIRED',
    );
    const configured = new VoiceService(null, { providerKey: 'test-key', fetchImpl: async () => { throw new Error('must not fetch'); } });
    await assert.rejects(
      configured.analyzeImage({ buffer: Buffer.alloc(0), mimeType: 'image/jpeg' }),
      (error) => error.code === 'VOICE_IMAGE_REQUIRED',
    );
  });

  test('voice provider failures are bounded and never expose the provider key', async () => {
    let timeoutDelay = 0;
    let requestSignal;
    const timedOut = new VoiceService(null, {
      providerKey: 'timeout-secret',
      fetchImpl: async (_url, options) => {
        requestSignal = options.signal;
        return new Promise(() => {});
      },
      setTimeoutFn: (callback, delay) => {
        timeoutDelay = delay;
        queueMicrotask(callback);
        return { unref() {} };
      },
      clearTimeoutFn: () => {},
    });
    await assert.rejects(
      timedOut.transcribe({ buffer: Buffer.from('audio'), mimeType: 'audio/webm' }),
      (error) => error.code === 'VOICE_PROVIDER_TIMEOUT' && !error.message.includes('timeout-secret'),
    );
    assert.equal(timeoutDelay, PROVIDER_TIMEOUT_MS);
    assert.equal(requestSignal.aborted, true);

    const rejected = new VoiceService(null, {
      providerKey: 'rejected-secret',
      fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'rejected-secret invalid' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    });
    await assert.rejects(
      rejected.analyzeImage({ buffer: Buffer.from('image'), mimeType: 'image/jpeg' }),
      (error) => error.code === 'VOICE_VISION_FAILED'
        && error.details.upstreamStatus === 401
        && !error.message.includes('rejected-secret'),
    );
  });
});
