<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { ArrowLeft, Download, FileJson, ShieldCheck, Upload, UserRound } from '@lucide/vue';
import { roleCardFormatLabel, sanitizedRoleCardText, validateRoleCardFile } from '../roleCards.mjs';
import { useXiaoNianRuntime } from '../runtime.mjs';

const emit = defineEmits(['close']);
const runtime = useXiaoNianRuntime();
const state = runtime.state;
const inputRef = ref(null);
const editorRef = ref(null);
const cardText = ref(`{
  "format": "xiaonian-role-card",
  "version": 1,
  "profile": {
    "name": "小念",
    "persona": "住在用户身边、尊重边界的陪伴角色。",
    "style": "自然、简短、贴近当下语境。",
    "intensity": "auto",
    "openingLine": "今天想一起做什么？",
    "rules": ["不声称未确认的设备状态。"]
  }
}`);
const localError = ref('');
const actionStatus = ref('');
const editingReady = ref(false);

const current = computed(() => state.roleCardCurrent || {});
const preview = computed(() => state.roleCardPreview || null);
const previewProfile = computed(() => preview.value?.profile || {});
const previewFormat = computed(() => roleCardFormatLabel(preview.value?.format));
const applyLabel = computed(() => (state.roleCardArmed ? '确认替换' : '应用预览'));
const applyStep = computed(() => (state.roleCardArmed ? 'CONFIRM' : 'APPLY'));

function compactName(value) {
  const characters = [...String(value || '')];
  return characters.length > 18 ? '长名称角色' : characters.join('');
}

function hasLongName(value) {
  return [...String(value || '')].length > 18;
}

watch(cardText, () => {
  if (!editingReady.value) return;
  runtime.invalidateRoleCardPreview();
  localError.value = '';
  actionStatus.value = '';
});

async function previewCard() {
  localError.value = '';
  actionStatus.value = '';
  const result = await runtime.previewRoleCardJson(cardText.value);
  if (result?.profile) {
    editingReady.value = false;
    cardText.value = sanitizedRoleCardText(result.profile);
    await nextTick();
    editorRef.value?.setSelectionRange?.(0, 0);
    if (editorRef.value) editorRef.value.scrollTop = 0;
    editingReady.value = true;
  }
  actionStatus.value = result
    ? '预览已生成。确认人物内容后，再执行替换。'
    : state.roleCardError;
}

async function chooseCardFile(event) {
  const input = event.target;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    validateRoleCardFile(file);
    cardText.value = await file.text();
    localError.value = '';
    actionStatus.value = '文件已读取，请预览角色。';
  } catch (error) {
    localError.value = error?.message || '角色卡文件无法读取';
  }
}

async function applyCard() {
  const result = await runtime.armOrApplyRoleCard();
  if (result?.armed) {
    actionStatus.value = `已锁定本次预览：${previewProfile.value.name || '未命名角色'}。再次点击确认替换。`;
    return;
  }
  actionStatus.value = result ? '当前角色已替换。' : state.roleCardError;
}

async function exportCard(format) {
  actionStatus.value = '';
  const result = await runtime.exportRoleCard(format);
  actionStatus.value = result ? '导出已开始。' : state.roleCardError;
}

onMounted(async () => {
  await runtime.loadRoleCardCurrent();
  editingReady.value = true;
});
onBeforeUnmount(() => runtime.invalidateRoleCardPreview());
</script>

<template>
  <section class="role-card-studio" aria-label="角色卡工作台">
    <header class="role-card-studio__head">
      <button type="button" class="role-card-icon" title="返回小念" aria-label="返回小念" @click="emit('close')"><ArrowLeft :size="16" /></button>
      <div><span>ROLE CARD</span><strong>角色工作台</strong></div>
      <em :data-ready="Boolean(preview)">{{ preview ? previewFormat : '等待预览' }}</em>
    </header>

    <section class="role-card-current" aria-label="当前角色">
      <UserRound :size="17" aria-hidden="true" />
      <div>
        <span>当前角色</span>
        <strong :title="current.name || undefined">{{ compactName(current.name) || '读取中' }}</strong>
        <p v-if="hasLongName(current.name)" class="role-card-full-name">{{ current.name }}</p>
        <p>{{ current.persona || '正在读取当前人物设定。' }}</p>
      </div>
    </section>

    <section class="role-card-import" aria-label="导入角色卡">
      <label for="role-card-json"><span><FileJson :size="13" />角色 JSON</span></label>
      <textarea id="role-card-json" ref="editorRef" v-model="cardText" spellcheck="false" :disabled="state.roleCardBusy" aria-describedby="role-card-help role-card-error"></textarea>
      <p id="role-card-help">支持小念 JSON 与 SillyTavern V1/V2 JSON，替换前只预览人物身份。</p>
      <div class="role-card-import__actions">
        <input ref="inputRef" class="visually-hidden" type="file" accept=".json,application/json,text/plain" @change="chooseCardFile" />
        <button type="button" :disabled="state.roleCardBusy" @click="inputRef?.click()"><Upload :size="13" /><span>选择文件</span></button>
        <button type="button" class="role-card-primary" :disabled="state.roleCardBusy" @click="previewCard">{{ state.roleCardBusy ? '检查中' : '预览角色' }}</button>
      </div>
      <p v-if="localError" id="role-card-error" class="role-card-message" data-tone="warn" role="alert">{{ localError }}</p>
    </section>

    <section v-if="preview" class="role-card-preview" aria-label="角色预览">
      <div class="role-card-preview__title">
        <div><span>{{ previewFormat }}</span><strong :title="previewProfile.name">{{ compactName(previewProfile.name) }}</strong></div>
        <ShieldCheck :size="18" aria-label="已完成安全清洗" />
      </div>
      <p v-if="hasLongName(previewProfile.name)" class="role-card-full-name">{{ previewProfile.name }}</p>
      <dl>
        <div><dt>人物</dt><dd>{{ previewProfile.persona }}</dd></div>
        <div><dt>表达</dt><dd>{{ previewProfile.style }}</dd></div>
        <div><dt>开场</dt><dd>{{ previewProfile.openingLine || '沿用对话场景' }}</dd></div>
        <div><dt>强度</dt><dd>{{ previewProfile.intensity }}</dd></div>
      </dl>
      <p v-for="warning in preview.warnings || []" :key="warning" class="role-card-message" data-tone="warn">{{ warning }}</p>
      <button type="button" class="role-card-apply" :data-armed="state.roleCardArmed" :disabled="state.roleCardBusy" @click="applyCard">
        <span>{{ applyStep }}</span><strong>{{ applyLabel }}</strong>
      </button>
    </section>

    <section class="role-card-export" aria-label="导出当前角色">
      <div><span>安全导出</span><strong>只包含人物身份</strong></div>
      <div class="role-card-export__actions">
        <button type="button" :disabled="state.roleCardBusy" @click="exportCard('xiaonian')"><Download :size="13" /><span>小念 JSON</span></button>
        <button type="button" :disabled="state.roleCardBusy" @click="exportCard('sillytavern-v2')"><Download :size="13" /><span>SillyTavern V2</span></button>
      </div>
    </section>

    <p v-if="actionStatus || state.roleCardError" class="role-card-status" :data-tone="state.roleCardError ? 'warn' : 'ok'" role="status" aria-live="polite">
      {{ actionStatus || state.roleCardError }}
    </p>
  </section>
</template>
