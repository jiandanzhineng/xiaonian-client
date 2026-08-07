'use strict';

const { XiaoNianError } = require('../errors');

const SAFETY_CONSENT_VERSION = '2026-08-05';
const DEFAULT_SETTINGS = Object.freeze({
  enabled: false,
  strengthEnabled: true,
  shockEnabled: true,
  ycyEnabled: false,
  dglabEnabled: false,
  safetyConsentVersion: '',
  aiAutonomy: 'active',
  defaultDeviceId: '',
  strengthMax: 50,
  voltageMax: 20,
  ycySpeedRawMax: 20,
  ycyModeMax: 7,
  dglabIntensityMax: 80,
  minDurationMs: 200,
  maxDurationMs: 5000,
  cooldownMs: 3000,
  reportDelayMs: 1000,
  voiceMode: 'browser',
  voiceName: '',
  sensorLoopEnabled: false,
  proactiveEnabled: false,
  proactiveIntervalSeconds: 120,
});

function finiteNumber(value, field) {
  const raw = typeof value === 'string' ? value.trim() : value;
  if (raw === '' || raw === null || typeof raw === 'boolean' || !Number.isFinite(Number(raw))) {
    throw new XiaoNianError('INVALID_SETTINGS', `${field} 必须是有限数字`, 400);
  }
  return Number(raw);
}

function clamp(value, min, max, field) {
  return Math.round(Math.min(max, Math.max(min, finiteNumber(value, field))));
}

function booleanValue(value, field) {
  if (value === true || value === false) return value;
  throw new XiaoNianError('INVALID_SETTINGS', `${field} 必须是布尔值`, 400);
}

class SettingsService {
  constructor(store) {
    this.store = store;
    this.settings = this.normalize(store.read('settings', DEFAULT_SETTINGS), DEFAULT_SETTINGS);
  }

  normalize(input = {}, base = this.settings || DEFAULT_SETTINGS) {
    const next = { ...DEFAULT_SETTINGS, ...base };
    const boolFields = ['enabled', 'strengthEnabled', 'shockEnabled', 'ycyEnabled', 'dglabEnabled', 'sensorLoopEnabled', 'proactiveEnabled'];
    for (const field of boolFields) if (input[field] !== undefined) next[field] = booleanValue(input[field], field);
    if (input.safetyConsentVersion !== undefined) next.safetyConsentVersion = String(input.safetyConsentVersion || '').trim().slice(0, 40);
    if (input.aiAutonomy !== undefined) {
      const value = String(input.aiAutonomy || '').trim();
      if (!['active', 'passive'].includes(value)) throw new XiaoNianError('INVALID_SETTINGS', 'aiAutonomy 必须是 active 或 passive', 400);
      next.aiAutonomy = value;
    }
    if (input.defaultDeviceId !== undefined) next.defaultDeviceId = String(input.defaultDeviceId || '').trim().slice(0, 160);
    if (input.strengthMax !== undefined) next.strengthMax = clamp(input.strengthMax, 0, 255, 'strengthMax');
    if (input.voltageMax !== undefined) next.voltageMax = clamp(input.voltageMax, 0, 100, 'voltageMax');
    if (input.ycySpeedRawMax !== undefined) next.ycySpeedRawMax = clamp(input.ycySpeedRawMax, 0, 40, 'ycySpeedRawMax');
    if (input.ycyModeMax !== undefined) next.ycyModeMax = clamp(input.ycyModeMax, 0, 7, 'ycyModeMax');
    if (input.dglabIntensityMax !== undefined) next.dglabIntensityMax = clamp(input.dglabIntensityMax, 0, 200, 'dglabIntensityMax');
    if (input.minDurationMs !== undefined) next.minDurationMs = clamp(input.minDurationMs, 50, 30000, 'minDurationMs');
    if (input.maxDurationMs !== undefined) next.maxDurationMs = clamp(input.maxDurationMs, 100, 30000, 'maxDurationMs');
    if (next.minDurationMs > next.maxDurationMs) next.minDurationMs = next.maxDurationMs;
    if (input.cooldownMs !== undefined) next.cooldownMs = clamp(input.cooldownMs, 0, 60000, 'cooldownMs');
    if (input.reportDelayMs !== undefined) next.reportDelayMs = clamp(input.reportDelayMs, 100, 60000, 'reportDelayMs');
    if (input.voiceMode !== undefined) {
      const value = String(input.voiceMode || '').trim();
      if (value !== 'browser') throw new XiaoNianError('VOICE_MODE_UNSUPPORTED', '本版本仅支持浏览器语音', 400);
      next.voiceMode = value;
    }
    if (input.voiceName !== undefined) next.voiceName = String(input.voiceName || '').trim().slice(0, 120);
    if (input.proactiveIntervalSeconds !== undefined) next.proactiveIntervalSeconds = clamp(input.proactiveIntervalSeconds, 30, 3600, 'proactiveIntervalSeconds');
    return next;
  }

  get() {
    return {
      ...this.settings,
      safetyConsentAccepted: this.settings.safetyConsentVersion === SAFETY_CONSENT_VERSION,
      safetyConsentRequiredVersion: SAFETY_CONSENT_VERSION,
      deepseekConfigured: Boolean(process.env.DEEPSEEK_API_KEY),
    };
  }

  save(patch = {}) {
    if ('apiKey' in patch || 'deepseekApiKey' in patch || 'groqApiKey' in patch) {
      throw new XiaoNianError('SECRET_PERSISTENCE_DISABLED', '密钥只能通过进程环境变量提供', 400);
    }
    this.settings = this.normalize(patch, this.settings);
    this.store.write('settings', this.settings);
    return this.get();
  }
}

module.exports = { DEFAULT_SETTINGS, SAFETY_CONSENT_VERSION, SettingsService };
