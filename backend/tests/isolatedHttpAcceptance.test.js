'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { test } = require('node:test');
const { createRuntime } = require('../runtime');
const { HttpControlPanelClient } = require('../services/controlPanelClient');
const {
  GDDZ_DGLAB_CAPABILITIES,
  GDDZ_YCY_CAPABILITIES,
  createDglabZeroData,
  createYcyZeroData,
  normalizeDglabChannel,
  normalizeDglabDurationMs,
  normalizeDglabIntensity,
  normalizeDglabPulseFrames,
  normalizeDglabPulseVersion,
  normalizeYcyChannel,
  normalizeYcyMode,
  normalizeYcySpeedRaw,
  stopDglabChannelData,
  stopDglabData,
  stopYcyChannelData,
  stopYcyData,
  ycySpeedPercentFromRaw,
} = require('../services/deviceCapabilityContracts');
const { LocalStore } = require('../services/localStore');
const { SAFETY_CONSENT_VERSION } = require('../services/settingsService');
const { createStopAllConfirmation } = require('../services/stopAllContract');

const DEVICE_IDS = Object.freeze({
  strength: 'xiaonian-e2e-td01',
  shock: 'xiaonian-e2e-dianji',
  ycy: 'xiaonian-e2e-ycy',
  dglab: 'xiaonian-e2e-dglab',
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

function createIsolatedMainClient() {
  const devices = new Map([
    [DEVICE_IDS.strength, {
      id: DEVICE_IDS.strength,
      type: 'TD01',
      connected: true,
      capabilities: ['strength'],
      data: { power: 0 },
    }],
    [DEVICE_IDS.shock, {
      id: DEVICE_IDS.shock,
      type: 'DIANJI',
      connected: true,
      capabilities: ['shock'],
      data: { shock: 0, voltage: 0 },
    }],
    [DEVICE_IDS.ycy, {
      id: DEVICE_IDS.ycy,
      type: 'YCY_YOKONEX_FJB',
      brand: 'YCY/Yokonex',
      model: 'YCY-FJB',
      connected: true,
      capabilities: [...GDDZ_YCY_CAPABILITIES],
      data: createYcyZeroData(),
    }],
    [DEVICE_IDS.dglab, {
      id: DEVICE_IDS.dglab,
      type: 'DGLAB_COYOTE',
      brand: 'DG-Lab',
      model: 'Coyote V3/V4',
      connected: true,
      capabilities: [...GDDZ_DGLAB_CAPABILITIES],
      data: createDglabZeroData(),
    }],
  ]);
  const monitorStreams = new Map();
  const monitorFailures = new Map();
  const events = [];
  let lease = null;
  let leaseGeneration = 0;

  function writeSse(res, event, data) {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  }

  function monitorPayload(device) {
    return {
      deviceId: device.id,
      data: clone(device.data),
      receivedAt: new Date().toISOString(),
    };
  }

  function addMonitorStream(deviceId, res) {
    const set = monitorStreams.get(deviceId) || new Set();
    set.add(res);
    monitorStreams.set(deviceId, set);
    res.once('close', () => {
      set.delete(res);
      if (set.size === 0) monitorStreams.delete(deviceId);
    });
  }

  function notifyMonitorStreams(deviceId, event = 'update') {
    const device = devices.get(deviceId);
    const set = monitorStreams.get(deviceId);
    if (!device || !set?.size) return;
    const payload = monitorPayload(device);
    for (const res of [...set]) writeSse(res, event, payload);
  }

  function closeMonitorStreams() {
    for (const set of monitorStreams.values()) {
      for (const res of [...set]) res.end();
    }
    monitorStreams.clear();
  }

  function failNextMonitorStream(deviceId, error = {}) {
    const id = String(deviceId || '*');
    const current = monitorFailures.get(id) || { remaining: 0, error: null };
    monitorFailures.set(id, {
      remaining: current.remaining + 1,
      error: {
        code: error.code || 'MONITOR_STREAM_FAILED',
        message: error.message || '模拟监控流失败',
        status: error.status || 503,
      },
    });
  }

  function consumeMonitorFailure(deviceId) {
    for (const key of [String(deviceId), '*']) {
      const current = monitorFailures.get(key);
      if (!current?.remaining) continue;
      current.remaining -= 1;
      if (current.remaining <= 0) monitorFailures.delete(key);
      return current.error;
    }
    return null;
  }

  function clearLease() {
    if (lease?.timer) clearTimeout(lease.timer);
    lease = null;
  }

  function stopAll({ clientId = null, reason, trigger }) {
    clearLease();
    for (const device of devices.values()) {
      if (device.capabilities.includes('strength')) device.data.power = 0;
      if (device.capabilities.includes('shock')) {
        device.data.shock = 0;
        device.data.voltage = 0;
      }
      if (device.capabilities.some((capability) => GDDZ_YCY_CAPABILITIES.includes(capability))) {
        device.data = stopYcyData(device.data);
      }
      if (device.capabilities.some((capability) => GDDZ_DGLAB_CAPABILITIES.includes(capability))) {
        device.data = stopDglabData(device.data);
      }
      notifyMonitorStreams(device.id);
    }
    const stopped = [...devices.values()].map((device) => ({
      deviceId: device.id,
      eligible: true,
      commandSent: true,
      confirmed: true,
      attempts: 1,
    }));
    const result = createStopAllConfirmation({
      mode: 'isolated-http',
      trigger,
      clientId,
      reason,
      stopped,
      skipped: [],
      devices: stopped.map(({ deviceId }) => ({
        deviceId,
        safe: true,
        token: `isolated:${leaseGeneration}:${deviceId}`,
      })),
    });
    events.push({ kind: 'stop-all', ...clone(result) });
    return result;
  }

  function heartbeat({ clientId, ttlSeconds }) {
    clearLease();
    const generation = ++leaseGeneration;
    const expiresAtMs = Date.now() + ttlSeconds * 1000;
    const timer = setTimeout(() => {
      if (lease?.generation !== generation) return;
      stopAll({ clientId, reason: 'lease-expired', trigger: 'lease-expired' });
    }, ttlSeconds * 1000);
    timer.unref?.();
    lease = { clientId, generation, expiresAtMs, timer };
    const result = {
      ok: true,
      clientId,
      ttlSeconds,
      expiresAt: new Date(expiresAtMs).toISOString(),
    };
    events.push({ kind: 'heartbeat', ...result });
    return result;
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && url.pathname === '/api/hello') {
      json(res, 200, { message: 'Hello from Express backend!' });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/devices') {
      json(res, 200, [...devices.values()].map(clone));
      return;
    }

    const detailMatch = url.pathname.match(/^\/api\/devices\/([^/]+)$/);
    if (req.method === 'GET' && detailMatch) {
      const device = devices.get(decodeURIComponent(detailMatch[1]));
      if (!device) {
        json(res, 404, { error: { code: 'DEVICE_NOT_FOUND', message: '设备不存在' } });
        return;
      }
      json(res, 200, clone(device));
      return;
    }

    const monitorMatch = url.pathname.match(/^\/api\/devices\/([^/]+)\/monitor-stream$/);
    if (req.method === 'GET' && monitorMatch) {
      const deviceId = decodeURIComponent(monitorMatch[1]);
      const failure = consumeMonitorFailure(deviceId);
      if (failure) {
        json(res, failure.status, { error: { code: failure.code, message: failure.message } });
        return;
      }
      const device = devices.get(deviceId);
      if (!device) {
        json(res, 404, { error: { code: 'DEVICE_NOT_FOUND', message: '设备不存在' } });
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      writeSse(res, 'history', monitorPayload(device));
      addMonitorStream(deviceId, res);
      return;
    }

    const capabilityMatch = url.pathname.match(
      /^\/api\/devices\/([^/]+)\/capabilities\/([^/]+)\/actions\/([^/]+)$/,
    );
    if (req.method === 'POST' && capabilityMatch) {
      const deviceId = decodeURIComponent(capabilityMatch[1]);
      const capability = decodeURIComponent(capabilityMatch[2]);
      const action = decodeURIComponent(capabilityMatch[3]);
      const device = devices.get(deviceId);
      const input = (await readJson(req)).input || {};
      if (!device || !device.capabilities.includes(capability)) {
        json(res, 400, { error: { code: 'DEVICE_CAPABILITY_NOT_SUPPORTED', message: '设备不支持该能力' } });
        return;
      }
      if (capability === 'strength') {
        device.data.power = action === 'stop' ? 0 : Number(input.value);
      } else if (capability === 'shock') {
        const stopped = action === 'stop';
        device.data.shock = stopped ? 0 : 1;
        if (!stopped) device.data.voltage = Number(input.voltage);
      } else if (capability === 'ycy.speed') {
        if (action === 'stop') {
          device.data = input.channel ? stopYcyChannelData(device.data, capability, input.channel) : stopYcyData(device.data);
        } else if (action === 'set') {
          const channel = normalizeYcyChannel(input.channel);
          const speedRaw = normalizeYcySpeedRaw(input);
          device.data.speeds[channel] = speedRaw;
          device.data.speedPercents[channel] = ycySpeedPercentFromRaw(speedRaw);
        } else {
          json(res, 400, { error: { code: 'INVALID_YCY_ACTION', message: '不支持的 YCY speed 动作' } });
          return;
        }
      } else if (capability === 'ycy.mode') {
        if (action === 'stop') {
          device.data = input.channel ? stopYcyChannelData(device.data, capability, input.channel) : stopYcyData(device.data);
        } else if (action === 'set') {
          const channel = normalizeYcyChannel(input.channel);
          device.data.modes[channel] = normalizeYcyMode(input.mode);
        } else {
          json(res, 400, { error: { code: 'INVALID_YCY_ACTION', message: '不支持的 YCY mode 动作' } });
          return;
        }
      } else if (capability === 'ycy.stopAll') {
        if (action !== 'stop') {
          json(res, 400, { error: { code: 'INVALID_YCY_ACTION', message: '不支持的 YCY stop-all 动作' } });
          return;
        }
        device.data = stopYcyData(device.data);
      } else if (capability === 'dglab.intensity') {
        if (action === 'stop') {
          device.data = input.channel ? stopDglabChannelData(device.data, input.channel) : stopDglabData(device.data);
        } else if (action === 'set') {
          const channel = normalizeDglabChannel(input.channel);
          device.data.strengths[channel] = normalizeDglabIntensity(input.value, 'value');
        } else {
          json(res, 400, { error: { code: 'INVALID_DGLAB_ACTION', message: '不支持的 DG-Lab intensity 动作' } });
          return;
        }
      } else if (capability === 'dglab.pulse') {
        if (action === 'stop') {
          device.data = input.channel ? stopDglabChannelData(device.data, input.channel) : stopDglabData(device.data);
        } else if (action === 'append') {
          const channel = normalizeDglabChannel(input.channel);
          const frames = normalizeDglabPulseFrames(input.frames || input.waveform || input.data);
          device.data.pulses = { ...(device.data.pulses || {}) };
          device.data.pulses[channel] = {
            running: true,
            frames,
            version: normalizeDglabPulseVersion(input.version),
            durationMs: normalizeDglabDurationMs(input.durationMs),
          };
        } else {
          json(res, 400, { error: { code: 'INVALID_DGLAB_ACTION', message: '不支持的 DG-Lab pulse 动作' } });
          return;
        }
      } else if (capability === 'dglab.stopAll') {
        if (action !== 'stop') {
          json(res, 400, { error: { code: 'INVALID_DGLAB_ACTION', message: '不支持的 DG-Lab stop-all 动作' } });
          return;
        }
        device.data = stopDglabData(device.data);
      } else {
        json(res, 400, { error: { code: 'CAPABILITY_NOT_IMPLEMENTED_IN_FIXTURE', message: '隔离主客户端未实现该能力' } });
        return;
      }
      events.push({ kind: 'capability', deviceId, capability, action, input: clone(input) });
      notifyMonitorStreams(deviceId);
      json(res, 200, { success: true, deviceId, capability, action, data: clone(device.data) });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/device-watchdog/heartbeat') {
      json(res, 200, heartbeat(await readJson(req)));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/device-watchdog/stop-all') {
      const input = await readJson(req);
      json(res, 200, stopAll({
        clientId: input.clientId,
        reason: input.reason,
        trigger: 'client-request',
      }));
      return;
    }

    json(res, 404, { error: { code: 'NOT_FOUND', message: '路由不存在' } });
  }

  const server = http.createServer((req, res) => {
    void handle(req, res).catch((error) => {
      json(res, 500, { error: { code: 'ISOLATED_MAIN_FAILED', message: error.message } });
    });
  });

  return {
    devices,
    events,
    failNextMonitorStream,
    async start() {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          server.off('error', reject);
          resolve();
        });
      });
      return `http://127.0.0.1:${server.address().port}`;
    },
    async close() {
      clearLease();
      closeMonitorStreams();
      if (!server.listening) return;
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

function createIsolatedRuntime(controlPanelUrl, settingsPatch = {}) {
  const client = new HttpControlPanelClient({ baseUrl: controlPanelUrl, timeoutMs: 500 });
  const runtime = createRuntime({
    store: new LocalStore({ memory: true }),
    controlPanelClient: client,
    watchdogTtlSeconds: 5,
    watchdogRefreshMs: 60000,
  });
  runtime.settings.save({
    enabled: true,
    safetyConsentVersion: SAFETY_CONSENT_VERSION,
    strengthEnabled: true,
    shockEnabled: true,
    ycyEnabled: true,
    ycySpeedRawMax: 40,
    ycyModeMax: 7,
    dglabEnabled: true,
    dglabIntensityMax: 200,
    cooldownMs: 0,
    minDurationMs: 50,
    maxDurationMs: 30000,
    ...settingsPatch,
  });
  return { client, runtime };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(check, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await sleep(25);
  }
  throw new Error('timed out waiting for isolated device state');
}

async function readAll(client) {
  return {
    strength: (await client.getDevice(DEVICE_IDS.strength)).data,
    shock: (await client.getDevice(DEVICE_IDS.shock)).data,
    ycy: (await client.getDevice(DEVICE_IDS.ycy)).data,
    dglab: (await client.getDevice(DEVICE_IDS.dglab)).data,
  };
}

function assertAllZero(state) {
  assert.equal(state.strength.power, 0);
  assert.equal(state.shock.shock, 0);
  assert.equal(state.shock.voltage, 0);
  assert.deepEqual(state.ycy.speeds, { A: 0, B: 0, C: 0 });
  assert.deepEqual(state.ycy.speedPercents, { A: 0, B: 0, C: 0 });
  assert.deepEqual(state.ycy.modes, { A: 0, B: 0, C: 0 });
  assert.deepEqual(state.dglab.strengths, { A: 0, B: 0 });
  assert.equal(state.dglab.pulses.A.running, false);
  assert.deepEqual(state.dglab.pulses.A.frames, []);
  assert.equal(state.dglab.pulses.B.running, false);
  assert.deepEqual(state.dglab.pulses.B.frames, []);
  assert.equal(state.dglab.websocket.targetIdPresent, false);
}

test('isolated HTTP YCY and DG-Lab monitor streams expose brand state through the production adapter', { timeout: 10000 }, async () => {
  const isolatedMain = createIsolatedMainClient();
  const controlPanelUrl = await isolatedMain.start();
  const client = new HttpControlPanelClient({ baseUrl: controlPanelUrl, timeoutMs: 500 });
  const ycyEvents = [];
  const dglabEvents = [];
  const errors = [];
  let ycyStream;
  let dglabStream;

  try {
    ycyStream = client.openMonitorStream(DEVICE_IDS.ycy, {
      reconnectMs: 60000,
      onData: (data, event) => ycyEvents.push({ event, data }),
      onError: (error) => errors.push(error),
    });
    dglabStream = client.openMonitorStream(DEVICE_IDS.dglab, {
      reconnectMs: 60000,
      onData: (data, event) => dglabEvents.push({ event, data }),
      onError: (error) => errors.push(error),
    });

    await waitFor(() => (
      ycyEvents.some((row) => row.event === 'history')
      && dglabEvents.some((row) => row.event === 'history')
    ), 1500);
    const ycyHistory = ycyEvents.find((row) => row.event === 'history').data;
    const dglabHistory = dglabEvents.find((row) => row.event === 'history').data;
    assert.equal(ycyHistory.deviceId, DEVICE_IDS.ycy);
    assert.deepEqual(ycyHistory.data.speeds, { A: 0, B: 0, C: 0 });
    assert.deepEqual(ycyHistory.data.modes, { A: 0, B: 0, C: 0 });
    assert.equal(dglabHistory.deviceId, DEVICE_IDS.dglab);
    assert.deepEqual(dglabHistory.data.strengths, { A: 0, B: 0 });
    assert.equal(dglabHistory.data.pulses.A.running, false);
    assert.deepEqual(dglabHistory.data.pulses.A.frames, []);
    assert.equal(dglabHistory.data.websocket.targetIdPresent, false);

    await client.invokeCapability(DEVICE_IDS.ycy, 'ycy.speed', 'set', { channel: 'A', speedRaw: 24 });
    await client.invokeCapability(DEVICE_IDS.ycy, 'ycy.mode', 'set', { channel: 'B', mode: 4 });
    await client.invokeCapability(DEVICE_IDS.dglab, 'dglab.intensity', 'set', { channel: 'B', value: 90 });
    await waitFor(() => (
      ycyEvents.some((row) => row.event === 'update' && row.data.data.speeds.A === 24)
      && ycyEvents.some((row) => row.event === 'update' && row.data.data.modes.B === 4)
      && dglabEvents.some((row) => row.event === 'update' && row.data.data.strengths.B === 90)
    ), 1500);

    assert.equal(errors.length, 0);
    assert.equal(ycyEvents.at(-1).data.data.speedPercents.A, 60);
    assert.equal(dglabEvents.at(-1).data.data.pulses.B.running, false);
    assert.equal(dglabEvents.at(-1).data.data.websocket.targetIdPresent, false);
  } finally {
    ycyStream?.close();
    dglabStream?.close();
    await Promise.allSettled([ycyStream?.done, dglabStream?.done].filter(Boolean));
    await isolatedMain.close();
  }
});

test('isolated HTTP monitor stream failure reports errors without stale success evidence', { timeout: 10000 }, async () => {
  const isolatedMain = createIsolatedMainClient();
  const controlPanelUrl = await isolatedMain.start();
  const client = new HttpControlPanelClient({ baseUrl: controlPanelUrl, timeoutMs: 500, cacheMs: 60000 });
  const events = [];
  const errors = [];
  let opens = 0;
  let stream;

  try {
    await client.discover();
    assert.notEqual(client.cached, null);
    isolatedMain.failNextMonitorStream(DEVICE_IDS.ycy, {
      code: 'YCY_MONITOR_TEST_FAILURE',
      message: 'forced monitor failure',
      status: 503,
    });
    stream = client.openMonitorStream(DEVICE_IDS.ycy, {
      reconnectMs: 60000,
      onOpen: () => { opens += 1; },
      onData: (data, event) => events.push({ event, data }),
      onError: (error) => errors.push(error),
    });

    await waitFor(() => errors.length === 1, 1500);
    stream.close();
    await stream.done;

    assert.equal(opens, 0);
    assert.deepEqual(events, []);
    assert.equal(errors[0].code, 'MONITOR_STREAM_FAILED');
    assert.equal(errors[0].status, 503);
    assert.equal(client.cached, null);
    assertAllZero(await readAll(client));
  } finally {
    stream?.close();
    await Promise.allSettled([stream?.done].filter(Boolean));
    await isolatedMain.close();
  }
});

test('isolated HTTP main-client acceptance leaves every output at zero', { timeout: 15000 }, async () => {
  const isolatedMain = createIsolatedMainClient();
  const controlPanelUrl = await isolatedMain.start();
  let expiryRuntime;
  let shutdownRuntime;

  try {
    expiryRuntime = createIsolatedRuntime(controlPanelUrl);
    assert.deepEqual(expiryRuntime.client.candidates, [controlPanelUrl]);

    await expiryRuntime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.strength,
      capability: 'strength',
      value: 11,
      durationMs: 100,
    });
    assert.equal((await expiryRuntime.client.getDevice(DEVICE_IDS.strength)).data.power, 11);
    await waitFor(
      async () => (await expiryRuntime.client.getDevice(DEVICE_IDS.strength)).data.power === 0,
      1500,
    );
    assert.equal(isolatedMain.events.some((event) => (
      event.kind === 'capability'
      && event.deviceId === DEVICE_IDS.strength
      && event.capability === 'strength'
      && event.action === 'stop'
    )), true);

    await expiryRuntime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.shock,
      capability: 'shock',
      value: 7,
      durationMs: 100,
    });
    assert.deepEqual(
      (await expiryRuntime.client.getDevice(DEVICE_IDS.shock)).data,
      { shock: 1, voltage: 7 },
    );
    await waitFor(async () => {
      const data = (await expiryRuntime.client.getDevice(DEVICE_IDS.shock)).data;
      return data.shock === 0;
    }, 1500);
    assert.deepEqual(
      (await expiryRuntime.client.getDevice(DEVICE_IDS.shock)).data,
      { shock: 0, voltage: 7 },
    );
    assert.equal(isolatedMain.events.some((event) => (
      event.kind === 'capability'
      && event.deviceId === DEVICE_IDS.shock
      && event.capability === 'shock'
      && event.action === 'stop'
    )), true);
    assert.equal(isolatedMain.events.some((event) => event.kind === 'stop-all'), false);

    await expiryRuntime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.strength,
      capability: 'strength',
      value: 9,
      durationMs: 30000,
    });
    assert.equal((await expiryRuntime.client.getDevice(DEVICE_IDS.strength)).data.power, 9);
    await waitFor(
      () => isolatedMain.events.some((event) => (
        event.kind === 'stop-all' && event.trigger === 'lease-expired'
      )),
      7000,
    );
    assertAllZero(await readAll(expiryRuntime.client));
    await expiryRuntime.runtime.shutdown('post-watchdog-expiry-cleanup');

    shutdownRuntime = createIsolatedRuntime(controlPanelUrl);
    await shutdownRuntime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.strength,
      capability: 'strength',
      value: 8,
      durationMs: 30000,
    });
    await shutdownRuntime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.shock,
      capability: 'shock',
      value: 6,
      durationMs: 30000,
    });
    assert.equal((await shutdownRuntime.client.getDevice(DEVICE_IDS.strength)).data.power, 8);
    assert.deepEqual(
      (await shutdownRuntime.client.getDevice(DEVICE_IDS.shock)).data,
      { shock: 1, voltage: 6 },
    );

    const shutdown = await shutdownRuntime.runtime.shutdown('normal-shutdown-acceptance');
    assert.equal(shutdown.ok, true);
    assert.equal(isolatedMain.events.some((event) => (
      event.kind === 'stop-all' && event.reason === 'normal-shutdown-acceptance'
    )), true);
    assertAllZero(await readAll(shutdownRuntime.client));

    const finalStop = await shutdownRuntime.client.stopAll({
      clientId: 'xiaonian-client',
      reason: 'final-explicit-readback',
    });
    assert.equal(finalStop.ok, true);
    assertAllZero(await readAll(shutdownRuntime.client));
    assert.equal(isolatedMain.events.some((event) => (
      event.kind === 'stop-all' && event.reason === 'final-explicit-readback'
    )), true);
  } finally {
    if (expiryRuntime?.runtime.watchdog.status().state !== 'shutdown') {
      await expiryRuntime.runtime.shutdown('acceptance-cleanup').catch(() => {});
    }
    if (shutdownRuntime?.runtime.watchdog.status().state !== 'shutdown') {
      await shutdownRuntime.runtime.shutdown('acceptance-cleanup').catch(() => {});
    }
    await isolatedMain.close();
  }
});

test('isolated HTTP YCY output stays local-fail-closed when the YCY switch is disabled', { timeout: 10000 }, async () => {
  const isolatedMain = createIsolatedMainClient();
  const controlPanelUrl = await isolatedMain.start();
  let runtime;

  try {
    runtime = createIsolatedRuntime(controlPanelUrl, { ycyEnabled: false });
    await assert.rejects(
      runtime.runtime.outputScheduler.start({
        deviceId: DEVICE_IDS.ycy,
        capability: 'ycy.speed',
        channel: 'A',
        speedPercent: 50,
        durationMs: 100,
      }),
      (error) => error.code === 'YCY_DISABLED',
    );
    assert.equal(isolatedMain.events.length, 0);
    assertAllZero(await readAll(runtime.client));
  } finally {
    if (runtime?.runtime.watchdog.status().state !== 'shutdown') {
      await runtime.runtime.shutdown('ycy-disabled-acceptance-cleanup').catch(() => {});
    }
    await isolatedMain.close();
  }
});

test('isolated HTTP YCY main-client contract schedules speed and mode through the production adapter', { timeout: 10000 }, async () => {
  const isolatedMain = createIsolatedMainClient();
  const controlPanelUrl = await isolatedMain.start();
  let runtime;

  try {
    runtime = createIsolatedRuntime(controlPanelUrl);
    await runtime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.ycy,
      capability: 'ycy.speed',
      channel: 'A',
      speedPercent: 50,
      durationMs: 100,
    });
    assert.equal((await runtime.client.getDevice(DEVICE_IDS.ycy)).data.speeds.A, 20);
    assert.deepEqual(isolatedMain.events.slice(0, 2).map((event) => event.kind), ['heartbeat', 'capability']);
    assert.equal(isolatedMain.events[1].capability, 'ycy.speed');
    assert.deepEqual(isolatedMain.events[1].input, { channel: 'A', speedRaw: 20, speedPercent: 50, durationMs: 100 });
    await waitFor(
      async () => (await runtime.client.getDevice(DEVICE_IDS.ycy)).data.speeds.A === 0,
      1500,
    );
    assert.equal(isolatedMain.events.some((event) => (
      event.kind === 'capability'
      && event.deviceId === DEVICE_IDS.ycy
      && event.capability === 'ycy.speed'
      && event.action === 'stop'
      && event.input.channel === 'A'
    )), true);

    await runtime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.ycy,
      capability: 'ycy.mode',
      channel: 'B',
      mode: 3,
      durationMs: 100,
    });
    assert.equal((await runtime.client.getDevice(DEVICE_IDS.ycy)).data.modes.B, 3);
    await waitFor(
      async () => (await runtime.client.getDevice(DEVICE_IDS.ycy)).data.modes.B === 0,
      1500,
    );

    const finalStop = await runtime.client.stopAll({
      clientId: 'xiaonian-client',
      reason: 'final-ycy-explicit-readback',
    });
    assert.equal(finalStop.ok, true);
    assertAllZero(await readAll(runtime.client));
  } finally {
    if (runtime?.runtime.watchdog.status().state !== 'shutdown') {
      await runtime.runtime.shutdown('ycy-acceptance-cleanup').catch(() => {});
    }
    await isolatedMain.close();
  }
});

test('isolated HTTP DG-Lab output stays local-fail-closed when the DG-Lab switch is disabled', { timeout: 10000 }, async () => {
  const isolatedMain = createIsolatedMainClient();
  const controlPanelUrl = await isolatedMain.start();
  let runtime;

  try {
    runtime = createIsolatedRuntime(controlPanelUrl, { dglabEnabled: false });
    await assert.rejects(
      runtime.runtime.outputScheduler.start({
        deviceId: DEVICE_IDS.dglab,
        capability: 'dglab.intensity',
        channel: 'A',
        value: 50,
        durationMs: 100,
      }),
      (error) => error.code === 'DGLAB_DISABLED',
    );
    await assert.rejects(
      runtime.runtime.outputScheduler.start({
        deviceId: DEVICE_IDS.dglab,
        capability: 'dglab.pulse',
        channel: 'A',
        frames: [{ frequency: 10, intensity: 20 }],
        durationMs: 100,
      }),
      (error) => error.code === 'DGLAB_DISABLED',
    );
    assert.equal(isolatedMain.events.length, 0);
    assertAllZero(await readAll(runtime.client));
  } finally {
    if (runtime?.runtime.watchdog.status().state !== 'shutdown') {
      await runtime.runtime.shutdown('dglab-disabled-acceptance-cleanup').catch(() => {});
    }
    await isolatedMain.close();
  }
});

test('isolated HTTP DG-Lab main-client contract schedules intensity through the production adapter', { timeout: 10000 }, async () => {
  const isolatedMain = createIsolatedMainClient();
  const controlPanelUrl = await isolatedMain.start();
  let runtime;

  try {
    runtime = createIsolatedRuntime(controlPanelUrl, { dglabIntensityMax: 80 });
    await runtime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.dglab,
      capability: 'dglab.intensity',
      channel: 'A',
      value: 120,
      durationMs: 100,
    });
    assert.equal((await runtime.client.getDevice(DEVICE_IDS.dglab)).data.strengths.A, 80);
    assert.deepEqual(isolatedMain.events.slice(0, 2).map((event) => event.kind), ['heartbeat', 'capability']);
    assert.equal(isolatedMain.events[1].capability, 'dglab.intensity');
    assert.deepEqual(isolatedMain.events[1].input, { channel: 'A', value: 80, durationMs: 100 });
    await waitFor(
      async () => (await runtime.client.getDevice(DEVICE_IDS.dglab)).data.strengths.A === 0,
      1500,
    );
    assert.equal(isolatedMain.events.some((event) => (
      event.kind === 'capability'
      && event.deviceId === DEVICE_IDS.dglab
      && event.capability === 'dglab.intensity'
      && event.action === 'stop'
      && event.input.channel === 'A'
    )), true);

    await runtime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.dglab,
      capability: 'dglab.intensity',
      channel: 'B',
      value: 70,
      durationMs: 100,
    });
    assert.equal((await runtime.client.getDevice(DEVICE_IDS.dglab)).data.strengths.B, 70);
    await waitFor(
      async () => (await runtime.client.getDevice(DEVICE_IDS.dglab)).data.strengths.B === 0,
      1500,
    );

    const finalStop = await runtime.client.stopAll({
      clientId: 'xiaonian-client',
      reason: 'final-dglab-explicit-readback',
    });
    assert.equal(finalStop.ok, true);
    assertAllZero(await readAll(runtime.client));
  } finally {
    if (runtime?.runtime.watchdog.status().state !== 'shutdown') {
      await runtime.runtime.shutdown('dglab-acceptance-cleanup').catch(() => {});
    }
    await isolatedMain.close();
  }
});

test('isolated HTTP DG-Lab main-client contract schedules pulse through the production adapter', { timeout: 10000 }, async () => {
  const isolatedMain = createIsolatedMainClient();
  const controlPanelUrl = await isolatedMain.start();
  let runtime;

  try {
    runtime = createIsolatedRuntime(controlPanelUrl);
    const frames = [{ frequency: 10, intensity: 20 }, { frequency: 120, intensity: 80 }];
    await runtime.runtime.outputScheduler.start({
      deviceId: DEVICE_IDS.dglab,
      capability: 'dglab.pulse',
      channel: 'B',
      frames,
      version: 3,
      durationMs: 100,
    });
    const active = await runtime.client.getDevice(DEVICE_IDS.dglab);
    assert.equal(active.data.pulses.B.running, true);
    assert.deepEqual(active.data.pulses.B.frames, frames);
    assert.deepEqual(isolatedMain.events.slice(0, 2).map((event) => event.kind), ['heartbeat', 'capability']);
    assert.equal(isolatedMain.events[1].capability, 'dglab.pulse');
    assert.deepEqual(isolatedMain.events[1].input, { channel: 'B', frames, version: 3, durationMs: 100 });
    await waitFor(async () => {
      const data = (await runtime.client.getDevice(DEVICE_IDS.dglab)).data;
      return data.pulses.B.running === false && data.pulses.B.frames.length === 0;
    }, 1500);
    assert.equal(isolatedMain.events.some((event) => (
      event.kind === 'capability'
      && event.deviceId === DEVICE_IDS.dglab
      && event.capability === 'dglab.pulse'
      && event.action === 'stop'
      && event.input.channel === 'B'
    )), true);

    const finalStop = await runtime.client.stopAll({
      reason: 'final-dglab-pulse-explicit-readback',
    });
    assert.equal(finalStop.ok, true);
    assertAllZero(await readAll(runtime.client));
  } finally {
    if (runtime?.runtime.watchdog.status().state !== 'shutdown') {
      await runtime.runtime.shutdown('dglab-pulse-acceptance-cleanup').catch(() => {});
    }
    await isolatedMain.close();
  }
});
