// Proxy routes for BLE -> Wi-Fi -> MQTT device provisioning (control-panel /api/provision/*)
const gatewayClient = require('../gatewayClient');
const { requireControlAccess } = require('../auth');

function errorStatus(error) {
    switch (error?.statusCode) {
        case undefined:
        case null:
            break;
        default:
            return error.statusCode;
    }
    return 502;
}

function sendGatewayError(res, error, fallback) {
    const status = errorStatus(error);
    res.status(status).json({
        ok: false,
        error: error?.message || fallback,
        code: error?.responseBody?.error?.code || error?.responseBody?.code || undefined,
    });
}

async function handleContext(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.getProvisionContext()) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleScanDevices(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        const { deviceId, scanTimeout, force } = req.query;
        res.json({ ok: true, ...(await gatewayClient.scanProvisionDevices({ deviceId, scanTimeout, force })) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleListSessions(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.listProvisionSessions()) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleCreateSession(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.status(201).json({ ok: true, ...(await gatewayClient.createProvisionSession(req.body || {})) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleGetSession(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.getProvisionSession(req.params.sessionId)) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleDeleteSession(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.removeProvisionSession(req.params.sessionId)) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleUpdateWifi(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.updateProvisionWifi(req.params.sessionId, req.body || {})) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleConnect(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.connectProvisionWifi(req.params.sessionId, req.body || {})) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleUpdateBroker(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.updateProvisionBroker(req.params.sessionId, req.body || {})) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleApply(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.applyProvisionSession(req.params.sessionId)) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleCheckMqttSession(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.checkProvisionSessionMqtt(req.params.sessionId)) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

async function handleCheckMqttForDevice(req, res) {
    if (!requireControlAccess(req, res)) return;
    try {
        res.json({ ok: true, ...(await gatewayClient.checkProvisionMqttForDevice(req.body || {})) });
    } catch (error) {
        sendGatewayError(res, error, 'Gateway unreachable');
    }
}

module.exports = {
    handleContext,
    handleScanDevices,
    handleListSessions,
    handleCreateSession,
    handleGetSession,
    handleDeleteSession,
    handleUpdateWifi,
    handleConnect,
    handleUpdateBroker,
    handleApply,
    handleCheckMqttSession,
    handleCheckMqttForDevice,
};
