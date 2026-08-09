export class ApiError extends Error {
  constructor(message, { code = 'REQUEST_FAILED', status = 0, details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const MEDIA_REQUEST_TIMEOUT_MS = 45000;

function joinPath(baseUrl, path) {
  return `${String(baseUrl || '').replace(/\/$/, '')}/${String(path || '').replace(/^\//, '')}`;
}

function requireMediaBlob(value, kind) {
  const type = String(value?.type || '').split(';', 1)[0].trim().toLowerCase();
  if (!value || typeof value.arrayBuffer !== 'function' || !Number.isFinite(value.size) || value.size <= 0) {
    throw new TypeError(`${kind} media must be a non-empty Blob`);
  }
  if (!type.startsWith(`${kind}/`)) throw new TypeError(`${kind} media must use a ${kind}/* content type`);
  return type;
}

export class XiaoNianApi {
  constructor({ baseUrl = '/api', fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('fetch is required');
    this.baseUrl = String(baseUrl || '/api').replace(/\/$/, '');
    this.fetch = fetchImpl.bind(globalThis);
    this.timeoutMs = Math.max(1000, Number(timeoutMs) || 15000);
  }

  url(path) {
    return joinPath(this.baseUrl, path);
  }

  async request(path, {
    method = 'GET',
    body,
    rawBody,
    contentType,
    signal,
    timeoutMs = this.timeoutMs,
    acceptConfirmedIncompleteStop = false,
  } = {}) {
    if (body !== undefined && rawBody !== undefined) throw new TypeError('request body cannot be both JSON and raw');
    const controller = new AbortController();
    const abortFromCaller = () => controller.abort(signal?.reason);
    if (signal?.aborted) abortFromCaller();
    else signal?.addEventListener?.('abort', abortFromCaller, { once: true });
    const timer = setTimeout(() => controller.abort(new Error('timeout')), Math.max(1000, Number(timeoutMs) || this.timeoutMs));
    try {
      const hasJsonBody = body !== undefined;
      const hasRawBody = rawBody !== undefined;
      const response = await this.fetch(this.url(path), {
        method,
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(hasJsonBody ? { 'Content-Type': 'application/json' } : {}),
          ...(hasRawBody ? { 'Content-Type': String(contentType || 'application/octet-stream') } : {}),
        },
        ...(hasJsonBody ? { body: JSON.stringify(body) } : hasRawBody ? { body: rawBody } : {}),
      });
      const text = await response.text();
      let payload = {};
      try {
        payload = text ? JSON.parse(text) : {};
      } catch (_) {
        throw new ApiError('服务返回了无法识别的内容', { code: 'INVALID_RESPONSE', status: response.status });
      }
      const confirmedIncompleteStop = acceptConfirmedIncompleteStop
        && response.ok
        && payload?.ok === false
        && payload?.incomplete === true
        && (
          payload?.preliminaryStop?.stopAllConfirmed === true
          || payload?.fallbackStop?.stopAllConfirmed === true
        );
      if (!response.ok || (payload?.ok === false && !confirmedIncompleteStop)) {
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
  petPreferences() { return this.request('/pet/preferences'); }
  savePetPreferences(input) { return this.request('/pet/preferences', { method: 'PUT', body: input }); }
  migratePetPreferences(input) { return this.request('/pet/preferences/migrate', { method: 'POST', body: input }); }
  resetPetPreferences(input) { return this.request('/pet/preferences/reset', { method: 'POST', body: input }); }
  persona() { return this.request('/persona'); }
  previewRoleCard(input) { return this.request('/role-cards/preview', { method: 'POST', body: input }); }
  applyRoleCard(input) { return this.request('/role-cards/apply', { method: 'POST', body: input }); }
  exportRoleCard(format) { return this.request(`/role-cards/export?format=${encodeURIComponent(format)}`); }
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
  transcribeAudio(audio, { signal } = {}) {
    return this.request('/voice/transcribe', {
      method: 'POST',
      rawBody: audio,
      contentType: requireMediaBlob(audio, 'audio'),
      signal,
      timeoutMs: MEDIA_REQUEST_TIMEOUT_MS,
    });
  }
  analyzeImage(image, prompt = '', { signal } = {}) {
    return this.request(`/voice/vision?prompt=${encodeURIComponent(String(prompt || '').trim())}`, {
      method: 'POST',
      rawBody: image,
      contentType: requireMediaBlob(image, 'image'),
      signal,
      timeoutMs: MEDIA_REQUEST_TIMEOUT_MS,
    });
  }
  waveforms(query = '') { return this.request(`/waveforms${query ? `?q=${encodeURIComponent(query)}` : ''}`); }
  waveformProjectProfiles() { return this.request('/waveform-projects/target-profiles'); }
  normalizeWaveformProject(project) { return this.request('/waveform-projects/normalize', { method: 'POST', body: { project } }); }
  compileWaveformProject(project, bindings) { return this.request('/waveform-projects/compile', { method: 'POST', body: { project, bindings } }); }
  startSceneV2Preview(scene, { expectedSceneId, revision } = {}) {
    return this.request('/scene-projects/v2/preview/start', {
      method: 'POST',
      body: {
        scene,
        ...(expectedSceneId ? { expectedSceneId } : {}),
        ...(revision ? { revision } : {}),
      },
    });
  }
  sceneV2PreviewStatus(runId) { return this.request(`/scene-projects/v2/preview/${encodeURIComponent(runId)}`); }
  advanceSceneV2Preview(runId, logicalAtMs, { leaseId } = {}) {
    return this.request(`/scene-projects/v2/preview/${encodeURIComponent(runId)}/advance`, {
      method: 'POST',
      body: { logicalAtMs, ...(leaseId ? { leaseId } : {}) },
    });
  }
  stopSceneV2Preview(runId, reason = 'manual-scene-preview-stop', { leaseId } = {}) {
    return this.request(`/scene-projects/v2/preview/${encodeURIComponent(runId)}/stop`, {
      method: 'POST',
      body: { reason, ...(leaseId ? { leaseId } : {}) },
    });
  }
  disconnectSceneV2PreviewSlot(runId, slotId, reason = 'preview-slot-disconnect', { leaseId } = {}) {
    return this.request(`/scene-projects/v2/preview/${encodeURIComponent(runId)}/disconnect`, {
      method: 'POST',
      body: { slotId, reason, ...(leaseId ? { leaseId } : {}) },
    });
  }
  importWaveforms(input) { return this.request('/waveforms/import', { method: 'POST', body: input }); }
  importPulse(input) { return this.request('/waveforms/import-pulse', { method: 'POST', body: input }); }
  draftWaveform(input) { return this.request('/waveforms/draft', { method: 'POST', body: input }); }
  recordWaveformFeedback(id, input) { return this.request(`/waveforms/${encodeURIComponent(id)}/feedback`, { method: 'POST', body: input }); }
  playWaveform(id, input) { return this.request(`/waveforms/${encodeURIComponent(id)}/play`, { method: 'POST', body: input }); }
  stopWaveform(playbackId) { return this.request(`/waveforms/playback/${encodeURIComponent(playbackId)}/stop`, { method: 'POST', body: {} }); }
  ycyMappings() { return this.request('/gddz/ycy/mappings'); }
  createYcyAudioPreview(input) { return this.request('/gddz/ycy/audio-follow/previews', { method: 'POST', body: input }); }
  cancelYcyAudioPreview(previewId, reason = 'preview-cancelled') {
    return this.request(`/gddz/ycy/audio-follow/previews/${encodeURIComponent(previewId)}/cancel`, { method: 'POST', body: { reason } });
  }
  openYcyAudioFollow(previewId) { return this.request('/gddz/ycy/audio-follow/sessions', { method: 'POST', body: { previewId } }); }
  updateYcyAudioFollow(sessionId, input, { signal } = {}) {
    return this.request(`/gddz/ycy/audio-follow/sessions/${encodeURIComponent(sessionId)}/samples`, { method: 'POST', body: input, signal });
  }
  stopYcyAudioFollow(sessionId, reason = 'manual-audio-follow-stop') {
    return this.request(`/gddz/ycy/audio-follow/sessions/${encodeURIComponent(sessionId)}/stop`, {
      method: 'POST',
      body: { reason },
      acceptConfirmedIncompleteStop: true,
    });
  }
  importYcyRecording(input) { return this.request('/gddz/ycy/recording/import', { method: 'POST', body: input }); }
  playYcyRecording(input) { return this.request('/gddz/ycy/recording/play', { method: 'POST', body: input }); }
  stopYcyReplay(playbackId, reason = 'manual-replay-stop') {
    return this.request(`/gddz/ycy/replay/${encodeURIComponent(playbackId)}/stop`, { method: 'POST', body: { reason } });
  }
  previewDglabPulse(input) { return this.request('/gddz/dglab/pulse/preview', { method: 'POST', body: input }); }
  playDglabPulse(input) { return this.request('/gddz/dglab/pulse/play', { method: 'POST', body: input }); }
  stopDglabReplay(playbackId, reason = 'manual-dglab-replay-stop') {
    return this.request(`/gddz/dglab/replay/${encodeURIComponent(playbackId)}/stop`, { method: 'POST', body: { reason } });
  }
  logs(limit) { return this.request(`/logs${limit === undefined ? '' : `?limit=${encodeURIComponent(limit)}`}`); }
  audit(limit) { return this.request(`/audit${limit === undefined ? '' : `?limit=${encodeURIComponent(limit)}`}`); }
  gameState() { return this.request('/game/state'); }
  gameContext() { return this.request('/game/context'); }
  startGame(input) { return this.request('/game/start', { method: 'POST', body: input }); }
  adjustGame(config) { return this.request('/game/adjust', { method: 'POST', body: { config } }); }
  triggerGame(event, data = {}) { return this.request('/game/trigger', { method: 'POST', body: { event, data } }); }
  stopGame() { return this.request('/game/stop', { method: 'POST', body: {} }); }
  provisionStatus() { return this.request('/provision/status'); }
  eventsUrl() { return this.url('/events'); }
}
