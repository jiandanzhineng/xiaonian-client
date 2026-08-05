'use strict';

const { XiaoNianError } = require('../errors');

const GAME_DEFAULTS = Object.freeze({
  edging: Object.freeze({ gameDurationMin: 20, criticalPressure: 20, middlePressure: 19.2, shockIntensity: 20, shockDuration: 3, lowPressureDelay: 5, maxVibeStrength: 255, intensityRampRate: 2, intensityJitter: 0, delayRampRate: 2 }),
  hold: Object.freeze({ targetWeight: 500, changeThreshold: 10, stableWindow: 30, shockIntensity: 50, shockDuration: 3, pressureThreshold: 15, tiptoeRequired: true, vibeStartProb: 0.3, vibeIntensity: 60, vibeDuration: 5, mode: 'drink' }),
  obedience: Object.freeze({ rounds: 5, commandTimeout: 30, holdDuration: 10, shockIntensity: 40, shockDuration: 2, vibeRewardIntensity: 80, vibeRewardDuration: 5, pressureThreshold: 15, gracePeriod: 3 }),
  endurance: Object.freeze({ duration: 300, startIntensity: 20, maxIntensity: 255, rampRate: 3, pressureMin: 10, pressureMax: 30, shockIntensity: 35, shockDuration: 2, failStrikes: 3 }),
  roulette: Object.freeze({ rounds: 10, minIntensity: 20, maxIntensity: 100, intensityStep: 8, minDuration: 1000, maxDuration: 5000, cooldownBetween: 3000 }),
  timer: Object.freeze({ timeLimit: 60, taskType: 'pressure', pressureTarget: 20, pressureTolerance: 3, weightTarget: 300, shockIntensity: 50, shockDuration: 3, gracePeriod: 3, comboCount: 3 }),
  tease: Object.freeze({ duration: 300, pressureLimit: 18, vibeMin: 40, vibeMax: 200, burstMin: 2, burstMax: 8, pauseMin: 3, pauseMax: 12, shockIntensity: 40, shockDuration: 2, strikes: 3, edgeZone: 16 }),
  program: Object.freeze({
    phases: Object.freeze([
      Object.freeze({ name: '热身', duration: 60, vibeMin: 10, vibeMax: 40, shockEnabled: false, pressureCheck: false }),
      Object.freeze({ name: '挑战', duration: 90, vibeMin: 30, vibeMax: 100, shockEnabled: false, pressureCheck: true, pressureMin: 8 }),
      Object.freeze({ name: '强化', duration: 120, vibeMin: 60, vibeMax: 180, shockEnabled: true, shockIntensity: 25, pressureCheck: true, pressureMin: 12 }),
      Object.freeze({ name: '极限', duration: 90, vibeMin: 100, vibeMax: 255, shockEnabled: true, shockIntensity: 45, pressureCheck: true, pressureMin: 15, pressureMax: 28 }),
      Object.freeze({ name: '冷却', duration: 60, vibeMin: 20, vibeMax: 60, shockEnabled: false, pressureCheck: false }),
    ]),
    failStrikesPerPhase: 2,
    shockDuration: 2,
    holdDuration: 3,
  }),
});

const GAME_TYPES = Object.freeze(Object.keys(GAME_DEFAULTS));
const INTEGER_FIELDS = new Set(['rounds', 'failStrikes', 'failStrikesPerPhase', 'strikes', 'comboCount']);
const BOOLEAN_FIELDS = new Set(['tiptoeRequired', 'shockEnabled', 'pressureCheck']);
const INTENSITY_FIELDS = new Set(['shockIntensity', 'maxVibeStrength', 'startIntensity', 'maxIntensity', 'vibeIntensity', 'vibeRewardIntensity', 'minIntensity', 'vibeMin', 'vibeMax']);
const POSITIVE_FIELDS = new Set(['gameDurationMin', 'duration', 'shockDuration', 'lowPressureDelay', 'stableWindow', 'commandTimeout', 'holdDuration', 'vibeDuration', 'vibeRewardDuration', 'minDuration', 'maxDuration', 'burstMin', 'burstMax', 'pauseMin', 'pauseMax', 'timeLimit', 'cooldownBetween']);
const TASK_TYPES = new Set(['pressure', 'weight_change', 'tiptoe_hold', 'combo', 'squeeze', 'relax', 'deep', 'shallow']);
const PHASE_FIELDS = new Set(['name', 'duration', 'vibeMin', 'vibeMax', 'shockEnabled', 'shockIntensity', 'pressureCheck', 'pressureMin', 'pressureMax']);

const COMMANDS = Object.freeze([
  Object.freeze({ id: 'kneel', name: '跪下', sensor: 'pressure', target: 20, comparison: 'gte' }),
  Object.freeze({ id: 'tiptoe', name: '踮脚', sensor: 'tiptoe', target: true, comparison: 'eq' }),
  Object.freeze({ id: 'squeeze', name: '夹紧', sensor: 'pressure', target: 25, comparison: 'gte' }),
  Object.freeze({ id: 'relax', name: '放松', sensor: 'pressure', target: 5, comparison: 'lte' }),
  Object.freeze({ id: 'deep', name: '深入', sensor: 'distance', target: 30, comparison: 'lte' }),
]);

const TIMER_TASKS = Object.freeze({
  pressure: Object.freeze({ id: 'pressure', label: '保持气压', sensor: 'pressure', targetField: 'pressureTarget', hold: true, comparison: 'range' }),
  weight_change: Object.freeze({ id: 'weight_change', label: '重量变化', sensor: 'weight', targetField: 'weightTarget', comparison: 'delta' }),
  tiptoe_hold: Object.freeze({ id: 'tiptoe_hold', label: '持续踮脚', sensor: 'tiptoe', target: true, hold: true, comparison: 'eq' }),
  squeeze: Object.freeze({ id: 'squeeze', label: '夹紧', sensor: 'pressure', target: 25, hold: true, comparison: 'gte' }),
  relax: Object.freeze({ id: 'relax', label: '放松', sensor: 'pressure', target: 5, hold: true, comparison: 'lte' }),
  deep: Object.freeze({ id: 'deep', label: '深入', sensor: 'distance', target: 30, comparison: 'lte' }),
  shallow: Object.freeze({ id: 'shallow', label: '浅出', sensor: 'distance', target: 100, comparison: 'gte' }),
});

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function finite(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function numberLimit(key) {
  if (key === 'vibeStartProb') return { min: 0, max: 1 };
  if (key === 'intensityJitter') return { min: 0, max: 100 };
  if (INTENSITY_FIELDS.has(key)) return { min: 0, max: 255 };
  if (['minDuration', 'maxDuration', 'cooldownBetween'].includes(key)) return { min: 1, max: 3_600_000 };
  if (key === 'gameDurationMin') return { min: Number.EPSILON, max: 1440 };
  if (POSITIVE_FIELDS.has(key)) return { min: Number.EPSILON, max: 86_400 };
  if (key === 'gracePeriod') return { min: 0, max: 86_400 };
  if (INTEGER_FIELDS.has(key)) return { min: 1, max: 10_000, integer: true };
  return { min: 0, max: 1_000_000_000 };
}

function invalid(details) {
  throw new XiaoNianError('GAME_CONFIG_INVALID', '玩法配置无效', 400, details);
}

function normalizeNumber(key, value, path = key) {
  const numeric = finite(value);
  const limit = numberLimit(key);
  if (numeric === null || numeric < limit.min || numeric > limit.max || (limit.integer && !Number.isInteger(numeric))) {
    invalid({ field: path, value, min: limit.min, max: limit.max, integer: Boolean(limit.integer) });
  }
  return numeric;
}

function normalizePhases(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 32) invalid({ field: 'phases', reason: 'must contain 1 to 32 phases' });
  return value.map((phase, index) => {
    if (!phase || typeof phase !== 'object' || Array.isArray(phase)) invalid({ field: `phases[${index}]`, reason: 'must be an object' });
    const unknown = Object.keys(phase).filter((key) => !PHASE_FIELDS.has(key));
    if (unknown.length) invalid({ field: `phases[${index}]`, unsupported: unknown });
    const normalized = {};
    if (typeof phase.name !== 'string' || !phase.name.trim() || phase.name.trim().length > 48) invalid({ field: `phases[${index}].name` });
    normalized.name = phase.name.trim();
    for (const key of ['duration', 'vibeMin', 'vibeMax', 'shockIntensity', 'pressureMin', 'pressureMax']) {
      if (phase[key] !== undefined) normalized[key] = normalizeNumber(key, phase[key], `phases[${index}].${key}`);
    }
    for (const key of ['shockEnabled', 'pressureCheck']) {
      if (phase[key] !== undefined) {
        if (typeof phase[key] !== 'boolean') invalid({ field: `phases[${index}].${key}` });
        normalized[key] = phase[key];
      }
    }
    for (const key of ['duration', 'vibeMin', 'vibeMax']) if (normalized[key] === undefined) invalid({ field: `phases[${index}].${key}`, reason: 'required' });
    if (normalized.vibeMin > normalized.vibeMax) invalid({ field: `phases[${index}]`, reason: 'vibeMin must not exceed vibeMax' });
    if (normalized.pressureMin !== undefined && normalized.pressureMax !== undefined && normalized.pressureMin >= normalized.pressureMax) invalid({ field: `phases[${index}]`, reason: 'pressureMin must be lower than pressureMax' });
    if (normalized.shockEnabled && normalized.shockIntensity === undefined) invalid({ field: `phases[${index}].shockIntensity`, reason: 'required when shockEnabled' });
    if (normalized.pressureCheck && normalized.pressureMin === undefined && normalized.pressureMax === undefined) {
      invalid({ field: `phases[${index}]`, reason: 'pressureMin or pressureMax is required when pressureCheck is enabled' });
    }
    return normalized;
  });
}

function validateRelations(type, config) {
  const ordered = (low, high, equal = false) => {
    if (equal ? config[low] > config[high] : config[low] >= config[high]) invalid({ fields: [low, high], reason: `${low} must ${equal ? 'not exceed' : 'be lower than'} ${high}` });
  };
  if (type === 'edging') ordered('middlePressure', 'criticalPressure');
  if (type === 'endurance') { ordered('startIntensity', 'maxIntensity', true); ordered('pressureMin', 'pressureMax'); }
  if (type === 'roulette') { ordered('minIntensity', 'maxIntensity', true); ordered('minDuration', 'maxDuration', true); }
  if (type === 'tease') { ordered('vibeMin', 'vibeMax', true); ordered('burstMin', 'burstMax', true); ordered('pauseMin', 'pauseMax', true); ordered('edgeZone', 'pressureLimit'); }
  if (type === 'obedience' && config.gracePeriod >= config.commandTimeout) invalid({ fields: ['gracePeriod', 'commandTimeout'], reason: 'gracePeriod must be lower than commandTimeout' });
  if (type === 'timer' && config.gracePeriod >= config.timeLimit) invalid({ fields: ['gracePeriod', 'timeLimit'], reason: 'gracePeriod must be lower than timeLimit' });
}

function normalizeGameConfig(type, patch = {}, base = GAME_DEFAULTS[type]) {
  const normalizedType = String(type || '').trim();
  if (!GAME_TYPES.includes(normalizedType)) throw new XiaoNianError('GAME_TYPE_INVALID', `未知玩法: ${type}`, 400, { available: GAME_TYPES });
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) invalid({ field: 'config', reason: 'must be an object' });
  const defaults = GAME_DEFAULTS[normalizedType];
  const config = { ...clone(defaults), ...clone(base || {}) };
  const applied = [];
  const ignored = [];
  for (const [key, value] of Object.entries(patch)) {
    if (!Object.prototype.hasOwnProperty.call(defaults, key)) { ignored.push(key); continue; }
    if (key === 'phases') config[key] = normalizePhases(value);
    else if (typeof defaults[key] === 'number') config[key] = normalizeNumber(key, value);
    else if (BOOLEAN_FIELDS.has(key) || typeof defaults[key] === 'boolean') {
      if (typeof value !== 'boolean') invalid({ field: key, value });
      config[key] = value;
    } else if (key === 'mode') {
      if (!['drink', 'hold'].includes(value)) invalid({ field: key, value });
      config[key] = value;
    } else if (key === 'taskType') {
      if (!TASK_TYPES.has(value)) invalid({ field: key, value });
      config[key] = value;
    }
    applied.push(key);
  }
  validateRelations(normalizedType, config);
  return { config, applied, ignored };
}

function output(capability, value, durationMs) {
  const numeric = finite(value);
  const duration = finite(durationMs);
  if (numeric === null || numeric <= 0 || duration === null || duration <= 0) return null;
  return { capability, value: numeric, durationMs: Math.max(1, Math.round(duration)) };
}

function sensorPresent(sensors, key) {
  return key === 'tiptoe' ? typeof sensors[key] === 'boolean' : finite(sensors[key]) !== null;
}

class GameFlow {
  constructor(type, config = {}, { now = () => Date.now(), random = Math.random } = {}) {
    const normalized = normalizeGameConfig(type, config);
    this.type = type;
    this.config = normalized.config;
    this.applied = normalized.applied;
    this.ignored = normalized.ignored;
    this.now = now;
    this.random = random;
    this.reset();
  }

  reset() {
    this.phase = 'idle';
    this.startedAt = 0;
    this.phaseAt = 0;
    this.lastTickAt = 0;
    this.lastEvent = null;
    this.stats = {};
    this.internal = {};
  }

  initialPhase() {
    return {
      edging: 'calm', hold: 'running', obedience: 'command', endurance: 'ramp',
      roulette: 'spinning', timer: 'task', tease: 'pause', program: 'phase_active',
    }[this.type];
  }

  start() {
    this.reset();
    const now = this.now();
    this.startedAt = now;
    this.phaseAt = now;
    this.lastTickAt = now;
    this.phase = this.initialPhase();
    this.internal.intensity = this.config.startIntensity || 0;
    this.internal.phaseIndex = 0;
    if (this.type === 'tease') this.internal.pauseUntil = now + this.randomBetween(this.config.pauseMin, this.config.pauseMax) * 1000;
    return this.snapshot();
  }

  transition(phase, event, data = {}) {
    const from = this.phase;
    this.phase = phase;
    this.phaseAt = this.now();
    this.lastEvent = { event, from, to: phase, data: clone(data), at: new Date(this.phaseAt).toISOString() };
  }

  elapsed(from = this.startedAt) { return from ? Math.max(0, (this.now() - from) / 1000) : 0; }
  randomBetween(min, max) { return Number(min) + this.random() * (Number(max) - Number(min)); }

  result(extra = {}, outputs = []) {
    return {
      phase: this.phase,
      elapsed: this.elapsed(),
      stats: clone(this.stats),
      ...clone(extra),
      outputs: outputs.filter(Boolean),
    };
  }

  snapshot() {
    return {
      type: this.type,
      phase: this.phase,
      config: clone(this.config),
      startedAt: this.startedAt ? new Date(this.startedAt).toISOString() : null,
      lastEvent: clone(this.lastEvent),
      stats: clone(this.stats),
    };
  }

  adjust(patch) {
    const normalized = normalizeGameConfig(this.type, patch, this.config);
    this.config = normalized.config;
    return { ...normalized, state: this.snapshot() };
  }

  tick(sensors = {}) {
    if (this.phase === 'complete') return this.result({ complete: true });
    const now = this.now();
    const dt = Math.max(0, (now - (this.lastTickAt || now)) / 1000);
    this.lastTickAt = now;
    switch (this.type) {
      case 'edging': return this.tickEdging(sensors, dt);
      case 'hold': return this.tickHold(sensors, dt);
      case 'obedience': return this.tickObedience(sensors);
      case 'endurance': return this.tickEndurance(sensors, dt);
      case 'roulette': return this.tickRoulette();
      case 'timer': return this.tickTimer(sensors);
      case 'tease': return this.tickTease(sensors);
      case 'program': return this.tickProgram(sensors);
      default: throw new XiaoNianError('GAME_TYPE_INVALID', `未知玩法: ${this.type}`, 400);
    }
  }

  tickEdging(sensors, dt) {
    const cfg = this.config;
    if (this.elapsed() >= cfg.gameDurationMin * 60) { this.transition('complete', 'time-up'); return this.result({ complete: true }); }
    if (!sensorPresent(sensors, 'pressure')) return this.result({ waitingForSensors: ['pressure'] });
    const pressure = Number(sensors.pressure);
    let strength = null;
    if (this.phase === 'calm') {
      this.internal.intensity = Math.min((this.internal.intensity || 0) + cfg.intensityRampRate * dt, cfg.maxVibeStrength);
      if (pressure >= cfg.criticalPressure) this.transition('edging', 'pressure-critical', { pressure });
      else if (pressure >= cfg.middlePressure) this.transition('middle', 'pressure-high', { pressure });
      const jitter = this.internal.intensity * (cfg.intensityJitter / 100) * (this.random() * 2 - 1);
      strength = Math.max(0, Math.min(cfg.maxVibeStrength, Math.round(this.internal.intensity + jitter)));
    } else if (this.phase === 'middle') {
      if (pressure >= cfg.criticalPressure) this.transition('edging', 'pressure-critical', { pressure });
      else if (pressure < cfg.middlePressure) this.transition('calm', 'pressure-low', { pressure });
      const ratio = Math.max(0, Math.min(1, (pressure - cfg.middlePressure) / (cfg.criticalPressure - cfg.middlePressure)));
      this.internal.intensity = Math.round(cfg.maxVibeStrength * (1 - ratio));
      strength = this.internal.intensity;
    }
    if (this.phase === 'edging') {
      if (this.lastEvent?.event === 'pressure-critical') {
        this.lastEvent.event = 'pressure-critical-handled';
        return this.result({ pressure }, [output('shock', cfg.shockIntensity, cfg.shockDuration * 1000)]);
      }
      if (pressure < cfg.criticalPressure) {
        this.internal.recoverUntil = this.now() + cfg.lowPressureDelay * 1000;
        this.internal.intensity = 0;
        this.transition('recovery', 'pressure-normal', { pressure });
      }
      return this.result({ pressure });
    }
    if (this.phase === 'recovery') {
      if (this.now() >= (this.internal.recoverUntil || 0)) {
        this.transition(pressure >= cfg.middlePressure ? 'middle' : 'calm', 'recovery-complete', { pressure });
        return this.result({ pressure });
      }
      this.internal.intensity = Math.min((this.internal.intensity || 0) + cfg.delayRampRate * dt, cfg.maxVibeStrength * 0.3);
      strength = Math.round(this.internal.intensity);
      this.stats.intensity = strength;
      return this.result({ pressure }, [output('strength', strength, 1200)]);
    }
    this.stats.intensity = Math.round(strength || 0);
    return this.result({ pressure }, [output('strength', strength, 1200)]);
  }

  tickHold(sensors, dt) {
    const cfg = this.config;
    const required = ['weight', 'pressure', ...(cfg.tiptoeRequired ? ['tiptoe'] : [])];
    const missing = required.filter((key) => !sensorPresent(sensors, key));
    if (missing.length) return this.result({ waitingForSensors: missing });
    if (this.phase === 'punish') {
      this.internal.cooldownUntil = this.now() + cfg.stableWindow * 1000;
      this.transition('cooldown', 'punishment-complete');
      return this.result();
    }
    if (this.phase === 'cooldown') {
      if (this.now() >= (this.internal.cooldownUntil || 0)) this.transition('running', 'cooldown-complete');
      return this.result({ cooldownRemainingMs: Math.max(0, (this.internal.cooldownUntil || 0) - this.now()) });
    }
    const weight = Number(sensors.weight);
    const establishingBaseline = this.internal.lastWeight === undefined;
    if (establishingBaseline) this.internal.lastWeight = weight;
    const delta = cfg.mode === 'drink' ? this.internal.lastWeight - weight : weight - this.internal.lastWeight;
    this.internal.lastWeight = weight;
    this.internal.progress = (this.internal.progress || 0) + Math.max(0, delta);
    this.stats.progress = this.internal.progress;
    if (Number(sensors.pressure) < cfg.pressureThreshold || (cfg.tiptoeRequired && sensors.tiptoe !== true) || (!establishingBaseline && dt > 0 && delta < cfg.changeThreshold * dt)) {
      this.stats.strikes = (this.stats.strikes || 0) + 1;
      this.transition('punish', 'violation', { pressure: sensors.pressure, tiptoe: sensors.tiptoe, delta });
      return this.result({ reason: Number(sensors.pressure) < cfg.pressureThreshold ? 'pressure-low' : (cfg.tiptoeRequired && !sensors.tiptoe ? 'tiptoe-failed' : 'weight-not-improving') }, [output('shock', cfg.shockIntensity, cfg.shockDuration * 1000)]);
    }
    if (this.internal.progress >= cfg.targetWeight) { this.transition('complete', 'goal-reached'); return this.result({ complete: true, unlock: true }); }
    const vibe = this.random() < cfg.vibeStartProb ? output('strength', cfg.vibeIntensity, cfg.vibeDuration * 1000) : null;
    return this.result({ weight, pressure: sensors.pressure, tiptoe: sensors.tiptoe }, [vibe]);
  }

  availableCommands(sensors) { return COMMANDS.filter((command) => sensorPresent(sensors, command.sensor)); }

  complies(sensors, command) {
    const value = sensors[command.sensor];
    if (!sensorPresent(sensors, command.sensor)) return false;
    if (command.comparison === 'gte') return Number(value) >= Number(command.target);
    if (command.comparison === 'lte') return Number(value) <= Number(command.target);
    return value === command.target;
  }

  tickObedience(sensors) {
    const cfg = this.config;
    if (this.phase === 'command') {
      const available = this.availableCommands(sensors);
      if (!available.length) return this.result({ waitingForSensors: ['pressure', 'tiptoe', 'distance'] });
      const previous = this.internal.command?.id;
      const choices = available.filter((command) => command.id !== previous);
      const selected = (choices.length ? choices : available)[Math.floor(this.random() * (choices.length || available.length))];
      this.internal.command = {
        ...selected,
        ...(selected.id === 'kneel' ? { target: cfg.pressureThreshold } : {}),
      };
      this.internal.deadline = this.now() + cfg.commandTimeout * 1000;
      this.internal.graceUntil = this.now() + cfg.gracePeriod * 1000;
      this.internal.complianceSince = 0;
      this.transition('grace', 'command-issued', { command: this.internal.command.id });
      return this.result({ command: clone(this.internal.command), round: this.stats.round || 0 });
    }
    if (this.phase === 'grace') {
      if (this.now() >= this.internal.graceUntil) this.transition('checking', 'grace-complete');
      return this.result({ command: clone(this.internal.command), remainingMs: Math.max(0, this.internal.graceUntil - this.now()) });
    }
    if (this.phase === 'checking') {
      const command = this.internal.command;
      if (this.now() >= this.internal.deadline) {
        this.stats.failCount = (this.stats.failCount || 0) + 1;
        this.transition('punish', 'command-failed', { command: command.id });
        return this.result({ command: clone(command), reason: 'timeout' }, [output('shock', cfg.shockIntensity, cfg.shockDuration * 1000)]);
      }
      if (!sensorPresent(sensors, command.sensor)) return this.result({ command: clone(command), waitingForSensors: [command.sensor] });
      if (this.complies(sensors, command)) {
        if (!this.internal.complianceSince) this.internal.complianceSince = this.now();
        if (this.now() - this.internal.complianceSince >= cfg.holdDuration * 1000) {
          this.stats.successCount = (this.stats.successCount || 0) + 1;
          this.transition('reward', 'command-passed', { command: command.id });
          return this.result({ command: clone(command) }, [output('strength', cfg.vibeRewardIntensity, cfg.vibeRewardDuration * 1000)]);
        }
      } else this.internal.complianceSince = 0;
      return this.result({ command: clone(command), remainingMs: Math.max(0, this.internal.deadline - this.now()), holdingMs: this.internal.complianceSince ? this.now() - this.internal.complianceSince : 0 });
    }
    if (['reward', 'punish'].includes(this.phase)) {
      this.stats.round = (this.stats.round || 0) + 1;
      if (this.stats.round >= cfg.rounds) { this.transition('complete', 'rounds-complete'); return this.result({ complete: true }); }
      this.transition('command', 'next-round');
    }
    return this.result({ command: clone(this.internal.command), round: this.stats.round || 0 });
  }

  tickEndurance(sensors, dt) {
    const cfg = this.config;
    if (this.elapsed() >= cfg.duration) { this.transition('complete', 'duration-complete'); return this.result({ complete: true, victory: true }); }
    if (!sensorPresent(sensors, 'pressure')) return this.result({ waitingForSensors: ['pressure'] });
    if (this.phase === 'punish') { this.transition('recover', 'punishment-complete'); return this.result(); }
    if (this.phase === 'recover') { this.transition('ramp', 'recovery-complete'); return this.result(); }
    const pressure = Number(sensors.pressure);
    if (pressure > cfg.pressureMax) { this.transition('complete', 'pressure-exceeded', { pressure }); return this.result({ complete: true, climaxed: true, pressure }); }
    if (pressure < cfg.pressureMin) {
      this.stats.strikes = (this.stats.strikes || 0) + 1;
      if (this.stats.strikes >= cfg.failStrikes) { this.transition('complete', 'too-many-strikes'); return this.result({ complete: true, forced: true, pressure }, [output('shock', cfg.shockIntensity, cfg.shockDuration * 1000)]); }
      this.internal.intensity = Math.max(cfg.startIntensity, (this.internal.intensity || cfg.startIntensity) * 0.7);
      this.transition('punish', 'pressure-low', { pressure });
      return this.result({ pressure }, [output('shock', cfg.shockIntensity, cfg.shockDuration * 1000)]);
    }
    this.internal.intensity = Math.min((this.internal.intensity || cfg.startIntensity) + cfg.rampRate * dt, cfg.maxIntensity);
    const warning = this.internal.intensity >= cfg.maxIntensity * 0.75;
    if (warning && this.phase !== 'warning') this.transition('warning', 'intensity-warning');
    if (!warning && this.phase === 'warning') this.transition('ramp', 'intensity-safe');
    this.stats.intensity = Math.round(this.internal.intensity);
    this.stats.survivalSeconds = this.elapsed();
    return this.result({ pressure }, [output('strength', this.internal.intensity, 1200)]);
  }

  tickRoulette() {
    const cfg = this.config;
    if (this.phase === 'spinning') {
      const round = this.stats.round || 0;
      const scale = Math.min(cfg.maxIntensity, cfg.minIntensity + cfg.intensityStep * (round + 1));
      const capability = this.random() < 0.65 ? 'strength' : 'shock';
      const value = capability === 'strength' ? Math.round(20 + (scale / 100) * 180) : Math.round(5 + (scale / 100) * 65);
      const durationMs = Math.round(this.randomBetween(cfg.minDuration, cfg.maxDuration));
      this.internal.activeUntil = this.now() + durationMs;
      this.stats.history = [...(this.stats.history || []), { round: round + 1, capability, value, durationMs }].slice(-50);
      this.transition('active', 'spin-result', { capability, value, durationMs });
      return this.result({ round: round + 1, result: { capability, value, durationMs } }, [output(capability, value, durationMs)]);
    }
    if (this.phase === 'active') {
      if (this.now() >= (this.internal.activeUntil || 0)) {
        this.internal.cooldownUntil = this.now() + cfg.cooldownBetween;
        this.transition('cooldown', 'output-complete');
      }
      return this.result({ round: (this.stats.round || 0) + 1 });
    }
    if (this.phase === 'cooldown') {
      if (this.now() < this.internal.cooldownUntil) return this.result({ cooldownRemainingMs: this.internal.cooldownUntil - this.now() });
      this.stats.round = (this.stats.round || 0) + 1;
      if (this.stats.round >= cfg.rounds) { this.transition('complete', 'rounds-complete'); return this.result({ complete: true }); }
      this.transition('spinning', 'next-round');
    }
    return this.result({ round: this.stats.round || 0 });
  }

  timerTask(sensors) {
    const cfg = this.config;
    if (cfg.taskType !== 'combo') return TIMER_TASKS[cfg.taskType] || TIMER_TASKS.pressure;
    const available = Object.values(TIMER_TASKS).filter((task) => sensorPresent(sensors, task.sensor));
    return available[(this.stats.taskIndex || 0) % Math.max(1, available.length)] || null;
  }

  timerTaskPassed(sensors, task) {
    const cfg = this.config;
    const value = sensors[task.sensor];
    if (!sensorPresent(sensors, task.sensor)) return false;
    if (task.comparison === 'delta') return Math.abs(Number(value) - Number(this.internal.initialWeight || 0)) >= Number(cfg[task.targetField]);
    const target = task.targetField ? Number(cfg[task.targetField]) : task.target;
    if (task.comparison === 'range') return Number(value) >= target - cfg.pressureTolerance && Number(value) <= target + cfg.pressureTolerance;
    if (task.comparison === 'gte') return Number(value) >= Number(target);
    if (task.comparison === 'lte') return Number(value) <= Number(target);
    return value === target;
  }

  tickTimer(sensors) {
    const cfg = this.config;
    if (this.phase === 'task') {
      const task = this.timerTask(sensors);
      if (!task) return this.result({ waitingForSensors: ['pressure', 'tiptoe', 'weight', 'distance'] });
      this.internal.task = task;
      this.internal.initialWeight = sensorPresent(sensors, 'weight') ? Number(sensors.weight) : 0;
      this.internal.graceUntil = this.now() + cfg.gracePeriod * 1000;
      this.transition('grace', 'task-issued', { task: task.id });
      return this.result({ task: clone(task) });
    }
    if (this.phase === 'grace') {
      if (this.now() >= this.internal.graceUntil) {
        this.internal.deadline = this.now() + cfg.timeLimit * 1000;
        this.internal.holdingSince = 0;
        this.transition('active', 'grace-complete');
      }
      return this.result({ task: clone(this.internal.task), remainingMs: Math.max(0, this.internal.graceUntil - this.now()) });
    }
    if (this.phase === 'active') {
      const task = this.internal.task;
      if (this.now() >= this.internal.deadline) {
        this.stats.failCount = (this.stats.failCount || 0) + 1;
        this.transition('punish', 'task-timeout', { task: task.id });
        return this.result({ task: clone(task), fail: true }, [output('shock', cfg.shockIntensity, cfg.shockDuration * 1000)]);
      }
      if (!sensorPresent(sensors, task.sensor)) return this.result({ task: clone(task), waitingForSensors: [task.sensor] });
      if (this.timerTaskPassed(sensors, task)) {
        if (!task.hold || (this.internal.holdingSince && this.now() - this.internal.holdingSince >= 2000)) {
          this.stats.successCount = (this.stats.successCount || 0) + 1;
          this.transition('success', 'task-passed', { task: task.id });
          return this.result({ task: clone(task), success: true });
        }
        if (!this.internal.holdingSince) this.internal.holdingSince = this.now();
      } else this.internal.holdingSince = 0;
      return this.result({ task: clone(task), remainingMs: Math.max(0, this.internal.deadline - this.now()), holdingMs: this.internal.holdingSince ? this.now() - this.internal.holdingSince : 0 });
    }
    if (['success', 'punish'].includes(this.phase)) {
      this.stats.taskIndex = (this.stats.taskIndex || 0) + 1;
      const complete = cfg.taskType !== 'combo' || this.stats.taskIndex >= cfg.comboCount;
      if (complete) { this.transition('complete', 'tasks-complete'); return this.result({ complete: true }); }
      this.transition('task', 'next-task');
    }
    return this.result({ task: clone(this.internal.task) });
  }

  tickTease(sensors) {
    const cfg = this.config;
    if (this.elapsed() >= cfg.duration) { this.transition('complete', 'time-up'); return this.result({ complete: true }); }
    if (!sensorPresent(sensors, 'pressure')) return this.result({ waitingForSensors: ['pressure'] });
    const pressure = Number(sensors.pressure);
    if (['burst', 'warning'].includes(this.phase) && pressure > cfg.pressureLimit) {
      this.stats.strikes = (this.stats.strikes || 0) + 1;
      if (this.stats.strikes >= cfg.strikes) { this.transition('complete', 'too-many-strikes'); return this.result({ complete: true, forced: true, pressure }, [output('shock', cfg.shockIntensity, cfg.shockDuration * 1000)]); }
      this.transition('punish', 'pressure-limit', { pressure });
      return this.result({ pressure }, [output('shock', cfg.shockIntensity, cfg.shockDuration * 1000)]);
    }
    if (['burst', 'warning'].includes(this.phase) && this.now() >= (this.internal.burstUntil || 0)) {
      this.internal.pauseUntil = this.now() + this.randomBetween(cfg.pauseMin, cfg.pauseMax) * 1000;
      this.transition('pause', 'burst-complete');
      return this.result({ pressure, currentVibe: 0 });
    }
    if (this.phase === 'pause' && this.now() >= (this.internal.pauseUntil || 0)) {
      const value = Math.round(this.randomBetween(cfg.vibeMin, cfg.vibeMax));
      const duration = this.randomBetween(cfg.burstMin, cfg.burstMax);
      this.internal.currentVibe = value;
      this.internal.burstUntil = this.now() + duration * 1000;
      this.stats.burstCount = (this.stats.burstCount || 0) + 1;
      this.transition('burst', 'burst-start');
      return this.result({ pressure, burstRemainingMs: duration * 1000 }, [output('strength', value, duration * 1000)]);
    }
    if (this.phase === 'burst') {
      if (pressure >= cfg.edgeZone) { this.stats.nearMisses = (this.stats.nearMisses || 0) + 1; this.transition('warning', 'edge-zone', { pressure }); }
      else if (this.now() >= (this.internal.burstUntil || 0)) {
        this.internal.pauseUntil = this.now() + this.randomBetween(cfg.pauseMin, cfg.pauseMax) * 1000;
        this.transition('pause', 'burst-complete');
      }
    } else if (this.phase === 'warning' && pressure < cfg.edgeZone) {
      this.stats.edgeCount = (this.stats.edgeCount || 0) + 1;
      this.internal.pauseUntil = this.now() + this.randomBetween(cfg.pauseMin, cfg.pauseMax) * 1000;
      this.transition('pause', 'edge-recovered', { pressure });
    } else if (this.phase === 'punish') {
      this.internal.pauseUntil = this.now() + this.randomBetween(cfg.pauseMin, cfg.pauseMax) * 1000;
      this.transition('pause', 'punishment-complete');
    }
    return this.result({ pressure, currentVibe: this.phase === 'burst' || this.phase === 'warning' ? this.internal.currentVibe : 0 });
  }

  tickProgram(sensors) {
    const cfg = this.config;
    const index = this.internal.phaseIndex || 0;
    const phase = cfg.phases[index];
    if (!phase) { this.transition('complete', 'program-complete'); return this.result({ complete: true, results: this.stats.results || [] }); }
    if (this.phase === 'punish') { this.transition('phase_active', 'punishment-complete'); return this.result({ programPhase: phase.name, phaseIndex: index }); }
    if (this.phase === 'hold') {
      if (this.elapsed(this.phaseAt) >= cfg.holdDuration) this.transition('phase_complete', 'hold-complete');
      return this.result({ programPhase: phase.name, phaseIndex: index });
    }
    if (this.phase === 'phase_complete') {
      this.internal.phaseIndex = index + 1;
      this.internal.phaseStrikes = 0;
      this.internal.programPhaseStartedAt = this.now();
      this.internal.sensorMissingAt = 0;
      if (this.internal.phaseIndex >= cfg.phases.length) { this.transition('complete', 'program-complete'); return this.result({ complete: true, results: this.stats.results || [] }); }
      this.transition('phase_active', 'next-phase');
      return this.result({ programPhase: cfg.phases[this.internal.phaseIndex].name, phaseIndex: this.internal.phaseIndex });
    }
    const pressure = sensorPresent(sensors, 'pressure') ? Number(sensors.pressure) : null;
    if (phase.pressureCheck && pressure === null) {
      if (!this.internal.sensorMissingAt) this.internal.sensorMissingAt = this.now();
      return this.result({ programPhase: phase.name, phaseIndex: index, waitingForSensors: ['pressure'] });
    }
    if (this.internal.sensorMissingAt) {
      if (this.internal.programPhaseStartedAt) this.internal.programPhaseStartedAt += this.now() - this.internal.sensorMissingAt;
      this.internal.sensorMissingAt = 0;
    }
    if (!this.internal.programPhaseStartedAt) this.internal.programPhaseStartedAt = this.now();
    const violated = phase.pressureCheck && ((phase.pressureMin !== undefined && pressure < phase.pressureMin) || (phase.pressureMax !== undefined && pressure > phase.pressureMax));
    if (violated) {
      this.internal.phaseStrikes = (this.internal.phaseStrikes || 0) + 1;
      this.stats.totalStrikes = (this.stats.totalStrikes || 0) + 1;
      if (this.internal.phaseStrikes >= cfg.failStrikesPerPhase) {
        this.stats.results = [...(this.stats.results || []), { phase: phase.name, passed: false, strikes: this.internal.phaseStrikes }];
        this.transition('phase_complete', 'phase-failed', { pressure });
        return this.result({ programPhase: phase.name, phaseIndex: index, skipped: true, pressure });
      }
      this.transition('punish', 'pressure-violation', { pressure });
      return this.result({ programPhase: phase.name, phaseIndex: index, pressure }, phase.shockEnabled ? [output('shock', phase.shockIntensity, cfg.shockDuration * 1000)] : []);
    }
    const elapsed = this.elapsed(this.internal.programPhaseStartedAt);
    if (elapsed >= phase.duration) {
      this.stats.results = [...(this.stats.results || []), { phase: phase.name, passed: true, strikes: this.internal.phaseStrikes || 0 }];
      this.transition('hold', 'phase-duration-complete');
      return this.result({ programPhase: phase.name, phaseIndex: index });
    }
    const progress = Math.max(0, Math.min(1, elapsed / phase.duration));
    const strength = Math.round(phase.vibeMin + (phase.vibeMax - phase.vibeMin) * progress);
    this.stats.currentVibe = strength;
    return this.result({ programPhase: phase.name, phaseIndex: index, pressure, remaining: phase.duration - elapsed }, [output('strength', strength, 1200)]);
  }

  trigger(event, data = {}) {
    const name = String(event || '').trim().toLowerCase();
    if (!name) throw new XiaoNianError('GAME_EVENT_REQUIRED', 'event 不能为空', 400);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new XiaoNianError('GAME_EVENT_DATA_INVALID', 'data 必须是对象', 400);
    }
    if (['complete', 'end'].includes(name)) { this.transition('complete', name, data); return this.result({ complete: true }); }
    if (name === 'mercy' || name === 'pause') {
      const next = this.type === 'tease' ? 'pause' : (this.type === 'edging' ? 'recovery' : this.phase);
      this.transition(next, name, data);
      return this.result({ stopRequested: true });
    }
    if (name === 'reward' || name === 'success') {
      this.lastEvent = { event: name, data: clone(data), at: new Date(this.now()).toISOString() };
      const value = data.intensity ?? data.value ?? 20;
      const duration = data.durationMs ?? (data.duration === undefined ? 1000 : finite(data.duration) * 1000);
      if (finite(value) === null || finite(value) <= 0 || finite(duration) === null || finite(duration) <= 0) invalid({ field: 'event.output' });
      return this.result({ forced: true }, [output('strength', value, duration)]);
    }
    if (['punish', 'violation', 'fail'].includes(name)) {
      this.lastEvent = { event: name, data: clone(data), at: new Date(this.now()).toISOString() };
      const value = data.intensity ?? data.value ?? 20;
      const duration = data.durationMs ?? (data.duration === undefined ? 1000 : finite(data.duration) * 1000);
      if (finite(value) === null || finite(value) <= 0 || finite(duration) === null || finite(duration) <= 0) invalid({ field: 'event.output' });
      return this.result({ forced: true }, [output('shock', value, duration)]);
    }
    throw new XiaoNianError('GAME_EVENT_UNSUPPORTED', `当前玩法不支持事件: ${event}`, 400);
  }
}

function createGameFlow(type, config, dependencies) {
  return new GameFlow(String(type || '').trim(), config, dependencies);
}

module.exports = { GAME_DEFAULTS, GAME_TYPES, GameFlow, createGameFlow, normalizeGameConfig };
