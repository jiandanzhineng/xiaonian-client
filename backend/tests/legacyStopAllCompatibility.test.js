'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { afterEach, describe, test } = require('node:test');
const { HttpControlPanelClient } = require('../services/controlPanelClient');
const {
  GDDZ_DGLAB_CAPABILITIES,
  GDDZ_YCY_CAPABILITIES,
  createDglabZeroData,
  createYcyZeroData,
  stopDglabData,
  stopYcyData,
} = require('../services/deviceCapabilityContracts');

const fixtures = [];

afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((fixture) => fixture.close()));
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function createDevices() {
  const ycyData = createYcyZeroData();
  ycyData.speeds.A = 12;
  ycyData.speedPercents.A = 30;
  ycyData.modes.B = 2;
  ycyData.pattern = { running: true, type: 'fixture' };
  ycyData.audioReactive = { active: true, intensity: 40 };

  const dglabData = createDglabZeroData();
  dglabData.strengths.A = 60;
  dglabData.pulses.B = {
    running: true,
    frames: [{ frequency: 20, intensity: 40 }],
    version: 3,
  };

  return new Map([
    ['strength-1', {
      id: 'strength-1', type: 'TD01', connected: true, sequence: 1,
      capabilities: ['strength'], data: { power: 80 },
    }],
    ['shock-1', {
      id: 'shock-1', type: 'DIANJI', connected: true, sequence: 1,
      capabilities: ['shock'], data: { shock: 1, voltage: 24 },
    }],
    ['lock-1', {
      id: 'lock-1', type: 'ZIDONGSUO', connected: true, sequence: 1,
      capabilities: ['lock'], data: { open: 0 },
    }],
    ['cunzhi-1', {
      id: 'cunzhi-1', type: 'CUNZHI01', connected: true, sequence: 1,
      capabilities: ['sphincterPressure', 'tiptoePressure', 'strength', 'shock', 'reporting'],
      data: { game_mode: 2, shock: 1, voltage: 18, power: 90, pressure: 70, pressure1: 20 },
    }],
    ['ycy-1', {
      id: 'ycy-1', type: 'YCY_FIXTURE', connected: true, sequence: 1,
      capabilities: [...GDDZ_YCY_CAPABILITIES], data: ycyData,
    }],
    ['dglab-1', {
      id: 'dglab-1', type: 'DGLAB_FIXTURE', connected: true, sequence: 1,
      capabilities: [...GDDZ_DGLAB_CAPABILITIES], data: dglabData,
    }],
    ['sensor-1', {
      id: 'sensor-1', type: 'SENSOR_FIXTURE', connected: true, sequence: 1,
      capabilities: ['sphincterPressure', 'reporting'], data: { pressure: 42 },
    }],
  ]);
}

function createConfigs(devices) {
  return Object.fromEntries([...devices.values()].map((device) => [device.type, {
    name: device.type,
    capabilities: [...device.capabilities],
    operations: ['TD01', 'DIANJI', 'CUNZHI01'].includes(device.type)
      ? [{ key: 'stop', name: 'stop' }]
      : [],
  }]));
}

function stopDevice(device) {
  if (device.capabilities.includes('strength')) {
    device.data.power = 0;
    if (device.data.strength !== undefined) device.data.strength = 0;
  }
  if (device.capabilities.includes('shock')) {
    device.data.shock = 0;
    device.data.voltage = 0;
  }
  if (device.capabilities.includes('lock')) device.data.open = 1;
  if (device.type === 'CUNZHI01') device.data.game_mode = 0;
  if (device.capabilities.some((capability) => capability.startsWith('ycy.'))) {
    device.data = stopYcyData(device.data);
  }
  if (device.capabilities.some((capability) => capability.startsWith('dglab.'))) {
    device.data = stopDglabData(device.data);
  }
}

function createLegacyFixture(options = {}) {
  const devices = createDevices();
  if (options.disconnectedId) devices.get(options.disconnectedId).connected = false;
  if (options.unknownOutput) devices.get('strength-1').data.tempStrengths = { A: 10 };
  if (options.readOnlyYcyWithOutput) devices.get('ycy-1').capabilities = ['ycy.battery'];
  if (options.readOnlyCunzhiWithOutput) {
    const device = devices.get('cunzhi-1');
    device.capabilities = ['sphincterPressure', 'tiptoePressure', 'reporting'];
    device.data = { game_mode: 2, pressure: 70, pressure1: 20 };
  }
  const configs = createConfigs(devices);
  if (options.malformedRowCapabilities) devices.get('strength-1').capabilities = ['strength', ''];
  if (options.reorderedRowCapabilities) devices.get('cunzhi-1').capabilities.reverse();
  if (options.unknownCapability) {
    configs.TD01.capabilities.push('future.output');
    devices.get('strength-1').capabilities.push('future.output');
  }
  if (options.malformedIdentity) configs.TD01.operations = null;

  const events = [];
  const detailReads = new Map();
  let stopDispatched = false;
  let server;

  function listDevices() {
    if (
      options.restartAfterReadback
      && stopDispatched
      && [...devices.keys()]
        .filter((deviceId) => deviceId !== 'sensor-1')
        .every((deviceId) => (detailReads.get(deviceId) || 0) >= 2)
    ) {
      devices.get('strength-1').data.power = 5;
    }
    const rows = [...devices.values()].map(clone);
    if (options.duplicateId) rows.push(clone(devices.get('strength-1')));
    if (options.registryChange && stopDispatched) {
      rows.push({
        id: 'late-device', type: 'TD01', connected: true, sequence: 1,
        capabilities: ['strength'], data: { power: 0 },
      });
    }
    return rows;
  }

  function detailDevice(deviceId) {
    const device = devices.get(deviceId);
    if (!device) return null;
    const count = (detailReads.get(deviceId) || 0) + 1;
    detailReads.set(deviceId, count);
    if (stopDispatched && options.readbackMode !== 'stale') device.sequence += 1;
    if (stopDispatched && options.readbackMode === 'nonzero' && deviceId === 'strength-1') {
      device.data.power = 5;
    }
    if (stopDispatched && options.readbackMode === 'restart' && deviceId === 'strength-1' && count >= 2) {
      device.data.power = 5;
    }
    if (stopDispatched && options.missingCunzhiMode && deviceId === 'cunzhi-1') delete device.data.game_mode;
    if (stopDispatched && options.missingYcyIntensity && deviceId === 'ycy-1') delete device.data.audioReactive.intensity;
    if (stopDispatched && options.dglabQueuedFrames && deviceId === 'dglab-1') {
      device.data.pulses.A.frames = [{ frequency: 20, intensity: 10 }];
    }
    return clone(device);
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && url.pathname === '/api/hello') {
      json(res, 200, { message: 'Hello from Express backend!' });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/devices') {
      json(res, 200, listDevices());
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/device-types/configs') {
      json(res, 200, clone(configs));
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/safety/status') {
      json(res, 200, { ok: true, enabled: true });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/device-watchdog/stop-all') {
      events.push({ kind: 'native-stop-all' });
      if (options.nativeMode === 'bare-ok') {
        json(res, 200, { ok: true });
        return;
      }
      if (options.nativeMode === 'server-error') {
        json(res, 500, { error: { code: 'NATIVE_STOP_FAILED', message: 'native stop failed' } });
        return;
      }
      if (options.nativeMode === 'html-404') {
        res.writeHead(404, { 'Content-Type': 'text/html' });
        res.end('<html>missing</html>');
        return;
      }
      json(res, 404, { error: { code: 'NOT_FOUND', message: 'missing route' } });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/safety/emergency-stop') {
      events.push({ kind: 'legacy-generator-stop' });
      if (options.hookNoop) {
        json(res, 200, { ok: true, stopped: { ok: true, transport: 'noop' } });
        return;
      }
      json(res, 200, {
        ok: true,
        stopped: {
          ok: true,
          transport: 'fixture',
          applied: { observed: { power: 0 } },
        },
      });
      return;
    }

    const detailMatch = url.pathname.match(/^\/api\/devices\/([^/]+)$/);
    if (req.method === 'GET' && detailMatch) {
      const device = detailDevice(decodeURIComponent(detailMatch[1]));
      if (!device) {
        json(res, 404, { error: { code: 'DEVICE_NOT_FOUND', message: 'missing device' } });
        return;
      }
      json(res, 200, device);
      return;
    }

    const operationMatch = url.pathname.match(/^\/api\/devices\/([^/]+)\/operations\/([^/]+)$/);
    const capabilityMatch = url.pathname.match(/^\/api\/devices\/([^/]+)\/capabilities\/([^/]+)\/actions\/([^/]+)$/);
    if (req.method === 'POST' && (operationMatch || capabilityMatch)) {
      const match = operationMatch || capabilityMatch;
      const deviceId = decodeURIComponent(match[1]);
      const device = devices.get(deviceId);
      const body = await readJson(req);
      events.push({
        kind: operationMatch ? 'operation' : 'capability',
        deviceId,
        operation: operationMatch ? decodeURIComponent(match[2]) : undefined,
        capability: capabilityMatch ? decodeURIComponent(match[2]) : undefined,
        action: capabilityMatch ? decodeURIComponent(match[3]) : undefined,
        body,
      });
      stopDispatched = true;
      if (!device) {
        json(res, 404, { error: { code: 'DEVICE_NOT_FOUND', message: 'missing device' } });
        return;
      }
      if (options.failedActionDeviceId === deviceId && capabilityMatch) {
        json(res, 503, { error: { code: 'DEVICE_WRITE_FAILED', message: 'fixture write failed' } });
        return;
      }
      stopDevice(device);
      if (options.noopActionDeviceId === deviceId && capabilityMatch) {
        json(res, 200, { ok: true, transport: 'noop' });
        return;
      }
      if (options.nestedNoopActionDeviceId === deviceId && capabilityMatch) {
        json(res, 200, { ok: true, transport: 'fixture', evidence: { transport: 'noop' } });
        return;
      }
      json(res, 200, { success: true, transport: 'fixture' });
      return;
    }

    json(res, 404, { error: { code: 'NOT_FOUND', message: 'missing route' } });
  }

  return {
    devices,
    events,
    async start() {
      server = http.createServer((req, res) => {
        void handle(req, res).catch((error) => {
          json(res, 500, { error: { code: 'FIXTURE_FAILED', message: error.message } });
        });
      });
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          server.off('error', reject);
          resolve();
        });
      });
      const address = server.address();
      return `http://127.0.0.1:${address.port}`;
    },
    async close() {
      if (!server?.listening) return;
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

async function startClient(options = {}) {
  const fixture = createLegacyFixture(options);
  fixtures.push(fixture);
  const baseUrl = await fixture.start();
  const client = new HttpControlPanelClient({
    baseUrl,
    timeoutMs: 400,
    legacyStopReadbackTimeoutMs: 140,
    legacyStopReadbackPollMs: 10,
  });
  return { client, fixture };
}

describe('legacy first-party stop-all compatibility', () => {
  test('stops strength, shock, lock, CUNZHI, YCY and DG-Lab with two fresh safe readbacks', async () => {
    const { client, fixture } = await startClient({ reorderedRowCapabilities: true });
    const result = await client.stopAll({ clientId: 'compat-test', reason: 'all-brands' });

    assert.equal(result.contract, 'xiaonian.stop-all.v1');
    assert.equal(result.mode, 'legacy-first-party-v1');
    assert.equal(result.readback.allZero, true);
    assert.deepEqual(
      result.stopped.map((item) => item.deviceId).sort(),
      [...fixture.devices.keys()].filter((deviceId) => deviceId !== 'sensor-1').sort(),
    );
    assert.deepEqual(result.skipped, [{
      deviceId: 'sensor-1',
      outputEligible: false,
      reason: 'no-output-capability',
    }]);
    assert.equal(result.readback.devices.every((item) => item.safe && item.samples === 2), true);
    assert.equal(fixture.devices.get('lock-1').data.open, 1);
    assert.equal(fixture.devices.get('cunzhi-1').data.game_mode, 0);
    assert.equal(fixture.devices.get('ycy-1').data.pattern.running, false);
    assert.equal(fixture.devices.get('dglab-1').data.pulses.B.running, false);
    assert.equal(fixture.events.some((event) => event.kind === 'legacy-generator-stop'), true);
    assert.equal(fixture.events.some((event) => event.deviceId === 'cunzhi-1' && event.kind === 'operation'), true);
  });

  test('falls back only for an explicit missing native route, including an HTML 404', async () => {
    const { client, fixture } = await startClient({ nativeMode: 'html-404' });
    const result = await client.stopAll({ reason: 'html-404' });
    assert.equal(result.contract, 'xiaonian.stop-all.v1');
    assert.equal(fixture.events.some((event) => event.kind === 'legacy-generator-stop'), true);
  });

  test('does not downgrade an unversioned success or a native server failure', async (t) => {
    for (const [name, nativeMode, expectedCode] of [
      ['bare-ok', 'bare-ok', 'DEVICE_STOP_ALL_UNCONFIRMED'],
      ['server-error', 'server-error', 'NATIVE_STOP_FAILED'],
    ]) {
      await t.test(name, async () => {
        const { client, fixture } = await startClient({ nativeMode });
        await assert.rejects(client.stopAll({ reason: name }), (error) => error.code === expectedCode);
        assert.equal(fixture.events.some((event) => event.kind === 'legacy-generator-stop'), false);
      });
    }
  });

  test('fails closed on noop generator or device stop acknowledgements', async (t) => {
    for (const [name, options] of [
      ['generator-noop', { hookNoop: true }],
      ['device-noop', { noopActionDeviceId: 'strength-1' }],
      ['nested-device-noop', { nestedNoopActionDeviceId: 'strength-1' }],
    ]) {
      await t.test(name, async () => {
        const { client } = await startClient(options);
        await assert.rejects(
          client.stopAll({ reason: name }),
          (error) => error.code === 'DEVICE_STOP_ALL_INCOMPLETE',
        );
      });
    }
  });

  test('fails closed on partial writes, disconnects, stale reports and output restart', async (t) => {
    for (const [name, options] of [
      ['partial-write', { failedActionDeviceId: 'shock-1' }],
      ['disconnected', { disconnectedId: 'lock-1' }],
      ['stale-readback', { readbackMode: 'stale' }],
      ['nonzero-readback', { readbackMode: 'nonzero' }],
      ['output-restart', { readbackMode: 'restart' }],
      ['restart-after-readback', { restartAfterReadback: true }],
      ['missing-cunzhi-mode', { missingCunzhiMode: true }],
      ['missing-ycy-intensity', { missingYcyIntensity: true }],
      ['dglab-queued-frames', { dglabQueuedFrames: true }],
    ]) {
      await t.test(name, async () => {
        const { client } = await startClient(options);
        await assert.rejects(
          client.stopAll({ reason: name }),
          (error) => error.code === 'DEVICE_STOP_ALL_INCOMPLETE',
        );
      });
    }
  });

  test('fails closed on malformed identity, duplicate IDs, unknown output and registry changes', async (t) => {
    for (const [name, options, expectedCode] of [
      ['malformed-identity', { malformedIdentity: true }, 'CONTROL_PANEL_LEGACY_IDENTITY_MISMATCH'],
      ['duplicate-id', { duplicateId: true }, 'DEVICE_STOP_ALL_INCOMPLETE'],
      ['unknown-capability', { unknownCapability: true }, 'DEVICE_STOP_ALL_INCOMPLETE'],
      ['unknown-output', { unknownOutput: true }, 'DEVICE_STOP_ALL_INCOMPLETE'],
      ['malformed-row-capabilities', { malformedRowCapabilities: true }, 'DEVICE_STOP_ALL_INCOMPLETE'],
      ['read-only-ycy-with-output', { readOnlyYcyWithOutput: true }, 'DEVICE_STOP_ALL_INCOMPLETE'],
      ['read-only-cunzhi-with-output', { readOnlyCunzhiWithOutput: true }, 'DEVICE_STOP_ALL_INCOMPLETE'],
      ['registry-change', { registryChange: true }, 'DEVICE_STOP_ALL_INCOMPLETE'],
    ]) {
      await t.test(name, async () => {
        const { client } = await startClient(options);
        await assert.rejects(client.stopAll({ reason: name }), (error) => error.code === expectedCode);
      });
    }
  });
});
