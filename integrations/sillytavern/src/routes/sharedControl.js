const gatewayClient = require('../gatewayClient');
const { requireControlAccess } = require('../auth');

function normalizeError(err) {
    return {
        statusCode: err?.statusCode || 502,
        message: err?.message || 'Gateway unreachable',
    };
}

async function handleSharedControlStatus(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        const result = await gatewayClient.getControllerHubStatus();
        res.json(result);
    } catch (err) {
        const error = normalizeError(err);
        res.status(error.statusCode).json({ ok: false, error: error.message });
    }
}

async function handleSharedControlClaim(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        const result = await gatewayClient.claimController({
            detail: req.body?.detail || 'sillytavern-hud-claim',
            deviceId: req.body?.deviceId || '',
        });
        res.json(result);
    } catch (err) {
        const error = normalizeError(err);
        res.status(error.statusCode).json({ ok: false, error: error.message });
    }
}

async function handleSharedControlRelease(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        const result = await gatewayClient.releaseController();
        res.json(result);
    } catch (err) {
        const error = normalizeError(err);
        res.status(error.statusCode).json({ ok: false, error: error.message });
    }
}

module.exports = {
    handleSharedControlStatus,
    handleSharedControlClaim,
    handleSharedControlRelease,
};
