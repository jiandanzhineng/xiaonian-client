<script setup>
import { ref } from 'vue';
import { ChevronDown } from '@lucide/vue';
import FlowPanel from '../components/FlowPanel.vue';
import SettingsPanel from '../components/SettingsPanel.vue';
import StatusCockpit from '../components/StatusCockpit.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const activePanel = ref('');

function togglePanel(panel) {
  activePanel.value = activePanel.value === panel ? '' : panel;
}

function unavailable(message) {
  runtime.notify(message, 'neutral');
}
</script>

<template>
  <section class="native-page settings-view" data-testid="settings-view">
    <header class="native-page__header">
      <div><span>PREFERENCES</span><h1>设置</h1><p>安全、自动化与本地集成</p></div>
    </header>

    <SettingsPanel standalone />

    <details class="native-diagnostics">
      <summary><span><strong>高级诊断</strong><small>状态、输入、输出与本地记录</small></span><ChevronDown :size="17" /></summary>
      <div class="native-diagnostics__body">
        <StatusCockpit :active-panel="activePanel" @toggle="togglePanel" />
        <FlowPanel v-if="activePanel" :panel="activePanel" @close="activePanel = ''" @provision="unavailable('请在设备主客户端完成设备接入')" @chat="unavailable('设备对话请从全局桌宠打开')" />
      </div>
    </details>
  </section>
</template>
