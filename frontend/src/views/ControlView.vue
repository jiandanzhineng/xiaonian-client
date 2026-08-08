<script setup>
import RealtimeControlHud from '../components/RealtimeControlHud.vue';
</script>

<template>
  <section class="native-page control-view" data-testid="control-view">
    <header class="native-page__header">
      <div><span>LIVE</span><h1>实时控制</h1><p>输入、输出与安全状态</p></div>
    </header>
    <RealtimeControlHud />
  </section>
</template>
