const config = require('./config');

const CHANNELS = new Set(['strength', 'shock']);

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
    isChannelEnabled,
    isStopAction,
    normalizeChannel,
    requireChannelEnabled,
};
