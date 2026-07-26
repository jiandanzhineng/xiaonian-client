<template>
  <section class="wave-studio" aria-label="小念波形工作区">
    <header class="wave-head">
      <button type="button" class="icon-button" title="返回联动" aria-label="返回联动" @click="emit('close')">
        <el-icon><ArrowLeft /></el-icon>
      </button>
      <div>
        <span>WAVE LAB</span>
        <strong>波形工作区</strong>
      </div>
      <em :data-tone="trialTone">{{ trialBadge }}</em>
    </header>

    <div class="wave-filters">
      <label class="search-field">
        <el-icon><Search /></el-icon>
        <input v-model="query" placeholder="名称或节奏" @keydown.enter.prevent="loadWaveforms" />
      </label>
      <select v-model="bodyPart" aria-label="部位" @change="loadWaveforms">
        <option value="">全部部位</option>
        <option value="手臂">手臂</option>
        <option value="腿部">腿部</option>
        <option value="腹部">腹部</option>
        <option value="腰部">腰部</option>
      </select>
      <button type="button" class="icon-button" title="查找波形" aria-label="查找波形" :disabled="busy === 'search'" @click="loadWaveforms">
        <el-icon><Refresh /></el-icon>
      </button>
    </div>

    <div class="wave-stage" :data-empty="selectedWaveform ? 'false' : 'true'">
      <div class="wave-stage__head">
        <div>
          <strong>{{ selectedWaveform?.name || '等待波形' }}</strong>
          <span>{{ selectedSubtitle }}</span>
        </div>
        <small>{{ selectedWaveform?.features?.mean ?? 0 }} AVG</small>
      </div>
      <svg class="wave-chart" viewBox="0 0 320 112" role="img" :aria-label="`${selectedWaveform?.name || '波形'}曲线预览`">
        <line v-for="y in [16, 40, 64, 88]" :key="y" x1="8" :y1="y" x2="312" :y2="y" />
        <path v-if="waveAreaPath" class="wave-chart__area" :d="waveAreaPath" />
        <path v-if="waveLinePath" class="wave-chart__line" :d="waveLinePath" />
      </svg>
      <div class="wave-metrics">
        <span><em>峰值</em><strong>{{ selectedWaveform?.features?.max ?? 0 }}</strong></span>
        <span><em>起伏</em><strong>{{ selectedWaveform?.features?.movement ?? 0 }}</strong></span>
        <span><em>节拍</em><strong>{{ selectedWaveform?.features?.peakCount ?? 0 }}</strong></span>
        <span><em>时长</em><strong>{{ formatDuration(selectedWaveform?.playback?.durationMs) }}</strong></span>
      </div>
    </div>

    <div class="wave-list" role="listbox" aria-label="推荐波形">
      <button
        v-for="waveform in waveforms"
        :key="waveform.id"
        type="button"
        :data-active="selectedWaveform?.id === waveform.id ? 'true' : 'false'"
        :aria-selected="selectedWaveform?.id === waveform.id"
        @click="selectWaveform(waveform)"
      >
        <span class="mini-wave" aria-hidden="true">
          <i v-for="(bucket, index) in waveform.features?.buckets?.slice(0, 12) || []" :key="index" :style="{ height: `${Math.max(2, bucket * 2.2)}px` }"></i>
        </span>
        <strong>{{ waveform.name }}</strong>
        <em>{{ waveform.score ?? waveform.labels?.rating ?? 0 }}</em>
      </button>
      <p v-if="!waveforms.length && busy !== 'search'">没有匹配波形</p>
    </div>

    <div class="wave-tools">
      <input ref="pulseInputRef" class="visually-hidden" type="file" accept=".pulse,text/plain" @change="importPulseFile" />
      <button type="button" title="导入 DG-Lab .pulse" @click="pulseInputRef?.click()">
        <el-icon><Upload /></el-icon><span>导入</span>
      </button>
      <button type="button" title="让小念生成候选波形" @click="creatorOpen = !creatorOpen">
        <el-icon><MagicStick /></el-icon><span>生成</span>
      </button>
      <button v-if="draftUnsaved" type="button" title="保存候选波形" :disabled="busy === 'save'" @click="saveDraft">
        <el-icon><Check /></el-icon><span>保存</span>
      </button>
    </div>

    <div v-if="creatorOpen" class="wave-creator">
      <input v-model="creatorPrompt" placeholder="例如：轻缓呼吸后短促收束" @keydown.enter.prevent="generateDraft" />
      <button type="button" :disabled="busy === 'draft' || !creatorPrompt.trim()" @click="generateDraft">
        {{ busy === 'draft' ? '生成中' : '生成候选' }}
      </button>
    </div>

    <div class="wave-trial">
      <div class="trial-controls">
        <select v-model="selectedDeviceId" aria-label="试用设备" @change="invalidatePreview">
          <option value="">{{ waveformDevices.length ? '选择设备' : '未接波形设备' }}</option>
          <option v-for="device in waveformDevices" :key="device.id" :value="device.id">{{ device.name }}</option>
        </select>
        <label>
          <span>强度 {{ trialIntensity }}%</span>
          <input v-model.number="trialIntensity" type="range" min="1" max="15" step="1" @input="invalidatePreview" />
        </label>
        <div class="duration-switch" aria-label="试用时长">
          <button v-for="duration in [1000, 2000, 3000]" :key="duration" type="button" :data-active="trialDurationMs === duration" @click="setDuration(duration)">
            {{ duration / 1000 }}s
          </button>
        </div>
      </div>
      <button
        type="button"
        class="trial-button"
        :data-confirm="previewToken ? 'true' : 'false'"
        :disabled="!selectedWaveform || !selectedDeviceId || busy === 'prepare' || busy === 'execute'"
        @click="runTrialStep"
      >
        <span>{{ trialButtonEyebrow }}</span>
        <strong>{{ trialButtonText }}</strong>
      </button>
      <p v-if="trialStatus" :data-tone="trialTone">{{ trialStatus }}</p>
    </div>

    <div v-if="canRate" class="wave-feedback" aria-label="波形反馈">
      <span>这一拍</span>
      <button type="button" @click="sendFeedback('tooWeak')">偏弱</button>
      <button type="button" @click="sendFeedback('fit')">合适</button>
      <button type="button" @click="sendFeedback('tooStrong')">偏强</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ArrowLeft, Check, MagicStick, Refresh, Search, Upload } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

type Waveform = {
  id: string
  name: string
  source?: string
  samples: number[]
  features?: { mean?: number; max?: number; movement?: number; peakCount?: number; buckets?: number[] }
  playback?: { durationMs?: number; frequencyMs?: number }
  labels?: { rating?: number; bodyParts?: string[]; accessories?: string[]; moodTags?: string[] }
  safety?: { recommendedMaxIntensity?: number }
  score?: number
}

type DeviceOption = { id: string; name: string; outputCapabilities?: string[]; connected?: boolean }

const props = defineProps<{ initialDeviceId?: string }>()
const emit = defineEmits<{ close: [] }>()

const waveforms = ref<Waveform[]>([])
const selectedWaveform = ref<Waveform | null>(null)
const waveformDevices = ref<DeviceOption[]>([])
const selectedDeviceId = ref('')
const query = ref('')
const bodyPart = ref('')
const busy = ref('')
const creatorOpen = ref(false)
const creatorPrompt = ref('轻量、清晰、有呼吸感的陪伴节奏')
const draftUnsaved = ref(false)
const pulseInputRef = ref<HTMLInputElement | null>(null)
const trialIntensity = ref(8)
const trialDurationMs = ref(2000)
const previewToken = ref('')
const trialStatus = ref('')
const trialTone = ref<'idle' | 'ready' | 'ok' | 'warn'>('idle')
const lastExecution = ref<any>(null)

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error?.message || payload?.message || `请求失败（HTTP ${response.status}）`)
  return payload as T
}

function postJson<T>(url: string, body: Record<string, any>): Promise<T> {
  return fetchJson<T>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function formatDuration(value: unknown) {
  const milliseconds = Number(value) || 0
  if (!milliseconds) return '0s'
  return `${Math.round((milliseconds / 1000) * 10) / 10}s`
}

function chartPoints(samplesInput: number[] = []) {
  const samples = Array.isArray(samplesInput) ? samplesInput : []
  if (!samples.length) return []
  return samples.map((sample, index) => {
    const x = 8 + ((index / Math.max(1, samples.length - 1)) * 304)
    const y = 100 - ((Math.max(0, Math.min(100, Number(sample) || 0)) / 100) * 84)
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10]
  })
}

const plottedPoints = computed(() => chartPoints(selectedWaveform.value?.samples || []))
const waveLinePath = computed(() => plottedPoints.value.map(([x, y], index) => `${index ? 'L' : 'M'}${x},${y}`).join(' '))
const waveAreaPath = computed(() => plottedPoints.value.length ? `${waveLinePath.value} L312,104 L8,104 Z` : '')
const selectedSubtitle = computed(() => {
  const waveform = selectedWaveform.value
  if (!waveform) return '选择推荐或导入 .pulse'
  const tags = waveform.labels?.moodTags?.slice(0, 2) || []
  return tags.length ? tags.join(' · ') : (waveform.source === 'built-in-seed' ? '安全种子' : '本地波形')
})
const trialBadge = computed(() => {
  if (trialTone.value === 'ok') return '已试用'
  if (previewToken.value) return '待确认'
  return '预览优先'
})
const trialButtonEyebrow = computed(() => previewToken.value ? 'CONFIRM' : 'PREVIEW')
const trialButtonText = computed(() => {
  if (busy.value === 'prepare') return '正在准备'
  if (busy.value === 'execute') return '正在试用'
  if (!selectedDeviceId.value) return '选择波形设备'
  return previewToken.value ? `确认 ${trialIntensity.value}% · ${trialDurationMs.value / 1000}秒` : '准备低强度试用'
})
const canRate = computed(() => !!lastExecution.value && lastExecution.value?.evidence?.simulated !== true)

function invalidatePreview() {
  previewToken.value = ''
  lastExecution.value = null
  if (trialTone.value !== 'ok') {
    trialTone.value = 'idle'
    trialStatus.value = ''
  }
}

function selectWaveform(waveform: Waveform | null, unsaved = false) {
  selectedWaveform.value = waveform
  draftUnsaved.value = !!waveform && unsaved
  if (!waveform) {
    invalidatePreview()
    return
  }
  trialIntensity.value = Math.min(15, Math.max(1, Number(waveform.safety?.recommendedMaxIntensity) || 8))
  invalidatePreview()
}

async function loadWaveforms() {
  busy.value = 'search'
  try {
    const response = await postJson<{ waveforms: Waveform[] }>('/api/waveforms/search', {
      query: query.value,
      bodyPart: bodyPart.value,
      limit: 12,
    })
    waveforms.value = Array.isArray(response.waveforms) ? response.waveforms : []
    if (!selectedWaveform.value || !waveforms.value.some((item) => item.id === selectedWaveform.value?.id)) {
      selectWaveform(waveforms.value[0] || null)
    }
  } catch (error: any) {
    ElMessage.error(error?.message || '波形读取失败')
  } finally {
    busy.value = ''
  }
}

async function loadDevices() {
  try {
    const response = await fetchJson<{ devices: DeviceOption[] }>('/api/device-adapters/devices')
    waveformDevices.value = (response.devices || []).filter((device) => device.connected && device.outputCapabilities?.includes('waveform'))
    const preferred = waveformDevices.value.find((device) => device.id === props.initialDeviceId)
    selectedDeviceId.value = preferred?.id || waveformDevices.value[0]?.id || ''
  } catch (error: any) {
    trialStatus.value = error?.message || '设备能力读取失败'
    trialTone.value = 'warn'
  }
}

async function generateDraft() {
  busy.value = 'draft'
  try {
    const response = await postJson<{ waveform: Waveform }>('/api/waveforms/draft', {
      prompt: creatorPrompt.value,
      bodyPart: bodyPart.value,
      intensity: 32,
      durationMs: trialDurationMs.value,
    })
    selectWaveform(response.waveform, true)
    creatorOpen.value = false
    ElMessage.success('候选波形已生成，保存前只在本次预览中使用')
  } catch (error: any) {
    ElMessage.error(error?.message || '候选波形生成失败')
  } finally {
    busy.value = ''
  }
}

async function saveDraft() {
  if (!selectedWaveform.value) return
  busy.value = 'save'
  try {
    await postJson('/api/waveforms/import', { waveforms: [selectedWaveform.value] })
    draftUnsaved.value = false
    await loadWaveforms()
    ElMessage.success('波形已保存到本机')
  } catch (error: any) {
    ElMessage.error(error?.message || '波形保存失败')
  } finally {
    busy.value = ''
  }
}

async function importPulseFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  busy.value = 'import'
  try {
    const content = await file.text()
    const response = await postJson<{ waveform: Waveform }>('/api/waveforms/import-pulse', {
      name: file.name.replace(/\.pulse$/i, ''),
      content,
      bodyPart: bodyPart.value,
    })
    await loadWaveforms()
    selectWaveform(response.waveform)
    ElMessage.success('DG-Lab 波形已导入并完成去重')
  } catch (error: any) {
    ElMessage.error(error?.message || '波形导入失败')
  } finally {
    busy.value = ''
  }
}

function setDuration(duration: number) {
  trialDurationMs.value = duration
  invalidatePreview()
}

async function prepareTrial() {
  if (!selectedWaveform.value || !selectedDeviceId.value) return
  busy.value = 'prepare'
  try {
    const response: any = await postJson('/api/waveforms/preview', {
      waveformId: draftUnsaved.value ? undefined : selectedWaveform.value.id,
      waveform: draftUnsaved.value ? selectedWaveform.value : undefined,
      deviceId: selectedDeviceId.value,
      intensity: trialIntensity.value,
      durationMs: trialDurationMs.value,
      channel: 'A',
    })
    previewToken.value = String(response.previewToken || '')
    trialStatus.value = response.compatibility?.reason || '预览已准备'
    trialTone.value = previewToken.value ? 'ready' : 'warn'
  } catch (error: any) {
    trialStatus.value = error?.message || '波形准备失败'
    trialTone.value = 'warn'
  } finally {
    busy.value = ''
  }
}

async function executeTrial() {
  const token = previewToken.value
  previewToken.value = ''
  busy.value = 'execute'
  try {
    const response: any = await postJson('/api/waveforms/preview/execute', {
      previewToken: token,
      confirm: 'RUN_LOW_INTENSITY_WAVEFORM',
    })
    lastExecution.value = response
    const simulated = response.evidence?.simulated === true
    trialStatus.value = simulated
      ? '模拟链路已完成，没有触发真实设备。'
      : (response.evidence?.stopScheduled ? '波形已发送，硬停止已排程。' : '波形已发送。')
    trialTone.value = response.ok ? 'ok' : 'warn'
  } catch (error: any) {
    trialStatus.value = error?.message || '低强度试用失败'
    trialTone.value = 'warn'
  } finally {
    busy.value = ''
  }
}

function runTrialStep() {
  if (previewToken.value) void executeTrial()
  else void prepareTrial()
}

async function sendFeedback(outcome: 'tooWeak' | 'fit' | 'tooStrong') {
  if (!selectedWaveform.value) return
  const ratings = { tooWeak: 2.5, fit: 5, tooStrong: 2 }
  try {
    await postJson(`/api/waveforms/${encodeURIComponent(selectedWaveform.value.id)}/feedback`, {
      outcome,
      rating: ratings[outcome],
      bodyPart: bodyPart.value,
      intensity: trialIntensity.value,
    })
    lastExecution.value = null
    await loadWaveforms()
    ElMessage.success('这次反馈已用于本地推荐')
  } catch (error: any) {
    ElMessage.error(error?.message || '反馈保存失败')
  }
}

watch(selectedDeviceId, invalidatePreview)

onMounted(async () => {
  await Promise.all([loadWaveforms(), loadDevices()])
})
</script>

<style scoped>
.wave-studio {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: clamp(5px, .7svh, 8px);
  color: #17313b;
  font-family: inherit;
}
.wave-head {
  min-height: 34px;
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
}
.wave-head > div { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.wave-head span { color: #087b75; font-size: 8px; font-weight: 850; letter-spacing: .18em; }
.wave-head strong { font-size: 14px; line-height: 1.1; white-space: nowrap; }
.wave-head > em {
  min-width: 62px;
  padding: 5px 8px;
  border-radius: 999px;
  background: rgba(255,255,255,.46);
  color: #607782;
  font-size: 10px;
  font-style: normal;
  font-weight: 800;
  text-align: center;
  white-space: nowrap;
}
.wave-head > em[data-tone='ready'] { color: #9a5a00; background: rgba(230,161,58,.14); }
.wave-head > em[data-tone='ok'] { color: #087b75; background: rgba(52,199,154,.15); }
.icon-button {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid rgba(120,140,160,.14);
  border-radius: 10px;
  background: rgba(255,255,255,.46);
  color: #1f4d7a;
  cursor: pointer;
}
.wave-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 92px 30px;
  gap: 6px;
}
.search-field {
  min-width: 0;
  min-height: 30px;
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr);
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  border: 1px solid rgba(120,140,160,.15);
  border-radius: 11px;
  background: rgba(255,255,255,.48);
  color: #607782;
}
.search-field input,
.wave-filters select,
.wave-creator input,
.trial-controls select {
  min-width: 0;
  width: 100%;
  border: 0;
  outline: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 11px;
}
.wave-filters select,
.trial-controls select {
  min-height: 30px;
  padding: 0 7px;
  border: 1px solid rgba(120,140,160,.15);
  border-radius: 11px;
  background: rgba(255,255,255,.48);
}
.wave-stage {
  padding: 9px 10px 8px;
  border: 1px solid rgba(45,140,255,.14);
  border-radius: 16px;
  background: rgba(255,255,255,.36);
  overflow: hidden;
}
.wave-stage__head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.wave-stage__head div { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.wave-stage__head strong { font-size: 13px; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wave-stage__head span { color: #607782; font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wave-stage__head small { color: #087b75; font-size: 9px; font-weight: 850; white-space: nowrap; }
.wave-chart { width: 100%; height: clamp(58px, 8svh, 92px); display: block; margin-top: 2px; }
.wave-chart line { stroke: rgba(95,119,130,.12); stroke-width: 1; }
.wave-chart__area { fill: rgba(52,199,154,.12); stroke: none; }
.wave-chart__line { fill: none; stroke: #178f85; stroke-width: 2.3; stroke-linecap: round; stroke-linejoin: round; }
.wave-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
.wave-metrics span { min-width: 0; display: flex; align-items: baseline; justify-content: center; gap: 3px; }
.wave-metrics em { color: #607782; font-size: 8px; font-style: normal; white-space: nowrap; }
.wave-metrics strong { font-size: 10px; white-space: nowrap; }
.wave-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
  max-height: clamp(64px, 10svh, 86px);
  overflow: auto;
  scrollbar-width: thin;
}
.wave-list button {
  min-width: 0;
  min-height: 38px;
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) auto;
  align-items: center;
  gap: 5px;
  padding: 5px 7px;
  border: 1px solid rgba(120,140,160,.12);
  border-radius: 11px;
  background: rgba(255,255,255,.38);
  color: inherit;
  cursor: pointer;
}
.wave-list button[data-active='true'] { border-color: rgba(52,199,154,.38); background: rgba(52,199,154,.13); }
.wave-list button > strong { min-width: 0; font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wave-list button > em { color: #087b75; font-size: 9px; font-style: normal; font-weight: 800; }
.wave-list > p { grid-column: 1 / -1; margin: 12px 0; color: #607782; font-size: 11px; text-align: center; }
.mini-wave { height: 18px; display: flex; align-items: center; gap: 1px; }
.mini-wave i { width: 2px; max-height: 18px; border-radius: 2px; background: #2d8cff; opacity: .7; }
.wave-tools { display: flex; align-items: center; gap: 5px; }
.wave-tools button {
  min-height: 28px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0 9px;
  border: 1px solid rgba(120,140,160,.13);
  border-radius: 10px;
  background: rgba(255,255,255,.4);
  color: #1f4d7a;
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}
.wave-creator { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; }
.wave-creator input { min-height: 30px; padding: 0 9px; border: 1px solid rgba(120,140,160,.15); border-radius: 11px; background: rgba(255,255,255,.5); }
.wave-creator button { padding: 0 10px; border: 0; border-radius: 11px; background: #17313b; color: #fff; font: inherit; font-size: 10px; }
.wave-trial {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 116px;
  gap: 7px;
  padding: 7px;
  border: 1px solid rgba(230,161,58,.18);
  border-radius: 15px;
  background: rgba(230,161,58,.07);
}
.trial-controls { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) 86px; gap: 5px; }
.trial-controls select { grid-column: 1 / -1; }
.trial-controls label { min-width: 0; display: flex; flex-direction: column; gap: 2px; color: #607782; font-size: 9px; }
.trial-controls label span { white-space: nowrap; }
.trial-controls input[type='range'] { width: 100%; accent-color: #178f85; }
.duration-switch { align-self: end; display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; padding: 2px; border-radius: 9px; background: rgba(255,255,255,.4); }
.duration-switch button { min-width: 0; min-height: 24px; padding: 0; border: 0; border-radius: 7px; background: transparent; color: #607782; font: inherit; font-size: 9px; cursor: pointer; }
.duration-switch button[data-active='true'] { background: #fff; color: #087b75; box-shadow: 0 2px 8px rgba(31,54,66,.1); }
.trial-button {
  min-width: 0;
  min-height: 62px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 5px;
  border: 1px solid rgba(52,199,154,.28);
  border-radius: 12px;
  background: #17313b;
  color: #fff;
  cursor: pointer;
}
.trial-button[data-confirm='true'] { border-color: rgba(230,161,58,.46); background: #8b5518; }
.trial-button:disabled { opacity: .48; cursor: not-allowed; }
.trial-button span { font-size: 7px; font-weight: 850; letter-spacing: .16em; }
.trial-button strong { max-width: 100%; font-size: 10px; line-height: 1.15; white-space: normal; }
.wave-trial > p { grid-column: 1 / -1; margin: 0; color: #607782; font-size: 10px; line-height: 1.35; }
.wave-trial > p[data-tone='warn'] { color: #9a5a00; }
.wave-trial > p[data-tone='ok'] { color: #087b75; }
.wave-feedback { display: grid; grid-template-columns: auto repeat(3, 1fr); align-items: center; gap: 4px; }
.wave-feedback span { color: #607782; font-size: 9px; white-space: nowrap; }
.wave-feedback button { min-height: 26px; border: 1px solid rgba(120,140,160,.12); border-radius: 9px; background: rgba(255,255,255,.42); color: #1f4d7a; font: inherit; font-size: 9px; cursor: pointer; }
.visually-hidden { position: fixed; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
@media (prefers-color-scheme: dark) {
  .wave-studio { color: #f4fffd; }
  .icon-button,
  .search-field,
  .wave-filters select,
  .wave-stage,
  .wave-list button,
  .wave-tools button,
  .wave-creator input,
  .trial-controls select,
  .duration-switch,
  .wave-feedback button { color: #f4fffd; border-color: rgba(202,255,246,.1); background: rgba(255,255,255,.055); }
  .trial-button { background: #e7faf6; color: #102e36; }
  .duration-switch button[data-active='true'] { background: rgba(52,199,154,.18); color: #8de7d2; }
}
@media (max-width: 420px) {
  .wave-filters { grid-template-columns: minmax(0, 1fr) 84px 30px; }
  .wave-list { grid-template-columns: 1fr; }
  .wave-trial { grid-template-columns: minmax(0, 1fr) 104px; }
}
</style>
