'use strict';

// 安全护栏：参考 integrations/sillytavern/src/config.js + cooldownManager.js + auditLog.js。
// 本地 SetupAssistantView 与酒馆 plugin 共用同一组语义：硬上限、冷却、总开关、急停、审计日志。
// 不直接调 MQTT；调用方（deviceSpiritService / chat.js）拿到 clamped 参数后自己下发。

const fs = require('fs');
const os = require('os');
const path = require('path');

const CACHE_DIR = path.join(os.homedir(), '.cache', 'control-panel');
const CONFIG_FILE = path.join(CACHE_DIR, 'safety-config.json');
const AUDIT_FILE = path.join(CACHE_DIR, 'safety-audit.log');
const AUDIT_MAX = 200;
const COOLDOWN_DEFAULTS = { min: 200, max: 60000 };

const REALTIME_GUARD_PROFILES = Object.freeze({
  sensitive: Object.freeze({
    warningLimitPct: 65,
    hardLimitPct: 82,
    recoveryLimitPct: 48,
    predictionHorizonMs: 1200,
    minSlopePctPerSecond: 7,
  }),
  standard: Object.freeze({
    warningLimitPct: 72,
    hardLimitPct: 90,
    recoveryLimitPct: 55,
    predictionHorizonMs: 900,
    minSlopePctPerSecond: 10,
  }),
  relaxed: Object.freeze({
    warningLimitPct: 82,
    hardLimitPct: 97,
    recoveryLimitPct: 65,
    predictionHorizonMs: 650,
    minSlopePctPerSecond: 14,
  }),
});

const DEFAULT_REALTIME_GUARD_CONFIG = Object.freeze({
  enabled: true,
  profile: 'standard',
  predictionMode: 'enforce',
  ...REALTIME_GUARD_PROFILES.standard,
  sampleWindowMs: 1800,
  minSamples: 4,
  minMonotonicRatio: 0.75,
  staleAfterMs: 1250,
  recoveryHoldMs: 1500,
  stopRetryMaxAttempts: 3,
  stopRetryDelayMs: 250,
  ignoreSimulated: true,
});

const DEFAULT_CONFIG = {
  enabled: false,
  deviceId: '',
  voltageMax: 50,        // 0-100 兜底上限（向后兼容）
  strengthMax: 50,       // 0-100 震动/强度（capability=strength）专属上限
  shockMax: 30,          // 0-100 电击（capability=shock）专属上限，默认更保守
  durationMaxMs: 5000,   // 单次最长持续
  durationMinMs: 200,    // 单次最短持续（避免「<」立即停没意义）
  cooldownMs: 3000,      // 距上次触发的最小间隔
  // 设备类型：shock（电击 DIANJI）/ strength（强度 TD01/PJ01/OSR6）
  capability: 'shock',
  // 自动 stop：本地能力层有自动 stop（runTestPulse 的 setTimeout 兜底），即使异常也不留尾
  autoStopFallbackMs: 5500,
  realtimeGuard: { ...DEFAULT_REALTIME_GUARD_CONFIG },
  updatedAt: null,
};

function ensureCacheDir() {
  try { fs.mkdirSync(CACHE_DIR, { recursive: true }); } catch (_) {}
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampNumber(value, min, max, fallback, digits = 3) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.max(min, Math.min(max, n)).toFixed(digits));
}

function normalizeRealtimeGuardConfig(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  const profile = Object.prototype.hasOwnProperty.call(REALTIME_GUARD_PROFILES, source.profile)
    ? source.profile
    : DEFAULT_REALTIME_GUARD_CONFIG.profile;
  const profileDefaults = REALTIME_GUARD_PROFILES[profile];
  const merged = { ...DEFAULT_REALTIME_GUARD_CONFIG, ...profileDefaults, ...source, profile };
  const hardLimitPct = clampNumber(merged.hardLimitPct, 20, 100, profileDefaults.hardLimitPct);
  const warningLimitPct = clampNumber(
    merged.warningLimitPct,
    1,
    Math.max(1, hardLimitPct - 0.1),
    Math.min(profileDefaults.warningLimitPct, hardLimitPct - 0.1),
  );
  const recoveryLimitPct = clampNumber(
    merged.recoveryLimitPct,
    0,
    Math.max(0, warningLimitPct - 0.1),
    Math.min(profileDefaults.recoveryLimitPct, warningLimitPct - 0.1),
  );
  return {
    enabled: merged.enabled !== false,
    profile,
    predictionMode: ['off', 'shadow', 'enforce'].includes(merged.predictionMode)
      ? merged.predictionMode
      : DEFAULT_REALTIME_GUARD_CONFIG.predictionMode,
    warningLimitPct,
    hardLimitPct,
    recoveryLimitPct,
    predictionHorizonMs: clampInt(merged.predictionHorizonMs, 250, 5000, profileDefaults.predictionHorizonMs),
    minSlopePctPerSecond: clampNumber(merged.minSlopePctPerSecond, 0.1, 1000, profileDefaults.minSlopePctPerSecond),
    sampleWindowMs: clampInt(merged.sampleWindowMs, 500, 5000, DEFAULT_REALTIME_GUARD_CONFIG.sampleWindowMs),
    minSamples: clampInt(merged.minSamples, 3, 12, DEFAULT_REALTIME_GUARD_CONFIG.minSamples),
    minMonotonicRatio: clampNumber(merged.minMonotonicRatio, 0.5, 1, DEFAULT_REALTIME_GUARD_CONFIG.minMonotonicRatio),
    staleAfterMs: clampInt(merged.staleAfterMs, 250, 10000, DEFAULT_REALTIME_GUARD_CONFIG.staleAfterMs),
    recoveryHoldMs: clampInt(merged.recoveryHoldMs, 250, 10000, DEFAULT_REALTIME_GUARD_CONFIG.recoveryHoldMs),
    stopRetryMaxAttempts: clampInt(
      merged.stopRetryMaxAttempts,
      1,
      5,
      DEFAULT_REALTIME_GUARD_CONFIG.stopRetryMaxAttempts,
    ),
    stopRetryDelayMs: clampInt(
      merged.stopRetryDelayMs,
      50,
      5000,
      DEFAULT_REALTIME_GUARD_CONFIG.stopRetryDelayMs,
    ),
    ignoreSimulated: true,
  };
}

function readConfig() {
  try {
    if (!fs.existsSync(CONFIG_FILE)) return { ...DEFAULT_CONFIG };
    const raw = fs.readFileSync(CONFIG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return normalizeConfig({ ...DEFAULT_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) });
  } catch (e) {
    return { ...DEFAULT_CONFIG };
  }
}

function writeConfig(input) {
  ensureCacheDir();
  const next = normalizeConfig({ ...DEFAULT_CONFIG, ...(input || {}) });
  next.updatedAt = new Date().toISOString();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2), 'utf8');
  return next;
}

function normalizeConfig(input) {
  const c = { ...DEFAULT_CONFIG, ...(input || {}) };
  c.enabled = Boolean(c.enabled);
  c.deviceId = typeof c.deviceId === 'string' ? c.deviceId.trim().slice(0, 96) : '';
  c.voltageMax = clampInt(c.voltageMax, 0, 100, DEFAULT_CONFIG.voltageMax);
  c.strengthMax = clampInt(c.strengthMax, 0, 100, (Number.isFinite(Number(c.voltageMax)) ? c.voltageMax : DEFAULT_CONFIG.strengthMax));
  c.shockMax = clampInt(c.shockMax, 0, 100, DEFAULT_CONFIG.shockMax);
  c.durationMaxMs = clampInt(c.durationMaxMs, 200, 30000, DEFAULT_CONFIG.durationMaxMs);
  c.durationMinMs = clampInt(c.durationMinMs, 50, c.durationMaxMs, DEFAULT_CONFIG.durationMinMs);
  c.cooldownMs = clampInt(c.cooldownMs, COOLDOWN_DEFAULTS.min, COOLDOWN_DEFAULTS.max, DEFAULT_CONFIG.cooldownMs);
  if (c.durationMinMs > c.durationMaxMs) c.durationMinMs = c.durationMaxMs;
  c.capability = ['shock', 'strength'].includes(c.capability) ? c.capability : DEFAULT_CONFIG.capability;
  c.autoStopFallbackMs = clampInt(c.autoStopFallbackMs, 500, 60000, DEFAULT_CONFIG.autoStopFallbackMs);
  c.realtimeGuard = normalizeRealtimeGuardConfig(c.realtimeGuard);
  return c;
}

// 内存态：最后一次成功触发时间（启动时清零）
let lastTriggerAt = 0;

function getLastTriggerAt() {
  return lastTriggerAt;
}

function setLastTriggerAt(at) {
  // 显式处理 0：调用方传 0 是「重置冷却窗口」的语义；否则按数字写入。
  const n = Number(at);
  lastTriggerAt = Number.isFinite(n) ? n : Date.now();
}

function getConfig() {
  return readConfig();
}

function setConfig(input = {}) {
  const next = writeConfig(input);
  return next;
}

// 钳制：把用户/AI 给的 voltage/duration 收到 [voltageMax, durationMin..durationMax] 区间
// 返回 { voltage, durationMs, clamped, reason }
// reason: 'ok' | 'clamped-voltage' | 'clamped-duration' | 'clamped-both'
function clamp(value, durationMs, capability) {
  const cfg = readConfig();
  const v = clampInt(value, 0, 100, 0);
  const d = clampInt(durationMs, 50, 60000, cfg.durationMinMs);
  // 按能力选封顶：震动用电击的更保守，缺省回退到 voltageMax
  const cap = String(capability || '');
  const ceiling = cap === 'strength' ? (Number.isFinite(Number(cfg.strengthMax)) ? cfg.strengthMax : cfg.voltageMax)
    : cap === 'shock' ? (Number.isFinite(Number(cfg.shockMax)) ? cfg.shockMax : cfg.voltageMax)
    : cfg.voltageMax;
  const cv = Math.min(v, ceiling);
  const cd = Math.min(Math.max(d, cfg.durationMinMs), cfg.durationMaxMs);
  let reason = 'ok';
  if (cv !== v && cd !== d) reason = 'clamped-both';
  else if (cv !== v) reason = 'clamped-voltage';
  else if (cd !== d) reason = 'clamped-duration';
  return {
    voltage: cv,
    durationMs: cd,
    clamped: cv !== v || cd !== d,
    reason,
    raw: { value: v, durationMs: d },
    usedCeiling: cap === 'strength' ? cfg.strengthMax : (cap === 'shock' ? cfg.shockMax : cfg.voltageMax),
    ceiling: { voltageMax: cfg.voltageMax, strengthMax: cfg.strengthMax, shockMax: cfg.shockMax, durationMaxMs: cfg.durationMaxMs, durationMinMs: cfg.durationMinMs },
  };
}

// 冷却检查：是否允许触发；返回 { allowed, remainingMs }
function checkCooldown() {
  const cfg = readConfig();
  const now = Date.now();
  const dt = now - lastTriggerAt;
  if (lastTriggerAt === 0) return { allowed: true, remainingMs: 0 };
  if (dt >= cfg.cooldownMs) return { allowed: true, remainingMs: 0 };
  return { allowed: false, remainingMs: cfg.cooldownMs - dt };
}

function recordAudit(entry) {
  ensureCacheDir();
  const numOrNull = (v) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  const record = {
    at: new Date().toISOString(),
    source: String(entry?.source || 'unknown'),
    deviceId: String(entry?.deviceId || ''),
    action: String(entry?.action || ''),
    capability: String(entry?.capability || ''),
    voltage: numOrNull(entry?.voltage),
    durationMs: numOrNull(entry?.durationMs),
    rawVoltage: numOrNull(entry?.rawVoltage),
    rawDurationMs: numOrNull(entry?.rawDurationMs),
    clampReason: String(entry?.clampReason || ''),
    cooldownRemainingMs: numOrNull(entry?.cooldownRemainingMs),
    status: ['ok', 'clamped', 'cooldown', 'rejected', 'failed', 'emergency'].includes(entry?.status) ? entry.status : 'ok',
    note: String(entry?.note || ''),
  };
  try {
    fs.appendFileSync(AUDIT_FILE, JSON.stringify(record) + '\n', 'utf8');
  } catch (_) { /* best-effort */ }
  return record;
}

function listAudit(limit = 50) {
  const n = Math.max(1, Math.min(AUDIT_MAX, Math.round(Number(limit) || 50)));
  try {
    if (!fs.existsSync(AUDIT_FILE)) return [];
    const raw = fs.readFileSync(AUDIT_FILE, 'utf8');
    const lines = raw.split('\n').filter(Boolean);
    const out = [];
    for (let i = lines.length - 1; i >= 0 && out.length < n; i--) {
      try {
        const obj = JSON.parse(lines[i]);
        if (obj && typeof obj === 'object') out.push(obj);
      } catch (_) { /* skip */ }
    }
    return out;
  } catch (_) {
    return [];
  }
}

function clearAudit() {
  ensureCacheDir();
  try { fs.writeFileSync(AUDIT_FILE, '', 'utf8'); } catch (_) {}
  return { ok: true };
}

function getStatus() {
  const cfg = readConfig();
  const cd = checkCooldown();
  return {
    config: cfg,
    lastTriggerAt: lastTriggerAt || null,
    cooldown: cd,
  };
}

module.exports = {
  getConfig,
  setConfig,
  clamp,
  checkCooldown,
  recordAudit,
  listAudit,
  clearAudit,
  getStatus,
  getLastTriggerAt,
  setLastTriggerAt,
  DEFAULT_CONFIG,
  DEFAULT_REALTIME_GUARD_CONFIG,
  REALTIME_GUARD_PROFILES,
  normalizeRealtimeGuardConfig,
};
