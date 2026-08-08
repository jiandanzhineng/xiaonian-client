'use strict';

const { XiaoNianError } = require('../errors');
const { DeviceContextService } = require('./deviceContextService');
const { GAME_TYPES, createGameFlow } = require('./gameFlows');

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function idleState() {
  return {
    running: false,
    stopping: false,
    type: '',
    phase: 'idle',
    config: {},
    deviceId: '',
    startedAt: null,
    lastTickAt: null,
    lastEvent: null,
    stats: {},
    lastResult: null,
    lastError: null,
  };
}

function errorSummary(error, fallback = 'GAME_OPERATION_FAILED') {
  return {
    code: String(error?.code || fallback),
    message: String(error?.message || error || '玩法操作失败').slice(0, 300),
  };
}

function supports(device = {}, capability) {
  const values = [device.capabilities, device.bridgeCapabilities, device.outputCapabilities]
    .flatMap((items) => (Array.isArray(items) ? items : []))
    .map((item) => String(item).toLowerCase());
  return values.includes(String(capability || '').toLowerCase());
}

class GameService {
  constructor({
    outputScheduler,
    controlPanelClient,
    deviceContext,
    audit,
    now = () => Date.now(),
    random = Math.random,
    tickIntervalMs = 1000,
    setIntervalFn = setInterval,
    clearIntervalFn = clearInterval,
  } = {}) {
    if (!outputScheduler || typeof outputScheduler.start !== 'function' || typeof outputScheduler.emergencyStop !== 'function') {
      throw new TypeError('GameService requires an output scheduler');
    }
    this.output = outputScheduler;
    this.deviceContext = deviceContext || new DeviceContextService({ controlPanelClient, now });
    this.client = controlPanelClient || this.deviceContext.client || null;
    this.audit = audit || null;
    this.now = now;
    this.random = random;
    this.tickIntervalMs = Math.max(100, Number(tickIntervalMs) || 1000);
    this.setIntervalFn = setIntervalFn;
    this.clearIntervalFn = clearIntervalFn;
    this.state = idleState();
    this.flow = null;
    this.timer = null;
    this.tickPromise = null;
    this.operationTail = Promise.resolve();
    this.stopAllPromise = null;
    this.generation = 0;
    this.shuttingDown = false;
    this.lastContext = null;
  }

  getState() { return clone(this.state); }

  clearLoop() {
    if (this.timer) this.clearIntervalFn(this.timer);
    this.timer = null;
  }

  serializeOperation(operation) {
    const run = this.operationTail.then(operation, operation);
    this.operationTail = run.then(() => undefined, () => undefined);
    return run;
  }

  start(type, config = {}, { deviceId = '', source = 'manual-game' } = {}) {
    if (this.shuttingDown) throw new XiaoNianError('GAME_SHUTTING_DOWN', '玩法服务正在关闭', 503);
    if (this.state.running || this.state.stopping || this.stopAllPromise) {
      throw new XiaoNianError('GAME_ALREADY_RUNNING', '已有玩法正在运行或停止中', 409);
    }
    if (this.output.assertControlPermission) this.output.assertControlPermission(source);
    else this.output.assertSourcePermission?.(source);
    if (this.output.isAutomatedSource?.(source) && !String(deviceId || '').trim()) {
      throw new XiaoNianError('GAME_DEVICE_REQUIRED', 'AI 启动玩法必须明确指定设备', 400);
    }
    const flow = createGameFlow(type, config, { now: this.now, random: this.random });
    const snapshot = flow.start();
    this.flow = flow;
    this.lastContext = null;
    this.generation += 1;
    const generation = this.generation;
    this.state = {
      ...idleState(),
      running: true,
      type: snapshot.type,
      phase: snapshot.phase,
      config: snapshot.config,
      deviceId: String(deviceId || '').trim().slice(0, 160),
      source: String(source || 'manual-game').trim().slice(0, 40),
      startedAt: snapshot.startedAt,
      lastEvent: snapshot.lastEvent,
      stats: snapshot.stats,
    };
    this.timer = this.setIntervalFn(() => {
      void this.tick({ generation }).catch((error) => this.recordError(error));
    }, this.tickIntervalMs);
    this.timer?.unref?.();
    return { ok: true, state: this.getState(), applied: clone(flow.applied), ignored: clone(flow.ignored) };
  }

  adjust(config = {}, source = this.state.source || 'manual-game') {
    if (!this.state.running || !this.flow) throw new XiaoNianError('GAME_NOT_RUNNING', '当前没有活动玩法', 409);
    if (this.output.assertControlPermission) this.output.assertControlPermission(source);
    else this.output.assertSourcePermission?.(source);
    const adjusted = this.flow.adjust(config);
    this.syncFlow();
    return {
      ok: true,
      state: this.getState(),
      applied: clone(adjusted.applied),
      ignored: clone(adjusted.ignored),
    };
  }

  syncFlow(result) {
    if (!this.flow) return;
    const snapshot = this.flow.snapshot();
    this.state = {
      ...this.state,
      type: snapshot.type,
      phase: snapshot.phase,
      config: snapshot.config,
      startedAt: snapshot.startedAt,
      lastEvent: snapshot.lastEvent,
      stats: snapshot.stats,
      lastTickAt: new Date(this.now()).toISOString(),
      ...(result === undefined ? {} : { lastResult: clone({ ...result, outputs: undefined }) }),
    };
  }

  recordError(error) {
    this.state.lastError = errorSummary(error);
    return this.state.lastError;
  }

  assertGameGeneration(generation) {
    if (generation !== this.generation) {
      throw new XiaoNianError('GAME_STALE_OPERATION', '玩法已停止或替换', 409);
    }
  }

  async captureContext(generation = this.generation) {
    try {
      const snapshot = await this.deviceContext.capture({ deviceId: this.state.deviceId });
      if (generation !== this.generation) return snapshot;
      this.lastContext = snapshot;
      this.state.lastError = snapshot.requestedUnavailable
        ? { code: 'DEVICE_NOT_AVAILABLE', message: `指定设备 ${snapshot.requestedDeviceId} 不可用` }
        : null;
      return snapshot;
    } catch (error) {
      const snapshot = this.deviceContext.unavailable(error);
      if (generation !== this.generation) return snapshot;
      this.lastContext = snapshot;
      this.recordError(error);
      return snapshot;
    }
  }

  async dispatch(outputs = [], source = this.state.source || 'manual-game', generation = this.generation) {
    const results = [];
    for (const intent of Array.isArray(outputs) ? outputs : []) {
      if (!this.state.running || generation !== this.generation) {
        results.push({ ok: false, skipped: true, reason: 'stale-game', intent: clone(intent) });
        break;
      }
      try {
        const result = await this.output.start({
          ...intent,
          ...(this.state.deviceId ? { deviceId: this.state.deviceId } : {}),
          source,
        });
        results.push({ ok: true, intent: clone(intent), result });
      } catch (error) {
        if (!this.state.running || generation !== this.generation) {
          results.push({ ok: false, skipped: true, reason: 'stale-game', intent: clone(intent) });
          break;
        }
        this.recordError(error);
        results.push({ ok: false, intent: clone(intent), error: errorSummary(error, 'GAME_OUTPUT_FAILED') });
      }
    }
    return results;
  }

  async dispatchOperations(result = {}, generation = this.generation) {
    if (result.unlock !== true) return [];
    if (!this.state.running || generation !== this.generation) return [{ ok: false, skipped: true, reason: 'stale-game', operation: 'unlock' }];
    const devices = Array.isArray(this.lastContext?.devices) ? this.lastContext.devices : [];
    const requested = this.state.deviceId ? devices.find((device) => device.id === this.state.deviceId) : null;
    const target = this.state.deviceId
      ? (requested?.online && supports(requested, 'lock') ? requested : null)
      : devices.find((device) => device.online && supports(device, 'lock'));
    if (!target) {
      const skipped = {
        ok: false,
        skipped: true,
        reason: this.state.deviceId ? 'requested-lock-device-unavailable' : 'lock-device-unavailable',
        operation: 'unlock',
        ...(this.state.deviceId ? { deviceId: this.state.deviceId } : {}),
      };
      this.audit?.record({ kind: 'game-release', source: this.state.source, ...skipped });
      return [skipped];
    }
    if (!this.client || typeof this.client.executeOperation !== 'function') {
      const skipped = { ok: false, skipped: true, reason: 'operation-client-unavailable', operation: 'unlock', deviceId: target.id };
      this.audit?.record({ kind: 'game-release', source: this.state.source, ...skipped });
      return [skipped];
    }
    // Unlock is a fail-safe release action, like stop, so it remains available without an output lease.
    try {
      const upstream = await this.client.executeOperation(target.id, 'unlock', {});
      if (!this.state.running || generation !== this.generation) {
        return [{ ok: false, skipped: true, reason: 'stale-game', operation: 'unlock', deviceId: target.id }];
      }
      const released = { ok: true, operation: 'unlock', deviceId: target.id, upstream };
      this.audit?.record({ kind: 'game-release', source: this.state.source, ok: true, operation: 'unlock', deviceId: target.id });
      return [released];
    } catch (error) {
      this.recordError(error);
      const failed = { ok: false, operation: 'unlock', deviceId: target.id, error: errorSummary(error, 'GAME_OPERATION_FAILED') };
      this.audit?.record({ kind: 'game-release', source: this.state.source, ok: false, operation: 'unlock', deviceId: target.id, code: failed.error.code, error: failed.error.message });
      return [failed];
    }
  }

  async finish(reason = 'game-complete') {
    this.clearLoop();
    this.generation += 1;
    this.state.running = false;
    this.state.stopping = true;
    let stopped;
    try {
      stopped = await this.stopAll(reason);
      return stopped;
    } catch (error) {
      this.recordError(error);
      throw error;
    } finally {
      this.state.stopping = false;
    }
  }

  async stopAll(reason) {
    if (!this.stopAllPromise) {
      const operation = Promise.resolve().then(() => this.output.emergencyStop(reason));
      const wrapped = operation.finally(() => {
        if (this.stopAllPromise === wrapped) this.stopAllPromise = null;
      });
      this.stopAllPromise = wrapped;
    }
    return this.stopAllPromise;
  }

  async runTick(generation) {
    if (!this.state.running || !this.flow || generation !== this.generation) {
      return { ok: false, skipped: true, reason: 'not-running', state: this.getState() };
    }
    const context = await this.captureContext(generation);
    if (!this.state.running || !this.flow || generation !== this.generation) {
      return { ok: false, skipped: true, reason: 'stale-game', state: this.getState() };
    }
    const result = this.flow.tick(context.sensors || {});
    this.syncFlow(result);
    const outputs = await this.dispatch(result.outputs, this.state.source, generation);
    if (!this.state.running || !this.flow || generation !== this.generation) {
      return { ok: false, skipped: true, reason: 'stale-game', state: this.getState(), outputs };
    }
    const operations = await this.dispatchOperations(result, generation);
    if (!this.state.running || !this.flow || generation !== this.generation) {
      return { ok: false, skipped: true, reason: 'stale-game', state: this.getState(), outputs, operations };
    }
    let stopped = null;
    if (result.stopRequested) {
      try { stopped = await this.stopAll('game-mercy'); } catch (error) { this.recordError(error); }
      if (!this.state.running || !this.flow || generation !== this.generation) {
        return { ok: false, skipped: true, reason: 'stale-game', state: this.getState(), outputs, operations, stopped };
      }
    }
    if (result.complete) {
      try { stopped = await this.finish('game-complete'); } catch (_) {}
    }
    return { ok: true, state: this.getState(), context: clone(context), result: clone({ ...result, outputs: undefined }), outputs, operations, stopped };
  }

  async tick({ generation = this.generation } = {}) {
    if (this.tickPromise) return { ok: false, skipped: true, reason: 'tick-in-flight', state: this.getState() };
    const operation = this.serializeOperation(() => this.runTick(generation));
    this.tickPromise = operation;
    try {
      return await operation;
    } finally {
      if (this.tickPromise === operation) this.tickPromise = null;
    }
  }

  async runTrigger(event, data, source, generation) {
    this.assertGameGeneration(generation);
    if (!this.state.running || !this.flow) throw new XiaoNianError('GAME_NOT_RUNNING', '当前没有活动玩法', 409);
    if (this.output.assertControlPermission) this.output.assertControlPermission(source);
    else this.output.assertSourcePermission?.(source);
    const result = this.flow.trigger(event, data);
    this.syncFlow(result);
    const outputs = await this.dispatch(result.outputs, source, generation);
    this.assertGameGeneration(generation);
    const operations = await this.dispatchOperations(result, generation);
    this.assertGameGeneration(generation);
    let stopped = null;
    if (result.stopRequested) {
      stopped = await this.stopAll('game-mercy');
      this.assertGameGeneration(generation);
    }
    if (result.complete) stopped = await this.finish('game-complete');
    return { ok: true, state: this.getState(), result: clone({ ...result, outputs: undefined }), outputs, operations, stopped };
  }

  trigger(event, data = {}, source = this.state.source || 'manual-game') {
    const generation = this.generation;
    return this.serializeOperation(() => this.runTrigger(event, data, source, generation));
  }

  async stop(reason = 'game-stop') {
    const previous = this.getState();
    this.clearLoop();
    this.generation += 1;
    this.state.running = false;
    this.state.stopping = true;
    let stopped;
    try {
      stopped = await this.stopAll(reason);
      return { ok: stopped?.ok !== false, previous, stopped };
    } finally {
      this.flow = null;
      this.lastContext = null;
      this.state = idleState();
    }
  }

  context() {
    const state = this.getState();
    return state.running
      ? {
        ok: true,
        running: true,
        type: state.type,
        phase: state.phase,
        summary: `当前玩法：${state.type}，阶段：${state.phase}`,
        sensors: clone(this.lastContext?.sensors || {}),
        device: clone(this.lastContext ? {
          available: this.lastContext.available,
          targetDeviceId: this.lastContext.targetDeviceId,
          requestedUnavailable: this.lastContext.requestedUnavailable,
          capturedAt: this.lastContext.capturedAt,
        } : null),
        safety: '输出受统一上限、冷却、定时停止和 watchdog 保护。',
      }
      : {
        ok: true,
        running: false,
        type: state.type,
        phase: state.phase,
        summary: state.phase === 'complete' ? `玩法 ${state.type} 已完成。` : '当前没有活动玩法。',
        safety: '输出受统一上限、冷却、定时停止和 watchdog 保护。',
      };
  }

  shutdown(reason = 'game-shutdown', { delegateOutputStop = false } = {}) {
    if (delegateOutputStop) {
      const previous = this.getState();
      const wasActive = previous.running || previous.stopping || Boolean(this.stopAllPromise);
      this.shuttingDown = true;
      this.clearLoop();
      this.generation += 1;
      this.flow = null;
      this.lastContext = null;
      this.state = idleState();
      return Promise.resolve({
        ok: true,
        alreadyStopped: !wasActive,
        outputStopDelegated: true,
        reason,
        previous,
      });
    }
    if (this.shuttingDown) return this.stopAllPromise || Promise.resolve({ ok: true, alreadyStopped: true });
    this.shuttingDown = true;
    this.clearLoop();
    if (!this.state.running && !this.state.stopping) return Promise.resolve({ ok: true, alreadyStopped: true });
    return this.stop(reason);
  }
}

module.exports = { GAME_TYPES, GameService };
