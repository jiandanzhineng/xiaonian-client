// Device registry - maps logical device types to gateway operations
const deviceTypes = {
    'pwm-output': { operation: 'start', stopOperation: 'stop', paramKey: 'value' },
    'dc-motor': { operation: 'start', stopOperation: 'stop', paramKey: 'value' },
    'servo': { operation: 'start', stopOperation: 'stop', paramKey: 'value' },
};

function getDeviceConfig(type) {
    return deviceTypes[type] || deviceTypes['pwm-output'];
}

module.exports = { deviceTypes, getDeviceConfig };
