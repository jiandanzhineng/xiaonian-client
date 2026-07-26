'use strict';

const express = require('express');

const deviceService = require('../services/deviceService');
const gameAdapterService = require('../services/gameAdapterService');
const { sendError } = require('../utils/http');

const router = express.Router();

function statusOf(error, fallback = 500) {
  return error?.status || fallback;
}

router.get('/catalog', (req, res) => {
  try {
    res.json({ ok: true, adapters: gameAdapterService.getCatalog() });
  } catch (error) {
    sendError(res, error?.code || 'GAME_ADAPTER_CATALOG_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/schema', (req, res) => {
  try {
    res.json({ ok: true, schema: gameAdapterService.getSchema() });
  } catch (error) {
    sendError(res, error?.code || 'GAME_ADAPTER_SCHEMA_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/summary', (req, res) => {
  try {
    res.json(gameAdapterService.summarizeCatalog());
  } catch (error) {
    sendError(res, error?.code || 'GAME_ADAPTER_SUMMARY_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/events/plan', (req, res) => {
  try {
    const body = req.body || {};
    const context = {
      ...(body.context || {}),
      devices: Array.isArray(body.context?.devices) ? body.context.devices : deviceService.listDevicesForApi(),
    };
    res.json(gameAdapterService.planGameEvent(body.event || body, context));
  } catch (error) {
    sendError(res, error?.code || 'GAME_EVENT_PLAN_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

module.exports = router;
