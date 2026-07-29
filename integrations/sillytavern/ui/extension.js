import { getContext } from '../../../extensions.js';
import {
    extension_prompt_roles,
    extension_prompt_types,
    eventSource,
    event_types,
    getRequestHeaders,
    setExtensionPrompt,
} from '../../../../script.js';

const PLUGIN_URL = '/api/plugins/st-iot-bridge';
const HUD_ROOT_ID = 'st-iot-bridge-hud';
const HUD_COLLAPSED_KEY = 'st_iot_hud_collapsed';
const HUD_VERSION = '1.1.25';
const HUD_VERSION_KEY = 'st_iot_hud_version';
const HUD_DISPLAY_KEY = 'st_iot_hud_display_preferences';
const HUD_DISPLAY_DEFAULTS = Object.freeze({ dock: 'right', opacity: 94 });
const SAFETY_NOTICE_ID = 'st-iot-bridge-safety-notice';
const SAFETY_NOTICE_VERSION = '2026-07-safety-v6';
const SAFETY_NOTICE_KEY = 'st_iot_safety_notice_seen_version';
const SAFETY_NOTICE_DELAY_MS = 750;
const SAFETY_NOTICE_MAX_WAIT_MS = 30000;
const SAFETY_NOTICE_READ_SECONDS = 5;
const HUD_PERMISSION_GUIDE_KEY = 'st_iot_hud_permission_guide_v2';
const NARRATIVE_PROMPT_KEY = 'st_iot_bridge_narrative_prompt';
const HUD_SAFETY_PROFILES = {
    verify: {
        label: '测试最轻',
        settings: { strengthMax: 20, voltageMax: 20, maxDurationMs: 800, cooldownMs: 1500 },
        note: '先确认真机连通，刺激最轻。',
    },
    standard: {
        label: '标准体验',
        settings: { strengthMax: 50, voltageMax: 50, maxDurationMs: 5000, cooldownMs: 3000 },
        note: '对应需求文档的基础交付强度。',
    },
    strict: {
        label: '佩戴保守',
        settings: { strengthMax: 35, voltageMax: 35, maxDurationMs: 2500, cooldownMs: 4000 },
        note: '适合佩戴时先保守一点。',
    },
};

let initialized = false;
let hudRefreshTimer = null;
let hudRefreshInFlight = false;
let shouldAnnounceHud = false;
let hudViewportSyncBound = false;
let hudSnapshot = { status: {}, devices: [], logs: [], gameContext: {} };
let hudMonitorSource = null;
let hudMonitorTargetId = '';
let hudMonitorGatewayBase = '';
let hudMonitorState = null;
let hudMonitorConnected = false;
let hudMonitorErrorNotified = false;
let hudMonitorPhase = 'idle';
let hudMonitorOpenedOnce = false;
let hudMonitorReceivedAt = 0;
let hudMonitorSequence = 0;
let hudMonitorTransport = '';
let hudMonitorFieldReceivedAt = {};
let hudQuickSelectedDeviceId = '';
let hudQuickNotice = { text: '', tone: 'muted' };
let hudToolsPanel = 'safety';
let safetyNoticeTimer = null;
let safetyNoticeScheduled = false;
let safetyNoticeAutoPresented = false;
let provisionState = {
    context: null,
    scanning: false,
    scanDevices: [],
    scanError: '',
    session: null,
    sessionError: '',
    notice: { text: '', tone: 'muted' },
    panelOpen: false,
};
let provisionPollTimer = null;
let provisionActionInFlight = false;

const TOOL_SNAPSHOT_STATE_KEYS = [
    'ver', 'device_type', 'battery', 'value', 'intensity', 'power', 'strength', 'vibe', 'vibration',
    'voltage', 'shock', 'shockVoltage', 'shockIntensity',
    'capability', 'deviceCapability', 'channel', 'controlPath', 'actionName',
    'pressure', 'pressure1', 'report_delay_ms', 'sleep_time', 'delay', 'safe',
    'game_mode', 'game_duration', 'game_fly_dur', 'game_e_vol', 'game_e_dur',
    'game_p1_thresh', 'game_p2_thresh', 'game_m_dur', 'game_m_power',
    'game_m_step', 'game_cooldown', 'game_kegel_t',
];

function iotAuthHeaders(extra = {}) {
    const base = getRequestHeaders();
    let token = '';
    try {
        token = sessionStorage.getItem('st_iot_control_token') || '';
        const legacyToken = localStorage.getItem('st_iot_control_token') || '';
        if (!token && legacyToken) {
            token = legacyToken;
            sessionStorage.setItem('st_iot_control_token', legacyToken);
        }
        if (legacyToken) localStorage.removeItem('st_iot_control_token');
    } catch (_) {}
    return token ? { ...base, ...extra, 'X-ST-IOT-Token': token } : { ...base, ...extra };
}

function aiToolHeaders(extra = {}) {
    return iotAuthHeaders({ ...extra, 'X-ST-Source': 'sillytavern-ai' });
}

function hudActionHeaders(extra = {}) {
    return iotAuthHeaders({ ...extra, 'X-ST-Source': 'sillytavern-hud' });
}

function activeTargetForNarrative(status = {}, devices = []) {
    return resolveHudTarget(status, devices);
}

function compactNarrativeText(value, maxLength = 320) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    return text.length > maxLength ? `${text.slice(0, maxLength - 1)}...` : text;
}

function buildNarrativeSensorSnapshot(target, state = {}) {
    const sensorFields = [
        { key: 'pressure', label: '气压', value: state?.pressure },
        { key: 'pressure1', label: '踮脚', value: state?.pressure1 },
    ].filter((item) => item.value !== undefined && item.value !== null && item.value !== '');
    if (!sensorFields.length) return '';

    const targetId = deviceIdOf(target);
    const monitorMatches = targetId && targetId === hudMonitorTargetId;
    const fallbackAt = Number(new Date(target?.lastReport || 0).getTime()) || 0;
    const snapshotAt = monitorMatches ? hudMonitorReceivedAt : fallbackAt;
    const now = Date.now();
    const values = sensorFields.map((item) => {
        const fieldAt = monitorMatches
            ? (Number(hudMonitorFieldReceivedAt[item.key]) || snapshotAt)
            : fallbackAt;
        const age = fieldAt > 0 ? `${Math.max(0, now - fieldAt)}ms` : '未知';
        return `${item.label}=${formatHudMetricNumber(item.value)}（样本年龄 ${age}）`;
    });
    const sequence = monitorMatches && hudMonitorSequence > 0 ? `，链路序号 ${hudMonitorSequence}` : '';
    const transport = monitorMatches && hudMonitorTransport ? `，${hudMonitorTransport.toUpperCase()}` : '';
    return `可信传感器快照：${values.join('；')}${sequence}${transport}。这是本次生成开始前的状态；生成期间的紧急停止由本机实时守卫逐拍执行。`;
}

function buildNarrativePrompt(status = {}, devices = [], gameContext = {}) {
    const target = activeTargetForNarrative(status, devices);
    const connection = deviceConnection(target);
    const state = deviceState(target);
    const deviceList = Array.isArray(devices) ? devices : [];
    const onlineCount = deviceList.filter(isOnlineDevice).length;
    const controllableOnlineCount = deviceList.filter((device) => {
        if (!isOnlineDevice(device)) return false;
        const capabilities = [
            ...(Array.isArray(device.capabilities) ? device.capabilities : []),
            ...(Array.isArray(device.bridgeCapabilities) ? device.bridgeCapabilities : []),
        ];
        return capabilities.some((capability) => ['strength', 'shock', 'vibe', 'voltage'].includes(capability));
    }).length;
    const targetId = target?.id || target?.deviceId || '未解析';
    const targetType = target?.type || target?.deviceType || '未知类型';
    const bridgeEnabled = status.enabled === true;
    const online = !!target && connection.controlReady;
    const caps = target
        ? Array.from(new Set([
            ...(Array.isArray(target.capabilities) ? target.capabilities : []),
            ...(Array.isArray(target.bridgeCapabilities) ? target.bridgeCapabilities : []),
        ])).join(', ')
        : '无';
    const summary = compactNarrativeText(gameContext?.summary, 240) || '当前没有活动挑战。';
    const safety = `安全硬限制：震动强度 ${hudStrengthMax(status)}/255，电击电压 ${hudVoltageMax(status)}V/100V，最大持续 ${status.maxDurationMs ?? '—'}ms，冷却 ${status.cooldownMs ?? '—'}ms。`;
    const reporting = state?.report_delay_ms !== undefined ? `设备字段 report_delay_ms=${state.report_delay_ms}ms。` : '';
    const sensors = buildNarrativeSensorSnapshot(target, state);

    return [
        '真机桥接实时摘要。',
        `设备清单：在线 ${onlineCount} 台 / 共 ${deviceList.length} 条记录；可控在线 ${controllableOnlineCount} 台。`,
        `桥接${bridgeEnabled ? '已启用' : '未启用'}；目标：${targetId} / ${targetType}；可控：${online ? '是' : '否'}；能力：${caps}。`,
        safety,
        reporting,
        sensors,
        `玩法：${summary}`,
        targetType === 'CUNZHI01' ? 'CUNZHI01：strength=震动输出，shock=电击输出，pressure/pressure1=只读传感器，reporting=遥测频率。' : '',
        '面向用户的自然语言回复必须使用简体中文，并保持角色扮演口吻。',
        '绝不输出思考、规划、分析、提示词复述、工具调用意图或“准备读取/调用”的过程文字；需要工具时直接调用工具。',
        '普通剧情对话由 AI NPC 自主导演：当台词会改变真实体感时，必须主动调用 set_device_strength、stop_device_strength、trigger_shock 或 stop_shock，让真机跟上对话。',
        '仅在真实工具调用成功后描述物理效果；工具失败、冷却或设备离线时必须如实说明，不要假装设备已经执行。',
        '用户手动启动本地玩法时，本地玩法引擎接管真机；此时只根据玩法阶段、读数和真实输出写剧情，不改写本地玩法规则。',
        '电击仅限用户本回合明确要求或已经约定的剧情规则；停止、安全词或不适时先停输出。',
        '设备数量、在线状态和实时字段必须以本段或 get_device_snapshot 的最新结果为准；不得沿用旧聊天、角色设定或自行猜测。',
        '测试只用短时低强度震动；升级玩法前读 get_scene_context。用户要求查看设备状态时，直接调用 get_device_snapshot，取得结果后只返回简短中文结论。',
    ].filter(Boolean).join('\n');
}

function syncNarrativePrompt(status = {}, devices = [], gameContext = {}) {
    setExtensionPrompt(
        NARRATIVE_PROMPT_KEY,
        buildNarrativePrompt(status, devices, gameContext),
        extension_prompt_types.IN_PROMPT,
        0,
        false,
        extension_prompt_roles.SYSTEM,
    );
}

function syncNarrativePromptAtGeneration() {
    syncNarrativePrompt(hudSnapshot.status, hudSnapshot.devices, hudSnapshot.gameContext);
}

function formatPartialPauseOutcome(data = {}) {
    const pause = data?.pause;
    const summary = pause?.summary;
    if (!summary || Number(summary.unconfirmedDeviceCount) <= 0) return '';

    const confirmed = Math.max(0, Number(summary.confirmedDeviceCount) || 0);
    const unconfirmed = Math.max(0, Number(summary.unconfirmedDeviceCount) || 0);
    const offline = Math.max(0, Number(summary.offlineUnconfirmedDeviceCount) || 0);
    const online = Math.max(0, Number(summary.onlineUnconfirmedDeviceCount) || 0);

    if (pause.discoveryError && confirmed === 0) {
        return '控制权限已关闭，但当前没有可确认归零的设备；设备重新连接后请再次暂停。';
    }

    const confirmedText = confirmed > 0 ? `${confirmed} 台设备已确认停止；` : '';
    const pendingText = offline === unconfirmed
        ? `${unconfirmed} 条离线设备记录尚未确认。`
        : (offline > 0
            ? `${unconfirmed} 项停止结果尚未确认，其中 ${offline} 条来自离线设备记录。`
            : `${unconfirmed} 台设备尚未确认停止。`);
    const recovery = online > 0
        ? '请立即检查设备，并在确认后再次暂停。'
        : '设备重新连接后请再次暂停。';
    return `控制权限已关闭。${confirmedText}${pendingText}${recovery}`;
}

function normalizePluginError(response, text, data = {}) {
    const raw = typeof data?.error === 'string' && data.error.trim()
        ? data.error.trim()
        : (text || '').trim();
    const partialPauseOutcome = formatPartialPauseOutcome(data);

    if (partialPauseOutcome) return partialPauseOutcome;

    if (/Invalid CSRF token/i.test(raw)) {
        return '酒馆页面缓存的插件脚本已过期，请硬刷新页面后重试。';
    }
    if (/Control access denied/i.test(raw)) {
        return '控制权限被拒绝，请检查当前是否为本机访问，或重新确认控制令牌。';
    }
    if (/Bridge disabled/i.test(raw)) {
        return '物联桥接尚未启用，请先在插件设置里打开总开关。';
    }
    if (/Strength channel paused/i.test(raw)) {
        return '震动通道已暂停；恢复“震动可用”后，AI 才能继续控制。';
    }
    if (/Shock channel paused/i.test(raw)) {
        return '电击通道已暂停；恢复“电击可用”后，AI 才能继续控制。';
    }
    if (/Control permission is disabled, but one or more devices did not confirm stop/i.test(raw)) {
        return '控制权限已关闭，但仍有设备未确认归零；请保持权限关闭，检查连接后重新开关对应通道。';
    }
    if (/No controllable devices available to confirm stop/i.test(raw)) {
        return '控制权限已关闭；当前没有可确认归零的设备。设备重新连接后请重新开关对应通道。';
    }
    if (/Output permission changed while .* was in flight; the device was stopped/i.test(raw)) {
        return '命令执行途中控制权限发生变化，设备已停止，本次输出未计为成功。';
    }
    if (/Output permission changed while .* stop confirmation failed/i.test(raw)) {
        return '命令执行途中控制权限发生变化，但停止回执失败；请保持权限关闭，检查连接后重新开关对应通道。';
    }
    if (/Safety consent required/i.test(raw)) {
        return '请先在真机 HUD 中完成安全确认。';
    }
    if (/Cooldown active/i.test(raw)) {
        return '设备仍在冷却中，请稍后再试。';
    }
    if (/Gateway unreachable/i.test(raw)) {
        return '控制网关当前不可达，请确认控制面板仍在运行。';
    }
    if (/BLE bridge script path is empty/i.test(raw)) {
        return 'BLE 首配脚本路径未配置，请检查控制面板的 BLE 桥接设置。';
    }
    if (/^<!DOCTYPE html>/i.test(raw) || /^<html/i.test(raw)) {
        return `请求失败（HTTP ${response.status}）`;
    }

    return raw || `请求失败（HTTP ${response.status}）`;
}

async function fetchPlugin(path, options = {}) {
    const response = await fetch(`${PLUGIN_URL}${path}`, options);
    const text = await response.text();
    let data = {};

    if (text) {
        try {
            data = JSON.parse(text);
        } catch (error) {
            data = { ok: false, error: text };
        }
    }

    if (!response.ok) {
        const requestError = new Error(normalizePluginError(response, text, data));
        requestError.httpStatus = response.status;
        requestError.pluginData = data;
        throw requestError;
    }

    return data;
}

function jsonResult(promise) {
    return promise.then((result) => JSON.stringify(result));
}

function setHudQuickNotice(text = '', tone = 'muted') {
    hudQuickNotice = { text, tone };
}

function compactToolDeviceSnapshot(device = {}) {
    const stateSources = [device.state, device.nativeState, deviceState(device)]
        .filter((value) => value && typeof value === 'object');
    const state = {};
    for (const key of TOOL_SNAPSHOT_STATE_KEYS) {
        for (const source of stateSources) {
            if (source[key] !== undefined) state[key] = source[key];
        }
    }

    const connection = deviceConnection(device);
    const capabilities = Array.from(new Set([
        ...(Array.isArray(device.capabilities) ? device.capabilities : []),
        ...(Array.isArray(device.bridgeCapabilities) ? device.bridgeCapabilities : []),
    ]));

    return {
        id: deviceIdOf(device),
        name: deviceLabel(device),
        type: device.type || device.deviceType || '',
        online: connection.controlReady,
        transport: connection.transport,
        connection: connection.summary,
        lastReport: device.lastReport || null,
        capabilities,
        state,
    };
}

async function getDeviceSnapshot(deviceId = '') {
    const payload = await fetchPlugin('/devices', {
        headers: iotAuthHeaders(),
    });
    const devices = Array.isArray(payload.devices) ? payload.devices : [];

    const snapshots = devices.map(compactToolDeviceSnapshot);
    const onlineCount = snapshots.filter((device) => device.online).length;
    const controllableOnlineCount = snapshots.filter((device) => device.online && device.capabilities.some(
        (capability) => ['strength', 'shock', 'vibe', 'voltage'].includes(capability),
    )).length;
    const inventory = {
        deviceCount: snapshots.length,
        onlineCount,
        controllableOnlineCount,
    };

    if (!deviceId) {
        return { ok: true, ...inventory, devices: snapshots };
    }

    const device = snapshots.find((item) => item.id === deviceId);
    if (!device) {
        throw new Error(`未找到设备 ${deviceId}`);
    }

    return { ok: true, ...inventory, device };
}

function isCompactHudViewport() {
    return window.innerWidth <= 1180 || window.innerHeight <= 820;
}

function syncHudViewportMode() {
    const root = document.getElementById(HUD_ROOT_ID);
    if (!root) return;
    const compact = isCompactHudViewport();
    const storedCollapsed = localStorage.getItem(HUD_COLLAPSED_KEY);
    root.dataset.layout = compact ? 'compact' : 'full';

    const dockLabel = root.querySelector('[data-slot="dock-label"]');
    if (dockLabel) {
        dockLabel.textContent = compact ? '设备状态' : '酒馆设备状态';
    }

    if (root.dataset.safetyExpanded === '1' || document.getElementById(SAFETY_NOTICE_ID)) {
        root.classList.remove('collapsed');
        root.querySelector('[data-action="toggle"]')?.setAttribute('aria-expanded', 'true');
        return;
    }

    if (compact && storedCollapsed === null) {
        root.classList.add('collapsed');
        root.dataset.autoCollapsed = '1';
        root.querySelector('[data-action="toggle"]')?.setAttribute('aria-expanded', 'false');
        return;
    }

    if (!compact && root.dataset.autoCollapsed === '1' && storedCollapsed === null) {
        root.classList.remove('collapsed');
        root.dataset.autoCollapsed = '0';
    }
    root.querySelector('[data-action="toggle"]')?.setAttribute('aria-expanded', root.classList.contains('collapsed') ? 'false' : 'true');
}

function normalizeHudDisplayPreferences(value = {}) {
    const dock = value.dock === 'left' ? 'left' : 'right';
    const opacity = Math.max(72, Math.min(100, Number.parseInt(value.opacity, 10) || HUD_DISPLAY_DEFAULTS.opacity));
    return { dock, opacity };
}

function loadHudDisplayPreferences() {
    try {
        return normalizeHudDisplayPreferences(JSON.parse(localStorage.getItem(HUD_DISPLAY_KEY) || '{}'));
    } catch (_) {
        return { ...HUD_DISPLAY_DEFAULTS };
    }
}

function saveHudDisplayPreferences(value) {
    const next = normalizeHudDisplayPreferences(value);
    try {
        localStorage.setItem(HUD_DISPLAY_KEY, JSON.stringify(next));
    } catch (_) {}
    return next;
}

function applyHudDisplayPreferences(root, value = loadHudDisplayPreferences()) {
    if (!root) return normalizeHudDisplayPreferences(value);
    const next = normalizeHudDisplayPreferences(value);
    root.dataset.dock = next.dock;
    delete root.dataset.density;
    root.style.setProperty('--st-iot-hud-opacity', String(next.opacity / 100));
    return next;
}

function renderHudDisplayControls(value = loadHudDisplayPreferences()) {
    const current = normalizeHudDisplayPreferences(value);
    const choice = (action, option, label, selected) => `
        <button
            type="button"
            class="st-iot-hud-segment interactable"
            data-action="${escapeHtml(action)}"
            data-value="${escapeHtml(option)}"
            aria-pressed="${selected ? 'true' : 'false'}"
        >${escapeHtml(label)}</button>
    `;

    return `
        <div class="st-iot-hud-display-controls">
            <div class="st-iot-hud-display-row">
                <span>停靠</span>
                <div class="st-iot-hud-segments" role="group" aria-label="酒馆面板停靠位置">
                    ${choice('set-hud-dock', 'left', '左侧', current.dock === 'left')}
                    ${choice('set-hud-dock', 'right', '右侧', current.dock === 'right')}
                </div>
            </div>
            <label class="st-iot-hud-opacity-row">
                <span>透明</span>
                <input class="interactable" data-setting="hud-opacity" type="range" min="72" max="100" step="2" value="${current.opacity}">
                <output data-hud-opacity-output>${current.opacity}%</output>
            </label>
            <div class="st-iot-hud-display-foot">
                <span>仅调整当前酒馆面板</span>
                <button type="button" class="st-iot-hud-icon-btn interactable" data-action="reset-hud-display" title="恢复酒馆面板显示">
                    <i class="fa-solid fa-arrow-rotate-left" aria-hidden="true"></i>
                    <span class="st-iot-hud-visually-hidden">恢复默认显示</span>
                </button>
            </div>
        </div>
    `;
}

function refreshHudDisplayControls(root) {
    const block = root?.querySelector('[data-slot="display-controls"]');
    if (block) block.innerHTML = renderHudDisplayControls(loadHudDisplayPreferences());
}

function setHudToolsPanel(root, panel = hudToolsPanel, { open = true } = {}) {
    if (!root) return;
    const validPanels = new Set(['safety', 'control', 'channels', 'display', 'logs']);
    hudToolsPanel = validPanels.has(panel) ? panel : 'safety';
    const toolsBody = root.querySelector('[data-slot="tools-body"]');
    const toggle = root.querySelector('[data-action="toggle-tools"]');
    const label = root.querySelector('[data-slot="tools-label"]');

    root.dataset.toolsOpen = open ? '1' : '0';
    if (toolsBody) toolsBody.hidden = !open;
    if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (label) label.textContent = open ? '返回运行概览' : '管理与调整';

    root.querySelectorAll('[data-tools-tab]').forEach((button) => {
        const active = button.getAttribute('data-tools-tab') === hudToolsPanel;
        button.setAttribute('aria-selected', active ? 'true' : 'false');
        button.tabIndex = active ? 0 : -1;
    });
    root.querySelectorAll('[data-tools-panel]').forEach((panelElement) => {
        panelElement.hidden = panelElement.getAttribute('data-tools-panel') !== hudToolsPanel;
    });
}

function bindHudViewportMode() {
    if (hudViewportSyncBound) return;
    const sync = () => syncHudViewportMode();
    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });
    hudViewportSyncBound = true;
}

function notify(message, type = 'info') {
    const toastr = window.toastr;
    if (!toastr) return;
    if (type === 'error') toastr.error(message, 'ST 物联桥接');
    else if (type === 'success') toastr.success(message, 'ST 物联桥接');
    else if (type === 'warn') toastr.warning(message, 'ST 物联桥接');
    else toastr.info(message, 'ST 物联桥接');
}

function hasSeenSafetyNotice() {
    try {
        return localStorage.getItem(SAFETY_NOTICE_KEY) === SAFETY_NOTICE_VERSION;
    } catch (_) {
        return false;
    }
}

function markSafetyNoticeSeen() {
    try {
        localStorage.setItem(SAFETY_NOTICE_KEY, SAFETY_NOTICE_VERSION);
    } catch (_) {}
}

function closeSafetyNotice({ remember = false } = {}) {
    if (safetyNoticeTimer) {
        clearInterval(safetyNoticeTimer);
        safetyNoticeTimer = null;
    }
    if (remember) markSafetyNoticeSeen();
    const notice = document.getElementById(SAFETY_NOTICE_ID);
    const hud = document.getElementById(HUD_ROOT_ID);
    if (hud) delete hud.dataset.safetyExpanded;
    if (notice?.dataset.restoreCollapsed === '1' && hud) {
        hud.classList.add('collapsed');
        hud.dataset.autoCollapsed = '0';
    }
    notice?.remove();
    if (notice?.dataset.restoreCollapsed !== '1') syncHudViewportMode();
}

function scheduleSafetyNotice() {
    if (safetyNoticeScheduled || safetyNoticeAutoPresented || document.getElementById(SAFETY_NOTICE_ID)) return;
    safetyNoticeScheduled = true;

    const scheduledAt = Date.now();
    const reveal = async () => {
        if (document.getElementById(SAFETY_NOTICE_ID)) {
            safetyNoticeScheduled = false;
            return;
        }

        const startupOverlayVisible = ['preloader', 'loader'].some((id) => {
            const element = document.getElementById(id);
            if (!element) return false;
            const style = window.getComputedStyle(element);
            return style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity || 1) !== 0;
        });

        if (startupOverlayVisible && Date.now() - scheduledAt < SAFETY_NOTICE_MAX_WAIT_MS) {
            window.setTimeout(reveal, 250);
            return;
        }

        let status = null;
        try {
            status = await fetchPlugin('/status', { headers: iotAuthHeaders() });
        } catch (_) {}
        window.setTimeout(() => {
            safetyNoticeScheduled = false;
            safetyNoticeAutoPresented = true;
            showSafetyNotice({
                force: true,
                enableOnAccept: status?.safetyConsentAccepted !== true,
            });
        }, SAFETY_NOTICE_DELAY_MS);
    };

    if (document.readyState === 'complete') reveal();
    else window.addEventListener('load', reveal, { once: true });
}

function showSafetyNotice({ force = false, enableOnAccept = false } = {}) {
    if (document.getElementById(SAFETY_NOTICE_ID)) return;
    if (!force && hasSeenSafetyNotice()) return;

    const hud = ensureHud();
    const wasCollapsed = hud.classList.contains('collapsed');
    hud.dataset.safetyExpanded = '1';
    if (wasCollapsed) {
        hud.classList.remove('collapsed');
        hud.dataset.autoCollapsed = '0';
    }

    const root = document.createElement('section');
    root.id = SAFETY_NOTICE_ID;
    root.className = 'st-iot-safety-notice';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'false');
    root.setAttribute('aria-labelledby', 'st-iot-safety-notice-title');
    if (wasCollapsed) root.dataset.restoreCollapsed = '1';
    if (enableOnAccept) root.dataset.enableOnAccept = '1';
    root.innerHTML = `
        <div class="st-iot-safety-dialog">
            <div class="st-iot-safety-kicker">ST IOT BRIDGE</div>
            <h2 id="st-iot-safety-notice-title">开始前的安全确认</h2>
            <p class="st-iot-safety-lead">本插件会向真实设备发送控制指令。请确认你本人拥有随时停止的决定权，并且了解当前设备的状态。</p>
            <ul class="st-iot-safety-list">
                <li>仅在清醒、自愿且可以立即停止使用的情况下继续。</li>
                <li>开始前确认设备连接、佩戴和周边环境都处于可控状态。</li>
                <li>出现疼痛、不适、麻木、皮肤异常或任何疑虑时，立即暂停总控并停止使用。</li>
            </ul>
            <div class="st-iot-safety-countdown" data-slot="countdown" aria-live="polite">安全声明将在 ${SAFETY_NOTICE_READ_SECONDS} 秒后可关闭</div>
            <div class="st-iot-safety-actions">
                <button type="button" class="st-iot-safety-btn subtle interactable" data-action="dismiss" disabled>暂不使用</button>
                <button type="button" class="st-iot-safety-btn primary interactable" data-action="accept" disabled>我已了解，继续</button>
            </div>
        </div>
    `;

    root.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-action]');
        if (!button || button.disabled) return;
        const action = button.getAttribute('data-action');
        const allActions = root.querySelectorAll('[data-action]');
        allActions.forEach((item) => { item.disabled = true; });
        try {
            if (action === 'dismiss') {
                await fetchPlugin('/settings', {
                    method: 'POST',
                    headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ enabled: false, safetyConsentVersion: '' }),
                });
                closeSafetyNotice({ remember: false });
                notify('真实设备控制已关闭。重新使用前需要再次完成安全确认。', 'info');
            }
            if (action === 'accept') {
                const settings = {
                    safetyConsentVersion: SAFETY_NOTICE_VERSION,
                    ...(root.dataset.enableOnAccept === '1'
                        ? { enabled: true, strengthEnabled: true, shockEnabled: true }
                        : {}),
                };
                await fetchPlugin('/settings', {
                    method: 'POST',
                    headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify(settings),
                });
                closeSafetyNotice({ remember: true });
                notify('安全确认完成。请先从低风险测试开始。', 'success');
                window.setTimeout(showPermissionCoachmark, 260);
            }
            await refreshHudData();
        } catch (error) {
            allActions.forEach((item) => { item.disabled = false; });
            notify(error?.message || '安全确认保存失败', 'error');
        }
    });

    hud.appendChild(root);

    const countdown = root.querySelector('[data-slot="countdown"]');
    const actions = root.querySelectorAll('[data-action]');
    let remaining = SAFETY_NOTICE_READ_SECONDS;
    safetyNoticeTimer = window.setInterval(() => {
        remaining -= 1;
        if (remaining > 0) {
            if (countdown) countdown.textContent = `安全声明将在 ${remaining} 秒后可关闭`;
            return;
        }
        clearInterval(safetyNoticeTimer);
        safetyNoticeTimer = null;
        actions.forEach((button) => { button.disabled = false; });
        if (countdown) countdown.textContent = '已阅读，可选择继续或暂不使用';
    }, 1000);
}

function hasSeenPermissionCoachmark() {
    try {
        return localStorage.getItem(HUD_PERMISSION_GUIDE_KEY) === '1';
    } catch (_) {
        return false;
    }
}

function markPermissionCoachmarkSeen() {
    try {
        localStorage.setItem(HUD_PERMISSION_GUIDE_KEY, '1');
    } catch (_) {}
}

function showPermissionCoachmark() {
    if (hasSeenPermissionCoachmark()) return;
    const hud = ensureHud();
    const controls = hud.querySelector('.st-iot-hud-actions');
    if (!controls || hud.querySelector('.st-iot-hud-permission-guide')) return;

    const target = resolveHudTarget(hudSnapshot.status, hudSnapshot.devices);
    if (!deviceConnection(target).controlReady) return;

    const guide = document.createElement('div');
    guide.className = 'st-iot-hud-permission-guide';
    guide.setAttribute('role', 'status');
    guide.innerHTML = `
        <span><strong>连接后默认开放</strong> 总控、震动与电击均允许小念随剧情支配，但不会立即输出。点任一项暂停并归零，再点即可恢复。</span>
        <button type="button" class="interactable" aria-label="知道了"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    `;
    guide.querySelector('button')?.addEventListener('click', () => {
        markPermissionCoachmarkSeen();
        guide.remove();
    });
    controls.insertAdjacentElement('afterend', guide);
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isUserInteractingWithin(container) {
    if (!container) return false;
    const active = document.activeElement;
    if (!active || active === document.body) return false;
    return container.contains(active);
}

function formatTime(value) {
    if (!value) return '—';
    try {
        return new Date(value).toLocaleTimeString();
    } catch (_) {
        return String(value);
    }
}

function formatDurationMs(ms) {
    const value = Number(ms);
    if (!Number.isFinite(value)) return '—';
    if (value >= 1000 && value % 1000 === 0) return `${value / 1000}s`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}s`;
    return `${value}ms`;
}

function hudChannelLimit(status = {}, field, max) {
    const value = Number(status?.[field] ?? status?.maxValue);
    return Number.isFinite(value) ? Math.max(0, Math.min(max, Math.round(value))) : 0;
}

function hudStrengthMax(status = {}) {
    return hudChannelLimit(status, 'strengthMax', 255);
}

function hudVoltageMax(status = {}) {
    return hudChannelLimit(status, 'voltageMax', 100);
}

function formatReportingMode(ms) {
    const value = Number(ms);
    if (!Number.isFinite(value)) return '未知';
    if (value <= 250) return '实时';
    if (value <= 1000) return '平衡';
    return '省电';
}

function formatSafetySummary(status = {}) {
    return `震动 ${hudStrengthMax(status)}/255，电击 ${hudVoltageMax(status)}V，单次最长 ${formatDurationMs(status.maxDurationMs)}，冷却 ${formatDurationMs(status.cooldownMs)}`;
}

function deviceIdOf(device) {
    return device?.id || device?.deviceId || '';
}

function deviceLabel(device) {
    if (!device) return '未选择设备';
    return device?.name || device?.nickname || deviceIdOf(device) || '未命名设备';
}

function baseDeviceState(device) {
    return device?.data || device?.properties || device?.state || {};
}

function deviceState(device) {
    const base = baseDeviceState(device);
    const targetId = deviceIdOf(device);
    if (targetId && targetId === hudMonitorTargetId && hudMonitorState) {
        return { ...base, ...hudMonitorState };
    }
    return base;
}

function deviceConnection(device) {
    const info = device?.connection || {};
    const state = deviceState(device);
    const reportedOnline = typeof info.reportedOnline === 'boolean'
        ? info.reportedOnline
        : (typeof device?.connected === 'boolean' ? device.connected : (typeof device?.online === 'boolean' ? device.online : false));
    const bleLinked = typeof info.bleLinked === 'boolean'
        ? info.bleLinked
        : (typeof state.ble_connected === 'boolean' ? state.ble_connected : Boolean(state.ble_name || state.ble_address || state.ble));

    let transport = info.transport || state.transport || state.connection_source || '';
    let transportCode = String(info.transportCode || transport || '').trim().toLowerCase();
    if (transportCode.includes('bluetooth') || transportCode.includes('ble')) transportCode = 'ble';
    else if (transportCode.includes('mqtt')) transportCode = 'mqtt';
    if (!transportCode && bleLinked) transportCode = 'ble';
    if (!transportCode && reportedOnline) transportCode = 'mqtt';
    const transportLabel = transportCode === 'ble'
        ? 'BLE'
        : (transportCode === 'mqtt' ? 'MQTT' : (String(transport || '').trim() || ''));
    if (!transport) transport = transportLabel || '未知';

    let summary = info.summary || '';
    if (!summary) {
        if (reportedOnline && transportCode === 'ble') summary = 'BLE 直连在线';
        else if (reportedOnline && transportLabel) summary = `${transportLabel} 在线`;
        else if (reportedOnline) summary = '设备在线';
        else if (transportLabel) summary = `${transportLabel} 等待重连`;
        else if (bleLinked) summary = '只有 BLE 桥接记录';
        else summary = '离线';
    }

    return {
        reportedOnline,
        bleLinked,
        transport,
        transportCode,
        transportLabel,
        summary,
        controlReady: info.controlReady !== undefined ? !!info.controlReady : reportedOnline,
    };
}

function deviceSupportsCapability(device, capability) {
    const caps = new Set([
        ...(Array.isArray(device?.capabilities) ? device.capabilities : []),
        ...(Array.isArray(device?.bridgeCapabilities) ? device.bridgeCapabilities : []),
    ]);
    return caps.has(capability);
}

function isOnlineDevice(device) {
    return !!deviceConnection(device).reportedOnline;
}

function resolveHudTarget(status = {}, devices = []) {
    const list = Array.isArray(devices) ? devices : [];
    const defaultId = String(status.defaultDeviceId || '').trim();
    if (defaultId) {
        return list.find((device) => deviceIdOf(device) === defaultId) || {
            id: defaultId,
            name: '固定设备',
            connected: false,
            selectionMissing: true,
            connection: {
                reportedOnline: false,
                onlineState: 'offline',
                controlReady: false,
                summary: '固定设备未发现',
            },
        };
    }
    return list.find((device) => isOnlineDevice(device))
        || list[0]
        || null;
}

function resolvePreferredToolDeviceId({ explicitDeviceId = '', preferredCapability = '', preferredType = '' } = {}) {
    if (explicitDeviceId) return explicitDeviceId;

    const status = hudSnapshot.status || {};
    const devices = Array.isArray(hudSnapshot.devices) ? hudSnapshot.devices : [];
    const currentTarget = resolveHudTarget(status, devices);
    const currentTargetId = deviceIdOf(currentTarget);
    const onlineDevices = devices.filter((device) => isOnlineDevice(device));

    const matches = (device) => {
        if (!device) return false;
        if (preferredType && (device.type || device.deviceType) !== preferredType) return false;
        if (preferredCapability && !deviceSupportsCapability(device, preferredCapability)) return false;
        return true;
    };

    if (status.defaultDeviceId) return status.defaultDeviceId;

    if (currentTargetId && matches(currentTarget)) {
        return currentTargetId;
    }

    const onlineMatch = onlineDevices.find((device) => matches(device));
    if (onlineMatch) return deviceIdOf(onlineMatch);

    const anyMatch = devices.find((device) => matches(device));
    if (anyMatch) return deviceIdOf(anyMatch);

    return currentTargetId || '';
}

function describeLogEntry(entry = {}) {
    if (!entry || typeof entry !== 'object') return '暂无记录';
    if (entry.kind === 'capability') {
        return `${entry.capability || 'capability'}.${entry.action || 'action'}`;
    }
    if (entry.kind === 'command') {
        return entry.controlPath || entry.deviceType || '设备触发';
    }
    if (entry.kind === 'stop') {
        return entry.scope === 'all' ? '全部停止' : '紧急停止';
    }
    return entry.kind || '操作';
}

function isAiExecutionEntry(entry = {}) {
    return ['sillytavern-ai', 'game-engine'].includes(String(entry.source || ''))
        && ['command', 'capability', 'game-output', 'auto-stop', 'stop'].includes(String(entry.kind || ''));
}

function executionChannel(entry = {}) {
    const hint = `${entry.capability || ''} ${entry.channel || ''} ${entry.controlPath || ''}`.toLowerCase();
    if (/shock|voltage/.test(hint)) return { key: 'shock', label: '电击' };
    if (/strength|vibe|power|start/.test(hint)) return { key: 'strength', label: '震动' };
    return { key: '', label: '设备' };
}

function describeHudExecution(entries = [], state = {}) {
    const entry = (Array.isArray(entries) ? entries : []).find(isAiExecutionEntry);
    if (!entry) return { tone: 'muted', text: 'AI 尚未发送真机动作' };

    const actor = entry.source === 'game-engine' ? '玩法' : 'AI';
    const channel = executionChannel(entry);
    if (entry.ok === false) {
        return { tone: 'danger', text: `${actor} ${channel.label}执行失败` };
    }
    if (entry.kind === 'auto-stop') {
        return {
            tone: entry.confirmed === true ? 'ok' : 'warn',
            text: entry.confirmed === true ? `${actor} ${channel.label}已确认停止` : `${actor} ${channel.label}自动停止已受理`,
        };
    }
    if (entry.kind === 'stop' || entry.action === 'stop') {
        return {
            tone: entry.confirmed === true ? 'ok' : 'warn',
            text: entry.confirmed === true ? `${actor} 已确认停止${channel.label}` : `${actor} 停止${channel.label}已受理`,
        };
    }

    const requested = firstDefined(entry.requestedValue, entry.input?.requestedValue, entry.value);
    const applied = firstDefined(entry.value, entry.input?.value, entry.input?.voltage);
    const transition = requested !== undefined && applied !== undefined && Number(requested) !== Number(applied)
        ? `${formatHudMetricNumber(requested)}→${formatHudMetricNumber(applied)}`
        : formatHudMetricNumber(applied ?? requested ?? 0);
    const evidence = entry.confirmed === true && entry.verification === 'device-readback'
        ? '真机已回读'
        : '网关已受理';
    const observed = channel.key === 'strength'
        ? firstDefined(state.power, state.strength)
        : firstDefined(state.voltage, state.shockVoltage);
    const observedText = observed !== undefined ? ` · 当前 ${formatHudMetricNumber(observed)}` : '';
    return {
        tone: entry.confirmed === true ? 'ok' : 'warn',
        text: `${actor} 请求${channel.label} ${transition} · ${evidence}${observedText}`,
    };
}

function syncHudQuickSelection(status = {}, devices = []) {
    hudQuickSelectedDeviceId = String(status.defaultDeviceId || '').trim();
}

function renderHudDevicePicker(status = {}, devices = []) {
    syncHudQuickSelection(status, devices);
    const selectedId = hudQuickSelectedDeviceId;
    const list = Array.isArray(devices) ? devices : [];
    const target = list.find((device) => deviceIdOf(device) === selectedId) || resolveHudTarget(status, list);
    const selectedExists = !selectedId || list.some((device) => deviceIdOf(device) === selectedId);
    const automaticLabel = target && !selectedId ? `自动选择 · ${deviceLabel(target)}` : '自动选择设备';
    const connection = deviceConnection(target);
    const presentation = hudConnectionPresentation(connection, target);

    return `
        <label class="st-iot-hud-device-picker" title="${escapeHtml(target ? `${deviceLabel(target)} · ${deviceIdOf(target)}` : '当前没有可用设备')}">
            <i class="fa-solid fa-plug" aria-hidden="true"></i>
            <select class="interactable" data-setting="default-device" aria-label="当前设备">
                <option value=""${selectedId ? '' : ' selected'}>${escapeHtml(automaticLabel)}</option>
                ${selectedExists ? '' : `<option value="${escapeHtml(selectedId)}" selected>固定设备未发现</option>`}
                ${(Array.isArray(devices) ? devices : []).map((device) => {
                    const id = deviceIdOf(device);
                    const selected = id === selectedId ? ' selected' : '';
                    return `<option value="${escapeHtml(id)}"${selected}>${escapeHtml(deviceLabel(device))}</option>`;
                }).join('')}
            </select>
        </label>
        <span class="st-iot-hud-link-state" data-slot="connection-state" data-tone="${escapeHtml(presentation.tone)}" title="${escapeHtml(presentation.title)}" aria-label="${escapeHtml(presentation.title)}">
            <span class="st-iot-hud-status-dot" aria-hidden="true"></span>
            <strong data-slot="connection-label">${escapeHtml(presentation.label)}</strong>
        </span>
    `;
}

function hudConnectionPresentation(connection = {}, target = null) {
    const transport = connection.transportLabel || '';
    if (connection.controlReady) {
        return {
            tone: 'ok',
            label: transport || '在线',
            title: connection.summary || `${transport || '设备'}在线`,
        };
    }
    if (transport) {
        return {
            tone: 'warn',
            label: `${transport} 重连`,
            title: `${connection.summary || `${transport} 已断开`}；设备开机后会继续尝试重连`,
        };
    }
    return {
        tone: target ? 'danger' : 'muted',
        label: target ? '离线' : '待接入',
        title: target ? (connection.summary || '设备离线，当前链路来源未知') : '尚未发现设备',
    };
}

function hudRegionHasFocus(target) {
    const active = document.activeElement;
    return !!(target && active && (active === target || target.contains(active)));
}

function syncHudRegionHtml(target, html, renderKey) {
    if (!target) return false;
    const key = String(renderKey ?? html);
    if (target.dataset.renderKey === key && target.childNodes.length > 0) return false;
    if (hudRegionHasFocus(target)) {
        target.dataset.pendingRenderKey = key;
        return false;
    }
    target.innerHTML = html;
    target.dataset.renderKey = key;
    delete target.dataset.pendingRenderKey;
    return true;
}

function hudDevicePickerKey(status = {}, devices = []) {
    return JSON.stringify([
        String(status.defaultDeviceId || ''),
        (Array.isArray(devices) ? devices : []).map((device) => [
            deviceIdOf(device),
            deviceLabel(device),
            isOnlineDevice(device),
        ]),
    ]);
}

function syncHudDevicePicker(targetBlock, status = {}, devices = []) {
    if (!targetBlock) return;
    syncHudQuickSelection(status, devices);
    const nextKey = hudDevicePickerKey(status, devices);
    let select = targetBlock.querySelector('[data-setting="default-device"]');
    const listChanged = targetBlock.dataset.devicePickerKey !== nextKey;

    if (!select || (listChanged && !hudRegionHasFocus(targetBlock))) {
        targetBlock.innerHTML = renderHudDevicePicker(status, devices);
        targetBlock.dataset.devicePickerKey = nextKey;
        select = targetBlock.querySelector('[data-setting="default-device"]');
    }

    if (select && !hudRegionHasFocus(targetBlock) && !select.disabled && select.value !== hudQuickSelectedDeviceId) {
        select.value = hudQuickSelectedDeviceId;
    }

    const selectedId = select?.value || hudQuickSelectedDeviceId;
    const list = Array.isArray(devices) ? devices : [];
    const target = list.find((device) => deviceIdOf(device) === selectedId) || resolveHudTarget(status, list);
    const presentation = hudConnectionPresentation(deviceConnection(target), target);
    const stateNode = targetBlock.querySelector('[data-slot="connection-state"]');
    const labelNode = targetBlock.querySelector('[data-slot="connection-label"]');
    if (stateNode) {
        stateNode.dataset.tone = presentation.tone;
        stateNode.title = presentation.title;
        stateNode.setAttribute('aria-label', presentation.title);
    }
    if (labelNode) labelNode.textContent = presentation.label;
}

function renderHudSafetyConfig(status = {}) {
    const strengthMax = hudStrengthMax(status);
    const voltageMax = hudVoltageMax(status);
    return `
        <div class="st-iot-hud-safety-limits">
            <div class="st-iot-hud-control-head">
                <strong>剧情控制上限</strong>
                <span>按输出通道分别生效</span>
            </div>
            <label class="st-iot-hud-safety-slider">
                <span>震动强度 <output data-safety-output="strengthMax">${escapeHtml(strengthMax)}</output> / 255</span>
                <input class="interactable" data-setting="safety-strength-max" type="range" min="0" max="255" value="${escapeHtml(strengthMax)}">
            </label>
            <label class="st-iot-hud-safety-slider">
                <span>电击电压 <output data-safety-output="voltageMax">${escapeHtml(voltageMax)}</output>V / 100V</span>
                <input class="interactable" data-setting="safety-voltage-max" type="range" min="0" max="100" value="${escapeHtml(voltageMax)}">
            </label>
            <label class="st-iot-hud-safety-slider">
                <span>单次最长 <output data-safety-output="maxDurationMs">${escapeHtml(status.maxDurationMs ?? 100)}</output>ms</span>
                <input class="interactable" data-setting="safety-max-duration" type="range" min="100" max="30000" step="100" value="${escapeHtml(status.maxDurationMs ?? 100)}">
            </label>
            <label class="st-iot-hud-safety-slider">
                <span>冷却 <output data-safety-output="cooldownMs">${escapeHtml(status.cooldownMs ?? 0)}</output>ms</span>
                <input class="interactable" data-setting="safety-cooldown" type="range" min="0" max="60000" step="100" value="${escapeHtml(status.cooldownMs ?? 0)}">
            </label>
            <div class="st-iot-hud-subactions">
                <button type="button" class="st-iot-hud-btn interactable" data-action="save-safety-limits">保存上限</button>
            </div>
        </div>
        <div class="st-iot-hud-inline-note">预设会同时覆盖两条通道、时长和冷却。</div>
        <div class="st-iot-hud-subactions">
            ${Object.entries(HUD_SAFETY_PROFILES).map(([key, profile]) => `
                <button
                    type="button"
                    class="st-iot-hud-btn interactable"
                    data-action="apply-safety-profile"
                    data-profile="${escapeHtml(key)}"
                    title="${escapeHtml(profile.note)}"
                >${escapeHtml(profile.label)}</button>
            `).join('')}
        </div>
    `;
}

const PROVISION_STAGE_LABELS = {
    scanning: '正在扫描 BLE 设备',
    created: '会话已创建，待选择 Wi-Fi',
    awaiting_wifi: '待填写 Wi-Fi 信息',
    connecting: '正在写入 Wi-Fi 并等待设备上线',
    // 后端在 Wi-Fi 信息齐备后进入该阶段，由兜底分支渲染「应用配置」按钮。
    // 缺这条映射会让状态栏直接显示英文 key。
    ready_to_apply: 'Wi-Fi 已就绪，可应用配置',
    awaiting_mqtt: '等待设备通过 MQTT 上线',
    firmware_update_required: '设备固件需要先升级才能配置 broker',
    completed: '配网完成',
    failed: '配网失败',
};

function provisionStageLabel(stage) {
    return PROVISION_STAGE_LABELS[stage] || stage || '未知阶段';
}

function renderHudProvisioning() {
    const { scanning, scanDevices, scanError, session, sessionError, notice } = provisionState;
    const noticeHtml = notice.text
        ? `<div class="st-iot-hud-inline-note" data-tone="${escapeHtml(notice.tone || 'muted')}">${escapeHtml(notice.text)}</div>`
        : '';

    if (session) {
        return `${noticeHtml}${renderProvisionSessionCard(session, sessionError)}`;
    }

    const deviceRows = scanDevices.length
        ? scanDevices.map((device) => {
            const label = device.name || device.bleName || device.deviceId || device.bleAddress || '未知设备';
            const address = device.bleAddress || device.deviceId || '';
            return `
                <div class="st-iot-hud-provision-device">
                    <div>
                        <div class="st-iot-hud-target-name">${escapeHtml(label)}</div>
                        <div class="st-iot-hud-target-meta st-iot-hud-mono">${escapeHtml(address)}</div>
                    </div>
                    <button
                        type="button"
                        class="st-iot-hud-btn interactable"
                        data-action="provision-create-session"
                        data-device-id="${escapeHtml(device.deviceId || '')}"
                        data-ble-address="${escapeHtml(device.bleAddress || '')}"
                        data-ble-name="${escapeHtml(device.bleName || device.name || '')}"
                    >开始配网</button>
                </div>
            `;
        }).join('')
        : '<div class="st-iot-hud-empty">尚未扫描到 BLE 设备，点击下方按钮开始扫描。</div>';

    const scanErrorHtml = scanError
        ? `<div class="st-iot-hud-inline-note" data-tone="danger">${escapeHtml(scanError)}</div>`
        : '';

    return `
        ${noticeHtml}
        <div class="st-iot-hud-inline-note">扫描附近的 BLE 设备，通过 Wi-Fi/MQTT 完成配网，无需打开管理面板。</div>
        <div class="st-iot-hud-subactions">
            <button type="button" class="st-iot-hud-btn interactable ${scanning ? 'is-loading' : ''}" data-action="provision-scan" ${scanning ? 'disabled aria-busy="true"' : ''}>
                ${scanning ? '扫描中…（真实 BLE 硬件扫描，约 4-15 秒）' : '扫描 BLE 设备'}
            </button>
        </div>
        ${scanErrorHtml}
        <div class="st-iot-hud-provision-list">${deviceRows}</div>
    `;
}

function renderProvisionSessionCard(session, sessionError) {
    const stage = session.stage || '';
    const errorHtml = sessionError
        ? `<div class="st-iot-hud-inline-note" data-tone="danger">${escapeHtml(sessionError)}</div>`
        : '';
    const deviceLabelText = session.device?.bleName || session.device?.name || session.device?.deviceId || session.id;

    const header = `
        <div class="st-iot-hud-target-top">
            <div>
                <div class="st-iot-hud-target-name">${escapeHtml(deviceLabelText)}</div>
                <div class="st-iot-hud-target-meta">${escapeHtml(provisionStageLabel(stage))}</div>
            </div>
            <button type="button" class="st-iot-hud-btn interactable" data-action="provision-cancel-session">取消</button>
        </div>
    `;

    let body = '';
    if (stage === 'awaiting_wifi' || stage === 'created') {
        body = `
            <div class="st-iot-hud-provision-field">
                <input class="st-iot-hud-select interactable" data-provision-field="ssid" type="text" placeholder="Wi-Fi 名称 (SSID)" value="${escapeHtml(session.wifi?.ssid || '')}">
            </div>
            <div class="st-iot-hud-provision-field">
                <input class="st-iot-hud-select interactable" data-provision-field="password" type="password" placeholder="Wi-Fi 密码">
            </div>
            <div class="st-iot-hud-subactions">
                <button type="button" class="st-iot-hud-btn interactable" data-action="provision-save-wifi">保存 Wi-Fi</button>
                <button type="button" class="st-iot-hud-btn interactable" data-action="provision-connect">写入并连接</button>
            </div>
        `;
    } else if (stage === 'connecting' || stage === 'awaiting_mqtt') {
        body = `
            <div class="st-iot-hud-inline-note">设备正在联网，通常需要几十秒。也可以手动重新检查 MQTT 在线状态。</div>
            <div class="st-iot-hud-subactions">
                <button type="button" class="st-iot-hud-btn interactable" data-action="provision-check-mqtt">重新检查 MQTT</button>
            </div>
        `;
    } else if (stage === 'firmware_update_required') {
        body = `
            <div class="st-iot-hud-inline-note" data-tone="warn">当前固件需要先配置目标 broker 才能继续。</div>
            <div class="st-iot-hud-provision-field">
                <input class="st-iot-hud-select interactable" data-provision-field="broker-host" type="text" placeholder="Broker 地址" value="${escapeHtml(session.broker?.host || '')}">
            </div>
            <div class="st-iot-hud-provision-field">
                <input class="st-iot-hud-select interactable" data-provision-field="broker-port" type="text" placeholder="端口" value="${escapeHtml(session.broker?.port || '')}">
            </div>
            <div class="st-iot-hud-subactions">
                <button type="button" class="st-iot-hud-btn interactable" data-action="provision-save-broker">保存 Broker</button>
            </div>
        `;
    } else if (stage === 'completed') {
        body = `
            <div class="st-iot-hud-inline-note" data-tone="ok">设备已完成配网，可以在设备列表里查看在线状态。</div>
        `;
    } else if (stage === 'failed') {
        body = `
            <div class="st-iot-hud-inline-note" data-tone="danger">${escapeHtml(session.apply?.lastError || '配网失败，请重试或检查设备状态。')}</div>
            <div class="st-iot-hud-subactions">
                <button type="button" class="st-iot-hud-btn interactable" data-action="provision-apply">重新应用</button>
            </div>
        `;
    } else {
        body = `
            <div class="st-iot-hud-subactions">
                <button type="button" class="st-iot-hud-btn interactable" data-action="provision-apply">应用配置</button>
            </div>
        `;
    }

    return `${header}${errorHtml}${body}`;
}

function renderHudManualControls(target, status = {}) {
    if (!target) {
        return '<div class="st-iot-hud-empty">当前没有目标设备，无法试运行。</div>';
    }

    const rows = [];

    if (deviceSupportsCapability(target, 'strength')) {
        rows.push(`
            <div class="st-iot-hud-control-row">
                <div class="st-iot-hud-control-head">
                    <strong>强度 / 震动</strong>
                    <span>固定 ${Math.min(10, hudStrengthMax(status))} / ${Math.min(200, Number(status.maxDurationMs) || 100)}ms，自动停止</span>
                </div>
                <div class="st-iot-hud-subactions">
                    <button type="button" class="st-iot-hud-btn interactable" data-action="test-vibe">轻震试运行</button>
                </div>
            </div>
        `);
    }

    if (deviceSupportsCapability(target, 'shock')) {
        rows.push(`
            <div class="st-iot-hud-control-row">
                <div class="st-iot-hud-control-head">
                    <strong>电击 / 脉冲</strong>
                    <span>固定 ${Math.min(5, hudVoltageMax(status))}V / ${Math.min(200, Number(status.maxDurationMs) || 100)}ms，自动停止</span>
                </div>
                <div class="st-iot-hud-subactions">
                    <button type="button" class="st-iot-hud-btn interactable" data-action="test-shock">低电击试运行</button>
                </div>
            </div>
        `);
    }

    return `
        <div class="st-iot-hud-inline-note">
            仅在本人确认后执行低强度短时试运行；剧情运行由 AI 权限和安全上限共同约束。
        </div>
        ${rows.length ? rows.join('') : '<div class="st-iot-hud-empty">当前设备没有可用的控制能力。</div>'}
    `;
}

function controllerChannelLabel(channel = '') {
    const labels = {
        sillytavern: '酒馆剧情',
        'control-panel': '设备精灵',
        'deviceapi-browser': '网页玩法',
        'play-session': '本地玩法',
        'local-gateway': '本机设备服务',
    };
    return labels[channel] || '其他控制入口';
}

function renderSharedControlCard(status = {}) {
    const hub = status.controllerHub;
    if (!hub || typeof hub !== 'object') {
        return '<div class="st-iot-hud-empty">控制权状态暂不可用，请更新本机设备服务。</div>';
    }

    const owner = hub.owner || null;
    const viewerOwns = hub.viewerOwnsControl === true;
    const badgeTone = !owner ? 'ok' : (viewerOwns ? 'ok' : (owner.isBridgeSession ? 'danger' : 'warn'));
    const badgeText = !owner
        ? '当前空闲'
        : (viewerOwns ? '酒馆控制中' : (owner.isBridgeSession ? '玩法占用中' : '其他端控制中'));
    const ownerLabel = owner
        ? (owner.label || controllerChannelLabel(owner.channel || '') || owner.clientId || '未知控制者')
        : '当前没有活动控制者';
    const metaParts = owner
        ? [
            controllerChannelLabel(owner.channel || ''),
            owner.deviceId ? `设备 ${owner.deviceId}` : '',
            owner.source === 'bridge' ? '本地玩法会话' : '设备动作',
        ].filter(Boolean)
        : ['统一设备控制'];
    const when = owner?.touchedAt ? formatTime(owner.touchedAt) : '刚刚';
    const action = owner?.action || '最近有控制动作';
    const note = !owner
        ? '谁最后一次真实下发控制，谁就会显示在这里。'
        : (viewerOwns
            ? `当前酒馆页最近一次接管时间 ${when}，动作 ${action}。`
            : `${ownerLabel} 最近一次控制时间 ${when}，动作 ${action}。`);
    const bridgeNote = hub.activeBridgeSession ? '本地玩法正在使用设备控制权。' : '';
    const disabledAttr = status.gatewayReachable === false ? ' disabled' : '';

    return `
        <div class="st-iot-hud-target-top">
            <div>
                <div class="st-iot-hud-target-name">${escapeHtml(ownerLabel)}</div>
                <div class="st-iot-hud-target-meta">${escapeHtml(metaParts.join(' · '))}</div>
            </div>
            <span class="st-iot-hud-badge" data-tone="${escapeHtml(badgeTone)}">${escapeHtml(badgeText)}</span>
        </div>
        <div class="st-iot-hud-target-note">${escapeHtml(note)}</div>
        ${bridgeNote ? `<div class="st-iot-hud-target-note">${escapeHtml(bridgeNote)}</div>` : ''}
        <div class="st-iot-hud-subactions">
            <button type="button" class="st-iot-hud-btn interactable" data-action="claim-control"${disabledAttr}>声明当前控制</button>
            <button type="button" class="st-iot-hud-btn interactable" data-action="release-control"${disabledAttr}>释放</button>
        </div>
    `;
}

function renderAiAutonomyCard(status = {}) {
    const autonomy = status.aiAutonomy === 'passive' ? 'passive' : 'active';
    const isActive = autonomy === 'active';
    const badgeTone = isActive ? 'accent' : 'ok';
    const badgeText = isActive ? 'AI 主动' : 'AI 被动';
    const note = isActive
        ? 'AI 角色可以在对话中主动触发设备输出（震动/电击等）。'
        : 'AI 角色只能停止输出，不能主动发起新的设备输出；由你手动控制。';
    const disabledAttr = status.gatewayReachable === false ? ' disabled' : '';

    return `
        <div class="st-iot-hud-target-top">
            <div>
                <div class="st-iot-hud-target-name">AI 自主控制</div>
                <div class="st-iot-hud-target-meta">决定角色是否能主动下发设备指令</div>
            </div>
            <span class="st-iot-hud-badge" data-tone="${escapeHtml(badgeTone)}">${escapeHtml(badgeText)}</span>
        </div>
        <div class="st-iot-hud-target-note">${escapeHtml(note)}</div>
        <div class="st-iot-hud-subactions">
            <button type="button" class="st-iot-hud-btn interactable" data-action="toggle-ai-autonomy"${disabledAttr}>${isActive ? '切换为 AI 被动' : '切换为 AI 主动'}</button>
        </div>
    `;
}

function formatHudMetricNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '0';
    return number.toLocaleString('zh-CN', { maximumFractionDigits: 1 });
}

function hudInputTone(percent) {
    if (percent >= 85) return 'danger';
    if (percent >= 65) return 'warn';
    if (percent > 0) return 'accent';
    return 'muted';
}

function hudInputItems(state = {}) {
    const inputs = [];
    const addInput = (kind, label, value, ceiling = 100) => {
        if (value === undefined || value === null || value === '') return;
        const percent = outputPercent(value, ceiling);
        inputs.push({
            kind,
            label,
            value: `${formatHudMetricNumber(value)}kPa`,
            percent,
            tone: hudInputTone(percent),
        });
    };

    addInput('pressure', '气压', state.pressure);
    addInput('pressure1', '踮脚', state.pressure1);
    return inputs;
}

function renderHudInputStatus(state = {}) {
    const inputs = hudInputItems(state);

    const inputRows = inputs.length
        ? inputs.map((input) => `
            <div class="st-iot-hud-input-row" data-input-kind="${escapeHtml(input.kind)}" data-tone="${escapeHtml(input.tone)}">
                <span class="st-iot-hud-rail-meta">
                    <span class="st-iot-hud-input-label">${escapeHtml(input.label)}</span>
                    <strong class="st-iot-hud-input-value" data-input-value>${escapeHtml(input.value)}</strong>
                </span>
                <span class="st-iot-hud-input-track" data-input-track role="meter" aria-label="${escapeHtml(`${input.label} ${input.value}`)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${input.percent.toFixed(1)}">
                    <span class="st-iot-hud-input-fill" data-input-fill style="transform:scaleX(${(input.percent / 100).toFixed(4)})"></span>
                    <strong class="st-iot-hud-rail-percent" data-input-percent>${input.percent.toFixed(0)}%</strong>
                </span>
            </div>
        `).join('')
        : '<div class="st-iot-hud-empty">当前设备暂无感应输入。</div>';

    return `
        <div class="st-iot-hud-input">
            <div class="st-iot-hud-input-rails">${inputRows}</div>
        </div>
    `;
}

function syncHudInputStatus(target, state = {}) {
    if (!target) return;
    const inputs = hudInputItems(state);
    const signature = inputs.map((input) => input.kind).join('|') || 'empty';
    if (target.dataset.inputSignature !== signature || !target.querySelector('.st-iot-hud-input')) {
        target.innerHTML = renderHudInputStatus(state);
        target.dataset.inputSignature = signature;
    }
    for (const input of inputs) {
        const row = target.querySelector(`[data-input-kind="${input.kind}"]`);
        if (!row) continue;
        row.dataset.tone = input.tone;
        const valueNode = row.querySelector('[data-input-value]');
        const track = row.querySelector('[data-input-track]');
        const fill = row.querySelector('[data-input-fill]');
        const percentNode = row.querySelector('[data-input-percent]');
        if (valueNode) valueNode.textContent = input.value;
        if (track) {
            track.setAttribute('aria-label', `${input.label} ${input.value}`);
            track.setAttribute('aria-valuenow', input.percent.toFixed(1));
        }
        if (fill) fill.style.transform = `scaleX(${(input.percent / 100).toFixed(4)})`;
        if (percentNode) percentNode.textContent = `${input.percent.toFixed(0)}%`;
    }
}

function hudRuntimeTelemetryModel(state = {}, liveMeta = {}, controller = {}) {
    const batteryAvailable = state.battery !== undefined && state.battery !== null;
    const battery = batteryAvailable ? Math.max(0, Math.min(100, numberOrZero(state.battery))) : 0;
    const batteryTone = !batteryAvailable ? 'muted' : (battery <= 15 ? 'danger' : (battery <= 35 ? 'warn' : 'ok'));
    const reportDelayMs = Number(state.report_delay_ms);
    const hasReportDelay = Number.isFinite(reportDelayMs) && reportDelayMs > 0;
    const isFastReporting = liveMeta.connected && hasReportDelay && reportDelayMs <= 500;
    const liveTone = isFastReporting
        ? 'ok'
        : (liveMeta.connected || liveMeta.phase === 'retrying' ? 'warn' : 'muted');
    const liveText = liveMeta.connected
        ? (hasReportDelay ? `${reportDelayMs}ms` : '提速中')
        : (liveMeta.phase === 'retrying' ? '重连中' : (liveMeta.phase === 'connecting' ? '连接中' : '轮询'));
    const liveTitle = liveMeta.connected
        ? (isFastReporting
            ? `传感器高速上报 ${reportDelayMs}ms`
            : `实时链路已连接，设备上报仍为 ${hasReportDelay ? `${reportDelayMs}ms` : '待确认'}`)
        : '实时链路不可用，当前使用状态轮询';

    return {
        battery: {
            value: battery,
            tone: batteryTone,
            text: batteryAvailable ? `${Math.round(battery)}%` : '--',
            title: batteryAvailable ? `设备电量 ${Math.round(battery)}%` : '设备未上报电量',
        },
        live: { tone: liveTone, text: liveText, title: liveTitle },
        controller: {
            tone: controller.tone || 'muted',
            text: controller.shortText || controller.text || '未知',
            title: `当前控制权：${controller.text || '未知'}`,
        },
    };
}

function renderHudRuntimeTelemetry(state = {}, liveMeta = {}, controller = {}) {
    const model = hudRuntimeTelemetryModel(state, liveMeta, controller);

    return `
        <span class="st-iot-hud-runtime-chip" data-kind="battery" data-tone="${escapeHtml(model.battery.tone)}" title="${escapeHtml(model.battery.title)}">
            <span class="st-iot-hud-battery" aria-hidden="true"><i style="width:${model.battery.value.toFixed(1)}%"></i></span>
            <strong>${escapeHtml(model.battery.text)}</strong>
        </span>
        <span class="st-iot-hud-runtime-chip" data-kind="live" data-tone="${escapeHtml(model.live.tone)}" title="${escapeHtml(model.live.title)}">
            <i class="fa-solid fa-wave-square" aria-hidden="true"></i>
            <strong>${escapeHtml(model.live.text)}</strong>
        </span>
        <span class="st-iot-hud-runtime-chip" data-kind="controller" data-tone="${escapeHtml(model.controller.tone)}" title="${escapeHtml(model.controller.title)}">
            <i class="fa-solid fa-circle" aria-hidden="true"></i>
            <strong>${escapeHtml(model.controller.text)}</strong>
        </span>
    `;
}

function syncHudRuntimeTelemetry(target, state = {}, liveMeta = {}, controller = {}) {
    if (!target) return;
    if (!target.querySelector('[data-kind="battery"]')) {
        target.innerHTML = renderHudRuntimeTelemetry(state, liveMeta, controller);
    }
    const model = hudRuntimeTelemetryModel(state, liveMeta, controller);
    for (const kind of ['battery', 'live', 'controller']) {
        const chip = target.querySelector(`[data-kind="${kind}"]`);
        if (!chip) continue;
        const item = model[kind];
        chip.dataset.tone = item.tone;
        chip.title = item.title;
        const valueNode = chip.querySelector('strong');
        if (valueNode) valueNode.textContent = item.text;
    }
    const batteryFill = target.querySelector('[data-kind="battery"] .st-iot-hud-battery > i');
    if (batteryFill) batteryFill.style.width = `${model.battery.value.toFixed(1)}%`;
}

function numberOrZero(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function firstDefined(...values) {
    return values.find((value) => value !== undefined && value !== null && value !== '');
}

function outputPercent(value, ceiling = 255) {
    const max = Math.max(1, Number(ceiling) || 255);
    return Math.max(0, Math.min(100, (numberOrZero(value) / max) * 100));
}

function normalizeHudOutputState(state = {}, target = null) {
    const supportsStrength = deviceSupportsCapability(target, 'strength') || deviceSupportsCapability(target, 'vibe');
    const supportsShock = deviceSupportsCapability(target, 'shock');
    const hintText = [
        state.capability,
        state.deviceCapability,
        state.channel,
        state.controlPath,
        state.actionName,
    ].map((item) => String(item || '').toLowerCase()).join(' ');
    const genericValue = firstDefined(state.value, state.intensity);
    const explicitStrength = firstDefined(state.power, state.strength, state.vibe, state.vibration);
    const explicitShock = firstDefined(state.voltage, state.shockVoltage, state.shockIntensity);
    const shockHint = /\bshock\b|voltage|电击/.test(hintText)
        || state.shock === true
        || explicitShock !== undefined;
    const strengthHint = /strength|vibe|vibration|power|震动|强度/.test(hintText)
        || explicitStrength !== undefined;

    let strengthValue = explicitStrength;
    let shockValue = explicitShock;

    if (strengthValue === undefined && genericValue !== undefined && supportsStrength) {
        if (!supportsShock || strengthHint || !shockHint) strengthValue = genericValue;
    }
    if (shockValue === undefined && genericValue !== undefined && supportsShock) {
        if (!supportsStrength || (shockHint && !strengthHint)) shockValue = genericValue;
    }

    const strength = numberOrZero(strengthValue);
    const voltage = numberOrZero(shockValue);
    const shockFlag = state.shock === true || numberOrZero(state.shock) > 0;
    const shockActive = shockFlag || voltage > 0;

    return { supportsStrength, supportsShock, strength, voltage, shockActive };
}

function mergeHudDeviceState(deviceId = '', patch = {}) {
    const targetId = String(deviceId || '').trim();
    if (!targetId || !patch || typeof patch !== 'object' || !Object.keys(patch).length) return;

    if (targetId === hudMonitorTargetId) {
        hudMonitorState = { ...(hudMonitorState || {}), ...patch };
    }

    const devices = Array.isArray(hudSnapshot.devices) ? hudSnapshot.devices : [];
    for (const device of devices) {
        if (!device || deviceIdOf(device) !== targetId) continue;
        if (device.data && typeof device.data === 'object') Object.assign(device.data, patch);
        else if (device.state && typeof device.state === 'object') Object.assign(device.state, patch);
        else device.data = { ...patch };
    }
}

function reflectHudCommandResult(result = {}, meta = {}) {
    if (Array.isArray(result?.stopped)) {
        for (const item of result.stopped) {
            reflectHudCommandResult(item, { ...meta, stop: true, deviceId: item?.deviceId || meta.deviceId });
        }
        return;
    }

    const capability = String(
        meta.capability
        || result.capability
        || result.deviceCapability
        || result.channel
        || result.controlPath
        || '',
    ).toLowerCase();
    const action = String(meta.action || result.action || result.actionName || '').toLowerCase();
    const deviceId = String(result.deviceId || meta.deviceId || deviceIdOf(resolveHudTarget(hudSnapshot.status, hudSnapshot.devices)) || '').trim();
    const target = (Array.isArray(hudSnapshot.devices) ? hudSnapshot.devices : []).find((device) => deviceIdOf(device) === deviceId);
    const targetSupportsStrength = deviceSupportsCapability(target, 'strength') || deviceSupportsCapability(target, 'vibe');
    const targetSupportsShock = deviceSupportsCapability(target, 'shock');
    const stop = meta.stop === true || action === 'stop' || action === 'unlock';
    const value = firstDefined(result.value, result.voltage, result.intensity, meta.value, meta.intensity);
    const numeric = stop ? 0 : numberOrZero(value);
    const patch = {};
    const isShock = capability.includes('shock') || capability.includes('voltage') || (!capability && targetSupportsShock && (!targetSupportsStrength || stop));
    const isStrength = capability.includes('strength') || capability.includes('vibe') || capability.includes('power') || (!capability && targetSupportsStrength);

    if (isStrength) {
        if (stop || value !== undefined) Object.assign(patch, { power: numeric, strength: numeric, value: numeric });
    }
    if (isShock) {
        if (stop || value !== undefined) Object.assign(patch, {
            voltage: numeric,
            shockVoltage: numeric,
            shock: numeric > 0,
        });
    }

    mergeHudDeviceState(deviceId, patch);
    renderHudRealtime(hudSnapshot.status, hudSnapshot.devices);
}

async function fetchPluginReflect(path, options = {}, meta = {}) {
    const result = await fetchPlugin(path, options);
    reflectHudCommandResult(result, meta);
    return result;
}

function renderHudOutputRail(state = {}, target = null) {
    const { strength, voltage, shockActive } = normalizeHudOutputState(state, target);
    const strengthPercent = outputPercent(strength, 255);
    const shockFill = shockActive ? Math.max(voltage > 0 ? outputPercent(voltage, 100) : 8, 8) : 0;
    const active = strength > 0 || shockActive;

    return `
        <div class="st-iot-hud-output" data-active="${active ? '1' : '0'}">
            <div class="st-iot-hud-output-row" data-output-kind="strength" data-tone="${strength > 0 ? 'accent' : 'muted'}">
                <span class="st-iot-hud-rail-meta">
                    <span class="st-iot-hud-output-label">震动</span>
                    <strong class="st-iot-hud-output-value" data-output-value>${escapeHtml(Math.round(strength))}/255</strong>
                </span>
                <span class="st-iot-hud-output-track" data-output-track role="meter" aria-label="震动输出" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${strengthPercent.toFixed(1)}">
                    <span class="st-iot-hud-output-fill" data-output-fill style="transform:scaleX(${(strengthPercent / 100).toFixed(4)})"></span>
                    <strong class="st-iot-hud-rail-percent" data-output-percent>${strengthPercent.toFixed(0)}%</strong>
                </span>
            </div>
            <div class="st-iot-hud-output-row" data-output-kind="shock" data-tone="${shockActive ? 'danger' : 'muted'}">
                <span class="st-iot-hud-rail-meta">
                    <span class="st-iot-hud-output-label">电击</span>
                    <strong class="st-iot-hud-output-value" data-output-value>${escapeHtml(voltage > 0 ? `${Math.round(voltage)}V` : (shockActive ? '进行中' : '0V'))}</strong>
                </span>
                <span class="st-iot-hud-output-track" data-output-track role="meter" aria-label="电击输出" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${shockFill.toFixed(1)}">
                    <span class="st-iot-hud-output-fill" data-output-fill style="transform:scaleX(${(shockFill / 100).toFixed(4)})"></span>
                    <strong class="st-iot-hud-rail-percent" data-output-percent>${shockFill.toFixed(0)}%</strong>
                </span>
            </div>
        </div>
    `;
}

function syncHudOutputRail(target, state = {}, device = null) {
    if (!target) return;
    if (!target.querySelector('.st-iot-hud-output')) {
        target.innerHTML = renderHudOutputRail(state, device);
    }
    const { strength, voltage, shockActive } = normalizeHudOutputState(state, device);
    const strengthPercent = outputPercent(strength, 255);
    const shockPercent = shockActive ? Math.max(voltage > 0 ? outputPercent(voltage, 100) : 8, 8) : 0;
    const output = target.querySelector('.st-iot-hud-output');
    if (output) output.dataset.active = strength > 0 || shockActive ? '1' : '0';
    const rows = {
        strength: {
            tone: strength > 0 ? 'accent' : 'muted',
            value: `${Math.round(strength)}/255`,
            percent: strengthPercent,
        },
        shock: {
            tone: shockActive ? 'danger' : 'muted',
            value: voltage > 0 ? `${Math.round(voltage)}V` : (shockActive ? '进行中' : '0V'),
            percent: shockPercent,
        },
    };
    for (const [kind, item] of Object.entries(rows)) {
        const row = target.querySelector(`[data-output-kind="${kind}"]`);
        if (!row) continue;
        row.dataset.tone = item.tone;
        const valueNode = row.querySelector('[data-output-value]');
        const track = row.querySelector('[data-output-track]');
        const fill = row.querySelector('[data-output-fill]');
        const percentNode = row.querySelector('[data-output-percent]');
        if (valueNode) valueNode.textContent = item.value;
        if (track) track.setAttribute('aria-valuenow', item.percent.toFixed(1));
        if (fill) fill.style.transform = `scaleX(${(item.percent / 100).toFixed(4)})`;
        if (percentNode) percentNode.textContent = `${item.percent.toFixed(0)}%`;
    }
}

function hudControllerSummary(status = {}) {
    const hub = status.controllerHub;
    if (!hub || typeof hub !== 'object') return { tone: 'muted', text: '控制状态未知', shortText: '未知' };
    const owner = hub && typeof hub === 'object' ? hub.owner : null;
    if (!owner) return { tone: 'ok', text: '控制权空闲', shortText: '空闲' };
    if (hub.viewerOwnsControl === true) return { tone: 'ok', text: '酒馆正在控制', shortText: '酒馆' };
    if (owner.isBridgeSession) return { tone: 'danger', text: '本地玩法控制中', shortText: '玩法' };
    return { tone: 'warn', text: owner.label || '其他入口控制中', shortText: '其他' };
}

function renderHud(status = {}, devices = [], logs = [], gameContext = {}) {
    const root = document.getElementById(HUD_ROOT_ID);
    if (!root) return;

    const target = resolveHudTarget(status, devices);
    const connection = deviceConnection(target);
    const state = deviceState(target);
    const gatewayTone = status.gatewayReachable ? (connection.controlReady ? 'ok' : 'warn') : 'danger';
    const gatewayText = !status.gatewayReachable
        ? '设备服务离线'
        : (connection.controlReady ? '设备在线' : (target ? '设备未就绪' : '未接入设备'));
    const targetId = deviceIdOf(target);
    const controller = hudControllerSummary(status);
    const targetHasMonitor = targetId === hudMonitorTargetId;
    const allEntries = Array.isArray(logs) ? logs : [];
    const entries = allEntries.slice(0, 4);
    const execution = describeHudExecution(allEntries, state);

    const gatewayBadge = root.querySelector('[data-slot="gateway-badge"]');
    const targetBlock = root.querySelector('[data-slot="target"]');
    const runtimeTelemetryBlock = root.querySelector('[data-slot="runtime-telemetry"]');
    const metricsBlock = root.querySelector('[data-slot="metrics"]');
    const outputBlock = root.querySelector('[data-slot="output"]');
    const safetyConfigBlock = root.querySelector('[data-slot="safety-config"]');
    const quickConfigBlock = root.querySelector('[data-slot="quick-config"]');
    const provisioningBlock = root.querySelector('[data-slot="ble-provisioning"]');
    const sharedControlBlock = root.querySelector('[data-slot="shared-control"]');
    const aiAutonomyBlock = root.querySelector('[data-slot="ai-autonomy"]');
    const manualControlsBlock = root.querySelector('[data-slot="manual-controls"]');
    const logsBlock = root.querySelector('[data-slot="logs"]');
    const storyBlock = root.querySelector('[data-slot="story"]');

    if (gatewayBadge) {
        syncHudRegionHtml(
            gatewayBadge,
            `<span class="st-iot-hud-badge" data-tone="${escapeHtml(gatewayTone)}">${escapeHtml(gatewayText)}</span>`,
            `${gatewayTone}|${gatewayText}`,
        );
    }

    syncHudDevicePicker(targetBlock, status, devices);

    syncHudRuntimeTelemetry(runtimeTelemetryBlock, state, {
        connected: hudMonitorConnected && targetHasMonitor,
        phase: targetHasMonitor ? hudMonitorPhase : 'idle',
    }, controller);

    const safetyButton = root.querySelector('[data-action="show-safety-notice"]');
    if (safetyButton) {
        safetyButton.title = `安全声明 · 震动 ${hudStrengthMax(status)}/255 · 电击 ${hudVoltageMax(status)}V · ${formatDurationMs(status.maxDurationMs ?? 0)}`;
    }

    syncHudInputStatus(metricsBlock, state);

    syncHudOutputRail(outputBlock, state, target);

    if (safetyConfigBlock) {
        syncHudRegionHtml(
            safetyConfigBlock,
            renderHudSafetyConfig(status),
            JSON.stringify([hudStrengthMax(status), hudVoltageMax(status), status.maxDurationMs, status.cooldownMs]),
        );
    }

    if (provisioningBlock) {
        provisioningBlock.hidden = !provisionState.panelOpen;
        if (provisionState.panelOpen && !isUserInteractingWithin(provisioningBlock)) {
            provisioningBlock.innerHTML = renderHudProvisioning();
        }
    }

    if (sharedControlBlock) {
        syncHudRegionHtml(sharedControlBlock, renderSharedControlCard(status), JSON.stringify(status.controllerHub || null));
    }

    if (aiAutonomyBlock) {
        syncHudRegionHtml(aiAutonomyBlock, renderAiAutonomyCard(status), JSON.stringify([status.aiAutonomy, status.gatewayReachable]));
    }

    if (manualControlsBlock) {
        syncHudRegionHtml(
            manualControlsBlock,
            renderHudManualControls(target, status),
            JSON.stringify([targetId, target?.capabilities, target?.bridgeCapabilities, hudStrengthMax(status), hudVoltageMax(status), status.maxDurationMs]),
        );
    }

    if (storyBlock) {
        const storyHtml = `
            <div class="st-iot-hud-story-summary" title="${escapeHtml(compactNarrativeText(gameContext.summary, 240) || '当前没有活动挑战。')}">${escapeHtml(compactNarrativeText(gameContext.summary, 38) || '当前没有活动挑战。')}</div>
            <div class="st-iot-hud-story-action" data-tone="${escapeHtml(execution.tone)}" title="${escapeHtml(execution.text)}">
                <span>AI 执行</span>
                <strong>${escapeHtml(execution.text)}</strong>
            </div>
        `;
        syncHudRegionHtml(storyBlock, storyHtml, JSON.stringify([gameContext.summary, execution.tone, execution.text]));
    }

    const permissionState = {
        strength: status.strengthEnabled !== false,
        shock: status.shockEnabled !== false,
        global: status.configuredEnabled === true && status.safetyConsentAccepted === true,
    };
    permissionState.all = permissionState.global && permissionState.strength && permissionState.shock;
    const updatePermissionSwitch = (action, enabled, stateLabel, icon, accessibleName) => {
        const button = root.querySelector(`[data-action="${action}"]`);
        if (!button) return;
        button.dataset.enabled = enabled ? '1' : '0';
        button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
        button.setAttribute('aria-label', `${accessibleName}当前${stateLabel}，点击${enabled ? '暂停' : '恢复'}`);
        const stateNode = button.querySelector('[data-state]');
        if (stateNode) stateNode.textContent = stateLabel;
        const iconNode = button.querySelector('i');
        if (iconNode) iconNode.className = `fa-solid ${icon}`;
    };
    updatePermissionSwitch('toggle-strength-permission', permissionState.strength, permissionState.strength ? '可用' : '暂停', permissionState.strength ? 'fa-wave-square' : 'fa-pause', '震动通道');
    updatePermissionSwitch('toggle-shock-permission', permissionState.shock, permissionState.shock ? '可用' : '暂停', permissionState.shock ? 'fa-bolt' : 'fa-pause', '电击通道');
    const allLabel = permissionState.all
        ? '全开'
        : (permissionState.global ? '部分' : '暂停');
    updatePermissionSwitch('toggle-all-permission', permissionState.all, allLabel, permissionState.all ? 'fa-link' : 'fa-link-slash', 'AI 总控');

    if (connection.controlReady) window.setTimeout(showPermissionCoachmark, 0);

    if (logsBlock) {
        const logsHtml = entries.length
            ? entries.map((entry) => `
                <div class="st-iot-hud-log">
                    <div class="st-iot-hud-log-top">
                        <span class="st-iot-hud-log-title">${escapeHtml(describeLogEntry(entry))}</span>
                        <span class="st-iot-hud-log-time">${escapeHtml(formatTime(entry.ts))}</span>
                    </div>
                    <div class="st-iot-hud-log-note">${escapeHtml(entry.deviceId || entry.requestedId || entry.resolution || entry.error || '自动解析')}</div>
                </div>
            `).join('')
            : '<div class="st-iot-hud-empty">还没有最近动作。</div>';
        syncHudRegionHtml(logsBlock, logsHtml, JSON.stringify(entries));
    }

}

function renderHudRealtime(status = hudSnapshot.status, devices = hudSnapshot.devices) {
    const root = document.getElementById(HUD_ROOT_ID);
    if (!root) return;
    const target = resolveHudTarget(status, devices);
    const targetId = deviceIdOf(target);
    const state = deviceState(target);
    const targetHasMonitor = targetId === hudMonitorTargetId;
    syncHudRuntimeTelemetry(root.querySelector('[data-slot="runtime-telemetry"]'), state, {
        connected: hudMonitorConnected && targetHasMonitor,
        phase: targetHasMonitor ? hudMonitorPhase : 'idle',
    }, hudControllerSummary(status));
    syncHudInputStatus(root.querySelector('[data-slot="metrics"]'), state);
    syncHudOutputRail(root.querySelector('[data-slot="output"]'), state, target);
}

function prepareHudVersionState() {
    try {
        const seenVersion = localStorage.getItem(HUD_VERSION_KEY);
        const isFreshVersion = seenVersion !== HUD_VERSION;

        if (isFreshVersion) {
            localStorage.removeItem(HUD_COLLAPSED_KEY);
            localStorage.setItem(HUD_VERSION_KEY, HUD_VERSION);
        }

        return isFreshVersion;
    } catch (_) {
        return false;
    }
}

async function toggleHudAiPermission(kind) {
    const status = hudSnapshot.status || {};
    if (kind === 'all') {
        const allEnabled = status.configuredEnabled === true
            && status.safetyConsentAccepted === true
            && status.strengthEnabled !== false
            && status.shockEnabled !== false;
        if (!allEnabled && status.safetyConsentAccepted !== true) {
            showSafetyNotice({ force: true, enableOnAccept: true });
            return { deferred: true };
        }

        const enabled = !allEnabled;
        const result = await updateHudAiPermissionSettings({ enabled, strengthEnabled: enabled, shockEnabled: enabled });
        await refreshHudData();
        return { enabled, stopFailures: result.pause?.failures || [] };
    }

    const settingKey = kind === 'shock' ? 'shockEnabled' : 'strengthEnabled';
    const enabled = status[settingKey] === false;
    const result = await updateHudAiPermissionSettings({ [settingKey]: enabled });
    await refreshHudData();
    return { enabled, stopFailures: result.pause?.failures || [] };
}

function syncHudPermissionStateFromError(error) {
    const saved = error?.pluginData?.settings;
    if (!saved || typeof saved !== 'object') return;

    const nextStatus = { ...(hudSnapshot.status || {}) };
    if (typeof saved.enabled === 'boolean') {
        nextStatus.enabled = saved.enabled;
        nextStatus.configuredEnabled = saved.enabled;
    }
    if (typeof saved.strengthEnabled === 'boolean') nextStatus.strengthEnabled = saved.strengthEnabled;
    if (typeof saved.shockEnabled === 'boolean') nextStatus.shockEnabled = saved.shockEnabled;
    hudSnapshot.status = nextStatus;
    renderHud(nextStatus, hudSnapshot.devices, hudSnapshot.logs, hudSnapshot.gameContext);
}

async function updateHudAiPermissionSettings(settings) {
    try {
        return await fetchPlugin('/settings', {
            method: 'POST',
            headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ settings }),
        });
    } catch (error) {
        syncHudPermissionStateFromError(error);
        await refreshHudData();
        throw error;
    }
}

async function exportHudDiagnostics() {
    const report = await fetchPlugin('/diagnostics', { headers: hudActionHeaders() });
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    link.href = url;
    link.download = `st-iot-bridge-diagnostics-${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}


function createHud() {
    const root = document.createElement('aside');
    root.id = HUD_ROOT_ID;
    root.className = 'st-iot-hud';
    root.dataset.version = HUD_VERSION;
    root.dataset.layout = isCompactHudViewport() ? 'compact' : 'full';
    root.innerHTML = `
        <div class="st-iot-hud-shell">
            <button type="button" class="st-iot-hud-collapse interactable" data-action="toggle" aria-expanded="true">
                <span class="st-iot-hud-collapse-left">
                    <i class="fa-solid fa-wave-square"></i>
                    <span data-slot="dock-label">酒馆设备状态</span>
                </span>
                <span class="st-iot-hud-collapse-right">
                    <span data-slot="gateway-badge"></span>
                    <i class="fa-solid fa-chevron-down st-iot-hud-chevron"></i>
                </span>
            </button>
            <div class="st-iot-hud-body">
                <div class="st-iot-hud-runtime">
                    <div class="st-iot-hud-runtime-main" data-slot="target"></div>
                    <div class="st-iot-hud-runtime-telemetry" data-slot="runtime-telemetry"></div>
                    <div class="st-iot-hud-runtime-actions">
                        <button type="button" class="st-iot-hud-icon-btn interactable" data-action="toggle-provision-panel" title="BLE 配网" aria-label="BLE 配网" aria-expanded="false">
                            <i class="fa-solid fa-wifi" aria-hidden="true"></i>
                        </button>
                        <button type="button" class="st-iot-hud-icon-btn st-iot-hud-safety-link interactable" data-action="show-safety-notice" title="查看安全声明" aria-label="查看安全声明">
                            <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
                        </button>
                        <button type="button" class="st-iot-hud-icon-btn interactable" data-action="refresh" title="刷新设备状态" aria-label="刷新设备状态">
                            <i class="fa-solid fa-arrow-rotate-right" aria-hidden="true"></i>
                        </button>
                    </div>
                </div>
                <section class="st-iot-hud-provision-panel" data-slot="ble-provisioning" hidden></section>
                <section class="st-iot-hud-storyline">
                    <div class="st-iot-hud-card-title">剧情承接</div>
                    <div data-slot="story"></div>
                </section>
                <div class="st-iot-hud-grid">
                    <section class="st-iot-hud-card">
                        <div class="st-iot-hud-card-title">感应输入</div>
                        <div data-slot="metrics"></div>
                    </section>
                    <section class="st-iot-hud-card">
                        <div class="st-iot-hud-card-title">真机输出状态</div>
                        <div data-slot="output"></div>
                    </section>
                </div>
                <div class="st-iot-hud-actions" aria-label="AI 真机控制权限">
                    <button type="button" class="st-iot-hud-permission interactable" data-action="toggle-strength-permission" aria-pressed="true" aria-label="震动通道当前可用，点击暂停">
                        <i class="fa-solid fa-wave-square" aria-hidden="true"></i><span>震动</span><strong data-state>可用</strong><span class="st-iot-hud-switch" aria-hidden="true"><i></i></span>
                    </button>
                    <button type="button" class="st-iot-hud-permission interactable" data-action="toggle-shock-permission" aria-pressed="true" aria-label="电击通道当前可用，点击暂停">
                        <i class="fa-solid fa-bolt" aria-hidden="true"></i><span>电击</span><strong data-state>可用</strong><span class="st-iot-hud-switch" aria-hidden="true"><i></i></span>
                    </button>
                    <button type="button" class="st-iot-hud-permission interactable" data-action="toggle-all-permission" aria-pressed="true" aria-label="AI 总控当前全开，点击暂停">
                        <i class="fa-solid fa-link" aria-hidden="true"></i><span>总控</span><strong data-state>全开</strong><span class="st-iot-hud-switch" aria-hidden="true"><i></i></span>
                    </button>
                </div>
                <section class="st-iot-hud-tools">
                    <button type="button" class="st-iot-hud-tools-toggle interactable" data-action="toggle-tools" aria-expanded="false">
                        <span><i class="fa-solid fa-sliders" aria-hidden="true"></i><span data-slot="tools-label">管理与调整</span></span>
                        <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
                    </button>
                    <div class="st-iot-hud-tools-body" data-slot="tools-body" hidden>
                        <div class="st-iot-hud-tools-tabs" role="tablist" aria-label="酒馆设备管理">
                            <button type="button" class="st-iot-hud-tools-tab interactable" data-action="select-tools-panel" data-tools-tab="safety" role="tab" aria-selected="true"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i><span>安全</span></button>
                            <button type="button" class="st-iot-hud-tools-tab interactable" data-action="select-tools-panel" data-tools-tab="control" role="tab" aria-selected="false"><i class="fa-solid fa-user-lock" aria-hidden="true"></i><span>控制</span></button>
                            <button type="button" class="st-iot-hud-tools-tab interactable" data-action="select-tools-panel" data-tools-tab="channels" role="tab" aria-selected="false"><i class="fa-solid fa-vial" aria-hidden="true"></i><span>试运行</span></button>
                            <button type="button" class="st-iot-hud-tools-tab interactable" data-action="select-tools-panel" data-tools-tab="display" role="tab" aria-selected="false"><i class="fa-solid fa-display" aria-hidden="true"></i><span>显示</span></button>
                            <button type="button" class="st-iot-hud-tools-tab interactable" data-action="select-tools-panel" data-tools-tab="logs" role="tab" aria-selected="false"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i><span>记录</span></button>
                        </div>
                        <section class="st-iot-hud-tools-panel" data-tools-panel="safety" role="tabpanel">
                            <div data-slot="safety-config"></div>
                        </section>
                        <section class="st-iot-hud-tools-panel" data-tools-panel="control" role="tabpanel" hidden>
                            <div data-slot="shared-control"></div>
                            <div data-slot="ai-autonomy"></div>
                        </section>
                        <section class="st-iot-hud-tools-panel" data-tools-panel="channels" role="tabpanel" hidden>
                            <div data-slot="manual-controls"></div>
                        </section>
                        <section class="st-iot-hud-tools-panel" data-tools-panel="display" role="tabpanel" hidden>
                            <div data-slot="display-controls">${renderHudDisplayControls()}</div>
                        </section>
                        <section class="st-iot-hud-tools-panel" data-tools-panel="logs" role="tabpanel" hidden>
                            <div class="st-iot-hud-subactions">
                                <button type="button" class="st-iot-hud-btn interactable" data-action="export-diagnostics"><i class="fa-solid fa-file-export" aria-hidden="true"></i> 导出诊断报告</button>
                            </div>
                            <div class="st-iot-hud-logs" data-slot="logs"></div>
                        </section>
                    </div>
                </section>
            </div>
        </div>
    `;

    applyHudDisplayPreferences(root);
    setHudToolsPanel(root, hudToolsPanel, { open: false });

    shouldAnnounceHud = prepareHudVersionState();
    if (shouldAnnounceHud) {
        root.dataset.fresh = '1';
        window.setTimeout(() => {
            root.removeAttribute('data-fresh');
        }, 12000);
    }

    root.addEventListener('click', async (event) => {
        const button = event.target.closest('[data-action]');
        if (!button) return;
        const action = button.getAttribute('data-action');

        if (action === 'toggle') {
            root.classList.toggle('collapsed');
            root.dataset.autoCollapsed = '0';
            button.setAttribute('aria-expanded', root.classList.contains('collapsed') ? 'false' : 'true');
            localStorage.setItem(HUD_COLLAPSED_KEY, root.classList.contains('collapsed') ? '1' : '0');
            return;
        }

        if (action === 'toggle-tools') {
            setHudToolsPanel(root, hudToolsPanel, { open: root.dataset.toolsOpen !== '1' });
            return;
        }

        if (action === 'select-tools-panel') {
            setHudToolsPanel(root, button.getAttribute('data-tools-tab') || 'safety', { open: true });
            return;
        }

        if (action === 'toggle-provision-panel') {
            provisionState.panelOpen = !provisionState.panelOpen;
            button.setAttribute('aria-expanded', provisionState.panelOpen ? 'true' : 'false');
            renderProvisioningSlot();
            return;
        }

        if (action === 'show-safety-notice') {
            showSafetyNotice({ force: true });
            return;
        }

        if (action === 'set-hud-dock') {
            const current = loadHudDisplayPreferences();
            const next = saveHudDisplayPreferences({ ...current, dock: button.getAttribute('data-value') || '' });
            applyHudDisplayPreferences(root, next);
            refreshHudDisplayControls(root);
            return;
        }

        if (action === 'reset-hud-display') {
            const next = saveHudDisplayPreferences(HUD_DISPLAY_DEFAULTS);
            applyHudDisplayPreferences(root, next);
            refreshHudDisplayControls(root);
            notify('酒馆面板显示已恢复默认。', 'success');
            return;
        }

        if (action === 'refresh') {
            button.classList.add('is-loading');
            button.disabled = true;
            try {
                await refreshHudData({ notifyOnError: true });
                notify('设备状态已刷新。', 'success');
            } finally {
                button.classList.remove('is-loading');
                button.disabled = false;
            }
            return;
        }

        if (['toggle-strength-permission', 'toggle-shock-permission', 'toggle-all-permission'].includes(action)) {
            const kind = action === 'toggle-shock-permission' ? 'shock' : (action === 'toggle-all-permission' ? 'all' : 'strength');
            button.disabled = true;
            button.classList.add('is-loading');
            button.setAttribute('aria-busy', 'true');
            try {
                const result = await toggleHudAiPermission(kind);
                if (result.deferred) return;
                const label = kind === 'strength' ? '震动' : (kind === 'shock' ? '电击' : '全部通道');
                if (result.stopFailures?.length) {
                    notify(`${label}已暂停，但设备停止回执失败；请保持权限关闭，检查连接后重新开关对应通道。`, 'error');
                } else {
                    notify(result.enabled
                        ? `${label}已交还 AI 控制；当前不会自动产生输出。`
                        : `${label}已暂停并执行归零。`, result.enabled ? 'success' : 'warn');
                }
            } catch (error) {
                notify(error.message || 'AI 控制权限切换失败。', 'error');
            } finally {
                button.classList.remove('is-loading');
                button.removeAttribute('aria-busy');
                button.disabled = false;
            }
            return;
        }

        if (action === 'toggle-ai-autonomy') {
            const current = hudSnapshot.status?.aiAutonomy === 'passive' ? 'passive' : 'active';
            const next = current === 'active' ? 'passive' : 'active';
            button.disabled = true;
            button.classList.add('is-loading');
            button.setAttribute('aria-busy', 'true');
            try {
                await updateHudAiPermissionSettings({ aiAutonomy: next });
                notify(next === 'active'
                    ? 'AI 已切换为主动模式，角色可以自主触发设备输出。'
                    : 'AI 已切换为被动模式，角色不能再主动发起设备输出。', 'success');
            } catch (error) {
                notify(error.message || 'AI 自主模式切换失败。', 'error');
            } finally {
                button.classList.remove('is-loading');
                button.removeAttribute('aria-busy');
                button.disabled = false;
            }
            return;
        }

        if (action === 'provision-scan') {
            if (provisionActionInFlight) return;
            provisionActionInFlight = true;
            provisionState.scanning = true;
            provisionState.scanError = '';
            renderProvisioningSlot();
            try {
                const result = await fetchPlugin('/provision/devices', { headers: iotAuthHeaders() });
                provisionState.scanDevices = Array.isArray(result.devices) ? result.devices : [];
                if (!provisionState.scanDevices.length) {
                    provisionState.scanError = '没有扫描到附近的 BLE 设备，请确认设备处于配网模式。';
                }
            } catch (error) {
                provisionState.scanError = error.message || 'BLE 扫描失败。';
                notify(provisionState.scanError, 'error');
            } finally {
                provisionState.scanning = false;
                provisionActionInFlight = false;
                renderProvisioningSlot();
            }
            return;
        }

        if (action === 'provision-create-session') {
            if (provisionActionInFlight) return;
            provisionActionInFlight = true;
            const deviceId = button.getAttribute('data-device-id') || '';
            const bleAddress = button.getAttribute('data-ble-address') || '';
            const bleName = button.getAttribute('data-ble-name') || '';
            try {
                const result = await fetchPlugin('/provision/sessions', {
                    method: 'POST',
                    headers: iotAuthHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ deviceId, bleAddress, bleName }),
                });
                provisionState.session = result.session || result;
                provisionState.sessionError = '';
                provisionState.notice = { text: '已创建配网会话，请填写 Wi-Fi 信息。', tone: 'ok' };
                startProvisionPolling();
            } catch (error) {
                notify(error.message || '创建配网会话失败。', 'error');
            } finally {
                provisionActionInFlight = false;
                renderProvisioningSlot();
            }
            return;
        }

        if (action === 'provision-cancel-session') {
            const sessionId = provisionState.session?.id;
            stopProvisionPolling();
            provisionState.session = null;
            provisionState.sessionError = '';
            provisionState.notice = { text: '', tone: 'muted' };
            renderProvisioningSlot();
            if (sessionId) {
                fetchPlugin(`/provision/sessions/${encodeURIComponent(sessionId)}`, {
                    method: 'DELETE',
                    headers: iotAuthHeaders(),
                }).catch(() => {});
            }
            return;
        }

        if (action === 'provision-save-wifi' || action === 'provision-connect') {
            const sessionId = provisionState.session?.id;
            if (!sessionId || provisionActionInFlight) return;
            provisionActionInFlight = true;
            const container = button.closest('[data-slot="ble-provisioning"]') || document;
            const ssid = container.querySelector('[data-provision-field="ssid"]')?.value || '';
            const password = container.querySelector('[data-provision-field="password"]')?.value || '';
            const path = action === 'provision-connect'
                ? `/provision/sessions/${encodeURIComponent(sessionId)}/connect`
                : `/provision/sessions/${encodeURIComponent(sessionId)}/wifi`;
            try {
                const result = await fetchPlugin(path, {
                    method: 'POST',
                    headers: iotAuthHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ ssid, password }),
                });
                provisionState.session = result.session || result;
                provisionState.sessionError = '';
                if (action === 'provision-connect') {
                    provisionState.notice = { text: '已写入 Wi-Fi，正在等待设备联网。', tone: 'ok' };
                    startProvisionPolling();
                } else {
                    provisionState.notice = { text: 'Wi-Fi 信息已保存。', tone: 'ok' };
                }
            } catch (error) {
                provisionState.sessionError = error.message || 'Wi-Fi 信息保存失败。';
                notify(provisionState.sessionError, 'error');
            } finally {
                provisionActionInFlight = false;
                renderProvisioningSlot();
            }
            return;
        }

        if (action === 'provision-save-broker') {
            const sessionId = provisionState.session?.id;
            if (!sessionId || provisionActionInFlight) return;
            provisionActionInFlight = true;
            const container = button.closest('[data-slot="ble-provisioning"]') || document;
            const host = container.querySelector('[data-provision-field="broker-host"]')?.value || '';
            const port = container.querySelector('[data-provision-field="broker-port"]')?.value || '';
            try {
                const result = await fetchPlugin(`/provision/sessions/${encodeURIComponent(sessionId)}/broker`, {
                    method: 'POST',
                    headers: iotAuthHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ host, port: Number(port) || port }),
                });
                provisionState.session = result.session || result;
                provisionState.sessionError = '';
                provisionState.notice = { text: 'Broker 配置已保存。', tone: 'ok' };
            } catch (error) {
                provisionState.sessionError = error.message || 'Broker 配置保存失败。';
                notify(provisionState.sessionError, 'error');
            } finally {
                provisionActionInFlight = false;
                renderProvisioningSlot();
            }
            return;
        }

        if (action === 'provision-apply') {
            const sessionId = provisionState.session?.id;
            if (!sessionId || provisionActionInFlight) return;
            provisionActionInFlight = true;
            try {
                const result = await fetchPlugin(`/provision/sessions/${encodeURIComponent(sessionId)}/apply`, {
                    method: 'POST',
                    headers: iotAuthHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({}),
                });
                provisionState.session = result.session || result;
                provisionState.sessionError = '';
                provisionState.notice = { text: '配置已应用。', tone: 'ok' };
                await refreshHudData();
            } catch (error) {
                provisionState.sessionError = error.message || '应用配置失败。';
                notify(provisionState.sessionError, 'error');
            } finally {
                provisionActionInFlight = false;
                renderProvisioningSlot();
            }
            return;
        }

        if (action === 'provision-check-mqtt') {
            const sessionId = provisionState.session?.id;
            if (!sessionId || provisionActionInFlight) return;
            provisionActionInFlight = true;
            try {
                const result = await fetchPlugin(`/provision/sessions/${encodeURIComponent(sessionId)}/check-mqtt`, {
                    method: 'POST',
                    headers: iotAuthHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({}),
                });
                provisionState.session = result.session || result;
                provisionState.sessionError = '';
                // 手动检查成功说明链路已恢复：若自动轮询此前已放弃，这里重新拉起，
                // 否则用户得一直手点到设备上线。
                if (!provisionPollTimer && !PROVISION_TERMINAL_STAGES.has(provisionState.session?.stage)) {
                    startProvisionPolling();
                }
            } catch (error) {
                provisionState.sessionError = error.message || 'MQTT 状态检查失败。';
                notify(provisionState.sessionError, 'error');
            } finally {
                provisionActionInFlight = false;
                renderProvisioningSlot();
            }
            return;
        }

        if (action === 'export-diagnostics') {
            button.disabled = true;
            button.classList.add('is-loading');
            button.setAttribute('aria-busy', 'true');
            try {
                await exportHudDiagnostics();
                notify('诊断报告已导出。', 'success');
            } catch (error) {
                notify(error.message || '诊断报告导出失败。', 'error');
            } finally {
                button.classList.remove('is-loading');
                button.removeAttribute('aria-busy');
                button.disabled = false;
            }
            return;
        }

        if (action === 'save-safety-limits') {
            const readSetting = (key) => Number.parseInt(root.querySelector(`[data-setting="${key}"]`)?.value || '', 10);
            const settings = {
                strengthMax: readSetting('safety-strength-max'),
                voltageMax: readSetting('safety-voltage-max'),
                maxDurationMs: readSetting('safety-max-duration'),
                cooldownMs: readSetting('safety-cooldown'),
            };
            try {
                await fetchPlugin('/settings', {
                    method: 'POST',
                    headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ settings }),
                });
                setHudQuickNotice('剧情控制上限已保存。', 'ok');
                notify('剧情控制上限已保存。', 'success');
                await refreshHudData();
            } catch (error) {
                const message = error.message || '剧情控制上限保存失败。';
                setHudQuickNotice(message, 'danger');
                notify(message, 'error');
            }
            return;
        }

        if (action === 'claim-control') {
            try {
                const target = resolveHudTarget(hudSnapshot.status, hudSnapshot.devices);
                await fetchPlugin('/shared-control/claim', {
                    method: 'POST',
                    headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({
                        detail: 'manual-claim:sillytavern-hud',
                        deviceId: target?.id || target?.deviceId || '',
                    }),
                });
                notify('当前酒馆页面已声明控制权。', 'success');
                await refreshHudData();
            } catch (error) {
                notify(error.message || '声明共享控制失败。', 'error');
            }
            return;
        }

        if (action === 'release-control') {
            try {
                await fetchPlugin('/shared-control/release', {
                    method: 'POST',
                    headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({}),
                });
                notify('当前酒馆页面已释放控制声明。', 'success');
                await refreshHudData();
            } catch (error) {
                notify(error.message || '释放共享控制失败。', 'error');
            }
            return;
        }

        if (action === 'apply-safety-profile') {
            const profileKey = button.getAttribute('data-profile') || '';
            const profile = HUD_SAFETY_PROFILES[profileKey];
            if (!profile) return;
            try {
                await fetchPlugin('/settings', {
                    method: 'POST',
                    headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ settings: profile.settings }),
                });
                const message = `${profile.label}已应用。`;
                setHudQuickNotice(message, 'ok');
                notify(message, 'success');
                await refreshHudData();
            } catch (error) {
                setHudQuickNotice(error.message || `${profile.label}应用失败。`, 'danger');
                notify(error.message || `${profile.label}应用失败。`, 'error');
            }
            return;
        }

        if (action === 'test-vibe') {
            try {
                const target = resolveHudTarget(hudSnapshot.status, hudSnapshot.devices);
                const deviceId = target?.id || target?.deviceId || '';
                const value = Math.min(10, hudStrengthMax(hudSnapshot.status));
                await fetchPluginReflect('/capability', {
                    method: 'POST',
                    headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({
                        deviceId,
                        deviceCapability: 'strength',
                        action: 'set',
                        value,
                        durationMs: Math.min(200, Number(hudSnapshot.status?.maxDurationMs) || 100),
                    }),
                }, {
                    deviceId,
                    capability: 'strength',
                    action: 'set',
                    value,
                });
                notify('已发送轻震测试。', 'success');
                await refreshHudData();
            } catch (error) {
                notify(error.message || '轻震测试失败。', 'error');
            }
            return;
        }

        if (action === 'test-shock') {
            try {
                const target = resolveHudTarget(hudSnapshot.status, hudSnapshot.devices);
                const deviceId = target?.id || target?.deviceId || '';
                const intensity = Math.min(5, hudVoltageMax(hudSnapshot.status));
                await fetchPluginReflect('/shock', {
                    method: 'POST',
                    headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({
                        deviceId,
                        intensity,
                        durationMs: Math.min(200, Number(hudSnapshot.status?.maxDurationMs) || 100),
                    }),
                }, {
                    deviceId,
                    capability: 'shock',
                    action: 'start',
                    intensity,
                });
                notify('已发送低电击测试。', 'warn');
                await refreshHudData();
            } catch (error) {
                notify(error.message || '低电击测试失败。', 'error');
            }
            return;
        }

    });

    root.addEventListener('change', async (event) => {
        const select = event.target.closest('[data-setting="default-device"]');
        if (!select) return;
        hudQuickSelectedDeviceId = select.value || '';
        select.disabled = true;
        try {
            await fetchPlugin('/settings', {
                method: 'POST',
                headers: hudActionHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ settings: { defaultDeviceId: hudQuickSelectedDeviceId } }),
            });
            notify(hudQuickSelectedDeviceId ? '当前设备已切换。' : '已恢复自动选择设备。', 'success');
        } catch (error) {
            notify(error.message || '切换设备失败。', 'error');
        } finally {
            await refreshHudData();
            select.disabled = false;
        }
    });

    root.addEventListener('input', (event) => {
        const input = event.target.closest('[data-setting]');
        if (input?.getAttribute('data-setting') === 'hud-opacity') {
            const next = saveHudDisplayPreferences({ ...loadHudDisplayPreferences(), opacity: input.value });
            applyHudDisplayPreferences(root, next);
            const output = root.querySelector('[data-hud-opacity-output]');
            if (output) output.textContent = `${next.opacity}%`;
            return;
        }
        const outputKey = {
            'safety-strength-max': 'strengthMax',
            'safety-voltage-max': 'voltageMax',
            'safety-max-duration': 'maxDurationMs',
            'safety-cooldown': 'cooldownMs',
        }[input?.getAttribute('data-setting') || ''];
        if (!outputKey) return;
        const output = root.querySelector(`[data-safety-output="${outputKey}"]`);
        if (output) output.textContent = input.value;
    });

    if (localStorage.getItem(HUD_COLLAPSED_KEY) === '1') {
        root.classList.add('collapsed');
    }

    document.body.appendChild(root);
    bindHudViewportMode();
    syncHudViewportMode();
    return root;
}

function ensureHud() {
    const existing = document.getElementById(HUD_ROOT_ID);
    return existing || createHud();
}

function closeHudMonitorStream() {
    if (hudMonitorSource) {
        hudMonitorSource.close();
        hudMonitorSource = null;
    }
    hudMonitorTargetId = '';
    hudMonitorGatewayBase = '';
    hudMonitorState = null;
    hudMonitorConnected = false;
    hudMonitorErrorNotified = false;
    hudMonitorPhase = 'idle';
    hudMonitorOpenedOnce = false;
    hudMonitorReceivedAt = 0;
    hudMonitorSequence = 0;
    hudMonitorTransport = '';
    hudMonitorFieldReceivedAt = {};
}

function extractMonitorState(payload = {}) {
    const merged = {};
    for (const key of ['data', 'state', 'properties', 'nativeState']) {
        const value = payload?.[key];
        if (value && typeof value === 'object' && !Array.isArray(value)) Object.assign(merged, value);
    }
    for (const key of TOOL_SNAPSHOT_STATE_KEYS) {
        if (payload?.[key] !== undefined) merged[key] = payload[key];
    }
    return Object.keys(merged).length ? merged : null;
}

function connectHudMonitorStream(status = {}, devices = []) {
    const target = resolveHudTarget(status, devices);
    const targetId = deviceIdOf(target);
    const gatewayBase = status.activeGatewayUrl || status.gatewayUrl || '';

    if (!targetId || !gatewayBase || target?.selectionMissing === true) {
        closeHudMonitorStream();
        renderHud(hudSnapshot.status, hudSnapshot.devices, hudSnapshot.logs, hudSnapshot.gameContext);
        return;
    }

    if (hudMonitorSource && hudMonitorTargetId === targetId && hudMonitorGatewayBase === gatewayBase) {
        return;
    }

    closeHudMonitorStream();
    hudMonitorTargetId = targetId;
    hudMonitorGatewayBase = gatewayBase;
    hudMonitorPhase = 'connecting';
    renderHud(hudSnapshot.status, hudSnapshot.devices, hudSnapshot.logs, hudSnapshot.gameContext);
    hudMonitorSource = new EventSource(`${gatewayBase}/api/devices/${encodeURIComponent(targetId)}/monitor-stream`);

    const handleMonitorMessage = (event) => {
        try {
            const payload = JSON.parse(event.data || '{}');
            const state = extractMonitorState(payload);
            if (state) {
                hudMonitorState = state;
                const receivedAt = Number(payload.receivedAt) || Date.now();
                hudMonitorReceivedAt = receivedAt;
                hudMonitorSequence = Number(payload.sequence) || hudMonitorSequence;
                hudMonitorTransport = String(payload.transport || state.transport || state.connection_source || hudMonitorTransport || '');
                const updatedFields = Array.isArray(payload.updatedFields) && payload.updatedFields.length
                    ? payload.updatedFields
                    : Object.keys(state);
                for (const field of updatedFields) hudMonitorFieldReceivedAt[String(field)] = receivedAt;
                renderHudRealtime(hudSnapshot.status, hudSnapshot.devices);
            }
        } catch (_) {}
    };

    hudMonitorSource.addEventListener('open', () => {
        hudMonitorConnected = true;
        hudMonitorPhase = 'connected';
        hudMonitorOpenedOnce = true;
        hudMonitorErrorNotified = false;
        renderHudRealtime(hudSnapshot.status, hudSnapshot.devices);
    });
    hudMonitorSource.addEventListener('history', handleMonitorMessage);
    hudMonitorSource.addEventListener('update', handleMonitorMessage);
    hudMonitorSource.onerror = () => {
        hudMonitorConnected = false;
        hudMonitorPhase = hudMonitorOpenedOnce ? 'retrying' : 'connecting';
        renderHudRealtime(hudSnapshot.status, hudSnapshot.devices);
        if (!hudMonitorOpenedOnce) return;
        if (!hudMonitorErrorNotified) {
            notify('真机实时流断开，已回退到轮询刷新。', 'warn');
            hudMonitorErrorNotified = true;
        }
    };
}

async function refreshHudData({ notifyOnError = false } = {}) {
    ensureHud();
    if (hudRefreshInFlight) return;
    hudRefreshInFlight = true;

    try {
        const [statusResult, devicesResult, logsResult, gameResult] = await Promise.allSettled([
            fetchPlugin('/status'),
            fetchPlugin('/devices', { headers: iotAuthHeaders() }),
            fetchPlugin('/logs?limit=12', { headers: iotAuthHeaders() }),
            fetchPlugin('/game/context', { headers: iotAuthHeaders() }),
        ]);

        const status = statusResult.status === 'fulfilled'
            ? statusResult.value
            : { gatewayReachable: false, enabled: false, lastError: statusResult.reason?.message || '状态获取失败' };
        const devices = devicesResult.status === 'fulfilled' && Array.isArray(devicesResult.value.devices)
            ? [...devicesResult.value.devices].sort((a, b) => {
                const onlineDelta = Number(isOnlineDevice(b)) - Number(isOnlineDevice(a));
                if (onlineDelta) return onlineDelta;
                return new Date(b.lastReport || 0).getTime() - new Date(a.lastReport || 0).getTime();
            })
            : [];
        const logs = logsResult.status === 'fulfilled' && Array.isArray(logsResult.value.entries)
            ? logsResult.value.entries
            : [];
        const gameContext = gameResult.status === 'fulfilled'
            ? gameResult.value
            : { summary: '剧情上下文暂时不可用。', safety: status.lastError || '请检查桥接状态。' };

        hudSnapshot = { status, devices, logs, gameContext };
        syncNarrativePrompt(status, devices, gameContext);
        connectHudMonitorStream(status, devices);
        renderHud(status, devices, logs, gameContext);

        if (notifyOnError && statusResult.status !== 'fulfilled') {
            notify(status.lastError || '真机状态获取失败。', 'error');
        }
    } finally {
        hudRefreshInFlight = false;
    }
}

function startHudPolling() {
    ensureHud();
    if (hudRefreshTimer) {
        clearInterval(hudRefreshTimer);
    }
    hudRefreshTimer = window.setInterval(() => {
        refreshHudData().catch(() => {});
    }, 500);
    refreshHudData().catch(() => {});

    if (shouldAnnounceHud) {
        window.setTimeout(() => {
            notify('页面右上侧已加载“真机控制坞站”，窄窗口会先显示为入口条。');
        }, 900);
        shouldAnnounceHud = false;
    }
}

function renderProvisioningSlot() {
    const root = document.getElementById(HUD_ROOT_ID);
    const slot = root?.querySelector('[data-slot="ble-provisioning"]');
    if (!slot) return;
    slot.hidden = !provisionState.panelOpen;
    if (provisionState.panelOpen && !isUserInteractingWithin(slot)) {
        slot.innerHTML = renderHudProvisioning();
    }
}

const PROVISION_TERMINAL_STAGES = new Set(['completed', 'failed', 'firmware_update_required']);
// 配网等待期间允许的连续失败次数。设备联网要几十秒，期间桥接偶发抖动很正常，
// 一次失败就永久停掉自动轮询会让用户以为卡死、只能反复手点「重新检查」。
const PROVISION_POLL_MAX_FAILURES = 5;

function stopProvisionPolling() {
    if (provisionPollTimer) {
        clearInterval(provisionPollTimer);
        provisionPollTimer = null;
    }
}

function startProvisionPolling() {
    stopProvisionPolling();
    const sessionId = provisionState.session?.id;
    if (!sessionId) return;
    let consecutiveFailures = 0;

    provisionPollTimer = window.setInterval(async () => {
        try {
            const result = await fetchPlugin(`/provision/sessions/${encodeURIComponent(sessionId)}`, {
                headers: iotAuthHeaders(),
            });
            consecutiveFailures = 0;
            provisionState.session = result.session || result;
            provisionState.sessionError = '';
            renderProvisioningSlot();
            if (PROVISION_TERMINAL_STAGES.has(provisionState.session?.stage)) {
                stopProvisionPolling();
            }
        } catch (error) {
            consecutiveFailures += 1;
            // 只有连续失败到上限才真正放弃，并明确告诉用户可以手动重试；
            // 偶发单次失败继续轮询，不打断等待流程。
            if (consecutiveFailures >= PROVISION_POLL_MAX_FAILURES) {
                stopProvisionPolling();
                provisionState.sessionError = `${error.message || '配网状态刷新失败。'}（已停止自动刷新，可点「重新检查 MQTT」重试）`;
                renderProvisioningSlot();
            }
        }
    }, 2000);
}

function registerFunctionTools(context) {
    context.registerFunctionTool({
        name: 'trigger_shock',
        displayName: '触发电击',
        description: '真实电击/电罚/电刺激的首选工具。用于剧情明确需要调用本地桥接所连接的真实电击设备时；服务器会自动执行强度和时长限制，并在到时后自动停止。',
        parameters: {
            type: 'object',
            properties: {
                deviceId: {
                    type: 'string',
                    description: '可选，明确指定电击设备 ID。留空时会优先使用已配置默认设备，或自动选择唯一在线且支持电击的设备。',
                },
                intensity: {
                    type: 'number',
                    description: '请求的电击强度/目标电压，通常为 0-100，服务器会再做安全钳制。',
                },
                durationMs: {
                    type: 'number',
                    description: '请求的持续时长（毫秒），到时后桥接会自动停止。',
                },
            },
            required: ['intensity', 'durationMs'],
        },
        action: async ({ deviceId, intensity, durationMs }) => {
            const targetId = resolvePreferredToolDeviceId({ explicitDeviceId: deviceId, preferredCapability: 'shock' });
            return jsonResult(fetchPluginReflect('/shock', {
                method: 'POST',
                headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    deviceId: targetId,
                    intensity,
                    durationMs,
                }),
            }, {
                deviceId: targetId,
                capability: 'shock',
                action: 'start',
                intensity,
            }));
        },
        formatMessage: ({ intensity, durationMs }) => `正在触发电击，强度 ${intensity}，持续 ${durationMs}ms...`,
    });

    context.registerFunctionTool({
        name: 'stop_shock',
        displayName: '停止电击',
        description: '立即停止当前已配置或自动识别到的电击设备，用于安全中断、剧情切换或临时收手。',
        parameters: { type: 'object', properties: {} },
        action: async () => {
            const targetId = resolvePreferredToolDeviceId({ preferredCapability: 'shock' });
            return jsonResult(fetchPluginReflect('/stop', {
                method: 'POST',
                headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    deviceId: targetId,
                    deviceCapability: 'shock',
                }),
            }, {
                deviceId: targetId,
                capability: 'shock',
                action: 'stop',
                stop: true,
            }));
        },
        formatMessage: () => '正在停止电击设备...',
    });

    context.registerFunctionTool({
        name: 'set_device_strength',
        displayName: '设置强度/震动',
        description: '控制真实设备的 strength 能力。对于 CUNZHI01，这就是震动/强度通道，不会走电击。适合做最低强度联调、持续强度控制或短时震动。',
        parameters: {
            type: 'object',
            properties: {
                deviceId: {
                    type: 'string',
                    description: '可选，明确指定设备 ID。留空时会优先使用默认设备，或自动选择唯一在线且支持 strength 的设备。',
                },
                deviceType: {
                    type: 'string',
                    description: '可选，设备类型，例如 CUNZHI01、TD01、PJ01 或 OSR6。',
                },
                value: {
                    type: 'number',
                    description: '强度值。控制面板原生范围通常是 0-255，桥接端仍会按当前安全上限做钳制。',
                },
                durationMs: {
                    type: 'number',
                    description: '可选，若提供则到时自动调用 strength.stop。',
                },
            },
            required: ['value'],
        },
        action: async ({ deviceId, deviceType, value, durationMs }) => {
            const targetId = resolvePreferredToolDeviceId({
                explicitDeviceId: deviceId,
                preferredCapability: 'strength',
                preferredType: deviceType || '',
            });
            return jsonResult(fetchPluginReflect('/capability', {
                method: 'POST',
                headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    deviceId: targetId,
                    deviceType,
                    deviceCapability: 'strength',
                    action: 'set',
                    value,
                    durationMs,
                }),
            }, {
                deviceId: targetId,
                capability: 'strength',
                action: 'set',
                value,
            }));
        },
        formatMessage: ({ value, durationMs }) =>
            `正在设置强度 ${value}${durationMs ? `，持续 ${durationMs}ms` : ''}...`,
    });

    context.registerFunctionTool({
        name: 'stop_device_strength',
        displayName: '停止强度/震动',
        description: '立即停止当前 strength 通道输出。对于 CUNZHI01，这会停止震动/强度，不会触发电击。',
        parameters: {
            type: 'object',
            properties: {
                deviceId: { type: 'string', description: '可选，明确指定设备 ID。' },
                deviceType: { type: 'string', description: '可选，设备类型。' },
            },
        },
        action: async ({ deviceId, deviceType }) => {
            const targetId = resolvePreferredToolDeviceId({
                explicitDeviceId: deviceId,
                preferredCapability: 'strength',
                preferredType: deviceType || '',
            });
            return jsonResult(fetchPluginReflect('/capability', {
                method: 'POST',
                headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    deviceId: targetId,
                    deviceType,
                    deviceCapability: 'strength',
                    action: 'stop',
                }),
            }, {
                deviceId: targetId,
                capability: 'strength',
                action: 'stop',
                stop: true,
            }));
        },
        formatMessage: () => '正在停止强度/震动通道...',
    });

    context.registerFunctionTool({
        name: 'set_device_reporting',
        displayName: '设置上报频率',
        description: '调整设备 reporting 能力的上报间隔。适合调试压力/状态刷新时，临时把上报改快或改慢。',
        parameters: {
            type: 'object',
            properties: {
                deviceId: { type: 'string', description: '可选，明确指定设备 ID。' },
                deviceType: { type: 'string', description: '可选，设备类型，例如 CUNZHI01、QIYA、QTZ、DZC01。' },
                reportDelayMs: {
                    type: 'number',
                    description: '新的上报间隔毫秒数，例如 250、1000、5000。',
                },
            },
            required: ['reportDelayMs'],
        },
        action: async ({ deviceId, deviceType, reportDelayMs }) => jsonResult(fetchPlugin('/capability', {
            method: 'POST',
            headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                deviceId: resolvePreferredToolDeviceId({
                    explicitDeviceId: deviceId,
                    preferredCapability: 'reporting',
                    preferredType: deviceType || '',
                }),
                deviceType,
                deviceCapability: 'reporting',
                action: 'setReportDelay',
                reportDelayMs,
            }),
        })),
        formatMessage: ({ reportDelayMs }) => `正在设置设备上报频率为 ${reportDelayMs}ms...`,
    });

    context.registerFunctionTool({
        name: 'get_device_snapshot',
        displayName: '读取设备快照',
        description: '读取当前网关里的精简设备快照，包括在线状态、能力列表和实时字段。适合在触发前确认 power、voltage、pressure、pressure1、report_delay_ms 等字段；不返回低层 BLE 原始数据。',
        parameters: {
            type: 'object',
            properties: {
                deviceId: {
                    type: 'string',
                    description: '可选，设备 ID。留空则返回当前所有设备快照。',
                },
            },
        },
        action: async ({ deviceId }) => JSON.stringify(await getDeviceSnapshot(deviceId)),
        formatMessage: ({ deviceId }) => deviceId ? `正在读取设备 ${deviceId} 的快照...` : '正在读取全部设备快照...',
    });

    context.registerFunctionTool({
        name: 'invoke_device_capability',
        displayName: '调用设备能力',
        description: '通用 capability 调用入口。用于 strength、shock、reporting、lock 等完整能力；当现成工具不够用时，优先走这里，而不是猜测底层 operation。',
        parameters: {
            type: 'object',
            properties: {
                deviceId: { type: 'string', description: '可选，明确指定设备 ID。' },
                deviceType: { type: 'string', description: '可选，设备类型。' },
                capability: { type: 'string', description: '能力名，例如 strength、shock、reporting、lock、sphincterPressure。' },
                action: { type: 'string', description: '动作名，例如 set、stop、start、setReportDelay、setOpen。' },
                input: {
                    type: 'object',
                    description: '动作参数对象，例如 { "value": 64 }、{ "voltage": 24 }、{ "ms": 250 }。',
                },
                durationMs: {
                    type: 'number',
                    description: '可选，仅对 strength.set 或 shock.start 这类瞬时输出有效；到时后会自动 stop。',
                },
            },
            required: ['capability', 'action'],
        },
        action: async ({ deviceId, deviceType, capability, action, input, durationMs }) => {
            const targetId = resolvePreferredToolDeviceId({
                explicitDeviceId: deviceId,
                preferredCapability: capability || '',
                preferredType: deviceType || '',
            });
            const inputValue = input && typeof input === 'object' ? firstDefined(input.value, input.voltage, input.intensity) : undefined;
            return jsonResult(fetchPluginReflect('/capability', {
                method: 'POST',
                headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    deviceId: targetId,
                    deviceType,
                    capability,
                    action,
                    input,
                    durationMs,
                }),
            }, {
                deviceId: targetId,
                capability,
                action,
                value: inputValue,
                stop: String(action || '').toLowerCase() === 'stop',
            }));
        },
        formatMessage: ({ capability, action }) => `正在调用设备能力 ${capability}.${action}...`,
    });

    context.registerFunctionTool({
        name: 'trigger_device',
        displayName: '触发设备',
        description: '旧版通用瞬时触发工具。电击场景优先使用 trigger_shock；震动/强度场景优先使用 set_device_strength。只有在你明确知道底层设备类型时再使用这个工具。',
        parameters: {
            type: 'object',
            properties: {
                deviceId: {
                    type: 'string',
                    description: '可选，明确指定设备 ID。留空时会优先使用默认设备，或自动选择唯一在线设备。',
                },
                deviceType: {
                    type: 'string',
                    description: '设备类型，例如 DIANJI、TD01、PJ01、OSR6、ZIDONGSUO、pwm-output、dc-motor 或 servo。',
                },
                deviceCapability: {
                    type: 'string',
                    description: '可选，逻辑能力别名。CUNZHI01 的震动/强度请填 strength 或 vibe，电击请填 shock。',
                },
                intensity: {
                    type: 'number',
                    description: '请求的输出强度，服务器会先做安全钳制。',
                },
                durationMs: {
                    type: 'number',
                    description: '请求的持续时长（毫秒）。',
                },
            },
            required: ['deviceType', 'intensity', 'durationMs'],
        },
        action: async ({ deviceId, deviceType, deviceCapability, intensity, durationMs }) => {
            const targetId = resolvePreferredToolDeviceId({
                explicitDeviceId: deviceId,
                preferredCapability: deviceCapability || '',
                preferredType: deviceType || '',
            });
            return jsonResult(fetchPluginReflect('/command', {
                method: 'POST',
                headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    deviceId: targetId,
                    deviceType,
                    deviceCapability,
                    value: intensity,
                    durationMs,
                }),
            }, {
                deviceId: targetId,
                capability: deviceCapability || '',
                action: 'start',
                intensity,
            }));
        },
        formatMessage: ({ deviceType, deviceCapability, intensity, durationMs }) =>
            `正在启动 ${deviceType}${deviceCapability ? ` (${deviceCapability})` : ''}，强度 ${intensity}，持续 ${durationMs}ms...`,
    });

    context.registerFunctionTool({
        name: 'stop_device',
        displayName: '停止设备',
        description: '立即停止当前活跃的物理反馈，用于急停、安全词或剧情突然终止的场景。',
        parameters: {
            type: 'object',
            properties: {
                deviceId: { type: 'string', description: '可选，明确指定设备 ID。' },
                deviceType: { type: 'string', description: '可选，设备类型。' },
                deviceCapability: { type: 'string', description: '可选，只停止某一类逻辑能力，例如 shock 或 strength。' },
            },
        },
        action: async ({ deviceId, deviceType, deviceCapability }) => {
            const targetId = resolvePreferredToolDeviceId({
                explicitDeviceId: deviceId,
                preferredCapability: deviceCapability || '',
                preferredType: deviceType || '',
            });
            return jsonResult(fetchPluginReflect('/stop', {
                method: 'POST',
                headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    deviceId: targetId,
                    deviceType,
                    deviceCapability,
                }),
            }, {
                deviceId: targetId,
                capability: deviceCapability || '',
                action: 'stop',
                stop: true,
            }));
        },
        formatMessage: () => '正在停止所有设备...',
    });

    context.registerFunctionTool({
        name: 'start_game',
        displayName: '启动游戏',
        description: '启动一个互动挑战。根据剧情选择类型，例如 edging、hold、obedience、endurance、roulette、timer、tease 或 program。',
        parameters: {
            type: 'object',
            properties: {
                type: { type: 'string', enum: ['edging', 'hold', 'obedience', 'endurance', 'roulette', 'timer', 'tease', 'program'], description: '游戏类型' },
                duration: { type: 'number', description: '游戏时长（分钟，仅 edging 使用）' },
                targetWeight: { type: 'number', description: '目标重量变化（克，仅 hold 使用）' },
                intensity: { type: 'number', description: '挑战强度，范围 0-100' },
            },
            required: ['type'],
        },
        action: async (params) => {
            const config = {};
            if (params.duration) config.gameDurationMin = params.duration;
            if (params.targetWeight) config.targetWeight = params.targetWeight;
            if (params.intensity) {
                config.shockIntensity = params.intensity;
                config.maxVibeStrength = Math.round(params.intensity * 2.55);
            }
            return jsonResult(fetchPlugin('/game/start', {
                method: 'POST',
                headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ type: params.type, config }),
            }));
        },
        formatMessage: ({ type }) => `正在启动 ${type} 游戏...`,
    });

    context.registerFunctionTool({
        name: 'stop_game',
        displayName: '停止游戏',
        description: '结束当前挑战流程。',
        parameters: { type: 'object', properties: {} },
        action: async () => jsonResult(fetchPlugin('/game/stop', {
            method: 'POST',
            headers: aiToolHeaders(),
        })),
        formatMessage: () => '游戏已停止。',
    });

    context.registerFunctionTool({
        name: 'check_game_state',
        displayName: '查看游戏状态',
        description: '查询当前活动挑战的状态，包括传感器读数、玩家状态与阶段进度。',
        parameters: { type: 'object', properties: {} },
        action: async () => jsonResult(fetchPlugin('/game/state', {
            headers: iotAuthHeaders(),
        })),
        formatMessage: () => '正在查询游戏状态...',
    });

    context.registerFunctionTool({
        name: 'adjust_game',
        displayName: '调整游戏',
        description: '在游戏进行中调整规则，可用于加码、缓和或细调当前体验。',
        parameters: {
            type: 'object',
            properties: {
                intensity: { type: 'number', description: '新的强度等级（不同游戏类型含义不同）' },
                shockIntensity: { type: 'number', description: '覆盖当前电击/惩罚强度' },
                timeLimit: { type: 'number', description: '修改剩余时间（秒）' },
                strikes: { type: 'number', description: '设置违规次数（0 表示全部清空）' },
                pressureLimit: { type: 'number', description: '修改压力阈值' },
            },
        },
        action: async (params) => {
            const config = {};
            if (params.intensity !== undefined) {
                config.maxVibeStrength = Math.round(params.intensity * 2.55);
                config.shockIntensity = params.intensity;
            }
            if (params.shockIntensity !== undefined) config.shockIntensity = params.shockIntensity;
            if (params.timeLimit !== undefined) config.timeLimit = params.timeLimit;
            if (params.pressureLimit !== undefined) config.pressureLimit = params.pressureLimit;
            return jsonResult(fetchPlugin('/game/adjust', {
                method: 'POST',
                headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ config }),
            }));
        },
        formatMessage: () => '正在调整游戏参数...',
    });

    context.registerFunctionTool({
        name: 'trigger_game_event',
        displayName: '触发游戏事件',
        description: '立即强制触发一个游戏事件，适合 punish、reward、violation、next_round、skip_phase、mercy 等剧情节点。',
        parameters: {
            type: 'object',
            properties: {
                event: { type: 'string', description: '事件名，例如 punish、reward、violation、next_round、skip_phase、mercy' },
                reason: { type: 'string', description: '触发原因或叙事上下文' },
            },
            required: ['event'],
        },
        action: async ({ event, reason }) => jsonResult(fetchPlugin('/game/trigger', {
            method: 'POST',
            headers: aiToolHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ event, data: { reason, npcTriggered: true } }),
        })),
        formatMessage: ({ event, reason }) => `正在触发游戏事件：${event}${reason ? ' - ' + reason : ''}`,
    });

    context.registerFunctionTool({
        name: 'get_scene_context',
        displayName: '获取场景上下文',
        description: '获取一个适合叙事引用的当前挑战与传感器线索摘要，便于在升级剧情前先判断局势。',
        parameters: { type: 'object', properties: {} },
        action: async () => jsonResult(fetchPlugin('/game/context', {
            headers: iotAuthHeaders(),
        })),
        formatMessage: () => '正在读取场景上下文...',
    });
}

function registerSlashCommands(context) {
    context.SlashCommandParser.addCommandObject(context.SlashCommand.fromProps({
        name: 'shock-off',
        callback: async () => {
            const targetId = resolvePreferredToolDeviceId({ preferredCapability: 'shock' });
            await fetchPluginReflect('/stop', {
                method: 'POST',
                headers: iotAuthHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    deviceId: targetId,
                    deviceCapability: 'shock',
                }),
            }, {
                deviceId: targetId,
                capability: 'shock',
                action: 'stop',
                stop: true,
            });
            return '电击设备已停止。';
        },
        helpString: '立即停止当前配置或自动识别到的电击设备。',
    }));

    context.SlashCommandParser.addCommandObject(context.SlashCommand.fromProps({
        name: 'stop-all',
        callback: async () => {
            await fetchPluginReflect('/stop', {
                method: 'POST',
                headers: iotAuthHeaders(),
            }, { stop: true });
            return '所有设备已停止。';
        },
        helpString: '对所有可控设备执行紧急停止。',
    }));

    context.SlashCommandParser.addCommandObject(context.SlashCommand.fromProps({
        name: 'strength-off',
        callback: async () => {
            const targetId = resolvePreferredToolDeviceId({ preferredCapability: 'strength' });
            await fetchPluginReflect('/capability', {
                method: 'POST',
                headers: iotAuthHeaders({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({
                    deviceId: targetId,
                    deviceCapability: 'strength',
                    action: 'stop',
                }),
            }, {
                deviceId: targetId,
                capability: 'strength',
                action: 'stop',
                stop: true,
            });
            return '强度/震动通道已停止。';
        },
        helpString: '立即停止 strength 通道，适用于 CUNZHI01/TD01/PJ01/OSR6 的震动或强度控制。',
    }));
}

export async function init() {
    if (initialized) {
        ensureHud();
        scheduleSafetyNotice();
        return;
    }

    const context = getContext();
    registerFunctionTools(context);
    registerSlashCommands(context);
    eventSource.on(event_types.GENERATION_STARTED, syncNarrativePromptAtGeneration);
    syncNarrativePrompt({}, [], {});
    startHudPolling();
    scheduleSafetyNotice();
    window.addEventListener('beforeunload', () => closeHudMonitorStream(), { once: true });
    initialized = true;
}
