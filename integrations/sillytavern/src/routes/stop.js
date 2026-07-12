// POST /api/plugins/st-iot-bridge/stop - Emergency stop devices
const gatewayClient = require('../gatewayClient');
const config = require('../config');
const { requireControlAccess } = require('../auth');
const deviceRegistry = require('../deviceRegistry');

async function stopOne(deviceId, operation = 'stop') {
    try {
        const result = await gatewayClient.sendCommand(deviceId, operation);
        return { deviceId, operation, ok: true, result };
    } catch (err) {
        return { deviceId, operation, ok: false, error: 'Gateway unreachable' };
    }
}

async function handleStop(req, res) {
    if (!requireControlAccess(req, res)) return;
    const requestedId = req.body?.deviceId;
    if (requestedId) {
        const single = await stopOne(requestedId, 'stop');
        return res.status(single.ok ? 200 : 502).json({ ok: single.ok, stopped: [single] });
    }

    try {
        const devices = await gatewayClient.getDevices();
        const targets = deviceRegistry.controllableDevices(devices);
        if (!targets.length && config.defaultDeviceId) {
            const fallback = await stopOne(config.defaultDeviceId, 'stop');
            return res.status(fallback.ok ? 200 : 502).json({ ok: fallback.ok, stopped: [fallback], fallback: true });
        }
        const stopped = [];
        for (const device of targets) {
            const cfg = deviceRegistry.getDeviceConfig(device.type);
            const deviceId = deviceRegistry.deviceIdOf(device);
            stopped.push(await stopOne(deviceId, cfg.stopOperation || 'stop'));
        }
        res.json({ ok: stopped.every(item => item.ok), stopped });
    } catch (err) {
        if (!config.defaultDeviceId) return res.status(502).json({ ok: false, error: 'Gateway unreachable' });
        const fallback = await stopOne(config.defaultDeviceId, 'stop');
        res.status(fallback.ok ? 200 : 502).json({ ok: fallback.ok, stopped: [fallback], fallback: true });
    }
}

module.exports = handleStop;
