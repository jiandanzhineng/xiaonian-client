// GET /api/plugins/st-iot-bridge/status - health check
const config = require('../config');

async function handleStatus(req, res) {
    res.json({
        ok: true,
        enabled: config.enabled,
        gatewayUrl: config.gatewayUrl,
        maxValue: config.maxValue,
        maxDurationMs: config.maxDurationMs,
        cooldownMs: config.cooldownMs,
    });
}

module.exports = handleStatus;
