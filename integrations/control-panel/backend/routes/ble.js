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

router.post('/repair', async (req, res) => {
  try {
    res.json(await bleService.ensureRuntimeAndStart({ forceRepair: true }));
  } catch (error) {
    sendError(res, 'BLE_RUNTIME_REPAIR_FAILED', error?.message || String(error), 500);
  }
});

// OTA 仅用于用户明确确认后的维护操作：先恢复 Wi-Fi，再从局域网地址下载应用镜像。
router.post('/:id/ota', async (req, res) => {
  try {
    if (req.body?.confirmed !== true) {
      return sendError(res, 'BLE_OTA_CONFIRMATION_REQUIRED', '需要明确确认后才能升级设备固件', 400);
    }

    const deviceId = String(req.params.id || '').trim();
    const url = String(req.body?.url || '').trim();
    if (!deviceId || !url) {
      return sendError(res, 'BLE_OTA_INVALID_INPUT', '缺少设备 ID 或固件地址', 400);
    }

    await bleService.prepareDeviceForWifiOta(deviceId, { waitMs: req.body?.wifiWaitMs });
    const result = bleService.publishDeviceMessage(deviceId, {
      method: 'ota_update',
      url,
    });
    if (!result) {
      return sendError(res, 'BLE_DEVICE_OFFLINE', 'BLE 设备当前未连接', 503);
    }
    res.json(result);
  } catch (error) {
    sendError(res, error?.code || 'BLE_OTA_FAILED', error?.message || String(error), error?.status || 500);
  }
});

module.exports = router;
