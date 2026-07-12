// GET /api/plugins/st-iot-bridge/devices - proxy device list from gateway
const gatewayClient = require('../gatewayClient');
const { requireControlAccess } = require('../auth');

async function handleDevices(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        const devices = await gatewayClient.getDevices();
        res.json({ ok: true, devices });
    } catch (err) {
        res.status(502).json({ ok: false, error: 'Gateway unreachable' });
    }
}

module.exports = handleDevices;
