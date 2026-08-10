'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const endpoint = process.env.XIAONIAN_CDP_URL || 'http://127.0.0.1:9224';
const outputRoot = path.join(__dirname, '..', 'output', 'playwright', 'native-desktop');
const COMPLETE_ORB_RASTER_RMSE_LIMIT = 20;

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

async function resizePetOrbTo(page, targetDiameter) {
  const before = await getPetLayout(page);
  const interaction = await beginPetInteraction(page, { kind: 'resize-orb', edge: 'se' });
  const updated = await updatePetInteraction(
    page,
    interaction.interactionId,
    targetDiameter - before.orbDiameter,
    targetDiameter - before.orbDiameter,
  );
  await endPetInteraction(page, interaction.interactionId);
  assert.equal(updated.layout.orbDiameter, targetDiameter, `pet orb did not resize to ${targetDiameter}px`);
  await page.waitForFunction(
    (expected) => innerWidth === expected.windowBounds.width && innerHeight === expected.windowBounds.height,
    updated.layout,
  );
  await page.waitForFunction((expected) => {
    const orb = document.querySelector('.xn-pet__orb');
    if (!orb) return false;
    const box = orb.getBoundingClientRect();
    return Math.abs(box.width - expected) <= 1 && Math.abs(box.height - expected) <= 1;
  }, targetDiameter);
  return updated.layout;
}

async function inspectPetIdentityGeometry(page, selector = '.xn-pet__avatar') {
  return page.evaluate((identitySelector) => {
    const identity = document.querySelector(identitySelector);
    if (!(identity instanceof HTMLImageElement)) throw new Error(`pet identity is missing: ${identitySelector}`);
    const rendered = identity.getBoundingClientRect();
    const style = getComputedStyle(identity);
    return {
      renderedWidth: rendered.width,
      renderedHeight: rendered.height,
      complete: identity.complete,
      naturalWidth: identity.naturalWidth,
      naturalHeight: identity.naturalHeight,
      currentSrc: identity.currentSrc,
      objectFit: style.objectFit,
      animationName: style.animationName,
      semanticPartCount: identity.querySelectorAll('[data-feature]').length,
    };
  }, selector);
}

function assertPetIdentityComposition(reference, candidate, label) {
  assert.ok(reference.renderedWidth > 0 && candidate.renderedWidth > 0, `${label}: identity has no width`);
  assert.ok(Math.abs(candidate.renderedWidth - candidate.renderedHeight) <= 0.5, `${label}: identity is not square`);
  assert.equal(candidate.complete, true, `${label}: identity asset did not finish loading`);
  assert.ok(candidate.naturalWidth > 0 && candidate.naturalHeight > 0, `${label}: identity asset has no intrinsic size`);
  assert.equal(candidate.naturalWidth, candidate.naturalHeight, `${label}: identity asset is not intrinsically square`);
  assert.equal(candidate.naturalWidth, reference.naturalWidth, `${label}: identity asset width changed`);
  assert.equal(candidate.naturalHeight, reference.naturalHeight, `${label}: identity asset height changed`);
  assert.equal(candidate.currentSrc, reference.currentSrc, `${label}: identity asset source changed`);
  assert.equal(candidate.objectFit, 'contain', `${label}: identity no longer preserves its aspect ratio`);
  assert.equal(candidate.animationName, 'none', `${label}: idle identity still animates`);
  assert.equal(candidate.semanticPartCount, 0, `${label}: separately styleable facial parts returned`);
}

async function inspectPetOrbComposition(page) {
  return page.evaluate(() => {
    const orb = document.querySelector('.xn-pet__orb');
    const master = document.querySelector('.xn-pet__orb-visual');
    const identity = document.querySelector('.xn-pet__avatar');
    if (!(orb instanceof HTMLElement) || !(master instanceof HTMLElement) || !(identity instanceof HTMLImageElement)) {
      throw new Error('compact pet orb, visual master or identity is missing');
    }
    const orbBox = orb.getBoundingClientRect();
    const masterBox = master.getBoundingClientRect();
    const masterTransform = new DOMMatrixReadOnly(getComputedStyle(master).transform);
    const normalize = (box) => ({
      centerX: (box.x + box.width / 2 - orbBox.x) / orbBox.width,
      centerY: (box.y + box.height / 2 - orbBox.y) / orbBox.height,
      width: box.width / orbBox.width,
      height: box.height / orbBox.height,
    });
    const features = { identity: normalize(identity.getBoundingClientRect()) };
    return {
      orbDiameter: orbBox.width,
      master: {
        layoutWidth: master.offsetWidth,
        layoutHeight: master.offsetHeight,
        screenWidth: masterBox.width,
        screenHeight: masterBox.height,
        centerX: masterBox.x + masterBox.width / 2 - (orbBox.x + orbBox.width / 2),
        centerY: masterBox.y + masterBox.height / 2 - (orbBox.y + orbBox.height / 2),
        scaleX: masterTransform.a,
        scaleY: masterTransform.d,
        skewX: masterTransform.c,
        skewY: masterTransform.b,
        identityLayoutWidth: Number.parseFloat(getComputedStyle(identity).width),
        identityLayoutHeight: Number.parseFloat(getComputedStyle(identity).height),
      },
      features,
    };
  });
}

function assertPetOrbComposition(reference, candidate, label, tolerance = 0.0006) {
  assert.ok(reference.orbDiameter > 0 && candidate.orbDiameter > 0, `${label}: orb has no size`);
  assert.equal(candidate.master.layoutWidth, 72, `${label}: visual master width was recomputed`);
  assert.equal(candidate.master.layoutHeight, 72, `${label}: visual master height was recomputed`);
  assert.equal(candidate.master.identityLayoutWidth, 52, `${label}: identity master width was recomputed`);
  assert.equal(candidate.master.identityLayoutHeight, 52, `${label}: identity master height was recomputed`);
  assert.ok(Math.abs(candidate.master.screenWidth - candidate.orbDiameter) <= 0.02,
    `${label}: visual master width ${candidate.master.screenWidth} does not fill orb ${candidate.orbDiameter}`);
  assert.ok(Math.abs(candidate.master.screenHeight - candidate.orbDiameter) <= 0.02,
    `${label}: visual master height ${candidate.master.screenHeight} does not fill orb ${candidate.orbDiameter}`);
  assert.ok(Math.abs(candidate.master.centerX) <= 0.02 && Math.abs(candidate.master.centerY) <= 0.02,
    `${label}: visual master is not centered: ${candidate.master.centerX},${candidate.master.centerY}`);
  const expectedScale = candidate.orbDiameter / 72;
  assert.ok(Math.abs(candidate.master.scaleX - expectedScale) <= 0.00001,
    `${label}: visual master horizontal scale ${candidate.master.scaleX} != ${expectedScale}`);
  assert.ok(Math.abs(candidate.master.scaleY - expectedScale) <= 0.00001,
    `${label}: visual master vertical scale ${candidate.master.scaleY} != ${expectedScale}`);
  assert.ok(Math.abs(candidate.master.skewX) <= 0.000001 && Math.abs(candidate.master.skewY) <= 0.000001,
    `${label}: visual master was skewed`);
  for (const [feature, expected] of Object.entries(reference.features)) {
    const actual = candidate.features[feature];
    assert.ok(actual, `${label}: missing whole-orb feature ${feature}`);
    for (const key of ['centerX', 'centerY', 'width', 'height']) {
      assert.ok(Number.isFinite(actual[key]), `${label}: ${feature}.${key} is not finite`);
      assert.ok(
        Math.abs(expected[key] - actual[key]) <= tolerance,
        `${label}: whole-orb ${feature}.${key} drifted from ${expected[key]} to ${actual[key]}`,
      );
    }
  }
}

async function verifyPetOrbCompositionRange(page, reference) {
  const matrix = [];
  for (let diameter = 56; diameter <= 128; diameter += 1) {
    await resizePetOrbTo(page, diameter);
    const composition = await inspectPetOrbComposition(page);
    assertPetOrbComposition(reference, composition, `${diameter}px compact pet orb`);
    matrix.push({
      diameter,
      identityRatio: composition.features.identity.width,
    });
  }
  await resizePetOrbTo(page, reference.orbDiameter);
  return matrix;
}

async function assertLegacyPetOrbSizingMutationRejected(page, reference) {
  const identity = page.locator('.xn-pet__avatar');
  await identity.evaluate((element) => {
    element.style.setProperty('--xn-avatar-size', 'max(42px, calc(var(--xn-orb-diameter, 72px) - 20px))');
  });
  let rejected = false;
  try {
    await resizePetOrbTo(page, 128);
    assertPetOrbComposition(reference, await inspectPetOrbComposition(page), 'legacy fixed-inset mutation');
  } catch (error) {
    rejected = /whole-orb|identity master/.test(String(error?.message || error));
  } finally {
    await identity.evaluate((element) => element.style.removeProperty('--xn-avatar-size'));
    await resizePetOrbTo(page, reference.orbDiameter);
  }
  assert.equal(rejected, true, 'whole-orb verifier accepted the legacy fixed-inset sizing mutation');
}

async function assertMissingPetOrbMasterScaleMutationRejected(page, reference) {
  const master = page.locator('.xn-pet__orb-visual');
  await master.evaluate((element) => { element.style.transform = 'translate(-50%, -50%)'; });
  let rejected = false;
  try {
    await resizePetOrbTo(page, 128);
    assertPetOrbComposition(reference, await inspectPetOrbComposition(page), 'missing master-scale mutation');
  } catch (error) {
    rejected = /visual master/.test(String(error?.message || error));
  } finally {
    await master.evaluate((element) => element.style.removeProperty('transform'));
    await resizePetOrbTo(page, reference.orbDiameter);
  }
  assert.equal(rejected, true, 'whole-orb verifier accepted a missing visual-master scale');
}

async function inspectIdlePetPixelStability(page, sampleCount = 16, intervalMs = 120) {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    const animationState = await page.evaluate(() => {
      const master = document.querySelector('.xn-pet__orb-visual');
      if (!(master instanceof HTMLElement)) throw new Error('pet visual master is missing');
      const animations = master.getAnimations({ subtree: true });
      return {
        animationCount: animations.length,
        animationNames: animations.map((animation) => animation.animationName || animation.id || 'anonymous'),
      };
    });
    const hashes = [];
    for (let index = 0; index < sampleCount; index += 1) {
      const png = await page.locator('.xn-pet__orb-visual').screenshot({ animations: 'allow', omitBackground: true });
      hashes.push(crypto.createHash('sha256').update(png).digest('hex'));
      if (index < sampleCount - 1) await page.waitForTimeout(intervalMs);
    }
    return {
      ...animationState,
      sampleCount,
      sampledDurationMs: (sampleCount - 1) * intervalMs,
      uniquePixelHashes: [...new Set(hashes)],
    };
  } finally {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
}

function assertIdlePetPixelStability(result) {
  assert.ok(result.sampleCount >= 16, `idle pet sampled only ${result.sampleCount} frames`);
  assert.ok(result.sampledDurationMs >= 1_800, `idle pet sampled only ${result.sampledDurationMs}ms`);
  assert.equal(result.animationCount, 0, `idle pet still has animations: ${result.animationNames.join(',')}`);
  assert.equal(result.uniquePixelHashes.length, 1, `idle pet changed across ${result.uniquePixelHashes.length} pixel hashes`);
}

async function assertIdleMotionMutationRejected(page) {
  await page.locator('.xn-pet__avatar').evaluate((identity) => {
    window.__xiaonianIdleMotionMutation = identity.animate(
      [{ transform: 'translateY(0)' }, { transform: 'translateY(3px)' }],
      { duration: 240, direction: 'alternate', iterations: Infinity },
    );
  });
  let rejected = false;
  try {
    assertIdlePetPixelStability(await inspectIdlePetPixelStability(page, 16, 120));
  } catch (error) {
    rejected = /idle pet/.test(String(error?.message || error));
  } finally {
    await page.evaluate(() => {
      window.__xiaonianIdleMotionMutation?.cancel();
      delete window.__xiaonianIdleMotionMutation;
    });
  }
  assert.equal(rejected, true, 'idle pixel verifier accepted an injected infinite identity animation');
}

async function normalizedElementPixels(page, selector, size = 96) {
  const png = await page.locator(selector).screenshot({ animations: 'disabled', omitBackground: true });
  const pixels = await page.evaluate(async ({ base64, outputSize }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.clearRect(0, 0, outputSize, outputSize);
    context.drawImage(image, 0, 0, outputSize, outputSize);
    return Array.from(context.getImageData(0, 0, outputSize, outputSize).data);
  }, { base64: png.toString('base64'), outputSize: size });
  return { pixels, size };
}

async function normalizedIdentityPixels(page, selector = '.xn-pet__avatar', size = 96) {
  return normalizedElementPixels(page, selector, size);
}

function pixelRootMeanSquare(reference, candidate) {
  assert.equal(candidate.length, reference.length, 'normalized avatar pixel buffers differ in size');
  let sum = 0;
  for (let index = 0; index < reference.length; index += 1) {
    const difference = reference[index] - candidate[index];
    sum += difference * difference;
  }
  return Math.sqrt(sum / reference.length);
}

async function inspectTransparentWindowEdge(page, alphaThreshold = 8) {
  const png = await page.screenshot({ animations: 'disabled', omitBackground: true });
  return page.evaluate(async ({ base64, threshold }) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixelRatio = width / innerWidth;
    const frame = Math.max(2, Math.ceil(pixelRatio * 1.5));
    const resizeAffordance = Math.ceil(pixelRatio * 18);
    let maximumAlpha = 0;
    let aboveThreshold = 0;
    let sampleCount = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const inFrame = x < frame || x >= width - frame || y < frame || y >= height - frame;
        const inResizeAffordance = x >= width - resizeAffordance && y >= height - resizeAffordance;
        if (!inFrame || inResizeAffordance) continue;
        const alpha = data[(y * width + x) * 4 + 3];
        maximumAlpha = Math.max(maximumAlpha, alpha);
        if (alpha > threshold) aboveThreshold += 1;
        sampleCount += 1;
      }
    }
    return {
      width,
      height,
      pixelRatio,
      frame,
      resizeAffordance,
      alphaThreshold: threshold,
      maximumAlpha,
      aboveThreshold,
      sampleCount,
    };
  }, { base64: png.toString('base64'), threshold: alphaThreshold });
}

function assertTransparentWindowEdge(result, label) {
  assert.ok(result.sampleCount > 0, `${label}: transparent edge had no pixel samples`);
  assert.equal(
    result.aboveThreshold,
    0,
    `${label}: ${result.aboveThreshold}/${result.sampleCount} outer pixels exceeded alpha ${result.alphaThreshold} (max ${result.maximumAlpha})`,
  );
}

async function assertLegacyNativeShadowMutationRejected(page, selector, shadow, label) {
  const target = page.locator(selector);
  await target.evaluate((element, value) => { element.style.boxShadow = value; }, shadow);
  let rejected = false;
  try {
    assertTransparentWindowEdge(await inspectTransparentWindowEdge(page), `${label} mutation`);
  } catch (error) {
    rejected = /outer pixels exceeded alpha/.test(String(error?.message || error));
  } finally {
    await target.evaluate((element) => { element.style.removeProperty('box-shadow'); });
  }
  assert.equal(rejected, true, `transparent-edge verifier accepted ${label}`);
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
      '.app-command-center .flow-dashboard__battery-pair strong',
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

    await mainPage.getByRole('button', { name: '工作区', exact: true }).click();
    const waveformWorkspace = mainPage.locator('[data-testid="waveform-workspace"]');
    await waveformWorkspace.waitFor();
    const workspaceText = await waveformWorkspace.innerText();
    assert.match(workspaceText, /波形工作台/);
    assert.match(workspaceText, /波形库/);
    assert.match(workspaceText, /导入文件/);
    assert.match(workspaceText, /录制动作/);
    assert.match(workspaceText, /设备/);
    assert.match(workspaceText, /设备联动/);
    assert.match(workspaceText, /编排检查/);
    assert.equal(await waveformWorkspace.locator('.wave-studio').count(), 1);
    assert.equal(await waveformWorkspace.locator('.ycy-replay').count(), 0);
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.app-header__nav button',
      '.waveform-workspace__sources strong',
      '.waveform-workspace__sources small',
      '.waveform-workspace__flow strong',
      '.waveform-workspace__flow em',
      '.waveform-workspace__activity strong',
      '.waveform-workspace__context dt',
      '.waveform-workspace__context dd',
      '.wave-head strong',
      '.wave-stage__head strong',
      '.wave-metrics strong',
      '.wave-list button > strong',
    ]), []);
    await captureMain(mainPage, `main-waveform-library-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);

    await waveformWorkspace.getByRole('button', { name: /录制动作/ }).click();
    await waveformWorkspace.locator('.ycy-audio').waitFor();
    assert.equal(await waveformWorkspace.locator('.wave-studio').count(), 0);
    assert.equal(await waveformWorkspace.locator('.ycy-replay:not(.dglab-replay)').count(), 1);
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.ycy-replay__head strong',
      '.ycy-audio__title strong',
      '.ycy-audio__meter span',
      '.ycy-audio__controls label > span',
      '.ycy-replay__metrics strong',
      '.ycy-replay__run label > span',
      '.ycy-replay__run button',
    ]), []);
    await captureMain(mainPage, `main-waveform-ycy-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);

    await waveformWorkspace.getByRole('button', { name: /导入文件/ }).click();
    await waveformWorkspace.locator('.dglab-replay').waitFor();
    assert.equal(await waveformWorkspace.locator('.dglab-replay').count(), 1);
    assert.equal(await waveformWorkspace.locator('.dglab-replay__engineering').getAttribute('open'), null);
    assert.match(await waveformWorkspace.locator('.dglab-replay__preview').innerText(), /还没有选择文件[\s\S]*等待素材/);
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.dglab-replay__head strong',
      '.dglab-replay__metrics strong',
      '.dglab-replay__run label > span',
      '.dglab-replay__run button',
    ]), []);
    await captureMain(mainPage, `main-waveform-dglab-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    process.stderr.write('[native-desktop] unified waveform workspace captured across all source adapters\n');

    assert.equal(await mainPage.getByRole('button', { name: '控制中心', exact: true }).count(), 0);
    await mainPage.getByRole('button', { name: '设置', exact: true }).click();
    const settingsView = mainPage.locator('[data-testid="settings-view"]');
    await settingsView.waitFor();
    const deviceSettings = mainPage.locator('[data-testid="device-control-settings"]');
    await deviceSettings.waitFor();
    const deviceSettingsText = await deviceSettings.innerText();
    assert.doesNotMatch(deviceSettingsText, /控制中心|感应输入|设备输出|最近控制记录/);
    assert.match(deviceSettingsText, /安全与输出边界/);
    assert.match(deviceSettingsText, /短时通道测试/);
    assert.match(deviceSettingsText, /设备控制总开关/);
    assert.equal(await mainPage.locator('[data-testid="device-diagnostics"]').count(), 0);
    assert.equal(await mainPage.locator('[data-testid="control-center-view"]').count(), 0);
    assert.equal(await mainPage.locator('[data-testid="realtime-control-workspace"]').count(), 0);

    const masterSwitch = deviceSettings.locator('.control-center__master-switch input[role="switch"]');
    const originalMasterState = await masterSwitch.isChecked();
    await masterSwitch.setChecked(!originalMasterState);
    await settingsView.getByRole('button', { name: /AI 与模型/ }).click();
    const settingsPanel = mainPage.locator('.settings-view .xn-settings-panel');
    await settingsPanel.waitFor();
    const aiSettingsText = await settingsPanel.innerText();
    assert.match(aiSettingsText, /AI 与主动回合/);
    assert.match(aiSettingsText, /模型配置/);
    assert.doesNotMatch(aiSettingsText, /设备控制总开关|安全确认|设备通道权限/);

    await settingsView.getByRole('button', { name: /设备与控制/ }).click();
    await deviceSettings.waitFor();
    assert.equal(await masterSwitch.isChecked(), !originalMasterState, 'unsaved device settings draft was discarded');
    await masterSwitch.setChecked(originalMasterState);

    await settingsView.getByRole('button', { name: /高级诊断/ }).click();
    const diagnostics = mainPage.locator('[data-testid="device-diagnostics"]');
    await diagnostics.waitFor();
    const diagnosticsText = await diagnostics.innerText();
    assert.match(diagnosticsText, /感应输入/);
    assert.match(diagnosticsText, /设备输出/);
    assert.match(diagnosticsText, /采样与同步/);
    assert.match(diagnosticsText, /活跃低延迟/);
    assert.match(diagnosticsText, /日常均衡/);
    assert.match(diagnosticsText, /闲置省电/);
    assert.match(diagnosticsText, /工程翻译/);
    assert.doesNotMatch(diagnosticsText, /250ms|500ms|1000ms|2000ms/);
    assert.match(diagnosticsText, /最近控制记录/);
    assert.match(diagnosticsText, /控制目标只在“设备与控制”中修改/);
    assert.doesNotMatch(diagnosticsText, /设备控制总开关|安全确认|短时通道测试/);
    assert.equal(await diagnostics.locator('.control-center__picker').count(), 0);
    assert.equal(await diagnostics.locator('select').count(), 0);
    const deviceHistory = diagnostics.locator('.control-center__history');
    assert.equal(await deviceHistory.getAttribute('open'), null);
    await deviceHistory.locator('summary').click();
    assert.notEqual(await deviceHistory.getAttribute('open'), null);

    const themeParity = await settingsView.evaluate((node) => ({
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
      '.settings-view__sections strong',
      '.settings-view__sections small',
      '.control-center__device-copy strong',
      '.control-center__picker span',
      '.control-center__status span',
      '.control-center__meters label',
      '.control-center__section-head h2',
      '.control-center__facts strong',
      '.control-center__facts small',
      '.control-center__sampling-policy strong',
      '.control-center__sampling-policy small',
      '.control-center__sampling-policy em',
      '.control-center__sampling-note',
      '.control-center__history summary strong',
    ]), []);
    assert.equal(await mainPage.locator('.app-header__stop').isVisible(), true);
    const globalJudgmentBox = await globalJudgment.boundingBox();
    const mainContentBox = await mainPage.locator('.native-shell__content').boundingBox();
    assert.ok(globalJudgmentBox && mainContentBox, 'global judgment or main content has no visible box');
    assert.ok(globalJudgmentBox.y + globalJudgmentBox.height <= mainContentBox.y + 1, 'global judgment overlaps the Settings viewport');
    await captureMain(mainPage, `main-settings-diagnostics-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);

    await mainPage.getByRole('button', { name: initialTheme === 'dark' ? '切换浅色主题' : '切换深色主题' }).click();
    const alternateSettingsTheme = initialTheme === 'dark' ? 'light' : 'dark';
    await settingsView.getByRole('button', { name: /设备与控制/ }).click();
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.settings-view__sections strong',
      '.control-center__device-copy strong',
      '.control-center__status span',
      '.control-center__section-head h2',
      '.control-center__master-switch strong',
      '.control-center__consent strong',
      '.control-center__tests button',
    ]), []);
    await captureMain(mainPage, `main-settings-devices-${alternateSettingsTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    await mainPage.getByRole('button', { name: alternateSettingsTheme === 'dark' ? '切换浅色主题' : '切换深色主题' }).click();
    process.stderr.write('[native-desktop] Settings ownership and diagnostics captured in both themes\n');

    await petPage.locator('.xn-pet__orb').waitFor({ state: 'attached' });
    await petPage.emulateMedia({ reducedMotion: 'reduce' });
    let compactLayout = await setPetMode(petPage, 'compact');
    await petPage.locator('.xn-pet__orb').waitFor({ state: 'visible' });
    compactLayout = await resizePetOrbTo(petPage, 72);
    assert.equal(compactLayout.windowBounds.width, compactLayout.orbDiameter + compactLayout.hitPadding * 2);
    assert.equal(compactLayout.windowBounds.height, compactLayout.orbDiameter + compactLayout.hitPadding * 2);
    await petPage.waitForFunction(() => document.querySelectorAll('.xn-panel').length === 0);
    assert.equal(await petPage.locator('.xn-panel').count(), 0);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-${compactLayout.windowBounds.width}x${compactLayout.windowBounds.height}.png`), omitBackground: true });
    const defaultIdentityGeometry = await inspectPetIdentityGeometry(petPage);
    assertPetIdentityComposition(defaultIdentityGeometry, defaultIdentityGeometry, 'default compact pet identity');
    const defaultIdentityRaster = await normalizedIdentityPixels(petPage);
    const defaultOrbRaster = await normalizedElementPixels(petPage, '.xn-pet__orb-visual', 144);
    const defaultOrbComposition = await inspectPetOrbComposition(petPage);
    const orbCompositionMatrix = await verifyPetOrbCompositionRange(petPage, defaultOrbComposition);
    await assertLegacyPetOrbSizingMutationRejected(petPage, defaultOrbComposition);
    await assertMissingPetOrbMasterScaleMutationRejected(petPage, defaultOrbComposition);
    // Repeated native resizes can leave one transient backdrop-filter compositor frame.
    await petPage.waitForTimeout(240);
    const idlePixelStability = await inspectIdlePetPixelStability(petPage);
    assertIdlePetPixelStability(idlePixelStability);
    await assertIdleMotionMutationRejected(petPage);
    const originalAppearance = await petPage.locator('.xn-pet').getAttribute('data-appearance');
    for (const appearance of ['blush', 'mint']) {
      await petPage.locator('.xn-pet').evaluate((pet, value) => { pet.dataset.appearance = value; }, appearance);
      assertPetIdentityComposition(
        defaultIdentityGeometry,
        await inspectPetIdentityGeometry(petPage),
        `${appearance} compact pet identity`,
      );
    }
    await petPage.locator('.xn-pet').evaluate((pet, value) => { pet.dataset.appearance = value || 'classic'; }, originalAppearance);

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

    const minimumOrbLayout = await resizePetOrbTo(petPage, 56);
    const minimumIdentityGeometry = await inspectPetIdentityGeometry(petPage);
    assertPetIdentityComposition(defaultIdentityGeometry, minimumIdentityGeometry, 'minimum compact pet identity');
    const minimumIdentityRaster = await normalizedIdentityPixels(petPage);
    const minimumIdentityRmse = pixelRootMeanSquare(defaultIdentityRaster.pixels, minimumIdentityRaster.pixels);
    assert.ok(minimumIdentityRmse <= 48, `minimum compact pet identity raster changed beyond antialias tolerance: ${minimumIdentityRmse}`);
    const minimumOrbRmse = pixelRootMeanSquare(
      defaultOrbRaster.pixels,
      (await normalizedElementPixels(petPage, '.xn-pet__orb-visual', 144)).pixels,
    );
    assert.ok(minimumOrbRmse <= COMPLETE_ORB_RASTER_RMSE_LIMIT, `minimum complete pet orb changed beyond antialias tolerance: ${minimumOrbRmse}`);
    assertTransparentWindowEdge(await inspectTransparentWindowEdge(petPage), 'minimum compact pet orb');
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-min-${minimumOrbLayout.windowBounds.width}x${minimumOrbLayout.windowBounds.height}.png`), omitBackground: true });
    await resizePetOrbTo(petPage, 72);
    assertPetIdentityComposition(
      defaultIdentityGeometry,
      await inspectPetIdentityGeometry(petPage),
      'restored default compact pet identity',
    );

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
    const largerIdentityGeometry = await inspectPetIdentityGeometry(petPage);
    assertPetIdentityComposition(defaultIdentityGeometry, largerIdentityGeometry, 'larger compact pet identity');
    const largerIdentityRaster = await normalizedIdentityPixels(petPage);
    const largerIdentityRmse = pixelRootMeanSquare(defaultIdentityRaster.pixels, largerIdentityRaster.pixels);
    assert.ok(largerIdentityRmse <= 48, `larger compact pet identity raster changed beyond antialias tolerance: ${largerIdentityRmse}`);
    const largerOrbRmse = pixelRootMeanSquare(
      defaultOrbRaster.pixels,
      (await normalizedElementPixels(petPage, '.xn-pet__orb-visual', 144)).pixels,
    );
    assert.ok(largerOrbRmse <= COMPLETE_ORB_RASTER_RMSE_LIMIT, `larger complete pet orb changed beyond antialias tolerance: ${largerOrbRmse}`);
    assertTransparentWindowEdge(await inspectTransparentWindowEdge(petPage), 'resized compact pet orb');
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-resized-${afterOrbResize.windowBounds.width}x${afterOrbResize.windowBounds.height}.png`), omitBackground: true });

    const maximumOrbLayout = await resizePetOrbTo(petPage, 128);
    const maximumIdentityGeometry = await inspectPetIdentityGeometry(petPage);
    assertPetIdentityComposition(defaultIdentityGeometry, maximumIdentityGeometry, 'maximum compact pet identity');
    const maximumIdentityRaster = await normalizedIdentityPixels(petPage);
    const maximumIdentityRmse = pixelRootMeanSquare(defaultIdentityRaster.pixels, maximumIdentityRaster.pixels);
    assert.ok(maximumIdentityRmse <= 48, `maximum compact pet identity raster changed beyond antialias tolerance: ${maximumIdentityRmse}`);
    const maximumOrbRmse = pixelRootMeanSquare(
      defaultOrbRaster.pixels,
      (await normalizedElementPixels(petPage, '.xn-pet__orb-visual', 144)).pixels,
    );
    assert.ok(maximumOrbRmse <= COMPLETE_ORB_RASTER_RMSE_LIMIT, `maximum complete pet orb changed beyond antialias tolerance: ${maximumOrbRmse}`);
    const originalCompactPetTheme = await petPage.evaluate(() => document.documentElement.dataset.theme || 'light');
    for (const theme of ['light', 'dark']) {
      await petPage.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
      assertTransparentWindowEdge(await inspectTransparentWindowEdge(petPage), `maximum compact pet orb (${theme})`);
      await petPage.screenshot({
        path: path.join(outputRoot, `pet-collapsed-max-${theme}-${maximumOrbLayout.windowBounds.width}x${maximumOrbLayout.windowBounds.height}.png`),
        omitBackground: true,
      });
    }
    await assertLegacyNativeShadowMutationRejected(
      petPage,
      '.xn-pet__orb-visual',
      '0 26px 62px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(226, 255, 250, 0.12)',
      'legacy compact-orb shadow',
    );
    await petPage.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, originalCompactPetTheme);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-max-${maximumOrbLayout.windowBounds.width}x${maximumOrbLayout.windowBounds.height}.png`), omitBackground: true });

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
    assert.equal(await petPage.locator('.xn-pet__orb').isVisible(), false, 'compact orb remained visible in expanded mode');
    assert.equal(await petPage.locator('.xn-pet__orb-resize').isVisible(), false, 'compact orb resize grip remained visible in expanded mode');
    const expandedIdentityGeometry = await inspectPetIdentityGeometry(petPage, '.xn-panel__avatar');
    assertPetIdentityComposition(defaultIdentityGeometry, expandedIdentityGeometry, 'expanded-card header identity');
    const headerBox = await petPage.locator('.xn-panel__head').boundingBox();
    const headerAvatarBox = await petPage.locator('.xn-panel__avatar').boundingBox();
    const headerActionsBox = await petPage.locator('.xn-panel__head-actions').boundingBox();
    assert.ok(headerBox && headerAvatarBox && headerActionsBox, 'expanded-card header is incomplete');
    assert.ok(headerBox.y - panelBox.y <= 34, `expanded header reserved an empty first row: ${headerBox.y - panelBox.y}px`);
    assert.ok(headerAvatarBox.width <= 42, `expanded header avatar is oversized: ${headerAvatarBox.width}px`);
    assert.ok(headerAvatarBox.width <= panelBox.width * 0.16, 'expanded header avatar dominates the card width');
    assert.ok(headerActionsBox.x + headerActionsBox.width <= panelBox.x + panelBox.width - 10, 'expanded header actions overflow the card');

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
    await petPage.getByRole('tab', { name: '对话' }).click();
    const chatFillGap = await petPage.evaluate(() => {
      const content = document.querySelector('.xn-panel__content');
      const compose = document.querySelector('.xn-chat-compose');
      if (!content || !compose) return Number.POSITIVE_INFINITY;
      return Math.abs(content.getBoundingClientRect().bottom - compose.getBoundingClientRect().bottom);
    });
    assert.ok(chatFillGap <= 2, `expanded pet chat left ${chatFillGap}px of unused card space`);
    const originalPetTheme = await petPage.evaluate(() => document.documentElement.dataset.theme || 'light');
    await petPage.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
    assertTransparentWindowEdge(await inspectTransparentWindowEdge(petPage), 'expanded light pet card');
    await petPage.screenshot({ path: path.join(outputRoot, `pet-expanded-light-${afterCardResize.windowBounds.width}x${afterCardResize.windowBounds.height}.png`), omitBackground: true });
    await petPage.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    assertTransparentWindowEdge(await inspectTransparentWindowEdge(petPage), 'expanded dark pet card');
    assert.deepEqual(await inspectTextFit(petPage, [
      '.xn-panel__head strong',
      '.xn-panel__head-actions button',
      '.xn-status-grid em',
      '.xn-status-grid strong',
      '.xn-command-rail button',
    ]), []);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-expanded-dark-${afterCardResize.windowBounds.width}x${afterCardResize.windowBounds.height}.png`), omitBackground: true });
    await assertLegacyNativeShadowMutationRejected(
      petPage,
      '.xn-panel',
      '0 26px 62px rgba(0, 0, 0, 0.38), inset 0 1px 0 rgba(226, 255, 250, 0.12)',
      'legacy expanded-card shadow',
    );
    await petPage.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, originalPetTheme);
    process.stderr.write('[native-desktop] collapsed and expanded pet captured\n');

    await petPage.getByRole('tab', { name: '联动' }).click();
    await petPage.getByRole('button', { name: '导入文件', exact: true }).click();
    await mainPage.bringToFront();
    await mainPage.locator('[data-testid="waveform-workspace"] .waveform-workspace__editor[data-source="dglab"]').waitFor();
    assert.equal(await mainPage.locator('[data-testid="desktop-shell"]').getAttribute('data-view'), 'workspace');
    assert.match(await mainPage.locator('[data-testid="waveform-workspace"] .waveform-workspace__source-panel > summary').innerText(), /导入文件/);
    assert.equal(await mainPage.locator('[data-testid="waveform-workspace"] .dglab-replay').count(), 1);
    process.stderr.write('[native-desktop] pet-to-main exact waveform deep link verified\n');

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
      petIdentityAssetVerified: true,
      petIdlePixelStabilityVerified: true,
      petWholeOrbProportionsVerified: true,
      petSingleMasterScaleVerified: true,
      petIndependentFeatureMotionRejected: true,
      petUnapprovedFaceRetired: true,
      petAppearanceGeometryVerified: true,
      petExpandedThemeMatrixVerified: true,
      petTransparentEdgeVerified: true,
      petLegacyShadowMutationRejected: true,
      petIdentityGeometry: {
        assetNaturalSize: [defaultIdentityGeometry.naturalWidth, defaultIdentityGeometry.naturalHeight],
        minimumIdentitySize: minimumIdentityGeometry.renderedWidth,
        defaultIdentitySize: defaultIdentityGeometry.renderedWidth,
        largerIdentitySize: largerIdentityGeometry.renderedWidth,
        maximumIdentitySize: maximumIdentityGeometry.renderedWidth,
        expandedHeaderIdentitySize: expandedIdentityGeometry.renderedWidth,
        completeOrbRasterRmse: {
          minimum: minimumOrbRmse,
          resized: largerOrbRmse,
          maximum: maximumOrbRmse,
        },
        wholeOrbRange: {
          minimumDiameter: orbCompositionMatrix[0].diameter,
          maximumDiameter: orbCompositionMatrix.at(-1).diameter,
          samples: orbCompositionMatrix.length,
          identityRatio: defaultOrbComposition.features.identity.width,
          legacyFixedInsetMutationRejected: true,
          missingMasterScaleMutationRejected: true,
        },
        idlePixelStability: {
          sampleCount: idlePixelStability.sampleCount,
          sampledDurationMs: idlePixelStability.sampledDurationMs,
          animationCount: idlePixelStability.animationCount,
          uniquePixelHashCount: idlePixelStability.uniquePixelHashes.length,
          injectedIdleMotionRejected: true,
        },
        rasterRmse: {
          minimum: minimumIdentityRmse,
          larger: largerIdentityRmse,
          maximum: maximumIdentityRmse,
        },
      },
      globalJudgmentPromoted: true,
      settingsJudgmentDeduplicated: true,
      controlCenterRetired: true,
      settingsOwnershipVerified: true,
      settingsDraftRetentionVerified: true,
      advancedDiagnosticsVerified: true,
      waveformWorkspaceUnified: true,
      petWaveformDeepLinkVerified: true,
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
