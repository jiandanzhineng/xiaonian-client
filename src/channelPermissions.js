const config = require('./config');

const CHANNELS = new Set(['strength', 'shock']);
const permissionGenerations = new Map([
    ['strength', 0],
    ['shock', 0],
]);

function normalizeChannel(value = '') {
    const channel = String(value || '').trim().toLowerCase();
    if (channel === 'vibe' || channel === 'vibration' || channel === 'power') return 'strength';
    if (channel === 'voltage') return 'shock';
    return CHANNELS.has(channel) ? channel : '';
}

function channelForBinding(binding = {}) {
    const explicit = normalizeChannel(binding.capability || binding.requestedCapability);
    if (explicit) return explicit;
    if (binding.valueKey === 'voltage') return 'shock';
    if (binding.operation === 'start') return 'strength';
    return '';
}

function isChannelEnabled(channel) {
    const normalized = normalizeChannel(channel);
    if (normalized === 'strength') return config.strengthEnabled;
    if (normalized === 'shock') return config.shockEnabled;
    return true;
}

function createOutputPermit(channel) {
    const normalized = normalizeChannel(channel);
    return {
        channel: normalized,
        generation: permissionGenerations.get(normalized) || 0,
    };
}

function isOutputPermitCurrent(permit) {
    const channel = normalizeChannel(permit?.channel);
    if (!channel || !config.enabled || !isChannelEnabled(channel)) return false;
    return (permissionGenerations.get(channel) || 0) === permit.generation;
}

function invalidateOutputPermits(channels = []) {
    const invalidated = [];
    for (const value of channels) {
        const channel = normalizeChannel(value);
        if (!channel || invalidated.includes(channel)) continue;
        permissionGenerations.set(channel, (permissionGenerations.get(channel) || 0) + 1);
        invalidated.push(channel);
    }
    return invalidated;
}

function requireChannelEnabled(channel, res) {
    const normalized = normalizeChannel(channel);
    if (!normalized || isChannelEnabled(normalized)) return true;

    const label = normalized === 'strength' ? 'Strength' : 'Shock';
    res.status(403).json({
        ok: false,
        error: `${label} channel paused`,
        channel: normalized,
        enabled: false,
    });
    return false;
}

function isStopAction(capability, action) {
    const channel = normalizeChannel(capability);
    return Boolean(channel) && ['stop', 'off', 'zero'].includes(String(action || '').trim().toLowerCase());
}

module.exports = {
    channelForBinding,
    createOutputPermit,
    invalidateOutputPermits,
    isChannelEnabled,
    isOutputPermitCurrent,
    isStopAction,
    normalizeChannel,
    requireChannelEnabled,
};
