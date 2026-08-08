'use strict';

const { XiaoNianError } = require('../errors');
const {
  normalizeDglabChannel,
  normalizeDglabPulseFrames,
  normalizeDglabPulseVersion,
  normalizeDglabIntensity,
  normalizeYcyChannel,
  normalizeYcyMode,
  normalizeYcySpeedRaw,
  ycySpeedPercentFromRaw,
} = require('./deviceCapabilityContracts');

const CAPABILITY_ALIASES = Object.freeze({ vibe: 'strength', power: 'strength', voltage: 'shock' });
const SCHEDULER_CAPABILITIES = Object.freeze(['strength', 'shock', 'ycy.speed', 'ycy.mode', 'dglab.intensity', 'dglab.pulse']);
const YCY_OUTPUT_CAPABILITIES = Object.freeze(['ycy.speed', 'ycy.mode']);
const DGLAB_OUTPUT_CAPABILITIES = Object.freeze(['dglab.intensity', 'dglab.pulse']);
const AUTOMATED_SOURCES = Object.freeze(['ai', 'tavern-ai', 'sillytavern-ai', 'proactive', 'sensor']);
const AUTOMATION_PAUSE_SOURCES = Object.freeze([...AUTOMATED_SOURCES, 'manual-game', 'waveform', 'replay']);

function deviceIdOf(device) {
  return String(device?.id || device?.deviceId || '').trim();
}

function isOnline(device) {
  return device?.connected !== false && device?.online !== false;
}

function isExplicitFailure(result) {
  return result?.ok === false || result?.success === false;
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
    latencyDiagnostics,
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
    this.channelTails = new Map();
    this.acceptingOutput = true;
    this.shuttingDown = false;
    this.lifecycleGeneration = 0;
    this.pendingWrites = new Set();
    this.shutdownPromise = null;
    this.safetyTransitionTail = Promise.resolve();
    this.safetyStopRequired = false;
    this.pausedAutomationSources = new Set();
    this.automationPauseReason = '';
    this.ycyPauseUntil = 0;
    this.ycyPauseReason = '';
    this.latency = latencyDiagnostics || null;
  }

  capability(value) {
    const raw = String(value || 'strength').trim().toLowerCase();
    return CAPABILITY_ALIASES[raw] || raw;
  }

  recordLatency(mark, entry = {}) {
    if (!this.latency || mark === undefined) return;
    this.latency.record({ ...entry, durationMs: this.latency.elapsed(mark) });
  }

  key(deviceId, capability, channel = '') { return `${deviceId}:${capability}:${channel}`; }

  isYcyOutput(capability) {
    return YCY_OUTPUT_CAPABILITIES.includes(capability);
  }

  isDglabOutput(capability) {
    return DGLAB_OUTPUT_CAPABILITIES.includes(capability);
  }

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

  isAutomatedSource(source) {
    return AUTOMATED_SOURCES.includes(String(source || ''));
  }

  assertSourcePermission(source, config = this.settings.get()) {
    if (this.pausedAutomationSources.has(String(source || ''))) {
      throw new XiaoNianError('AUTOMATION_PAUSED', '自动设备控制已由紧急停止暂停', 403);
    }
    if (this.isAutomatedSource(source) && config.aiAutonomy !== 'active') {
      throw new XiaoNianError('AI_AUTONOMY_PASSIVE', 'AI 当前只能停止设备', 403);
    }
    if (source === 'proactive' && config.proactiveEnabled !== true) {
      throw new XiaoNianError('PROACTIVE_DISABLED', '主动回合已关闭', 403);
    }
    if (source === 'sensor' && config.sensorLoopEnabled !== true) {
      throw new XiaoNianError('SENSOR_LOOP_DISABLED', '传感器闭环已关闭', 403);
    }
    return true;
  }

  pauseAutomation(reason = 'emergency-stop') {
    for (const source of AUTOMATION_PAUSE_SOURCES) this.pausedAutomationSources.add(source);
    this.automationPauseReason = String(reason || 'emergency-stop').slice(0, 120);
    this.audit.record({ kind: 'automation-pause', ok: true, reason: this.automationPauseReason });
    return { ok: true, paused: true, reason: this.automationPauseReason };
  }

  resumeAutomation(reason = 'settings-saved') {
    this.pausedAutomationSources.clear();
    this.automationPauseReason = '';
    this.audit.record({ kind: 'automation-resume', ok: true, reason: String(reason || 'settings-saved').slice(0, 120) });
    return { ok: true, paused: false };
  }

  assertControlPermission(source, config = this.settings.get()) {
    if (!this.acceptingOutput) throw new XiaoNianError('OUTPUT_SHUTTING_DOWN', '小念正在停止设备输出', 503);
    if (!config.enabled) throw new XiaoNianError('OUTPUT_DISABLED', '设备控制尚未开启', 403);
    if (!config.safetyConsentAccepted) throw new XiaoNianError('SAFETY_CONSENT_REQUIRED', '请先确认当前安全说明', 403);
    this.assertSourcePermission(source, config);
    return true;
  }

  assertPermission(config, capability, source) {
    this.assertControlPermission(source, config);
    if (capability === 'strength' && !config.strengthEnabled) throw new XiaoNianError('STRENGTH_DISABLED', '震动通道已关闭', 403);
    if (capability === 'shock' && !config.shockEnabled) throw new XiaoNianError('SHOCK_DISABLED', '电击通道已关闭', 403);
    if (this.isYcyOutput(capability) && !config.ycyEnabled) throw new XiaoNianError('YCY_DISABLED', 'YCY/Yokonex 通道已关闭', 403);
    if (this.isYcyOutput(capability)) this.assertYcyPauseInactive();
    if (this.isDglabOutput(capability) && !config.dglabEnabled) throw new XiaoNianError('DGLAB_DISABLED', 'DG-Lab 通道已关闭', 403);
  }

  ycyPauseStatus() {
    const remainingMs = Math.max(0, Math.ceil(this.ycyPauseUntil - this.now()));
    if (remainingMs <= 0) return { paused: false, remainingMs: 0, pauseUntil: null, reason: '' };
    return {
      paused: true,
      remainingMs,
      pauseUntil: new Date(this.ycyPauseUntil).toISOString(),
      reason: this.ycyPauseReason,
    };
  }

  assertYcyPauseInactive() {
    const pause = this.ycyPauseStatus();
    if (pause.paused) {
      throw new XiaoNianError('YCY_TEMPORARY_PAUSE_ACTIVE', 'YCY/Yokonex 正在定时暂停中', 403, pause);
    }
  }

  clearTrackedYcyOutputs(deviceId = '') {
    const targetId = String(deviceId || '').trim();
    const cleared = [];
    for (const [key, current] of this.outputs.entries()) {
      if (!current?.active || !this.isYcyOutput(current.capability)) continue;
      if (targetId && current.deviceId !== targetId) continue;
      this.clearTimer(key);
      this.outputs.set(key, { ...current, timer: null, active: false, stopping: true });
      cleared.push({
        deviceId: current.deviceId,
        capability: current.capability,
        channel: current.channel,
      });
    }
    return cleared;
  }

  async ycyStopTargets(deviceId = '') {
    const targetId = String(deviceId || '').trim();
    const devices = await this.client.listDevices();
    const targets = (Array.isArray(devices) ? devices : []).filter((device) => {
      const id = deviceIdOf(device);
      return isOnline(device)
        && (!targetId || id === targetId)
        && Array.isArray(device.capabilities)
        && device.capabilities.includes('ycy.stopAll');
    });
    if (targetId && targets.length === 0) {
      throw new XiaoNianError('DEVICE_NOT_AVAILABLE', '目标 YCY/Yokonex 设备离线或不支持暂停停止', 404, { deviceId: targetId });
    }
    return targets;
  }

  async pauseYcy({ durationMs, deviceId = '', reason = 'ycy-timed-pause', source = 'manual-ycy-pause' } = {}) {
    const requestedDurationMs = finiteOutput(durationMs, 'durationMs');
    if (requestedDurationMs <= 0) throw new XiaoNianError('YCY_PAUSE_DURATION_INVALID', 'YCY 暂停时长必须大于 0', 400);
    const boundedDurationMs = Math.min(60_000, Math.max(1, Math.round(requestedDurationMs)));
    const targetId = String(deviceId || '').trim();
    const targets = await this.ycyStopTargets(targetId);
    this.ycyPauseUntil = Math.max(this.ycyPauseUntil, this.now() + boundedDurationMs);
    this.ycyPauseReason = String(reason || 'ycy-timed-pause').slice(0, 120);
    const trackedOutputs = this.clearTrackedYcyOutputs(targetId);
    const stopped = [];
    try {
      for (const target of targets) {
        const id = deviceIdOf(target);
        const upstream = await this.client.invokeCapability(id, 'ycy.stopAll', 'stop', {
          reason: this.ycyPauseReason,
          durationMs: boundedDurationMs,
        });
        if (isExplicitFailure(upstream)) {
          throw new XiaoNianError('DEVICE_STOP_UNCONFIRMED', '主客户端未确认 YCY/Yokonex 暂停停止', 503, { deviceId: id });
        }
        stopped.push({ deviceId: id, capability: 'ycy.stopAll', action: 'stop', upstream });
      }
      const pause = this.ycyPauseStatus();
      this.audit.record({ kind: 'ycy-timed-pause', ok: true, source, reason: this.ycyPauseReason, deviceId: targetId, durationMs: boundedDurationMs, stopped: stopped.map((item) => item.deviceId), trackedOutputs });
      return { ok: true, pause, durationMs: boundedDurationMs, stopped, trackedOutputs };
    } catch (error) {
      let escalationError = null;
      try {
        await this.emergencyStop('ycy-timed-pause-stop-failed');
      } catch (stopAllError) {
        escalationError = stopAllError;
      }
      this.audit.record({
        kind: 'ycy-timed-pause',
        ok: false,
        source,
        reason: this.ycyPauseReason,
        deviceId: targetId,
        durationMs: boundedDurationMs,
        code: error?.code,
        error: error?.message,
        escalation: 'stop-all',
        escalationOk: escalationError === null,
        escalationCode: escalationError?.code,
      });
      if (escalationError) {
        const pauseError = new XiaoNianError(
          'YCY_PAUSE_STOP_ESCALATION_FAILED',
          'YCY/Yokonex 暂停停止失败，且全设备停止升级也失败',
          503,
          { pauseStopCode: error?.code, stopAllCode: escalationError?.code },
        );
        pauseError.cause = new AggregateError([error, escalationError], pauseError.message);
        throw pauseError;
      }
      throw error;
    }
  }

  normalizeDuration(input, config) {
    const requestedDurationMs = input.durationMs === undefined ? config.minDurationMs : finiteOutput(input.durationMs, 'durationMs');
    if (requestedDurationMs <= 0) throw new XiaoNianError('INVALID_DURATION', 'durationMs 必须大于 0', 400);
    const durationMs = Math.min(config.maxDurationMs, Math.max(config.minDurationMs, Math.round(requestedDurationMs)));
    return { requestedDurationMs, durationMs };
  }

  normalizeLegacyRequest(input, capability, source, config) {
    const requestedValue = finiteOutput(input.value ?? input.intensity ?? input.voltage, capability === 'shock' ? 'intensity' : 'value');
    if (requestedValue <= 0) throw new XiaoNianError('NON_POSITIVE_OUTPUT', '非零输出必须大于 0', 400);
    const max = capability === 'shock' ? config.voltageMax : config.strengthMax;
    const value = Math.min(max, Math.max(1, Math.round(requestedValue)));
    const { requestedDurationMs, durationMs } = this.normalizeDuration(input, config);
    return { capability, source, config, requestedValue, value, requestedDurationMs, durationMs };
  }

  normalizeYcyRequest(input, capability, source, config) {
    const channel = normalizeYcyChannel(input.channel || input.ycyChannel);
    const { requestedDurationMs, durationMs } = this.normalizeDuration(input, config);
    if (capability === 'ycy.speed') {
      const requestedValue = normalizeYcySpeedRaw(input);
      if (requestedValue <= 0) throw new XiaoNianError('NON_POSITIVE_OUTPUT', '非零输出必须大于 0', 400);
      const max = Math.min(40, Math.max(0, Math.round(Number(config.ycySpeedRawMax ?? 20))));
      const value = Math.min(max, Math.max(1, Math.round(requestedValue)));
      if (value <= 0) throw new XiaoNianError('YCY_SPEED_DISABLED', 'YCY/Yokonex 速度上限为 0', 403);
      return {
        capability,
        source,
        config,
        channel,
        requestedValue,
        value,
        requestedDurationMs,
        durationMs,
        action: 'set',
        actionInput: { channel, speedRaw: value, speedPercent: ycySpeedPercentFromRaw(value), durationMs },
        stopInput: { channel },
      };
    }
    const requestedValue = normalizeYcyMode(input.mode ?? input.value);
    if (requestedValue <= 0) throw new XiaoNianError('NON_POSITIVE_OUTPUT', '非零输出必须大于 0', 400);
    const max = Math.min(7, Math.max(0, Math.round(Number(config.ycyModeMax ?? 7))));
    const value = Math.min(max, Math.max(1, requestedValue));
    if (value <= 0) throw new XiaoNianError('YCY_MODE_DISABLED', 'YCY/Yokonex 模式上限为 0', 403);
    return {
      capability,
      source,
      config,
      channel,
      requestedValue,
      value,
      requestedDurationMs,
      durationMs,
      action: 'set',
      actionInput: { channel, mode: value, durationMs },
      stopInput: { channel },
    };
  }

  normalizeDglabRequest(input, capability, source, config) {
    const channel = normalizeDglabChannel(input.channel || input.dglabChannel);
    if (capability === 'dglab.pulse') {
      const frames = normalizeDglabPulseFrames(input.frames || input.waveform || input.data);
      if (!frames.some((frame) => frame.intensity > 0)) {
        throw new XiaoNianError('NON_POSITIVE_OUTPUT', 'DG-Lab pulse 至少需要一个正强度帧', 400);
      }
      const version = normalizeDglabPulseVersion(input.version);
      const { requestedDurationMs, durationMs } = this.normalizeDuration(input, config);
      return {
        capability,
        source,
        config,
        channel,
        requestedValue: frames.length,
        value: frames.length,
        requestedDurationMs,
        durationMs,
        action: 'append',
        actionInput: { channel, frames, version, durationMs },
        stopInput: { channel },
      };
    }
    const requestedValue = normalizeDglabIntensity(input.value ?? input.strength ?? input.intensity, 'value');
    if (requestedValue <= 0) throw new XiaoNianError('NON_POSITIVE_OUTPUT', '非零输出必须大于 0', 400);
    const max = Math.min(200, Math.max(0, Math.round(Number(config.dglabIntensityMax ?? 80))));
    const value = Math.min(max, Math.max(1, requestedValue));
    if (value <= 0) throw new XiaoNianError('DGLAB_INTENSITY_DISABLED', 'DG-Lab 强度上限为 0', 403);
    const { requestedDurationMs, durationMs } = this.normalizeDuration(input, config);
    return {
      capability,
      source,
      config,
      channel,
      requestedValue,
      value,
      requestedDurationMs,
      durationMs,
      action: 'set',
      actionInput: { channel, value, durationMs },
      stopInput: { channel },
    };
  }

  normalizeRequest(input = {}) {
    const capability = this.capability(input.capability || input.deviceCapability);
    if (!SCHEDULER_CAPABILITIES.includes(capability)) throw new XiaoNianError('CAPABILITY_UNSUPPORTED', '仅支持 strength、shock、已启用的 YCY 输出或已启用的 DG-Lab 强度/pulse 输出', 400);
    const source = String(input.source || 'manual').slice(0, 40);
    const config = this.settings.get();
    this.assertPermission(config, capability, source);
    if (this.isYcyOutput(capability)) return this.normalizeYcyRequest(input, capability, source, config);
    if (this.isDglabOutput(capability)) return this.normalizeDglabRequest(input, capability, source, config);
    return this.normalizeLegacyRequest(input, capability, source, config);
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

  async settlePendingWrites() {
    return settleWithin(this.pendingWrites, this.shutdownFlushMs);
  }

  serializeSafetyTransition(operation) {
    const run = this.safetyTransitionTail.catch(() => {}).then(operation);
    this.safetyTransitionTail = run.then(() => undefined, () => undefined);
    return run;
  }

  serializeChannel(key, operation) {
    const previous = this.channelTails.get(key) || Promise.resolve();
    const run = previous.then(operation, operation);
    const tail = run.then(() => undefined, () => undefined);
    this.channelTails.set(key, tail);
    tail.then(() => {
      if (this.channelTails.get(key) === tail) this.channelTails.delete(key);
    });
    return run;
  }

  fenceOutput() {
    this.acceptingOutput = false;
    this.lifecycleGeneration += 1;
    for (const key of this.outputs.keys()) this.clearTimer(key);
    this.outputs.clear();
    return this.lifecycleGeneration;
  }

  pendingWriteFailures(settled) {
    return (settled?.results || [])
      .filter((item) => item.status === 'rejected' && item.reason?.code === 'OUTPUT_COMPENSATION_FAILED')
      .map((item) => ({ code: item.reason.code, details: item.reason.details }));
  }

  outputShutdownError() {
    return new XiaoNianError('OUTPUT_SHUTTING_DOWN', '小念正在停止设备输出', 503);
  }

  async compensateFencedWrite(deviceId, capability) {
    try {
      const result = await this.client.invokeCapability(deviceId, capability, 'stop', {});
      if (isExplicitFailure(result)) {
        throw new XiaoNianError('DEVICE_STOP_UNCONFIRMED', '主客户端未确认通道停止', 503, { deviceId, capability });
      }
    } catch (error) {
      this.safetyStopRequired = true;
      let escalationError = null;
      try {
        const stopped = await this.client.stopAll({ clientId: 'xiaonian-client', reason: 'compensating-stop-failed' });
        if (isExplicitFailure(stopped)) {
          throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端未确认全设备停止', 503);
        }
      } catch (stopAllError) {
        escalationError = stopAllError;
      }
      const compensationError = new XiaoNianError(
        'OUTPUT_COMPENSATION_FAILED',
        '在途输出已被栅栏，但补偿停止失败',
        503,
        {
          deviceId,
          capability,
          causeCode: error?.code || 'OUTPUT_STOP_FAILED',
          escalation: 'stop-all',
          escalationOk: escalationError === null,
          ...(escalationError ? { escalationCode: escalationError?.code || 'DEVICE_STOP_ALL_FAILED' } : {}),
        },
      );
      compensationError.cause = escalationError
        ? new AggregateError([error, escalationError], compensationError.message)
        : error;
      this.audit.record({
        kind: 'compensating-stop',
        ok: false,
        deviceId,
        capability,
        code: compensationError.code,
        causeCode: error?.code,
        error: error?.message,
        escalation: 'stop-all',
        escalationOk: escalationError === null,
        escalationCode: escalationError?.code,
      });
      throw compensationError;
    }
    throw this.outputShutdownError();
  }

  async start(input = {}) {
    const latencyMark = this.latency?.mark();
    let normalized;
    let deviceId = '';
    let latencyError = null;
    try {
      normalized = this.normalizeRequest(input);
      const lifecycleGeneration = this.lifecycleGeneration;
      const device = await this.resolveTarget({ ...input, capability: normalized.capability });
      if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      deviceId = deviceIdOf(device);
      const key = this.key(deviceId, normalized.capability, normalized.channel);
      const action = normalized.action || (normalized.capability === 'shock' ? 'start' : 'set');
      const actionInput = normalized.actionInput || (normalized.capability === 'shock'
        ? { voltage: normalized.value, durationMs: normalized.durationMs }
        : { value: normalized.value });
      const operation = this.serializeChannel(key, async () => {
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
        const cooldownUntil = this.cooldowns.get(key) || 0;
        if (cooldownUntil > this.now()) {
          throw new XiaoNianError('OUTPUT_COOLDOWN', '设备仍在冷却中', 429, { retryAfterMs: cooldownUntil - this.now() });
        }
        await this.resolveTarget({ deviceId, capability: normalized.capability });
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
        await this.watchdog.ensureLease();
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
        const write = Promise.resolve().then(async () => {
          if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
          const upstream = await this.client.invokeCapability(deviceId, normalized.capability, action, actionInput);
          if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) {
            await this.compensateFencedWrite(deviceId, normalized.capability);
          }
          const generation = (this.outputs.get(key)?.generation || 0) + 1;
          this.clearTimer(key);
          const timer = this.setTimeoutFn(() => {
            void this.stop({ deviceId, capability: normalized.capability, channel: normalized.channel, source: 'auto-stop', expectedGeneration: generation })
              .catch((error) => this.audit.record({ kind: 'auto-stop', ok: false, source: 'auto-stop', deviceId, capability: normalized.capability, channel: normalized.channel, code: error?.code, error: error?.message }));
          }, normalized.durationMs);
          timer?.unref?.();
          this.outputs.set(key, { generation, timer, active: true, deviceId, capability: normalized.capability, channel: normalized.channel, stopInput: normalized.stopInput });
          this.cooldowns.set(key, this.now() + normalized.config.cooldownMs);
          const result = {
            ok: true,
            deviceId,
            capability: normalized.capability,
            channel: normalized.channel,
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
        return this.trackPendingWrite(write);
      });
      return await operation;
    } catch (error) {
      latencyError = error;
      this.audit.record({
        kind: 'output',
        ok: false,
        source: normalized?.source || input.source || 'manual',
        deviceId,
        capability: normalized?.capability || this.capability(input.capability || input.deviceCapability),
        channel: normalized?.channel,
        code: error?.code,
        error: error?.message,
      });
      throw error;
    } finally {
      this.recordLatency(latencyMark, {
        kind: 'output',
        stage: 'scheduler.start',
        capability: normalized?.capability || this.capability(input.capability || input.deviceCapability),
        source: normalized?.source || input.source || 'manual',
        ok: !latencyError,
        code: latencyError?.code,
      });
    }
  }

  async updateActive({ deviceId, capability = 'strength', value, scheduleId, source = 'waveform' } = {}) {
    const normalizedCapability = this.capability(capability);
    if (this.isDglabOutput(normalizedCapability)) {
      throw new XiaoNianError('CAPABILITY_UNSUPPORTED', 'DG-Lab waveform updates require replay-compiled scheduler starts', 400);
    }
    const targetId = String(deviceId || '').trim();
    const key = this.key(targetId, normalizedCapability);
    const config = this.settings.get();
    this.assertPermission(config, normalizedCapability, source);
    const requestedValue = finiteOutput(value);
    const max = normalizedCapability === 'shock' ? config.voltageMax : config.strengthMax;
    const clamped = Math.min(max, Math.max(0, Math.round(requestedValue)));
    const action = normalizedCapability === 'shock' ? (clamped > 0 ? 'start' : 'stop') : 'set';
    const input = normalizedCapability === 'shock' ? { voltage: clamped } : { value: clamped };
    const lifecycleGeneration = this.lifecycleGeneration;
    const operation = this.serializeChannel(key, async () => {
      const current = this.outputs.get(key);
      if (!current?.active || current.generation !== scheduleId) {
        return { ok: true, stale: true, deviceId: targetId, capability: normalizedCapability };
      }
      if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      if (clamped > 0) {
        await this.resolveTarget({ deviceId: targetId, capability: normalizedCapability });
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
        await this.watchdog.ensureLease();
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      }
      const write = Promise.resolve().then(async () => {
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
        const upstream = await this.client.invokeCapability(targetId, normalizedCapability, action, input);
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) {
          await this.compensateFencedWrite(targetId, normalizedCapability);
        }
        return { ok: true, deviceId: targetId, capability: normalizedCapability, value: clamped, scheduleId, upstream };
      });
      return this.trackPendingWrite(write);
    });
    return operation;
  }

  async stop({ deviceId, capability = 'strength', channel, source = 'manual-stop', expectedGeneration } = {}) {
    const latencyMark = this.latency?.mark();
    let latencyError = null;
    const normalizedCapability = this.capability(capability);
    const normalizedChannel = this.isYcyOutput(normalizedCapability) && channel !== undefined
      ? normalizeYcyChannel(channel)
      : this.isDglabOutput(normalizedCapability) && channel !== undefined
        ? normalizeDglabChannel(channel)
        : undefined;
    let targetId = String(deviceId || '').trim();
    if (!targetId) targetId = deviceIdOf(await this.resolveTarget({ capability: normalizedCapability }));
    const key = this.key(targetId, normalizedCapability, normalizedChannel);
    let escalationPromise = null;
    try {
      return await this.serializeChannel(key, async () => {
        const current = this.outputs.get(key);
        if (expectedGeneration !== undefined && current?.generation !== expectedGeneration) {
          return { ok: true, stale: true, deviceId: targetId, capability: normalizedCapability };
        }
        this.clearTimer(key);
        if (current) this.outputs.set(key, { ...current, timer: null, stopping: true });
        let upstream;
        const stopInput = current?.stopInput || (normalizedChannel ? { channel: normalizedChannel } : {});
        try {
          upstream = await this.client.invokeCapability(targetId, normalizedCapability, 'stop', stopInput);
          if (isExplicitFailure(upstream)) {
            throw new XiaoNianError(
              'DEVICE_STOP_UNCONFIRMED',
              '主客户端未确认通道停止',
              503,
              { deviceId: targetId, capability: normalizedCapability, upstreamCode: upstream?.error?.code },
            );
          }
        } catch (error) {
          this.audit.record({
            kind: 'stop',
            ok: false,
            source,
            deviceId: targetId,
            capability: normalizedCapability,
            channel: normalizedChannel,
            code: error?.code,
            error: error?.message,
            escalation: 'stop-all',
          });
          if (source === 'auto-stop') this.pauseAutomation('automatic-stop-failed');
          escalationPromise = this.emergencyStop('channel-stop-failed');
          throw error;
        }
        const generation = (current?.generation || 0) + 1;
        this.outputs.set(key, { generation, timer: null, active: false, deviceId: targetId, capability: normalizedCapability, channel: normalizedChannel });
        const result = { ok: true, deviceId: targetId, capability: normalizedCapability, channel: normalizedChannel, action: 'stop', confirmed: false, verification: 'command-response', upstream };
        this.audit.record({ kind: source === 'auto-stop' ? 'auto-stop' : 'stop', source, ...result, upstream: undefined });
        return result;
      });
    } catch (error) {
      latencyError = error;
      if (!escalationPromise) throw error;
      try {
        await escalationPromise;
      } catch (stopAllError) {
        const escalationError = new XiaoNianError(
          'OUTPUT_STOP_ESCALATION_FAILED',
          '通道停止与全设备停止均失败，输出保持锁定',
          503,
          { channelStopCode: error?.code, stopAllCode: stopAllError?.code },
        );
        escalationError.cause = new AggregateError([error, stopAllError], escalationError.message);
        throw escalationError;
      }
      throw error;
    } finally {
      this.recordLatency(latencyMark, {
        kind: 'output',
        stage: 'scheduler.stop',
        capability: normalizedCapability,
        source,
        ok: !latencyError,
        code: latencyError?.code,
      });
    }
  }

  emergencyStop(reason = 'emergency-stop') {
    const stopGeneration = this.fenceOutput();
    return this.serializeSafetyTransition(async () => {
      let safeToResume = false;
      try {
        const pendingWrites = await this.settlePendingWrites();
        const pendingWriteFailures = this.pendingWriteFailures(pendingWrites);
        const result = await this.watchdog.stopAll(reason);
        if (result?.ok === false) {
          throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端未确认全设备停止', 503);
        }
        this.safetyStopRequired = pendingWrites.timedOut;
        safeToResume = result?.ok !== false && !pendingWrites.timedOut && pendingWriteFailures.length === 0;
        this.audit.record({ kind: 'stop-all', ok: safeToResume, reason, stopped: result?.stopped || [], pendingWritesTimedOut: pendingWrites.timedOut, pendingWriteFailures });
        return result;
      } catch (error) {
        this.safetyStopRequired = true;
        this.audit.record({ kind: 'stop-all', ok: false, reason, code: error?.code, error: error?.message });
        throw error;
      } finally {
        const watchdogState = this.watchdog.status().state;
        if (
          safeToResume
          && !this.shuttingDown
          && this.lifecycleGeneration === stopGeneration
          && !['blocked', 'shutdown'].includes(watchdogState)
        ) this.acceptingOutput = true;
      }
    });
  }

  handleWatchdogUnsafe(error) {
    this.fenceOutput();
    this.audit.record({ kind: 'watchdog-blocked', ok: false, code: error?.code, error: error?.message });
    return this.serializeSafetyTransition(async () => {
      const pendingWrites = await this.settlePendingWrites();
      const pendingWriteFailures = this.pendingWriteFailures(pendingWrites);
      try {
        const result = await this.client.stopAll({ clientId: 'xiaonian-client', reason: 'watchdog-heartbeat-failed' });
        if (result?.ok === false) {
          throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端未确认全设备停止', 503);
        }
        this.safetyStopRequired = pendingWrites.timedOut;
        this.audit.record({
          kind: 'watchdog-stop-all',
          ok: result?.ok !== false && !pendingWrites.timedOut,
          reason: 'watchdog-heartbeat-failed',
          stopped: result?.stopped || [],
          pendingWritesTimedOut: pendingWrites.timedOut,
          pendingWriteFailures,
        });
        return result;
      } catch (stopError) {
        this.safetyStopRequired = true;
        this.audit.record({
          kind: 'watchdog-stop-all',
          ok: false,
          reason: 'watchdog-heartbeat-failed',
          code: stopError?.code,
          error: stopError?.message,
          pendingWritesTimedOut: pendingWrites.timedOut,
          pendingWriteFailures,
        });
        throw stopError;
      }
    });
  }

  async recoverWatchdog() {
    if (this.shuttingDown) throw this.outputShutdownError();
    const lifecycleGeneration = this.lifecycleGeneration;
    return this.serializeSafetyTransition(async () => {
      if (this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      if (this.safetyStopRequired) {
        try {
          const stopped = await this.watchdog.stopAll('watchdog-recovery-safety-stop');
          if (stopped?.ok === false) {
            throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端未确认全设备停止', 503);
          }
          this.safetyStopRequired = false;
          this.audit.record({ kind: 'watchdog-recovery-stop-all', ok: true, stopped: stopped?.stopped || [] });
        } catch (error) {
          this.safetyStopRequired = true;
          this.audit.record({ kind: 'watchdog-recovery-stop-all', ok: false, code: error?.code, error: error?.message });
          throw error;
        }
      }
      if (this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      const result = await this.watchdog.recover();
      if (this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      this.acceptingOutput = true;
      return result;
    });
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
          active.map((item) => Promise.resolve().then(() => this.client.invokeCapability(item.deviceId, item.capability, 'stop', item.stopInput || {}))),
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
