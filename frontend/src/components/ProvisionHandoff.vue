<script setup>
import { onMounted, ref } from 'vue';
import { Bluetooth, CheckCircle2, MonitorCog, RefreshCw, Router, Wifi, X } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['close']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const checking = ref(false);
const status = ref({ available: false, code: 'PROVISION_NOT_AVAILABLE', message: '配网功能将在主客户端中提供' });

const steps = Object.freeze([
  { title: '扫描设备', description: '识别蓝灯待配网设备', icon: Bluetooth },
  { title: '填写 Wi-Fi', description: '写入设备要连接的网络', icon: Wifi },
  { title: '确认环境', description: '检查电脑端 MQTT 与 mDNS', icon: MonitorCog },
  { title: '等待上线', description: '写入后观察设备通过 MQTT 上线', icon: Router },
]);

async function checkStatus() {
  if (checking.value) return;
  checking.value = true;
  try {
    const payload = await runtime.provisionStatus?.();
    status.value = payload || status.value;
  } catch (error) {
    status.value = { available: false, code: error?.code || 'PROVISION_NOT_AVAILABLE', message: error?.message || '配网功能将在主客户端中提供' };
  } finally {
    checking.value = false;
  }
}

onMounted(checkStatus);
</script>

<template>
  <section class="provision-page" data-testid="provision-handoff">
    <header class="embedded-toolbar">
      <div>
        <span>DEVICE ONBOARDING</span>
        <h2>接入第一步</h2>
        <p>BLE 负责首次接入与排查；设备完成 Wi-Fi 配置后，会通过原生 MQTT 通道进入正常运行。</p>
        <div class="embedded-status"><span data-tone="danger">当前链路 未连接</span><span>Wi-Fi 未识别</span><span data-tone="warn">网关 MQTT 待启动</span><span data-tone="warn">设备 MQTT 未上线</span></div>
      </div>
      <div class="embedded-toolbar__actions"><button type="button" :disabled="checking" @click="checkStatus"><RefreshCw :size="15" :class="{ spinning: checking }" />{{ checking ? '刷新中' : '刷新环境' }}</button><button type="button" class="provision-page__close" aria-label="收起首次配网" @click="emit('close')"><X :size="17" /></button></div>
    </header>

    <div class="provision-page__notice" role="status"><MonitorCog :size="19" /><div><strong>配网已移交主客户端</strong><p>{{ status.message }}。小念不会直接扫描 BLE、保存 Wi-Fi 或启动 MQTT。</p></div><code>{{ status.code }}</code></div>

    <section class="wizard-card">
      <header><strong>接入步骤</strong><span>由主客户端继续</span></header>
      <ol class="wizard-steps">
        <li v-for="(step, index) in steps" :key="step.title"><i><component :is="step.icon" :size="18" /></i><span><b>{{ step.title }}</b><small>{{ step.description }}</small></span><em>{{ index + 1 }}</em></li>
      </ol>
      <div class="wizard-placeholder">
        <CheckCircle2 :size="24" />
        <strong>小念已经保留完整四步入口</strong>
        <p>请在独立主客户端完成扫描、Wi-Fi 写入、环境确认和 MQTT 上线。设备上线后，本页顶部状态与小念工作台会自动刷新。</p>
        <button type="button" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="15" />检查已上线设备</button>
      </div>
    </section>
  </section>
</template>
