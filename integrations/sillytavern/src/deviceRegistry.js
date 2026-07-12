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
    'CUNZHI01': { operation: 'start', stopOperation: 'stop', paramKey: 'shock', isComposite: true },
    // Sensors - read-only, no operations
    'QIYA': { sensor: true, fields: ['pressure', 'temperature'] },
    'QTZ': { sensor: true, fields: ['distance', 'button0', 'button1'] },
    'DZC01': { sensor: true, fields: ['weight'] },
};

function getDeviceConfig(type) {
    return deviceTypes[type] || deviceTypes['pwm-output'];
}

module.exports = { deviceTypes, getDeviceConfig };
