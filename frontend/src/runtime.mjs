import { computed, inject, reactive } from 'vue';
import { XiaoNianApi } from './api/client.mjs';
import {
  chooseDevice,
  compactDeviceName,
  connectionView,
  createOutputPayload,
  deriveOutputPermission,
  deviceId,
  deviceName,
  deviceOnline,
  deviceOutput,
  formatMetricValue,
  humanError,
  normalizeHistory,
  supportsCapability,
  watchdogView,
} from './state.mjs';
import { dglabReplayCapabilities, parseDglabPulseImport } from './dglabReplay.mjs';
import { roleCardImportPayload } from './roleCards.mjs';
import {
  BROWSER_PET_MIGRATION_VERSION,
  DEFAULT_PET_PREFERENCES,
  clearLegacyPetPreferences,
  normalizePetPreferences,
  readLegacyPetPreferences,
} from './petPreferences.mjs';
import { createWaveformDraftPayload, parseWaveformImport } from './waveformEditor.mjs';
import { parseYcyRecordingImport, ycyReplayCapabilities } from './ycyReplay.mjs';

export const RUNTIME_KEY = Symbol('xiaonian-runtime');

export function useXiaoNianRuntime() {
  const runtime = inject(RUNTIME_KEY, null);
  if (!runtime) throw new Error('XiaoNian runtime is not available');
  return runtime;
}

const SESSION_ID = 'xiaonian-desktop';
const POLL_MS = 5000;
const SCREEN_FRAME_DELAY_MS = 220;
const SCENE_PREVIEW_RESTART_GUARD_MS = 1200;
const SCREEN_SINGLE_PROMPT = '请识别这张屏幕里用户正在浏览、阅读、观看或操作的内容，输出中文摘要，并列出小念接下来可以怎么配合，不超过 4 句。';
const SCREEN_WATCH_PROMPT = '你是小念的屏幕观察层。请用中文提炼当前屏幕的新上下文，适合网页、小说、视频、游戏四类场景；只输出能帮助后续对话或游戏联动的变化点，不超过 3 句。';
const PROVISION_HANDOFF = Object.freeze({
  available: false,
  owner: 'control-panel',
  code: 'PROVISION_NOT_AVAILABLE',
  message: '配网功能将在主客户端中提供',
});

function storageValue(storage, key, fallback = '') {
  try {
    return storage?.getItem(key) || fallback;
  } catch (_) {
    return fallback;
  }
}

function saveStorageValue(storage, key, value) {
  try {
    if (value) storage?.setItem(key, value);
    else storage?.removeItem(key);
  } catch (_) {}
}

export function createXiaoNianRuntime({
  api = new XiaoNianApi(),
  windowRef = globalThis.window,
  navigatorRef = windowRef?.navigator || globalThis.navigator,
  documentRef = windowRef?.document || globalThis.document,
  MediaRecorderImpl = windowRef?.MediaRecorder || globalThis.MediaRecorder,
  AudioContextImpl = windowRef?.AudioContext || windowRef?.webkitAudioContext || globalThis.AudioContext,
  storage = globalThis.localStorage,
  EventSourceImpl = globalThis.EventSource,
  setTimeoutFn = globalThis.setTimeout,
  clearTimeoutFn = globalThis.clearTimeout,
  setIntervalFn = globalThis.setInterval,
  clearIntervalFn = globalThis.clearInterval,
  now = Date.now,
  screenFrameDelayMs = SCREEN_FRAME_DELAY_MS,
} = {}) {
  const state = reactive({
    backendOnline: false,
    devicesFresh: false,
    status: null,
    settings: null,
    petPreferences: { ...DEFAULT_PET_PREFERENCES },
    petPreferencesLoaded: false,
    devices: [],
    history: [],
    proactiveMessages: [],
    waveforms: [],
    waveformProjectProfiles: [],
    waveformProjectPlan: null,
    sceneProjectPreview: null,
    ycyMappings: null,
    ycyReplayImport: null,
    ycyReplayPlayback: null,
    ycyAudioSession: null,
    dglabReplayImport: null,
    dglabReplayPlayback: null,
    roleCardCurrent: null,
    roleCardPreview: null,
    roleCardArmed: false,
    gameState: null,
    gameContext: null,
    auditEntries: [],
    provisionStatus: { ...PROVISION_HANDOFF },
    voiceConfig: null,
    voices: [],
    ttsEnabled: true,
    voiceAutoSend: true,
    recording: false,
    recordingStarting: false,
    recordingFinalizing: false,
    transcribing: false,
    voiceStatus: '朗读默认使用本地浏览器声音；语音识别尚未配置。',
    chatDraft: '',
    chatDraftContext: null,
    workspaceFocusRequest: null,
    screenContext: '',
    screenContextAttached: true,
    screenConsentMode: 'single',
    screenBusy: false,
    screenWatchActive: false,
    screenWatchIntervalMs: 12000,
    screenWatchCount: 0,
    screenWatchStatus: '',
    autopilot: null,
    selectedDeviceId: storageValue(storage, 'xiaonian-device'),
    selectedWaveformId: '',
    playback: null,
    chatLoaded: false,
    waveformsLoaded: false,
    waveformsError: '',
    waveformProjectError: '',
    sceneProjectPreviewError: '',
    ycyReplayError: '',
    ycyAudioError: '',
    dglabReplayError: '',
    roleCardError: '',
    ycyReplayLoaded: false,
    chatPending: null,
    outputBusy: false,
    refreshBusy: false,
    stopBusy: false,
    recoverBusy: false,
    settingsBusy: false,
    petPreferencesBusy: false,
    petPreferencesError: '',
    autopilotBusy: false,
    voiceBusy: false,
    waveformBusy: false,
    waveformProjectBusy: false,
    sceneProjectPreviewBusy: false,
    waveformProjectProfilesLoaded: false,
    ycyReplayBusy: false,
    ycyAudioPreviewing: false,
    ycyAudioStarting: false,
    ycyAudioFollowing: false,
    ycyAudioStopping: false,
    ycyAudioLevel: 0,
    ycyAudioStatus: '麦克风未启用',
    dglabReplayBusy: false,
    roleCardBusy: false,
    gameBusy: false,
    gameError: '',
    auditBusy: false,
    auditError: '',
    provisionBusy: false,
    provisionError: '',
    pluginBusy: false,
    eventsConnected: false,
    eventsReconnecting: false,
    lastSyncAt: 0,
    desktopVersion: '浏览器模式',
    pluginInstallAvailable: false,
    notice: { message: '', tone: 'neutral', id: 0 },
  });

  let pollTimer = null;
  let playbackTimer = null;
  let sceneProjectPreviewTimer = null;
  let sceneProjectPreviewStartedAt = 0;
  let sceneProjectPreviewAdvancePending = false;
  let sceneProjectPreviewRestartGuardUntil = 0;
  let ycyReplayTimer = null;
  let dglabReplayTimer = null;
  let noticeTimer = null;
  let eventSource = null;
  let speechRequestId = 0;
  let recordingSession = null;
  let recordingSequence = 0;
  let ycyAudioCapture = null;
  let ycyAudioGeneration = 0;
  let transcriptionController = null;
  let singleScreenStream = null;
  let screenWatchStream = null;
  let screenWatchTimer = null;
  let screenWatchGeneration = 0;
  let screenAnalysisController = null;
  let gameRequestGeneration = 0;
  let disposed = false;

  const selectedDevice = computed(() => (
    state.devices.find((device) => deviceId(device) === state.selectedDeviceId)
      || state.devices[0]
      || null
  ));
  const connection = computed(() => connectionView(state));
  const watchdog = computed(() => watchdogView(state.status?.watchdog));
  const aiReady = computed(() => state.settings?.deepseekConfigured === true);
  const onlineDevices = computed(() => state.devices.filter(deviceOnline));
  const waveformActivity = computed(() => {
    if (state.ycyAudioFollowing) return { kind: 'audio', label: 'YCY 麦克风跟随中', detail: state.ycyAudioStatus || '设备正在跟随麦克风输入', outputActive: true };
    if (state.ycyAudioPreviewing || state.ycyAudioStarting) return { kind: 'audio', label: 'YCY 麦克风预览中', detail: state.ycyAudioStatus || '仅本地电平预览', outputActive: false };
    if (state.sceneProjectPreview?.status === 'running') {
      const run = state.sceneProjectPreview;
      const currentSeconds = Math.round((Number(run.logicalNowMs) || 0) / 100) / 10;
      const totalSeconds = Math.round((Number(run.totalDurationMs) || 0) / 100) / 10;
      return { kind: 'scene-preview', label: '场景编排检查中', detail: `${currentSeconds}s / ${totalSeconds}s · output-free`, outputActive: false };
    }
    if (state.playback) return { kind: 'waveform', label: '波形正在播放', detail: '波形库或生成内容占用当前会话', outputActive: true };
    if (state.ycyReplayPlayback) return { kind: 'ycy', label: 'YCY 录制正在回放', detail: 'YCY 事件时间线占用当前会话', outputActive: true };
    if (state.dglabReplayPlayback) return { kind: 'dglab', label: '导入波形正在回放', detail: '导入素材时间线占用当前会话', outputActive: true };
    return { kind: 'idle', label: '等待预览', detail: '当前没有波形或音频会话', outputActive: false };
  });
  const messages = computed(() => {
    const rows = [...state.history, ...state.proactiveMessages];
    if (state.chatPending) rows.push({ ...state.chatPending, pending: true });
    return rows;
  });
  const automationLabel = computed(() => {
    const autopilot = state.autopilot || {};
    if (autopilot.paused) return '已由急停暂停';
    if (autopilot.running) return '正在生成回合';
    if (autopilot.enabled && autopilot.sensorLoopEnabled) return `定时 ${autopilot.intervalSeconds || state.petPreferences.interactionIntervalSeconds} 秒 + 传感器`;
    if (autopilot.enabled) return `每 ${autopilot.intervalSeconds || state.petPreferences.interactionIntervalSeconds} 秒`;
    if (autopilot.sensorLoopEnabled) return '传感器闭环';
    return '未开启';
  });
  const screenStateLabel = computed(() => {
    if (state.screenWatchActive) return `${Math.round(state.screenWatchIntervalMs / 1000)}秒巡看`;
    if (state.screenContext) return '已看见';
    return '未授权';
  });
  const screenConsentHint = computed(() => {
    if (state.screenWatchActive) return '持续观察已开启：浏览器正在共享屏幕，小念会定时更新摘要；停止后会立即释放屏幕流。';
    if (state.screenConsentMode === 'watch') return '持续观察需要浏览器屏幕共享授权；开启后会按选定间隔更新摘要。';
    return '仅看一帧只请求一次屏幕共享，识别完成后立即释放。';
  });
  const screenPrimaryActionText = computed(() => {
    if (state.screenWatchActive) return '停止观察';
    if (state.screenBusy) return '识别中';
    return state.screenConsentMode === 'watch' ? '授权持续观察' : '授权看一帧';
  });

  function notify(message, tone = 'neutral') {
    clearTimeoutFn(noticeTimer);
    state.notice = { message: String(message || ''), tone, id: state.notice.id + 1 };
    noticeTimer = setTimeoutFn(() => {
      state.notice = { message: '', tone: 'neutral', id: state.notice.id + 1 };
    }, 4200);
  }

  function persistSelectedDevice(id) {
    state.selectedDeviceId = String(id || '');
    saveStorageValue(storage, 'xiaonian-device', state.selectedDeviceId);
  }

  function ensureSelection() {
    if (state.devices.some((device) => deviceId(device) === state.selectedDeviceId)) return;
    const preferred = state.settings?.defaultDeviceId;
    const device = chooseDevice(state.devices, preferred) || state.devices[0] || null;
    persistSelectedDevice(deviceId(device));
  }

  function applyGameSnapshot(stateResult, contextResult, generation = gameRequestGeneration) {
    if (generation !== gameRequestGeneration) return false;
    const errors = [];
    if (stateResult.status === 'fulfilled') state.gameState = stateResult.value || null;
    else errors.push(humanError(stateResult.reason, '玩法状态读取失败'));
    if (contextResult.status === 'fulfilled') state.gameContext = contextResult.value || null;
    else errors.push(humanError(contextResult.reason, '玩法上下文读取失败'));
    state.gameError = errors.join('；');
    return errors.length === 0;
  }

  async function refreshGameSnapshot() {
    const generation = gameRequestGeneration;
    const [gameStateResult, gameContextResult] = await Promise.allSettled([
      api.gameState(),
      api.gameContext(),
    ]);
    return applyGameSnapshot(gameStateResult, gameContextResult, generation);
  }

  async function refresh({ quiet = false } = {}) {
    if (state.refreshBusy) return;
    state.refreshBusy = true;
    state.provisionBusy = true;
    const gameGeneration = gameRequestGeneration;
    const [health, settings, devices, watchdogResult, autopilot, gameStateResult, gameContextResult, provisionResult] = await Promise.allSettled([
      api.health(),
      api.settings(),
      api.devices(),
      api.watchdog(),
      api.autopilot(),
      api.gameState(),
      api.gameContext(),
      api.provisionStatus(),
    ]);

    if (health.status === 'fulfilled') {
      state.backendOnline = true;
      state.status = health.value;
      state.lastSyncAt = Date.now();
    } else {
      state.backendOnline = false;
      state.devicesFresh = false;
      state.status = { gatewayReachable: false, watchdog: { state: 'unknown', valid: false } };
      if (ycyAudioCapture) void stopYcyAudioFollow({ reason: 'backend-offline', quiet: true });
      if (!quiet) notify(humanError(health.reason, '小念服务未连接'), 'danger');
    }
    state.settings = settings.status === 'fulfilled' ? settings.value.settings || {} : null;
    if (devices.status === 'fulfilled') {
      state.devices = Array.isArray(devices.value.devices) ? devices.value.devices : [];
      state.devicesFresh = devices.value.gatewayReachable !== false;
      if (state.devicesFresh) ensureSelection();
    } else {
      state.devicesFresh = false;
    }
    if (watchdogResult.status === 'fulfilled') {
      state.status = { ...(state.status || {}), watchdog: watchdogResult.value.watchdog || {} };
    }
    if (autopilot.status === 'fulfilled') state.autopilot = autopilot.value;
    applyGameSnapshot(gameStateResult, gameContextResult, gameGeneration);
    if (provisionResult.status === 'fulfilled') {
      state.provisionStatus = { ...PROVISION_HANDOFF, ...(provisionResult.value || {}) };
      state.provisionError = '';
    } else {
      state.provisionStatus = { ...PROVISION_HANDOFF };
      state.provisionError = humanError(provisionResult.reason, '配网交接状态读取失败');
    }
    state.provisionBusy = false;
    state.refreshBusy = false;
  }

  async function loadAudit(limit = 80) {
    if (state.auditBusy) return null;
    state.auditBusy = true;
    state.auditError = '';
    try {
      const payload = await api.audit(limit);
      state.auditEntries = Array.isArray(payload?.entries) ? payload.entries : [];
      return state.auditEntries;
    } catch (error) {
      state.auditError = humanError(error, '审计记录读取失败');
      notify(state.auditError, 'danger');
      return null;
    } finally {
      state.auditBusy = false;
    }
  }

  async function provisionStatus() {
    if (state.provisionBusy) return state.provisionStatus;
    state.provisionBusy = true;
    state.provisionError = '';
    try {
      const payload = await api.provisionStatus();
      state.provisionStatus = { ...PROVISION_HANDOFF, ...(payload || {}) };
      return state.provisionStatus;
    } catch (error) {
      state.provisionStatus = { ...PROVISION_HANDOFF };
      state.provisionError = humanError(error, '配网交接状态读取失败');
      return state.provisionStatus;
    } finally {
      state.provisionBusy = false;
    }
  }

  async function runGameAction(action, successMessage) {
    if (state.gameBusy) return null;
    state.gameBusy = true;
    state.gameError = '';
    gameRequestGeneration += 1;
    try {
      const result = await action();
      if (result?.state) state.gameState = result.state;
      await refreshGameSnapshot();
      notify(successMessage, 'good');
      return result;
    } catch (error) {
      state.gameError = humanError(error, '玩法操作失败');
      notify(state.gameError, 'danger');
      return null;
    } finally {
      state.gameBusy = false;
    }
  }

  function startGame(input) {
    return runGameAction(() => api.startGame(input), '玩法已启动');
  }

  function adjustGame(config) {
    return runGameAction(() => api.adjustGame(config), '玩法设置已更新');
  }

  function triggerGame(event, data = {}) {
    return runGameAction(() => api.triggerGame(event, data), '玩法事件已提交');
  }

  function stopGame() {
    return runGameAction(() => api.stopGame(), '玩法已停止');
  }

  async function loadHistory() {
    try {
      state.history = normalizeHistory(await api.history(SESSION_ID));
    } catch (error) {
      state.history = [];
      notify(humanError(error, '对话读取失败'), 'danger');
    } finally {
      state.chatLoaded = true;
    }
  }

  async function sendChat(message) {
    const text = String(message || '').trim();
    if (!text || state.chatPending) return false;
    state.chatPending = { role: 'user', content: text };
    try {
      const screenContext = state.screenContextAttached ? String(state.screenContext || '').trim().slice(0, 2400) : '';
      const outgoing = screenContext ? `${text}\n\n[小念刚刚看到的屏幕]\n${screenContext}` : text;
      const result = await api.chat({ sessionId: SESSION_ID, message: outgoing });
      state.history = [...state.history, { role: 'user', content: text }, result.message].filter(Boolean).slice(-40);
      state.chatPending = null;
      if (state.ttsEnabled && result.message?.role === 'assistant') {
        await speak(result.message.content);
      }
      return true;
    } catch (error) {
      state.chatPending = null;
      notify(humanError(error, '消息发送失败'), 'danger');
      return false;
    }
  }

  async function sendChatDraft() {
    const text = String(state.chatDraft || '').trim();
    if (!text) return false;
    const sent = await sendChat(text);
    if (sent && String(state.chatDraft || '').trim() === text) state.chatDraft = '';
    return sent;
  }

  async function clearHistory() {
    try {
      await api.clearHistory(SESSION_ID);
      state.history = [];
      state.proactiveMessages = [];
      notify('对话已清空', 'good');
      return true;
    } catch (error) {
      notify(humanError(error), 'danger');
      return false;
    }
  }

  function connectEvents() {
    eventSource?.close();
    if (typeof EventSourceImpl !== 'function') {
      state.eventsConnected = false;
      state.eventsReconnecting = false;
      return;
    }
    eventSource = new EventSourceImpl(api.eventsUrl());
    state.eventsReconnecting = true;
    eventSource.onopen = () => {
      state.eventsConnected = true;
      state.eventsReconnecting = false;
    };
    eventSource.onerror = () => {
      state.eventsConnected = false;
      state.eventsReconnecting = true;
    };
    eventSource.addEventListener('ready', () => {
      state.eventsConnected = true;
      state.eventsReconnecting = false;
    });
    const handleTurnStart = () => {
      state.autopilot = { ...(state.autopilot || {}), running: true };
    };
    const handleTurnMessage = (kind) => (event) => {
      try {
        const payload = JSON.parse(event.data || '{}');
        if (typeof payload.content === 'string' && payload.content) {
          state.proactiveMessages = [...state.proactiveMessages, {
            role: 'assistant',
            content: payload.content,
            proactive: true,
            sensor: kind === 'sensor',
          }].slice(-10);
        }
      } catch (_) {}
      state.autopilot = { ...(state.autopilot || {}), running: false };
    };
    const handleTurnError = (event) => {
      let message = '主动回合失败';
      try { message = JSON.parse(event.data || '{}').message || message; } catch (_) {}
      state.autopilot = { ...(state.autopilot || {}), running: false };
      notify(message, 'danger');
    };
    eventSource.addEventListener('proactive-start', handleTurnStart);
    eventSource.addEventListener('sensor-start', handleTurnStart);
    eventSource.addEventListener('proactive-message', handleTurnMessage('proactive'));
    eventSource.addEventListener('sensor-message', handleTurnMessage('sensor'));
    eventSource.addEventListener('proactive-error', handleTurnError);
    eventSource.addEventListener('sensor-error', handleTurnError);
  }

  async function emergencyStop() {
    if (state.stopBusy) return;
    cancelYcyAudioCaptureLocal('已由全局暂停停止麦克风跟随');
    void stopSceneProjectPreview('global-stop-preview-clear', { quiet: true });
    state.stopBusy = true;
    try {
      await api.stopAll();
      clearTimeoutFn(playbackTimer);
      clearSceneProjectPreviewTimer();
      clearTimeoutFn(ycyReplayTimer);
      clearTimeoutFn(dglabReplayTimer);
      state.playback = null;
      state.sceneProjectPreview = null;
      state.ycyReplayPlayback = null;
      state.dglabReplayPlayback = null;
      notify('已全停并暂停自动控制', 'good');
    } catch (error) {
      notify(humanError(error, '全部停止未确认，请检查主客户端'), 'danger');
    } finally {
      state.stopBusy = false;
      await refresh({ quiet: true });
    }
  }

  async function recoverWatchdog() {
    if (state.recoverBusy) return;
    state.recoverBusy = true;
    try {
      await api.recoverWatchdog();
      notify('安全保护已重新连接', 'good');
    } catch (error) {
      notify(humanError(error), 'danger');
    } finally {
      state.recoverBusy = false;
      await refresh({ quiet: true });
    }
  }

  async function saveSettings(patch, { quiet = false } = {}) {
    if (state.settingsBusy) return null;
    state.settingsBusy = true;
    try {
      const payload = await api.saveSettings(patch);
      state.settings = payload.settings || state.settings;
      if (!quiet) notify('设置已保存', 'good');
      await refresh({ quiet: true });
      return state.settings;
    } catch (error) {
      notify(humanError(error), 'danger');
      return null;
    } finally {
      state.settingsBusy = false;
    }
  }

  let petPreferenceMutationTail = null;
  let petPreferenceMutationCount = 0;

  async function loadPetPreferences({ migrateLegacy = true } = {}) {
    state.petPreferencesBusy = true;
    state.petPreferencesError = '';
    try {
      const payload = await api.petPreferences();
      let preferences = normalizePetPreferences(payload.preferences);
      if (migrateLegacy && preferences.browserMigrationVersion < BROWSER_PET_MIGRATION_VERSION) {
        const migrated = await api.migratePetPreferences({
          version: BROWSER_PET_MIGRATION_VERSION,
          expectedRevision: preferences.revision,
          legacy: readLegacyPetPreferences(storage),
        });
        preferences = normalizePetPreferences(migrated.preferences);
        clearLegacyPetPreferences(storage);
      }
      state.petPreferences = preferences;
      state.petPreferencesLoaded = true;
      return preferences;
    } catch (error) {
      if (migrateLegacy && error?.code === 'PET_PREFERENCES_CONFLICT') {
        return loadPetPreferences({ migrateLegacy: false });
      }
      state.petPreferencesLoaded = false;
      state.petPreferencesError = humanError(error, '小念个性读取失败');
      return null;
    } finally {
      state.petPreferencesBusy = petPreferenceMutationCount > 0;
    }
  }

  async function performPetPreferenceSave(patch) {
    petPreferenceMutationCount += 1;
    state.petPreferencesBusy = true;
    state.petPreferencesError = '';
    try {
      const payload = await api.savePetPreferences({
        preferences: patch,
        expectedRevision: state.petPreferences.revision,
      });
      state.petPreferences = normalizePetPreferences(payload.preferences);
      return state.petPreferences;
    } catch (error) {
      const message = humanError(error, '小念个性保存失败');
      if (error?.code === 'PET_PREFERENCES_CONFLICT') await loadPetPreferences({ migrateLegacy: false });
      state.petPreferencesError = message;
      notify(message, 'danger');
      return null;
    } finally {
      petPreferenceMutationCount -= 1;
      state.petPreferencesBusy = petPreferenceMutationCount > 0;
    }
  }

  function enqueuePetPreferenceMutation(mutation) {
    const operation = petPreferenceMutationTail
      ? petPreferenceMutationTail.then(mutation)
      : mutation();
    const settled = operation.then(() => undefined, () => undefined);
    petPreferenceMutationTail = settled;
    void settled.finally(() => {
      if (petPreferenceMutationTail === settled) petPreferenceMutationTail = null;
    });
    return operation;
  }

  function savePetPreferences(patch) {
    return enqueuePetPreferenceMutation(() => performPetPreferenceSave(patch));
  }

  async function performPetPreferenceReset() {
    petPreferenceMutationCount += 1;
    state.petPreferencesBusy = true;
    state.petPreferencesError = '';
    try {
      const payload = await api.resetPetPreferences({ expectedRevision: state.petPreferences.revision });
      state.petPreferences = normalizePetPreferences(payload.preferences);
      return state.petPreferences;
    } catch (error) {
      const message = humanError(error, '恢复默认失败');
      if (error?.code === 'PET_PREFERENCES_CONFLICT') await loadPetPreferences({ migrateLegacy: false });
      state.petPreferencesError = message;
      notify(message, 'danger');
      return null;
    } finally {
      petPreferenceMutationCount -= 1;
      state.petPreferencesBusy = petPreferenceMutationCount > 0;
    }
  }

  function resetPetPreferences() {
    return enqueuePetPreferenceMutation(performPetPreferenceReset);
  }

  async function toggleSensorLoop() {
    const enabled = state.settings?.sensorLoopEnabled === true;
    if (!enabled && (!aiReady.value || !deviceOnline(selectedDevice.value))) return;
    await saveSettings({ sensorLoopEnabled: !enabled }, { quiet: true });
  }

  async function toggleProactive() {
    const enabled = state.settings?.proactiveEnabled === true;
    if (!enabled && (!aiReady.value || !deviceOnline(selectedDevice.value))) return;
    await saveSettings({ proactiveEnabled: !enabled }, { quiet: true });
  }

  async function runAutopilotTurn() {
    if (state.autopilotBusy || state.autopilot?.paused) return;
    state.autopilotBusy = true;
    state.autopilot = { ...(state.autopilot || {}), running: true };
    try {
      const result = await api.runAutopilotTurn();
      if (!state.eventsConnected && result?.message?.content) {
        state.proactiveMessages = [...state.proactiveMessages, {
          role: 'assistant', content: result.message.content, proactive: true,
        }].slice(-10);
      }
    } catch (error) {
      notify(humanError(error), 'danger');
    } finally {
      state.autopilotBusy = false;
      state.autopilot = { ...(state.autopilot || {}), running: false };
    }
  }

  function updateBrowserVoices() {
    state.voices = windowRef && 'speechSynthesis' in windowRef ? windowRef.speechSynthesis.getVoices() : [];
  }

  async function loadVoice() {
    try {
      const payload = await api.voiceConfig();
      state.voiceConfig = payload.config || {};
      state.voiceStatus = state.voiceConfig.cloudConfigured
        ? '朗读使用本地浏览器声音；语音识别与屏幕理解已就绪。'
        : '朗读使用本地浏览器声音；语音识别与屏幕理解尚未配置。';
    } catch (error) {
      state.voiceConfig = { mode: 'browser', voiceName: '', cloudConfigured: false };
      state.voiceStatus = '语音设置读取失败；文字对话不受影响。';
      notify(humanError(error, '语音设置读取失败'), 'danger');
    }
    updateBrowserVoices();
  }

  function voiceSupported() {
    return Boolean(windowRef && 'speechSynthesis' in windowRef && 'SpeechSynthesisUtterance' in windowRef);
  }

  function voiceInputSupported() {
    return Boolean(navigatorRef?.mediaDevices?.getUserMedia && typeof MediaRecorderImpl === 'function');
  }

  function screenSupported() {
    return typeof navigatorRef?.mediaDevices?.getDisplayMedia === 'function'
      && typeof documentRef?.createElement === 'function';
  }

  async function speak(text) {
    const content = String(text || '').trim();
    if (!content) {
      notify('请输入朗读文本', 'danger');
      return false;
    }
    if (!voiceSupported()) {
      notify('当前环境不支持浏览器语音', 'danger');
      return false;
    }
    state.voiceBusy = true;
    const requestId = ++speechRequestId;
    try {
      const validated = await api.validateSpeech(content);
      if (requestId !== speechRequestId || !state.ttsEnabled) return false;
      const utterance = new windowRef.SpeechSynthesisUtterance(validated.text || content);
      const selected = state.voices.find((voice) => voice.name === state.voiceConfig?.voiceName);
      if (selected) utterance.voice = selected;
      utterance.lang = selected?.lang || 'zh-CN';
      windowRef.speechSynthesis.cancel();
      windowRef.speechSynthesis.speak(utterance);
      return true;
    } catch (error) {
      notify(humanError(error), 'danger');
      return false;
    } finally {
      state.voiceBusy = false;
    }
  }

  function cancelSpeech() {
    speechRequestId += 1;
    windowRef?.speechSynthesis?.cancel();
  }

  function setTtsEnabled(enabled) {
    state.ttsEnabled = Boolean(enabled);
    if (!state.ttsEnabled) cancelSpeech();
  }

  async function saveVoiceName(voiceName) {
    try {
      const payload = await api.saveVoiceConfig({ mode: 'browser', voiceName: String(voiceName || '') });
      state.voiceConfig = payload.config || state.voiceConfig;
      notify('语音设置已保存', 'good');
      return true;
    } catch (error) {
      notify(humanError(error), 'danger');
      return false;
    }
  }

  function stopTracks(stream) {
    try { stream?.getTracks?.().forEach((track) => track.stop()); } catch (_) {}
  }

  function ycyAudioInputSupported() {
    return Boolean(navigatorRef?.mediaDevices?.getUserMedia && typeof AudioContextImpl === 'function');
  }

  function releaseYcyAudioCapture(capture) {
    if (!capture || capture.released) return;
    capture.released = true;
    clearIntervalFn(capture.timer);
    capture.requestController?.abort();
    try { capture.source?.disconnect?.(); } catch (_) {}
    stopTracks(capture.stream);
    capture.stream = null;
    try { void capture.context?.close?.(); } catch (_) {}
    capture.context = null;
    capture.analyser = null;
    capture.buffer = null;
  }

  function cancelYcyAudioCaptureLocal(status = '麦克风跟随已停止') {
    const capture = ycyAudioCapture;
    ycyAudioGeneration += 1;
    ycyAudioCapture = null;
    releaseYcyAudioCapture(capture);
    state.ycyAudioPreviewing = false;
    state.ycyAudioStarting = false;
    if (state.ycyAudioFollowing) state.outputBusy = false;
    state.ycyAudioFollowing = false;
    state.ycyAudioLevel = 0;
    state.ycyAudioSession = null;
    if (status) state.ycyAudioStatus = status;
    return { sessionId: capture?.sessionId || '', previewId: capture?.previewId || '' };
  }

  function readYcyAudioLevel(capture) {
    const analyser = capture?.analyser;
    const buffer = capture?.buffer;
    if (!analyser || !buffer?.length) return 0;
    let sum = 0;
    if (typeof analyser.getFloatTimeDomainData === 'function' && buffer instanceof Float32Array) {
      analyser.getFloatTimeDomainData(buffer);
      for (const sample of buffer) sum += sample * sample;
    } else if (typeof analyser.getByteTimeDomainData === 'function') {
      analyser.getByteTimeDomainData(buffer);
      for (const sample of buffer) {
        const normalized = (sample - 128) / 128;
        sum += normalized * normalized;
      }
    } else {
      throw new Error('当前环境不支持麦克风电平分析');
    }
    return Math.min(1, Math.sqrt(sum / buffer.length));
  }

  async function stopOrphanYcyAudioSession(sessionId, reason) {
    if (!sessionId) return;
    try {
      await api.stopYcyAudioFollow(sessionId, reason);
    } catch (_) {
      // Session creation is output-free; its server deadline remains the fallback.
    }
  }

  async function stopOrphanYcyAudioPreview(previewId, reason) {
    if (!previewId) return;
    try {
      await api.cancelYcyAudioPreview(previewId, reason);
    } catch (_) {
      // Unused preview grants expire after 30 seconds if the backend is offline.
    }
  }

  async function handleYcyAudioSampleFailure(capture, error) {
    if (capture !== ycyAudioCapture || capture.released) return;
    const message = humanError(error, '麦克风跟随已中断');
    state.ycyAudioError = message;
    await stopYcyAudioFollow({ reason: 'sample-update-failed', quiet: true, failureMessage: message });
  }

  async function runYcyAudioTick(capture) {
    if (capture !== ycyAudioCapture || capture.released) return;
    let level;
    try {
      level = readYcyAudioLevel(capture);
    } catch (error) {
      await handleYcyAudioSampleFailure(capture, error);
      return;
    }
    state.ycyAudioLevel = level;
    capture.tickCount += 1;
    if (!capture.sessionId || capture.requestInFlight) return;
    const sampledAt = now();
    if (sampledAt < capture.sampleNotBeforeAt) return;
    const minimumIntervalMs = Math.ceil(1000 / capture.writeHz);
    capture.sampleNotBeforeAt = sampledAt + minimumIntervalMs;

    capture.requestInFlight = true;
    const sequence = ++capture.sequence;
    const controller = new AbortController();
    capture.requestController = controller;
    try {
      const result = await api.updateYcyAudioFollow(capture.sessionId, {
        sequence,
        rms: level,
        sensitivity: capture.sensitivity,
      }, { signal: controller.signal });
      if (capture !== ycyAudioCapture || capture.released) return;
      capture.sampleNotBeforeAt = Math.max(capture.sampleNotBeforeAt, now() + minimumIntervalMs);
      state.ycyAudioSession = { ...(state.ycyAudioSession || {}), lastSequence: sequence, active: Number(result?.runtimeDispatch?.speedRaw || 0) > 0 };
    } catch (error) {
      if (capture === ycyAudioCapture && !capture.released && !controller.signal.aborted) {
        if (error?.code === 'YCY_AUDIO_RATE_LIMITED') {
          const fallbackDelay = Math.ceil(1000 / capture.writeHz);
          const retryAfterMs = Math.min(2000, Math.max(1, Math.ceil(Number(error?.details?.retryAfterMs) || fallbackDelay)));
          capture.sampleNotBeforeAt = Math.max(capture.sampleNotBeforeAt, now() + retryAfterMs);
        } else await handleYcyAudioSampleFailure(capture, error);
      }
    } finally {
      if (capture.requestController === controller) capture.requestController = null;
      capture.requestInFlight = false;
    }
  }

  async function startYcyAudioPreview({
    device = selectedDevice.value,
    channels = ['A'],
    writeHz = 10,
    maxDurationMs = 30_000,
  } = {}) {
    if (state.ycyAudioPreviewing) return true;
    if (state.ycyAudioStarting || state.ycyAudioStopping) return false;
    const ownershipBlocker = waveformOwnershipBlocker('audio');
    if (ownershipBlocker) {
      state.ycyAudioError = ownershipBlocker;
      state.ycyAudioStatus = ownershipBlocker;
      notify(ownershipBlocker, 'danger');
      return false;
    }
    if (!ycyAudioInputSupported()) {
      state.ycyAudioError = '当前环境不支持麦克风电平预览。';
      state.ycyAudioStatus = state.ycyAudioError;
      notify(state.ycyAudioError, 'danger');
      return false;
    }
    const targetId = deviceId(device);
    const targetName = deviceName(device);
    const normalizedChannels = [...new Set((Array.isArray(channels) ? channels : [channels])
      .map((channel) => String(channel || '').trim().toUpperCase())
      .filter((channel) => ['A', 'B', 'C'].includes(channel)))];
    const permission = outputPermission('ycy.speed', device);
    if (!permission.allowed || !targetId || !normalizedChannels.length) {
      state.ycyAudioError = permission.reasons[0] || (!targetId ? '请选择 YCY 设备' : '请至少选择一个跟随通道');
      state.ycyAudioStatus = state.ycyAudioError;
      notify(state.ycyAudioError, 'danger');
      return false;
    }
    const generation = ++ycyAudioGeneration;
    state.ycyAudioStarting = true;
    state.ycyAudioError = '';
    state.ycyAudioStatus = '正在请求麦克风权限';
    let stream = null;
    let context = null;
    let source = null;
    try {
      stream = await navigatorRef.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      if (disposed || generation !== ycyAudioGeneration || !state.ycyAudioStarting) {
        stopTracks(stream);
        return false;
      }
      context = new AudioContextImpl();
      await context.resume?.();
      if (disposed || generation !== ycyAudioGeneration || !state.ycyAudioStarting) {
        stopTracks(stream);
        try { await context.close?.(); } catch (_) {}
        return false;
      }
      const analyser = context.createAnalyser?.();
      source = context.createMediaStreamSource?.(stream);
      if (!analyser || !source || typeof source.connect !== 'function') throw new Error('当前环境不支持麦克风电平分析');
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);
      const useFloat = typeof analyser.getFloatTimeDomainData === 'function';
      const capture = {
        id: generation,
        stream,
        context,
        source,
        analyser,
        buffer: useFloat ? new Float32Array(analyser.fftSize) : new Uint8Array(analyser.fftSize),
        timer: null,
        sessionId: '',
        requestController: null,
        requestInFlight: false,
        sequence: 0,
        tickCount: 0,
        sampleNotBeforeAt: 0,
        writeHz,
        sensitivity: 2,
        previewId: '',
        deviceId: targetId,
        deviceName: targetName,
        channels: normalizedChannels,
        maxDurationMs,
        released: false,
      };
      state.ycyAudioLevel = readYcyAudioLevel(capture);
      const previewResult = await api.createYcyAudioPreview({
        deviceId: targetId,
        channels: normalizedChannels,
        writeHz,
        maxDurationMs,
      });
      if (disposed || generation !== ycyAudioGeneration || !state.ycyAudioStarting) {
        await stopOrphanYcyAudioPreview(previewResult?.preview?.previewId, 'stale-preview-stop');
        releaseYcyAudioCapture(capture);
        return false;
      }
      capture.previewId = previewResult?.preview?.previewId || '';
      if (!capture.previewId) throw new Error('后端未返回麦克风预览凭据');
      capture.writeHz = Number(previewResult.preview.writeHz || writeHz);
      ycyAudioCapture = capture;
      capture.timer = setIntervalFn(() => { void runYcyAudioTick(capture); }, 50);
      state.ycyAudioPreviewing = true;
      state.ycyAudioStatus = '麦克风预览中';
      await runYcyAudioTick(capture);
      return true;
    } catch (error) {
      try { source?.disconnect?.(); } catch (_) {}
      stopTracks(stream);
      try { await context?.close?.(); } catch (_) {}
      if (generation === ycyAudioGeneration) {
        state.ycyAudioError = humanError(error, '无法读取麦克风');
        state.ycyAudioStatus = state.ycyAudioError;
        notify(state.ycyAudioError, 'danger');
      }
      return false;
    } finally {
      if (generation === ycyAudioGeneration) state.ycyAudioStarting = false;
    }
  }

  async function startYcyAudioFollow({ sensitivity = 2 } = {}) {
    const capture = ycyAudioCapture;
    if (!capture || !state.ycyAudioPreviewing || state.ycyAudioFollowing || state.ycyAudioStarting || state.ycyAudioStopping) return false;
    state.ycyAudioStarting = true;
    state.ycyAudioError = '';
    state.ycyAudioStatus = '正在建立安全跟随';
    try {
      const result = await api.openYcyAudioFollow(capture.previewId);
      const sessionId = result?.session?.sessionId;
      if (!sessionId) throw new Error('后端未返回音频跟随会话');
      if (capture !== ycyAudioCapture || capture.released) {
        await stopOrphanYcyAudioSession(sessionId, 'stale-preview-stop');
        return false;
      }
      capture.sessionId = sessionId;
      capture.previewId = '';
      capture.writeHz = Number(result.session.writeHz || capture.writeHz);
      capture.sensitivity = Math.min(10, Math.max(0, Number(sensitivity) || 0));
      capture.sequence = 0;
      capture.tickCount = 0;
      capture.sampleNotBeforeAt = 0;
      state.ycyAudioSession = result.session;
      state.ycyAudioFollowing = true;
      state.outputBusy = true;
      state.ycyAudioStatus = `正在跟随 ${capture.deviceName} · ${capture.channels.join('/')}`;
      void runYcyAudioTick(capture);
      return true;
    } catch (error) {
      if (capture === ycyAudioCapture && !capture.released) {
        const message = humanError(error, '无法开始麦克风跟随');
        const cancelled = cancelYcyAudioCaptureLocal('');
        await stopOrphanYcyAudioPreview(cancelled.previewId, 'audio-follow-open-failed');
        state.ycyAudioError = message;
        state.ycyAudioStatus = message;
        notify(message, 'danger');
      }
      return false;
    } finally {
      if (capture === ycyAudioCapture && !capture.released) state.ycyAudioStarting = false;
    }
  }

  async function stopYcyAudioFollow({
    reason = 'manual-audio-follow-stop',
    quiet = false,
    failureMessage = '',
    refreshAfter = true,
  } = {}) {
    if (state.ycyAudioStopping) return false;
    const cancelled = cancelYcyAudioCaptureLocal(failureMessage || '麦克风跟随已停止');
    if (!cancelled.sessionId && !cancelled.previewId) return true;
    state.ycyAudioStopping = true;
    try {
      const stopResult = cancelled.sessionId
        ? await api.stopYcyAudioFollow(cancelled.sessionId, reason)
        : null;
      if (cancelled.previewId) await api.cancelYcyAudioPreview(cancelled.previewId, reason);
      if (
        stopResult?.ok === false
        && stopResult?.incomplete === true
        && (
          stopResult?.preliminaryStop?.stopAllConfirmed === true
          || stopResult?.fallbackStop?.stopAllConfirmed === true
        )
      ) {
        state.ycyAudioStatus = '全局停止已确认，正在等待最后输出归零';
        state.ycyAudioError = failureMessage || '跟随停止尚未完成，设备输出已保持锁定';
        notify(state.ycyAudioStatus, 'danger');
        return false;
      }
      if (!quiet && !failureMessage) notify('麦克风跟随已停止', 'good');
      return true;
    } catch (error) {
      try {
        await api.stopAll();
        state.ycyAudioStatus = '跟随停止未确认，已执行全局暂停';
      } catch (stopAllError) {
        state.ycyAudioStatus = humanError(stopAllError, '跟随停止与全局暂停均未确认');
      }
      state.ycyAudioError = failureMessage || humanError(error, '麦克风跟随停止未确认');
      notify(state.ycyAudioStatus, 'danger');
      return false;
    } finally {
      state.ycyAudioStopping = false;
      if (refreshAfter) await refresh({ quiet: true });
    }
  }

  function releaseRecordingSession(session) {
    if (!session) return;
    stopTracks(session.stream);
    session.stream = null;
    session.chunks = [];
    if (session.recorder) {
      session.recorder.ondataavailable = null;
      session.recorder.onstop = null;
    }
    session.recorder = null;
    if (recordingSession === session) {
      recordingSession = null;
      state.recording = false;
      state.recordingStarting = false;
      state.recordingFinalizing = false;
    }
  }

  async function submitRecording(session) {
    const chunks = session.chunks.slice();
    const mimeType = String(chunks[0]?.type || session.recorder?.mimeType || 'audio/webm').split(';', 1)[0];
    stopTracks(session.stream);
    session.stream = null;
    if (disposed) {
      releaseRecordingSession(session);
      return false;
    }
    if (!chunks.length) {
      state.voiceStatus = '没有录到声音。';
      releaseRecordingSession(session);
      return false;
    }

    state.transcribing = true;
    state.voiceStatus = '正在转成文字。';
    const controller = new AbortController();
    transcriptionController?.abort();
    transcriptionController = controller;
    try {
      const result = await api.transcribeAudio(new Blob(chunks, { type: mimeType }), { signal: controller.signal });
      if (disposed || controller.signal.aborted) return false;
      const text = String(result?.text || '').trim();
      if (!text) {
        state.voiceStatus = '没听清，可以再说一次。';
        return false;
      }
      state.chatDraft = text;
      state.voiceStatus = `听到了：${text}`;
      if (!state.voiceAutoSend) return true;
      const sent = await sendChatDraft();
      if (sent) state.voiceStatus = `已发送：${text}`;
      return sent;
    } catch (error) {
      if (disposed || controller.signal.aborted) return false;
      state.voiceStatus = humanError(error, '语音识别失败');
      notify(state.voiceStatus, 'danger');
      return false;
    } finally {
      if (transcriptionController === controller) transcriptionController = null;
      state.transcribing = false;
      releaseRecordingSession(session);
    }
  }

  function finalizeRecordingSession(session) {
    if (!session || session.stopHandled) return;
    session.stopHandled = true;
    if (recordingSession === session) {
      state.recording = false;
      state.recordingFinalizing = true;
    }
    if (session.discard || disposed) {
      releaseRecordingSession(session);
      return;
    }
    void submitRecording(session);
  }

  function stopRecording(discard = false) {
    const session = recordingSession;
    state.recording = false;
    if (!session) {
      if (discard && state.recordingStarting) {
        recordingSequence += 1;
        state.recordingStarting = false;
      }
      return false;
    }

    if (discard) {
      session.discard = true;
      session.stopHandled = true;
      stopTracks(session.stream);
      try {
        if (session.recorder?.state !== 'inactive') session.recorder.stop();
      } catch (_) {}
      releaseRecordingSession(session);
      return true;
    }

    state.recordingFinalizing = true;
    try {
      if (session.recorder?.state !== 'inactive') session.recorder.stop();
      else finalizeRecordingSession(session);
    } catch (_) {
      finalizeRecordingSession(session);
    }
    return true;
  }

  async function toggleRecording() {
    if (state.recording) return stopRecording();
    if (state.recordingStarting || state.recordingFinalizing || state.transcribing || state.chatPending) return false;
    if (!state.backendOnline || !state.voiceConfig?.cloudConfigured) {
      state.voiceStatus = '语音识别尚未配置。';
      notify(state.voiceStatus, 'danger');
      return false;
    }
    if (!voiceInputSupported()) {
      state.voiceStatus = '当前环境不支持录音。';
      notify(state.voiceStatus, 'danger');
      return false;
    }
    const startId = ++recordingSequence;
    state.recordingStarting = true;
    let stream = null;
    try {
      stream = await navigatorRef.mediaDevices.getUserMedia({ audio: true });
      if (disposed || startId !== recordingSequence || !state.recordingStarting) {
        stopTracks(stream);
        return false;
      }
      const recorder = new MediaRecorderImpl(stream);
      const session = {
        id: startId,
        recorder,
        stream,
        chunks: [],
        discard: false,
        stopHandled: false,
      };
      recordingSession = session;
      recorder.ondataavailable = (event) => {
        if (!session.stopHandled && event.data && event.data.size > 0) session.chunks.push(event.data);
      };
      recorder.onstop = () => finalizeRecordingSession(session);
      recorder.start();
      state.recordingStarting = false;
      state.recording = true;
      state.voiceStatus = '小念在听，点“停止识别”结束。';
      return true;
    } catch (error) {
      stopTracks(stream);
      if (startId === recordingSequence) state.recordingStarting = false;
      releaseRecordingSession(recordingSession?.id === startId ? recordingSession : null);
      state.voiceStatus = humanError(error, '麦克风授权失败');
      notify(state.voiceStatus, 'danger');
      return false;
    }
  }

  function requireScreenPrerequisites() {
    if (!state.backendOnline || !state.voiceConfig?.cloudConfigured) {
      notify('屏幕理解尚未配置', 'danger');
      return false;
    }
    if (!screenSupported()) {
      notify('当前环境不支持屏幕授权截图', 'danger');
      return false;
    }
    return true;
  }

  async function requestScreenStream() {
    return navigatorRef.mediaDevices.getDisplayMedia.call(navigatorRef.mediaDevices, { video: true, audio: false });
  }

  async function analyzeScreenStream(stream, prompt) {
    const video = documentRef.createElement('video');
    const canvas = documentRef.createElement('canvas');
    const controller = new AbortController();
    screenAnalysisController?.abort();
    screenAnalysisController = controller;
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    try {
      await video.play();
      await new Promise((resolve) => setTimeoutFn(resolve, Math.max(0, Number(screenFrameDelayMs) || 0)));
      if (disposed || controller.signal.aborted) return '';
      const sourceWidth = Math.max(1, Number(video.videoWidth) || 1280);
      const sourceHeight = Math.max(1, Number(video.videoHeight) || 720);
      const width = Math.min(1280, sourceWidth);
      const height = Math.max(1, Math.round(width * sourceHeight / sourceWidth));
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext?.('2d');
      if (!context) throw new Error('截图生成失败');
      context.drawImage(video, 0, 0, width, height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (!blob) throw new Error('截图生成失败');
      const result = await api.analyzeImage(blob, prompt, { signal: controller.signal });
      if (disposed || controller.signal.aborted) return '';
      return String(result?.text || '').trim() || '已看屏幕，但没有识别出明显内容。';
    } finally {
      if (screenAnalysisController === controller) screenAnalysisController = null;
      try { video.pause?.(); } catch (_) {}
      video.srcObject = null;
    }
  }

  async function captureScreenContext() {
    if (state.screenBusy || state.screenWatchActive || !requireScreenPrerequisites()) return false;
    state.screenBusy = true;
    let stream = null;
    try {
      stream = await requestScreenStream();
      if (disposed) return false;
      singleScreenStream = stream;
      const context = await analyzeScreenStream(stream, SCREEN_SINGLE_PROMPT);
      if (!context || disposed) return false;
      state.screenContext = context;
      state.screenWatchStatus = '已更新一帧屏幕上下文。';
      return true;
    } catch (error) {
      if (!disposed) notify(humanError(error, '看屏幕失败'), 'danger');
      return false;
    } finally {
      stopTracks(stream);
      if (singleScreenStream === stream) singleScreenStream = null;
      state.screenBusy = false;
    }
  }

  function clearScreenContext() {
    state.screenContext = '';
    state.screenWatchCount = 0;
    state.screenWatchStatus = state.screenWatchActive
      ? '持续观察中，下一帧会重新生成上下文。'
      : '屏幕上下文已清空。';
  }

  function stopScreenWatch(message = '持续观察已停止。') {
    screenWatchGeneration += 1;
    if (screenWatchTimer !== null) clearIntervalFn(screenWatchTimer);
    screenWatchTimer = null;
    screenAnalysisController?.abort();
    screenAnalysisController = null;
    stopTracks(screenWatchStream);
    screenWatchStream = null;
    state.screenWatchActive = false;
    state.screenBusy = false;
    if (message) state.screenWatchStatus = message;
  }

  async function runScreenWatchTick() {
    const stream = screenWatchStream;
    const generation = screenWatchGeneration;
    if (!state.screenWatchActive || !stream || state.screenBusy) return false;
    state.screenBusy = true;
    try {
      const context = await analyzeScreenStream(stream, SCREEN_WATCH_PROMPT);
      if (!context || disposed || generation !== screenWatchGeneration || stream !== screenWatchStream) return false;
      state.screenContext = context;
      state.screenWatchCount += 1;
      state.screenWatchStatus = `持续观察中，已更新 ${state.screenWatchCount} 帧。`;
      return true;
    } catch (error) {
      if (disposed || generation !== screenWatchGeneration || stream !== screenWatchStream) return false;
      const message = humanError(error, '屏幕观察中断，已自动停止。');
      stopScreenWatch(message);
      notify(message, 'danger');
      return false;
    } finally {
      if (generation === screenWatchGeneration) state.screenBusy = false;
    }
  }

  function scheduleScreenWatch() {
    if (screenWatchTimer !== null) clearIntervalFn(screenWatchTimer);
    const intervalMs = Math.max(5000, Math.min(60000, Number(state.screenWatchIntervalMs) || 12000));
    state.screenWatchIntervalMs = intervalMs;
    screenWatchTimer = setIntervalFn(() => { void runScreenWatchTick(); }, intervalMs);
  }

  async function startScreenWatch() {
    if (state.screenWatchActive || state.screenBusy || !requireScreenPrerequisites()) return false;
    state.screenBusy = true;
    let stream = null;
    try {
      stream = await requestScreenStream();
      if (disposed) {
        stopTracks(stream);
        return false;
      }
      screenWatchStream = stream;
      screenWatchGeneration += 1;
      const generation = screenWatchGeneration;
      stream.getVideoTracks?.().forEach((track) => {
        track.addEventListener?.('ended', () => {
          if (generation === screenWatchGeneration && screenWatchStream === stream) {
            stopScreenWatch('系统屏幕共享已结束。');
          }
        }, { once: true });
      });
      state.screenWatchActive = true;
      state.screenWatchCount = 0;
      state.screenWatchStatus = `持续观察已开启，每 ${Math.round(state.screenWatchIntervalMs / 1000)} 秒更新一次。`;
      scheduleScreenWatch();
      state.screenBusy = false;
      await runScreenWatchTick();
      return state.screenWatchActive;
    } catch (error) {
      if (screenWatchStream !== stream) stopTracks(stream);
      stopScreenWatch('');
      if (!disposed) notify(humanError(error, '持续观察授权失败'), 'danger');
      return false;
    } finally {
      state.screenBusy = false;
    }
  }

  async function runSelectedScreenMode() {
    if (state.screenWatchActive) {
      stopScreenWatch();
      return true;
    }
    return state.screenConsentMode === 'watch' ? startScreenWatch() : captureScreenContext();
  }

  async function launchContextMode(mode) {
    const prompts = {
      video: '进入观影陪看模式：如果已有屏幕上下文，就结合视频、弹幕和节奏陪我吐槽并推进互动；如果没有看到屏幕，先提醒我授权看当前屏幕。',
      novel: '进入小说陪读模式：如果已有屏幕上下文，就结合文字氛围陪读、接戏并延展剧情；如果没有看到屏幕，先提醒我授权看当前屏幕。',
      game: '进入游戏陪跑模式：如果已有屏幕上下文，就结合游戏状态提醒节奏并烘托紧张感；如果没有看到屏幕，先提醒我授权看当前屏幕。',
      web: '进入网页协助模式：如果已有屏幕上下文，就结合网页内容判断下一步；如果没有看到屏幕，先提醒我授权看当前屏幕。',
    };
    if (!Object.hasOwn(prompts, mode)) return false;
    state.chatDraft = prompts[mode];
    return sendChatDraft();
  }

  async function askWithScreenContext() {
    if (!String(state.screenContext || '').trim()) return false;
    state.chatDraft = '结合你刚刚看到的屏幕，继续陪我推进剧情或帮我操作设备。';
    return sendChatDraft();
  }

  async function loadWaveforms(query = '') {
    const previous = state.selectedWaveformId;
    state.waveformsLoaded = false;
    state.waveformsError = '';
    try {
      const payload = await api.waveforms(String(query || '').trim());
      state.waveforms = Array.isArray(payload.waveforms) ? payload.waveforms : [];
      if (!state.waveforms.some((waveform) => waveform.id === state.selectedWaveformId)) {
        state.selectedWaveformId = state.waveforms[0]?.id || '';
      }
      return previous !== state.selectedWaveformId;
    } catch (error) {
      state.waveforms = [];
      state.waveformsError = humanError(error, '波形读取失败');
      return false;
    } finally {
      state.waveformsLoaded = true;
    }
  }

  async function loadWaveformProjectProfiles() {
    if (typeof api.waveformProjectProfiles !== 'function') return [];
    state.waveformProjectError = '';
    try {
      const payload = await api.waveformProjectProfiles();
      state.waveformProjectProfiles = Array.isArray(payload.profiles) ? payload.profiles : [];
      return state.waveformProjectProfiles;
    } catch (error) {
      state.waveformProjectProfiles = [];
      state.waveformProjectError = humanError(error, '目标能力读取失败');
      return [];
    } finally {
      state.waveformProjectProfilesLoaded = true;
    }
  }

  async function normalizeWaveformProject(project) {
    if (typeof api.normalizeWaveformProject !== 'function') return null;
    state.waveformProjectBusy = true;
    state.waveformProjectError = '';
    try {
      const payload = await api.normalizeWaveformProject(project);
      return payload.project || null;
    } catch (error) {
      state.waveformProjectError = humanError(error, '波形工程归一化失败');
      return null;
    } finally {
      state.waveformProjectBusy = false;
    }
  }

  async function compileWaveformProject(project, bindings) {
    if (typeof api.compileWaveformProject !== 'function' || state.waveformProjectBusy) return null;
    state.waveformProjectBusy = true;
    state.waveformProjectError = '';
    state.waveformProjectPlan = null;
    try {
      const payload = await api.compileWaveformProject(project, bindings);
      state.waveformProjectPlan = payload.plan || null;
      return state.waveformProjectPlan;
    } catch (error) {
      state.waveformProjectError = humanError(error, '场景编译失败');
      return null;
    } finally {
      state.waveformProjectBusy = false;
    }
  }

  function clearSceneProjectPreviewTimer() {
    clearIntervalFn(sceneProjectPreviewTimer);
    sceneProjectPreviewTimer = null;
    sceneProjectPreviewAdvancePending = false;
  }

  function applySceneProjectPreviewRun(run) {
    const previousStatus = state.sceneProjectPreview?.status || '';
    state.sceneProjectPreview = run || null;
    if (previousStatus === 'running' && run?.status !== 'running') {
      sceneProjectPreviewRestartGuardUntil = now() + SCENE_PREVIEW_RESTART_GUARD_MS;
    }
    if (!run || run.status !== 'running') clearSceneProjectPreviewTimer();
    return state.sceneProjectPreview;
  }

  function scheduleSceneProjectPreviewAdvance(run) {
    clearSceneProjectPreviewTimer();
    if (!run || run.status !== 'running') return;
    sceneProjectPreviewStartedAt = now() - Math.max(0, Number(run.logicalNowMs) || 0);
    sceneProjectPreviewTimer = setIntervalFn(() => {
      const current = state.sceneProjectPreview;
      if (!current || current.status !== 'running') {
        clearSceneProjectPreviewTimer();
        return;
      }
      if (sceneProjectPreviewAdvancePending) return;
      sceneProjectPreviewAdvancePending = true;
      const logicalAtMs = Math.min(Number(current.totalDurationMs) || 0, Math.max(0, now() - sceneProjectPreviewStartedAt));
      void advanceSceneProjectPreview(logicalAtMs, { quiet: true }).finally(() => {
        sceneProjectPreviewAdvancePending = false;
      });
    }, 250);
  }

  async function startSceneProjectPreview(scene) {
    if (typeof api.startSceneV2Preview !== 'function' || state.sceneProjectPreviewBusy) return null;
    const recentRunEnded = state.sceneProjectPreview?.runId
      && state.sceneProjectPreview.status !== 'running'
      && now() < sceneProjectPreviewRestartGuardUntil;
    if (recentRunEnded) {
      await stopSceneProjectPreview('recent-scene-preview-stop-intent', { quiet: true });
      return state.sceneProjectPreview;
    }
    sceneProjectPreviewRestartGuardUntil = 0;
    const ownershipBlocker = waveformOwnershipBlocker('scene-preview', { allowSame: true });
    if (ownershipBlocker) {
      state.sceneProjectPreviewError = ownershipBlocker;
      notify(ownershipBlocker, 'danger');
      return null;
    }
    if (state.sceneProjectPreview?.status === 'running') {
      await stopSceneProjectPreview('replace-scene-preview', { quiet: true });
    }
    state.sceneProjectPreviewBusy = true;
    state.sceneProjectPreviewError = '';
    try {
      const payload = await api.startSceneV2Preview(scene, {
        expectedSceneId: scene?.id,
        revision: scene?.id || scene?.name || 'visible-workspace-draft',
      });
      const run = applySceneProjectPreviewRun(payload.run || null);
      scheduleSceneProjectPreviewAdvance(run);
      notify('编排检查已开始，不会启动硬件', 'good');
      return run;
    } catch (error) {
      state.sceneProjectPreviewError = humanError(error, '场景编排检查启动失败');
      notify(state.sceneProjectPreviewError, 'danger');
      return null;
    } finally {
      state.sceneProjectPreviewBusy = false;
    }
  }

  async function advanceSceneProjectPreview(logicalAtMs, { quiet = false } = {}) {
    const run = state.sceneProjectPreview;
    if (!run?.runId || typeof api.advanceSceneV2Preview !== 'function') return null;
    const expectedRunId = run.runId;
    const expectedLeaseId = run.leaseId;
    try {
      const payload = await api.advanceSceneV2Preview(run.runId, logicalAtMs, { leaseId: run.leaseId });
      const current = state.sceneProjectPreview;
      if (current?.runId !== expectedRunId || current?.leaseId !== expectedLeaseId || current?.status !== 'running') {
        return current || null;
      }
      const nextRun = applySceneProjectPreviewRun(payload.run || null);
      if (!quiet && nextRun?.status !== 'running' && nextRun?.finalZeroAcknowledged === true) {
        notify('编排检查已完成并归零', 'good');
      }
      return nextRun;
    } catch (error) {
      state.sceneProjectPreviewError = humanError(error, '场景编排检查推进失败');
      clearSceneProjectPreviewTimer();
      if (!quiet) notify(state.sceneProjectPreviewError, 'danger');
      return null;
    }
  }

  async function stopSceneProjectPreview(reason = 'manual-scene-preview-stop', { quiet = false } = {}) {
    const run = state.sceneProjectPreview;
    clearSceneProjectPreviewTimer();
    if (!run?.runId) {
      state.sceneProjectPreview = null;
      state.sceneProjectPreviewError = '';
      return true;
    }
    if (typeof api.stopSceneV2Preview !== 'function') return false;
    state.sceneProjectPreviewBusy = true;
    try {
      const payload = await api.stopSceneV2Preview(run.runId, reason, { leaseId: run.leaseId });
      applySceneProjectPreviewRun(payload.run || null);
      if (!quiet) notify('编排检查已停止并归零', 'good');
      return true;
    } catch (error) {
      state.sceneProjectPreviewError = humanError(error, '场景编排检查停止失败');
      if (!quiet) notify(state.sceneProjectPreviewError, 'danger');
      return false;
    } finally {
      state.sceneProjectPreviewBusy = false;
    }
  }

  async function disconnectSceneProjectPreviewSlot(slotId, reason = 'preview-slot-disconnect') {
    const run = state.sceneProjectPreview;
    if (!run?.runId || typeof api.disconnectSceneV2PreviewSlot !== 'function') return null;
    state.sceneProjectPreviewBusy = true;
    try {
      const payload = await api.disconnectSceneV2PreviewSlot(run.runId, slotId, reason, { leaseId: run.leaseId });
      return applySceneProjectPreviewRun(payload.run || null);
    } catch (error) {
      state.sceneProjectPreviewError = humanError(error, '设备实例断开编排检查失败');
      notify(state.sceneProjectPreviewError, 'danger');
      return null;
    } finally {
      state.sceneProjectPreviewBusy = false;
    }
  }

  function clearWaveformProjectPreview() {
    state.waveformProjectPlan = null;
    state.waveformProjectError = '';
    state.sceneProjectPreviewError = '';
    if (state.sceneProjectPreview?.status === 'running') void stopSceneProjectPreview('scene-draft-changed', { quiet: true });
    else state.sceneProjectPreview = null;
  }

  async function importWaveformJson(value) {
    state.waveformBusy = true;
    try {
      const imported = await api.importWaveforms(parseWaveformImport(value));
      const saved = imported.waveforms?.[0];
      await loadWaveforms();
      if (saved?.id) state.selectedWaveformId = saved.id;
      notify('波形已导入', 'good');
      return true;
    } catch (error) {
      notify(humanError(error, '波形保存失败'), 'danger');
      return false;
    } finally {
      state.waveformBusy = false;
    }
  }

  async function importPulseWaveform(input = {}) {
    state.waveformBusy = true;
    try {
      const imported = await api.importPulse({
        name: String(input.name || ''),
        content: String(input.content || ''),
        bodyPart: String(input.bodyPart || ''),
      });
      const saved = imported.waveform || imported.waveforms?.[0];
      await loadWaveforms();
      if (saved?.id) state.selectedWaveformId = saved.id;
      notify('DG-Lab 波形已导入并完成去重', 'good');
      return true;
    } catch (error) {
      notify(humanError(error, '波形导入失败'), 'danger');
      return false;
    } finally {
      state.waveformBusy = false;
    }
  }

  async function createWaveformDraft(input) {
    state.waveformBusy = true;
    try {
      const draft = await api.draftWaveform(createWaveformDraftPayload(input));
      notify('候选波形已生成，保存前只在本次预览中使用', 'good');
      return draft.waveform || null;
    } catch (error) {
      notify(humanError(error, '候选波形生成失败'), 'danger');
      return null;
    } finally {
      state.waveformBusy = false;
    }
  }

  async function saveWaveformDraft(waveform) {
    if (!waveform) return null;
    state.waveformBusy = true;
    try {
      const imported = await api.importWaveforms({ waveforms: [waveform] });
      const saved = imported.waveforms?.[0] || null;
      await loadWaveforms();
      if (saved?.id) state.selectedWaveformId = saved.id;
      notify('波形已保存到本机', 'good');
      return saved;
    } catch (error) {
      notify(humanError(error, '波形保存失败'), 'danger');
      return null;
    } finally {
      state.waveformBusy = false;
    }
  }

  async function recordWaveformFeedback(waveformId, input = {}) {
    state.waveformBusy = true;
    try {
      await api.recordWaveformFeedback(waveformId, input);
      await loadWaveforms();
      notify('这次反馈已用于本地推荐', 'good');
      return true;
    } catch (error) {
      notify(humanError(error, '反馈保存失败'), 'danger');
      return false;
    } finally {
      state.waveformBusy = false;
    }
  }

  function outputPermission(capability = 'strength', device = selectedDevice.value) {
    return deriveOutputPermission({
      backendOnline: state.backendOnline,
      devicesFresh: state.devicesFresh,
      status: state.status,
      settings: state.settings,
      device,
      capability,
      busy: state.outputBusy,
    });
  }

  function waveformOwnershipBlocker(requestedKind, { allowSame = false } = {}) {
    const activity = waveformActivity.value;
    if (activity.kind === 'idle' || (allowSame && activity.kind === requestedKind)) return '';
    return `${activity.label}，请先停止当前会话`;
  }

  async function startManualOutput({ capability = 'strength', value, durationMs, device = selectedDevice.value } = {}) {
    if (state.outputBusy) return null;
    const permission = outputPermission(capability, device);
    if (!permission.allowed) {
      notify(permission.reasons[0] || '设备输出不可用', 'danger');
      return null;
    }
    let normalized;
    try {
      normalized = createOutputPayload({ device, capability, value, durationMs, settings: state.settings });
    } catch (error) {
      notify(humanError(error), 'danger');
      return null;
    }
    state.outputBusy = true;
    try {
      const result = await api.startOutput(normalized);
      notify('低强试运行已开始', 'good');
      await refresh({ quiet: true });
      return result;
    } catch (error) {
      notify(humanError(error, '试运行失败'), 'danger');
      return null;
    } finally {
      state.outputBusy = false;
    }
  }

  async function stopManualOutput(capability = 'strength', device = selectedDevice.value) {
    const id = deviceId(device);
    if (!id) return false;
    state.outputBusy = true;
    try {
      await api.stopOutput({ deviceId: id, capability: String(capability || 'strength') });
      notify('当前通道已停止', 'good');
      return true;
    } catch (error) {
      notify(humanError(error, '通道停止未确认'), 'danger');
      return false;
    } finally {
      state.outputBusy = false;
      await refresh({ quiet: true });
    }
  }

  async function playWaveform({ waveform, device = selectedDevice.value, intensity, durationMs } = {}) {
    if (!waveform || state.outputBusy) return null;
    const ownershipBlocker = waveformOwnershipBlocker('waveform');
    if (ownershipBlocker) {
      notify(ownershipBlocker, 'danger');
      return null;
    }
    const permission = outputPermission('strength', device);
    if (!permission.allowed) {
      notify(permission.reasons[0] || '设备输出不可用', 'danger');
      return null;
    }
    let normalized;
    try {
      normalized = createOutputPayload({ device, capability: 'strength', value: intensity, durationMs, settings: state.settings });
    } catch (error) {
      notify(humanError(error), 'danger');
      return null;
    }
    state.outputBusy = true;
    try {
      const result = await api.playWaveform(waveform.id, {
        deviceId: normalized.deviceId,
        intensity: normalized.value,
        durationMs: normalized.durationMs,
        previewConfirmed: true,
      });
      state.playback = result;
      clearTimeoutFn(playbackTimer);
      playbackTimer = setTimeoutFn(() => {
        state.playback = null;
        refresh({ quiet: true });
      }, Number(result.durationMs || normalized.durationMs) + 350);
      notify('波形已开始播放', 'good');
      return result;
    } catch (error) {
      notify(humanError(error), 'danger');
      await refresh({ quiet: true });
      return null;
    } finally {
      state.outputBusy = false;
    }
  }

  async function stopWaveform() {
    if (!state.playback?.playbackId) return false;
    state.waveformBusy = true;
    try {
      await api.stopWaveform(state.playback.playbackId);
      clearTimeoutFn(playbackTimer);
      state.playback = null;
      notify('波形已停止', 'good');
      return true;
    } catch (error) {
      notify(humanError(error), 'danger');
      return false;
    } finally {
      state.waveformBusy = false;
      await refresh({ quiet: true });
    }
  }

  async function loadYcyMappings() {
    state.ycyReplayLoaded = false;
    state.ycyReplayError = '';
    try {
      const payload = await api.ycyMappings();
      state.ycyMappings = payload || null;
      return payload || null;
    } catch (error) {
      state.ycyReplayError = humanError(error, 'YCY 录制读取失败');
      return null;
    } finally {
      state.ycyReplayLoaded = true;
    }
  }

  async function importYcyRecordingJson(value) {
    state.ycyReplayBusy = true;
    state.ycyReplayError = '';
    try {
      const recording = parseYcyRecordingImport(value);
      const imported = await api.importYcyRecording(recording);
      state.ycyReplayImport = imported || null;
      await loadYcyMappings();
      notify('YCY 录制已导入，请先预览再播放', 'good');
      return imported || null;
    } catch (error) {
      state.ycyReplayError = humanError(error, 'YCY 录制导入失败');
      notify(state.ycyReplayError, 'danger');
      return null;
    } finally {
      state.ycyReplayBusy = false;
    }
  }

  function ycyReplayPermission(device = selectedDevice.value) {
    const plan = state.ycyReplayImport?.compiledReplay || {};
    const capabilities = ycyReplayCapabilities(plan);
    const permissions = capabilities.map((capability) => outputPermission(capability, device));
    const reasons = [...new Set(permissions.flatMap((permission) => permission.reasons || []))];
    return { allowed: reasons.length === 0, reasons, capabilities };
  }

  async function playYcyReplay({ device = selectedDevice.value } = {}) {
    if (state.ycyReplayBusy || state.outputBusy) return null;
    const ownershipBlocker = waveformOwnershipBlocker('ycy');
    if (ownershipBlocker) {
      notify(ownershipBlocker, 'danger');
      return null;
    }
    const recordingId = state.ycyReplayImport?.recording?.id;
    if (!recordingId) {
      notify('请先导入 YCY 录制', 'danger');
      return null;
    }
    const permission = ycyReplayPermission(device);
    if (!permission.allowed) {
      notify(permission.reasons[0] || 'YCY 回放当前不可用', 'danger');
      return null;
    }
    state.ycyReplayBusy = true;
    state.outputBusy = true;
    try {
      const result = await api.playYcyRecording({
        recordingId,
        deviceId: deviceId(device),
        previewConfirmed: true,
      });
      state.ycyReplayPlayback = result;
      clearTimeoutFn(ycyReplayTimer);
      ycyReplayTimer = setTimeoutFn(() => {
        state.ycyReplayPlayback = null;
        refresh({ quiet: true });
      }, Number(result.durationMs || 0) + 350);
      notify('YCY 回放已开始，可随时停止或使用全局急停', 'good');
      return result;
    } catch (error) {
      notify(humanError(error, 'YCY 回放未开始'), 'danger');
      await refresh({ quiet: true });
      return null;
    } finally {
      state.outputBusy = false;
      state.ycyReplayBusy = false;
    }
  }

  async function stopYcyReplay() {
    if (!state.ycyReplayPlayback?.playbackId) return false;
    state.ycyReplayBusy = true;
    try {
      await api.stopYcyReplay(state.ycyReplayPlayback.playbackId);
      clearTimeoutFn(ycyReplayTimer);
      state.ycyReplayPlayback = null;
      notify('YCY 回放已停止', 'good');
      return true;
    } catch (error) {
      notify(humanError(error, 'YCY 回放停止未确认'), 'danger');
      return false;
    } finally {
      state.ycyReplayBusy = false;
      await refresh({ quiet: true });
    }
  }

  async function previewDglabPulseJson(value) {
    state.dglabReplayBusy = true;
    state.dglabReplayError = '';
    try {
      const pulse = parseDglabPulseImport(value);
      const compiledReplay = await api.previewDglabPulse(pulse);
      state.dglabReplayImport = { pulse, compiledReplay };
      notify('DG-Lab pulse 已预览，请再次确认再播放', 'good');
      return compiledReplay || null;
    } catch (error) {
      state.dglabReplayImport = null;
      state.dglabReplayError = humanError(error, 'DG-Lab pulse 预览失败');
      notify(state.dglabReplayError, 'danger');
      return null;
    } finally {
      state.dglabReplayBusy = false;
    }
  }

  function dglabReplayPermission(device = selectedDevice.value) {
    const plan = state.dglabReplayImport?.compiledReplay || {};
    const capabilities = dglabReplayCapabilities(plan);
    const permissions = capabilities.map((capability) => outputPermission(capability, device));
    const reasons = [...new Set(permissions.flatMap((permission) => permission.reasons || []))];
    return { allowed: reasons.length === 0, reasons, capabilities };
  }

  async function playDglabPulseReplay({ device = selectedDevice.value } = {}) {
    if (state.dglabReplayBusy || state.outputBusy) return null;
    const ownershipBlocker = waveformOwnershipBlocker('dglab');
    if (ownershipBlocker) {
      notify(ownershipBlocker, 'danger');
      return null;
    }
    const pulse = state.dglabReplayImport?.pulse;
    if (!pulse) {
      notify('请先预览 DG-Lab pulse', 'danger');
      return null;
    }
    const permission = dglabReplayPermission(device);
    if (!permission.allowed) {
      notify(permission.reasons[0] || 'DG-Lab pulse 回放当前不可用', 'danger');
      return null;
    }
    state.dglabReplayBusy = true;
    state.outputBusy = true;
    try {
      const result = await api.playDglabPulse({
        pulse,
        deviceId: deviceId(device),
        previewConfirmed: true,
      });
      state.dglabReplayPlayback = result;
      clearTimeoutFn(dglabReplayTimer);
      dglabReplayTimer = setTimeoutFn(() => {
        state.dglabReplayPlayback = null;
        refresh({ quiet: true });
      }, Number(result.durationMs || 0) + 350);
      notify('DG-Lab pulse 回放已开始，可随时停止或使用全局急停', 'good');
      return result;
    } catch (error) {
      notify(humanError(error, 'DG-Lab pulse 回放未开始'), 'danger');
      await refresh({ quiet: true });
      return null;
    } finally {
      state.outputBusy = false;
      state.dglabReplayBusy = false;
    }
  }

  async function stopDglabReplay() {
    if (!state.dglabReplayPlayback?.playbackId) return false;
    state.dglabReplayBusy = true;
    try {
      await api.stopDglabReplay(state.dglabReplayPlayback.playbackId);
      clearTimeoutFn(dglabReplayTimer);
      state.dglabReplayPlayback = null;
      notify('DG-Lab pulse 回放已停止', 'good');
      return true;
    } catch (error) {
      notify(humanError(error, 'DG-Lab pulse 停止未确认'), 'danger');
      return false;
    } finally {
      state.dglabReplayBusy = false;
      await refresh({ quiet: true });
    }
  }

  function invalidateRoleCardPreview() {
    state.roleCardPreview = null;
    state.roleCardArmed = false;
    state.roleCardError = '';
  }

  async function loadRoleCardCurrent() {
    if (state.roleCardBusy) return state.roleCardCurrent;
    state.roleCardBusy = true;
    state.roleCardError = '';
    try {
      const payload = await api.persona();
      state.roleCardCurrent = payload?.persona || null;
      return state.roleCardCurrent;
    } catch (error) {
      state.roleCardError = humanError(error, '当前角色读取失败');
      return null;
    } finally {
      state.roleCardBusy = false;
    }
  }

  async function previewRoleCardJson(value) {
    if (state.roleCardBusy) return null;
    invalidateRoleCardPreview();
    state.roleCardBusy = true;
    try {
      const payload = await api.previewRoleCard(roleCardImportPayload(value));
      state.roleCardPreview = payload || null;
      return state.roleCardPreview;
    } catch (error) {
      state.roleCardError = humanError(error, '角色卡预览失败');
      notify(state.roleCardError, 'danger');
      return null;
    } finally {
      state.roleCardBusy = false;
    }
  }

  async function armOrApplyRoleCard() {
    if (state.roleCardBusy) return null;
    const previewId = state.roleCardPreview?.previewId;
    if (!previewId) {
      notify('请先预览角色卡', 'danger');
      return null;
    }
    if (!state.roleCardArmed) {
      state.roleCardArmed = true;
      return { armed: true };
    }
    state.roleCardBusy = true;
    state.roleCardError = '';
    try {
      const result = await api.applyRoleCard({ previewId, confirmed: true });
      state.roleCardCurrent = result?.persona || state.roleCardPreview.profile || null;
      state.roleCardPreview = null;
      state.roleCardArmed = false;
      notify('当前角色已替换', 'good');
      return result || null;
    } catch (error) {
      state.roleCardArmed = false;
      state.roleCardError = humanError(error, '角色替换失败，请重新预览');
      notify(state.roleCardError, 'danger');
      return null;
    } finally {
      state.roleCardBusy = false;
    }
  }

  async function exportRoleCard(format) {
    if (state.roleCardBusy) return null;
    state.roleCardBusy = true;
    state.roleCardError = '';
    try {
      const payload = await api.exportRoleCard(format);
      const BlobImpl = windowRef?.Blob || globalThis.Blob;
      const UrlImpl = windowRef?.URL || globalThis.URL;
      if (typeof BlobImpl !== 'function' || typeof UrlImpl?.createObjectURL !== 'function' || typeof documentRef?.createElement !== 'function') {
        throw new Error('当前环境不支持文件下载');
      }
      const blob = new BlobImpl([`${JSON.stringify(payload.card, null, 2)}\n`], { type: payload.mimeType || 'application/json' });
      const objectUrl = UrlImpl.createObjectURL(blob);
      try {
        const link = documentRef.createElement('a');
        link.href = objectUrl;
        link.download = String(payload.filename || 'xiaonian-role-card.json');
        documentRef.body?.append?.(link);
        link.click();
        link.remove?.();
      } finally {
        setTimeoutFn(() => UrlImpl.revokeObjectURL(objectUrl), 0);
      }
      notify('角色卡已导出', 'good');
      return payload;
    } catch (error) {
      state.roleCardError = humanError(error, '角色卡导出失败');
      notify(state.roleCardError, 'danger');
      return null;
    } finally {
      state.roleCardBusy = false;
    }
  }

  async function setReportDelay(ms) {
    if (!deviceId(selectedDevice.value)) return false;
    try {
      await api.setReportDelay(deviceId(selectedDevice.value), Number(ms));
      notify('状态刷新间隔已更新', 'good');
      return true;
    } catch (error) {
      notify(humanError(error), 'danger');
      return false;
    }
  }

  async function loadDesktopInfo() {
    const desktop = windowRef?.xiaonianDesktop;
    state.pluginInstallAvailable = typeof desktop?.chooseAndInstallSillyTavernPlugin === 'function';
    if (typeof desktop?.getVersion !== 'function') {
      state.desktopVersion = '浏览器模式';
      return;
    }
    try {
      state.desktopVersion = `桌面版 ${await desktop.getVersion()}`;
    } catch (_) {
      state.desktopVersion = '桌面版';
    }
  }

  async function installSillyTavernPlugin() {
    const desktop = windowRef?.xiaonianDesktop;
    if (typeof desktop?.chooseAndInstallSillyTavernPlugin !== 'function' || state.pluginBusy) return false;
    state.pluginBusy = true;
    try {
      const result = await desktop.chooseAndInstallSillyTavernPlugin();
      if (result?.canceled) return false;
      if (result?.ok !== true) throw new Error(result?.error?.message || '插件安装失败');
      notify('酒馆插件已安装', 'good');
      return true;
    } catch (error) {
      notify(humanError(error, '插件安装失败'), 'danger');
      return false;
    } finally {
      state.pluginBusy = false;
    }
  }

  function onOnline() {
    refresh();
  }

  function onOffline() {
    state.backendOnline = false;
    state.devicesFresh = false;
    if (ycyAudioCapture) void stopYcyAudioFollow({ reason: 'browser-offline', quiet: true, refreshAfter: false });
  }

  function onVisibilityChange() {
    if (!windowRef?.document?.hidden) refresh({ quiet: true });
  }

  async function initialize() {
    disposed = false;
    connectEvents();
    windowRef?.addEventListener?.('online', onOnline);
    windowRef?.addEventListener?.('offline', onOffline);
    windowRef?.document?.addEventListener?.('visibilitychange', onVisibilityChange);
    windowRef?.speechSynthesis?.addEventListener?.('voiceschanged', updateBrowserVoices);
    await Promise.all([refresh(), loadPetPreferences(), loadHistory(), loadWaveforms(), loadWaveformProjectProfiles(), loadYcyMappings(), loadVoice(), loadDesktopInfo()]);
    pollTimer = setIntervalFn(() => refresh({ quiet: true }), POLL_MS);
  }

  function dispose() {
    disposed = true;
    const ycyAudio = cancelYcyAudioCaptureLocal('');
    if (ycyAudio.sessionId) void stopOrphanYcyAudioSession(ycyAudio.sessionId, 'renderer-dispose');
    if (ycyAudio.previewId) void stopOrphanYcyAudioPreview(ycyAudio.previewId, 'renderer-dispose');
    eventSource?.close();
    clearIntervalFn(pollTimer);
    clearTimeoutFn(playbackTimer);
    clearSceneProjectPreviewTimer();
    clearTimeoutFn(ycyReplayTimer);
    clearTimeoutFn(dglabReplayTimer);
    clearTimeoutFn(noticeTimer);
    transcriptionController?.abort();
    transcriptionController = null;
    stopRecording(true);
    screenAnalysisController?.abort();
    screenAnalysisController = null;
    stopTracks(singleScreenStream);
    singleScreenStream = null;
    stopScreenWatch('');
    state.transcribing = false;
    cancelSpeech();
    windowRef?.removeEventListener?.('online', onOnline);
    windowRef?.removeEventListener?.('offline', onOffline);
    windowRef?.document?.removeEventListener?.('visibilitychange', onVisibilityChange);
    windowRef?.speechSynthesis?.removeEventListener?.('voiceschanged', updateBrowserVoices);
  }

  return Object.freeze({
    state,
    selectedDevice,
    connection,
    watchdog,
    aiReady,
    onlineDevices,
    waveformActivity,
    messages,
    automationLabel,
    screenStateLabel,
    screenConsentHint,
    screenPrimaryActionText,
    refresh,
    notify,
    persistSelectedDevice,
    emergencyStop,
    recoverWatchdog,
    sendChat,
    sendChatDraft,
    clearHistory,
    toggleSensorLoop,
    toggleProactive,
    runAutopilotTurn,
    voiceSupported,
    voiceInputSupported,
    ycyAudioInputSupported,
    screenSupported,
    speak,
    cancelSpeech,
    setTtsEnabled,
    saveVoiceName,
    toggleRecording,
    stopRecording,
    startYcyAudioPreview,
    startYcyAudioFollow,
    stopYcyAudioFollow,
    captureScreenContext,
    clearScreenContext,
    startScreenWatch,
    stopScreenWatch,
    runScreenWatchTick,
    runSelectedScreenMode,
    launchContextMode,
    askWithScreenContext,
    loadWaveforms,
    loadWaveformProjectProfiles,
    normalizeWaveformProject,
    compileWaveformProject,
    startSceneProjectPreview,
    advanceSceneProjectPreview,
    stopSceneProjectPreview,
    disconnectSceneProjectPreviewSlot,
    clearWaveformProjectPreview,
    loadAudit,
    provisionStatus,
    startGame,
    adjustGame,
    triggerGame,
    stopGame,
    importWaveformJson,
    importPulseWaveform,
    createWaveformDraft,
    saveWaveformDraft,
    recordWaveformFeedback,
    loadYcyMappings,
    importYcyRecordingJson,
    ycyReplayPermission,
    playYcyReplay,
    stopYcyReplay,
    previewDglabPulseJson,
    dglabReplayPermission,
    playDglabPulseReplay,
    stopDglabReplay,
    invalidateRoleCardPreview,
    loadRoleCardCurrent,
    previewRoleCardJson,
    armOrApplyRoleCard,
    exportRoleCard,
    outputPermission,
    waveformOwnershipBlocker,
    startManualOutput,
    stopManualOutput,
    playWaveform,
    stopWaveform,
    saveSettings,
    loadPetPreferences,
    savePetPreferences,
    resetPetPreferences,
    setReportDelay,
    installSillyTavernPlugin,
    initialize,
    dispose,
    helpers: Object.freeze({ compactDeviceName, deviceId, deviceName, deviceOnline, deviceOutput, formatMetricValue, supportsCapability }),
  });
}
