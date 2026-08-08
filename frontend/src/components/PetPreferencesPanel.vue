<script setup>
import { ref, watch } from 'vue';
import { ArrowLeft, RotateCcw } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['close']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const opacityDraft = ref(state.petPreferences.opacity);

const groups = Object.freeze([
  { field: 'appearance', label: '外观', options: [
    { value: 'classic', label: '晴蓝', swatch: 'classic' },
    { value: 'blush', label: '桃雾', swatch: 'blush' },
    { value: 'mint', label: '薄荷', swatch: 'mint' },
  ] },
  { field: 'motion', label: '动效', options: [
    { value: 'system', label: '跟随系统' }, { value: 'soft', label: '柔和' }, { value: 'still', label: '静止' },
  ] },
  { field: 'size', label: '大小', options: [
    { value: 'small', label: '小' }, { value: 'medium', label: '标准' }, { value: 'large', label: '大' },
  ] },
  { field: 'density', label: '布局', options: [
    { value: 'compact', label: '紧凑' }, { value: 'roomy', label: '舒展' },
  ] },
  { field: 'dock', label: '停靠', options: [
    { value: 'left', label: '左侧' }, { value: 'free', label: '自由' }, { value: 'right', label: '右侧' },
  ] },
  { field: 'interactionFrequency', label: '互动', options: [
    { value: 'quiet', label: '安静' }, { value: 'balanced', label: '平衡' }, { value: 'lively', label: '活跃' },
  ] },
  { field: 'behaviorMode', label: '行为', options: [
    { value: 'gentle', label: '温和' }, { value: 'playful', label: '轻快' }, { value: 'focused', label: '专注' },
  ] },
  { field: 'performanceTier', label: '性能', options: [
    { value: 'efficient', label: '省电' }, { value: 'balanced', label: '平衡' }, { value: 'quality', label: '精细' },
  ] },
]);

watch(() => state.petPreferences.opacity, (value) => { opacityDraft.value = value; });

function choose(field, value) {
  if (state.petPreferences[field] === value || state.petPreferencesBusy) return;
  void runtime.savePetPreferences({ [field]: value });
}

function saveOpacity() {
  const opacity = Math.min(100, Math.max(72, Math.round(Number(opacityDraft.value) || 94)));
  opacityDraft.value = opacity;
  if (opacity !== state.petPreferences.opacity) void runtime.savePetPreferences({ opacity });
}
</script>

<template>
  <section class="pet-preferences" aria-label="小念个性设置">
    <header class="pet-preferences__head">
      <button type="button" title="返回小念" aria-label="返回小念" @click="emit('close')"><ArrowLeft :size="16" /></button>
      <div><span>PERSONALITY</span><strong>小念个性</strong></div>
      <em :data-error="Boolean(state.petPreferencesError)">{{ state.petPreferencesBusy ? '保存中' : (state.petPreferencesError ? '需要重试' : '已同步') }}</em>
    </header>

    <div class="pet-preferences__groups">
      <section v-for="group in groups" :key="group.field" class="pet-preference-row" :aria-labelledby="`pet-preference-${group.field}`">
        <strong :id="`pet-preference-${group.field}`">{{ group.label }}</strong>
        <div class="pet-preference-segments" :data-columns="group.options.length" role="group" :aria-label="group.label">
          <button
            v-for="option in group.options"
            :key="option.value"
            type="button"
            :aria-pressed="state.petPreferences[group.field] === option.value"
            :data-active="state.petPreferences[group.field] === option.value"
            :disabled="state.petPreferencesBusy"
            @click="choose(group.field, option.value)"
          >
            <span v-if="option.swatch" class="pet-preference-swatch" :data-swatch="option.swatch" aria-hidden="true"></span>
            <span>{{ option.label }}</span>
          </button>
        </div>
      </section>

      <label class="pet-preference-row pet-preference-opacity">
        <strong>透明度</strong>
        <span>
          <input v-model.number="opacityDraft" type="range" min="72" max="100" step="1" :disabled="state.petPreferencesBusy" @change="saveOpacity" />
          <output>{{ opacityDraft }}%</output>
        </span>
      </label>
    </div>

    <p v-if="state.petPreferencesError" class="pet-preferences__error" role="alert">{{ state.petPreferencesError }}</p>
    <button type="button" class="pet-preferences__reset" :disabled="state.petPreferencesBusy" @click="runtime.resetPetPreferences">
      <RotateCcw :size="14" /><span>恢复默认</span>
    </button>
  </section>
</template>
