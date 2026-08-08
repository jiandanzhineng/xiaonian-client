<script setup>
import SettingsPanel from '../components/SettingsPanel.vue';
</script>

<template>
  <section class="native-page settings-view" data-testid="settings-view">
    <header class="native-page__header">
      <div><span>PREFERENCES</span><h1>设置</h1><p>安全、自动化与本地集成</p></div>
    </header>

    <SettingsPanel standalone />
  </section>
</template>
