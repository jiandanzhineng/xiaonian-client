'use strict';

const { XiaoNianError } = require('../errors');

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
  } = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('fetch implementation is required');
    this.fetch = fetchImpl;
    this.timeoutMs = timeoutMs;
    this.cacheMs = cacheMs;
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
        throw new XiaoNianError('CONTROL_PANEL_INVALID_RESPONSE', '主客户端返回了无效 JSON', 502);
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
  stopAll({ clientId = 'xiaonian-client', reason = 'client-request' } = {}) {
    return this.request('/api/device-watchdog/stop-all', { method: 'POST', body: { clientId, reason } });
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
  assertControlPanelClient,
  normalizeBaseUrl,
};
