'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { describe, test } = require('node:test');
const {
  applyPetWindowInteraction,
  clampPetWindowBounds,
  createPetWindowBoundsStore,
  defaultPetWindowBounds,
  normalizeBounds,
  validateInteractionInput,
} = require('../../electron/petWindowBounds');

describe('pet window bounds', () => {
  test('clamps defaults, movement and every resize edge without leaving the work area', () => {
    const area = { x: -1280, y: -40, width: 1280, height: 800 };
    const base = { x: -900, y: 40, width: 420, height: 620 };
    assert.deepEqual(defaultPetWindowBounds(area), { x: -444, y: 116, width: 420, height: 620 });
    assert.deepEqual(clampPetWindowBounds({ x: -9999, y: 9999, width: 20, height: 5000 }, area), {
      x: -1280,
      y: -40,
      width: 320,
      height: 800,
    });
    assert.deepEqual(applyPetWindowInteraction(base, { kind: 'move' }, { dx: -9999, dy: 9999 }, area), {
      x: -1280,
      y: 140,
      width: 420,
      height: 620,
    });
    for (const edge of ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']) {
      const result = applyPetWindowInteraction(base, { kind: 'resize', edge }, { dx: 9999, dy: -9999 }, area);
      assert.ok(result.width >= 320 && result.width <= 760, edge);
      assert.ok(result.height >= 360 && result.height <= 800, edge);
      assert.ok(result.x >= area.x && result.x + result.width <= area.x + area.width, edge);
      assert.ok(result.y >= area.y && result.y + result.height <= area.y + area.height, edge);
    }
  });

  test('rejects malformed interactions, non-finite bounds and excessive deltas', () => {
    const area = { x: 0, y: 0, width: 1440, height: 900 };
    const base = { x: 900, y: 200, width: 420, height: 620 };
    assert.equal(normalizeBounds({ x: 0, y: 0, width: '420', height: 620 }), null);
    assert.equal(validateInteractionInput({ kind: 'resize', edge: 'middle' }), null);
    assert.equal(validateInteractionInput({ kind: 'move', edge: 'ignored' }).kind, 'move');
    assert.equal(applyPetWindowInteraction(base, { kind: 'move' }, { dx: NaN, dy: 0 }, area), null);
    assert.equal(applyPetWindowInteraction(base, { kind: 'move' }, { dx: 100001, dy: 0 }, area), null);
  });

  test('atomically stores only a bounded JSON record and rejects corrupt or symlink state', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xiaonian-pet-bounds-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const stateFile = path.join(root, 'state', 'window-state.json');
    const store = createPetWindowBoundsStore({ filePath: stateFile });
    const bounds = { x: -320, y: 40, width: 420, height: 620 };
    assert.equal(store.read(), null);
    assert.deepEqual(store.write(bounds), bounds);
    assert.deepEqual(store.read(), bounds);
    assert.deepEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')), { version: 1, petWindow: bounds });

    fs.writeFileSync(stateFile, '{broken', 'utf8');
    assert.equal(store.read(), null);
    fs.rmSync(stateFile, { force: true });
    const outside = path.join(root, 'outside.json');
    fs.writeFileSync(outside, '{}', 'utf8');
    fs.symlinkSync(outside, stateFile);
    assert.equal(store.read(), null);
    assert.throws(() => store.write(bounds), /symbolic link/);
  });
});
