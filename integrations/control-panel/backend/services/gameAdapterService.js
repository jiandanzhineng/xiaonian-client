'use strict';

const orchestrator = require('./multiDeviceOrchestratorService');
const adapterRegistry = require('./deviceAdapters/registry');

const BUILTIN_ADAPTERS = [
  {
    id: 'screen-companion',
    title: '屏幕陪跑',
    inputs: ['screen-vision', 'browser-context'],
    events: ['context-shift', 'scene-beat', 'attention-spike'],
    recommendedModes: ['video', 'novel', 'web'],
    description: '把用户主动授权的屏幕摘要转成陪看、陪读、网页协助事件。',
  },
  {
    id: 'desktop-activity',
    title: '全局桌面陪伴',
    inputs: ['screen-vision', 'window-title', 'manual-context'],
    events: ['app-switch', 'focus-rise', 'idle', 'attention-spike'],
    recommendedModes: ['desktop', 'web', 'novel', 'video'],
    description: '用户主动授权后，把桌面/网页/小说/视频的可见上下文转成小念陪伴事件。',
  },
  {
    id: 'tft-yokonex-inspired',
    title: 'TFT 对局适配',
    inputs: ['screen-vision', 'ocr', 'local-game-state'],
    events: ['round-start', 'hp-drop', 'streak-change', 'win', 'loss'],
    recommendedModes: ['game'],
    description: '参考 TFT-YOKONEX 的游戏联动方向，但使用本项目事件 schema 和安全编排器。',
  },
  {
    id: 'media-rhythm',
    title: '视频音频节奏',
    inputs: ['screen-vision', 'browser-media-state'],
    events: ['beat', 'silence', 'climax', 'pause'],
    recommendedModes: ['video', 'web'],
    description: '把 B 站、网页视频、音频节奏转成轻量设备意图。',
  },
  {
    id: 'bilibili-companion',
    title: 'B站陪看',
    inputs: ['screen-vision', 'browser-media-state', 'danmaku-summary'],
    events: ['beat', 'danmaku-spike', 'pause', 'climax'],
    recommendedModes: ['video', 'web'],
    description: '把用户授权看到的视频画面、播放状态和弹幕摘要转成陪看事件。',
  },
  {
    id: 'novel-reader',
    title: '小说陪读',
    inputs: ['screen-vision', 'ocr'],
    events: ['tension-rise', 'dialogue-turn', 'chapter-end'],
    recommendedModes: ['novel'],
    description: '把小说页面的情绪变化转成小念剧情提示，不直接输出真机。',
  },
];

const EVENT_DEFAULTS = {
  'round-start': { intensity: 16, durationMs: 700, capability: 'strength' },
  'hp-drop': { intensity: 38, durationMs: 1200, capability: 'pulse' },
  'streak-change': { intensity: 26, durationMs: 900, capability: 'strength' },
  win: { intensity: 18, durationMs: 800, capability: 'strength' },
  loss: { intensity: 48, durationMs: 1500, capability: 'pulse' },
  beat: { intensity: 20, durationMs: 500, capability: 'strength' },
  climax: { intensity: 42, durationMs: 1400, capability: 'pulse' },
  pause: { intensity: 0, durationMs: 0, capability: 'strength', kind: 'stop' },
  idle: { intensity: 0, durationMs: 0, capability: 'strength', kind: 'stop' },
  'app-switch': { intensity: 10, durationMs: 500, capability: 'strength' },
  'focus-rise': { intensity: 18, durationMs: 800, capability: 'strength' },
  'danmaku-spike': { intensity: 26, durationMs: 900, capability: 'strength' },
  'tension-rise': { intensity: 24, durationMs: 1000, capability: 'strength' },
  'dialogue-turn': { intensity: 14, durationMs: 600, capability: 'strength' },
  'chapter-end': { intensity: 18, durationMs: 900, capability: 'strength' },
  'context-shift': { intensity: 12, durationMs: 600, capability: 'strength' },
  'scene-beat': { intensity: 22, durationMs: 900, capability: 'strength' },
  'attention-spike': { intensity: 30, durationMs: 1000, capability: 'pulse' },
};

const GAME_PLUGIN_SCHEMA = {
  version: '1.0',
  manifest: {
    required: ['id', 'title', 'inputs', 'events'],
    optional: ['recommendedModes', 'description', 'sourceUrl', 'permissions', 'sampleEvents'],
  },
  inputModes: [
    'screen-vision',
    'ocr',
    'browser-context',
    'browser-media-state',
    'danmaku-summary',
    'local-game-state',
    'window-title',
    'manual-context',
  ],
  eventContract: {
    required: ['adapterId', 'kind'],
    optional: ['title', 'confidence', 'severity', 'payload', 'screenContext', 'waveformId'],
    directDeviceOutput: false,
    nextHop: '/api/game-adapters/events/plan',
  },
  safety: {
    requiresUserConsent: true,
    screenCaptureDefault: 'off',
    emitsIntentOnly: true,
    executionPath: 'game event -> multi-device orchestrator -> safety gate -> device executor',
  },
};

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function cleanString(value, fallback = '', max = 120) {
  const text = String(value ?? '').trim();
  return (text || fallback).slice(0, max);
}

function getCatalog() {
  return BUILTIN_ADAPTERS.map((adapter) => ({
    ...adapter,
    inputs: [...adapter.inputs],
    events: [...adapter.events],
    recommendedModes: [...adapter.recommendedModes],
    safety: {
      emitsIntentOnly: true,
      requiresUserConsent: true,
      directDeviceOutput: false,
    },
  }));
}

function getSchema() {
  return JSON.parse(JSON.stringify(GAME_PLUGIN_SCHEMA));
}

function summarizeCatalog() {
  const catalog = getCatalog();
  const unique = (items) => [...new Set(items.filter(Boolean))];
  return {
    ok: true,
    adapterCount: catalog.length,
    modes: unique(catalog.flatMap((adapter) => adapter.recommendedModes)),
    inputs: unique(catalog.flatMap((adapter) => adapter.inputs)),
    events: unique(catalog.flatMap((adapter) => adapter.events)),
    schema: getSchema(),
  };
}

function getAdapter(id) {
  const key = cleanString(id, '', 80);
  return getCatalog().find((adapter) => adapter.id === key) || null;
}

function normalizeGameEvent(input = {}) {
  const kind = cleanString(input.kind || input.type, 'scene-beat', 60);
  const defaults = EVENT_DEFAULTS[kind] || EVENT_DEFAULTS['scene-beat'];
  return {
    adapterId: cleanString(input.adapterId, 'screen-companion', 80),
    kind,
    title: cleanString(input.title, kind, 80),
    confidence: clampNumber(Number(input.confidence) * 100, 0, 100, 70) / 100,
    severity: clampNumber(input.severity, 0, 100, defaults.intensity),
    payload: input.payload && typeof input.payload === 'object' ? { ...input.payload } : {},
    screenContext: cleanString(input.screenContext, '', 800),
    waveformId: cleanString(input.waveformId, '', 100),
    createdAt: input.createdAt || new Date().toISOString(),
  };
}

function chooseTargets(context = {}) {
  if (Array.isArray(context.targets) && context.targets.length) return context.targets;
  if (Array.isArray(context.targetDeviceIds) && context.targetDeviceIds.length) {
    return context.targetDeviceIds.map((id) => ({ id }));
  }
  const devices = Array.isArray(context.devices) ? context.devices : [];
  return devices
    .map((device) => adapterRegistry.normalizeDevice(device))
    .filter((device) => device.connected && device.outputCapabilities.length > 0)
    .map((device) => ({ id: device.id }));
}

function planGameEvent(input = {}, context = {}) {
  const event = normalizeGameEvent(input);
  const defaults = EVENT_DEFAULTS[event.kind] || EVENT_DEFAULTS['scene-beat'];
  const intensityFromSeverity = Math.round((defaults.intensity * 0.55) + (event.severity * 0.45));
  const targets = chooseTargets(context);
  const kind = defaults.kind || (event.kind === 'pause' ? 'stop' : 'output');
  return {
    ok: true,
    event,
    plan: orchestrator.planIntent({
      source: 'game',
      kind,
      capability: event.waveformId ? 'waveform' : (context.capability || defaults.capability),
      intensity: clampNumber(context.intensity, 0, 100, intensityFromSeverity),
      durationMs: clampNumber(context.durationMs, 50, 10000, defaults.durationMs),
      waveformId: event.waveformId,
      targets,
      reason: event.screenContext || event.title || event.kind,
    }, context),
  };
}

module.exports = {
  EVENT_DEFAULTS,
  GAME_PLUGIN_SCHEMA,
  getCatalog,
  getSchema,
  summarizeCatalog,
  getAdapter,
  normalizeGameEvent,
  planGameEvent,
};
