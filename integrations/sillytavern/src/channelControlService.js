const config = require('./config');
const gatewayClient = require('./gatewayClient');
const deviceRegistry = require('./deviceRegistry');
const outputScheduler = require('./outputScheduler');
const { appendAuditLog } = require('./auditLog');
const { invalidateOutputPermits, normalizeChannel } = require('./channelPermissions');

function normalizedChannels(values = []) {
    return Array.from(new Set((Array.isArray(values) ? values : [values])
        .map(normalizeChannel)
        .filter(Boolean)));
}

function reportedOnlineOf(device = {}) {
    const candidates = [
        device.connected,
        device.online,
        device.connection?.reportedOnline,
        device.connection?.online,
        device.data?.ble_connected,
        device.properties?.ble_connected,
    ];
    return candidates.find(value => typeof value === 'boolean') ?? null;
}

function summarizePauseOutcome(attempts = [], failures = []) {
    const unconfirmed = new Map();
    for (const item of failures) {
        if (!item?.deviceId) continue;
        const current = unconfirmed.get(item.deviceId);
        unconfirmed.set(item.deviceId, {
            reportedOnline: current?.reportedOnline ?? item.reportedOnline ?? null,
        });
    }

    const confirmed = new Set((Array.isArray(attempts) ? attempts : [])
        .filter(item => item?.ok && item.deviceId && !unconfirmed.has(item.deviceId))
        .map(item => item.deviceId));
    const unconfirmedStates = Array.from(unconfirmed.values());
    const discoveryUnconfirmedCount = failures.filter(item => !item?.deviceId).length;

    return {
        confirmedDeviceCount: confirmed.size,
        unconfirmedDeviceCount: unconfirmed.size + discoveryUnconfirmedCount,
        offlineUnconfirmedDeviceCount: unconfirmedStates.filter(item => item.reportedOnline === false).length,
        onlineUnconfirmedDeviceCount: unconfirmedStates.filter(item => item.reportedOnline === true).length,
        unknownUnconfirmedDeviceCount: unconfirmedStates.filter(item => item.reportedOnline === null).length
            + discoveryUnconfirmedCount,
    };
}

async function stopOutputTarget({ deviceId, deviceType = '', channel, reportedOnline = null } = {}) {
    const normalized = normalizeChannel(channel);
    if (!deviceId || !normalized) {
        return { ok: false, deviceId: deviceId || '', channel: normalized, error: 'Output target is incomplete' };
    }

    outputScheduler.cancelStop(deviceId, normalized);

    try {
        const result = await gatewayClient.stopDeviceOutput({
            deviceId,
            capability: normalized,
            source: 'sillytavern',
            note: '酒馆控制权限关闭并确认归零',
        });
        const controlPath = 'device-spirit.stop';
        return { ok: true, deviceId, deviceType, channel: normalized, reportedOnline, controlPath, result };
    } catch (error) {
        return {
            ok: false,
            deviceId,
            deviceType,
            channel: normalized,
            reportedOnline,
            error: error?.message || 'Gateway unreachable',
        };
    }
}

async function pauseOutputChannels(channels, { source = 'settings', reason = 'permission-pause' } = {}) {
    const selected = normalizedChannels(channels);
    invalidateOutputPermits(selected);

    const scheduledStops = await outputScheduler.flushChannelStops(selected, reason);
    const stopped = [];
    let discoveryError = '';

    try {
        const devices = await gatewayClient.getDevices();
        const targets = deviceRegistry.controllableDevices(devices);
        for (const device of targets) {
            for (const channel of selected) {
                if (!deviceRegistry.matchesCapability(device, channel)) continue;
                stopped.push(await stopOutputTarget({
                    deviceId: deviceRegistry.deviceIdOf(device),
                    deviceType: device.type || '',
                    channel,
                    reportedOnline: reportedOnlineOf(device),
                }));
            }
        }
        if (!targets.length && config.defaultDeviceId) {
            for (const channel of selected) {
                stopped.push(await stopOutputTarget({ deviceId: config.defaultDeviceId, channel }));
            }
        }
        if (!targets.length && !config.defaultDeviceId) {
            discoveryError = 'No controllable devices available to confirm stop';
        }
    } catch (error) {
        discoveryError = error?.message || 'Gateway unreachable';
        if (config.defaultDeviceId) {
            for (const channel of selected) {
                stopped.push(await stopOutputTarget({
                    deviceId: config.defaultDeviceId,
                    channel,
                }));
            }
        }
    }

    const successfulStopKeys = new Set([...scheduledStops, ...stopped]
        .filter((item) => item.ok)
        .map((item) => `${item.deviceId}\u0000${item.channel}`));
    const failures = [...scheduledStops, ...stopped].filter((item) => (
        !item.ok && !successfulStopKeys.has(`${item.deviceId}\u0000${item.channel}`)
    ));
    if (discoveryError && !config.defaultDeviceId) {
        failures.push({ ok: false, scope: 'discovery', error: discoveryError });
    }
    const attempts = [...scheduledStops, ...stopped];
    const result = {
        ok: failures.length === 0,
        channels: selected,
        scheduledStops,
        stopped,
        failures,
        summary: summarizePauseOutcome(attempts, failures),
        discoveryError: discoveryError || null,
    };
    appendAuditLog({
        kind: 'permission-pause',
        ok: result.ok,
        source,
        reason,
        channels: selected,
        stopped: stopped.map(({ deviceId, channel, reportedOnline, controlPath, ok, error }) => ({ deviceId, channel, reportedOnline, controlPath, ok, error })),
        failures: failures.map(({ deviceId, channel, reportedOnline, scope, error }) => ({ deviceId, channel, reportedOnline, scope, error })),
        summary: result.summary,
    });
    return result;
}

module.exports = {
    normalizedChannels,
    pauseOutputChannels,
    reportedOnlineOf,
    summarizePauseOutcome,
    stopOutputTarget,
};
