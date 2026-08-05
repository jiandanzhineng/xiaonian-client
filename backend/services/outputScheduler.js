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

async function settleWithin(promises, timeoutMs) {
  const rows = [...promises];
  if (!rows.length) return { completed: true, timedOut: false, results: [] };
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ completed: false, timedOut: true, results: [] }), timeoutMs);
  });
  const settled = Promise.allSettled(rows).then((results) => ({ completed: true, timedOut: false, results }));
  const result = await Promise.race([settled, timeout]);
  clearTimeout(timer);
  return result;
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
    shutdownFlushMs = 3000,
  }) {
    this.client = controlPanelClient;
    this.watchdog = watchdog;
    this.settings = settings;
    this.audit = audit;
    this.now = now;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.shutdownFlushMs = Math.max(100, Number(shutdownFlushMs) || 3000);
    this.cooldowns = new Map();
    this.outputs = new Map();
    this.acceptingOutput = true;
    this.shuttingDown = false;
    this.lifecycleGeneration = 0;
    this.pendingWrites = new Set();
    this.shutdownPromise = null;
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

  trackPendingWrite(operation) {
    this.pendingWrites.add(operation);
    operation.then(
      () => this.pendingWrites.delete(operation),
      () => this.pendingWrites.delete(operation),
    );
    return operation;
  }

  outputShutdownError() {
    return new XiaoNianError('OUTPUT_SHUTTING_DOWN', '小念正在停止设备输出', 503);
  }

  async start(input = {}) {
    const normalized = this.normalizeRequest(input);
    const lifecycleGeneration = this.lifecycleGeneration;
    const device = await this.resolveTarget({ ...input, capability: normalized.capability });
    if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
    const deviceId = deviceIdOf(device);
    const key = this.key(deviceId, normalized.capability);
    const cooldownUntil = this.cooldowns.get(key) || 0;
    if (cooldownUntil > this.now()) {
      throw new XiaoNianError('OUTPUT_COOLDOWN', '设备仍在冷却中', 429, { retryAfterMs: cooldownUntil - this.now() });
    }
    await this.watchdog.ensureLease();
    if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
    const action = normalized.capability === 'shock' ? 'start' : 'set';
    const actionInput = normalized.capability === 'shock'
      ? { voltage: normalized.value, durationMs: normalized.durationMs }
      : { value: normalized.value };
    const operation = Promise.resolve().then(async () => {
      if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      const upstream = await this.client.invokeCapability(deviceId, normalized.capability, action, actionInput);
      if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) {
        try { await this.client.invokeCapability(deviceId, normalized.capability, 'stop', {}); } catch (_) {}
        throw this.outputShutdownError();
      }
      const generation = (this.outputs.get(key)?.generation || 0) + 1;
      this.clearTimer(key);
      const timer = this.setTimeoutFn(() => {
        void this.stop({ deviceId, capability: normalized.capability, source: 'auto-stop', expectedGeneration: generation })
          .catch((error) => this.audit.record({ kind: 'auto-stop', ok: false, source: 'auto-stop', deviceId, capability: normalized.capability, code: error?.code, error: error?.message }));
      }, normalized.durationMs);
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
    });
    try {
      return await this.trackPendingWrite(operation);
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
    const lifecycleGeneration = this.lifecycleGeneration;
    const operation = Promise.resolve().then(async () => {
      if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      const upstream = await this.client.invokeCapability(deviceId, normalizedCapability, action, input);
      if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) {
        try { await this.client.invokeCapability(deviceId, normalizedCapability, 'stop', {}); } catch (_) {}
        throw this.outputShutdownError();
      }
      return { ok: true, deviceId, capability: normalizedCapability, value: clamped, scheduleId, upstream };
    });
    return this.trackPendingWrite(operation);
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
    if (current) this.outputs.set(key, { ...current, timer: null, stopping: true });
    let upstream;
    try {
      upstream = await this.client.invokeCapability(targetId, normalizedCapability, 'stop', {});
    } catch (error) {
      this.audit.record({
        kind: 'stop',
        ok: false,
        source,
        deviceId: targetId,
        capability: normalizedCapability,
        code: error?.code,
        error: error?.message,
        escalation: 'stop-all',
      });
      try {
        await this.emergencyStop('channel-stop-failed');
      } catch (_) {}
      throw error;
    }
    const generation = (current?.generation || 0) + 1;
    this.outputs.set(key, { generation, timer: null, active: false, deviceId: targetId, capability: normalizedCapability });
    const result = { ok: true, deviceId: targetId, capability: normalizedCapability, action: 'stop', confirmed: false, verification: 'command-response', upstream };
    this.audit.record({ kind: source === 'auto-stop' ? 'auto-stop' : 'stop', source, ...result, upstream: undefined });
    return result;
  }

  async emergencyStop(reason = 'emergency-stop') {
    this.acceptingOutput = false;
    this.lifecycleGeneration += 1;
    let safeToResume = false;
    for (const key of this.outputs.keys()) this.clearTimer(key);
    this.outputs.clear();
    try {
      const pendingWrites = await settleWithin(this.pendingWrites, this.shutdownFlushMs);
      const result = await this.watchdog.stopAll(reason);
      safeToResume = result?.ok !== false && !pendingWrites.timedOut;
      this.audit.record({ kind: 'stop-all', ok: safeToResume, reason, stopped: result?.stopped || [], pendingWritesTimedOut: pendingWrites.timedOut });
      return result;
    } catch (error) {
      this.audit.record({ kind: 'stop-all', ok: false, reason, code: error?.code, error: error?.message });
      throw error;
    } finally {
      const watchdogState = this.watchdog.status().state;
      if (safeToResume && !this.shuttingDown && !['blocked', 'shutdown'].includes(watchdogState)) this.acceptingOutput = true;
    }
  }

  async handleWatchdogUnsafe(error) {
    this.acceptingOutput = false;
    this.lifecycleGeneration += 1;
    for (const key of this.outputs.keys()) this.clearTimer(key);
    this.outputs.clear();
    this.audit.record({ kind: 'watchdog-blocked', ok: false, code: error?.code, error: error?.message });
    try { await this.client.stopAll({ clientId: 'xiaonian-client', reason: 'watchdog-heartbeat-failed' }); } catch (_) {}
  }

  async recoverWatchdog() {
    if (this.shuttingDown) throw this.outputShutdownError();
    const lifecycleGeneration = this.lifecycleGeneration;
    const result = await this.watchdog.recover();
    if (this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
    this.acceptingOutput = true;
    return result;
  }

  async shutdown(reason = 'backend-shutdown') {
    if (!this.shutdownPromise) {
      this.shuttingDown = true;
      this.acceptingOutput = false;
      this.lifecycleGeneration += 1;
      this.shutdownPromise = (async () => {
        const pendingWrites = await settleWithin(this.pendingWrites, this.shutdownFlushMs);
        const active = [...this.outputs.values()].filter((item) => item.active);
        for (const key of this.outputs.keys()) this.clearTimer(key);
        this.outputs.clear();
        const channelStops = await settleWithin(
          active.map((item) => Promise.resolve().then(() => this.client.invokeCapability(item.deviceId, item.capability, 'stop', {}))),
          this.shutdownFlushMs,
        );
        try {
          const stopAll = await this.watchdog.shutdown(reason);
          const ok = !pendingWrites.timedOut && !channelStops.timedOut && stopAll?.ok !== false;
          this.audit.record({ kind: 'shutdown-stop-all', ok, reason, stopped: stopAll?.stopped || [], pendingWritesTimedOut: pendingWrites.timedOut, channelStopsTimedOut: channelStops.timedOut });
          return { ok, reason, pendingWrites, channelStops, stopAll, stopped: stopAll?.stopped || [] };
        } catch (error) {
          this.audit.record({ kind: 'shutdown-stop-all', ok: false, reason, code: error?.code, error: error?.message, pendingWritesTimedOut: pendingWrites.timedOut, channelStopsTimedOut: channelStops.timedOut });
          throw error;
        }
      })();
    }
    return this.shutdownPromise;
  }
}

module.exports = { OutputScheduler, deviceIdOf, isOnline, settleWithin };
