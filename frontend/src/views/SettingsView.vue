<script setup>
import { computed } from 'vue';
import { Bot, RadioTower, Settings2 } from '@lucide/vue';
import DeviceControlCenter from '../components/DeviceControlCenter.vue';
import SettingsPanel from '../components/SettingsPanel.vue';

const props = defineProps({
  section: {
    type: String,
    default: 'devices',
    validator: (value) => ['devices', 'ai', 'diagnostics'].includes(value),
  },
});
const emit = defineEmits(['update:section']);
const sections = Object.freeze([
  { key: 'devices', label: '设备与控制', detail: '授权、安全与输出边界', icon: Settings2, component: DeviceControlCenter, componentProps: { mode: 'settings' } },
  { key: 'ai', label: 'AI 与模型', detail: '行为、模型与集成', icon: Bot, component: SettingsPanel, componentProps: { standalone: true } },
  { key: 'diagnostics', label: '高级诊断', detail: '遥测、采样与本地记录', icon: RadioTower, component: DeviceControlCenter, componentProps: { mode: 'diagnostics' } },
]);
const current = computed(() => sections.find((item) => item.key === props.section) || sections[0]);
</script>

<template>
  <section class="native-page settings-view" data-testid="settings-view">
    <header class="native-page__header">
      <div><span>应用设置</span><h1>设置</h1><p>{{ current.detail }}</p></div>
    </header>

    <nav class="settings-view__sections" aria-label="设置分类">
      <button v-for="item in sections" :key="item.key" type="button" :data-active="props.section === item.key" :aria-current="props.section === item.key ? 'page' : undefined" @click="emit('update:section', item.key)">
        <component :is="item.icon" :size="17" />
        <span><strong>{{ item.label }}</strong><small>{{ item.detail }}</small></span>
      </button>
    </nav>

    <div class="settings-view__content">
      <KeepAlive>
        <component :is="current.component" :key="current.key" v-bind="current.componentProps" />
      </KeepAlive>
    </div>
  </section>
</template>
