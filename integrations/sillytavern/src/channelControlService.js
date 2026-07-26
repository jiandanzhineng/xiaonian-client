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

async function stopOutputTarget({ deviceId, deviceType = '', channel } = {}) {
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
        return { ok: true, deviceId, deviceType, channel: normalized, controlPath, result };
    } catch (error) {
        return {
            ok: false,
            deviceId,
            deviceType,
            channel: normalized,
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
    const result = {
        ok: failures.length === 0,
        channels: selected,
        scheduledStops,
        stopped,
        failures,
        discoveryError: discoveryError || null,
    };
    appendAuditLog({
        kind: 'permission-pause',
        ok: result.ok,
        source,
        reason,
        channels: selected,
        stopped: stopped.map(({ deviceId, channel, controlPath, ok, error }) => ({ deviceId, channel, controlPath, ok, error })),
        failures: failures.map(({ deviceId, channel, scope, error }) => ({ deviceId, channel, scope, error })),
    });
    return result;
}

module.exports = {
    normalizedChannels,
    pauseOutputChannels,
    stopOutputTarget,
};
