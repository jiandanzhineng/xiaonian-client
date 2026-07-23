const express = require('express');

const deviceSpiritService = require('../services/deviceSpiritService');
const { sendError } = require('../utils/http');

const router = express.Router();

function statusOf(error, fallback = 500) {
  return error?.status || fallback;
}

router.get('/config', (req, res) => {
  try {
    res.json(deviceSpiritService.getConfig());
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_CONFIG_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/config', (req, res) => {
  try {
    res.json(deviceSpiritService.saveConfig(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_CONFIG_SAVE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/test-pulse', async (req, res) => {
  try {
    res.json(await deviceSpiritService.runTestPulse(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_TEST_PULSE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/stop', async (req, res) => {
  try {
    res.json(await deviceSpiritService.stopOutput(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_STOP_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/propose-play', async (req, res) => {
  try {
    const play = await deviceSpiritService.proposeCustomPlay(req.body || {});
    res.json({ ok: true, play });
  } catch (error) {
    sendError(res, error?.code || 'PROPOSE_PLAY_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.get('/plays', (req, res) => {
  try {
    res.json({ ok: true, plays: deviceSpiritService.listResolvedPlays() });
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_PLAYS_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.delete('/custom-play/:id', (req, res) => {
  try {
    res.json({ ok: true, ...deviceSpiritService.deleteCustomPlay(req.params.id) });
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_CUSTOM_PLAY_DELETE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/summary', (req, res) => {
  try {
    const config = deviceSpiritService.getConfig();
    res.json({
      config,
      ready: config.ready,
      hasModel: Boolean(config.model),
    });
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_SUMMARY_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/commands', (req, res) => {
  try {
    const limit = Number(req.query.limit) || 30;
    res.json({ ok: true, commands: deviceSpiritService.listCommands(limit) });
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_COMMANDS_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/commands', (req, res) => {
  try {
    const entry = deviceSpiritService.recordCommand(req.body || {});
    res.json({ ok: true, entry });
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_COMMANDS_WRITE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.delete('/commands', (req, res) => {
  try {
    deviceSpiritService.clearCommands();
    res.json({ ok: true });
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_COMMANDS_CLEAR_FAILED', error?.message || String(error), statusOf(error));
  }
});

module.exports = router;
