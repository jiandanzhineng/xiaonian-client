'use strict';

const express = require('express');
const sensorStream = require('../services/sensorStreamService');
const reportingService = require('../services/reportingService');
const { sendError } = require('../utils/http');
const { createBoundedSseWriter } = require('../utils/boundedSseWriter');

const router = express.Router();

function belongsToDevice(payload, deviceId) {
  if (!deviceId) return true;
  const payloadDeviceId = String(payload?.deviceId || '').trim();
  return !payloadDeviceId || payloadDeviceId === deviceId;
}

function snapshotForDevice(snapshot, deviceId) {
  if (!deviceId || !snapshot || typeof snapshot !== 'object') return snapshot;
  const devices = Array.isArray(snapshot.devices)
    ? snapshot.devices.filter((item) => String(item?.deviceId || '').trim() === deviceId)
    : [];
  const events = Array.isArray(snapshot.events)
    ? snapshot.events.filter((item) => String(item?.deviceId || '').trim() === deviceId)
    : [];
  const samples = Array.isArray(snapshot.samples)
    ? snapshot.samples.filter((item) => String(item?.deviceId || '').trim() === deviceId)
    : [];
  return { ...snapshot, eventCount: events.length, devices, events, samples };
}

// POST /api/sensors/event 只接收前端仿真。真机读数只能从 deviceService 的受信入口进入。
// body: { deviceId, kind: 'sphincterPressure'|'tiptoePressure', value }
router.post('/event', (req, res) => {
  try {
    const { deviceId, kind, value } = req.body || {};
    if (!deviceId) return sendError(res, 'SENSOR_DEVICE_REQUIRED', 'deviceId 必填', 400);
    if (!['sphincterPressure', 'tiptoePressure'].includes(String(kind))) {
      return sendError(res, 'SENSOR_KIND_INVALID', 'kind 必须是 sphincterPressure / tiptoePressure', 400);
    }
    if (!Number.isFinite(Number(value))) {
      return sendError(res, 'SENSOR_VALUE_INVALID', 'value 必须是数字', 400);
    }
    const evt = sensorStream.recordReading({
      deviceId,
      kind,
      value,
      source: 'simulator',
      trusted: false,
    });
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

// GET/POST /api/sensors/scale  传感器归一化上限（原始读数会按它折算到 0-100；上限越高越不容易触发寸止）
router.get('/scale', (req, res) => {
  try {
    const deviceId = String(req.query.deviceId || '');
    res.json({ ok: true, sphincterPressure: sensorStream.getMaxScale(deviceId, 'sphincterPressure'), tiptoePressure: sensorStream.getMaxScale(deviceId, 'tiptoePressure') });
  } catch (e) { sendError(res, 'SENSOR_SCALE_FAILED', e?.message || String(e), 500); }
});
router.post('/scale', (req, res) => {
  try {
    const { deviceId, sphincterPressure, tiptoePressure } = req.body || {};
    if (!String(deviceId || '').trim()) return sendError(res, 'SENSOR_DEVICE_REQUIRED', 'deviceId 必填', 400);
    const out = {};
    if (Number.isFinite(Number(sphincterPressure))) out.sphincterPressure = sensorStream.setMaxScale(String(deviceId || ''), 'sphincterPressure', sphincterPressure);
    if (Number.isFinite(Number(tiptoePressure))) out.tiptoePressure = sensorStream.setMaxScale(String(deviceId || ''), 'tiptoePressure', tiptoePressure);
    res.json({ ok: true, ...out });
  } catch (e) { sendError(res, 'SENSOR_SCALE_FAILED', e?.message || String(e), 500); }
});

// GET /api/sensors/stream?deviceId=...  （SSE）：实时推送每一拍读数 + 设备读数快照，
// 供前端「传感器实时仪表」做可视化跳动（真机 report 或前端仿真都会触发）。
router.get('/stream', (req, res) => {
  try {
    const deviceId = String(req.query.deviceId || '').trim();
    const reportingStrategy = typeof reportingService.getStrategy === 'function'
      ? reportingService.getStrategy()
      : null;
    const reportingRegistration = deviceId ? reportingService.beginLiveMonitoring(deviceId) : null;
    const reportingRegistered = reportingRegistration?.registered === true || reportingRegistration === true;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control',
    });

    let heartbeat = null;
    let offReading = () => {};
    let offScale = () => {};
    let offReset = () => {};
    let writer = null;
    let cleanedUp = false;
    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (heartbeat) clearInterval(heartbeat);
      offReading();
      offScale();
      offReset();
      writer?.close();
      if (reportingRegistered && deviceId) reportingService.endLiveMonitoring(deviceId);
    };
    writer = createBoundedSseWriter(res, { onError: cleanup });

    // 连上先发一帧当前设备快照，避免界面空等和跨设备数据泄漏。
    writer.sendEvent('snapshot', {
      at: Date.now(),
      snapshot: snapshotForDevice(sensorStream.getSnapshot(), deviceId),
      reporting: {
        deviceId,
        live: reportingRegistration?.confirmed === true,
        pending: reportingRegistration?.pending === true,
        observedDelayMs: reportingRegistration?.observedDelayMs ?? null,
        targetDelayMs: reportingStrategy?.fastReportMs || null,
      },
    }, 'snapshot');
    if (cleanedUp) return;

    // 每 15s 一个心跳，防止代理掐空闲连接。
    heartbeat = setInterval(() => writer.sendComment('hb', 'heartbeat'), 15000);
    heartbeat.unref?.();

    offReading = sensorStream.onReading((reading) => {
      if (!belongsToDevice(reading, deviceId)) return;
      writer.sendEvent('reading', reading, `reading:${reading.deviceId}:${reading.kind}`);
    });
    offScale = sensorStream.onScale((scale) => {
      if (!belongsToDevice(scale, deviceId)) return;
      writer.sendEvent('scale', scale, `scale:${scale.deviceId}:${scale.kind}`);
    });
    offReset = sensorStream.onReset((reset) => {
      if (!belongsToDevice(reset, deviceId)) return;
      writer.sendEvent('reset', reset, `reset:${reset.deviceId || '*'}`);
    });

    req.on('aborted', cleanup);
    req.on('error', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
  } catch (e) {
    sendError(res, 'SENSOR_STREAM_FAILED', e?.message || String(e), 500);
  }
});

// POST /api/sensors/reset
router.post('/reset', (req, res) => {
  try {
    res.json(sensorStream.reset(req.body?.deviceId));
  } catch (e) {
    sendError(res, 'SENSOR_RESET_FAILED', e?.message || String(e), 500);
  }
});

module.exports = router;
