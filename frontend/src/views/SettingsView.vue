<script setup>
import SettingsPanel from '../components/SettingsPanel.vue';
</script>

<template>
  <section class="native-page settings-view" data-testid="settings-view">
    <header class="native-page__header">
      <div><span>应用偏好</span><h1>设置</h1><p>AI 行为、模型状态与可选集成</p></div>
    </header>

    <SettingsPanel standalone />
  </section>
</template>
