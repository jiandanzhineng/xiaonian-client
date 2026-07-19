const express = require('express');

const onboardingService = require('../services/onboardingService');
const { sendError } = require('../utils/http');

const router = express.Router();

function statusOf(error, fallback = 500) {
  return error?.status || fallback;
}

router.get('/summary', async (req, res) => {
  try {
    res.json(await onboardingService.getOnboardingSummary());
  } catch (error) {
    sendError(res, error?.code || 'ONBOARDING_SUMMARY_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/prepare-gateway', async (req, res) => {
  try {
    res.json(await onboardingService.prepareGatewayRuntime());
  } catch (error) {
    sendError(res, error?.code || 'ONBOARDING_PREPARE_GATEWAY_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/enable-server-plugins', (req, res) => {
  try {
    res.json(onboardingService.enableServerPlugins());
  } catch (error) {
    sendError(res, error?.code || 'ONBOARDING_ENABLE_SERVER_PLUGINS_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/bridge/apply', async (req, res) => {
  try {
    res.json(await onboardingService.applyRecommendedBridgeSettings(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'ONBOARDING_BRIDGE_APPLY_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/bridge/safety', async (req, res) => {
  try {
    res.json(await onboardingService.getBridgeSafetySettings());
  } catch (error) {
    sendError(res, error?.code || 'ONBOARDING_BRIDGE_SAFETY_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/bridge/safety', async (req, res) => {
  try {
    res.json(await onboardingService.updateBridgeSafetySettings(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'ONBOARDING_BRIDGE_SAFETY_WRITE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/bridge/test-pulse', async (req, res) => {
  try {
    res.json(await onboardingService.runBridgeTestPulse(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'ONBOARDING_BRIDGE_TEST_PULSE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/bridge/stop', async (req, res) => {
  try {
    res.json(await onboardingService.stopBridgeOutput(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'ONBOARDING_BRIDGE_STOP_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/ai-config/save', async (req, res) => {
  try {
    res.json(await onboardingService.saveSillyTavernAiConfig(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'ONBOARDING_AI_CONFIG_SAVE_FAILED', error?.message || String(error), statusOf(error));
  }
});

module.exports = router;
