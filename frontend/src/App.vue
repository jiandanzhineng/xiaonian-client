<script setup>
import { onBeforeUnmount, onMounted, provide } from 'vue';
import DesktopShell from './components/DesktopShell.vue';
import { RUNTIME_KEY, createXiaoNianRuntime } from './runtime.mjs';

const runtime = createXiaoNianRuntime();
provide(RUNTIME_KEY, runtime);

onMounted(() => runtime.initialize());
onBeforeUnmount(() => runtime.dispose());
</script>

<template>
  <main class="xiaonian-stage" aria-label="小念桌面伴侣">
    <DesktopShell />
  </main>
</template>
