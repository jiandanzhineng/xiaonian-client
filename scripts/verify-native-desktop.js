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

async function getPetLayout(page) {
  const result = await page.evaluate(() => window.xiaonianDesktop.getPetWindowLayout());
  assert.equal(result?.ok, true, result?.error?.code || 'pet layout was not available');
  return result.layout;
}

async function setPetMode(page, mode) {
  const result = await page.evaluate((value) => window.xiaonianDesktop.setPetWindowLayoutMode({ mode: value }), mode);
  assert.equal(result?.ok, true, result?.error?.code || `pet mode did not switch to ${mode}`);
  await page.waitForFunction((expected) => document.documentElement.dataset.petMode === expected, mode);
  await page.waitForFunction((expected) => innerWidth === expected.width && innerHeight === expected.height, result.layout.windowBounds);
  return result.layout;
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
    assert.ok(petViewport.width >= 72 && petViewport.width <= 776, `pet width is outside its contract: ${petViewport.width}`);
    assert.ok(petViewport.height >= 72 && petViewport.height <= 916, `pet height is outside its contract: ${petViewport.height}`);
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

    const globalJudgment = mainPage.locator('[data-testid="global-advanced-judgment"]');
    await globalJudgment.waitFor();
    const globalJudgmentText = await globalJudgment.innerText();
    assert.match(globalJudgmentText, /输出/);
    assert.match(globalJudgmentText, /安全/);
    assert.match(globalJudgmentText, /模型/);
    assert.match(globalJudgmentText, /链路/);
    assert.equal(await mainPage.locator('[data-testid="flow-panel"]').count(), 0);
    await globalJudgment.locator('.flow-dashboard__tile').filter({ hasText: '模型' }).click();
    const modelPanel = mainPage.locator('[data-testid="flow-panel"][data-panel="model"]');
    await modelPanel.waitFor();
    const modelPanelText = await modelPanel.innerText();
    assert.match(modelPanelText, /模型配置/);
    assert.match(modelPanelText, /打开模型设置/);
    assert.match(modelPanelText, /模型密钥/);
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.app-command-center .flow-dashboard__copy strong',
      '.app-command-center .flow-dashboard__device-pill',
      '.app-command-center .flow-dashboard__tile > span',
      '.app-command-center .flow-dashboard__tile > em',
      '.app-command-center .flow-dashboard__safety-values i',
      '.app-command-center .flow-dashboard__model-value',
      '.app-command-center .flow-dashboard__ghost',
      '.app-command-center .flow-panel__facts strong',
      '.app-command-center .flow-panel__bridge-action strong',
      '.app-command-center .flow-panel__bridge-action button',
    ]), []);
    await captureMain(mainPage, `main-global-judgment-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    await modelPanel.getByRole('button', { name: /关闭模型配置面板/ }).click();
    await mainPage.waitForFunction(() => document.querySelectorAll('[data-testid="flow-panel"]').length === 0);
    process.stderr.write('[native-desktop] global advanced judgment captured\n');

    assert.equal(await mainPage.getByRole('button', { name: '控制', exact: true }).count(), 0);
    await mainPage.getByRole('button', { name: '控制中心', exact: true }).click();
    const controlCenterView = mainPage.locator('[data-testid="control-center-view"]');
    const controlCenter = mainPage.locator('[data-testid="device-control-center"]');
    await controlCenter.waitFor();
    assert.equal(await mainPage.locator('.native-shell__content').evaluate((node) => node.scrollTop), 0);
    const deviceText = await controlCenterView.innerText();
    assert.doesNotMatch(deviceText, /SETUP FLOW|酒馆桥接|设备精灵|控制 HUD|实时桥接监看/);
    assert.equal(await mainPage.getByRole('button', { name: /接入新设备|扫描设备|开始配对|设备配网/ }).count(), 0);
    assert.match(deviceText, /控制中心/);
    assert.match(deviceText, /设备连接由主客户端管理/);
    assert.match(deviceText, /感应输入/);
    assert.match(deviceText, /设备输出/);
    assert.match(deviceText, /安全与输出边界/);
    assert.match(deviceText, /短时测试/);
    assert.match(deviceText, /返回对话/);
    assert.equal(await mainPage.locator('[data-testid="control-view"]').count(), 0);
    assert.equal(await mainPage.locator('[data-testid="realtime-control-workspace"]').count(), 0);
    const deviceHistory = mainPage.locator('.control-center__history');
    assert.equal(await deviceHistory.getAttribute('open'), null);
    await deviceHistory.locator('summary').click();
    assert.notEqual(await deviceHistory.getAttribute('open'), null);
    const themeParity = await controlCenterView.evaluate((node) => ({
      viewColor: getComputedStyle(node).color,
      bodyColor: getComputedStyle(document.body).color,
      viewBackground: getComputedStyle(node).backgroundColor,
    }));
    assert.equal(themeParity.viewColor, themeParity.bodyColor);
    assert.notEqual(themeParity.viewBackground, 'rgb(8, 12, 22)');
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.app-header__brand strong',
      '.app-header__nav button',
      '.app-header__actions button',
      '.native-page__header h1',
      '.control-center-view__toolbar button',
      '.control-center__device-copy strong',
      '.control-center__picker span',
      '.control-center__status span',
      '.control-center__meters label',
      '.control-center__section-head h2',
      '.control-center__master-switch strong',
      '.control-center__channels strong',
      '.control-center__limits > label > span:first-child',
      '.control-center__facts strong',
      '.control-center__rate button',
      '.control-center__tests button',
      '.control-center__history summary strong',
    ]), []);
    assert.equal(await mainPage.locator('.app-header__stop').isVisible(), true);
    await deviceHistory.locator('summary').click();
    await mainPage.locator('.native-shell__content').evaluate((node) => node.scrollTo({ top: 0, behavior: 'auto' }));
    await captureMain(mainPage, `main-control-center-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    await mainPage.getByRole('button', { name: initialTheme === 'dark' ? '切换浅色主题' : '切换深色主题' }).click();
    const alternateControlTheme = initialTheme === 'dark' ? 'light' : 'dark';
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.control-center__device-copy strong',
      '.control-center__status span',
      '.control-center__section-head h2',
      '.control-center__master-switch strong',
      '.control-center__consent strong',
      '.control-center__facts strong',
      '.control-center__tests button',
    ]), []);
    await captureMain(mainPage, `main-control-center-${alternateControlTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    await mainPage.getByRole('button', { name: alternateControlTheme === 'dark' ? '切换浅色主题' : '切换深色主题' }).click();
    process.stderr.write('[native-desktop] unified device control center captured in both themes\n');

    await mainPage.getByRole('button', { name: '设置', exact: true }).click();
    await mainPage.locator('[data-testid="settings-view"]').waitFor();
    const settingsText = await mainPage.locator('[data-testid="settings-view"]').innerText();
    assert.doesNotMatch(settingsText, /高级判断/);
    assert.doesNotMatch(settingsText, /设备控制总开关|安全确认|设备通道权限|输出上限/);
    assert.match(settingsText, /AI 与主动回合/);
    assert.match(settingsText, /模型配置/);
    assert.equal(await mainPage.locator('[data-testid="settings-advanced-judgment"]').count(), 0);
    const settingsPanelBox = await mainPage.locator('.settings-view .xn-settings-panel').boundingBox();
    const globalJudgmentBox = await globalJudgment.boundingBox();
    assert.ok(globalJudgmentBox && settingsPanelBox, 'global judgment or settings panel has no visible box');
    assert.ok(globalJudgmentBox.y < settingsPanelBox.y, 'global judgment must stay above Settings details');
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.xn-config-card__head strong',
      '.xn-switch-row b',
      '.xn-model-status b',
      '.xn-settings-save',
    ]), []);
    await captureMain(mainPage, `main-settings-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    process.stderr.write('[native-desktop] settings details captured below global judgment\n');

    await petPage.locator('.xn-pet__orb').waitFor();
    const compactLayout = await setPetMode(petPage, 'compact');
    assert.equal(compactLayout.windowBounds.width, compactLayout.orbDiameter + compactLayout.hitPadding * 2);
    assert.equal(compactLayout.windowBounds.height, compactLayout.orbDiameter + compactLayout.hitPadding * 2);
    await petPage.waitForFunction(() => document.querySelectorAll('.xn-panel').length === 0);
    assert.equal(await petPage.locator('.xn-panel').count(), 0);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-${compactLayout.windowBounds.width}x${compactLayout.windowBounds.height}.png`), omitBackground: true });

    const edgeMove = await beginPetInteraction(petPage, { kind: 'move' });
    const edgeMoved = await updatePetInteraction(petPage, edgeMove.interactionId, -100000, -100000);
    await endPetInteraction(petPage, edgeMove.interactionId);
    assert.equal(edgeMoved.layout.orbOffset.x, edgeMoved.layout.hitPadding);
    assert.equal(edgeMoved.layout.orbOffset.y, edgeMoved.layout.hitPadding);
    assert.equal(edgeMoved.bounds.width, edgeMoved.layout.orbDiameter + edgeMoved.layout.hitPadding * 2);
    assert.equal(edgeMoved.bounds.height, edgeMoved.layout.orbDiameter + edgeMoved.layout.hitPadding * 2);
    const edgeOrbBox = await petPage.locator('.xn-pet__orb').boundingBox();
    assert.ok(edgeOrbBox, 'edge-positioned pet orb has no box');
    assert.ok(Math.abs(edgeOrbBox.x - edgeMoved.layout.hitPadding) <= 1, `orb visible x did not align with hit padding: ${edgeOrbBox.x}`);
    assert.ok(Math.abs(edgeOrbBox.y - edgeMoved.layout.hitPadding) <= 1, `orb visible y did not align with hit padding: ${edgeOrbBox.y}`);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-edge-${edgeMoved.bounds.width}x${edgeMoved.bounds.height}.png`), omitBackground: true });

    const orbResizeBox = await petPage.locator('.xn-pet__orb-resize').boundingBox();
    assert.ok(orbResizeBox, 'pet orb resize grip has no pointer box');
    const beforeOrbResize = await getPetLayout(petPage);
    const orbResizeDelta = resizeProbeDelta(beforeOrbResize.orbDiameter, 56, 128, 28);
    await petPage.mouse.move(orbResizeBox.x + orbResizeBox.width / 2, orbResizeBox.y + orbResizeBox.height / 2);
    await petPage.mouse.down();
    await petPage.mouse.move(
      orbResizeBox.x + orbResizeBox.width / 2 + orbResizeDelta,
      orbResizeBox.y + orbResizeBox.height / 2 + orbResizeDelta,
      { steps: 4 },
    );
    await petPage.mouse.up();
    await petPage.waitForTimeout(220);
    const afterOrbResize = await getPetLayout(petPage);
    assert.notEqual(afterOrbResize.orbDiameter, beforeOrbResize.orbDiameter, 'dragging the orb resize grip did not resize the visible orb');
    assert.equal(afterOrbResize.windowBounds.width, afterOrbResize.orbDiameter + afterOrbResize.hitPadding * 2);
    assert.equal(afterOrbResize.windowBounds.height, afterOrbResize.orbDiameter + afterOrbResize.hitPadding * 2);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-resized-${afterOrbResize.windowBounds.width}x${afterOrbResize.windowBounds.height}.png`), omitBackground: true });

    await petPage.locator('.xn-pet__orb').click();
    await petPage.getByRole('region', { name: '小念全局入口' }).waitFor();
    const expandedLayout = await getPetLayout(petPage);
    assert.equal(expandedLayout.mode, 'expanded');
    assert.equal(expandedLayout.windowBounds.width, expandedLayout.cardSize.width + expandedLayout.hitPadding * 2);
    assert.equal(expandedLayout.windowBounds.height, expandedLayout.cardSize.height + expandedLayout.hitPadding * 2);
    await petPage.waitForFunction(() => getComputedStyle(document.querySelector('.xn-panel')).transform === 'none');
    const panelBox = await petPage.locator('.xn-panel').boundingBox();
    assert.ok(panelBox, 'expanded pet card has no visible box');
    assert.ok(Math.abs(panelBox.x - expandedLayout.hitPadding) <= 1, `panel x is not the visible card boundary: ${panelBox.x}`);
    assert.ok(Math.abs(panelBox.y - expandedLayout.hitPadding) <= 1, `panel y is not the visible card boundary: ${panelBox.y}`);
    assert.ok(Math.abs(panelBox.width - expandedLayout.cardSize.width) <= 1, `panel width ${panelBox.width} != card width ${expandedLayout.cardSize.width}`);
    assert.ok(Math.abs(panelBox.height - expandedLayout.cardSize.height) <= 1, `panel height ${panelBox.height} != card height ${expandedLayout.cardSize.height}`);

    const resizeBox = await petPage.locator('.pet-surface__resize[data-edge="se"]').boundingBox();
    assert.ok(resizeBox, 'pet card resize grip has no pointer box');
    const beforeCardResize = await getPetLayout(petPage);
    const resizeDelta = {
      x: resizeProbeDelta(beforeCardResize.cardSize.width, 320, 760, 36),
      y: resizeProbeDelta(beforeCardResize.cardSize.height, 360, 900, 44),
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
    const afterCardResize = await getPetLayout(petPage);
    assert.ok(
      afterCardResize.cardSize.width !== beforeCardResize.cardSize.width
        || afterCardResize.cardSize.height !== beforeCardResize.cardSize.height,
      'dragging the visible southeast card boundary did not resize the card',
    );
    assert.equal(afterCardResize.windowBounds.width, afterCardResize.cardSize.width + afterCardResize.hitPadding * 2);
    assert.equal(afterCardResize.windowBounds.height, afterCardResize.cardSize.height + afterCardResize.hitPadding * 2);
    process.stderr.write('[native-desktop] native pet compact edge reach, orb resize and card resize verified\n');

    assert.deepEqual(await inspectTextFit(petPage, [
      '.xn-panel__head strong',
      '.xn-panel__head-actions button',
      '.xn-status-grid em',
      '.xn-status-grid strong',
      '.xn-command-rail button',
    ]), []);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-expanded-${afterCardResize.windowBounds.width}x${afterCardResize.windowBounds.height}.png`), omitBackground: true });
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
      globalJudgmentPromoted: true,
      settingsJudgmentDeduplicated: true,
      controlCenterConsolidated: true,
      petLayout: await getPetLayout(petPage),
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
