const config = require('./config');
const deviceRegistry = require('./deviceRegistry');
const { isOnline } = require('./deviceUtils');

function findById(devices, deviceId) {
    return (Array.isArray(devices) ? devices : []).find((device) => deviceRegistry.deviceIdOf(device) === deviceId) || null;
}

function onlineControllableDevices(devices) {
    return deviceRegistry.controllableDevices(devices).filter((device) => isOnline(device));
}

function onlineEligibleDevices(devices, requestedCapability) {
    if (!requestedCapability) return onlineControllableDevices(devices);
    return (Array.isArray(devices) ? devices : [])
        .filter((device) => isOnline(device))
        .filter((device) => deviceRegistry.matchesCapability(device, requestedCapability));
}

function candidateSummaries(devices, requestedCapability) {
    return onlineEligibleDevices(devices, requestedCapability).map((device) => ({
        id: deviceRegistry.deviceIdOf(device),
        type: device.type || device.deviceType || '',
    }));
}

function selectionFailure({ code, statusCode, error, devices, requestedCapability }) {
    return {
        ok: false,
        code,
        statusCode,
        error,
        candidates: candidateSummaries(devices, requestedCapability),
    };
}

function validateSelectedTarget({
    devices,
    deviceId,
    requestedType,
    requestedCapability,
    fixed = false,
    allowOffline = false,
}) {
    const target = findById(devices, deviceId);
    const label = fixed ? '固定设备' : '所选设备';
    const codePrefix = fixed ? 'FIXED_DEVICE' : 'SELECTED_DEVICE';

    if (!target) {
        if (allowOffline) {
            return {
                ok: true,
                deviceId,
                deviceType: requestedType || null,
                resolution: fixed ? 'fixed-device-id-unverified-stop' : 'request-device-id-unverified-stop',
            };
        }
        return selectionFailure({
            code: `${codePrefix}_NOT_FOUND`,
            statusCode: 404,
            error: `${label} ${deviceId} 未发现。请重新选择设备，或切回“自动选择设备”。`,
            devices,
            requestedCapability,
        });
    }

    const targetType = target.type || target.deviceType || '';
    if (requestedType && targetType !== requestedType) {
        return selectionFailure({
            code: `${codePrefix}_TYPE_MISMATCH`,
            statusCode: 409,
            error: `${label} ${deviceId} 与当前请求的设备类型不一致。请重新选择设备。`,
            devices,
            requestedCapability,
        });
    }
    if (requestedCapability && !deviceRegistry.matchesCapability(target, requestedCapability)) {
        return selectionFailure({
            code: `${codePrefix}_CAPABILITY_MISMATCH`,
            statusCode: 409,
            error: `${label} ${deviceId} 不支持当前控制通道。请重新选择设备。`,
            devices,
            requestedCapability,
        });
    }

    const eligible = requestedCapability
        ? deviceRegistry.matchesCapability(target, requestedCapability)
        : deviceRegistry.controllableDevices([target]).length === 1;
    if (!allowOffline && !eligible) {
        return selectionFailure({
            code: `${codePrefix}_NOT_CONTROLLABLE`,
            statusCode: 409,
            error: `${label} ${deviceId} 只提供感应数据，不能执行当前动作。`,
            devices,
            requestedCapability,
        });
    }
    if (!allowOffline && !isOnline(target)) {
        return selectionFailure({
            code: `${codePrefix}_OFFLINE`,
            statusCode: 409,
            error: `${label} ${deviceId} 当前离线。请让设备重新上线，或切回“自动选择设备”。`,
            devices,
            requestedCapability,
        });
    }

    return {
        ok: true,
        deviceId,
        deviceType: requestedType || targetType || null,
        resolution: fixed ? 'fixed-device-id' : 'request-device-id',
    };
}

function resolveTargetFromDevices(devices, requestedType, requestedCapability) {
    const eligible = onlineEligibleDevices(devices, requestedCapability);
    if (!eligible.length) {
        if (requestedCapability) {
            return {
                ok: false,
                statusCode: 400,
                error: `No online devices currently expose capability ${requestedCapability}`,
                candidates: [],
            };
        }
        return { ok: false, statusCode: 400, error: 'No controllable online devices discovered from the gateway yet' };
    }

    let matches = eligible;
    if (requestedType) {
        matches = eligible.filter((device) => (device.type || device.deviceType || '') === requestedType);
        if (!matches.length) {
            return {
                ok: false,
                statusCode: 400,
                error: requestedCapability
                    ? `No online devices match type ${requestedType} and capability ${requestedCapability}`
                    : `No controllable online devices match type ${requestedType}`,
                candidates: candidateSummaries(devices, requestedCapability),
            };
        }
    }

    if (matches.length === 1) {
        return {
            ok: true,
            deviceId: deviceRegistry.deviceIdOf(matches[0]),
            deviceType: requestedType || matches[0].type || matches[0].deviceType || null,
            resolution: requestedType
                ? 'gateway-type-match'
                : (requestedCapability ? 'gateway-capability-match' : 'single-online-device'),
        };
    }

    if (requestedType) {
        return {
            ok: false,
            statusCode: 409,
            error: `Multiple online devices match type ${requestedType}; specify deviceId or set IOT_DEVICE_ID`,
            candidates: matches.map((device) => ({
                id: deviceRegistry.deviceIdOf(device),
                type: device.type || device.deviceType || '',
            })),
        };
    }

    if (requestedCapability) {
        return {
            ok: false,
            statusCode: 409,
            error: `Multiple online devices expose capability ${requestedCapability}; specify deviceId or set IOT_DEVICE_ID`,
            candidates: candidateSummaries(devices, requestedCapability),
        };
    }

    return {
        ok: false,
        statusCode: 409,
        error: 'Multiple online devices are available; specify deviceId, deviceType, or set IOT_DEVICE_ID',
        candidates: candidateSummaries(devices),
    };
}

async function resolveTarget({ requestedId, requestedType, requestedCapability, getDevices, allowOffline = false }) {
    if (typeof getDevices !== 'function') {
        if (requestedId) {
            return { ok: true, deviceId: requestedId, deviceType: requestedType || null, resolution: 'request-device-id-unverified' };
        }
        if (config.defaultDeviceId) {
            return {
                ok: true,
                deviceId: config.defaultDeviceId,
                deviceType: requestedType || null,
                resolution: 'fixed-device-id-unverified',
            };
        }
        return { ok: false, statusCode: 400, error: 'No deviceId configured and no gateway discovery is available' };
    }

    const devices = await getDevices();
    if (requestedId) {
        return validateSelectedTarget({
            devices,
            deviceId: requestedId,
            requestedType,
            requestedCapability,
            allowOffline,
        });
    }
    if (config.defaultDeviceId) {
        return validateSelectedTarget({
            devices,
            deviceId: config.defaultDeviceId,
            requestedType,
            requestedCapability,
            fixed: true,
            allowOffline,
        });
    }

    return resolveTargetFromDevices(devices, requestedType, requestedCapability);
}

module.exports = {
    resolveTarget,
    resolveTargetFromDevices,
    onlineControllableDevices,
    findById,
    validateSelectedTarget,
};
