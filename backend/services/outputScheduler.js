'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');
const { isConfirmedStopAll } = require('./stopAllContract');
const { isConfirmedStop } = require('./watchdogClient');
const {
  normalizeDglabChannel,
  normalizeDglabPulseFrames,
  normalizeDglabPulseVersion,
  normalizeDglabIntensity,
  normalizeYcyChannel,
  normalizeYcyChannelList,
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
const YCY_AUDIO_PREVIEW_TTL_MS = 30_000;
const YCY_AUDIO_PREVIEW_LIMIT = 32;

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
    ycyAudioSessionIdFactory = () => crypto.randomUUID(),
    ycyAudioPreviewIdFactory = () => crypto.randomUUID(),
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
    this.ycyPausePending = 0;
    this.ycyAudioSessionIdFactory = ycyAudioSessionIdFactory;
    this.ycyAudioPreviewIdFactory = ycyAudioPreviewIdFactory;
    this.ycyAudioPreviews = new Map();
    this.ycyAudioSessions = new Map();
    this.ycyAudioChannelOwners = new Map();
    this.ycyAudioControlTail = Promise.resolve();
    this.shutdownAttempts = 0;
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
    if (!this.acceptingOutput || this.safetyStopRequired) {
      throw new XiaoNianError('OUTPUT_SHUTTING_DOWN', '小念正在停止设备输出', 503);
    }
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
    if (pause.paused || this.ycyPausePending > 0) {
      throw new XiaoNianError('YCY_TEMPORARY_PAUSE_ACTIVE', 'YCY/Yokonex 正在定时暂停中', 403, {
        ...pause,
        paused: true,
        pending: this.ycyPausePending > 0,
      });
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

  publicYcyAudioSession(session) {
    if (!session) return null;
    return {
      sessionId: session.sessionId,
      deviceId: session.deviceId,
      channels: [...session.channels],
      writeHz: session.writeHz,
      maxDurationMs: session.maxDurationMs,
      updateTimeoutMs: session.updateTimeoutMs,
      startedAt: new Date(session.startedAt).toISOString(),
      expiresAt: new Date(session.expiresAt).toISOString(),
      lastSequence: session.lastSequence,
      active: session.active === true,
    };
  }

  listYcyAudioSessions() {
    return [...this.ycyAudioSessions.values()].map((session) => this.publicYcyAudioSession(session));
  }

  getYcyAudioSession(sessionId) {
    return this.publicYcyAudioSession(this.ycyAudioSessions.get(String(sessionId || '').trim()));
  }

  publicYcyAudioPreview(preview) {
    if (!preview) return null;
    return {
      previewId: preview.previewId,
      deviceId: preview.deviceId,
      channels: [...preview.channels],
      writeHz: preview.writeHz,
      maxDurationMs: preview.maxDurationMs,
      expiresAt: new Date(preview.expiresAt).toISOString(),
    };
  }

  pruneYcyAudioPreviews() {
    const now = this.now();
    for (const [previewId, preview] of this.ycyAudioPreviews) {
      if (preview.expiresAt <= now) this.ycyAudioPreviews.delete(previewId);
    }
  }

  invalidateYcyAudioPreviews(reason = 'invalidated', deviceId = '') {
    const targetId = String(deviceId || '').trim();
    let count = 0;
    for (const [previewId, preview] of this.ycyAudioPreviews) {
      if (targetId && preview.deviceId !== targetId) continue;
      this.ycyAudioPreviews.delete(previewId);
      count += 1;
    }
    if (count) this.audit.record({ kind: 'ycy-audio-preview-invalidate', ok: true, reason, deviceId: targetId, count });
    return count;
  }

  cancelYcyAudioPreview({ previewId = '', source = 'manual-audio-follow', reason = 'preview-cancelled' } = {}) {
    const normalizedPreviewId = String(previewId || '').trim();
    if (!normalizedPreviewId) throw new XiaoNianError('YCY_AUDIO_PREVIEW_REQUIRED', '需要麦克风预览凭据', 400);
    const normalizedSource = String(source || 'manual-audio-follow').slice(0, 40);
    const normalizedReason = String(reason || 'preview-cancelled').slice(0, 120);
    return this.serializeYcyAudioControl(async () => {
      this.pruneYcyAudioPreviews();
      const preview = this.ycyAudioPreviews.get(normalizedPreviewId);
      if (!preview || preview.source !== normalizedSource) {
        return { ok: true, stale: true, previewId: normalizedPreviewId, reason: normalizedReason };
      }
      this.ycyAudioPreviews.delete(normalizedPreviewId);
      this.audit.record({
        kind: 'ycy-audio-preview-cancel',
        ok: true,
        source: normalizedSource,
        reason: normalizedReason,
        deviceId: preview.deviceId,
        channels: preview.channels,
      });
      return { ok: true, cancelled: true, previewId: normalizedPreviewId, reason: normalizedReason };
    });
  }

  serializeYcyAudioControl(operation) {
    const run = this.ycyAudioControlTail.catch(() => {}).then(operation);
    this.ycyAudioControlTail = run.then(() => undefined, () => undefined);
    return run;
  }

  releaseYcyAudioSessionOwners(session) {
    for (const channel of session.channels) {
      const key = this.key(session.deviceId, 'ycy.speed', channel);
      if (this.ycyAudioChannelOwners.get(key) === session.sessionId) this.ycyAudioChannelOwners.delete(key);
    }
  }

  invalidateYcyAudioSessions(reason = 'invalidated', deviceId = '') {
    const targetId = String(deviceId || '').trim();
    const invalidated = [];
    for (const [sessionId, session] of this.ycyAudioSessions.entries()) {
      if (targetId && session.deviceId !== targetId) continue;
      if (session.maxTimer) this.clearTimeoutFn(session.maxTimer);
      if (session.updateTimer) this.clearTimeoutFn(session.updateTimer);
      this.ycyAudioSessions.delete(sessionId);
      if (session.updateInFlight && session.updatePromise) {
        void session.updatePromise.finally(() => this.releaseYcyAudioSessionOwners(session)).catch(() => {});
      } else this.releaseYcyAudioSessionOwners(session);
      invalidated.push(sessionId);
    }
    if (invalidated.length) {
      this.audit.record({ kind: 'ycy-audio-session-invalidate', ok: true, reason, deviceId: targetId, count: invalidated.length });
    }
    return invalidated;
  }

  async createYcyAudioPreview({
    deviceId = '',
    channels,
    writeHz = 10,
    maxDurationMs = 30_000,
    source = 'manual-audio-follow',
  } = {}) {
    const targetId = String(deviceId || '').trim();
    if (!targetId) throw new XiaoNianError('YCY_AUDIO_DEVICE_REQUIRED', '需要明确选择 YCY/Yokonex 设备', 400);
    const normalizedChannels = normalizeYcyChannelList(channels);
    if (!normalizedChannels?.length) throw new XiaoNianError('YCY_AUDIO_CHANNEL_REQUIRED', '至少选择一个 YCY/Yokonex 通道', 400);
    const normalizedWriteHz = Math.min(20, Math.max(1, Math.round(finiteOutput(writeHz, 'writeHz'))));
    const normalizedMaxDurationMs = Math.min(60_000, Math.max(1000, Math.round(finiteOutput(maxDurationMs, 'maxDurationMs'))));
    const normalizedSource = String(source || 'manual-audio-follow').slice(0, 40);
    const lifecycleGeneration = this.lifecycleGeneration;
    const config = this.settings.get();
    this.assertPermission(config, 'ycy.speed', normalizedSource);
    await this.resolveTarget({ deviceId: targetId, capability: 'ycy.speed' });

    return this.serializeYcyAudioControl(async () => {
      const currentConfig = this.settings.get();
      this.assertPermission(currentConfig, 'ycy.speed', normalizedSource);
      if (!this.acceptingOutput || lifecycleGeneration !== this.lifecycleGeneration) throw this.outputShutdownError();
      this.pruneYcyAudioPreviews();
      while (this.ycyAudioPreviews.size >= YCY_AUDIO_PREVIEW_LIMIT) {
        this.ycyAudioPreviews.delete(this.ycyAudioPreviews.keys().next().value);
      }
      const previewId = String(this.ycyAudioPreviewIdFactory() || '').trim();
      if (!previewId || this.ycyAudioPreviews.has(previewId) || this.ycyAudioSessions.has(previewId)) {
        throw new XiaoNianError('YCY_AUDIO_PREVIEW_ID_INVALID', '无法创建唯一的音频预览凭据', 500);
      }
      const preview = {
        previewId,
        deviceId: targetId,
        channels: normalizedChannels,
        writeHz: normalizedWriteHz,
        maxDurationMs: normalizedMaxDurationMs,
        source: normalizedSource,
        expiresAt: this.now() + YCY_AUDIO_PREVIEW_TTL_MS,
      };
      this.ycyAudioPreviews.set(previewId, preview);
      this.audit.record({ kind: 'ycy-audio-preview', ok: true, source: normalizedSource, deviceId: targetId, channels: normalizedChannels, writeHz: normalizedWriteHz });
      return { ok: true, preview: this.publicYcyAudioPreview(preview) };
    });
  }

  async openYcyAudioSession({ previewId = '', source = 'manual-audio-follow' } = {}) {
    const normalizedPreviewId = String(previewId || '').trim();
    if (!normalizedPreviewId) {
      throw new XiaoNianError('YCY_AUDIO_PREVIEW_REQUIRED', '请先预览麦克风电平，再确认设备跟随', 409);
    }
    const normalizedSource = String(source || 'manual-audio-follow').slice(0, 40);
    const lifecycleGeneration = this.lifecycleGeneration;

    return this.serializeYcyAudioControl(async () => {
      this.pruneYcyAudioPreviews();
      const preview = this.ycyAudioPreviews.get(normalizedPreviewId);
      if (!preview || preview.source !== normalizedSource) {
        throw new XiaoNianError('YCY_AUDIO_PREVIEW_INVALID', '麦克风预览凭据无效或已使用，请重新试听', 409);
      }
      this.ycyAudioPreviews.delete(normalizedPreviewId);
      const {
        deviceId: targetId,
        channels: normalizedChannels,
        writeHz: normalizedWriteHz,
        maxDurationMs: normalizedMaxDurationMs,
      } = preview;
      const updateTimeoutMs = Math.min(2000, Math.max(250, Math.ceil(3000 / normalizedWriteHz)));
      const currentConfig = this.settings.get();
      this.assertPermission(currentConfig, 'ycy.speed', normalizedSource);
      await this.resolveTarget({ deviceId: targetId, capability: 'ycy.speed' });
      if (!this.acceptingOutput || lifecycleGeneration !== this.lifecycleGeneration) throw this.outputShutdownError();
      for (const channel of normalizedChannels) {
        const key = this.key(targetId, 'ycy.speed', channel);
        if (this.ycyAudioChannelOwners.has(key)) {
          throw new XiaoNianError('YCY_AUDIO_CHANNEL_BUSY', '所选 YCY/Yokonex 通道正在被另一音频会话使用', 409, { channel });
        }
        if (this.outputs.get(key)?.active) {
          throw new XiaoNianError('YCY_AUDIO_CHANNEL_BUSY', '所选 YCY/Yokonex 通道已有输出任务', 409, { channel });
        }
        const cooldownUntil = this.cooldowns.get(key) || 0;
        if (cooldownUntil > this.now()) {
          throw new XiaoNianError('OUTPUT_COOLDOWN', '设备仍在冷却中', 429, { retryAfterMs: cooldownUntil - this.now(), channel });
        }
      }

      const sessionId = String(this.ycyAudioSessionIdFactory() || '').trim();
      if (!sessionId || this.ycyAudioSessions.has(sessionId)) {
        throw new XiaoNianError('YCY_AUDIO_SESSION_ID_INVALID', '无法创建唯一的音频跟随会话', 500);
      }
      const startedAt = this.now();
      const session = {
        sessionId,
        deviceId: targetId,
        channels: normalizedChannels,
        writeHz: normalizedWriteHz,
        maxDurationMs: normalizedMaxDurationMs,
        updateTimeoutMs,
        source: normalizedSource,
        lifecycleGeneration,
        startedAt,
        expiresAt: startedAt + normalizedMaxDurationMs,
        lastSequence: 0,
        lastAcceptedAt: null,
        updateInFlight: false,
        updatePromise: null,
        active: false,
        maxTimer: null,
        updateTimer: null,
      };
      for (const channel of normalizedChannels) {
        this.ycyAudioChannelOwners.set(this.key(targetId, 'ycy.speed', channel), sessionId);
      }
      session.maxTimer = this.setTimeoutFn(() => {
        void this.stopYcyAudioSession({ sessionId, reason: 'maximum-duration' })
          .catch((error) => this.audit.record({ kind: 'ycy-audio-session-stop', ok: false, reason: 'maximum-duration', code: error?.code, error: error?.message }));
      }, normalizedMaxDurationMs);
      session.maxTimer?.unref?.();
      this.ycyAudioSessions.set(sessionId, session);
      this.audit.record({ kind: 'ycy-audio-session-open', ok: true, source: normalizedSource, deviceId: targetId, channels: normalizedChannels, writeHz: normalizedWriteHz, maxDurationMs: normalizedMaxDurationMs });
      return { ok: true, session: this.publicYcyAudioSession(session) };
    });
  }

  async writeYcyAudioChannel(session, channel, speedRaw) {
    const key = this.key(session.deviceId, 'ycy.speed', channel);
    const lifecycleGeneration = session.lifecycleGeneration;
    return this.serializeChannel(key, async () => {
      if (this.ycyAudioChannelOwners.get(key) !== session.sessionId) {
        throw new XiaoNianError('YCY_AUDIO_SESSION_STALE', '音频跟随会话已停止', 409);
      }
      if (!this.acceptingOutput || lifecycleGeneration !== this.lifecycleGeneration) throw this.outputShutdownError();
      const current = this.outputs.get(key);
      if (current?.active && current.liveSessionId !== session.sessionId) {
        throw new XiaoNianError('YCY_AUDIO_CHANNEL_BUSY', '所选 YCY/Yokonex 通道已有输出任务', 409, { channel });
      }
      if (speedRaw <= 0 && !current?.active) return { ok: true, idle: true, channel, value: 0 };
      const action = speedRaw > 0 ? 'set' : 'stop';
      const actionInput = speedRaw > 0
        ? { channel, speedRaw, speedPercent: ycySpeedPercentFromRaw(speedRaw), durationMs: session.updateTimeoutMs }
        : { channel };
      const write = Promise.resolve().then(async () => {
        if (!this.acceptingOutput || lifecycleGeneration !== this.lifecycleGeneration) throw this.outputShutdownError();
        this.assertYcyPauseInactive();
        const upstream = await this.client.invokeCapability(session.deviceId, 'ycy.speed', action, actionInput);
        if (isExplicitFailure(upstream) || (action === 'stop' && !isConfirmedStop(upstream))) {
          throw new XiaoNianError('DEVICE_OUTPUT_UNCONFIRMED', '主客户端未确认 YCY/Yokonex 音频跟随输出', 503, { channel });
        }
        const stillCurrent = this.ycyAudioSessions.get(session.sessionId) === session
          && this.ycyAudioChannelOwners.get(key) === session.sessionId;
        if (!this.acceptingOutput || lifecycleGeneration !== this.lifecycleGeneration || !stillCurrent) {
          await this.compensateFencedWrite(session.deviceId, 'ycy.speed', { channel });
        }
        const generation = (current?.generation || 0) + 1;
        this.clearTimer(key);
        this.outputs.set(key, {
          generation,
          timer: null,
          active: speedRaw > 0,
          deviceId: session.deviceId,
          capability: 'ycy.speed',
          channel,
          stopInput: { channel },
          liveSessionId: session.sessionId,
        });
        return { ok: true, deviceId: session.deviceId, capability: 'ycy.speed', channel, action, value: speedRaw, upstream };
      });
      return this.trackPendingWrite(write);
    });
  }

  async stopYcyAudioChannelsNow(session, reason, lifecycleGeneration = this.lifecycleGeneration) {
    const results = await Promise.allSettled(session.channels.map(async (channel) => {
      const upstream = await this.client.invokeCapability(session.deviceId, 'ycy.speed', 'stop', { channel });
      if (!isConfirmedStop(upstream)) {
        throw new XiaoNianError('DEVICE_STOP_UNCONFIRMED', '主客户端未确认 YCY/Yokonex 音频通道停止', 503, { channel });
      }
      return { ok: true, channel, upstream };
    }));
    const failures = results.filter((entry) => entry.status === 'rejected');
    if (this.lifecycleGeneration !== lifecycleGeneration) {
      return { ok: false, incomplete: true, superseded: true, stopAllConfirmed: false, results };
    }
    if (!failures.length) return { ok: true, results };

    const stopAll = await this.emergencyStop(`${reason}-preliminary-stop-failed`);
    const superseded = stopAll?.superseded === true || this.lifecycleGeneration !== lifecycleGeneration + 1;
    return {
      ok: false,
      escalated: true,
      incomplete: stopAll?.ok !== true || superseded,
      superseded,
      stopAllConfirmed: true,
      results,
      stopAll,
    };
  }

  async closeYcyAudioSession(session, reason = 'manual-audio-follow-stop') {
    if (!session || this.ycyAudioSessions.get(session.sessionId) !== session) {
      return { ok: true, stale: true, reason };
    }
    const closeGeneration = this.lifecycleGeneration;
    this.ycyAudioSessions.delete(session.sessionId);
    session.active = false;
    if (session.maxTimer) this.clearTimeoutFn(session.maxTimer);
    if (session.updateTimer) this.clearTimeoutFn(session.updateTimer);

    let preliminaryStop;
    let preliminaryError = null;
    try {
      preliminaryStop = await this.stopYcyAudioChannelsNow(session, reason, closeGeneration);
    } catch (error) {
      preliminaryError = error;
    }
    const stopped = [];
    let fallbackStop = null;
    let globalFallbackConfirmed = preliminaryStop?.stopAllConfirmed === true;
    let expectedCloseGeneration = closeGeneration
      + ((preliminaryStop?.escalated === true || preliminaryError) ? 1 : 0);
    let superseded = preliminaryStop?.superseded === true
      || this.lifecycleGeneration !== expectedCloseGeneration;
    try {
      if (!globalFallbackConfirmed && !superseded) {
        for (const channel of session.channels) {
          if (this.lifecycleGeneration !== expectedCloseGeneration) {
            superseded = true;
            break;
          }
          const key = this.key(session.deviceId, 'ycy.speed', channel);
          const current = this.outputs.get(key);
          if ((current?.active && current.liveSessionId === session.sessionId) || session.updateInFlight) {
            try {
              stopped.push(await this.stop({
                deviceId: session.deviceId,
                capability: 'ycy.speed',
                channel,
                source: reason,
                expectedGeneration: current?.generation,
              }));
            } catch (error) {
              const stopAll = error?.stopAllOutcome;
              if (stopAll?.stopAllConfirmed !== true) throw error;
              fallbackStop = {
                ok: stopAll.ok === true,
                escalated: true,
                incomplete: stopAll.ok !== true,
                stopAllConfirmed: true,
                error: { code: error?.code || 'DEVICE_STOP_FAILED' },
                stopAll,
              };
              globalFallbackConfirmed = true;
              expectedCloseGeneration += 1;
              superseded = stopAll.superseded === true
                || this.lifecycleGeneration !== expectedCloseGeneration;
              break;
            }
          }
        }
      }
    } finally {
      for (const channel of session.channels) {
        const key = this.key(session.deviceId, 'ycy.speed', channel);
        if (this.ycyAudioChannelOwners.get(key) === session.sessionId) this.ycyAudioChannelOwners.delete(key);
        if (!superseded) this.cooldowns.set(key, this.now() + this.settings.get().cooldownMs);
      }
    }
    superseded ||= this.lifecycleGeneration !== expectedCloseGeneration;
    const incomplete = preliminaryStop?.incomplete === true || fallbackStop?.incomplete === true || superseded;
    this.audit.record({
      kind: 'ycy-audio-session-stop',
      ok: !incomplete,
      reason,
      source: session.source,
      deviceId: session.deviceId,
      channels: session.channels,
      lastSequence: session.lastSequence,
      preliminaryStopOk: preliminaryError === null && preliminaryStop?.ok !== false,
      preliminaryStopEscalated: preliminaryStop?.escalated === true,
      preliminaryStopAllConfirmed: preliminaryStop?.stopAllConfirmed === true,
      fallbackStopEscalated: fallbackStop?.escalated === true,
      fallbackStopAllConfirmed: fallbackStop?.stopAllConfirmed === true,
      incomplete,
      superseded,
      preliminaryStopCode: preliminaryError?.code,
    });
    return {
      ok: !incomplete,
      incomplete,
      superseded,
      sessionId: session.sessionId,
      reason,
      channels: [...session.channels],
      preliminaryStop: preliminaryError
        ? { ok: false, error: { code: preliminaryError?.code || 'DEVICE_STOP_FAILED' } }
        : preliminaryStop,
      fallbackStop,
      stopped,
    };
  }

  admitYcyAudioSample({ sessionId = '', sequence } = {}) {
    const normalizedSessionId = String(sessionId || '').trim();
    if (!normalizedSessionId) throw new XiaoNianError('YCY_AUDIO_SESSION_REQUIRED', '需要音频跟随会话 ID', 400);
    if (typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence <= 0) {
      throw new XiaoNianError('YCY_AUDIO_SEQUENCE_INVALID', '音频采样序号必须是大于 0 的安全整数', 400);
    }
    const normalizedSequence = sequence;
    const session = this.ycyAudioSessions.get(normalizedSessionId);
    if (!session) throw new XiaoNianError('YCY_AUDIO_SESSION_STALE', '音频跟随会话已停止', 409);
    if (normalizedSequence <= session.lastSequence) {
      throw new XiaoNianError('YCY_AUDIO_SAMPLE_REPLAYED', '音频采样已过期或重复', 409, { lastSequence: session.lastSequence });
    }
    if (session.updateInFlight) {
      throw new XiaoNianError('YCY_AUDIO_SAMPLE_BUSY', '上一条音频采样仍在处理', 429);
    }
    const acceptedAt = this.now();
    const minimumIntervalMs = Math.ceil(1000 / session.writeHz);
    if (session.lastAcceptedAt !== null && acceptedAt - session.lastAcceptedAt < minimumIntervalMs) {
      throw new XiaoNianError('YCY_AUDIO_RATE_LIMITED', '音频采样超过会话更新频率', 429, {
        retryAfterMs: minimumIntervalMs - (acceptedAt - session.lastAcceptedAt),
      });
    }
    session.updateInFlight = true;

    const admission = { session, sessionId: normalizedSessionId, sequence: normalizedSequence, acceptedAt, released: false };
    session.sampleAdmission = admission;
    return admission;
  }

  releaseYcyAudioSampleAdmission(admission) {
    if (!admission || admission.released) return;
    admission.released = true;
    const session = admission.session;
    if (session?.sampleAdmission === admission) session.sampleAdmission = null;
    if (session) {
      session.updateInFlight = false;
      session.updatePromise = null;
    }
  }

  async completeYcyAudioSample(admission, { speedRaw } = {}) {
    const session = admission?.session;
    if (!session || admission.released || session.sampleAdmission !== admission) {
      throw new XiaoNianError('YCY_AUDIO_SAMPLE_ADMISSION_INVALID', '音频采样门禁已失效', 409);
    }
    let requestedSpeedRaw;
    try {
      requestedSpeedRaw = Math.round(finiteOutput(speedRaw, 'speedRaw'));
      if (requestedSpeedRaw < 0 || requestedSpeedRaw > 40) {
        throw new XiaoNianError('INVALID_YCY_SPEED', 'YCY/Yokonex 速度必须在 0 到 40 之间', 400);
      }
    } catch (error) {
      this.releaseYcyAudioSampleAdmission(admission);
      throw error;
    }
    const normalizedSequence = admission.sequence;
    session.lastSequence = normalizedSequence;
    session.lastAcceptedAt = admission.acceptedAt;

    const operation = (async () => {
      if (this.ycyAudioSessions.get(session.sessionId) !== session) {
        throw new XiaoNianError('YCY_AUDIO_SESSION_STALE', '音频跟随会话已停止', 409);
      }
      if (this.now() >= session.expiresAt) {
        await this.closeYcyAudioSession(session, 'maximum-duration');
        throw new XiaoNianError('YCY_AUDIO_SESSION_EXPIRED', '音频跟随会话已到达最长时限', 409);
      }
      const config = this.settings.get();
      this.assertPermission(config, 'ycy.speed', session.source);
      if (!this.acceptingOutput || session.lifecycleGeneration !== this.lifecycleGeneration) throw this.outputShutdownError();
      const boundedSpeedRaw = Math.min(Math.max(0, Number(config.ycySpeedRawMax) || 0), requestedSpeedRaw);
      if (boundedSpeedRaw > 0) {
        await this.resolveTarget({ deviceId: session.deviceId, capability: 'ycy.speed' });
        if (!this.acceptingOutput || session.lifecycleGeneration !== this.lifecycleGeneration) throw this.outputShutdownError();
        await this.watchdog.ensureLease();
        if (!this.acceptingOutput || session.lifecycleGeneration !== this.lifecycleGeneration) throw this.outputShutdownError();
      }

      const outputs = [];
      try {
        for (const channel of session.channels) outputs.push(await this.writeYcyAudioChannel(session, channel, boundedSpeedRaw));
      } catch (error) {
        let recoveryError = null;
        try { await this.closeYcyAudioSession(session, 'audio-update-failed'); } catch (stopError) { recoveryError = stopError; }
        if (recoveryError) {
          const combined = new XiaoNianError('YCY_AUDIO_UPDATE_RECOVERY_FAILED', '音频跟随更新失败，安全停止也未确认', 503, { updateCode: error?.code, stopCode: recoveryError?.code });
          combined.cause = new AggregateError([error, recoveryError], combined.message);
          throw combined;
        }
        throw error;
      }

      session.active = boundedSpeedRaw > 0;
      if (session.updateTimer) this.clearTimeoutFn(session.updateTimer);
      session.updateTimer = null;
      if (session.active) {
        session.updateTimer = this.setTimeoutFn(() => {
          void this.stopYcyAudioSession({ sessionId: session.sessionId, reason: 'stream-timeout' })
            .catch((error) => this.audit.record({ kind: 'ycy-audio-session-stop', ok: false, reason: 'stream-timeout', code: error?.code, error: error?.message }));
        }, session.updateTimeoutMs);
        session.updateTimer?.unref?.();
      }
      return {
        ok: true,
        sessionId: session.sessionId,
        sequence: normalizedSequence,
        speedRaw: boundedSpeedRaw,
        speedPercent: ycySpeedPercentFromRaw(boundedSpeedRaw),
        requestedSpeedRaw,
        wasClamped: boundedSpeedRaw !== requestedSpeedRaw,
        outputs,
      };
    })();
    const completed = operation.finally(() => this.releaseYcyAudioSampleAdmission(admission));
    session.updatePromise = completed;
    return completed;
  }

  async updateYcyAudioSession({ sessionId = '', sequence, speedRaw } = {}) {
    const admission = this.admitYcyAudioSample({ sessionId, sequence });
    return this.completeYcyAudioSample(admission, { speedRaw });
  }

  stopYcyAudioSession({ sessionId = '', reason = 'manual-audio-follow-stop' } = {}) {
    const normalizedSessionId = String(sessionId || '').trim();
    if (!normalizedSessionId) throw new XiaoNianError('YCY_AUDIO_SESSION_REQUIRED', '需要音频跟随会话 ID', 400);
    const normalizedReason = String(reason || 'manual-audio-follow-stop').slice(0, 120);
    const session = this.ycyAudioSessions.get(normalizedSessionId);
    if (!session) return Promise.resolve({ ok: true, stale: true, sessionId: normalizedSessionId, reason: normalizedReason });
    return this.closeYcyAudioSession(session, normalizedReason);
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

  async invokeYcyStopTargets(targets, { reason, durationMs }) {
    const stopped = [];
    for (const target of targets) {
      const id = deviceIdOf(target);
      const upstream = await this.client.invokeCapability(id, 'ycy.stopAll', 'stop', { reason, durationMs });
      if (!isConfirmedStop(upstream)) {
        throw new XiaoNianError('DEVICE_STOP_UNCONFIRMED', '主客户端未确认 YCY/Yokonex 暂停停止', 503, { deviceId: id });
      }
      stopped.push({ deviceId: id, capability: 'ycy.stopAll', action: 'stop', upstream });
    }
    return stopped;
  }

  async pauseYcy({ durationMs, deviceId = '', reason = 'ycy-timed-pause', source = 'manual-ycy-pause' } = {}) {
    const requestedDurationMs = finiteOutput(durationMs, 'durationMs');
    if (requestedDurationMs <= 0) throw new XiaoNianError('YCY_PAUSE_DURATION_INVALID', 'YCY 暂停时长必须大于 0', 400);
    const boundedDurationMs = Math.min(60_000, Math.max(1, Math.round(requestedDurationMs)));
    const targetId = String(deviceId || '').trim();
    this.ycyPausePending += 1;
    try {
      return await this.serializeYcyAudioControl(async () => {
      const targets = await this.ycyStopTargets(targetId);
      this.ycyPauseUntil = Math.max(this.ycyPauseUntil, this.now() + boundedDurationMs);
      this.ycyPauseReason = String(reason || 'ycy-timed-pause').slice(0, 120);
      const inFlightAudio = [...this.ycyAudioSessions.values()]
        .filter((session) => (!targetId || session.deviceId === targetId) && session.updatePromise)
        .map((session) => session.updatePromise);
      this.invalidateYcyAudioPreviews('ycy-timed-pause', targetId);
      this.invalidateYcyAudioSessions('ycy-timed-pause', targetId);
      let preliminaryStopped = [];
      let trackedOutputs = [];
      try {
        preliminaryStopped = await this.invokeYcyStopTargets(targets, {
          reason: `${this.ycyPauseReason}-preliminary`,
          durationMs: boundedDurationMs,
        });
        await Promise.allSettled(inFlightAudio);
        trackedOutputs = this.clearTrackedYcyOutputs(targetId);
        const stopped = await this.invokeYcyStopTargets(targets, {
          reason: this.ycyPauseReason,
          durationMs: boundedDurationMs,
        });
        const pause = this.ycyPauseStatus();
        this.audit.record({ kind: 'ycy-timed-pause', ok: true, source, reason: this.ycyPauseReason, deviceId: targetId, durationMs: boundedDurationMs, preliminaryStopped: preliminaryStopped.map((item) => item.deviceId), stopped: stopped.map((item) => item.deviceId), trackedOutputs });
        return { ok: true, pause, durationMs: boundedDurationMs, preliminaryStopped, stopped, trackedOutputs };
      } catch (error) {
        let escalationError = null;
        try {
          const escalation = await this.emergencyStop('ycy-timed-pause-stop-failed');
          if (escalation?.ok === false) {
            escalationError = new XiaoNianError(
              'DEVICE_STOP_ALL_INCOMPLETE',
              '全设备停止已发送，但仍有未完成的设备写入',
              503,
              { pendingWritesTimedOut: escalation.pendingWritesTimedOut === true },
            );
          }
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
          preliminaryStopped: preliminaryStopped.map((item) => item.deviceId),
          trackedOutputs,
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
      });
    } finally {
      this.ycyPausePending = Math.max(0, this.ycyPausePending - 1);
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

  async settleSafetyOperation(operation, {
    stage,
    expectedLifecycleGeneration = this.lifecycleGeneration,
    fenceOnTimeout = false,
    timeoutCode = 'OUTPUT_STOP_TIMEOUT',
    timeoutMessage = '设备停止操作超时，输出保持锁定',
  } = {}) {
    const settled = await settleWithin([Promise.resolve().then(operation)], this.shutdownFlushMs);
    if (settled.timedOut) {
      const timeoutOwned = !this.shuttingDown && this.lifecycleGeneration === expectedLifecycleGeneration;
      if (timeoutOwned) {
        if (fenceOnTimeout) this.fenceOutput();
        else this.acceptingOutput = false;
        this.safetyStopRequired = true;
        this.watchdog.block();
      }
      throw new XiaoNianError(
        timeoutCode,
        timeoutMessage,
        503,
        { stage, timeoutOwned, timeoutFenced: timeoutOwned && fenceOnTimeout },
      );
    }
    const [result] = settled.results;
    if (result.status === 'rejected') throw result.reason;
    return result.value;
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
    this.invalidateYcyAudioPreviews('output-fenced');
    this.invalidateYcyAudioSessions('output-fenced');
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

  async compensateFencedWrite(deviceId, capability, stopInput = {}) {
    try {
      const result = await this.client.invokeCapability(deviceId, capability, 'stop', stopInput);
      if (!isConfirmedStop(result)) {
        throw new XiaoNianError('DEVICE_STOP_UNCONFIRMED', '主客户端未确认通道停止', 503, { deviceId, capability });
      }
    } catch (error) {
      this.fenceOutput();
      this.safetyStopRequired = true;
      let escalationError = null;
      try {
        const stopped = await this.client.stopAll({
          clientId: 'xiaonian-client',
          reason: 'compensating-stop-failed',
        });
        if (!isConfirmedStopAll(stopped)) {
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
      const runChannelOperation = () => this.serializeChannel(key, async () => {
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
        if (this.ycyAudioChannelOwners.has(key)) {
          throw new XiaoNianError('YCY_AUDIO_CHANNEL_RESERVED', 'YCY/Yokonex 通道正在由实时音频会话使用', 409, { channel: normalized.channel });
        }
        const cooldownUntil = this.cooldowns.get(key) || 0;
        if (cooldownUntil > this.now()) {
          throw new XiaoNianError('OUTPUT_COOLDOWN', '设备仍在冷却中', 429, { retryAfterMs: cooldownUntil - this.now() });
        }
        await this.resolveTarget({ deviceId, capability: normalized.capability });
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
        await this.watchdog.ensureLease();
        if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
        if (this.isYcyOutput(normalized.capability)) this.assertYcyPauseInactive();
        if (this.ycyAudioChannelOwners.has(key)) {
          throw new XiaoNianError('YCY_AUDIO_CHANNEL_RESERVED', 'YCY/Yokonex 通道正在由实时音频会话使用', 409, { channel: normalized.channel });
        }
        const write = Promise.resolve().then(async () => {
          if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
          if (this.isYcyOutput(normalized.capability)) this.assertYcyPauseInactive();
          const upstream = await this.client.invokeCapability(deviceId, normalized.capability, action, actionInput);
          if (!this.acceptingOutput || this.lifecycleGeneration !== lifecycleGeneration) {
            await this.compensateFencedWrite(deviceId, normalized.capability, normalized.stopInput || {});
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
      const operation = normalized.capability === 'ycy.speed'
        ? this.serializeYcyAudioControl(runChannelOperation)
        : runChannelOperation();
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
          if (!isConfirmedStop(upstream)) {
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
        const stopAllOutcome = await escalationPromise;
        error.stopAllOutcome = stopAllOutcome;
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
        const result = await this.settleSafetyOperation(
          () => this.watchdog.stopAll(reason),
          { stage: 'emergency-stop-all', expectedLifecycleGeneration: stopGeneration },
        );
        if (!isConfirmedStopAll(result)) {
          throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端未确认全设备停止', 503);
        }
        const stopIncomplete = pendingWrites.timedOut || pendingWriteFailures.length > 0;
        const superseded = this.lifecycleGeneration !== stopGeneration;
        if (!superseded) this.safetyStopRequired = stopIncomplete;
        safeToResume = !superseded && !stopIncomplete;
        const outcome = {
          ...result,
          ok: !stopIncomplete,
          stopAllConfirmed: true,
          safeToResume,
          superseded,
          pendingWritesTimedOut: pendingWrites.timedOut,
          pendingWriteFailures,
        };
        this.audit.record({ kind: 'stop-all', ok: !stopIncomplete, reason, superseded, stopped: result?.stopped || [], pendingWritesTimedOut: pendingWrites.timedOut, pendingWriteFailures });
        return outcome;
      } catch (error) {
        const superseded = this.lifecycleGeneration !== stopGeneration;
        if (!superseded) this.safetyStopRequired = true;
        this.audit.record({ kind: 'stop-all', ok: false, reason, superseded, code: error?.code, error: error?.message });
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
    const stopGeneration = this.fenceOutput();
    this.audit.record({ kind: 'watchdog-blocked', ok: false, code: error?.code, error: error?.message });
    return this.serializeSafetyTransition(async () => {
      const pendingWrites = await this.settlePendingWrites();
      const pendingWriteFailures = this.pendingWriteFailures(pendingWrites);
      try {
        const result = await this.settleSafetyOperation(
          () => this.client.stopAll({ clientId: 'xiaonian-client', reason: 'watchdog-heartbeat-failed' }),
          { stage: 'watchdog-stop-all', expectedLifecycleGeneration: stopGeneration },
        );
        if (!isConfirmedStopAll(result)) {
          throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端未确认全设备停止', 503);
        }
        const incomplete = pendingWrites.timedOut || pendingWriteFailures.length > 0;
        const superseded = this.lifecycleGeneration !== stopGeneration;
        if (!superseded) this.safetyStopRequired = incomplete;
        const safeStop = !superseded && !incomplete;
        this.audit.record({
          kind: 'watchdog-stop-all',
          ok: safeStop,
          reason: 'watchdog-heartbeat-failed',
          superseded,
          stopped: result?.stopped || [],
          pendingWritesTimedOut: pendingWrites.timedOut,
          pendingWriteFailures,
        });
        return {
          ...result,
          ok: safeStop,
          superseded,
          pendingWritesTimedOut: pendingWrites.timedOut,
          pendingWriteFailures,
        };
      } catch (stopError) {
        const superseded = this.lifecycleGeneration !== stopGeneration;
        if (!superseded) this.safetyStopRequired = true;
        this.audit.record({
          kind: 'watchdog-stop-all',
          ok: false,
          reason: 'watchdog-heartbeat-failed',
          superseded,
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
      const pendingWrites = await this.settlePendingWrites();
      if (this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      if (pendingWrites.timedOut) {
        this.fenceOutput();
        this.safetyStopRequired = true;
        this.audit.record({
          kind: 'watchdog-recovery-blocked',
          ok: false,
          code: 'OUTPUT_RECOVERY_PENDING',
          pendingWritesTimedOut: true,
        });
        throw new XiaoNianError(
          'OUTPUT_RECOVERY_PENDING',
          '仍有设备输出请求未完成，暂时不能恢复控制',
          503,
          { pendingWritesTimedOut: true },
        );
      }
      if (this.safetyStopRequired) {
        try {
          const stopped = await this.settleSafetyOperation(
            () => this.watchdog.stopAll('watchdog-recovery-safety-stop'),
            {
              stage: 'stop-all',
              expectedLifecycleGeneration: lifecycleGeneration,
              fenceOnTimeout: true,
              timeoutCode: 'OUTPUT_RECOVERY_TIMEOUT',
              timeoutMessage: '设备保护恢复超时，输出保持锁定',
            },
          );
          if (!isConfirmedStopAll(stopped)) {
            throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端未确认全设备停止', 503);
          }
          const superseded = this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration;
          if (superseded) {
            this.audit.record({ kind: 'watchdog-recovery-stop-all', ok: false, superseded: true, stopped: stopped?.stopped || [] });
            throw this.outputShutdownError();
          }
          this.safetyStopRequired = false;
          this.audit.record({ kind: 'watchdog-recovery-stop-all', ok: true, superseded: false, stopped: stopped?.stopped || [] });
        } catch (error) {
          const superseded = error?.details?.timeoutOwned === true
            ? false
            : this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration;
          if (!superseded) this.safetyStopRequired = true;
          if (error?.code !== 'OUTPUT_SHUTTING_DOWN' || !superseded) {
            this.audit.record({ kind: 'watchdog-recovery-stop-all', ok: false, superseded, code: error?.code, error: error?.message });
          }
          throw error;
        }
      }
      if (this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
      try {
        const result = await this.settleSafetyOperation(
          () => this.watchdog.recover(),
          {
            stage: 'watchdog',
            expectedLifecycleGeneration: lifecycleGeneration,
            fenceOnTimeout: true,
            timeoutCode: 'OUTPUT_RECOVERY_TIMEOUT',
            timeoutMessage: '设备保护恢复超时，输出保持锁定',
          },
        );
        if (this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration) throw this.outputShutdownError();
        this.acceptingOutput = true;
        return result;
      } catch (error) {
        const superseded = error?.details?.timeoutOwned === true
          ? false
          : this.shuttingDown || this.lifecycleGeneration !== lifecycleGeneration;
        if (!superseded) {
          this.acceptingOutput = false;
          this.safetyStopRequired = true;
        }
        this.audit.record({
          kind: 'watchdog-recovery-blocked',
          ok: false,
          superseded,
          code: error?.code,
          error: error?.message,
          stage: error?.details?.stage || 'watchdog',
        });
        throw error;
      }
    });
  }

  async shutdown(reason = 'backend-shutdown', { retry = false } = {}) {
    if (!this.shutdownPromise || retry) {
      const attempt = ++this.shutdownAttempts;
      this.shuttingDown = true;
      this.acceptingOutput = false;
      this.lifecycleGeneration += 1;
      this.invalidateYcyAudioPreviews(reason);
      this.invalidateYcyAudioSessions(reason);
      const operation = (async () => {
        const initialPendingWrites = await settleWithin(this.pendingWrites, this.shutdownFlushMs);
        let pendingWrites = initialPendingWrites;
        let preliminaryStopAll = null;
        if (initialPendingWrites.timedOut) {
          try {
            preliminaryStopAll = await this.watchdog.stopAll(`${reason}-pending-write-timeout`);
          } catch (error) {
            preliminaryStopAll = { ok: false, error: { code: error?.code || 'DEVICE_STOP_ALL_FAILED', message: error?.message || String(error) } };
          }
          pendingWrites = await settleWithin(this.pendingWrites, this.shutdownFlushMs);
        }
        const active = [...this.outputs.values()].filter((item) => item.active);
        for (const key of this.outputs.keys()) this.clearTimer(key);
        this.outputs.clear();
        const channelStops = await settleWithin(
          active.map((item) => Promise.resolve().then(() => this.client.invokeCapability(item.deviceId, item.capability, 'stop', item.stopInput || {}))),
          this.shutdownFlushMs,
        );
        try {
          const stopAll = await this.watchdog.shutdown(reason, { retry });
          if (!isConfirmedStopAll(stopAll)) {
            throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端未确认全设备停止', 503);
          }
          const ok = !pendingWrites.timedOut && !channelStops.timedOut;
          const superseded = attempt !== this.shutdownAttempts;
          if (!superseded) this.safetyStopRequired = !ok;
          this.audit.record({ kind: 'shutdown-stop-all', ok, reason, attempt, superseded, stopped: stopAll?.stopped || [], initialPendingWritesTimedOut: initialPendingWrites.timedOut, pendingWritesTimedOut: pendingWrites.timedOut, channelStopsTimedOut: channelStops.timedOut, preliminaryStopAllOk: preliminaryStopAll?.ok });
          return { ok, reason, attempt, initialPendingWrites, pendingWrites, preliminaryStopAll, channelStops, stopAll, stopped: stopAll?.stopped || [] };
        } catch (error) {
          const superseded = attempt !== this.shutdownAttempts;
          if (!superseded) this.safetyStopRequired = true;
          this.audit.record({ kind: 'shutdown-stop-all', ok: false, reason, attempt, superseded, code: error?.code, error: error?.message, initialPendingWritesTimedOut: initialPendingWrites.timedOut, pendingWritesTimedOut: pendingWrites.timedOut, channelStopsTimedOut: channelStops.timedOut });
          throw error;
        }
      })();
      this.shutdownPromise = operation;
      void operation.then(
        (result) => {
          if (result?.ok === false && this.shutdownPromise === operation) this.shutdownPromise = null;
        },
        () => {
          if (this.shutdownPromise === operation) this.shutdownPromise = null;
        },
      );
    }
    return this.shutdownPromise;
  }
}

module.exports = { OutputScheduler, deviceIdOf, isOnline, settleWithin };
