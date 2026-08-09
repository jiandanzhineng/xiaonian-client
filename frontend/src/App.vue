<script setup>
import { onBeforeUnmount, onMounted, provide } from 'vue';
import DesktopShell from './components/DesktopShell.vue';
import PetSurface from './components/PetSurface.vue';
import { RUNTIME_KEY, createXiaoNianRuntime } from './runtime.mjs';

const runtime = createXiaoNianRuntime();
provide(RUNTIME_KEY, runtime);
const surface = new URLSearchParams(globalThis.location?.search || '').get('surface') === 'pet' ? 'pet' : 'main';

onMounted(() => {
  void runtime.initialize();
  if (surface === 'main') void globalThis.window?.xiaonianDesktop?.markMainRendererReady?.();
});
onBeforeUnmount(() => runtime.dispose());
</script>

<template>
  <main class="xiaonian-stage" :data-surface="surface" :aria-label="surface === 'pet' ? '小念全局桌宠' : '小念桌面客户端'">
    <PetSurface v-if="surface === 'pet'" />
    <DesktopShell v-else />
  </main>
</template>
