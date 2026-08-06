<script setup>
import { computed, reactive, watch } from 'vue';
import { Pause, Play, SlidersHorizontal } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const props = defineProps({ play: { type: Object, required: true } });
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const form = reactive({ intensity: 30, duration: 5, pressure: 20, pulses: 4 });

watch(() => props.play.id, () => {
  Object.assign(form, props.play.defaults);
}, { immediate: true });

const running = computed(() => state.gameState?.running === true);
const selectedOnline = computed(() => runtime.helpers.deviceOnline(runtime.selectedDevice.value));
const permission = computed(() => runtime.outputPermission('strength'));
const currentPhase = computed(() => state.gameState?.lastResult?.programPhase || state.gameState?.phase || '等待开始');
const phaseIndex = computed(() => Number(state.gameState?.lastResult?.phaseIndex ?? state.gameState?.stats?.phaseIndex ?? 0));

function phase(name, duration, min, max) {
  return { name, duration, vibeMin: min, vibeMax: max, shockEnabled: false, pressureCheck: false };
}

function buildConfig() {
  const intensity = Math.max(1, Math.min(Number(form.intensity) || 1, Number(state.settings?.strengthMax || 50)));
  if (props.play.id === 'pressure-lock') {
    return {
      type: 'program',
      config: {
        phases: [phase('锁紧', Math.max(1, Number(form.duration)), Math.max(1, intensity - 8), intensity), phase('喘息', 0.5, 0, 0), phase('再锁紧', Math.max(1, Number(form.duration)), intensity, Math.min(255, intensity + 10))],
        failStrikesPerPhase: 2,
        holdDuration: 0.2,
      },
    };
  }
  if (props.play.id === 'pressure-pulse') {
    const phases = [];
    for (let index = 0; index < Math.max(3, Math.min(5, Number(form.pulses) || 4)); index += 1) {
      phases.push(phase(`节拍 ${index + 1}`, 0.6, Math.max(1, intensity - 5), intensity));
      phases.push(phase('间歇', 0.4, 0, 0));
    }
    return { type: 'program', config: { phases, failStrikesPerPhase: 2, holdDuration: 0.2 } };
  }
  return {
    type: 'program',
    config: {
      phases: [phase('平静', Math.max(2, Number(form.duration)), Math.max(1, intensity - 20), Math.max(1, intensity - 10)), phase('中期收紧', Math.max(2, Number(form.duration)), Math.max(1, intensity - 10), intensity), phase('边缘锁住', Math.max(2, Number(form.duration)), intensity, Math.min(255, intensity + 10))],
      failStrikesPerPhase: 2,
      holdDuration: 0.2,
    },
  };
}

async function start() {
  const built = buildConfig();
  await runtime.startGame({ ...built, deviceId: runtime.helpers.deviceId(runtime.selectedDevice.value) });
}

async function adjust() {
  if (!running.value) return;
  await runtime.adjustGame(buildConfig().config);
}
</script>

<template>
  <section class="play-runner" :data-running="running" data-testid="play-runner">
    <header><div><span>{{ play.tag }}</span><h2>{{ play.title }}</h2><p>{{ play.summary }}</p></div><span class="play-runner__status" :data-tone="running ? 'ok' : 'idle'">{{ running ? '玩法运行中' : '等待开始' }}</span></header>

    <div class="play-runner__stage">
      <div class="play-runner__dial"><i><span>{{ running ? phaseIndex + 1 : 0 }}</span><small>{{ currentPhase }}</small></i></div>
      <div class="play-runner__facts"><span><em>目标设备</em><strong>{{ runtime.selectedDevice.value ? runtime.helpers.deviceName(runtime.selectedDevice.value) : '未选择' }}</strong></span><span><em>安全上限</em><strong>{{ state.settings?.strengthMax ?? '—' }} / 255</strong></span><span><em>保护状态</em><strong>{{ runtime.watchdog.value.label }}</strong></span><span><em>引擎状态</em><strong>{{ state.gameState?.phase || 'idle' }}</strong></span></div>
    </div>

    <form class="play-runner__controls" @submit.prevent="start">
      <label><span>目标强度</span><input v-model.number="form.intensity" type="range" min="1" :max="Math.max(1, state.settings?.strengthMax || 50)" /><output>{{ form.intensity }}</output></label>
      <label v-if="play.id !== 'pressure-pulse'"><span>阶段时长</span><input v-model.number="form.duration" type="range" min="2" max="30" /><output>{{ form.duration }}s</output></label>
      <label v-else><span>连击次数</span><input v-model.number="form.pulses" type="range" min="3" max="5" /><output>{{ form.pulses }}</output></label>
      <p v-if="!permission.allowed" class="play-runner__blocked">{{ permission.reasons.join(' · ') }}</p>
      <div class="play-runner__actions"><button v-if="!running" type="submit" class="primary" :disabled="!selectedOnline || !permission.allowed || state.gameBusy"><Play :size="15" />{{ state.gameBusy ? '启动中' : '开始玩法' }}</button><template v-else><button type="button" :disabled="state.gameBusy" @click="adjust"><SlidersHorizontal :size="15" />应用调整</button><button type="button" class="danger" :disabled="state.gameBusy" @click="runtime.stopGame"><Pause :size="15" />停止玩法</button></template></div>
    </form>

    <p class="play-runner__error" v-if="state.gameError">{{ state.gameError }}</p>
  </section>
</template>
