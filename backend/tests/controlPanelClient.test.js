'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const { afterEach, describe, test } = require('node:test');
const { CONTROL_PANEL_METHODS, HttpControlPanelClient, assertControlPanelClient } = require('../services/controlPanelClient');
const { InMemoryControlPanelClient } = require('../services/inMemoryControlPanelClient');
const { strengthDevice } = require('./helpers');

const servers = [];

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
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

describe('controlPanelClient interface', () => {
  test('both adapters expose the exact shared methods', () => {
    const memory = assertControlPanelClient(new InMemoryControlPanelClient());
    const httpClient = assertControlPanelClient(new HttpControlPanelClient({ candidates: ['http://127.0.0.1:1'] }));
    for (const method of CONTROL_PANEL_METHODS) {
      assert.equal(typeof memory[method], 'function');
      assert.equal(typeof httpClient[method], 'function');
    }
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
});
