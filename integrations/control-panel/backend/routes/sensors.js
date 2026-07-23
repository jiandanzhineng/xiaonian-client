'use strict';

const express = require('express');
const sensorStream = require('../services/sensorStreamService');
const { sendError } = require('../utils/http');

const router = express.Router();

// POST /api/sensors/event  接收一条 sensor 读数（真机推送 / 前端仿真）
// body: { deviceId, kind: 'sphincterPressure'|'tiptoePressure', value, source?: 'device'|'simulator' }
router.post('/event', (req, res) => {
  try {
    const { deviceId, kind, value, source } = req.body || {};
    if (!deviceId) return sendError(res, 'SENSOR_DEVICE_REQUIRED', 'deviceId 必填', 400);
    if (!['sphincterPressure', 'tiptoePressure'].includes(String(kind))) {
      return sendError(res, 'SENSOR_KIND_INVALID', 'kind 必须是 sphincterPressure / tiptoePressure', 400);
    }
    if (!Number.isFinite(Number(value))) {
      return sendError(res, 'SENSOR_VALUE_INVALID', 'value 必须是数字', 400);
    }
    const evt = sensorStream.recordReading({ deviceId, kind, value, source });
    res.json({ ok: true, event: evt, at: Date.now() });
  } catch (e) {
    sendError(res, 'SENSOR_EVENT_FAILED', e?.message || String(e), 500);
  }
});

// GET /api/sensors/recent?deviceId=...&sinceMs=...
// 返回最近 30s 内、超过阈值的 change 事件（让 LLM 拿）。
router.get('/recent', (req, res) => {
  try {
    const deviceId = String(req.query.deviceId || '');
    const sinceMs = Number(req.query.sinceMs) || 0;
    const events = sensorStream.getRecentEvents({ deviceId, sinceMs, limit: 16 });
    res.json({ ok: true, count: events.length, events, windowMs: sensorStream.RECENT_WINDOW_MS });
  } catch (e) {
    sendError(res, 'SENSOR_RECENT_FAILED', e?.message || String(e), 500);
  }
});

// GET /api/sensors/unconsumed?deviceId=...
// 给 chat.js 用的：「还没喂给 LLM 的事件」= 推进剧情的依据。
router.get('/unconsumed', (req, res) => {
  try {
    const deviceId = String(req.query.deviceId || '');
    const events = sensorStream.getUnconsumedEvents({ deviceId });
    res.json({ ok: true, count: events.length, events });
  } catch (e) {
    sendError(res, 'SENSOR_UNCONSUMED_FAILED', e?.message || String(e), 500);
  }
});

// POST /api/sensors/consume  body: { upToIndex?: number } 不传 upToIndex = 全部已消费
router.post('/consume', (req, res) => {
  try {
    if (typeof req.body?.upToIndex === 'number') {
      sensorStream.markConsumedUpToIndex(req.body.upToIndex);
    } else {
      sensorStream.markAllConsumed();
    }
    res.json({ ok: true, consumedIndex: sensorStream.getSnapshot().consumedIndex });
  } catch (e) {
    sendError(res, 'SENSOR_CONSUME_FAILED', e?.message || String(e), 500);
  }
});

// GET /api/sensors/snapshot  全图：每个设备最近读数 + events + samples
router.get('/snapshot', (req, res) => {
  try {
    res.json(sensorStream.getSnapshot());
  } catch (e) {
    sendError(res, 'SENSOR_SNAPSHOT_FAILED', e?.message || String(e), 500);
  }
});

// POST /api/sensors/reset
router.post('/reset', (req, res) => {
  try {
    res.json(sensorStream.reset());
  } catch (e) {
    sendError(res, 'SENSOR_RESET_FAILED', e?.message || String(e), 500);
  }
});

module.exports = router;
