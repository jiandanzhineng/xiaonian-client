const gatewayClient = require('../gatewayClient');
const config = require('../config');
const cooldown = require('../cooldownManager');
const deviceRegistry = require('../deviceRegistry');
const { resolveTarget } = require('../targetResolver');

const { requireControlAccess } = require('../auth');
async function handleTestPulse(req, res) {
    if (!requireControlAccess(req, res)) return;
    const body = req.body || {};
    if (body.confirm !== true) {
        return res.status(400).json({ ok: false, error: 'confirm=true required for test pulse' });
    }
    const target = await resolveTarget({
        requestedId: body.deviceId,
        requestedType: body.deviceType,
        getDevices: gatewayClient.getDevices,
    }).catch(() => ({ ok: false, statusCode: 502, error: 'Gateway unreachable' }));
    if (!target.ok) {
        return res.status(target.statusCode || 400).json({ ok: false, error: target.error, candidates: target.candidates || [] });
    }
    const deviceId = target.deviceId;
    const deviceType = body.deviceType || target.deviceType || 'pwm-output';
    const devConfig = deviceRegistry.getDeviceConfig(deviceType);
    if (devConfig.sensor) {
        return res.status(400).json({ ok: false, error: 'Cannot pulse a sensor-only device' });
    }
    const requestedValue = body.value ?? body.intensity ?? body.voltage ?? 10;
    const requestedDurationMs = body.durationMs ?? 200;
    const value = cooldown.clamp(Number(requestedValue), 0, Math.min(config.maxValue, 10));
    const durationMs = cooldown.clamp(Number(requestedDurationMs), config.minDurationMs, Math.min(config.maxDurationMs, 500));
    try {
        await gatewayClient.sendCommand(deviceId, devConfig.operation, { [devConfig.paramKey]: value });
        setTimeout(() => {
            gatewayClient.sendCommand(deviceId, devConfig.stopOperation).catch(() => {});
        }, durationMs);
        res.json({ ok: true, deviceId, deviceType, resolution: target.resolution, value, durationMs, capped: true });
    } catch (err) {
        res.status(502).json({ ok: false, error: 'Gateway unreachable' });
    }
}

module.exports = handleTestPulse;
