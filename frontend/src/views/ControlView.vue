<script setup>
import RealtimeControlHud from '../components/RealtimeControlHud.vue';

const emit = defineEmits(['navigate']);
</script>

<template>
  <section class="native-page control-view" data-testid="control-view">
    <header class="native-page__header">
      <div><span>LIVE</span><h1>实时控制</h1><p>输入、输出与安全状态</p></div>
    </header>
    <RealtimeControlHud @navigate="emit('navigate', $event)" />
  </section>
</template>
