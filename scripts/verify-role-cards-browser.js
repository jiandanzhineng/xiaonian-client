'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { startBackend } = require('../backend');
const { createRuntime } = require('../backend/runtime');
const { InMemoryControlPanelClient } = require('../backend/services/inMemoryControlPanelClient');
const { LocalStore } = require('../backend/services/localStore');

let baseUrl = process.env.XIAONIAN_BROWSER_URL || '';
const outputRoot = path.join(__dirname, '..', 'output', 'playwright', 'desktop-role-cards');
const frontendDir = path.join(__dirname, '..', 'frontend', 'dist');
const widths = [320, 375, 768, 1024, 1440, 1920];
const themes = ['light', 'dark'];
const privateMarker = 'private-role-card-marker-must-not-render';

function petSurfaceUrl(host = 'web') {
  const url = new URL(baseUrl);
  url.searchParams.set('surface', 'pet');
  url.searchParams.set('host', host);
  return url.toString();
}

const card = JSON.stringify({
  spec: 'chara_card_v2',
  spec_version: '2.0',
  data: {
    name: '长文本角色名称用于验证窄屏稳定性与清晰的信息层级',
    description: '这是一段用于检查长文本换行、滚动区域和内容优先级的人物描述。角色身份只能改变人物表达，不能改变设备权限、安全设置或其它运行状态。'.repeat(3),
    personality: '自然、克制、清晰；遇到不确定状态时先说明事实边界。',
    first_mes: '现在想先聊聊，还是先看看当前环境？',
    system_prompt: privateMarker,
    extensions: { private: { secret: privateMarker } },
  },
}, null, 2);

function viewportHeight(width) {
  return width <= 375 ? 812 : 900;
}

async function openRoleStudio(browser, width, theme, { reducedMotion = 'no-preference' } = {}) {
  const context = await browser.newContext({
    viewport: { width, height: viewportHeight(width) },
    colorScheme: theme,
    reducedMotion,
    acceptDownloads: true,
  });
  await context.addInitScript(({ selectedTheme }) => {
    localStorage.setItem('xiaonian-welcome-complete-v1', 'true');
    localStorage.setItem('xiaonian-theme', selectedTheme);
    localStorage.removeItem('xiaonian-pet-position');
  }, { selectedTheme: theme });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror:${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console:${message.text()}`);
  });
  await page.goto(petSurfaceUrl(), { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '打开小念' }).click();
  await page.getByRole('button', { name: '打开角色卡', exact: true }).click();
  await page.getByRole('region', { name: '角色卡工作台' }).waitFor();
  return { context, errors, page };
}

async function verifySpoofedNativeHostDowngrades(browser) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  try {
    const page = await context.newPage();
    await page.goto(petSurfaceUrl('native'), { waitUntil: 'networkidle' });
    assert.deepEqual(await page.evaluate(() => ({
      bridgePresent: typeof window.xiaonianDesktop?.getPetWindowLayout === 'function',
      host: document.documentElement.dataset.petHost,
      dragDisplay: getComputedStyle(document.querySelector('.pet-surface__drag')).display,
      resizeDisplay: getComputedStyle(document.querySelector('.pet-surface__resize')).display,
    })), {
      bridgePresent: false,
      host: 'web',
      dragDisplay: 'none',
      resizeDisplay: 'none',
    });
  } finally {
    await context.close();
  }
}

async function previewLongCard(page) {
  const editor = page.getByLabel('角色 JSON');
  await editor.fill(card);
  await page.getByRole('button', { name: '预览角色' }).click();
  await page.getByRole('region', { name: '角色预览' }).waitFor();
  assert.equal((await editor.inputValue()).includes(privateMarker), false, 'private role-card fields remained in the editor after preview');
  assert.equal((await page.locator('body').innerText()).includes(privateMarker), false, 'private role-card fields rendered');
}

async function inspectLayout(page, width) {
  const result = await page.evaluate(({ phone }) => {
    const failures = [];
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth) failures.push(`document overflow ${root.scrollWidth}/${root.clientWidth}`);
    const panel = document.querySelector('.xn-panel');
    const panelRect = panel?.getBoundingClientRect();
    if (!panelRect || panelRect.width <= 0 || panelRect.height <= 0) failures.push('panel is not visible');
    else if (panelRect.left < -0.5 || panelRect.right > innerWidth + 0.5 || panelRect.top < -0.5 || panelRect.bottom > innerHeight + 0.5) {
      failures.push(`panel outside viewport ${JSON.stringify({ left: panelRect.left, right: panelRect.right, top: panelRect.top, bottom: panelRect.bottom })}`);
    }

    const selectors = [
      '.role-card-studio__head strong',
      '.role-card-studio__head > em',
      '.role-card-current strong',
      '.role-card-import > label span',
      '.role-card-import__actions button',
      '.role-card-preview__title strong',
      '.role-card-preview dt',
      '.role-card-preview dd',
      '.role-card-apply span',
      '.role-card-apply strong',
      '.role-card-export strong',
      '.role-card-export__actions button',
      '.xn-panel__head-actions button',
      '.xn-command-rail button',
    ];
    for (const element of document.querySelectorAll(selectors.join(','))) {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      const label = (element.textContent || element.getAttribute('aria-label') || element.className).trim().replace(/\s+/g, ' ').slice(0, 80);
      if (rect.width <= 0 || rect.height <= 0 || style.visibility === 'hidden' || style.display === 'none') failures.push(`${label}: hidden`);
      if (style.writingMode !== 'horizontal-tb') failures.push(`${label}: writing-mode=${style.writingMode}`);
      if (style.whiteSpace === 'nowrap' && (element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1)) {
        failures.push(`${label}: clipped ${element.scrollWidth}/${element.clientWidth} ${element.scrollHeight}/${element.clientHeight}`);
      }
      if (phone && element.matches('button') && (rect.width < 43.5 || rect.height < 43.5)) {
        failures.push(`${label}: touch target ${Math.round(rect.width)}x${Math.round(rect.height)}`);
      }
    }
    return failures;
  }, { phone: width <= 375 });
  assert.deepEqual(result, []);
}

async function verifyScrollableActions(page) {
  for (const selector of [
    '.role-card-apply',
    '.role-card-export__actions button:nth-child(1)',
    '.role-card-export__actions button:nth-child(2)',
  ]) {
    const action = page.locator(selector);
    await action.scrollIntoViewIfNeeded();
    const finding = await action.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const contentRect = element.closest('.xn-panel__content')?.getBoundingClientRect();
      const topmost = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return {
        insideContent: Boolean(contentRect)
          && rect.top >= contentRect.top - 0.5
          && rect.bottom <= contentRect.bottom + 0.5,
        unobscured: Boolean(topmost) && (topmost === element || element.contains(topmost)),
        label: (element.textContent || selector).trim().replace(/\s+/g, ' '),
      };
    });
    assert.equal(finding.insideContent, true, `${finding.label}: cannot scroll fully into the role-card content viewport`);
    assert.equal(finding.unobscured, true, `${finding.label}: center is obscured by another surface`);
  }
}

async function verifyWorkflow(browser) {
  const { context, errors, page } = await openRoleStudio(browser, 375, 'dark');
  try {
    await previewLongCard(page);
    await verifyScrollableActions(page);
    const apply = page.getByRole('button', { name: /应用预览/ });
    await apply.click();
    await page.getByRole('button', { name: /确认替换/ }).click();
    await page.getByText('当前角色已替换。', { exact: true }).waitFor();
    assert.match(await page.getByRole('region', { name: '当前角色', exact: true }).innerText(), /长文本角色名称/);

    for (const label of ['小念 JSON', 'SillyTavern V2']) {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: label, exact: true }).click(),
      ]);
      assert.match(download.suggestedFilename(), /\.json$/i);
      await download.delete();
    }

    await page.getByRole('button', { name: '预览角色' }).focus();
    await page.keyboard.press('Tab');
    const focusInside = await page.evaluate(() => document.querySelector('.role-card-studio')?.contains(document.activeElement));
    assert.equal(focusInside, true, 'role-card controls are not reachable in keyboard order');
    await inspectLayout(page, 375);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function verifyZoom(browser) {
  const { context, errors, page } = await openRoleStudio(browser, 1024, 'light', { reducedMotion: 'reduce' });
  try {
    await previewLongCard(page);
    await page.evaluate(() => { document.documentElement.style.zoom = '125%'; });
    await inspectLayout(page, 1024);
    await page.screenshot({ path: path.join(outputRoot, 'role-card-light-1024-zoom-125.png'), fullPage: true });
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
    if (!baseUrl) {
      assert.equal(fs.existsSync(path.join(frontendDir, 'index.html')), true, 'current frontend build is missing');
      const runtime = createRuntime({
        store: new LocalStore({ memory: true }),
        controlPanelClient: new InMemoryControlPanelClient({ devices: [] }),
      });
      backend = await startBackend({ runtime, frontendDir, port: 0 });
      baseUrl = backend.url;
    }
    browser = await chromium.launch();
    await verifySpoofedNativeHostDowngrades(browser);
    await verifyWorkflow(browser);
    for (const theme of themes) {
      for (const width of widths) {
        const { context, errors, page } = await openRoleStudio(browser, width, theme, {
          reducedMotion: width === 320 ? 'reduce' : 'no-preference',
        });
        try {
          await previewLongCard(page);
          await inspectLayout(page, width);
          await page.screenshot({
            path: path.join(outputRoot, `role-card-${theme}-${width}.png`),
            fullPage: true,
          });
          if (theme === 'dark' && width === 320) {
            await verifyScrollableActions(page);
            await page.screenshot({
              path: path.join(outputRoot, 'role-card-dark-320-actions.png'),
              fullPage: true,
            });
          }
          assert.deepEqual(errors, []);
        } finally {
          await context.close();
        }
      }
    }
    await verifyZoom(browser);
  } catch (error) {
    failure = error;
  } finally {
    await browser?.close();
    if (backend) {
      const closeResult = await backend.close('role-card-browser-complete');
      if (closeResult.ok !== true && !failure) failure = new Error('isolated role-card backend did not close cleanly');
    }
  }
  if (failure) throw failure;
  process.stdout.write(`Role-card browser matrix passed: ${themes.length * widths.length} viewport/theme cases plus spoofed native-host downgrade, workflow and zoom.\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
});
