const express = require('express');

const provisionService = require('../services/provisionService');
const { sendError } = require('../utils/http');

const router = express.Router();

function errorStatus(error) {
  switch (error?.code) {
    case 'PROVISION_INVALID_INPUT':
    case 'PROVISION_NOT_READY':
      return 400;
    case 'PROVISION_SESSION_NOT_FOUND':
    case 'PROVISION_MQTT_TARGET_NOT_FOUND':
      return 404;
    case 'PROVISION_FIRMWARE_BROKER_CONFIG_REQUIRED':
    case 'PROVISION_IN_PROGRESS':
    case 'PROVISION_BLE_IDENTITY_AMBIGUOUS':
    case 'PROVISION_MQTT_IDENTITY_AMBIGUOUS':
    case 'PROVISION_MQTT_IDENTITY_CONFIRMATION_REQUIRED':
    case 'PROVISION_MQTT_TARGET_INCOMPATIBLE':
    case 'PROVISION_DEVICE_IDENTITY_REQUIRED':
      return 409;
    case 'PROVISION_PLATFORM_NOT_SUPPORTED':
    case 'BLE_SCAN_NOT_SUPPORTED':
      return 501;
    case 'PROVISION_BLUFI_FAILED':
    case 'BLE_SCAN_FAILED':
      return 502;
    case 'PROVISION_RUNTIME_NOT_READY':
    case 'PROVISION_BLE_RECOVERY_FAILED':
    case 'PROVISION_MQTT_CONNECTION_CHANGED':
    case 'PROVISION_MQTT_DISCOVERY_UNAVAILABLE':
      return 503;
    case 'PROVISION_MQTT_NOT_OBSERVED':
      return 504;
    default:
      return error?.status || 500;
  }
}

router.get('/context', async (req, res) => {
  try {
    res.json(await provisionService.getContext());
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_CONTEXT_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.get('/devices', async (req, res) => {
  try {
    const scanTimeout = req.query.scanTimeout ?? req.query.timeout;
    res.json(await provisionService.scanDevices({
      deviceId: req.query.deviceId,
      scanTimeout,
      force: req.query.force,
    }));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_SCAN_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.get('/sessions', (req, res) => {
  try {
    const items = provisionService.listSessions();
    res.json({ total: items.length, items });
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_SESSIONS_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.post('/sessions', (req, res) => {
  try {
    res.status(201).json(provisionService.createSession(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_SESSION_CREATE_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.get('/sessions/:sessionId', (req, res) => {
  try {
    res.json(provisionService.getSession(req.params.sessionId));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_SESSION_DETAIL_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.post('/check-mqtt', async (req, res) => {
  try {
    res.json(await provisionService.checkMqttForDevice(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_MQTT_CHECK_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.post('/sessions/:sessionId/wifi', (req, res) => {
  try {
    res.json(provisionService.updateWifi(req.params.sessionId, req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_WIFI_UPDATE_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.post('/sessions/:sessionId/mqtt-target', (req, res) => {
  try {
    res.json(provisionService.updateMqttTarget(req.params.sessionId, req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_MQTT_TARGET_UPDATE_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.post('/sessions/:sessionId/connect', async (req, res) => {
  try {
    res.json(await provisionService.connectWifiAndWaitForMqtt(req.params.sessionId, req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_CONNECT_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.post('/sessions/:sessionId/broker', (req, res) => {
  try {
    res.json(provisionService.updateBroker(req.params.sessionId, req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_BROKER_UPDATE_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.post('/sessions/:sessionId/apply', async (req, res) => {
  try {
    res.json(await provisionService.applySession(req.params.sessionId));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_APPLY_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.post('/sessions/:sessionId/check-mqtt', async (req, res) => {
  try {
    res.json(await provisionService.checkMqttOnline(req.params.sessionId, req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_MQTT_CHECK_FAILED', error?.message || String(error), errorStatus(error));
  }
});

router.delete('/sessions/:sessionId', (req, res) => {
  try {
    res.json(provisionService.removeSession(req.params.sessionId));
  } catch (error) {
    sendError(res, error?.code || 'PROVISION_SESSION_DELETE_FAILED', error?.message || String(error), errorStatus(error));
  }
});

module.exports = router;
