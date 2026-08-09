import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ApiError, MEDIA_REQUEST_TIMEOUT_MS, XiaoNianApi } from '../../frontend/src/api/client.mjs';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('frontend API client', () => {
  test('binds browser fetch to the global receiver', async () => {
    function receiverSensitiveFetch() {
      assert.equal(this, globalThis);
      return Promise.resolve(jsonResponse({ ok: true }));
    }
    const client = new XiaoNianApi({ fetchImpl: receiverSensitiveFetch });
    assert.equal((await client.health()).ok, true);
  });

  test('uses only the relative XiaoNian backend seam', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true });
      },
    });
    await client.startOutput({ deviceId: 'virtual one', capability: 'strength', value: 10, durationMs: 500 });
    await client.stopAll();
    assert.deepEqual(calls.map((call) => call.url), ['/api/output/start', '/api/output/stop-all']);
    assert.equal(calls.some((call) => /5278|3000/.test(call.url)), false);
    assert.deepEqual(JSON.parse(calls[0].options.body), { deviceId: 'virtual one', capability: 'strength', value: 10, durationMs: 500 });
  });

  test('preserves structured backend failures', async () => {
    const client = new XiaoNianApi({
      fetchImpl: async () => jsonResponse({ ok: false, error: { code: 'WATCHDOG_BLOCKED', message: '设备保护已锁定', details: { failures: 2 } } }, 503),
    });
    await assert.rejects(
      client.startOutput({}),
      (error) => error instanceof ApiError
        && error.code === 'WATCHDOG_BLOCKED'
        && error.status === 503
        && error.details.failures === 2,
    );
  });

  test('invalid success bodies and network failures never become optimistic success', async () => {
    const invalid = new XiaoNianApi({ fetchImpl: async () => new Response('<html>wrong service</html>', { status: 200 }) });
    const offline = new XiaoNianApi({ fetchImpl: async () => { throw new Error('ECONNREFUSED'); } });
    await assert.rejects(invalid.health(), (error) => error.code === 'INVALID_RESPONSE');
    await assert.rejects(offline.health(), (error) => error.code === 'BACKEND_UNREACHABLE');
  });

  test('path parameters and queries are encoded', async () => {
    const urls = [];
    const client = new XiaoNianApi({ fetchImpl: async (url) => { urls.push(url); return jsonResponse({ ok: true }); } });
    await client.history('session/with spaces');
    await client.waveforms('舒缓 & pulse');
    assert.deepEqual(urls, ['/api/chat/history/session%2Fwith%20spaces', '/api/waveforms?q=%E8%88%92%E7%BC%93%20%26%20pulse']);
  });

  test('waveform authoring stays on the XiaoNian backend seam', async () => {
    const calls = [];
    const client = new XiaoNianApi({ fetchImpl: async (url, options) => { calls.push({ url, options }); return jsonResponse({ ok: true }); } });
    await client.draftWaveform({ prompt: 'soft pulse' });
    await client.importWaveforms({ waveforms: [{ name: 'draft', samples: [0, 20] }] });
    await client.importPulse({ name: 'demo', content: 'Dungeonlab+pulse:demo/0,25' });
    await client.recordWaveformFeedback('wave/form', { outcome: 'fit', rating: 5 });
    assert.deepEqual(calls.map((call) => call.url), [
      '/api/waveforms/draft',
      '/api/waveforms/import',
      '/api/waveforms/import-pulse',
      '/api/waveforms/wave%2Fform/feedback',
    ]);
    assert.ok(calls.every((call) => call.options.method === 'POST'));
  });

  test('waveform project preview uses plan-only relative routes and preserves logical bindings', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options = {}) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true });
      },
    });
    const project = { version: 'xiaonian.waveform-project.v1', durationMs: 100, tracks: [] };
    const bindings = [{ role: 'electrical.primary', profileId: 'ycy.ems.v2' }];

    await client.waveformProjectProfiles();
    await client.normalizeWaveformProject(project);
    await client.compileWaveformProject(project, bindings);

    assert.deepEqual(calls.map((call) => call.url), [
      '/api/waveform-projects/target-profiles',
      '/api/waveform-projects/normalize',
      '/api/waveform-projects/compile',
    ]);
    assert.equal(calls[0].options.method, 'GET');
    assert.deepEqual(JSON.parse(calls[1].options.body), { project });
    assert.deepEqual(JSON.parse(calls[2].options.body), { project, bindings });
    assert.doesNotMatch(calls[2].options.body, /execute|deviceId|targetId|bluetoothAddress|token|secret/i);
  });

  test('scene v2 virtual preview uses relative output-free routes and lease-scoped bodies', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options = {}) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true, run: { runId: 'run/one', leaseId: 'lease-one' } });
      },
    });
    const scene = { version: 'xiaonian.scene-project.v2', id: 'scene-one', deviceSlots: [], tracks: [] };

    await client.startSceneV2Preview(scene, { expectedSceneId: 'scene-one', revision: 'rev-one' });
    await client.sceneV2PreviewStatus('run/one');
    await client.advanceSceneV2Preview('run/one', 250, { leaseId: 'lease-one' });
    await client.stopSceneV2Preview('run/one', 'manual-stop', { leaseId: 'lease-one' });
    await client.disconnectSceneV2PreviewSlot('run/one', 'slot-one', 'preview-disconnect', { leaseId: 'lease-one' });

    assert.deepEqual(calls.map((call) => call.url), [
      '/api/scene-projects/v2/preview/start',
      '/api/scene-projects/v2/preview/run%2Fone',
      '/api/scene-projects/v2/preview/run%2Fone/advance',
      '/api/scene-projects/v2/preview/run%2Fone/stop',
      '/api/scene-projects/v2/preview/run%2Fone/disconnect',
    ]);
    assert.deepEqual(JSON.parse(calls[0].options.body), { scene, expectedSceneId: 'scene-one', revision: 'rev-one' });
    assert.deepEqual(JSON.parse(calls[2].options.body), { logicalAtMs: 250, leaseId: 'lease-one' });
    assert.deepEqual(JSON.parse(calls[3].options.body), { reason: 'manual-stop', leaseId: 'lease-one' });
    assert.deepEqual(JSON.parse(calls[4].options.body), { slotId: 'slot-one', reason: 'preview-disconnect', leaseId: 'lease-one' });
    assert.equal(calls.some((call) => /5278|3000|ws:|wss:|ble|mqtt/i.test(call.url)), false);
    assert.doesNotMatch(calls.map((call) => call.options.body || '').join('\n'), /execute|deviceId|targetId|bluetoothAddress|token|secret/i);
  });

  test('GDDZ YCY replay UI calls only relative XiaoNian backend routes', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options = {}) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true, recordings: [], playbackId: 'replay-1' });
      },
    });
    await client.ycyMappings();
    await client.importYcyRecording({ name: 'demo', events: [{ atMs: 0, speedRaw: 3 }, { atMs: 100, speedRaw: 0 }] });
    await client.playYcyRecording({ recordingId: 'rec/one', deviceId: 'ycy one', previewConfirmed: true });
    await client.stopYcyReplay('replay/one');

    assert.deepEqual(calls.map((call) => call.url), [
      '/api/gddz/ycy/mappings',
      '/api/gddz/ycy/recording/import',
      '/api/gddz/ycy/recording/play',
      '/api/gddz/ycy/replay/replay%2Fone/stop',
    ]);
    assert.equal(calls[0].options.method, 'GET');
    assert.ok(calls.slice(1).every((call) => call.options.method === 'POST'));
    assert.deepEqual(JSON.parse(calls[2].options.body), { recordingId: 'rec/one', deviceId: 'ycy one', previewConfirmed: true });
    assert.equal(calls.some((call) => /5278|3000|ws:|wss:|ble|mqtt/i.test(call.url)), false);
  });

  test('GDDZ YCY live audio uses only the one-time preview and relative session routes', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options = {}) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true });
      },
    });
    await client.createYcyAudioPreview({ deviceId: 'ycy one', channels: ['A', 'C'], writeHz: 10, maxDurationMs: 30_000 });
    await client.cancelYcyAudioPreview('preview/cancel', 'user-stop');
    await client.openYcyAudioFollow('preview/one');
    await client.updateYcyAudioFollow('session/one', { sequence: 1, rms: 0.25, sensitivity: 2 });
    await client.stopYcyAudioFollow('session/one', 'manual-stop');

    assert.deepEqual(calls.map((call) => call.url), [
      '/api/gddz/ycy/audio-follow/previews',
      '/api/gddz/ycy/audio-follow/previews/preview%2Fcancel/cancel',
      '/api/gddz/ycy/audio-follow/sessions',
      '/api/gddz/ycy/audio-follow/sessions/session%2Fone/samples',
      '/api/gddz/ycy/audio-follow/sessions/session%2Fone/stop',
    ]);
    assert.deepEqual(JSON.parse(calls[1].options.body), { reason: 'user-stop' });
    assert.deepEqual(JSON.parse(calls[2].options.body), { previewId: 'preview/one' });
    assert.equal(calls.every((call) => call.options.method === 'POST'), true);
    assert.equal(calls.some((call) => /5278|3000|ws:|wss:|ble|mqtt|token|secret/i.test(call.url)), false);
  });

  test('YCY stop preserves a confirmed incomplete global stop without weakening other failures', async () => {
    const incomplete = {
      ok: false,
      incomplete: true,
      preliminaryStop: { stopAllConfirmed: true },
    };
    const client = new XiaoNianApi({ fetchImpl: async () => jsonResponse(incomplete) });
    assert.deepEqual(await client.stopYcyAudioFollow('session-1'), incomplete);
    const laterFallback = {
      ok: false,
      incomplete: true,
      preliminaryStop: { ok: true },
      fallbackStop: { stopAllConfirmed: true },
    };
    const fallbackClient = new XiaoNianApi({ fetchImpl: async () => jsonResponse(laterFallback) });
    assert.deepEqual(await fallbackClient.stopYcyAudioFollow('session-2'), laterFallback);
    await assert.rejects(
      client.stopAll(),
      (error) => error instanceof ApiError && error.code === 'REQUEST_FAILED',
    );
  });

  test('GDDZ DG-Lab replay UI calls only relative XiaoNian backend routes', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options = {}) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true, playbackId: 'dg-play-1', durationMs: 800 });
      },
    });
    const pulse = { name: 'demo', channel: 'A', frames: [{ frequency: 25, intensity: 12 }] };

    await client.previewDglabPulse(pulse);
    await client.playDglabPulse({ pulse, deviceId: 'dg one', previewConfirmed: true });
    await client.stopDglabReplay('dg/replay one');

    assert.deepEqual(calls.map((call) => call.url), [
      '/api/gddz/dglab/pulse/preview',
      '/api/gddz/dglab/pulse/play',
      '/api/gddz/dglab/replay/dg%2Freplay%20one/stop',
    ]);
    assert.ok(calls.every((call) => call.options.method === 'POST'));
    assert.deepEqual(JSON.parse(calls[1].options.body), { pulse, deviceId: 'dg one', previewConfirmed: true });
    assert.equal(calls.some((call) => /5278|3000|ws:|wss:|ble|mqtt|token|secret/i.test(call.url)), false);
  });

  test('desktop game controls and read-only activity stay on relative backend routes', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true });
      },
    });

    await client.gameState();
    await client.gameContext();
    await client.startGame({ type: 'roulette', config: { rounds: 2 }, deviceId: 'virtual/one' });
    await client.adjustGame({ rounds: 3 });
    await client.triggerGame('reward', { marker: 'manual' });
    await client.stopGame();
    await client.logs(12);
    await client.audit('8 & recent');
    await client.provisionStatus();

    assert.deepEqual(calls.map((call) => call.url), [
      '/api/game/state',
      '/api/game/context',
      '/api/game/start',
      '/api/game/adjust',
      '/api/game/trigger',
      '/api/game/stop',
      '/api/logs?limit=12',
      '/api/audit?limit=8%20%26%20recent',
      '/api/provision/status',
    ]);
    assert.deepEqual(JSON.parse(calls[2].options.body), { type: 'roulette', config: { rounds: 2 }, deviceId: 'virtual/one' });
    assert.deepEqual(JSON.parse(calls[3].options.body), { config: { rounds: 3 } });
    assert.deepEqual(JSON.parse(calls[4].options.body), { event: 'reward', data: { marker: 'manual' } });
    assert.deepEqual(JSON.parse(calls[5].options.body), {});
    assert.ok(calls.slice(2, 6).every((call) => call.options.method === 'POST'));
    assert.equal(calls.some((call) => /5278|3000/.test(call.url)), false);
  });

  test('voice and vision send bounded raw blobs through relative backend routes', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true, text: '已识别' });
      },
    });
    const audio = new Blob(['audio-body'], { type: 'audio/webm;codecs=opus' });
    const image = new Blob(['image-body'], { type: 'image/jpeg' });

    await client.transcribeAudio(audio);
    await client.analyzeImage(image, '概括 当前&屏幕');

    assert.deepEqual(calls.map((call) => call.url), [
      '/api/voice/transcribe',
      '/api/voice/vision?prompt=%E6%A6%82%E6%8B%AC%20%E5%BD%93%E5%89%8D%26%E5%B1%8F%E5%B9%95',
    ]);
    assert.equal(calls[0].options.body, audio);
    assert.equal(calls[0].options.headers['Content-Type'], 'audio/webm');
    assert.equal(calls[1].options.body, image);
    assert.equal(calls[1].options.headers['Content-Type'], 'image/jpeg');
    assert.ok(calls.every((call) => call.options.signal instanceof AbortSignal));
    assert.ok(MEDIA_REQUEST_TIMEOUT_MS > 0 && MEDIA_REQUEST_TIMEOUT_MS <= 60000);
    assert.throws(() => client.transcribeAudio(image), /audio\/\*/);
    assert.throws(() => client.analyzeImage(new Blob([], { type: 'image/jpeg' })), /non-empty Blob/);
  });
});
