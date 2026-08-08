'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const vm = require('node:vm');
const { afterEach, describe, test } = require('node:test');
const express = require('express');
const { createProxyHandler, requestStopAll, targetFor } = require('../src/proxy');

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

function hudRenderHarness({ innerWidth = 1280, innerHeight = 900, extensionSettings = {}, fetchImpl } = {}) {
  const extensionPath = path.join(__dirname, '..', 'ui', 'extension.js');
  const source = `${fs.readFileSync(extensionPath, 'utf8')
    .replace(/^import .*;\r?\n/gm, '')
    .replace('export async function init()', 'async function init()')}\nglobalThis.__hudTest = { state, render, preferences, persistPreferences, applyCollapsedPreference, handleViewportResize, registerFunctionTools, handleClick, startTour, endTour, showTourStep, TOUR_STEPS, tourState };`;
  let html = '';
  let renderCount = 0;
  let focusCount = 0;
  const queryElements = new Map();
  const bodyChildren = [];
  function createNode(rect = { top: 120, right: 360, bottom: 180, left: 40, width: 320, height: 60 }) {
    const classes = new Set();
    const listeners = new Map();
    const node = {
      dataset: {},
      style: { setProperty() {} },
      className: '',
      innerHTML: '',
      removed: false,
      classList: {
        add: (...names) => names.forEach((name) => classes.add(name)),
        remove: (...names) => names.forEach((name) => classes.delete(name)),
        contains: (name) => classes.has(name),
      },
      addEventListener(type, listener) { listeners.set(type, listener); },
      getBoundingClientRect: () => ({ ...rect }),
      scrollIntoView() {},
      remove() {
        node.removed = true;
        const index = bodyChildren.indexOf(node);
        if (index >= 0) bodyChildren.splice(index, 1);
      },
    };
    return node;
  }
  const focusedControl = {
    dataset: { setting: 'strengthMax' },
    classList: { contains: (name) => name === 'interactable' },
  };
  const replacementControl = {
    dataset: { setting: 'strengthMax' },
    classList: { contains: (name) => name === 'interactable' },
    focus() {
      focusCount += 1;
      documentLike.activeElement = replacementControl;
    },
  };
  const root = {
    dataset: {},
    style: { setProperty() {} },
    contains: (element) => element === documentLike.activeElement,
    querySelector(selector) {
      if (selector === '[data-setting="strengthMax"]') return replacementControl;
      return null;
    },
    get innerHTML() { return html; },
    set innerHTML(value) {
      html = value;
      renderCount += 1;
    },
  };
  const documentLike = {
    activeElement: focusedControl,
    body: {
      appendChild(node) {
        bodyChildren.push(node);
        return node;
      },
    },
    createElement: () => createNode(),
    getElementById: (id) => id === 'st-iot-bridge-hud' ? root : null,
    querySelector: (selector) => queryElements.get(selector) || null,
  };
  const context = {
    console,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    JSON,
    Error,
    Promise,
    encodeURIComponent,
    innerWidth,
    innerHeight,
    addEventListener() {},
    clearInterval() {},
    setInterval() { return 1; },
    clearTimeout() {},
    setTimeout(callback) { callback(); return 1; },
    document: documentLike,
    CSS: { escape: (value) => String(value) },
    extension_settings: extensionSettings,
    saveSettingsDebounced() {},
    getRequestHeaders: () => ({}),
    getContext: () => ({}),
    setExtensionPrompt() {},
    extension_prompt_roles: { SYSTEM: 0 },
    extension_prompt_types: { IN_CHAT: 0 },
    escapeHtml: (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]),
    deviceId: (device) => String(device?.id || device?.deviceId || ''),
    online: (device) => device?.connected !== false,
    supports: (device, capability) => (device?.capabilities || []).includes(capability),
    selectDevice: () => null,
    fetch: fetchImpl || (() => { throw new Error('render test must not issue network requests'); }),
    EventSource: class {},
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: extensionPath });
  return {
    runtime: context.__hudTest,
    html: () => html,
    renderCount: () => renderCount,
    focusCount: () => focusCount,
    bodyChildren,
    createNode,
    setQueryElement(selector, element) { queryElements.set(selector, element); },
  };
}

describe('SillyTavern thin proxy', () => {
  test('public proxy entry points only accept a loopback HTTP XiaoNian backend', () => {
    assert.doesNotThrow(() => createProxyHandler({ backendUrl: 'http://127.0.0.1:5280' }));
    assert.throws(() => createProxyHandler({ backendUrl: 'https://example.com' }), /loopback HTTP URL/);
    assert.throws(() => createProxyHandler({ backendUrl: 'http://192.168.1.10:5280' }), /loopback HTTP URL/);
    assert.throws(() => requestStopAll({ backendUrl: 'http://example.com' }), /loopback HTTP URL/);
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

  test('preserves only the trusted HUD source and defaults every other source to Tavern AI', async () => {
    const sources = [];
    const backendApp = express();
    backendApp.use(express.json());
    backendApp.post('/api/tavern/capability', (req, res) => {
      sources.push(req.get('x-st-source'));
      res.json({ ok: true });
    });
    const backend = await listen(backendApp);
    const pluginApp = express();
    pluginApp.use(express.json());
    pluginApp.use('/api/plugins/st-iot-bridge', createProxyHandler({ backendUrl: backend.url }));
    const plugin = await listen(pluginApp);

    for (const source of ['sillytavern-hud', 'SILLYTAVERN-HUD', 'manual', '']) {
      await fetch(`${plugin.url}/api/plugins/st-iot-bridge/capability`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(source ? { 'X-ST-Source': source } : {}) },
        body: JSON.stringify({ value: 1 }),
      });
    }

    assert.deepEqual(sources, ['sillytavern-hud', 'sillytavern-ai', 'sillytavern-ai', 'sillytavern-ai']);
  });

  test('request data and forwarding headers cannot redirect the fixed XiaoNian upstream', async () => {
    const trustedRequests = [];
    const trustedApp = express();
    trustedApp.get('/api/tavern/status', (req, res) => {
      trustedRequests.push({ url: req.originalUrl, headers: req.headers });
      res.json({ ok: true, backend: 'trusted' });
    });
    const trusted = await listen(trustedApp);

    let decoyRequests = 0;
    const decoyApp = express();
    decoyApp.use((_req, res) => {
      decoyRequests += 1;
      res.json({ ok: true, backend: 'decoy' });
    });
    const decoy = await listen(decoyApp);

    const pluginApp = express();
    pluginApp.use('/api/plugins/st-iot-bridge', createProxyHandler({ backendUrl: trusted.url }));
    const plugin = await listen(pluginApp);
    const injectedTarget = `${decoy.url}/private`;
    const response = await fetch(`${plugin.url}/api/plugins/st-iot-bridge/status?backendUrl=${encodeURIComponent(injectedTarget)}`, {
      headers: {
        Authorization: 'Bearer browser-session-marker',
        Cookie: 'session=browser-session-marker',
        Forwarded: `host=127.0.0.1:${decoy.server.address().port};proto=http`,
        'X-CSRF-Token': 'csrf-marker',
        'X-Forwarded-Host': `127.0.0.1:${decoy.server.address().port}`,
        'X-Original-URL': injectedTarget,
        'X-ST-Source': 'untrusted-client',
      },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, backend: 'trusted' });
    assert.equal(decoyRequests, 0);
    assert.equal(trustedRequests.length, 1);
    assert.equal(trustedRequests[0].url, `/api/tavern/status?backendUrl=${encodeURIComponent(injectedTarget)}`);
    assert.equal(trustedRequests[0].headers.host, new URL(trusted.url).host);
    assert.equal(trustedRequests[0].headers['x-st-source'], 'sillytavern-ai');
    for (const header of ['authorization', 'cookie', 'forwarded', 'x-csrf-token', 'x-forwarded-host', 'x-original-url']) {
      assert.equal(trustedRequests[0].headers[header], undefined, `${header} must stay inside SillyTavern`);
    }
  });

  test('encoded path escape attempts are rejected before reaching XiaoNian', async () => {
    let backendRequests = 0;
    const backendApp = express();
    backendApp.use((_req, res) => {
      backendRequests += 1;
      res.json({ ok: true });
    });
    const backend = await listen(backendApp);
    const pluginApp = express();
    pluginApp.use('/api/plugins/st-iot-bridge', createProxyHandler({ backendUrl: backend.url }));
    const plugin = await listen(pluginApp);

    const response = await fetch(`${plugin.url}/api/plugins/st-iot-bridge/%252e%252e/status`);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error.code, 'XIAONIAN_BACKEND_UNAVAILABLE');
    assert.equal(backendRequests, 0);
  });

  test('SillyTavern CSRF rejection happens before proxying and valid failures propagate', async () => {
    const csrfToken = 'test-csrf-token';
    let backendRequests = 0;
    const backendApp = express();
    backendApp.use(express.json());
    backendApp.post('/api/tavern/shock', (req, res) => {
      backendRequests += 1;
      assert.equal(req.get('x-csrf-token'), undefined, 'the SillyTavern CSRF token must not leave SillyTavern');
      assert.equal(req.get('x-st-source'), 'sillytavern-ai');
      res.set('X-XiaoNian-Internal', 'hidden').status(409).json({
        ok: false,
        error: { code: 'SAFETY_CONSENT_REQUIRED', message: 'safety consent required' },
      });
    });
    const backend = await listen(backendApp);
    const pluginApp = express();
    pluginApp.use(express.json());
    pluginApp.use('/api/plugins/st-iot-bridge', (req, res, next) => {
      if (req.method !== 'POST' || req.get('x-csrf-token') === csrfToken) return next();
      return res.status(403).json({ error: { code: 'CSRF_REJECTED' } });
    });
    pluginApp.use('/api/plugins/st-iot-bridge', createProxyHandler({ backendUrl: backend.url }));
    const plugin = await listen(pluginApp);

    const rejected = await fetch(`${plugin.url}/api/plugins/st-iot-bridge/shock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ intensity: 5 }),
    });
    assert.equal(rejected.status, 403);
    assert.deepEqual(await rejected.json(), { error: { code: 'CSRF_REJECTED' } });
    assert.equal(backendRequests, 0);

    const accepted = await fetch(`${plugin.url}/api/plugins/st-iot-bridge/shock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ intensity: 5 }),
    });
    assert.equal(accepted.status, 409);
    assert.deepEqual(await accepted.json(), {
      ok: false,
      error: { code: 'SAFETY_CONSENT_REQUIRED', message: 'safety consent required' },
    });
    assert.equal(accepted.headers.get('x-xiaonian-internal'), null);
    assert.equal(backendRequests, 1);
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

  test('game tool keeps the requested type and configuration when selecting its device', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'ui', 'extension.js'), 'utf8');
    assert.match(source, /post\('\/game\/start',\s*\{\s*deviceId:\s*resolveToolDevice\(id\),\s*type,\s*config\s*\}\)/);
  });

  test('registers and executes the legacy trigger_device alias beside the current tools', async () => {
    const requests = [];
    const harness = hudRenderHarness({
      fetchImpl: async (url, options) => {
        requests.push({ url, options });
        return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, accepted: true }) };
      },
    });
    harness.runtime.state.devices = [
      { id: 'legacy-strength', type: 'TD01', connected: true, capabilities: ['strength'] },
      { id: 'other-shock', type: 'DIANJI', connected: true, capabilities: ['shock'] },
    ];
    const tools = [];
    harness.runtime.registerFunctionTools({ registerFunctionTool: (definition) => tools.push(definition) });
    const names = tools.map((definition) => definition.name);
    assert.ok(names.includes('trigger_shock'));
    assert.ok(names.includes('set_device_strength'));
    assert.ok(names.includes('trigger_device'));

    const legacy = tools.find((definition) => definition.name === 'trigger_device');
    assert.deepEqual(Array.from(legacy.parameters.required), ['deviceType', 'intensity', 'durationMs']);
    assert.deepEqual(JSON.parse(await legacy.action({
      deviceType: 'TD01',
      deviceCapability: 'vibe',
      intensity: 7,
      durationMs: 150,
    })), { ok: true, accepted: true });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].url, '/api/plugins/st-iot-bridge/command');
    assert.equal(requests[0].options.headers['X-ST-Source'], 'sillytavern-ai');
    assert.deepEqual(JSON.parse(requests[0].options.body), {
      deviceId: 'legacy-strength',
      deviceType: 'TD01',
      deviceCapability: 'vibe',
      value: 7,
      durationMs: 150,
    });
  });

  test('auto-collapses only a first compact HUD while explicit preferences win', () => {
    const compact = hudRenderHarness({ innerWidth: 375, innerHeight: 700 });
    assert.equal(compact.runtime.applyCollapsedPreference(), true);
    assert.equal(compact.runtime.state.collapsed, true);
    assert.equal(Object.hasOwn(compact.runtime.preferences(), 'collapsed'), false);

    compact.runtime.persistPreferences({ collapsed: false });
    assert.equal(compact.runtime.applyCollapsedPreference(), false);

    const roomyExplicitCollapsed = hudRenderHarness({
      innerWidth: 1440,
      innerHeight: 1000,
      extensionSettings: { xiaonianBridge: { selectedId: '', collapsed: true, dock: 'right', opacity: 94 } },
    });
    assert.equal(roomyExplicitCollapsed.runtime.applyCollapsedPreference(), true);

    const compactExplicitOpen = hudRenderHarness({
      innerWidth: 375,
      innerHeight: 700,
      extensionSettings: { xiaonianBridge: { selectedId: '', collapsed: false, dock: 'right', opacity: 94 } },
    });
    assert.equal(compactExplicitOpen.runtime.applyCollapsedPreference(), false);
  });

  test('help runs the current-element onboarding tour and restores HUD state', async () => {
    const harness = hudRenderHarness({ innerWidth: 375, innerHeight: 700 });
    const elements = new Map();
    for (const [index, step] of Array.from(harness.runtime.TOUR_STEPS).entries()) {
      if (elements.has(step.selector)) continue;
      const element = harness.createNode({
        top: 80 + index * 10,
        right: 360,
        bottom: 130 + index * 10,
        left: 40,
        width: 320,
        height: 50,
      });
      elements.set(step.selector, element);
      harness.setQueryElement(step.selector, element);
    }
    harness.runtime.state.collapsed = true;
    harness.runtime.state.settingsOpen = false;
    harness.runtime.state.activePanel = 'safety';
    const helpButton = { dataset: { action: 'help' } };

    await harness.runtime.handleClick({ target: { closest: () => helpButton } });

    assert.equal(harness.runtime.tourState.active, true);
    assert.equal(harness.bodyChildren.length, 2);
    assert.equal(elements.get(harness.runtime.TOUR_STEPS[0].selector).classList.contains('st-iot-tour-highlight'), true);
    assert.match(harness.runtime.tourState.tooltip.innerHTML, /设备状态面板/);
    assert.match(harness.runtime.tourState.tooltip.innerHTML, /1 \/ 11/);

    harness.runtime.showTourStep(1);
    assert.equal(harness.runtime.state.collapsed, false);
    assert.equal(elements.get(harness.runtime.TOUR_STEPS[1].selector).classList.contains('st-iot-tour-highlight'), true);
    assert.doesNotMatch(JSON.stringify(Array.from(harness.runtime.TOUR_STEPS)), /BLE|MQTT|配网|控制权|shared-control|controller-hub/i);

    harness.runtime.endTour();
    assert.equal(harness.runtime.tourState.active, false);
    assert.equal(harness.runtime.state.collapsed, true);
    assert.equal(harness.runtime.state.settingsOpen, false);
    assert.equal(harness.bodyChildren.length, 0);
  });

  test('viewport resize keeps the active onboarding step expanded and highlighted', () => {
    const harness = hudRenderHarness({ innerWidth: 375, innerHeight: 700 });
    const actionPanel = harness.createNode();
    harness.setQueryElement(harness.runtime.TOUR_STEPS[1].selector, actionPanel);
    harness.runtime.state.collapsed = true;
    harness.runtime.startTour();
    harness.runtime.showTourStep(1);

    assert.equal(harness.runtime.state.collapsed, false);
    assert.equal(actionPanel.classList.contains('st-iot-tour-highlight'), true);

    harness.runtime.handleViewportResize();

    assert.equal(harness.runtime.tourState.active, true);
    assert.equal(harness.runtime.tourState.stepIndex, 1);
    assert.equal(harness.runtime.state.collapsed, false);
    assert.equal(actionPanel.classList.contains('st-iot-tour-highlight'), true);
    assert.match(harness.runtime.tourState.tooltip.innerHTML, /2 \/ 11/);
    harness.runtime.endTour();
  });

  test('keeps the accepted HUD stylesheet baseline apart from checkout line endings', () => {
    const style = fs.readFileSync(path.join(__dirname, '..', 'ui', 'style.css'), 'utf8').replace(/\r?\n/g, '\r\n');
    assert.equal(
      crypto.createHash('sha256').update(style).digest('hex').toUpperCase(),
      '7A00789C4DDA71EE172B3B183DC9D53F24A504AE4E083ADF2643632DAF9C25E4',
    );
  });

  test('HUD preserves the original realtime control hierarchy without ownership controls', () => {
    const root = path.join(__dirname, '..');
    const source = fs.readFileSync(path.join(root, 'ui', 'extension.js'), 'utf8');
    const style = fs.readFileSync(path.join(root, 'ui', 'style.css'), 'utf8');

    for (const contract of [
      '酒馆设备状态', '剧情承接', '感应输入', '真机输出状态',
      '震动', '电击', '总控', '管理与调整',
      '安全', '控制', '试运行', 'YCY', 'DG-Lab', '显示', '记录', '全部停止',
    ]) assert.match(source, new RegExp(contract));

    for (const panel of ['safety', 'control', 'channels', 'ycy', 'dglab', 'display', 'logs']) {
      assert.match(source, new RegExp(`\\['${panel}',`));
    }
    for (const selector of [
      '#st-iot-bridge-hud', '.st-iot-hud-runtime', '.st-iot-hud-storyline',
      '.st-iot-hud-grid', '.st-iot-hud-permission', '.st-iot-hud-tools-tabs',
      '.st-iot-hud-tools-panel', '.st-iot-hud-actions', '.st-iot-hud-ycy-editor',
      '.st-iot-hud-ycy-pause', '.st-iot-hud-dglab-editor', '.st-iot-hud-dglab-preview',
    ]) assert.match(style, new RegExp(selector.replace('.', '\\.')));

    assert.match(style, /bottom:\s*88px/);
    assert.match(style, /width:\s*min\(420px,\s*calc\(100vw - 12px\)\)/);
    assert.match(style, /@media \(max-width: 620px\)/);
    assert.match(style, /@media \(max-width: 430px\)/);
    assert.match(source, /st-iot-hud-runtime[\s\S]*?st-iot-hud-storyline[\s\S]*?st-iot-hud-grid[\s\S]*?st-iot-hud-actions[\s\S]*?renderTools\(status, target\)/);
    assert.match(source, /aria-controls="st-iot-hud-panel-\$\{key\}"[\s\S]*?tabindex=/);
    assert.match(source, /role="status" aria-live="polite"/);
    assert.match(source, /state\.interactionActive && Date\.now\(\) - state\.interactionStartedAt < INTERACTION_RENDER_HOLD_MS/);
    assert.match(source, /root\.addEventListener\('pointerdown', beginInteraction\)/);
    assert.match(source, /data-action="select-tools-panel"/);
    assert.match(source, /title="BLE 配网由主客户端提供，本轮未接入"[\s\S]*?disabled/);
    assert.doesNotMatch(source, /\bxn-/);
    assert.doesNotMatch(style, /\.xn-/);
    assert.doesNotMatch(source, /claimControl|releaseControl|shared-control|controller-hub|控制权状态|声明当前控制|接管|释放控制/);
  });

  test('HUD exposes YCY replay through the plugin proxy with preview confirmation', async () => {
    const requests = [];
    const status = {
      gatewayReachable: true,
      configuredEnabled: true,
      safetyConsentAccepted: true,
      ycyEnabled: true,
      watchdog: { state: 'idle', valid: false },
      strengthMax: 50,
      voltageMax: 20,
      maxDurationMs: 5000,
      cooldownMs: 3000,
    };
    const ycyDevice = {
      id: 'ycy-hud-1',
      name: 'YCY HUD 设备',
      connected: true,
      capabilities: ['ycy.speed', 'ycy.mode'],
      data: { speeds: { A: 0, B: 0, C: 0 }, speedPercents: { A: 0, B: 0, C: 0 }, modes: { A: 0, B: 0, C: 0 } },
    };
    const harness = hudRenderHarness({
      fetchImpl: async (url, options = {}) => {
        requests.push({ url, options });
        const body = options.body ? JSON.parse(options.body) : null;
        if (url.endsWith('/status')) return { ok: true, status: 200, text: async () => JSON.stringify(status) };
        if (url.endsWith('/devices')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, devices: [ycyDevice] }) };
        if (url.endsWith('/logs?limit=8')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, entries: [] }) };
        if (url.endsWith('/game/context')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, summary: '等待剧情动作' }) };
        if (url.endsWith('/gddz/ycy/mappings')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, recordings: [] }) };
        if (url.endsWith('/gddz/ycy/recording/import')) {
          assert.equal(body.events.length, 4);
          return { ok: true, status: 200, text: async () => JSON.stringify({
            ok: true,
            recording: { id: 'rec-hud-1', name: body.name, events: body.events },
            compiledReplay: {
              requiresUserPreview: true,
              previewOnly: true,
              actionCount: 2,
              durationMs: 900,
              actions: [{ capability: 'ycy.speed', channel: 'A' }, { capability: 'ycy.mode', channel: 'A' }],
            },
          }) };
        }
        if (url.endsWith('/gddz/ycy/recording/play')) {
          assert.deepEqual(body, { recordingId: 'rec-hud-1', deviceId: 'ycy-hud-1', previewConfirmed: true });
          return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, playbackId: 'play-hud-1', durationMs: 900, dispatch: 'outputScheduler-confirmed-preview' }) };
        }
        if (url.endsWith('/gddz/ycy/replay/play-hud-1/stop')) {
          assert.equal(body.reason, 'sillytavern-hud-replay-stop');
          return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, stopped: true }) };
        }
        throw new Error(`unexpected request ${url}`);
      },
    });
    Object.assign(harness.runtime.state, {
      status,
      devices: [ycyDevice],
      settingsOpen: true,
      activePanel: 'ycy',
    });
    harness.runtime.render();
    assert.match(harness.html(), /YCY 录制回放/);
    assert.match(harness.html(), /data-action="import-ycy-recording"/);
    assert.match(harness.html(), /data-action="play-ycy-replay"/);
    assert.doesNotMatch(harness.html(), /clientId|targetId|WebSocket|MQTT|Token|apiKey|ngrok|localhost\.run/);

    const click = (action) => harness.runtime.handleClick({ target: { closest: () => ({ dataset: { action } }) } });
    await click('import-ycy-recording');
    assert.equal(harness.runtime.state.ycyImport.recording.id, 'rec-hud-1');
    await click('play-ycy-replay');
    assert.equal(harness.runtime.state.ycyArmed, true);
    assert.equal(requests.some((request) => request.url.endsWith('/gddz/ycy/recording/play')), false);
    await click('play-ycy-replay');
    assert.equal(harness.runtime.state.ycyPlayback.playbackId, 'play-hud-1');
    await click('stop-ycy-replay');
    assert.equal(harness.runtime.state.ycyPlayback, null);
    assert.ok(requests.every((request) => request.url.startsWith('/api/plugins/st-iot-bridge/')));
  });

  test('HUD exposes DG-Lab pulse replay through the plugin proxy with preview confirmation', async () => {
    const requests = [];
    const status = {
      gatewayReachable: true,
      configuredEnabled: true,
      safetyConsentAccepted: true,
      dglabEnabled: true,
      watchdog: { state: 'idle', valid: false },
      strengthMax: 50,
      voltageMax: 20,
      maxDurationMs: 5000,
      cooldownMs: 3000,
    };
    const dglabDevice = {
      id: 'dglab-hud-1',
      name: 'DG-Lab HUD 设备',
      connected: true,
      capabilities: ['dglab.pulse', 'dglab.intensity'],
      data: { dglab: { A: 0, B: 0 }, pulseFrames: { A: [], B: [] } },
    };
    const pulse = {
      name: 'DG-Lab HUD pulse',
      channel: 'A',
      durationMs: 1200,
      frames: [{ frequency: 25, intensity: 6 }, { frequency: 40, intensity: 0 }],
    };
    const harness = hudRenderHarness({
      fetchImpl: async (url, options = {}) => {
        requests.push({ url, options });
        const body = options.body ? JSON.parse(options.body) : null;
        if (url.endsWith('/status')) return { ok: true, status: 200, text: async () => JSON.stringify(status) };
        if (url.endsWith('/devices')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, devices: [dglabDevice] }) };
        if (url.endsWith('/logs?limit=8')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, entries: [] }) };
        if (url.endsWith('/game/context')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, summary: '等待剧情动作' }) };
        if (url.endsWith('/gddz/ycy/mappings')) return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, recordings: [] }) };
        if (url.endsWith('/gddz/dglab/pulse/preview')) {
          assert.deepEqual(body, pulse);
          return { ok: true, status: 200, text: async () => JSON.stringify({
            ok: true,
            requiresUserPreview: true,
            previewOnly: true,
            actionCount: 2,
            frameCount: 2,
            durationMs: 1200,
            targetDeviceId: 'secret-dglab-target-should-not-render',
            token: 'visual-token-should-not-render',
            actions: [{ capability: 'dglab.pulse', channel: 'A' }, { capability: 'dglab.clear', channel: 'A' }],
          }) };
        }
        if (url.endsWith('/gddz/dglab/pulse/play')) {
          assert.equal(body.deviceId, 'dglab-hud-1');
          assert.equal(body.previewConfirmed, true);
          assert.deepEqual(body.pulse, pulse);
          assert.equal(body.compiledReplay, undefined);
          assert.equal(body.targetDeviceId, undefined);
          assert.equal(body.token, undefined);
          return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, playbackId: 'dglab-play-hud-1', durationMs: 1200, dispatch: 'outputScheduler-confirmed-preview' }) };
        }
        if (url.endsWith('/gddz/dglab/replay/dglab-play-hud-1/stop')) {
          assert.equal(body.reason, 'sillytavern-hud-dglab-replay-stop');
          return { ok: true, status: 200, text: async () => JSON.stringify({ ok: true, stopped: true }) };
        }
        throw new Error(`unexpected request ${url}`);
      },
    });
    Object.assign(harness.runtime.state, {
      status,
      devices: [dglabDevice],
      dglabPulseText: JSON.stringify(pulse, null, 2),
      settingsOpen: true,
      activePanel: 'dglab',
    });
    harness.runtime.render();
    assert.match(harness.html(), /DG-Lab pulse 回放/);
    assert.match(harness.html(), /data-action="preview-dglab-pulse"/);
    assert.match(harness.html(), /data-action="play-dglab-replay"/);

    const click = (action) => harness.runtime.handleClick({ target: { closest: () => ({ dataset: { action } }) } });
    await click('preview-dglab-pulse');
    assert.deepEqual(harness.runtime.state.dglabImport.pulse, pulse);
    await click('play-dglab-replay');
    assert.equal(harness.runtime.state.dglabArmed, true);
    assert.equal(requests.some((request) => request.url.endsWith('/gddz/dglab/pulse/play')), false);
    await click('play-dglab-replay');
    assert.equal(harness.runtime.state.dglabPlayback.playbackId, 'dglab-play-hud-1');
    await click('stop-dglab-replay');
    assert.equal(harness.runtime.state.dglabPlayback, null);
    assert.ok(requests.every((request) => request.url.startsWith('/api/plugins/st-iot-bridge/')));
  });

  test('HUD device data remains escaped and routes only through the plugin proxy', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'ui', 'extension.js'), 'utf8');
    assert.match(source, /const PLUGIN_URL = '\/api\/plugins\/st-iot-bridge'/);
    assert.match(source, /fetch\(`\$\{PLUGIN_URL\}\$\{path\}`/);
    assert.match(source, /escapeHtml\(deviceLabel\(device\)\)/);
    assert.match(source, /escapeHtml\(target \? `\$\{deviceLabel\(target\)\}/);
    assert.match(source, /escapeHtml\(logTitle\(entry\)\)/);
    assert.match(source, /escapeHtml\(logNote\(entry\)\)/);
    assert.match(source, /const isCurrentSource = \(\) => state\.monitor === source && state\.monitorId === id/);
    assert.ok((source.match(/if \(!isCurrentSource\(\)\) return;/g) || []).length >= 3);
    assert.doesNotMatch(source, /fetch\(['"`]https?:|new EventSource\(['"`]https?:/);
  });

  test('HUD stop and monitor fallbacks fail safe without changing the original layout', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', 'ui', 'extension.js'), 'utf8');
    assert.match(source, /const escalated = capability && !target;[\s\S]*?const body = capability && target \?[\s\S]*?request\('\/stop'/);
    assert.match(source, /source\.onerror = \(\) => \{[\s\S]*?state\.monitorState = \{\};[\s\S]*?state\.monitorUpdatedAt = null;[\s\S]*?state\.monitorPhase = 'retrying'/);
    assert.match(source, /const anyEnabled = \(?state\.status\.configuredEnabled === true[\s\S]*?const nextEnabled = !anyEnabled;/);
    assert.match(source, /const allTitle = any \? '停止全部设备并关闭总控' : '启用设备总控';/);
  });

  test('focused safety controls redraw after interaction without losing their draft', () => {
    const harness = hudRenderHarness();
    const { state, render } = harness.runtime;
    state.status = {
      gatewayReachable: true,
      strengthMax: 50,
      voltageMax: 20,
      maxDurationMs: 5000,
      cooldownMs: 3000,
      watchdog: { state: 'active', valid: true },
    };
    state.settingsOpen = true;
    state.activePanel = 'safety';
    state.safetyDraft = { strengthMax: 77 };

    render();
    assert.equal(harness.renderCount(), 1, 'focus alone must not suppress a realtime redraw');
    assert.match(harness.html(), /value="77"[^>]*data-setting="strengthMax"/);
    assert.equal(harness.focusCount(), 1, 'redraw restores the focused editor');

    state.interactionActive = true;
    state.interactionStartedAt = Date.now();
    render();
    assert.equal(harness.renderCount(), 1, 'an active pointer or key edit keeps its DOM node stable');

    state.selectInteracting = true;
    state.interactionStartedAt = Date.now() - 6000;
    render();
    assert.equal(harness.renderCount(), 2, 'stale interaction protection must release automatically');
    assert.equal(state.interactionActive, false);
    assert.equal(state.selectInteracting, false);
    assert.match(harness.html(), /value="77"[^>]*data-setting="strengthMax"/);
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
