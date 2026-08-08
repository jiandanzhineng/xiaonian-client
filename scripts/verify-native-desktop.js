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

async function captureMain(page, filename) {
  await page.evaluate(() => window.xiaonianDesktop?.showMainWindow?.());
  await page.waitForTimeout(180);
  await page.screenshot({
    path: path.join(outputRoot, filename),
    animations: 'disabled',
    timeout: 10_000,
  });
}

async function beginPetInteraction(page, input) {
  const result = await page.evaluate((value) => window.xiaonianDesktop.beginPetWindowInteraction(value), input);
  assert.equal(result?.ok, true, result?.error?.code || 'pet interaction did not start');
  return result;
}

async function updatePetInteraction(page, interactionId, dx, dy) {
  const result = await page.evaluate((value) => window.xiaonianDesktop.updatePetWindowInteraction(value), {
    interactionId,
    sequence: 1,
    dx,
    dy,
  });
  assert.equal(result?.ok, true, result?.error?.code || 'pet interaction did not update');
  return result;
}

async function endPetInteraction(page, interactionId, cancel = false) {
  const result = await page.evaluate((value) => window.xiaonianDesktop.endPetWindowInteraction(value), { interactionId, cancel });
  assert.equal(result?.ok, true, result?.error?.code || 'pet interaction did not end');
  return result;
}

async function restorePetBounds(page, target) {
  let started = await beginPetInteraction(page, { kind: 'resize', edge: 'se' });
  await updatePetInteraction(page, started.interactionId, target.width - started.bounds.width, target.height - started.bounds.height);
  await endPetInteraction(page, started.interactionId);
  started = await beginPetInteraction(page, { kind: 'move' });
  await updatePetInteraction(page, started.interactionId, target.x - started.bounds.x, target.y - started.bounds.y);
  await endPetInteraction(page, started.interactionId);
}

function resizeProbeDelta(size, minimum, maximum, amount) {
  if (size <= minimum + 1) return amount;
  if (size >= maximum - 1) return -amount;
  return size - minimum >= amount ? -amount : amount;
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
    assert.ok(petViewport.width >= 320 && petViewport.width <= 760, `pet width is outside its contract: ${petViewport.width}`);
    assert.ok(petViewport.height >= 360 && petViewport.height <= 900, `pet height is outside its contract: ${petViewport.height}`);
    assert.equal(await mainPage.locator('.xn-pet').count(), 0, 'main client still embeds the global pet');
    assert.equal(await petPage.locator('[data-testid="desktop-shell"]').count(), 0, 'pet window loaded the full desktop shell');

    await mainPage.evaluate(() => localStorage.setItem('xiaonian-desktop-view-v2', 'devices'));
    await Promise.all([
      mainPage.reload({ waitUntil: 'domcontentloaded' }),
      petPage.reload({ waitUntil: 'domcontentloaded' }),
    ]);
    await Promise.all([
      mainPage.locator('[data-testid="companion-view"]').waitFor(),
      petPage.locator('[data-testid="pet-surface"]').waitFor(),
    ]);
    assert.equal(await mainPage.locator('[data-testid="desktop-shell"]').getAttribute('data-view'), 'xiaonian');
    assert.equal(
      await mainPage.locator('.companion-workspace').evaluate((element) => getComputedStyle(element).display),
      'grid',
      'conversation DOM loaded without its current stylesheet',
    );
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.app-header__brand strong',
      '.app-header__nav button',
      '.app-header__actions button',
      '.companion-identity h1',
      '.companion-prompts button',
      '.companion-compose__context > span',
      '.companion-compose__tool',
      '.companion-compose__send',
      '.companion-context header span',
      '.companion-context__status strong',
      '.companion-context__modes button',
    ]), []);
    const initialTheme = await mainPage.evaluate(() => document.documentElement.dataset.theme || 'light');
    await captureMain(mainPage, `main-conversation-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    await mainPage.getByRole('button', { name: initialTheme === 'dark' ? '切换浅色主题' : '切换深色主题' }).click();
    const alternateTheme = initialTheme === 'dark' ? 'light' : 'dark';
    await captureMain(mainPage, `main-conversation-${alternateTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    await mainPage.getByRole('button', { name: alternateTheme === 'dark' ? '切换浅色主题' : '切换深色主题' }).click();
    process.stderr.write('[native-desktop] conversation default captured in both themes\n');

    await mainPage.getByRole('button', { name: '设备', exact: true }).click();
    await mainPage.locator('[data-testid="device-access-view"]').waitFor();
    const deviceText = await mainPage.locator('[data-testid="device-access-view"]').innerText();
    assert.doesNotMatch(deviceText, /SETUP FLOW|酒馆桥接|设备精灵/);
    assert.equal(await mainPage.getByRole('button', { name: /接入新设备|扫描设备|开始配对|设备配网/ }).count(), 0);
    assert.match(deviceText, /已授权设备/);
    assert.match(deviceText, /由主客户端管理/);
    assert.match(deviceText, /返回对话/);
    const deviceHistory = mainPage.locator('.device-access__history');
    if (await deviceHistory.count()) {
      assert.equal(await deviceHistory.getAttribute('open'), null);
      await deviceHistory.locator('summary').click();
      assert.notEqual(await deviceHistory.getAttribute('open'), null);
    }
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.app-header__brand strong',
      '.app-header__nav button',
      '.app-header__actions button',
      '.native-page__header h1',
      '.device-access__toolbar button',
      '.device-access__ownership small',
      '.device-access__ownership strong',
      '.device-access__list button',
      '.device-access__history summary',
      '.device-access__history button',
      '.device-access__identity h2',
      '.device-access__facts strong',
      '.device-access__next button',
    ]), []);
    if (await deviceHistory.count()) await deviceHistory.locator('summary').click();
    await captureMain(mainPage, `main-device-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);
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
    await captureMain(mainPage, `main-control-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    process.stderr.write('[native-desktop] control page captured\n');

    await petPage.locator('.xn-pet__orb').waitFor();
    const originalPet = await beginPetInteraction(petPage, { kind: 'move' });
    await endPetInteraction(petPage, originalPet.interactionId, true);
    const orbBox = await petPage.locator('.xn-pet__orb').boundingBox();
    assert.ok(orbBox, 'pet orb has no pointer box');
    await petPage.mouse.move(orbBox.x + orbBox.width / 2, orbBox.y + orbBox.height / 2);
    await petPage.mouse.down();
    await petPage.mouse.move(orbBox.x + orbBox.width / 2 - 32, orbBox.y + orbBox.height / 2 - 24, { steps: 4 });
    await petPage.mouse.up();
    await petPage.waitForTimeout(220);
    let movedPet = await beginPetInteraction(petPage, { kind: 'move' });
    if (movedPet.bounds.x === originalPet.bounds.x && movedPet.bounds.y === originalPet.bounds.y) {
      await endPetInteraction(petPage, movedPet.interactionId, true);
      const retryBox = await petPage.locator('.xn-pet__orb').boundingBox();
      assert.ok(retryBox, 'pet orb disappeared after first drag');
      await petPage.mouse.move(retryBox.x + retryBox.width / 2, retryBox.y + retryBox.height / 2);
      await petPage.mouse.down();
      await petPage.mouse.move(retryBox.x + retryBox.width / 2 + 32, retryBox.y + retryBox.height / 2 + 24, { steps: 4 });
      await petPage.mouse.up();
      await petPage.waitForTimeout(220);
      movedPet = await beginPetInteraction(petPage, { kind: 'move' });
    }
    assert.notDeepEqual(
      { x: movedPet.bounds.x, y: movedPet.bounds.y },
      { x: originalPet.bounds.x, y: originalPet.bounds.y },
      'dragging the orb did not move the operating-system window',
    );
    await endPetInteraction(petPage, movedPet.interactionId, true);

    const resizeBox = await petPage.locator('.pet-surface__resize[data-edge="se"]').boundingBox();
    assert.ok(resizeBox, 'pet resize grip has no pointer box');
    const beforeResize = await petPage.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    const resizeDelta = {
      x: resizeProbeDelta(beforeResize.width, 320, 760, 36),
      y: resizeProbeDelta(beforeResize.height, 360, 900, 44),
    };
    await petPage.mouse.move(resizeBox.x + resizeBox.width / 2, resizeBox.y + resizeBox.height / 2);
    await petPage.mouse.down();
    await petPage.mouse.move(
      resizeBox.x + resizeBox.width / 2 + resizeDelta.x,
      resizeBox.y + resizeBox.height / 2 + resizeDelta.y,
      { steps: 4 },
    );
    await petPage.mouse.up();
    await petPage.waitForTimeout(220);
    const afterResize = await petPage.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    assert.ok(
      afterResize.width !== beforeResize.width || afterResize.height !== beforeResize.height,
      'dragging the southeast boundary did not resize the operating-system window',
    );
    await restorePetBounds(petPage, originalPet.bounds);
    await petPage.waitForFunction((expected) => innerWidth === expected.width && innerHeight === expected.height, originalPet.bounds);
    process.stderr.write('[native-desktop] native pet move and resize gestures verified\n');

    if (await petPage.locator('.xn-panel').count()) {
      await petPage.getByRole('button', { name: '收起小念' }).click();
      await petPage.locator('.xn-panel').waitFor({ state: 'detached' });
    }
    assert.equal(await petPage.locator('.xn-panel').count(), 0);
    const restoredPetViewport = await petPage.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-${restoredPetViewport.width}x${restoredPetViewport.height}.png`), omitBackground: true });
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
    await petPage.screenshot({ path: path.join(outputRoot, `pet-expanded-${restoredPetViewport.width}x${restoredPetViewport.height}.png`), omitBackground: true });
    process.stderr.write('[native-desktop] collapsed and expanded pet captured\n');

    assert.equal(await petPage.evaluate(() => document.visibilityState), 'visible');
    assert.equal(await petPage.locator('[data-testid="pet-surface"]').isVisible(), true);
    await petPage.getByRole('button', { name: '打开小念客户端' }).click();
    await mainPage.bringToFront();
    assert.equal(await mainPage.locator('[data-testid="desktop-shell"]').isVisible(), true);
    assert.deepEqual(mainErrors, []);
    assert.deepEqual(petErrors, []);

    process.stdout.write(`${JSON.stringify({
      evidence: 'mock-tested',
      endpoint,
      mainViewport,
      petViewport,
      petMoveResizeVerified: true,
      petVisibleAlongsideMain: true,
      mainFocusedFromPet: true,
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
