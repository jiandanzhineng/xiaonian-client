'use strict';

const adapterRegistry = require('./deviceAdapters/registry');
const thirdPartyBridgeService = require('./thirdPartyBridgeService');

const EXECUTE_CONFIRMATION = 'RUN_NATIVE_OUTPUT';

const PRIORITY = {
  emergency: 100,
  localPlay: 90,
  manual: 80,
  tavern: 65,
  ai: 60,
  game: 55,
  voice: 52,
  screen: 45,
  sensor: 42,
};

const DEFAULT_LIMITS = {
  maxIntensity: 60,
  maxDurationMs: 5000,
  minDurationMs: 50,
};

const CAPABILITY_ALIASES = {
  pulse: ['shock', 'dualChannelPulse'],
  shock: ['shock', 'dualChannelPulse'],
  strength: ['strength', 'vibration'],
  vibration: ['vibration', 'strength'],
  waveform: ['waveform'],
  dualChannelPulse: ['dualChannelPulse', 'shock'],
};

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function cleanString(value, fallback = '', max = 120) {
  const text = String(value ?? '').trim();
  return (text || fallback).slice(0, max);
}

function normalizeSource(source) {
  const key = cleanString(source, 'ai', 40);
  if (key === 'play') return 'localPlay';
  return Object.prototype.hasOwnProperty.call(PRIORITY, key) ? key : 'ai';
}

function getPriority(source) {
  return PRIORITY[normalizeSource(source)] || PRIORITY.ai;
}

function normalizeTargets(intent = {}) {
  if (Array.isArray(intent.targets) && intent.targets.length) return intent.targets;
  if (Array.isArray(intent.devices) && intent.devices.length) return intent.devices;
  const id = cleanString(intent.deviceId || intent.id, '', 100);
  return id ? [{ id, capability: intent.capability, intensity: intent.intensity ?? intent.value, durationMs: intent.durationMs }] : [];
}

function boundedWaveformFrames(target = {}, intent = {}) {
  const source = target.waveformFrames || target.frames || intent.waveformFrames || intent.frames;
  if (!Array.isArray(source)) return undefined;
  return source.slice(0, 100).map((frame) => {
    if (!frame || typeof frame !== 'object' || Array.isArray(frame)) return frame;
    return {
      freqs: Array.isArray(frame.freqs) ? frame.freqs.slice(0, 4) : frame.freqs,
      strengths: Array.isArray(frame.strengths) ? frame.strengths.slice(0, 4) : frame.strengths,
    };
  });
}

function resolveCapability(requestedCapability, device) {
  const desired = cleanString(requestedCapability, 'strength', 40);
  const candidates = CAPABILITY_ALIASES[desired] || [desired];
  const available = new Set(device.outputCapabilities || []);
  return candidates.find((capability) => available.has(capability)) || '';
}

function normalizeLimits(input = {}) {
  return {
    maxIntensity: clampNumber(input.maxIntensity, 0, 100, DEFAULT_LIMITS.maxIntensity),
    maxDurationMs: clampNumber(input.maxDurationMs, DEFAULT_LIMITS.minDurationMs, 30000, DEFAULT_LIMITS.maxDurationMs),
    minDurationMs: clampNumber(input.minDurationMs, 1, DEFAULT_LIMITS.maxDurationMs, DEFAULT_LIMITS.minDurationMs),
  };
}

function shouldYieldToLocalPlay(source, context = {}) {
  if (!context.localPlayActive) return false;
  return !['emergency', 'localPlay', 'manual'].includes(normalizeSource(source));
}

function isConflict(source, targetId, context = {}) {
  const owner = context.activeOwner || null;
  if (!owner || !targetId) return false;
  if (normalizeSource(source) === 'emergency') return false;
  const ownerDeviceIds = Array.isArray(owner.deviceIds) ? owner.deviceIds : [];
  const ownsDevice = owner.deviceId === targetId || ownerDeviceIds.includes(targetId);
  if (!ownsDevice) return false;
  const requester = cleanString(context.requesterId || source, '', 80);
  return requester && owner.clientId && requester !== owner.clientId;
}

function planIntent(intent = {}, context = {}) {
  const source = normalizeSource(intent.source || context.source);
  const kind = cleanString(intent.kind || intent.type || 'output', 'output', 40);
  const limits = normalizeLimits({ ...DEFAULT_LIMITS, ...(context.limits || {}), ...(intent.limits || {}) });
  const nowMs = Number(context.nowMs) || Date.now();
  const devices = Array.isArray(context.devices) ? context.devices : [];
  const deviceMap = new Map(devices.map((device) => [String(device.id || ''), adapterRegistry.normalizeDevice(device)]));
  const targets = normalizeTargets(intent);
  const actions = [];
  const rejected = [];

  if (shouldYieldToLocalPlay(source, context) && kind !== 'stop') {
    return {
      ok: true,
      mode: 'yielded-to-local-play',
      source,
      priority: getPriority(source),
      actions,
      rejected: targets.map((target) => ({
        deviceId: cleanString(target.id, '', 100),
        reason: '本地玩法运行中，AI/屏幕/游戏事件只做剧情适配，不抢设备档位。',
      })),
      audit: { safety: 'yield-to-local-play', plannedAt: new Date(nowMs).toISOString() },
    };
  }

  for (const target of targets) {
    const deviceId = cleanString(target.id || target.deviceId, '', 100);
    const device = deviceMap.get(deviceId) || adapterRegistry.normalizeDevice(target);
    if (!deviceId) {
      rejected.push({ deviceId: '', reason: '缺少 deviceId' });
      continue;
    }
    if (isConflict(source, deviceId, context)) {
      rejected.push({ deviceId, reason: '设备正在被更高优先级或其他控制端占用' });
      continue;
    }

    if (kind === 'stop' || source === 'emergency') {
      const stopCapabilities = device.outputCapabilities.length ? device.outputCapabilities : ['strength', 'shock'];
      for (const capability of stopCapabilities) {
        actions.push({
          deviceId,
          capability,
          action: 'stop',
          intensity: 0,
          durationMs: 0,
          reason: cleanString(intent.reason, '急停/停止输出', 160),
        });
      }
      continue;
    }

    const capability = resolveCapability(target.capability || intent.capability, device);
    if (!capability) {
      rejected.push({
        deviceId,
        reason: `设备不支持请求的输出能力：${cleanString(target.capability || intent.capability, 'strength', 40)}`,
      });
      continue;
    }
    const requestedIntensity = target.intensity ?? target.value ?? intent.intensity ?? intent.value;
    const requestedDurationMs = target.durationMs ?? intent.durationMs;
    const intensity = clampNumber(requestedIntensity, 0, limits.maxIntensity, Math.min(30, limits.maxIntensity));
    const durationMs = clampNumber(requestedDurationMs, limits.minDurationMs, limits.maxDurationMs, Math.min(1200, limits.maxDurationMs));
    actions.push({
      deviceId,
      capability,
      action: 'set',
      intensity,
      requestedIntensity: Number(requestedIntensity),
      durationMs,
      requestedDurationMs: Number(requestedDurationMs),
      waveformId: cleanString(target.waveformId || intent.waveformId, '', 100),
      waveformFrames: boundedWaveformFrames(target, intent),
      channel: cleanString(target.channel || intent.channel, 'A', 8).toUpperCase(),
      reason: cleanString(target.reason || intent.reason, '小念编排输出', 160),
      mustStopAt: new Date(nowMs + durationMs).toISOString(),
    });
  }

  return {
    ok: rejected.length === 0,
    mode: context.localPlayActive ? 'local-play' : 'autonomous',
    source,
    priority: getPriority(source),
    actions,
    rejected,
    audit: {
      safety: 'planned-only',
      limits,
      plannedAt: new Date(nowMs).toISOString(),
    },
  };
}

function deviceById(devices = [], id = '') {
  return (Array.isArray(devices) ? devices : []).find((device) => String(device?.id || '') === String(id || '')) || null;
}

function toDeviceSpiritSource(source) {
  const normalized = normalizeSource(source);
  if (['ai', 'voice', 'screen', 'tavern'].includes(normalized)) return 'ai';
  if (normalized === 'localPlay' || normalized === 'game') return 'system';
  return 'manual';
}

function toNativeCapability(capability) {
  const key = cleanString(capability, '', 40);
  if (key === 'shock' || key === 'dualChannelPulse') return 'shock';
  if (key === 'strength' || key === 'vibration') return 'strength';
  return '';
}

function buildExecutionPlan(plan = {}, context = {}) {
  const devices = Array.isArray(context.devices) ? context.devices : [];
  const executable = [];
  const thirdPartyExecutable = [];
  const rejected = Array.isArray(plan.rejected) ? [...plan.rejected] : [];

  for (const action of Array.isArray(plan.actions) ? plan.actions : []) {
    const device = deviceById(devices, action.deviceId);
    const normalizedDevice = adapterRegistry.normalizeDevice(device || { id: action.deviceId });
    if (normalizedDevice.adapterId !== 'native-control-panel') {
      const bridge = thirdPartyBridgeService.findBridgeForDevice(normalizedDevice, context);
      if (bridge) {
        thirdPartyExecutable.push({
          ...action,
          bridge,
          adapterId: normalizedDevice.adapterId,
          brand: normalizedDevice.brand,
          device: normalizedDevice,
        });
        continue;
      }
      rejected.push({
        deviceId: action.deviceId,
        capability: action.capability,
        reason: '该品牌协议执行器尚未接入，且未配置可用第三方桥；当前只能预演。',
      });
      continue;
    }
    const capability = toNativeCapability(action.capability);
    if (!capability) {
      rejected.push({
        deviceId: action.deviceId,
        capability: action.capability,
        reason: '当前原生执行器仅支持 strength/shock 两类安全能力。',
      });
      continue;
    }
    executable.push({ ...action, nativeCapability: capability });
  }

  return {
    ok: rejected.length === 0,
    executable,
    thirdPartyExecutable,
    rejected,
  };
}

async function executePlan(plan = {}, context = {}) {
  const execution = buildExecutionPlan(plan, context);
  const source = toDeviceSpiritSource(plan.source || context.source);
  const results = [];
  const thirdPartyResults = [];

  if (!execution.executable.length && !execution.thirdPartyExecutable.length) {
    return {
      ok: false,
      executed: 0,
      results,
      rejected: execution.rejected,
      audit: {
        safety: 'no-executable-native-actions',
        plannedAt: plan.audit?.plannedAt || new Date().toISOString(),
        executedAt: new Date().toISOString(),
      },
    };
  }

  const deviceSpiritService = require('./deviceSpiritService');
  for (const action of execution.executable) {
    try {
      if (action.action === 'stop') {
        const result = await deviceSpiritService.stopOutput({
          deviceId: action.deviceId,
          capability: action.nativeCapability,
          source,
          recordAudit: source === 'ai' || source === 'bridge' || source === 'manual',
          note: action.reason || '编排器停止输出',
        });
        results.push({ ok: true, deviceId: action.deviceId, action: 'stop', capability: action.nativeCapability, result });
        continue;
      }

      const value255 = clampNumber((Number(action.intensity) / 100) * 255, 0, 255, 0);
      const result = await deviceSpiritService.runTestPulse({
        deviceId: action.deviceId,
        capability: action.nativeCapability,
        value: value255,
        durationMs: action.durationMs,
        source,
        sustain: false,
        waitForCompletion: true,
        route: 'orchestrator',
      });
      results.push({ ok: true, deviceId: action.deviceId, action: 'set', capability: action.nativeCapability, result });
    } catch (error) {
      results.push({
        ok: false,
        deviceId: action.deviceId,
        action: action.action,
        capability: action.nativeCapability,
        error: error?.message || String(error),
        code: error?.code || 'ORCHESTRATOR_EXECUTE_ACTION_FAILED',
      });
    }
  }

  for (const action of execution.thirdPartyExecutable) {
    try {
      const result = await thirdPartyBridgeService.executeAction(action, action.device, action.bridge, {
        ...context,
        source: plan.source || context.source,
      });
      thirdPartyResults.push({
        ok: true,
        deviceId: action.deviceId,
        action: action.action,
        capability: action.capability,
        bridgeId: action.bridge.id,
        adapterId: action.adapterId,
        result,
      });
    } catch (error) {
      thirdPartyResults.push({
        ok: false,
        deviceId: action.deviceId,
        action: action.action,
        capability: action.capability,
        bridgeId: action.bridge?.id || '',
        adapterId: action.adapterId,
        error: error?.message || String(error),
        code: error?.code || 'ORCHESTRATOR_THIRD_PARTY_ACTION_FAILED',
      });
    }
  }

  const failed = [...results, ...thirdPartyResults].filter((item) => !item.ok);
  return {
    ok: failed.length === 0 && execution.rejected.length === 0,
    executed: [...results, ...thirdPartyResults].filter((item) => item.ok).length,
    results: [...results, ...thirdPartyResults],
    thirdPartyExecuted: thirdPartyResults.filter((item) => item.ok).length,
    rejected: execution.rejected,
    audit: {
      safety: 'native-execution',
      plannedAt: plan.audit?.plannedAt || new Date().toISOString(),
      executedAt: new Date().toISOString(),
    },
  };
}

async function executeIntent(intent = {}, context = {}) {
  const plan = planIntent(intent, context);
  const execution = await executePlan(plan, context);
  return { ...execution, plan };
}

module.exports = {
  PRIORITY,
  DEFAULT_LIMITS,
  EXECUTE_CONFIRMATION,
  planIntent,
  buildExecutionPlan,
  executePlan,
  executeIntent,
  normalizeSource,
  resolveCapability,
};
