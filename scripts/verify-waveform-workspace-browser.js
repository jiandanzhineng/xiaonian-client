'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const baseUrl = process.env.XIAONIAN_FRONTEND_URL || 'http://127.0.0.1:5174';
const outputRoot = path.join(__dirname, '..', 'output', 'playwright', 'waveform-workspace');
const widths = [320, 375, 768, 1024, 1440, 1920];
const sources = ['library', 'ycy', 'dglab'];

async function inspectWorkspace(page) {
  return page.evaluate(() => {
    const failures = [];
    const root = document.querySelector('[data-testid="waveform-workspace"]');
    if (!root) return ['waveform workspace is missing'];
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) {
      failures.push(`document overflow ${document.documentElement.scrollWidth}/${document.documentElement.clientWidth}`);
    }
    const selectors = [
      '.app-header__nav button',
      '.app-header__actions button',
      '.flow-dashboard__copy strong',
      '.flow-dashboard__device-pill',
      '.flow-dashboard__tile > span',
      '.flow-dashboard__tile > em',
      '.flow-dashboard__battery-pair strong',
      '.flow-dashboard__model-value',
      '.waveform-workspace__sources strong',
      '.waveform-workspace__sources small',
      '.waveform-workspace__flow strong',
      '.waveform-workspace__flow em',
      '.waveform-workspace__activity strong',
      '.waveform-workspace__context dt',
      '.waveform-workspace__context dd',
      '.waveform-workspace__context button',
      '.wave-head strong',
      '.wave-stage__head strong',
      '.wave-metrics strong',
      '.wave-list button > strong',
      '.wave-tools button',
      '.trial-controls label span',
      '.trial-button strong',
      '.ycy-replay__head strong',
      '.ycy-audio__title strong',
      '.ycy-audio__meter span',
      '.ycy-audio__meter strong',
      '.ycy-audio__meter em',
      '.ycy-audio__controls label > span',
      '.ycy-audio__actions button',
      '.ycy-replay__metrics strong',
      '.ycy-replay__run label > span',
      '.ycy-replay__run button',
      '.scene-project__head h2',
      '.scene-project__mode',
      '.scene-project__metrics em',
      '.scene-project__metrics strong',
      '.scene-project__engineering > header strong',
      '.scene-project__engineering > header span',
      '.scene-project__targets > header strong',
      '.scene-project__targets > header span',
      '.scene-project__fields > label > span:first-child',
      '.scene-project__fields select',
      '.scene-project__number input',
      '.scene-project__number em',
      '.scene-project__target strong',
      '.scene-project__target small',
      '.scene-project__target select',
      '.scene-project__target > em',
      '.scene-project__lossy strong',
      '.scene-project__lossy small',
      '.scene-project__linked summary strong',
      '.scene-project__linked summary small',
      '.scene-project__linked-switch strong',
      '.scene-project__linked-switch small',
      '.scene-project__linked-fields > label > span:first-child',
      '.scene-project__linked-fields select',
      '.scene-project__actions > span',
      '.scene-project__actions button',
      '.scene-project__result > header strong',
      '.scene-project__result > header span',
      '.scene-project__result-targets strong',
      '.scene-project__result-targets span',
      '.scene-project__result-targets small',
    ];
    for (const element of document.querySelectorAll(selectors.join(','))) {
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
    const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    for (const button of root.querySelectorAll('button')) {
      const style = getComputedStyle(button);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = button.getBoundingClientRect();
      if (rect.right <= viewport.left || rect.left >= viewport.right) {
        failures.push(`${button.textContent.trim().slice(0, 50)}: button is off-screen`);
      }
    }
    const mobileStop = document.querySelector('.native-shell__mobile-stop');
    if (mobileStop && getComputedStyle(mobileStop).display !== 'none') {
      const stopRect = mobileStop.getBoundingClientRect();
      for (const button of root.querySelectorAll('button')) {
        const rect = button.getBoundingClientRect();
        const overlapWidth = Math.min(rect.right, stopRect.right) - Math.max(rect.left, stopRect.left);
        const overlapHeight = Math.min(rect.bottom, stopRect.bottom) - Math.max(rect.top, stopRect.top);
        if (overlapWidth > 1 && overlapHeight > 1) {
          failures.push(`${button.textContent.trim().slice(0, 50)}: overlapped by mobile stop`);
        }
      }
    }
    return failures;
  });
}

async function assertKeyboardOrder(page) {
  const sourceButtons = page.locator('.waveform-workspace__sources button');
  await sourceButtons.first().focus();
  await page.keyboard.press('Tab');
  assert.equal(await sourceButtons.nth(1).evaluate((element) => element === document.activeElement), true, 'source keyboard order is broken');
}

async function setSettledViewport(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.waitForFunction((expectedWidth) => innerWidth === expectedWidth, width);
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function main() {
  fs.rmSync(outputRoot, { recursive: true, force: true });
  fs.mkdirSync(outputRoot, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1024, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror:${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console:${message.text()}`);
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });

  try {
    for (const width of widths) {
      const height = width <= 420 ? 812 : width <= 768 ? 900 : 960;
      await setSettledViewport(page, width, height);
      for (const theme of ['light', 'dark']) {
        await page.goto(`${baseUrl}/?view=workspace&source=library`, { waitUntil: 'domcontentloaded' });
        await page.locator('[data-testid="waveform-workspace"]').waitFor();
        await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
        for (const source of sources) {
          const labels = {
            library: /波形库/,
            ycy: /音频与录制/,
            dglab: /Pulse 文件/,
          };
          await page.locator('.waveform-workspace__sources').getByRole('button', { name: labels[source] }).click();
          const editorSelector = source === 'library' ? '.wave-studio' : source === 'ycy' ? '.ycy-replay:not(.dglab-replay)' : '.dglab-replay';
          await page.locator(`[data-testid="waveform-workspace"] ${editorSelector}`).waitFor();
          await page.locator('.scene-project__linked').evaluate((element) => { element.open = true; });
          if (source === 'dglab') {
            const engineeringText = await page.locator('.dglab-replay__metrics').innerText();
            assert.match(engineeringText, /脉冲频率[\s\S]*Hz/);
            assert.match(engineeringText, /帧间隔[\s\S]*ms\/帧/);
            assert.match(engineeringText, /幅值范围/);
            assert.match(engineeringText, /总时长/);
          }
          if (source === 'library') {
            const compileButton = page.getByRole('button', { name: '编译预览' });
            assert.equal(await compileButton.isEnabled(), true, `${width}px ${theme} library compile should be available`);
            await compileButton.click();
            await page.locator('.scene-project__result').waitFor();
            const resultText = await page.locator('.scene-project__result').innerText();
            assert.match(resultText, /DG-Lab 电击主机/);
            assert.match(resultText, /YCY 电击主机/);
            assert.match(resultText, /末端全零/);
          }
          assert.deepEqual(await inspectWorkspace(page), [], `${width}px ${theme} ${source}`);
          await page.screenshot({
            path: path.join(outputRoot, `${width}-${theme}-${source}.png`),
            fullPage: true,
            animations: 'disabled',
          });
          if (width <= 375) {
            await page.locator('.waveform-workspace__editor').scrollIntoViewIfNeeded();
            await page.screenshot({
              path: path.join(outputRoot, `${width}-${theme}-${source}-editor.png`),
              animations: 'disabled',
            });
            await page.locator('.native-shell__content').evaluate((element) => { element.scrollTop = element.scrollHeight; });
            await page.screenshot({
              path: path.join(outputRoot, `${width}-${theme}-${source}-bottom.png`),
              animations: 'disabled',
            });
            await page.locator('.native-shell__content').evaluate((element) => { element.scrollTop = 0; });
          }
        }
        await assertKeyboardOrder(page);
      }
    }

    for (let width = 320; width <= 1920; width += 40) {
      await setSettledViewport(page, width, width <= 420 ? 812 : 900);
      assert.deepEqual(await inspectWorkspace(page), [], `continuous resize ${width}px`);
    }

    const zoomFactor = 1.25;
    const physicalViewport = { width: 1024, height: 900 };
    const effectiveZoomViewport = {
      width: Math.floor(physicalViewport.width / zoomFactor),
      height: Math.floor(physicalViewport.height / zoomFactor),
    };
    await setSettledViewport(page, effectiveZoomViewport.width, effectiveZoomViewport.height);
    for (const source of sources) {
      const index = sources.indexOf(source);
      await page.locator('.waveform-workspace__sources button').nth(index).click();
      assert.deepEqual(await inspectWorkspace(page), [], `125% zoom ${source}`);
    }

    await setSettledViewport(page, 1024, 960);
    await page.goto(`${baseUrl}/?view=workspace&source=library`, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-testid="scene-project-panel"]').waitFor();
    const cunzhiTarget = page.locator('.scene-project__target').filter({ hasText: 'CUNZHI01 电击通道' });
    await cunzhiTarget.locator('input[role="switch"]').check();
    await page.getByRole('button', { name: '编译预览' }).click();
    await page.locator('.scene-project__result[data-tone="blocked"]').waitFor();
    assert.match(await page.locator('.scene-project__result').innerText(), /阻断[\s\S]*载波频率与脉宽语义尚未证实/);
    await page.locator('.scene-project__lossy input').check();
    await page.getByRole('button', { name: '编译预览' }).click();
    await page.locator('.scene-project__result[data-tone="degraded"]').waitFor();
    assert.match(await page.locator('.scene-project__result').innerText(), /降级[\s\S]*仅保留幅值轮廓/);
    assert.deepEqual(await inspectWorkspace(page), [], 'CUNZHI01 fail-closed mutation control');
    assert.deepEqual(errors, []);

    process.stdout.write(`${JSON.stringify({
      evidence: 'mock-tested',
      baseUrl,
      widths,
      themes: ['light', 'dark'],
      sources,
      continuousResize: { from: 320, to: 1920, step: 40 },
      zoom: { factor: zoomFactor, physicalViewport, effectiveCssViewport: effectiveZoomViewport },
      keyboardOrder: true,
      planOnlyCompilation: true,
      cunzhiFailClosedMutationControl: true,
      screenshots: fs.readdirSync(outputRoot).sort(),
    }, null, 2)}\n`);
  } finally {
    await browser.close();
  }
}

void main().catch((error) => {
  process.stderr.write(`${error?.stack || error}\n`);
  process.exitCode = 1;
});
