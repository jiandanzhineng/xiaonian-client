const YCY_REPLAY_CAPABILITIES = Object.freeze(['ycy.speed', 'ycy.mode']);

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function finite(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function unique(values) {
  return [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))];
}

export function parseYcyRecordingImport(value) {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  const recording = Array.isArray(parsed)
    ? { events: parsed }
    : asObject(parsed?.recording) || asObject(parsed);
  if (!recording) throw new TypeError('YCY 录制必须是 JSON 对象或事件数组');
  const events = Array.isArray(recording.events) ? recording.events : Array.isArray(recording.steps) ? recording.steps : [];
  if (events.length < 2) throw new TypeError('YCY 录制至少需要 2 个事件');
  return recording;
}

export function formatYcyReplayDuration(durationMs) {
  const ms = Math.max(0, Math.round(finite(durationMs, 0)));
  if (ms >= 60_000) return `${Math.round(ms / 6000) / 10} 分`;
  return `${Math.round(ms / 100) / 10} 秒`;
}

export function ycyRecordingLocalSummary(recording = {}) {
  const events = Array.isArray(recording.events) ? recording.events : Array.isArray(recording.steps) ? recording.steps : [];
  const channels = unique([
    ...(Array.isArray(recording.channels) ? recording.channels : []),
    ...events.map((event) => event?.channel),
  ]);
  return {
    name: String(recording.name || '未命名 YCY 录制').trim(),
    eventCount: events.length,
    channels,
    durationLabel: formatYcyReplayDuration(recording.durationMs || Math.max(500, ...events.map((event) => finite(event?.atMs, 0)))),
  };
}

export function ycyReplayCapabilities(plan = {}) {
  const actions = Array.isArray(plan.actions) ? plan.actions : [];
  const capabilities = unique(actions.map((action) => action?.capability))
    .filter((capability) => YCY_REPLAY_CAPABILITIES.includes(capability));
  return capabilities.length ? capabilities : ['ycy.speed'];
}

export function summarizeYcyReplayPlan(plan = {}) {
  const actions = Array.isArray(plan.actions) ? plan.actions : [];
  const channels = unique(actions.map((action) => action?.channel));
  const capabilities = ycyReplayCapabilities(plan);
  return {
    actionCount: Math.max(actions.length, Math.round(finite(plan.actionCount, 0))),
    channels,
    capabilityLabels: capabilities.map((capability) => (capability === 'ycy.mode' ? '模式' : '速度')),
    durationMs: Math.max(0, Math.round(finite(plan.durationMs, 0))),
    durationLabel: formatYcyReplayDuration(plan.durationMs),
    requiresPreview: plan.requiresUserPreview === true || plan.previewOnly === true,
  };
}
