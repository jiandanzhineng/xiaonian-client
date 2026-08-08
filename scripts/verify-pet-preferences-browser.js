'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { startBackend } = require('../backend');
const { createRuntime } = require('../backend/runtime');
const { InMemoryControlPanelClient } = require('../backend/services/inMemoryControlPanelClient');
const { LocalStore } = require('../backend/services/localStore');

let baseUrl = '';
const outputRoot = path.join(__dirname, '..', 'output', 'playwright', 'desktop-pet-preferences');
const frontendDir = path.join(__dirname, '..', 'frontend', 'dist');
const widths = [320, 375, 768, 1024, 1440, 1920];
const themes = ['light', 'dark'];

function heightFor(width) {
  return width <= 375 ? 812 : 900;
}

async function newPage(browser, width, theme, { legacy = false, reducedMotion = 'no-preference', waitUntil = 'networkidle' } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: heightFor(width) },
    colorScheme: theme,
    reducedMotion,
  });
  await context.addInitScript(({ selectedTheme, includeLegacy }) => {
    localStorage.setItem('xiaonian-welcome-complete-v1', 'true');
    localStorage.setItem('xiaonian-theme', selectedTheme);
    if (includeLegacy) {
      localStorage.setItem('xiaonian-pet-density', 'roomy');
      localStorage.setItem('xiaonian-pet-opacity', '86');
      localStorage.setItem('xiaonian-pet-position', JSON.stringify({ x: 32, y: 48 }));
    }
  }, { selectedTheme: theme, includeLegacy: legacy });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror:${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console:${message.text()}`);
  });
  await page.goto(baseUrl, { waitUntil });
  return { context, errors, page };
}

async function openPreferences(page) {
  await page.getByRole('button', { name: '打开小念' }).click();
  await page.getByRole('button', { name: '个性', exact: true }).click();
  await page.getByRole('region', { name: '小念个性设置' }).waitFor();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.xn-panel')).transform === 'none');
}

async function clickChoice(page, groupName, optionName) {
  const button = page.getByRole('group', { name: groupName, exact: true }).getByRole('button', { name: optionName, exact: true });
  const [response] = await Promise.all([
    page.waitForResponse((candidate) => candidate.url().endsWith('/api/pet/preferences') && candidate.request().method() === 'PUT'),
    button.click(),
  ]);
  assert.equal(response.status(), 200, `${groupName}/${optionName} preference save failed`);
  await page.waitForFunction(
    ({ group, option }) => [...document.querySelectorAll(`[role="group"][aria-label="${group}"] button`)]
      .some((candidate) => candidate.textContent.trim() === option && candidate.getAttribute('aria-pressed') === 'true'),
    { group: groupName, option: optionName },
  );
}

async function inspectLayout(page, width) {
  const failures = await page.evaluate(({ phone }) => {
    const rows = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) rows.push(`document overflow ${root.scrollWidth}/${root.clientWidth}`);
    const panel = document.querySelector('.xn-panel');
    const panelRect = panel?.getBoundingClientRect();
    if (!panelRect || panelRect.width <= 0 || panelRect.height <= 0) rows.push('panel is not visible');
    else if (panelRect.left < -0.5 || panelRect.right > innerWidth + 0.5 || panelRect.top < -0.5 || panelRect.bottom > innerHeight + 0.5) {
      rows.push(`panel outside viewport ${JSON.stringify({ left: panelRect.left, right: panelRect.right, top: panelRect.top, bottom: panelRect.bottom })}`);
    }
    if (phone) {
      const stop = document.querySelector('.desktop-shell__mobile-stop');
      const orb = document.querySelector('.xn-pet__orb');
      const stopRect = stop?.getBoundingClientRect();
      const orbRect = orb?.getBoundingClientRect();
      if (!stopRect || stopRect.width < 43.5 || stopRect.height < 43.5) rows.push('global mobile stop is below 44px');
      if (stopRect && orbRect && stopRect.left < orbRect.right && stopRect.right > orbRect.left && stopRect.top < orbRect.bottom && stopRect.bottom > orbRect.top) {
        rows.push('pet orb overlaps the global mobile stop');
      }
    }

    const selectors = [
      '.xn-panel__head strong',
      '.xn-panel__head-actions button',
      '.xn-status-grid em',
      '.xn-status-grid strong',
      '.xn-command-rail button',
      '.pet-preferences__head strong',
      '.pet-preferences__head em',
      '.pet-preference-row > strong',
      '.pet-preference-segments button',
      '.pet-preference-segments button span:last-child',
      '.pet-preference-opacity output',
      '.pet-preferences__reset',
    ];
    for (const element of document.querySelectorAll(selectors.join(','))) {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const label = (element.textContent || element.getAttribute('aria-label') || element.className).trim().replace(/\s+/g, ' ').slice(0, 60);
      if (rect.width <= 0 || rect.height <= 0 || style.visibility === 'hidden' || style.display === 'none') rows.push(`${label}: hidden`);
      if (style.writingMode !== 'horizontal-tb') rows.push(`${label}: writing-mode=${style.writingMode}`);
      if (style.whiteSpace === 'nowrap' && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1)) {
        rows.push(`${label}: clipped ${element.scrollWidth}/${element.clientWidth} ${element.scrollHeight}/${element.clientHeight}`);
      }
      if (phone && element.matches('button') && (rect.width < 43.5 || rect.height < 43.5)) {
        rows.push(`${label}: touch target ${Math.round(rect.width)}x${Math.round(rect.height)}`);
      }
    }
    return rows;
  }, { phone: width <= 375 });
  assert.deepEqual(failures, []);
}

async function verifyReachableControls(page) {
  const selectors = [
    '[role="group"][aria-label="外观"] button:first-child',
    '[role="group"][aria-label="性能"] button:last-child',
    '.pet-preference-opacity input',
    '.pet-preferences__reset',
  ];
  for (const selector of selectors) {
    const control = page.locator(selector);
    await control.scrollIntoViewIfNeeded();
    const result = await control.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const content = element.closest('.xn-panel__content')?.getBoundingClientRect();
      const topmost = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        inside: Boolean(content) && rect.top >= content.top - 0.5 && rect.bottom <= content.bottom + 0.5,
        unobscured: Boolean(topmost) && (topmost === element || element.contains(topmost)),
      };
    });
    assert.equal(result.inside, true, `${selector} cannot be fully scrolled into the content viewport`);
    assert.equal(result.unobscured, true, `${selector} is obscured by another surface`);
  }
}

async function verifyPreferenceWorkflow(browser) {
  const { context, errors, page } = await newPage(browser, 375, 'dark', { legacy: true });
  try {
    await openPreferences(page);
    await page.waitForFunction(() => document.querySelector('.pet-preferences__head em')?.textContent.trim() === '已同步');
    const migrated = await page.evaluate(() => ({
      density: localStorage.getItem('xiaonian-pet-density'),
      opacity: localStorage.getItem('xiaonian-pet-opacity'),
      position: localStorage.getItem('xiaonian-pet-position'),
    }));
    assert.deepEqual(migrated, { density: null, opacity: null, position: null });

    await clickChoice(page, '外观', '桃雾');
    await clickChoice(page, '动效', '静止');
    await clickChoice(page, '大小', '大');
    await clickChoice(page, '布局', '紧凑');
    await clickChoice(page, '布局', '舒展');
    await clickChoice(page, '停靠', '左侧');
    await clickChoice(page, '互动', '活跃');
    await clickChoice(page, '行为', '专注');
    await clickChoice(page, '性能', '省电');

    const range = page.locator('.pet-preference-opacity input');
    const [opacityResponse] = await Promise.all([
      page.waitForResponse((candidate) => candidate.url().endsWith('/api/pet/preferences') && candidate.request().method() === 'PUT'),
      range.fill('82'),
    ]);
    assert.equal(opacityResponse.status(), 200);
    await page.waitForFunction(() => document.querySelector('.pet-preference-opacity output')?.textContent.trim() === '82%');

    const effect = await page.evaluate(() => {
      const pet = document.querySelector('.xn-pet');
      const orb = document.querySelector('.xn-pet__orb');
      const halo = document.querySelector('.xn-pet__halo');
      const face = document.querySelector('.xn-pet__face');
      return {
        appearance: pet?.dataset.appearance,
        motion: pet?.dataset.motion,
        size: pet?.dataset.size,
        dock: pet?.dataset.dock,
        performance: pet?.dataset.performance,
        left: orb?.getBoundingClientRect().left,
        haloDisplay: halo && getComputedStyle(halo).display,
        faceAnimation: face && getComputedStyle(face).animationName,
        panelOpacity: getComputedStyle(document.querySelector('.xn-panel')).opacity,
        panelSurface: getComputedStyle(document.querySelector('.xn-panel')).backgroundColor,
        panelBackdrop: getComputedStyle(document.querySelector('.xn-panel')).backdropFilter,
      };
    });
    assert.equal(effect.appearance, 'blush');
    assert.equal(effect.motion, 'still');
    assert.equal(effect.size, 'large');
    assert.equal(effect.dock, 'left');
    assert.equal(effect.performance, 'efficient');
    assert.ok(effect.left >= 100 && effect.left < 150, `left docking did not reserve the mobile stop area: ${effect.left}`);
    assert.equal(effect.haloDisplay, 'none');
    assert.equal(effect.faceAnimation, 'none');
    assert.equal(effect.panelOpacity, '1');
    assert.match(effect.panelSurface, /0\.946\)/);
    assert.match(effect.panelBackdrop, /blur\(8px\)/);

    const [autopilot, settings] = await page.evaluate(async () => Promise.all([
      fetch('/api/autopilot').then((response) => response.json()),
      fetch('/api/settings').then((response) => response.json()),
    ]));
    assert.equal(autopilot.intervalSeconds, 60);
    assert.equal(autopilot.behaviorMode, 'focused');
    assert.equal(Object.hasOwn(settings.settings, 'proactiveIntervalSeconds'), false);

    await verifyReachableControls(page);
    await inspectLayout(page, 375);
    await page.screenshot({ path: path.join(outputRoot, 'pet-preferences-dark-375-custom-bottom.png'), fullPage: true });

    const reset = page.getByRole('button', { name: '恢复默认', exact: true });
    const [resetResponse] = await Promise.all([
      page.waitForResponse((candidate) => candidate.url().endsWith('/api/pet/preferences/reset')),
      reset.click(),
    ]);
    assert.equal(resetResponse.status(), 200);
    await page.waitForFunction(() => document.querySelector('.xn-pet')?.dataset.appearance === 'classic');
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyConflictRecovery(browser) {
  const { context, errors, page } = await newPage(browser, 1024, 'light');
  try {
    await openPreferences(page);
    await page.route('**/api/pet/preferences', async (route) => {
      if (route.request().method() !== 'PUT') return route.continue();
      return route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, error: { code: 'PET_PREFERENCES_CONFLICT', message: '桌宠设置已在别处更新，请重新加载' } }),
      });
    });
    await page.getByRole('group', { name: '外观' }).getByRole('button', { name: '薄荷' }).click();
    await page.getByRole('alert').waitFor();
    assert.match(await page.getByRole('alert').innerText(), /已在别处更新/);
    assert.equal(await page.locator('.xn-pet').getAttribute('data-appearance'), 'classic');
    await page.screenshot({ path: path.join(outputRoot, 'pet-preferences-light-1024-conflict.png'), fullPage: true });
    await page.unroute('**/api/pet/preferences');
    await clickChoice(page, '外观', '薄荷');
    await page.waitForFunction(() => !document.querySelector('.pet-preferences__error'));
    const reset = page.getByRole('button', { name: '恢复默认', exact: true });
    await Promise.all([
      page.waitForResponse((candidate) => candidate.url().endsWith('/api/pet/preferences/reset')),
      reset.click(),
    ]);
    assert.deepEqual(errors.filter((entry) => entry !== 'console:Failed to load resource: the server responded with a status of 409 (Conflict)'), []);
  } finally {
    await context.close();
  }
}

async function verifyLoadingState(browser) {
  const { context, errors, page } = await newPage(browser, 320, 'light', { waitUntil: 'domcontentloaded' });
  try {
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    let held = false;
    await page.route('**/api/pet/preferences', async (route) => {
      if (held || route.request().method() !== 'GET') return route.continue();
      held = true;
      await gate;
      return route.continue();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await openPreferences(page);
    await page.getByText('保存中', { exact: true }).waitFor();
    assert.equal(await page.getByRole('group', { name: '外观' }).getByRole('button', { name: '晴蓝' }).isDisabled(), true);
    release();
    await page.getByText('已同步', { exact: true }).waitFor();
    await inspectLayout(page, 320);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyContinuousResizeAndZoom(browser) {
  const { context, errors, page } = await newPage(browser, 620, 'dark', { reducedMotion: 'reduce' });
  try {
    await openPreferences(page);
    for (let width = 320; width <= 620; width += 25) {
      await page.setViewportSize({ width, height: heightFor(width) });
      await page.waitForFunction((expectedWidth) => {
        const panel = document.querySelector('.xn-panel');
        return innerWidth === expectedWidth
          && panel?.getBoundingClientRect().width <= expectedWidth
          && getComputedStyle(panel).transform === 'none';
      }, width);
      await inspectLayout(page, width);
    }
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.evaluate(() => { document.documentElement.style.zoom = '125%'; });
    await inspectLayout(page, 1024);
    await page.screenshot({ path: path.join(outputRoot, 'pet-preferences-dark-1024-zoom-125.png'), fullPage: true });
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function main() {
  fs.rmSync(outputRoot, { recursive: true, force: true });
  fs.mkdirSync(outputRoot, { recursive: true });
  let backend;
  let browser;
  let failure;
  try {
    assert.equal(fs.existsSync(path.join(frontendDir, 'index.html')), true, 'current frontend build is missing');
    const runtime = createRuntime({
      store: new LocalStore({ memory: true }),
      controlPanelClient: new InMemoryControlPanelClient({ devices: [] }),
    });
    backend = await startBackend({ runtime, frontendDir, port: 0 });
    baseUrl = backend.url;
    browser = await chromium.launch();

    await verifyPreferenceWorkflow(browser);
    await verifyConflictRecovery(browser);
    await verifyLoadingState(browser);
    for (const theme of themes) {
      for (const width of widths) {
        const { context, errors, page } = await newPage(browser, width, theme, {
          reducedMotion: width === 320 ? 'reduce' : 'no-preference',
        });
        try {
          await openPreferences(page);
          await inspectLayout(page, width);
          await page.locator('.xn-panel__content').evaluate((element) => { element.scrollTop = 0; });
          await page.screenshot({ path: path.join(outputRoot, `pet-preferences-${theme}-${width}.png`), fullPage: true });
          await verifyReachableControls(page);
          assert.deepEqual(errors, []);
        } finally {
          await context.close();
        }
      }
    }
    await verifyContinuousResizeAndZoom(browser);
  } catch (error) {
    failure = error;
  } finally {
    await browser?.close();
    if (backend) {
      const closeResult = await backend.close('pet-preferences-browser-complete');
      if (closeResult.ok !== true && !failure) failure = new Error('isolated pet-preferences backend did not close cleanly');
    }
  }
  if (failure) throw failure;
  process.stdout.write(`Pet-preferences browser matrix passed: ${themes.length * widths.length} viewport/theme cases plus workflow, loading, conflict, resize and zoom.\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
});
