<script setup>
import { computed, reactive, ref, watch } from 'vue';
import { ArrowLeft, Bot, Check, Download, RotateCw, ShieldAlert, X } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

defineProps({ standalone: { type: Boolean, default: false } });
const emit = defineEmits(['close']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const consentDialog = ref(null);
const form = reactive({
  enabled: false,
  consent: false,
  strengthEnabled: false,
  shockEnabled: false,
  ycyEnabled: false,
  dglabEnabled: false,
  aiAutonomy: 'passive',
  proactiveEnabled: false,
  sensorLoopEnabled: false,
  strengthMax: 50,
  voltageMax: 20,
  maxDurationMs: 5000,
  cooldownMs: 3000,
});

watch(() => state.settings, (settings) => {
  if (!settings) return;
  Object.assign(form, {
    enabled: settings.enabled === true,
    consent: settings.safetyConsentAccepted === true,
    strengthEnabled: settings.strengthEnabled === true,
    shockEnabled: settings.shockEnabled === true,
    ycyEnabled: settings.ycyEnabled === true,
    dglabEnabled: settings.dglabEnabled === true,
    aiAutonomy: settings.aiAutonomy === 'active' ? 'active' : 'passive',
    proactiveEnabled: settings.proactiveEnabled === true,
    sensorLoopEnabled: settings.sensorLoopEnabled === true,
    strengthMax: Number(settings.strengthMax ?? 50),
    voltageMax: Number(settings.voltageMax ?? 20),
    maxDurationMs: Number(settings.maxDurationMs ?? 5000),
    cooldownMs: Number(settings.cooldownMs ?? 3000),
  });
}, { immediate: true });

const requiredVersion = computed(() => state.settings?.safetyConsentRequiredVersion || state.status?.safetyConsentRequiredVersion || '');
const consentStatus = computed(() => {
  if (state.settings?.safetyConsentAccepted === true) return `已确认 ${requiredVersion.value || '当前版本'}`;
  if (form.consent) return '待保存确认';
  return '未确认';
});
const modelStatus = computed(() => (state.settings?.deepseekConfigured ? '语言模型可用' : '等待模型配置'));
const voiceStatus = computed(() => (state.voiceConfig?.cloudConfigured ? '语音/视觉云端可用' : '语音/视觉云端未配置'));

function openConsentDialog() {
  consentDialog.value?.showModal();
}

function handleConsentDialogClose() {
  form.consent = consentDialog.value?.returnValue === 'confirm'
    ? true
    : state.settings?.safetyConsentAccepted === true;
}

async function revokeConsent() {
  const previous = form.consent;
  form.consent = false;
  const next = await runtime.saveSettings({ safetyConsentVersion: '' });
  if (!next) form.consent = previous;
}

async function save() {
  if (form.enabled && !form.consent) {
    runtime.notify('开启设备控制前需要完成安全确认', 'danger');
    return;
  }
  await runtime.saveSettings({
    enabled: form.enabled,
    safetyConsentVersion: form.consent ? requiredVersion.value : '',
    strengthEnabled: form.strengthEnabled,
    shockEnabled: form.shockEnabled,
    ycyEnabled: form.ycyEnabled,
    dglabEnabled: form.dglabEnabled,
    aiAutonomy: form.aiAutonomy,
    proactiveEnabled: form.proactiveEnabled,
    sensorLoopEnabled: form.sensorLoopEnabled,
    strengthMax: Number(form.strengthMax),
    voltageMax: Number(form.voltageMax),
    maxDurationMs: Number(form.maxDurationMs),
    cooldownMs: Number(form.cooldownMs),
  });
}
</script>

<template>
  <section class="xn-settings-panel" aria-label="小念设置">
    <header v-if="!standalone" class="xn-subview-head">
      <button type="button" aria-label="返回联动" title="返回联动" @click="emit('close')"><ArrowLeft :size="15" /></button>
      <div><span>XIAONIAN SETUP</span><strong>安全与主动回合</strong></div>
      <em>{{ state.settings?.deepseekConfigured ? 'AI 已配置' : 'AI 待配置' }}</em>
    </header>

    <form class="xn-settings-form" @submit.prevent="save">
      <div class="xn-config-card">
        <div class="xn-config-card__head"><strong>安全控制</strong><span>{{ form.consent ? '已确认' : '待确认' }}</span></div>
        <label class="xn-switch-row xn-switch-row--parent"><span><b>设备控制总开关</b><small>{{ form.enabled ? '允许已授权设备进入安全调度' : '所有输出入口保持关闭' }}</small></span><input v-model="form.enabled" role="switch" type="checkbox" /></label>
        <div class="xn-consent-review" :data-ready="form.consent ? 'true' : 'false'">
          <span><b>安全确认</b><small>{{ consentStatus }}</small></span>
          <div>
            <button type="button" @click="openConsentDialog">{{ form.consent ? '重新查看条款' : '查看并确认' }}</button>
            <button v-if="state.settings?.safetyConsentAccepted" type="button" class="danger" :disabled="state.settingsBusy" @click="revokeConsent"><X :size="13" />撤销</button>
          </div>
        </div>
        <fieldset class="xn-channel-fieldset" :disabled="!form.enabled">
          <legend>设备通道权限</legend>
          <label class="xn-switch-row"><span><b>震动通道</b><small>允许手动与 AI 输出</small></span><input v-model="form.strengthEnabled" role="switch" type="checkbox" /></label>
          <label class="xn-switch-row"><span><b>电击通道</b><small>允许手动与 AI 输出</small></span><input v-model="form.shockEnabled" role="switch" type="checkbox" /></label>
          <label class="xn-switch-row"><span><b>YCY/Yokonex</b><small>允许录制、音频跟随与虚拟设备输出</small></span><input v-model="form.ycyEnabled" role="switch" type="checkbox" /></label>
          <label class="xn-switch-row"><span><b>DG-Lab/郊狼</b><small>允许 pulse 与强度映射输出</small></span><input v-model="form.dglabEnabled" role="switch" type="checkbox" /></label>
        </fieldset>
      </div>

      <div class="xn-config-card">
        <div class="xn-config-card__head"><strong>AI 与主动回合</strong><span>{{ state.autopilot?.paused ? '已暂停' : '本地设置' }}</span></div>
        <label class="xn-config-field"><span>AI 设备权限</span><select v-model="form.aiAutonomy"><option value="passive">仅停止</option><option value="active">允许短时输出</option></select></label>
        <label class="xn-switch-row"><span><b>主动回合</b><small>按设定间隔发起</small></span><input v-model="form.proactiveEnabled" role="switch" type="checkbox" /></label>
        <label class="xn-switch-row"><span><b>传感器闭环</b><small>读数变化时发起回合</small></span><input v-model="form.sensorLoopEnabled" role="switch" type="checkbox" /></label>
      </div>

      <div class="xn-config-card">
        <div class="xn-config-card__head"><strong>模型配置</strong><span>{{ state.settings?.deepseekConfigured ? '已配置' : '待配置' }}</span></div>
        <div class="xn-model-status">
          <Bot :size="18" />
          <span><b>{{ modelStatus }}</b><small>密钥只从启动环境读取，不在前端保存或回显。</small></span>
        </div>
        <div class="xn-model-facts">
          <span><em>语言模型</em><strong>{{ state.settings?.deepseekConfigured ? 'DeepSeek 环境就绪' : '设置 DEEPSEEK_API_KEY 后重启/刷新' }}</strong></span>
          <span><em>语音/视觉</em><strong>{{ voiceStatus }}</strong></span>
        </div>
        <button type="button" class="xn-config-save" :disabled="state.refreshBusy" @click="runtime.refresh()">
          <RotateCw :size="14" />{{ state.refreshBusy ? '刷新中' : '重新检测模型' }}
        </button>
      </div>

      <div class="xn-config-card xn-limit-grid">
        <div class="xn-config-card__head"><strong>输出上限</strong><span></span></div>
        <label class="xn-config-field"><span>震动上限</span><input v-model.number="form.strengthMax" type="number" min="0" max="255" /></label>
        <label class="xn-config-field"><span>电击上限</span><span class="xn-input-unit"><input v-model.number="form.voltageMax" type="number" min="0" max="100" /><b>V</b></span></label>
        <label class="xn-config-field"><span>最长输出</span><span class="xn-input-unit"><input v-model.number="form.maxDurationMs" type="number" min="100" max="30000" step="100" /><b>ms</b></span></label>
        <label class="xn-config-field"><span>冷却时间</span><span class="xn-input-unit"><input v-model.number="form.cooldownMs" type="number" min="0" max="60000" step="100" /><b>ms</b></span></label>
      </div>

      <div class="xn-config-card">
        <div class="xn-config-card__head"><strong>酒馆插件</strong><span>{{ state.desktopVersion }}</span></div>
        <button type="button" class="xn-config-save" :disabled="!state.pluginInstallAvailable || state.pluginBusy" @click="runtime.installSillyTavernPlugin">
          <Download :size="14" />{{ state.pluginBusy ? '安装中' : '安装酒馆插件' }}
        </button>
      </div>

      <button type="submit" class="xn-settings-save" :disabled="state.settingsBusy || !state.settings">
        <Check :size="15" />{{ state.settingsBusy ? '保存中' : '保存设置' }}
      </button>
    </form>

    <dialog ref="consentDialog" class="xn-dialog" aria-labelledby="safetyDialogTitle" @close="handleConsentDialogClose">
      <form method="dialog">
        <div class="xn-dialog__icon"><ShieldAlert :size="22" /></div>
        <h2 id="safetyDialogTitle">确认设备安全</h2>
        <p>版本 {{ requiredVersion || '当前版本' }}。确认前请检查设备佩戴状态、当前输出上限、急停触达和主客户端连接。确认不会绕过每次输出的 watchdog、时长、通道和自动停止校验。</p>
        <div class="xn-dialog__actions"><button value="cancel">取消</button><button class="primary" value="confirm">确认</button></div>
      </form>
    </dialog>
  </section>
</template>
