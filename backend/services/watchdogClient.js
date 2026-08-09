'use strict';

const { XiaoNianError } = require('../errors');
const { isConfirmedStopAll } = require('./stopAllContract');

const WATCHDOG_MIN_REMAINING_MS = 2000;

function isConfirmedStop(result) {
  return Boolean(
    result
    && typeof result === 'object'
    && result.ok !== false
    && result.success !== false
    && (result.ok === true || result.success === true),
  );
}

function assertConfirmedStop(result) {
  if (!isConfirmedStopAll(result)) {
    throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端未确认全设备停止', 503);
  }
  return result;
}

function confirmedLeaseExpiration(result, now) {
  if (
    !result
    || typeof result !== 'object'
    || result.ok === false
    || result.success === false
    || (result.ok !== true && result.success !== true)
  ) return 0;
  const expiresAtMs = Date.parse(result.expiresAt);
  return Number.isFinite(expiresAtMs) && expiresAtMs - now > WATCHDOG_MIN_REMAINING_MS ? expiresAtMs : 0;
}

class WatchdogClient {
  constructor({
    controlPanelClient,
    clientId = 'xiaonian-client',
    ttlSeconds = 30,
    refreshMs = 10000,
    now = () => Date.now(),
    setIntervalFn = setInterval,
    clearIntervalFn = clearInterval,
    onUnsafe = async () => {},
  } = {}) {
    this.client = controlPanelClient;
    this.clientId = clientId;
    this.ttlSeconds = Math.max(5, Math.min(600, Number(ttlSeconds) || 30));
    this.refreshMs = Math.max(1000, Number(refreshMs) || 10000);
    this.now = now;
    this.setIntervalFn = setIntervalFn;
    this.clearIntervalFn = clearIntervalFn;
    this.onUnsafe = onUnsafe;
    this.timer = null;
    this.inFlight = null;
    this.state = 'idle';
    this.failures = 0;
    this.expiresAtMs = 0;
    this.generation = 0;
    this.shutdownPromise = null;
  }

  status() {
    return {
      state: this.state,
      clientId: this.clientId,
      ttlSeconds: this.ttlSeconds,
      refreshMs: this.refreshMs,
      failures: this.failures,
      expiresAt: this.expiresAtMs ? new Date(this.expiresAtMs).toISOString() : null,
      valid: this.state === 'active' && this.expiresAtMs > this.now(),
    };
  }

  startRefreshLoop() {
    if (this.timer || this.state !== 'active') return;
    this.timer = this.setIntervalFn(() => { void this.refresh({ periodic: true }).catch(() => {}); }, this.refreshMs);
    this.timer?.unref?.();
  }

  stopRefreshLoop() {
    if (this.timer) this.clearIntervalFn(this.timer);
    this.timer = null;
  }

  async refresh({ periodic = false } = {}) {
    if (this.inFlight) return this.inFlight;
    if (this.state === 'shutdown') throw new XiaoNianError('WATCHDOG_SHUT_DOWN', '设备保护已关闭', 503);
    const generation = this.generation;
    let flight;
    flight = Promise.resolve()
      .then(() => this.client.heartbeatWatchdog({ clientId: this.clientId, ttlSeconds: this.ttlSeconds }))
      .then((result) => {
        if (this.generation !== generation || this.state === 'shutdown') return result;
        const now = this.now();
        const confirmedExpiresAtMs = confirmedLeaseExpiration(result, now);
        if (!confirmedExpiresAtMs) {
          throw new XiaoNianError('WATCHDOG_HEARTBEAT_UNCONFIRMED', '主客户端未确认有效的设备保护租约', 503);
        }
        this.failures = 0;
        this.state = 'active';
        this.expiresAtMs = Math.min(confirmedExpiresAtMs, now + this.ttlSeconds * 1000);
        this.startRefreshLoop();
        return result;
      })
      .catch(async (error) => {
        if (this.generation !== generation || this.state === 'shutdown') {
          throw new XiaoNianError('WATCHDOG_LEASE_INVALIDATED', '设备保护租约已失效', 503);
        }
        this.failures += 1;
        if (this.failures >= 2) {
          this.state = 'blocked';
          this.expiresAtMs = 0;
          this.stopRefreshLoop();
          try { await this.onUnsafe(error); } catch (_) {}
        } else if (!periodic) {
          this.state = 'idle';
        }
        throw new XiaoNianError('WATCHDOG_HEARTBEAT_FAILED', '主客户端安全心跳失败', 503, { failures: this.failures });
      })
      .finally(() => { if (this.inFlight === flight) this.inFlight = null; });
    this.inFlight = flight;
    return flight;
  }

  async ensureLease() {
    if (this.state === 'blocked') throw new XiaoNianError('WATCHDOG_BLOCKED', '设备控制因安全心跳失联而锁定', 503);
    if (this.state === 'active' && this.expiresAtMs - this.now() > WATCHDOG_MIN_REMAINING_MS) return this.status();
    await this.refresh();
    if (this.state !== 'active' || this.expiresAtMs - this.now() <= WATCHDOG_MIN_REMAINING_MS) {
      this.block();
      throw new XiaoNianError('WATCHDOG_LEASE_INVALID', '设备保护租约无效', 503);
    }
    return this.status();
  }

  async recover() {
    if (this.state === 'shutdown') throw new XiaoNianError('WATCHDOG_SHUT_DOWN', '设备保护已关闭', 503);
    const generation = this.generation;
    if (this.inFlight) {
      try { await this.inFlight; } catch (_) {}
    }
    if (this.state === 'shutdown') throw new XiaoNianError('WATCHDOG_SHUT_DOWN', '设备保护已关闭', 503);
    if (this.generation !== generation) {
      throw new XiaoNianError('WATCHDOG_RECOVERY_SUPERSEDED', '设备保护恢复已被更新的安全操作取代', 409);
    }
    this.generation += 1;
    this.state = 'idle';
    this.failures = 0;
    return this.refresh();
  }

  block() {
    this.generation += 1;
    this.stopRefreshLoop();
    this.inFlight = null;
    this.expiresAtMs = 0;
    if (this.state !== 'shutdown') this.state = 'blocked';
    return this.status();
  }

  async stopAll(reason = 'client-request') {
    this.generation += 1;
    this.stopRefreshLoop();
    this.expiresAtMs = 0;
    if (this.state !== 'shutdown') this.state = 'idle';
    const result = await this.client.stopAll({ clientId: this.clientId, reason });
    return assertConfirmedStop(result);
  }

  async shutdown(reason = 'backend-shutdown', { retry = false } = {}) {
    if (!this.shutdownPromise || retry) {
      this.generation += 1;
      this.state = 'shutdown';
      this.stopRefreshLoop();
      this.expiresAtMs = 0;
      const operation = Promise.resolve()
        .then(() => this.client.stopAll({ clientId: this.clientId, reason }))
        .then(assertConfirmedStop);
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

module.exports = { WatchdogClient, assertConfirmedStop, isConfirmedStop };
