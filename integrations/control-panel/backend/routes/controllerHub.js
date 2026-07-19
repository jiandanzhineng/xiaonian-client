const express = require('express');
const router = express.Router();
const controllerHubService = require('../services/controllerHubService');
const { sendError } = require('../utils/http');

router.get('/status', (req, res) => {
  try {
    res.json(controllerHubService.getStatus(req));
  } catch (error) {
    sendError(res, 'CONTROLLER_HUB_STATUS_FAILED', error?.message || String(error), 500);
  }
});

router.post('/claim', (req, res) => {
  try {
    const record = controllerHubService.noteActivity(req, {
      action: 'manual-claim',
      detail: String(req.body?.detail || 'manual-claim'),
      deviceId: String(req.body?.deviceId || ''),
      clientId: req.body?.clientId,
      channel: req.body?.channel,
      label: req.body?.label,
    });
    res.json({ ok: true, record, status: controllerHubService.getStatus(req) });
  } catch (error) {
    sendError(res, 'CONTROLLER_HUB_CLAIM_FAILED', error?.message || String(error), 500);
  }
});

router.post('/release', (req, res) => {
  try {
    const result = controllerHubService.releaseClient(req, {
      clientId: req.body?.clientId,
      channel: req.body?.channel,
      label: req.body?.label,
      deviceId: req.body?.deviceId,
    });
    res.json({ ok: true, ...result, status: controllerHubService.getStatus(req) });
  } catch (error) {
    sendError(res, 'CONTROLLER_HUB_RELEASE_FAILED', error?.message || String(error), 500);
  }
});

module.exports = router;
