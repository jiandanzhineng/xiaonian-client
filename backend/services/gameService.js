'use strict';

const { XiaoNianError } = require('../errors');

const GAME_TYPES = Object.freeze(['timer', 'tease', 'roulette', 'program', 'obedience', 'hold', 'endurance', 'edging']);

class GameService {
  constructor({ outputScheduler, now = () => Date.now() } = {}) {
    this.output = outputScheduler;
    this.now = now;
    this.state = { running: false, type: '', phase: 'idle', config: {}, startedAt: null, lastEvent: null };
  }

  getState() { return JSON.parse(JSON.stringify(this.state)); }

  start(type, config = {}) {
    if (!GAME_TYPES.includes(String(type))) throw new XiaoNianError('GAME_TYPE_INVALID', `未知玩法: ${type}`, 400);
    if (this.state.running) throw new XiaoNianError('GAME_ALREADY_RUNNING', '已有玩法正在运行', 409);
    this.state = { running: true, type: String(type), phase: 'active', config: { ...(config || {}) }, startedAt: new Date(this.now()).toISOString(), lastEvent: null };
    return { ok: true, state: this.getState() };
  }

  adjust(config = {}) {
    if (!this.state.running) throw new XiaoNianError('GAME_NOT_RUNNING', '当前没有活动玩法', 409);
    if (!config || typeof config !== 'object' || Array.isArray(config)) throw new XiaoNianError('GAME_CONFIG_INVALID', 'config 必须是对象', 400);
    this.state.config = { ...this.state.config, ...config };
    return { ok: true, state: this.getState() };
  }

  async trigger(event, data = {}, source = 'tavern-ai') {
    if (!this.state.running) throw new XiaoNianError('GAME_NOT_RUNNING', '当前没有活动玩法', 409);
    this.state.lastEvent = { event: String(event || 'tick').slice(0, 80), data, at: new Date(this.now()).toISOString() };
    let output = null;
    if (data?.output && typeof data.output === 'object') output = await this.output.start({ ...data.output, source });
    return { ok: true, state: this.getState(), output };
  }

  async stop(reason = 'game-stop') {
    const previous = this.getState();
    this.state = { running: false, type: '', phase: 'idle', config: {}, startedAt: null, lastEvent: null };
    const stopped = await this.output.emergencyStop(reason);
    return { ok: stopped?.ok !== false, previous, stopped };
  }

  context() {
    return this.state.running
      ? { ok: true, running: true, type: this.state.type, phase: this.state.phase, summary: `当前玩法：${this.state.type}`, safety: '输出受统一上限、冷却、定时停止和 watchdog 保护。' }
      : { ok: true, running: false, summary: '当前没有活动玩法。', safety: '输出受统一上限、冷却、定时停止和 watchdog 保护。' };
  }
}

module.exports = { GAME_TYPES, GameService };
