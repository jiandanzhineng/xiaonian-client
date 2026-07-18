// POST /api/plugins/st-iot-bridge/stop - Emergency stop devices
const gatewayClient = require('../gatewayClient');
const config = require('../config');
const { requireControlAccess } = require('../auth');
const deviceRegistry = require('../deviceRegistry');
const { appendAuditLog } = require('../auditLog');
const { resolveTarget, onlineControllableDevices } = require('../targetResolver');

async function stopOne(deviceId, operation = 'stop') {
    try {
        const result = await gatewayClient.sendCommand(deviceId, operation);
        return { deviceId, operation, ok: true, result };
    } catch (err) {
        return { deviceId, operation, ok: false, error: 'Gateway unreachable' };
    }
}

async function resolveStopOperation(requestedId, requestedType) {
    if (requestedType) {
        const cfg = deviceRegistry.getDeviceConfig(requestedType);
        return cfg.stopOperation || 'stop';
    }

    try {
        const devices = await gatewayClient.getDevices();
        const target = (Array.isArray(devices) ? devices : []).find((device) => deviceRegistry.deviceIdOf(device) === requestedId);
        if (target) {
            const cfg = deviceRegistry.getDeviceConfig(target.type);
            return cfg.stopOperation || 'stop';
        }
    } catch (err) {
        // Fall back to the generic stop operation when the gateway is unavailable.
    }

    return 'stop';
}

async function handleStop(req, res) {
    if (!requireControlAccess(req, res)) return;
    const requestedId = req.body?.deviceId;
    const requestedType = req.body?.deviceType;
    const requestedCapability = req.body?.deviceCapability;

    if (requestedId || requestedType || requestedCapability) {
        const target = await resolveTarget({
            requestedId,
            requestedType,
            requestedCapability,
            getDevices: gatewayClient.getDevices,
        }).catch(() => ({ ok: false, statusCode: 502, error: 'Gateway unreachable' }));
        if (!target.ok) {
            return res.status(target.statusCode || 400).json({ ok: false, error: target.error, candidates: target.candidates || [] });
        }
        const operation = await resolveStopOperation(target.deviceId, requestedType || target.deviceType);
        const single = await stopOne(target.deviceId, operation);
        appendAuditLog({
            kind: 'stop',
            ok: single.ok,
            scope: 'single',
            requestedId,
            requestedType,
            requestedCapability,
            stopped: [single],
            source: req.headers['x-st-source'] || 'api',
        });
        return res.status(single.ok ? 200 : 502).json({ ok: single.ok, stopped: [single] });
    }

    try {
        const devices = await gatewayClient.getDevices();
        const targets = onlineControllableDevices(devices);
        if (!targets.length && config.defaultDeviceId) {
            const fallback = await stopOne(config.defaultDeviceId, 'stop');
            appendAuditLog({
                kind: 'stop',
                ok: fallback.ok,
                scope: 'fallback',
                stopped: [fallback],
                source: req.headers['x-st-source'] || 'api',
            });
            return res.status(fallback.ok ? 200 : 502).json({ ok: fallback.ok, stopped: [fallback], fallback: true });
        }
        const stopped = [];
        for (const device of targets) {
            const cfg = deviceRegistry.getDeviceConfig(device.type);
            const deviceId = deviceRegistry.deviceIdOf(device);
            stopped.push(await stopOne(deviceId, cfg.stopOperation || 'stop'));
        }
        appendAuditLog({
            kind: 'stop',
            ok: stopped.every(item => item.ok),
            scope: 'all',
            stopped,
            source: req.headers['x-st-source'] || 'api',
        });
        res.json({ ok: stopped.every(item => item.ok), stopped });
    } catch (err) {
        if (!config.defaultDeviceId) return res.status(502).json({ ok: false, error: 'Gateway unreachable' });
        const fallback = await stopOne(config.defaultDeviceId, 'stop');
        appendAuditLog({
            kind: 'stop',
            ok: fallback.ok,
            scope: 'fallback',
            stopped: [fallback],
            source: req.headers['x-st-source'] || 'api',
        });
        res.status(fallback.ok ? 200 : 502).json({ ok: fallback.ok, stopped: [fallback], fallback: true });
    }
}

module.exports = handleStop;
