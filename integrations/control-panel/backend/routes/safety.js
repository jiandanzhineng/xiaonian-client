'use strict';

const express = require('express');
const safetyService = require('../services/safetyService');
const deviceSpiritService = require('../services/deviceSpiritService');
const { sendError } = require('../utils/http');

const router = express.Router();

function statusOf(error, fallback = 500) {
  return error?.status || fallback;
}

router.get('/config', (req, res) => {
  try {
    res.json({ ok: true, config: safetyService.getConfig() });
  } catch (error) {
    sendError(res, error?.code || 'SAFETY_CONFIG_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/config', (req, res) => {
  try {
    const next = safetyService.setConfig(req.body || {});
    res.json({ ok: true, config: next });
  } catch (error) {
    sendError(res, error?.code || 'SAFETY_CONFIG_SAVE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/status', (req, res) => {
  try {
    res.json({ ok: true, ...safetyService.getStatus() });
  } catch (error) {
    sendError(res, error?.code || 'SAFETY_STATUS_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/audit', (req, res) => {
  try {
    const limit = Math.max(1, Math.min(200, Math.round(Number(req.query.limit) || 50)));
    res.json({ ok: true, entries: safetyService.listAudit(limit) });
  } catch (error) {
    sendError(res, error?.code || 'SAFETY_AUDIT_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.delete('/audit', (req, res) => {
  try {
    res.json(safetyService.clearAudit());
  } catch (error) {
    sendError(res, error?.code || 'SAFETY_AUDIT_CLEAR_FAILED', error?.message || String(error), statusOf(error));
  }
});

// 重置冷却：把内存里的 lastTriggerAt 清零 + 写 audit。
// 给 5 步 demo 演示用：连续演示 clamp + cooldown 时跳过上一次遗留的冷却窗口。
router.post('/reset-cooldown', (req, res) => {
  try {
    safetyService.setLastTriggerAt(0);
    const cfg = safetyService.getConfig();
    const audit = safetyService.recordAudit({
      source: 'manual',
      deviceId: String(req.body?.deviceId || cfg.deviceId || ''),
      action: 'reset_cooldown',
      capability: '',
      voltage: null,
      durationMs: null,
      rawVoltage: null,
      rawDurationMs: null,
      clampReason: 'ok',
      cooldownRemainingMs: 0,
      status: 'ok',
      note: '重置冷却窗口（demo / 调试用）',
    });
    res.json({ ok: true, status: safetyService.getStatus(), audit });
  } catch (error) {
    sendError(res, error?.code || 'SAFETY_RESET_FAILED', error?.message || String(error), statusOf(error));
  }
});

// 急停：调 deviceSpiritService.stopOutput + 写 audit(status=emergency)
router.post('/emergency-stop', async (req, res) => {
  const note = String(req.body?.note || 'safety.emergency-stop').slice(0, 160);
  const config = safetyService.getConfig();
  const deviceId = String(req.body?.deviceId || config.deviceId || '');
  const startedAt = Date.now();
  try {
    const result = await deviceSpiritService.stopOutput({ deviceId });
    const cfg = safetyService.getConfig();
    const audit = safetyService.recordAudit({
      source: 'manual',
      deviceId: result?.deviceId || deviceId,
      action: 'emergency_stop',
      capability: cfg.capability || 'shock',
      voltage: null,
      durationMs: null,
      rawVoltage: null,
      rawDurationMs: null,
      clampReason: 'emergency',
      cooldownRemainingMs: 0,
      status: 'emergency',
      note,
    });
    res.json({ ok: true, stopped: result, audit, stoppedAt: startedAt });
  } catch (error) {
    safetyService.recordAudit({
      source: 'manual',
      deviceId,
      action: 'emergency_stop',
      capability: config.capability || 'shock',
      status: 'rejected',
      note: `emergency-stop failed: ${error?.message || String(error)}`,
    });
    sendError(res, error?.code || 'SAFETY_EMERGENCY_FAILED', error?.message || String(error), statusOf(error));
  }
});

module.exports = router;
