'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, test } = require('node:test');
const {
  applyPetWindowInteraction,
  boundsFromPetWindowLayout,
  clampPetWindowLayout,
  createPetWindowBoundsStore,
  defaultPetWindowLayout,
  normalizeBounds,
  petWindowLayoutView,
  validateInteractionInput,
  visibleCardBounds,
} = require('../../electron/petWindowBounds');

describe('pet window bounds', () => {
  test('projects compact orb and expanded card into separate native geometries', () => {
    const area = { x: -1280, y: -40, width: 1280, height: 800 };
    const layout = defaultPetWindowLayout(area);
    assert.deepEqual(layout, {
      mode: 'compact',
      orbAnchor: { x: -96, y: 664 },
      orbDiameter: 72,
      cardSize: { width: 380, height: 560 },
    });
    assert.deepEqual(boundsFromPetWindowLayout(layout, area), { x: -104, y: 656, width: 88, height: 88 });

    const topLeft = applyPetWindowInteraction(layout, { kind: 'move' }, { dx: -9999, dy: -9999 }, area);
    assert.deepEqual(topLeft.orbAnchor, { x: -1280, y: -40 });
    assert.deepEqual(boundsFromPetWindowLayout(topLeft, area), { x: -1288, y: -48, width: 88, height: 88 });

    const expanded = { ...layout, mode: 'expanded' };
    assert.deepEqual(visibleCardBounds(expanded, area), { x: -404, y: 176, width: 380, height: 560 });
    assert.deepEqual(boundsFromPetWindowLayout(expanded, area), { x: -412, y: 168, width: 396, height: 576 });
    assert.deepEqual(petWindowLayoutView(expanded, area).orbOffset, { x: 316, y: 496 });
  });

  test('resizes the visible card and visible orb without treating transparent padding as content', () => {
    const area = { x: 0, y: 0, width: 1440, height: 900 };
    const base = {
      mode: 'expanded',
      orbAnchor: { x: 1344, y: 804 },
      orbDiameter: 72,
      cardSize: { width: 380, height: 560 },
    };
    const card = applyPetWindowInteraction(base, { kind: 'resize-card', edge: 'se' }, { dx: 100, dy: 80 }, area);
    assert.deepEqual(card.cardSize, { width: 480, height: 640 });
    assert.deepEqual(boundsFromPetWindowLayout(card, area), { x: 928, y: 228, width: 496, height: 656 });

    const compact = { ...base, mode: 'compact' };
    const orb = applyPetWindowInteraction(compact, { kind: 'resize-orb', edge: 'se' }, { dx: 40, dy: 30 }, area);
    assert.equal(orb.orbDiameter, 112);
    assert.deepEqual(orb.orbAnchor, { x: 1328, y: 788 });
    assert.deepEqual(boundsFromPetWindowLayout(orb, area), { x: 1320, y: 780, width: 128, height: 128 });

    for (const edge of ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']) {
      const result = applyPetWindowInteraction(base, { kind: 'resize-card', edge }, { dx: 9999, dy: -9999 }, area);
      assert.ok(result.cardSize.width >= 320 && result.cardSize.width <= 760, edge);
      assert.ok(result.cardSize.height >= 360 && result.cardSize.height <= 900, edge);
      const bounds = boundsFromPetWindowLayout(result, area);
      assert.ok(bounds.width <= 776, edge);
      assert.ok(bounds.height <= 916, edge);
    }
  });

  test('rejects malformed interactions, non-finite bounds and excessive deltas', () => {
    const area = { x: 0, y: 0, width: 1440, height: 900 };
    const base = defaultPetWindowLayout(area);
    assert.equal(normalizeBounds({ x: 0, y: 0, width: '420', height: 620 }), null);
    assert.equal(validateInteractionInput({ kind: 'resize-card', edge: 'middle' }), null);
    assert.equal(validateInteractionInput({ kind: 'move', edge: 'ignored' }).kind, 'move');
    assert.equal(applyPetWindowInteraction(base, { kind: 'move' }, { dx: NaN, dy: 0 }, area), null);
    assert.equal(applyPetWindowInteraction(base, { kind: 'move' }, { dx: 100001, dy: 0 }, area), null);
    assert.equal(clampPetWindowLayout({ mode: 'compact' }, area), null);
  });

  test('atomically stores v2 layout, migrates v1 bounds and rejects corrupt or symlink state', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xiaonian-pet-bounds-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const stateFile = path.join(root, 'state', 'window-state.json');
    const store = createPetWindowBoundsStore({ filePath: stateFile });
    const area = { x: -1280, y: -40, width: 1280, height: 800 };
    const layout = {
      mode: 'expanded',
      orbAnchor: { x: -96, y: 664 },
      orbDiameter: 72,
      cardSize: { width: 380, height: 560 },
    };
    assert.equal(store.read(area), null);
    assert.deepEqual(store.write(layout), layout);
    assert.deepEqual(store.read(area), layout);
    assert.deepEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')), { version: 2, petWindow: layout });

    fs.writeFileSync(stateFile, JSON.stringify({
      version: 1,
      petWindow: { x: -2000, y: -500, width: 900, height: 1000 },
    }), 'utf8');
    assert.deepEqual(store.read(area), {
      mode: 'compact',
      orbAnchor: { x: -1180, y: 420 },
      orbDiameter: 72,
      cardSize: { width: 380, height: 560 },
    });

    fs.writeFileSync(stateFile, '{broken', 'utf8');
    assert.equal(store.read(area), null);
    fs.rmSync(stateFile, { force: true });
    const outside = path.join(root, 'outside.json');
    fs.writeFileSync(outside, '{}', 'utf8');
    fs.symlinkSync(outside, stateFile);
    assert.equal(store.read(area), null);
    assert.throws(() => store.write(layout), /symbolic link/);
  });
});
