const config = require('./config');

function isLocalRequest(req) {
    const ip = req.ip || req.connection?.remoteAddress || req.socket?.remoteAddress || '';
    return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1' || ip === 'localhost';
}

function requireControlAccess(req, res) {
    if (isLocalRequest(req)) return true;
    const expected = config.controlToken;
    const provided = req.headers['x-st-iot-token'] || req.query?.token;
    if (expected && provided === expected) return true;
    res.status(403).json({ ok: false, error: 'Control access denied' });
    return false;
}

module.exports = { requireControlAccess, isLocalRequest };
