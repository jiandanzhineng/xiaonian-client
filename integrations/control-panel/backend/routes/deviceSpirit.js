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
    res.json(await deviceSpiritService.runTestPulse({
      ...(req.body || {}),
      sustain: false,
      waitForCompletion: true,
    }));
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


// 按玩法 id 触发一次真机脉冲：取 deviceMap 中段档位 → runTestPulse → 写 audit。
// 注意：source=manual 不走 AI 冷却，但仍走 safety 钳制。
router.post('/play/:id', async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    const override = req.body && typeof req.body === 'object' ? req.body : {};
    const all = deviceSpiritService.listResolvedPlays();
    const play = all.find((p) => p && p.id === id);
    if (!play) return sendError(res, 'PLAY_NOT_FOUND', `未找到玩法：${id}`, 404);
    const dm = play.deviceMap || {};
    const [i0, i1] = Array.isArray(dm.intensityRange) && dm.intensityRange.length === 2 ? dm.intensityRange : [20, 60];
    const [d0, d1] = Array.isArray(dm.durationRange) && dm.durationRange.length === 2 ? dm.durationRange : [500, 1500];
    // 取强度中段（如果用户传了 override.intensity / override.durationMs 优先用）
    const intensity = Number.isFinite(override.intensity) ? Number(override.intensity) : Math.round((i0 + i1) / 2);
    const durationMs = Number.isFinite(override.durationMs) ? Number(override.durationMs) : Math.round((d0 + d1) / 2);
    const capability = ['shock', 'strength'].includes(override.capability) ? override.capability : (dm.capability || 'shock');
    // value 入参是 0-100（与 runTestPulse 入参一致）；前端 / LLM 都用这个口径
    const result = await deviceSpiritService.runTestPulse({
      deviceId: String(override.deviceId || '').trim(),
      value: Math.max(0, Math.min(100, intensity)),
      durationMs: Math.max(50, Math.min(5000, durationMs)),
      source: 'manual',
      capability,
      sustain: false,
      waitForCompletion: true,
      route: 'manual-play-shortcut',
    });
    res.json({
      ok: true,
      play: { id, title: play.title, tag: play.tag, summary: play.summary, capability },
      deviceId: result.deviceId,
      value: result.value,
      durationMs: result.durationMs,
      transport: result.transport,
      startedAt: result.startedAt,
    });
  } catch (error) {
    sendError(res, error?.code || 'DEVICE_SPIRIT_PLAY_TRIGGER_FAILED', error?.message || String(error), statusOf(error));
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
    const deviceId = String(req.query.deviceId || '').trim();
    const commands = deviceSpiritService.listCommands(limit, { deviceId });
    res.json({ ok: true, commands, stats: deviceSpiritService.summarizeCommands(commands) });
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
