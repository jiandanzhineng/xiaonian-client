'use strict';

const { XiaoNianError } = require('../errors');
const {
  DGLAB_CHANNELS,
  YCY_CHANNELS,
} = require('./deviceCapabilityContracts');
const {
  createStopAllConfirmation,
  isConfirmedStopAll,
  positiveAcknowledgement,
} = require('./stopAllContract');

const LEGACY_READ_ONLY_CAPABILITIES = new Set([
  'sphincterPressure', 'tiptoePressure', 'reporting', 'distance', 'buttonInput', 'weight',
  'ycy.battery', 'ycy.voiceClimax', 'dglab.battery', 'dglab.websocketPairing',
]);
const LEGACY_OUTPUT_CAPABILITIES = new Set([
  'strength', 'shock', 'lock',
  'ycy.speed', 'ycy.mode', 'ycy.stopAll', 'ycy.pattern', 'ycy.audioReactive',
  'dglab.intensity', 'dglab.pulse', 'dglab.clear', 'dglab.stopAll',
]);
const OUTPUT_LIKE_DATA_KEYS = new Set([
  'audioreactive', 'game_mode', 'intensity', 'modes', 'open', 'pattern', 'power',
  'pulses', 'shock', 'speedpercents', 'speeds', 'strength', 'strengths',
  'tempstrengths', 'voltage',
]);
const UNSAFE_TRANSPORT_MARKERS = new Set(['noop', 'none', 'offline', 'skipped']);
const LEGACY_STOP_MODE = 'legacy-first-party-v1';

function deviceIdOf(device) {
  return String(device?.id || device?.deviceId || '').trim();
}

function plainObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function normalizedCapabilities(value) {
  if (!Array.isArray(value)) return null;
  const capabilities = value.map((item) => String(item || '').trim());
  if (capabilities.some((item) => !item) || new Set(capabilities).size !== capabilities.length) return null;
  return capabilities;
}

function tokenValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) return timestamp;
  }
  return null;
}

function deviceReadbackToken(device) {
  for (const [kind, value] of [
    ['sequence', device?.sequence ?? device?.data?.sequence],
    ['revision', device?.revision ?? device?.data?.revision],
    ['report', device?.lastReport ?? device?.receivedAt ?? device?.timestamp],
  ]) {
    const token = tokenValue(value);
    if (token !== null) return { kind, value: token };
  }
  return null;
}

function isNewerReadback(previous, current, startedAt) {
  if (!current) return false;
  if (previous) return current.kind === previous.kind && current.value > previous.value;
  return current.kind === 'report' ? current.value >= startedAt : current.value > 0;
}

function isZero(value) {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') return false;
  const number = Number(value);
  return Number.isFinite(number) && number === 0;
}

function hasBrandOutputCapability(capabilities, prefix) {
  return [...capabilities].some((capability) => (
    capability.startsWith(prefix) && LEGACY_OUTPUT_CAPABILITIES.has(capability)
  ));
}

function capabilityClaimsDataKey(capabilities, key, deviceType) {
  if (['power', 'strength'].includes(key)) return capabilities.has('strength');
  if (['shock', 'voltage'].includes(key)) return capabilities.has('shock');
  if (key === 'open') return capabilities.has('lock');
  if (key === 'game_mode') {
    return (
      String(deviceType || '').toUpperCase() === 'CUNZHI01'
      && (capabilities.has('strength') || capabilities.has('shock'))
    );
  }
  if (['audioreactive', 'modes', 'pattern', 'speeds', 'speedpercents'].includes(key)) {
    return hasBrandOutputCapability(capabilities, 'ycy.');
  }
  if (['pulses', 'strengths', 'tempstrengths'].includes(key)) {
    return hasBrandOutputCapability(capabilities, 'dglab.');
  }
  if (key === 'intensity') return hasBrandOutputCapability(capabilities, 'ycy.') || hasBrandOutputCapability(capabilities, 'dglab.');
  return false;
}

function unclaimedOutputPaths(value, capabilities, deviceType, path = 'data', result = []) {
  if (!value || typeof value !== 'object') return result;
  for (const [rawKey, child] of Object.entries(value)) {
    const key = rawKey.toLowerCase();
    const childPath = `${path}.${rawKey}`;
    if (OUTPUT_LIKE_DATA_KEYS.has(key) && !capabilityClaimsDataKey(capabilities, key, deviceType)) result.push(childPath);
    if (child && typeof child === 'object') unclaimedOutputPaths(child, capabilities, deviceType, childPath, result);
  }
  return result;
}

function containsUnsafeTransport(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 6) return false;
  for (const [key, child] of Object.entries(value)) {
    if (
      key.toLowerCase() === 'transport'
      && UNSAFE_TRANSPORT_MARKERS.has(String(child || '').trim().toLowerCase())
    ) return true;
    if (containsUnsafeTransport(child, depth + 1)) return true;
  }
  return false;
}

function inspectLegacySafeReadback(device, capabilityList) {
  const capabilities = new Set(capabilityList);
  const data = plainObject(device?.data) ? device.data : {};
  const failures = [];
  const observed = {};
  const requireZero = (path, value) => {
    observed[path] = value;
    if (!isZero(value)) failures.push(`${path} is not zero`);
  };

  if (device?.connected !== true) failures.push('device is not connected');
  if (capabilities.has('strength')) {
    requireZero('power', data.power);
    if (data.strength !== undefined) requireZero('strength', data.strength);
  }
  if (capabilities.has('shock')) {
    requireZero('shock', data.shock);
    requireZero('voltage', data.voltage);
  }
  if (capabilities.has('lock')) {
    observed.open = data.open;
    if (data.open !== true && Number(data.open) !== 1) failures.push('lock is not open');
  }
  if (String(device?.type || '').toUpperCase() === 'CUNZHI01') requireZero('game_mode', data.game_mode);

  const hasYcyOutput = [...capabilities].some((item) => item.startsWith('ycy.') && !LEGACY_READ_ONLY_CAPABILITIES.has(item));
  if (hasYcyOutput) {
    for (const channel of YCY_CHANNELS) {
      requireZero(`speeds.${channel}`, data.speeds?.[channel]);
      requireZero(`speedPercents.${channel}`, data.speedPercents?.[channel]);
      requireZero(`modes.${channel}`, data.modes?.[channel]);
    }
    observed.patternRunning = data.pattern?.running;
    observed.audioReactiveActive = data.audioReactive?.active;
    requireZero('audioReactive.intensity', data.audioReactive?.intensity);
    if (data.pattern?.running !== false) failures.push('YCY pattern is still running');
    if (data.audioReactive?.active !== false) failures.push('YCY audio following is still active');
  }

  const hasDglabOutput = [...capabilities].some((item) => item.startsWith('dglab.') && !LEGACY_READ_ONLY_CAPABILITIES.has(item));
  if (hasDglabOutput) {
    for (const channel of DGLAB_CHANNELS) {
      requireZero(`strengths.${channel}`, data.strengths?.[channel]);
      if (data.tempStrengths !== undefined) requireZero(`tempStrengths.${channel}`, data.tempStrengths?.[channel]);
      observed[`pulses.${channel}.running`] = data.pulses?.[channel]?.running;
      if (data.pulses?.[channel]?.running !== false) failures.push(`DG-Lab pulse ${channel} is still running`);
      observed[`pulses.${channel}.frames`] = data.pulses?.[channel]?.frames;
      if (!Array.isArray(data.pulses?.[channel]?.frames) || data.pulses[channel].frames.length !== 0) {
        failures.push(`DG-Lab pulse ${channel} still has queued frames`);
      }
    }
  }

  const unclaimed = unclaimedOutputPaths(data, capabilities, device?.type);
  if (unclaimed.length) failures.push(`unclaimed output-like data: ${unclaimed.join(', ')}`);
  return { safe: failures.length === 0, failures, observed };
}

function missingNativeStopAllRoute(error) {
  if (Number(error?.status) !== 404) return false;
  return ['NOT_FOUND', 'CONTROL_PANEL_REQUEST_FAILED', 'CONTROL_PANEL_INVALID_RESPONSE'].includes(error?.code);
}

function confirmedLegacyStopAction(result) {
  if (!positiveAcknowledgement(result)) return false;
  return !containsUnsafeTransport(result);
}

const CONTROL_PANEL_METHODS = Object.freeze([
  'discover',
  'listDevices',
  'getDevice',
  'getDeviceTypeConfig',
  'invokeCapability',
  'executeOperation',
  'setReportDelay',
  'openMonitorStream',
  'heartbeatWatchdog',
  'stopAll',
]);

function assertControlPanelClient(client) {
  for (const method of CONTROL_PANEL_METHODS) {
    if (typeof client?.[method] !== 'function') {
      throw new TypeError(`controlPanelClient is missing ${method}()`);
    }
  }
  return client;
}

function normalizeBaseUrl(input) {
  const parsed = new URL(String(input || '').trim());
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new XiaoNianError('CONTROL_PANEL_URL_INVALID', '主客户端地址必须使用 HTTP 或 HTTPS', 400);
  }
  if (parsed.username || parsed.password) {
    throw new XiaoNianError('CONTROL_PANEL_URL_INVALID', '主客户端地址不得包含用户名或密码', 400);
  }
  parsed.pathname = parsed.pathname.replace(/\/+$/, '');
  parsed.search = '';
  parsed.hash = '';
  return parsed.toString().replace(/\/$/, '');
}

class HttpControlPanelClient {
  constructor({
    baseUrl,
    fetchImpl = globalThis.fetch,
    timeoutMs = 2500,
    cacheMs = 15000,
    candidates,
    legacyStopReadbackTimeoutMs = timeoutMs,
    legacyStopReadbackPollMs = 50,
  } = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('fetch implementation is required');
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.cacheMs = cacheMs;
    this.legacyStopReadbackTimeoutMs = Math.max(100, Number(legacyStopReadbackTimeoutMs) || timeoutMs);
    this.legacyStopReadbackPollMs = Math.max(10, Number(legacyStopReadbackPollMs) || 50);
    const explicit = baseUrl || process.env.CONTROL_PANEL_URL || '';
    const discoveredCandidates = explicit
      ? [explicit]
      : (candidates || ['http://127.0.0.1:5278', 'http://127.0.0.1:3000']);
    this.candidates = [...new Set(discoveredCandidates.filter(Boolean).map(normalizeBaseUrl))];
    this.cached = null;
    this.typeConfigs = new Map();
    this.discoveryPromise = null;
  }

  invalidate() {
    this.cached = null;
    this.typeConfigs.clear();
  }

  async fetchJson(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    timer.unref?.();
    try {
      const response = await this.fetch(url, {
        ...options,
        signal: options.signal || controller.signal,
        headers: {
          Accept: 'application/json',
          ...(options.body ? { 'Content-Type': 'application/json' } : {}),
          ...(options.headers || {}),
        },
      });
      const text = await response.text();
      let payload = null;
      try { payload = text ? JSON.parse(text) : null; } catch (_) {
        throw new XiaoNianError('CONTROL_PANEL_INVALID_RESPONSE', '主客户端返回了无效 JSON', response.status || 502, {
          upstreamStatus: response.status,
          contentType: String(response.headers?.get?.('content-type') || ''),
          bodyKind: text ? 'non-json' : 'empty',
        });
      }
      if (!response.ok) {
        throw new XiaoNianError(
          payload?.error?.code || payload?.code || 'CONTROL_PANEL_REQUEST_FAILED',
          payload?.error?.message || payload?.message || `主客户端请求失败 (${response.status})`,
          response.status,
          payload,
        );
      }
      return payload;
    } catch (error) {
      if (error instanceof XiaoNianError) throw error;
      if (error?.name === 'AbortError') {
        throw new XiaoNianError('CONTROL_PANEL_TIMEOUT', '主客户端请求超时', 504);
      }
      throw new XiaoNianError('CONTROL_PANEL_UNREACHABLE', '主客户端不可达', 503, { cause: error?.code || error?.name || 'network' });
    } finally {
      clearTimeout(timer);
    }
  }

  async inspectCandidate(baseUrl) {
    const [hello, devices] = await Promise.all([
      this.fetchJson(`${baseUrl}/api/hello`),
      this.fetchJson(`${baseUrl}/api/devices`),
    ]);
    if (hello?.message !== 'Hello from Express backend!' || !Array.isArray(devices)) {
      throw new XiaoNianError('CONTROL_PANEL_IDENTITY_MISMATCH', '目标不是兼容的主客户端', 502);
    }
    return { baseUrl, hello, devices, discoveredAt: new Date().toISOString() };
  }

  async discover({ force = false } = {}) {
    if (!force && this.cached && Date.now() - this.cached.cachedAt < this.cacheMs) {
      return { ...this.cached.value };
    }
    if (!force && this.discoveryPromise) return this.discoveryPromise;
    this.discoveryPromise = (async () => {
      const failures = [];
      for (const baseUrl of this.candidates) {
        try {
          const value = await this.inspectCandidate(baseUrl);
          this.cached = { cachedAt: Date.now(), value };
          return { ...value };
        } catch (error) {
          failures.push({ baseUrl, code: error?.code || 'CONTROL_PANEL_DISCOVERY_FAILED' });
        }
      }
      this.invalidate();
      throw new XiaoNianError('CONTROL_PANEL_NOT_FOUND', '未找到兼容的主客户端', 503, { failures });
    })().finally(() => { this.discoveryPromise = null; });
    return this.discoveryPromise;
  }

  async request(path, options = {}) {
    const { baseUrl } = await this.discover();
    try {
      return await this.fetchJson(`${baseUrl}${path}`, {
        ...options,
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
    } catch (error) {
      if (['CONTROL_PANEL_TIMEOUT', 'CONTROL_PANEL_UNREACHABLE', 'CONTROL_PANEL_INVALID_RESPONSE'].includes(error?.code)) {
        this.invalidate();
      }
      throw error;
    }
  }

  async listDevices() {
    const devices = await this.request('/api/devices');
    if (!Array.isArray(devices)) return devices;
    return Promise.all(devices.map(async (device) => {
      if (Array.isArray(device?.capabilities)) return device;
      const type = String(device?.type || device?.deviceType || '').trim();
      if (!type) return { ...device, capabilities: [] };
      try {
        const config = await this.getDeviceTypeConfig(type);
        return { ...device, capabilities: Array.isArray(config?.capabilities) ? config.capabilities : [] };
      } catch (_) {
        return { ...device, capabilities: [] };
      }
    }));
  }
  getDevice(deviceId) { return this.request(`/api/devices/${encodeURIComponent(deviceId)}`); }
  async getDeviceTypeConfig(type) {
    const key = String(type || '').trim();
    if (this.typeConfigs.has(key)) return this.typeConfigs.get(key);
    const config = await this.request(`/api/device-types/${encodeURIComponent(key)}/config`);
    this.typeConfigs.set(key, config);
    return config;
  }
  invokeCapability(deviceId, capability, action, input = {}) {
    return this.request(`/api/devices/${encodeURIComponent(deviceId)}/capabilities/${encodeURIComponent(capability)}/actions/${encodeURIComponent(action)}`, {
      method: 'POST', body: { input },
    });
  }
  executeOperation(deviceId, operation, params = {}) {
    return this.request(`/api/devices/${encodeURIComponent(deviceId)}/operations/${encodeURIComponent(operation)}`, {
      method: 'POST', body: { params },
    });
  }
  setReportDelay(deviceId, ms) {
    return this.invokeCapability(deviceId, 'reporting', 'setReportDelay', { ms, delayMs: ms, reportDelayMs: ms, value: ms });
  }
  heartbeatWatchdog({ clientId = 'xiaonian-client', ttlSeconds = 30 } = {}) {
    return this.request('/api/device-watchdog/heartbeat', { method: 'POST', body: { clientId, ttlSeconds } });
  }
  async identifyLegacyFirstPartyApi() {
    const [configs, safety] = await Promise.all([
      this.request('/api/device-types/configs'),
      this.request('/api/safety/status'),
    ]);
    const configRows = plainObject(configs) ? Object.values(configs) : [];
    if (
      !plainObject(configs)
      || configRows.length === 0
      || !configRows.every((config) => plainObject(config) && Array.isArray(config.capabilities) && Array.isArray(config.operations))
      || !positiveAcknowledgement(safety)
    ) {
      throw new XiaoNianError('CONTROL_PANEL_LEGACY_IDENTITY_MISMATCH', '主客户端缺少受支持的旧版安全接口指纹', 502);
    }
    return configs;
  }

  buildLegacyStopPlans(devices, configs) {
    if (!Array.isArray(devices)) {
      throw new XiaoNianError('CONTROL_PANEL_INVALID_RESPONSE', '旧版主客户端设备列表无效', 502);
    }
    const seen = new Set();
    const plans = [];
    const errors = [];
    for (const device of devices) {
      const deviceId = deviceIdOf(device);
      if (!deviceId) {
        errors.push({ code: 'DEVICE_ID_MISSING' });
        continue;
      }
      if (seen.has(deviceId)) {
        errors.push({ code: 'DEVICE_ID_DUPLICATE', deviceId });
        continue;
      }
      seen.add(deviceId);
      const type = String(device?.type || device?.deviceType || '').trim();
      const config = plainObject(configs[type]) ? configs[type] : null;
      const capabilities = normalizedCapabilities(config?.capabilities);
      if (!type || !config || !capabilities) {
        errors.push({ code: 'DEVICE_TYPE_CONTRACT_UNKNOWN', deviceId, type });
        continue;
      }
      const rowCapabilities = device.capabilities === undefined ? null : normalizedCapabilities(device.capabilities);
      if (device.capabilities !== undefined && !rowCapabilities) {
        errors.push({ code: 'DEVICE_CAPABILITY_CONTRACT_MALFORMED', deviceId, type });
      } else if (
        rowCapabilities
        && (
          rowCapabilities.length !== capabilities.length
          || rowCapabilities.some((capability) => !capabilities.includes(capability))
        )
      ) {
        errors.push({ code: 'DEVICE_CAPABILITY_CONTRACT_DRIFT', deviceId, type });
      }
      const unknownCapabilities = capabilities.filter((capability) => (
        !LEGACY_OUTPUT_CAPABILITIES.has(capability) && !LEGACY_READ_ONLY_CAPABILITIES.has(capability)
      ));
      if (unknownCapabilities.length) {
        errors.push({ code: 'DEVICE_CAPABILITY_UNKNOWN', deviceId, capabilities: unknownCapabilities });
      }
      const baseline = inspectLegacySafeReadback(device, capabilities);
      if (baseline.failures.some((failure) => failure.startsWith('unclaimed output-like data:'))) {
        errors.push({ code: 'DEVICE_OUTPUT_SCHEMA_UNKNOWN', deviceId, failures: baseline.failures });
      }
      const outputCapabilities = capabilities.filter((capability) => LEGACY_OUTPUT_CAPABILITIES.has(capability));
      plans.push({
        deviceId,
        type,
        capabilities,
        outputCapabilities,
        operations: Array.isArray(config.operations) ? config.operations : [],
        baselineToken: deviceReadbackToken(device),
      });
    }
    return { plans, errors, expectedIds: seen };
  }

  async dispatchLegacyStops(plans, reason) {
    const errors = [];
    let hookResponse;
    try {
      hookResponse = await this.request('/api/safety/emergency-stop', {
        method: 'POST', body: { note: `xiaonian:${String(reason).slice(0, 120)}` },
      });
      if (
        !positiveAcknowledgement(hookResponse)
        || !plainObject(hookResponse.stopped)
        || !confirmedLegacyStopAction(hookResponse.stopped)
        || !plainObject(hookResponse.stopped.applied)
      ) {
        throw new XiaoNianError('DEVICE_STOP_GENERATORS_UNCONFIRMED', '旧版主客户端未确认持续输出源已停止', 503);
      }
    } catch (error) {
      errors.push({ code: error?.code || 'DEVICE_STOP_GENERATORS_FAILED' });
    }

    const stopped = [];
    for (const plan of plans) {
      if (plan.outputCapabilities.length === 0) continue;
      const actions = [];
      const operationKeys = new Set(plan.operations.map((operation) => String(operation?.key || operation?.id || '').trim()));
      if (operationKeys.has('stop')) actions.push(() => this.executeOperation(plan.deviceId, 'stop', {}));
      if (plan.capabilities.includes('strength')) actions.push(() => this.invokeCapability(plan.deviceId, 'strength', 'stop', {}));
      if (plan.capabilities.includes('shock')) actions.push(() => this.invokeCapability(plan.deviceId, 'shock', 'stop', {}));
      if (plan.capabilities.includes('lock')) actions.push(() => this.invokeCapability(plan.deviceId, 'lock', 'setOpen', { open: true }));

      const ycyOutputs = plan.outputCapabilities.filter((capability) => capability.startsWith('ycy.'));
      if (ycyOutputs.length) {
        if (plan.capabilities.includes('ycy.stopAll')) {
          actions.push(() => this.invokeCapability(plan.deviceId, 'ycy.stopAll', 'stop', { reason }));
        } else {
          for (const capability of ycyOutputs) actions.push(() => this.invokeCapability(plan.deviceId, capability, 'stop', {}));
        }
      }
      const dglabOutputs = plan.outputCapabilities.filter((capability) => capability.startsWith('dglab.'));
      if (dglabOutputs.length) {
        if (plan.capabilities.includes('dglab.stopAll')) {
          actions.push(() => this.invokeCapability(plan.deviceId, 'dglab.stopAll', 'stop', { reason }));
        } else {
          for (const capability of dglabOutputs) actions.push(() => this.invokeCapability(plan.deviceId, capability, 'stop', {}));
        }
      }
      if (!actions.length) {
        errors.push({ code: 'DEVICE_STOP_ACTION_MISSING', deviceId: plan.deviceId });
        continue;
      }
      const settled = await Promise.allSettled(actions.map((action) => action()));
      const rejected = settled.filter((result) => result.status === 'rejected');
      const unconfirmed = settled.filter((result) => result.status === 'fulfilled' && !confirmedLegacyStopAction(result.value));
      const confirmed = rejected.length === 0 && unconfirmed.length === 0;
      if (!confirmed) {
        errors.push({
          code: 'DEVICE_STOP_PARTIAL',
          deviceId: plan.deviceId,
          failedActions: rejected.length + unconfirmed.length,
        });
      }
      stopped.push({
        deviceId: plan.deviceId,
        eligible: true,
        commandSent: confirmed,
        confirmed: false,
        attempts: actions.length,
      });
    }
    return { errors, stopped };
  }

  async waitForLegacySafeReadback(plans, startedAt) {
    const activePlans = plans.filter((plan) => plan.outputCapabilities.length > 0);
    if (activePlans.length === 0) return [];
    const confirmations = new Map();
    const deadline = Date.now() + this.legacyStopReadbackTimeoutMs;
    while (Date.now() <= deadline) {
      const rows = await Promise.all(activePlans.map((plan) => this.getDevice(plan.deviceId)));
      for (let index = 0; index < activePlans.length; index += 1) {
        const plan = activePlans[index];
        const row = rows[index];
        const currentToken = deviceReadbackToken(row);
        const previousToken = confirmations.get(plan.deviceId)?.token || plan.baselineToken;
        if (!isNewerReadback(previousToken, currentToken, startedAt)) continue;
        const inspection = inspectLegacySafeReadback(row, plan.capabilities);
        const previous = confirmations.get(plan.deviceId);
        if (previous && !inspection.safe) {
          throw new XiaoNianError('DEVICE_STOP_ALL_RESTARTED', '设备在首次归零后重新出现输出', 503, {
            deviceId: plan.deviceId,
            failures: inspection.failures,
          });
        }
        if (inspection.safe) {
          confirmations.set(plan.deviceId, {
            token: currentToken,
            samples: (previous?.samples || 0) + 1,
            observed: inspection.observed,
          });
        }
      }
      if (activePlans.every((plan) => confirmations.get(plan.deviceId)?.samples >= 2)) {
        return activePlans.map((plan) => {
          const confirmation = confirmations.get(plan.deviceId);
          return {
            deviceId: plan.deviceId,
            safe: true,
            token: `${confirmation.token.kind}:${confirmation.token.value}`,
            samples: confirmation.samples,
            observed: confirmation.observed,
          };
        });
      }
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, this.legacyStopReadbackPollMs);
        timer.unref?.();
      });
    }
    throw new XiaoNianError('DEVICE_STOP_ALL_READBACK_TIMEOUT', '等待旧版主客户端设备归零回报超时', 504, {
      pendingDeviceIds: activePlans
        .filter((plan) => (confirmations.get(plan.deviceId)?.samples || 0) < 2)
        .map((plan) => plan.deviceId),
    });
  }

  async legacyStopAll({ clientId, reason }) {
    const configs = await this.identifyLegacyFirstPartyApi();
    const beforeDevices = await this.request('/api/devices');
    const { plans, errors, expectedIds } = this.buildLegacyStopPlans(beforeDevices, configs);
    const startedAt = Date.now();
    const dispatched = await this.dispatchLegacyStops(plans, reason);
    errors.push(...dispatched.errors);

    let devices = [];
    try {
      devices = await this.waitForLegacySafeReadback(plans, startedAt);
    } catch (error) {
      errors.push({ code: error?.code || 'DEVICE_STOP_ALL_READBACK_FAILED', details: error?.details });
    }

    const afterDevices = await this.request('/api/devices');
    const afterIds = Array.isArray(afterDevices) ? afterDevices.map(deviceIdOf) : [];
    if (
      afterIds.some((id) => !id)
      || new Set(afterIds).size !== afterIds.length
      || afterIds.length !== expectedIds.size
      || afterIds.some((id) => !expectedIds.has(id))
    ) {
      errors.push({ code: 'DEVICE_REGISTRY_CHANGED_DURING_STOP' });
    }
    const afterById = new Map(Array.isArray(afterDevices) ? afterDevices.map((device) => [deviceIdOf(device), device]) : []);
    for (const plan of plans.filter((item) => item.outputCapabilities.length > 0)) {
      const finalInspection = inspectLegacySafeReadback(afterById.get(plan.deviceId), plan.capabilities);
      if (!finalInspection.safe) {
        errors.push({
          code: 'DEVICE_OUTPUT_RESTARTED_AFTER_READBACK',
          deviceId: plan.deviceId,
          failures: finalInspection.failures,
        });
      }
    }
    if (errors.length) {
      throw new XiaoNianError('DEVICE_STOP_ALL_INCOMPLETE', '旧版主客户端未能证明所有设备已安全停止', 503, { errors });
    }

    const stopped = dispatched.stopped.map((item) => ({ ...item, commandSent: true, confirmed: true }));
    return createStopAllConfirmation({
      mode: LEGACY_STOP_MODE,
      clientId,
      reason,
      stopped,
      skipped: plans
        .filter((plan) => plan.outputCapabilities.length === 0)
        .map((plan) => ({
          deviceId: plan.deviceId,
          outputEligible: false,
          reason: 'no-output-capability',
        })),
      devices,
    });
  }

  async stopAll({ clientId = 'xiaonian-client', reason = 'client-request' } = {}) {
    try {
      const result = await this.request('/api/device-watchdog/stop-all', {
        method: 'POST', body: { clientId, reason },
      });
      if (!isConfirmedStopAll(result)) {
        throw new XiaoNianError('DEVICE_STOP_ALL_UNCONFIRMED', '主客户端返回的全设备停止凭据不完整', 503);
      }
      return result;
    } catch (error) {
      if (!missingNativeStopAllRoute(error)) throw error;
      return this.legacyStopAll({ clientId, reason });
    }
  }

  openMonitorStream(deviceId, handlers = {}) {
    let closed = false;
    let activeController = null;
    let reconnectTimer = null;
    let wakeReconnect = null;
    const reconnectMs = Math.max(100, Number(handlers.reconnectMs) || 1000);
    const waitForReconnect = () => new Promise((resolve) => {
      if (closed) {
        resolve();
        return;
      }
      const finish = () => {
        if (reconnectTimer !== null) clearTimeout(reconnectTimer);
        reconnectTimer = null;
        wakeReconnect = null;
        resolve();
      };
      wakeReconnect = finish;
      reconnectTimer = setTimeout(finish, reconnectMs);
      reconnectTimer.unref?.();
    });
    const run = async () => {
      while (!closed) {
        const controller = new AbortController();
        activeController = controller;
        let reconnect = false;
        try {
          const { baseUrl } = await this.discover();
          const response = await this.fetch(`${baseUrl}/api/devices/${encodeURIComponent(deviceId)}/monitor-stream`, {
            headers: { Accept: 'text/event-stream' }, signal: controller.signal,
          });
          if (!response.ok || !response.body) throw new XiaoNianError('MONITOR_STREAM_FAILED', `监控流请求失败 (${response.status})`, response.status);
          handlers.onOpen?.();
          const decoder = new TextDecoder();
          let buffer = '';
          for await (const chunk of response.body) {
            buffer += decoder.decode(chunk, { stream: true });
            const blocks = buffer.split(/\r?\n\r?\n/);
            buffer = blocks.pop() || '';
            for (const block of blocks) {
              let event = 'message';
              const lines = [];
              for (const line of block.split(/\r?\n/)) {
                if (line.startsWith('event:')) event = line.slice(6).trim();
                if (line.startsWith('data:')) lines.push(line.slice(5).trim());
              }
              if (!lines.length) continue;
              try {
                const data = JSON.parse(lines.join('\n'));
                handlers.onEvent?.({ event, data });
                handlers.onData?.(data, event);
              } catch (_) {}
            }
          }
          if (!closed) throw new XiaoNianError('MONITOR_STREAM_CLOSED', '主客户端监控流已断开', 503);
        } catch (error) {
          if (closed || error?.name === 'AbortError') break;
          this.invalidate();
          try { handlers.onError?.(error); } catch (_) {}
          reconnect = true;
        } finally {
          if (activeController === controller) activeController = null;
        }
        if (reconnect) await waitForReconnect();
      }
    };
    const done = run();
    return {
      close() {
        if (closed) return;
        closed = true;
        activeController?.abort();
        wakeReconnect?.();
      },
      done,
    };
  }
}

module.exports = {
  CONTROL_PANEL_METHODS,
  HttpControlPanelClient,
  LEGACY_STOP_MODE,
  assertControlPanelClient,
  deviceReadbackToken,
  inspectLegacySafeReadback,
  missingNativeStopAllRoute,
  normalizeBaseUrl,
};
