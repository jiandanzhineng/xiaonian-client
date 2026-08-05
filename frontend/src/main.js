import {
  Activity,
  Check,
  ChevronRight,
  CircleOff,
  Cpu,
  Download,
  Eraser,
  Info,
  MessageCircle,
  Moon,
  OctagonX,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Volume2,
  VolumeX,
  Waves,
  WifiOff,
  Zap,
  createIcons,
} from 'lucide';
import './styles.css';
import { XiaoNianApi } from './api/client.mjs';
import {
  chooseDevice,
  connectionView,
  createOutputPayload,
  deriveOutputPermission,
  deviceCapabilities,
  deviceId,
  deviceName,
  deviceOnline,
  deviceOutput,
  humanError,
  normalizeHistory,
  normalizeWaveformBars,
  outputLimits,
  supportsCapability,
  watchdogView,
} from './state.mjs';

const api = new XiaoNianApi();
const SESSION_ID = 'xiaonian-desktop';
const POLL_MS = 5000;
const icons = {
  Activity,
  Check,
  ChevronRight,
  CircleOff,
  Cpu,
  Download,
  Eraser,
  Info,
  MessageCircle,
  Moon,
  OctagonX,
  Play,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Volume2,
  VolumeX,
  Waves,
  WifiOff,
  Zap,
};

try {
  const savedTheme = localStorage.getItem('xiaonian-theme');
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
  document.documentElement.dataset.theme = savedTheme === 'dark' || (!savedTheme && prefersDark) ? 'dark' : 'light';
} catch (_) {
  document.documentElement.dataset.theme = 'light';
}

const model = {
  backendOnline: false,
  devicesFresh: false,
  status: null,
  settings: null,
  devices: [],
  history: [],
  proactiveMessages: [],
  waveforms: [],
  voiceConfig: null,
  voices: [],
  autopilot: null,
  selectedDeviceId: localStorage.getItem('xiaonian-device') || '',
  capability: 'strength',
  selectedWaveformId: '',
  playback: null,
  chatLoaded: false,
  waveformsLoaded: false,
  waveformsError: '',
  chatPending: null,
  outputBusy: false,
  refreshBusy: false,
  settingsDirty: false,
  eventsConnected: false,
  eventsReconnecting: false,
  lastSyncAt: 0,
};

const byId = (id) => document.getElementById(id);
const refs = {
  app: byId('app'),
  connectionSummary: byId('connectionSummary'),
  connectionLabel: byId('connectionLabel'),
  lastSyncLabel: byId('lastSyncLabel'),
  refreshButton: byId('refreshButton'),
  themeButton: byId('themeButton'),
  emergencyButton: byId('emergencyButton'),
  deviceCount: byId('deviceCount'),
  onlineCount: byId('onlineCount'),
  deviceList: byId('deviceList'),
  watchdogSection: byId('watchdogSection'),
  watchdogLabel: byId('watchdogLabel'),
  watchdogDetail: byId('watchdogDetail'),
  recoverWatchdogButton: byId('recoverWatchdogButton'),
  selectedDeviceLabel: byId('selectedDeviceLabel'),
  capabilitySelector: byId('capabilitySelector'),
  outputValue: byId('outputValue'),
  outputValueLabel: byId('outputValueLabel'),
  outputDuration: byId('outputDuration'),
  startOutputButton: byId('startOutputButton'),
  stopOutputButton: byId('stopOutputButton'),
  outputReason: byId('outputReason'),
  liveStrength: byId('liveStrength'),
  liveShock: byId('liveShock'),
  reportDelayForm: byId('reportDelayForm'),
  reportDelay: byId('reportDelay'),
  messages: byId('messages'),
  chatForm: byId('chatForm'),
  chatInput: byId('chatInput'),
  chatCharacterCount: byId('chatCharacterCount'),
  sendChatButton: byId('sendChatButton'),
  clearHistoryButton: byId('clearHistoryButton'),
  eventsStatus: byId('eventsStatus'),
  autopilotBar: byId('autopilotBar'),
  autopilotStatus: byId('autopilotStatus'),
  runAutopilotButton: byId('runAutopilotButton'),
  waveformSearch: byId('waveformSearch'),
  waveformList: byId('waveformList'),
  waveformPreviewTitle: byId('waveformPreviewTitle'),
  waveformTag: byId('waveformTag'),
  waveformBars: byId('waveformBars'),
  waveformConfirmed: byId('waveformConfirmed'),
  waveformIntensity: byId('waveformIntensity'),
  waveformDuration: byId('waveformDuration'),
  playWaveformButton: byId('playWaveformButton'),
  stopWaveformButton: byId('stopWaveformButton'),
  waveformReason: byId('waveformReason'),
  voiceSupportLabel: byId('voiceSupportLabel'),
  voiceSelect: byId('voiceSelect'),
  speechText: byId('speechText'),
  speakButton: byId('speakButton'),
  cancelSpeechButton: byId('cancelSpeechButton'),
  settingsForm: byId('settingsForm'),
  settingEnabled: byId('settingEnabled'),
  settingConsent: byId('settingConsent'),
  settingStrength: byId('settingStrength'),
  settingShock: byId('settingShock'),
  settingAutonomy: byId('settingAutonomy'),
  settingProactive: byId('settingProactive'),
  settingProactiveInterval: byId('settingProactiveInterval'),
  settingStrengthMax: byId('settingStrengthMax'),
  settingVoltageMax: byId('settingVoltageMax'),
  settingDurationMax: byId('settingDurationMax'),
  settingCooldown: byId('settingCooldown'),
  saveSettingsButton: byId('saveSettingsButton'),
  consentVersionLabel: byId('consentVersionLabel'),
  aiConfigStatus: byId('aiConfigStatus'),
  desktopVersion: byId('desktopVersion'),
  installSillyTavernButton: byId('installSillyTavernButton'),
  safetyDialog: byId('safetyDialog'),
  toast: byId('toast'),
  toastMessage: byId('toastMessage'),
};

let pollTimer = null;
let clockTimer = null;
let searchTimer = null;
let playbackTimer = null;
let toastTimer = null;
let eventSource = null;

function refreshIcons(root = document) {
  createIcons({ icons, root, attrs: { 'stroke-width': 1.8, 'aria-hidden': 'true' } });
}

function icon(name) {
  const node = document.createElement('i');
  node.dataset.lucide = name;
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function node(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function setButtonBusy(button, busy) {
  button.disabled = Boolean(busy);
  button.classList.toggle('is-busy', Boolean(busy));
  button.setAttribute('aria-busy', String(Boolean(busy)));
}

function showToast(message, tone = 'neutral') {
  clearTimeout(toastTimer);
  refs.toastMessage.textContent = String(message || '');
  refs.toast.dataset.tone = tone;
  refs.toast.hidden = false;
  toastTimer = window.setTimeout(() => { refs.toast.hidden = true; }, 4200);
}

function selectedDevice() {
  return model.devices.find((device) => deviceId(device) === model.selectedDeviceId) || model.devices[0] || null;
}

function persistSelectedDevice(id) {
  model.selectedDeviceId = id;
  if (id) localStorage.setItem('xiaonian-device', id);
  else localStorage.removeItem('xiaonian-device');
}

function ensureSelection() {
  if (model.devices.some((device) => deviceId(device) === model.selectedDeviceId)) return;
  const preferred = model.settings?.defaultDeviceId;
  const device = chooseDevice(model.devices, preferred) || model.devices[0] || null;
  persistSelectedDevice(deviceId(device));
}

function syncCapabilityToDevice() {
  const device = selectedDevice();
  if (!device || supportsCapability(device, model.capability)) return;
  if (supportsCapability(device, 'strength')) model.capability = 'strength';
  else if (supportsCapability(device, 'shock')) model.capability = 'shock';
}

function renderConnection() {
  const view = connectionView(model);
  refs.connectionSummary.dataset.tone = view.tone;
  refs.connectionLabel.textContent = view.label;
  refs.lastSyncLabel.textContent = model.lastSyncAt ? new Date(model.lastSyncAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';
  refs.refreshButton.classList.toggle('is-spinning', model.refreshBusy);
  refs.refreshButton.disabled = model.refreshBusy;
  refs.sendChatButton.disabled = !model.backendOnline || Boolean(model.chatPending);
  refs.clearHistoryButton.disabled = !model.backendOnline;
}

function renderWatchdog() {
  const view = watchdogView(model.status?.watchdog);
  const state = String(model.status?.watchdog?.state || 'unknown');
  refs.watchdogSection.dataset.tone = view.tone;
  refs.watchdogSection.dataset.recoverable = String(['blocked', 'idle'].includes(state) || Number(model.status?.watchdog?.failures || 0) > 0);
  refs.watchdogLabel.textContent = view.label;
  refs.watchdogDetail.textContent = view.detail;
  refs.recoverWatchdogButton.disabled = !model.backendOnline;
}

function renderDeviceList() {
  ensureSelection();
  syncCapabilityToDevice();
  refs.deviceCount.textContent = String(model.devices.length);
  refs.onlineCount.textContent = `${model.devices.filter(deviceOnline).length} 在线`;
  refs.deviceList.replaceChildren();

  if (!model.devicesFresh && model.devices.length === 0) {
    const state = node('div', 'inline-state');
    state.append(icon(model.backendOnline ? 'wifi-off' : 'circle-off'), node('span', '', model.backendOnline ? '设备状态读取失败' : '小念服务未连接'));
    refs.deviceList.append(state);
    refreshIcons(refs.deviceList);
    renderOutput();
    return;
  }

  if (model.devices.length === 0) {
    const state = node('div', 'inline-state');
    state.append(icon('cpu'), node('span', '', '暂无设备'));
    refs.deviceList.append(state);
    refreshIcons(refs.deviceList);
    renderOutput();
    return;
  }

  for (const device of model.devices) {
    const id = deviceId(device);
    const button = node('button', `device-row${id === model.selectedDeviceId ? ' is-selected' : ''}`);
    button.type = 'button';
    button.dataset.deviceId = id;
    button.setAttribute('aria-pressed', String(id === model.selectedDeviceId));
    const deviceIcon = node('span', 'device-icon');
    deviceIcon.append(icon(deviceCapabilities(device).includes('shock') ? 'zap' : 'activity'));
    const copy = node('span', 'device-copy');
    copy.append(node('strong', '', deviceName(device)), node('span', '', `${device.type || device.deviceType || '设备'} · ${deviceCapabilities(device).join(' / ') || '无开放通道'}`));
    const state = node('span', `device-state${deviceOnline(device) ? ' is-online' : ''}`, deviceOnline(device) ? '在线' : '离线');
    button.append(deviceIcon, copy, state);
    refs.deviceList.append(button);
  }
  refreshIcons(refs.deviceList);
  renderOutput();
}

function renderOutput() {
  const device = selectedDevice();
  const settings = model.settings || {};
  const capabilities = deviceCapabilities(device);
  refs.selectedDeviceLabel.textContent = device ? deviceName(device) : '未选择';

  for (const button of refs.capabilitySelector.querySelectorAll('[data-capability]')) {
    const capability = button.dataset.capability;
    button.classList.toggle('is-active', capability === model.capability);
    button.disabled = Boolean(device && !capabilities.includes(capability));
    button.setAttribute('aria-pressed', String(capability === model.capability));
  }

  const limits = outputLimits(settings, model.capability);
  refs.outputValue.max = String(Math.max(1, limits.maxValue));
  refs.outputValue.value = String(Math.min(limits.maxValue || 1, Math.max(1, Number(refs.outputValue.value) || 1)));
  refs.outputValueLabel.textContent = model.capability === 'shock' ? `${refs.outputValue.value} V` : refs.outputValue.value;
  refs.outputDuration.min = String(limits.minDurationMs);
  refs.outputDuration.max = String(limits.maxDurationMs);
  refs.outputDuration.value = String(Math.min(limits.maxDurationMs, Math.max(limits.minDurationMs, Number(refs.outputDuration.value) || limits.minDurationMs)));

  const permission = deriveOutputPermission({
    backendOnline: model.backendOnline,
    devicesFresh: model.devicesFresh,
    status: model.status,
    settings,
    device,
    capability: model.capability,
    busy: model.outputBusy,
  });
  refs.startOutputButton.disabled = !permission.allowed;
  refs.outputReason.textContent = permission.allowed ? '' : permission.reasons[0] || '';
  refs.stopOutputButton.disabled = !model.backendOnline || !deviceId(device) || model.outputBusy;
  const output = deviceOutput(device);
  refs.liveStrength.textContent = String(Math.round(output.strength));
  refs.liveShock.textContent = `${Math.round(output.voltage)} V`;
  refs.reportDelayForm.querySelector('button').disabled = !model.backendOnline || !model.devicesFresh || !deviceOnline(device);
  renderWaveformPreview();
}

function messageElement(message) {
  const article = node('article', `message${message.pending ? ' is-pending' : ''}${message.proactive ? ' is-proactive' : ''}`);
  article.dataset.role = message.role;
  const meta = node('div', 'message-meta');
  meta.append(node('span', '', message.proactive ? '主动回合' : message.role === 'user' ? '你' : '小念'));
  if (message.role === 'assistant' && message.content) {
    const speak = node('button');
    speak.type = 'button';
    speak.dataset.speakMessage = message.content;
    speak.setAttribute('aria-label', '朗读这条消息');
    speak.title = '朗读';
    speak.append(icon('volume-2'));
    meta.append(speak);
  }
  const body = node('div', 'message-body', message.content);
  article.append(meta, body);
  return article;
}

function renderMessages({ scroll = false } = {}) {
  refs.messages.replaceChildren();
  const rows = [...model.history, ...model.proactiveMessages];
  if (model.chatPending) rows.push({ ...model.chatPending, pending: true });

  if (!model.chatLoaded) {
    const state = node('div', 'empty-state');
    state.append(node('span', 'spinner'), node('strong', '', '正在读取对话'));
    refs.messages.append(state);
  } else if (rows.length === 0) {
    const state = node('div', 'empty-state');
    state.append(icon('message-circle'), node('strong', '', '还没有对话'), node('p', '', '今天'));
    refs.messages.append(state);
  } else {
    rows.forEach((message) => refs.messages.append(messageElement(message)));
  }
  refreshIcons(refs.messages);
  if (scroll) requestAnimationFrame(() => { refs.messages.scrollTop = refs.messages.scrollHeight; });
}

function renderAutopilot() {
  const state = model.autopilot || {};
  const enabled = state.enabled === true;
  const running = state.running === true;
  refs.autopilotBar.dataset.tone = running || enabled ? 'good' : 'neutral';
  refs.autopilotStatus.textContent = running ? '正在生成回合' : enabled ? `每 ${state.intervalSeconds || model.settings?.proactiveIntervalSeconds || 120} 秒` : '未开启';
  refs.runAutopilotButton.disabled = !model.backendOnline || !enabled || running;
  const eventTone = model.eventsConnected ? 'good' : model.eventsReconnecting ? 'warning' : 'neutral';
  refs.eventsStatus.dataset.tone = eventTone;
  refs.eventsStatus.querySelector('span:last-child').textContent = model.eventsConnected ? '实时已连接' : model.eventsReconnecting ? '实时重连中' : '实时连接中';
}

function selectedWaveform() {
  return model.waveforms.find((waveform) => waveform.id === model.selectedWaveformId) || null;
}

function renderWaveformList() {
  refs.waveformList.replaceChildren();
  if (!model.waveformsLoaded) {
    const state = node('div', 'inline-state');
    state.append(node('span', 'spinner'), node('span', '', '正在读取波形'));
    refs.waveformList.append(state);
  } else if (model.waveformsError) {
    const state = node('div', 'inline-state');
    state.append(icon('circle-off'), node('span', '', model.waveformsError));
    refs.waveformList.append(state);
  } else if (model.waveforms.length === 0) {
    const state = node('div', 'inline-state');
    state.append(icon('search'), node('span', '', '没有匹配的波形'));
    refs.waveformList.append(state);
  } else {
    for (const waveform of model.waveforms) {
      const button = node('button', `waveform-row${waveform.id === model.selectedWaveformId ? ' is-selected' : ''}`);
      button.type = 'button';
      button.dataset.waveformId = waveform.id;
      button.setAttribute('aria-pressed', String(waveform.id === model.selectedWaveformId));
      const copy = node('span', 'waveform-copy');
      copy.append(node('strong', '', waveform.name || '未命名波形'), node('span', '', Array.isArray(waveform.tags) && waveform.tags.length ? waveform.tags.join(' · ') : `${waveform.samples?.length || 0} 个采样点`));
      button.append(copy, icon('chevron-right'));
      refs.waveformList.append(button);
    }
  }
  refreshIcons(refs.waveformList);
  renderWaveformPreview();
}

function renderWaveformPreview() {
  const waveform = selectedWaveform();
  const device = selectedDevice();
  refs.waveformPreviewTitle.textContent = waveform?.name || '请选择波形';
  refs.waveformTag.textContent = waveform?.tags?.[0] || '';
  refs.waveformBars.replaceChildren();
  for (const value of normalizeWaveformBars(waveform?.samples, 40)) {
    const bar = node('span');
    bar.style.setProperty('--bar-height', `${Math.max(2, value)}%`);
    refs.waveformBars.append(bar);
  }
  const limits = outputLimits(model.settings || {}, 'strength');
  refs.waveformIntensity.max = String(Math.max(1, limits.maxValue));
  refs.waveformIntensity.value = String(Math.min(limits.maxValue || 1, Math.max(1, Number(refs.waveformIntensity.value) || 1)));
  refs.waveformDuration.min = String(limits.minDurationMs);
  refs.waveformDuration.max = String(limits.maxDurationMs);
  refs.waveformDuration.value = String(Math.min(limits.maxDurationMs, Math.max(limits.minDurationMs, Number(refs.waveformDuration.value) || 3000)));
  const permission = deriveOutputPermission({
    backendOnline: model.backendOnline,
    devicesFresh: model.devicesFresh,
    status: model.status,
    settings: model.settings,
    device,
    capability: 'strength',
    busy: model.outputBusy,
  });
  const blockers = [...permission.reasons];
  if (!waveform) blockers.unshift('未选择波形');
  if (!refs.waveformConfirmed.checked) blockers.unshift('请先确认波形');
  refs.playWaveformButton.disabled = blockers.length > 0 || Boolean(model.playback);
  refs.stopWaveformButton.disabled = !model.playback || !model.backendOnline;
  refs.waveformReason.textContent = model.playback ? '波形正在播放' : blockers[0] || '';
}

function renderVoiceOptions() {
  const configuredName = model.voiceConfig?.voiceName || '';
  refs.voiceSelect.replaceChildren();
  const defaultOption = node('option', '', '系统默认');
  defaultOption.value = '';
  refs.voiceSelect.append(defaultOption);
  const sorted = [...model.voices].sort((a, b) => `${a.lang} ${a.name}`.localeCompare(`${b.lang} ${b.name}`, 'zh-CN'));
  for (const voice of sorted) {
    const option = node('option', '', `${voice.name} · ${voice.lang}`);
    option.value = voice.name;
    refs.voiceSelect.append(option);
  }
  if (configuredName && !sorted.some((voice) => voice.name === configuredName)) {
    const option = node('option', '', `${configuredName} · 当前不可用`);
    option.value = configuredName;
    refs.voiceSelect.append(option);
  }
  refs.voiceSelect.value = configuredName;
  const supported = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  refs.voiceSupportLabel.textContent = supported ? `${sorted.length || '系统'} 个可用声音` : '当前环境不支持浏览器语音';
  refs.voiceSelect.disabled = !supported;
  refs.speakButton.disabled = !supported;
  refs.cancelSpeechButton.disabled = !supported;
}

function fillSettingsForm() {
  const settings = model.settings;
  if (!settings || model.settingsDirty) return;
  refs.settingEnabled.checked = settings.enabled === true;
  refs.settingConsent.checked = settings.safetyConsentAccepted === true;
  refs.settingStrength.checked = settings.strengthEnabled === true;
  refs.settingShock.checked = settings.shockEnabled === true;
  refs.settingAutonomy.value = settings.aiAutonomy === 'active' ? 'active' : 'passive';
  refs.settingProactive.checked = settings.proactiveEnabled === true;
  refs.settingProactiveInterval.value = String(settings.proactiveIntervalSeconds ?? 120);
  refs.settingStrengthMax.value = String(settings.strengthMax ?? 50);
  refs.settingVoltageMax.value = String(settings.voltageMax ?? 20);
  refs.settingDurationMax.value = String(settings.maxDurationMs ?? 5000);
  refs.settingCooldown.value = String(settings.cooldownMs ?? 3000);
  refs.consentVersionLabel.textContent = settings.safetyConsentAccepted ? '已确认当前版本' : '尚未确认';
  refs.aiConfigStatus.textContent = settings.deepseekConfigured ? 'AI 已配置' : 'AI 未配置';
}

async function loadDesktopInfo() {
  const desktop = window.xiaonianDesktop;
  refs.installSillyTavernButton.disabled = typeof desktop?.chooseAndInstallSillyTavernPlugin !== 'function';
  if (typeof desktop?.getVersion !== 'function') {
    refs.desktopVersion.textContent = '浏览器模式';
    return;
  }
  try {
    refs.desktopVersion.textContent = `桌面版 ${await desktop.getVersion()}`;
  } catch (_) {
    refs.desktopVersion.textContent = '桌面版';
  }
}

async function installSillyTavernPlugin() {
  const desktop = window.xiaonianDesktop;
  if (typeof desktop?.chooseAndInstallSillyTavernPlugin !== 'function') return;
  setButtonBusy(refs.installSillyTavernButton, true);
  try {
    const result = await desktop.chooseAndInstallSillyTavernPlugin();
    if (result?.canceled) return;
    if (result?.ok !== true) throw new Error(result?.error?.message || '插件安装失败');
    showToast('酒馆插件已安装', 'good');
  } catch (error) {
    showToast(humanError(error, '插件安装失败'), 'danger');
  } finally {
    setButtonBusy(refs.installSillyTavernButton, false);
  }
}

function renderAll() {
  renderConnection();
  renderWatchdog();
  renderDeviceList();
  renderAutopilot();
  fillSettingsForm();
}

async function refreshRuntime({ quiet = false } = {}) {
  if (model.refreshBusy) return;
  model.refreshBusy = true;
  renderConnection();
  const [health, settings, devices, watchdog, autopilot] = await Promise.allSettled([
    api.health(),
    api.settings(),
    api.devices(),
    api.watchdog(),
    api.autopilot(),
  ]);

  if (health.status === 'fulfilled') {
    model.backendOnline = true;
    model.status = health.value;
    model.lastSyncAt = Date.now();
  } else {
    model.backendOnline = false;
    model.devicesFresh = false;
    model.status = { gatewayReachable: false, watchdog: { state: 'unknown', valid: false } };
    if (!quiet) showToast(humanError(health.reason, '小念服务未连接'), 'danger');
  }
  if (settings.status === 'fulfilled') model.settings = settings.value.settings || {};
  else model.settings = null;
  if (devices.status === 'fulfilled') {
    model.devices = Array.isArray(devices.value.devices) ? devices.value.devices : [];
    model.devicesFresh = true;
  } else {
    model.devicesFresh = false;
  }
  if (watchdog.status === 'fulfilled') model.status = { ...(model.status || {}), watchdog: watchdog.value.watchdog || {} };
  if (autopilot.status === 'fulfilled') model.autopilot = autopilot.value;
  model.refreshBusy = false;
  renderAll();
}

async function loadHistory() {
  try {
    model.history = normalizeHistory(await api.history(SESSION_ID));
  } catch (error) {
    model.history = [];
    showToast(humanError(error, '对话读取失败'), 'danger');
  } finally {
    model.chatLoaded = true;
    renderMessages();
  }
}

async function loadWaveforms(query = '') {
  const previousSelection = model.selectedWaveformId;
  model.waveformsLoaded = false;
  model.waveformsError = '';
  renderWaveformList();
  try {
    const payload = await api.waveforms(query);
    model.waveforms = Array.isArray(payload.waveforms) ? payload.waveforms : [];
    if (!model.waveforms.some((waveform) => waveform.id === model.selectedWaveformId)) {
      model.selectedWaveformId = model.waveforms[0]?.id || '';
    }
    if (model.selectedWaveformId !== previousSelection) refs.waveformConfirmed.checked = false;
  } catch (error) {
    model.waveforms = [];
    model.waveformsError = humanError(error, '波形读取失败');
  } finally {
    model.waveformsLoaded = true;
    renderWaveformList();
  }
}

async function loadVoice() {
  try {
    const payload = await api.voiceConfig();
    model.voiceConfig = payload.config || {};
  } catch (error) {
    model.voiceConfig = { mode: 'browser', voiceName: '' };
    showToast(humanError(error, '语音设置读取失败'), 'danger');
  }
  updateBrowserVoices();
}

function updateBrowserVoices() {
  model.voices = 'speechSynthesis' in window ? window.speechSynthesis.getVoices() : [];
  renderVoiceOptions();
}

function connectEvents() {
  eventSource?.close();
  if (!('EventSource' in window)) {
    model.eventsConnected = false;
    model.eventsReconnecting = false;
    renderAutopilot();
    return;
  }
  eventSource = new EventSource(api.eventsUrl());
  model.eventsReconnecting = true;
  renderAutopilot();
  eventSource.onopen = () => {
    model.eventsConnected = true;
    model.eventsReconnecting = false;
    renderAutopilot();
  };
  eventSource.onerror = () => {
    model.eventsConnected = false;
    model.eventsReconnecting = true;
    renderAutopilot();
  };
  eventSource.addEventListener('ready', () => {
    model.eventsConnected = true;
    model.eventsReconnecting = false;
    renderAutopilot();
  });
  eventSource.addEventListener('proactive-start', () => {
    model.autopilot = { ...(model.autopilot || {}), running: true };
    renderAutopilot();
  });
  eventSource.addEventListener('proactive-message', (event) => {
    try {
      const payload = JSON.parse(event.data || '{}');
      if (typeof payload.content === 'string' && payload.content) {
        model.proactiveMessages = [...model.proactiveMessages, { role: 'assistant', content: payload.content, proactive: true }].slice(-10);
        renderMessages({ scroll: true });
      }
    } catch (_) {}
    model.autopilot = { ...(model.autopilot || {}), running: false };
    renderAutopilot();
  });
  eventSource.addEventListener('proactive-error', (event) => {
    let message = '主动回合失败';
    try { message = JSON.parse(event.data || '{}').message || message; } catch (_) {}
    model.autopilot = { ...(model.autopilot || {}), running: false };
    renderAutopilot();
    showToast(message, 'danger');
  });
}

async function startOutput() {
  const device = selectedDevice();
  let payload;
  try {
    payload = createOutputPayload({
      device,
      capability: model.capability,
      value: refs.outputValue.value,
      durationMs: refs.outputDuration.value,
      settings: model.settings,
    });
  } catch (error) {
    showToast(humanError(error), 'danger');
    return;
  }
  model.outputBusy = true;
  renderOutput();
  try {
    const result = await api.startOutput(payload);
    showToast(result.wasClamped ? '输出已按安全上限调整' : '输出已开始', 'good');
    await refreshRuntime({ quiet: true });
  } catch (error) {
    showToast(humanError(error), 'danger');
    await refreshRuntime({ quiet: true });
  } finally {
    model.outputBusy = false;
    renderOutput();
  }
}

async function stopCurrentOutput() {
  const device = selectedDevice();
  if (!deviceId(device)) return;
  model.outputBusy = true;
  renderOutput();
  try {
    await api.stopOutput({ deviceId: deviceId(device), capability: model.capability });
    showToast('当前通道已停止', 'good');
  } catch (error) {
    showToast(humanError(error), 'danger');
  } finally {
    model.outputBusy = false;
    await refreshRuntime({ quiet: true });
  }
}

async function emergencyStop() {
  refs.emergencyButton.classList.add('is-busy');
  refs.emergencyButton.setAttribute('aria-busy', 'true');
  try {
    await api.stopAll();
    showToast('已发送全部停止', 'good');
  } catch (error) {
    showToast(humanError(error, '全部停止未确认，请检查主客户端'), 'danger');
  } finally {
    refs.emergencyButton.classList.remove('is-busy');
    refs.emergencyButton.setAttribute('aria-busy', 'false');
    await refreshRuntime({ quiet: true });
  }
}

async function recoverWatchdog() {
  setButtonBusy(refs.recoverWatchdogButton, true);
  try {
    await api.recoverWatchdog();
    showToast('安全保护已重新连接', 'good');
  } catch (error) {
    showToast(humanError(error), 'danger');
  } finally {
    setButtonBusy(refs.recoverWatchdogButton, false);
    await refreshRuntime({ quiet: true });
  }
}

async function sendChat(event) {
  event.preventDefault();
  const text = refs.chatInput.value.trim();
  if (!text || model.chatPending) return;
  model.chatPending = { role: 'user', content: text };
  refs.chatInput.value = '';
  resizeComposer();
  renderMessages({ scroll: true });
  setButtonBusy(refs.sendChatButton, true);
  try {
    const result = await api.chat({ sessionId: SESSION_ID, message: text });
    model.history = [...model.history, { role: 'user', content: text }, result.message].slice(-40);
    model.chatPending = null;
    renderMessages({ scroll: true });
  } catch (error) {
    model.chatPending = null;
    refs.chatInput.value = text;
    resizeComposer();
    renderMessages();
    showToast(humanError(error, '消息发送失败'), 'danger');
  } finally {
    setButtonBusy(refs.sendChatButton, false);
    renderConnection();
    refs.chatInput.focus();
  }
}

async function clearHistory() {
  if (!window.confirm('确认清空当前对话？')) return;
  setButtonBusy(refs.clearHistoryButton, true);
  try {
    await api.clearHistory(SESSION_ID);
    model.history = [];
    model.proactiveMessages = [];
    renderMessages();
    showToast('对话已清空', 'good');
  } catch (error) {
    showToast(humanError(error), 'danger');
  } finally {
    setButtonBusy(refs.clearHistoryButton, false);
  }
}

function resizeComposer() {
  refs.chatInput.style.height = 'auto';
  refs.chatInput.style.height = `${Math.min(150, Math.max(46, refs.chatInput.scrollHeight))}px`;
  refs.chatCharacterCount.textContent = `${refs.chatInput.value.length} / 4000`;
}

async function runAutopilotTurn() {
  setButtonBusy(refs.runAutopilotButton, true);
  model.autopilot = { ...(model.autopilot || {}), running: true };
  renderAutopilot();
  try {
    const result = await api.runAutopilotTurn();
    if (!model.eventsConnected && result?.message?.content) {
      model.proactiveMessages = [...model.proactiveMessages, { role: 'assistant', content: result.message.content, proactive: true }].slice(-10);
      renderMessages({ scroll: true });
    }
  } catch (error) {
    showToast(humanError(error), 'danger');
  } finally {
    model.autopilot = { ...(model.autopilot || {}), running: false };
    setButtonBusy(refs.runAutopilotButton, false);
    renderAutopilot();
  }
}

async function playWaveform() {
  const waveform = selectedWaveform();
  const device = selectedDevice();
  if (!waveform || !device || !refs.waveformConfirmed.checked) return;
  let normalized;
  try {
    normalized = createOutputPayload({ device, capability: 'strength', value: refs.waveformIntensity.value, durationMs: refs.waveformDuration.value, settings: model.settings });
  } catch (error) {
    showToast(humanError(error), 'danger');
    return;
  }
  model.outputBusy = true;
  renderWaveformPreview();
  try {
    const result = await api.playWaveform(waveform.id, {
      deviceId: normalized.deviceId,
      intensity: normalized.value,
      durationMs: normalized.durationMs,
      previewConfirmed: true,
    });
    model.playback = result;
    clearTimeout(playbackTimer);
    playbackTimer = window.setTimeout(() => {
      model.playback = null;
      refs.waveformConfirmed.checked = false;
      renderWaveformPreview();
      void refreshRuntime({ quiet: true });
    }, Number(result.durationMs || normalized.durationMs) + 350);
    showToast('波形已开始播放', 'good');
  } catch (error) {
    showToast(humanError(error), 'danger');
    await refreshRuntime({ quiet: true });
  } finally {
    model.outputBusy = false;
    renderWaveformPreview();
  }
}

async function stopWaveform() {
  if (!model.playback?.playbackId) return;
  setButtonBusy(refs.stopWaveformButton, true);
  try {
    await api.stopWaveform(model.playback.playbackId);
    clearTimeout(playbackTimer);
    model.playback = null;
    refs.waveformConfirmed.checked = false;
    showToast('波形已停止', 'good');
  } catch (error) {
    showToast(humanError(error), 'danger');
  } finally {
    setButtonBusy(refs.stopWaveformButton, false);
    renderWaveformPreview();
    await refreshRuntime({ quiet: true });
  }
}

async function speak(text) {
  const content = String(text || '').trim();
  if (!content) {
    showToast('请输入朗读文本', 'danger');
    return;
  }
  if (!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
    showToast('当前环境不支持浏览器语音', 'danger');
    return;
  }
  setButtonBusy(refs.speakButton, true);
  try {
    const validated = await api.validateSpeech(content);
    const utterance = new SpeechSynthesisUtterance(validated.text || content);
    const selected = model.voices.find((voice) => voice.name === refs.voiceSelect.value);
    if (selected) utterance.voice = selected;
    utterance.lang = selected?.lang || 'zh-CN';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  } catch (error) {
    showToast(humanError(error), 'danger');
  } finally {
    setButtonBusy(refs.speakButton, false);
  }
}

async function saveVoice() {
  try {
    const payload = await api.saveVoiceConfig({ mode: 'browser', voiceName: refs.voiceSelect.value });
    model.voiceConfig = payload.config || model.voiceConfig;
    showToast('语音设置已保存', 'good');
  } catch (error) {
    showToast(humanError(error), 'danger');
    renderVoiceOptions();
  }
}

async function saveSettings(event) {
  event.preventDefault();
  if (refs.settingEnabled.checked && !refs.settingConsent.checked) {
    showToast('开启设备控制前需要完成安全确认', 'danger');
    refs.settingConsent.focus();
    return;
  }
  const requiredVersion = model.settings?.safetyConsentRequiredVersion || model.status?.safetyConsentRequiredVersion || '';
  const patch = {
    enabled: refs.settingEnabled.checked,
    safetyConsentVersion: refs.settingConsent.checked ? requiredVersion : '',
    strengthEnabled: refs.settingStrength.checked,
    shockEnabled: refs.settingShock.checked,
    aiAutonomy: refs.settingAutonomy.value,
    proactiveEnabled: refs.settingProactive.checked,
    proactiveIntervalSeconds: Number(refs.settingProactiveInterval.value),
    strengthMax: Number(refs.settingStrengthMax.value),
    voltageMax: Number(refs.settingVoltageMax.value),
    maxDurationMs: Number(refs.settingDurationMax.value),
    cooldownMs: Number(refs.settingCooldown.value),
  };
  setButtonBusy(refs.saveSettingsButton, true);
  try {
    const payload = await api.saveSettings(patch);
    model.settings = payload.settings || model.settings;
    model.settingsDirty = false;
    fillSettingsForm();
    showToast('设置已保存', 'good');
    await refreshRuntime({ quiet: true });
  } catch (error) {
    showToast(humanError(error), 'danger');
  } finally {
    setButtonBusy(refs.saveSettingsButton, false);
  }
}

function chooseTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('xiaonian-theme', next);
  refs.themeButton.replaceChildren(icon(next === 'dark' ? 'sun' : 'moon'));
  refs.themeButton.setAttribute('aria-label', next === 'dark' ? '切换到明亮主题' : '切换到深色主题');
  refs.themeButton.title = refs.themeButton.getAttribute('aria-label');
  refreshIcons(refs.themeButton);
}

function initializeThemeIcon() {
  const dark = document.documentElement.dataset.theme === 'dark';
  refs.themeButton.replaceChildren(icon(dark ? 'sun' : 'moon'));
  refs.themeButton.setAttribute('aria-label', dark ? '切换到明亮主题' : '切换到深色主题');
  refs.themeButton.title = refs.themeButton.getAttribute('aria-label');
}

function switchView(view) {
  refs.app.dataset.activeView = view;
  document.querySelectorAll('[data-view]').forEach((button) => {
    button.classList.toggle('is-active', button.dataset.view === view);
    button.setAttribute('aria-current', button.dataset.view === view ? 'page' : 'false');
  });
}

function switchToolTab(tab) {
  document.querySelectorAll('[data-tool-tab]').forEach((button) => {
    const active = button.dataset.toolTab === tab;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('[data-tool-panel]').forEach((panel) => {
    const active = panel.dataset.toolPanel === tab;
    panel.classList.toggle('is-active', active);
    panel.hidden = !active;
  });
}

function bindEvents() {
  refs.refreshButton.addEventListener('click', () => void refreshRuntime());
  refs.themeButton.addEventListener('click', chooseTheme);
  refs.emergencyButton.addEventListener('click', () => void emergencyStop());
  refs.recoverWatchdogButton.addEventListener('click', () => void recoverWatchdog());
  refs.startOutputButton.addEventListener('click', () => void startOutput());
  refs.stopOutputButton.addEventListener('click', () => void stopCurrentOutput());
  refs.outputValue.addEventListener('input', renderOutput);
  refs.outputDuration.addEventListener('change', renderOutput);
  refs.capabilitySelector.addEventListener('click', (event) => {
    const button = event.target.closest('[data-capability]');
    if (!button || button.disabled) return;
    model.capability = button.dataset.capability;
    renderOutput();
  });
  refs.deviceList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-device-id]');
    if (!button) return;
    persistSelectedDevice(button.dataset.deviceId);
    syncCapabilityToDevice();
    refs.waveformConfirmed.checked = false;
    renderDeviceList();
  });
  refs.reportDelayForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const device = selectedDevice();
    const submit = refs.reportDelayForm.querySelector('button');
    setButtonBusy(submit, true);
    try {
      await api.setReportDelay(deviceId(device), Number(refs.reportDelay.value));
      showToast('状态刷新间隔已更新', 'good');
    } catch (error) {
      showToast(humanError(error), 'danger');
    } finally {
      setButtonBusy(submit, false);
    }
  });
  refs.chatForm.addEventListener('submit', sendChat);
  refs.chatInput.addEventListener('input', resizeComposer);
  refs.chatInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      refs.chatForm.requestSubmit();
    }
  });
  refs.clearHistoryButton.addEventListener('click', () => void clearHistory());
  refs.messages.addEventListener('click', (event) => {
    const button = event.target.closest('[data-speak-message]');
    if (button) void speak(button.dataset.speakMessage);
  });
  refs.runAutopilotButton.addEventListener('click', () => void runAutopilotTurn());
  refs.waveformSearch.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => void loadWaveforms(refs.waveformSearch.value.trim()), 250);
  });
  refs.waveformList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-waveform-id]');
    if (!button) return;
    model.selectedWaveformId = button.dataset.waveformId;
    refs.waveformConfirmed.checked = false;
    renderWaveformList();
  });
  refs.waveformConfirmed.addEventListener('change', renderWaveformPreview);
  refs.waveformIntensity.addEventListener('input', renderWaveformPreview);
  refs.waveformDuration.addEventListener('input', renderWaveformPreview);
  refs.playWaveformButton.addEventListener('click', () => void playWaveform());
  refs.stopWaveformButton.addEventListener('click', () => void stopWaveform());
  refs.voiceSelect.addEventListener('change', () => void saveVoice());
  refs.speakButton.addEventListener('click', () => void speak(refs.speechText.value));
  refs.cancelSpeechButton.addEventListener('click', () => window.speechSynthesis?.cancel());
  refs.installSillyTavernButton.addEventListener('click', () => void installSillyTavernPlugin());
  refs.settingsForm.addEventListener('submit', saveSettings);
  refs.settingsForm.addEventListener('input', () => { model.settingsDirty = true; });
  refs.settingConsent.addEventListener('change', () => {
    if (!refs.settingConsent.checked || model.settings?.safetyConsentAccepted) return;
    refs.settingConsent.checked = false;
    refs.safetyDialog.showModal();
  });
  refs.safetyDialog.addEventListener('close', () => {
    if (refs.safetyDialog.returnValue === 'confirm') {
      refs.settingConsent.checked = true;
      model.settingsDirty = true;
    }
  });
  document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => switchView(button.dataset.view)));
  document.querySelectorAll('[data-tool-tab]').forEach((button) => button.addEventListener('click', () => switchToolTab(button.dataset.toolTab)));
  window.addEventListener('online', () => void refreshRuntime());
  window.addEventListener('offline', () => {
    model.backendOnline = false;
    model.devicesFresh = false;
    renderAll();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshRuntime({ quiet: true }); });
  window.speechSynthesis?.addEventListener?.('voiceschanged', updateBrowserVoices);
  window.addEventListener('beforeunload', () => {
    eventSource?.close();
    window.speechSynthesis?.cancel();
    clearInterval(pollTimer);
    clearInterval(clockTimer);
    clearTimeout(playbackTimer);
  }, { once: true });
}

async function initialize() {
  initializeThemeIcon();
  refreshIcons();
  bindEvents();
  resizeComposer();
  connectEvents();
  await Promise.all([
    refreshRuntime(),
    loadHistory(),
    loadWaveforms(),
    loadVoice(),
    loadDesktopInfo(),
  ]);
  pollTimer = window.setInterval(() => void refreshRuntime({ quiet: true }), POLL_MS);
  clockTimer = window.setInterval(() => {
    renderWatchdog();
    renderConnection();
  }, 1000);
}

void initialize();
