'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { afterEach, describe, test } = require('node:test');
const { CONTROL_PANEL_METHODS, HttpControlPanelClient, assertControlPanelClient } = require('../services/controlPanelClient');
const { InMemoryControlPanelClient } = require('../services/inMemoryControlPanelClient');
const { strengthDevice } = require('./helpers');

const servers = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections?.();
  })));
});

function listen(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      servers.push(server);
      resolve(`http://127.0.0.1:${server.address().port}`);
    });
  });
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function waitFor(predicate, timeoutMs = 1000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error('condition was not met before timeout');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

async function assertUpstreamError(promise, { code, status, message, payload }) {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    assert.equal(error.message, message);
    assert.deepEqual(error.details, payload);
    return true;
  });
}

describe('controlPanelClient interface', () => {
  test('both adapters expose the exact shared methods', () => {
    const memory = assertControlPanelClient(new InMemoryControlPanelClient());
    const httpClient = assertControlPanelClient(new HttpControlPanelClient({ candidates: ['http://127.0.0.1:1'] }));
    for (const method of CONTROL_PANEL_METHODS) {
      assert.equal(typeof memory[method], 'function');
      assert.equal(typeof httpClient[method], 'function');
    }
  });

  test('control-panel URL credentials are rejected without entering public error details', () => {
    const marker = 'password-marker';
    assert.throws(
      () => new HttpControlPanelClient({ baseUrl: `http://user:${marker}@127.0.0.1:5278` }),
      (error) => {
        assert.equal(error.code, 'CONTROL_PANEL_URL_INVALID');
        assert.doesNotMatch(error.message, new RegExp(marker));
        assert.doesNotMatch(JSON.stringify(error.details || {}), new RegExp(marker));
        return true;
      },
    );
  });

  test('in-memory adapter supports observable device, capability, reporting and stop behavior', async () => {
    const client = new InMemoryControlPanelClient({ devices: [{ ...strengthDevice(), capabilities: ['strength', 'reporting'] }] });
    assert.equal((await client.listDevices()).length, 1);
    await client.invokeCapability('motor-1', 'strength', 'set', { value: 23 });
    assert.equal((await client.getDevice('motor-1')).data.power, 23);
    await client.setReportDelay('motor-1', 750);
    assert.equal((await client.getDevice('motor-1')).data.report_delay_ms, 750);
    await client.stopAll({ reason: 'contract-test' });
    assert.equal((await client.getDevice('motor-1')).data.power, 0);
  });

  test('discovery rejects a generic 200 site and selects the next valid candidate', async () => {
    const wrong = await listen((_req, res) => json(res, 200, { ok: true }));
    const valid = await listen((req, res) => {
      if (req.url === '/api/hello') return json(res, 200, { message: 'Hello from Express backend!' });
      if (req.url === '/api/devices') return json(res, 200, [strengthDevice()]);
      return json(res, 404, { error: { code: 'NOT_FOUND', message: 'not found' } });
    });
    const client = new HttpControlPanelClient({ candidates: [wrong, valid], timeoutMs: 500 });
    const result = await client.discover();
    assert.equal(result.baseUrl, valid);
    assert.equal(result.devices[0].id, 'motor-1');
  });

  test('invalid JSON cannot satisfy control-panel discovery', async () => {
    const invalid = await listen((req, res) => {
      if (req.url === '/api/hello') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{invalid');
        return;
      }
      if (req.url === '/api/devices') return json(res, 200, [strengthDevice()]);
      return json(res, 404, {});
    });
    const client = new HttpControlPanelClient({ baseUrl: invalid, timeoutMs: 500 });
    await assert.rejects(client.discover(), (error) => {
      assert.equal(error.code, 'CONTROL_PANEL_NOT_FOUND');
      assert.deepEqual(error.details.failures, [{ baseUrl: invalid, code: 'CONTROL_PANEL_INVALID_RESPONSE' }]);
      return true;
    });
    assert.equal(client.cached, null);
  });

  test('request timeout cannot satisfy control-panel discovery', async () => {
    const baseUrl = await listen(() => {});
    const client = new HttpControlPanelClient({ baseUrl, timeoutMs: 20 });
    await assert.rejects(client.discover(), (error) => {
      assert.equal(error.code, 'CONTROL_PANEL_NOT_FOUND');
      assert.deepEqual(error.details.failures, [{ baseUrl, code: 'CONTROL_PANEL_TIMEOUT' }]);
      return true;
    });
    assert.equal(client.cached, null);
  });

  test('an explicit control-panel URL never falls back to discovery candidates', async () => {
    const explicitWrong = await listen((_req, res) => json(res, 200, { ok: true }));
    let fallbackRequests = 0;
    const fallbackValid = await listen((req, res) => {
      fallbackRequests += 1;
      if (req.url === '/api/hello') return json(res, 200, { message: 'Hello from Express backend!' });
      if (req.url === '/api/devices') return json(res, 200, [strengthDevice()]);
      return json(res, 404, {});
    });
    const client = new HttpControlPanelClient({
      baseUrl: explicitWrong,
      candidates: [fallbackValid],
      timeoutMs: 500,
    });
    await assert.rejects(client.discover(), (error) => error.code === 'CONTROL_PANEL_NOT_FOUND');
    assert.equal(fallbackRequests, 0);
  });

  test('report delay uses the main-client reporting capability contract', async () => {
    let received = null;
    const valid = await listen((req, res) => {
      if (req.url === '/api/hello') return json(res, 200, { message: 'Hello from Express backend!' });
      if (req.url === '/api/devices' && req.method === 'GET') return json(res, 200, [strengthDevice()]);
      if (req.url === '/api/devices/motor-1/capabilities/reporting/actions/setReportDelay' && req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => { body += chunk; });
        req.on('end', () => {
          received = JSON.parse(body);
          json(res, 200, { success: true });
        });
        return;
      }
      return json(res, 404, {});
    });
    const client = new HttpControlPanelClient({ baseUrl: valid, timeoutMs: 500 });
    await client.setReportDelay('motor-1', 750);
    assert.deepEqual(received, {
      input: { ms: 750, delayMs: 750, reportDelayMs: 750, value: 750 },
    });
  });

  test('device, capability, and partial upstream failures stay structured', async () => {
    const failures = new Map([
      ['/api/devices/missing', { status: 404, body: { error: { code: 'DEVICE_NOT_FOUND', message: '设备不存在', details: { deviceId: 'missing' } } } }],
      ['/api/devices/motor-1/capabilities/shock/actions/start', { status: 400, body: { error: { code: 'DEVICE_CAPABILITY_NOT_SUPPORTED', message: '设备不支持该能力' } } }],
      ['/api/device-watchdog/stop-all', { status: 502, body: { error: { code: 'DEVICE_STOP_ALL_PARTIAL', message: '部分设备停止失败', details: { failedDeviceIds: ['motor-2'] } } } }],
    ]);
    const valid = await listen((req, res) => {
      if (req.url === '/api/hello') return json(res, 200, { message: 'Hello from Express backend!' });
      if (req.url === '/api/devices' && req.method === 'GET') return json(res, 200, [strengthDevice()]);
      const failure = failures.get(req.url);
      if (failure) return json(res, failure.status, failure.body);
      return json(res, 404, {});
    });
    const client = new HttpControlPanelClient({ baseUrl: valid, timeoutMs: 500 });
    for (const [request, expected] of [
      [() => client.getDevice('missing'), failures.get('/api/devices/missing')],
      [() => client.invokeCapability('motor-1', 'shock', 'start', { value: 1 }), failures.get('/api/devices/motor-1/capabilities/shock/actions/start')],
      [() => client.stopAll({ reason: 'contract-test' }), failures.get('/api/device-watchdog/stop-all')],
    ]) {
      await assertUpstreamError(request(), {
        code: expected.body.error.code,
        status: expected.status,
        message: expected.body.error.message,
        payload: expected.body,
      });
    }
  });

  test('HTTP device rows are enriched with cached type capabilities', async () => {
    let configRequests = 0;
    const valid = await listen((req, res) => {
      if (req.url === '/api/hello') return json(res, 200, { message: 'Hello from Express backend!' });
      if (req.url === '/api/devices') return json(res, 200, [{ id: 'motor-1', type: 'TD01', connected: true, data: {} }]);
      if (req.url === '/api/device-types/TD01/config') {
        configRequests += 1;
        return json(res, 200, { name: 'motor', capabilities: ['strength'] });
      }
      return json(res, 404, {});
    });
    const client = new HttpControlPanelClient({ baseUrl: valid, timeoutMs: 500 });
    assert.deepEqual((await client.listDevices())[0].capabilities, ['strength']);
    assert.deepEqual((await client.listDevices())[0].capabilities, ['strength']);
    assert.equal(configRequests, 1);
  });

  test('network failure clears discovery cache for the next request', async () => {
    let deviceRequests = 0;
    const valid = await listen((req, res) => {
      if (req.url === '/api/hello') return json(res, 200, { message: 'Hello from Express backend!' });
      if (req.url === '/api/devices') {
        deviceRequests += 1;
        if (deviceRequests >= 2) {
          req.socket.destroy();
          return;
        }
        return json(res, 200, [strengthDevice()]);
      }
      return json(res, 404, {});
    });
    const client = new HttpControlPanelClient({ candidates: [valid], timeoutMs: 500, cacheMs: 60000 });
    await client.discover();
    await assert.rejects(client.listDevices(), (error) => error.code === 'CONTROL_PANEL_UNREACHABLE');
    assert.equal(client.cached, null);
  });

  test('production monitor stream reconnects after disconnect and releases the active stream on close', async () => {
    let monitorRequests = 0;
    let activeStreams = 0;
    const valid = await listen((req, res) => {
      if (req.url === '/api/hello') return json(res, 200, { message: 'Hello from Express backend!' });
      if (req.url === '/api/devices') return json(res, 200, [strengthDevice()]);
      if (req.url !== '/api/devices/motor-1/monitor-stream') return json(res, 404, {});
      monitorRequests += 1;
      const sequence = monitorRequests;
      activeStreams += 1;
      res.once('close', () => { activeStreams -= 1; });
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(`event: ${sequence === 1 ? 'history' : 'update'}\ndata: ${JSON.stringify({ sequence })}\n\n`);
      if (sequence === 1) res.end();
    });
    const client = new HttpControlPanelClient({ baseUrl: valid, timeoutMs: 500 });
    const events = [];
    const errors = [];
    let opens = 0;
    const stream = client.openMonitorStream('motor-1', {
      reconnectMs: 20,
      onOpen: () => { opens += 1; },
      onEvent: (event) => events.push(event),
      onError: (error) => errors.push(error),
    });

    await waitFor(() => monitorRequests === 2 && events.some((row) => row.data.sequence === 2));
    assert.equal(opens, 2);
    assert.deepEqual(events.map((row) => [row.event, row.data.sequence]), [['history', 1], ['update', 2]]);
    assert.equal(errors[0].code, 'MONITOR_STREAM_CLOSED');

    stream.close();
    await stream.done;
    await waitFor(() => activeStreams === 0);
    const callbacksAfterClose = opens + events.length + errors.length;
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(monitorRequests, 2);
    assert.equal(opens + events.length + errors.length, callbacksAfterClose);
  });

  test('closing a monitor stream cancels a pending reconnect delay', async () => {
    let monitorRequests = 0;
    let reportError;
    const firstError = new Promise((resolve) => { reportError = resolve; });
    const valid = await listen((req, res) => {
      if (req.url === '/api/hello') return json(res, 200, { message: 'Hello from Express backend!' });
      if (req.url === '/api/devices') return json(res, 200, [strengthDevice()]);
      if (req.url !== '/api/devices/motor-1/monitor-stream') return json(res, 404, {});
      monitorRequests += 1;
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.end('event: history\ndata: {}\n\n');
    });
    const client = new HttpControlPanelClient({ baseUrl: valid, timeoutMs: 500 });
    const stream = client.openMonitorStream('motor-1', {
      reconnectMs: 60000,
      onError: reportError,
    });
    await firstError;
    stream.close();
    await Promise.race([
      stream.done,
      new Promise((_, reject) => {
        const timer = setTimeout(() => reject(new Error('monitor stream did not close promptly')), 200);
        timer.unref?.();
      }),
    ]);
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(monitorRequests, 1);
  });
});
