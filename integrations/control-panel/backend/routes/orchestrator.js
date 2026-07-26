'use strict';

const express = require('express');

const deviceService = require('../services/deviceService');
const orchestrator = require('../services/multiDeviceOrchestratorService');
const { sendError } = require('../utils/http');

const router = express.Router();

function statusOf(error, fallback = 500) {
  return error?.status || fallback;
}

router.post('/plan', (req, res) => {
  try {
    const body = req.body || {};
    const devices = Array.isArray(body.context?.devices) ? body.context.devices : deviceService.listDevicesForApi();
    const plan = orchestrator.planIntent(body.intent || body, {
      ...(body.context || {}),
      devices,
    });
    res.json(plan);
  } catch (error) {
    sendError(res, error?.code || 'ORCHESTRATOR_PLAN_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/execute', async (req, res) => {
  try {
    const body = req.body || {};
    if (body.confirm !== orchestrator.EXECUTE_CONFIRMATION) {
      return sendError(
        res,
        'ORCHESTRATOR_EXECUTE_CONFIRMATION_REQUIRED',
        `真实输出需要 confirm="${orchestrator.EXECUTE_CONFIRMATION}"。默认只预演，避免误触发真机。`,
        428,
      );
    }
    const devices = Array.isArray(body.context?.devices) ? body.context.devices : deviceService.listDevicesForApi();
    const context = {
      ...(body.context || {}),
      devices,
    };
    const result = await orchestrator.executeIntent(body.intent || body, context);
    res.json(result);
  } catch (error) {
    sendError(res, error?.code || 'ORCHESTRATOR_EXECUTE_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

module.exports = router;
