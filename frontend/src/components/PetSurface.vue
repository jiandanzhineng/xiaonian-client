<script setup>
import { GripHorizontal } from '@lucide/vue';
import XiaoNianPet from './XiaoNianPet.vue';
</script>

<template>
  <section class="pet-surface" data-testid="pet-surface">
    <div class="pet-surface__drag" aria-hidden="true"><GripHorizontal :size="18" /></div>
    <XiaoNianPet />
  </section>
</template>
