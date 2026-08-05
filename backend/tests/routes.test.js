'use strict';

const assert = require('node:assert/strict');
const { afterEach, describe, test } = require('node:test');
const { startBackend } = require('../index');
const { createTestRuntime } = require('./helpers');

const backends = [];
afterEach(async () => Promise.all(backends.splice(0).map((backend) => backend.close('test-complete'))));

async function launch() {
  const { runtime } = createTestRuntime();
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

describe('backend routes', () => {
  test('health and Tavern compatibility expose one backend state', async () => {
    const backend = await launch();
    const health = await request(backend, '/api/health');
    const tavern = await request(backend, '/api/tavern/status');
    assert.equal(health.response.status, 200);
    assert.equal(tavern.body.gatewayReachable, true);
    assert.equal(tavern.body.controllerHub.unrestricted, true);
  });

  test('all provisioning entry points fail closed with the same code', async () => {
    const backend = await launch();
    for (const path of ['/api/provision/context', '/api/tavern/provision/devices', '/api/tavern/devices/probe-mqtt']) {
      const result = await request(backend, path, { method: path.endsWith('probe-mqtt') ? 'POST' : 'GET', body: path.endsWith('probe-mqtt') ? '{}' : undefined });
      assert.equal(result.response.status, 501);
      assert.equal(result.body.error.code, 'PROVISION_NOT_AVAILABLE');
    }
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

  test('passive autonomy rejects model output but still permits stop', async () => {
    const backend = await launch();
    backend.runtime.settings.save({ aiAutonomy: 'passive' });
    const started = await request(backend, '/api/tavern/capability', {
      method: 'POST',
      headers: { 'X-ST-Source': 'manual' },
      body: JSON.stringify({ deviceId: 'motor-1', deviceCapability: 'strength', action: 'set', value: 11, durationMs: 50 }),
    });
    assert.equal(started.response.status, 403);
    assert.equal(started.body.error.code, 'AI_AUTONOMY_PASSIVE');
    const stopped = await request(backend, '/api/tavern/stop', {
      method: 'POST',
      headers: { 'X-ST-Source': 'sillytavern-ai' },
      body: JSON.stringify({ deviceId: 'motor-1', deviceCapability: 'strength' }),
    });
    assert.equal(stopped.response.status, 200);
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
      body: JSON.stringify({ sessionId: 'security-test', message: 'test', source: 'manual' }),
    });
    assert.equal(result.response.status, 200);
    assert.equal(received.source, 'ai');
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
