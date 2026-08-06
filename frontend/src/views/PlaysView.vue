<script setup>
import { ref } from 'vue';
import { Activity, Gauge, Waves } from '@lucide/vue';
import PlayRunner from '../components/PlayRunner.vue';

const plays = Object.freeze([
  { id: 'pressure-lock', title: '气压锁紧', tag: '锁紧', summary: '长时间保持气压锁紧到边缘档不松，5 秒后给你 0.5 秒喘息，再锁更紧。', icon: Gauge, defaults: { intensity: 30, duration: 5, pressure: 20, pulses: 4 } },
  { id: 'pressure-pulse', title: '气压连击', tag: '连击', summary: '短促多次节拍推进，模拟心跳加速节奏，3-5 次一组。', icon: Activity, defaults: { intensity: 25, duration: 3, pressure: 18, pulses: 4 } },
  { id: 'pressure-edge-3stage', title: '气压三阶段', tag: '三阶段', summary: '平静→中期收紧→边缘锁住，每句话强度 +10，到临界前停。', icon: Waves, defaults: { intensity: 35, duration: 8, pressure: 20, pulses: 4 } },
]);

let initial = 'pressure-lock';
try { initial = globalThis.sessionStorage?.getItem('xiaonian-selected-play') || initial; } catch (_) {}
const selectedId = ref(plays.some((play) => play.id === initial) ? initial : plays[0].id);

function select(id) {
  selectedId.value = id;
  try { globalThis.sessionStorage?.setItem('xiaonian-selected-play', id); } catch (_) {}
}
</script>

<template>
  <section class="plays-view" data-testid="plays-view">
    <nav class="plays-view__catalog" aria-label="气压玩法">
      <button v-for="play in plays" :key="play.id" type="button" :data-active="selectedId === play.id" @click="select(play.id)"><component :is="play.icon" :size="20" /><span><strong>{{ play.title }}</strong><small>{{ play.tag }}</small></span></button>
    </nav>
    <PlayRunner :play="plays.find((play) => play.id === selectedId) || plays[0]" />
  </section>
</template>
