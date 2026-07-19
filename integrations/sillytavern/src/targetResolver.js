const config = require('./config');
const deviceRegistry = require('./deviceRegistry');

function isOnline(device) {
    if (!device) return false;
    if (typeof device.connected === 'boolean') return device.connected;
    if (typeof device.online === 'boolean') return device.online;
    if (typeof device.data?.ble_connected === 'boolean') return device.data.ble_connected;
    return true;
}

function findById(devices, deviceId) {
    return (Array.isArray(devices) ? devices : []).find((device) => deviceRegistry.deviceIdOf(device) === deviceId) || null;
}

function onlineControllableDevices(devices) {
    return deviceRegistry.controllableDevices(devices).filter(isOnline);
}

function resolveTargetFromDevices(devices, requestedType, requestedCapability) {
    const controllable = onlineControllableDevices(devices);
    if (!controllable.length) {
        return { ok: false, statusCode: 400, error: 'No controllable online devices discovered from the gateway yet' };
    }

    if (requestedType) {
        const matches = controllable.filter((device) => device.type === requestedType);
        if (matches.length === 1) {
            return {
                ok: true,
                deviceId: deviceRegistry.deviceIdOf(matches[0]),
                deviceType: requestedType,
                resolution: 'gateway-type-match',
            };
        }
        if (matches.length > 1) {
            return {
                ok: false,
                statusCode: 409,
                error: `Multiple online devices match type ${requestedType}; specify deviceId or set IOT_DEVICE_ID`,
                candidates: matches.map((device) => ({ id: deviceRegistry.deviceIdOf(device), type: device.type })),
            };
        }
    }

    if (requestedCapability) {
        const matches = controllable.filter((device) => deviceRegistry.matchesCapability(device, requestedCapability));
        if (matches.length === 1) {
            return {
                ok: true,
                deviceId: deviceRegistry.deviceIdOf(matches[0]),
                deviceType: matches[0].type,
                resolution: 'gateway-capability-match',
            };
        }
        if (!matches.length) {
            return {
                ok: false,
                statusCode: 400,
                error: `No online devices currently expose capability ${requestedCapability}`,
                candidates: controllable.map((device) => ({ id: deviceRegistry.deviceIdOf(device), type: device.type })),
            };
        }
        return {
            ok: false,
            statusCode: 409,
            error: `Multiple online devices expose capability ${requestedCapability}; specify deviceId or set IOT_DEVICE_ID`,
            candidates: matches.map((device) => ({ id: deviceRegistry.deviceIdOf(device), type: device.type })),
        };
    }

    if (controllable.length === 1) {
        return {
            ok: true,
            deviceId: deviceRegistry.deviceIdOf(controllable[0]),
            deviceType: requestedType || controllable[0].type,
            resolution: 'single-online-device',
        };
    }

    return {
        ok: false,
        statusCode: 409,
        error: 'Multiple online devices are available; specify deviceId, deviceType, or set IOT_DEVICE_ID',
        candidates: controllable.map((device) => ({ id: deviceRegistry.deviceIdOf(device), type: device.type })),
    };
}

async function resolveTarget({ requestedId, requestedType, requestedCapability, getDevices }) {
    if (requestedId) {
        return { ok: true, deviceId: requestedId, deviceType: requestedType || null, resolution: 'request-device-id' };
    }

    if (config.defaultDeviceId && !requestedType && !requestedCapability) {
        return {
            ok: true,
            deviceId: config.defaultDeviceId,
            deviceType: requestedType || null,
            resolution: 'default-device-id',
        };
    }

    if (typeof getDevices !== 'function') {
        if (config.defaultDeviceId) {
            return {
                ok: true,
                deviceId: config.defaultDeviceId,
                deviceType: requestedType || null,
                resolution: requestedType || requestedCapability ? 'default-device-id-unverified-filter' : 'default-device-id',
            };
        }
        return { ok: false, statusCode: 400, error: 'No deviceId configured and no gateway discovery is available' };
    }

    const devices = await getDevices();
    const defaultDevice = config.defaultDeviceId ? findById(devices, config.defaultDeviceId) : null;
    const defaultMatchesCapability = !requestedCapability || deviceRegistry.matchesCapability(defaultDevice, requestedCapability);
    if (defaultDevice && (!requestedType || defaultDevice.type === requestedType) && defaultMatchesCapability) {
        return {
            ok: true,
            deviceId: config.defaultDeviceId,
            deviceType: requestedType || defaultDevice.type,
            resolution: 'default-device-id',
        };
    }

    return resolveTargetFromDevices(devices, requestedType, requestedCapability);
}

module.exports = {
    resolveTarget,
    resolveTargetFromDevices,
    onlineControllableDevices,
    findById,
};
