'use strict';

const { XiaoNianError } = require('../errors');

const CAPABILITY_ALIASES = Object.freeze({ vibe: 'strength', power: 'strength', voltage: 'shock' });

function deviceIdOf(device) {
  return String(device?.id || device?.deviceId || '').trim();
}

function isOnline(device) {
  return device?.connected !== false && device?.online !== false;
}

function finiteOutput(value, field = 'value') {
  const raw = typeof value === 'string' ? value.trim() : value;
  if (raw === '' || raw === null || typeof raw === 'boolean' || !Number.isFinite(Number(raw))) {
    throw new XiaoNianError('INVALID_OUTPUT', `${field} 必须是有限数字`, 400);
  }
  return Number(raw);
}

class OutputScheduler {
  constructor({
    controlPanelClient,
    watchdog,
    settings,
    audit,
    now = () => Date.now(),
    setTimeoutFn = setTimeout,
    clearTimeoutFn = clearTimeout,
  }) {
    this.client = controlPanelClient;
    this.watchdog = watchdog;
    this.settings = settings;
    this.audit = audit;
    this.now = now;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.cooldowns = new Map();
    this.outputs = new Map();
    this.acceptingOutput = true;
  }

  capability(value) {
    const raw = String(value || 'strength').trim().toLowerCase();
    return CAPABILITY_ALIASES[raw] || raw;
  }

  key(deviceId, capability) { return `${deviceId}:${capability}`; }

  async supports(device, capability) {
    if (Array.isArray(device.capabilities) && device.capabilities.includes(capability)) return true;
    try {
      const config = await this.client.getDeviceTypeConfig(device.type || device.deviceType || '');
      return Array.isArray(config?.capabilities) && config.capabilities.includes(capability);
    } catch (_) {
      return false;
    }
  }

  async resolveTarget({ deviceId = '', deviceType = '', capability }) {
    const devices = await this.client.listDevices();
    const candidates = [];
    for (const device of Array.isArray(devices) ? devices : []) {
      if (!isOnline(device)) continue;
      if (deviceId && deviceIdOf(device) !== String(deviceId)) continue;
      if (deviceType && String(device.type || device.deviceType) !== String(deviceType)) continue;
      if (await this.supports(device, capability)) candidates.push(device);
    }
    if (deviceId && candidates.length === 0) throw new XiaoNianError('DEVICE_NOT_AVAILABLE', '目标设备离线或不支持该能力', 404);
    if (candidates.length === 0) throw new XiaoNianError('NO_COMPATIBLE_DEVICE', '没有在线且支持该能力的设备', 409);
    const preferred = this.settings.get().defaultDeviceId;
    const selected = candidates.find((item) => deviceIdOf(item) === preferred) || candidates[0];
    return selected;
  }

  assertPermission(config, capability, source) {
    if (!this.acceptingOutput) throw new XiaoNianError('OUTPUT_SHUTTING_DOWN', '小念正在停止设备输出', 503);
    if (!config.enabled) throw new XiaoNianError('OUTPUT_DISABLED', '设备控制尚未开启', 403);
    if (!config.safetyConsentAccepted) throw new XiaoNianError('SAFETY_CONSENT_REQUIRED', '请先确认当前安全说明', 403);
    if (capability === 'strength' && !config.strengthEnabled) throw new XiaoNianError('STRENGTH_DISABLED', '震动通道已关闭', 403);
    if (capability === 'shock' && !config.shockEnabled) throw new XiaoNianError('SHOCK_DISABLED', '电击通道已关闭', 403);
    if (['ai', 'tavern-ai', 'sillytavern-ai', 'proactive'].includes(source) && config.aiAutonomy !== 'active') {
      throw new XiaoNianError('AI_AUTONOMY_PASSIVE', 'AI 当前只能停止设备', 403);
    }
  }

  normalizeRequest(input = {}) {
    const capability = this.capability(input.capability || input.deviceCapability);
    if (!['strength', 'shock'].includes(capability)) throw new XiaoNianError('CAPABILITY_UNSUPPORTED', '仅支持 strength 或 shock 输出', 400);
    const source = String(input.source || 'manual').slice(0, 40);
    const config = this.settings.get();
    this.assertPermission(config, capability, source);
    const requestedValue = finiteOutput(input.value ?? input.intensity ?? input.voltage, capability === 'shock' ? 'intensity' : 'value');
    if (requestedValue <= 0) throw new XiaoNianError('NON_POSITIVE_OUTPUT', '非零输出必须大于 0', 400);
    const max = capability === 'shock' ? config.voltageMax : config.strengthMax;
    const value = Math.min(max, Math.max(1, Math.round(requestedValue)));
    const requestedDurationMs = input.durationMs === undefined ? config.minDurationMs : finiteOutput(input.durationMs, 'durationMs');
    if (requestedDurationMs <= 0) throw new XiaoNianError('INVALID_DURATION', 'durationMs 必须大于 0', 400);
    const durationMs = Math.min(config.maxDurationMs, Math.max(config.minDurationMs, Math.round(requestedDurationMs)));
    return { capability, source, config, requestedValue, value, requestedDurationMs, durationMs };
  }

  clearTimer(key) {
    const current = this.outputs.get(key);
    if (current?.timer) this.clearTimeoutFn(current.timer);
  }

  async start(input = {}) {
    const normalized = this.normalizeRequest(input);
    const device = await this.resolveTarget({ ...input, capability: normalized.capability });
    const deviceId = deviceIdOf(device);
    const key = this.key(deviceId, normalized.capability);
    const cooldownUntil = this.cooldowns.get(key) || 0;
    if (cooldownUntil > this.now()) {
      throw new XiaoNianError('OUTPUT_COOLDOWN', '设备仍在冷却中', 429, { retryAfterMs: cooldownUntil - this.now() });
    }
    await this.watchdog.ensureLease();
    const generation = (this.outputs.get(key)?.generation || 0) + 1;
    this.clearTimer(key);
    const action = normalized.capability === 'shock' ? 'start' : 'set';
    const actionInput = normalized.capability === 'shock'
      ? { voltage: normalized.value, durationMs: normalized.durationMs }
      : { value: normalized.value };
    try {
      const upstream = await this.client.invokeCapability(deviceId, normalized.capability, action, actionInput);
      const timer = this.setTimeoutFn(() => { void this.stop({ deviceId, capability: normalized.capability, source: 'auto-stop', expectedGeneration: generation }); }, normalized.durationMs);
      timer?.unref?.();
      this.outputs.set(key, { generation, timer, active: true, deviceId, capability: normalized.capability });
      this.cooldowns.set(key, this.now() + normalized.config.cooldownMs);
      const result = {
        ok: true,
        deviceId,
        capability: normalized.capability,
        action,
        value: normalized.value,
        requestedValue: normalized.requestedValue,
        durationMs: normalized.durationMs,
        requestedDurationMs: normalized.requestedDurationMs,
        wasClamped: normalized.value !== normalized.requestedValue || normalized.durationMs !== normalized.requestedDurationMs,
        confirmed: false,
        verification: 'command-response',
        scheduleId: generation,
        upstream,
      };
      this.audit.record({ kind: 'output', source: normalized.source, ...result, upstream: undefined });
      return result;
    } catch (error) {
      this.audit.record({ kind: 'output', ok: false, source: normalized.source, deviceId, capability: normalized.capability, code: error?.code, error: error?.message });
      throw error;
    }
  }

  async updateActive({ deviceId, capability = 'strength', value, scheduleId, source = 'waveform' } = {}) {
    const normalizedCapability = this.capability(capability);
    const key = this.key(String(deviceId || ''), normalizedCapability);
    const current = this.outputs.get(key);
    if (!current?.active || current.generation !== scheduleId || !this.acceptingOutput) {
      return { ok: true, stale: true, deviceId, capability: normalizedCapability };
    }
    const config = this.settings.get();
    this.assertPermission(config, normalizedCapability, source);
    const requestedValue = finiteOutput(value);
    const max = normalizedCapability === 'shock' ? config.voltageMax : config.strengthMax;
    const clamped = Math.min(max, Math.max(0, Math.round(requestedValue)));
    const action = normalizedCapability === 'shock' ? (clamped > 0 ? 'start' : 'stop') : 'set';
    const input = normalizedCapability === 'shock' ? { voltage: clamped } : { value: clamped };
    const upstream = await this.client.invokeCapability(deviceId, normalizedCapability, action, input);
    return { ok: true, deviceId, capability: normalizedCapability, value: clamped, scheduleId, upstream };
  }

  async stop({ deviceId, capability = 'strength', source = 'manual-stop', expectedGeneration } = {}) {
    const normalizedCapability = this.capability(capability);
    let targetId = String(deviceId || '').trim();
    if (!targetId) targetId = deviceIdOf(await this.resolveTarget({ capability: normalizedCapability }));
    const key = this.key(targetId, normalizedCapability);
    const current = this.outputs.get(key);
    if (expectedGeneration !== undefined && current?.generation !== expectedGeneration) {
      return { ok: true, stale: true, deviceId: targetId, capability: normalizedCapability };
    }
    this.clearTimer(key);
    const generation = (current?.generation || 0) + 1;
    this.outputs.set(key, { generation, timer: null, active: false, deviceId: targetId, capability: normalizedCapability });
    const upstream = await this.client.invokeCapability(targetId, normalizedCapability, 'stop', {});
    const result = { ok: true, deviceId: targetId, capability: normalizedCapability, action: 'stop', confirmed: false, verification: 'command-response', upstream };
    this.audit.record({ kind: source === 'auto-stop' ? 'auto-stop' : 'stop', source, ...result, upstream: undefined });
    return result;
  }

  async emergencyStop(reason = 'emergency-stop') {
    for (const key of this.outputs.keys()) this.clearTimer(key);
    this.outputs.clear();
    const result = await this.watchdog.stopAll(reason);
    this.audit.record({ kind: 'stop-all', ok: result?.ok !== false, reason, stopped: result?.stopped || [] });
    return result;
  }

  async handleWatchdogUnsafe(error) {
    this.acceptingOutput = false;
    for (const key of this.outputs.keys()) this.clearTimer(key);
    this.outputs.clear();
    this.audit.record({ kind: 'watchdog-blocked', ok: false, code: error?.code, error: error?.message });
    try { await this.client.stopAll({ clientId: 'xiaonian-client', reason: 'watchdog-heartbeat-failed' }); } catch (_) {}
  }

  async recoverWatchdog() {
    const result = await this.watchdog.recover();
    this.acceptingOutput = true;
    return result;
  }

  async shutdown(reason = 'backend-shutdown') {
    this.acceptingOutput = false;
    const active = [...this.outputs.values()].filter((item) => item.active);
    for (const key of this.outputs.keys()) this.clearTimer(key);
    this.outputs.clear();
    await Promise.allSettled(active.map((item) => this.client.invokeCapability(item.deviceId, item.capability, 'stop', {})));
    const result = await this.watchdog.shutdown(reason);
    this.audit.record({ kind: 'shutdown-stop-all', ok: result?.ok !== false, reason, stopped: result?.stopped || [] });
    return result;
  }
}

module.exports = { OutputScheduler, deviceIdOf, isOnline };
