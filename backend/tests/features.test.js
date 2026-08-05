'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { DEEPSEEK_BASE_URL, DEEPSEEK_MODEL } = require('../services/xiaonianService');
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
  });
});
