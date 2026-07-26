// Device registry - maps logical device types to gateway operations
const deviceTypes = {
    'pwm-output': { operation: 'start', stopOperation: 'stop', paramKey: 'value', capabilities: ['vibe'] },
    'dc-motor': { operation: 'start', stopOperation: 'stop', paramKey: 'value', capabilities: ['vibe'] },
    'servo': { operation: 'start', stopOperation: 'stop', paramKey: 'value', capabilities: ['vibe'] },
    'DIANJI': { operation: 'start', stopOperation: 'stop', paramKey: 'voltage', capabilities: ['shock'] },
    'TD01': { operation: 'start', stopOperation: 'stop', paramKey: 'value', capabilities: ['strength'] },
    'PJ01': { operation: 'start', stopOperation: 'stop', paramKey: 'value', capabilities: ['strength'] },
    'OSR6': { operation: 'start', stopOperation: 'stop', paramKey: 'value', capabilities: ['strength'] },
    'ZIDONGSUO': { operation: 'lock', stopOperation: 'unlock', paramKey: 'open', paramValue: false, capabilities: ['lock'] },
    'CUNZHI01': {
        operation: 'start',
        stopOperation: 'stop',
        paramKey: 'voltage',
        capabilities: ['sphincterPressure', 'tiptoePressure', 'strength', 'shock', 'reporting'],
    },
    // Sensors - read-only, no operations
    'QIYA': { sensor: true, fields: ['pressure', 'temperature'], capabilities: ['sphincterPressure', 'reporting'] },
    'QTZ': { sensor: true, fields: ['distance', 'button0', 'button1'], capabilities: ['distance', 'buttonInput', 'reporting'] },
    'DZC01': { sensor: true, fields: ['weight'], capabilities: ['weight', 'reporting'] },
};

function getDeviceConfig(type) {
    return deviceTypes[type] || deviceTypes['pwm-output'];
}

const capabilityAliases = {
    vibe: 'strength',
};

const capabilityTypes = {
    vibe: ['TD01', 'PJ01', 'OSR6', 'dc-motor', 'pwm-output', 'CUNZHI01'],
    strength: ['TD01', 'PJ01', 'OSR6', 'CUNZHI01'],
    shock: ['DIANJI', 'CUNZHI01'],
    lock: ['ZIDONGSUO'],
    sphincterPressure: ['QIYA', 'CUNZHI01'],
    tiptoePressure: ['CUNZHI01'],
    distance: ['QTZ'],
    buttonInput: ['QTZ'],
    weight: ['DZC01'],
    reporting: ['QIYA', 'QTZ', 'DZC01', 'CUNZHI01'],
};

const capabilityBindings = {
    strength: {
        TD01: { mode: 'capability', capability: 'strength', action: 'set', stopAction: 'stop', valueKey: 'value' },
        PJ01: { mode: 'capability', capability: 'strength', action: 'set', stopAction: 'stop', valueKey: 'value' },
        OSR6: { mode: 'capability', capability: 'strength', action: 'set', stopAction: 'stop', valueKey: 'value' },
        CUNZHI01: { mode: 'capability', capability: 'strength', action: 'set', stopAction: 'stop', valueKey: 'value' },
    },
    shock: {
        DIANJI: { mode: 'capability', capability: 'shock', action: 'start', stopAction: 'stop', valueKey: 'voltage' },
        CUNZHI01: { mode: 'capability', capability: 'shock', action: 'start', stopAction: 'stop', valueKey: 'voltage' },
    },
    lock: {
        ZIDONGSUO: { mode: 'operation', operation: 'lock', stopOperation: 'unlock', valueKey: 'open' },
    },
};

const fallbackBindings = {
    'pwm-output': { mode: 'operation', operation: 'start', stopOperation: 'stop', valueKey: 'value' },
    'dc-motor': { mode: 'operation', operation: 'start', stopOperation: 'stop', valueKey: 'value' },
    'servo': { mode: 'operation', operation: 'start', stopOperation: 'stop', valueKey: 'value' },
    'ZIDONGSUO': { mode: 'operation', operation: 'lock', stopOperation: 'unlock', valueKey: 'open' },
};

const genericCapabilityBindings = {
    strength: { mode: 'capability', capability: 'strength', action: 'set', stopAction: 'stop', valueKey: 'value' },
    shock: { mode: 'capability', capability: 'shock', action: 'start', stopAction: 'stop', valueKey: 'voltage' },
};

const nativeStateProfiles = {
    CUNZHI01: {
        capabilityFieldMap: {
            sphincterPressure: ['pressure'],
            tiptoePressure: ['pressure1'],
            strength: ['power'],
            shock: ['shock', 'voltage'],
            reporting: ['report_delay_ms'],
        },
        nativeFieldGroups: [
            {
                key: 'identity',
                name: '设备信息',
                fields: [
                    { key: 'ver', name: '固件版本' },
                    { key: 'device_type', name: '设备类型' },
                ],
            },
            {
                key: 'runtime',
                name: '运行状态',
                fields: [
                    { key: 'battery', name: '电量', unit: '%' },
                    { key: 'sleep_time', name: '休眠时间', unit: 's' },
                    { key: 'delay', name: '延时', unit: 's' },
                    { key: 'safe', name: '安全标志' },
                    { key: 'report_delay_ms', name: '上报间隔', unit: 'ms' },
                ],
            },
            {
                key: 'channels',
                name: '通道与传感',
                fields: [
                    { key: 'power', name: '强度' },
                    { key: 'voltage', name: '电压', unit: 'V' },
                    { key: 'shock', name: '放电状态' },
                    { key: 'pressure', name: '括约压力', unit: 'kPa' },
                    { key: 'pressure1', name: '踮脚压力', unit: 'kPa' },
                ],
            },
            {
                key: 'game',
                name: '原生玩法参数',
                fields: [
                    { key: 'game_mode', name: '玩法模式' },
                    { key: 'game_duration', name: '玩法时长' },
                    { key: 'game_fly_dur', name: '飞行时长' },
                    { key: 'game_e_vol', name: 'E 通道电压' },
                    { key: 'game_e_dur', name: 'E 通道时长' },
                    { key: 'game_p1_thresh', name: '压力阈值 1' },
                    { key: 'game_p2_thresh', name: '压力阈值 2' },
                    { key: 'game_m_dur', name: 'M 通道时长' },
                    { key: 'game_m_power', name: 'M 通道强度' },
                    { key: 'game_m_step', name: 'M 通道步进' },
                    { key: 'game_cooldown', name: '冷却时间' },
                    { key: 'game_kegel_t', name: '凯格尔时间' },
                ],
            },
            {
                key: 'bridge',
                name: '桥接链路',
                fields: [
                    { key: 'transport', name: '传输方式' },
                    { key: 'connection_source', name: '连接来源' },
                    { key: 'ble_name', name: 'BLE 名称' },
                    { key: 'ble_address', name: 'BLE 地址' },
                    { key: 'ble_connected', name: 'BLE 已连接' },
                ],
            },
        ],
    },
};

function deviceIdOf(device) {
    return device && (device.id || device.deviceId);
}

function resolveCapabilityAlias(capability) {
    return capabilityAliases[capability] || capability;
}

function capabilitiesForType(type) {
    return Array.isArray(deviceTypes[type]?.capabilities) ? deviceTypes[type].capabilities.slice() : [];
}

function capabilitiesOf(device) {
    const fromDevice = Array.isArray(device?.capabilities) ? device.capabilities.slice() : [];
    if (fromDevice.length) return Array.from(new Set(fromDevice.map(resolveCapabilityAlias)));
    return capabilitiesForType(device?.type);
}

function findDeviceByCapability(devices, capability) {
    return (Array.isArray(devices) ? devices : []).find(device => matchesCapability(device, capability)) || null;
}

function matchesCapability(device, capability) {
    if (!device) return false;
    const requested = resolveCapabilityAlias(capability);
    const caps = capabilitiesOf(device);
    if (caps.includes(requested) || caps.includes(capability)) return true;
    const types = capabilityTypes[requested] || capabilityTypes[capability] || [];
    return types.includes(device.type);
}

function controllableDevices(devices) {
    return (Array.isArray(devices) ? devices : []).filter(device => {
        const cfg = getDeviceConfig(device.type);
        return cfg && !cfg.sensor && deviceIdOf(device);
    });
}

function inferDirectCapability(requestedCapability, deviceType, prefersVoltage) {
    if (requestedCapability) return resolveCapabilityAlias(requestedCapability);
    if (deviceType === 'DIANJI') return 'shock';
    if (deviceType === 'CUNZHI01') return prefersVoltage ? 'shock' : 'strength';
    if (['TD01', 'PJ01', 'OSR6'].includes(deviceType)) return 'strength';
    if (deviceType === 'ZIDONGSUO') return 'lock';
    return null;
}

function getBindingForCapability(type, capability) {
    const actual = resolveCapabilityAlias(capability);
    return capabilityBindings[actual]?.[type] || null;
}

function capabilityFieldMapForType(type) {
    const entries = Object.entries(nativeStateProfiles[type]?.capabilityFieldMap || {});
    return Object.fromEntries(entries.map(([key, fields]) => [key, Array.isArray(fields) ? fields.slice() : []]));
}

function nativeFieldGroupsForType(type) {
    return (nativeStateProfiles[type]?.nativeFieldGroups || []).map((group) => ({
        ...group,
        fields: Array.isArray(group.fields) ? group.fields.map((field) => ({ ...field })) : [],
    }));
}

function knownStateKeysForType(type) {
    return Array.from(new Set(
        nativeFieldGroupsForType(type).flatMap((group) => group.fields.map((field) => field.key))
    ));
}

function pickKnownStateFields(type, state = {}) {
    const keys = knownStateKeysForType(type);
    return Object.fromEntries(
        keys
            .filter((key) => Object.prototype.hasOwnProperty.call(state, key))
            .map((key) => [key, state[key]])
    );
}

function getDirectCommandBinding({ deviceType, requestedCapability, prefersVoltage = false }) {
    const inferredCapability = inferDirectCapability(requestedCapability, deviceType, prefersVoltage);
    const capabilityBinding = inferredCapability ? getBindingForCapability(deviceType, inferredCapability) : null;
    if (capabilityBinding) {
        return { ...capabilityBinding, requestedCapability: inferredCapability };
    }
    if (inferredCapability && genericCapabilityBindings[inferredCapability]) {
        return { ...genericCapabilityBindings[inferredCapability], requestedCapability: inferredCapability };
    }
    const fallback = fallbackBindings[deviceType];
    if (fallback) return fallback;

    const legacy = getDeviceConfig(deviceType);
    return {
        mode: 'operation',
        operation: legacy.operation,
        stopOperation: legacy.stopOperation,
        valueKey: legacy.paramKey,
    };
}

module.exports.capabilityTypes = capabilityTypes;
module.exports.deviceIdOf = deviceIdOf;
module.exports.deviceTypes = deviceTypes;
module.exports.getDeviceConfig = getDeviceConfig;
module.exports.resolveCapabilityAlias = resolveCapabilityAlias;
module.exports.capabilitiesForType = capabilitiesForType;
module.exports.capabilitiesOf = capabilitiesOf;
module.exports.findDeviceByCapability = findDeviceByCapability;
module.exports.matchesCapability = matchesCapability;
module.exports.controllableDevices = controllableDevices;
module.exports.getDirectCommandBinding = getDirectCommandBinding;
module.exports.getBindingForCapability = getBindingForCapability;
module.exports.capabilityFieldMapForType = capabilityFieldMapForType;
module.exports.nativeFieldGroupsForType = nativeFieldGroupsForType;
module.exports.knownStateKeysForType = knownStateKeysForType;
module.exports.pickKnownStateFields = pickKnownStateFields;
