<script setup>
import RealtimeControlHud from '../components/RealtimeControlHud.vue';
</script>

<template>
  <section class="control-view" data-testid="control-view">
    <div class="control-view__backdrop"><span>STORY LINK</span><strong>实时桥接监看</strong><p>剧情运行时，控制 HUD 会保持设备、感应、输出和安全状态在同一视野。</p></div>
    <RealtimeControlHud />
  </section>
</template>
