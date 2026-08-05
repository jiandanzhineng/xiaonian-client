<script setup>
import { nextTick, reactive, ref, watch } from 'vue';
import { ArrowLeft, Check, Download, ShieldAlert } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['close']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const consentDialog = ref(null);
const form = reactive({
  enabled: false,
  consent: false,
  strengthEnabled: false,
  shockEnabled: false,
  aiAutonomy: 'passive',
  proactiveEnabled: false,
  sensorLoopEnabled: false,
  proactiveIntervalSeconds: 120,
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
    aiAutonomy: settings.aiAutonomy === 'active' ? 'active' : 'passive',
    proactiveEnabled: settings.proactiveEnabled === true,
    sensorLoopEnabled: settings.sensorLoopEnabled === true,
    proactiveIntervalSeconds: Number(settings.proactiveIntervalSeconds ?? 120),
    strengthMax: Number(settings.strengthMax ?? 50),
    voltageMax: Number(settings.voltageMax ?? 20),
    maxDurationMs: Number(settings.maxDurationMs ?? 5000),
    cooldownMs: Number(settings.cooldownMs ?? 3000),
  });
}, { immediate: true });

async function handleConsentChange() {
  if (!form.consent || state.settings?.safetyConsentAccepted) return;
  form.consent = false;
  await nextTick();
  consentDialog.value?.showModal();
}

function handleConsentDialogClose() {
  form.consent = consentDialog.value?.returnValue === 'confirm';
}

async function save() {
  if (form.enabled && !form.consent) {
    runtime.notify('开启设备控制前需要完成安全确认', 'danger');
    return;
  }
  const requiredVersion = state.settings?.safetyConsentRequiredVersion || state.status?.safetyConsentRequiredVersion || '';
  await runtime.saveSettings({
    enabled: form.enabled,
    safetyConsentVersion: form.consent ? requiredVersion : '',
    strengthEnabled: form.strengthEnabled,
    shockEnabled: form.shockEnabled,
    aiAutonomy: form.aiAutonomy,
    proactiveEnabled: form.proactiveEnabled,
    sensorLoopEnabled: form.sensorLoopEnabled,
    proactiveIntervalSeconds: Number(form.proactiveIntervalSeconds),
    strengthMax: Number(form.strengthMax),
    voltageMax: Number(form.voltageMax),
    maxDurationMs: Number(form.maxDurationMs),
    cooldownMs: Number(form.cooldownMs),
  });
}
</script>

<template>
  <section class="xn-settings-panel" aria-label="小念设置">
    <header class="xn-subview-head">
      <button type="button" aria-label="返回联动" title="返回联动" @click="emit('close')"><ArrowLeft :size="15" /></button>
      <div><span>XIAONIAN SETUP</span><strong>安全与主动回合</strong></div>
      <em>{{ state.settings?.deepseekConfigured ? 'AI 已配置' : 'AI 待配置' }}</em>
    </header>

    <form class="xn-settings-form" @submit.prevent="save">
      <div class="xn-config-card">
        <div class="xn-config-card__head"><strong>安全控制</strong><span>{{ form.consent ? '已确认' : '待确认' }}</span></div>
        <label class="xn-switch-row"><span><b>设备控制</b><small>总开关</small></span><input v-model="form.enabled" type="checkbox" /></label>
        <label class="xn-switch-row"><span><b>安全确认</b><small>当前安全条款</small></span><input v-model="form.consent" type="checkbox" @change="handleConsentChange" /></label>
        <label class="xn-switch-row"><span><b>震动通道</b><small>允许手动与 AI 输出</small></span><input v-model="form.strengthEnabled" type="checkbox" /></label>
        <label class="xn-switch-row"><span><b>电击通道</b><small>允许手动与 AI 输出</small></span><input v-model="form.shockEnabled" type="checkbox" /></label>
      </div>

      <div class="xn-config-card">
        <div class="xn-config-card__head"><strong>AI 与主动回合</strong><span>{{ state.autopilot?.paused ? '已暂停' : '本地设置' }}</span></div>
        <label class="xn-config-field"><span>AI 设备权限</span><select v-model="form.aiAutonomy"><option value="passive">仅停止</option><option value="active">允许短时输出</option></select></label>
        <label class="xn-switch-row"><span><b>主动回合</b><small>按设定间隔发起</small></span><input v-model="form.proactiveEnabled" type="checkbox" /></label>
        <label class="xn-switch-row"><span><b>传感器闭环</b><small>读数变化时发起回合</small></span><input v-model="form.sensorLoopEnabled" type="checkbox" /></label>
        <label class="xn-config-field"><span>回合间隔</span><span class="xn-input-unit"><input v-model.number="form.proactiveIntervalSeconds" type="number" min="30" max="3600" step="10" /><b>秒</b></span></label>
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
        <p>设备佩戴状态稳定，急停可随时触达，当前输出上限适合所连接的设备。</p>
        <div class="xn-dialog__actions"><button value="cancel">取消</button><button class="primary" value="confirm">确认</button></div>
      </form>
    </dialog>
  </section>
</template>
