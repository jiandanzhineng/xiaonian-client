const express = require('express');
const router = express.Router();
const bleService = require('../services/cunzhiBleService');
const { sendError } = require('../utils/http');

router.get('/status', (req, res) => {
  try {
    res.json(bleService.status());
  } catch (error) {
    sendError(res, 'BLE_STATUS_FAILED', error?.message || String(error), 500);
  }
});

router.get('/devices', (req, res) => {
  try {
    res.json(bleService.status().devices || []);
  } catch (error) {
    sendError(res, 'BLE_DEVICES_FAILED', error?.message || String(error), 500);
  }
});

module.exports = router;
