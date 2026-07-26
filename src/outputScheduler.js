const { appendAuditLog } = require('./auditLog');

const pendingStops = new Map();
let sequence = 0;

function stopKey(deviceId, channel) {
    return `${String(deviceId || '')}\u0000${String(channel || 'default')}`;
}

function cancelStop(deviceId, channel) {
    const key = stopKey(deviceId, channel);
    const pending = pendingStops.get(key);
    if (!pending) return false;
    clearTimeout(pending.timer);
    pendingStops.delete(key);
    return true;
}

function cancelDeviceStops(deviceId) {
    let cancelled = 0;
    for (const pending of [...pendingStops.values()]) {
        if (pending.deviceId !== deviceId) continue;
        clearTimeout(pending.timer);
        pendingStops.delete(pending.key);
        cancelled += 1;
    }
    return cancelled;
}

function cancelAllStops() {
    const count = pendingStops.size;
    for (const pending of pendingStops.values()) clearTimeout(pending.timer);
    pendingStops.clear();
    return count;
}

async function executeStop(pending, trigger) {
    try {
        const result = await pending.stop();
        appendAuditLog({
            kind: 'auto-stop',
            ok: true,
            deviceId: pending.deviceId,
            channel: pending.channel,
            trigger,
            scheduledAt: pending.scheduledAt,
            dueAt: pending.dueAt,
            ...pending.audit,
        });
        return { ok: true, deviceId: pending.deviceId, channel: pending.channel, result };
    } catch (error) {
        appendAuditLog({
            kind: 'auto-stop',
            ok: false,
            deviceId: pending.deviceId,
            channel: pending.channel,
            trigger,
            scheduledAt: pending.scheduledAt,
            dueAt: pending.dueAt,
            ...pending.audit,
            error: error?.message || 'Gateway unreachable',
        });
        return { ok: false, deviceId: pending.deviceId, channel: pending.channel, error: error?.message || 'Gateway unreachable' };
    }
}

function scheduleStop({ deviceId, channel = 'default', durationMs, stop, audit = {} }) {
    if (!deviceId || typeof stop !== 'function') throw new TypeError('deviceId and stop are required');
    const delay = Math.max(0, Math.round(Number(durationMs) || 0));
    const key = stopKey(deviceId, channel);
    cancelStop(deviceId, channel);

    if (delay === 0) return null;

    const scheduledAt = new Date().toISOString();
    const dueAt = new Date(Date.now() + delay).toISOString();
    const pending = {
        id: ++sequence,
        key,
        deviceId,
        channel,
        scheduledAt,
        dueAt,
        stop,
        audit: { ...audit },
        timer: null,
    };

    pending.timer = setTimeout(async () => {
        if (pendingStops.get(key)?.id !== pending.id) return;
        pendingStops.delete(key);
        await executeStop(pending, 'timer');
    }, delay);
    if (typeof pending.timer.unref === 'function') pending.timer.unref();
    pendingStops.set(key, pending);
    return { deviceId, channel, durationMs: delay, scheduledAt, dueAt };
}

async function flushPendingStops(reason = 'shutdown') {
    const records = [...pendingStops.values()];
    pendingStops.clear();
    for (const pending of records) clearTimeout(pending.timer);
    return Promise.all(records.map((pending) => executeStop(pending, reason)));
}

async function flushChannelStops(channels = [], reason = 'channel-pause') {
    const selected = new Set((Array.isArray(channels) ? channels : [channels]).map((value) => String(value || '')));
    const records = [...pendingStops.values()].filter((pending) => selected.has(pending.channel));
    for (const pending of records) {
        pendingStops.delete(pending.key);
        clearTimeout(pending.timer);
    }
    return Promise.all(records.map((pending) => executeStop(pending, reason)));
}

function pendingStopCount() {
    return pendingStops.size;
}

module.exports = {
    scheduleStop,
    cancelStop,
    cancelDeviceStops,
    cancelAllStops,
    flushPendingStops,
    flushChannelStops,
    pendingStopCount,
};
