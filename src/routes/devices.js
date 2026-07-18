// GET /api/plugins/st-iot-bridge/devices - proxy device list from gateway
const gatewayClient = require('../gatewayClient');
const deviceRegistry = require('../deviceRegistry');
const { requireControlAccess } = require('../auth');

function reportedOnline(device) {
    if (typeof device?.connected === 'boolean') return device.connected;
    if (typeof device?.online === 'boolean') return device.online;
    return false;
}

function hasBleLink(state = {}) {
    if (typeof state.ble_connected === 'boolean') return state.ble_connected;
    return Boolean(state.ble_name || state.ble_address || state.ble);
}

function inferTransport(device, state = {}) {
    const source = String(state.connection_source || '').trim();
    const transport = String(state.transport || '').trim();
    const lower = `${source} ${transport}`.toLowerCase();

    if (lower.includes('ble')) return 'BLE';
    if (lower.includes('mqtt')) return 'MQTT';
    if (hasBleLink(state)) return 'BLE';
    if (reportedOnline(device)) return 'MQTT/CP';
    return transport || source || '';
}

function summarizeConnection(device, state = {}) {
    const online = reportedOnline(device);
    const bleLinked = hasBleLink(state);
    const transport = inferTransport(device, state);

    if (online && transport === 'BLE') {
        return 'BLE 直连在线';
    }
    if (online && transport) {
        return `${transport} 在线`;
    }
    if (online) {
        return '设备在线';
    }
    if (bleLinked) {
        return '检测到 BLE 桥接记录，但当前设备未标记在线';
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
            const state = device.data || device.properties || device.state || {};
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
                reportedOnline: reportedOnline(device),
                bleLinked: hasBleLink(state),
                transport: inferTransport(device, state),
                source: state.connection_source || state.transport || '',
                summary: summarizeConnection(device, state),
                controlReady: reportedOnline(device),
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
