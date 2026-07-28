// POST /api/plugins/st-iot-bridge/stop - Emergency stop devices
const gatewayClient = require('../gatewayClient');
const config = require('../config');
const { requireControlAccess } = require('../auth');
const deviceRegistry = require('../deviceRegistry');
const { resolveTarget } = require('../targetResolver');
const { appendAuditLog } = require('../auditLog');
const outputScheduler = require('../outputScheduler');

async function stopOne(deviceId, { operation = 'stop', capability = '', verified = true } = {}) {
    outputScheduler.cancelDeviceStops(deviceId);
    try {
        if (verified) {
            const result = await gatewayClient.stopDeviceOutput({
                deviceId,
                capability,
                source: 'sillytavern-stop',
                note: '酒馆停止操作并确认归零',
            });
            return {
                deviceId,
                operation: capability ? `${capability}.stop` : 'all.stop',
                capability,
                ok: true,
                confirmed: true,
                verification: 'device-readback',
                result,
            };
        }
        const result = await gatewayClient.sendCommand(deviceId, operation);
        return { deviceId, operation, capability, ok: true, confirmed: false, verification: 'gateway-response', result };
    } catch (err) {
        return { deviceId, operation, capability, ok: false, error: err?.message || 'Gateway unreachable' };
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
            allowOffline: true,
        }).catch(() => ({ ok: false, statusCode: 502, error: 'Gateway unreachable' }));
        if (!target.ok) {
            return res.status(target.statusCode || 400).json({ ok: false, code: target.code || '', error: target.error, candidates: target.candidates || [] });
        }
        const targetType = requestedType || target.deviceType || '';
        const operation = await resolveStopOperation(target.deviceId, targetType);
        const normalizedCapability = deviceRegistry.resolveCapabilityAlias(requestedCapability || '');
        const verified = normalizedCapability !== 'lock' && targetType !== 'ZIDONGSUO' && operation !== 'unlock';
        const single = await stopOne(target.deviceId, {
            operation,
            capability: ['strength', 'shock'].includes(normalizedCapability) ? normalizedCapability : '',
            verified,
        });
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

    outputScheduler.cancelAllStops();
    try {
        const devices = await gatewayClient.getDevices();
        const targets = deviceRegistry.controllableDevices(devices);
        if (!targets.length && config.defaultDeviceId) {
            const fallback = await stopOne(config.defaultDeviceId);
            return res.status(fallback.ok ? 200 : 502).json({ ok: fallback.ok, stopped: [fallback], fallback: true });
        }
        if (!targets.length) {
            const error = 'No controllable devices available to confirm stop';
            appendAuditLog({
                kind: 'stop',
                ok: false,
                scope: 'all',
                stopped: [],
                error,
                source: req.headers['x-st-source'] || 'api',
            });
            return res.status(502).json({ ok: false, error, stopped: [] });
        }
        const stopped = [];
        for (const device of targets) {
            const cfg = deviceRegistry.getDeviceConfig(device.type);
            const deviceId = deviceRegistry.deviceIdOf(device);
            const lockOnly = device.type === 'ZIDONGSUO';
            stopped.push(await stopOne(deviceId, {
                operation: cfg.stopOperation || 'stop',
                verified: !lockOnly,
            }));
        }
        appendAuditLog({
            kind: 'stop',
            ok: stopped.every(item => item.ok),
            scope: 'all',
            stopped,
            source: req.headers['x-st-source'] || 'api',
        });
        const ok = stopped.every(item => item.ok);
        res.status(ok ? 200 : 502).json({ ok, stopped });
    } catch (err) {
        if (!config.defaultDeviceId) return res.status(502).json({ ok: false, error: 'Gateway unreachable' });
        const fallback = await stopOne(config.defaultDeviceId);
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
