'use strict';

const { EventEmitter } = require('events');

const SENSOR_POLL_MS = 1000;
const SENSOR_DEBOUNCE_MS = 1500;
const MIN_TURN_INTERVAL_MS = 6000;
const SENSOR_THRESHOLDS = Object.freeze({
  pressure: 0.5,
  tiptoePressure: 1,
  weight: 5,
  distance: 2,
});

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function compactContext(snapshot) {
  if (!snapshot) return null;
  return {
    available: snapshot.available === true,
    capturedAt: snapshot.capturedAt || null,
    requestedDeviceId: snapshot.requestedDeviceId || '',
    targetDeviceId: snapshot.targetDeviceId || '',
    requestedUnavailable: snapshot.requestedUnavailable === true,
    deviceCount: Number(snapshot.deviceCount) || 0,
    onlineCount: Number(snapshot.onlineCount) || 0,
    sensors: clone(snapshot.sensors || {}),
    ...(snapshot.error ? { error: clone(snapshot.error) } : {}),
  };
}

function meaningfulSensorChanges(previous = {}, next = {}) {
  const changes = [];
  for (const [key, threshold] of Object.entries(SENSOR_THRESHOLDS)) {
    const before = typeof previous[key] === 'number' && Number.isFinite(previous[key]) ? previous[key] : null;
    const after = typeof next[key] === 'number' && Number.isFinite(next[key]) ? next[key] : null;
    if (before === null || after === null) continue;
    if (Math.abs(after - before) >= threshold) changes.push({ key, before, after });
  }
  if (typeof previous.tiptoe === 'boolean' && typeof next.tiptoe === 'boolean' && previous.tiptoe !== next.tiptoe) {
    changes.push({ key: 'tiptoe', before: previous.tiptoe, after: next.tiptoe });
  }
  return changes;
}

class AutoPilotService {
  constructor({
    xiaonianService,
    settings,
    petPreferences,
    deviceContext,
    games,
    now = () => Date.now(),
    setIntervalFn = setInterval,
    clearIntervalFn = clearInterval,
    setTimeoutFn = setTimeout,
    clearTimeoutFn = clearTimeout,
    sensorPollMs = SENSOR_POLL_MS,
    sensorDebounceMs = SENSOR_DEBOUNCE_MS,
    minTurnIntervalMs = MIN_TURN_INTERVAL_MS,
  } = {}) {
    this.xiaonian = xiaonianService;
    this.settings = settings;
    this.petPreferences = petPreferences;
    this.deviceContext = deviceContext;
    this.games = games;
    this.now = now;
    this.setIntervalFn = setIntervalFn;
    this.clearIntervalFn = clearIntervalFn;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.sensorPollMs = Math.max(250, Number(sensorPollMs) || SENSOR_POLL_MS);
    this.sensorDebounceMs = Math.max(0, Number(sensorDebounceMs) || SENSOR_DEBOUNCE_MS);
    this.minTurnIntervalMs = Math.max(0, Number(minTurnIntervalMs) || MIN_TURN_INTERVAL_MS);
    this.events = new EventEmitter();
    this.timer = null;
    this.sensorTimer = null;
    this.sensorDebounceTimer = null;
    this.running = false;
    this.paused = false;
    this.pauseReason = '';
    this.shuttingDown = false;
    this.lastContext = null;
    this.lastSensorSnapshot = null;
    this.pendingSensorTurn = null;
    this.lastTurnAt = 0;
    this.generation = 0;
    this.sensorPollSequence = 0;
    this.applySettings();
  }

  status() {
    const config = this.settings.get();
    const preferences = this.petPreferences?.get?.() || { interactionIntervalSeconds: 120, behaviorMode: 'gentle' };
    return {
      ok: true,
      enabled: config.proactiveEnabled,
      intervalSeconds: preferences.interactionIntervalSeconds,
      behaviorMode: preferences.behaviorMode,
      sensorLoopEnabled: config.sensorLoopEnabled,
      running: this.running,
      paused: this.paused,
      pauseReason: this.pauseReason,
      lastContext: clone(this.lastContext),
    };
  }

  applySettings() {
    this.generation += 1;
    this.sensorPollSequence += 1;
    if (this.timer) this.clearIntervalFn(this.timer);
    if (this.sensorTimer) this.clearIntervalFn(this.sensorTimer);
    if (this.sensorDebounceTimer) this.clearTimeoutFn(this.sensorDebounceTimer);
    this.timer = null;
    this.sensorTimer = null;
    this.sensorDebounceTimer = null;
    this.pendingSensorTurn = null;
    const config = this.settings.get();
    if (this.shuttingDown) return this.status();
    this.paused = false;
    this.pauseReason = '';
    if (config.proactiveEnabled) {
      const intervalSeconds = this.petPreferences?.get?.().interactionIntervalSeconds || 120;
      this.timer = this.setIntervalFn(() => { void this.runTurn().catch(() => {}); }, intervalSeconds * 1000);
      this.timer?.unref?.();
    }
    if (config.sensorLoopEnabled) {
      this.lastSensorSnapshot = null;
      this.sensorTimer = this.setIntervalFn(() => { void this.pollSensors().catch(() => {}); }, this.sensorPollMs);
      this.sensorTimer?.unref?.();
    } else {
      this.lastSensorSnapshot = null;
    }
    return this.status();
  }

  applyPreferences() {
    this.generation += 1;
    if (this.timer) this.clearIntervalFn(this.timer);
    this.timer = null;
    const config = this.settings.get();
    if (!this.shuttingDown && !this.paused && config.proactiveEnabled) {
      const intervalSeconds = this.petPreferences?.get?.().interactionIntervalSeconds || 120;
      this.timer = this.setIntervalFn(() => { void this.runTurn().catch(() => {}); }, intervalSeconds * 1000);
      this.timer?.unref?.();
    }
    return this.status();
  }

  gameRunning() {
    return this.games?.getState?.().running === true;
  }

  turnActive(generation, trigger) {
    const config = this.settings.get();
    const enabled = trigger === 'sensor' ? config.sensorLoopEnabled : config.proactiveEnabled;
    return generation === this.generation
      && !this.shuttingDown
      && !this.paused
      && enabled === true
      && !this.gameRunning();
  }

  staleTurn(trigger, reason = 'stale-turn') {
    const skipped = { ok: false, skipped: true, reason };
    this.events.emit('event', { type: `${trigger}-skipped`, ...skipped, at: new Date(this.now()).toISOString() });
    return skipped;
  }

  async captureContext(config) {
    if (!this.deviceContext) return null;
    try {
      return await this.deviceContext.capture({ deviceId: config.defaultDeviceId });
    } catch (error) {
      return this.deviceContext.unavailable(error);
    }
  }

  async executeTurn({ trigger, snapshot, message }) {
    const config = this.settings.get();
    const enabled = trigger === 'sensor' ? config.sensorLoopEnabled : config.proactiveEnabled;
    if (this.running || this.shuttingDown || this.paused || !enabled) {
      const reason = this.shuttingDown ? 'shutting-down' : (this.paused ? 'paused' : (this.running ? 'turn-in-flight' : 'disabled'));
      return { ok: false, skipped: true, reason };
    }
    if (this.gameRunning()) return { ok: false, skipped: true, reason: 'game-running' };
    const generation = this.generation;
    this.running = true;
    this.events.emit('event', { type: `${trigger}-start`, at: new Date(this.now()).toISOString() });
    try {
      const currentSnapshot = snapshot || await this.captureContext(config);
      if (!this.turnActive(generation, trigger)) return this.staleTurn(trigger);
      this.lastContext = compactContext(currentSnapshot);
      if (this.gameRunning()) {
        const skipped = { ok: false, skipped: true, reason: 'game-running' };
        this.events.emit('event', { type: `${trigger}-skipped`, ...skipped, at: new Date(this.now()).toISOString() });
        return skipped;
      }
      const systemContext = currentSnapshot ? this.deviceContext.renderPrompt(currentSnapshot) : '';
      const trustedTarget = currentSnapshot?.available === true
        ? String(currentSnapshot.targetDeviceId || '').trim()
        : '';
      const result = await this.xiaonian.chat({
        sessionId: trigger === 'sensor' ? 'sensor-loop' : 'proactive',
        source: trigger,
        systemContext,
        message,
        toolPolicy: {
          targetDeviceId: trustedTarget,
          targetUnavailable: !trustedTarget,
          requireDeviceId: !trustedTarget,
          isActive: () => this.turnActive(generation, trigger),
        },
      });
      if (!this.turnActive(generation, trigger)) return this.staleTurn(trigger);
      this.lastTurnAt = this.now();
      this.events.emit('event', { type: `${trigger}-message`, ...result.message });
      return result;
    } catch (error) {
      if (!this.turnActive(generation, trigger)) return this.staleTurn(trigger);
      const event = { type: `${trigger}-error`, code: error?.code || 'AUTOPILOT_FAILED', message: error?.message || String(error) };
      this.events.emit('event', event);
      throw error;
    } finally {
      this.running = false;
    }
  }

  runTurn() {
    const guidance = this.petPreferences?.behaviorGuidance?.() || '保持自然、简短且不过度打扰。';
    return this.executeTurn({
      trigger: 'proactive',
      message: `发起一个自然、简短的主动回合。${guidance}结合本轮设备快照，但没有充分上下文或设备不可用时只聊天，不要调用设备工具。`,
    });
  }

  scheduleSensorTurn(snapshot, changes, generation = this.generation) {
    if (this.sensorDebounceTimer) this.clearTimeoutFn(this.sensorDebounceTimer);
    this.pendingSensorTurn = { snapshot, changes: clone(changes), generation };
    this.sensorDebounceTimer = this.setTimeoutFn(() => {
      this.sensorDebounceTimer = null;
      const pending = this.pendingSensorTurn;
      this.pendingSensorTurn = null;
      if (!pending || pending.generation !== this.generation || !this.turnActive(pending.generation, 'sensor')) return;
      if (this.now() - this.lastTurnAt < this.minTurnIntervalMs) return;
      const changed = pending.changes.map((item) => item.key).join('、');
      void this.executeTurn({
        trigger: 'sensor',
        snapshot: pending.snapshot,
        message: `可信传感器读数发生变化（${changed}）。请结合当前设备快照自然推进一轮；信息不足时只聊天，不要臆测。`,
      }).catch(() => {});
    }, this.sensorDebounceMs);
    this.sensorDebounceTimer?.unref?.();
  }

  async pollSensors() {
    const config = this.settings.get();
    if (this.shuttingDown || this.paused || !config.sensorLoopEnabled) {
      return { ok: false, skipped: true, reason: this.shuttingDown ? 'shutting-down' : (this.paused ? 'paused' : 'disabled') };
    }
    const generation = this.generation;
    const pollSequence = ++this.sensorPollSequence;
    const snapshot = await this.captureContext(config);
    if (!this.turnActive(generation, 'sensor') || pollSequence !== this.sensorPollSequence) {
      return { ok: false, skipped: true, reason: 'stale-sensor-poll' };
    }
    this.lastContext = compactContext(snapshot);
    if (!snapshot?.available || snapshot.requestedUnavailable) {
      this.lastSensorSnapshot = null;
      return { ok: false, skipped: true, reason: 'device-unavailable' };
    }
    const previous = this.lastSensorSnapshot;
    this.lastSensorSnapshot = clone(snapshot.sensors || {});
    if (!previous) return { ok: true, baseline: true };
    const changes = meaningfulSensorChanges(previous, snapshot.sensors || {});
    if (!changes.length) return { ok: true, changed: false };
    if (this.gameRunning()) return { ok: false, skipped: true, reason: 'game-running', changes };
    this.scheduleSensorTurn(snapshot, changes, generation);
    return { ok: true, changed: true, changes };
  }

  subscribe(listener) {
    this.events.on('event', listener);
    return () => this.events.off('event', listener);
  }

  pause(reason = 'emergency-stop') {
    this.generation += 1;
    this.sensorPollSequence += 1;
    if (this.timer) this.clearIntervalFn(this.timer);
    if (this.sensorTimer) this.clearIntervalFn(this.sensorTimer);
    if (this.sensorDebounceTimer) this.clearTimeoutFn(this.sensorDebounceTimer);
    this.timer = null;
    this.sensorTimer = null;
    this.sensorDebounceTimer = null;
    this.pendingSensorTurn = null;
    this.paused = true;
    this.pauseReason = String(reason || 'emergency-stop').slice(0, 120);
    return this.status();
  }

  shutdown() {
    this.shuttingDown = true;
    this.pause('shutdown');
  }
}

module.exports = { AutoPilotService, meaningfulSensorChanges };
