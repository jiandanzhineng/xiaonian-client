const config = require('./config');
const gatewayClient = require('./gatewayClient');
const deviceRegistry = require('./deviceRegistry');

const deviceState = new Map();
let sessionPinnedFast = false;

function now() {
    return Date.now();
}

function supportsReporting(deviceType) {
    if (!deviceType) return false;
    return deviceRegistry.matchesCapability({ type: deviceType }, 'reporting');
}

function clearIdleTimer(record) {
    if (record?.idleTimer) {
        clearTimeout(record.idleTimer);
        record.idleTimer = null;
    }
}

async function setDeviceReportDelay(deviceId, ms) {
    return gatewayClient.invokeCapabilityAction(deviceId, 'reporting', 'setReportDelay', { ms });
}

async function switchReportDelay(deviceId, deviceType, ms) {
    if (!deviceId || !supportsReporting(deviceType)) return false;
    const record = deviceState.get(deviceId) || { deviceType, currentMs: null, lastTouchedAt: 0, idleTimer: null };
    record.deviceType = deviceType;

    if (record.currentMs === ms) {
        deviceState.set(deviceId, record);
        return true;
    }

    await setDeviceReportDelay(deviceId, ms);
    record.currentMs = ms;
    deviceState.set(deviceId, record);
    return true;
}

async function restoreIdleIfNeeded(deviceId) {
    const record = deviceState.get(deviceId);
    if (!record) return false;
    clearIdleTimer(record);

    if (sessionPinnedFast) {
        deviceState.set(deviceId, record);
        return false;
    }

    const inactiveForMs = now() - (record.lastTouchedAt || 0);
    if (inactiveForMs < config.reportHoldMs) {
        scheduleIdleRestore(deviceId, record, config.reportHoldMs - inactiveForMs);
        return false;
    }

    if (inactiveForMs < config.deepIdleHoldMs) {
        const switched = await switchReportDelay(deviceId, record.deviceType, config.idleReportMs).catch(() => false);
        scheduleIdleRestore(deviceId, record, config.deepIdleHoldMs - inactiveForMs);
        return switched;
    }

    return switchReportDelay(deviceId, record.deviceType, config.deepIdleReportMs).catch(() => false);
}

function scheduleIdleRestore(deviceId, record, delayMs = config.reportHoldMs) {
    clearIdleTimer(record);
    record.idleTimer = setTimeout(() => {
        restoreIdleIfNeeded(deviceId).catch(() => {});
    }, Math.max(250, delayMs));
    deviceState.set(deviceId, record);
}

async function noteRealtimeActivity({ deviceId, deviceType }) {
    if (!deviceId || !supportsReporting(deviceType)) return false;
    const record = deviceState.get(deviceId) || { deviceType, currentMs: null, lastTouchedAt: 0, idleTimer: null };
    record.deviceType = deviceType;
    record.lastTouchedAt = now();
    deviceState.set(deviceId, record);

    await switchReportDelay(deviceId, deviceType, config.realtimeReportMs).catch(() => false);
    scheduleIdleRestore(deviceId, record);
    return true;
}

async function setSessionPinnedFast(active) {
    sessionPinnedFast = active === true;
    if (sessionPinnedFast) {
        const devices = await gatewayClient.getDevices().catch(() => []);
        const preferred = (Array.isArray(devices) ? devices : []).find((device) => {
            const id = deviceRegistry.deviceIdOf(device);
            return id && (!config.defaultDeviceId || id === config.defaultDeviceId);
        });

        if (preferred) {
            await noteRealtimeActivity({
                deviceId: deviceRegistry.deviceIdOf(preferred),
                deviceType: preferred.type || preferred.deviceType || '',
            });
        }
        return;
    }

    for (const [deviceId] of deviceState) {
        restoreIdleIfNeeded(deviceId).catch(() => {});
    }
}

module.exports = {
    noteRealtimeActivity,
    setSessionPinnedFast,
};
