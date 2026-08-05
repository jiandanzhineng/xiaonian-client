'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { afterEach, describe, test } = require('node:test');
const express = require('express');
const { createProxyHandler, normalizeBackendUrl, requestStopAll, targetFor } = require('../src/proxy');

const servers = [];
afterEach(async () => Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve)))));

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      servers.push(server);
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

describe('SillyTavern thin proxy', () => {
  test('only accepts a loopback XiaoNian backend', () => {
    assert.equal(normalizeBackendUrl('http://127.0.0.1:5280').hostname, '127.0.0.1');
    assert.throws(() => normalizeBackendUrl('https://example.com'));
    assert.throws(() => normalizeBackendUrl('http://192.168.1.10:5280'));
    assert.throws(() => targetFor('http://127.0.0.1:5280', '/../health'));
    assert.throws(() => targetFor('http://127.0.0.1:5280', '/%2e%2e/health'));
    assert.throws(() => targetFor('http://127.0.0.1:5280', '/%252e%252e/health'));
  });

  test('preserves method, path, query and JSON body but fixes the source as Tavern AI', async () => {
    const backendApp = express();
    backendApp.use(express.json());
    backendApp.post('/api/tavern/capability', (req, res) => res.status(201).json({ ok: true, query: req.query, body: req.body, source: req.get('x-st-source') }));
    const backend = await listen(backendApp);
    const pluginApp = express();
    pluginApp.use(express.json());
    pluginApp.use('/api/plugins/st-iot-bridge', createProxyHandler({ backendUrl: backend.url }));
    const plugin = await listen(pluginApp);
    const response = await fetch(`${plugin.url}/api/plugins/st-iot-bridge/capability?mode=test`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-ST-Source': 'manual' },
      body: JSON.stringify({ value: 12 }),
    });
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { ok: true, query: { mode: 'test' }, body: { value: 12 }, source: 'sillytavern-ai' });
  });

  test('an SSE Accept header cannot disable the timeout on a JSON route', async () => {
    const backendApp = express();
    backendApp.get('/api/tavern/status', () => {});
    const backend = await listen(backendApp);
    const pluginApp = express();
    pluginApp.use('/api/plugins/st-iot-bridge', createProxyHandler({ backendUrl: backend.url, timeoutMs: 80 }));
    const plugin = await listen(pluginApp);
    const response = await fetch(`${plugin.url}/api/plugins/st-iot-bridge/status`, { headers: { Accept: 'text/event-stream' } });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'XIAONIAN_BACKEND_UNAVAILABLE');
  });

  test('an aborted upstream response is not exposed as a successful partial body', async () => {
    const backendApp = express();
    backendApp.get('/api/tavern/status', (_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.write('{"ok":true');
      setImmediate(() => res.destroy());
    });
    const backend = await listen(backendApp);
    const pluginApp = express();
    pluginApp.use('/api/plugins/st-iot-bridge', createProxyHandler({ backendUrl: backend.url, timeoutMs: 500 }));
    const plugin = await listen(pluginApp);
    await assert.rejects(async () => {
      const response = await fetch(`${plugin.url}/api/plugins/st-iot-bridge/status`);
      await response.text();
    });
  });

  test('streams monitor events and closes the upstream request with the browser client', async () => {
    let markUpstreamClosed;
    const upstreamClosed = new Promise((resolve) => { markUpstreamClosed = resolve; });
    const backendApp = express();
    backendApp.get('/api/tavern/devices/demo/monitor-stream', (req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      res.write('event: update\ndata: {"strength":12}\n\n');
      req.once('close', markUpstreamClosed);
    });
    const backend = await listen(backendApp);
    const pluginApp = express();
    pluginApp.use('/api/plugins/st-iot-bridge', createProxyHandler({ backendUrl: backend.url }));
    const plugin = await listen(pluginApp);

    const response = await fetch(`${plugin.url}/api/plugins/st-iot-bridge/devices/demo/monitor-stream`, {
      headers: { Accept: 'text/event-stream' },
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/event-stream/);
    const reader = response.body.getReader();
    const first = await reader.read();
    assert.match(new TextDecoder().decode(first.value), /event: update/);
    await reader.cancel();
    await Promise.race([
      upstreamClosed,
      new Promise((_, reject) => setTimeout(() => reject(new Error('upstream SSE request was not closed')), 1000)),
    ]);
  });

  test('returns a fast structured error while XiaoNian is offline', async () => {
    const pluginApp = express();
    pluginApp.use('/api/plugins/st-iot-bridge', createProxyHandler({ backendUrl: 'http://127.0.0.1:9', timeoutMs: 100 }));
    const plugin = await listen(pluginApp);
    const response = await fetch(`${plugin.url}/api/plugins/st-iot-bridge/status`);
    const body = await response.json();
    assert.equal(response.status, 503);
    assert.equal(body.error.code, 'XIAONIAN_BACKEND_UNAVAILABLE');
  });

  test('plugin exit sends stop to the XiaoNian Tavern route', async () => {
    let stopped = false;
    const backendApp = express();
    backendApp.use(express.json());
    backendApp.post('/api/tavern/stop', (_req, res) => { stopped = true; res.json({ ok: true }); });
    const backend = await listen(backendApp);
    await requestStopAll({ backendUrl: backend.url, timeoutMs: 500 });
    assert.equal(stopped, true);
  });

  test('plugin exit rejects an HTTP success that did not stop devices', async () => {
    const backendApp = express();
    backendApp.post('/api/tavern/stop', (_req, res) => res.json({ ok: false }));
    const backend = await listen(backendApp);
    await assert.rejects(requestStopAll({ backendUrl: backend.url, timeoutMs: 500 }), (error) => error.code === 'STOP_ALL_FAILED');
  });

  test('runtime source contains no direct main-client ports or retired routes', () => {
    const root = path.join(__dirname, '..');
    const files = [
      path.join(root, 'index.js'),
      path.join(root, 'src', 'proxy.js'),
      path.join(root, 'ui', 'extension.js'),
    ];
    const source = files.map((file) => fs.readFileSync(file, 'utf8')).join('\n');
    assert.doesNotMatch(source, /127\.0\.0\.1:(?:3000|5278)/);
    assert.doesNotMatch(source, /device-spirit|controller-hub|reporting-lease|\/api\/provision/);
  });

  test('HUD text escaping protects both markup and attribute boundaries', async () => {
    const moduleUrl = pathToFileURL(path.join(__dirname, '..', 'ui', 'sanitize.mjs')).href;
    const { escapeHtml } = await import(moduleUrl);
    assert.equal(escapeHtml(`<&>"'`), '&lt;&amp;&gt;&quot;&#39;');
    assert.equal(escapeHtml('" autofocus onfocus="bad'), '&quot; autofocus onfocus=&quot;bad');
  });

  test('an explicit unavailable device never silently switches output targets', async () => {
    const moduleUrl = pathToFileURL(path.join(__dirname, '..', 'ui', 'device-selection.mjs')).href;
    const { selectDevice } = await import(moduleUrl);
    const devices = [
      { id: 'chosen', connected: false, capabilities: ['strength'] },
      { id: 'other', connected: true, capabilities: ['strength'] },
    ];
    assert.equal(selectDevice(devices, { selectedId: 'chosen', capability: 'strength' }), null);
    assert.equal(selectDevice(devices, { selectedId: '', defaultDeviceId: 'other', capability: 'strength' }).id, 'other');
    assert.equal(selectDevice(devices, { selectedId: 'other', capability: 'shock' }), null);
  });
});
