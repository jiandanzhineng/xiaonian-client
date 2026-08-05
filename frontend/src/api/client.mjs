export class ApiError extends Error {
  constructor(message, { code = 'REQUEST_FAILED', status = 0, details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function joinPath(baseUrl, path) {
  return `${String(baseUrl || '').replace(/\/$/, '')}/${String(path || '').replace(/^\//, '')}`;
}

export class XiaoNianApi {
  constructor({ baseUrl = '/api', fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('fetch is required');
    this.baseUrl = String(baseUrl || '/api').replace(/\/$/, '');
    this.fetch = fetchImpl;
    this.timeoutMs = Math.max(1000, Number(timeoutMs) || 15000);
  }

  url(path) {
    return joinPath(this.baseUrl, path);
  }

  async request(path, { method = 'GET', body, signal, timeoutMs = this.timeoutMs } = {}) {
    const controller = new AbortController();
    const abortFromCaller = () => controller.abort(signal?.reason);
    if (signal?.aborted) abortFromCaller();
    else signal?.addEventListener?.('abort', abortFromCaller, { once: true });
    const timer = setTimeout(() => controller.abort(new Error('timeout')), Math.max(1000, Number(timeoutMs) || this.timeoutMs));
    try {
      const response = await this.fetch(this.url(path), {
        method,
        signal: controller.signal,
        headers: body === undefined ? { Accept: 'application/json' } : { Accept: 'application/json', 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await response.text();
      let payload = {};
      try {
        payload = text ? JSON.parse(text) : {};
      } catch (_) {
        throw new ApiError('服务返回了无法识别的内容', { code: 'INVALID_RESPONSE', status: response.status });
      }
      if (!response.ok || payload?.ok === false) {
        throw new ApiError(payload?.error?.message || `请求失败 (${response.status})`, {
          code: payload?.error?.code || payload?.code || 'REQUEST_FAILED',
          status: response.status,
          details: payload?.error?.details,
        });
      }
      return payload;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (controller.signal.aborted) throw new ApiError(signal?.aborted ? '请求已取消' : '请求超时', { code: signal?.aborted ? 'REQUEST_ABORTED' : 'REQUEST_TIMEOUT' });
      throw new ApiError('小念服务当前不可达', { code: 'BACKEND_UNREACHABLE' });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener?.('abort', abortFromCaller);
    }
  }

  health() { return this.request('/health'); }
  settings() { return this.request('/settings'); }
  saveSettings(patch) { return this.request('/settings', { method: 'PUT', body: patch }); }
  devices() { return this.request('/devices'); }
  setReportDelay(deviceId, ms) { return this.request(`/devices/${encodeURIComponent(deviceId)}/report-delay`, { method: 'POST', body: { ms } }); }
  startOutput(input) { return this.request('/output/start', { method: 'POST', body: input }); }
  stopOutput(input) { return this.request('/output/stop', { method: 'POST', body: input }); }
  stopAll() { return this.request('/output/stop-all', { method: 'POST', body: {} }); }
  watchdog() { return this.request('/watchdog'); }
  recoverWatchdog() { return this.request('/watchdog/recover', { method: 'POST', body: {} }); }
  history(sessionId) { return this.request(`/chat/history/${encodeURIComponent(sessionId)}`); }
  clearHistory(sessionId) { return this.request(`/chat/history/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }); }
  chat(input) { return this.request('/chat', { method: 'POST', body: input, timeoutMs: 50000 }); }
  autopilot() { return this.request('/autopilot'); }
  runAutopilotTurn() { return this.request('/autopilot/turn', { method: 'POST', body: {}, timeoutMs: 50000 }); }
  voiceConfig() { return this.request('/voice/config'); }
  saveVoiceConfig(input) { return this.request('/voice/config', { method: 'PUT', body: input }); }
  validateSpeech(text) { return this.request('/voice/speak', { method: 'POST', body: { text } }); }
  waveforms(query = '') { return this.request(`/waveforms${query ? `?q=${encodeURIComponent(query)}` : ''}`); }
  playWaveform(id, input) { return this.request(`/waveforms/${encodeURIComponent(id)}/play`, { method: 'POST', body: input }); }
  stopWaveform(playbackId) { return this.request(`/waveforms/playback/${encodeURIComponent(playbackId)}/stop`, { method: 'POST', body: {} }); }
  eventsUrl() { return this.url('/events'); }
}
