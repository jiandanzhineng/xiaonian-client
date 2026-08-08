<script setup>
import { MessageCircleMore, RefreshCw } from '@lucide/vue';
import DeviceControlCenter from '../components/DeviceControlCenter.vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['navigate']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
</script>

<template>
  <section class="native-page control-center-view" data-testid="control-center-view">
    <header class="native-page__header">
      <div><span>设备与控制</span><h1>控制中心</h1><p>目标设备、实时状态、安全权限和短时操作都在这里。</p></div>
      <div class="control-center-view__toolbar">
        <button type="button" class="native-button" @click="emit('navigate', 'xiaonian')"><MessageCircleMore :size="16" />返回对话</button>
        <button type="button" class="native-button" :disabled="state.refreshBusy" @click="runtime.refresh()"><RefreshCw :size="16" :class="{ spinning: state.refreshBusy }" />{{ state.refreshBusy ? '同步中' : '同步状态' }}</button>
      </div>
    </header>

    <DeviceControlCenter />
  </section>
</template>
