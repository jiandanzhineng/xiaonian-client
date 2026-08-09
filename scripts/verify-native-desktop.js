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

async function inspectPetAvatarGeometry(page, selector = '.xn-pet__face') {
  return page.evaluate((avatarSelector) => {
    const avatar = document.querySelector(avatarSelector);
    if (!(avatar instanceof SVGSVGElement)) throw new Error(`pet avatar is missing: ${avatarSelector}`);
    const rendered = avatar.getBoundingClientRect();
    const viewBox = avatar.viewBox.baseVal;
    const features = {};
    for (const feature of avatar.querySelectorAll('[data-feature]')) {
      const box = feature.getBBox();
      features[feature.dataset.feature] = {
        centerX: (box.x + box.width / 2) / viewBox.width,
        centerY: (box.y + box.height / 2) / viewBox.height,
        width: box.width / viewBox.width,
        height: box.height / viewBox.height,
      };
    }
    return {
      renderedWidth: rendered.width,
      renderedHeight: rendered.height,
      viewBox: { x: viewBox.x, y: viewBox.y, width: viewBox.width, height: viewBox.height },
      eyeGap: features['right-eye'].centerX - features['left-eye'].centerX,
      features,
    };
  }, selector);
}

function assertPetAvatarComposition(reference, candidate, label, tolerance = 0.000001) {
  assert.ok(reference.renderedWidth > 0 && candidate.renderedWidth > 0, `${label}: avatar has no width`);
  assert.ok(Math.abs(candidate.renderedWidth - candidate.renderedHeight) <= 0.5, `${label}: avatar is not square`);
  assert.deepEqual(candidate.viewBox, { x: 0, y: 0, width: 64, height: 64 }, `${label}: vector view box changed`);
  assert.ok(Math.abs(reference.eyeGap - candidate.eyeGap) <= tolerance, `${label}: normalized eye gap drifted`);
  for (const [feature, expected] of Object.entries(reference.features)) {
    const actual = candidate.features[feature];
    assert.ok(actual, `${label}: missing ${feature}`);
    for (const key of ['centerX', 'centerY', 'width', 'height']) {
      assert.ok(Number.isFinite(actual[key]), `${label}: ${feature}.${key} is not finite`);
      assert.ok(
        Math.abs(expected[key] - actual[key]) <= tolerance,
        `${label}: ${feature}.${key} drifted from ${expected[key]} to ${actual[key]}`,
      );
    }
  }
}

async function inspectPetOrbComposition(page) {
  return page.evaluate(() => {
    const orb = document.querySelector('.xn-pet__orb');
    const master = document.querySelector('.xn-pet__orb-visual');
    const avatar = document.querySelector('.xn-pet__face');
    if (!(orb instanceof HTMLElement) || !(master instanceof HTMLElement) || !(avatar instanceof SVGSVGElement)) {
      throw new Error('compact pet orb, visual master or avatar is missing');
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
    const features = {
      avatar: normalize(avatar.getBoundingClientRect()),
      face: normalize(avatar.querySelector('.xn-avatar__face').getBoundingClientRect()),
    };
    for (const feature of avatar.querySelectorAll('[data-feature]')) {
      features[feature.dataset.feature] = normalize(feature.getBoundingClientRect());
    }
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
        avatarLayoutWidth: Number.parseFloat(getComputedStyle(avatar).width),
        avatarLayoutHeight: Number.parseFloat(getComputedStyle(avatar).height),
      },
      features,
    };
  });
}

function assertPetOrbComposition(reference, candidate, label, tolerance = 0.0006) {
  assert.ok(reference.orbDiameter > 0 && candidate.orbDiameter > 0, `${label}: orb has no size`);
  assert.equal(candidate.master.layoutWidth, 72, `${label}: visual master width was recomputed`);
  assert.equal(candidate.master.layoutHeight, 72, `${label}: visual master height was recomputed`);
  assert.equal(candidate.master.avatarLayoutWidth, 52, `${label}: avatar master width was recomputed`);
  assert.equal(candidate.master.avatarLayoutHeight, 52, `${label}: avatar master height was recomputed`);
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
      avatarRatio: composition.features.avatar.width,
      eyeGapRatio: composition.features['right-eye'].centerX - composition.features['left-eye'].centerX,
      faceWidthRatio: composition.features.face.width,
    });
  }
  await resizePetOrbTo(page, reference.orbDiameter);
  return matrix;
}

async function assertLegacyPetOrbSizingMutationRejected(page, reference) {
  const avatar = page.locator('.xn-pet__face');
  await avatar.evaluate((element) => {
    element.style.setProperty('--xn-avatar-size', 'max(42px, calc(var(--xn-orb-diameter, 72px) - 20px))');
  });
  let rejected = false;
  try {
    await resizePetOrbTo(page, 128);
    assertPetOrbComposition(reference, await inspectPetOrbComposition(page), 'legacy fixed-inset mutation');
  } catch (error) {
    rejected = /whole-orb|avatar master/.test(String(error?.message || error));
  } finally {
    await avatar.evaluate((element) => element.style.removeProperty('--xn-avatar-size'));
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

async function inspectLivePetAvatarMotion(page, selector = '.xn-pet__face', sampleCount = 80, intervalMs = 80) {
  const pet = page.locator('.xn-pet');
  const originalMotion = await pet.getAttribute('data-motion');
  await pet.evaluate((element) => { element.dataset.motion = 'system'; });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  try {
    return await page.evaluate(async ({ avatarSelector, samplesRequired, sampleIntervalMs }) => {
      const avatar = document.querySelector(avatarSelector);
      if (!(avatar instanceof SVGSVGElement)) throw new Error(`pet avatar is missing: ${avatarSelector}`);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const animations = avatar.getAnimations({ subtree: true });
      const animationNames = animations.map((animation) => animation.animationName).filter(Boolean);
      if (!animationNames.includes('xnFloat')) {
        throw new Error(`pet motion animations are incomplete: ${animationNames.join(',')}`);
      }
      const animationDurationsMs = {};
      for (const animation of animations) {
        const duration = Number(animation.effect?.getTiming()?.duration);
        if (!animation.animationName || !Number.isFinite(duration) || duration <= 0) continue;
        animationDurationsMs[animation.animationName] = Math.max(
          animationDurationsMs[animation.animationName] || 0,
          duration,
        );
      }
      const maximumAnimationDurationMs = Math.max(...Object.values(animationDurationsMs));
      if (!Number.isFinite(maximumAnimationDurationMs)) throw new Error('pet animation durations are invalid');
      const actualSampleCount = Math.max(
        samplesRequired,
        Math.ceil(maximumAnimationDurationMs / sampleIntervalMs) + 2,
      );

      const samples = [];
      const snapshot = () => {
        const avatarBox = avatar.getBoundingClientRect();
        const features = {};
        for (const feature of avatar.querySelectorAll('[data-feature]')) {
          const box = feature.getBoundingClientRect();
          features[feature.dataset.feature] = {
            centerX: (box.x + box.width / 2 - avatarBox.x) / avatarBox.width,
            centerY: (box.y + box.height / 2 - avatarBox.y) / avatarBox.height,
          };
        }
        return {
          features,
          eyeGapX: features['right-eye'].centerX - features['left-eye'].centerX,
          eyeOffsetY: features['right-eye'].centerY - features['left-eye'].centerY,
        };
      };

      for (let index = 0; index < actualSampleCount; index += 1) {
        samples.push(snapshot());
        if (index < actualSampleCount - 1) {
          await new Promise((resolve) => setTimeout(resolve, sampleIntervalMs));
        }
      }

      const range = (values) => ({
        min: Math.min(...values),
        max: Math.max(...values),
        delta: Math.max(...values) - Math.min(...values),
      });
      const featureCenterDrift = {};
      for (const featureName of Object.keys(samples[0].features)) {
        featureCenterDrift[featureName] = {
          x: range(samples.map((sample) => sample.features[featureName].centerX)),
          y: range(samples.map((sample) => sample.features[featureName].centerY)),
        };
      }
      return {
        animationNames: [...new Set(animationNames)].sort(),
        animationDurationsMs,
        maximumAnimationDurationMs,
        motionProfile: 'system',
        sampledDurationMs: (samples.length - 1) * sampleIntervalMs,
        sampleCount: samples.length,
        featureCenterDrift,
        eyeGapX: range(samples.map((sample) => sample.eyeGapX)),
        eyeOffsetY: range(samples.map((sample) => sample.eyeOffsetY)),
      };
    }, { avatarSelector: selector, samplesRequired: sampleCount, sampleIntervalMs: intervalMs });
  } finally {
    await pet.evaluate((element, motion) => { element.dataset.motion = motion || 'system'; }, originalMotion);
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
}

function assertLivePetAvatarMotionStable(result, tolerance = 0.0001) {
  assert.ok(result.sampleCount >= 80, `pet motion sampled only ${result.sampleCount} frames`);
  assert.ok(result.sampledDurationMs >= 6_300, `pet motion sampled only ${result.sampledDurationMs}ms`);
  assert.equal(result.motionProfile, 'system');
  assert.ok(result.sampledDurationMs >= result.maximumAnimationDurationMs,
    `pet motion did not cover its longest ${result.maximumAnimationDurationMs}ms period`);
  assert.ok(result.animationNames.includes('xnFloat'), 'pet float animation was not sampled');
  assert.equal(result.animationNames.includes('xnBlink'), false, 'independent eye deformation returned');
  assert.ok(result.eyeGapX.delta <= tolerance, `live eye gap drifted by ${result.eyeGapX.delta}`);
  assert.ok(Math.max(Math.abs(result.eyeOffsetY.min), Math.abs(result.eyeOffsetY.max)) <= tolerance,
    `live eyes left their shared horizontal line: ${JSON.stringify(result.eyeOffsetY)}`);
  for (const [feature, drift] of Object.entries(result.featureCenterDrift)) {
    assert.ok(drift.x.delta <= tolerance, `${feature} live centerX drifted by ${drift.x.delta}`);
    assert.ok(drift.y.delta <= tolerance, `${feature} live centerY drifted by ${drift.y.delta}`);
  }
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

async function normalizedAvatarPixels(page, selector = '.xn-pet__face', size = 96) {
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

function rasterCentroid(raster, bounds, predicate) {
  const { pixels, size } = raster;
  let count = 0;
  let xTotal = 0;
  let yTotal = 0;
  for (let y = Math.floor(bounds.top * size); y < Math.ceil(bounds.bottom * size); y += 1) {
    for (let x = Math.floor(bounds.left * size); x < Math.ceil(bounds.right * size); x += 1) {
      const offset = (y * size + x) * 4;
      const rgba = pixels.slice(offset, offset + 4);
      if (!predicate(rgba)) continue;
      count += 1;
      xTotal += x + 0.5;
      yTotal += y + 0.5;
    }
  }
  assert.ok(count > 0, `avatar raster feature is empty in ${JSON.stringify(bounds)}`);
  return { x: xTotal / count / size, y: yTotal / count / size, count };
}

function inspectAvatarRaster(raster) {
  const isEye = ([red, green, blue, alpha]) => alpha > 128 && red < 100 && green < 120 && blue < 140;
  const isCheek = ([red, green, blue, alpha]) => alpha > 96 && red > 180 && red - green > 35 && red - blue > 20;
  const leftEye = rasterCentroid(raster, { left: 0.24, right: 0.48, top: 0.5, bottom: 0.66 }, isEye);
  const rightEye = rasterCentroid(raster, { left: 0.52, right: 0.76, top: 0.5, bottom: 0.66 }, isEye);
  const leftCheek = rasterCentroid(raster, { left: 0.12, right: 0.38, top: 0.61, bottom: 0.73 }, isCheek);
  const rightCheek = rasterCentroid(raster, { left: 0.62, right: 0.88, top: 0.61, bottom: 0.73 }, isCheek);
  return {
    leftEye,
    rightEye,
    leftCheek,
    rightCheek,
    eyeGap: rightEye.x - leftEye.x,
    cheekGap: rightCheek.x - leftCheek.x,
  };
}

function assertPetAvatarRaster(reference, candidate, label) {
  assert.ok(Math.abs(reference.eyeGap - candidate.eyeGap) <= 0.018,
    `${label}: raster eyeGap drifted from ${reference.eyeGap} to ${candidate.eyeGap}`);
  assert.ok(Math.abs(reference.cheekGap - candidate.cheekGap) <= 0.022,
    `${label}: raster cheekGap drifted from ${reference.cheekGap} to ${candidate.cheekGap}`);
  for (const key of ['leftEye', 'rightEye', 'leftCheek', 'rightCheek']) {
    assert.ok(Math.abs(reference[key].y - candidate[key].y) <= 0.018, `${label}: raster ${key} vertical center drifted`);
  }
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
    assert.match(workspaceText, /波形工作区/);
    assert.match(workspaceText, /图库与生成/);
    assert.match(workspaceText, /YCY 音频与录制/);
    assert.match(workspaceText, /DG-Lab Pulse/);
    assert.match(workspaceText, /设备/);
    assert.match(workspaceText, /控制/);
    assert.match(workspaceText, /安全/);
    assert.match(workspaceText, /模型/);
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

    await waveformWorkspace.getByRole('button', { name: /YCY 音频与录制/ }).click();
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

    await waveformWorkspace.getByRole('button', { name: /DG-Lab Pulse/ }).click();
    await waveformWorkspace.locator('.dglab-replay').waitFor();
    assert.equal(await waveformWorkspace.locator('.dglab-replay').count(), 1);
    assert.deepEqual(await inspectTextFit(mainPage, [
      '.dglab-replay__head strong',
      '.dglab-replay__metrics strong',
      '.dglab-replay__run label > span',
      '.dglab-replay__run button',
    ]), []);
    await captureMain(mainPage, `main-waveform-dglab-${initialTheme}-${mainViewport.width}x${mainViewport.height}.png`);
    process.stderr.write('[native-desktop] unified waveform workspace captured across all source adapters\n');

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
    const handoffVisible = await controlCenter.locator('.control-center__handoff').count() === 1;
    assert.match(deviceText, handoffVisible ? /设备连接由主客户端管理/ : /主客户端在线/);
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
    const defaultAvatarGeometry = await inspectPetAvatarGeometry(petPage);
    const defaultAvatarRaster = await normalizedAvatarPixels(petPage);
    const defaultAvatarRasterMetrics = inspectAvatarRaster(defaultAvatarRaster);
    const defaultOrbRaster = await normalizedElementPixels(petPage, '.xn-pet__orb-visual', 144);
    const defaultOrbComposition = await inspectPetOrbComposition(petPage);
    const orbCompositionMatrix = await verifyPetOrbCompositionRange(petPage, defaultOrbComposition);
    await assertLegacyPetOrbSizingMutationRejected(petPage, defaultOrbComposition);
    await assertMissingPetOrbMasterScaleMutationRejected(petPage, defaultOrbComposition);
    const liveAvatarMotion = await inspectLivePetAvatarMotion(petPage);
    assertLivePetAvatarMotionStable(liveAvatarMotion);
    const originalAppearance = await petPage.locator('.xn-pet').getAttribute('data-appearance');
    for (const appearance of ['blush', 'mint']) {
      await petPage.locator('.xn-pet').evaluate((pet, value) => { pet.dataset.appearance = value; }, appearance);
      assertPetAvatarComposition(defaultAvatarGeometry, await inspectPetAvatarGeometry(petPage), `${appearance} compact pet avatar`);
      assertPetAvatarRaster(
        defaultAvatarRasterMetrics,
        inspectAvatarRaster(await normalizedAvatarPixels(petPage)),
        `${appearance} compact pet avatar`,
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
    const minimumAvatarGeometry = await inspectPetAvatarGeometry(petPage);
    assertPetAvatarComposition(defaultAvatarGeometry, minimumAvatarGeometry, 'minimum compact pet avatar');
    const minimumAvatarRaster = await normalizedAvatarPixels(petPage);
    const minimumAvatarRasterMetrics = inspectAvatarRaster(minimumAvatarRaster);
    assertPetAvatarRaster(defaultAvatarRasterMetrics, minimumAvatarRasterMetrics, 'minimum compact pet avatar');
    const minimumAvatarRmse = pixelRootMeanSquare(defaultAvatarRaster.pixels, minimumAvatarRaster.pixels);
    assert.ok(minimumAvatarRmse <= 48, `minimum compact pet avatar raster changed beyond antialias tolerance: ${minimumAvatarRmse}`);
    const minimumOrbRmse = pixelRootMeanSquare(
      defaultOrbRaster.pixels,
      (await normalizedElementPixels(petPage, '.xn-pet__orb-visual', 144)).pixels,
    );
    assert.ok(minimumOrbRmse <= 18, `minimum complete pet orb changed beyond antialias tolerance: ${minimumOrbRmse}`);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-min-${minimumOrbLayout.windowBounds.width}x${minimumOrbLayout.windowBounds.height}.png`), omitBackground: true });
    await resizePetOrbTo(petPage, 72);
    assertPetAvatarComposition(defaultAvatarGeometry, await inspectPetAvatarGeometry(petPage), 'restored default compact pet avatar');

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
    const largerAvatarGeometry = await inspectPetAvatarGeometry(petPage);
    assertPetAvatarComposition(defaultAvatarGeometry, largerAvatarGeometry, 'larger compact pet avatar');
    const largerAvatarRaster = await normalizedAvatarPixels(petPage);
    const largerAvatarRasterMetrics = inspectAvatarRaster(largerAvatarRaster);
    assertPetAvatarRaster(defaultAvatarRasterMetrics, largerAvatarRasterMetrics, 'larger compact pet avatar');
    const largerAvatarRmse = pixelRootMeanSquare(defaultAvatarRaster.pixels, largerAvatarRaster.pixels);
    assert.ok(largerAvatarRmse <= 48, `larger compact pet avatar raster changed beyond antialias tolerance: ${largerAvatarRmse}`);
    const largerOrbRmse = pixelRootMeanSquare(
      defaultOrbRaster.pixels,
      (await normalizedElementPixels(petPage, '.xn-pet__orb-visual', 144)).pixels,
    );
    assert.ok(largerOrbRmse <= 18, `larger complete pet orb changed beyond antialias tolerance: ${largerOrbRmse}`);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-collapsed-resized-${afterOrbResize.windowBounds.width}x${afterOrbResize.windowBounds.height}.png`), omitBackground: true });

    const maximumOrbLayout = await resizePetOrbTo(petPage, 128);
    const maximumAvatarGeometry = await inspectPetAvatarGeometry(petPage);
    assertPetAvatarComposition(defaultAvatarGeometry, maximumAvatarGeometry, 'maximum compact pet avatar');
    const maximumAvatarRaster = await normalizedAvatarPixels(petPage);
    const maximumAvatarRasterMetrics = inspectAvatarRaster(maximumAvatarRaster);
    assertPetAvatarRaster(defaultAvatarRasterMetrics, maximumAvatarRasterMetrics, 'maximum compact pet avatar');
    const maximumAvatarRmse = pixelRootMeanSquare(defaultAvatarRaster.pixels, maximumAvatarRaster.pixels);
    assert.ok(maximumAvatarRmse <= 48, `maximum compact pet avatar raster changed beyond antialias tolerance: ${maximumAvatarRmse}`);
    const maximumOrbRmse = pixelRootMeanSquare(
      defaultOrbRaster.pixels,
      (await normalizedElementPixels(petPage, '.xn-pet__orb-visual', 144)).pixels,
    );
    assert.ok(maximumOrbRmse <= 18, `maximum complete pet orb changed beyond antialias tolerance: ${maximumOrbRmse}`);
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
    const expandedAvatarGeometry = await inspectPetAvatarGeometry(petPage, '.xn-panel__avatar');
    assertPetAvatarComposition(defaultAvatarGeometry, expandedAvatarGeometry, 'expanded-card header avatar');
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
    await petPage.screenshot({ path: path.join(outputRoot, `pet-expanded-light-${afterCardResize.windowBounds.width}x${afterCardResize.windowBounds.height}.png`), omitBackground: true });
    await petPage.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    assert.deepEqual(await inspectTextFit(petPage, [
      '.xn-panel__head strong',
      '.xn-panel__head-actions button',
      '.xn-status-grid em',
      '.xn-status-grid strong',
      '.xn-command-rail button',
    ]), []);
    await petPage.screenshot({ path: path.join(outputRoot, `pet-expanded-dark-${afterCardResize.windowBounds.width}x${afterCardResize.windowBounds.height}.png`), omitBackground: true });
    await petPage.evaluate((theme) => { document.documentElement.dataset.theme = theme; }, originalPetTheme);
    process.stderr.write('[native-desktop] collapsed and expanded pet captured\n');

    await petPage.getByRole('tab', { name: '联动' }).click();
    await petPage.getByRole('button', { name: 'DG-Lab Pulse', exact: true }).click();
    await mainPage.bringToFront();
    await mainPage.locator('[data-testid="waveform-workspace"] .dglab-replay').waitFor();
    assert.equal(await mainPage.locator('[data-testid="desktop-shell"]').getAttribute('data-view'), 'workspace');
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
      petAvatarRasterVerified: true,
      petAvatarLiveMotionVerified: true,
      petWholeOrbProportionsVerified: true,
      petSingleMasterScaleVerified: true,
      petIndependentFeatureMotionRejected: true,
      petAppearanceGeometryVerified: true,
      petExpandedThemeMatrixVerified: true,
      petAvatarGeometry: {
        minimumAvatarSize: minimumAvatarGeometry.renderedWidth,
        defaultAvatarSize: defaultAvatarGeometry.renderedWidth,
        largerAvatarSize: largerAvatarGeometry.renderedWidth,
        maximumAvatarSize: maximumAvatarGeometry.renderedWidth,
        expandedHeaderAvatarSize: expandedAvatarGeometry.renderedWidth,
        normalizedEyeGap: defaultAvatarGeometry.eyeGap,
        normalizedRasterEyeGap: defaultAvatarRasterMetrics.eyeGap,
        completeOrbRasterRmse: {
          minimum: minimumOrbRmse,
          resized: largerOrbRmse,
          maximum: maximumOrbRmse,
        },
        wholeOrbRange: {
          minimumDiameter: orbCompositionMatrix[0].diameter,
          maximumDiameter: orbCompositionMatrix.at(-1).diameter,
          samples: orbCompositionMatrix.length,
          avatarRatio: defaultOrbComposition.features.avatar.width,
          eyeGapRatio: defaultOrbComposition.features['right-eye'].centerX
            - defaultOrbComposition.features['left-eye'].centerX,
          faceWidthRatio: defaultOrbComposition.features.face.width,
          legacyFixedInsetMutationRejected: true,
          missingMasterScaleMutationRejected: true,
        },
        liveMotion: liveAvatarMotion,
        rasterRmse: {
          minimum: minimumAvatarRmse,
          larger: largerAvatarRmse,
          maximum: maximumAvatarRmse,
        },
      },
      globalJudgmentPromoted: true,
      settingsJudgmentDeduplicated: true,
      controlCenterConsolidated: true,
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
