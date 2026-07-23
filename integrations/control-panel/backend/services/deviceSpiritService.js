'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const deviceService = require('./deviceService');
const virtualDeviceService = require('./virtualDeviceService');
const playRegistryService = require('./playRegistryService');
const logger = require('./logService');
const safetyService = require('./safetyService');

const ACTUATOR_KEYS = ['shock', 'strength'];
const MAX_VALUE = 255;
const MIN_DURATION_MS = 50;
const MAX_DURATION_MS = 5000;

const CACHE_DIR = path.join(os.homedir(), '.cache', 'control-panel');
const CACHE_FILE = path.join(CACHE_DIR, 'device-spirit.json');
const PULSE_LOG_FILE = path.join(CACHE_DIR, 'device-spirit-pulses.log');
const PULSE_AUDIT_FILE = path.join(CACHE_DIR, 'device-spirit-audit.json');

const AI_PROVIDER_CATALOG = [
  { id: 'openai', label: 'OpenAI', chatSource: 'openai', defaultModel: 'gpt-4-turbo', models: ['gpt-4-turbo', 'gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'], baseUrlField: '', keyOptional: false },
  { id: 'openrouter', label: 'OpenRouter', chatSource: 'openrouter', defaultModel: 'openrouter/auto', models: ['openrouter/auto', 'anthropic/claude-3.5-sonnet', 'meta-llama/llama-3.1-405b-instruct', 'google/gemini-2.0-flash-exp:free'], baseUrlField: '', keyOptional: false },
  { id: 'deepseek', label: 'DeepSeek', chatSource: 'deepseek', defaultModel: 'deepseek-chat', models: ['deepseek-chat', 'deepseek-v4-flash', 'deepseek-reasoner'], baseUrlField: '', keyOptional: false },
  { id: 'siliconflow', label: 'SiliconFlow', chatSource: 'siliconflow', defaultModel: 'deepseek-ai/DeepSeek-V3', models: ['deepseek-ai/DeepSeek-V3', 'deepseek-ai/DeepSeek-V3-Flash', 'deepseek-ai/DeepSeek-R1', 'deepseek-ai/DeepSeek-V2.5', 'Qwen/Qwen2.5-72B-Instruct', 'Qwen/Qwen2.5-32B-Instruct'], baseUrlField: '', keyOptional: false },
  { id: 'aimlapi', label: 'AIMLAPI', chatSource: 'aimlapi', defaultModel: 'chatgpt-4o-latest', models: ['chatgpt-4o-latest', 'gpt-4o', 'claude-3-5-sonnet-latest', 'gemini-2.0-flash'], baseUrlField: '', keyOptional: false },
  { id: 'xai', label: 'xAI', chatSource: 'xai', defaultModel: 'grok-3-beta', models: ['grok-3-beta', 'grok-2', 'grok-2-mini'], baseUrlField: '', keyOptional: false },
  { id: 'custom', label: '自定义兼容接口', chatSource: 'custom', defaultModel: '', models: [], baseUrlField: 'custom_url', keyOptional: true },
];

function ensureCacheDir() {
  try { fs.mkdirSync(CACHE_DIR, { recursive: true }); } catch (_) {}
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

const DEFAULT_CHARACTER = {
  name: '小念',
  persona: '住在这台设备里的小妖精。主导但嘴碎，会用声音和触感推进剧情，自己也乐在其中。',
  style: '短句、拆句、贴脸。善用「嗯」「啊」「你猜」「要不要」「哼」。绝不客服腔。',
  intensity: 'auto',
  openingLine: '嗯……醒啦？先来一下，让你知道今天谁说了算。',
  rules: [
    '始终保持角色，绝不破戏，绝不说"作为一个 AI"。',
    '分析用户语言意图，主动推进剧情，不等用户推动。',
    '用户说停/不要/别→ 立即 stop_output。',
    '听真实意图，识别玩法触发词，匹配到就立刻 set_output。',
    '真机掉线：温柔安抚，不骂、不解释技术细节。',
    '用户抱怨强度：减半继续，或停一次再说。',
  ],
};

function defaultCharacter() {
  return JSON.parse(JSON.stringify(DEFAULT_CHARACTER));
}

function defaultConfig() {
  return {
    provider: 'openai',
    providerLabel: 'OpenAI',
    model: 'gpt-4-turbo',
    baseUrl: '',
    apiKey: '',
    apiKeySaved: false,
    functionCalling: true,
    character: defaultCharacter(),
    plays: [],
    customPlays: [],
    updatedAt: null,
  };
}

function normalizeCharacter(input) {
  const base = defaultCharacter();
  if (!input || typeof input !== 'object') return base;
  return {
    ...base,
    name: typeof input.name === 'string' && input.name.trim() ? input.name.trim().slice(0, 24) : base.name,
    persona: typeof input.persona === 'string' && input.persona.trim() ? input.persona.trim() : base.persona,
    style: typeof input.style === 'string' && input.style.trim() ? input.style.trim() : base.style,
    intensity: ['auto', 'low', 'medium', 'high'].includes(input.intensity) ? input.intensity : base.intensity,
    openingLine: typeof input.openingLine === 'string' ? input.openingLine.trim().slice(0, 200) : base.openingLine,
    rules: Array.isArray(input.rules) && input.rules.length > 0
      ? input.rules.map((r) => String(r)).filter(Boolean).slice(0, 12)
      : base.rules,
  };
}

function normalizePlays(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((p) => p && typeof p === 'object' && typeof p.id === 'string')
    .map((p) => {
      const def = playRegistryService.PLAY_DEFINITIONS[p.id] || playRegistryService.getPlay(p.id);
      const base = def || {
        id: p.id,
        deviceMap: { capability: 'shock', intensityRange: [10, 60], durationRange: [200, 1200] },
      };
      const dm = p.deviceMap && typeof p.deviceMap === 'object' ? p.deviceMap : {};
      return {
        id: p.id,
        title: typeof p.title === 'string' && p.title.trim() ? p.title.trim().slice(0, 32) : (base.title || p.id),
        triggerWords: Array.isArray(p.triggerWords) ? p.triggerWords.map(String).filter(Boolean).slice(0, 12) : (base.triggerWords || []),
        deviceMap: {
          capability: ['shock', 'strength'].includes(dm.capability) ? dm.capability : (base.deviceMap?.capability || 'shock'),
          intensityRange: Array.isArray(dm.intensityRange) && dm.intensityRange.length === 2
            ? [Math.max(0, Math.min(255, Number(dm.intensityRange[0]) || 0)), Math.max(0, Math.min(255, Number(dm.intensityRange[1]) || 0))]
            : (base.deviceMap?.intensityRange || [10, 60]),
          durationRange: Array.isArray(dm.durationRange) && dm.durationRange.length === 2
            ? [Math.max(50, Math.min(5000, Number(dm.durationRange[0]) || 50)), Math.max(50, Math.min(5000, Number(dm.durationRange[1]) || 50))]
            : (base.deviceMap?.durationRange || [200, 1200]),
        },
      };
    });
}

function readLocalConfig() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return defaultConfig();
    const raw = fs.readFileSync(CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const base = defaultConfig();
    const merged = { ...base, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    merged.character = normalizeCharacter(merged.character);
    merged.plays = normalizePlays(merged.plays);
    merged.customPlays = normalizeCustomPlays(merged.customPlays);
    return merged;
  } catch (e) {
    logger.warn('device-spirit', `config read failed: ${e?.message || e}`);
    return defaultConfig();
  }
}

function writeLocalConfig(next) {
  ensureCacheDir();
  const payload = { ...next, updatedAt: new Date().toISOString() };
  fs.writeFileSync(CACHE_FILE, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

function listProviderOptions() {
  return AI_PROVIDER_CATALOG.map((item) => ({
    id: item.id,
    label: item.label,
    defaultModel: item.defaultModel,
    models: Array.isArray(item.models) ? item.models : [],
    baseUrlField: item.baseUrlField,
    keyOptional: item.keyOptional,
  }));
}

function isReady(config) {
  if (!config) return false;
  const provider = String(config.provider || 'openai');
  const meta = AI_PROVIDER_CATALOG.find((item) => item.id === provider) || AI_PROVIDER_CATALOG[0];
  if (!String(config.model || '').trim()) return false;
  if (provider === 'custom') {
    return Boolean(String(config.baseUrl || '').trim()) && Boolean(config.apiKeySaved);
  }
  if (meta.keyOptional) return true;
  return Boolean(config.apiKeySaved);
}

function summarizeConfig(config) {
  const ready = isReady(config);
  return {
    ...config,
    providers: listProviderOptions(),
    ready,
  };
}

function maskConfig(config) {
  return {
    ...config,
    apiKey: '',
  };
}

function getConfig() {
  return maskConfig(summarizeConfig(readLocalConfig()));
}

function getRawConfig() {
  return summarizeConfig(readLocalConfig());
}

async function saveConfig(input = {}) {
  const current = readLocalConfig();
  const provider = String(input.provider || current.provider || 'openai');
  const meta = AI_PROVIDER_CATALOG.find((item) => item.id === provider) || AI_PROVIDER_CATALOG[0];
  const model = String(input.model || '').trim() || String(current.model || '').trim() || meta.defaultModel;
  const baseUrl = String(input.baseUrl || '').trim();
  const incomingKey = String(input.apiKey || '').trim();
  const nextKey = incomingKey || current.apiKey || '';
  const next = {
    provider: meta.id,
    providerLabel: meta.label,
    model,
    baseUrl: meta.baseUrlField ? baseUrl : '',
    apiKey: nextKey,
    apiKeySaved: Boolean(nextKey),
    functionCalling: true,
    character: normalizeCharacter(input.character !== undefined ? input.character : current.character),
    plays: normalizePlays(input.plays !== undefined ? input.plays : current.plays),
    customPlays: normalizeCustomPlays(input.customPlays !== undefined ? input.customPlays : current.customPlays),
  };
  return summarizeConfig(writeLocalConfig(next));
}

function listResolvedPlays() {
  const config = readLocalConfig();
  const base = playRegistryService.applyOverrides(playRegistryService.listPlays(), config.plays || []);
  const custom = normalizeCustomPlays(config.customPlays);
  return [...base, ...custom];
}

function normalizeCustomPlays(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((p) => p && typeof p === 'object' && typeof p.id === 'string' && p.id.startsWith('custom-'))
    .map((p) => {
      const dm = p.deviceMap && typeof p.deviceMap === 'object' ? p.deviceMap : {};
      const [ir0Raw, ir1Raw] = Array.isArray(dm.intensityRange) ? dm.intensityRange : [10, 60];
      const [dr0Raw, dr1Raw] = Array.isArray(dm.durationRange) ? dm.durationRange : [200, 1200];
      const ir = [Math.max(0, Math.min(255, Math.round(Number(ir0Raw) || 0))), Math.max(0, Math.min(255, Math.round(Number(ir1Raw) || 0)))].sort((a, b) => a - b);
      const dr = [Math.max(50, Math.min(5000, Math.round(Number(dr0Raw) || 50))), Math.max(50, Math.min(5000, Math.round(Number(dr1Raw) || 50)))].sort((a, b) => a - b);
      return {
        id: p.id,
        title: typeof p.title === 'string' && p.title.trim() ? p.title.trim().slice(0, 32) : 'AI 玩法',
        tag: typeof p.tag === 'string' && p.tag.trim() ? p.tag.trim().slice(0, 12) : 'AI',
        summary: typeof p.summary === 'string' ? p.summary.trim().slice(0, 200) : 'AI 在剧情里抽象出来的玩法。',
        triggerWords: Array.isArray(p.triggerWords) ? p.triggerWords.map(String).filter(Boolean).slice(0, 12) : [],
        deviceMap: {
          capability: ['shock', 'strength'].includes(dm.capability) ? dm.capability : 'shock',
          intensityRange: ir,
          durationRange: dr,
        },
        pattern: typeof p.pattern === 'string' ? p.pattern.trim().slice(0, 24) : 'ramp',
        rhythm: typeof p.rhythm === 'string' ? p.rhythm.trim().slice(0, 32) : 'unspecified',
        scenario: typeof p.scenario === 'string' && p.scenario.trim() ? p.scenario.trim().slice(0, 24) : undefined,
        context: typeof p.context === 'string' && p.context.trim() ? p.context.trim().slice(0, 160) : undefined,
        ruleOfOrigin: ['language-pattern', 'scene-scenario', 'manual'].includes(p.ruleOfOrigin) ? p.ruleOfOrigin : 'language-pattern',
        custom: true,
        proposedAt: typeof p.proposedAt === 'string' ? p.proposedAt : new Date().toISOString(),
      };
    })
    .slice(-100);
}

async function proposeCustomPlay(input = {}) {
  const name = String(input?.name || '').trim().slice(0, 32);
  if (!name) {
    const err = new Error('propose_play 失败：name 必填');
    err.status = 400; err.code = 'PROPOSE_PLAY_NAME_REQUIRED'; throw err;
  }
  const triggerWords = Array.isArray(input?.triggerWords)
    ? input.triggerWords.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 12)
    : [];
  if (triggerWords.length === 0) {
    const err = new Error('propose_play 失败：triggerWords 至少 1 个');
    err.status = 400; err.code = 'PROPOSE_PLAY_TRIGGERS_REQUIRED'; throw err;
  }
  const tag = String(input?.tag || name).trim().slice(0, 12) || name.slice(0, 12);
  const summary = String(input?.summary || `AI 在剧情里抽象出来的玩法：${name}`).trim().slice(0, 200);
  const scenario = String(input?.scenario || '').trim().slice(0, 24);
  const context = String(input?.context || '').trim().slice(0, 160);
  const ruleOfOrigin = ['language-pattern', 'scene-scenario', 'manual'].includes(input?.ruleOfOrigin)
    ? input.ruleOfOrigin
    : (scenario || context ? 'scene-scenario' : 'language-pattern');
  const capability = ['shock', 'strength'].includes(input?.capability) ? input.capability : 'shock';
  const [ir0, ir1] = Array.isArray(input?.intensityRange) ? input.intensityRange.map((v) => Number(v)) : [10, 60];
  const [dr0, dr1] = Array.isArray(input?.durationRange) ? input.durationRange.map((v) => Number(v)) : [200, 1200];
  const intensityRange = [
    Math.max(0, Math.min(255, Math.round(Number.isFinite(ir0) ? ir0 : 0))),
    Math.max(0, Math.min(255, Math.round(Number.isFinite(ir1) ? ir1 : 0))),
  ].sort((a, b) => a - b);
  const durationRange = [
    Math.max(50, Math.min(5000, Math.round(Number.isFinite(dr0) ? dr0 : 50))),
    Math.max(50, Math.min(5000, Math.round(Number.isFinite(dr1) ? dr1 : 50))),
  ].sort((a, b) => a - b);
  const pattern = String(input?.pattern || 'ramp').trim().slice(0, 24) || 'ramp';
  const rhythm = String(input?.rhythm || '').trim().slice(0, 32);

  const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const play = {
    id, title: name, tag, summary, triggerWords,
    deviceMap: { capability, intensityRange, durationRange },
    pattern, rhythm,
    scenario: scenario || undefined,
    context: context || undefined,
    ruleOfOrigin,
    custom: true, proposedAt: new Date().toISOString(),
  };

  const config = readLocalConfig();
  const current = normalizeCustomPlays(config.customPlays);
  const merged = [...current, play].slice(-100);
  writeLocalConfig({ ...config, customPlays: merged });
  appendPulseLog(`propose-play id=${id} name=${name} triggers=${triggerWords.length}`);
  return play;
}

function deleteCustomPlay(id) {
  const config = readLocalConfig();
  const current = normalizeCustomPlays(config.customPlays);
  const next = current.filter((p) => p.id !== id);
  writeLocalConfig({ ...config, customPlays: next });
  return { removed: current.length - next.length, remaining: next.length };
}

function buildCharacterBlock() {
  const c = readLocalConfig().character || defaultCharacter();
  return c;
}

function pickDevice(options = {}) {
  const devices = deviceService.listDevicesForApi();
  if (options.deviceId) {
    const target = devices.find((device) => device.id === options.deviceId);
    if (target) return target;
  }
  const onlineWithActuator = devices.find((device) => {
    if (!device.connected) return false;
    const t = String(device.data?.transport || '').toLowerCase();
    return t === 'ble' || t === 'mqtt';
  });
  if (onlineWithActuator) return onlineWithActuator;
  return devices.find((device) => device.connected) || null;
}

function detectTransport(device, capabilityResults = []) {
  const fromCap = capabilityResults.find((cap) => cap && cap.transport && cap.transport !== 'unknown');
  if (fromCap) return String(fromCap.transport).toLowerCase();
  if (!device) return 'unknown';
  const t = String(device.data?.transport || '').toLowerCase();
  if (t === 'ble' || t === 'mqtt') return t;
  return 'mqtt';
}

function appendPulseLog(line) {
  ensureCacheDir();
  try {
    fs.appendFileSync(PULSE_LOG_FILE, `${new Date().toISOString()} ${line}\n`, 'utf8');
  } catch (e) {
    logger.warn('device-spirit', `pulse log write failed: ${e?.message || e}`);
  }
}

function readUserPulseAudit() {
  try {
    if (!fs.existsSync(PULSE_AUDIT_FILE)) return null;
    const raw = fs.readFileSync(PULSE_AUDIT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      at: typeof parsed.at === 'string' ? parsed.at : '',
      deviceId: String(parsed.deviceId || ''),
      transport: String(parsed.transport || 'unknown'),
      source: String(parsed.source || 'user-pulse'),
    };
  } catch (e) {
    logger.warn('device-spirit', `user pulse audit read failed: ${e?.message || e}`);
    return null;
  }
}

function recordUserPulseAudit(entry) {
  ensureCacheDir();
  const record = {
    at: new Date().toISOString(),
    deviceId: String(entry?.deviceId || ''),
    transport: String(entry?.transport || 'unknown'),
    source: 'user-pulse',
  };
  try {
    fs.writeFileSync(PULSE_AUDIT_FILE, JSON.stringify(record, null, 2), 'utf8');
  } catch (e) {
    logger.warn('device-spirit', `user pulse audit write failed: ${e?.message || e}`);
  }
  return record;
}

function hasFreshUserPulseAudit(expectedDeviceId = '', maxAgeMs = 10 * 60 * 1000) {
  const record = readUserPulseAudit();
  if (!record || !record.at) return false;
  const ts = new Date(record.at).getTime();
  if (!Number.isFinite(ts)) return false;
  if (Date.now() - ts > maxAgeMs) return false;
  if (expectedDeviceId && record.deviceId && record.deviceId !== expectedDeviceId) return false;
  return true;
}


const COMMAND_LOG_FILE = path.join(CACHE_DIR, 'device-spirit-commands.json');
const COMMAND_LOG_MAX = 100;

function readCommandLog() {
  try {
    if (!fs.existsSync(COMMAND_LOG_FILE)) return [];
    const raw = fs.readFileSync(COMMAND_LOG_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    logger.warn('device-spirit', `command log read failed: ${e?.message || e}`);
    return [];
  }
}

function writeCommandLog(entries) {
  ensureCacheDir();
  const trimmed = entries.slice(-COMMAND_LOG_MAX);
  fs.writeFileSync(COMMAND_LOG_FILE, JSON.stringify(trimmed, null, 2), 'utf8');
  return trimmed;
}

function recordCommand(entry) {
  const log = readCommandLog();
  const record = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    source: ['manual', 'ai', 'bridge', 'system'].includes(entry?.source) ? entry.source : 'manual',
    deviceId: String(entry?.deviceId || ''),
    action: String(entry?.action || ''),
    params: (entry?.params && typeof entry.params === 'object') ? entry.params : {},
    transport: String(entry?.transport || 'unknown'),
    status: entry?.status === 'failed' ? 'failed' : 'ok',
    note: String(entry?.note || ''),
  };
  log.push(record);
  return writeCommandLog(log);
}

function listCommands(limit = 30) {
  const log = readCommandLog();
  const n = Math.max(1, Math.min(COMMAND_LOG_MAX, Math.round(Number(limit) || 30)));
  return log.slice(-n).reverse();
}

function clearCommands() {
  return writeCommandLog([]);
}

async function runTestPulse(options = {}) {
  const device = pickDevice(options);
  if (!device) {
    const error = new Error('本地未发现已连接的真机，无法执行试运行');
    error.code = 'NO_LOCAL_DEVICE';
    error.status = 412;
    throw error;
  }
  if (!device.connected) {
    const error = new Error(`真机 ${device.id} 当前离线，无法执行试运行`);
    error.code = 'DEVICE_OFFLINE';
    error.status = 412;
    throw error;
  }
  // 安全护栏：电压值 0-100 模型（capability value 0-255），durationMs 50-60000。
  // 把入参（手动试运行/AI 调 set_output 两条路径）都过一道 safetyService。
  const safetyCfg = safetyService.getConfig();
  const safeSource = String(options?.source || 'manual');
  const cooldown = safetyService.checkCooldown();
  if (safetyCfg.enabled && safeSource === 'ai' && !cooldown.allowed) {
    safetyService.recordAudit({
      source: safeSource,
      deviceId: device.id,
      action: 'cooldown-block',
      capability: safetyCfg.capability || 'shock',
      voltage: null,
      durationMs: null,
      rawVoltage: Number(options.value),
      rawDurationMs: Number(options.durationMs),
      clampReason: 'cooldown',
      cooldownRemainingMs: cooldown.remainingMs,
      status: 'cooldown',
      note: `冷却中，还剩 ${cooldown.remainingMs}ms`,
    });
    const err = new Error(`冷却中，请等待 ${cooldown.remainingMs}ms`);
    err.code = 'SAFETY_COOLDOWN';
    err.status = 429;
    err.remainingMs = cooldown.remainingMs;
    throw err;
  }
  // 把 0-255 入参先折算到 0-100 电压口径送进 safety；safety 再夹回 0-100；再线性放大到 capability value
  const requested0to255 = clampNumber(options.value, 1, MAX_VALUE, 10);
  const requested0to100 = Math.max(0, Math.min(100, Math.round((requested0to255 / 255) * 100)));
  const requestedDuration = clampNumber(options.durationMs, MIN_DURATION_MS, MAX_DURATION_MS, 200);
  const clamped = safetyService.clamp(requested0to100, requestedDuration);
  // 把 0-100 电压转回 0-255 capability value
  const value = Math.max(1, Math.min(MAX_VALUE, Math.round((clamped.voltage / 100) * 255)));
  const durationMs = clamped.durationMs;
  const startedAt = Date.now();

  const capabilityResults = [];
  for (const cap of ACTUATOR_KEYS) {
    try {
      const r = deviceService.invokeDeviceCapability(device.id, cap, 'set', { value, durationMs });
      capabilityResults.push({ ok: true, capability: cap, ...r });
    } catch (e) {
      capabilityResults.push({ ok: false, capability: cap, error: e?.message || String(e) });
    }
  }
  try {
    virtualDeviceService.interceptCommand(device.id, {
      action: 'invoke',
      capability: 'shock',
      actionName: 'set',
      params: { value, durationMs },
    });
  } catch (_) {}

  const transport = detectTransport(device, capabilityResults);
  appendPulseLog(`pulse device=${device.id} value=${value} durationMs=${durationMs} transport=${transport}`);
  const anyOk = capabilityResults.some((r) => r && r.ok);
  if (anyOk) recordUserPulseAudit({ deviceId: device.id, transport });
  if (safetyCfg.enabled) {
    // 无论设备是否在线，都记录钳制决策，让审计能反映 AI 是否越界。
    safetyService.setLastTriggerAt(Date.now());
    safetyService.recordAudit({
      source: safeSource,
      deviceId: device.id,
      action: 'set',
      capability: safetyCfg.capability || 'shock',
      voltage: clamped.voltage,
      durationMs: clamped.durationMs,
      rawVoltage: requested0to100,
      rawDurationMs: requestedDuration,
      clampReason: clamped.reason,
      cooldownRemainingMs: 0,
      status: clamped.clamped ? 'clamped' : (anyOk ? 'ok' : 'rejected'),
      note: clamped.clamped
        ? `钳制 ${clamped.reason}: ${requested0to100}→${clamped.voltage} / ${requestedDuration}→${clamped.durationMs}ms`
        : (anyOk ? '通过' : '真机离线，未实际下发'),
    });
  }
  for (const cap of ACTUATOR_KEYS) {
    recordCommand({
      source: safeSource,
      deviceId: device.id,
      action: `${cap}.set`,
      params: { value, durationMs, requestedVoltage: requested0to100, requestedDurationMs: requestedDuration, clampReason: clamped.reason },
      transport,
      status: anyOk ? 'ok' : 'failed',
      note: clamped.clamped ? `钳制 ${clamped.reason}` : (anyOk ? '低风险试运行' : '真机离线'),
    });
  }

  setTimeout(() => {
    for (const cap of ACTUATOR_KEYS) {
      try { deviceService.invokeDeviceCapability(device.id, cap, 'stop', {}); } catch (_) {}
      try {
        recordCommand({
          source: 'system',
          deviceId: device.id,
          action: `${cap}.stop`,
          params: { durationMs },
          transport,
          status: 'ok',
          note: '脉冲到达 durationMs 后自动回停',
        });
      } catch (_) {}
    }
    appendPulseLog(`auto-stop device=${device.id} value=${value} durationMs=${durationMs}`);
  }, durationMs);

  return {
    ok: true,
    deviceId: device.id,
    value,
    durationMs,
    startedAt,
    stopsAt: startedAt + durationMs,
    transport,
    capabilities: capabilityResults,
  };
}

async function stopOutput(options = {}) {
  const device = pickDevice(options);
  if (!device) {
    appendPulseLog('stop called with no online device');
    if (options?.recordAudit) {
      safetyService.recordAudit({
        source: String(options.source || 'manual'),
        deviceId: String(options.deviceId || ''),
        action: 'stop',
        capability: '',
        status: 'ok',
        note: '本地无真机在线，急停记为 noop',
      });
    }
    return { ok: true, stoppedAt: Date.now(), transport: 'noop', note: '本地无真机在线，急停记为 noop' };
  }
  const stoppedAt = Date.now();
  const capabilityResults = [];
  for (const cap of ACTUATOR_KEYS) {
    try {
      const r = deviceService.invokeDeviceCapability(device.id, cap, 'stop', {});
      capabilityResults.push({ ok: true, capability: cap, ...r });
    } catch (e) {
      capabilityResults.push({ ok: false, capability: cap, error: e?.message || String(e) });
    }
  }
  const transport = detectTransport(device, capabilityResults);
  appendPulseLog(`manual-stop device=${device.id} transport=${transport}`);
  for (const cap of ACTUATOR_KEYS) {
    recordCommand({
      source: String(options?.source || 'manual'),
      deviceId: device.id,
      action: `${cap}.stop`,
      params: {},
      transport,
      status: 'ok',
      note: options?.note ? String(options.note).slice(0, 96) : '用户急停',
    });
  }
  if (options?.recordAudit) {
    // 急停意味着重置冷却，让 AI/用户在 stop 之后能立刻再触发。
    try { safetyService.setLastTriggerAt(0); } catch (_) {}
    safetyService.recordAudit({
      source: String(options.source || 'manual'),
      deviceId: device.id,
      action: 'stop',
      capability: '',
      voltage: null,
      durationMs: null,
      rawVoltage: null,
      rawDurationMs: null,
      clampReason: 'ok',
      cooldownRemainingMs: 0,
      status: 'ok',
      note: String(options?.note || '急停').slice(0, 160),
    });
  }
  return {
    ok: true,
    deviceId: device.id,
    stoppedAt,
    transport,
    capabilities: capabilityResults,
  };
}

module.exports = {
  getConfig,
  getRawConfig,
  saveConfig,
  runTestPulse,
  stopOutput,
  isReady,
  listProviderOptions,
  recordCommand,
  listCommands,
  clearCommands,
  listResolvedPlays,
  buildCharacterBlock,
  normalizeCharacter,
  normalizePlays,
  normalizeCustomPlays,
  proposeCustomPlay,
  deleteCustomPlay,
  recordUserPulseAudit,
  readUserPulseAudit,
  hasFreshUserPulseAudit,
};
