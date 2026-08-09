export const SAFE_WATCHDOG_STATES = Object.freeze(new Set(['idle', 'active']));

export function asFiniteNumber(value, fallback = 0) {
  const raw = typeof value === 'string' ? value.trim() : value;
  if (raw === '' || raw === null || typeof raw === 'boolean') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function deviceId(device) {
  return String(device?.id || device?.deviceId || '').trim();
}

export function deviceName(device) {
  return String(device?.name || device?.nickname || device?.type || device?.deviceType || deviceId(device) || '未命名设备');
}

export function compactDeviceName(device) {
  const fullName = deviceName(device);
  if (fullName.length <= 16) return fullName;
  const source = `${device?.brand || ''} ${device?.type || device?.deviceType || ''}`.toLowerCase();
  const family = /ycy|yokonex|役次元/.test(source)
    ? 'YCY'
    : /dg-?lab|coyote|郊狼/.test(source)
      ? 'DG-Lab'
      : String(device?.brand || '').trim();
  const model = String(device?.model || '').trim();
  const brandedModel = [family, model].filter(Boolean).join(' ');
  if (brandedModel && brandedModel.length <= 16) return brandedModel;
  if (family && family.length <= 16) return family;
  const suffix = deviceId(device).slice(-4).replace(/^[^a-z0-9\u4e00-\u9fff]+/i, '');
  return suffix ? `设备 · ${suffix}` : '已选设备';
}

export function deviceCapabilities(device) {
  const source = Array.isArray(device?.capabilities)
    ? device.capabilities
    : Array.isArray(device?.bridgeCapabilities)
      ? device.bridgeCapabilities
      : [];
  return [...new Set(source.map((item) => String(item || '').trim().toLowerCase()).filter(Boolean))];
}

export function deviceOnline(device) {
  return device?.online === true || device?.connected === true;
}

export function supportsCapability(device, capability) {
  return deviceCapabilities(device).includes(String(capability || '').trim().toLowerCase());
}

export function chooseDevice(devices, selectedId = '', capability = '') {
  const rows = Array.isArray(devices) ? devices : [];
  const compatible = rows.filter((device) => {
    if (!deviceOnline(device) || !deviceId(device)) return false;
    return !capability || supportsCapability(device, capability);
  });
  return compatible.find((device) => deviceId(device) === String(selectedId || '')) || compatible[0] || null;
}

export function outputLimits(settings = {}, capability = 'strength') {
  const isShock = capability === 'shock';
  const isYcySpeed = capability === 'ycy.speed';
  const isYcyMode = capability === 'ycy.mode';
  const isDglab = capability === 'dglab.intensity' || capability === 'dglab.pulse';
  const minDurationMs = Math.max(50, Math.round(asFiniteNumber(settings.minDurationMs, 200)));
  if (isYcySpeed || isYcyMode) {
    return {
      minValue: 1,
      maxValue: Math.max(0, Math.round(asFiniteNumber(isYcyMode ? settings.ycyModeMax : settings.ycySpeedRawMax, isYcyMode ? 7 : 20))),
      minDurationMs,
      maxDurationMs: Math.max(minDurationMs, Math.round(asFiniteNumber(settings.maxDurationMs, 5000))),
    };
  }
  if (isDglab) {
    return {
      minValue: 1,
      maxValue: Math.max(0, Math.round(asFiniteNumber(settings.dglabIntensityMax, 80))),
      minDurationMs,
      maxDurationMs: Math.max(minDurationMs, Math.round(asFiniteNumber(settings.maxDurationMs, 5000))),
    };
  }
  return {
    minValue: 1,
    maxValue: Math.max(0, Math.round(asFiniteNumber(isShock ? settings.voltageMax : settings.strengthMax, isShock ? 20 : 50))),
    minDurationMs,
    maxDurationMs: Math.max(minDurationMs, Math.round(asFiniteNumber(settings.maxDurationMs, 5000))),
  };
}

export function deriveOutputPermission({ backendOnline, devicesFresh, status, settings, device, capability, busy = false } = {}) {
  const reasons = [];
  const channel = String(capability || 'strength').toLowerCase();
  const watchdogState = String(status?.watchdog?.state || 'unknown').toLowerCase();
  const watchdogValid = status?.watchdog?.valid === true;

  if (backendOnline !== true) reasons.push('小念服务未连接');
  if (status?.gatewayReachable !== true) reasons.push('主客户端未连接');
  if (devicesFresh !== true) reasons.push('设备状态尚未确认');
  if (settings?.enabled !== true) reasons.push('设备控制未开启');
  if (settings?.safetyConsentAccepted !== true) reasons.push('安全确认未完成');
  if (!SAFE_WATCHDOG_STATES.has(watchdogState) || (watchdogState === 'active' && !watchdogValid)) {
    reasons.push('安全保护不可用');
  }
  if (!device || !deviceId(device)) reasons.push('未选择设备');
  else {
    if (!deviceOnline(device)) reasons.push('设备离线');
    if (!supportsCapability(device, channel)) reasons.push('设备不支持当前通道');
  }
  if (channel === 'strength' && settings?.strengthEnabled !== true) reasons.push('震动通道已关闭');
  if (channel === 'shock' && settings?.shockEnabled !== true) reasons.push('电击通道已关闭');
  if (['ycy.speed', 'ycy.mode'].includes(channel) && settings?.ycyEnabled !== true) reasons.push('YCY/Yokonex 通道已关闭');
  if (['ycy.speed', 'ycy.mode'].includes(channel) && status?.ycyPause?.paused === true) reasons.push('YCY/Yokonex 定时暂停中');
  if (['dglab.intensity', 'dglab.pulse'].includes(channel) && settings?.dglabEnabled !== true) reasons.push('DG-Lab 通道已关闭');
  if (!['strength', 'shock', 'ycy.speed', 'ycy.mode', 'dglab.intensity', 'dglab.pulse'].includes(channel)) reasons.push('输出通道无效');
  const configuredMaximum = channel === 'shock'
    ? settings?.voltageMax
    : channel === 'ycy.speed'
      ? settings?.ycySpeedRawMax
      : channel === 'ycy.mode'
        ? settings?.ycyModeMax
        : ['dglab.intensity', 'dglab.pulse'].includes(channel)
          ? settings?.dglabIntensityMax
        : settings?.strengthMax;
  if (!Number.isFinite(Number(configuredMaximum)) || Number(configuredMaximum) <= 0) reasons.push('输出上限尚未确认');
  if (!Number.isFinite(Number(settings?.minDurationMs)) || !Number.isFinite(Number(settings?.maxDurationMs))) reasons.push('输出时长上限尚未确认');
  if (busy) reasons.push('正在处理上一操作');

  return { allowed: reasons.length === 0, reasons: [...new Set(reasons)], watchdogState };
}

export function createOutputPayload({ device, capability, value, durationMs, settings } = {}) {
  const id = deviceId(device);
  const channel = String(capability || '').trim().toLowerCase();
  if (!id) throw new TypeError('必须选择设备');
  if (!['strength', 'shock'].includes(channel)) throw new TypeError('输出通道无效');
  const parsedValue = asFiniteNumber(value, Number.NaN);
  const parsedDuration = asFiniteNumber(durationMs, Number.NaN);
  if (!Number.isFinite(parsedValue) || parsedValue <= 0) throw new TypeError('输出值必须大于 0');
  if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) throw new TypeError('输出时长必须大于 0');
  const limits = outputLimits(settings, channel);
  if (limits.maxValue <= 0) throw new TypeError('当前输出上限为 0');
  return {
    deviceId: id,
    capability: channel,
    value: Math.min(limits.maxValue, Math.max(limits.minValue, Math.round(parsedValue))),
    durationMs: Math.min(limits.maxDurationMs, Math.max(limits.minDurationMs, Math.round(parsedDuration))),
  };
}

export function deviceOutput(device) {
  const data = { ...(device?.data || {}), ...(device?.state || {}), ...(device?.nativeState || {}) };
  const strength = Math.max(0, asFiniteNumber(data.power ?? data.strength ?? data.value, 0));
  const voltage = Math.max(0, asFiniteNumber(data.voltage ?? data.shockVoltage, 0));
  const shock = Boolean(asFiniteNumber(data.shock, 0) > 0 || voltage > 0);
  return { strength, voltage, shock };
}

export function formatMetricValue(value, fractionDigits = 1) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '—';
  const digits = Math.min(3, Math.max(0, Math.floor(asFiniteNumber(fractionDigits, 1))));
  const factor = 10 ** digits;
  const rounded = Math.round(parsed * factor) / factor;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

export function normalizeHistory(payload) {
  const rows = Array.isArray(payload?.history) ? payload.history : Array.isArray(payload) ? payload : [];
  return rows
    .filter((row) => row && ['user', 'assistant'].includes(row.role) && typeof row.content === 'string')
    .map((row) => ({ role: row.role, content: row.content, createdAt: row.createdAt || '' }));
}

export function normalizeWaveformBars(samples, maxBars = 40) {
  const rows = Array.isArray(samples) ? samples.map((value) => Math.min(100, Math.max(0, asFiniteNumber(value, 0)))) : [];
  if (!rows.length) return [];
  const limit = Math.max(2, Math.floor(asFiniteNumber(maxBars, 40)));
  if (rows.length <= limit) return rows;
  return Array.from({ length: limit }, (_, index) => rows[Math.min(rows.length - 1, Math.floor(index * rows.length / limit))]);
}

export function watchdogView(watchdog, now = Date.now()) {
  const state = String(watchdog?.state || 'unknown').toLowerCase();
  const expiry = Date.parse(watchdog?.expiresAt || '');
  const remainingSeconds = Number.isFinite(expiry) ? Math.max(0, Math.ceil((expiry - now) / 1000)) : null;
  if (state === 'active' && watchdog?.valid === true) return { tone: 'good', label: '保护中', detail: remainingSeconds === null ? '状态有效' : `有效时间剩余 ${remainingSeconds} 秒` };
  if (state === 'blocked') return { tone: 'danger', label: '已锁定', detail: '需要重新连接安全保护' };
  if (state === 'idle') return { tone: 'neutral', label: '待机', detail: '首次输出时自动建立保护' };
  if (state === 'shutdown') return { tone: 'danger', label: '已关闭', detail: '设备输出不可用' };
  return { tone: 'warning', label: '未知', detail: '尚未确认安全保护状态' };
}

export function connectionView({ backendOnline, status } = {}) {
  if (backendOnline !== true) return { tone: 'danger', label: '小念服务离线' };
  if (status?.gatewayReachable !== true) return { tone: 'warning', label: '主客户端未连接' };
  return { tone: 'good', label: '主客户端在线' };
}

export function humanError(error, fallback = '操作失败，请稍后重试') {
  const message = typeof error?.message === 'string' ? error.message.trim() : '';
  return message || fallback;
}
