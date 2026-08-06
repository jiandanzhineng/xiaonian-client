<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import { X } from '@lucide/vue';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['enter']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const legalOpen = ref(false);
const legalRead = ref(false);
const consentAccepted = ref(false);
const remainingSeconds = ref(5);
let countdownTimer = null;

const onlineCount = computed(() => runtime.onlineDevices.value.length);
const modelState = computed(() => runtime.aiReady.value ? '已就绪' : '待配置');
const tavernState = computed(() => state.pluginInstallAvailable ? '可部署' : '待启动');
const viewportLabel = computed(() => {
  const width = Number(globalThis.window?.innerWidth || 0);
  if (width && width <= 620) return '紧凑';
  if (width && width <= 1024) return '中等';
  return '宽屏';
});

const legalLines = Object.freeze([
  '一、仅成年人，在合法、自愿、明确同意的场景中使用。',
  '二、只连接有权控制的设备；先设上限，随时可暂停或急停。',
  '三、屏幕观察、语音识别、模型调用默认关闭；启用前请知晓范围。',
  '四、密钥本地保存；如有不适、异常或同意撤回，应立即停止。',
  '五、继续使用即表示已阅读并自行承担法律、健康与设备安全责任。',
]);

function clearCountdown() {
  if (countdownTimer) globalThis.clearInterval(countdownTimer);
  countdownTimer = null;
}

function openLegal() {
  clearCountdown();
  legalOpen.value = true;
  remainingSeconds.value = 5;
  countdownTimer = globalThis.setInterval(() => {
    remainingSeconds.value = Math.max(0, remainingSeconds.value - 1);
    if (remainingSeconds.value === 0) clearCountdown();
  }, 1000);
}

function acknowledgeLegal() {
  if (remainingSeconds.value > 0) return;
  legalRead.value = true;
  legalOpen.value = false;
}

function enter(mode = 'studio') {
  if (!legalRead.value) {
    openLegal();
    return;
  }
  if (!consentAccepted.value) return;
  emit('enter', mode);
}

onBeforeUnmount(clearCountdown);
</script>

<template>
  <div class="welcome-page setup-page setup-page--welcome">
  <section class="welcome-cover" aria-labelledby="xiaonian-welcome-title" data-testid="welcome-view">
    <div class="welcome-cover__grain" aria-hidden="true"></div>
    <div class="welcome-cover__topline">
      <span>ST IOT BRIDGE</span>
      <em>小念设备精灵</em>
    </div>

    <div class="welcome-cover__stage">
      <div class="welcome-cover__copy">
        <span class="welcome-cover__kicker">XIAONIAN ATELIER</span>
        <h1 id="xiaonian-welcome-title"><span>让剧情有体温，</span><span>让设备懂分寸。</span></h1>
        <p>沉浸不是失控。小念把暧昧、节奏与回应，交还给可停止、可收回、可掌控的边界。</p>
        <div class="welcome-cover__promise" aria-label="进入后的核心流程">
          <span><b>剧情</b>读懂此刻</span>
          <span><b>设备</b>守住分寸</span>
          <span><b>感应</b>回到剧情</span>
        </div>
        <div class="welcome-cover__legal" :data-legal-read="legalRead">
          <button type="button" class="welcome-cover__legal-teaser" @click="openLegal">
            {{ legalRead ? '已阅读完整安全声明，点击可重新查看' : '点击阅读完整安全声明……' }}
          </button>
          <div v-if="legalRead" class="welcome-cover__legal-confirm">
            <label class="welcome-cover__consent">
              <input v-model="consentAccepted" type="checkbox" />
              <span>我已阅读并知晓以上细则，自行承担合法合规和设备安全责任。</span>
            </label>
            <div class="welcome-cover__actions">
              <button type="button" class="welcome-cover__primary" :disabled="!consentAccepted" @click="enter('studio')">开始使用</button>
              <button type="button" class="welcome-cover__secondary" :disabled="!consentAccepted" @click="enter('bridge')">配置模型 / 酒馆</button>
            </div>
          </div>
        </div>
      </div>

      <div class="welcome-cover__object" aria-label="当前准备状态">
        <span class="welcome-cover__seal">XN</span>
        <dl>
          <div><dt>设备</dt><dd>{{ onlineCount > 0 ? '已接入' : '待接入' }}</dd></div>
          <div><dt>模型</dt><dd>{{ modelState }}</dd></div>
          <div><dt>酒馆</dt><dd>{{ tavernState }}</dd></div>
          <div><dt>窗口</dt><dd>{{ viewportLabel }}</dd></div>
        </dl>
      </div>
    </div>

    <div class="welcome-cover__ribbon" aria-label="首次引导">
      <article><span>ACCESS</span><strong>快速开始</strong><p>{{ onlineCount ? '设备归位，模型入席；低强试拍，酒馆开场。' : '接入设备，模型入席；低强试拍，酒馆开场。' }}</p></article>
      <article><span>MODEL</span><strong>模型配置</strong><p>{{ runtime.aiReady.value ? '密钥入库，两端同源；酒馆承接，小念同频。' : '自备密钥，本地留存；保存之后，小念同频。' }}</p></article>
      <article><span>TAVERN</span><strong>本次更新</strong><p>多端入口，语音随行；感应回流，总控归一。</p></article>
      <article><span>SAFETY</span><strong>安全说明</strong><p>成年自愿，合法合规；边界先行，急停常在。</p></article>
    </div>

    <Transition name="welcome-legal-layer">
      <div v-if="legalOpen" class="welcome-cover__legal-backdrop" @click.self="legalOpen = false">
        <section class="welcome-cover__legal-layer" role="dialog" aria-modal="true" aria-labelledby="welcome-legal-title">
          <button type="button" class="welcome-cover__legal-close" aria-label="关闭完整安全声明" @click="legalOpen = false"><X :size="18" /></button>
          <div class="welcome-cover__legal-meta" aria-hidden="true">
            <span>SAFETY ACKNOWLEDGEMENT</span><span>阅读完成后方可继续</span>
          </div>
          <div class="welcome-cover__legal-lines">
            <p class="welcome-cover__legal-line--headline">请逐字阅读确认</p>
            <h2 id="welcome-legal-title">设备使用安全与责任声明</h2>
            <p v-for="line in legalLines" :key="line" class="welcome-cover__legal-line--body">{{ line }}</p>
          </div>
          <button type="button" class="welcome-cover__legal-ack" :disabled="remainingSeconds > 0" @click="acknowledgeLegal">
            {{ remainingSeconds > 0 ? `请继续阅读 ${remainingSeconds}s` : '我已同意' }}
          </button>
        </section>
      </div>
    </Transition>
  </section>
  <p class="setup-footer-tag"><span></span>{{ state.desktopVersion }} · Liquid Glass calibration</p>
  </div>
</template>
