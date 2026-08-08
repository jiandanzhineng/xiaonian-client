<script setup>
import { GripHorizontal } from '@lucide/vue';
import XiaoNianPet from './XiaoNianPet.vue';
import { createNativePetWindowController, keyboardDelta } from '../nativePetWindowInteractions.mjs';

const bridge = globalThis.window?.xiaonianDesktop;
const controller = createNativePetWindowController({ bridge });
const resizeHandles = Object.freeze([
  { edge: 'n', label: '调整小念卡片上边界' },
  { edge: 'ne', label: '调整小念卡片右上边界' },
  { edge: 'e', label: '调整小念卡片右边界' },
  { edge: 'se', label: '调整小念卡片右下边界' },
  { edge: 's', label: '调整小念卡片下边界' },
  { edge: 'sw', label: '调整小念卡片左下边界' },
  { edge: 'w', label: '调整小念卡片左边界' },
  { edge: 'nw', label: '调整小念卡片左上边界' },
]);

function begin(event, input) {
  controller.begin(event, input);
}

function handleKeydown(event, input) {
  const delta = keyboardDelta(event);
  if (!delta) return;
  event.preventDefault();
  void controller.nudge(input, delta);
}
</script>

<template>
  <section class="pet-surface" data-testid="pet-surface">
    <button
      type="button"
      class="pet-surface__drag"
      title="拖动小念窗口"
      aria-label="拖动小念窗口；方向键微调位置"
      @pointerdown="begin($event, { kind: 'move' })"
      @pointermove="controller.move"
      @pointerup="controller.end"
      @pointercancel="(event) => controller.end(event, true)"
      @keydown="handleKeydown($event, { kind: 'move' })"
    ><GripHorizontal :size="18" /></button>
    <button
      v-for="handle in resizeHandles"
      :key="handle.edge"
      type="button"
      class="pet-surface__resize"
      :data-edge="handle.edge"
      :title="`${handle.label}；方向键微调`"
      :tabindex="handle.edge === 'se' ? 0 : -1"
      :aria-hidden="handle.edge === 'se' ? undefined : 'true'"
      :aria-label="handle.edge === 'se' ? `${handle.label}；方向键微调` : undefined"
      @pointerdown="begin($event, { kind: 'resize-card', edge: handle.edge })"
      @pointermove="controller.move"
      @pointerup="controller.end"
      @pointercancel="(event) => controller.end(event, true)"
      @keydown="handleKeydown($event, { kind: 'resize-card', edge: handle.edge })"
    ></button>
    <XiaoNianPet />
  </section>
</template>
