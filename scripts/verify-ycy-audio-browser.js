'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { startBackend } = require('../backend');
const { createRuntime } = require('../backend/runtime');
const { createGddzVirtualYcyDevice } = require('../backend/services/deviceCapabilityContracts');
const { InMemoryControlPanelClient } = require('../backend/services/inMemoryControlPanelClient');
const { LocalStore } = require('../backend/services/localStore');
const { SAFETY_CONSENT_VERSION } = require('../backend/services/settingsService');

const outputRoot = path.join(__dirname, '..', 'output', 'playwright', 'desktop-ycy-audio');
const frontendDir = path.join(__dirname, '..', 'frontend', 'dist');
const widths = [320, 375, 768, 1024, 1440, 1920];
const themes = ['light', 'dark'];

function ycyWorkspaceUrl() {
  const url = new URL(baseUrl);
  url.searchParams.set('view', 'workspace');
  url.searchParams.set('source', 'ycy');
  return url.toString();
}
let baseUrl = '';

function viewportHeight(width) {
  return width <= 375 ? 812 : 900;
}

async function newPage(browser, width, theme, { reducedMotion = 'no-preference', denyMicrophone = false } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: viewportHeight(width) },
    colorScheme: theme,
    reducedMotion,
    permissions: denyMicrophone ? [] : ['microphone'],
  });
  await context.addInitScript(({ selectedTheme, deny }) => {
    localStorage.setItem('xiaonian-welcome-complete-v1', 'true');
    localStorage.setItem('xiaonian-theme', selectedTheme);
    if (!deny && globalThis.AnalyserNode?.prototype) {
      Object.defineProperty(globalThis.AnalyserNode.prototype, 'getFloatTimeDomainData', {
        configurable: true,
        value(buffer) { buffer.fill(0.25); },
      });
    }
    if (deny) {
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: async () => { throw new DOMException('Permission denied', 'NotAllowedError'); },
      });
    }
  }, { selectedTheme: theme, deny: denyMicrophone });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror:${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console:${message.text()}`);
  });
  await page.goto(ycyWorkspaceUrl(), { waitUntil: 'networkidle' });
  if (!denyMicrophone) {
    const analyserPatched = await page.evaluate(() => {
      if (!globalThis.AnalyserNode?.prototype) return false;
      Object.defineProperty(globalThis.AnalyserNode.prototype, 'getFloatTimeDomainData', {
        configurable: true,
        value(buffer) { buffer.fill(0.25); },
      });
      return true;
    });
    assert.equal(analyserPatched, true, 'Chromium did not expose AnalyserNode for deterministic microphone input');
  }
  return { context, errors, page };
}

async function openYcyStudio(page) {
  const workspace = page.locator('[data-testid="waveform-workspace"]');
  await workspace.waitFor();
  await workspace.locator('.waveform-workspace__sources').getByRole('button', { name: /YCY 音频与录制/ }).click();
  await page.getByRole('region', { name: '麦克风跟随' }).waitFor();
  await page.waitForFunction(() => document.querySelector('.waveform-workspace__editor')?.dataset.source === 'ycy');
}

async function inspectLayout(page, width) {
  const findings = await page.evaluate(({ phone }) => {
    const rows = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) rows.push(`document overflow ${root.scrollWidth}/${root.clientWidth}`);
    const workspace = document.querySelector('[data-testid="waveform-workspace"]');
    const workspaceRect = workspace?.getBoundingClientRect();
    if (!workspaceRect || workspaceRect.width <= 0 || workspaceRect.height <= 0) rows.push('waveform workspace is not visible');
    else if (workspaceRect.left < -0.5 || workspaceRect.right > innerWidth + 0.5) {
      rows.push(`workspace outside viewport ${JSON.stringify({ left: workspaceRect.left, right: workspaceRect.right })}`);
    }
    const selectors = [
      '.app-header__nav button',
      '.flow-dashboard__tile > span',
      '.flow-dashboard__tile > em',
      '.waveform-workspace__sources strong',
      '.waveform-workspace__sources small',
      '.waveform-workspace__flow strong',
      '.waveform-workspace__flow em',
      '.ycy-replay__head strong',
      '.ycy-replay__head > em',
      '.ycy-audio__title strong',
      '.ycy-audio__title small',
      '.ycy-audio__meter span',
      '.ycy-audio__meter strong',
      '.ycy-audio__meter em',
      '.ycy-audio__controls > label > span',
      '.ycy-audio__controls legend',
      '.ycy-audio__controls fieldset label',
      '.ycy-audio__controls select',
      '.ycy-audio__sensitivity em',
      '.ycy-audio__actions button',
      '.ycy-audio__actions p',
      '.app-header__actions button',
      '.native-shell__mobile-stop',
    ];
    for (const element of document.querySelectorAll(selectors.join(','))) {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const label = (element.textContent || element.getAttribute('aria-label') || element.className).trim().replace(/\s+/g, ' ').slice(0, 80);
      if (rect.width <= 0 || rect.height <= 0 || style.visibility === 'hidden' || style.display === 'none') continue;
      if (style.writingMode !== 'horizontal-tb') rows.push(`${label}: writing-mode=${style.writingMode}`);
      if (style.whiteSpace === 'nowrap' && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1)) {
        rows.push(`${label}: clipped ${element.scrollWidth}/${element.clientWidth} ${element.scrollHeight}/${element.clientHeight}`);
      }
      if (phone && (element.matches('button, select') || element.matches('fieldset label')) && (rect.width < 43.5 || rect.height < 43.5)) {
        rows.push(`${label}: touch target ${Math.round(rect.width)}x${Math.round(rect.height)}`);
      }
    }
    return rows;
  }, { phone: width <= 375 });
  assert.deepEqual(findings, []);
}

async function verifyReachableControls(page) {
  for (const selector of [
    '.ycy-audio__controls select:first-of-type',
    '.ycy-audio__controls fieldset label:first-of-type',
    '.ycy-audio__sensitivity input',
    '.ycy-audio__actions button',
    '.ycy-replay__import textarea',
    '.ycy-replay__run select',
  ]) {
    const control = page.locator(selector).first();
    await control.evaluate((element) => {
      element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });
    });
    await page.waitForTimeout(50);
    const result = await control.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const content = element.closest('.native-shell__content')?.getBoundingClientRect();
      const topmost = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        inside: Boolean(content) && rect.top >= content.top - 0.5 && rect.bottom <= content.bottom + 0.5,
        unobscured: Boolean(topmost) && (topmost === element || element.contains(topmost) || element.closest('label')?.contains(topmost)),
        rect: { top: rect.top, bottom: rect.bottom, height: rect.height },
        content: content ? { top: content.top, bottom: content.bottom, height: content.height } : null,
      };
    });
    assert.equal(result.inside, true, `${selector} cannot be fully scrolled into the content viewport: ${JSON.stringify(result)}`);
    assert.equal(result.unobscured, true, `${selector} is obscured by another surface`);
  }
}

async function verifyWorkflow(browser, client) {
  const { context, errors, page } = await newPage(browser, 375, 'dark');
  const sampleRequests = [];
  const sampleResponses = [];
  page.on('request', (request) => {
    if (request.url().includes('/audio-follow/sessions/') && request.url().endsWith('/samples')) sampleRequests.push(request.url());
  });
  page.on('response', (response) => {
    if (response.url().includes('/audio-follow/sessions/') && response.url().endsWith('/samples')) {
      sampleResponses.push({ status: response.status(), url: response.url() });
    }
  });
  try {
    await openYcyStudio(page);
    const audio = page.getByRole('region', { name: '麦克风跟随' });
    await audio.locator('.ycy-audio__controls fieldset label').filter({ hasText: 'C' }).click();
    const preview = audio.getByRole('button', { name: '试听麦克风', exact: true });
    await preview.click();
    await audio.getByText('麦克风预览中', { exact: true }).waitFor();
    assert.equal(await audio.getByText('仅本地预览', { exact: true }).isVisible(), true);
    assert.equal(client.commands.some((entry) => entry.capability === 'ycy.speed'), false, 'preview issued a YCY command');

    const confirm = audio.getByRole('button', { name: '确认跟随', exact: true });
    await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/api/gddz/ycy/audio-follow/sessions') && response.request().method() === 'POST'),
      confirm.click(),
    ]);
    await page.locator('.ycy-audio__actions p').filter({ hasText: '正在跟随' }).waitFor();
    await page.waitForTimeout(350);
    assert.ok(sampleRequests.length >= 1, 'live microphone did not send a bounded sample');
    let active = await client.getDevice('browser-ycy');
    for (let attempt = 0; attempt < 20 && !(active.data.speeds.A > 0 && active.data.speeds.C > 0); attempt += 1) {
      await page.waitForTimeout(50);
      active = await client.getDevice('browser-ycy');
    }
    const visibleStatus = await page.locator('.ycy-audio__actions p').textContent().catch(() => 'unavailable');
    assert.ok(
      active.data.speeds.A > 0 && active.data.speeds.A <= 20,
      `A channel was not mapped within limit: ${active.data.speeds.A}; responses=${JSON.stringify(sampleResponses)}; status=${visibleStatus}`,
    );
    assert.ok(active.data.speeds.C > 0 && active.data.speeds.C <= 20, `C channel was not mapped within limit: ${active.data.speeds.C}`);
    assert.equal(active.data.speeds.B, 0, 'unselected B channel received output');
    assert.ok(client.commands.some((entry) => entry.capability === 'ycy.speed' && entry.action === 'set' && entry.input.channel === 'C'), 'C channel command was not dispatched');
    await inspectLayout(page, 375);
    await page.screenshot({ path: path.join(outputRoot, 'ycy-audio-dark-375-following.png'), fullPage: true });

    const stop = page.getByRole('button', { name: '停止麦克风', exact: true });
    await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/stop') && response.url().includes('/audio-follow/sessions/')),
      stop.click(),
    ]);
    await audio.getByRole('button', { name: '试听麦克风', exact: true }).waitFor();
    const safe = await client.getDevice('browser-ycy');
    assert.deepEqual({ A: safe.data.speeds.A, B: safe.data.speeds.B, C: safe.data.speeds.C }, { A: 0, B: 0, C: 0 });

    await audio.getByRole('button', { name: '试听麦克风', exact: true }).click();
    await audio.getByText('麦克风预览中', { exact: true }).waitFor();
    await audio.getByRole('button', { name: '确认跟随', exact: true }).click();
    await page.locator('.ycy-audio__actions p').filter({ hasText: '正在跟随' }).waitFor();
    let emergencyActive = await client.getDevice('browser-ycy');
    for (let attempt = 0; attempt < 20 && !(emergencyActive.data.speeds.A > 0 && emergencyActive.data.speeds.C > 0); attempt += 1) {
      await page.waitForTimeout(50);
      emergencyActive = await client.getDevice('browser-ycy');
    }
    assert.ok(emergencyActive.data.speeds.A > 0 && emergencyActive.data.speeds.C > 0, 'second follow never became nonzero before emergency stop');
    await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/api/output/stop-all') && response.request().method() === 'POST'),
      page.locator('.native-shell__mobile-stop:visible, .app-header__stop:visible').first().click(),
    ]);
    await audio.getByRole('button', { name: '试听麦克风', exact: true }).waitFor();
    const requestCountAfterStop = sampleRequests.length;
    await page.waitForTimeout(400);
    assert.equal(sampleRequests.length, requestCountAfterStop, 'a local microphone loop survived emergency stop');
    const emergencySafe = await client.getDevice('browser-ycy');
    assert.deepEqual({ A: emergencySafe.data.speeds.A, B: emergencySafe.data.speeds.B, C: emergencySafe.data.speeds.C }, { A: 0, B: 0, C: 0 });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyPermissionDenied(browser) {
  const { context, errors, page } = await newPage(browser, 320, 'light', { denyMicrophone: true, reducedMotion: 'reduce' });
  try {
    await openYcyStudio(page);
    const audio = page.getByRole('region', { name: '麦克风跟随' });
    await audio.getByRole('button', { name: '试听麦克风', exact: true }).click();
    await audio.locator('.ycy-audio__actions p').filter({ hasText: 'Permission denied' }).waitFor();
    assert.equal(await audio.getByRole('button', { name: '确认跟随', exact: true }).count(), 0);
    await inspectLayout(page, 320);
    await page.screenshot({ path: path.join(outputRoot, 'ycy-audio-light-320-permission-denied.png'), fullPage: true });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyResizeAndZoom(browser) {
  const { context, errors, page } = await newPage(browser, 620, 'dark', { reducedMotion: 'reduce' });
  try {
    await openYcyStudio(page);
    for (let width = 320; width <= 620; width += 25) {
      await page.setViewportSize({ width, height: viewportHeight(width) });
      await page.waitForFunction((expectedWidth) => {
        const workspace = document.querySelector('[data-testid="waveform-workspace"]');
        return innerWidth === expectedWidth
          && workspace?.getBoundingClientRect().width <= expectedWidth
          && document.documentElement.scrollWidth <= document.documentElement.clientWidth;
      }, width);
      await inspectLayout(page, width);
    }
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.evaluate(() => { document.documentElement.style.zoom = '125%'; });
    await inspectLayout(page, 1024);
    await page.screenshot({ path: path.join(outputRoot, 'ycy-audio-dark-1024-zoom-125.png'), fullPage: true });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function main() {
  fs.rmSync(outputRoot, { recursive: true, force: true });
  fs.mkdirSync(outputRoot, { recursive: true });
  let backend = null;
  let browser = null;
  let failure = null;
  try {
    assert.equal(fs.existsSync(path.join(frontendDir, 'index.html')), true, 'current frontend build is missing');
    const client = new InMemoryControlPanelClient({ devices: [createGddzVirtualYcyDevice({ id: 'browser-ycy', name: '虚拟役次元' })] });
    const runtime = createRuntime({ store: new LocalStore({ memory: true }), controlPanelClient: client });
    runtime.settings.save({
      enabled: true,
      safetyConsentVersion: SAFETY_CONSENT_VERSION,
      ycyEnabled: true,
      ycySpeedRawMax: 20,
      cooldownMs: 0,
      minDurationMs: 50,
      maxDurationMs: 5000,
    });
    backend = await startBackend({ runtime, frontendDir, port: 0 });
    baseUrl = backend.url;
    browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });

    await verifyWorkflow(browser, client);
    await verifyPermissionDenied(browser);
    for (const theme of themes) {
      for (const width of widths) {
        const { context, errors, page } = await newPage(browser, width, theme, { reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
        try {
          await openYcyStudio(page);
          await inspectLayout(page, width);
          await page.screenshot({ path: path.join(outputRoot, `ycy-audio-${theme}-${width}.png`), fullPage: true });
          if (theme === 'dark' && width === 320) await verifyReachableControls(page);
          assert.deepEqual(errors, []);
        } finally {
          await context.close();
        }
      }
    }
    await verifyResizeAndZoom(browser);
  } catch (error) {
    failure = error;
  } finally {
    await browser?.close();
    if (backend) {
      const closeResult = await backend.close('ycy-audio-browser-complete');
      if (closeResult.ok !== true && !failure) failure = new Error('isolated YCY audio backend did not close cleanly');
    }
  }
  if (failure) throw failure;
  process.stdout.write(`YCY audio browser matrix passed: ${themes.length * widths.length} viewport/theme cases plus microphone workflow, permission denial, resize and zoom.\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
});
