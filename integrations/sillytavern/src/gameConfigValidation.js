'use strict';

const { DEFAULT_CONFIG: edging } = require('./games/edging');
const { DEFAULT_CONFIG: endurance } = require('./games/endurance');
const { DEFAULT_CONFIG: hold } = require('./games/hold');
const { DEFAULT_CONFIG: obedience } = require('./games/obedience');
const { DEFAULT_CONFIG: program } = require('./games/program');
const { DEFAULT_CONFIG: roulette } = require('./games/roulette');
const { DEFAULT_CONFIG: tease } = require('./games/tease');
const { DEFAULT_CONFIG: timer } = require('./games/timer');

const GAME_DEFAULTS = Object.freeze({ edging, endurance, hold, obedience, program, roulette, tease, timer });

const INTEGER_FIELDS = new Set([
    'rounds', 'failStrikes', 'failStrikesPerPhase', 'strikes', 'comboCount',
]);
const STRICT_POSITIVE_FIELDS = new Set([
    'gameDurationMin', 'shockDuration', 'lowPressureDelay', 'stableWindow',
    'commandTimeout', 'holdDuration', 'holdBonusTime', 'vibeDuration',
    'vibeRewardDuration', 'minDuration', 'maxDuration', 'duration',
    'burstMin', 'burstMax', 'pauseMin', 'pauseMax', 'timeLimit',
]);
const INTENSITY_FIELDS = new Set([
    'shockIntensity', 'maxVibeStrength', 'startIntensity', 'maxIntensity',
    'vibeIntensity', 'vibeRewardIntensity', 'minIntensity', 'vibeMin', 'vibeMax',
]);
const ENUM_FIELDS = Object.freeze({
    mode: new Set(['drink', 'hold']),
    taskType: new Set([
        'pressure', 'weight_change', 'tiptoe_hold', 'combo',
        'squeeze', 'relax', 'deep', 'shallow',
    ]),
});
const PHASE_FIELDS = new Set([
    'name', 'duration', 'vibeMin', 'vibeMax', 'shockEnabled', 'shockIntensity',
    'pressureCheck', 'pressureMin', 'pressureMax',
]);

function clone(value) {
    if (Array.isArray(value)) return value.map(clone);
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
    }
    return value;
}

function rejected(path, code, message, value) {
    return { path, code, message, value };
}

function numberRule(key) {
    let max = 1_000_000_000;
    if (INTENSITY_FIELDS.has(key)) max = 255;
    if (key === 'vibeStartProb') max = 1;
    if (key === 'intensityJitter') max = 100;
    if (['minDuration', 'maxDuration', 'cooldownBetween'].includes(key)) max = 3_600_000;
    if (['duration', 'timeLimit', 'commandTimeout', 'holdDuration', 'shockDuration', 'vibeDuration',
        'vibeRewardDuration', 'burstMin', 'burstMax', 'pauseMin', 'pauseMax', 'gracePeriod'].includes(key)) max = 86_400;
    if (key === 'gameDurationMin') max = 1_440;
    if (INTEGER_FIELDS.has(key)) max = 10_000;
    return {
        min: STRICT_POSITIVE_FIELDS.has(key) || INTEGER_FIELDS.has(key) ? Number.EPSILON : 0,
        max,
        integer: INTEGER_FIELDS.has(key),
    };
}

function normalizeNumber(key, value, path) {
    if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) {
        return { error: rejected(path, 'type', 'must be a number', value) };
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
        return { error: rejected(path, 'finite', 'must be finite', value) };
    }
    const rule = numberRule(key);
    if (numeric < rule.min || numeric > rule.max) {
        return { error: rejected(path, 'range', `must be between ${rule.min} and ${rule.max}`, value) };
    }
    if (rule.integer && !Number.isInteger(numeric)) {
        return { error: rejected(path, 'integer', 'must be an integer', value) };
    }
    return { value: numeric };
}

function normalizeScalar(key, value, defaultValue, path) {
    if (typeof defaultValue === 'number') return normalizeNumber(key, value, path);
    if (typeof defaultValue === 'boolean') {
        return typeof value === 'boolean'
            ? { value }
            : { error: rejected(path, 'type', 'must be a boolean', value) };
    }
    if (typeof defaultValue === 'string') {
        if (typeof value !== 'string') return { error: rejected(path, 'type', 'must be a string', value) };
        const normalized = value.trim();
        const allowed = ENUM_FIELDS[key];
        if (!normalized || (allowed && !allowed.has(normalized))) {
            return { error: rejected(path, 'enum', `must be one of: ${[...(allowed || [])].join(', ')}`, value) };
        }
        return { value: normalized };
    }
    return { error: rejected(path, 'unsupported', 'field type is not configurable', value) };
}

function validatePhases(value) {
    const errors = [];
    if (!Array.isArray(value) || value.length === 0 || value.length > 32) {
        return { errors: [rejected('phases', 'range', 'must contain 1 to 32 phases', value)] };
    }

    const phases = value.map((phase, index) => {
        const prefix = `phases[${index}]`;
        if (!phase || typeof phase !== 'object' || Array.isArray(phase)) {
            errors.push(rejected(prefix, 'type', 'must be an object', phase));
            return null;
        }
        const unknown = Object.keys(phase).filter((key) => !PHASE_FIELDS.has(key));
        for (const key of unknown) errors.push(rejected(`${prefix}.${key}`, 'unknown', 'field is not supported', phase[key]));

        const normalized = {};
        if (typeof phase.name !== 'string' || !phase.name.trim() || phase.name.trim().length > 48) {
            errors.push(rejected(`${prefix}.name`, 'range', 'must be 1 to 48 characters', phase.name));
        } else {
            normalized.name = phase.name.trim();
        }

        for (const key of ['duration', 'vibeMin', 'vibeMax', 'shockIntensity', 'pressureMin', 'pressureMax']) {
            if (phase[key] === undefined) continue;
            const result = normalizeNumber(key, phase[key], `${prefix}.${key}`);
            if (result.error) errors.push(result.error);
            else normalized[key] = result.value;
        }
        for (const key of ['shockEnabled', 'pressureCheck']) {
            if (phase[key] === undefined) continue;
            if (typeof phase[key] !== 'boolean') errors.push(rejected(`${prefix}.${key}`, 'type', 'must be a boolean', phase[key]));
            else normalized[key] = phase[key];
        }

        for (const key of ['duration', 'vibeMin', 'vibeMax']) {
            if (normalized[key] === undefined) errors.push(rejected(`${prefix}.${key}`, 'required', 'field is required', phase[key]));
        }
        if (normalized.vibeMin > normalized.vibeMax) {
            errors.push(rejected(prefix, 'relation', 'vibeMin must not exceed vibeMax', phase));
        }
        if (normalized.pressureMin !== undefined && normalized.pressureMax !== undefined
            && normalized.pressureMin >= normalized.pressureMax) {
            errors.push(rejected(prefix, 'relation', 'pressureMin must be lower than pressureMax', phase));
        }
        if (normalized.shockEnabled === true && normalized.shockIntensity === undefined) {
            errors.push(rejected(`${prefix}.shockIntensity`, 'required', 'shockIntensity is required when shockEnabled is true', phase.shockIntensity));
        }
        if (normalized.pressureCheck === true
            && normalized.pressureMin === undefined && normalized.pressureMax === undefined) {
            errors.push(rejected(prefix, 'required', 'pressureCheck requires pressureMin or pressureMax', phase));
        }
        return normalized;
    });

    return errors.length ? { errors } : { value: phases };
}

function relationErrors(type, config) {
    const errors = [];
    const requireOrder = (lower, upper, allowEqual = false) => {
        const valid = allowEqual ? config[lower] <= config[upper] : config[lower] < config[upper];
        if (!valid) errors.push(rejected(`${lower},${upper}`, 'relation', `${lower} must ${allowEqual ? 'not exceed' : 'be lower than'} ${upper}`, {
            [lower]: config[lower],
            [upper]: config[upper],
        }));
    };

    if (type === 'edging') requireOrder('middlePressure', 'criticalPressure');
    if (type === 'endurance') {
        requireOrder('startIntensity', 'maxIntensity', true);
        requireOrder('pressureMin', 'pressureMax');
    }
    if (type === 'roulette') {
        requireOrder('minIntensity', 'maxIntensity', true);
        requireOrder('minDuration', 'maxDuration', true);
    }
    if (type === 'tease') {
        requireOrder('vibeMin', 'vibeMax', true);
        requireOrder('burstMin', 'burstMax', true);
        requireOrder('pauseMin', 'pauseMax', true);
        requireOrder('edgeZone', 'pressureLimit');
    }
    if (type === 'obedience' && config.gracePeriod >= config.commandTimeout) {
        errors.push(rejected('gracePeriod,commandTimeout', 'relation', 'gracePeriod must be lower than commandTimeout', {
            gracePeriod: config.gracePeriod,
            commandTimeout: config.commandTimeout,
        }));
    }
    if (type === 'timer' && config.gracePeriod >= config.timeLimit) {
        errors.push(rejected('gracePeriod,timeLimit', 'relation', 'gracePeriod must be lower than timeLimit', {
            gracePeriod: config.gracePeriod,
            timeLimit: config.timeLimit,
        }));
    }
    return errors;
}

function validateGameConfigPatch(type, patch, currentConfig = GAME_DEFAULTS[type]) {
    const defaults = GAME_DEFAULTS[type];
    if (!defaults) {
        return { ok: false, error: 'Unknown game type', applied: [], ignored: [], rejected: [rejected('type', 'unknown', 'game type is not supported', type)] };
    }
    const base = clone(currentConfig || defaults);
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
        return { ok: false, error: 'Invalid game config', applied: [], ignored: [], rejected: [rejected('config', 'type', 'must be an object', patch)], config: base };
    }

    const candidate = clone(base);
    const applied = [];
    const ignored = [];
    const errors = [];
    for (const [key, value] of Object.entries(patch)) {
        if (!Object.prototype.hasOwnProperty.call(defaults, key)) {
            ignored.push(key);
            continue;
        }
        const result = key === 'phases'
            ? validatePhases(value)
            : normalizeScalar(key, value, defaults[key], key);
        if (result.errors) errors.push(...result.errors);
        else if (result.error) errors.push(result.error);
        else {
            candidate[key] = clone(result.value);
            applied.push(key);
        }
    }
    errors.push(...relationErrors(type, candidate));

    if (errors.length) {
        return { ok: false, error: 'Invalid game config', applied: [], ignored, rejected: errors, config: base };
    }
    return { ok: true, applied, ignored, rejected: [], config: candidate };
}

module.exports = { GAME_DEFAULTS, validateGameConfigPatch };
