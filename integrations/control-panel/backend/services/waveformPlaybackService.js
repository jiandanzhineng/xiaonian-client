'use strict';

const crypto = require('crypto');

const adapterRegistry = require('./deviceAdapters/registry');
const orchestrator = require('./multiDeviceOrchestratorService');
const waveformLibrary = require('./waveformLibraryService');

const PREVIEW_CONFIRMATION = 'RUN_LOW_INTENSITY_WAVEFORM';
const PREVIEW_TTL_MS = 5 * 60 * 1000;
const MAX_PREVIEW_INTENSITY = 15;
const MIN_PREVIEW_DURATION_MS = 500;
const MAX_PREVIEW_DURATION_MS = 3000;
const MAX_PREVIEW_SESSIONS = 128;
const DG_LAB_FRAME_MS = 100;

const previewSessions = new Map();

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function cleanString(value, fallback = '', max = 120) {
  const text = String(value ?? '').trim();
  return (text || fallback).slice(0, max);
}

function makeError(code, message, status = 400, details = undefined) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  if (details !== undefined) error.details = details;
  return error;
}

function resampleSamples(samplesInput = [], targetCount = 1) {
  const samples = (Array.isArray(samplesInput) ? samplesInput : [])
    .map((value) => clampNumber(value, 0, 100, 0));
  const count = clampNumber(targetCount, 1, 400, 1);
  if (!samples.length) return Array(count).fill(0);
  if (samples.length === 1) return Array(count).fill(samples[0]);
  if (count === 1) return [samples[0]];

  return Array.from({ length: count }, (_, index) => {
    const sourcePosition = (index / (count - 1)) * (samples.length - 1);
    const left = Math.floor(sourcePosition);
    const right = Math.min(samples.length - 1, Math.ceil(sourcePosition));
    const ratio = sourcePosition - left;
    return Math.round(samples[left] + ((samples[right] - samples[left]) * ratio));
  });
}

function compileDgLabFrames(waveformInput = {}, options = {}) {
  const waveform = waveformLibrary.normalizeWaveform(waveformInput);
  if (!waveform.samples.length) {
    throw makeError('WAVEFORM_SAMPLES_REQUIRED', '波形没有可播放的采样点。', 400);
  }
  const durationMs = clampNumber(
    options.durationMs,
    MIN_PREVIEW_DURATION_MS,
    MAX_PREVIEW_DURATION_MS,
    Math.min(MAX_PREVIEW_DURATION_MS, waveform.playback.durationMs || 2000),
  );
  const frequencyMs = clampNumber(
    options.frequencyMs,
    10,
    1000,
    waveform.playback.frequencyMs || 80,
  );
  const frameCount = Math.max(1, Math.ceil(durationMs / DG_LAB_FRAME_MS));
  const samples = resampleSamples(waveform.samples, frameCount * 4);
  const frames = [];
  for (let index = 0; index < samples.length; index += 4) {
    frames.push({
      freqs: [frequencyMs, frequencyMs, frequencyMs, frequencyMs],
      strengths: samples.slice(index, index + 4),
    });
  }
  return {
    adapterId: 'dglab-coyote',
    protocol: 'dglab-v3-waveform-frames',
    durationMs,
    frequencyMs,
    frameMs: DG_LAB_FRAME_MS,
    frameCount: frames.length,
    frames,
  };
}

function resolveWaveform(input = {}) {
  if (input.waveform && typeof input.waveform === 'object') {
    return waveformLibrary.normalizeWaveform(input.waveform);
  }
  const waveform = waveformLibrary.getWaveformById(input.waveformId || input.id);
  if (waveform) return waveform;
  throw makeError('WAVEFORM_NOT_FOUND', '未找到要预览的波形。', 404);
}

function deviceById(devices = [], id = '') {
  return (Array.isArray(devices) ? devices : []).find((device) => String(device?.id || '') === String(id || '')) || null;
}

function cleanupPreviewSessions(nowMs = Date.now()) {
  for (const [token, session] of previewSessions) {
    if (session.expiresAtMs <= nowMs) previewSessions.delete(token);
  }
  while (previewSessions.size >= MAX_PREVIEW_SESSIONS) {
    const oldestToken = previewSessions.keys().next().value;
    if (!oldestToken) break;
    previewSessions.delete(oldestToken);
  }
}

function compileForDevice(waveform, normalizedDevice, options = {}) {
  if (normalizedDevice.adapterId === 'dglab-coyote') {
    return compileDgLabFrames(waveform, options);
  }
  throw makeError(
    'WAVEFORM_ADAPTER_COMPILER_MISSING',
    `${normalizedDevice.brand || '当前设备'}尚未接入本地波形帧转换器。`,
    409,
  );
}

function preparePreview(input = {}, context = {}) {
  const nowMs = Number(context.nowMs) || Date.now();
  cleanupPreviewSessions(nowMs);
  const waveform = resolveWaveform(input);
  const intensity = clampNumber(input.intensity, 1, MAX_PREVIEW_INTENSITY, 8);
  const durationMs = clampNumber(
    input.durationMs,
    MIN_PREVIEW_DURATION_MS,
    MAX_PREVIEW_DURATION_MS,
    Math.min(MAX_PREVIEW_DURATION_MS, waveform.playback.durationMs || 2000),
  );
  const channel = cleanString(input.channel, 'A', 8).toUpperCase();
  const devices = Array.isArray(context.devices) ? context.devices : [];
  const deviceId = cleanString(input.deviceId, '', 100);
  const rawDevice = deviceId ? deviceById(devices, deviceId) : null;
  const visualPoints = resampleSamples(waveform.samples, 64);
  const base = {
    ok: true,
    waveform,
    visualPoints,
    safety: {
      maxIntensity: MAX_PREVIEW_INTENSITY,
      maxDurationMs: MAX_PREVIEW_DURATION_MS,
      intensity,
      durationMs,
      requiresSecondConfirmation: true,
      confirmation: PREVIEW_CONFIRMATION,
    },
    compatibility: {
      executable: false,
      simulated: false,
      deviceId,
      adapterId: '',
      brand: '',
      transport: '',
      reason: deviceId ? '目标设备不可用。' : '选择支持波形的在线设备后可准备低强度试用。',
    },
    previewToken: '',
  };
  if (!deviceId) return base;
  if (!rawDevice) {
    base.compatibility.reason = '目标设备不存在。';
    return base;
  }

  const normalizedDevice = adapterRegistry.normalizeDevice(rawDevice);
  base.compatibility.adapterId = normalizedDevice.adapterId;
  base.compatibility.brand = normalizedDevice.brand;
  if (!normalizedDevice.connected) {
    base.compatibility.reason = '目标设备当前离线。';
    return base;
  }
  if (!normalizedDevice.outputCapabilities.includes('waveform')) {
    base.compatibility.reason = '目标设备没有声明波形输出能力。';
    return base;
  }

  let compiled;
  try {
    compiled = compileForDevice(waveform, normalizedDevice, { durationMs, frequencyMs: input.frequencyMs });
  } catch (error) {
    base.compatibility.reason = error?.message || String(error);
    return base;
  }

  const intent = {
    source: 'manual',
    capability: 'waveform',
    intensity,
    durationMs: compiled.durationMs,
    waveformId: waveform.id,
    waveformFrames: compiled.frames,
    channel,
    deviceId,
    reason: `波形低强度试用：${waveform.name}`,
  };
  const planContext = {
    ...context,
    devices,
    limits: {
      ...(context.limits || {}),
      maxIntensity: MAX_PREVIEW_INTENSITY,
      maxDurationMs: MAX_PREVIEW_DURATION_MS,
    },
  };
  const plan = orchestrator.planIntent(intent, planContext);
  const execution = orchestrator.buildExecutionPlan(plan, planContext);
  const executable = execution.thirdPartyExecutable[0] || execution.executable[0] || null;
  if (!executable) {
    base.compatibility.reason = execution.rejected[0]?.reason || '没有可用的波形执行器或第三方桥。';
    return { ...base, compiled: { ...compiled, frames: undefined } };
  }

  const transport = executable.bridge?.transport || 'native';
  const token = crypto.randomBytes(24).toString('hex');
  previewSessions.set(token, {
    token,
    waveform,
    intent,
    signature: waveform.signature,
    deviceId,
    createdAtMs: nowMs,
    expiresAtMs: nowMs + PREVIEW_TTL_MS,
  });
  return {
    ...base,
    compiled: { ...compiled, frames: undefined },
    compatibility: {
      executable: true,
      simulated: transport === 'mock',
      deviceId,
      adapterId: normalizedDevice.adapterId,
      brand: normalizedDevice.brand,
      transport,
      reason: transport === 'mock' ? '模拟桥已就绪，不会触发真实设备。' : '低强度试用已准备，等待再次确认。',
    },
    previewToken: token,
    expiresAt: new Date(nowMs + PREVIEW_TTL_MS).toISOString(),
  };
}

async function executePreview(input = {}, context = {}) {
  if (input.confirm !== PREVIEW_CONFIRMATION) {
    throw makeError(
      'WAVEFORM_PREVIEW_CONFIRMATION_REQUIRED',
      `低强度试用需要 confirm="${PREVIEW_CONFIRMATION}"。`,
      428,
    );
  }
  const token = cleanString(input.previewToken, '', 80);
  const session = previewSessions.get(token);
  previewSessions.delete(token);
  if (!session || session.expiresAtMs <= Date.now()) {
    throw makeError('WAVEFORM_PREVIEW_TOKEN_INVALID', '预览确认已失效，请重新准备试用。', 409);
  }

  const devices = Array.isArray(context.devices) ? context.devices : [];
  const rawDevice = deviceById(devices, session.deviceId);
  const normalizedDevice = adapterRegistry.normalizeDevice(rawDevice || { id: session.deviceId });
  if (!rawDevice || !normalizedDevice.connected) {
    throw makeError('WAVEFORM_PREVIEW_DEVICE_OFFLINE', '目标设备已经离线，未执行波形。', 409);
  }
  const currentWaveform = waveformLibrary.getWaveformById(session.waveform.id) || session.waveform;
  if (currentWaveform.signature !== session.signature) {
    throw makeError('WAVEFORM_PREVIEW_CHANGED', '波形内容已经变化，请重新预览后再试用。', 409);
  }

  const executionContext = {
    ...context,
    devices,
    limits: {
      ...(context.limits || {}),
      maxIntensity: MAX_PREVIEW_INTENSITY,
      maxDurationMs: MAX_PREVIEW_DURATION_MS,
    },
  };
  const result = await orchestrator.executeIntent(session.intent, executionContext);
  const first = result.results?.[0]?.result || null;
  const transport = first?.transport || '';
  return {
    ok: result.executed > 0 && result.results?.every((item) => item.ok),
    waveformId: session.waveform.id,
    deviceId: session.deviceId,
    result,
    evidence: {
      transport,
      simulated: transport === 'mock' || first?.result?.mocked === true,
      bridgeAccepted: result.executed > 0 && transport !== 'mock',
      stopScheduled: Boolean(first?.scheduledStop),
      hardwareReadbackVerified: false,
      note: '第三方桥只能证明指令已发送；真机读回仍需对应品牌协议提供状态确认。',
    },
  };
}

function resetPreviewSessions() {
  previewSessions.clear();
}

module.exports = {
  PREVIEW_CONFIRMATION,
  PREVIEW_TTL_MS,
  MAX_PREVIEW_INTENSITY,
  MAX_PREVIEW_DURATION_MS,
  resampleSamples,
  compileDgLabFrames,
  preparePreview,
  executePreview,
  resetPreviewSessions,
};
