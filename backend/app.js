'use strict';

const path = require('path');
const express = require('express');
const { asXiaoNianError, XiaoNianError } = require('./errors');
const { SAFETY_CONSENT_VERSION } = require('./services/settingsService');
const { deviceIdOf, isOnline } = require('./services/outputScheduler');

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function provisionUnavailable(_req, _res, next) {
  next(new XiaoNianError('PROVISION_NOT_AVAILABLE', '配网功能将在主客户端中提供', 501));
}

function summarizeDevice(device = {}) {
  const data = device.data && typeof device.data === 'object' ? device.data : {};
  const online = isOnline(device);
  return {
    ...device,
    id: deviceIdOf(device),
    type: device.type || device.deviceType || '',
    online,
    connected: online,
    data,
    state: data,
    nativeState: data,
    bridgeCapabilities: Array.isArray(device.capabilities) ? device.capabilities : [],
    connection: { reportedOnline: online, onlineState: online ? 'online' : 'offline', controlReady: online, summary: online ? '设备在线' : '离线' },
  };
}

async function statusPayload(runtime) {
  const settings = runtime.settings.get();
  let devices = [];
  let gatewayReachable = false;
  let activeGatewayUrl = '';
  let lastError = '';
  try {
    const discovered = await runtime.controlPanelClient.discover();
    devices = await runtime.controlPanelClient.listDevices();
    gatewayReachable = true;
    activeGatewayUrl = discovered.baseUrl;
  } catch (error) {
    lastError = error?.message || '主客户端不可达';
  }
  const onlineDevices = devices.filter(isOnline).map(summarizeDevice);
  return {
    ok: true,
    ready: true,
    enabled: settings.enabled && settings.safetyConsentAccepted,
    configuredEnabled: settings.enabled,
    strengthEnabled: settings.strengthEnabled,
    shockEnabled: settings.shockEnabled,
    aiAutonomy: settings.aiAutonomy,
    safetyConsentAccepted: settings.safetyConsentAccepted,
    safetyConsentRequiredVersion: SAFETY_CONSENT_VERSION,
    gatewayReachable,
    activeGatewayUrl,
    lastError,
    deviceCount: devices.length,
    onlineCount: onlineDevices.length,
    controllableOnlineCount: onlineDevices.filter((device) => device.capabilities?.some((item) => ['strength', 'shock'].includes(item))).length,
    preferredDevice: onlineDevices.find((device) => device.id === settings.defaultDeviceId) || null,
    onlineDevices: onlineDevices.slice(0, 12),
    strengthMax: settings.strengthMax,
    voltageMax: settings.voltageMax,
    maxValue: settings.strengthMax,
    maxDurationMs: settings.maxDurationMs,
    cooldownMs: settings.cooldownMs,
    defaultDeviceId: settings.defaultDeviceId,
    watchdog: runtime.watchdog.status(),
    controllerHub: { ok: true, unrestricted: true, owner: null },
  };
}

function outputInput(body = {}, source = 'manual') {
  return {
    deviceId: body.deviceId,
    deviceType: body.deviceType,
    capability: body.capability || body.deviceCapability,
    value: body.value ?? body.intensity ?? body.voltage,
    durationMs: body.durationMs,
    source,
  };
}

function settingsReduceSafety(previous = {}, next = {}) {
  if (previous.enabled === true && next.enabled !== true) return true;
  if (previous.strengthEnabled === true && next.strengthEnabled !== true) return true;
  if (previous.shockEnabled === true && next.shockEnabled !== true) return true;
  if (previous.safetyConsentAccepted === true && next.safetyConsentAccepted !== true) return true;
  if (previous.aiAutonomy === 'active' && next.aiAutonomy !== 'active') return true;
  return ['strengthMax', 'voltageMax', 'maxDurationMs'].some((field) => (
    Number.isFinite(Number(previous[field]))
    && Number.isFinite(Number(next[field]))
    && Number(next[field]) < Number(previous[field])
  ));
}

async function saveSettings(runtime, patch) {
  const previous = runtime.settings.get();
  const settings = runtime.settings.save(patch || {});
  runtime.autoPilot.applySettings();
  const stopped = settingsReduceSafety(previous, settings)
    ? await runtime.outputScheduler.emergencyStop('settings-safety-reduced')
    : null;
  return { settings, stopped };
}

function createTavernRouter(runtime) {
  const router = express.Router();
  router.get('/status', asyncRoute(async (_req, res) => res.json(await statusPayload(runtime))));
  router.get('/devices', asyncRoute(async (_req, res) => {
    const devices = (await runtime.controlPanelClient.listDevices()).map(summarizeDevice);
    res.json({ ok: true, devices });
  }));
  router.get('/devices/:deviceId/monitor-stream', asyncRoute(async (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    const stream = runtime.controlPanelClient.openMonitorStream(req.params.deviceId, {
      onEvent: ({ event, data }) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
      onError: (error) => res.write(`event: error\ndata: ${JSON.stringify({ code: error?.code, message: error?.message })}\n\n`),
    });
    req.on('close', () => stream.close());
  }));
  router.all('/devices/probe-mqtt', provisionUnavailable);
  router.get('/settings', (_req, res) => res.json({ ok: true, settings: runtime.settings.get() }));
  router.post('/settings', asyncRoute(async (req, res) => {
    const { settings, stopped } = await saveSettings(runtime, req.body?.settings || req.body || {});
    res.json({ ok: true, settings, stopped });
  }));
  const start = asyncRoute(async (req, res) => res.json(await runtime.outputScheduler.start(outputInput(req.body, 'sillytavern-ai'))));
  router.post('/command', start);
  router.post('/test-pulse', start);
  router.post('/shock', asyncRoute(async (req, res) => res.json(await runtime.outputScheduler.start({ ...outputInput(req.body, 'sillytavern-ai'), capability: 'shock' }))));
  router.post('/capability', asyncRoute(async (req, res) => {
    const body = req.body || {};
    const capability = String(body.capability || body.deviceCapability || '').toLowerCase();
    const action = String(body.action || '').toLowerCase();
    if (capability === 'reporting' && ['setreportdelay', 'set_report_delay'].includes(action)) {
      const target = await runtime.outputScheduler.resolveTarget({ deviceId: body.deviceId, deviceType: body.deviceType, capability: 'reporting' });
      return res.json({ ok: true, result: await runtime.controlPanelClient.setReportDelay(deviceIdOf(target), body.reportDelayMs ?? body.value) });
    }
    if (!['strength', 'shock', 'vibe'].includes(capability)) throw new XiaoNianError('CAPABILITY_NOT_AVAILABLE', '该能力未向酒馆开放', 400);
    if (['stop', 'off'].includes(action)) return res.json(await runtime.outputScheduler.stop({ deviceId: body.deviceId, capability, source: 'sillytavern-stop' }));
    if (!['set', 'start', 'on'].includes(action)) throw new XiaoNianError('CAPABILITY_ACTION_UNSUPPORTED', '该能力动作未向酒馆开放', 400);
    res.json(await runtime.outputScheduler.start(outputInput(body, 'sillytavern-ai')));
  }));
  router.post('/stop', asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (body.deviceId && body.deviceCapability) return res.json(await runtime.outputScheduler.stop({ deviceId: body.deviceId, capability: body.deviceCapability, source: 'sillytavern-stop' }));
    res.json(await runtime.outputScheduler.emergencyStop('tavern-stop-all'));
  }));
  router.get('/logs', (req, res) => res.json({ ok: true, entries: runtime.audit.list(req.query.limit) }));
  router.get('/audit', (req, res) => res.json({ ok: true, overall: 'informational', entries: runtime.audit.list(req.query.limit || 80) }));
  router.get('/doctor', asyncRoute(async (_req, res) => res.json({ ok: true, status: await statusPayload(runtime) })));
  router.get('/diagnostics', asyncRoute(async (_req, res) => res.json({ ok: true, status: await statusPayload(runtime), audit: runtime.audit.list(20) })));
  router.get('/shared-control/status', (_req, res) => res.json({ ok: true, unrestricted: true, owner: null }));
  router.post('/shared-control/claim', (_req, res) => res.json({ ok: true, unrestricted: true, owner: null }));
  router.post('/shared-control/release', (_req, res) => res.json({ ok: true, unrestricted: true, owner: null }));
  router.get('/game/state', (_req, res) => res.json(runtime.games.getState()));
  router.get('/game/context', (_req, res) => res.json(runtime.games.context()));
  router.post('/game/start', (req, res, next) => { try { res.json(runtime.games.start(req.body?.type, req.body?.config)); } catch (error) { next(error); } });
  router.post('/game/adjust', (req, res, next) => { try { res.json(runtime.games.adjust(req.body?.config)); } catch (error) { next(error); } });
  router.post('/game/trigger', asyncRoute(async (req, res) => res.json(await runtime.games.trigger(req.body?.event, req.body?.data, 'sillytavern-ai'))));
  router.post('/game/stop', asyncRoute(async (_req, res) => res.json(await runtime.games.stop('tavern-game-stop'))));
  router.all('/provision/*', provisionUnavailable);
  router.all('/provision', provisionUnavailable);
  return router;
}

function createApp(runtime, { frontendDir = path.join(__dirname, '..', 'frontend', 'dist') } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.get('/api/health', asyncRoute(async (_req, res) => res.json(await statusPayload(runtime))));
  app.get('/api/settings', (_req, res) => res.json({ ok: true, settings: runtime.settings.get() }));
  app.put('/api/settings', asyncRoute(async (req, res) => {
    const { settings, stopped } = await saveSettings(runtime, req.body || {});
    res.json({ ok: true, settings, stopped });
  }));
  app.get('/api/devices', asyncRoute(async (_req, res) => res.json({ ok: true, devices: (await runtime.controlPanelClient.listDevices()).map(summarizeDevice) })));
  app.post('/api/devices/:deviceId/report-delay', asyncRoute(async (req, res) => res.json({ ok: true, result: await runtime.controlPanelClient.setReportDelay(req.params.deviceId, req.body?.ms) })));
  app.post('/api/output/start', asyncRoute(async (req, res) => res.json(await runtime.outputScheduler.start(outputInput(req.body, 'manual')))));
  app.post('/api/output/stop', asyncRoute(async (req, res) => res.json(await runtime.outputScheduler.stop({ ...req.body, source: 'manual-stop' }))));
  app.post('/api/output/stop-all', asyncRoute(async (_req, res) => res.json(await runtime.outputScheduler.emergencyStop('manual-emergency-stop'))));
  app.get('/api/watchdog', (_req, res) => res.json({ ok: true, watchdog: runtime.watchdog.status() }));
  app.post('/api/watchdog/recover', asyncRoute(async (_req, res) => res.json({ ok: true, lease: await runtime.outputScheduler.recoverWatchdog() })));
  app.get('/api/chat/history/:sessionId', (req, res) => res.json({ ok: true, history: runtime.xiaonian.getHistory(req.params.sessionId) }));
  app.delete('/api/chat/history/:sessionId', (req, res) => res.json(runtime.xiaonian.clearHistory(req.params.sessionId)));
  app.post('/api/chat', asyncRoute(async (req, res) => res.json(await runtime.xiaonian.chat({ ...(req.body || {}), source: 'ai' }))));
  app.get('/api/autopilot', (_req, res) => res.json(runtime.autoPilot.status()));
  app.post('/api/autopilot/turn', asyncRoute(async (_req, res) => res.json(await runtime.autoPilot.runTurn())));
  app.get('/api/events', (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`event: ready\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    const listener = (event) => res.write(`event: ${event.type || 'message'}\ndata: ${JSON.stringify(event)}\n\n`);
    runtime.events.on('event', listener);
    const keepalive = setInterval(() => res.write(': keepalive\n\n'), 15000);
    keepalive.unref?.();
    req.on('close', () => { clearInterval(keepalive); runtime.events.off('event', listener); });
  });
  app.get('/api/voice/config', (_req, res) => res.json({ ok: true, config: runtime.voice.getConfig() }));
  app.put('/api/voice/config', (req, res, next) => { try { res.json({ ok: true, config: runtime.voice.saveConfig(req.body || {}) }); } catch (error) { next(error); } });
  app.post('/api/voice/speak', (req, res, next) => { try { res.json(runtime.voice.speak(req.body || {})); } catch (error) { next(error); } });
  app.post('/api/voice/transcribe', (_req, _res, next) => { try { runtime.voice.transcribe(); } catch (error) { next(error); } });
  app.get('/api/waveforms', (req, res) => res.json({ ok: true, waveforms: runtime.waveforms.list({ query: req.query.q }) }));
  app.post('/api/waveforms/import', (req, res, next) => { try { res.json(runtime.waveforms.import(req.body || {})); } catch (error) { next(error); } });
  app.post('/api/waveforms/draft', (req, res, next) => { try { res.json({ ok: true, waveform: runtime.waveforms.draft(req.body || {}) }); } catch (error) { next(error); } });
  app.post('/api/waveforms/:id/play', asyncRoute(async (req, res) => res.json(await runtime.waveforms.play(req.params.id, req.body || {}))));
  app.post('/api/waveforms/playback/:id/stop', asyncRoute(async (req, res) => res.json(await runtime.waveforms.stop(req.params.id))));
  app.all('/api/provision/*', provisionUnavailable);
  app.all('/api/provision', provisionUnavailable);
  app.use('/api/tavern', createTavernRouter(runtime));
  app.use(express.static(frontendDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next(new XiaoNianError('ROUTE_NOT_FOUND', '接口不存在', 404));
    res.sendFile(path.join(frontendDir, 'index.html'), (error) => { if (error) next(new XiaoNianError('FRONTEND_NOT_BUILT', '前端尚未构建', 503)); });
  });
  app.use((error, _req, res, _next) => {
    const normalized = asXiaoNianError(error);
    res.status(normalized.status || 500).json({ ok: false, error: { code: normalized.code, message: normalized.message, ...(normalized.details === undefined ? {} : { details: normalized.details }) } });
  });
  return app;
}

module.exports = { createApp, createTavernRouter, provisionUnavailable, saveSettings, settingsReduceSafety, statusPayload, summarizeDevice };
