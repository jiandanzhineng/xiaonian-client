const { handleCommand } = require('./command');

async function handleShock(req, res) {
    const body = req.body || {};
    req.body = {
        ...body,
        deviceCapability: body.deviceCapability || 'shock',
        value: body.value ?? body.intensity ?? body.voltage,
        durationMs: body.durationMs,
    };

    return handleCommand(req, res);
}

module.exports = { handleShock };
