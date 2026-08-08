'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { describe, test } = require('node:test');
const { chromium } = require('playwright');

const repoRoot = path.resolve(__dirname, '../../..');
const uiRoot = path.resolve(__dirname, '../ui');
const screenshotRoot = path.join(repoRoot, 'output', 'playwright', 'tavern-gddz-hud');
const PLUGIN_BASE = '/api/plugins/st-iot-bridge';

function contentType(filePath) {
  if (filePath.endsWith('.css')) return 'text/css; charset=utf-8';
  if (filePath.endsWith('.mjs') || filePath.endsWith('.js')) return 'text/javascript; charset=utf-8';
  return 'application/octet-stream';
}

function longRecording() {
  return {
    name: 'first-party-ycy-recording-with-a-very-long-name-that-must-not-break-the-hud-layout',
    channels: ['A', 'B'],
    durationMs: 3200,
    events: [
      { atMs: 0, channel: 'A', speedRaw: 8, durationMs: 300 },
      { atMs: 380, channel: 'A', speedRaw: 0 },
      { atMs: 620, channel: 'B', mode: 3, durationMs: 500 },
      { atMs: 1300, channel: 'B', mode: 0 },
      { atMs: 1800, channel: 'A', speedRaw: 12, durationMs: 700 },
      { atMs: 2700, channel: 'A', speedRaw: 0 },
    ],
  };
}

function longDglabPulse() {
  return {
    name: 'DG-Lab-pulse-with-a-very-long-name-that-must-not-break-the-hud-layout',
    channel: 'A',
    durationMs: 2800,
    frequency: 38,
    frames: [
      { atMs: 0, channel: 'A', frequency: 25, intensity: 8 },
      { atMs: 420, channel: 'A', frequency: 45, intensity: 18 },
      { atMs: 880, channel: 'A', frequency: 55, intensity: 0 },
      { atMs: 1300, channel: 'B', frequency: 35, intensity: 12 },
      { atMs: 2100, channel: 'B', frequency: 35, intensity: 0 },
    ],
  };
}

function scenarioFromRequest(req) {
  try {
    return new URL(req.headers.referer || 'http://127.0.0.1/').searchParams.get('scenario') || 'online';
  } catch (_) {
    return 'online';
  }
}

function pageHtml() {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>XiaoNian Tavern HUD Visual Harness</title>
  <link rel="stylesheet" href="/scripts/extensions/third-party/st-iot-bridge/style.css">
  <style>
    html, body { margin: 0; min-height: 100%; overflow-x: hidden; background: #111827; color: #e5e7eb; font-family: sans-serif; }
    main { min-height: 120vh; padding: 24px; box-sizing: border-box; }
    .fa-solid { display: inline-block; width: 1em; height: 1em; }
    .fa-solid::before { content: ""; display: block; width: 0.72em; height: 0.72em; border-radius: 999px; background: currentColor; opacity: 0.74; }
  </style>
</head>
<body>
  <main id="chat"><h1>Harness</h1><p>Current HUD source under browser inspection.</p></main>
  <script type="module">
    window.__hudErrors = [];
    window.addEventListener('error', event => window.__hudErrors.push(String(event.error?.message || event.message)));
    window.addEventListener('unhandledrejection', event => window.__hudErrors.push(String(event.reason?.message || event.reason)));
    import('/scripts/extensions/third-party/st-iot-bridge/extension.js')
      .then(module => module.init())
      .then(() => { window.__hudReady = true; })
      .catch(error => {
        window.__hudErrors.push(String(error?.message || error));
        window.__hudReady = false;
      });
  </script>
</body>
</html>`;
}

function extensionsStub() {
  return `export const extension_settings = { xiaonianBridge: { collapsed: false, dock: 'right', opacity: 94 } };
export function getContext() {
  window.__registeredTools = window.__registeredTools || [];
  window.__registeredSlashCommands = window.__registeredSlashCommands || [];
  return {
    registerFunctionTool(definition) { window.__registeredTools.push(definition.name); },
    SlashCommandParser: { addCommandObject(command) { window.__registeredSlashCommands.push(command.name); } },
    SlashCommand: { fromProps(properties) { return properties; } },
  };
}`;
}

function scriptStub() {
  return `export const extension_prompt_roles = { SYSTEM: 'system' };
export const extension_prompt_types = { IN_CHAT: 'in_chat' };
export function getRequestHeaders() { return { 'X-CSRF-Token': 'visual-harness' }; }
export function setExtensionPrompt() { window.__promptInstalled = true; }
export function saveSettingsDebounced() { window.__settingsSaved = true; }`;
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  return JSON.parse(text);
}

function statusPayload(scenario = 'online') {
  if (scenario === 'offline') {
    return {
      gatewayReachable: false,
      configuredEnabled: true,
      safetyConsentAccepted: true,
      safetyConsentRequiredVersion: 'visual-harness',
      ycyEnabled: false,
      dglabEnabled: false,
      ycyPause: { paused: false, remainingMs: 0, pauseUntil: null, reason: '' },
      watchdog: { state: 'blocked', valid: false },
      lastError: 'visual harness backend offline state with a long but recoverable message',
    };
  }
  const payload = {
    gatewayReachable: true,
    configuredEnabled: true,
    safetyConsentAccepted: true,
    safetyConsentRequiredVersion: 'visual-harness',
    strengthEnabled: true,
    shockEnabled: true,
    ycyEnabled: true,
    dglabEnabled: true,
    ycySpeedRawMax: 40,
    ycyModeMax: 7,
    dglabIntensityMax: 80,
    defaultDeviceId: 'ycy-visual-main',
    strengthMax: 50,
    voltageMax: 20,
    maxDurationMs: 5000,
    cooldownMs: 3000,
    aiAutonomy: 'passive',
    watchdog: { state: 'idle', valid: true },
    ycyPause: { paused: false, remainingMs: 0, pauseUntil: null, reason: '' },
  };
  if (scenario === 'paused') {
    payload.ycyPause = {
      paused: true,
      remainingMs: 42_000,
      pauseUntil: '2026-08-08T12:00:42.000Z',
      reason: 'visual-harness-pause',
      targetDeviceId: 'secret-ycy-target-should-not-render',
    };
  }
  return payload;
}

function devicesPayload(scenario = 'online') {
  if (scenario === 'offline') return { devices: [] };
  return {
    devices: [
      {
        id: 'ycy-visual-main',
        name: 'Yokonex visual fixture with a long device name that should stay selectable',
        nickname: 'Long YCY visual fixture',
        connected: true,
        capabilities: ['ycy.speed', 'ycy.mode', 'reporting'],
        data: {
          battery: 87,
          reportDelayMs: 250,
          speeds: { A: 0 },
          modes: { B: 0 },
        },
      },
      {
        id: 'classic-strength-device',
        name: 'Classic strength fixture',
        connected: true,
        capabilities: ['strength', 'shock', 'reporting'],
        data: { strength: 0, shock: 0, voltage: 0, battery: 64, reportDelayMs: 1000 },
      },
      {
        id: 'dglab-visual-main',
        name: 'DG-Lab visual fixture with a long device name that should stay selectable',
        nickname: 'Long DG-Lab visual fixture',
        connected: true,
        capabilities: ['dglab.pulse', 'dglab.intensity', 'reporting'],
        data: {
          battery: 76,
          reportDelayMs: 250,
          dglab: { A: 0, B: 0 },
          pulseFrames: { A: [], B: [] },
        },
      },
    ],
  };
}

function ycyMappingsPayload() {
  return {
    recordings: [
      { id: 'recent-one', ...longRecording(), name: 'recent-recording-name-that-is-intentionally-long-for-layout' },
      { id: 'recent-two', ...longRecording(), name: 'recent-two' },
      { id: 'recent-three', ...longRecording(), name: 'recent-three' },
    ],
  };
}

function compiledReplay(recording) {
  return {
    recording: {
      id: 'imported-visual-recording',
      name: recording.name || 'imported-visual-recording',
      channels: recording.channels || ['A'],
      durationMs: recording.durationMs || 3200,
      events: recording.events || [],
    },
    compiledReplay: {
      durationMs: recording.durationMs || 3200,
      actionCount: 4,
      actions: [
        { atMs: 0, capability: 'ycy.speed', channel: 'A', value: 8, durationMs: 300 },
        { atMs: 380, capability: 'ycy.speed', channel: 'A', value: 0 },
        { atMs: 620, capability: 'ycy.mode', channel: 'B', value: 3, durationMs: 500 },
        { atMs: 1300, capability: 'ycy.mode', channel: 'B', value: 0 },
      ],
    },
  };
}

function compiledDglabPulse(pulse) {
  return {
    pulse: {
      id: 'imported-dglab-pulse',
      name: pulse.name || 'imported-dglab-pulse',
      channel: pulse.channel || 'A',
      durationMs: pulse.durationMs || 2800,
    },
    compiledReplay: {
      durationMs: pulse.durationMs || 2800,
      actionCount: 3,
      frameCount: Array.isArray(pulse.frames) ? pulse.frames.length : 4,
      requiresUserPreview: true,
      targetDeviceId: 'secret-dglab-target-should-not-render',
      token: 'visual-token-should-not-render',
      actions: [
        { atMs: 0, capability: 'dglab.pulse', channel: 'A', value: { frequency: 25, intensity: 8 }, durationMs: 420 },
        { atMs: 460, capability: 'dglab.pulse', channel: 'A', value: { frequency: 45, intensity: 18 }, durationMs: 420 },
        { atMs: 930, capability: 'dglab.clear', channel: 'A', value: 0 },
      ],
    },
  };
}

function createHudServer() {
  const requests = [];
  const sseResponses = new Set();
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      requests.push({ method: req.method, path: url.pathname });

      if (url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(pageHtml());
        return;
      }
      if (url.pathname === '/scripts/extensions.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
        res.end(extensionsStub());
        return;
      }
      if (url.pathname === '/script.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
        res.end(scriptStub());
        return;
      }
      const uiPrefix = '/scripts/extensions/third-party/st-iot-bridge/';
      if (url.pathname.startsWith(uiPrefix)) {
        const relative = url.pathname.slice(uiPrefix.length);
        const filePath = path.join(uiRoot, relative);
        if (!filePath.startsWith(uiRoot) || !fs.existsSync(filePath)) {
          res.writeHead(404).end('not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': contentType(filePath) });
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      if (url.pathname.startsWith(`${PLUGIN_BASE}/devices/`) && url.pathname.endsWith('/monitor-stream')) {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
        sseResponses.add(res);
        res.write('event: history\n');
        res.write(`data: ${JSON.stringify({ data: { battery: 87, reportDelayMs: 250, speeds: { A: 0 }, modes: { B: 0 } } })}\n\n`);
        req.on('close', () => sseResponses.delete(res));
        return;
      }

      const scenario = scenarioFromRequest(req);
      if (url.pathname === `${PLUGIN_BASE}/status`) {
        if (scenario === 'offline') {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { message: 'visual harness backend offline state' } }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(statusPayload(scenario)));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/devices`) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(devicesPayload(scenario)));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/logs`) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ entries: [{ ts: Date.now(), kind: 'output', deviceId: 'ycy-visual-main', capability: 'ycy.speed', value: 0, durationMs: 500 }] }));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/game/context`) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ summary: 'visual harness storyline summary with long text for compact rendering' }));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/gddz/ycy/mappings`) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(ycyMappingsPayload()));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/gddz/ycy/recording/import` && req.method === 'POST') {
        const body = await readJsonBody(req);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(compiledReplay(body)));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/gddz/ycy/recording/play` && req.method === 'POST') {
        const body = await readJsonBody(req);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, playbackId: 'visual-playback-1', received: body }));
        return;
      }
      if (url.pathname.startsWith(`${PLUGIN_BASE}/gddz/ycy/replay/`) && url.pathname.endsWith('/stop') && req.method === 'POST') {
        await readJsonBody(req);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, stopped: true }));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/gddz/dglab/pulse/preview` && req.method === 'POST') {
        const body = await readJsonBody(req);
        requests.push({ method: 'POST_BODY', path: url.pathname, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(compiledDglabPulse(body)));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/gddz/dglab/pulse/play` && req.method === 'POST') {
        const body = await readJsonBody(req);
        requests.push({ method: 'POST_BODY', path: url.pathname, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, playbackId: 'visual-dglab-playback-1', durationMs: 2800, received: body }));
        return;
      }
      if (url.pathname.startsWith(`${PLUGIN_BASE}/gddz/dglab/replay/`) && url.pathname.endsWith('/stop') && req.method === 'POST') {
        const body = await readJsonBody(req);
        requests.push({ method: 'POST_BODY', path: url.pathname, body });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, stopped: true }));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/settings` && req.method === 'POST') {
        const body = await readJsonBody(req);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, settings: { ...statusPayload(scenario), ...body } }));
        return;
      }
      if (url.pathname === `${PLUGIN_BASE}/stop` && req.method === 'POST') {
        await readJsonBody(req);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('not found');
    } catch (error) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: { message: error.message } }));
    }
  });
  server.on('close', () => {
    for (const response of sseResponses) response.end();
    sseResponses.clear();
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, requests, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function openHud(browser, serverUrl, { width, height, scenario = 'online', colorScheme = 'dark', panel = 'ycy' }) {
  const context = await browser.newContext({
    viewport: { width, height },
    colorScheme,
    reducedMotion: 'reduce',
    isMobile: width <= 430,
    hasTouch: width <= 430,
  });
  const page = await context.newPage();
  await page.goto(`${serverUrl}/?scenario=${scenario}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__hudReady === true || window.__hudReady === false);
  const errors = await page.evaluate(() => window.__hudErrors || []);
  assert.deepEqual(errors, [], `HUD initialization errors at ${width}px`);
  await page.waitForSelector('#st-iot-bridge-hud');
  const collapse = page.locator('#st-iot-bridge-hud .st-iot-hud-collapse');
  if (await collapse.getAttribute('aria-expanded') === 'false') await collapse.click();
  const toolsToggle = page.locator('#st-iot-bridge-hud [data-action="toggle-tools"]');
  if (await toolsToggle.getAttribute('aria-expanded') !== 'true') await toolsToggle.click();
  await page.locator(`#st-iot-bridge-hud [data-tools-tab="${panel}"]`).click();
  await page.waitForSelector(`#st-iot-hud-panel-${panel}:not([hidden])`);
  return { context, page };
}

async function importArmAndPlay(page) {
  await page.locator('#st-iot-hud-panel-ycy [data-setting="ycy-recording-text"]').evaluate((element, value) => {
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, JSON.stringify(longRecording(), null, 2));
  await page.locator('#st-iot-hud-panel-ycy [data-action="import-ycy-recording"]').dispatchEvent('click');
  await waitForPanelText(page, '已预览', 'import preview');
  const playButton = page.locator('#st-iot-hud-panel-ycy [data-action="play-ycy-replay"]');
  await playButton.dispatchEvent('click');
  await waitForPanelText(page, '确认播放', 'arm replay');
  await playButton.dispatchEvent('click');
  await page.waitForSelector('#st-iot-hud-panel-ycy [data-action="stop-ycy-replay"]');
}

async function importArmAndPlayDglab(page) {
  await page.locator('#st-iot-hud-panel-dglab [data-setting="dglab-pulse-text"]').evaluate((element, value) => {
    element.value = value;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, JSON.stringify(longDglabPulse(), null, 2));
  await page.locator('#st-iot-hud-panel-dglab [data-action="preview-dglab-pulse"]').dispatchEvent('click');
  await waitForPanelText(page, '已预览', 'DG-Lab import preview', '#st-iot-hud-panel-dglab');
  const playButton = page.locator('#st-iot-hud-panel-dglab [data-action="play-dglab-replay"]');
  await playButton.dispatchEvent('click');
  await waitForPanelText(page, '确认播放', 'DG-Lab arm replay', '#st-iot-hud-panel-dglab');
  await playButton.dispatchEvent('click');
  await page.waitForSelector('#st-iot-hud-panel-dglab [data-action="stop-dglab-replay"]');
}

async function waitForPanelText(page, expected, label, panelSelector = '#st-iot-hud-panel-ycy') {
  try {
    await page.waitForFunction(({ selector, text }) => document.querySelector(selector)?.textContent?.includes(text), { selector: panelSelector, text: expected }, { timeout: 5000 });
  } catch (error) {
    const panelText = await page.locator(panelSelector).innerText().catch(() => '<missing panel>');
    const errors = await page.evaluate(() => window.__hudErrors || []).catch(() => []);
    throw new Error(`${label} did not reach ${expected}; panel text: ${panelText}; browser errors: ${errors.join(' | ')}`);
  }
}

async function layoutIssues(page, { touch = false } = {}) {
  return page.evaluate(({ touch }) => {
    const issues = [];
    const root = document.querySelector('#st-iot-bridge-hud');
    const visible = (element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    };
    const addBoxIssues = (element, label, strictSize = true) => {
      if (!visible(element)) return;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (rect.width <= 1 || rect.height <= 1) issues.push(`${label} has no positive visible box`);
      if (style.writingMode && style.writingMode.startsWith('vertical')) issues.push(`${label} uses vertical writing mode`);
      if (strictSize && element.scrollWidth > element.clientWidth + 1) issues.push(`${label} clips horizontally (${element.scrollWidth} > ${element.clientWidth})`);
      if (strictSize && element.scrollHeight > element.clientHeight + 1) issues.push(`${label} clips vertically (${element.scrollHeight} > ${element.clientHeight})`);
    };

    if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) {
      issues.push(`document horizontal overflow ${document.documentElement.scrollWidth} > ${document.documentElement.clientWidth}`);
    }
    if (!root) return ['HUD root missing'];
    const hudRect = root.getBoundingClientRect();
    if (hudRect.left < -1 || hudRect.right > window.innerWidth + 1) issues.push(`HUD out of viewport ${hudRect.left}:${hudRect.right}/${window.innerWidth}`);

    const tabs = [...root.querySelectorAll('.st-iot-hud-tools-tab')].filter(visible);
    if (tabs.length !== 7) issues.push(`expected 7 tool tabs, saw ${tabs.length}`);
    if (tabs.length) {
      const firstTop = Math.round(tabs[0].getBoundingClientRect().top);
      for (const [index, tab] of tabs.entries()) {
        const top = Math.round(tab.getBoundingClientRect().top);
        if (Math.abs(top - firstTop) > 1) issues.push(`tool tab ${index + 1} wrapped to another row`);
      }
    }

    const strictSelectors = [
      ['tools toggle', '[data-action="toggle-tools"]'],
      ['YCY tab', '[data-tools-tab="ycy"]'],
      ['DG-Lab tab', '[data-tools-tab="dglab"]'],
      ['YCY tab label', '[data-tools-tab="ycy"] span'],
      ['DG-Lab tab label', '[data-tools-tab="dglab"] span'],
      ['YCY badge', '#st-iot-hud-panel-ycy .st-iot-hud-badge'],
      ['DG-Lab badge', '#st-iot-hud-panel-dglab .st-iot-hud-badge'],
      ['YCY device select', '#st-iot-hud-panel-ycy [data-action="select-ycy-device"]'],
      ['DG-Lab device select', '#st-iot-hud-panel-dglab [data-action="select-dglab-device"]'],
      ['YCY import button', '#st-iot-hud-panel-ycy [data-action="import-ycy-recording"]'],
      ['DG-Lab preview button', '#st-iot-hud-panel-dglab [data-action="preview-dglab-pulse"]'],
      ['YCY permission button', '#st-iot-hud-panel-ycy [data-action="toggle-ycy-permission"]'],
      ['DG-Lab permission button', '#st-iot-hud-panel-dglab [data-action="toggle-dglab-permission"]'],
      ['YCY play button', '#st-iot-hud-panel-ycy [data-action="play-ycy-replay"]'],
      ['DG-Lab play button', '#st-iot-hud-panel-dglab [data-action="play-dglab-replay"]'],
      ['YCY stop button', '#st-iot-hud-panel-ycy [data-action="stop-ycy-replay"]'],
      ['DG-Lab stop button', '#st-iot-hud-panel-dglab [data-action="stop-dglab-replay"]'],
      ['YCY preview state', '#st-iot-hud-panel-ycy .st-iot-hud-ycy-preview em'],
      ['DG-Lab preview state', '#st-iot-hud-panel-dglab .st-iot-hud-dglab-preview em'],
      ['YCY pause label', '#st-iot-hud-panel-ycy .st-iot-hud-ycy-pause strong'],
      ['YCY pause timer', '#st-iot-hud-panel-ycy .st-iot-hud-ycy-pause em'],
      ['runtime status', '#st-iot-bridge-hud .st-iot-hud-link-state strong'],
    ];
    for (const [label, selector] of strictSelectors) {
      for (const element of root.querySelectorAll(selector)) addBoxIssues(element, label, true);
    }
    for (const [index, element] of [...root.querySelectorAll('#st-iot-hud-panel-ycy .st-iot-hud-ycy-preview strong, #st-iot-hud-panel-ycy .st-iot-hud-ycy-preview span, #st-iot-hud-panel-ycy .st-iot-hud-inline-note')].entries()) {
      addBoxIssues(element, `YCY content ${index + 1}`, false);
    }
    for (const [index, element] of [...root.querySelectorAll('#st-iot-hud-panel-dglab .st-iot-hud-dglab-preview strong, #st-iot-hud-panel-dglab .st-iot-hud-dglab-preview span, #st-iot-hud-panel-dglab .st-iot-hud-inline-note')].entries()) {
      addBoxIssues(element, `DG-Lab content ${index + 1}`, false);
    }
    if (touch) {
      const touchSelectors = [
        ['tools toggle', '[data-action="toggle-tools"]'],
        ['YCY tab', '[data-tools-tab="ycy"]'],
        ['DG-Lab tab', '[data-tools-tab="dglab"]'],
        ['YCY device select', '#st-iot-hud-panel-ycy [data-action="select-ycy-device"]'],
        ['DG-Lab device select', '#st-iot-hud-panel-dglab [data-action="select-dglab-device"]'],
        ['YCY import button', '#st-iot-hud-panel-ycy [data-action="import-ycy-recording"]'],
        ['DG-Lab preview button', '#st-iot-hud-panel-dglab [data-action="preview-dglab-pulse"]'],
        ['YCY permission button', '#st-iot-hud-panel-ycy [data-action="toggle-ycy-permission"]'],
        ['DG-Lab permission button', '#st-iot-hud-panel-dglab [data-action="toggle-dglab-permission"]'],
        ['YCY play button', '#st-iot-hud-panel-ycy [data-action="play-ycy-replay"]'],
        ['DG-Lab play button', '#st-iot-hud-panel-dglab [data-action="play-dglab-replay"]'],
        ['YCY stop button', '#st-iot-hud-panel-ycy [data-action="stop-ycy-replay"]'],
        ['DG-Lab stop button', '#st-iot-hud-panel-dglab [data-action="stop-dglab-replay"]'],
      ];
      for (const [label, selector] of touchSelectors) {
        for (const element of root.querySelectorAll(selector)) {
          if (!visible(element)) continue;
          const rect = element.getBoundingClientRect();
          if (rect.height < 44 || rect.width < 44) issues.push(`${label} touch box is ${Math.round(rect.width)}x${Math.round(rect.height)}px`);
        }
      }
    }
    return issues;
  }, { touch });
}

async function assertFocusable(page, selector, label) {
  const locator = page.locator(selector).first();
  await locator.focus();
  const result = await locator.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      active: document.activeElement === element,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      boxShadow: style.boxShadow,
    };
  });
  assert.equal(result.active, true, `${label} did not receive focus`);
  const hasFocusStyle = result.outlineStyle !== 'none'
    || result.outlineWidth !== '0px'
    || result.boxShadow !== 'none';
  assert.equal(hasFocusStyle, true, `${label} has no detectable focus style`);
}

describe('SillyTavern GDDZ HUD browser matrix', () => {
  test('renders the current seven-tab YCY replay HUD across responsive widths', { timeout: 120000 }, async () => {
    fs.mkdirSync(screenshotRoot, { recursive: true });
    const server = await createHudServer();
    let browser = null;
    try {
      browser = await chromium.launch();
      for (const width of [320, 375, 768, 1024, 1440, 1920]) {
        const height = width <= 375 ? 812 : 900;
        const { context, page } = await openHud(browser, server.url, { width, height, colorScheme: 'dark' });
        try {
          await importArmAndPlay(page);
          await page.screenshot({ path: path.join(screenshotRoot, `online-playing-${width}.png`), fullPage: true });
          assert.deepEqual(await layoutIssues(page, { touch: width <= 375 }), [], `layout issues at ${width}px`);
          if (width === 320) {
            await assertFocusable(page, '#st-iot-bridge-hud [data-tools-tab="ycy"]', 'YCY tab');
            await assertFocusable(page, '#st-iot-hud-panel-ycy [data-setting="ycy-recording-text"]', 'YCY JSON editor');
            await assertFocusable(page, '#st-iot-hud-panel-ycy [data-action="select-ycy-device"]', 'YCY device select');
            await assertFocusable(page, '#st-iot-hud-panel-ycy [data-action="import-ycy-recording"]', 'YCY import button');
            await assertFocusable(page, '#st-iot-hud-panel-ycy [data-action="stop-ycy-replay"]', 'YCY stop button');
          }
        } finally {
          await context.close();
        }
      }
      assert.ok(server.requests.some((entry) => entry.path === `${PLUGIN_BASE}/gddz/ycy/recording/import`), 'import route was not exercised');
      assert.ok(server.requests.some((entry) => entry.path === `${PLUGIN_BASE}/gddz/ycy/recording/play`), 'play route was not exercised');
    } finally {
      await browser?.close();
      await new Promise((resolve) => server.server.close(resolve));
    }
  });

  test('renders the DG-Lab pulse replay HUD across responsive widths', { timeout: 120000 }, async () => {
    fs.mkdirSync(screenshotRoot, { recursive: true });
    const server = await createHudServer();
    let browser = null;
    try {
      browser = await chromium.launch();
      for (const width of [320, 375, 768, 1024, 1440, 1920]) {
        const height = width <= 375 ? 812 : 900;
        const { context, page } = await openHud(browser, server.url, { width, height, colorScheme: 'dark', panel: 'dglab' });
        try {
          await importArmAndPlayDglab(page);
          await page.screenshot({ path: path.join(screenshotRoot, `dglab-playing-${width}.png`), fullPage: true });
          assert.deepEqual(await layoutIssues(page, { touch: width <= 375 }), [], `DG-Lab layout issues at ${width}px`);
          const panelText = await page.locator('#st-iot-hud-panel-dglab').innerText();
          assert.doesNotMatch(panelText, /secret-dglab-target|targetDeviceId|visual-token|token|secret|BLE|MQTT|WebSocket/i);
          if (width === 320) {
            await assertFocusable(page, '#st-iot-bridge-hud [data-tools-tab="dglab"]', 'DG-Lab tab');
            await assertFocusable(page, '#st-iot-hud-panel-dglab [data-setting="dglab-pulse-text"]', 'DG-Lab JSON editor');
            await assertFocusable(page, '#st-iot-hud-panel-dglab [data-action="select-dglab-device"]', 'DG-Lab device select');
            await assertFocusable(page, '#st-iot-hud-panel-dglab [data-action="preview-dglab-pulse"]', 'DG-Lab preview button');
            await assertFocusable(page, '#st-iot-hud-panel-dglab [data-action="stop-dglab-replay"]', 'DG-Lab stop button');
          }
          await page.locator('#st-iot-hud-panel-dglab [data-action="stop-dglab-replay"]').dispatchEvent('click');
          await waitForPanelText(page, '已停止', 'DG-Lab stop replay', '#st-iot-bridge-hud');
        } finally {
          await context.close();
        }
      }
      assert.ok(server.requests.some((entry) => entry.path === `${PLUGIN_BASE}/gddz/dglab/pulse/preview`), 'DG-Lab preview route was not exercised');
      assert.ok(server.requests.some((entry) => entry.path === `${PLUGIN_BASE}/gddz/dglab/pulse/play`), 'DG-Lab play route was not exercised');
      assert.ok(server.requests.some((entry) => entry.path.startsWith(`${PLUGIN_BASE}/gddz/dglab/replay/`) && entry.path.endsWith('/stop')), 'DG-Lab stop route was not exercised');
      const playBody = server.requests.find((entry) => entry.method === 'POST_BODY' && entry.path === `${PLUGIN_BASE}/gddz/dglab/pulse/play`)?.body;
      assert.equal(playBody?.deviceId, 'dglab-visual-main');
      assert.equal(playBody?.previewConfirmed, true);
      assert.ok(playBody?.pulse && typeof playBody.pulse === 'object');
      assert.equal(playBody?.compiledReplay, undefined);
      assert.equal(playBody?.targetDeviceId, undefined);
      assert.equal(playBody?.token, undefined);
      const stopBody = server.requests.find((entry) => entry.method === 'POST_BODY' && entry.path.startsWith(`${PLUGIN_BASE}/gddz/dglab/replay/`))?.body;
      assert.deepEqual(stopBody, { reason: 'sillytavern-hud-dglab-replay-stop' });
    } finally {
      await browser?.close();
      await new Promise((resolve) => server.server.close(resolve));
    }
  });

  test('keeps the YCY panel inspectable in offline and light-theme states', { timeout: 60000 }, async () => {
    fs.mkdirSync(screenshotRoot, { recursive: true });
    const server = await createHudServer();
    let browser = null;
    try {
      browser = await chromium.launch();
      for (const width of [320, 1024]) {
        const { context, page } = await openHud(browser, server.url, { width, height: 812, scenario: 'offline', colorScheme: 'light' });
        try {
          await page.screenshot({ path: path.join(screenshotRoot, `offline-light-${width}.png`), fullPage: true });
          assert.deepEqual(await layoutIssues(page, { touch: width <= 375 }), [], `offline layout issues at ${width}px`);
          await assertFocusable(page, '#st-iot-bridge-hud [data-tools-tab="ycy"]', 'offline YCY tab');
          await assertFocusable(page, '#st-iot-hud-panel-ycy [data-setting="ycy-recording-text"]', 'offline YCY JSON editor');
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser?.close();
      await new Promise((resolve) => server.server.close(resolve));
    }
  });

  test('renders sanitized YCY timed pause status and keeps replay disabled', { timeout: 60000 }, async () => {
    fs.mkdirSync(screenshotRoot, { recursive: true });
    const server = await createHudServer();
    let browser = null;
    try {
      browser = await chromium.launch();
      const { context, page } = await openHud(browser, server.url, { width: 320, height: 812, scenario: 'paused', colorScheme: 'dark' });
      try {
        await page.locator('#st-iot-hud-panel-ycy [data-setting="ycy-recording-text"]').evaluate((element, value) => {
          element.value = value;
          element.dispatchEvent(new Event('input', { bubbles: true }));
        }, JSON.stringify(longRecording(), null, 2));
        await page.locator('#st-iot-hud-panel-ycy [data-action="import-ycy-recording"]').dispatchEvent('click');
        await waitForPanelText(page, '定时暂停中', 'pause status');
        const playButton = page.locator('#st-iot-hud-panel-ycy [data-action="play-ycy-replay"]');
        assert.equal(await playButton.isDisabled(), true, 'play button should stay disabled during timed YCY pause');
        const panelText = await page.locator('#st-iot-hud-panel-ycy').innerText();
        assert.match(panelText, /42 秒/);
        assert.match(panelText, /不会自动恢复/);
        assert.doesNotMatch(panelText, /secret-ycy-target|targetDeviceId|visual-harness-pause|pauseUntil/);
        await page.screenshot({ path: path.join(screenshotRoot, 'paused-320.png'), fullPage: true });
        assert.deepEqual(await layoutIssues(page, { touch: true }), [], 'paused layout issues at 320px');
      } finally {
        await context.close();
      }
    } finally {
      await browser?.close();
      await new Promise((resolve) => server.server.close(resolve));
    }
  });
});
