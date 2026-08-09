'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { afterEach, describe, test } = require('node:test');
const { startBackend } = require('../index');
const { createGddzVirtualDglabDevice } = require('../services/deviceCapabilityContracts');
const { InMemoryControlPanelClient } = require('../services/inMemoryControlPanelClient');
const { SCENE_PROJECT_V2_VERSION } = require('../services/sceneProjectV2Schema');
const { MAX_IMAGE_BYTES } = require('../services/voiceService');
const { createTestRuntime, ycyDevice } = require('./helpers');

const backends = [];
afterEach(async () => Promise.all(backends.splice(0).map((backend) => backend.close('test-complete'))));

async function launch(options = {}) {
  const { runtime } = createTestRuntime(options);
  const backend = await startBackend({ runtime, port: 0 });
  backends.push(backend);
  return backend;
}

async function request(backend, path, options = {}) {
  const response = await fetch(`${backend.url}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  return { response, body: await response.json() };
}

function requestWithHost(backend, path, host) {
  const target = new URL(`${backend.url}${path}`);
  return new Promise((resolve, reject) => {
    const outgoing = http.request({
      hostname: target.hostname,
      port: target.port,
      path: target.pathname,
      method: 'GET',
      headers: { Host: host, Accept: 'application/json' },
    }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.on('end', () => resolve({ response, body: JSON.parse(body) }));
    });
    outgoing.on('error', reject);
    outgoing.end();
  });
}

function routeSceneV2(overrides = {}) {
  return {
    version: SCENE_PROJECT_V2_VERSION,
    name: '路由虚拟预演',
    totalDurationMs: 1200,
    deviceSlots: [
      { id: 'dg-1', label: 'DG-Lab V4 #1', profileId: 'dglab.coyote.v4', role: 'electrical-host', instanceIndex: 1 },
      { id: 'ycy-ems-1', label: 'YCY EMS V2 #1', profileId: 'ycy.ems.v2', role: 'electrical-host', instanceIndex: 1 },
      { id: 'cunzhi-1', label: 'CUNZHI01 #1', profileId: 'cunzhi01.v1', role: 'hybrid', instanceIndex: 1 },
    ],
    tracks: [
      {
        id: 'dg-a',
        name: 'DG-Lab A',
        kind: 'electrical',
        slotId: 'dg-1',
        endpointId: 'electrical.pulse',
        channel: 'A',
        clips: [{
          id: 'dg-a-clip',
          startMs: 0,
          durationMs: 600,
          loopCount: 2,
          points: [
            { atMs: 0, valuePercent: 35, frequencyHz: 25, pulseWidthUs: 50 },
            { atMs: 500, valuePercent: 20, frequencyHz: 30, pulseWidthUs: 60 },
          ],
        }],
      },
      {
        id: 'ycy-b',
        name: 'YCY B',
        kind: 'electrical',
        slotId: 'ycy-ems-1',
        endpointId: 'electrical.pulse',
        channel: 'B',
        clips: [{
          id: 'ycy-b-clip',
          startMs: 0,
          durationMs: 800,
          loopCount: 1,
          points: [
            { atMs: 0, valuePercent: 42, frequencyHz: 20, pulseWidthUs: 40 },
            { atMs: 700, valuePercent: 0, frequencyHz: 20, pulseWidthUs: 40 },
          ],
        }],
      },
      {
        id: 'cunzhi-m',
        name: 'CUNZHI01 M',
        kind: 'actuator',
        slotId: 'cunzhi-1',
        endpointId: 'vibration.power',
        channel: 'M',
        clips: [{
          id: 'cunzhi-m-clip',
          startMs: 100,
          durationMs: 700,
          loopCount: 1,
          events: [{ atMs: 0, durationMs: 300, valuePercent: 50 }],
        }],
      },
    ],
    policies: { disconnect: 'stop-scene' },
    ...overrides,
  };
}

describe('backend routes', () => {
  test('health and Tavern compatibility expose one backend state', async () => {
    const backend = await launch();
    const health = await request(backend, '/api/health');
    const tavern = await request(backend, '/api/tavern/status');
    assert.equal(health.response.status, 200);
    assert.equal(tavern.body.gatewayReachable, true);
    assert.equal(tavern.body.controllerHub.unrestricted, true);
  });

  test('read-only device snapshots degrade without browser-visible 503 when the main client is offline', async () => {
    const offlineClient = new InMemoryControlPanelClient({ devices: [] });
    offlineClient.listDevices = async () => {
      throw Object.assign(new Error('未找到兼容的主客户端'), {
        code: 'CONTROL_PANEL_NOT_FOUND',
        status: 503,
        details: { failures: [{ baseUrl: 'http://127.0.0.1:9', code: 'CONTROL_PANEL_UNREACHABLE' }] },
      });
    };
    const backend = await launch({ controlPanelClient: offlineClient });

    for (const path of ['/api/devices', '/api/tavern/devices']) {
      const result = await request(backend, path);
      assert.equal(result.response.status, 200);
      assert.equal(result.body.ok, true);
      assert.equal(result.body.gatewayReachable, false);
      assert.equal(result.body.error.code, 'CONTROL_PANEL_NOT_FOUND');
      assert.deepEqual(result.body.devices, []);
      assert.equal(JSON.stringify(result.body).includes('127.0.0.1:9'), false);
    }
  });

  test('device snapshot routes still expose unexpected backend defects instead of hiding them as offline', async () => {
    const defectiveClient = new InMemoryControlPanelClient({ devices: [] });
    defectiveClient.listDevices = async () => {
      throw new Error('summarizer exploded');
    };
    const backend = await launch({ controlPanelClient: defectiveClient });

    const result = await request(backend, '/api/devices');
    assert.equal(result.response.status, 500);
    assert.equal(result.body.ok, false);
    assert.equal(result.body.error.code, 'INTERNAL_ERROR');
  });

  test('latency diagnostics reports sanitized route percentiles', async () => {
    const backend = await launch();
    const health = await request(backend, '/api/health?token=must-not-store');
    assert.equal(health.response.status, 200);
    const privateSession = 'private-session-token-should-not-store';
    const history = await request(backend, `/api/chat/history/${privateSession}?token=must-not-store`);
    assert.equal(history.response.status, 200);

    const latency = await request(backend, '/api/diagnostics/latency?limit=5');
    assert.equal(latency.response.status, 200);
    assert.equal(latency.body.ok, true);
    assert.equal(latency.body.sampleCount >= 1, true);
    const healthSummary = latency.body.summaries.find((item) => item.name === 'http:GET /api/health');
    assert.equal(Boolean(healthSummary), true);
    assert.equal(healthSummary.count >= 1, true);
    assert.equal(Number.isFinite(healthSummary.p50Ms), true);
    assert.equal(Boolean(latency.body.summaries.find((item) => item.name === 'http:GET /api/chat/history/:sessionId')), true);
    const serialized = JSON.stringify(latency.body);
    assert.equal(serialized.includes('must-not-store'), false);
    assert.equal(serialized.includes('token='), false);
    assert.equal(serialized.includes(privateSession), false);
  });

  test('a quiet Tavern monitor stream flushes headers before the first device event', async () => {
    const backend = await launch();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 500);
    try {
      const response = await fetch(`${backend.url}/api/tavern/devices/motor-1/monitor-stream`, {
        headers: { Accept: 'text/event-stream' },
        signal: controller.signal,
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get('content-type'), /^text\/event-stream/);
      await response.body.cancel();
    } finally {
      clearTimeout(timer);
    }
  });

  test('local HTTP boundary rejects DNS rebinding, foreign origins, and simple-form mutations', async () => {
    const backend = await launch();
    const foreignHost = await requestWithHost(backend, '/api/health', 'attacker.example');
    assert.equal(foreignHost.response.statusCode, 421);
    assert.equal(foreignHost.body.error.code, 'LOCAL_HOST_REQUIRED');

    const foreignOrigin = await request(backend, '/api/autopilot/turn', {
      method: 'POST',
      headers: { Origin: 'https://attacker.example' },
      body: '{}',
    });
    assert.equal(foreignOrigin.response.status, 403);
    assert.equal(foreignOrigin.body.error.code, 'LOCAL_ORIGIN_REQUIRED');

    const simpleMutation = await request(backend, '/api/autopilot/turn', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{}',
    });
    assert.equal(simpleMutation.response.status, 415);
    assert.equal(simpleMutation.body.error.code, 'JSON_CONTENT_TYPE_REQUIRED');

    const localOrigin = await request(backend, '/api/autopilot/turn', {
      method: 'POST',
      headers: { Origin: 'http://localhost:8001' },
      body: '{}',
    });
    assert.equal(localOrigin.response.status, 200);
  });

  test('voice media routes accept only bounded raw audio and images on their exact paths', async () => {
    const backend = await launch();
    const received = [];
    backend.runtime.voice.transcribe = async (input) => {
      received.push({ kind: 'audio', ...input });
      return { ok: true, text: '转写成功' };
    };
    backend.runtime.voice.analyzeImage = async (input) => {
      received.push({ kind: 'image', ...input });
      return { ok: true, text: '画面成功' };
    };

    const audio = await fetch(`${backend.url}/api/voice/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'audio/webm', Origin: backend.url },
      body: Buffer.from('audio-body'),
    });
    const image = await fetch(`${backend.url}/api/voice/vision?prompt=${encodeURIComponent('概括当前屏幕')}`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg', Origin: backend.url },
      body: Buffer.from('image-body'),
    });
    const rejected = await fetch(`${backend.url}/api/voice/transcribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', Origin: backend.url },
      body: 'not audio',
    });
    const wrongRoute = await fetch(`${backend.url}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg', Origin: backend.url },
      body: Buffer.from('not-json'),
    });
    const oversized = await fetch(`${backend.url}/api/voice/vision`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg', Origin: backend.url },
      body: Buffer.alloc(MAX_IMAGE_BYTES + 1),
    });
    const secret = await request(backend, '/api/voice/config', {
      method: 'PUT',
      body: JSON.stringify({ groqApiKey: 'must-not-persist' }),
    });

    assert.equal(audio.status, 200);
    assert.equal((await audio.json()).text, '转写成功');
    assert.equal(image.status, 200);
    assert.equal((await image.json()).text, '画面成功');
    assert.equal(rejected.status, 415);
    assert.equal((await rejected.json()).error.code, 'MEDIA_CONTENT_TYPE_REQUIRED');
    assert.equal(wrongRoute.status, 415);
    assert.equal((await wrongRoute.json()).error.code, 'JSON_CONTENT_TYPE_REQUIRED');
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).error.code, 'VOICE_IMAGE_TOO_LARGE');
    assert.equal(secret.response.status, 400);
    assert.equal(secret.body.error.code, 'VOICE_PROVIDER_KEY_PERSISTENCE_DISABLED');
    assert.equal(received[0].mimeType, 'audio/webm');
    assert.equal(received[0].buffer.toString(), 'audio-body');
    assert.equal(received[1].mimeType, 'image/jpeg');
    assert.equal(received[1].prompt, '概括当前屏幕');
    assert.equal(received[1].buffer.toString(), 'image-body');
  });

  test('all provisioning entry points fail closed with the same code', async () => {
    const backend = await launch();
    const status = await request(backend, '/api/provision/status');
    assert.equal(status.response.status, 200);
    assert.deepEqual(status.body, {
      ok: true,
      available: false,
      owner: 'control-panel',
      code: 'PROVISION_NOT_AVAILABLE',
      message: '配网功能将在主客户端中提供',
    });
    for (const path of ['/api/provision/context', '/api/tavern/provision/devices', '/api/tavern/devices/probe-mqtt']) {
      const result = await request(backend, path, { method: path.endsWith('probe-mqtt') ? 'POST' : 'GET', body: path.endsWith('probe-mqtt') ? '{}' : undefined });
      assert.equal(result.response.status, 501);
      assert.equal(result.body.error.code, 'PROVISION_NOT_AVAILABLE');
    }
  });

  test('native desktop activity routes expose bounded audit entries', async () => {
    const backend = await launch();
    backend.runtime.audit.record({ kind: 'first-desktop-entry', ok: true });
    backend.runtime.audit.record({ kind: 'latest-desktop-entry', ok: false });

    const logs = await request(backend, '/api/logs?limit=1');
    const audit = await request(backend, '/api/audit?limit=2');

    assert.equal(logs.response.status, 200);
    assert.equal(logs.body.entries.length, 1);
    assert.equal(logs.body.entries[0].kind, 'latest-desktop-entry');
    assert.equal(audit.response.status, 200);
    assert.equal(audit.body.overall, 'informational');
    assert.deepEqual(audit.body.entries.map((entry) => entry.kind), ['latest-desktop-entry', 'first-desktop-entry']);
  });

  test('Tavern output goes through safety and automatic stop', async () => {
    const backend = await launch();
    const started = await request(backend, '/api/tavern/capability', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'motor-1', deviceCapability: 'strength', action: 'set', value: 11, durationMs: 50 }),
    });
    assert.equal(started.response.status, 200);
    assert.equal(started.body.value, 11);
    await new Promise((resolve) => setTimeout(resolve, 80));
    const devices = await request(backend, '/api/devices');
    assert.equal(devices.body.devices.find((row) => row.id === 'motor-1').data.power, 0);
  });

  test('passive autonomy trusts only the exact Tavern HUD source and still permits stop', async () => {
    const backend = await launch();
    backend.runtime.settings.save({ aiAutonomy: 'passive' });

    for (const source of [undefined, 'manual', 'sillytavern-hud, sillytavern-ai']) {
      const rejected = await request(backend, '/api/tavern/capability', {
        method: 'POST',
        headers: source ? { 'X-ST-Source': source } : {},
        body: JSON.stringify({ deviceId: 'motor-1', deviceCapability: 'strength', action: 'set', value: 11, durationMs: 50 }),
      });
      assert.equal(rejected.response.status, 403);
      assert.equal(rejected.body.error.code, 'AI_AUTONOMY_PASSIVE');
    }

    const command = await request(backend, '/api/tavern/command', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ deviceId: 'motor-1', deviceCapability: 'strength', value: 9, durationMs: 50 }),
    });
    const shock = await request(backend, '/api/tavern/shock', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ deviceId: 'shock-1', voltage: 3, durationMs: 50 }),
    });
    const capability = await request(backend, '/api/tavern/capability', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ deviceId: 'motor-1', deviceCapability: 'strength', action: 'set', value: 11, durationMs: 50 }),
    });
    assert.equal(command.response.status, 200);
    assert.equal(shock.response.status, 200);
    assert.equal(capability.response.status, 200);
    assert.deepEqual(
      backend.runtime.audit.list(20)
        .filter((entry) => entry.kind === 'output' && entry.ok === true)
        .map((entry) => entry.source),
      ['sillytavern-hud', 'sillytavern-hud', 'sillytavern-hud'],
    );

    const stopped = await request(backend, '/api/tavern/stop', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-ai' },
      body: JSON.stringify({ deviceId: 'motor-1', deviceCapability: 'strength' }),
    });
    assert.equal(stopped.response.status, 200);
  });

  test('Tavern AI games require active autonomy and an explicit device', async () => {
    const backend = await launch();
    backend.runtime.settings.save({ enabled: false });
    const disabled = await request(backend, '/api/tavern/game/start', {
      method: 'POST',
      body: JSON.stringify({ type: 'roulette', deviceId: 'motor-1' }),
    });
    assert.equal(disabled.response.status, 403);
    assert.equal(disabled.body.error.code, 'OUTPUT_DISABLED');

    backend.runtime.settings.save({ enabled: true });
    backend.runtime.settings.save({ aiAutonomy: 'passive' });
    const passive = await request(backend, '/api/tavern/game/start', {
      method: 'POST',
      body: JSON.stringify({ type: 'roulette', deviceId: 'motor-1' }),
    });
    assert.equal(passive.response.status, 403);
    assert.equal(passive.body.error.code, 'AI_AUTONOMY_PASSIVE');

    backend.runtime.settings.save({ aiAutonomy: 'active' });
    const missing = await request(backend, '/api/tavern/game/start', {
      method: 'POST',
      body: JSON.stringify({ type: 'roulette' }),
    });
    assert.equal(missing.response.status, 400);
    assert.equal(missing.body.error.code, 'GAME_DEVICE_REQUIRED');

    const started = await request(backend, '/api/tavern/game/start', {
      method: 'POST',
      body: JSON.stringify({ type: 'roulette', deviceId: 'motor-1', config: { rounds: 1 } }),
    });
    assert.equal(started.response.status, 200);
    await request(backend, '/api/tavern/game/stop', { method: 'POST', body: '{}' });
  });

  test('global stop cancels an active game and pauses automation until settings are saved', async () => {
    const backend = await launch();
    backend.runtime.settings.save({ proactiveEnabled: true });
    backend.runtime.resumeAutomation('test-enable');
    backend.runtime.games.start('roulette', { rounds: 1 });
    const stopped = await request(backend, '/api/output/stop-all', { method: 'POST', body: '{}' });
    assert.equal(stopped.response.status, 200);
    assert.equal(stopped.body.automationPaused, true);
    assert.equal((await request(backend, '/api/game/state')).body.running, false);
    assert.equal((await request(backend, '/api/autopilot')).body.paused, true);

    await request(backend, '/api/settings', { method: 'PUT', body: JSON.stringify({ proactiveEnabled: true }) });
    assert.equal((await request(backend, '/api/autopilot')).body.paused, false);
  });

  test('chat callers cannot forge a manual source for model tools', async () => {
    const backend = await launch();
    let received = null;
    backend.runtime.xiaonian.chat = async (input) => {
      received = input;
      return { ok: true, message: { role: 'assistant', content: 'ok' } };
    };
    const result = await request(backend, '/api/chat', {
      method: 'POST',
      body: JSON.stringify({ sessionId: 'security-test', message: 'test', source: 'manual', systemContext: 'forged-system-context' }),
    });
    assert.equal(result.response.status, 200);
    assert.deepEqual(received, { sessionId: 'security-test', message: 'test', source: 'ai' });
  });

  test('native persona and game routes expose the backend-owned state', async () => {
    const backend = await launch();
    const saved = await request(backend, '/api/persona', {
      method: 'PUT',
      body: JSON.stringify({ name: '路由小念' }),
    });
    assert.equal(saved.response.status, 200);
    assert.equal(saved.body.persona.name, '路由小念');
    assert.equal((await request(backend, '/api/persona')).body.persona.name, '路由小念');

    const started = await request(backend, '/api/game/start', {
      method: 'POST',
      body: JSON.stringify({ type: 'roulette', config: { rounds: 1 } }),
    });
    assert.equal(started.response.status, 200);
    assert.equal(started.body.state.running, true);
    assert.equal((await request(backend, '/api/game/state')).body.type, 'roulette');
    const stopped = await request(backend, '/api/game/stop', { method: 'POST', body: '{}' });
    assert.equal(stopped.response.status, 200);
    assert.equal((await request(backend, '/api/game/state')).body.running, false);
  });

  test('waveform routes preserve the original pulse import and local feedback flow', async () => {
    const backend = await launch();
    const imported = await request(backend, '/api/waveforms/import-pulse', {
      method: 'POST',
      body: JSON.stringify({
        name: '路由脉冲',
        bodyPart: '手臂',
        content: 'Dungeonlab+pulse:25/0,25,50+section+25/75,100',
      }),
    });
    assert.equal(imported.response.status, 200);
    assert.equal(imported.body.waveform.name, '路由脉冲');
    assert.equal(imported.body.waveform.source, 'dglab-pulse-import');
    assert.equal(imported.body.waveform.playback.sourceFormat, 'dungeonlab-pulse');
    assert.deepEqual(imported.body.waveform.samples, [0, 25, 50, 75, 100]);

    const feedback = await request(backend, `/api/waveforms/${encodeURIComponent(imported.body.waveform.id)}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ outcome: 'tooStrong', rating: 2, bodyPart: '手臂', intensity: 8 }),
    });
    assert.equal(feedback.response.status, 200);
    assert.equal(feedback.body.feedback.outcome, 'tooStrong');
    assert.equal(feedback.body.summary.count, 1);
    assert.equal(feedback.body.summary.tooStrong, 1);

    const invalid = await request(backend, '/api/waveforms/import-pulse', {
      method: 'POST',
      body: JSON.stringify({ name: '错误文件', content: 'not-a-pulse-file' }),
    });
    assert.equal(invalid.response.status, 400);
    assert.equal(invalid.body.error.code, 'WAVEFORM_PULSE_FORMAT_INVALID');
  });

  test('canonical waveform project routes expose plan-only cross-brand compilation', async () => {
    const backend = await launch();
    const project = {
      durationMs: 800,
      tracks: [{
        id: 'electrical-a',
        kind: 'electrical',
        role: 'electrical.primary',
        channel: 'A',
        clips: [{
          id: 'main',
          durationMs: 800,
          frames: [
            { atMs: 0, amplitudePercent: 0, frequencyHz: 25, pulseWidthUs: 20 },
            { atMs: 100, amplitudePercent: 50, frequencyHz: 30, pulseWidthUs: 40 },
          ],
        }],
      }],
    };

    const profiles = await request(backend, '/api/waveform-projects/target-profiles');
    assert.equal(profiles.response.status, 200);
    assert.equal(profiles.body.profiles.some((profile) => profile.id === 'ycy.ems.v2'), true);
    assert.equal(profiles.body.profiles.some((profile) => profile.id === 'ycy.cup.v1'), true);
    assert.equal(profiles.body.profiles.some((profile) => profile.id === 'ycy.enema.v1'), true);
    assert.equal(profiles.body.dispatch, 'metadata-only-no-device-write');

    const normalized = await request(backend, '/api/waveform-projects/normalize', {
      method: 'POST',
      body: JSON.stringify({ project }),
    });
    assert.equal(normalized.response.status, 200);
    assert.equal(normalized.body.project.timing.barDurationMs, 2000);
    assert.equal(normalized.body.project.tracks[0].clips[0].frames[0].pulseWidthMs, 0.02);

    const commandsBefore = backend.runtime.controlPanelClient.commands.length;
    const compiled = await request(backend, '/api/waveform-projects/compile', {
      method: 'POST',
      body: JSON.stringify({
        project,
        bindings: [{ role: 'electrical.primary', profileId: 'ycy.ems.v2' }],
      }),
    });
    assert.equal(compiled.response.status, 200);
    assert.equal(compiled.body.plan.status, 'full');
    assert.equal(compiled.body.plan.previewOnly, true);
    assert.equal(compiled.body.plan.executionReady, false);
    assert.equal(compiled.body.plan.barriers[0].requireFinalZeroReadback, true);
    assert.equal(backend.runtime.controlPanelClient.commands.length, commandsBefore);
    assert.doesNotMatch(JSON.stringify(compiled.body.plan), /deviceId|targetId|clientId|pairingCode|bluetoothAddress|bleAddress/i);

    const blocked = await request(backend, '/api/waveform-projects/compile', {
      method: 'POST',
      body: JSON.stringify({
        project,
        bindings: [{ role: 'electrical.primary', profileId: 'cunzhi01.first-party' }],
      }),
    });
    assert.equal(blocked.response.status, 200);
    assert.equal(blocked.body.plan.status, 'blocked');
    assert.equal(blocked.body.plan.totalActions, 0);
  });

  test('canonical waveform project routes reject discarded fields and physical identifiers', async () => {
    const backend = await launch();
    const project = {
      durationMs: 100,
      tracks: [{
        id: 'electrical-a', kind: 'electrical', role: 'electrical.primary', channel: 'A',
        clips: [{ id: 'main', durationMs: 100, frames: [{ atMs: 0, amplitudePercent: 1, frequencyHz: 25 }] }],
      }],
    };
    const discarded = await request(backend, '/api/waveform-projects/compile', {
      method: 'POST',
      body: JSON.stringify({ project, bindings: [{ role: 'electrical.primary', profileId: 'dglab.coyote.v4' }], execute: true }),
    });
    assert.equal(discarded.response.status, 400);
    assert.equal(discarded.body.error.code, 'WAVEFORM_PROJECT_COMPILE_FIELD_UNSUPPORTED');

    const identifier = await request(backend, '/api/waveform-projects/compile', {
      method: 'POST',
      body: JSON.stringify({ project, bindings: [{ role: 'electrical.primary', profileId: 'dglab.coyote.v4', deviceId: 'physical' }] }),
    });
    assert.equal(identifier.response.status, 400);
    assert.equal(identifier.body.error.code, 'WAVEFORM_PROJECT_SECRET_FIELD_REJECTED');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);
  });

  test('scene v2 preview routes advance and stop one virtual multi-device clock without control-panel dispatch', async () => {
    const backend = await launch();
    const commandsBefore = backend.runtime.controlPanelClient.commands.length;
    const scene = routeSceneV2();

    const started = await request(backend, '/api/scene-projects/v2/preview/start', {
      method: 'POST',
      body: JSON.stringify({ scene, expectedSceneId: undefined, revision: 'route-test' }),
    });
    assert.equal(started.response.status, 200);
    assert.equal(started.body.run.previewOnly, true);
    assert.equal(started.body.run.executionReady, false);
    assert.equal(started.body.run.dispatch, 'scene-v2-virtual-runner-no-device-write');
    assert.equal(started.body.run.outputTargets.length, 3);

    const advanced = await request(backend, `/api/scene-projects/v2/preview/${encodeURIComponent(started.body.run.runId)}/advance`, {
      method: 'POST',
      body: JSON.stringify({ logicalAtMs: 100, leaseId: started.body.run.leaseId }),
    });
    assert.equal(advanced.response.status, 200);
    assert.equal(advanced.body.run.logicalNowMs, 100);
    assert.equal(advanced.body.run.outputTargets.some((target) => target.slotId === 'dg-1' && target.active === true), true);

    const status = await request(backend, `/api/scene-projects/v2/preview/${encodeURIComponent(started.body.run.runId)}`);
    assert.equal(status.response.status, 200);
    assert.equal(status.body.run.status, 'running');

    const stopped = await request(backend, `/api/scene-projects/v2/preview/${encodeURIComponent(started.body.run.runId)}/stop`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'route-user-stop', leaseId: started.body.run.leaseId }),
    });
    assert.equal(stopped.response.status, 200);
    assert.equal(stopped.body.run.status, 'stopped');
    assert.equal(stopped.body.run.finalZeroAcknowledged, true);
    assert.equal(stopped.body.run.outputTargets.every((target) => target.zero === true && target.active === false), true);

    const second = await request(backend, '/api/scene-projects/v2/preview/start', {
      method: 'POST',
      body: JSON.stringify({ scene, revision: 'disconnect-route-test' }),
    });
    const disconnected = await request(backend, `/api/scene-projects/v2/preview/${encodeURIComponent(second.body.run.runId)}/disconnect`, {
      method: 'POST',
      body: JSON.stringify({ slotId: 'ycy-ems-1', reason: 'route-link-loss', leaseId: second.body.run.leaseId }),
    });
    assert.equal(disconnected.response.status, 200);
    assert.equal(disconnected.body.run.status, 'stopped');
    assert.deepEqual(disconnected.body.run.disconnectedSlots, ['ycy-ems-1']);
    assert.equal(disconnected.body.run.finalZeroAcknowledged, true);
    assert.equal(backend.runtime.controlPanelClient.commands.length, commandsBefore);
  });

  test('scene v2 preview routes reject command fields, identifiers, remote endpoints and stale leases', async () => {
    const backend = await launch();
    const scene = routeSceneV2();
    const commandsBefore = backend.runtime.controlPanelClient.commands.length;

    const unsupported = await request(backend, '/api/scene-projects/v2/preview/start', {
      method: 'POST',
      body: JSON.stringify({ scene, execute: true }),
    });
    assert.equal(unsupported.response.status, 400);
    assert.equal(unsupported.body.error.code, 'SCENE_V2_PREVIEW_START_FIELD_UNSUPPORTED');

    const identifier = await request(backend, '/api/scene-projects/v2/preview/start', {
      method: 'POST',
      body: JSON.stringify({ scene: { ...scene, deviceId: 'physical-device' } }),
    });
    assert.equal(identifier.response.status, 400);
    assert.equal(identifier.body.error.code, 'SCENE_V2_SECRET_FIELD_REJECTED');

    const remote = await request(backend, '/api/scene-projects/v2/preview/start', {
      method: 'POST',
      body: JSON.stringify({ scene: { ...scene, name: 'https://attacker.example/scene' } }),
    });
    assert.equal(remote.response.status, 400);
    assert.equal(remote.body.error.code, 'SCENE_V2_ENDPOINT_REJECTED');

    const started = await request(backend, '/api/scene-projects/v2/preview/start', {
      method: 'POST',
      body: JSON.stringify({ scene, revision: 'stale-route-test' }),
    });
    const badAdvanceField = await request(backend, `/api/scene-projects/v2/preview/${encodeURIComponent(started.body.run.runId)}/advance`, {
      method: 'POST',
      body: JSON.stringify({ logicalAtMs: 0, leaseId: started.body.run.leaseId, deviceId: 'physical' }),
    });
    assert.equal(badAdvanceField.response.status, 400);
    assert.equal(badAdvanceField.body.error.code, 'SCENE_V2_PREVIEW_ADVANCE_FIELD_UNSUPPORTED');

    const staleLease = await request(backend, `/api/scene-projects/v2/preview/${encodeURIComponent(started.body.run.runId)}/stop`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'wrong-lease', leaseId: 'stale-lease' }),
    });
    assert.equal(staleLease.response.status, 409);
    assert.equal(staleLease.body.error.code, 'SCENE_V2_RUNNER_LEASE_MISMATCH');
    assert.equal(backend.runtime.controlPanelClient.commands.length, commandsBefore);
  });

  test('GDDZ YCY routes map first-party features without sending device output', async () => {
    const backend = await launch();
    const before = backend.runtime.controlPanelClient.commands.length;

    const personality = await request(backend, '/api/gddz/ycy/personality/import', {
      method: 'POST',
      body: JSON.stringify({
        name: '路由 YCY 小念',
        description: '从第一方 YCY 控制器迁入的人格。',
        preferredPatterns: ['wave'],
      }),
    });
    assert.equal(personality.response.status, 200);
    assert.equal(personality.body.persona.name, '路由 YCY 小念');

    const pattern = await request(backend, '/api/gddz/ycy/pattern/import', {
      method: 'POST',
      body: JSON.stringify({ name: '路由 YCY wave', type: 'wave', speedPercent: 50, points: 12 }),
    });
    assert.equal(pattern.response.status, 200);
    assert.equal(pattern.body.waveform.source, 'ycy-controller-public-pattern');

    const voice = await request(backend, '/api/gddz/ycy/voice-climax', {
      method: 'POST',
      body: JSON.stringify({
        score: 51,
        threshold: 80,
        holdMs: 300,
        sustainMs: 400,
        dimensions: { volume: 51 },
      }),
    });
    assert.equal(voice.response.status, 200);
    assert.equal(voice.body.event.action, 'update');
    assert.equal(voice.body.event.dispatch, 'plan-only-no-device-write');

    const voiceSecret = await request(backend, '/api/gddz/ycy/voice-climax', {
      method: 'POST',
      body: JSON.stringify({ score: 99, apiKey: `sk-proj-${'abcdefghijklmnopqrstuvwxyz'}` }),
    });
    assert.equal(voiceSecret.response.status, 400);
    assert.equal(voiceSecret.body.error.code, 'YCY_SECRET_FIELD_REJECTED');

    const audio = await request(backend, '/api/gddz/ycy/audio-reactive', {
      method: 'POST',
      body: JSON.stringify({ rms: 0.5, channels: ['A'], writeHz: 30 }),
    });
    assert.equal(audio.response.status, 200);
    assert.equal(audio.body.event.input.writeHz, 20);
    assert.equal(audio.body.event.suggestedOutput.dispatch, 'requires-outputScheduler');

    const mappings = await request(backend, '/api/gddz/ycy/mappings');
    assert.equal(mappings.response.status, 200);
    assert.equal(mappings.body.personality.persona.name, '路由 YCY 小念');
    assert.equal(backend.runtime.controlPanelClient.commands.length, before);

    const secret = await request(backend, '/api/gddz/ycy/personality/import', {
      method: 'POST',
      body: JSON.stringify({ name: 'bad', apiKey: `sk-proj-${'abcdefghijklmnopqrstuvwxyz'}` }),
    });
    assert.equal(secret.response.status, 400);
    assert.equal(secret.body.error.code, 'YCY_SECRET_FIELD_REJECTED');
  });

  test('GDDZ YCY voice climax trigger executes runtime emergency stop', async () => {
    const backend = await launch({ devices: [ycyDevice()] });
    backend.runtime.settings.save({ ycyEnabled: true });
    await backend.runtime.outputScheduler.start({
      deviceId: 'ycy-1',
      capability: 'ycy.speed',
      channel: 'A',
      speedRaw: 12,
      durationMs: 1000,
      source: 'test-ycy-voice-climax',
    });
    assert.equal((await backend.runtime.controlPanelClient.getDevice('ycy-1')).data.speeds.A, 12);

    const voice = await request(backend, '/api/gddz/ycy/voice-climax', {
      method: 'POST',
      body: JSON.stringify({
        score: 91,
        threshold: 80,
        holdMs: 300,
        sustainMs: 400,
        dimensions: { volume: 91 },
      }),
    });
    assert.equal(voice.response.status, 200);
    assert.equal(voice.body.event.action, 'trigger');
    assert.equal(voice.body.event.dispatch, 'runtime.emergencyStop');
    assert.equal(voice.body.runtimeDispatch.type, 'emergency-stop');
    assert.equal(voice.body.runtimeDispatch.reason, 'ycy-voice-climax');
    assert.equal(voice.body.runtimeDispatch.result.automationPaused, true);

    const state = (await backend.runtime.controlPanelClient.getDevice('ycy-1')).data;
    assert.equal(state.speeds.A, 0);
    assert.equal(state.modes.A, 0);
    assert.equal(backend.runtime.controlPanelClient.commands.some((command) => command.kind === 'stop-all'), true);

    await backend.runtime.outputScheduler.start({
      deviceId: 'ycy-1',
      capability: 'ycy.speed',
      channel: 'B',
      speedRaw: 10,
      durationMs: 1000,
      source: 'test-ycy-voice-climax-tavern',
    });
    assert.equal((await backend.runtime.controlPanelClient.getDevice('ycy-1')).data.speeds.B, 10);
    const tavernVoice = await request(backend, '/api/tavern/gddz/ycy/voice-climax', {
      method: 'POST',
      body: JSON.stringify({ score: 95, threshold: 80, holdMs: 0, sustainMs: 0, dimensions: { urgency: 95 } }),
    });
    assert.equal(tavernVoice.response.status, 200);
    assert.equal(tavernVoice.body.event.dispatch, 'runtime.emergencyStop');
    assert.equal((await backend.runtime.controlPanelClient.getDevice('ycy-1')).data.speeds.B, 0);
  });

  test('legacy YCY audio-reactive analysis never trusts a client confirmation boolean for output', async () => {
    const backend = await launch({ devices: [ycyDevice('audio-ycy-1')] });
    backend.runtime.settings.save({ ycyEnabled: true });

    const noPreview = await request(backend, '/api/gddz/ycy/audio-reactive', {
      method: 'POST',
      body: JSON.stringify({ rms: 0.5, channels: ['A'], durationMs: 80 }),
    });
    assert.equal(noPreview.response.status, 200);
    assert.equal(noPreview.body.event.dispatch, 'plan-only-no-device-write');
    assert.equal(noPreview.body.runtimeDispatch.type, 'preview-required');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const noDevice = await request(backend, '/api/gddz/ycy/audio-reactive', {
      method: 'POST',
      body: JSON.stringify({ rms: 0.5, channels: ['A'], durationMs: 80, previewConfirmed: true }),
    });
    assert.equal(noDevice.response.status, 200);
    assert.equal(noDevice.body.runtimeDispatch.type, 'preview-required');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const zero = await request(backend, '/api/gddz/ycy/audio-reactive', {
      method: 'POST',
      body: JSON.stringify({ intensity: 0, channels: ['A'], durationMs: 80, previewConfirmed: true, deviceId: 'audio-ycy-1' }),
    });
    assert.equal(zero.response.status, 200);
    assert.equal(zero.body.runtimeDispatch.type, 'observe-only');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const secret = await request(backend, '/api/gddz/ycy/audio-reactive', {
      method: 'POST',
      body: JSON.stringify({ intensity: 80, channels: ['A'], previewConfirmed: true, deviceId: 'audio-ycy-1', apiKey: `sk-proj-${'abcdefghijklmnopqrstuvwxyz'}` }),
    });
    assert.equal(secret.response.status, 400);
    assert.equal(secret.body.error.code, 'YCY_SECRET_FIELD_REJECTED');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const forged = await request(backend, '/api/gddz/ycy/audio-reactive', {
      method: 'POST',
      body: JSON.stringify({ intensity: 50, channels: ['A', 'B'], durationMs: 80, previewConfirmed: true, deviceId: 'audio-ycy-1' }),
    });
    assert.equal(forged.response.status, 200);
    assert.equal(forged.body.event.dispatch, 'plan-only-no-device-write');
    assert.equal(forged.body.runtimeDispatch.type, 'preview-required');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);
    const state = (await backend.runtime.controlPanelClient.getDevice('audio-ycy-1')).data;
    assert.equal(state.speeds.A, 0);
    assert.equal(state.speeds.B, 0);
  });

  test('desktop YCY live audio routes require preview, reject replay and stop virtual channels at zero', async () => {
    const backend = await launch({ devices: [ycyDevice('live-audio-ycy')] });
    backend.runtime.settings.save({ ycyEnabled: true, ycySpeedRawMax: 20, cooldownMs: 0 });

    const noPreview = await request(backend, '/api/gddz/ycy/audio-follow/sessions', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    assert.equal(noPreview.response.status, 409);
    assert.equal(noPreview.body.error.code, 'YCY_AUDIO_PREVIEW_REQUIRED');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const preview = await request(backend, '/api/gddz/ycy/audio-follow/previews', {
      method: 'POST',
      body: JSON.stringify({
        deviceId: 'live-audio-ycy',
        channels: ['A', 'B', 'C'],
        writeHz: 10,
        maxDurationMs: 10_000,
      }),
    });
    assert.equal(preview.response.status, 200);
    assert.deepEqual(preview.body.preview.channels, ['A', 'B', 'C']);
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0, 'preview grant must not output');

    const cancelledPreview = await request(backend, '/api/gddz/ycy/audio-follow/previews', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'live-audio-ycy', channels: ['A'], writeHz: 10, maxDurationMs: 10_000 }),
    });
    const cancelled = await request(backend, `/api/gddz/ycy/audio-follow/previews/${encodeURIComponent(cancelledPreview.body.preview.previewId)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'route-preview-cancel' }),
    });
    assert.equal(cancelled.response.status, 200);
    assert.equal(cancelled.body.cancelled, true);
    const cancelledOpen = await request(backend, '/api/gddz/ycy/audio-follow/sessions', {
      method: 'POST',
      body: JSON.stringify({ previewId: cancelledPreview.body.preview.previewId }),
    });
    assert.equal(cancelledOpen.response.status, 409);
    assert.equal(cancelledOpen.body.error.code, 'YCY_AUDIO_PREVIEW_INVALID');

    const opened = await request(backend, '/api/gddz/ycy/audio-follow/sessions', {
      method: 'POST',
      body: JSON.stringify({ previewId: preview.body.preview.previewId }),
    });
    assert.equal(opened.response.status, 200);
    assert.equal(opened.body.session.channels.join(','), 'A,B,C');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0, 'session creation must not output');
    const sessionId = opened.body.session.sessionId;

    const reusedPreview = await request(backend, '/api/gddz/ycy/audio-follow/sessions', {
      method: 'POST',
      body: JSON.stringify({ previewId: preview.body.preview.previewId }),
    });
    assert.equal(reusedPreview.response.status, 409);
    assert.equal(reusedPreview.body.error.code, 'YCY_AUDIO_PREVIEW_INVALID');

    const poisoned = await request(backend, `/api/gddz/ycy/audio-follow/sessions/${sessionId}/samples`, {
      method: 'POST',
      body: JSON.stringify({ sequence: Number.MAX_SAFE_INTEGER, intensity: 40, unsupported: true }),
    });
    assert.equal(poisoned.response.status, 400);
    assert.equal(poisoned.body.error.code, 'YCY_AUDIO_SAMPLE_FIELD_UNSUPPORTED');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const sample = await request(backend, `/api/gddz/ycy/audio-follow/sessions/${sessionId}/samples`, {
      method: 'POST',
      body: JSON.stringify({ sequence: 1, intensity: 100 }),
    });
    assert.equal(sample.response.status, 200);
    assert.equal(sample.body.runtimeDispatch.speedRaw, 20);
    const active = await backend.runtime.controlPanelClient.getDevice('live-audio-ycy');
    assert.deepEqual({ A: active.data.speeds.A, B: active.data.speeds.B, C: active.data.speeds.C }, { A: 20, B: 20, C: 20 });

    const replayed = await request(backend, `/api/gddz/ycy/audio-follow/sessions/${sessionId}/samples`, {
      method: 'POST',
      body: JSON.stringify({ sequence: 1, intensity: 30 }),
    });
    assert.equal(replayed.response.status, 409);
    assert.equal(replayed.body.error.code, 'YCY_AUDIO_SAMPLE_REPLAYED');

    await new Promise((resolve) => setTimeout(resolve, 110));
    const secret = await request(backend, `/api/gddz/ycy/audio-follow/sessions/${sessionId}/samples`, {
      method: 'POST',
      body: JSON.stringify({ sequence: 2, intensity: 30, apiKey: `sk-proj-${'abcdefghijklmnopqrstuvwxyz'}` }),
    });
    assert.equal(secret.response.status, 400);
    assert.equal(secret.body.error.code, 'YCY_SECRET_FIELD_REJECTED');

    const stopped = await request(backend, `/api/gddz/ycy/audio-follow/sessions/${sessionId}/stop`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'route-test-stop' }),
    });
    assert.equal(stopped.response.status, 200);
    const safe = await backend.runtime.controlPanelClient.getDevice('live-audio-ycy');
    assert.deepEqual({ A: safe.data.speeds.A, B: safe.data.speeds.B, C: safe.data.speeds.C }, { A: 0, B: 0, C: 0 });
  });

  test('YCY sample HTTP admission rejects a flood before repeated audio mapping', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice('flood-ycy')] });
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
    const backend = await launch({ controlPanelClient: client });
    backend.runtime.settings.save({ ycyEnabled: true, ycySpeedRawMax: 20, cooldownMs: 0 });
    let mappedSamples = 0;
    const originalMap = backend.runtime.ycyFeatures.mapAudioReactive.bind(backend.runtime.ycyFeatures);
    backend.runtime.ycyFeatures.mapAudioReactive = (...args) => {
      mappedSamples += 1;
      return originalMap(...args);
    };

    const preview = await request(backend, '/api/gddz/ycy/audio-follow/previews', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'flood-ycy', channels: ['A'], writeHz: 20, maxDurationMs: 10_000 }),
    });
    const opened = await request(backend, '/api/gddz/ycy/audio-follow/sessions', {
      method: 'POST',
      body: JSON.stringify({ previewId: preview.body.preview.previewId }),
    });
    const sessionId = opened.body.session.sessionId;
    const first = request(backend, `/api/gddz/ycy/audio-follow/sessions/${sessionId}/samples`, {
      method: 'POST',
      body: JSON.stringify({ sequence: 1, rms: 0.5 }),
    });
    await writeStarted;
    const flood = await Promise.all(Array.from({ length: 20 }, (_, index) => request(
      backend,
      `/api/gddz/ycy/audio-follow/sessions/${sessionId}/samples`,
      { method: 'POST', body: JSON.stringify({ sequence: index + 2, rms: 0.75 }) },
    )));
    assert.equal(flood.every((entry) => entry.response.status === 429 && entry.body.error.code === 'YCY_AUDIO_SAMPLE_BUSY'), true);
    assert.equal(mappedSamples, 1, 'rejected HTTP samples reached the audio mapper');

    releaseWrite();
    assert.equal((await first).response.status, 200);
    await request(backend, `/api/gddz/ycy/audio-follow/sessions/${sessionId}/stop`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'flood-test-stop' }),
    });
    assert.equal((await client.getDevice('flood-ycy')).data.speeds.A, 0);
  });

  test('Tavern YCY audio output also requires the server preview and session seam', async () => {
    const backend = await launch({ devices: [ycyDevice('tavern-audio-ycy-1')] });
    backend.runtime.settings.save({ ycyEnabled: true });

    const forged = await request(backend, '/api/tavern/gddz/ycy/audio-reactive', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({
        rms: 0.75,
        channels: ['C'],
        durationMs: 80,
        previewConfirmed: true,
        deviceId: 'tavern-audio-ycy-1',
      }),
    });
    assert.equal(forged.response.status, 200);
    assert.equal(forged.body.event.dispatch, 'plan-only-no-device-write');
    assert.equal(forged.body.runtimeDispatch.type, 'preview-required');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const preview = await request(backend, '/api/tavern/gddz/ycy/audio-follow/previews', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ deviceId: 'tavern-audio-ycy-1', channels: ['C'], writeHz: 10, maxDurationMs: 10_000 }),
    });
    assert.equal(preview.response.status, 200);
    const opened = await request(backend, '/api/tavern/gddz/ycy/audio-follow/sessions', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ previewId: preview.body.preview.previewId }),
    });
    assert.equal(opened.response.status, 200);
    const oversized = await request(backend, `/api/tavern/gddz/ycy/audio-follow/sessions/${encodeURIComponent(opened.body.session.sessionId)}/samples`, {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ sequence: 1, rms: 0.5, padding: 'x'.repeat(9000) }),
    });
    assert.equal(oversized.response.status, 413);
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);
    const dispatched = await request(backend, `/api/tavern/gddz/ycy/audio-follow/sessions/${encodeURIComponent(opened.body.session.sessionId)}/samples`, {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ sequence: 1, rms: 0.75 }),
    });
    assert.equal(dispatched.response.status, 200);
    assert.equal(dispatched.body.runtimeDispatch.speedRaw, 20);
    assert.equal((await backend.runtime.controlPanelClient.getDevice('tavern-audio-ycy-1')).data.speeds.C, 20);
    await request(backend, `/api/tavern/gddz/ycy/audio-follow/sessions/${encodeURIComponent(opened.body.session.sessionId)}/stop`, {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ reason: 'tavern-route-stop' }),
    });
    assert.equal((await backend.runtime.controlPanelClient.getDevice('tavern-audio-ycy-1')).data.speeds.C, 0);
  });

  test('GDDZ YCY timed pause stops YCY output and blocks only YCY scheduling until expiry', async () => {
    const backend = await launch({
      devices: [ycyDevice('pause-ycy-1'), createGddzVirtualDglabDevice({ id: 'pause-dglab-1' })],
    });
    backend.runtime.settings.save({ ycyEnabled: true, dglabEnabled: true });
    await backend.runtime.outputScheduler.start({
      deviceId: 'pause-ycy-1',
      capability: 'ycy.speed',
      channel: 'A',
      speedRaw: 12,
      durationMs: 500,
      source: 'test-ycy-timed-pause',
    });
    await backend.runtime.outputScheduler.start({
      deviceId: 'pause-ycy-1',
      capability: 'ycy.mode',
      channel: 'B',
      mode: 3,
      durationMs: 500,
      source: 'test-ycy-timed-pause',
    });
    assert.equal((await backend.runtime.controlPanelClient.getDevice('pause-ycy-1')).data.speeds.A, 12);
    assert.equal((await backend.runtime.controlPanelClient.getDevice('pause-ycy-1')).data.modes.B, 3);

    const secret = await request(backend, '/api/gddz/ycy/pause', {
      method: 'POST',
      body: JSON.stringify({ durationMs: 80, deviceId: 'pause-ycy-1', apiKey: `sk-proj-${'abcdefghijklmnopqrstuvwxyz'}` }),
    });
    assert.equal(secret.response.status, 400);
    assert.equal(secret.body.error.code, 'YCY_SECRET_FIELD_REJECTED');
    assert.equal((await backend.runtime.controlPanelClient.getDevice('pause-ycy-1')).data.speeds.A, 12);

    const paused = await request(backend, '/api/gddz/ycy/pause', {
      method: 'POST',
      body: JSON.stringify({ durationMs: 100, deviceId: 'pause-ycy-1', reason: 'test-ycy-pause' }),
    });
    assert.equal(paused.response.status, 200);
    assert.equal(paused.body.pause.paused, true);
    assert.equal(paused.body.pause.reason, 'test-ycy-pause');
    const stopped = (await backend.runtime.controlPanelClient.getDevice('pause-ycy-1')).data;
    assert.equal(stopped.speeds.A, 0);
    assert.equal(stopped.modes.B, 0);

    const blocked = await request(backend, '/api/output/start', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'pause-ycy-1', capability: 'ycy.speed', channel: 'A', speedRaw: 10, durationMs: 80 }),
    });
    assert.equal(blocked.response.status, 403);
    assert.equal(blocked.body.error.code, 'YCY_TEMPORARY_PAUSE_ACTIVE');
    assert.equal((await backend.runtime.controlPanelClient.getDevice('pause-ycy-1')).data.speeds.A, 0);

    const dglab = await backend.runtime.outputScheduler.start({
      deviceId: 'pause-dglab-1',
      capability: 'dglab.intensity',
      channel: 'A',
      value: 30,
      durationMs: 80,
      source: 'test-dglab-during-ycy-pause',
    });
    assert.equal(dglab.ok, true);
    assert.equal((await backend.runtime.controlPanelClient.getDevice('pause-dglab-1')).data.strengths.A, 30);

    await new Promise((resolve) => setTimeout(resolve, 130));
    const afterExpiry = await request(backend, '/api/output/start', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'pause-ycy-1', capability: 'ycy.speed', channel: 'A', speedRaw: 10, durationMs: 80 }),
    });
    assert.equal(afterExpiry.response.status, 200);
    assert.equal((await backend.runtime.controlPanelClient.getDevice('pause-ycy-1')).data.speeds.A, 10);
  });

  test('Tavern YCY timed pause shares the gate and expiry never bypasses revoked settings', async () => {
    const backend = await launch({ devices: [ycyDevice('tavern-pause-ycy-1')] });
    backend.runtime.settings.save({ ycyEnabled: true });

    const paused = await request(backend, '/api/tavern/gddz/ycy/pause', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ durationMs: 70, deviceId: 'tavern-pause-ycy-1', stopDuration: 0.07 }),
    });
    assert.equal(paused.response.status, 200);
    assert.equal(paused.body.pause.paused, true);

    const blocked = await request(backend, '/api/tavern/gddz/ycy/audio-follow/previews', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ deviceId: 'tavern-pause-ycy-1', channels: ['A'], writeHz: 10, maxDurationMs: 1000 }),
    });
    assert.equal(blocked.response.status, 403);
    assert.equal(blocked.body.error.code, 'YCY_TEMPORARY_PAUSE_ACTIVE');

    backend.runtime.settings.save({ ycyEnabled: false });
    await new Promise((resolve) => setTimeout(resolve, 100));
    const stillDisabled = await request(backend, '/api/tavern/gddz/ycy/audio-follow/previews', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ deviceId: 'tavern-pause-ycy-1', channels: ['A'], writeHz: 10, maxDurationMs: 1000 }),
    });
    assert.equal(stillDisabled.response.status, 403);
    assert.equal(stillDisabled.body.error.code, 'YCY_DISABLED');
    assert.equal((await backend.runtime.controlPanelClient.getDevice('tavern-pause-ycy-1')).data.speeds.A, 0);
  });

  test('GDDZ YCY timed pause escalates to global stop-all if YCY stop fails', async () => {
    const backend = await launch({ devices: [ycyDevice('pause-failure-ycy-1')] });
    backend.runtime.settings.save({ ycyEnabled: true });
    await backend.runtime.outputScheduler.start({
      deviceId: 'pause-failure-ycy-1',
      capability: 'ycy.speed',
      channel: 'A',
      speedRaw: 12,
      durationMs: 500,
      source: 'test-ycy-pause-failure',
    });
    const originalInvoke = backend.runtime.controlPanelClient.invokeCapability.bind(backend.runtime.controlPanelClient);
    let rejected = false;
    backend.runtime.controlPanelClient.invokeCapability = async (deviceId, capability, action, input) => {
      if (capability === 'ycy.stopAll' && rejected === false) {
        rejected = true;
        throw Object.assign(new Error('simulated ycy stop failure'), { code: 'TEST_YCY_STOP_REJECTED', status: 503 });
      }
      return originalInvoke(deviceId, capability, action, input);
    };

    const paused = await request(backend, '/api/gddz/ycy/pause', {
      method: 'POST',
      body: JSON.stringify({ durationMs: 100, deviceId: 'pause-failure-ycy-1', reason: 'test-ycy-stop-failed' }),
    });
    assert.equal(paused.response.status, 503);
    assert.equal(paused.body.error.code, 'TEST_YCY_STOP_REJECTED');
    assert.equal(backend.runtime.controlPanelClient.commands.some((command) => command.kind === 'stop-all'), true);
    assert.equal((await backend.runtime.controlPanelClient.getDevice('pause-failure-ycy-1')).data.speeds.A, 0);
  });

  test('GDDZ YCY timed pause status is visible through native and Tavern status payloads', async () => {
    const backend = await launch({ devices: [ycyDevice('pause-status-ycy-1')] });
    backend.runtime.settings.save({ ycyEnabled: true });

    const paused = await request(backend, '/api/gddz/ycy/pause', {
      method: 'POST',
      body: JSON.stringify({ durationMs: 70, deviceId: 'pause-status-ycy-1', reason: 'status-test-pause' }),
    });
    assert.equal(paused.response.status, 200);

    const health = await request(backend, '/api/health');
    const tavern = await request(backend, '/api/tavern/status');
    for (const body of [health.body, tavern.body]) {
      assert.equal(body.ycyPause.paused, true);
      assert.equal(body.ycyPause.reason, 'status-test-pause');
      assert.equal(body.ycyPause.remainingMs > 0, true);
      assert.match(body.ycyPause.pauseUntil, /^\d{4}-\d{2}-\d{2}T/);
      assert.equal(JSON.stringify(body.ycyPause).includes('pause-status-ycy-1'), false);
      assert.equal(Object.hasOwn(body, 'ycyEnabled'), true);
      assert.equal(Object.hasOwn(body, 'watchdog'), true);
    }

    await new Promise((resolve) => setTimeout(resolve, 90));
    const expired = await request(backend, '/api/tavern/status');
    assert.equal(expired.body.ycyPause.paused, false);
    assert.equal(expired.body.ycyPause.remainingMs, 0);
  });

  test('GDDZ YCY recording replay route requires preview confirmation and uses the scheduler', async () => {
    const backend = await launch({ devices: [ycyDevice('route-ycy-1')] });
    const imported = await request(backend, '/api/gddz/ycy/recording/import', {
      method: 'POST',
      body: JSON.stringify({
        name: '路由 YCY 回放',
        events: [
          { atMs: 0, channel: 'A', speedRaw: 10 },
          { atMs: 80, channel: 'A', speedRaw: 0 },
        ],
      }),
    });
    assert.equal(imported.response.status, 200);
    assert.equal(imported.body.recording.dispatch, 'replay-plan-only');

    const noPreview = await request(backend, '/api/gddz/ycy/recording/play', {
      method: 'POST',
      body: JSON.stringify({ recordingId: imported.body.recording.id, deviceId: 'route-ycy-1' }),
    });
    assert.equal(noPreview.response.status, 403);
    assert.equal(noPreview.body.error.code, 'REPLAY_PREVIEW_REQUIRED');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    backend.runtime.settings.save({ ycyEnabled: true });
    const played = await request(backend, '/api/gddz/ycy/recording/play', {
      method: 'POST',
      body: JSON.stringify({ recordingId: imported.body.recording.id, deviceId: 'route-ycy-1', previewConfirmed: true }),
    });
    assert.equal(played.response.status, 200);
    assert.equal(played.body.dispatch, 'outputScheduler-confirmed-preview');
    assert.equal(backend.runtime.controlPanelClient.commands[0].kind, 'watchdog-heartbeat');
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.speeds.A, 10);

    await new Promise((resolve) => setTimeout(resolve, 140));
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.speeds.A, 0);

    const rejected = await request(backend, '/api/gddz/ycy/recording/play', {
      method: 'POST',
      body: JSON.stringify({ recordingId: imported.body.recording.id, deviceId: 'route-ycy-1', previewConfirmed: true, actions: [] }),
    });
    assert.equal(rejected.response.status, 400);
    assert.equal(rejected.body.error.code, 'REPLAY_PLAYER_FIELD_UNSUPPORTED');
  });

  test('Tavern HUD can import, confirm and stop first-party YCY replay through the thin proxy seam', async () => {
    const backend = await launch({ devices: [ycyDevice('tavern-ycy-1')] });
    const status = await request(backend, '/api/tavern/status');
    assert.equal(status.response.status, 200);
    assert.equal(Object.hasOwn(status.body, 'ycyEnabled'), true);

    const enabled = await request(backend, '/api/tavern/settings', {
      method: 'POST',
      body: JSON.stringify({ ycyEnabled: true }),
    });
    assert.equal(enabled.response.status, 200);
    assert.equal(enabled.body.settings.ycyEnabled, true);

    const imported = await request(backend, '/api/tavern/gddz/ycy/recording/import', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({
        name: '酒馆 YCY 回放',
        events: [
          { atMs: 0, channel: 'A', speedRaw: 10, durationMs: 200 },
          { atMs: 260, channel: 'A', speedRaw: 0 },
        ],
      }),
    });
    assert.equal(imported.response.status, 200);
    assert.equal(imported.body.compiledReplay.requiresUserPreview, true);

    const noPreview = await request(backend, '/api/tavern/gddz/ycy/recording/play', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ recordingId: imported.body.recording.id, deviceId: 'tavern-ycy-1' }),
    });
    assert.equal(noPreview.response.status, 403);
    assert.equal(noPreview.body.error.code, 'REPLAY_PREVIEW_REQUIRED');

    const played = await request(backend, '/api/tavern/gddz/ycy/recording/play', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ recordingId: imported.body.recording.id, deviceId: 'tavern-ycy-1', previewConfirmed: true }),
    });
    assert.equal(played.response.status, 200);
    assert.equal(played.body.dispatch, 'outputScheduler-confirmed-preview');
    assert.equal((await request(backend, '/api/tavern/devices')).body.devices[0].data.speeds.A, 10);

    const stopped = await request(backend, `/api/tavern/gddz/ycy/replay/${encodeURIComponent(played.body.playbackId)}/stop`, {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ reason: 'test-stop' }),
    });
    assert.equal(stopped.response.status, 200);
    assert.equal((await request(backend, '/api/tavern/devices')).body.devices[0].data.speeds.A, 0);
  });

  test('reducing YCY safety settings cancels pending replay actions and stops active output', async () => {
    const backend = await launch({ devices: [ycyDevice('settings-ycy-1')] });
    backend.runtime.settings.save({ ycyEnabled: true });

    const played = await request(backend, '/api/gddz/ycy/recording/play', {
      method: 'POST',
      body: JSON.stringify({
        deviceId: 'settings-ycy-1',
        previewConfirmed: true,
        durationMs: 400,
        events: [
          { atMs: 0, channel: 'A', speedRaw: 10, durationMs: 300 },
          { atMs: 120, channel: 'B', speedRaw: 10, durationMs: 80 },
        ],
      }),
    });
    assert.equal(played.response.status, 200);
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.speeds.A, 10);

    const reduced = await request(backend, '/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ ycyEnabled: false }),
    });
    assert.equal(reduced.response.status, 200);
    assert.equal(reduced.body.stopped.ok, true);
    await new Promise((resolve) => setTimeout(resolve, 170));

    const state = (await request(backend, '/api/devices')).body.devices[0].data;
    assert.equal(state.speeds.A, 0);
    assert.equal(state.speeds.B, 0);
    assert.equal(backend.runtime.controlPanelClient.commands.some((command) => command.capability === 'ycy.speed' && command.input.channel === 'B'), false);
  });

  test('GDDZ DG-Lab pulse replay route requires preview confirmation and uses the scheduler', async () => {
    const backend = await launch({ devices: [createGddzVirtualDglabDevice({ id: 'route-dglab-1' })] });
    const pulse = {
      name: '路由 DG-Lab pulse',
      channel: 'B',
      frames: [{ frequency: 10, intensity: 20 }, { frequency: 120, intensity: 80 }],
      durationMs: 140,
      version: 3,
    };

    const preview = await request(backend, '/api/gddz/dglab/pulse/preview', {
      method: 'POST',
      body: JSON.stringify(pulse),
    });
    assert.equal(preview.response.status, 200);
    assert.equal(preview.body.brand, 'DG-Lab');
    assert.equal(preview.body.dispatch, 'plan-only-no-device-write');
    assert.equal(preview.body.requiresUserPreview, true);
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const noPreview = await request(backend, '/api/gddz/dglab/pulse/play', {
      method: 'POST',
      body: JSON.stringify({ ...pulse, deviceId: 'route-dglab-1' }),
    });
    assert.equal(noPreview.response.status, 403);
    assert.equal(noPreview.body.error.code, 'REPLAY_PREVIEW_REQUIRED');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const unsupportedField = await request(backend, '/api/gddz/dglab/pulse/play', {
      method: 'POST',
      body: JSON.stringify({ ...pulse, previewConfirmed: true, deviceId: 'route-dglab-1', [`target${'Id'}`]: 'must-not-play' }),
    });
    assert.equal(unsupportedField.response.status, 400);
    assert.equal(unsupportedField.body.error.code, 'REPLAY_PLAYER_FIELD_UNSUPPORTED');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    backend.runtime.settings.save({ dglabEnabled: true });
    const played = await request(backend, '/api/gddz/dglab/pulse/play', {
      method: 'POST',
      body: JSON.stringify({ ...pulse, deviceId: 'route-dglab-1', previewConfirmed: true }),
    });
    assert.equal(played.response.status, 200);
    assert.equal(played.body.dispatch, 'outputScheduler-confirmed-preview');
    assert.equal(backend.runtime.controlPanelClient.commands[0].kind, 'watchdog-heartbeat');
    assert.equal(backend.runtime.controlPanelClient.commands[1].capability, 'dglab.pulse');
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.pulses.B.running, true);

    const stopped = await request(backend, `/api/gddz/dglab/replay/${encodeURIComponent(played.body.playbackId)}/stop`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'route-test-stop' }),
    });
    assert.equal(stopped.response.status, 200);
    const state = (await request(backend, '/api/devices')).body.devices[0].data;
    assert.equal(state.pulses.B.running, false);
    assert.deepEqual(state.pulses.B.frames, []);
  });

  test('Tavern DG-Lab pulse replay seam stays preview-confirmed and loopback-only', async () => {
    const backend = await launch({ devices: [createGddzVirtualDglabDevice({ id: 'tavern-dglab-1' })] });
    const status = await request(backend, '/api/tavern/status');
    assert.equal(status.response.status, 200);
    assert.equal(Object.hasOwn(status.body, 'dglabEnabled'), true);

    const enabled = await request(backend, '/api/tavern/settings', {
      method: 'POST',
      body: JSON.stringify({ dglabEnabled: true }),
    });
    assert.equal(enabled.response.status, 200);
    assert.equal(enabled.body.settings.dglabEnabled, true);

    const pulse = {
      channel: 'A',
      frames: [{ frequency: 10, intensity: 20 }, { frequency: 120, intensity: 80 }],
      durationMs: 140,
      version: 3,
    };
    const preview = await request(backend, '/api/tavern/gddz/dglab/pulse/preview', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify(pulse),
    });
    assert.equal(preview.response.status, 200);
    assert.equal(preview.body.dispatch, 'plan-only-no-device-write');
    assert.equal(backend.runtime.controlPanelClient.commands.length, 0);

    const noPreview = await request(backend, '/api/tavern/gddz/dglab/pulse/play', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ ...pulse, deviceId: 'tavern-dglab-1' }),
    });
    assert.equal(noPreview.response.status, 403);
    assert.equal(noPreview.body.error.code, 'REPLAY_PREVIEW_REQUIRED');

    const played = await request(backend, '/api/tavern/gddz/dglab/pulse/play', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ ...pulse, deviceId: 'tavern-dglab-1', previewConfirmed: true }),
    });
    assert.equal(played.response.status, 200);
    assert.equal(played.body.brand, 'DG-Lab');
    assert.equal((await request(backend, '/api/tavern/devices')).body.devices[0].data.pulses.A.running, true);

    const stopped = await request(backend, `/api/tavern/gddz/dglab/replay/${encodeURIComponent(played.body.playbackId)}/stop`, {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-hud' },
      body: JSON.stringify({ reason: 'tavern-dglab-test-stop' }),
    });
    assert.equal(stopped.response.status, 200);
    assert.equal((await request(backend, '/api/tavern/devices')).body.devices[0].data.pulses.A.running, false);
  });

  test('pulse imports honor the 2 MB service contract through the JSON boundary', async () => {
    const backend = await launch();
    const validContent = `Dungeonlab+pulse:${'x'.repeat(1024 * 1024)}/0,25,50`;
    const imported = await request(backend, '/api/waveforms/import-pulse', {
      method: 'POST',
      body: JSON.stringify({ name: 'large-valid', content: validContent }),
    });
    assert.equal(imported.response.status, 200);
    assert.equal(imported.body.waveform.name, 'large-valid');

    const oversizedContent = `Dungeonlab+pulse:${'x'.repeat((2 * 1024 * 1024) + 1)}/0,25`;
    const oversized = await request(backend, '/api/waveforms/import-pulse', {
      method: 'POST',
      body: JSON.stringify({ name: 'too-large', content: oversizedContent }),
    });
    assert.equal(oversized.response.status, 413);
    assert.equal(oversized.body.error.code, 'WAVEFORM_PULSE_FILE_TOO_LARGE');
  });

  test('disabling one output channel immediately stops active output', async () => {
    const backend = await launch();
    const started = await request(backend, '/api/output/start', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'motor-1', capability: 'strength', value: 18, durationMs: 1000 }),
    });
    assert.equal(started.response.status, 200);
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.power, 18);

    const saved = await request(backend, '/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ strengthEnabled: false }),
    });
    assert.equal(saved.response.status, 200);
    assert.equal(saved.body.stopped.ok, true);
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.power, 0);
  });

  test('disabling DG-Lab immediately clears active pulse output', async () => {
    const backend = await launch({ devices: [createGddzVirtualDglabDevice({ id: 'virtual-dglab' })] });
    await request(backend, '/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ dglabEnabled: true }),
    });
    const frames = [{ frequency: 10, intensity: 20 }, { frequency: 120, intensity: 80 }];
    const started = await request(backend, '/api/output/start', {
      method: 'POST',
      body: JSON.stringify({
        deviceId: 'virtual-dglab',
        capability: 'dglab.pulse',
        channel: 'A',
        frames,
        durationMs: 1000,
      }),
    });
    assert.equal(started.response.status, 200);
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.pulses.A.running, true);

    const saved = await request(backend, '/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ dglabEnabled: false }),
    });
    assert.equal(saved.response.status, 200);
    assert.equal(saved.body.stopped.ok, true);
    const safe = (await request(backend, '/api/devices')).body.devices[0].data;
    assert.equal(safe.pulses.A.running, false);
    assert.deepEqual(safe.pulses.A.frames, []);
  });

  test('revoking consent or reducing an output limit immediately stops active output', async () => {
    const backend = await launch();
    await request(backend, '/api/output/start', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'motor-1', capability: 'strength', value: 18, durationMs: 1000 }),
    });
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.power, 18);

    const revoked = await request(backend, '/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ safetyConsentVersion: '' }),
    });
    assert.equal(revoked.response.status, 200);
    assert.equal(revoked.body.stopped.ok, true);
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.power, 0);

    await request(backend, '/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ safetyConsentVersion: '2026-08-05', strengthMax: 50 }),
    });
    await request(backend, '/api/output/start', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'motor-1', capability: 'strength', value: 16, durationMs: 1000 }),
    });
    const reduced = await request(backend, '/api/tavern/settings', {
      method: 'POST',
      body: JSON.stringify({ settings: { strengthMax: 10 } }),
    });
    assert.equal(reduced.response.status, 200);
    assert.equal(reduced.body.stopped.ok, true);
    assert.equal((await request(backend, '/api/devices')).body.devices[0].data.power, 0);
  });

  test('unknown Tavern capability actions fail closed without reaching a device', async () => {
    const backend = await launch();
    const before = backend.runtime.controlPanelClient.commands.length;
    const result = await request(backend, '/api/tavern/capability', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'motor-1', deviceCapability: 'strength', action: 'surprise', value: 11, durationMs: 50 }),
    });
    assert.equal(result.response.status, 400);
    assert.equal(result.body.error.code, 'CAPABILITY_ACTION_UNSUPPORTED');
    assert.equal(backend.runtime.controlPanelClient.commands.length, before);
  });

  test('secret fields are rejected by the HTTP settings interface', async () => {
    const backend = await launch();
    const result = await request(backend, '/api/settings', { method: 'PUT', body: JSON.stringify({ deepseekApiKey: 'nope' }) });
    assert.equal(result.response.status, 400);
    assert.equal(result.body.error.code, 'SECRET_PERSISTENCE_DISABLED');
  });
});
