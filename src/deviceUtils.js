'use strict';

function deviceState(device) {
    return device?.data || device?.properties || device?.state || {};
}

function explicitOnlineState(device, state = deviceState(device)) {
    if (!device) return false;
    if (typeof device.connected === 'boolean') return device.connected;
    if (typeof device.online === 'boolean') return device.online;
    if (typeof state?.ble_connected === 'boolean') return state.ble_connected;
    return null;
}

// Preserve discovery compatibility for gateways that only return active records,
// while keeping the UI-facing reported state explicitly unknown.
function isOnline(device, state = deviceState(device)) {
    const explicit = explicitOnlineState(device, state);
    return explicit === null ? true : explicit;
}

function reportedOnline(device, state = deviceState(device)) {
    return explicitOnlineState(device, state) === true;
}

function hasBleLink(state = {}) {
    if (typeof state.ble_connected === 'boolean') return state.ble_connected;
    return Boolean(state.ble_name || state.ble_address || state.ble);
}

function parseTransportCode(value) {
    const normalized = String(value || '').trim().toLowerCase();
    if (!normalized) return '';
    if (normalized.includes('mqtt')) return 'mqtt';
    if (normalized.includes('ble') || normalized.includes('bluetooth')) return 'ble';
    return normalized;
}

function explicitTransport(state = {}) {
    const transport = String(state.transport || '').trim();
    if (transport) return { code: parseTransportCode(transport), raw: transport, source: 'transport' };
    const connectionSource = String(state.connection_source || '').trim();
    if (connectionSource) {
        return { code: parseTransportCode(connectionSource), raw: connectionSource, source: 'connection_source' };
    }
    return { code: '', raw: '', source: '' };
}

function displayTransport(code, raw, explicitOnline) {
    if (raw) {
        if (code === 'ble') return 'BLE';
        if (code === 'mqtt') return 'MQTT';
        return raw;
    }
    if (code === 'ble') return 'BLE';
    if (code === 'mqtt' && explicitOnline === true) return 'MQTT/CP';
    return '';
}

function connectionFacts(device, state = deviceState(device)) {
    const explicitOnline = explicitOnlineState(device, state);
    const bleLinked = hasBleLink(state);
    const transport = explicitTransport(state);
    let transportCode = transport.code;
    let transportSource = transport.source;

    if (!transportCode && bleLinked) {
        transportCode = 'ble';
        transportSource = 'ble-state';
    } else if (!transportCode && isOnline(device, state)) {
        transportCode = 'mqtt';
        transportSource = explicitOnline === null ? 'gateway-listing-fallback' : 'online-fallback';
    }

    return {
        onlineState: explicitOnline === null ? 'unknown' : (explicitOnline ? 'online' : 'offline'),
        reportedOnline: explicitOnline === true,
        onlineForControl: isOnline(device, state),
        bleLinked,
        transportCode,
        transportLabel: displayTransport(transportCode, transport.raw, explicitOnline),
        transportSource,
    };
}

function inferTransportCode(device, state = deviceState(device)) {
    return connectionFacts(device, state).transportCode;
}

function inferTransportLabel(device, state = deviceState(device)) {
    return connectionFacts(device, state).transportLabel;
}

module.exports = {
    connectionFacts,
    deviceState,
    explicitOnlineState,
    hasBleLink,
    inferTransportCode,
    inferTransportLabel,
    isOnline,
    reportedOnline,
};
