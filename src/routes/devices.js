// GET /api/plugins/st-iot-bridge/devices - proxy device list from gateway
const gatewayClient = require('../gatewayClient');
const deviceRegistry = require('../deviceRegistry');
const { requireControlAccess } = require('../auth');
const { connectionFacts, deviceState } = require('../deviceUtils');

function summarizeConnection(facts) {
    if (facts.reportedOnline && facts.transportCode === 'ble') {
        return 'BLE 直连在线';
    }
    if (facts.reportedOnline && facts.transportLabel) {
        return `${facts.transportLabel} 在线`;
    }
    if (facts.reportedOnline) {
        return '设备在线';
    }
    if (facts.bleLinked) {
        return '检测到 BLE 桥接记录，但当前设备未标记在线';
    }
    if (facts.onlineState === 'unknown') {
        return '网关已发现设备，但未上报在线状态';
    }
    return '离线';
}

async function handleDevices(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        const devices = await gatewayClient.getDevices();
        const types = Array.from(new Set((Array.isArray(devices) ? devices : []).map(device => device.type).filter(Boolean)));
        const typeConfigs = new Map(await Promise.all(types.map(async (type) => {
            const config = await gatewayClient.getDeviceTypeConfig(type).catch(() => null);
            return [type, config];
        })));

        const enriched = (Array.isArray(devices) ? devices : []).map((device) => {
            const type = device.type || device.deviceType || '';
            const typeConfig = typeConfigs.get(type);
            const state = deviceState(device);
            const facts = connectionFacts(device, state);
            const stateKeys = Object.keys(state);
            const capabilities = Array.isArray(device.capabilities) && device.capabilities.length
                ? device.capabilities
                : (typeConfig?.capabilities || deviceRegistry.capabilitiesForType(type));
            const capabilityFieldMap = deviceRegistry.capabilityFieldMapForType(type);
            const nativeFieldGroups = deviceRegistry.nativeFieldGroupsForType(type);
            const knownStateKeys = deviceRegistry.knownStateKeysForType(type);
            const nativeState = knownStateKeys.length ? deviceRegistry.pickKnownStateFields(type, state) : {};
            const extraState = knownStateKeys.length
                ? Object.fromEntries(Object.entries(state).filter(([key]) => !knownStateKeys.includes(key)))
                : {};
            const connection = {
                reportedOnline: facts.reportedOnline,
                onlineState: facts.onlineState,
                bleLinked: facts.bleLinked,
                transport: facts.transportLabel,
                transportCode: facts.transportCode,
                transportSource: facts.transportSource,
                source: state.connection_source || state.transport || '',
                summary: summarizeConnection(facts),
                controlReady: facts.reportedOnline,
            };

            return {
                ...device,
                type,
                typeName: typeConfig?.name || type,
                data: state,
                state,
                stateKeys,
                capabilities,
                bridgeCapabilities: Array.from(new Set([
                    ...capabilities,
                    ...(capabilities.includes('strength') ? ['vibe'] : []),
                ])),
                capabilityConfig: typeConfig?.capabilityConfig || {},
                capabilityFieldMap,
                operations: typeConfig?.operations || [],
                monitorData: typeConfig?.monitorData || [],
                nativeFieldGroups,
                nativeState,
                extraState,
                connection,
            };
        });

        res.json({ ok: true, devices: enriched });
    } catch (err) {
        res.status(502).json({ ok: false, error: 'Gateway unreachable' });
    }
}

module.exports = handleDevices;
