<script setup>
import { EyeOff } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
</script>

<template>
  <section class="xn-tab xn-tab--sense" aria-label="小念屏幕上下文">
    <div class="xn-screen-card" :data-watching="state.screenWatchActive" :data-unavailable="!runtime.screenSupported()">
      <div class="xn-screen-card__head">
        <strong>{{ state.screenWatchActive ? '小念正在看' : '屏幕上下文' }}</strong><span>{{ runtime.screenStateLabel.value }}</span>
      </div>
      <div class="xn-screen-consent" role="group" aria-label="屏幕授权模式">
        <button type="button" :data-active="state.screenConsentMode === 'single'" :disabled="state.screenWatchActive" @click="state.screenConsentMode = 'single'">仅看一帧</button>
        <button type="button" :data-active="state.screenConsentMode === 'watch'" @click="state.screenConsentMode = 'watch'">持续观察</button>
      </div>
      <p class="xn-screen-card__privacy" role="status">{{ runtime.screenConsentHint.value }}</p>
      <div class="xn-screen-actions">
        <button type="button" :class="{ 'xn-screen-actions__danger': state.screenWatchActive }" :disabled="!state.screenWatchActive && (!state.backendOnline || !state.voiceConfig?.cloudConfigured || !runtime.screenSupported() || state.screenBusy)" @click="runtime.runSelectedScreenMode"><EyeOff :size="14" />{{ runtime.screenPrimaryActionText.value }}</button>
        <button type="button" :disabled="!state.screenContext" @click="runtime.clearScreenContext">清除</button>
      </div>
      <div class="xn-screen-options">
        <span class="xn-screen-options__label">VIEW SETUP</span>
        <label><span>刷新</span><select v-model.number="state.screenWatchIntervalMs" :disabled="state.screenWatchActive"><option :value="12000">12 秒</option><option :value="20000">20 秒</option><option :value="30000">30 秒</option></select></label>
        <label class="xn-switch"><input v-model="state.screenContextAttached" type="checkbox" /><span>对话带画面</span></label>
      </div>
      <p v-if="state.screenWatchStatus" class="xn-watch-status">{{ state.screenWatchStatus }}</p>
    </div>
    <div class="xn-play-modes" aria-label="小念屏幕玩法">
      <button type="button" :disabled="!state.backendOnline || !runtime.aiReady.value || state.chatPending" @click="runtime.launchContextMode('video')">观影陪看</button>
      <button type="button" :disabled="!state.backendOnline || !runtime.aiReady.value || state.chatPending" @click="runtime.launchContextMode('novel')">小说陪读</button>
      <button type="button" :disabled="!state.backendOnline || !runtime.aiReady.value || state.chatPending" @click="runtime.launchContextMode('game')">游戏陪跑</button>
      <button type="button" :disabled="!state.backendOnline || !runtime.aiReady.value || state.chatPending" @click="runtime.launchContextMode('web')">网页协助</button>
    </div>
    <div v-if="state.screenContext" class="xn-screen-result">
      <span>当前上下文</span>
      <p>{{ state.screenContext }}</p>
      <button type="button" :disabled="!state.backendOnline || !runtime.aiReady.value || state.chatPending" @click="runtime.askWithScreenContext">带着这个问小念</button>
    </div>
    <p v-else class="xn-voice-note">画面摘要会随下一轮对话附带；设备控制仍受安全上限约束。</p>
  </section>
</template>
