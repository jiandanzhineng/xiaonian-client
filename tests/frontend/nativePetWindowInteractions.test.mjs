import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNativePetWindowController, keyboardDelta } from '../../frontend/src/nativePetWindowInteractions.mjs';

function pointer(overrides = {}) {
  return {
    button: 0,
    pointerId: 4,
    screenX: 100,
    screenY: 120,
    preventDefault() {},
    currentTarget: { setPointerCapture() {} },
    ...overrides,
  };
}

test('native pet pointer controller preserves click threshold and finalizes an early pointer-up in order', async () => {
  const calls = [];
  let resolveBegin;
  const bridge = {
    beginPetWindowInteraction(input) {
      calls.push(['begin', input]);
      return new Promise((resolve) => { resolveBegin = resolve; });
    },
    async updatePetWindowInteraction(input) {
      calls.push(['update', input]);
      return { ok: true };
    },
    async endPetWindowInteraction(input) {
      calls.push(['end', input]);
      return { ok: true };
    },
  };
  const controller = createNativePetWindowController({
    bridge,
    requestFrame(callback) { callback(); return 1; },
    cancelFrame() {},
  });
  controller.begin(pointer(), { kind: 'move' });
  controller.move(pointer({ screenX: 132, screenY: 151 }));
  controller.end(pointer({ screenX: 132, screenY: 151 }));
  assert.equal(controller.consumeCompletedMove(), true);
  assert.equal(controller.consumeCompletedMove(), false);
  resolveBegin({ ok: true, interactionId: 'pet-1' });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(calls, [
    ['begin', { kind: 'move' }],
    ['update', { interactionId: 'pet-1', sequence: 1, dx: 32, dy: 31 }],
    ['end', { interactionId: 'pet-1', cancel: false }],
  ]);
});

test('keyboard movement uses bounded directional deltas and serial begin-update-end gestures', async () => {
  const calls = [];
  let id = 0;
  const bridge = {
    async beginPetWindowInteraction(input) { calls.push(['begin', input]); return { ok: true, interactionId: `pet-${++id}` }; },
    async updatePetWindowInteraction(input) { calls.push(['update', input]); return { ok: true }; },
    async endPetWindowInteraction(input) { calls.push(['end', input]); return { ok: true }; },
  };
  const controller = createNativePetWindowController({ bridge });
  assert.deepEqual(keyboardDelta({ key: 'ArrowLeft', shiftKey: false }), { dx: -12, dy: 0 });
  assert.deepEqual(keyboardDelta({ key: 'ArrowDown', shiftKey: true }), { dx: 0, dy: 48 });
  assert.equal(keyboardDelta({ key: 'Enter' }), null);
  await Promise.all([
    controller.nudge({ kind: 'move' }, { dx: -12, dy: 0 }),
    controller.nudge({ kind: 'resize', edge: 'se' }, { dx: 48, dy: 48 }),
  ]);
  assert.deepEqual(calls.map((row) => row[0]), ['begin', 'update', 'end', 'begin', 'update', 'end']);
});

test('native pet controller applies returned layout snapshots across refresh, mode and nudge', async () => {
  const layouts = [];
  let id = 0;
  const compact = { mode: 'compact', orbDiameter: 72, hitPadding: 8 };
  const expanded = { mode: 'expanded', orbDiameter: 72, hitPadding: 8 };
  const bridge = {
    async getPetWindowLayout() { return { ok: true, layout: compact }; },
    async setPetWindowLayoutMode() { return { ok: true, layout: expanded }; },
    async beginPetWindowInteraction(input) {
      return { ok: true, interactionId: `pet-${++id}`, layout: { ...expanded, input } };
    },
    async updatePetWindowInteraction(input) {
      return { ok: true, layout: { ...expanded, sequence: input.sequence } };
    },
    async endPetWindowInteraction(input) {
      return { ok: true, layout: { ...expanded, cancel: input.cancel } };
    },
  };
  const controller = createNativePetWindowController({ bridge, onLayout(layout) { layouts.push(layout); } });
  await controller.refreshLayout();
  await controller.setMode('expanded');
  await controller.nudge({ kind: 'resize-orb', edge: 'se' }, { dx: 12, dy: 12 });
  assert.deepEqual(layouts.map((layout) => layout.mode), ['compact', 'expanded', 'expanded', 'expanded', 'expanded']);
  assert.deepEqual(layouts.at(-1), { ...expanded, cancel: false });
});
