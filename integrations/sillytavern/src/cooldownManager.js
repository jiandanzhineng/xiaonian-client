// Parameter bounds checking and cooldown enforcement
const config = require('./config');

let lastTriggerTime = 0;

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function checkCooldown() {
    const now = Date.now();
    if (now - lastTriggerTime < config.cooldownMs) {
        const remaining = config.cooldownMs - (now - lastTriggerTime);
        return { allowed: false, remainingMs: remaining };
    }
    return { allowed: true, remainingMs: 0 };
}

function validateParams(value, durationMs, maxValue = config.maxValue) {
    const clamped = clamp(value, 0, maxValue);
    const clampedDuration = clamp(durationMs, config.minDurationMs, config.maxDurationMs);
    return { value: clamped, durationMs: clampedDuration, wasClamped: clamped !== value || clampedDuration !== durationMs };
}

function recordTrigger() {
    lastTriggerTime = Date.now();
}

module.exports = { clamp, checkCooldown, validateParams, recordTrigger };
