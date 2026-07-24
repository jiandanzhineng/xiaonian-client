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

function sanitizeNarrativeText(value, maxLength = 200) {
  return String(value || '')
    .replace(/皮圈/g, '设备输出')
    .replace(/肛塞/g, '压力传感器')
    .replace(/塞子/g, '传感器')
    .replace(/嗡嗡/g, '轻触反馈')
    .replace(/嗡/g, '轻触')
    .replace(/脉动/g, '节奏变化')
    .replace(/机械声/g, '设备状态')
    .trim()
    .slice(0, maxLength);
}

function sanitizeCustomPlayId(value) {
  const cleaned = sanitizeNarrativeText(value, 96)
    .replace(/\s+/g, '-')
    .replace(/[^\w\u4e00-\u9fa5:-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned.startsWith('custom-') ? cleaned : `custom-${cleaned || Date.now().toString(36)}`;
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
    '普通对话里由你临场设计节奏并主动 set_output；用户手动启动本地玩法时，再适配本地玩法阶段。',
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
    name: typeof input.name === 'string' && input.name.trim() ? sanitizeNarrativeText(input.name, 24) : base.name,
    persona: typeof input.persona === 'string' && input.persona.trim() ? sanitizeNarrativeText(input.persona, 400) : base.persona,
    style: typeof input.style === 'string' && input.style.trim() ? sanitizeNarrativeText(input.style, 240) : base.style,
    intensity: ['auto', 'low', 'medium', 'high'].includes(input.intensity) ? input.intensity : base.intensity,
    openingLine: typeof input.openingLine === 'string' ? sanitizeNarrativeText(input.openingLine, 200) : base.openingLine,
    rules: Array.isArray(input.rules) && input.rules.length > 0
      ? input.rules.map((r) => sanitizeNarrativeText(r, 200)).filter(Boolean).slice(0, 12)
      : base.rules,
  };
}

function normalizePlays(input) {
  if (!Array.isArray(input)) return [];
  return input
    .filter((p) => p && typeof p === 'object' && typeof p.id === 'string')
    .map((p) => {
      const id = String(p.id || '').trim();
      const def = playRegistryService.PLAY_DEFINITIONS[id] || playRegistryService.getPlay(id);
      const base = def || {
        id,
        deviceMap: { capability: 'strength', intensityRange: [10, 60], durationRange: [200, 1200] },
      };
      const dm = p.deviceMap && typeof p.deviceMap === 'object' ? p.deviceMap : {};
      return {
        id,
        title: typeof p.title === 'string' && p.title.trim() ? sanitizeNarrativeText(p.title, 32) : (base.title || id),
        triggerWords: Array.isArray(p.triggerWords) ? p.triggerWords.map((word) => sanitizeNarrativeText(word, 24)).filter(Boolean).slice(0, 12) : (base.triggerWords || []),
        deviceMap: {
          capability: ['shock', 'strength'].includes(dm.capability) ? dm.capability : (base.deviceMap?.capability || 'strength'),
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
      const id = sanitizeCustomPlayId(p.id);
      const dm = p.deviceMap && typeof p.deviceMap === 'object' ? p.deviceMap : {};
      const [ir0Raw, ir1Raw] = Array.isArray(dm.intensityRange) ? dm.intensityRange : [10, 60];
      const [dr0Raw, dr1Raw] = Array.isArray(dm.durationRange) ? dm.durationRange : [200, 1200];
      const ir = [Math.max(0, Math.min(255, Math.round(Number(ir0Raw) || 0))), Math.max(0, Math.min(255, Math.round(Number(ir1Raw) || 0)))].sort((a, b) => a - b);
      const dr = [Math.max(50, Math.min(5000, Math.round(Number(dr0Raw) || 50))), Math.max(50, Math.min(5000, Math.round(Number(dr1Raw) || 50)))].sort((a, b) => a - b);
      return {
        id,
        title: typeof p.title === 'string' && p.title.trim() ? sanitizeNarrativeText(p.title, 32) : 'AI 玩法',
        tag: typeof p.tag === 'string' && p.tag.trim() ? sanitizeNarrativeText(p.tag, 12) : 'AI',
        summary: typeof p.summary === 'string' ? sanitizeNarrativeText(p.summary, 200) : 'AI 在剧情里抽象出来的玩法。',
        triggerWords: Array.isArray(p.triggerWords) ? p.triggerWords.map((word) => sanitizeNarrativeText(word, 24)).filter(Boolean).slice(0, 12) : [],
        deviceMap: {
          capability: ['shock', 'strength'].includes(dm.capability) ? dm.capability : 'strength',
          intensityRange: ir,
          durationRange: dr,
        },
        pattern: typeof p.pattern === 'string' ? p.pattern.trim().slice(0, 24) : 'ramp',
        rhythm: typeof p.rhythm === 'string' ? sanitizeNarrativeText(p.rhythm, 32) : 'unspecified',
        scenario: typeof p.scenario === 'string' && p.scenario.trim() ? sanitizeNarrativeText(p.scenario, 24) : undefined,
        context: typeof p.context === 'string' && p.context.trim() ? sanitizeNarrativeText(p.context, 160) : undefined,
        ruleOfOrigin: ['language-pattern', 'scene-scenario', 'manual'].includes(p.ruleOfOrigin) ? p.ruleOfOrigin : 'language-pattern',
        custom: true,
        proposedAt: typeof p.proposedAt === 'string' ? p.proposedAt : new Date().toISOString(),
      };
    })
    .slice(-100);
}

async function proposeCustomPlay(input = {}) {
  const name = sanitizeNarrativeText(input?.name, 32);
  if (!name) {
    const err = new Error('propose_play 失败：name 必填');
    err.status = 400; err.code = 'PROPOSE_PLAY_NAME_REQUIRED'; throw err;
  }
  const triggerWords = Array.isArray(input?.triggerWords)
    ? input.triggerWords.map((s) => sanitizeNarrativeText(s, 24)).filter(Boolean).slice(0, 12)
    : [];
  if (triggerWords.length === 0) {
    const err = new Error('propose_play 失败：triggerWords 至少 1 个');
    err.status = 400; err.code = 'PROPOSE_PLAY_TRIGGERS_REQUIRED'; throw err;
  }
  const tag = sanitizeNarrativeText(input?.tag || name, 12) || name.slice(0, 12);
  const summary = sanitizeNarrativeText(input?.summary || `AI 在剧情里抽象出来的玩法：${name}`, 200);
  const scenario = sanitizeNarrativeText(input?.scenario, 24);
  const context = sanitizeNarrativeText(input?.context, 160);
  const ruleOfOrigin = ['language-pattern', 'scene-scenario', 'manual'].includes(input?.ruleOfOrigin)
    ? input.ruleOfOrigin
    : (scenario || context ? 'scene-scenario' : 'language-pattern');
  const capability = ['shock', 'strength'].includes(input?.capability) ? input.capability : 'strength';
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
  const pattern = sanitizeNarrativeText(input?.pattern || 'ramp', 24) || 'ramp';
  const rhythm = sanitizeNarrativeText(input?.rhythm, 32);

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
  const requestedId = String(options.deviceId || '').trim();
  if (requestedId) {
    const target = devices.find((device) => device.id === requestedId);
    return target || null;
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

function resolveActuatorKeys(capability) {
  const cap = String(capability || '').trim().toLowerCase();
  if (ACTUATOR_KEYS.includes(cap)) return [cap];
  return ACTUATOR_KEYS.slice();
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

function commandRuntime() {
  return {
    pid: process.pid,
    port: String(process.env.PORT || '3000'),
    cwd: process.cwd(),
  };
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
    runtime: entry?.runtime && typeof entry.runtime === 'object' ? entry.runtime : commandRuntime(),
  };
  log.push(record);
  return writeCommandLog(log);
}

function listCommands(limit = 30, options = {}) {
  const log = readCommandLog();
  const n = Math.max(1, Math.min(COMMAND_LOG_MAX, Math.round(Number(limit) || 30)));
  const deviceId = String(options?.deviceId || '').trim();
  const filtered = deviceId ? log.filter((entry) => String(entry?.deviceId || '') === deviceId) : log;
  return filtered.slice(-n).reverse();
}

function commandTimestampMs(entry) {
  const ms = new Date(String(entry?.timestamp || '')).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function isLegacyUnroutedSystemCommand(entry) {
  const params = entry?.params && typeof entry.params === 'object' ? entry.params : {};
  return String(entry?.source || '') === 'system'
    && String(entry?.status || '') !== 'failed'
    && String(entry?.action || '') === 'strength.set'
    && !String(params?.route || '').trim()
    && String(entry?.note || '') === '低风险试运行';
}

function commandRouteOf(entry) {
  if (isLegacyUnroutedSystemCommand(entry)) return 'legacy-unrouted-system';
  const params = entry?.params && typeof entry.params === 'object' ? entry.params : {};
  const explicit = String(params?.route || entry?.route || '').trim();
  if (explicit) return explicit;
  const note = String(entry?.note || '');
  if (note.includes('本地玩法') || note.includes('玩法寸止') || note.includes('玩法结束')) return 'game';
  if (note.includes('导演保持')) return 'director-hold';
  if (note.includes('导演台词')) return 'director-fallback';
  if (note.includes('AI导演') || note.includes('AI持续')) return 'director';
  if (note.includes('手动玩法')) return 'manual-play-shortcut';
  return 'manual-test';
}

function commandRouteLabel(route) {
  if (route === 'game') return '玩法引擎';
  if (route === 'director') return 'AI导演';
  if (route === 'director-fallback') return '台词兜底';
  if (route === 'director-hold') return '保持心跳';
  if (route === 'manual-play-shortcut') return '玩法快捷';
  if (route === 'legacy-unrouted-system') return '未知持续源';
  return '试运行';
}

function summarizeCommands(commands = []) {
  const list = Array.isArray(commands) ? commands : [];
  const total = list.length;
  const ok = list.filter((entry) => entry?.status !== 'failed').length;
  const fail = Math.max(0, total - ok);
  const latest = list[0] || null;
  const legacyRecent = list.slice(0, 10)
    .filter(isLegacyUnroutedSystemCommand)
    .map(commandTimestampMs)
    .filter((ms) => ms > 0);
  const newestLegacy = legacyRecent.length ? Math.max(...legacyRecent) : 0;
  const oldestLegacy = legacyRecent.length ? Math.min(...legacyRecent) : 0;
  const legacyBurst = legacyRecent.length >= 4
    && newestLegacy > 0
    && Date.now() - newestLegacy < 10000
    && newestLegacy - oldestLegacy < 6000;
  const latestRoute = legacyBurst ? 'legacy-unrouted-system' : commandRouteOf(latest);
  const routes = {};
  for (const entry of list) {
    const route = commandRouteOf(entry);
    routes[route] = (routes[route] || 0) + 1;
  }
  return {
    total,
    ok,
    fail,
    successRate: total ? Number(((ok / total) * 100).toFixed(1)) : 0,
    latestRoute,
    latestRouteLabel: commandRouteLabel(latestRoute),
    latestNote: legacyBurst
      ? '检测到旧进程或未知系统源持续写入无 route 的 strength.set；重启后端后应显示明确路线。'
      : String(latest?.note || '最近一次真机指令来源').trim(),
    legacyBurst,
    routes,
  };
}

function listCommandStats(limit = 30, options = {}) {
  return summarizeCommands(listCommands(limit, options));
}

function clearCommands() {
  return writeCommandLog([]);
}

function commandNoteForPulse(options, clamped, anyOk) {
  if (clamped && clamped.clamped) return `钳制 ${clamped.reason}`;
  if (!anyOk) return '真机离线';
  const route = String(options?.route || '').trim();
  if (route === 'game') return '本地玩法引擎持续保持';
  if (route === 'director') return 'AI导演持续输出';
  if (route === 'director-fallback') return 'AI导演台词兜底';
  if (route === 'director-hold') return 'AI导演保持心跳';
  if (route === 'manual-play-shortcut') return '手动玩法快捷触发';
  if (String(options?.source || '') === 'ai') return options?.sustain ? 'AI持续输出' : 'AI短促输出';
  if (String(options?.source || '') === 'system' && options?.sustain) return '系统持续保持';
  return '低风险试运行';
}

async function runTestPulse(options = {}) {
  const device = pickDevice(options);
  if (!device) {
    const requestedId = String(options?.deviceId || '').trim();
    const error = new Error(requestedId
      ? `未找到指定真机 ${requestedId}，无法执行试运行`
      : '本地未发现已连接的真机，无法执行试运行');
    error.code = requestedId ? 'DEVICE_NOT_FOUND' : 'NO_LOCAL_DEVICE';
    error.status = requestedId ? 404 : 412;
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
  const auditCapability = clampCapOrDefault(options?.capability, safetyCfg.capability);
  if (safeSource === 'ai' && !cooldown.allowed) {
    safetyService.recordAudit({
      source: safeSource,
      deviceId: device.id,
      action: 'cooldown-block',
      capability: auditCapability,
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
  const clampCap = String(options && options.capability || '');
  if (clampCap && !['shock','strength'].includes(clampCap)) { /* 非执行能力名，回退默认电压口径 */ }
  const clamped = safetyService.clamp(requested0to100, requestedDuration, clampCap || undefined);
  // 把 0-100 电压转回 0-255 capability value
  const value = Math.max(1, Math.min(MAX_VALUE, Math.round((clamped.voltage / 100) * 255)));
  const durationMs = clamped.durationMs;
  const startedAt = Date.now();

  const targetCaps = resolveActuatorKeys(options?.capability);
  const capabilityResults = [];
  for (const cap of targetCaps) {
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
      capability: targetCaps[0] || 'strength',
      actionName: 'set',
      params: { value, durationMs },
    });
  } catch (_) {}

  const transport = detectTransport(device, capabilityResults);
  appendPulseLog(`pulse device=${device.id} value=${value} durationMs=${durationMs} transport=${transport}`);
  const anyOk = capabilityResults.some((r) => r && r.ok);
  if (anyOk) recordUserPulseAudit({ deviceId: device.id, transport });
  if (safeSource === 'ai') {
    // AI 路径始终受同一套安全节奏约束：成功下发才推进冷却；失败只留审计，方便修好链路后立刻重试。
    if (anyOk) safetyService.setLastTriggerAt(Date.now());
    safetyService.recordAudit({
      source: safeSource,
      deviceId: device.id,
      action: 'set',
      capability: auditCapability,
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
  for (const cap of targetCaps) {
    recordCommand({
      source: safeSource,
      deviceId: device.id,
      action: `${cap}.set`,
      params: {
        value,
        durationMs,
        requestedVoltage: requested0to100,
        requestedDurationMs: requestedDuration,
        clampReason: clamped.reason,
        route: String(options?.route || '').trim(),
        sustain: !!options?.sustain,
      },
      transport,
      status: anyOk ? 'ok' : 'failed',
      note: commandNoteForPulse(options, clamped, anyOk),
    });
  }

  if (!anyOk) {
    const firstError = capabilityResults.find((r) => r && r.error)?.error || '真机能力下发失败';
    const err = new Error(firstError);
    err.code = 'DEVICE_CAPABILITY_DISPATCH_FAILED';
    err.status = 502;
    err.deviceId = device.id;
    err.capabilities = capabilityResults;
    throw err;
  }

  // sustain=true：玩法循环里用来「持续保持」——不挂自动停，由 playDriver 的 stopHold/stop 主动收尾。
  if (!options.sustain) {
    setTimeout(() => {
      for (const cap of targetCaps) {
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
  }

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

function clampCapOrDefault(capability, fallback) {
  const cap = String(capability || '').trim().toLowerCase();
  if (cap === 'shock' || cap === 'strength') return cap;
  const fb = String(fallback || '').trim().toLowerCase();
  return fb === 'shock' || fb === 'strength' ? fb : 'strength';
}



// 急停钩子：撤销所有「持续下发」的源头（玩法循环 tick / 导演保持心跳），否则它们会在下一拍
// 把 0 覆盖回强度，急停形同虚设。hook 只负责停循环/清心跳，不再下设备 stop（由本 stopOutput 统一下发）。
const emergencyHooks = new Set();
function onEmergencyStop(fn) { if (typeof fn === 'function') emergencyHooks.add(fn); return () => { try { emergencyHooks.delete(fn); } catch (_) {} }; }
function runEmergencyHooks(options = {}) { for (const fn of emergencyHooks) { try { fn(options); } catch (_) {} } }
function shouldRunEmergencyHooks(options = {}) {
  if (options && options.runEmergencyHooks === true) return true;
  if (options && options.runEmergencyHooks === false) return false;
  return String(options?.source || 'manual') !== 'system';
}
async function stopOutput(options = {}) {
  if (shouldRunEmergencyHooks(options)) {
    runEmergencyHooks(options); // 先停掉所有持续下发源（玩法循环/导演心跳），避免下一拍把 0 覆盖回强度
  }
  const device = pickDevice(options);
  if (!device) {
    const requestedId = String(options?.deviceId || '').trim();
    appendPulseLog(requestedId ? `stop called for missing device=${requestedId}` : 'stop called with no online device');
    if (options?.recordAudit) {
      safetyService.recordAudit({
        source: String(options.source || 'manual'),
        deviceId: requestedId,
        action: 'stop',
        capability: '',
        status: 'ok',
        note: requestedId ? `指定真机 ${requestedId} 不存在，急停记为 noop` : '本地无真机在线，急停记为 noop',
      });
    }
    return {
      ok: true,
      deviceId: requestedId,
      stoppedAt: Date.now(),
      transport: 'noop',
      note: requestedId ? `指定真机 ${requestedId} 不存在，急停记为 noop` : '本地无真机在线，急停记为 noop',
    };
  }
  const stoppedAt = Date.now();
  const targetCaps = resolveActuatorKeys(options?.capability);
  const capabilityResults = [];
  for (const cap of targetCaps) {
    try {
      const r = deviceService.invokeDeviceCapability(device.id, cap, 'stop', {});
      capabilityResults.push({ ok: true, capability: cap, ...r });
    } catch (e) {
      capabilityResults.push({ ok: false, capability: cap, error: e?.message || String(e) });
    }
  }
  const transport = detectTransport(device, capabilityResults);
  appendPulseLog(`manual-stop device=${device.id} transport=${transport}`);
  for (const cap of targetCaps) {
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
  listCommandStats,
  summarizeCommands,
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
  onEmergencyStop,
};
