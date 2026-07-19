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
    let deviceType = body.deviceType || target.deviceType || '';
    if (!deviceType) {
        const devices = await gatewayClient.getDevices().catch(() => []);
        const discovered = Array.isArray(devices)
            ? devices.find((device) => deviceRegistry.deviceIdOf(device) === deviceId)
            : null;
        deviceType = discovered?.type || 'pwm-output';
    }
    const devConfig = deviceRegistry.getDeviceConfig(deviceType);
    if (devConfig.sensor) {
        return res.status(400).json({ ok: false, error: 'Cannot pulse a sensor-only device' });
    }
    const requestedValue = body.value ?? body.intensity ?? body.voltage ?? 10;
    const requestedDurationMs = body.durationMs ?? 200;
    const value = cooldown.clamp(Number(requestedValue), 0, Math.min(config.maxValue, 10));
    const durationMs = cooldown.clamp(Number(requestedDurationMs), config.minDurationMs, Math.min(config.maxDurationMs, 500));
    const strengthBinding = deviceRegistry.getBindingForCapability(deviceType, 'strength');

    if (!strengthBinding && (devConfig.capabilities || []).some((capability) => capability === 'shock' || capability === 'lock')) {
        return res.status(400).json({
            ok: false,
            error: 'Low-risk test requires a strength/vibration channel; this device needs an explicit channel-specific test',
        });
    }

    try {
        if (strengthBinding?.mode === 'capability') {
            await gatewayClient.invokeCapabilityAction(
                deviceId,
                strengthBinding.capability,
                strengthBinding.action,
                { [strengthBinding.valueKey]: value },
            );
            setTimeout(() => {
                gatewayClient.invokeCapabilityAction(
                    deviceId,
                    strengthBinding.capability,
                    strengthBinding.stopAction,
                    {},
                ).catch(() => {});
            }, durationMs);
            return res.json({
                ok: true,
                deviceId,
                deviceType,
                resolution: target.resolution,
                controlPath: `${strengthBinding.capability}.${strengthBinding.action}`,
                value,
                durationMs,
                capped: true,
            });
        }

        await gatewayClient.sendCommand(deviceId, devConfig.operation, { [devConfig.paramKey]: value });
        setTimeout(() => {
            gatewayClient.sendCommand(deviceId, devConfig.stopOperation).catch(() => {});
        }, durationMs);
        res.json({ ok: true, deviceId, deviceType, resolution: target.resolution, controlPath: `operation.${devConfig.operation}`, value, durationMs, capped: true });
    } catch (err) {
        res.status(502).json({ ok: false, error: 'Gateway unreachable' });
    }
}

module.exports = handleTestPulse;
