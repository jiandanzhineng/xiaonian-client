<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { CheckCircle2, Cpu, PlugZap, ShieldCheck } from '@lucide/vue';
import DeviceSpiritChat from '../components/DeviceSpiritChat.vue';
import FlowPanel from '../components/FlowPanel.vue';
import ProvisionHandoff from '../components/ProvisionHandoff.vue';
import StatusCockpit from '../components/StatusCockpit.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const props = defineProps({ bridgeFocus: { type: Boolean, default: false } });
const emit = defineEmits(['navigate', 'bridge-focused', 'open-welcome']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const activePanel = ref('');
const provisionOpen = ref(false);
const chatSection = ref(null);

const onlineCount = computed(() => runtime.onlineDevices.value.length);
const flowSteps = computed(() => [
  { title: '连接主客户端', done: state.status?.gatewayReachable === true, icon: PlugZap },
  { title: '选择设备', done: Boolean(runtime.selectedDevice.value), icon: Cpu },
  { title: '确认安全', done: state.settings?.safetyConsentAccepted === true, icon: ShieldCheck },
  { title: '开始陪伴', done: runtime.aiReady.value, icon: CheckCircle2 },
]);

watch(() => props.bridgeFocus, (focused) => {
  if (!focused) return;
  activePanel.value = 'bridge';
  emit('bridge-focused');
}, { immediate: true });

function togglePanel(panel) {
  activePanel.value = activePanel.value === panel ? '' : panel;
}

function openProvision() {
  provisionOpen.value = true;
  activePanel.value = '';
}

async function focusChat() {
  activePanel.value = '';
  await nextTick();
  chatSection.value?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}

function openPlay(playId) {
  try { globalThis.sessionStorage?.setItem('xiaonian-selected-play', playId); } catch (_) {}
  emit('navigate', 'plays');
}
</script>

<template>
  <div class="studio-view" data-testid="studio-view">
    <StatusCockpit :active-panel="activePanel" @toggle="togglePanel" />
    <Transition name="flow-panel"><FlowPanel v-if="activePanel" :panel="activePanel" @close="activePanel = ''" @provision="openProvision" @chat="focusChat" /></Transition>

    <section class="console-hero">
      <div class="console-hero__copy">
        <span>SETUP FLOW</span>
        <h2>{{ onlineCount ? '设备已接入' : '将设备接入本机' }}<em>{{ onlineCount ? `在线 ${onlineCount} 台` : '首次接入' }}</em></h2>
        <p>首次配网由独立主客户端完成。设备上线后，小念会通过统一接口读取状态，并让对话、玩法和酒馆共享同一条安全链路。</p>
        <div class="console-hero__actions"><button type="button" class="primary" @click="openProvision">{{ onlineCount ? '查看首次配网' : '开始首次接入' }}</button><button type="button" @click="focusChat">去设备精灵</button></div>
      </div>
      <div class="console-hero__metrics" aria-label="状态概览">
        <span :data-tone="onlineCount ? 'ok' : 'warn'"><em>在线设备</em><strong>{{ onlineCount }} 台</strong><small>{{ onlineCount ? '状态已同步' : '等待主客户端' }}</small></span>
        <span :data-tone="state.status?.gatewayReachable ? 'ok' : 'warn'"><em>桥接状态</em><strong>{{ state.status?.gatewayReachable ? '可用' : '待启用' }}</strong><small>{{ runtime.connection.value.label }}</small></span>
        <span :data-tone="state.settings?.safetyConsentAccepted ? 'ok' : 'warn'"><em>设备验证</em><strong>{{ state.settings?.safetyConsentAccepted ? '通过' : '待确认' }}</strong><small>{{ runtime.watchdog.value.label }}</small></span>
        <span :data-tone="runtime.aiReady.value ? 'ok' : 'warn'"><em>剧情模型</em><strong>{{ runtime.aiReady.value ? '已就绪' : '待配置' }}</strong><small>DeepSeek</small></span>
      </div>
      <ol class="console-hero__steps" aria-label="接入进度"><li v-for="(step, index) in flowSteps" :key="step.title" :data-state="step.done ? 'done' : index === flowSteps.findIndex((item) => !item.done) ? 'current' : 'wait'"><i><component :is="step.icon" :size="13" /></i><span>{{ step.title }}</span></li></ol>
    </section>

    <ProvisionHandoff v-if="provisionOpen" @close="provisionOpen = false" />
    <div ref="chatSection"><DeviceSpiritChat @open-play="openPlay" @open-welcome="emit('open-welcome')" /></div>
    <p class="setup-footer-tag"><span></span>{{ state.desktopVersion }} · Liquid Glass calibration</p>
  </div>
</template>
