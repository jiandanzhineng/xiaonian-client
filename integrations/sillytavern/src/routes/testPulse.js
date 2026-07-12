const gatewayClient = require('../gatewayClient');
const config = require('../config');
const cooldown = require('../cooldownManager');
const deviceRegistry = require('../deviceRegistry');

const { requireControlAccess } = require('../auth');
async function handleTestPulse(req, res) {
    if (!requireControlAccess(req, res)) return;
    const body = req.body || {};
    if (body.confirm !== true) {
        return res.status(400).json({ ok: false, error: 'confirm=true required for test pulse' });
    }
    const deviceId = body.deviceId || config.defaultDeviceId;
    if (!deviceId) {
        return res.status(400).json({ ok: false, error: 'No deviceId configured' });
    }
    const deviceType = body.deviceType || 'pwm-output';
    const devConfig = deviceRegistry.getDeviceConfig(deviceType);
    if (devConfig.sensor) {
        return res.status(400).json({ ok: false, error: 'Cannot pulse a sensor-only device' });
    }
    const value = cooldown.clamp(Number(body.value || 10), 0, Math.min(config.maxValue, 10));
    const durationMs = cooldown.clamp(Number(body.durationMs || 200), config.minDurationMs, Math.min(config.maxDurationMs, 500));
    try {
        await gatewayClient.sendCommand(deviceId, devConfig.operation, { [devConfig.paramKey]: value });
        setTimeout(() => {
            gatewayClient.sendCommand(deviceId, devConfig.stopOperation).catch(() => {});
        }, durationMs);
        res.json({ ok: true, deviceId, deviceType, value, durationMs, capped: true });
    } catch (err) {
        res.status(502).json({ ok: false, error: 'Gateway unreachable' });
    }
}

module.exports = handleTestPulse;
