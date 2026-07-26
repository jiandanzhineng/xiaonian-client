// GET /api/plugins/st-iot-bridge/status - health check
const config = require('../config');
const gatewayClient = require('../gatewayClient');
const deviceRegistry = require('../deviceRegistry');
const { requireControlAccess } = require('../auth');
const { findById, onlineControllableDevices } = require('../targetResolver');
const {
    REQUIRED_SAFETY_CONSENT_VERSION,
    isSafetyConsentAccepted,
} = require('../safetyConsent');

function isOnline(device) {
    if (!device) return false;
    if (typeof device.connected === 'boolean') return device.connected;
    if (typeof device.online === 'boolean') return device.online;
    if (typeof device.data?.ble_connected === 'boolean') return device.data.ble_connected;
    return true;
}

function deviceState(device) {
  return device?.data || device?.properties || device?.state || {};
}

function inferTransport(device, state = {}) {
    const source = String(state.connection_source || '').trim().toLowerCase();
    const transport = String(state.transport || '').trim().toLowerCase();
    if (`${source} ${transport}`.includes('ble') || state.ble_name || state.ble_address || state.ble) return 'ble';
    if (`${source} ${transport}`.includes('mqtt')) return 'mqtt';
    return isOnline(device) ? 'mqtt' : '';
}

function summarizeDevice(device) {
    const state = deviceState(device);
    const preview = {};
    const previewKeys = ['battery', 'power', 'voltage', 'shock', 'pressure', 'pressure1', 'report_delay_ms'];
    for (const key of previewKeys) {
        if (state[key] !== undefined) preview[key] = state[key];
    }

    return {
        id: deviceRegistry.deviceIdOf(device),
        name: device?.name || device?.nickname || deviceRegistry.deviceIdOf(device) || '',
        type: device?.type || device?.deviceType || '',
        online: isOnline(device),
        transport: inferTransport(device, state),
        lastReport: device?.lastReport || null,
        preview,
    };
}

async function handleStatus(req, res) {
    if (!requireControlAccess(req, res)) return;
    const base = {
        ok: true,
        enabled: config.enabled && isSafetyConsentAccepted(config),
        configuredEnabled: config.enabled,
        strengthEnabled: config.strengthEnabled,
        shockEnabled: config.shockEnabled,
        safetyConsentAccepted: isSafetyConsentAccepted(config),
        safetyConsentRequiredVersion: REQUIRED_SAFETY_CONSENT_VERSION,
        gatewayUrl: config.gatewayUrl,
        gatewayCandidates: config.gatewayUrls,
        activeGatewayUrl: gatewayClient.getLastHealthyGatewayUrl() || '',
        maxValue: config.maxValue,
        maxDurationMs: config.maxDurationMs,
        cooldownMs: config.cooldownMs,
        defaultDeviceId: config.defaultDeviceId || '',
    };

    try {
        const [devices, controllerHub] = await Promise.all([
            gatewayClient.getDevices(),
            gatewayClient.getControllerHubStatus().catch(() => null),
        ]);
        const list = Array.isArray(devices) ? devices : [];
        const onlineDevices = list.filter(isOnline);
        const preferred = config.defaultDeviceId ? findById(list, config.defaultDeviceId) : null;

        res.json({
            ...base,
            gatewayReachable: true,
            lastError: '',
            deviceCount: list.length,
            onlineCount: onlineDevices.length,
            controllableOnlineCount: onlineControllableDevices(list).length,
            preferredDevice: preferred ? summarizeDevice(preferred) : null,
            onlineDevices: onlineDevices.slice(0, 12).map(summarizeDevice),
            controllerHub,
        });
    } catch (err) {
        res.json({
            ...base,
            gatewayReachable: false,
            lastError: err?.message || 'Gateway unreachable',
            deviceCount: 0,
            onlineCount: 0,
            controllableOnlineCount: 0,
            preferredDevice: null,
            onlineDevices: [],
            controllerHub: null,
        });
    }
}

module.exports = handleStatus;
