'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const endpoint = process.env.XIAONIAN_CDP_URL || 'http://127.0.0.1:9224';
const outputRoot = path.join(__dirname, '..', 'output', 'playwright', 'native-desktop');

function pageErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror:${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console:${message.text()}`);
  });
  return errors;
}

async function inspectTextFit(page, selectors) {
  return page.evaluate((selectorList) => {
    const failures = [];
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) {
      failures.push(`document overflow ${document.documentElement.scrollWidth}/${document.documentElement.clientWidth}`);
    }
    for (const element of document.querySelectorAll(selectorList.join(','))) {
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = element.getBoundingClientRect();
      const label = (element.textContent || element.getAttribute('aria-label') || element.className)
        .trim().replace(/\s+/g, ' ').slice(0, 80);
      if (rect.width <= 0 || rect.height <= 0) failures.push(`${label}: no visible box`);
      if (style.writingMode !== 'horizontal-tb') failures.push(`${label}: writing-mode=${style.writingMode}`);
      if (style.whiteSpace === 'nowrap' && (
        element.scrollWidth > element.clientWidth + 1
        || element.scrollHeight > element.clientHeight + 1
      )) failures.push(`${label}: clipped ${element.scrollWidth}/${element.clientWidth}`);
    }
    return failures;
  }, selectors);
}

async function waitForDesktopPages(browser) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const pages = browser.contexts().flatMap((context) => context.pages());
    const main = pages.find((page) => new URL(page.url()).searchParams.get('surface') !== 'pet');
    const pet = pages.find((page) => new URL(page.url()).searchParams.get('surface') === 'pet');
    if (main && pet) return { main, pet };
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Timed out waiting for separate main and pet renderer targets');
}

async function main() {
  fs.rmSync(outputRoot, { recursive: true, force: true });
  fs.mkdirSync(outputRoot, { recursive: true });
  const browser = await chromium.connectOverCDP(endpoint);
  process.stderr.write('[native-desktop] connected to Electron CDP\n');
  const { main: mainPage, pet: petPage } = await waitForDesktopPages(browser);
  try {
    const mainErrors = pageErrors(mainPage);
    const petErrors = pageErrors(petPage);
    await Promise.all([
      mainPage.locator('[data-testid="desktop-shell"]').waitFor(),
      petPage.locator('[data-testid="pet-surface"]').waitFor(),
    ]);
    process.stderr.write('[native-desktop] separate renderer surfaces ready\n');

    const [mainViewport, petViewport] = await Promise.all([
      mainPage.evaluate(() => ({ width: innerWidth, height: innerHeight })),
      petPage.evaluate(() => ({ width: innerWidth, height: innerHeight })),
    ]);
    assert.ok(mainViewport.width >= 900, `main content width fell below 900px: ${mainViewport.width}`);
    assert.ok(mainViewport.height >= 640, `main content height fell below 640px: ${mainViewport.height}`);
    assert.deepEqual(petViewport, { width: 420, height: 620 });
    assert.equal(await mainPage.locator('.xn-pet').count(), 0, 'main client still embeds the global pet');
    assert.equal(await petPage.locator('[data-testid="desktop-shell"]').count(), 0, 'pet window loaded the full desktop shell');

    await mainPage.getByRole('button', { name: '设备', exact: true }).click();
    await mainPage.locator('[data-testid="device-access-view"]').waitFor();
    const deviceText = await mainPage.locator('[data-testid="device-access-view"]').innerText();
    assert.doesNotMatch(deviceText, /SETUP FLOW|酒馆桥接|设备精灵/);
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.app-header__brand strong',
      '.app-header__nav button',
      '.app-header__actions button',
      '.native-page__header h1',
      '.device-access__list button',
      '.device-access__identity h2',
      '.device-access__facts strong',
      '.device-access__next button',
    ]), []);
    await mainPage.screenshot({ path: path.join(outputRoot, `main-device-light-${mainViewport.width}x${mainViewport.height}.png`) });
    process.stderr.write('[native-desktop] device page captured\n');

    await mainPage.getByRole('button', { name: '控制', exact: true }).click();
    await mainPage.locator('[data-testid="realtime-control-workspace"]').waitFor();
    const controlText = await mainPage.locator('[data-testid="control-view"]').innerText();
    assert.doesNotMatch(controlText, /酒馆桥接|控制 HUD|实时桥接监看/);
    assert.match(controlText, /感应输入/);
    assert.equal(await mainPage.locator('.app-header__stop').isVisible(), true);
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.app-header__nav button',
      '.native-control__bar label',
      '.native-control__status span',
      '.native-control__tabs button',
      '.native-control__meters label',
      '.native-control__pane-head h2',
      '.native-control__facts strong',
    ]), []);
    await mainPage.screenshot({ path: path.join(outputRoot, `main-control-light-${mainViewport.width}x${mainViewport.height}.png`) });
    process.stderr.write('[native-desktop] control page captured\n');

    await petPage.locator('.xn-pet__orb').waitFor();
    assert.equal(await petPage.locator('.xn-panel').count(), 0);
    await petPage.screenshot({ path: path.join(outputRoot, 'pet-collapsed-420x620.png'), omitBackground: true });
    await petPage.locator('.xn-pet__orb').click();
    await petPage.getByRole('region', { name: '小念全局入口' }).waitFor();
    await petPage.waitForFunction(() => getComputedStyle(document.querySelector('.xn-panel')).transform === 'none');
    assert.deepEqual(await inspectTextFit(petPage, [
      '.xn-panel__head strong',
      '.xn-panel__head-actions button',
      '.xn-status-grid em',
      '.xn-status-grid strong',
      '.xn-command-rail button',
    ]), []);
    await petPage.screenshot({ path: path.join(outputRoot, 'pet-expanded-420x620.png'), omitBackground: true });
    process.stderr.write('[native-desktop] collapsed and expanded pet captured\n');

    await mainPage.bringToFront();
    await mainPage.evaluate(() => window.close());
    await mainPage.waitForFunction(() => document.visibilityState === 'hidden');
    assert.equal(await petPage.evaluate(() => document.visibilityState), 'visible');
    assert.equal(await petPage.locator('[data-testid="pet-surface"]').isVisible(), true);

    await petPage.getByRole('button', { name: '打开小念客户端' }).click();
    await mainPage.waitForFunction(() => document.visibilityState === 'visible');
    assert.equal(await mainPage.locator('[data-testid="desktop-shell"]').isVisible(), true);
    assert.deepEqual(mainErrors, []);
    assert.deepEqual(petErrors, []);

    process.stdout.write(`${JSON.stringify({
      evidence: 'mock-tested',
      endpoint,
      mainViewport,
      petViewport,
      mainHiddenPetVisible: true,
      mainReopenedFromPet: true,
      screenshots: fs.readdirSync(outputRoot).sort(),
    }, null, 2)}\n`);
  } finally {
    // A CDP Browser.close request would ask the real Electron app to quit.
    // Letting this short-lived verifier process exit only disconnects its socket.
    void browser;
  }
}

void main().then(
  () => process.exit(0),
  (error) => {
    process.stderr.write(`${error?.stack || error}\n`);
    process.exit(1);
  },
);
