'use strict';

const { EventEmitter } = require('events');

class AutoPilotService {
  constructor({ xiaonianService, settings, setIntervalFn = setInterval, clearIntervalFn = clearInterval } = {}) {
    this.xiaonian = xiaonianService;
    this.settings = settings;
    this.setIntervalFn = setIntervalFn;
    this.clearIntervalFn = clearIntervalFn;
    this.events = new EventEmitter();
    this.timer = null;
    this.running = false;
    this.applySettings();
  }

  status() {
    const config = this.settings.get();
    return { ok: true, enabled: config.proactiveEnabled, intervalSeconds: config.proactiveIntervalSeconds, running: this.running };
  }

  applySettings() {
    if (this.timer) this.clearIntervalFn(this.timer);
    this.timer = null;
    const config = this.settings.get();
    if (!config.proactiveEnabled) return this.status();
    this.timer = this.setIntervalFn(() => { void this.runTurn().catch(() => {}); }, config.proactiveIntervalSeconds * 1000);
    this.timer?.unref?.();
    return this.status();
  }

  async runTurn() {
    if (this.running || !this.settings.get().proactiveEnabled) return { ok: false, skipped: true };
    this.running = true;
    this.events.emit('event', { type: 'proactive-start', at: new Date().toISOString() });
    try {
      const result = await this.xiaonian.chat({
        sessionId: 'proactive',
        source: 'proactive',
        message: '发起一个自然、简短的主动回合。没有充分上下文时只聊天，不要调用设备工具。',
      });
      this.events.emit('event', { type: 'proactive-message', ...result.message });
      return result;
    } catch (error) {
      const event = { type: 'proactive-error', code: error?.code || 'PROACTIVE_FAILED', message: error?.message || String(error) };
      this.events.emit('event', event);
      throw error;
    } finally {
      this.running = false;
    }
  }

  subscribe(listener) {
    this.events.on('event', listener);
    return () => this.events.off('event', listener);
  }

  shutdown() {
    if (this.timer) this.clearIntervalFn(this.timer);
    this.timer = null;
  }
}

module.exports = { AutoPilotService };
