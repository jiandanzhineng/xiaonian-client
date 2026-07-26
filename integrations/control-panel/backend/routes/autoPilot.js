'use strict';

const express = require('express');
const autoPilot = require('../services/autoPilotService');
const { sendError } = require('../utils/http');

const router = express.Router();

// GET /api/autopilot/status  当前自动闭环状态（是否启用 / 是否运行中 / 触发次数）
router.get('/status', (req, res) => {
  try { res.json({ ok: true, ...autoPilot.status() }); }
  catch (e) { sendError(res, 'AUTOPILOT_STATUS_FAILED', e?.message || String(e), 500); }
});

// POST /api/autopilot/toggle  body: { enabled: boolean }
// 开关「AI 自动闭环」：开启后，传感器读数显著变化会自动触发一轮 LLM 剧情推进 + set_output。
router.post('/toggle', (req, res) => {
  try {
    const enabled = !!req.body?.enabled;
    const deviceId = String(req.body?.deviceId || '').trim();
    res.json({ ok: true, ...autoPilot.setEnabled(enabled, deviceId) });
  } catch (e) { sendError(res, 'AUTOPILOT_TOGGLE_FAILED', e?.message || String(e), 500); }
});

// POST /api/autopilot/proactive  body: { enabled: boolean, deviceId?: string }
// 开关「小念主动回合」：开启后，后端按随机时间触发一轮自然主动对话，
// 并把当前传感器快照作为背景交给同一条安全链路处理。
router.post('/proactive', (req, res) => {
  try {
    const enabled = !!req.body?.enabled;
    const deviceId = String(req.body?.deviceId || '').trim();
    res.json({ ok: true, ...autoPilot.setProactiveEnabled(enabled, deviceId) });
  } catch (e) { sendError(res, 'AUTOPILOT_PROACTIVE_FAILED', e?.message || String(e), 500); }
});

// GET /api/autopilot/stream  （SSE）：推送自动回合的输出（reply + commands）与状态变化。
// 前端订阅后，把自动回复追加到对话线程、把下发指令回显，形成「读数→AI 推进→控制真机」闭环的可视化。
router.get('/stream', (req, res) => {
  try {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control',
    });
    const write = (event, payload) => {
      try { res.write(`event: ${event}\n`); res.write(`data: ${JSON.stringify(payload)}\n\n`); } catch (_) {}
    };
    write('status', { at: Date.now(), ...autoPilot.status() });
    const heartbeat = setInterval(() => { try { res.write(': hb\n\n'); } catch (_) {} }, 15000);
    const offOutput = autoPilot.onOutput((o) => write('output', o));
    const offStatus = autoPilot.onStatus((s) => write('status', { at: Date.now(), ...s }));
    const offError = autoPilot.onError((err) => write('fail', { at: Date.now(), ...err }));
    const cleanup = () => { clearInterval(heartbeat); offOutput(); offStatus(); offError(); };
    req.on('close', cleanup);
    req.on('error', cleanup);
  } catch (e) { sendError(res, 'AUTOPILOT_STREAM_FAILED', e?.message || String(e), 500); }
});

module.exports = router;
