// GET /api/plugins/st-iot-bridge/devices - proxy device list from gateway
const gatewayClient = require('../gatewayClient');

async function handleDevices(req, res) {
    try {
        const devices = await gatewayClient.getDevices();
        res.json({ ok: true, devices });
    } catch (err) {
        res.status(502).json({ ok: false, error: 'Gateway unreachable' });
    }
}

module.exports = handleDevices;
