'use strict';

const { EventEmitter } = require('events');
const { XiaoNianError } = require('../errors');
const {
  GDDZ_DGLAB_CAPABILITIES,
  GDDZ_YCY_CAPABILITIES,
  contractToDeviceTypeConfig,
  normalizeDglabAction,
  normalizeDglabChannel,
  normalizeDglabClientCount,
  normalizeDglabDurationMs,
  normalizeDglabIntensity,
  normalizeDglabIntensityDelta,
  normalizeDglabProtocol,
  normalizeDglabPulseFrames,
  normalizeDglabPulseVersion,
  normalizeYcyAction,
  normalizeYcyChannel,
  normalizeYcyChannelList,
  normalizeYcyMode,
  normalizeYcyPatternType,
  normalizeYcyScore,
  normalizeYcySpeedRaw,
  normalizeYcyVoiceDimensions,
  stopDglabChannelData,
  stopDglabData,
  stopYcyChannelData,
  stopYcyData,
  ycySpeedPercentFromRaw,
} = require('./deviceCapabilityContracts');
const { createStopAllConfirmation } = require('./stopAllContract');

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

class InMemoryControlPanelClient {
  constructor({ devices = [], now = () => Date.now() } = {}) {
    this.now = now;
    this.devices = new Map();
    this.commands = [];
    this.events = new EventEmitter();
    this.heartbeatFailuresRemaining = 0;
    this.monitorFailures = new Map();
    this.leases = new Map();
    for (const device of devices) this.addDevice(device);
  }

  addDevice(device) {
    const id = String(device.id || device.deviceId || '').trim();
    if (!id) throw new TypeError('device id is required');
    const capabilities = Array.isArray(device.capabilities) ? device.capabilities : [];
    this.devices.set(id, {
      connected: true,
      data: {},
      ...clone(device),
      id,
      capabilities,
      data: { ...(clone(device.data) || {}) },
    });
    return clone(this.devices.get(id));
  }

  async discover() {
    return {
      baseUrl: 'memory://control-panel',
      hello: { message: 'Hello from Express backend!' },
      devices: await this.listDevices(),
      discoveredAt: new Date(this.now()).toISOString(),
    };
  }

  async listDevices() { return clone([...this.devices.values()]); }

  async getDevice(deviceId) {
    const device = this.devices.get(String(deviceId));
    if (!device) throw new XiaoNianError('DEVICE_NOT_FOUND', '设备不存在', 404);
    return clone(device);
  }

  async getDeviceTypeConfig(type) {
    const device = [...this.devices.values()].find((row) => row.type === type);
    if (device?.capabilityContract) return contractToDeviceTypeConfig(device.capabilityContract);
    return { type, name: type, capabilities: clone(device?.capabilities || []), operations: [] };
  }

  async invokeCapability(deviceId, capability, action, input = {}) {
    const device = this.devices.get(String(deviceId));
    if (!device) throw new XiaoNianError('DEVICE_NOT_FOUND', '设备不存在', 404);
    if (!device.capabilities.includes(capability)) {
      throw new XiaoNianError('DEVICE_CAPABILITY_NOT_SUPPORTED', '设备不支持该能力', 400);
    }
    if (capability === 'strength') {
      device.data.power = action === 'stop' ? 0 : Number(input.value ?? input.strength ?? 0);
      device.data.strength = device.data.power;
    } else if (capability === 'shock') {
      const stopped = action === 'stop';
      device.data.shock = stopped ? 0 : 1;
      device.data.voltage = stopped ? 0 : Number(input.voltage ?? input.value ?? 0);
    } else if (capability === 'reporting' && action === 'setReportDelay') {
      device.data.report_delay_ms = Number(input.delayMs ?? input.reportDelayMs ?? input.value);
    } else if (GDDZ_YCY_CAPABILITIES.includes(capability)) {
      this.applyYcyCapability(device, capability, action, input);
    } else if (GDDZ_DGLAB_CAPABILITIES.includes(capability)) {
      this.applyDglabCapability(device, capability, action, input);
    }
    const command = { kind: 'capability', deviceId: device.id, capability, action, input: clone(input), at: this.now() };
    this.commands.push(command);
    this.events.emit(device.id, { deviceId: device.id, data: clone(device.data) });
    return { success: true, deviceId: device.id, capability, action, data: clone(device.data) };
  }

  async executeOperation(deviceId, operation, params = {}) {
    const device = this.devices.get(String(deviceId));
    if (!device) throw new XiaoNianError('DEVICE_NOT_FOUND', '设备不存在', 404);
    if (operation === 'stop') {
      if (device.capabilities.includes('strength')) await this.invokeCapability(deviceId, 'strength', 'stop', {});
      if (device.capabilities.includes('shock')) await this.invokeCapability(deviceId, 'shock', 'stop', {});
      if (device.capabilities.some((item) => GDDZ_YCY_CAPABILITIES.includes(item))) {
        await this.invokeCapability(deviceId, 'ycy.stopAll', 'stop', {});
      }
      if (device.capabilities.some((item) => GDDZ_DGLAB_CAPABILITIES.includes(item))) {
        await this.invokeCapability(deviceId, 'dglab.stopAll', 'stop', {});
      }
    }
    if (operation === 'unlock' && device.capabilities.includes('lock')) device.data.open = 1;
    if (operation === 'lock' && device.capabilities.includes('lock')) device.data.open = 0;
    this.commands.push({ kind: 'operation', deviceId, operation, params: clone(params), at: this.now() });
    this.events.emit(device.id, { deviceId: device.id, data: clone(device.data) });
    return { success: true, deviceId, operation, data: clone(device.data) };
  }

  applyYcyCapability(device, capability, action, input = {}) {
    const normalizedAction = normalizeYcyAction(capability, action);
    if (capability === 'ycy.stopAll') {
      device.data = stopYcyData(device.data);
      return;
    }
    if (normalizedAction === 'stop') {
      device.data = input.channel ? stopYcyChannelData(device.data, capability, input.channel) : stopYcyData(device.data);
      return;
    }
    if (capability === 'ycy.speed') {
      const channel = normalizeYcyChannel(input.channel);
      const speedRaw = normalizeYcySpeedRaw(input);
      device.data.speeds = { ...(device.data.speeds || {}) };
      device.data.speedPercents = { ...(device.data.speedPercents || {}) };
      device.data.speeds[channel] = speedRaw;
      device.data.speedPercents[channel] = ycySpeedPercentFromRaw(speedRaw);
      return;
    }
    if (capability === 'ycy.mode') {
      const channel = normalizeYcyChannel(input.channel);
      const mode = normalizeYcyMode(input.mode);
      device.data.modes = { ...(device.data.modes || {}) };
      device.data.modes[channel] = mode;
      return;
    }
    if (capability === 'ycy.pattern') {
      const pattern = normalizeYcyPatternType(input.pattern || input.type);
      device.data.pattern = {
        running: true,
        type: pattern,
        durationMs: Number(input.durationMs || 0) || null,
        interval: clone(input.interval),
      };
      return;
    }
    if (capability === 'ycy.voiceClimax') {
      device.data.voice = {
        ...(device.data.voice || {}),
        score: normalizeYcyScore(input.score),
        triggered: normalizedAction === 'trigger' || input.triggered === true,
        dimensions: { ...((device.data.voice || {}).dimensions || {}), ...normalizeYcyVoiceDimensions(input.dimensions || {}) },
      };
      if (device.data.voice.triggered) device.data = stopYcyData(device.data);
      return;
    }
    if (capability === 'ycy.audioReactive') {
      device.data.audioReactive = {
        active: true,
        intensity: normalizeYcyScore(input.intensity ?? input.value, 'intensity'),
        channels: normalizeYcyChannelList(input.channels),
      };
      return;
    }
    throw new XiaoNianError('DEVICE_CAPABILITY_NOT_SUPPORTED', '设备不支持该 YCY 能力', 400, { capability });
  }

  applyDglabCapability(device, capability, action, input = {}) {
    const normalizedAction = normalizeDglabAction(capability, action);
    if (capability === 'dglab.stopAll') {
      device.data = stopDglabData(device.data);
      return;
    }
    if (capability === 'dglab.clear' || normalizedAction === 'stop') {
      device.data = input.channel ? stopDglabChannelData(device.data, input.channel) : stopDglabData(device.data);
      return;
    }
    if (capability === 'dglab.intensity') {
      const channel = normalizeDglabChannel(input.channel);
      device.data.strengths = { ...(device.data.strengths || {}) };
      const current = Number(device.data.strengths[channel] || 0);
      if (normalizedAction === 'add') {
        device.data.strengths[channel] = Math.min(200, current + normalizeDglabIntensityDelta(input.value ?? input.delta, 'value'));
        return;
      }
      if (normalizedAction === 'reduce') {
        device.data.strengths[channel] = Math.max(0, current - normalizeDglabIntensityDelta(input.value ?? input.delta, 'value'));
        return;
      }
      const value = normalizeDglabIntensity(input.value ?? input.strength ?? input.intensity, 'value');
      const durationMs = normalizedAction === 'temp' ? normalizeDglabDurationMs(input.durationMs) : null;
      device.data.strengths[channel] = value;
      if (normalizedAction === 'temp') {
        device.data.tempStrengths = { ...(device.data.tempStrengths || {}) };
        device.data.tempStrengths[channel] = { value, durationMs };
      }
      return;
    }
    if (capability === 'dglab.pulse') {
      const channel = normalizeDglabChannel(input.channel);
      const frames = normalizeDglabPulseFrames(input.frames || input.waveform || input.data);
      device.data.pulses = { ...(device.data.pulses || {}) };
      device.data.pulses[channel] = {
        running: true,
        frames,
        version: normalizeDglabPulseVersion(input.version),
        durationMs: normalizeDglabDurationMs(input.durationMs, 'durationMs', Math.max(50, frames.length * 25)),
      };
      return;
    }
    if (capability === 'dglab.websocketPairing') {
      if (normalizedAction === 'clear') {
        device.data.websocket = { protocol: 'v4', paired: false, clientCount: 0, targetIdPresent: false };
        return;
      }
      device.data.websocket = {
        protocol: normalizeDglabProtocol(input.protocol || device.data.websocket?.protocol || 'v4'),
        paired: input.paired !== false,
        clientCount: normalizeDglabClientCount(input.clientCount),
        targetIdPresent: Boolean(input.targetId || input.targetIdPresent),
        clientIdPresent: Boolean(input.clientId || input.clientIdPresent),
      };
      return;
    }
    throw new XiaoNianError('DEVICE_CAPABILITY_NOT_SUPPORTED', '设备不支持该 DG-Lab 能力', 400, { capability });
  }

  setReportDelay(deviceId, ms) {
    return this.invokeCapability(deviceId, 'reporting', 'setReportDelay', { delayMs: ms });
  }

  failNextMonitorStream(deviceId, error = {}) {
    const id = String(deviceId || '*');
    const current = this.monitorFailures.get(id) || { remaining: 0, error: null };
    this.monitorFailures.set(id, {
      remaining: current.remaining + 1,
      error: {
        code: error.code || 'MONITOR_STREAM_FAILED',
        message: error.message || '模拟监控流失败',
        status: error.status || 503,
      },
    });
  }

  consumeMonitorFailure(deviceId) {
    const keys = [String(deviceId), '*'];
    for (const key of keys) {
      const current = this.monitorFailures.get(key);
      if (!current?.remaining) continue;
      current.remaining -= 1;
      if (current.remaining <= 0) this.monitorFailures.delete(key);
      return current.error;
    }
    return null;
  }

  openMonitorStream(deviceId, handlers = {}) {
    const id = String(deviceId);
    let closed = false;
    const emit = (event, data) => {
      if (closed) return;
      const payload = clone(data);
      handlers.onEvent?.({ event, data: payload });
      handlers.onData?.(payload, event);
    };
    const listener = (data) => emit('update', data);
    queueMicrotask(() => {
      if (closed) return;
      const failure = this.consumeMonitorFailure(id);
      if (failure) {
        closed = true;
        handlers.onError?.(new XiaoNianError(failure.code, failure.message, failure.status));
        return;
      }
      const device = this.devices.get(id);
      if (!device) {
        closed = true;
        handlers.onError?.(new XiaoNianError('DEVICE_NOT_FOUND', '设备不存在', 404));
        return;
      }
      handlers.onOpen?.();
      emit('history', { deviceId: id, data: clone(device.data), receivedAt: this.now() });
      if (!closed) this.events.on(id, listener);
    });
    return {
      close: () => {
        if (closed) return;
        closed = true;
        this.events.off(id, listener);
      },
    };
  }

  failNextHeartbeats(count = 1) {
    this.heartbeatFailuresRemaining = Math.max(0, Number(count) || 0);
  }

  async heartbeatWatchdog({ clientId = 'xiaonian-client', ttlSeconds = 30 } = {}) {
    if (this.heartbeatFailuresRemaining > 0) {
      this.heartbeatFailuresRemaining -= 1;
      throw new XiaoNianError('CONTROL_PANEL_UNREACHABLE', '模拟心跳失败', 503);
    }
    const expiresAtMs = this.now() + ttlSeconds * 1000;
    const previous = this.leases.get(clientId);
    if (previous?.timer) clearTimeout(previous.timer);
    const timer = setTimeout(() => { void this.stopAll({ clientId, reason: 'lease-expired', trigger: 'lease-expired' }); }, ttlSeconds * 1000);
    timer.unref?.();
    this.leases.set(clientId, { expiresAtMs, timer });
    this.commands.push({ kind: 'watchdog-heartbeat', clientId, ttlSeconds, at: this.now() });
    return { ok: true, clientId, ttlSeconds, expiresAt: new Date(expiresAtMs).toISOString() };
  }

  async stopAll({ clientId = 'xiaonian-client', reason = 'client-request', trigger = 'client-request' } = {}) {
    for (const lease of this.leases.values()) if (lease.timer) clearTimeout(lease.timer);
    this.leases.clear();
    const stopped = [];
    for (const device of this.devices.values()) {
      if (!device.capabilities.some((item) => item === 'strength' || item === 'shock' || item === 'lock' || GDDZ_YCY_CAPABILITIES.includes(item) || GDDZ_DGLAB_CAPABILITIES.includes(item))) continue;
      if (device.capabilities.includes('strength')) {
        device.data.power = 0;
        device.data.strength = 0;
      }
      if (device.capabilities.includes('shock')) {
        device.data.shock = 0;
        device.data.voltage = 0;
      }
      if (device.capabilities.includes('lock')) device.data.open = 1;
      if (device.capabilities.some((item) => GDDZ_YCY_CAPABILITIES.includes(item))) {
        device.data = stopYcyData(device.data);
      }
      if (device.capabilities.some((item) => GDDZ_DGLAB_CAPABILITIES.includes(item))) {
        device.data = stopDglabData(device.data);
      }
      stopped.push({ deviceId: device.id, eligible: true, commandSent: true, confirmed: true, attempts: 1 });
      this.events.emit(device.id, { deviceId: device.id, data: clone(device.data) });
    }
    const devices = stopped.map(({ deviceId }) => ({
      deviceId,
      safe: true,
      token: this.now(),
    }));
    const result = createStopAllConfirmation({
      mode: 'memory',
      trigger,
      clientId,
      reason,
      stopped,
      skipped: [],
      devices,
    });
    this.commands.push({ kind: 'stop-all', at: this.now(), ...clone(result) });
    return result;
  }
}

module.exports = { InMemoryControlPanelClient };
