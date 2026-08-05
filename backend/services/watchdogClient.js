'use strict';

const { XiaoNianError } = require('../errors');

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
        this.failures = 0;
        this.state = 'active';
        this.expiresAtMs = Date.parse(result?.expiresAt) || (this.now() + this.ttlSeconds * 1000);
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
    if (this.state === 'active' && this.expiresAtMs - this.now() > 2000) return this.status();
    await this.refresh();
    if (!this.status().valid) throw new XiaoNianError('WATCHDOG_LEASE_INVALID', '设备保护租约无效', 503);
    return this.status();
  }

  async recover() {
    if (this.state === 'shutdown') throw new XiaoNianError('WATCHDOG_SHUT_DOWN', '设备保护已关闭', 503);
    if (this.inFlight) {
      try { await this.inFlight; } catch (_) {}
    }
    if (this.state === 'shutdown') throw new XiaoNianError('WATCHDOG_SHUT_DOWN', '设备保护已关闭', 503);
    this.generation += 1;
    this.state = 'idle';
    this.failures = 0;
    return this.refresh();
  }

  async stopAll(reason = 'client-request') {
    this.generation += 1;
    this.stopRefreshLoop();
    this.expiresAtMs = 0;
    if (this.state !== 'shutdown') this.state = 'idle';
    const result = await this.client.stopAll({ clientId: this.clientId, reason });
    return result;
  }

  async shutdown(reason = 'backend-shutdown') {
    if (!this.shutdownPromise) {
      this.generation += 1;
      this.state = 'shutdown';
      this.stopRefreshLoop();
      this.expiresAtMs = 0;
      this.shutdownPromise = Promise.resolve().then(() => this.client.stopAll({ clientId: this.clientId, reason }));
    }
    return this.shutdownPromise;
  }
}

module.exports = { WatchdogClient };
