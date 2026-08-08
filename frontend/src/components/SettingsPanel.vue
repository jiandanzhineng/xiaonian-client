<script setup>
import { reactive, watch } from 'vue';
import { ArrowLeft, Bot, Check, Download, RotateCw } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

defineProps({ standalone: { type: Boolean, default: false } });
const emit = defineEmits(['close']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const form = reactive({
  aiAutonomy: 'passive',
  proactiveEnabled: false,
  sensorLoopEnabled: false,
});

watch(() => state.settings, (settings) => {
  if (!settings) return;
  Object.assign(form, {
    aiAutonomy: settings.aiAutonomy === 'active' ? 'active' : 'passive',
    proactiveEnabled: settings.proactiveEnabled === true,
    sensorLoopEnabled: settings.sensorLoopEnabled === true,
  });
}, { immediate: true });

async function save() {
  await runtime.saveSettings({
    aiAutonomy: form.aiAutonomy,
    proactiveEnabled: form.proactiveEnabled,
    sensorLoopEnabled: form.sensorLoopEnabled,
  });
}
</script>

<template>
  <section class="xn-settings-panel" aria-label="小念设置">
    <header v-if="!standalone" class="xn-subview-head">
      <button type="button" aria-label="返回联动" title="返回联动" @click="emit('close')"><ArrowLeft :size="15" /></button>
      <div><span>XIAONIAN SETUP</span><strong>AI、模型与集成</strong></div>
      <em>{{ state.settings?.deepseekConfigured ? 'AI 已配置' : 'AI 待配置' }}</em>
    </header>

    <form class="xn-settings-form" @submit.prevent="save">
      <div class="xn-config-card">
        <div class="xn-config-card__head"><strong>AI 与主动回合</strong><span>{{ state.autopilot?.paused ? '已暂停' : '本地设置' }}</span></div>
        <label class="xn-config-field"><span>AI 设备权限</span><select v-model="form.aiAutonomy"><option value="passive">仅允许停止</option><option value="active">允许安全范围内短时输出</option></select></label>
        <label class="xn-switch-row"><span><b>主动回合</b><small>按设定节奏主动发起对话</small></span><input v-model="form.proactiveEnabled" role="switch" type="checkbox" /></label>
        <label class="xn-switch-row"><span><b>传感器闭环</b><small>读数变化时发起回合</small></span><input v-model="form.sensorLoopEnabled" role="switch" type="checkbox" /></label>
      </div>

      <div class="xn-config-card">
        <div class="xn-config-card__head"><strong>模型配置</strong><span>{{ state.settings?.deepseekConfigured ? '已配置' : '待配置' }}</span></div>
        <div class="xn-model-status">
          <Bot :size="18" />
          <span><b>{{ state.settings?.deepseekConfigured ? '语言模型可用' : '等待模型配置' }}</b><small>模型凭据只由小念后台安全读取，不在客户端回显或导出。</small></span>
        </div>
        <div class="xn-model-facts">
          <span><em>语言模型</em><strong>{{ state.settings?.deepseekConfigured ? 'DeepSeek 已就绪' : '添加模型凭据后重启或刷新' }}</strong></span>
          <span><em>语音/视觉</em><strong>{{ state.voiceConfig?.cloudConfigured ? '云端能力可用' : '云端能力待配置' }}</strong></span>
        </div>
        <button type="button" class="xn-config-save" :disabled="state.refreshBusy" @click="runtime.refresh()"><RotateCw :size="14" />{{ state.refreshBusy ? '刷新中' : '重新检测模型' }}</button>
      </div>

      <div class="xn-config-card">
        <div class="xn-config-card__head"><strong>酒馆兼容</strong><span>{{ state.desktopVersion }}</span></div>
        <p class="xn-config-card__copy">SillyTavern 是可选兼容入口，安装后仍与桌面客户端共用小念安全调度。</p>
        <button type="button" class="xn-config-save" :disabled="!state.pluginInstallAvailable || state.pluginBusy" @click="runtime.installSillyTavernPlugin"><Download :size="14" />{{ state.pluginBusy ? '安装中' : '安装酒馆插件' }}</button>
      </div>

      <button type="submit" class="xn-settings-save" :disabled="state.settingsBusy || !state.settings"><Check :size="15" />{{ state.settingsBusy ? '保存中' : '保存 AI 设置' }}</button>
    </form>
  </section>
</template>
