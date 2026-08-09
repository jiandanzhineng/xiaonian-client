<script setup>
import { ChevronUp, MonitorUp, Palette, UserRound } from '@lucide/vue';
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import ChatTab from './ChatTab.vue';
import LinkTab from './LinkTab.vue';
import PetPreferencesPanel from './PetPreferencesPanel.vue';
import RoleCardStudio from './RoleCardStudio.vue';
import SenseTab from './SenseTab.vue';
import VoiceTab from './VoiceTab.vue';
import XiaoNianAvatar from './XiaoNianAvatar.vue';
import { createNativePetWindowController, keyboardDelta } from '../nativePetWindowInteractions.mjs';
import { useXiaoNianRuntime } from '../runtime.mjs';

const runtime = useXiaoNianRuntime();
const state = runtime.state;
const activeDevice = runtime.selectedDevice;
const connection = runtime.connection;
const watchdog = runtime.watchdog;

const petOpen = ref(false);
const activeTab = ref('chat');
const roleStudioOpen = ref(false);
const preferencesOpen = ref(false);
const isNativePetSurface = globalThis.document?.documentElement?.dataset?.surface === 'pet'
  && globalThis.document?.documentElement?.dataset?.petHost === 'native';
const NATIVE_ORB_MASTER_DIAMETER = 72;
const nativeLayout = reactive({
  mode: 'compact',
  orbDiameter: 72,
  hitPadding: 8,
  cardSize: { width: 380, height: 560 },
  orbOffset: { x: 8, y: 8 },
  placement: { horizontal: 'start', vertical: 'top' },
});
let applyingNativeLayout = false;
const nativeWindowController = createNativePetWindowController({
  bridge: globalThis.window?.xiaonianDesktop,
  onLayout: applyNativeLayout,
});
const position = reactive({ x: null, y: null });
const panelHorizontal = ref('end');
const panelVertical = ref('bottom');
const dockRef = ref(null);
let drag = null;

const sensorEnabled = computed(() => state.settings?.sensorLoopEnabled === true);
const proactiveEnabled = computed(() => state.settings?.proactiveEnabled === true);
const activeDeviceOnline = computed(() => runtime.helpers.deviceOnline(activeDevice.value));
const petTone = computed(() => {
  if (!state.backendOnline) return 'idle';
  if (!state.status?.gatewayReachable || watchdog.value.tone === 'danger') return 'warn';
  if (sensorEnabled.value || proactiveEnabled.value) return 'auto';
  if (activeDeviceOnline.value && runtime.aiReady.value) return 'ready';
  if (activeDeviceOnline.value) return 'warn';
  return 'idle';
});
const petHeadline = computed(() => {
  if (!state.backendOnline) return '小念服务离线';
  if (!state.status?.gatewayReachable) return '等待主客户端';
  if (watchdog.value.tone === 'danger') return '设备控制已锁定';
  if (sensorEnabled.value && proactiveEnabled.value) return '小念双闭环';
  if (sensorEnabled.value) return '体感闭环中';
  if (proactiveEnabled.value) return '主动回合中';
  if (activeDeviceOnline.value && runtime.aiReady.value) return '小念在线';
  if (activeDeviceOnline.value) return '等剧情模型';
  return '等设备';
});
const petHint = computed(() => `${connection.value.label} · 安全${watchdog.value.label}`);
const canEnableAutomation = computed(() => runtime.aiReady.value && runtime.helpers.deviceOnline(activeDevice.value));
const petPreferences = computed(() => state.petPreferences);
const screenRailLabel = computed(() => {
  if (state.screenWatchActive) return '停止观察';
  if (state.screenContext) return '已看屏幕';
  return '屏幕授权';
});
const petStyle = computed(() => ({
  '--xn-panel-opacity-percent': `${petPreferences.value.opacity}%`,
  '--xn-efficient-panel-opacity-percent': `${(70 + petPreferences.value.opacity * 0.3).toFixed(1)}%`,
  ...(isNativePetSurface
    ? {
      '--xn-hit-pad': `${nativeLayout.hitPadding}px`,
      '--xn-orb-diameter': `${nativeLayout.orbDiameter}px`,
      '--xn-orb-scale': (nativeLayout.orbDiameter / NATIVE_ORB_MASTER_DIAMETER).toFixed(6),
      '--xn-card-width': `${nativeLayout.cardSize.width}px`,
      '--xn-card-height': `${nativeLayout.cardSize.height}px`,
      '--xn-orb-left': `${nativeLayout.orbOffset.x}px`,
      '--xn-orb-top': `${nativeLayout.orbOffset.y}px`,
    }
    : petPreferences.value.dock === 'left'
    ? { left: 'max(18px, env(safe-area-inset-left))', right: 'auto', bottom: 'max(18px, env(safe-area-inset-bottom))', top: 'auto' }
    : petPreferences.value.dock === 'right'
      ? { right: 'max(18px, env(safe-area-inset-right))', left: 'auto', bottom: 'max(18px, env(safe-area-inset-bottom))', top: 'auto' }
      : Number.isFinite(position.x) && Number.isFinite(position.y)
    ? { left: `${position.x}px`, top: `${position.y}px`, right: 'auto', bottom: 'auto' }
    : {}),
}));

function applyNativeLayout(layout) {
  if (!isNativePetSurface || !layout) return;
  nativeLayout.mode = layout.mode === 'expanded' ? 'expanded' : 'compact';
  nativeLayout.orbDiameter = Number.isFinite(layout.orbDiameter) ? layout.orbDiameter : nativeLayout.orbDiameter;
  nativeLayout.hitPadding = Number.isFinite(layout.hitPadding) ? layout.hitPadding : nativeLayout.hitPadding;
  if (Number.isFinite(layout.cardSize?.width)) nativeLayout.cardSize.width = layout.cardSize.width;
  if (Number.isFinite(layout.cardSize?.height)) nativeLayout.cardSize.height = layout.cardSize.height;
  if (Number.isFinite(layout.orbOffset?.x)) nativeLayout.orbOffset.x = layout.orbOffset.x;
  if (Number.isFinite(layout.orbOffset?.y)) nativeLayout.orbOffset.y = layout.orbOffset.y;
  nativeLayout.placement.horizontal = layout.placement?.horizontal === 'end' ? 'end' : 'start';
  nativeLayout.placement.vertical = layout.placement?.vertical === 'bottom' ? 'bottom' : 'top';
  panelHorizontal.value = nativeLayout.placement.horizontal;
  panelVertical.value = nativeLayout.placement.vertical;
  document.documentElement.dataset.petMode = nativeLayout.mode;
  document.documentElement.dataset.petHorizontal = nativeLayout.placement.horizontal;
  document.documentElement.dataset.petVertical = nativeLayout.placement.vertical;
  if (petOpen.value !== (nativeLayout.mode === 'expanded')) {
    applyingNativeLayout = true;
    petOpen.value = nativeLayout.mode === 'expanded';
    queueMicrotask(() => { applyingNativeLayout = false; });
  }
}

function updatePanelAnchor(rect = dockRef.value?.getBoundingClientRect()) {
  if (!rect) return;
  panelHorizontal.value = rect.left + rect.width / 2 < window.innerWidth / 2 ? 'start' : 'end';
  panelVertical.value = rect.top + rect.height / 2 < window.innerHeight / 2 ? 'top' : 'bottom';
}

function clampPosition(x, y, rect = dockRef.value?.getBoundingClientRect()) {
  const width = rect?.width || 260;
  const height = rect?.height || 68;
  return {
    x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - width - 8)),
    y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - height - 8)),
  };
}

function savePosition() {
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) return;
  void runtime.savePetPreferences({ dock: 'free', position: { x: Math.round(position.x), y: Math.round(position.y) } });
}

function restorePosition() {
  const saved = petPreferences.value.position;
  if (!Number.isFinite(saved?.x) || !Number.isFinite(saved?.y)) {
    position.x = null;
    position.y = null;
    return;
  }
  const next = clampPosition(saved.x, saved.y);
  position.x = next.x;
  position.y = next.y;
  requestAnimationFrame(() => updatePanelAnchor());
}

function handlePointerDown(event) {
  if (isNativePetSurface) {
    nativeWindowController.begin(event, { kind: 'move' });
    return;
  }
  if (event.button !== 0) return;
  const rect = dockRef.value?.getBoundingClientRect();
  if (!rect) return;
  drag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    originX: rect.left,
    originY: rect.top,
    moved: false,
  };
  event.currentTarget.setPointerCapture?.(event.pointerId);
}

function handleOrbResizePointerDown(event) {
  if (!isNativePetSurface) return;
  event.stopPropagation();
  nativeWindowController.begin(event, { kind: 'resize-orb', edge: 'se' });
}

function handlePointerMove(event) {
  if (isNativePetSurface) {
    nativeWindowController.move(event);
    return;
  }
  if (!drag || drag.pointerId !== event.pointerId) return;
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (Math.hypot(dx, dy) > 5) drag.moved = true;
  if (!drag.moved) return;
  const next = clampPosition(drag.originX + dx, drag.originY + dy);
  position.x = next.x;
  position.y = next.y;
  updatePanelAnchor();
}

function finishPointer(event, canceled = false) {
  if (isNativePetSurface) {
    nativeWindowController.end(event, canceled);
    return;
  }
  if (!drag || drag.pointerId !== event.pointerId) return;
  const moved = drag.moved;
  drag = null;
  if (moved) savePosition();
  else if (!canceled) petOpen.value = !petOpen.value;
}

function handleOrbClick() {
  if (!isNativePetSurface) return;
  if (nativeWindowController.consumeCompletedMove()) return;
  petOpen.value = !petOpen.value;
}

function handleOrbKeydown(event) {
  const delta = keyboardDelta(event);
  if (isNativePetSurface && delta) {
    event.preventDefault();
    void nativeWindowController.nudge({ kind: 'move' }, delta);
    return;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    petOpen.value = !petOpen.value;
  }
}

function handleOrbResizeKeydown(event) {
  const delta = keyboardDelta(event);
  if (!isNativePetSurface || !delta) return;
  event.preventDefault();
  event.stopPropagation();
  const amount = Math.abs(delta.dx || delta.dy);
  const sign = delta.dx < 0 || delta.dy < 0 ? -1 : 1;
  void nativeWindowController.nudge({ kind: 'resize-orb', edge: 'se' }, { dx: amount * sign, dy: amount * sign });
}

async function showMainWindow() {
  const result = await globalThis.window?.xiaonianDesktop?.showMainWindow?.();
  if (result?.ok === false) runtime.notify('主窗口暂时无法打开', 'danger');
}

function handleResize() {
  if (isNativePetSurface) return;
  if (petPreferences.value.dock === 'free' && Number.isFinite(position.x) && Number.isFinite(position.y)) {
    const next = clampPosition(position.x, position.y);
    position.x = next.x;
    position.y = next.y;
    savePosition();
  }
  updatePanelAnchor();
}

function handleNativeLayoutEvent(event) {
  applyNativeLayout(event.detail);
}

function toggleRoleStudio() {
  roleStudioOpen.value = !roleStudioOpen.value;
  if (roleStudioOpen.value) preferencesOpen.value = false;
}

function togglePreferences() {
  preferencesOpen.value = !preferencesOpen.value;
  if (preferencesOpen.value) roleStudioOpen.value = false;
}

function handleScreenRailClick() {
  if (state.screenWatchActive) {
    runtime.stopScreenWatch();
    return;
  }
  activeTab.value = 'sense';
}

onMounted(() => {
  if (isNativePetSurface) {
    document.documentElement.dataset.petMode = nativeLayout.mode;
    document.documentElement.dataset.petHorizontal = nativeLayout.placement.horizontal;
    document.documentElement.dataset.petVertical = nativeLayout.placement.vertical;
    window.addEventListener('xiaonian:pet-layout', handleNativeLayoutEvent);
    void nativeWindowController.refreshLayout();
  } else {
    restorePosition();
  }
  window.addEventListener('resize', handleResize);
});
watch(() => state.petPreferences.position, restorePosition, { deep: true });
watch(() => state.petPreferences.dock, () => requestAnimationFrame(() => updatePanelAnchor()));
watch(petOpen, (open) => {
  if (!isNativePetSurface || applyingNativeLayout) return;
  void nativeWindowController.setMode(open ? 'expanded' : 'compact');
});
onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  if (isNativePetSurface) window.removeEventListener('xiaonian:pet-layout', handleNativeLayoutEvent);
});
</script>

<template>
  <div
    class="xn-pet"
    :data-open="petOpen ? 'true' : 'false'"
    :data-tone="petTone"
    :data-density="petPreferences.density"
    :data-appearance="petPreferences.appearance"
    :data-motion="petPreferences.motion"
    :data-size="petPreferences.size"
    :data-dock="petPreferences.dock"
    :data-performance="petPreferences.performanceTier"
    :data-panel-horizontal="panelHorizontal"
    :data-panel-vertical="panelVertical"
    :style="petStyle"
  >
    <button
      ref="dockRef"
      type="button"
      class="xn-pet__orb"
      :aria-expanded="petOpen"
      aria-label="打开小念"
      @pointerdown="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="finishPointer"
      @pointercancel="(event) => finishPointer(event, true)"
      @click="handleOrbClick"
      @keydown="handleOrbKeydown"
    >
      <span class="xn-pet__orb-visual" aria-hidden="true">
        <span class="xn-pet__halo"></span>
        <XiaoNianAvatar class="xn-pet__avatar" />
      </span>
      <span class="xn-pet__mini">
        <strong>{{ petHeadline }}</strong>
        <em>{{ petHint }}</em>
      </span>
    </button>
    <button
      v-if="isNativePetSurface"
      type="button"
      class="xn-pet__orb-resize"
      title="调整小念球体大小；方向键微调"
      aria-label="调整小念球体大小；方向键微调"
      @pointerdown="handleOrbResizePointerDown"
      @pointermove="nativeWindowController.move"
      @pointerup="nativeWindowController.end"
      @pointercancel="(event) => nativeWindowController.end(event, true)"
      @keydown="handleOrbResizeKeydown"
    ></button>

    <Transition name="xn-panel">
      <section v-if="petOpen" class="xn-panel" aria-label="小念全局入口">
        <header class="xn-panel__head">
          <div class="xn-panel__identity">
            <XiaoNianAvatar class="xn-panel__avatar" />
            <div class="xn-panel__identity-copy">
              <span>XIAONIAN</span>
              <strong>{{ petHeadline }}</strong>
            </div>
          </div>
          <div class="xn-panel__head-actions">
            <button v-if="isNativePetSurface" type="button" class="xn-panel__icon-action" title="打开小念客户端" aria-label="打开小念客户端" @click="showMainWindow"><MonitorUp :size="15" /></button>
            <button type="button" class="xn-panel__icon-action" title="角色卡" aria-label="打开角色卡" :aria-pressed="roleStudioOpen" @click="toggleRoleStudio"><UserRound :size="15" /></button>
            <button type="button" class="xn-panel__icon-action" title="个性设置" aria-label="打开个性设置" :aria-pressed="preferencesOpen" @click="togglePreferences"><Palette :size="15" /></button>
            <button type="button" class="xn-panel__icon-action" title="收起小念" aria-label="收起小念" @click="petOpen = false"><ChevronUp :size="16" /></button>
          </div>
        </header>

        <div class="xn-status-grid" aria-label="当前全局状态">
          <span :data-tone="runtime.helpers.deviceOnline(activeDevice) ? 'ok' : 'idle'" :title="activeDevice ? runtime.helpers.deviceName(activeDevice) : '未接入设备'">
            <em>设备</em><strong>{{ runtime.helpers.deviceOnline(activeDevice) ? '在线' : (activeDevice ? '离线' : '未接入') }}</strong>
          </span>
          <span :data-tone="runtime.aiReady.value ? 'ok' : 'warn'">
            <em>模型</em><strong>{{ runtime.aiReady.value ? '就绪' : '待配置' }}</strong>
          </span>
          <span :data-tone="sensorEnabled || proactiveEnabled ? 'auto' : 'idle'">
            <em>闭环</em><strong>{{ sensorEnabled ? '感应中' : (proactiveEnabled ? '主动中' : '关闭') }}</strong>
          </span>
          <span :data-tone="state.screenWatchActive ? 'auto' : (state.screenContext ? 'ok' : 'idle')">
            <em>屏幕</em><strong>{{ runtime.screenStateLabel.value }}</strong>
          </span>
        </div>

        <div class="xn-command-rail" aria-label="高优先级主控">
          <button type="button" class="xn-command-rail__stop" :disabled="state.stopBusy" :title="`${connection.label} · 安全${watchdog.label}`" @click="runtime.emergencyStop">
            <span>STOP</span><strong>{{ state.stopBusy ? '暂停中' : '暂停设备' }}</strong>
          </button>
          <button type="button" :data-active="sensorEnabled" :disabled="!sensorEnabled && !canEnableAutomation" @click="runtime.toggleSensorLoop">
            <span>SENSE</span><strong>{{ sensorEnabled ? '关闭体感' : '体感闭环' }}</strong>
          </button>
          <button type="button" :data-active="proactiveEnabled" :disabled="!proactiveEnabled && !canEnableAutomation" @click="runtime.toggleProactive">
            <span>AUTO</span><strong>{{ proactiveEnabled ? '关闭主动' : '主动回合' }}</strong>
          </button>
          <button type="button" :data-active="state.screenWatchActive ? 'true' : 'false'" @click="handleScreenRailClick">
            <span>VIEW</span><strong>{{ screenRailLabel }}</strong>
          </button>
        </div>

        <div v-if="!roleStudioOpen && !preferencesOpen" class="xn-tabs" role="tablist" aria-label="小念能力">
          <button v-for="tab in [{ key: 'chat', label: '对话' }, { key: 'voice', label: '语音' }, { key: 'sense', label: '看屏幕' }, { key: 'link', label: '联动' }]" :key="tab.key" type="button" role="tab" :aria-selected="activeTab === tab.key" :data-active="activeTab === tab.key" @click="activeTab = tab.key">
            {{ tab.label }}
          </button>
        </div>

        <div class="xn-panel__content">
          <RoleCardStudio v-if="roleStudioOpen" @close="roleStudioOpen = false" />
          <PetPreferencesPanel v-else-if="preferencesOpen" @close="preferencesOpen = false" />
          <ChatTab v-else-if="activeTab === 'chat'" />
          <VoiceTab v-else-if="activeTab === 'voice'" />
          <SenseTab v-else-if="activeTab === 'sense'" />
          <LinkTab v-else />
        </div>
      </section>
    </Transition>

    <Transition name="xn-toast">
      <div v-if="state.notice.message" class="xn-toast" :data-tone="state.notice.tone" role="status" aria-live="polite">
        {{ state.notice.message }}
      </div>
    </Transition>
  </div>
</template>
