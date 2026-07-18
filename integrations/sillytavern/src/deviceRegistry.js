// Device registry - maps logical device types to gateway operations
const deviceTypes = {
    'pwm-output': { operation: 'start', stopOperation: 'stop', paramKey: 'value' },
    'dc-motor': { operation: 'start', stopOperation: 'stop', paramKey: 'value' },
    'servo': { operation: 'start', stopOperation: 'stop', paramKey: 'value' },
    'DIANJI': { operation: 'start', stopOperation: 'stop', paramKey: 'voltage' },
    'TD01': { operation: 'start', stopOperation: 'stop', paramKey: 'value' },
    'PJ01': { operation: 'start', stopOperation: 'stop', paramKey: 'value' },
    'OSR6': { operation: 'start', stopOperation: 'stop', paramKey: 'value' },
    'ZIDONGSUO': { operation: 'lock', stopOperation: 'unlock', paramKey: 'open', paramValue: false },
    'CUNZHI01': { operation: 'start', stopOperation: 'stop', paramKey: 'voltage' },
    // Sensors - read-only, no operations
    'QIYA': { sensor: true, fields: ['pressure', 'temperature'] },
    'QTZ': { sensor: true, fields: ['distance', 'button0', 'button1'] },
    'DZC01': { sensor: true, fields: ['weight'] },
};

function getDeviceConfig(type) {
    return deviceTypes[type] || deviceTypes['pwm-output'];
}

module.exports = { deviceTypes, getDeviceConfig };


const capabilityTypes = {
    vibe: ['TD01', 'PJ01', 'OSR6', 'dc-motor', 'pwm-output'],
    shock: ['DIANJI', 'CUNZHI01'],
    lock: ['ZIDONGSUO'],
};

function deviceIdOf(device) {
    return device && (device.id || device.deviceId);
}

function findDeviceByCapability(devices, capability) {
    const types = capabilityTypes[capability] || [];
    return (Array.isArray(devices) ? devices : []).find(device => types.includes(device.type)) || null;
}

function matchesCapability(device, capability) {
    const types = capabilityTypes[capability] || [];
    return !!device && types.includes(device.type);
}

function controllableDevices(devices) {
    return (Array.isArray(devices) ? devices : []).filter(device => {
        const cfg = getDeviceConfig(device.type);
        return cfg && !cfg.sensor && deviceIdOf(device);
    });
}

module.exports.capabilityTypes = capabilityTypes;
module.exports.deviceIdOf = deviceIdOf;
module.exports.findDeviceByCapability = findDeviceByCapability;
module.exports.matchesCapability = matchesCapability;
module.exports.controllableDevices = controllableDevices;
