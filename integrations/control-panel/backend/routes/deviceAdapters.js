'use strict';

const express = require('express');

const deviceService = require('../services/deviceService');
const adapterRegistry = require('../services/deviceAdapters/registry');
const thirdPartyBridgeService = require('../services/thirdPartyBridgeService');
const { sendError } = require('../utils/http');

const router = express.Router();

function statusOf(error, fallback = 500) {
  return error?.status || fallback;
}

router.get('/catalog', (req, res) => {
  try {
    res.json({ ok: true, adapters: adapterRegistry.getAdapterProfiles() });
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_ADAPTER_CATALOG_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/protocol-sources', (req, res) => {
  try {
    res.json({ ok: true, sources: adapterRegistry.getProtocolSources() });
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_ADAPTER_PROTOCOL_SOURCES_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/coverage', (req, res) => {
  try {
    res.json(adapterRegistry.getCoverageMatrix());
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_ADAPTER_COVERAGE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/third-party-bridges', (req, res) => {
  try {
    res.json({
      ok: true,
      supportedAdapters: thirdPartyBridgeService.SUPPORTED_ADAPTERS,
      supportedDialects: thirdPartyBridgeService.SUPPORTED_DIALECTS,
      bridges: thirdPartyBridgeService.listBridges(),
    });
  } catch (error) {
    sendError(res, error?.code || 'THIRD_PARTY_BRIDGES_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/third-party-bridges', (req, res) => {
  try {
    res.json({ ok: true, bridge: thirdPartyBridgeService.saveBridge(req.body || {}) });
  } catch (error) {
    sendError(res, error?.code || 'THIRD_PARTY_BRIDGE_SAVE_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/third-party-bridges/probe', async (req, res) => {
  try {
    res.json(await thirdPartyBridgeService.probeBridge(req.body || {}, { source: 'control-panel-probe' }));
  } catch (error) {
    sendError(res, error?.code || 'THIRD_PARTY_BRIDGE_PROBE_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/third-party-bridges/:id/probe', async (req, res) => {
  try {
    const bridge = thirdPartyBridgeService.findBridgeById(req.params.id);
    if (!bridge) {
      return sendError(res, 'THIRD_PARTY_BRIDGE_NOT_FOUND', '未找到第三方桥配置', 404);
    }
    res.json(await thirdPartyBridgeService.probeBridge({ ...bridge, ...(req.body || {}) }, { source: 'control-panel-probe' }));
  } catch (error) {
    sendError(res, error?.code || 'THIRD_PARTY_BRIDGE_PROBE_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.get('/devices', (req, res) => {
  try {
    res.json(adapterRegistry.summarizeDevices(deviceService.listDevicesForApi()));
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_ADAPTER_DEVICES_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/normalize', (req, res) => {
  try {
    const devices = Array.isArray(req.body?.devices) ? req.body.devices : [];
    res.json(adapterRegistry.summarizeDevices(devices));
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_ADAPTER_NORMALIZE_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

module.exports = router;
