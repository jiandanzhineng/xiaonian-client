import { getContext, extension_settings } from '../../../extensions.js';
import { extension_prompt_roles, extension_prompt_types, getRequestHeaders, setExtensionPrompt } from '../../../../script.js';
import { saveSettingsDebounced } from '../../../../script.js';
import { escapeHtml } from './sanitize.mjs';
import { deviceId, online, selectDevice, supports } from './device-selection.mjs';

const PLUGIN_URL = '/api/plugins/st-iot-bridge';
const HUD_ID = 'xiaonian-tavern-hud';
const PROMPT_ID = 'xiaonian-device-tools';
const SETTINGS_KEY = 'xiaonianBridge';
const POLL_MS = 3000;

const state = {
    status: {},
    devices: [],
    logs: [],
    selectedId: '',
    collapsed: false,
    settingsOpen: false,
    loading: false,
    notice: '',
    noticeTone: 'muted',
    monitor: null,
    monitorId: '',
    monitorState: {},
};

let pollTimer = null;
let initialized = false;

function preferences() {
    const current = extension_settings[SETTINGS_KEY];
    if (current && typeof current === 'object') return current;
    extension_settings[SETTINGS_KEY] = { selectedId: '', collapsed: false };
    return extension_settings[SETTINGS_KEY];
}

function persistPreferences() {
    extension_settings[SETTINGS_KEY] = { selectedId: state.selectedId, collapsed: state.collapsed };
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

function resolveToolDevice(explicitId, capability = '') {
    if (explicitId) return explicitId;
    const resolved = deviceId(selectedDevice(capability));
    if (!resolved) throw new Error('请先选择一台在线且支持该能力的设备');
    return resolved;
}

function outputState(device) {
    const base = { ...(device?.data || {}), ...(device?.state || {}) };
    if (deviceId(device) === state.monitorId) Object.assign(base, state.monitorState || {});
    return base;
}

function number(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function outputValues(device) {
    const data = outputState(device);
    const strength = Math.max(0, number(data.power ?? data.strength ?? data.value));
    const voltage = Math.max(0, number(data.voltage ?? data.shockVoltage));
    const shock = Boolean(number(data.shock) > 0 || voltage > 0);
    return { strength, voltage, shock };
}

function setNotice(message = '', tone = 'muted') {
    state.notice = message;
    state.noticeTone = tone;
    render();
}

function meter(label, value, max, tone) {
    const percent = Math.max(0, Math.min(100, max > 0 ? value / max * 100 : 0));
    return `<div class="xn-meter" data-tone="${tone}">
        <div class="xn-meter-head"><span>${escapeHtml(label)}</span><strong>${escapeHtml(Math.round(value))}${label === '电击' ? 'V' : '/255'}</strong></div>
        <div class="xn-meter-track" role="meter" aria-label="${escapeHtml(label)}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${value}"><span style="transform:scaleX(${percent / 100})"></span></div>
    </div>`;
}

function settingRow(label, key, min, max, value, unit = '') {
    return `<label class="xn-field"><span>${escapeHtml(label)}</span><span class="xn-range-value" data-value-for="${key}">${escapeHtml(value)}${escapeHtml(unit)}</span>
        <input type="range" min="${min}" max="${max}" value="${escapeHtml(value)}" data-setting="${key}" data-unit="${escapeHtml(unit)}">
    </label>`;
}

function renderSettings(status) {
    if (!state.settingsOpen) return '';
    return `<section class="xn-settings" aria-label="设备控制设置">
        <div class="xn-setting-toggles">
            <label><input type="checkbox" data-setting="enabled" ${status.configuredEnabled ? 'checked' : ''}>设备控制</label>
            <label><input type="checkbox" data-setting="strengthEnabled" ${status.strengthEnabled ? 'checked' : ''}>震动</label>
            <label><input type="checkbox" data-setting="shockEnabled" ${status.shockEnabled ? 'checked' : ''}>电击</label>
            <label><input type="checkbox" data-setting="aiAutonomy" ${status.aiAutonomy === 'active' ? 'checked' : ''}>AI 主动</label>
        </div>
        ${settingRow('震动上限', 'strengthMax', 0, 255, status.strengthMax ?? 50)}
        ${settingRow('电击上限', 'voltageMax', 0, 100, status.voltageMax ?? 20, 'V')}
        ${settingRow('最长输出', 'maxDurationMs', 100, 30000, status.maxDurationMs ?? 5000, 'ms')}
        ${settingRow('冷却', 'cooldownMs', 0, 60000, status.cooldownMs ?? 3000, 'ms')}
    </section>`;
}

function render() {
    const root = document.getElementById(HUD_ID);
    if (!root) return;
    const status = state.status || {};
    const target = selectedDevice();
    const values = outputValues(target);
    const gatewayTone = status.gatewayReachable ? 'ok' : 'bad';
    const targetOptions = state.devices.map((device) => `<option value="${escapeHtml(deviceId(device))}" ${deviceId(device) === state.selectedId ? 'selected' : ''}>${escapeHtml(device.name || device.nickname || deviceId(device))}${online(device) ? '' : ' · 离线'}</option>`).join('');
    root.dataset.collapsed = state.collapsed ? 'true' : 'false';
    root.innerHTML = `<div class="xn-shell">
        <header class="xn-header">
            <button class="xn-title" type="button" data-action="collapse" aria-expanded="${!state.collapsed}" title="展开或收起"><i class="fa-solid fa-wave-square" aria-hidden="true"></i><span>小念设备</span></button>
            <span class="xn-status" data-tone="${gatewayTone}"><i class="fa-solid fa-circle" aria-hidden="true"></i>${status.gatewayReachable ? '主客户端在线' : '主客户端离线'}</span>
            <button class="xn-icon-btn" type="button" data-action="settings" title="设置" aria-label="设置"><i class="fa-solid fa-sliders" aria-hidden="true"></i></button>
        </header>
        <div class="xn-body">
            <div class="xn-target-row">
                <select data-action="select-device" aria-label="选择设备">${targetOptions || '<option value="">暂无设备</option>'}</select>
                <span class="xn-watchdog" data-state="${escapeHtml(status.watchdog?.state || 'idle')}">${escapeHtml(status.watchdog?.state === 'active' ? '保护中' : status.watchdog?.state === 'blocked' ? '已锁定' : '待机')}</span>
            </div>
            <section class="xn-output" aria-label="当前输出">
                ${meter('震动', values.strength, 255, values.strength > 0 ? 'active' : 'muted')}
                ${meter('电击', values.voltage, 100, values.shock ? 'danger' : 'muted')}
            </section>
            <div class="xn-actions">
                <button type="button" data-action="stop-strength" title="停止震动"><i class="fa-solid fa-stop" aria-hidden="true"></i><span>震动停止</span></button>
                <button type="button" data-action="stop-shock" title="停止电击"><i class="fa-solid fa-bolt" aria-hidden="true"></i><span>电击停止</span></button>
                <button type="button" class="xn-danger" data-action="stop-all" title="全部停止"><i class="fa-solid fa-hand" aria-hidden="true"></i><span>全部停止</span></button>
            </div>
            ${renderSettings(status)}
            <div class="xn-notice" data-tone="${escapeHtml(state.noticeTone)}">${escapeHtml(state.notice || status.lastError || '')}</div>
        </div>
    </div>`;
}

function ensureHud() {
    let root = document.getElementById(HUD_ID);
    if (!root) {
        root = document.createElement('aside');
        root.id = HUD_ID;
        root.className = 'xn-hud';
        root.setAttribute('aria-label', '小念设备控制');
        document.body.appendChild(root);
        root.addEventListener('click', handleClick);
        root.addEventListener('change', handleChange);
        root.addEventListener('input', handleInput);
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
    const body = capability && target ? { deviceId: deviceId(target), deviceCapability: capability } : {};
    await request('/stop', {
        method: 'POST', headers: sourceHeaders('sillytavern-hud', { 'Content-Type': 'application/json' }), body: JSON.stringify(body),
    });
    setNotice(capability ? '通道已停止' : '已发送全部停止', 'ok');
    await refresh();
}

async function handleClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    try {
        if (action === 'collapse') {
            state.collapsed = !state.collapsed;
            persistPreferences();
            render();
        } else if (action === 'settings') {
            state.settingsOpen = !state.settingsOpen;
            render();
        } else if (action === 'stop-strength') await stop('strength');
        else if (action === 'stop-shock') await stop('shock');
        else if (action === 'stop-all') await stop();
    } catch (error) {
        setNotice(error.message, 'bad');
    }
}

async function handleChange(event) {
    const element = event.target;
    if (element.dataset.action === 'select-device') {
        state.selectedId = element.value;
        persistPreferences();
        connectMonitor();
        render();
        return;
    }
    const key = element.dataset.setting;
    if (!key) return;
    try {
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
        setNotice(error.message, 'bad');
    }
}

function handleInput(event) {
    const key = event.target.dataset.setting;
    if (!key || event.target.type !== 'range') return;
    const target = document.querySelector(`#${HUD_ID} [data-value-for="${key}"]`);
    if (target) target.textContent = `${event.target.value}${event.target.dataset.unit || ''}`;
}

function closeMonitor() {
    state.monitor?.close();
    state.monitor = null;
    state.monitorId = '';
    state.monitorState = {};
}

function connectMonitor() {
    const target = selectedDevice();
    const id = deviceId(target);
    if (!id) { closeMonitor(); return; }
    if (state.monitorId === id) return;
    closeMonitor();
    state.monitorId = id;
    state.monitor = new EventSource(`${PLUGIN_URL}/devices/${encodeURIComponent(id)}/monitor-stream`);
    const update = (event) => {
        try {
            const payload = JSON.parse(event.data || '{}');
            state.monitorState = { ...state.monitorState, ...(payload.data || payload.state || payload) };
            render();
        } catch (_) {}
    };
    state.monitor.addEventListener('history', update);
    state.monitor.addEventListener('update', update);
    state.monitor.onerror = () => { state.monitorState = {}; };
}

async function refresh() {
    if (state.loading) return;
    state.loading = true;
    try {
        const [status, devices, logs] = await Promise.all([
            request('/status'), request('/devices'), request('/logs?limit=8').catch(() => ({ entries: [] })),
        ]);
        state.status = status;
        state.devices = devices.devices || [];
        state.logs = logs.entries || [];
        if (!state.selectedId || !state.devices.some((item) => deviceId(item) === state.selectedId)) {
            state.selectedId = deviceId(selectedDevice()) || '';
            persistPreferences();
        }
        state.notice = '';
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
        tool('stop_device', '停止设备', '停止指定通道或全部设备。', { type: 'object', properties: { ...deviceIdParameter, deviceCapability: { type: 'string' } } }, ({ deviceId: id, deviceCapability }) => post('/stop', id && deviceCapability ? { deviceId: id, deviceCapability } : {})),
        tool('start_game', '启动玩法', '启动本地互动玩法。', { type: 'object', properties: { type: { type: 'string', enum: ['timer', 'tease', 'roulette', 'program', 'obedience', 'hold', 'endurance', 'edging'] }, config: { type: 'object' } }, required: ['type'] }, ({ type, config }) => post('/game/start', { type, config })),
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
    state.collapsed = saved.collapsed === true;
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
