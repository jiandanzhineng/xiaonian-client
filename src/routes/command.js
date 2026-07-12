// POST /api/plugins/st-iot-bridge/command
// Receives function tool calls from LLM, validates, forwards to gateway
const gatewayClient = require('../gatewayClient');
const cooldown = require('../cooldownManager');
const deviceRegistry = require('../deviceRegistry');
const config = require('../config');

const { requireControlAccess } = require('../auth');
async function handleCommand(req, res) {
    if (!requireControlAccess(req, res)) return;
    if (!config.enabled) {
        return res.status(403).json({ ok: false, error: 'Bridge disabled' });
    }

    const cd = cooldown.checkCooldown();
    if (!cd.allowed) {
        return res.status(429).json({ ok: false, error: 'Cooldown active', remainingMs: cd.remainingMs });
    }

    const { deviceId, deviceType, value, durationMs } = req.body || {};
    const targetId = deviceId || config.defaultDeviceId;
    if (!targetId) {
        return res.status(400).json({ ok: false, error: 'No deviceId configured' });
    }

    const validated = cooldown.validateParams(value || 0, durationMs || config.minDurationMs);
    const devConfig = deviceRegistry.getDeviceConfig(deviceType || 'pwm-output');

    try {
        const result = await gatewayClient.sendCommand(
            targetId,
            devConfig.operation,
            { [devConfig.paramKey]: validated.value }
        );

        if (validated.durationMs > 0) {
            const stopId = targetId;
            const stopOp = devConfig.stopOperation;
            setTimeout(() => {
                gatewayClient.sendCommand(stopId, stopOp).catch(() => {});
            }, validated.durationMs);
        }

        cooldown.recordTrigger();
        
        // Audit log
        const logEntry = {
            ts: new Date().toISOString(),
            deviceId: targetId,
            deviceType: deviceType || 'pwm-output',
            value: validated.value,
            durationMs: validated.durationMs,
            wasClamped: validated.wasClamped,
            source: req.headers['x-st-source'] || 'api',
        };
        console.log('[st-iot-bridge]', JSON.stringify(logEntry));
        
        res.json({
            ok: true,
            deviceId: targetId,
            value: validated.value,
            durationMs: validated.durationMs,
            wasClamped: validated.wasClamped,
        });
    } catch (err) {
        res.status(502).json({ ok: false, error: 'Gateway unreachable' });
    }
}

module.exports = { handleCommand };
