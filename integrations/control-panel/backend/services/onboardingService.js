const fs = require('fs');
const os = require('os');
const path = require('path');

const deviceService = require('./deviceService');
const reportingService = require('./reportingService');
const mdnsService = require('./mdnsService');
const mqttService = require('./mqttService');
const provisionService = require('./provisionService');
const controllerHubService = require('./controllerHubService');
const autoPilotService = require('./autoPilotService');
const playDriverService = require('./playDriverService');
const deviceRegistry = require('../devices/registry');
// 设备精灵本地权威源 (chat.js 直接用、酒馆不通时也用) — 懒加载避免循环依赖
let _deviceSpiritService = null;
function ensureDeviceSpiritService() {
  if (!_deviceSpiritService) {
    try { _deviceSpiritService = require('./deviceSpiritService'); } catch (_) { _deviceSpiritService = null; }
  }
  return _deviceSpiritService;
}

const DEFAULT_BRIDGE_BASE_URLS = [
  process.env.ST_IOT_BRIDGE_URL,
  'http://127.0.0.1:8001/api/plugins/st-iot-bridge',
  'http://localhost:8001/api/plugins/st-iot-bridge',
];

const DEFAULT_GATEWAY_BASE_URLS = [
  process.env.ST_IOT_GATEWAY_URL,
  'http://127.0.0.1:5278',
  'http://127.0.0.1:3000',
  'http://localhost:5278',
  'http://localhost:3000',
];

const DEFAULT_SILLYTAVERN_ORIGINS = [
  process.env.SILLYTAVERN_ORIGIN,
  process.env.ST_ORIGIN,
  'http://127.0.0.1:8001',
  'http://localhost:8001',
];

const MIN_STORY_RESPONSE_TOKENS = 512;
const STRICT_AUDIT_MAX_AGE_MS = 10 * 60 * 1000;
const READ_SNAPSHOT_TTL_MS = Math.max(250, Number(process.env.ONBOARDING_SNAPSHOT_TTL_MS) || 1500);
const EXTERNAL_SUMMARY_TTL_MS = Math.max(1000, Number(process.env.ONBOARDING_EXTERNAL_TTL_MS) || 5000);

function createAsyncSnapshotCache({ ttlMs = READ_SNAPSHOT_TTL_MS, now = () => Date.now(), staleWhileRevalidate = false } = {}) {
  let value;
  let hasValue = false;
  let expiresAt = 0;
  let inFlight = null;
  let generation = 0;

  function invalidate() {
    generation += 1;
    value = undefined;
    hasValue = false;
    expiresAt = 0;
    inFlight = null;
  }

  function start(loader) {
    const requestGeneration = generation;
    const request = Promise.resolve()
      .then(loader)
      .then((nextValue) => {
        if (generation === requestGeneration) {
          value = nextValue;
          hasValue = true;
          expiresAt = now() + Math.max(0, Number(ttlMs) || 0);
        }
        return nextValue;
      })
      .catch((error) => {
        if (staleWhileRevalidate && hasValue && generation === requestGeneration) {
          expiresAt = now() + Math.max(0, Number(ttlMs) || 0);
        }
        throw error;
      })
      .finally(() => {
        if (inFlight === request) inFlight = null;
      });

    inFlight = request;
    return request;
  }

  function get(loader, options = {}) {
    if (typeof loader !== 'function') return Promise.reject(new TypeError('snapshot loader must be a function'));
    const force = options.force === true;
    if (force) invalidate();
    if (!force && hasValue && now() < expiresAt) return Promise.resolve(value);
    if (!force && staleWhileRevalidate && hasValue) {
      if (!inFlight) start(loader).catch(() => {});
      return Promise.resolve(value);
    }
    if (!force && inFlight) return inFlight;
    return start(loader);
  }

  return { get, invalidate };
}

const gatewayProbeCache = createAsyncSnapshotCache();
const bridgeSnapshotCache = createAsyncSnapshotCache();
const aiConfigSnapshotCache = createAsyncSnapshotCache();
const onboardingExternalSnapshotCache = createAsyncSnapshotCache({
  ttlMs: EXTERNAL_SUMMARY_TTL_MS,
  staleWhileRevalidate: true,
});

function invalidateOnboardingReadCaches({ gateway = true, bridge = true, aiConfig = true } = {}) {
  if (gateway) gatewayProbeCache.invalidate();
  if (bridge) bridgeSnapshotCache.invalidate();
  if (aiConfig) aiConfigSnapshotCache.invalidate();
  onboardingExternalSnapshotCache.invalidate();
}

const AI_PROVIDER_CATALOG = [
  {
    id: 'openai',
    label: 'OpenAI',
    chatSource: 'openai',
    modelField: 'openai_model',
    secretKey: 'api_key_openai',
    defaultModel: 'gpt-4-turbo',
    models: ['gpt-4-turbo', 'gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'],
    baseUrlField: '',
    keyOptional: false,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    chatSource: 'openrouter',
    modelField: 'openrouter_model',
    secretKey: 'api_key_openrouter',
    defaultModel: 'openrouter/auto',
    models: ['openrouter/auto', 'anthropic/claude-3.5-sonnet', 'meta-llama/llama-3.1-405b-instruct', 'google/gemini-2.0-flash-exp:free'],
    baseUrlField: '',
    keyOptional: false,
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    chatSource: 'deepseek',
    modelField: 'deepseek_model',
    secretKey: 'api_key_deepseek',
    defaultModel: 'deepseek-v4-flash',
    models: ['deepseek-v4-flash', 'deepseek-chat', 'deepseek-reasoner'],
    baseUrlField: '',
    keyOptional: false,
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    chatSource: 'siliconflow',
    modelField: 'siliconflow_model',
    secretKey: 'api_key_siliconflow',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    models: ['deepseek-ai/DeepSeek-V3', 'deepseek-ai/DeepSeek-V3-Flash', 'deepseek-ai/DeepSeek-R1', 'deepseek-ai/DeepSeek-V2.5', 'Qwen/Qwen2.5-72B-Instruct', 'Qwen/Qwen2.5-32B-Instruct'],
    baseUrlField: '',
    keyOptional: false,
  },
  {
    id: 'aimlapi',
    label: 'AIMLAPI',
    chatSource: 'aimlapi',
    modelField: 'aimlapi_model',
    secretKey: 'api_key_aimlapi',
    defaultModel: 'chatgpt-4o-latest',
    models: ['chatgpt-4o-latest', 'gpt-4o', 'claude-3-5-sonnet-latest', 'gemini-2.0-flash'],
    baseUrlField: '',
    keyOptional: false,
  },
  {
    id: 'xai',
    label: 'xAI',
    chatSource: 'xai',
    modelField: 'xai_model',
    secretKey: 'api_key_xai',
    defaultModel: 'grok-3-beta',
    models: ['grok-3-beta', 'grok-2', 'grok-2-mini'],
    baseUrlField: '',
    keyOptional: false,
  },
  {
    id: 'custom',
    label: '自定义兼容接口',
    chatSource: 'custom',
    modelField: 'custom_model',
    secretKey: 'api_key_custom',
    defaultModel: '',
    models: [],
    baseUrlField: 'custom_url',
    keyOptional: true,
  },
];

function normalizeUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    return new URL(raw).toString().replace(/\/$/, '');
  } catch (_) {
    return raw.replace(/\/$/, '');
  }
}

function normalizeStoryResponseTokens(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.max(MIN_STORY_RESPONSE_TOKENS, parsed) : MIN_STORY_RESPONSE_TOKENS;
}

function uniqueUrls(values = []) {
  return Array.from(new Set(values.map(normalizeUrl).filter(Boolean)));
}

function bridgeBaseUrlCandidates() {
  return uniqueUrls(DEFAULT_BRIDGE_BASE_URLS);
}

function gatewayBaseUrlCandidates() {
  return uniqueUrls(DEFAULT_GATEWAY_BASE_URLS);
}

function sillyTavernOriginCandidates() {
  const bridgeOrigins = bridgeBaseUrlCandidates()
    .map((baseUrl) => {
      try {
        return resolveSillyTavernOrigin(baseUrl);
      } catch (_) {
        return '';
      }
    });

  return uniqueUrls([
    ...DEFAULT_SILLYTAVERN_ORIGINS,
    ...bridgeOrigins,
  ]);
}


// 读本地设备精灵配置（device-spirit.json）作为酒馆不通时的兜底源。
function readLocalDeviceSpirit() {
  const ds = ensureDeviceSpiritService();
  if (!ds) return null;
  try { return ds.getRawConfig() || null; } catch (_) { return null; }
}

// 把剧情模型配置写入本地 device-spirit.json（酒馆不通时使用）。
async function writeLocalDeviceSpirit(input = {}) {
  const ds = ensureDeviceSpiritService();
  if (!ds || typeof ds.saveConfig !== 'function') {
    const error = new Error('本地剧情模型配置服务不可用');
    error.code = 'LOCAL_AI_CONFIG_UNAVAILABLE';
    error.status = 500;
    throw error;
  }
  return ds.saveConfig(input);
}

function getAiProviderConfig(providerId) {
  return AI_PROVIDER_CATALOG.find((item) => item.id === String(providerId || '').trim()) || AI_PROVIDER_CATALOG[0];
}

function listAiProviderOptions() {
  return AI_PROVIDER_CATALOG.map((item) => ({
    id: item.id,
    label: item.label,
    defaultModel: item.defaultModel,
    models: Array.isArray(item.models) ? item.models : [],
    baseUrlField: item.baseUrlField,
    keyOptional: item.keyOptional,
  }));
}

function isLocalAiConfigReady(config) {
  if (!config || typeof config !== 'object') return false;
  const provider = getAiProviderConfig(config.provider || 'openai');
  if (!String(config.model || '').trim() || config.functionCalling === false || !config.apiKeySaved) return false;
  return !provider.baseUrlField || Boolean(normalizeUrl(config.baseUrl || ''));
}

function isSillyTavernAiConfigReady(config) {
  if (!config || typeof config !== 'object') return false;
  const provider = getAiProviderConfig(config.provider || 'openai');
  if (!String(config.model || '').trim() || config.functionCalling !== true || !config.apiKeySaved) return false;
  return !provider.baseUrlField || Boolean(normalizeUrl(config.baseUrl || ''));
}

function aiConfigsMatch(localConfig, sillyTavernConfig) {
  if (!isLocalAiConfigReady(localConfig) || !isSillyTavernAiConfigReady(sillyTavernConfig)) return false;
  const localProvider = getAiProviderConfig(localConfig.provider || 'openai');
  const tavernProvider = getAiProviderConfig(sillyTavernConfig.provider || 'openai');
  if (localProvider.id !== tavernProvider.id) return false;
  if (String(localConfig.model || '').trim() !== String(sillyTavernConfig.model || '').trim()) return false;
  if (localProvider.baseUrlField && normalizeUrl(localConfig.baseUrl || '') !== normalizeUrl(sillyTavernConfig.baseUrl || '')) return false;
  return true;
}

function publicLocalAiConfig(config, fallback = {}) {
  const provider = getAiProviderConfig(config?.provider || 'openai');
  return {
    ...fallback,
    provider: provider.id,
    providerLabel: provider.label,
    model: String(config?.model || provider.defaultModel || ''),
    baseUrl: String(config?.baseUrl || ''),
    functionCalling: config?.functionCalling !== false,
    apiKeySaved: !!config?.apiKeySaved,
    keyOptional: !!provider.keyOptional,
    providers: listAiProviderOptions(),
  };
}

function parseJsonText(text) {
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch (_) {
    return { message: text };
  }
}

async function requestJson(url, init = {}) {
  const response = await fetch(url, init);
  const text = await response.text();
  const data = parseJsonText(text);
  if (!response.ok) {
    const error = new Error(
      data?.error?.message
        || data?.error
        || data?.message
        || `Request failed with HTTP ${response.status}`,
    );
    error.statusCode = response.status;
    error.responseBody = data;
    throw error;
  }
  return data;
}

function extractCookieHeader(response) {
  const values = typeof response?.headers?.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [];

  return values
    .map((value) => String(value || '').split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

function resolveSillyTavernOrigin(bridgeBaseUrl) {
  try {
    return new URL(String(bridgeBaseUrl || '')).origin;
  } catch (_) {
    const error = new Error(`无法从桥接地址推断 SillyTavern 来源：${bridgeBaseUrl || '(empty)'}`);
    error.code = 'BRIDGE_BASE_URL_INVALID';
    error.status = 500;
    throw error;
  }
}

async function createSillyTavernCsrfContext(sillyTavernOrigin) {
  const response = await fetch(`${sillyTavernOrigin}/csrf-token`, {
    headers: {
      Accept: 'application/json',
    },
  });
  const text = await response.text();
  const data = parseJsonText(text);

  if (!response.ok) {
    const error = new Error(
      data?.error?.message
        || data?.error
        || data?.message
        || '无法从 SillyTavern 获取 CSRF token',
    );
    error.code = 'SILLYTAVERN_CSRF_TOKEN_FAILED';
    error.status = response.status || 502;
    error.responseBody = data;
    throw error;
  }

  const token = String(data?.token || '').trim();
  if (!token) {
    const error = new Error('SillyTavern 返回的 CSRF token 为空，无法继续写入桥接设置');
    error.code = 'SILLYTAVERN_CSRF_TOKEN_MISSING';
    error.status = 502;
    error.responseBody = data;
    throw error;
  }

  return {
    sillyTavernOrigin,
    token,
    cookieHeader: extractCookieHeader(response),
  };
}

async function createBridgeCsrfContext(bridgeBaseUrl) {
  const sillyTavernOrigin = resolveSillyTavernOrigin(bridgeBaseUrl);
  return createSillyTavernCsrfContext(sillyTavernOrigin);
}

async function requestBridgeJson(bridgeBaseUrl, routePath, init = {}) {
  const csrf = await createBridgeCsrfContext(bridgeBaseUrl);
  const headers = new Headers(init.headers || {});

  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (!headers.has('X-CSRF-Token')) {
    headers.set('X-CSRF-Token', csrf.token);
  }
  if (csrf.cookieHeader && !headers.has('Cookie')) {
    headers.set('Cookie', csrf.cookieHeader);
  }

  return requestJson(`${bridgeBaseUrl}${routePath}`, {
    ...init,
    headers,
  });
}

async function requestSillyTavernJson(sillyTavernOrigin, routePath, init = {}) {
  const csrf = await createSillyTavernCsrfContext(sillyTavernOrigin);
  const headers = new Headers(init.headers || {});

  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (!headers.has('X-CSRF-Token')) {
    headers.set('X-CSRF-Token', csrf.token);
  }
  if (csrf.cookieHeader && !headers.has('Cookie')) {
    headers.set('Cookie', csrf.cookieHeader);
  }

  return requestJson(`${sillyTavernOrigin}${routePath}`, {
    ...init,
    headers,
  });
}

async function pickHealthyBaseUrl(candidates = [], probePath = '') {
  const attempts = [];
  for (const baseUrl of uniqueUrls(candidates)) {
    const url = `${baseUrl}${probePath}`;
    try {
      await requestJson(url);
      return { ok: true, baseUrl, attempts };
    } catch (error) {
      attempts.push({
        baseUrl,
        error: error?.message || 'Probe failed',
        statusCode: error?.statusCode || 0,
      });
    }
  }
  return { ok: false, baseUrl: '', attempts };
}

function isBleShadowDevice(device) {
  const transport = String(device?.data?.transport || '').toLowerCase();
  const source = String(device?.data?.connection_source || '').toLowerCase();
  return transport === 'ble' || source === 'local-ble';
}

function hasActuatorCapability(deviceType) {
  return hasDeviceCapability(deviceType, 'strength')
    || hasDeviceCapability(deviceType, 'shock')
    || hasDeviceCapability(deviceType, 'lock');
}

function hasDeviceCapability(deviceType, capability) {
  const capabilities = deviceRegistry.getDeviceCapabilities(String(deviceType || ''));
  return capabilities.includes(capability);
}

function sortDevicesForRecommendation(devices = []) {
  return [...devices].sort((a, b) => {
    const scoreA = [
      Number(!!a?.connected),
      Number(!isBleShadowDevice(a)),
      Number(hasActuatorCapability(a?.type)),
      new Date(a?.lastReport || 0).getTime(),
    ];
    const scoreB = [
      Number(!!b?.connected),
      Number(!isBleShadowDevice(b)),
      Number(hasActuatorCapability(b?.type)),
      new Date(b?.lastReport || 0).getTime(),
    ];

    for (let i = 0; i < scoreA.length; i += 1) {
      const delta = scoreB[i] - scoreA[i];
      if (delta) return delta;
    }

    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}

function pickRecommendedDevice(devices = []) {
  const list = sortDevicesForRecommendation(devices);
  return list.find((device) => !!device?.connected && hasActuatorCapability(device?.type)) || list[0] || null;
}

function summarizeDevice(device) {
  if (!device) return null;
  const state = device.data || {};
  const bleShadow = isBleShadowDevice(device);
  return {
    id: device.id,
    name: device.nickname || device.name || device.id,
    type: device.type || '',
    connected: !!device.connected,
    transport: state.transport || state.connection_source || (bleShadow ? 'ble' : (device.connected ? 'mqtt' : '')),
    bleShadow,
    lastReport: device.lastReport || null,
    preview: {
      power: state.power,
      shock: state.shock,
      voltage: state.voltage,
      battery: state.battery,
      report_delay_ms: state.report_delay_ms,
    },
  };
}

function extractReportDelayMs(device) {
  const value = device?.preview?.report_delay_ms ?? device?.data?.report_delay_ms;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function isManagedReportDelay(value) {
  return [250, 1000, 5000].includes(Number(value));
}

function inferSillyTavernDir(baseDir) {
  if (!baseDir) return '';
  if (path.basename(path.dirname(baseDir)) !== 'plugins') return '';
  return path.resolve(baseDir, '..', '..');
}

function detectSillyTavernDir() {
  const candidates = [
    process.env.SILLYTAVERN_DIR,
    process.env.ST_DIR,
    path.join(os.homedir(), 'SillyTavern-release'),
    path.join(os.homedir(), 'SillyTavern'),
    path.join(os.homedir(), 'Documents', 'SillyTavern'),
    path.join(os.homedir(), 'Applications', 'SillyTavern'),
  ].filter(Boolean);

  return candidates.find((candidate) => fs.existsSync(candidate)) || '';
}

function detectPluginPaths(stDir) {
  const serverCandidates = [
    stDir ? path.join(stDir, 'plugins', 'st-iot-bridge') : '',
  ].filter(Boolean);

  const uiCandidates = [
    stDir ? path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', 'st-iot-bridge') : '',
    stDir ? path.join(stDir, 'public', 'extensions', 'third-party', 'st-iot-bridge') : '',
  ].filter(Boolean);

  const serverDir = serverCandidates.find((candidate) => fs.existsSync(path.join(candidate, 'index.js'))) || serverCandidates[0] || '';
  const uiDir = uiCandidates.find((candidate) =>
    fs.existsSync(path.join(candidate, 'extension.js')) && fs.existsSync(path.join(candidate, 'manifest.json'))
  ) || uiCandidates[0] || '';

  return { serverDir, uiDir };
}

function readServerPluginsEnabled(configPath) {
  if (!configPath || !fs.existsSync(configPath)) {
    return { exists: false, enabled: false, details: `${configPath || 'config.yaml'} missing` };
  }

  const yaml = fs.readFileSync(configPath, 'utf8');
  const enabled = yaml.split(/\r?\n/).some((line) => /^\s*enableServerPlugins:\s*true\s*(#.*)?$/.test(line));
  return { exists: true, enabled, details: configPath };
}

function setEnableServerPluginsInYaml(source) {
  const text = String(source || '');
  if (/^\s*enableServerPlugins:\s*true\s*(#.*)?$/m.test(text)) {
    return { changed: false, content: text };
  }
  if (/^\s*enableServerPlugins:\s*false\s*(#.*)?$/m.test(text)) {
    return {
      changed: true,
      content: text.replace(/^\s*enableServerPlugins:\s*false\s*(#.*)?$/m, 'enableServerPlugins: true'),
    };
  }
  const suffix = text.endsWith('\n') || text.length === 0 ? '' : '\n';
  return {
    changed: true,
    content: `${text}${suffix}enableServerPlugins: true\n`,
  };
}

function enableServerPlugins() {
  invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
  const stDir = detectSillyTavernDir();
  if (!stDir) {
    const error = new Error('未检测到 SillyTavern 安装目录，无法自动开启 enableServerPlugins');
    error.code = 'SILLYTAVERN_DIR_NOT_FOUND';
    error.status = 404;
    throw error;
  }

  const configPath = path.join(stDir, 'config.yaml');
  if (!fs.existsSync(configPath)) {
    const error = new Error(`未找到 ${configPath}，无法自动开启 enableServerPlugins`);
    error.code = 'SILLYTAVERN_CONFIG_NOT_FOUND';
    error.status = 404;
    throw error;
  }

  const current = fs.readFileSync(configPath, 'utf8');
  const next = setEnableServerPluginsInYaml(current);
  if (next.changed) {
    fs.writeFileSync(configPath, next.content, 'utf8');
  }

  return {
    ok: true,
    changed: next.changed,
    configPath,
    enabled: true,
  };
}

async function loadHealthyGatewayBaseUrl() {
  const probe = await pickHealthyBaseUrl(gatewayBaseUrlCandidates(), '/api');
  return {
    ok: probe.ok,
    baseUrl: probe.baseUrl || gatewayBaseUrlCandidates()[0] || 'http://127.0.0.1:5278',
    attempts: probe.attempts,
  };
}

function resolveHealthyGatewayBaseUrl(options = {}) {
  return gatewayProbeCache.get(loadHealthyGatewayBaseUrl, options);
}

async function resolveHealthyBridgeBaseUrl() {
  const probe = await pickHealthyBaseUrl(bridgeBaseUrlCandidates(), '/status');
  return {
    ok: probe.ok,
    baseUrl: probe.baseUrl || bridgeBaseUrlCandidates()[0] || 'http://127.0.0.1:8001/api/plugins/st-iot-bridge',
    attempts: probe.attempts,
  };
}

async function resolveHealthySillyTavernOrigin() {
  const probe = await pickHealthyBaseUrl(sillyTavernOriginCandidates(), '/csrf-token');
  return {
    ok: probe.ok,
    origin: probe.baseUrl || sillyTavernOriginCandidates()[0] || 'http://127.0.0.1:8001',
    attempts: probe.attempts,
  };
}

function parseSillyTavernSettingsBlob(value) {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch (error) {
      const parseError = new Error('SillyTavern 设置内容无法解析');
      parseError.code = 'SILLYTAVERN_SETTINGS_INVALID';
      parseError.status = 502;
      parseError.cause = error;
      throw parseError;
    }
  }
  if (typeof value === 'object') return value;
  return {};
}

function summarizeAiConfig(settingsPayload, secretState, sillyTavernOrigin, attempts = []) {
  const settings = parseSillyTavernSettingsBlob(settingsPayload?.settings);
  const oaiSettings = settings?.oai_settings && typeof settings.oai_settings === 'object'
    ? settings.oai_settings
    : {};
  const provider = getAiProviderConfig(oaiSettings.chat_completion_source || 'openai');
  const rawModel = oaiSettings[provider.modelField];
  const rawBaseUrl = provider.baseUrlField ? oaiSettings[provider.baseUrlField] : '';
  const secretEntries = secretState?.[provider.secretKey];
  const apiKeySaved = Array.isArray(secretEntries) && secretEntries.length > 0;

  return {
    reachable: true,
    origin: sillyTavernOrigin,
    attempts,
    mainApi: String(settings?.main_api || 'openai'),
    provider: provider.id,
    providerLabel: provider.label,
    model: String(rawModel || provider.defaultModel || ''),
    baseUrl: String(rawBaseUrl || ''),
    functionCalling: oaiSettings.function_calling === true,
    apiKeySaved,
    keyOptional: provider.keyOptional,
    providers: listAiProviderOptions(),
    source: 'sillytavern',
    syncRequired: false,
    syncTarget: '',
  };
}

async function loadSillyTavernAiConfig() {
  const probe = await resolveHealthySillyTavernOrigin();
  const localConfig = readLocalDeviceSpirit();
  if (!probe.ok) {
    // 酒馆不通：回退本地 device-spirit.json，避免前端「请先保存模型」永不亮起。
    // 设备精灵 chat 链路本身就读这个本地文件，summary 与之对齐即可保持一致。
    return publicLocalAiConfig(localConfig, {
      reachable: false,
      origin: probe.origin,
      attempts: probe.attempts,
      mainApi: 'openai',
      source: 'local',
      syncRequired: false,
      syncTarget: '',
    });
  }

  const [settingsPayload, secretState] = await Promise.all([
    requestSillyTavernJson(probe.origin, '/api/settings/get', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
    requestSillyTavernJson(probe.origin, '/api/secrets/read', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
  ]);

  const sillyTavernConfig = summarizeAiConfig(settingsPayload, secretState, probe.origin, probe.attempts);
  const localReady = isLocalAiConfigReady(localConfig);
  const sillyTavernReady = isSillyTavernAiConfigReady(sillyTavernConfig);

  if (localReady && !aiConfigsMatch(localConfig, sillyTavernConfig)) {
    return publicLocalAiConfig(localConfig, {
      reachable: true,
      origin: probe.origin,
      attempts: probe.attempts,
      mainApi: sillyTavernConfig.mainApi,
      source: 'local-pending-sync',
      syncRequired: true,
      syncTarget: 'sillytavern',
    });
  }

  if (!localReady && sillyTavernReady) {
    return {
      ...sillyTavernConfig,
      source: 'sillytavern-pending-local',
      syncRequired: true,
      syncTarget: 'local',
    };
  }

  if (localReady && sillyTavernReady) {
    return {
      ...sillyTavernConfig,
      source: 'synchronized',
    };
  }

  return sillyTavernConfig;
}

function getSillyTavernAiConfig(options = {}) {
  return aiConfigSnapshotCache.get(loadSillyTavernAiConfig, options);
}

async function saveSillyTavernAiConfig(options = {}) {
  invalidateOnboardingReadCaches({ gateway: false, bridge: false });
  const provider = getAiProviderConfig(options.provider || 'openai');
  const localConfig = readLocalDeviceSpirit();
  const sameLocalProvider = getAiProviderConfig(localConfig?.provider || 'openai').id === provider.id;
  const incomingApiKey = String(options.apiKey || '').trim();
  const reusableApiKey = sameLocalProvider && localConfig?.apiKeySaved
    ? String(localConfig.apiKey || '').trim()
    : '';
  const apiKey = incomingApiKey || reusableApiKey;
  const normalizedModel = String(options.model || '').trim()
    || (sameLocalProvider ? String(localConfig?.model || '').trim() : '')
    || provider.defaultModel;
  const normalizedBaseUrl = provider.baseUrlField
    ? normalizeUrl(options.baseUrl || (sameLocalProvider ? localConfig?.baseUrl : '') || '')
    : '';

  if (!normalizedModel) {
    const error = new Error('请填写模型名称');
    error.code = 'AI_MODEL_REQUIRED';
    error.status = 400;
    throw error;
  }
  if (provider.baseUrlField && !normalizedBaseUrl) {
    const error = new Error('自定义兼容接口需要填写接口地址');
    error.code = 'AI_BASE_URL_REQUIRED';
    error.status = 400;
    throw error;
  }
  if (!apiKey) {
    const error = new Error(sameLocalProvider
      ? '请填写模型密钥后保存'
      : '切换模型服务后需要重新填写该服务的密钥');
    error.code = 'AI_API_KEY_REQUIRED';
    error.status = 400;
    throw error;
  }

  const probe = await resolveHealthySillyTavernOrigin();
  if (!probe.ok) {
    // 酒馆未启动：把剧情模型配置写入本地 device-spirit.json，让设备精灵可以直接使用；
    // 启动酒馆后再次保存会同步到酒馆设置。
    let saved;
    try {
      saved = await writeLocalDeviceSpirit({
        provider: provider.id,
        model: normalizedModel,
        apiKey,
        baseUrl: normalizedBaseUrl,
      });
    } catch (innerError) {
      const error = new Error('酒馆未启动，且本地剧情模型配置写入失败');
      error.code = 'LOCAL_AI_CONFIG_SAVE_FAILED';
      error.status = 500;
      error.cause = innerError;
      throw error;
    }
    return {
      ok: true,
      origin: '',
      source: 'local',
      provider: provider.id,
      providerLabel: provider.label,
      model: String(saved?.model || provider.defaultModel || ''),
      functionCalling: true,
      apiKeyUpdated: !!incomingApiKey,
      apiKeyReused: !incomingApiKey && !!reusableApiKey,
      notice: '酒馆未启动，剧情模型已写入本地缓存；启动酒馆后再次保存即可同步到酒馆。',
      aiConfig: await getSillyTavernAiConfig({ force: true }),
    };
  }

  const settingsPayload = await requestSillyTavernJson(probe.origin, '/api/settings/get', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const settings = parseSillyTavernSettingsBlob(settingsPayload?.settings);
  if (!settings || typeof settings !== 'object') {
    const error = new Error('无法读取 SillyTavern 当前设置');
    error.code = 'SILLYTAVERN_SETTINGS_MISSING';
    error.status = 502;
    throw error;
  }

  const nextSettings = {
    ...settings,
    main_api: 'openai',
    oai_settings: {
      ...(settings.oai_settings && typeof settings.oai_settings === 'object' ? settings.oai_settings : {}),
    },
  };
  const nextOaiSettings = nextSettings.oai_settings;

  nextOaiSettings.chat_completion_source = provider.chatSource;
  nextOaiSettings.function_calling = true;
  // Tool planning belongs to the model request, not the visible role-play transcript.
  nextOaiSettings.show_thoughts = false;
  nextOaiSettings.tool_reasoning_mode = 'disabled';
  nextOaiSettings.openai_max_tokens = normalizeStoryResponseTokens(nextOaiSettings.openai_max_tokens);
  nextOaiSettings[provider.modelField] = normalizedModel;
  // Several OpenAI-compatible endpoints only complete tool calls reliably without SSE framing.
  if (provider.id === 'custom') nextOaiSettings.stream_openai = false;

  for (const item of AI_PROVIDER_CATALOG) {
    if (item.id !== provider.id && item.modelField && !Object.prototype.hasOwnProperty.call(nextOaiSettings, item.modelField)) {
      nextOaiSettings[item.modelField] = item.defaultModel || '';
    }
  }

  nextOaiSettings.reverse_proxy = '';
  nextOaiSettings.proxy_password = '';
  nextOaiSettings.custom_url = '';

  if (provider.baseUrlField) {
    nextOaiSettings[provider.baseUrlField] = normalizedBaseUrl;
  }

  try {
    await writeLocalDeviceSpirit({
      provider: provider.id,
      model: normalizedModel,
      apiKey,
      baseUrl: normalizedBaseUrl,
    });
  } catch (innerError) {
    const error = new Error('本地剧情模型配置写入失败，酒馆尚未修改');
    error.code = 'LOCAL_AI_CONFIG_SAVE_FAILED';
    error.status = 500;
    error.cause = innerError;
    throw error;
  }

  try {
    await requestSillyTavernJson(probe.origin, '/api/secrets/write', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: provider.secretKey,
        value: apiKey,
        label: `Control Panel · ${provider.label}`,
      }),
    });

    await requestSillyTavernJson(probe.origin, '/api/settings/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextSettings),
    });
  } catch (innerError) {
    invalidateOnboardingReadCaches({ gateway: false, bridge: false });
    const error = new Error('本地剧情模型已保存，但同步到酒馆失败。请确认酒馆运行正常后重试。');
    error.code = 'SILLYTAVERN_AI_CONFIG_SYNC_FAILED';
    error.status = Number(innerError?.status || innerError?.statusCode) || 502;
    error.cause = innerError;
    throw error;
  }

  invalidateOnboardingReadCaches({ gateway: false, bridge: false });
  const aiConfig = await getSillyTavernAiConfig({ force: true });
  if (aiConfig?.syncRequired) {
    const error = new Error('配置已写入，但未能确认控制端与酒馆状态一致。请重试同步。');
    error.code = 'AI_CONFIG_SYNC_UNCONFIRMED';
    error.status = 502;
    throw error;
  }

  return {
    ok: true,
    origin: probe.origin,
    source: 'synchronized',
    provider: provider.id,
    providerLabel: provider.label,
    model: normalizedModel,
    functionCalling: true,
    apiKeyUpdated: !!incomingApiKey,
    apiKeyReused: !incomingApiKey && !!reusableApiKey,
    aiConfig,
  };
}

function buildRecommendedBridgeSettings({ gatewayUrl, deviceId, enabled = false, currentSettings = {} }) {
  const legacyMax = bridgeNumberOr(currentSettings.maxValue, 20);
  return {
    gatewayUrl,
    defaultDeviceId: deviceId || '',
    strengthMax: Math.max(0, Math.min(255, Math.round(
      bridgeNumberOr(currentSettings.strengthMax, legacyMax),
    ))),
    voltageMax: Math.max(0, Math.min(100, Math.round(
      bridgeNumberOr(currentSettings.voltageMax, legacyMax),
    ))),
    maxDurationMs: Number.isFinite(Number(currentSettings.maxDurationMs)) ? Number(currentSettings.maxDurationMs) : 800,
    minDurationMs: Number.isFinite(Number(currentSettings.minDurationMs)) ? Number(currentSettings.minDurationMs) : 200,
    cooldownMs: Number.isFinite(Number(currentSettings.cooldownMs)) ? Number(currentSettings.cooldownMs) : 1500,
    enabled: !!enabled,
  };
}

function normalizeBridgeSafetySettings(input = {}) {
  const next = {};
  if (input.strengthMax !== undefined) next.strengthMax = normalizeBridgeLimit(input.strengthMax, 0, 255, 'strengthMax');
  if (input.voltageMax !== undefined) next.voltageMax = normalizeBridgeLimit(input.voltageMax, 0, 100, 'voltageMax');
  if (input.maxValue !== undefined) {
    const legacyMax = normalizeBridgeLimit(input.maxValue, 0, 255, 'maxValue');
    if (next.strengthMax === undefined) next.strengthMax = legacyMax;
    if (next.voltageMax === undefined) next.voltageMax = Math.min(legacyMax, 100);
  }
  if (input.maxDurationMs !== undefined) next.maxDurationMs = Math.max(100, Math.min(30000, Math.round(Number(input.maxDurationMs) || 100)));
  if (input.cooldownMs !== undefined) next.cooldownMs = Math.max(0, Math.min(60000, Math.round(Number(input.cooldownMs) || 0)));
  return next;
}

function normalizeBridgeLimit(value, min, max, field) {
  const raw = typeof value === 'string' ? value.trim() : value;
  const numericScalar = typeof raw === 'number' || typeof raw === 'string';
  const number = !numericScalar || raw === '' ? Number.NaN : Number(raw);
  if (!Number.isFinite(number)) {
    const error = new Error(`${field} must be a finite number`);
    error.code = 'BRIDGE_SAFETY_LIMIT_INVALID';
    error.status = 400;
    throw error;
  }
  return Math.max(min, Math.min(max, Math.round(number)));
}

function bridgeNumberOr(value, fallback) {
  const raw = typeof value === 'string' ? value.trim() : value;
  const numericScalar = typeof raw === 'number' || typeof raw === 'string';
  const number = !numericScalar || raw === '' ? Number.NaN : Number(raw);
  return Number.isFinite(number) ? number : fallback;
}

async function getBridgeSafetySettings() {
  const bridgeProbe = await resolveHealthyBridgeBaseUrl();
  if (!bridgeProbe.ok) {
    const error = new Error('酒馆桥接插件当前不可达，无法读取控制上限');
    error.code = 'BRIDGE_UNREACHABLE';
    error.status = 502;
    throw error;
  }

  const response = await requestBridgeJson(bridgeProbe.baseUrl, '/settings');
  return {
    ok: true,
    bridgeBaseUrl: bridgeProbe.baseUrl,
    settings: response?.settings || {},
  };
}

async function updateBridgeSafetySettings(input = {}) {
  invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
  const bridgeProbe = await resolveHealthyBridgeBaseUrl();
  if (!bridgeProbe.ok) {
    const error = new Error('酒馆桥接插件当前不可达，无法写入控制上限');
    error.code = 'BRIDGE_UNREACHABLE';
    error.status = 502;
    throw error;
  }

  const current = await requestBridgeJson(bridgeProbe.baseUrl, '/settings');
  const currentSettings = current?.settings || {};
  const safety = normalizeBridgeSafetySettings(input);
  const legacyMax = bridgeNumberOr(currentSettings.maxValue, 20);
  const nextSettings = {
    strengthMax: bridgeNumberOr(currentSettings.strengthMax, legacyMax),
    voltageMax: bridgeNumberOr(currentSettings.voltageMax, Math.min(legacyMax, 100)),
    maxDurationMs: currentSettings.maxDurationMs,
    minDurationMs: currentSettings.minDurationMs,
    cooldownMs: currentSettings.cooldownMs,
    ...safety,
  };

  if (Number(nextSettings.minDurationMs) > Number(nextSettings.maxDurationMs)) {
    nextSettings.minDurationMs = nextSettings.maxDurationMs;
  }

  const response = await requestBridgeJson(bridgeProbe.baseUrl, '/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(nextSettings),
  });

  invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
  return {
    ok: true,
    bridgeBaseUrl: bridgeProbe.baseUrl,
    settings: response?.settings || nextSettings,
  };
}

async function loadBridgeSnapshot() {
  const probe = await resolveHealthyBridgeBaseUrl();
  const stDir = detectSillyTavernDir();
  const configPath = stDir ? path.join(stDir, 'config.yaml') : '';
  const pluginPaths = detectPluginPaths(stDir);
  const serverPlugins = readServerPluginsEnabled(configPath);

  if (!probe.ok) {
    return {
      reachable: false,
      bridgeBaseUrl: probe.baseUrl,
      attempts: probe.attempts,
      status: null,
      settings: null,
      doctor: null,
      audit: null,
      sillyTavern: {
        dir: stDir,
        configPath,
        serverPlugins,
        pluginFiles: {
          server: !!(pluginPaths.serverDir && fs.existsSync(path.join(pluginPaths.serverDir, 'index.js'))),
          ui: !!(pluginPaths.uiDir && fs.existsSync(path.join(pluginPaths.uiDir, 'extension.js'))),
        },
        pluginPaths,
      },
    };
  }

  const baseUrl = probe.baseUrl;
  const [status, settings, doctor, audit] = await Promise.all([
    requestJson(`${baseUrl}/status`),
    requestJson(`${baseUrl}/settings`),
    requestJson(`${baseUrl}/doctor`),
    requestJson(`${baseUrl}/audit`).catch((error) => ({
      ok: false,
      overall: 'fail',
      error: error?.message || 'Audit unavailable',
    })),
  ]);

  return {
    reachable: true,
    bridgeBaseUrl: baseUrl,
    attempts: probe.attempts,
    status,
    settings,
    doctor,
    audit,
    sillyTavern: {
      dir: stDir,
      configPath,
      serverPlugins,
      pluginFiles: {
        server: !!(pluginPaths.serverDir && fs.existsSync(path.join(pluginPaths.serverDir, 'index.js'))),
        ui: !!(pluginPaths.uiDir && fs.existsSync(path.join(pluginPaths.uiDir, 'extension.js'))),
      },
      pluginPaths,
    },
  };
}

function getBridgeSnapshot(options = {}) {
  return bridgeSnapshotCache.get(loadBridgeSnapshot, options);
}

async function prepareGatewayRuntime() {
  invalidateOnboardingReadCaches({ bridge: false, aiConfig: false });
  const changes = [];
  const mqttStatus = await mqttService.status().catch(() => ({ running: false }));
  if (!mqttStatus.running) {
    await mqttService.start({ bind: mqttService.DEFAULT_DEVICE_BIND, persist: true });
    changes.push('mqtt');
  }

  const bleStatus = await bleService.ensureRuntimeAndStart({ forceRepair: true });
  if (bleStatus.enabled && bleStatus.running) changes.push('ble');

  const mdnsStatus = mdnsService.status();
  if (!mdnsStatus.running) {
    mdnsService.publish();
    changes.push('mdns');
  }

  invalidateOnboardingReadCaches({ bridge: false, aiConfig: false });
  return {
    ok: true,
    changes,
    mqtt: await mqttService.status().catch(() => ({ running: false })),
    mdns: mdnsService.status(),
    ble: bleService.status(),
  };
}

async function applyRecommendedBridgeSettings(options = {}) {
  invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
  const devices = deviceService.listDevicesForApi();
  const recommended = options.deviceId
    ? devices.find((device) => device.id === options.deviceId) || null
    : pickRecommendedDevice(devices);

  const bridgeProbe = await resolveHealthyBridgeBaseUrl();
  if (!bridgeProbe.ok) {
    const error = new Error('酒馆桥接插件当前不可达，无法写入推荐设置');
    error.code = 'BRIDGE_UNREACHABLE';
    error.status = 502;
    throw error;
  }

  const gatewayProbe = await resolveHealthyGatewayBaseUrl({ force: true });
  const currentSettingsResponse = await requestBridgeJson(bridgeProbe.baseUrl, '/settings');
  const settings = buildRecommendedBridgeSettings({
    gatewayUrl: options.gatewayUrl || gatewayProbe.baseUrl,
    deviceId: options.deviceId || recommended?.id || '',
    enabled: options.enabled === true,
    currentSettings: currentSettingsResponse?.settings || {},
  });

  const response = await requestBridgeJson(bridgeProbe.baseUrl, '/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });

  let reporting = null;
  if (recommended && hasDeviceCapability(recommended.type, 'reporting')) {
    const strategy = reportingService.getStrategy();
    try {
      const reportingState = reportingService.noteDeviceActivity(recommended.id);
      reporting = {
        ok: reportingState?.confirmed === true,
        pending: reportingState?.pending === true,
        reportDelayMs: strategy.fastReportMs,
        observedDelayMs: reportingState?.observedDelayMs ?? null,
        strategy,
      };
    } catch (error) {
      reporting = {
        ok: false,
        error: error?.message || '设置实时上报失败',
        reportDelayMs: strategy.fastReportMs,
      };
    }
  }

  invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
  return {
    ok: true,
    bridgeBaseUrl: bridgeProbe.baseUrl,
    gatewayBaseUrl: settings.gatewayUrl,
    device: summarizeDevice(
      deviceService.getDeviceForApi(recommended?.id) || recommended,
    ),
    settings: response?.settings || settings,
    reporting,
  };
}

async function runBridgeTestPulse(options = {}) {
  invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
  const bridgeProbe = await resolveHealthyBridgeBaseUrl();
  if (!bridgeProbe.ok) {
    const error = new Error('酒馆桥接插件当前不可达，无法执行低风险测试');
    error.code = 'BRIDGE_UNREACHABLE';
    error.status = 502;
    throw error;
  }

  const devices = deviceService.listDevicesForApi();
  const recommended = options.deviceId
    ? devices.find((device) => device.id === options.deviceId) || null
    : pickRecommendedDevice(devices);

  const result = await requestBridgeJson(bridgeProbe.baseUrl, '/test-pulse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      confirm: true,
      deviceId: options.deviceId || recommended?.id || '',
      value: options.value ?? 10,
      durationMs: options.durationMs ?? 200,
    }),
  });
  invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
  return result;
}

async function stopBridgeOutput(options = {}) {
  invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
  const bridgeProbe = await resolveHealthyBridgeBaseUrl();
  if (!bridgeProbe.ok) {
    const error = new Error('酒馆桥接插件当前不可达，无法执行急停');
    error.code = 'BRIDGE_UNREACHABLE';
    error.status = 502;
    throw error;
  }

  const devices = deviceService.listDevicesForApi();
  const recommended = options.deviceId
    ? devices.find((device) => device.id === options.deviceId) || null
    : pickRecommendedDevice(devices);

  const result = await requestBridgeJson(bridgeProbe.baseUrl, '/stop', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceId: options.deviceId || recommended?.id || '',
    }),
  });
  invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
  return result;
}

function isFreshLocalControlRecord(record, action, expectedDeviceId = '', maxAgeMs = STRICT_AUDIT_MAX_AGE_MS) {
  if (!record || String(record.action || '') !== action) return false;
  const at = new Date(String(record.at || '')).getTime();
  if (!Number.isFinite(at)) return false;
  if (Date.now() - at > maxAgeMs) return false;
  if (expectedDeviceId && record.deviceId && String(record.deviceId) !== expectedDeviceId) return false;
  return true;
}

function buildStrictAuditEvidence({ pluginAuditPass, localControlRecords = null, spirit = null, expectedDeviceId = '' }) {
  if (pluginAuditPass) {
    return {
      source: 'plugin',
      output: true,
      stop: true,
      missing: [],
      label: '酒馆验证通过',
      hint: '酒馆插件已完成输出与回停审计。',
    };
  }

  let output = false;
  let stop = false;
  if (Array.isArray(localControlRecords)) {
    output = localControlRecords.some((record) => isFreshLocalControlRecord(record, 'pulse', expectedDeviceId));
    stop = localControlRecords.some((record) => isFreshLocalControlRecord(record, 'stop', expectedDeviceId));
  } else if (spirit) {
    if (typeof spirit.readLocalControlAuditRecords === 'function') {
      const records = spirit.readLocalControlAuditRecords();
      output = Array.isArray(records) && records.some((record) => isFreshLocalControlRecord(record, 'pulse', expectedDeviceId));
      stop = Array.isArray(records) && records.some((record) => isFreshLocalControlRecord(record, 'stop', expectedDeviceId));
    } else {
      output = typeof spirit.hasFreshUserPulseAudit === 'function'
        && spirit.hasFreshUserPulseAudit(expectedDeviceId, STRICT_AUDIT_MAX_AGE_MS);
      stop = typeof spirit.hasFreshUserStopAudit === 'function'
        && spirit.hasFreshUserStopAudit(expectedDeviceId, STRICT_AUDIT_MAX_AGE_MS);
    }
  }

  const missing = [];
  if (!output) missing.push('output');
  if (!stop) missing.push('stop');
  const pass = output && stop;
  return {
    source: pass ? 'local-control' : 'none',
    output,
    stop,
    missing,
    label: pass
      ? '本机试运行已回停'
      : (output ? '缺少回停证据' : (stop ? '缺少输出证据' : '待试运行')),
    hint: pass
      ? '本机低强试运行已记录输出与停止。'
      : (output
        ? '已记录低强输出，还需要一次明确停止或自动回停证据。'
        : (stop
          ? '已记录停止，还需要一次低强试运行输出证据。'
          : '建议先做一次低强试运行，并确认设备回停。')),
  };
}

function computeReadiness({ context, devices, bridge, recommendedDevice, localControlAuditRecords = null }) {
  const onlineActuators = devices.filter((device) => device.connected && hasActuatorCapability(device.type));
  const gatewayVisibleDevice = onlineActuators.find((device) => !isBleShadowDevice(device)) || onlineActuators[0] || null;
  const pluginDoctorOk = !!bridge?.doctor?.ok;
  const pluginAuditPass = String(bridge?.audit?.overall || '').toLowerCase() === 'pass';
  // 酒馆未在线时，本地也必须同时有低强输出和回停证据，避免只证明“打出去了”。
  const spirit = ensureDeviceSpiritService();
  const strictAuditEvidence = buildStrictAuditEvidence({
    pluginAuditPass,
    localControlRecords: localControlAuditRecords,
    spirit,
    expectedDeviceId: recommendedDevice?.id || '',
  });
  const localControlFresh = strictAuditEvidence.output && strictAuditEvidence.stop;
  const strictAuditSource = pluginAuditPass
    ? 'plugin'
    : strictAuditEvidence.source;
  const bridgeSettings = bridge?.settings?.settings || {};
  const bridgeStatus = bridge?.status || {};
  const expectedDeviceId = recommendedDevice?.id || '';
  const bridgeDeviceAligned = !!bridgeSettings.defaultDeviceId && (
    !expectedDeviceId || bridgeSettings.defaultDeviceId === expectedDeviceId
  );
  const gatewayReady = (
    !!context?.mqtt?.broker?.running
    || !!context?.mqtt?.client?.connected
    || !!gatewayVisibleDevice
  ) && (
    !!context?.mdns?.running
    || !!context?.network?.currentWifi?.ssid
    || !!gatewayVisibleDevice
  );
  const reportingReady = !recommendedDevice
    || !hasDeviceCapability(recommendedDevice.type, 'reporting')
    || isManagedReportDelay(extractReportDelayMs(recommendedDevice));

  return {
    gatewayReady,
    deviceReady: onlineActuators.length > 0,
    bridgeReachable: !!bridge?.reachable,
    bridgeConfigured: !!bridgeSettings.gatewayUrl && bridgeDeviceAligned,
    bridgeEnabled: bridgeStatus.enabled === true,
    serverPluginsEnabled: !!bridge?.sillyTavern?.serverPlugins?.enabled,
    bridgeDoctorOk: pluginDoctorOk,
    strictAuditPass: pluginAuditPass || localControlFresh,
    strictAuditSource,
    strictAuditEvidence,
    reportingReady,
    installReadyWithoutModel:
      gatewayReady
      && onlineActuators.length > 0
      && !!bridge?.reachable
      && !!bridgeSettings.gatewayUrl
      && bridgeDeviceAligned
      && !!bridge?.sillyTavern?.serverPlugins?.enabled
      && reportingReady,
  };
}

async function loadOnboardingExternalSnapshot() {
  const [context, bridge, aiConfig, gatewayProbe] = await Promise.all([
    provisionService.getContext(),
    getBridgeSnapshot(),
    getSillyTavernAiConfig().catch((error) => ({
      reachable: false,
      origin: '',
      attempts: [],
      mainApi: 'openai',
      provider: 'openai',
      providerLabel: 'OpenAI',
      model: '',
      baseUrl: '',
      functionCalling: false,
      apiKeySaved: false,
      keyOptional: false,
      providers: listAiProviderOptions(),
      error: error?.message || 'AI 配置读取失败',
    })),
    resolveHealthyGatewayBaseUrl(),
  ]);
  return { context, bridge, aiConfig, gatewayProbe };
}

async function getOnboardingSummary(options = {}) {
  const { context, bridge, aiConfig, gatewayProbe } = await onboardingExternalSnapshotCache.get(
    loadOnboardingExternalSnapshot,
    { force: options.force === true },
  );
  const devices = deviceService.listDevicesForApi();
  const recommendedDevice = pickRecommendedDevice(devices);
  let controllerHub = null;
  try {
    controllerHub = controllerHubService.getStatus();
  } catch (_) {
    controllerHub = {
      ok: false,
      viewer: null,
      owner: null,
      controllers: [],
      activeBridgeSession: null,
      claimTtlMs: controllerHubService.CLAIM_TTL_MS || 0,
      hasOwner: false,
      viewerOwnsControl: false,
    };
  }
  let autoPilot = null;
  try {
    autoPilot = autoPilotService.status();
  } catch (_) {
    autoPilot = {
      enabled: false,
      busy: false,
      lastFireAt: 0,
      lastReplyAt: 0,
      fireCount: 0,
      sessionId: 'setup',
      deviceId: '',
    };
  }
  let localPlay = null;
  let localPlays = [];
  try {
    localPlays = typeof playDriverService.listStatuses === 'function' ? playDriverService.listStatuses() : [];
    const setupPlay = playDriverService.getStatus('setup');
    localPlay = setupPlay || localPlays[0] || { running: false };
  } catch (_) {
    localPlay = { running: false };
    localPlays = [];
  }
  const readiness = computeReadiness({
    context,
    devices,
    bridge,
    recommendedDevice,
  });
  return {
    generatedAt: new Date().toISOString(),
    gatewayBaseUrl: gatewayProbe.baseUrl,
    gatewayProbeAttempts: gatewayProbe.attempts,
    context,
    devices: devices.map(summarizeDevice),
    recommendedDevice: summarizeDevice(recommendedDevice),
    bridge,
    aiConfig,
    controllerHub,
    autoPilot,
    localPlay,
    localPlays,
    readiness,
    remainingManualSteps: aiConfig?.apiKeySaved && aiConfig?.model && aiConfig?.functionCalling
      ? []
      : ['补充剧情模型连接信息，保存后即可在酒馆内直接使用。'],
  };
}

module.exports = {
  createAsyncSnapshotCache,
  invalidateOnboardingReadCaches,
  bridgeBaseUrlCandidates,
  gatewayBaseUrlCandidates,
  sillyTavernOriginCandidates,
  isBleShadowDevice,
  hasActuatorCapability,
  pickRecommendedDevice,
  summarizeDevice,
  extractReportDelayMs,
  isManagedReportDelay,
  detectSillyTavernDir,
  detectPluginPaths,
  readServerPluginsEnabled,
  setEnableServerPluginsInYaml,
  extractCookieHeader,
  resolveSillyTavernOrigin,
  createSillyTavernCsrfContext,
  createBridgeCsrfContext,
  requestBridgeJson,
  requestSillyTavernJson,
  resolveHealthyGatewayBaseUrl,
  resolveHealthyBridgeBaseUrl,
  resolveHealthySillyTavernOrigin,
  getSillyTavernAiConfig,
  saveSillyTavernAiConfig,
  buildRecommendedBridgeSettings,
  getBridgeSafetySettings,
  updateBridgeSafetySettings,
  getBridgeSnapshot,
  prepareGatewayRuntime,
  enableServerPlugins,
  applyRecommendedBridgeSettings,
  runBridgeTestPulse,
  stopBridgeOutput,
  computeReadiness,
  getOnboardingSummary,
};
