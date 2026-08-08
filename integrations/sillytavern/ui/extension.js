import { getContext, extension_settings } from '../../../extensions.js';
import { extension_prompt_roles, extension_prompt_types, getRequestHeaders, setExtensionPrompt } from '../../../../script.js';
import { saveSettingsDebounced } from '../../../../script.js';
import { escapeHtml } from './sanitize.mjs';
import { deviceId, online, selectDevice, supports } from './device-selection.mjs';

const PLUGIN_URL = '/api/plugins/st-iot-bridge';
const HUD_ID = 'st-iot-bridge-hud';
const PROMPT_ID = 'xiaonian-device-tools';
const SETTINGS_KEY = 'xiaonianBridge';
const POLL_MS = 3000;
const INTERACTION_RENDER_HOLD_MS = 5000;
const REPORT_DELAY_PRESETS = [250, 1000, 5000];
const TOOLS_TABS = [
    ['safety', '安全'],
    ['control', '控制'],
    ['channels', '试运行'],
    ['ycy', 'YCY'],
    ['dglab', 'DG-Lab'],
    ['display', '显示'],
    ['logs', '记录'],
];
const YCY_SAMPLE_RECORDING = `{
  "name": "YCY 酒馆安全预览",
  "channels": ["A"],
  "events": [
    { "atMs": 0, "channel": "A", "speedRaw": 6, "durationMs": 400 },
    { "atMs": 450, "channel": "A", "speedRaw": 0 },
    { "atMs": 650, "channel": "A", "mode": 2, "durationMs": 350 },
    { "atMs": 1100, "channel": "A", "mode": 0 }
  ]
}`;
const DGLAB_SAMPLE_PULSE = `{
  "name": "DG-Lab 酒馆安全预览",
  "channel": "A",
  "durationMs": 1200,
  "frequency": 32,
  "samples": [0, 12, 18, 0]
}`;
const DGLAB_PULSE_FIELDS = new Set([
    'id', 'name', 'channel', 'frames', 'waveform', 'samples', 'data',
    'durationMs', 'frequency', 'frequencyHz', 'version', 'tags', 'source',
]);

const state = {
    status: {},
    devices: [],
    logs: [],
    selectedId: '',
    collapsed: false,
    settingsOpen: false,
    activePanel: 'safety',
    loading: false,
    commandBusy: false,
    stopBusy: false,
    safetyDraft: {},
    notice: '',
    noticeTone: 'muted',
    monitor: null,
    monitorId: '',
    monitorState: {},
    monitorPhase: 'idle',
    monitorUpdatedAt: null,
    gameContext: {},
    fallbackOpen: true,
    ycyMappings: {},
    ycyRecordingText: YCY_SAMPLE_RECORDING,
    ycyImport: null,
    ycyPlayback: null,
    ycyArmed: false,
    ycySelectedId: '',
    dglabPulseText: DGLAB_SAMPLE_PULSE,
    dglabImport: null,
    dglabPlayback: null,
    dglabArmed: false,
    dglabSelectedId: '',
    interactionActive: false,
    selectInteracting: false,
    interactionStartedAt: 0,
};

let pollTimer = null;
let initialized = false;

const TOUR_STEPS = Object.freeze([
    { selector: `#${HUD_ID} .st-iot-hud-collapse`, title: '设备状态面板', content: '这里汇总连接、安全与实时输出状态，点击标题可展开或收起。' },
    { selector: `#${HUD_ID} .st-iot-hud-actions`, title: '通道与总控', content: '震动、电击和总控位于这里；停止与安全状态始终优先。', expandHud: true },
    { selector: `#${HUD_ID} [data-action="toggle-tools"]`, title: '管理与调整', content: '展开后可以查看安全限制、控制模式、试运行、显示和记录。', expandHud: true, openTools: true },
    { selector: `#${HUD_ID} [data-tools-tab="safety"]`, title: '安全限制', content: '先确认强度、电压、单次时长与冷却上限，再开始设备输出。', expandHud: true, panel: 'safety' },
    { selector: `#${HUD_ID} [data-tools-tab="control"]`, title: '控制模式', content: '这里切换 AI 主动或被动，并调整当前设备的状态上报频率。', expandHud: true, panel: 'control' },
    { selector: `#${HUD_ID} [data-tools-tab="channels"]`, title: '低强度试运行', content: '正式联动前可在这里做短时测试，并随时停止单个通道或全部设备。', expandHud: true, panel: 'channels' },
    { selector: `#${HUD_ID} [data-tools-tab="ycy"]`, title: 'YCY 录制回放', content: '这里接入第一方 YCY/Yokonex 录制，先导入预览，再二次确认播放。真实连接仍由小念与主客户端负责。', expandHud: true, panel: 'ycy' },
    { selector: `#${HUD_ID} [data-tools-tab="dglab"]`, title: 'DG-Lab pulse 回放', content: '这里预览 DG-Lab pulse JSON，再二次确认播放。真实连接与设备发现仍由小念主客户端负责。', expandHud: true, panel: 'dglab' },
    { selector: `#${HUD_ID} [data-tools-tab="display"]`, title: '显示设置', content: '调整面板停靠位置和透明度，偏好只影响当前酒馆 HUD。', expandHud: true, panel: 'display' },
    { selector: `#${HUD_ID} [data-tools-tab="logs"]`, title: '操作记录', content: '最近动作和诊断导出位于这里，便于核对失败与停止结果。', expandHud: true, panel: 'logs' },
    { selector: `#${HUD_ID} .st-iot-hud-collapse`, title: '引导完成', content: '需要复习时，再点右上角的新手引导按钮。' },
]);

const tourState = {
    active: false,
    stepIndex: 0,
    generation: 0,
    overlay: null,
    tooltip: null,
    highlight: null,
    restore: null,
};

function clearTourHighlight() {
    tourState.highlight?.classList?.remove('st-iot-tour-highlight');
    tourState.highlight = null;
}

function prepareTourStep(step) {
    let changed = false;
    if (step.expandHud && state.collapsed) {
        state.collapsed = false;
        changed = true;
    }
    if ((step.openTools || step.panel) && !state.settingsOpen) {
        state.settingsOpen = true;
        changed = true;
    }
    if (step.panel && state.activePanel !== step.panel) {
        state.activePanel = step.panel;
        changed = true;
    }
    if (changed) render();
}

function handleTourAction(event) {
    const action = event.target?.closest?.('[data-tour-action]')?.dataset?.tourAction;
    if (action === 'next') showTourStep(tourState.stepIndex + 1);
    else if (action === 'prev') showTourStep(tourState.stepIndex - 1);
    else if (action === 'end') endTour();
}

function showTourStep(index) {
    if (!tourState.active) return;
    if (index < 0 || index >= TOUR_STEPS.length) {
        endTour();
        return;
    }
    const step = TOUR_STEPS[index];
    const generation = ++tourState.generation;
    tourState.stepIndex = index;
    clearTourHighlight();
    prepareTourStep(step);
    window.setTimeout(() => {
        if (!tourState.active || tourState.generation !== generation) return;
        const element = document.querySelector(step.selector);
        if (!element) {
            showTourStep(index + 1);
            return;
        }
        element.classList.add('st-iot-tour-highlight');
        tourState.highlight = element;
        element.scrollIntoView?.({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        window.setTimeout(() => {
            if (!tourState.active || tourState.generation !== generation) return;
            const rect = element.getBoundingClientRect();
            const viewportWidth = Number(window.innerWidth) || 1280;
            const viewportHeight = Number(window.innerHeight) || 900;
            const top = Math.max(0, rect.top);
            const bottom = Math.min(viewportHeight, Math.max(top, rect.bottom));
            const left = Math.max(0, rect.left);
            const right = Math.min(viewportWidth, Math.max(left, rect.right));
            tourState.overlay.innerHTML = `
                <div class="st-iot-tour-mask" style="position:absolute;top:0;left:0;right:0;height:${top}px"></div>
                <div class="st-iot-tour-mask" style="position:absolute;top:${bottom}px;left:0;right:0;bottom:0"></div>
                <div class="st-iot-tour-mask" style="position:absolute;top:${top}px;left:0;width:${left}px;height:${Math.max(0, bottom - top)}px"></div>
                <div class="st-iot-tour-mask" style="position:absolute;top:${top}px;left:${right}px;right:0;height:${Math.max(0, bottom - top)}px"></div>`;
            tourState.tooltip.innerHTML = `
                <div class="st-iot-tour-tooltip-header"><span class="st-iot-tour-tooltip-step">${index + 1} / ${TOUR_STEPS.length}</span><button type="button" class="st-iot-tour-tooltip-close" data-tour-action="end" aria-label="结束引导">×</button></div>
                <div class="st-iot-tour-tooltip-title">${escapeHtml(step.title)}</div>
                <div class="st-iot-tour-tooltip-content">${escapeHtml(step.content)}</div>
                <div class="st-iot-tour-tooltip-actions"><button type="button" class="st-iot-tour-btn" data-tour-action="prev" ${index === 0 ? 'disabled' : ''}>上一步</button><button type="button" class="st-iot-tour-btn st-iot-tour-btn-primary" data-tour-action="next">${index === TOUR_STEPS.length - 1 ? '完成' : '下一步'}</button></div>`;
            const tooltipRect = tourState.tooltip.getBoundingClientRect();
            const tooltipWidth = tooltipRect.width || 320;
            const tooltipHeight = tooltipRect.height || 180;
            const tooltipTop = viewportHeight - bottom >= tooltipHeight + 12
                ? bottom + 8
                : Math.max(12, top - tooltipHeight - 8);
            const tooltipLeft = Math.max(12, Math.min(left, viewportWidth - tooltipWidth - 12));
            tourState.tooltip.style.top = `${tooltipTop}px`;
            tourState.tooltip.style.left = `${tooltipLeft}px`;
            tourState.tooltip.classList.add('st-iot-tour-tooltip-visible');
        }, 300);
    }, 0);
}

function startTour() {
    if (tourState.active) return;
    tourState.active = true;
    tourState.restore = {
        collapsed: state.collapsed,
        settingsOpen: state.settingsOpen,
        activePanel: state.activePanel,
    };
    tourState.overlay = document.createElement('div');
    tourState.overlay.className = 'st-iot-tour-overlay';
    tourState.tooltip = document.createElement('div');
    tourState.tooltip.className = 'st-iot-tour-tooltip';
    tourState.tooltip.addEventListener('click', handleTourAction);
    document.body.appendChild(tourState.overlay);
    document.body.appendChild(tourState.tooltip);
    showTourStep(0);
}

function endTour() {
    if (!tourState.active) return;
    tourState.active = false;
    tourState.generation += 1;
    clearTourHighlight();
    tourState.tooltip?.remove();
    tourState.overlay?.remove();
    tourState.tooltip = null;
    tourState.overlay = null;
    const restore = tourState.restore;
    tourState.restore = null;
    if (restore) {
        state.collapsed = restore.collapsed;
        state.settingsOpen = restore.settingsOpen;
        state.activePanel = restore.activePanel;
        render();
    }
}

function preferences() {
    const current = extension_settings[SETTINGS_KEY];
    if (current && typeof current === 'object') return current;
    extension_settings[SETTINGS_KEY] = { selectedId: '', dock: 'right', opacity: 94 };
    return extension_settings[SETTINGS_KEY];
}

function isCompactHudViewport() {
    return (Number(window.innerWidth) || 1280) <= 1180
        || (Number(window.innerHeight) || 900) <= 820;
}

function applyCollapsedPreference(saved = preferences()) {
    state.collapsed = typeof saved.collapsed === 'boolean'
        ? saved.collapsed
        : isCompactHudViewport();
    return state.collapsed;
}

function persistPreferences(patch = {}) {
    const current = preferences();
    extension_settings[SETTINGS_KEY] = {
        ...current,
        selectedId: state.selectedId,
        dock: current.dock === 'left' ? 'left' : 'right',
        opacity: Math.max(72, Math.min(100, Number(current.opacity) || 94)),
        ...patch,
    };
    saveSettingsDebounced();
}

function sourceHeaders(source = 'sillytavern-hud', extra = {}) {
    return { ...getRequestHeaders(), ...extra, 'X-ST-Source': source };
}

async function request(path, options = {}) {
    const response = await fetch(`${PLUGIN_URL}${path}`, options);
    const text = await response.text();
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch (_) { payload = { ok: false, error: text }; }
    if (!response.ok) {
        const error = new Error(payload?.error?.message || payload?.error || `请求失败 (${response.status})`);
        error.code = payload?.error?.code || payload?.code || 'REQUEST_FAILED';
        error.status = response.status;
        throw error;
    }
    return payload;
}

function selectedDevice(capability = '') {
    return selectDevice(state.devices, {
        selectedId: state.selectedId,
        defaultDeviceId: state.status.defaultDeviceId,
        capability,
    });
}

function displayedDevice() {
    if (state.selectedId) {
        const selected = state.devices.find((device) => deviceId(device) === state.selectedId);
        if (selected) return selected;
    }
    return selectedDevice();
}

function resolveToolDevice(explicitId, capability = '') {
    if (explicitId) return explicitId;
    const resolved = deviceId(selectedDevice(capability));
    if (!resolved) throw new Error('请先选择一台在线且支持该能力的设备');
    return resolved;
}

function resolveLegacyToolDevice(explicitId, deviceType = '', capability = '') {
    if (explicitId) return explicitId;
    const normalizedType = String(deviceType || '').trim().toLowerCase();
    const rawCapability = String(capability || '').trim().toLowerCase();
    const normalizedCapability = ({ vibe: 'strength', power: 'strength', voltage: 'shock' })[rawCapability] || rawCapability;
    const candidates = state.devices.filter((device) => (
        online(device)
        && (!normalizedType || String(device.type || device.deviceType || '').trim().toLowerCase() === normalizedType)
        && (!normalizedCapability || supports(device, normalizedCapability))
    ));
    const preferredIds = [state.selectedId, state.status.defaultDeviceId].filter(Boolean);
    const target = preferredIds.map((id) => candidates.find((device) => deviceId(device) === id)).find(Boolean)
        || candidates[0];
    const resolved = deviceId(target);
    if (!resolved) throw new Error('没有在线且匹配旧版触发参数的设备');
    return resolved;
}

function outputState(device) {
    const base = { ...(device?.data || {}), ...(device?.state || {}) };
    if (deviceId(device) === state.monitorId) Object.assign(base, state.monitorState || {});
    return base;
}

function numericOrNull(value) {
    if (value === undefined || value === null || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

function formatNumber(value, unit = '') {
    if (unit === 'kPa') return value.toFixed(1);
    if (unit === 'V' || unit === 'ms' || Number.isInteger(value)) return String(Math.round(value));
    return value.toFixed(Math.abs(value) < 10 ? 2 : 1);
}

function metricPercent(value, max) {
    return Math.max(0, Math.min(100, value / Math.max(1, max) * 100));
}

function metric(key, label, rawValue, unit, max, activeTone = '') {
    const value = numericOrNull(rawValue);
    if (value === null) return null;
    const safe = Math.max(0, value);
    const percent = metricPercent(safe, max);
    let tone = safe > 0 ? (activeTone || 'ok') : 'muted';
    if (!activeTone && percent >= 90) tone = 'danger';
    else if (!activeTone && percent >= 70) tone = 'warn';
    return {
        key,
        label,
        percent,
        tone,
        value: unit.startsWith('/') ? `${Math.round(value)}${unit}` : `${formatNumber(value, unit)}${unit ? ` ${unit}` : ''}`,
    };
}

function liveMetrics(device) {
    const data = outputState(device);
    const sensors = [
        metric('pressure', '气压', data.pressure, 'kPa', 100),
        metric('pressure1', '踮脚', data.pressure1, 'kPa', 100),
    ].filter(Boolean);
    const outputs = [];
    const strength = metric('strength', '震动', data.strength ?? data.power ?? data.value, '/255', 255, 'ok');
    if (strength) outputs.push(strength);
    const shockActive = numericOrNull(data.shock) === 1;
    const voltage = numericOrNull(data.voltage ?? data.shockVoltage);
    if (shockActive || voltage !== null) {
        const safeVoltage = Math.max(0, voltage ?? 0);
        outputs.push({
            key: 'shock',
            label: '电击',
            value: shockActive && voltage === null ? '进行中' : `${formatNumber(safeVoltage, 'V')} V`,
            percent: shockActive && voltage === null ? 100 : metricPercent(safeVoltage, 100),
            tone: shockActive || safeVoltage > 0 ? 'danger' : 'muted',
        });
    }
    return { sensors, outputs };
}

function setNotice(message = '', tone = 'muted') {
    state.notice = message;
    state.noticeTone = tone;
    render();
}

function formatTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleTimeString('zh-CN', { hour12: false });
}

function deviceLabel(device) {
    return String(device?.nickname || device?.name || deviceId(device) || '未选择设备');
}

function capabilityLabel(capability) {
    const labels = {
        shock: '电击', strength: '震动', vibe: '震动', reporting: '上报频率',
        sphincterPressure: '括约压力', tiptoePressure: '踮脚压力', distance: '距离',
        buttonInput: '按钮输入', weight: '重量', lock: '锁控',
    };
    return labels[capability] || capability;
}

function deviceCapabilities(device) {
    return [...new Set([...(device?.capabilities || []), ...(device?.bridgeCapabilities || [])])];
}

function recordingEvents(recording = {}) {
    return Array.isArray(recording.events) ? recording.events : Array.isArray(recording.steps) ? recording.steps : [];
}

function parseYcyRecordingText() {
    const parsed = JSON.parse(state.ycyRecordingText || '{}');
    const recording = Array.isArray(parsed)
        ? { events: parsed }
        : (parsed?.recording && typeof parsed.recording === 'object' && !Array.isArray(parsed.recording) ? parsed.recording : parsed);
    if (!recording || typeof recording !== 'object' || Array.isArray(recording)) throw new Error('YCY 录制必须是 JSON 对象或事件数组');
    if (recordingEvents(recording).length < 2) throw new Error('YCY 录制至少需要 2 个事件');
    return recording;
}

function formatYcyDuration(durationMs) {
    const ms = Math.max(0, Math.round(Number(durationMs) || 0));
    if (ms >= 60000) return `${Math.round(ms / 6000) / 10} 分`;
    return `${Math.round(ms / 100) / 10} 秒`;
}

function ycyRecordingSummary(recording = {}) {
    const events = recordingEvents(recording);
    const channels = [...new Set([
        ...(Array.isArray(recording.channels) ? recording.channels : []),
        ...events.map((event) => event?.channel),
    ].map((value) => String(value || '').trim()).filter(Boolean))];
    const durationMs = Number(recording.durationMs) || Math.max(500, ...events.map((event) => Number(event?.atMs) || 0));
    return {
        name: String(recording.name || '未命名 YCY 录制').trim(),
        eventCount: events.length,
        channels,
        durationLabel: formatYcyDuration(durationMs),
    };
}

function ycyReplayCapabilities(plan = {}) {
    const actions = Array.isArray(plan.actions) ? plan.actions : [];
    const capabilities = [...new Set(actions.map((action) => String(action?.capability || '').trim()).filter(Boolean))]
        .filter((capability) => ['ycy.speed', 'ycy.mode'].includes(capability));
    return capabilities.length ? capabilities : ['ycy.speed'];
}

function ycyPlanSummary(plan = {}) {
    const actions = Array.isArray(plan.actions) ? plan.actions : [];
    const channels = [...new Set(actions.map((action) => String(action?.channel || '').trim()).filter(Boolean))];
    return {
        actionCount: Math.max(actions.length, Math.round(Number(plan.actionCount) || 0)),
        channels,
        capabilityLabels: ycyReplayCapabilities(plan).map((capability) => capability === 'ycy.mode' ? '模式' : '速度'),
        durationLabel: formatYcyDuration(plan.durationMs),
    };
}

function ycyDevices() {
    return state.devices.filter((device) => online(device) && (supports(device, 'ycy.speed') || supports(device, 'ycy.mode')));
}

function selectedYcyDevice() {
    const devices = ycyDevices();
    if (!devices.length) return null;
    const preferredIds = [state.ycySelectedId, state.selectedId, state.status.defaultDeviceId].filter(Boolean);
    return preferredIds.map((id) => devices.find((device) => deviceId(device) === id)).find(Boolean) || devices[0];
}

function formatYcyPauseRemaining(remainingMs) {
    const boundedMs = Math.max(0, Math.min(60000, Math.round(Number(remainingMs) || 0)));
    if (boundedMs <= 0) return '状态确认中';
    if (boundedMs < 60000) return `${Math.max(1, Math.ceil(boundedMs / 1000))} 秒`;
    return '1 分钟';
}

function ycyPauseView() {
    const pause = state.status?.ycyPause || {};
    return {
        paused: pause.paused === true,
        remainingLabel: formatYcyPauseRemaining(pause.remainingMs),
    };
}

function ycyReplayBlocker(target = selectedYcyDevice()) {
    const status = state.status || {};
    if (!state.ycyImport?.recording?.id) return '请先导入 YCY 录制';
    if (!target) return '没有在线 YCY/Yokonex 设备';
    if (status.gatewayReachable === false) return '主客户端离线';
    if (status.configuredEnabled !== true || status.safetyConsentAccepted !== true) return '设备总控未确认';
    if (status.ycyEnabled !== true) return 'YCY/Yokonex 通道已关闭';
    if (ycyPauseView().paused) return 'YCY/Yokonex 定时暂停中';
    if (status.watchdog?.state === 'blocked') return '安全保护已锁定';
    const missing = ycyReplayCapabilities(state.ycyImport?.compiledReplay || {}).find((capability) => !supports(target, capability));
    if (missing) return `设备不支持${missing === 'ycy.mode' ? '模式' : '速度'}回放`;
    return '';
}

function objectValue(value) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function dglabSampleRows(source = {}) {
    const waveform = objectValue(source.waveform) || {};
    const rows = source.samples ?? source.data ?? waveform.samples;
    return Array.isArray(rows) ? rows : [];
}

function parseDglabPulseText() {
    const parsed = JSON.parse(state.dglabPulseText || '{}');
    const envelope = objectValue(parsed?.pulse) ? parsed : null;
    if (envelope) {
        const unknownEnvelope = Object.keys(envelope).filter((field) => field !== 'pulse');
        if (unknownEnvelope.length) throw new Error(`DG-Lab pulse 包含不支持的字段：${unknownEnvelope.join(', ')}`);
    }
    const pulse = Array.isArray(parsed)
        ? { samples: parsed }
        : objectValue(envelope?.pulse) || objectValue(parsed);
    if (!pulse) throw new Error('DG-Lab pulse 必须是 JSON 对象或采样数组');
    const unknown = Object.keys(pulse).filter((field) => !DGLAB_PULSE_FIELDS.has(field));
    if (unknown.length) throw new Error(`DG-Lab pulse 包含不支持的字段：${unknown.join(', ')}`);
    if (pulse.frames !== undefined) {
        if (!Array.isArray(pulse.frames) || pulse.frames.length < 1) throw new Error('DG-Lab pulse 至少需要 1 个 frame');
    } else if (dglabSampleRows(pulse).length < 2) {
        throw new Error('DG-Lab pulse 至少需要 2 个采样或 1 个 frame');
    }
    return JSON.parse(JSON.stringify(pulse));
}

function dglabPulseSummary(pulse = {}) {
    const frames = Array.isArray(pulse.frames) ? pulse.frames : [];
    const samples = dglabSampleRows(pulse);
    const durationMs = Number(pulse.durationMs) || Math.max(500, (frames.length || samples.length || 1) * 100);
    return {
        name: String(pulse.name || '未命名 DG-Lab pulse').trim(),
        channel: String(pulse.channel || 'A').trim().toUpperCase(),
        frameCount: frames.length || samples.length,
        durationLabel: formatYcyDuration(durationMs),
    };
}

function dglabReplayCapabilities(plan = {}) {
    const actions = Array.isArray(plan.actions) ? plan.actions : [];
    const capabilities = [...new Set(actions.map((action) => String(action?.capability || '').trim()).filter(Boolean))]
        .filter((capability) => capability === 'dglab.pulse');
    return capabilities.length ? capabilities : ['dglab.pulse'];
}

function dglabPlanSummary(plan = {}) {
    const actions = Array.isArray(plan.actions) ? plan.actions : [];
    const channels = [...new Set(actions.map((action) => String(action?.channel || '').trim()).filter(Boolean))];
    return {
        actionCount: Math.max(actions.length, Math.round(Number(plan.actionCount) || 0)),
        frameCount: Math.max(0, Math.round(Number(plan.frameCount) || 0)),
        channels,
        capabilityLabels: dglabReplayCapabilities(plan).map(() => 'Pulse'),
        durationLabel: formatYcyDuration(plan.durationMs),
    };
}

function dglabDevices() {
    return state.devices.filter((device) => online(device) && supports(device, 'dglab.pulse'));
}

function selectedDglabDevice() {
    const devices = dglabDevices();
    if (!devices.length) return null;
    const preferredIds = [state.dglabSelectedId, state.selectedId, state.status.defaultDeviceId].filter(Boolean);
    return preferredIds.map((id) => devices.find((device) => deviceId(device) === id)).find(Boolean) || devices[0];
}

function dglabReplayBlocker(target = selectedDglabDevice()) {
    const status = state.status || {};
    if (!state.dglabImport?.pulse) return '请先预览 DG-Lab pulse';
    if (!target) return '没有在线 DG-Lab 设备';
    if (status.gatewayReachable === false) return '主客户端离线';
    if (status.configuredEnabled !== true || status.safetyConsentAccepted !== true) return '设备总控未确认';
    if (status.dglabEnabled !== true) return 'DG-Lab 通道已关闭';
    if (status.watchdog?.state === 'blocked') return '安全保护已锁定';
    const missing = dglabReplayCapabilities(state.dglabImport?.compiledReplay || {}).find((capability) => !supports(target, capability));
    if (missing) return '设备不支持 pulse 回放';
    return '';
}

function watchdogView(status) {
    const watchdog = status.watchdog || {};
    if (watchdog.state === 'active' && watchdog.valid !== false) return { tone: 'ok', label: '保护中', detail: '主客户端安全倒计时有效' };
    if (watchdog.state === 'blocked') return { tone: 'danger', label: '已锁定', detail: '安全保护已阻止新的设备输出' };
    if (!status.gatewayReachable) return { tone: 'danger', label: '主客户端离线', detail: '等待小念主客户端恢复连接' };
    return { tone: 'warn', label: '待机', detail: '首次输出时会建立安全倒计时' };
}

function logTitle(entry) {
    const labels = { output: '设备输出', stop: '停止通道', 'stop-all': '全部停止', 'auto-stop': '自动停止', 'watchdog-blocked': '安全保护', 'automation-pause': '自动控制暂停', 'automation-resume': '自动控制恢复' };
    return labels[entry?.kind] || entry?.title || entry?.action || '桥接动作';
}

function logNote(entry) {
    const parts = [];
    if (entry?.deviceId) parts.push(entry.deviceId);
    if (entry?.capability) parts.push(capabilityLabel(entry.capability));
    if (entry?.value !== undefined) parts.push(`数值 ${entry.value}`);
    if (entry?.durationMs !== undefined) parts.push(`${entry.durationMs}ms`);
    if (entry?.reason) parts.push(entry.reason);
    if (entry?.error) parts.push(entry.error);
    if (!parts.length) parts.push(entry?.ok === false ? '操作未完成' : '操作已记录');
    return parts.join(' · ');
}

function clampSetting(value, fallback, min, max) {
    const parsed = numericOrNull(value);
    return Math.max(min, Math.min(max, Math.round(parsed ?? fallback)));
}

function settingRow(label, note, key, min, max, value, suffix = '', step = 1, accent = '#83a8ff', accentStrong = '#6cf0c2') {
    const safe = clampSetting(value, min, min, max);
    const fill = (safe - min) / Math.max(1, max - min) * 100;
    return `<label class="st-iot-hud-safety-slider" title="${escapeHtml(note)}">
        <span>${escapeHtml(label)} <output data-value-for="${escapeHtml(key)}">${escapeHtml(safe)}${escapeHtml(suffix)}</output></span>
        <input class="interactable" type="range" min="${min}" max="${max}" step="${step}" value="${safe}" data-setting="${escapeHtml(key)}" data-unit="${escapeHtml(suffix)}" style="--range-fill:${fill}%;--range-accent:${accent};--range-accent-strong:${accentStrong}" ${state.commandBusy || state.stopBusy ? 'disabled' : ''}>
    </label>`;
}

function outputMetrics(target) {
    const data = outputState(target);
    if (supports(target, 'ycy.speed') || supports(target, 'ycy.mode')) {
        const speeds = data.speedPercents && typeof data.speedPercents === 'object' ? data.speedPercents : {};
        const rawSpeeds = data.speeds && typeof data.speeds === 'object' ? data.speeds : {};
        const modes = data.modes && typeof data.modes === 'object' ? data.modes : {};
        const speedPercent = Math.max(0, ...Object.values(speeds).map((value) => Number(value) || 0));
        const speedRaw = Math.max(0, ...Object.values(rawSpeeds).map((value) => Number(value) || 0));
        const mode = Math.max(0, ...Object.values(modes).map((value) => Number(value) || 0));
        return [
            { key: 'ycy-speed', label: '速度', value: speedRaw > 0 ? `${Math.round(speedRaw)}/40` : '0/40', percent: Math.max(speedPercent, metricPercent(speedRaw, 40)), tone: speedRaw > 0 || speedPercent > 0 ? 'accent' : 'muted' },
            { key: 'ycy-mode', label: '模式', value: mode > 0 ? `模式 ${Math.round(mode)}` : '0', percent: metricPercent(mode, 7), tone: mode > 0 ? 'ok' : 'muted' },
        ];
    }
    const strength = Math.max(0, numericOrNull(data.strength ?? data.power ?? data.value) ?? 0);
    const voltage = Math.max(0, numericOrNull(data.voltage ?? data.shockVoltage) ?? 0);
    const shockActive = numericOrNull(data.shock) === 1 || voltage > 0;
    return [
        { key: 'strength', label: '震动', value: `${Math.round(strength)}/255`, percent: metricPercent(strength, 255), tone: strength > 0 ? 'accent' : 'muted' },
        { key: 'shock', label: '电击', value: voltage > 0 ? `${Math.round(voltage)}V` : (shockActive ? '进行中' : '0V'), percent: shockActive ? Math.max(metricPercent(voltage, 100), 8) : 0, tone: shockActive ? 'danger' : 'muted' },
    ];
}

function renderRailRows(items, kind) {
    if (!items.length) return '<div class="st-iot-hud-empty">当前设备暂无感应输入。</div>';
    return items.map((item) => `<div class="st-iot-hud-${kind}-row" data-${kind}-kind="${escapeHtml(item.key)}" data-tone="${escapeHtml(item.tone === 'ok' ? 'accent' : item.tone)}">
        <span class="st-iot-hud-rail-meta"><span class="st-iot-hud-${kind}-label">${escapeHtml(item.label)}</span><strong class="st-iot-hud-${kind}-value">${escapeHtml(item.value)}</strong></span>
        <span class="st-iot-hud-${kind}-track" role="meter" aria-label="${escapeHtml(`${item.label} ${item.value}`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${item.percent.toFixed(1)}">
            <span class="st-iot-hud-${kind}-fill" style="transform:scaleX(${(item.percent / 100).toFixed(4)})"></span><strong class="st-iot-hud-rail-percent">${item.percent.toFixed(0)}%</strong>
        </span>
    </div>`).join('');
}

function renderInputStatus(target) {
    const sensors = liveMetrics(target).sensors;
    return `<div class="st-iot-hud-input"><div class="st-iot-hud-input-rails">${renderRailRows(sensors, 'input')}</div></div>`;
}

function renderOutputStatus(target) {
    return `<div class="st-iot-hud-output">${renderRailRows(outputMetrics(target), 'output')}</div>`;
}

function connectionView(status, target) {
    if (!status.gatewayReachable) return { tone: 'danger', label: '设备服务离线', detail: status.lastError || '等待小念主客户端恢复连接' };
    if (!target) return { tone: 'warn', label: '未接入设备', detail: '当前没有可用设备' };
    if (!online(target)) return { tone: 'warn', label: '设备未就绪', detail: `${deviceLabel(target)} 当前离线` };
    if (state.monitorPhase === 'connected') return { tone: 'ok', label: '设备在线', detail: '实时链路已连接' };
    return { tone: 'warn', label: '设备在线', detail: '实时链路正在连接' };
}

function renderDevicePicker(status, target) {
    const selectedExists = !state.selectedId || state.devices.some((device) => deviceId(device) === state.selectedId);
    const options = state.devices.map((device) => `<option value="${escapeHtml(deviceId(device))}" ${deviceId(device) === state.selectedId ? 'selected' : ''}>${escapeHtml(deviceLabel(device))}${online(device) ? '' : ' · 离线'}</option>`).join('');
    const view = connectionView(status, target);
    const data = outputState(target);
    const battery = numericOrNull(data.battery ?? data.battery_level);
    const reportDelay = numericOrNull(data.report_delay_ms ?? data.reportDelayMs);
    const suffix = [state.monitorPhase === 'connected' ? '实时' : '', reportDelay ? `${Math.round(reportDelay)}ms` : '', battery !== null ? `${Math.max(0, Math.min(100, Math.round(battery)))}%` : ''].filter(Boolean).join(' · ');
    const compactStatusLabel = view.tone === 'danger'
        ? '离线'
        : state.monitorPhase === 'connected'
            ? '实时'
            : view.tone === 'warn'
                ? '待机'
                : view.label;
    const statusLabel = isCompactHudViewport() ? compactStatusLabel : (suffix || view.label);
    return `<label class="st-iot-hud-device-picker" title="${escapeHtml(target ? `${deviceLabel(target)} · ${deviceId(target)}` : '当前没有可用设备')}">
        <i class="fa-solid fa-plug" aria-hidden="true"></i>
        <select class="interactable" data-setting="default-device" data-action="select-device" aria-label="当前设备">
            <option value="" ${state.selectedId ? '' : 'selected'}>自动选择设备</option>
            ${selectedExists ? '' : `<option value="${escapeHtml(state.selectedId)}" selected>固定设备未发现</option>`}${options}
        </select>
    </label><span class="st-iot-hud-link-state" data-tone="${escapeHtml(view.tone)}" title="${escapeHtml(`${view.detail}${suffix ? `；${suffix}` : ''}`)}"><span class="st-iot-hud-status-dot" aria-hidden="true"></span><strong>${escapeHtml(statusLabel)}</strong></span>`;
}

function renderRuntime(status, target) {
    const data = outputState(target);
    const reportDelay = numericOrNull(data.report_delay_ms ?? data.reportDelayMs);
    const battery = numericOrNull(data.battery ?? data.battery_level);
    const batteryPercent = battery === null ? null : Math.max(0, Math.min(100, Math.round(battery)));
    const watchdog = watchdogView(status);
    return `<div class="st-iot-hud-runtime-main">${renderDevicePicker(status, target)}</div>
        <div class="st-iot-hud-runtime-telemetry">
            <span class="st-iot-hud-runtime-chip" data-tone="${escapeHtml(watchdog.tone)}" title="${escapeHtml(watchdog.detail)}"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i><strong>${escapeHtml(watchdog.label)}</strong></span>
            ${batteryPercent === null ? '' : `<span class="st-iot-hud-runtime-chip" data-kind="battery" title="设备电量"><span class="st-iot-hud-battery" aria-hidden="true"><i style="width:${batteryPercent}%"></i></span><strong>${batteryPercent}%</strong></span>`}
            ${reportDelay === null ? '' : `<span class="st-iot-hud-runtime-chip" title="设备上报间隔"><i class="fa-solid fa-gauge-high" aria-hidden="true"></i><strong>${Math.round(reportDelay)}ms</strong></span>`}
        </div>
        <div class="st-iot-hud-runtime-actions">
            <button type="button" class="st-iot-hud-icon-btn interactable" data-action="help" title="新手引导" aria-label="新手引导"><i class="fa-solid fa-circle-question" aria-hidden="true"></i></button>
            <button type="button" class="st-iot-hud-icon-btn interactable" title="BLE 配网由主客户端提供，本轮未接入" aria-label="BLE 配网，本轮未接入" disabled><i class="fa-solid fa-wifi" aria-hidden="true"></i></button>
            <button type="button" class="st-iot-hud-icon-btn st-iot-hud-safety-link interactable" data-action="show-safety" title="查看安全设置" aria-label="查看安全设置"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i></button>
            <button type="button" class="st-iot-hud-icon-btn interactable" data-action="refresh" title="刷新设备状态" aria-label="刷新设备状态" ${state.loading ? 'disabled' : ''}><i class="fa-solid fa-arrow-rotate-right" aria-hidden="true"></i></button>
        </div>`;
}

function renderStory() {
    const summary = String(state.gameContext?.summary || '当前没有活动挑战。');
    const entry = state.logs[0];
    const execution = entry ? `${logTitle(entry)} · ${logNote(entry)}` : '等待剧情动作';
    const tone = entry?.ok === false ? 'danger' : entry ? 'ok' : 'muted';
    return `<div class="st-iot-hud-story-summary" title="${escapeHtml(summary)}">${escapeHtml(summary)}</div><div class="st-iot-hud-story-action" data-tone="${tone}" title="${escapeHtml(execution)}"><span>AI 执行</span><strong>${escapeHtml(execution)}</strong></div>`;
}

function renderDeviceFallback() {
    const onlineDevices = state.devices.filter(online);
    const options = onlineDevices.map((device) => `<option value="${escapeHtml(deviceId(device))}" ${deviceId(device) === state.selectedId ? 'selected' : ''}>${escapeHtml(deviceLabel(device))}</option>`).join('');
    const body = onlineDevices.length
        ? `<label class="st-iot-hud-device-picker st-iot-hud-device-fallback-select"><i class="fa-solid fa-plug" aria-hidden="true"></i><select class="interactable" data-setting="default-device" data-action="select-device" aria-label="手动选择已上线设备"><option value="">自动选择设备（推荐）</option>${options}</select></label>`
        : '<div class="st-iot-hud-empty">当前无在线设备。配网由主客户端提供，本轮插件不直接访问设备层。</div><div class="st-iot-hud-subactions"><button type="button" class="st-iot-hud-btn interactable" title="BLE 配网由主客户端提供，本轮未接入" disabled><i class="fa-solid fa-wifi" aria-hidden="true"></i> 配网面板（BLE 首次设置）</button></div>';
    return `<div class="st-iot-hud-device-fallback"><button type="button" class="st-iot-hud-device-fallback-toggle interactable" data-action="toggle-device-fallback" aria-expanded="${state.fallbackOpen}"><strong><i class="fa-solid fa-list-check" aria-hidden="true"></i> 已上线设备${onlineDevices.length ? '（备选手动）' : ''}</strong><span>${onlineDevices.length} 台在线 <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></span></button><div class="st-iot-hud-device-fallback-body" data-slot="device-fallback-body" ${state.fallbackOpen ? '' : 'hidden'}>${body}</div></div>`;
}

function renderSafety(status) {
    const draft = state.safetyDraft;
    const busy = state.commandBusy || state.stopBusy;
    return `<section id="st-iot-hud-panel-safety" class="st-iot-hud-tools-panel" data-tools-panel="safety" role="tabpanel" aria-labelledby="st-iot-hud-tab-safety" ${state.activePanel === 'safety' ? '' : 'hidden'}>
        ${renderDeviceFallback()}<div class="st-iot-hud-safety-limits"><div class="st-iot-hud-control-head"><strong>剧情控制上限</strong><span>按输出通道分别生效</span></div>
        ${settingRow('震动强度', '只限制震动与强度通道。', 'strengthMax', 0, 255, draft.strengthMax ?? status.strengthMax ?? 50, ' / 255', 1, '#83a8ff', '#6cf0c2')}
        ${settingRow('电击电压', '只限制电击通道电压。', 'voltageMax', 0, 100, draft.voltageMax ?? status.voltageMax ?? 20, 'V / 100V', 1, '#ffb27a', '#ff6b6b')}
        ${settingRow('单次最长', '限制一笔桥接输出的持续时间。', 'maxDurationMs', 100, 30000, draft.maxDurationMs ?? status.maxDurationMs ?? 5000, 'ms', 100, '#41c4ff', '#8e7dff')}
        ${settingRow('冷却', '限制两次桥接调用的最短间隔。', 'cooldownMs', 0, 60000, draft.cooldownMs ?? status.cooldownMs ?? 3000, 'ms', 100, '#ffb24b', '#ff668a')}
        <div class="st-iot-hud-subactions"><button type="button" class="st-iot-hud-btn interactable" data-action="save-safety" ${busy ? 'disabled' : ''}>${state.commandBusy ? '保存中' : '保存上限'}</button><span class="st-iot-hud-inline-note">${escapeHtml(state.notice || '当前数值来自小念后端。')}</span></div></div></section>`;
}

function renderControl(status, target) {
    const reportDelay = numericOrNull(outputState(target).report_delay_ms ?? outputState(target).reportDelayMs);
    const rates = REPORT_DELAY_PRESETS.map((preset) => `<button type="button" class="st-iot-hud-btn interactable" data-action="report-delay" data-delay="${preset}" aria-pressed="${reportDelay === preset}" ${!target || !online(target) || !supports(target, 'reporting') || state.commandBusy || state.stopBusy ? 'disabled' : ''}>${preset}ms</button>`).join('');
    const active = status.aiAutonomy === 'active';
    return `<section id="st-iot-hud-panel-control" class="st-iot-hud-tools-panel" data-tools-panel="control" role="tabpanel" aria-labelledby="st-iot-hud-tab-control" ${state.activePanel === 'control' ? '' : 'hidden'}>
        <div class="st-iot-hud-target-top"><div><div class="st-iot-hud-target-name">AI 自主控制</div><div class="st-iot-hud-target-meta">决定角色是否能主动下发设备指令</div></div><span class="st-iot-hud-badge" data-tone="${active ? 'accent' : 'ok'}">${active ? 'AI 主动' : 'AI 被动'}</span></div>
        <div class="st-iot-hud-target-note">${active ? 'AI 角色可以在对话中主动触发已启用的设备输出。' : 'AI 角色只能停止输出，不能主动发起新的设备输出。'}</div>
        <div class="st-iot-hud-subactions"><button type="button" class="st-iot-hud-btn interactable" data-action="toggle-ai-autonomy" ${state.commandBusy || state.stopBusy ? 'disabled' : ''}>${active ? '切换为 AI 被动' : '切换为 AI 主动'}</button></div>
        <div class="st-iot-hud-control-row"><div class="st-iot-hud-control-head"><strong>设备上报</strong><span>${reportDelay === null ? '未上报当前间隔' : `当前 ${Math.round(reportDelay)}ms`}</span></div><div class="st-iot-hud-subactions">${rates}</div></div>
    </section>`;
}

function renderTest(target) {
    const strengthValue = Math.max(0, Math.min(10, Number(state.status.strengthMax) || 0));
    const shockValue = Math.max(0, Math.min(5, Number(state.status.voltageMax) || 0));
    const durationMs = Math.max(100, Math.min(200, Number(state.status.maxDurationMs) || 100));
    const busy = state.commandBusy || state.stopBusy;
    return `<section id="st-iot-hud-panel-channels" class="st-iot-hud-tools-panel" data-tools-panel="channels" role="tabpanel" aria-labelledby="st-iot-hud-tab-channels" ${state.activePanel === 'channels' ? '' : 'hidden'}><div class="st-iot-hud-manual-controls">
        <div class="st-iot-hud-control-row"><div class="st-iot-hud-control-head"><strong>震动 / 强度</strong><span>${strengthValue} / ${durationMs}ms</span></div><div class="st-iot-hud-subactions"><button type="button" class="st-iot-hud-btn interactable" data-action="test-strength" ${!target || !online(target) || !supports(target, 'strength') || busy ? 'disabled' : ''}>轻震测试</button><button type="button" class="st-iot-hud-btn interactable" data-action="stop-strength" ${!target || !supports(target, 'strength') || state.stopBusy ? 'disabled' : ''}>停止震动</button></div></div>
        <div class="st-iot-hud-control-row"><div class="st-iot-hud-control-head"><strong>电击 / 电刺激</strong><span>${shockValue}V / ${durationMs}ms</span></div><div class="st-iot-hud-subactions"><button type="button" class="st-iot-hud-btn interactable" data-action="test-shock" ${!target || !online(target) || !supports(target, 'shock') || busy ? 'disabled' : ''}>低电击</button><button type="button" class="st-iot-hud-btn interactable" data-action="stop-shock" ${!target || !supports(target, 'shock') || state.stopBusy ? 'disabled' : ''}>急停电击</button></div></div>
        <div class="st-iot-hud-subactions"><button type="button" class="st-iot-hud-btn danger interactable" data-action="stop-all" ${state.stopBusy ? 'disabled' : ''}>${state.stopBusy ? '停止中' : '全部停止'}</button></div>
    </div></section>`;
}

function renderYcyReplay() {
    const devices = ycyDevices();
    const target = selectedYcyDevice();
    const selectedId = deviceId(target);
    const options = devices.map((device) => `<option value="${escapeHtml(deviceId(device))}" ${deviceId(device) === selectedId ? 'selected' : ''}>${escapeHtml(deviceLabel(device))}</option>`).join('');
    let localSummary = null;
    try { localSummary = ycyRecordingSummary(parseYcyRecordingText()); } catch (_) {}
    const recording = state.ycyImport?.recording || null;
    const plan = state.ycyImport?.compiledReplay || {};
    const summary = recording ? ycyPlanSummary(plan) : localSummary;
    const blocker = ycyReplayBlocker(target);
    const pause = ycyPauseView();
    const recent = Array.isArray(state.ycyMappings?.recordings) ? state.ycyMappings.recordings.slice(-3).reverse() : [];
    const busy = state.commandBusy || state.stopBusy;
    const channelEnabled = state.status?.ycyEnabled === true;
    const title = recording?.name || localSummary?.name || '等待 YCY 录制';
    const detail = recording
        ? `${summary.actionCount || 0} 动作 · ${(summary.channels || []).join('/') || '通道待定'} · ${summary.durationLabel}`
        : localSummary
            ? `${localSummary.eventCount} 事件 · ${localSummary.durationLabel}`
            : '粘贴 JSON 后先导入预览';
    const recentButtons = recent.map((item) => `<button type="button" class="st-iot-hud-ycy-recent interactable" data-action="load-ycy-recording" data-recording-id="${escapeHtml(item.id)}"><strong>${escapeHtml(item.name || item.id)}</strong><span>${escapeHtml(`${recordingEvents(item).length || 0} 事件`)}</span></button>`).join('');
    const pauseBanner = pause.paused
        ? `<div class="st-iot-hud-ycy-pause" role="status" aria-live="polite"><strong>定时暂停中</strong><span><em>${escapeHtml(pause.remainingLabel)}</em> 后解除；不会自动恢复输出，请重新确认播放。</span></div>`
        : '';
    const badgeTone = pause.paused ? 'warn' : (state.ycyPlayback ? 'ok' : state.ycyImport ? 'warn' : 'muted');
    const badgeText = pause.paused ? '暂停中' : (state.ycyPlayback ? '播放中' : state.ycyArmed ? '待确认' : state.ycyImport ? '已预览' : '先导入');
    return `<section id="st-iot-hud-panel-ycy" class="st-iot-hud-tools-panel" data-tools-panel="ycy" role="tabpanel" aria-labelledby="st-iot-hud-tab-ycy" ${state.activePanel === 'ycy' ? '' : 'hidden'}>
        <div class="st-iot-hud-ycy-head"><div><strong>YCY 录制回放</strong><span>第一方录制先预览，再确认输出</span></div><span class="st-iot-hud-badge" data-tone="${badgeTone}">${badgeText}</span></div>
        ${pauseBanner}
        <label class="st-iot-hud-ycy-editor"><span>录制 JSON</span><textarea class="interactable" data-setting="ycy-recording-text" spellcheck="false">${escapeHtml(state.ycyRecordingText)}</textarea></label>
        <div class="st-iot-hud-ycy-preview"><div><strong title="${escapeHtml(title)}">${escapeHtml(title)}</strong><span title="${escapeHtml(detail)}">${escapeHtml(detail)}</span></div><em>${recording ? '后端预览有效' : '本地草稿'}</em></div>
        <div class="st-iot-hud-form-row"><label class="st-iot-hud-device-picker st-iot-hud-ycy-device"><i class="fa-solid fa-plug" aria-hidden="true"></i><select class="interactable" data-action="select-ycy-device" aria-label="YCY 播放设备"><option value="">${devices.length ? '选择 YCY 设备' : '没有在线 YCY 设备'}</option>${options}</select></label><button type="button" class="st-iot-hud-btn interactable ${state.commandBusy ? 'is-loading' : ''}" data-action="import-ycy-recording" ${busy ? 'disabled' : ''}>${state.commandBusy ? '导入中' : '导入预览'}</button></div>
        <div class="st-iot-hud-subactions"><button type="button" class="st-iot-hud-btn interactable" data-action="toggle-ycy-permission" aria-pressed="${channelEnabled}" ${busy ? 'disabled' : ''}>${channelEnabled ? '暂停 YCY' : '启用 YCY'}</button><button type="button" class="st-iot-hud-btn ${state.ycyArmed ? 'warning' : ''} interactable" data-action="play-ycy-replay" aria-pressed="${state.ycyArmed}" title="${escapeHtml(blocker || (state.ycyArmed ? '再次点击会播放到所选 YCY 设备' : '先锁定本次预览'))}" ${blocker || state.ycyPlayback || busy ? 'disabled' : ''}>${state.ycyArmed ? '确认播放' : '预览确认'}</button>${state.ycyPlayback ? `<button type="button" class="st-iot-hud-btn danger interactable" data-action="stop-ycy-replay" ${state.stopBusy ? 'disabled' : ''}>${state.stopBusy ? '停止中' : '停止回放'}</button>` : ''}</div>
        <div class="st-iot-hud-inline-note" data-tone="${blocker ? 'warn' : state.ycyPlayback ? 'ok' : 'muted'}">${escapeHtml(state.ycyPlayback ? 'YCY 回放正在播放，可随时停止或使用全部停止。' : blocker || '真实连接、BLE 与设备发现仍由小念主客户端负责。')}</div>
        ${recentButtons ? `<div class="st-iot-hud-ycy-recent-list"><span>最近导入</span>${recentButtons}</div>` : ''}
    </section>`;
}

function renderDglabReplay() {
    const devices = dglabDevices();
    const target = selectedDglabDevice();
    const selectedId = deviceId(target);
    const options = devices.map((device) => `<option value="${escapeHtml(deviceId(device))}" ${deviceId(device) === selectedId ? 'selected' : ''}>${escapeHtml(deviceLabel(device))}</option>`).join('');
    let localSummary = null;
    try { localSummary = dglabPulseSummary(parseDglabPulseText()); } catch (_) {}
    const pulse = state.dglabImport?.pulse || null;
    const plan = state.dglabImport?.compiledReplay || {};
    const summary = pulse ? dglabPlanSummary(plan) : localSummary;
    const blocker = dglabReplayBlocker(target);
    const busy = state.commandBusy || state.stopBusy;
    const channelEnabled = state.status?.dglabEnabled === true;
    const title = pulse?.name || localSummary?.name || '等待 DG-Lab pulse';
    const detail = pulse
        ? `${summary.actionCount || 0} 动作 · ${(summary.channels || []).join('/') || '通道待定'} · ${summary.frameCount || 0} 帧 · ${summary.durationLabel}`
        : localSummary
            ? `${localSummary.channel} 通道 · ${localSummary.frameCount} 帧 · ${localSummary.durationLabel}`
            : '粘贴 JSON 后先预览 pulse';
    const badgeTone = state.dglabPlayback ? 'ok' : state.dglabImport ? 'warn' : 'muted';
    const badgeText = state.dglabPlayback ? '播放中' : state.dglabArmed ? '待确认' : state.dglabImport ? '已预览' : '先预览';
    return `<section id="st-iot-hud-panel-dglab" class="st-iot-hud-tools-panel" data-tools-panel="dglab" role="tabpanel" aria-labelledby="st-iot-hud-tab-dglab" ${state.activePanel === 'dglab' ? '' : 'hidden'}>
        <div class="st-iot-hud-dglab-head"><div><strong>DG-Lab pulse 回放</strong><span>pulse 先预览，再确认输出</span></div><span class="st-iot-hud-badge" data-tone="${badgeTone}">${badgeText}</span></div>
        <label class="st-iot-hud-dglab-editor"><span>Pulse JSON</span><textarea class="interactable" data-setting="dglab-pulse-text" spellcheck="false">${escapeHtml(state.dglabPulseText)}</textarea></label>
        <div class="st-iot-hud-dglab-preview"><div><strong title="${escapeHtml(title)}">${escapeHtml(title)}</strong><span title="${escapeHtml(detail)}">${escapeHtml(detail)}</span></div><em>${pulse ? '后端预览有效' : '本地草稿'}</em></div>
        <div class="st-iot-hud-form-row"><label class="st-iot-hud-device-picker st-iot-hud-dglab-device"><i class="fa-solid fa-plug" aria-hidden="true"></i><select class="interactable" data-action="select-dglab-device" aria-label="DG-Lab 播放设备"><option value="">${devices.length ? '选择 DG-Lab 设备' : '没有在线 DG-Lab 设备'}</option>${options}</select></label><button type="button" class="st-iot-hud-btn interactable ${state.commandBusy ? 'is-loading' : ''}" data-action="preview-dglab-pulse" ${busy ? 'disabled' : ''}>${state.commandBusy ? '预览中' : '预览 pulse'}</button></div>
        <div class="st-iot-hud-subactions"><button type="button" class="st-iot-hud-btn interactable" data-action="toggle-dglab-permission" aria-pressed="${channelEnabled}" ${busy ? 'disabled' : ''}>${channelEnabled ? '暂停 DG-Lab' : '启用 DG-Lab'}</button><button type="button" class="st-iot-hud-btn ${state.dglabArmed ? 'warning' : ''} interactable" data-action="play-dglab-replay" aria-pressed="${state.dglabArmed}" title="${escapeHtml(blocker || (state.dglabArmed ? '再次点击会播放到所选 DG-Lab 设备' : '先锁定本次预览'))}" ${blocker || state.dglabPlayback || busy ? 'disabled' : ''}>${state.dglabArmed ? '确认播放' : '预览确认'}</button>${state.dglabPlayback ? `<button type="button" class="st-iot-hud-btn danger interactable" data-action="stop-dglab-replay" ${state.stopBusy ? 'disabled' : ''}>${state.stopBusy ? '停止中' : '停止回放'}</button>` : ''}</div>
        <div class="st-iot-hud-inline-note" data-tone="${blocker ? 'warn' : state.dglabPlayback ? 'ok' : 'muted'}">${escapeHtml(state.dglabPlayback ? 'DG-Lab pulse 正在播放，可随时停止或使用全部停止。' : blocker || '真实连接与设备发现仍由小念主客户端负责。')}</div>
    </section>`;
}

function renderDisplay() {
    const saved = preferences();
    const dock = saved.dock === 'left' ? 'left' : 'right';
    const opacity = Math.max(72, Math.min(100, Number(saved.opacity) || 94));
    return `<section id="st-iot-hud-panel-display" class="st-iot-hud-tools-panel" data-tools-panel="display" role="tabpanel" aria-labelledby="st-iot-hud-tab-display" ${state.activePanel === 'display' ? '' : 'hidden'}><div class="st-iot-hud-display-controls"><div class="st-iot-hud-display-row"><span>停靠</span><div class="st-iot-hud-segments" role="group" aria-label="酒馆面板停靠位置"><button type="button" class="st-iot-hud-segment interactable" data-action="set-hud-dock" data-dock="left" data-value="left" aria-pressed="${dock === 'left'}">左侧</button><button type="button" class="st-iot-hud-segment interactable" data-action="set-hud-dock" data-dock="right" data-value="right" aria-pressed="${dock === 'right'}">右侧</button></div></div><label class="st-iot-hud-opacity-row"><span>透明</span><input class="interactable" data-setting="hud-opacity" type="range" min="72" max="100" step="2" value="${opacity}"><output data-hud-opacity-output>${opacity}%</output></label><div class="st-iot-hud-display-foot"><span>仅调整当前酒馆面板</span><button type="button" class="st-iot-hud-icon-btn interactable" data-action="reset-hud-display" title="恢复酒馆面板显示"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button></div></div></section>`;
}

function renderLogs() {
    const logs = state.logs.length ? state.logs.slice(0, 8).map((entry) => `<div class="st-iot-hud-log"><div class="st-iot-hud-log-top"><span class="st-iot-hud-log-title">${escapeHtml(logTitle(entry))}</span><span class="st-iot-hud-log-time">${escapeHtml(formatTime(entry.ts))}</span></div><div class="st-iot-hud-log-note">${escapeHtml(logNote(entry))}</div></div>`).join('') : '<div class="st-iot-hud-empty">还没有最近动作。</div>';
    return `<section id="st-iot-hud-panel-logs" class="st-iot-hud-tools-panel" data-tools-panel="logs" role="tabpanel" aria-labelledby="st-iot-hud-tab-logs" ${state.activePanel === 'logs' ? '' : 'hidden'}><div class="st-iot-hud-subactions"><button type="button" class="st-iot-hud-btn interactable" data-action="export-diagnostics"><i class="fa-solid fa-file-export" aria-hidden="true"></i> 导出诊断报告</button></div><div class="st-iot-hud-logs">${logs}</div></section>`;
}

function renderPermissions(status) {
    const strength = status.strengthEnabled !== false;
    const shock = status.shockEnabled !== false;
    const global = status.configuredEnabled === true && status.safetyConsentAccepted === true;
    const all = global && strength && shock;
    const any = global || strength || shock;
    const button = (action, icon, label, enabled, text, title = '') => `<button type="button" class="st-iot-hud-permission interactable" data-action="${action}" data-enabled="${enabled ? '1' : '0'}" aria-pressed="${enabled}"${title ? ` title="${title}" aria-label="${title}"` : ''} ${state.commandBusy || state.stopBusy ? 'disabled' : ''}><i class="fa-solid ${icon}" aria-hidden="true"></i><span>${label}</span><strong data-state>${text}</strong><span class="st-iot-hud-switch" aria-hidden="true"><i></i></span></button>`;
    const allTitle = any ? '停止全部设备并关闭总控' : '启用设备总控';
    return `${button('toggle-strength-permission', strength ? 'fa-wave-square' : 'fa-pause', '震动', strength, strength ? '可用' : '暂停')}${button('toggle-shock-permission', shock ? 'fa-bolt' : 'fa-pause', '电击', shock, shock ? '可用' : '暂停')}${button('toggle-all-permission', all ? 'fa-link' : 'fa-link-slash', '总控', all, all ? '全开' : any ? '部分' : '暂停', allTitle)}`;
}

function toolsTabIcon(key) {
    return {
        safety: 'fa-shield-halved',
        control: 'fa-sliders',
        channels: 'fa-vial',
        ycy: 'fa-film',
        dglab: 'fa-wave-square',
        display: 'fa-display',
        logs: 'fa-clock-rotate-left',
    }[key] || 'fa-circle-dot';
}

function renderTools(status, target) {
    const tabs = TOOLS_TABS.map(([key, label]) => `<button id="st-iot-hud-tab-${key}" type="button" class="st-iot-hud-tools-tab interactable" data-action="select-tools-panel" data-tools-tab="${key}" role="tab" aria-controls="st-iot-hud-panel-${key}" aria-selected="${state.activePanel === key}" tabindex="${state.activePanel === key ? '0' : '-1'}"><i class="fa-solid ${toolsTabIcon(key)}" aria-hidden="true"></i><span>${label}</span></button>`).join('');
    return `<section class="st-iot-hud-tools"><button type="button" class="st-iot-hud-tools-toggle interactable" data-action="toggle-tools" aria-expanded="${state.settingsOpen}"><span><i class="fa-solid fa-sliders" aria-hidden="true"></i><span>管理与调整</span></span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button><div class="st-iot-hud-tools-body" ${state.settingsOpen ? '' : 'hidden'}><div class="st-iot-hud-tools-tabs" role="tablist" aria-label="酒馆设备管理">${tabs}</div>${renderSafety(status)}${renderControl(status, target)}${renderTest(target)}${renderYcyReplay()}${renderDglabReplay()}${renderDisplay()}${renderLogs()}</div></section>`;
}

function render() {
    const root = document.getElementById(HUD_ID);
    if (!root) return;
    if (state.interactionActive && Date.now() - state.interactionStartedAt < INTERACTION_RENDER_HOLD_MS) return;
    if (state.interactionActive) {
        state.interactionActive = false;
        state.selectInteracting = false;
        state.interactionStartedAt = 0;
    }
    const activeElement = root.contains(document.activeElement) ? document.activeElement : null;
    let focusSelector = '';
    if (activeElement?.dataset.action) {
        focusSelector = `[data-action="${CSS.escape(activeElement.dataset.action)}"]`;
        if (activeElement.dataset.toolsTab) focusSelector += `[data-tools-tab="${CSS.escape(activeElement.dataset.toolsTab)}"]`;
        if (activeElement.dataset.delay) focusSelector += `[data-delay="${CSS.escape(activeElement.dataset.delay)}"]`;
        if (activeElement.dataset.dock) focusSelector += `[data-dock="${CSS.escape(activeElement.dataset.dock)}"]`;
    } else if (activeElement?.dataset.setting) {
        focusSelector = `[data-setting="${CSS.escape(activeElement.dataset.setting)}"]`;
    }
    const bodyScrollTop = root.querySelector('.st-iot-hud-body')?.scrollTop || 0;
    const panelScrollTop = root.querySelector('.st-iot-hud-tools-panel:not([hidden])')?.scrollTop || 0;
    const status = state.status || {};
    const target = displayedDevice();
    const view = connectionView(status, target);
    const saved = preferences();
    const compact = (Number(window.innerWidth) || 1280) <= 1180 || (Number(window.innerHeight) || 900) <= 820;
    root.className = `st-iot-hud${state.collapsed ? ' collapsed' : ''}`;
    root.dataset.layout = compact ? 'compact' : 'full';
    root.dataset.toolsOpen = state.settingsOpen ? '1' : '0';
    root.dataset.dock = saved.dock === 'left' ? 'left' : 'right';
    root.style?.setProperty('--st-iot-hud-opacity', String(Math.max(72, Math.min(100, Number(saved.opacity) || 94)) / 100));
    root.innerHTML = `<div class="st-iot-hud-shell"><button type="button" class="st-iot-hud-collapse interactable" data-action="toggle" aria-expanded="${!state.collapsed}"><span class="st-iot-hud-collapse-left"><i class="fa-solid fa-wave-square" aria-hidden="true"></i><span data-slot="dock-label">${compact ? '设备状态' : '酒馆设备状态'}</span></span><span class="st-iot-hud-collapse-right"><span class="st-iot-hud-badge" data-tone="${escapeHtml(view.tone)}">${escapeHtml(view.label)}</span><i class="fa-solid fa-chevron-down st-iot-hud-chevron" aria-hidden="true"></i></span></button><div class="st-iot-hud-body">
        <div class="st-iot-hud-runtime">${renderRuntime(status, target)}</div>
        <section class="st-iot-hud-provision-panel" hidden><div class="st-iot-hud-inline-note">BLE 配网由主客户端提供，本轮插件不直接访问设备层。</div></section>
        <section class="st-iot-hud-storyline"><div class="st-iot-hud-card-title">剧情承接</div><div data-slot="story">${renderStory()}</div></section>
        <div class="st-iot-hud-grid"><section class="st-iot-hud-card"><div class="st-iot-hud-card-title">感应输入</div><div data-slot="metrics">${renderInputStatus(target)}</div></section><section class="st-iot-hud-card"><div class="st-iot-hud-card-title">真机输出状态</div><div data-slot="output">${renderOutputStatus(target)}</div></section></div>
        <div class="st-iot-hud-actions" aria-label="AI 真机控制权限">${renderPermissions(status)}</div>
        ${state.notice || status.lastError ? `<div class="st-iot-hud-inline-note st-iot-hud-notice" data-tone="${escapeHtml(state.noticeTone)}" role="status" aria-live="polite">${escapeHtml(state.notice || status.lastError)}</div>` : ''}
        ${renderTools(status, target)}
    </div></div>`;
    const body = root.querySelector('.st-iot-hud-body');
    if (body) body.scrollTop = bodyScrollTop;
    const activePanel = root.querySelector('.st-iot-hud-tools-panel:not([hidden])');
    if (activePanel) activePanel.scrollTop = panelScrollTop;
    if (focusSelector) root.querySelector(focusSelector)?.focus({ preventScroll: true });
}
function interactiveControl(event) {
    return event.target?.closest?.('button, select, input, summary') || null;
}

function beginInteraction(event) {
    const control = interactiveControl(event);
    if (!control) return;
    state.interactionActive = true;
    state.interactionStartedAt = Date.now();
    if (['select-device', 'select-ycy-device', 'select-dglab-device'].includes(control.dataset?.action)) state.selectInteracting = true;
}

function endInteraction(event) {
    if (state.selectInteracting && event?.type !== 'blur' && !(event?.type === 'keyup' && event.key === 'Escape')) return;
    if (!state.interactionActive) return;
    state.selectInteracting = false;
    state.interactionActive = false;
    state.interactionStartedAt = 0;
    window.setTimeout(render, 0);
}

function handleHudFocusOut(event) {
    if (!['select-device', 'select-ycy-device', 'select-dglab-device'].includes(event.target?.dataset?.action)) return;
    state.selectInteracting = false;
    endInteraction(event);
}

function handleHudKeyDown(event) {
    const tab = event.target?.closest?.('[role="tab"]');
    if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const currentIndex = Math.max(0, TOOLS_TABS.findIndex(([key]) => key === tab.dataset.toolsTab));
        let nextIndex = currentIndex;
        if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = TOOLS_TABS.length - 1;
        else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + TOOLS_TABS.length) % TOOLS_TABS.length;
        else nextIndex = (currentIndex + 1) % TOOLS_TABS.length;
        state.activePanel = TOOLS_TABS[nextIndex][0];
        state.settingsOpen = true;
        render();
        document.querySelector(`#${HUD_ID} [data-action="select-tools-panel"][data-tools-tab="${state.activePanel}"]`)?.focus({ preventScroll: true });
        return;
    }
    const control = interactiveControl(event);
    if (['select-device', 'select-ycy-device', 'select-dglab-device'].includes(control?.dataset?.action) && ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) {
        state.selectInteracting = true;
        state.interactionActive = true;
        state.interactionStartedAt = Date.now();
    } else if (control && ['Enter', ' '].includes(event.key)) {
        state.interactionActive = true;
        state.interactionStartedAt = Date.now();
    }
}

function handleViewportResize() {
    if (tourState.active) {
        render();
        showTourStep(tourState.stepIndex);
        return;
    }
    applyCollapsedPreference();
    render();
}

function ensureHud() {
    let root = document.getElementById(HUD_ID);
    if (!root) {
        root = document.createElement('aside');
        root.id = HUD_ID;
        root.className = 'st-iot-hud';
        root.setAttribute('aria-label', '小念设备控制');
        document.body.appendChild(root);
        root.addEventListener('click', handleClick);
        root.addEventListener('change', handleChange);
        root.addEventListener('input', handleInput);
        root.addEventListener('pointerdown', beginInteraction);
        root.addEventListener('keydown', handleHudKeyDown);
        root.addEventListener('focusout', handleHudFocusOut);
        window.addEventListener('pointerup', endInteraction);
        window.addEventListener('pointercancel', endInteraction);
        window.addEventListener('keyup', endInteraction);
        window.addEventListener('blur', endInteraction);
        window.addEventListener('resize', handleViewportResize);
    }
    render();
}

async function saveSettings(patch) {
    const payload = await request('/settings', {
        method: 'POST',
        headers: sourceHeaders('sillytavern-hud', { 'Content-Type': 'application/json' }),
        body: JSON.stringify(patch),
    });
    state.status = { ...state.status, ...(payload.settings || {}) };
    setNotice('设置已更新', 'ok');
}

async function stop(capability = '') {
    const target = selectedDevice(capability);
    const escalated = capability && !target;
    const body = capability && target ? { deviceId: deviceId(target), deviceCapability: capability } : {};
    await request('/stop', {
        method: 'POST', headers: sourceHeaders('sillytavern-hud', { 'Content-Type': 'application/json' }), body: JSON.stringify(body),
    });
    await refresh();
    setNotice(escalated ? '固定设备不可用，已发送全部停止' : capability ? '通道已停止' : '已发送全部停止', 'ok');
}

async function exportDiagnostics() {
    const report = await request('/diagnostics');
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `xiaonian-diagnostics-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}

async function loadYcyMappings() {
    const mappings = await request('/gddz/ycy/mappings');
    state.ycyMappings = mappings || {};
    return state.ycyMappings;
}

async function importYcyRecording() {
    const recording = parseYcyRecordingText();
    const imported = await post('/gddz/ycy/recording/import', recording, 'sillytavern-hud');
    state.ycyImport = imported || null;
    state.ycyArmed = false;
    await loadYcyMappings().catch(() => {});
    return imported;
}

async function playYcyReplay() {
    const target = selectedYcyDevice();
    const blocker = ycyReplayBlocker(target);
    if (blocker) throw new Error(blocker);
    if (!state.ycyArmed) {
        state.ycyArmed = true;
        setNotice('已锁定本次 YCY 预览；再次点击才会播放到设备。', 'warn');
        return null;
    }
    const result = await post('/gddz/ycy/recording/play', {
        recordingId: state.ycyImport.recording.id,
        deviceId: deviceId(target),
        previewConfirmed: true,
    }, 'sillytavern-hud');
    state.ycyPlayback = result || null;
    state.ycyArmed = false;
    return result;
}

async function stopYcyReplay() {
    const playbackId = state.ycyPlayback?.playbackId;
    if (!playbackId) throw new Error('当前没有正在播放的 YCY 回放');
    await post(`/gddz/ycy/replay/${encodeURIComponent(playbackId)}/stop`, { reason: 'sillytavern-hud-replay-stop' }, 'sillytavern-hud');
    state.ycyPlayback = null;
    state.ycyArmed = false;
}

async function previewDglabPulse() {
    const pulse = parseDglabPulseText();
    const compiledReplay = await post('/gddz/dglab/pulse/preview', pulse, 'sillytavern-hud');
    state.dglabImport = { pulse, compiledReplay: compiledReplay || null };
    state.dglabArmed = false;
    return state.dglabImport;
}

async function playDglabReplay() {
    const target = selectedDglabDevice();
    const blocker = dglabReplayBlocker(target);
    if (blocker) throw new Error(blocker);
    if (!state.dglabArmed) {
        state.dglabArmed = true;
        setNotice('已锁定本次 DG-Lab pulse 预览；再次点击才会播放到设备。', 'warn');
        return null;
    }
    const result = await post('/gddz/dglab/pulse/play', {
        pulse: state.dglabImport.pulse,
        deviceId: deviceId(target),
        previewConfirmed: true,
    }, 'sillytavern-hud');
    state.dglabPlayback = result || null;
    state.dglabArmed = false;
    return result;
}

async function stopDglabReplay() {
    const playbackId = state.dglabPlayback?.playbackId;
    if (!playbackId) throw new Error('当前没有正在播放的 DG-Lab 回放');
    await post(`/gddz/dglab/replay/${encodeURIComponent(playbackId)}/stop`, { reason: 'sillytavern-hud-dglab-replay-stop' }, 'sillytavern-hud');
    state.dglabPlayback = null;
    state.dglabArmed = false;
}

async function handleClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    const commandAction = ['report-delay', 'save-safety', 'test-strength', 'test-shock', 'toggle-strength-permission', 'toggle-shock-permission', 'toggle-all-permission', 'toggle-ai-autonomy', 'toggle-ycy-permission', 'import-ycy-recording', 'play-ycy-replay', 'toggle-dglab-permission', 'preview-dglab-pulse', 'play-dglab-replay'].includes(action);
    const stopAction = ['stop-strength', 'stop-shock', 'stop-all', 'stop-ycy-replay', 'stop-dglab-replay'].includes(action);
    if ((commandAction && (state.commandBusy || state.stopBusy)) || (stopAction && state.stopBusy)) return;
    let ownsCommandBusy = false;
    let ownsStopBusy = false;
    try {
        if (action === 'toggle') {
            state.collapsed = !state.collapsed;
            persistPreferences({ collapsed: state.collapsed });
            render();
        } else if (action === 'toggle-tools') {
            state.settingsOpen = !state.settingsOpen;
            render();
        } else if (action === 'toggle-device-fallback') {
            state.fallbackOpen = !state.fallbackOpen;
            render();
        } else if (action === 'select-tools-panel') {
            state.activePanel = TOOLS_TABS.some(([key]) => key === button.dataset.toolsTab) ? button.dataset.toolsTab : 'safety';
            state.settingsOpen = true;
            render();
        } else if (action === 'show-safety') {
            state.activePanel = 'safety';
            state.settingsOpen = true;
            render();
        } else if (action === 'help') {
            startTour();
        } else if (action === 'set-hud-dock') {
            persistPreferences({ dock: button.dataset.dock === 'left' ? 'left' : 'right' });
            render();
        } else if (action === 'reset-hud-display') {
            persistPreferences({ dock: 'right', opacity: 94 });
            render();
        } else if (action === 'export-diagnostics') {
            await exportDiagnostics();
            setNotice('诊断报告已导出。', 'ok');
        } else if (action === 'load-ycy-recording') {
            const recording = (Array.isArray(state.ycyMappings?.recordings) ? state.ycyMappings.recordings : []).find((item) => item.id === button.dataset.recordingId);
            if (!recording) throw new Error('未找到最近导入的 YCY 录制');
            state.ycyRecordingText = JSON.stringify({
                id: recording.id,
                name: recording.name,
                channels: recording.channels,
                durationMs: recording.durationMs,
                events: recording.events,
            }, null, 2);
            state.ycyImport = null;
            state.ycyArmed = false;
            setNotice('已载入最近录制，请重新导入预览。', 'ok');
        } else if (action === 'import-ycy-recording') {
            ownsCommandBusy = true;
            state.commandBusy = true;
            render();
            const imported = await importYcyRecording();
            setNotice(imported?.recording?.id ? 'YCY 录制已导入，请二次确认后播放。' : 'YCY 录制已导入。', 'ok');
        } else if (action === 'toggle-ycy-permission') {
            ownsCommandBusy = true;
            state.commandBusy = true;
            const nextYcyEnabled = state.status.ycyEnabled !== true;
            render();
            await saveSettings({ ycyEnabled: nextYcyEnabled });
            if (!nextYcyEnabled) state.ycyPlayback = null;
            state.ycyArmed = false;
            await refresh();
        } else if (action === 'preview-dglab-pulse') {
            ownsCommandBusy = true;
            state.commandBusy = true;
            render();
            const imported = await previewDglabPulse();
            setNotice(imported?.pulse ? 'DG-Lab pulse 已预览，请二次确认后播放。' : 'DG-Lab pulse 已预览。', 'ok');
        } else if (action === 'toggle-dglab-permission') {
            ownsCommandBusy = true;
            state.commandBusy = true;
            const nextDglabEnabled = state.status.dglabEnabled !== true;
            render();
            await saveSettings({ dglabEnabled: nextDglabEnabled });
            if (!nextDglabEnabled) state.dglabPlayback = null;
            state.dglabArmed = false;
            await refresh();
        } else if (action === 'play-dglab-replay') {
            if (!state.dglabArmed) {
                await playDglabReplay();
            } else {
                ownsCommandBusy = true;
                state.commandBusy = true;
                render();
                await playDglabReplay();
                await refresh();
                setNotice('DG-Lab pulse 已开始，可随时停止或使用全部停止。', 'ok');
            }
        } else if (action === 'stop-dglab-replay') {
            ownsStopBusy = true;
            state.stopBusy = true;
            render();
            await stopDglabReplay();
            await refresh();
            setNotice('DG-Lab 回放已停止。', 'ok');
        } else if (action === 'play-ycy-replay') {
            if (!state.ycyArmed) {
                await playYcyReplay();
            } else {
                ownsCommandBusy = true;
                state.commandBusy = true;
                render();
                await playYcyReplay();
                await refresh();
                setNotice('YCY 回放已开始，可随时停止或使用全部停止。', 'ok');
            }
        } else if (action === 'stop-ycy-replay') {
            ownsStopBusy = true;
            state.stopBusy = true;
            render();
            await stopYcyReplay();
            await refresh();
            setNotice('YCY 回放已停止。', 'ok');
        } else if (action === 'toggle-strength-permission' || action === 'toggle-shock-permission') {
            const key = action === 'toggle-shock-permission' ? 'shockEnabled' : 'strengthEnabled';
            ownsCommandBusy = true;
            state.commandBusy = true;
            render();
            await saveSettings({ [key]: state.status[key] === false });
            await refresh();
        } else if (action === 'toggle-all-permission') {
            const anyEnabled = (state.status.configuredEnabled === true
                && state.status.safetyConsentAccepted === true)
                || state.status.strengthEnabled !== false
                || state.status.shockEnabled !== false;
            const nextEnabled = !anyEnabled;
            const patch = { enabled: nextEnabled, strengthEnabled: nextEnabled, shockEnabled: nextEnabled };
            if (nextEnabled && state.status.safetyConsentAccepted !== true) {
                const accepted = window.confirm('启用设备控制前，请确认设备佩戴状态安全且急停按钮可用。');
                if (!accepted) return;
                patch.safetyConsentVersion = state.status.safetyConsentRequiredVersion;
            }
            ownsCommandBusy = true;
            state.commandBusy = true;
            render();
            await saveSettings(patch);
            await refresh();
        } else if (action === 'toggle-ai-autonomy') {
            ownsCommandBusy = true;
            state.commandBusy = true;
            render();
            await saveSettings({ aiAutonomy: state.status.aiAutonomy === 'active' ? 'passive' : 'active' });
            await refresh();
        } else if (action === 'refresh') {
            await refresh();
            setNotice('设备列表与实时 HUD 已刷新。', 'ok');
        } else if (action === 'report-delay') {
            const target = selectedDevice('reporting');
            if (!target) throw new Error('当前设备不支持上报频率调整');
            ownsCommandBusy = true;
            state.commandBusy = true;
            render();
            await post('/capability', { deviceId: deviceId(target), deviceCapability: 'reporting', action: 'setReportDelay', reportDelayMs: Number(button.dataset.delay) }, 'sillytavern-hud');
            await refresh();
            setNotice(`已将状态刷新速度切到 ${Number(button.dataset.delay)}ms。`, 'ok');
        } else if (action === 'save-safety') {
            const patch = {
                strengthMax: state.safetyDraft.strengthMax ?? state.status.strengthMax,
                voltageMax: state.safetyDraft.voltageMax ?? state.status.voltageMax,
                maxDurationMs: state.safetyDraft.maxDurationMs ?? state.status.maxDurationMs,
                cooldownMs: state.safetyDraft.cooldownMs ?? state.status.cooldownMs,
            };
            ownsCommandBusy = true;
            state.commandBusy = true;
            render();
            await saveSettings(patch);
            await refresh();
            state.safetyDraft = {};
        } else if (action === 'test-strength' || action === 'test-shock') {
            const capability = action === 'test-shock' ? 'shock' : 'strength';
            const target = selectedDevice(capability);
            if (!target) throw new Error('当前没有支持该能力的在线设备');
            const durationMs = Math.max(100, Math.min(200, Number(state.status.maxDurationMs) || 100));
            const value = capability === 'shock' ? Math.max(0, Math.min(5, Number(state.status.voltageMax) || 0)) : Math.max(0, Math.min(10, Number(state.status.strengthMax) || 0));
            ownsCommandBusy = true;
            state.commandBusy = true;
            render();
            const path = capability === 'shock' ? '/shock' : '/capability';
            const body = capability === 'shock'
                ? { deviceId: deviceId(target), intensity: value, durationMs }
                : { deviceId: deviceId(target), deviceCapability: 'strength', action: 'set', value, durationMs };
            await post(path, body, 'sillytavern-hud');
            await refresh();
            setNotice(capability === 'shock' ? '低电击测试已下发，将自动停止。' : '轻震测试已下发，将自动停止。', 'ok');
        } else if (action === 'stop-strength' || action === 'stop-shock') {
            ownsStopBusy = true;
            state.stopBusy = true;
            render();
            await stop(action === 'stop-shock' ? 'shock' : 'strength');
        } else if (action === 'stop-all') {
            ownsStopBusy = true;
            state.stopBusy = true;
            render();
            await stop();
        }
    } catch (error) {
        setNotice(error.message, 'danger');
    } finally {
        if (ownsCommandBusy) state.commandBusy = false;
        if (ownsStopBusy) state.stopBusy = false;
        render();
    }
}

async function handleChange(event) {
    const element = event.target;
    if (element.dataset.action === 'select-device') {
        state.selectedId = element.value;
        persistPreferences();
        state.selectInteracting = false;
        state.interactionActive = false;
        state.interactionStartedAt = 0;
        element.blur();
        connectMonitor();
        render();
        return;
    }
    if (element.dataset.action === 'select-ycy-device') {
        state.ycySelectedId = element.value;
        state.ycyArmed = false;
        render();
        return;
    }
    if (element.dataset.action === 'select-dglab-device') {
        state.dglabSelectedId = element.value;
        state.dglabArmed = false;
        render();
        return;
    }
    const key = element.dataset.setting;
    if (!key) return;
    if (element.type === 'range') return;
    if (state.commandBusy || state.stopBusy) return;
    let ownsCommandBusy = false;
    try {
        ownsCommandBusy = true;
        state.commandBusy = true;
        render();
        if (key === 'enabled' && element.checked && !state.status.safetyConsentAccepted) {
            const accepted = window.confirm('启用设备控制前，请确认设备佩戴状态安全且急停按钮可用。');
            if (!accepted) { element.checked = false; return; }
            await saveSettings({ enabled: true, safetyConsentVersion: state.status.safetyConsentRequiredVersion });
        } else if (key === 'aiAutonomy') {
            await saveSettings({ aiAutonomy: element.checked ? 'active' : 'passive' });
        } else if (['enabled', 'strengthEnabled', 'shockEnabled'].includes(key)) {
            await saveSettings({ [key]: element.checked });
        } else {
            await saveSettings({ [key]: Number(element.value) });
        }
        await refresh();
    } catch (error) {
        setNotice(error.message, 'danger');
    } finally {
        if (ownsCommandBusy) state.commandBusy = false;
        render();
    }
}

function handleInput(event) {
    const key = event.target.dataset.setting;
    if (!key || state.commandBusy || state.stopBusy) return;
    if (key === 'ycy-recording-text') {
        state.ycyRecordingText = event.target.value;
        state.ycyImport = null;
        state.ycyArmed = false;
        return;
    }
    if (key === 'dglab-pulse-text') {
        state.dglabPulseText = event.target.value;
        state.dglabImport = null;
        state.dglabArmed = false;
        return;
    }
    if (event.target.type !== 'range') return;
    if (key === 'hud-opacity') {
        const opacity = Math.max(72, Math.min(100, Number(event.target.value) || 94));
        persistPreferences({ opacity });
        document.getElementById(HUD_ID)?.style?.setProperty('--st-iot-hud-opacity', String(opacity / 100));
        const output = document.querySelector(`#${HUD_ID} [data-hud-opacity-output]`);
        if (output) output.textContent = `${opacity}%`;
        return;
    }
    const target = document.querySelector(`#${HUD_ID} [data-value-for="${key}"]`);
    if (target) target.textContent = `${event.target.value}${event.target.dataset.unit || ''}`;
    state.safetyDraft[key] = Number(event.target.value);
    const min = Number(event.target.min);
    const max = Number(event.target.max);
    const fill = (Number(event.target.value) - min) / Math.max(1, max - min) * 100;
    event.target.style.setProperty('--range-fill', `${fill}%`);
}

function closeMonitor() {
    state.monitor?.close();
    state.monitor = null;
    state.monitorId = '';
    state.monitorState = {};
    state.monitorPhase = 'idle';
    state.monitorUpdatedAt = null;
}

function connectMonitor() {
    const target = selectedDevice();
    const id = deviceId(target);
    if (!id) { closeMonitor(); return; }
    if (state.monitorId === id) return;
    closeMonitor();
    state.monitorId = id;
    state.monitorPhase = 'connecting';
    const source = new EventSource(`${PLUGIN_URL}/devices/${encodeURIComponent(id)}/monitor-stream`);
    const isCurrentSource = () => state.monitor === source && state.monitorId === id;
    state.monitor = source;
    source.onopen = () => {
        if (!isCurrentSource()) return;
        state.monitorPhase = 'connected';
        render();
    };
    const update = (event) => {
        if (!isCurrentSource()) return;
        try {
            const payload = JSON.parse(event.data || '{}');
            state.monitorState = { ...state.monitorState, ...(payload.data || payload.state || payload) };
            state.monitorUpdatedAt = Number(payload.receivedAt) || Date.now();
            state.monitorPhase = 'connected';
            render();
        } catch (_) {}
    };
    source.addEventListener('history', update);
    source.addEventListener('update', update);
    source.onerror = () => {
        if (!isCurrentSource()) return;
        state.monitorState = {};
        state.monitorUpdatedAt = null;
        state.monitorPhase = 'retrying';
        render();
    };
}

async function refresh() {
    if (state.loading) return;
    state.loading = true;
    render();
    try {
        const [status, devices, logs, gameContext, ycyMappings] = await Promise.all([
            request('/status'),
            request('/devices'),
            request('/logs?limit=8').catch(() => ({ entries: [] })),
            request('/game/context').catch(() => ({})),
            request('/gddz/ycy/mappings').catch(() => ({ recordings: [] })),
        ]);
        state.status = status;
        state.devices = devices.devices || [];
        state.logs = logs.entries || [];
        state.gameContext = gameContext || {};
        state.ycyMappings = ycyMappings || {};
        connectMonitor();
    } catch (error) {
        state.status = { ...state.status, gatewayReachable: false, lastError: error.message };
        state.devices = [];
        closeMonitor();
    } finally {
        state.loading = false;
        render();
    }
}

function post(path, body, source = 'sillytavern-ai') {
    return request(path, { method: 'POST', headers: sourceHeaders(source, { 'Content-Type': 'application/json' }), body: JSON.stringify(body || {}) });
}

function tool(name, displayName, description, parameters, action) {
    return { name, displayName, description, parameters, action: async (args) => JSON.stringify(await action(args || {})) };
}

function registerFunctionTools(context) {
    const empty = { type: 'object', properties: {} };
    const deviceIdParameter = { deviceId: { type: 'string', description: '可选设备 ID' } };
    const tools = [
        tool('trigger_shock', '触发电击', '执行受本地上限和定时停止保护的短时电击。', { type: 'object', properties: { ...deviceIdParameter, intensity: { type: 'number' }, durationMs: { type: 'number' } }, required: ['intensity', 'durationMs'] }, ({ deviceId: id, intensity, durationMs }) => post('/shock', { deviceId: resolveToolDevice(id, 'shock'), intensity, durationMs })),
        tool('stop_shock', '停止电击', '立即停止电击通道。', empty, () => {
            const id = deviceId(selectedDevice('shock'));
            return post('/stop', id ? { deviceId: id, deviceCapability: 'shock' } : {});
        }),
        tool('set_device_strength', '设置强度', '执行受本地上限和定时停止保护的短时强度输出。', { type: 'object', properties: { ...deviceIdParameter, value: { type: 'number' }, durationMs: { type: 'number' } }, required: ['value', 'durationMs'] }, ({ deviceId: id, value, durationMs }) => post('/capability', { deviceId: resolveToolDevice(id, 'strength'), deviceCapability: 'strength', action: 'set', value, durationMs })),
        tool('stop_device_strength', '停止强度', '立即停止强度或震动通道。', empty, () => {
            const id = deviceId(selectedDevice('strength'));
            return id ? post('/capability', { deviceId: id, deviceCapability: 'strength', action: 'stop' }) : post('/stop', {});
        }),
        tool('set_device_reporting', '设置上报频率', '调整设备上报间隔。', { type: 'object', properties: { ...deviceIdParameter, reportDelayMs: { type: 'number' } }, required: ['reportDelayMs'] }, ({ deviceId: id, reportDelayMs }) => post('/capability', { deviceId: resolveToolDevice(id, 'reporting'), deviceCapability: 'reporting', action: 'setReportDelay', reportDelayMs })),
        tool('get_device_snapshot', '读取设备快照', '读取在线状态、能力和当前字段。', empty, async () => ({ ok: true, devices: (await request('/devices')).devices || [] })),
        tool('invoke_device_capability', '调用设备能力', '调用开放的 strength、shock 或 reporting 能力。', { type: 'object', properties: { ...deviceIdParameter, capability: { type: 'string' }, action: { type: 'string' }, input: { type: 'object' }, durationMs: { type: 'number' } }, required: ['capability', 'action'] }, ({ deviceId: id, capability, action, input = {}, durationMs }) => post('/capability', { deviceId: resolveToolDevice(id, capability), deviceCapability: capability, capability, action, input, value: input.value ?? input.voltage, durationMs })),
        tool('trigger_device', '触发设备', '兼容旧版的通用短时触发工具；新调用优先使用电击或强度专用工具。', { type: 'object', properties: { ...deviceIdParameter, deviceType: { type: 'string' }, deviceCapability: { type: 'string' }, intensity: { type: 'number' }, durationMs: { type: 'number' } }, required: ['deviceType', 'intensity', 'durationMs'] }, ({ deviceId: id, deviceType, deviceCapability, intensity, durationMs }) => post('/command', { deviceId: resolveLegacyToolDevice(id, deviceType, deviceCapability), deviceType, deviceCapability, value: intensity, durationMs })),
        tool('stop_device', '停止设备', '停止指定通道或全部设备。', { type: 'object', properties: { ...deviceIdParameter, deviceCapability: { type: 'string' } } }, ({ deviceId: id, deviceCapability }) => post('/stop', id && deviceCapability ? { deviceId: id, deviceCapability } : {})),
        tool('start_game', '启动玩法', '在当前选中设备上启动本地互动玩法。', { type: 'object', properties: { ...deviceIdParameter, type: { type: 'string', enum: ['timer', 'tease', 'roulette', 'program', 'obedience', 'hold', 'endurance', 'edging'] }, config: { type: 'object' } }, required: ['type'] }, ({ deviceId: id, type, config }) => post('/game/start', { deviceId: resolveToolDevice(id), type, config })),
        tool('stop_game', '停止玩法', '停止当前玩法并执行全停。', empty, () => post('/game/stop', {})),
        tool('check_game_state', '查看玩法状态', '读取当前玩法状态。', empty, () => request('/game/state')),
        tool('adjust_game', '调整玩法', '调整当前玩法参数。', { type: 'object', properties: { config: { type: 'object' } }, required: ['config'] }, ({ config }) => post('/game/adjust', { config })),
        tool('trigger_game_event', '触发玩法事件', '触发当前玩法事件。', { type: 'object', properties: { event: { type: 'string' }, reason: { type: 'string' } }, required: ['event'] }, ({ event, reason }) => post('/game/trigger', { event, data: { reason } })),
        tool('get_scene_context', '读取场景上下文', '读取当前玩法的简短上下文。', empty, () => request('/game/context')),
    ];
    for (const definition of tools) context.registerFunctionTool(definition);
}

function registerSlashCommands(context) {
    const add = (name, helpString, callback) => context.SlashCommandParser.addCommandObject(context.SlashCommand.fromProps({ name, helpString, callback }));
    add('shock-off', '立即停止电击通道。', async () => { await stop('shock'); return '电击通道已停止。'; });
    add('strength-off', '立即停止强度或震动通道。', async () => { await stop('strength'); return '强度通道已停止。'; });
    add('stop-all', '对全部设备执行紧急停止。', async () => { await stop(); return '已发送全部停止。'; });
}

function installPrompt() {
    setExtensionPrompt(
        PROMPT_ID,
        '小念设备工具可用于剧情中的真实反馈。执行前先读取设备快照；停止工具始终优先。不得声称未确认的设备读回。',
        extension_prompt_types.IN_CHAT,
        1,
        false,
        extension_prompt_roles.SYSTEM,
    );
}

export async function init() {
    if (initialized) { ensureHud(); return; }
    const saved = preferences();
    state.selectedId = saved.selectedId || '';
    applyCollapsedPreference(saved);
    const context = getContext();
    registerFunctionTools(context);
    registerSlashCommands(context);
    installPrompt();
    ensureHud();
    await refresh();
    pollTimer = window.setInterval(() => void refresh(), POLL_MS);
    window.addEventListener('beforeunload', () => { clearInterval(pollTimer); closeMonitor(); }, { once: true });
    initialized = true;
}
