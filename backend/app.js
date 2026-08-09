'use strict';

const path = require('path');
const express = require('express');
const { asXiaoNianError, XiaoNianError } = require('./errors');
const { SAFETY_CONSENT_VERSION } = require('./services/settingsService');
const { deviceIdOf, isOnline } = require('./services/outputScheduler');
const { assertNoSecrets: assertNoYcySecrets } = require('./services/ycyFeatureMapper');
const {
  AUDIO_MIME_TYPES,
  IMAGE_MIME_TYPES,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
  mediaType,
} = require('./services/voiceService');

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function strictPetPreferenceEnvelope(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new XiaoNianError('PET_PREFERENCES_INVALID', '桌宠偏好请求必须是对象', 400);
  }
  const unsupported = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unsupported.length) {
    throw new XiaoNianError('PET_PREFERENCES_FIELD_UNSUPPORTED', '桌宠偏好请求包含不支持的字段', 400, { fields: unsupported });
  }
  return body;
}

function isLoopbackHostHeader(value) {
  const host = String(value || '').trim();
  const match = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::(\d{1,5}))?$/i.exec(host);
  if (!match) return false;
  if (!match[1]) return true;
  const port = Number(match[1]);
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function isLoopbackOrigin(value) {
  try {
    const parsed = new URL(String(value || ''));
    return ['http:', 'https:'].includes(parsed.protocol)
      && !parsed.username
      && !parsed.password
      && ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(parsed.hostname.toLowerCase());
  } catch (_) {
    return false;
  }
}

function voiceMediaContract(req) {
  if (req.method !== 'POST') return null;
  if (req.path === '/api/voice/transcribe') {
    return {
      kind: 'AUDIO',
      mimeTypes: AUDIO_MIME_TYPES,
      maxBytes: MAX_AUDIO_BYTES,
      tooLargeMessage: '录音文件超过大小上限',
    };
  }
  if (req.path === '/api/voice/vision') {
    return {
      kind: 'IMAGE',
      mimeTypes: IMAGE_MIME_TYPES,
      maxBytes: MAX_IMAGE_BYTES,
      tooLargeMessage: '图片文件超过大小上限',
    };
  }
  return null;
}

function localRequestBoundary(req, _res, next) {
  if (!isLoopbackHostHeader(req.headers.host)) {
    return next(new XiaoNianError('LOCAL_HOST_REQUIRED', '小念接口仅接受本机回环请求', 421));
  }
  const origin = req.headers.origin;
  if (origin && !isLoopbackOrigin(origin)) {
    return next(new XiaoNianError('LOCAL_ORIGIN_REQUIRED', '小念接口拒绝非本机来源', 403));
  }
  if (req.path.startsWith('/api/') && ['POST', 'PUT', 'PATCH'].includes(req.method)) {
    const contentType = mediaType(req.headers['content-type']);
    const media = voiceMediaContract(req);
    if (media && !Object.hasOwn(media.mimeTypes, contentType)) {
      return next(new XiaoNianError('MEDIA_CONTENT_TYPE_REQUIRED', '媒体接口需要受支持的原始音频或图片类型', 415));
    }
    if (media) {
      const contentLength = Number(req.headers['content-length']);
      if (Number.isFinite(contentLength) && contentLength > media.maxBytes) {
        return next(new XiaoNianError(`VOICE_${media.kind}_TOO_LARGE`, media.tooLargeMessage, 413, { maxBytes: media.maxBytes }));
      }
    } else if (contentType !== 'application/json') {
      return next(new XiaoNianError('JSON_CONTENT_TYPE_REQUIRED', '修改请求必须使用 application/json', 415));
    }
  }
  return next();
}

function rawMediaBody({ kind, maxBytes, tooLargeMessage }) {
  const parser = express.raw({ type: () => true, limit: maxBytes, inflate: false });
  return (req, res, next) => parser(req, res, (error) => {
    if (!error) return next();
    if (error?.type === 'entity.too.large' || Number(error?.status) === 413) {
      return next(new XiaoNianError(`VOICE_${kind}_TOO_LARGE`, tooLargeMessage, 413, { maxBytes }));
    }
    return next(new XiaoNianError('MEDIA_BODY_INVALID', '无法读取媒体请求体', 400));
  });
}

const parseAudioBody = rawMediaBody({ kind: 'AUDIO', maxBytes: MAX_AUDIO_BYTES, tooLargeMessage: '录音文件超过大小上限' });
const parseImageBody = rawMediaBody({ kind: 'IMAGE', maxBytes: MAX_IMAGE_BYTES, tooLargeMessage: '图片文件超过大小上限' });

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

const CONTROL_PANEL_SNAPSHOT_ERROR_PREFIX = 'CONTROL_PANEL_';

function isControlPanelSnapshotError(error) {
  return String(error?.code || '').startsWith(CONTROL_PANEL_SNAPSHOT_ERROR_PREFIX);
}

function offlineDeviceSnapshot(error) {
  const normalized = asXiaoNianError(error);
  return {
    ok: true,
    devices: [],
    gatewayReachable: false,
    lastError: normalized.message,
    error: {
      code: normalized.code,
      message: normalized.message,
    },
  };
}

async function deviceSnapshotPayload(runtime) {
  try {
    const devices = (await runtime.controlPanelClient.listDevices()).map(summarizeDevice);
    return {
      ok: true,
      devices,
      gatewayReachable: true,
      lastError: '',
    };
  } catch (error) {
    if (isControlPanelSnapshotError(error)) return offlineDeviceSnapshot(error);
    throw error;
  }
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
    ycyEnabled: settings.ycyEnabled,
    ycyPause: runtime.outputScheduler.ycyPauseStatus?.() || { paused: false, remainingMs: 0, pauseUntil: null, reason: '' },
    dglabEnabled: settings.dglabEnabled,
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
    ycySpeedRawMax: settings.ycySpeedRawMax,
    ycyModeMax: settings.ycyModeMax,
    maxValue: settings.strengthMax,
    maxDurationMs: settings.maxDurationMs,
    cooldownMs: settings.cooldownMs,
    defaultDeviceId: settings.defaultDeviceId,
    automationPaused: runtime.autoPilot.status().paused,
    watchdog: runtime.watchdog.status(),
    controllerHub: { ok: true, unrestricted: true, owner: null },
  };
}

function outputInput(body = {}, source = 'manual') {
  return {
    deviceId: body.deviceId,
    deviceType: body.deviceType,
    capability: body.capability || body.deviceCapability,
    channel: body.channel,
    ycyChannel: body.ycyChannel,
    dglabChannel: body.dglabChannel,
    speedRaw: body.speedRaw,
    rawSpeed: body.rawSpeed,
    speedPercent: body.speedPercent,
    percent: body.percent,
    mode: body.mode,
    frames: body.frames,
    waveform: body.waveform,
    version: body.version,
    value: body.value ?? body.intensity ?? body.voltage,
    durationMs: body.durationMs,
    source,
  };
}

function strictWaveformProjectEnvelope(body, allowed, code) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new XiaoNianError(code, '波形工程请求必须是对象', 400);
  }
  const unsupported = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unsupported.length) {
    throw new XiaoNianError(code, '波形工程请求包含不支持字段', 400, { fields: unsupported });
  }
  if (!body.project || typeof body.project !== 'object' || Array.isArray(body.project)) {
    throw new XiaoNianError('WAVEFORM_PROJECT_REQUIRED', '需要波形工程对象', 400);
  }
  return body;
}

function strictScenePreviewEnvelope(body, allowed, code) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new XiaoNianError(code, '场景预演请求必须是对象', 400);
  }
  const unsupported = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unsupported.length) {
    throw new XiaoNianError(code, '场景预演请求包含不支持字段', 400, { fields: unsupported });
  }
  return body;
}

function tavernOutputSource(req) {
  return req.headers['x-st-source'] === 'sillytavern-hud'
    ? 'sillytavern-hud'
    : 'sillytavern-ai';
}

function settingsReduceSafety(previous = {}, next = {}) {
  if (previous.enabled === true && next.enabled !== true) return true;
  if (previous.strengthEnabled === true && next.strengthEnabled !== true) return true;
  if (previous.shockEnabled === true && next.shockEnabled !== true) return true;
  if (previous.ycyEnabled === true && next.ycyEnabled !== true) return true;
  if (previous.dglabEnabled === true && next.dglabEnabled !== true) return true;
  if (previous.safetyConsentAccepted === true && next.safetyConsentAccepted !== true) return true;
  if (previous.aiAutonomy === 'active' && next.aiAutonomy !== 'active') return true;
  return ['strengthMax', 'voltageMax', 'ycySpeedRawMax', 'ycyModeMax', 'dglabIntensityMax', 'maxDurationMs'].some((field) => (
    Number.isFinite(Number(previous[field]))
    && Number.isFinite(Number(next[field]))
    && Number(next[field]) < Number(previous[field])
  ));
}

async function saveSettings(runtime, patch) {
  const previous = runtime.settings.get();
  const settings = runtime.settings.save(patch || {});
  runtime.resumeAutomation?.('settings-saved') || runtime.autoPilot.applySettings();
  let stopped = null;
  if (settingsReduceSafety(previous, settings)) {
    runtime.replayPlayer?.cancelAll?.('settings-safety-reduced');
    const gameState = runtime.games.getState();
    stopped = gameState.running || gameState.stopping
      ? await runtime.games.stop('settings-safety-reduced')
      : await runtime.outputScheduler.emergencyStop('settings-safety-reduced');
  }
  return { settings, stopped };
}

async function handleYcyVoiceClimax(runtime, input = {}) {
  const mapped = runtime.ycyFeatures.mapVoiceClimax(input || {});
  if (mapped.event?.safetyPlan?.type !== 'stop-all') {
    return { ...mapped, runtimeDispatch: { type: 'observe-only', reason: mapped.event?.safetyPlan?.reason || 'below-threshold' } };
  }
  const reason = mapped.event.safetyPlan.reason || 'ycy-voice-climax';
  const result = await runtime.emergencyStop(reason);
  return {
    ...mapped,
    event: { ...mapped.event, dispatch: 'runtime.emergencyStop' },
    runtimeDispatch: { type: 'emergency-stop', reason, result },
  };
}

const YCY_PAUSE_FIELDS = new Set(['durationMs', 'stopDuration', 'deviceId', 'reason', 'source']);
const YCY_AUDIO_PREVIEW_FIELDS = new Set(['deviceId', 'channels', 'writeHz', 'maxDurationMs']);
const YCY_AUDIO_SESSION_FIELDS = new Set(['previewId']);
const YCY_AUDIO_SAMPLE_FIELDS = new Set(['sequence', 'intensity', 'value', 'rms', 'sensitivity', 'attackMs', 'releaseMs']);
const YCY_AUDIO_STOP_FIELDS = new Set(['reason']);

function cleanRouteString(value, fallback = '', max = 120) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  return (text || fallback).slice(0, max);
}

function normalizeYcyPauseInput(input = {}) {
  assertNoYcySecrets(input);
  const unsupported = Object.keys(input || {}).filter((key) => !YCY_PAUSE_FIELDS.has(key));
  if (unsupported.length) {
    throw new XiaoNianError('YCY_PAUSE_FIELD_UNSUPPORTED', 'YCY 暂停输入包含不支持字段', 400, { fields: unsupported });
  }
  const rawDurationMs = input.durationMs !== undefined
    ? input.durationMs
    : input.stopDuration !== undefined
      ? Number(input.stopDuration) * 1000
      : undefined;
  const durationMs = Number(rawDurationMs);
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    throw new XiaoNianError('YCY_PAUSE_DURATION_INVALID', 'YCY 暂停时长必须大于 0', 400);
  }
  return {
    durationMs: Math.min(60_000, Math.max(1, Math.round(durationMs))),
    deviceId: cleanRouteString(input.deviceId, '', 120),
    reason: cleanRouteString(input.reason, 'ycy-timed-pause', 120),
  };
}

function strictYcyAudioInput(input, allowed, code) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError(code, 'YCY 音频跟随请求必须是对象', 400);
  }
  assertNoYcySecrets(input);
  const unsupported = Object.keys(input).filter((key) => !allowed.has(key));
  if (unsupported.length) {
    throw new XiaoNianError(code, 'YCY 音频跟随请求包含不支持字段', 400, { fields: unsupported });
  }
  return input;
}

async function handleYcyAudioReactive(runtime, input = {}, source = 'manual-audio-reactive') {
  const mapped = runtime.ycyFeatures.mapAudioReactive(input || {});
  const suggested = mapped.event?.suggestedOutput;
  if (!suggested || Number(suggested.speedRaw || 0) <= 0) {
    return {
      ...mapped,
      runtimeDispatch: {
        type: 'observe-only',
        reason: suggested ? 'non-positive-suggested-output' : 'zero-intensity',
      },
    };
  }
  return {
    ...mapped,
    runtimeDispatch: { type: 'preview-required', reason: 'server-preview-session-required', source },
  };
}

async function handleYcyAudioPreview(runtime, input = {}, source = 'manual-audio-follow') {
  const body = strictYcyAudioInput(input, YCY_AUDIO_PREVIEW_FIELDS, 'YCY_AUDIO_PREVIEW_FIELD_UNSUPPORTED');
  return runtime.outputScheduler.createYcyAudioPreview({
    deviceId: body.deviceId,
    channels: body.channels,
    writeHz: body.writeHz,
    maxDurationMs: body.maxDurationMs,
    source,
  });
}

async function handleYcyAudioSessionOpen(runtime, input = {}, source = 'manual-audio-follow') {
  const body = strictYcyAudioInput(input, YCY_AUDIO_SESSION_FIELDS, 'YCY_AUDIO_SESSION_FIELD_UNSUPPORTED');
  return runtime.outputScheduler.openYcyAudioSession({ previewId: body.previewId, source });
}

async function handleYcyAudioPreviewCancel(runtime, previewId, input = {}, source = 'manual-audio-follow') {
  const body = strictYcyAudioInput(input, YCY_AUDIO_STOP_FIELDS, 'YCY_AUDIO_PREVIEW_CANCEL_FIELD_UNSUPPORTED');
  return runtime.outputScheduler.cancelYcyAudioPreview({
    previewId,
    source,
    reason: cleanRouteString(body.reason, 'preview-cancelled', 120),
  });
}

async function handleYcyAudioSample(runtime, sessionId, input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('YCY_AUDIO_SAMPLE_FIELD_UNSUPPORTED', 'YCY 音频跟随请求必须是对象', 400);
  }
  const admission = runtime.outputScheduler.admitYcyAudioSample({ sessionId, sequence: input.sequence });
  try {
    const body = strictYcyAudioInput(input, YCY_AUDIO_SAMPLE_FIELDS, 'YCY_AUDIO_SAMPLE_FIELD_UNSUPPORTED');
    const session = runtime.outputScheduler.getYcyAudioSession(sessionId);
    if (!session) throw new XiaoNianError('YCY_AUDIO_SESSION_STALE', '音频跟随会话已停止', 409);
    const mapped = runtime.ycyFeatures.mapAudioReactive({
      ...(body.rms !== undefined ? { rms: body.rms } : {}),
      ...(body.intensity !== undefined ? { intensity: body.intensity } : {}),
      ...(body.value !== undefined ? { value: body.value } : {}),
      ...(body.sensitivity !== undefined ? { sensitivity: body.sensitivity } : {}),
      ...(body.attackMs !== undefined ? { attackMs: body.attackMs } : {}),
      ...(body.releaseMs !== undefined ? { releaseMs: body.releaseMs } : {}),
      channels: session.channels,
      writeHz: session.writeHz,
      durationMs: session.updateTimeoutMs,
    }, { persist: false });
    const update = await runtime.outputScheduler.completeYcyAudioSample(admission, {
      speedRaw: mapped.event?.suggestedOutput?.speedRaw || 0,
    });
    return {
      ...mapped,
      event: { ...mapped.event, dispatch: 'runtime.outputScheduler.live-session' },
      runtimeDispatch: { type: 'audio-follow-update', ...update },
    };
  } catch (error) {
    runtime.outputScheduler.releaseYcyAudioSampleAdmission(admission);
    throw error;
  }
}

async function handleYcyAudioSessionStop(runtime, sessionId, input = {}) {
  const body = strictYcyAudioInput(input, YCY_AUDIO_STOP_FIELDS, 'YCY_AUDIO_STOP_FIELD_UNSUPPORTED');
  return runtime.outputScheduler.stopYcyAudioSession({
    sessionId,
    reason: cleanRouteString(body.reason, 'manual-audio-follow-stop', 120),
  });
}

async function handleYcyPause(runtime, input = {}, source = 'manual-ycy-pause') {
  const normalized = normalizeYcyPauseInput(input || {});
  return runtime.outputScheduler.pauseYcy({ ...normalized, source });
}

function installLatencyTracing(app, runtime) {
  const latency = runtime.latencyDiagnostics;
  if (!latency || typeof latency.mark !== 'function') return;
  app.use((req, res, next) => {
    if (!String(req.path || '').startsWith('/api/')) return next();
    const mark = latency.mark();
    res.on('finish', () => {
      latency.recordHttp({
        method: req.method,
        route: latencyRouteLabel(req),
        statusCode: res.statusCode,
        durationMs: latency.elapsed(mark),
      });
    });
    next();
  });
}

function latencyRouteLabel(req) {
  const routePath = req.route?.path;
  if (typeof routePath === 'string' && routePath) {
    return `${req.baseUrl || ''}${routePath}`;
  }
  return req.path;
}

function createTavernRouter(runtime) {
  const router = express.Router();
  router.get('/status', asyncRoute(async (_req, res) => res.json(await statusPayload(runtime))));
  router.get('/devices', asyncRoute(async (_req, res) => res.json(await deviceSnapshotPayload(runtime))));
  router.get('/devices/:deviceId/monitor-stream', asyncRoute(async (req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.flushHeaders?.();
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
  const start = asyncRoute(async (req, res) => res.json(await runtime.outputScheduler.start(outputInput(req.body, tavernOutputSource(req)))));
  router.post('/command', start);
  router.post('/test-pulse', start);
  router.post('/shock', asyncRoute(async (req, res) => res.json(await runtime.outputScheduler.start({ ...outputInput(req.body, tavernOutputSource(req)), capability: 'shock' }))));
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
    res.json(await runtime.outputScheduler.start(outputInput(body, tavernOutputSource(req))));
  }));
  router.post('/stop', asyncRoute(async (req, res) => {
    const body = req.body || {};
    if (body.deviceId && body.deviceCapability) return res.json(await runtime.outputScheduler.stop({ deviceId: body.deviceId, capability: body.deviceCapability, source: 'sillytavern-stop' }));
    res.json(await runtime.emergencyStop('tavern-stop-all'));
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
  router.post('/game/start', (req, res, next) => { try {
    res.json(runtime.games.start(req.body?.type, req.body?.config, { deviceId: req.body?.deviceId, source: 'sillytavern-ai' }));
  } catch (error) { next(error); } });
  router.post('/game/adjust', (req, res, next) => { try { res.json(runtime.games.adjust(req.body?.config, 'sillytavern-ai')); } catch (error) { next(error); } });
  router.post('/game/trigger', asyncRoute(async (req, res) => res.json(await runtime.games.trigger(req.body?.event, req.body?.data, 'sillytavern-ai'))));
  router.post('/game/stop', asyncRoute(async (_req, res) => res.json(await runtime.games.stop('tavern-game-stop'))));
  router.get('/gddz/ycy/mappings', (_req, res) => res.json(runtime.ycyFeatures.listMappings()));
  router.post('/gddz/ycy/recording/import', (req, res, next) => {
    try { res.json(runtime.ycyFeatures.importRecording(req.body || {})); } catch (error) { next(error); }
  });
  router.post('/gddz/ycy/recording/play', asyncRoute(async (req, res) => {
    const body = req.body || {};
    let recording = body.recording;
    if (body.recordingId) {
      recording = runtime.ycyFeatures.getRecording(body.recordingId);
      if (!recording) throw new XiaoNianError('YCY_RECORDING_NOT_FOUND', '未找到 YCY 录制回放', 404);
    }
    res.json(await runtime.replayPlayer.playYcyRecording({ ...body, ...(recording ? { recording } : {}) }));
  }));
  router.post('/gddz/ycy/replay/:playbackId/stop', asyncRoute(async (req, res) => {
    res.json(await runtime.replayPlayer.stop(req.params.playbackId, req.body?.reason || 'sillytavern-hud-replay-stop'));
  }));
  router.post('/gddz/dglab/pulse/preview', (req, res, next) => {
    try { res.json(runtime.replayCompiler.compileDglabPulse(req.body || {})); } catch (error) { next(error); }
  });
  router.post('/gddz/dglab/pulse/play', asyncRoute(async (req, res) => {
    res.json(await runtime.replayPlayer.playDglabPulse(req.body || {}));
  }));
  router.post('/gddz/dglab/replay/:playbackId/stop', asyncRoute(async (req, res) => {
    res.json(await runtime.replayPlayer.stop(req.params.playbackId, req.body?.reason || 'sillytavern-hud-dglab-replay-stop'));
  }));
  router.post('/gddz/ycy/voice-climax', asyncRoute(async (req, res) => {
    res.json(await handleYcyVoiceClimax(runtime, req.body || {}));
  }));
  router.post('/gddz/ycy/audio-reactive', asyncRoute(async (req, res) => {
    res.json(await handleYcyAudioReactive(runtime, req.body || {}, 'tavern-audio-reactive'));
  }));
  router.post('/gddz/ycy/audio-follow/previews', asyncRoute(async (req, res) => {
    res.json(await handleYcyAudioPreview(runtime, req.body || {}, 'tavern-audio-follow'));
  }));
  router.post('/gddz/ycy/audio-follow/previews/:previewId/cancel', asyncRoute(async (req, res) => {
    res.json(await handleYcyAudioPreviewCancel(runtime, req.params.previewId, req.body || {}, 'tavern-audio-follow'));
  }));
  router.post('/gddz/ycy/audio-follow/sessions', asyncRoute(async (req, res) => {
    res.json(await handleYcyAudioSessionOpen(runtime, req.body || {}, 'tavern-audio-follow'));
  }));
  router.post('/gddz/ycy/audio-follow/sessions/:sessionId/stop', asyncRoute(async (req, res) => {
    res.json(await handleYcyAudioSessionStop(runtime, req.params.sessionId, req.body || {}));
  }));
  router.post('/gddz/ycy/pause', asyncRoute(async (req, res) => {
    res.json(await handleYcyPause(runtime, req.body || {}, 'tavern-ycy-pause'));
  }));
  router.all('/provision/*', provisionUnavailable);
  router.all('/provision', provisionUnavailable);
  return router;
}

function createApp(runtime, { frontendDir = path.join(__dirname, '..', 'frontend', 'dist') } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(localRequestBoundary);
  installLatencyTracing(app, runtime);
  app.post([
    '/api/gddz/ycy/audio-follow/sessions/:sessionId/samples',
    '/api/tavern/gddz/ycy/audio-follow/sessions/:sessionId/samples',
  ], express.json({ limit: '8kb' }), asyncRoute(async (req, res) => {
    res.json(await handleYcyAudioSample(runtime, req.params.sessionId, req.body || {}));
  }));
  // A valid 2 MB .pulse file is wrapped in a small JSON envelope.
  app.use(express.json({ limit: '3mb' }));
  app.get('/api/health', asyncRoute(async (_req, res) => res.json(await statusPayload(runtime))));
  app.get('/api/settings', (_req, res) => res.json({ ok: true, settings: runtime.settings.get() }));
  app.put('/api/settings', asyncRoute(async (req, res) => {
    const { settings, stopped } = await saveSettings(runtime, req.body || {});
    res.json({ ok: true, settings, stopped });
  }));
  app.get('/api/pet/preferences', (_req, res) => res.json({ ok: true, preferences: runtime.petPreferences.get() }));
  app.put('/api/pet/preferences', (req, res, next) => {
    try {
      const body = strictPetPreferenceEnvelope(req.body || {}, ['preferences', 'expectedRevision']);
      res.json({
        ok: true,
        preferences: runtime.savePetPreferences(body.preferences || {}, { expectedRevision: body.expectedRevision }),
      });
    } catch (error) { next(error); }
  });
  app.post('/api/pet/preferences/migrate', (req, res, next) => {
    try {
      const body = strictPetPreferenceEnvelope(req.body || {}, ['version', 'legacy', 'expectedRevision']);
      res.json(runtime.migratePetPreferences(body));
    } catch (error) { next(error); }
  });
  app.post('/api/pet/preferences/reset', (req, res, next) => {
    try {
      const body = strictPetPreferenceEnvelope(req.body || {}, ['expectedRevision']);
      res.json({
        ok: true,
        preferences: runtime.resetPetPreferences({ expectedRevision: body.expectedRevision }),
      });
    } catch (error) { next(error); }
  });
  app.get('/api/persona', (_req, res) => res.json({ ok: true, persona: runtime.persona.get() }));
  app.put('/api/persona', (req, res, next) => {
    try { res.json({ ok: true, persona: runtime.persona.save(req.body || {}) }); } catch (error) { next(error); }
  });
  app.post('/api/role-cards/preview', (req, res, next) => {
    try {
      const body = req.body || {};
      const input = Object.hasOwn(body, 'content') ? body.content : Object.hasOwn(body, 'card') ? body.card : body;
      res.json(runtime.roleCards.preview(input));
    } catch (error) { next(error); }
  });
  app.post('/api/role-cards/apply', (req, res, next) => {
    try { res.json(runtime.roleCards.apply(req.body || {})); } catch (error) { next(error); }
  });
  app.get('/api/role-cards/export', (req, res, next) => {
    try { res.json(runtime.roleCards.export(String(req.query.format || 'xiaonian'))); } catch (error) { next(error); }
  });
  app.get('/api/devices', asyncRoute(async (_req, res) => res.json(await deviceSnapshotPayload(runtime))));
  app.post('/api/devices/:deviceId/report-delay', asyncRoute(async (req, res) => res.json({ ok: true, result: await runtime.controlPanelClient.setReportDelay(req.params.deviceId, req.body?.ms) })));
  app.post('/api/output/start', asyncRoute(async (req, res) => res.json(await runtime.outputScheduler.start(outputInput(req.body, 'manual')))));
  app.post('/api/output/stop', asyncRoute(async (req, res) => res.json(await runtime.outputScheduler.stop({ ...req.body, source: 'manual-stop' }))));
  app.post('/api/output/stop-all', asyncRoute(async (_req, res) => res.json(await runtime.emergencyStop('manual-emergency-stop'))));
  app.get('/api/watchdog', (_req, res) => res.json({ ok: true, watchdog: runtime.watchdog.status() }));
  app.post('/api/watchdog/recover', asyncRoute(async (_req, res) => res.json({ ok: true, lease: await runtime.outputScheduler.recoverWatchdog() })));
  app.get('/api/chat/history/:sessionId', (req, res) => res.json({ ok: true, history: runtime.xiaonian.getHistory(req.params.sessionId) }));
  app.delete('/api/chat/history/:sessionId', (req, res) => res.json(runtime.xiaonian.clearHistory(req.params.sessionId)));
  app.post('/api/chat', asyncRoute(async (req, res) => res.json(await runtime.xiaonian.chat({
    sessionId: req.body?.sessionId,
    message: req.body?.message,
    source: 'ai',
  }))));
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
  app.post('/api/voice/transcribe', parseAudioBody, asyncRoute(async (req, res) => {
    res.json(await runtime.voice.transcribe({ buffer: req.body, mimeType: mediaType(req.headers['content-type']) }));
  }));
  app.post('/api/voice/vision', parseImageBody, asyncRoute(async (req, res) => {
    res.json(await runtime.voice.analyzeImage({
      buffer: req.body,
      mimeType: mediaType(req.headers['content-type']),
      prompt: req.query.prompt,
    }));
  }));
  app.get('/api/waveforms', (req, res) => res.json({ ok: true, waveforms: runtime.waveforms.list({ query: req.query.q }) }));
  app.get('/api/waveform-projects/target-profiles', (_req, res) => res.json({
    ok: true,
    profiles: runtime.waveformProjects.profiles(),
    dispatch: 'metadata-only-no-device-write',
  }));
  app.post('/api/waveform-projects/normalize', (req, res, next) => {
    try {
      const body = strictWaveformProjectEnvelope(req.body, ['project'], 'WAVEFORM_PROJECT_NORMALIZE_FIELD_UNSUPPORTED');
      res.json({ ok: true, project: runtime.waveformProjects.normalize(body.project) });
    } catch (error) { next(error); }
  });
  app.post('/api/waveform-projects/compile', (req, res, next) => {
    try {
      const body = strictWaveformProjectEnvelope(req.body, ['project', 'bindings'], 'WAVEFORM_PROJECT_COMPILE_FIELD_UNSUPPORTED');
      res.json({ ok: true, plan: runtime.waveformProjects.compile(body.project, { bindings: body.bindings }) });
    } catch (error) { next(error); }
  });
  app.post('/api/scene-projects/v2/preview/start', (req, res, next) => {
    try {
      const body = strictScenePreviewEnvelope(req.body, ['scene', 'expectedSceneId', 'revision'], 'SCENE_V2_PREVIEW_START_FIELD_UNSUPPORTED');
      if (!body.scene || typeof body.scene !== 'object' || Array.isArray(body.scene)) {
        throw new XiaoNianError('SCENE_V2_PREVIEW_SCENE_REQUIRED', '需要场景草稿对象', 400);
      }
      res.json({ ok: true, run: runtime.sceneProjects.start(body.scene, {
        expectedSceneId: body.expectedSceneId,
        revision: body.revision,
      }) });
    } catch (error) { next(error); }
  });
  app.get('/api/scene-projects/v2/preview/:runId', (req, res, next) => {
    try { res.json({ ok: true, run: runtime.sceneProjects.status(req.params.runId) }); } catch (error) { next(error); }
  });
  app.post('/api/scene-projects/v2/preview/:runId/advance', (req, res, next) => {
    try {
      const body = strictScenePreviewEnvelope(req.body, ['logicalAtMs', 'leaseId'], 'SCENE_V2_PREVIEW_ADVANCE_FIELD_UNSUPPORTED');
      res.json({ ok: true, ...runtime.sceneProjects.advanceTo(req.params.runId, body.logicalAtMs, { leaseId: body.leaseId }) });
    } catch (error) { next(error); }
  });
  app.post('/api/scene-projects/v2/preview/:runId/stop', (req, res, next) => {
    try {
      const body = strictScenePreviewEnvelope(req.body || {}, ['reason', 'leaseId'], 'SCENE_V2_PREVIEW_STOP_FIELD_UNSUPPORTED');
      res.json({ ok: true, ...runtime.sceneProjects.stop(req.params.runId, body.reason || 'manual-scene-preview-stop', { leaseId: body.leaseId }) });
    } catch (error) { next(error); }
  });
  app.post('/api/scene-projects/v2/preview/:runId/disconnect', (req, res, next) => {
    try {
      const body = strictScenePreviewEnvelope(req.body, ['slotId', 'reason', 'leaseId'], 'SCENE_V2_PREVIEW_DISCONNECT_FIELD_UNSUPPORTED');
      if (!body.slotId) throw new XiaoNianError('SCENE_V2_PREVIEW_SLOT_REQUIRED', '需要断开的场景设备实例', 400);
      res.json({ ok: true, ...runtime.sceneProjects.disconnectSlot(req.params.runId, body.slotId, body.reason || 'preview-slot-disconnect', { leaseId: body.leaseId }) });
    } catch (error) { next(error); }
  });
  app.post('/api/waveforms/import', (req, res, next) => { try { res.json(runtime.waveforms.import(req.body || {})); } catch (error) { next(error); } });
  app.post('/api/waveforms/import-pulse', (req, res, next) => { try { res.json(runtime.waveforms.importPulse(req.body || {})); } catch (error) { next(error); } });
  app.post('/api/waveforms/draft', (req, res, next) => { try { res.json({ ok: true, waveform: runtime.waveforms.draft(req.body || {}) }); } catch (error) { next(error); } });
  app.post('/api/waveforms/:id/feedback', (req, res, next) => { try { res.json(runtime.waveforms.recordFeedback(req.params.id, req.body || {})); } catch (error) { next(error); } });
  app.post('/api/waveforms/:id/play', asyncRoute(async (req, res) => res.json(await runtime.waveforms.play(req.params.id, req.body || {}))));
  app.post('/api/waveforms/playback/:id/stop', asyncRoute(async (req, res) => res.json(await runtime.waveforms.stop(req.params.id))));
  app.get('/api/gddz/ycy/mappings', (_req, res) => res.json(runtime.ycyFeatures.listMappings()));
  app.post('/api/gddz/ycy/personality/import', (req, res, next) => {
    try { res.json(runtime.ycyFeatures.importPersonality(req.body || {})); } catch (error) { next(error); }
  });
  app.post('/api/gddz/ycy/pattern/import', (req, res, next) => {
    try { res.json(runtime.ycyFeatures.importPattern(req.body || {})); } catch (error) { next(error); }
  });
  app.post('/api/gddz/ycy/recording/import', (req, res, next) => {
    try { res.json(runtime.ycyFeatures.importRecording(req.body || {})); } catch (error) { next(error); }
  });
  app.post('/api/gddz/ycy/recording/play', asyncRoute(async (req, res) => {
    const body = req.body || {};
    let recording = body.recording;
    if (body.recordingId) {
      recording = runtime.ycyFeatures.getRecording(body.recordingId);
      if (!recording) throw new XiaoNianError('YCY_RECORDING_NOT_FOUND', '未找到 YCY 录制回放', 404);
    }
    res.json(await runtime.replayPlayer.playYcyRecording({ ...body, ...(recording ? { recording } : {}) }));
  }));
  app.post('/api/gddz/ycy/replay/:playbackId/stop', asyncRoute(async (req, res) => {
    res.json(await runtime.replayPlayer.stop(req.params.playbackId, req.body?.reason || 'manual-replay-stop'));
  }));
  app.post('/api/gddz/dglab/pulse/preview', (req, res, next) => {
    try { res.json(runtime.replayCompiler.compileDglabPulse(req.body || {})); } catch (error) { next(error); }
  });
  app.post('/api/gddz/dglab/pulse/play', asyncRoute(async (req, res) => {
    res.json(await runtime.replayPlayer.playDglabPulse(req.body || {}));
  }));
  app.post('/api/gddz/dglab/replay/:playbackId/stop', asyncRoute(async (req, res) => {
    res.json(await runtime.replayPlayer.stop(req.params.playbackId, req.body?.reason || 'manual-dglab-replay-stop'));
  }));
  app.post('/api/gddz/ycy/feedback', (req, res, next) => {
    try { res.json(runtime.ycyFeatures.recordFeedback(req.body || {})); } catch (error) { next(error); }
  });
  app.post('/api/gddz/ycy/voice-climax', asyncRoute(async (req, res) => res.json(await handleYcyVoiceClimax(runtime, req.body || {}))));
  app.post('/api/gddz/ycy/audio-reactive', asyncRoute(async (req, res) => res.json(await handleYcyAudioReactive(runtime, req.body || {}))));
  app.post('/api/gddz/ycy/audio-follow/previews', asyncRoute(async (req, res) => res.json(await handleYcyAudioPreview(runtime, req.body || {}))));
  app.post('/api/gddz/ycy/audio-follow/previews/:previewId/cancel', asyncRoute(async (req, res) => res.json(await handleYcyAudioPreviewCancel(runtime, req.params.previewId, req.body || {}))));
  app.post('/api/gddz/ycy/audio-follow/sessions', asyncRoute(async (req, res) => res.json(await handleYcyAudioSessionOpen(runtime, req.body || {}))));
  app.post('/api/gddz/ycy/audio-follow/sessions/:sessionId/stop', asyncRoute(async (req, res) => res.json(await handleYcyAudioSessionStop(runtime, req.params.sessionId, req.body || {}))));
  app.post('/api/gddz/ycy/pause', asyncRoute(async (req, res) => res.json(await handleYcyPause(runtime, req.body || {}))));
  app.get('/api/logs', (req, res) => res.json({ ok: true, entries: runtime.audit.list(req.query.limit) }));
  app.get('/api/audit', (req, res) => res.json({ ok: true, overall: 'informational', entries: runtime.audit.list(req.query.limit || 80) }));
  app.get('/api/diagnostics/latency', (req, res) => res.json(runtime.latencyDiagnostics.summary({ recentLimit: req.query.limit })));
  app.get('/api/game/state', (_req, res) => res.json(runtime.games.getState()));
  app.get('/api/game/context', (_req, res) => res.json(runtime.games.context()));
  app.post('/api/game/start', (req, res, next) => {
    try { res.json(runtime.games.start(req.body?.type, req.body?.config, { deviceId: req.body?.deviceId, source: 'manual-game' })); } catch (error) { next(error); }
  });
  app.post('/api/game/adjust', (req, res, next) => {
    try { res.json(runtime.games.adjust(req.body?.config, 'manual-game')); } catch (error) { next(error); }
  });
  app.post('/api/game/trigger', asyncRoute(async (req, res) => res.json(await runtime.games.trigger(req.body?.event, req.body?.data, 'manual-game'))));
  app.post('/api/game/stop', asyncRoute(async (_req, res) => res.json(await runtime.games.stop('manual-game-stop'))));
  app.get('/api/provision/status', (_req, res) => res.json({
    ok: true,
    available: false,
    owner: 'control-panel',
    code: 'PROVISION_NOT_AVAILABLE',
    message: '配网功能将在主客户端中提供',
  }));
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

module.exports = {
  createApp,
  createTavernRouter,
  deviceSnapshotPayload,
  isLoopbackHostHeader,
  isLoopbackOrigin,
  localRequestBoundary,
  provisionUnavailable,
  saveSettings,
  settingsReduceSafety,
  statusPayload,
  summarizeDevice,
};
