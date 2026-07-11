// POST /api/plugins/st-iot-bridge/stop - Emergency stop all devices
const gatewayClient = require('../gatewayClient');
const config = require('../config');
const cooldown = require('../cooldownManager');

async function handleStop(req, res) {
    try {
        await gatewayClient.sendCommand(
            req.body?.deviceId || config.defaultDeviceId,
            'stop'
        );
        res.json({ ok: true, message: 'All devices stopped' });
    } catch (err) {
        res.status(502).json({ ok: false, error: 'Gateway unreachable' });
    }
}

module.exports = handleStop;
