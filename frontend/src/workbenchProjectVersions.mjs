export const WORKBENCH_PROJECT_SCHEMA_VERSION = 'xiaonian.workbench.project.v1';
export const WORKBENCH_PROJECT_VERSION_STORAGE_KEY = 'xiaonian.signalLoom.projectVersions.v1';
export const WORKBENCH_PROJECT_VERSION_LIMIT = 12;

const SECRET_FIELD_PATTERN = /(?:token|secret|apiKey|providerKey|password|credential|authorization|deviceId|targetId|clientId|bluetoothAddress|bleAddress|macAddress|endpointUrl|endpointURL|remoteEndpoint|physicalEndpoint|chatDraft|chatHistory|hardwareAuthorization|consentGrant)/i;

function clonePlain(value) {
  return JSON.parse(JSON.stringify(value ?? null));
}

function plainObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function stringValue(value, fallback = '') {
  return String(value ?? fallback).trim();
}

function boundedString(value, fallback, maxLength = 96) {
  const text = stringValue(value, fallback);
  return (text || fallback).slice(0, maxLength);
}

function stringList(value, maxItems = 80, maxLength = 96) {
  return Array.isArray(value)
    ? value.map((item) => stringValue(item).slice(0, maxLength)).filter(Boolean).slice(0, maxItems)
    : [];
}

function snapshotId(now = Date.now()) {
  const time = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  return `local-${Math.max(0, Math.round(time)).toString(36)}`;
}

function isoTimestamp(now = Date.now()) {
  const date = new Date(Number.isFinite(Number(now)) ? Number(now) : Date.now());
  return Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
}

function assertNoForbiddenFields(value, path = 'snapshot') {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoForbiddenFields(item, `${path}[${index}]`));
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, entry] of Object.entries(value)) {
    const nextPath = `${path}.${key}`;
    if (SECRET_FIELD_PATTERN.test(key)) {
      throw new TypeError(`项目版本包含不允许保存的字段：${nextPath}`);
    }
    assertNoForbiddenFields(entry, nextPath);
  }
}

function safeSource(value) {
  return ['library', 'dglab', 'ycy'].includes(value) ? value : 'library';
}

function safeMaterialWorkbench(value) {
  const source = plainObject(value);
  return {
    expanded: source.expanded === true,
    order: stringList(source.order),
    hiddenIds: stringList(source.hiddenIds),
    favoriteIds: stringList(source.favoriteIds),
    previewId: boundedString(source.previewId, '', 96),
    selectedIds: stringList(source.selectedIds),
    lastMovedId: boundedString(source.lastMovedId, '', 96),
    lastAssignedSummary: boundedString(source.lastAssignedSummary, '', 140),
  };
}

function allowListedSnapshot(snapshot = {}, context = {}) {
  const source = plainObject(snapshot);
  const workspace = source.schemaVersion === WORKBENCH_PROJECT_SCHEMA_VERSION && source.workspace
    ? plainObject(source.workspace)
    : source;
  return {
    schemaVersion: WORKBENCH_PROJECT_SCHEMA_VERSION,
    source: safeSource(context.source || source.source),
    savedAt: isoTimestamp(context.now),
    summary: {
      mapping: boundedString(context.mappingLabel || source.summary?.mapping, '等待波形', 140),
      selectedTrack: boundedString(context.selectedTrack || source.summary?.selectedTrack, '等待轨道', 140),
      devices: Math.max(0, Math.round(Number(context.devices ?? source.summary?.devices) || 0)),
      enabledTracks: Math.max(0, Math.round(Number(context.enabledTracks ?? source.summary?.enabledTracks) || 0)),
      blockers: Math.max(0, Math.round(Number(context.blockers ?? source.summary?.blockers) || 0)),
      countdown: boundedString(context.countdown || source.summary?.countdown, '随时间线', 64),
    },
    workspace: {
      engineering: clonePlain(workspace.engineering || {}),
      fleet: clonePlain(workspace.fleet || {}),
      targets: clonePlain(workspace.targets || {}),
      linked: clonePlain(workspace.linked || {}),
      trackCellOverrides: clonePlain(workspace.trackCellOverrides || {}),
      selectedTrackKey: boundedString(workspace.selectedTrackKey, '', 160),
      selectedTrackBySource: clonePlain(workspace.selectedTrackBySource || {}),
      selectedClipByTrack: clonePlain(workspace.selectedClipByTrack || {}),
      materialWorkbench: safeMaterialWorkbench(workspace.materialWorkbench),
      customPresetValues: clonePlain(workspace.customPresetValues || {}),
      hiddenPresetValues: clonePlain(workspace.hiddenPresetValues || {}),
      activeTemplateKey: boundedString(workspace.activeTemplateKey, '', 96),
    },
  };
}

export function createWorkbenchProjectSnapshot(snapshot = {}, context = {}) {
  assertNoForbiddenFields(snapshot, 'input');
  const project = allowListedSnapshot(snapshot, context);
  assertNoForbiddenFields(project);
  return project;
}

export function createWorkbenchProjectVersion({ name, snapshot, context = {}, now = Date.now() } = {}) {
  const createdAt = isoTimestamp(now);
  const project = createWorkbenchProjectSnapshot(snapshot, { ...context, now });
  const summary = project.summary || {};
  const label = boundedString(name, '', 40) || `版本 ${createdAt.slice(5, 16).replace('T', ' ')}`;
  const version = {
    id: snapshotId(now),
    schemaVersion: WORKBENCH_PROJECT_SCHEMA_VERSION,
    name: label,
    createdAt,
    summaryText: `${summary.mapping || '等待波形'} · ${summary.selectedTrack || '等待轨道'} · ${summary.enabledTracks || 0} 轨`,
    project,
  };
  assertNoForbiddenFields(version);
  return version;
}

export function normalizeWorkbenchProjectVersion(entry = {}) {
  const source = plainObject(entry);
  if (source.schemaVersion !== WORKBENCH_PROJECT_SCHEMA_VERSION) {
    throw new TypeError('项目版本格式暂不支持');
  }
  const project = createWorkbenchProjectSnapshot(source.project, {
    source: source.project?.source,
    mappingLabel: source.project?.summary?.mapping,
    selectedTrack: source.project?.summary?.selectedTrack,
    devices: source.project?.summary?.devices,
    enabledTracks: source.project?.summary?.enabledTracks,
    blockers: source.project?.summary?.blockers,
    countdown: source.project?.summary?.countdown,
    now: Date.parse(source.createdAt || '') || Date.now(),
  });
  return {
    id: boundedString(source.id, snapshotId(), 80),
    schemaVersion: WORKBENCH_PROJECT_SCHEMA_VERSION,
    name: boundedString(source.name, '未命名版本', 40),
    createdAt: isoTimestamp(Date.parse(source.createdAt || '') || Date.now()),
    summaryText: boundedString(source.summaryText, `${project.summary.mapping} · ${project.summary.selectedTrack}`, 180),
    project,
  };
}

export function parseWorkbenchProjectVersionStore(rawValue) {
  if (!rawValue) return { versions: [] };
  let parsed;
  try {
    parsed = JSON.parse(rawValue);
  } catch (error) {
    throw new TypeError('本地项目版本记录损坏，无法读取');
  }
  if (!parsed || parsed.schemaVersion !== WORKBENCH_PROJECT_SCHEMA_VERSION) {
    throw new TypeError('本地项目版本格式暂不支持');
  }
  const versions = (Array.isArray(parsed.versions) ? parsed.versions : [])
    .map((entry) => normalizeWorkbenchProjectVersion(entry))
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
    .slice(0, WORKBENCH_PROJECT_VERSION_LIMIT);
  return { schemaVersion: WORKBENCH_PROJECT_SCHEMA_VERSION, versions };
}

export function serializeWorkbenchProjectVersionStore(versions = []) {
  const safeVersions = (Array.isArray(versions) ? versions : [])
    .map((entry) => normalizeWorkbenchProjectVersion(entry))
    .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
    .slice(0, WORKBENCH_PROJECT_VERSION_LIMIT);
  const store = {
    schemaVersion: WORKBENCH_PROJECT_SCHEMA_VERSION,
    updatedAt: isoTimestamp(),
    versions: safeVersions,
  };
  assertNoForbiddenFields(store);
  return JSON.stringify(store);
}

export function readWorkbenchProjectVersionStore(storage = globalThis.localStorage) {
  const raw = storage?.getItem?.(WORKBENCH_PROJECT_VERSION_STORAGE_KEY) || '';
  return parseWorkbenchProjectVersionStore(raw);
}

export function writeWorkbenchProjectVersionStore(storage = globalThis.localStorage, versions = []) {
  const serialized = serializeWorkbenchProjectVersionStore(versions);
  storage?.setItem?.(WORKBENCH_PROJECT_VERSION_STORAGE_KEY, serialized);
  return parseWorkbenchProjectVersionStore(serialized);
}

export function addWorkbenchProjectVersion(storage = globalThis.localStorage, version) {
  const current = readWorkbenchProjectVersionStore(storage).versions;
  const next = [version, ...current.filter((entry) => entry.id !== version.id)].slice(0, WORKBENCH_PROJECT_VERSION_LIMIT);
  return writeWorkbenchProjectVersionStore(storage, next);
}

export function projectSnapshotToWorkspaceState(project = {}) {
  const normalized = createWorkbenchProjectSnapshot(project, {
    source: project?.source,
    mappingLabel: project?.summary?.mapping,
    selectedTrack: project?.summary?.selectedTrack,
    devices: project?.summary?.devices,
    enabledTracks: project?.summary?.enabledTracks,
    blockers: project?.summary?.blockers,
    countdown: project?.summary?.countdown,
    now: Date.parse(project?.savedAt || '') || Date.now(),
  });
  return clonePlain(normalized.workspace);
}
