export const MATERIAL_RECORD_SCHEMA_VERSION = 'xiaonian.material-record.v1';

const MATERIAL_ID_FALLBACK = 'material';
const FORBIDDEN_FIELD_RE = /(?:^|[_-])(token|api[-_]?key|provider[-_]?key|secret|password|credential|authorization|device[-_]?id|target[-_]?id|client[-_]?id|bluetooth[-_]?address|ble[-_]?address|mac[-_]?address|endpoint|base[-_]?url|url|chat[-_]?draft|private|role[-_]?data|consent|safety[-_]?consent)(?:$|[_-])/i;

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function integer(value, fallback, min, max) {
  return Math.min(max, Math.max(min, Math.round(finite(value, fallback))));
}

function percent(value) {
  return Math.min(100, Math.max(0, finite(value, 0)));
}

function roundedNumber(value, digits = 3) {
  const factor = 10 ** digits;
  return Math.round(finite(value, 0) * factor) / factor;
}

function compactObject(value) {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined && entry !== null && entry !== ''));
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function stableHash(value) {
  const text = typeof value === 'string' ? value : stableStringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(7, '0');
}

function sampledRows(rows, maxRows = 96) {
  if (!Array.isArray(rows) || rows.length <= maxRows) return Array.isArray(rows) ? rows : [];
  return Array.from({ length: maxRows }, (_, index) => rows[Math.floor((index * (rows.length - 1)) / (maxRows - 1))]);
}

function safeIdPart(value) {
  return String(value || MATERIAL_ID_FALLBACK)
    .toLowerCase()
    .replace(/[^a-z0-9._:-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || MATERIAL_ID_FALLBACK;
}

function shortText(value, fallback, max = 80) {
  const text = String(value || fallback || '').trim();
  return (text || fallback || '').slice(0, max);
}

function assertNoForbiddenFields(value, path = 'record') {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoForbiddenFields(item, `${path}[${index}]`));
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    const normalizedKey = key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    // Capability endpointId is a logical lane id; endpoint URLs still stay out.
    if (/^endpoint-ids?$/.test(normalizedKey)) {
      assertNoForbiddenFields(entry, `${path}.${key}`);
      continue;
    }
    if (FORBIDDEN_FIELD_RE.test(normalizedKey)) throw new TypeError(`MaterialRecord forbids private or physical field: ${path}.${key}`);
    assertNoForbiddenFields(entry, `${path}.${key}`);
  }
}

function signatureFrame(frame = {}) {
  return compactObject({
    t: integer(frame.atMs, 0, 0, 3_600_000),
    a: frame.amplitudePercent === undefined ? undefined : roundedNumber(percent(frame.amplitudePercent), 2),
    v: frame.valuePercent === undefined ? undefined : roundedNumber(percent(frame.valuePercent), 2),
    f: frame.frequencyHz === undefined ? undefined : roundedNumber(frame.frequencyHz, 3),
    w: frame.pulseWidthUs === undefined ? undefined : roundedNumber(frame.pulseWidthUs, 3),
    p: frame.phaseDegrees === undefined ? undefined : roundedNumber(frame.phaseDegrees, 3),
  });
}

function signatureEvent(event = {}) {
  return compactObject({
    t: integer(event.atMs, 0, 0, 3_600_000),
    d: event.durationMs === undefined ? undefined : integer(event.durationMs, 1, 1, 3_600_000),
    v: event.valuePercent === undefined ? undefined : roundedNumber(percent(event.valuePercent), 2),
    m: event.modeIndex === undefined ? undefined : integer(event.modeIndex, 0, 0, 255),
    s: event.state === undefined ? undefined : String(event.state || 'stop'),
  });
}

function signatureClip(clip = {}) {
  return compactObject({
    start: integer(clip.startMs, 0, 0, 3_600_000),
    duration: integer(clip.durationMs, 1, 1, 3_600_000),
    loops: integer(clip.loopCount, 1, 1, 512),
    frames: sampledRows(clip.frames).map(signatureFrame),
    points: sampledRows(clip.points).map(signatureFrame),
    events: sampledRows(clip.events).map(signatureEvent),
  });
}

function materialTrackSignaturePayload(track = {}, { includeChannel = true } = {}) {
  return compactObject({
    kind: String(track.kind || 'unknown'),
    role: String(track.role || ''),
    actuator: String(track.actuator || ''),
    channel: includeChannel ? String(track.channel || '') : undefined,
    clips: sampledRows(track.clips).map(signatureClip),
    events: sampledRows(track.events).map(signatureEvent),
  });
}

function sortedTrackPayloads(tracks = [], options = {}) {
  return (Array.isArray(tracks) ? tracks : [])
    .map((track) => materialTrackSignaturePayload(track, options))
    .sort((left, right) => stableStringify(left).localeCompare(stableStringify(right)));
}

export function buildWaveformMaterialIdentity(material = {}) {
  const tracks = Array.isArray(material?.tracks) ? material.tracks : [];
  const exactPayload = { tracks: sortedTrackPayloads(tracks, { includeChannel: true }) };
  const shapePayload = { tracks: sortedTrackPayloads(tracks, { includeChannel: false }) };
  const signature = `mat-${stableHash(exactPayload)}`;
  const similarityKey = `shape-${stableHash(shapePayload)}`;
  return {
    signature,
    similarityKey,
    dedupeKey: similarityKey,
  };
}

function recordSource(input = {}) {
  const kind = shortText(input.recordKind || input.source?.kind, 'library', 40);
  const label = shortText(input.sourceLabel || input.source?.label, kind === 'imported' ? '导入文件' : kind === 'recorded' ? '录制动作' : '波形库', 40);
  return {
    kind,
    label,
    adapter: shortText(input.source?.adapter || kind, kind, 60),
    ownership: input.source?.ownership === 'generated' ? 'generated' : input.source?.ownership === 'third-party-clean-room' ? 'third-party-clean-room' : 'first-party-or-local',
  };
}

function previewMetadata(input = {}, tracks = []) {
  const clips = tracks.flatMap((track) => Array.isArray(track.clips) ? track.clips : []);
  const events = tracks.flatMap((track) => Array.isArray(track.events) ? track.events : []);
  const firstClip = clips[0] || {};
  const durationMs = integer(
    input.preview?.durationMs ?? input.durationMs ?? firstClip.durationMs ?? events[0]?.durationMs,
    1000,
    0,
    3_600_000,
  );
  const frameCount = clips.reduce((count, clip) => count + (Array.isArray(clip.frames) ? clip.frames.length : 0), 0);
  return compactObject({
    durationMs,
    trackCount: tracks.length,
    frameCount,
    eventCount: events.length,
    bodyLabel: shortText(input.preview?.bodyLabel || input.bodyLabel, tracks.some((track) => track.kind === 'actuator') ? '动作' : '波形', 30),
    qualityLabel: shortText(input.preview?.qualityLabel || input.qualityLabel, frameCount || events.length ? '可预览' : '待预览', 30),
    sourceLabel: shortText(input.preview?.sourceLabel || input.sourceLabel, recordSource(input).label, 40),
  });
}

export function createWorkbenchMaterialRecord(input = {}) {
  assertNoForbiddenFields(input);
  const tracks = Array.isArray(input.tracks) ? input.tracks : [];
  const id = safeIdPart(input.id || input.value || input.materialId || input.label || input.name);
  const source = recordSource(input);
  const identity = buildWaveformMaterialIdentity({ tracks });
  const versionSeed = stableHash({
    schemaVersion: MATERIAL_RECORD_SCHEMA_VERSION,
    id,
    source,
    identity,
    tracks: sortedTrackPayloads(tracks, { includeChannel: true }),
  });
  const provenance = {
    sourceKind: source.kind,
    sourceLabel: source.label,
    adapter: source.adapter,
    ownership: source.ownership,
    importedAt: shortText(input.provenance?.importedAt || input.importedAt, '', 40) || undefined,
    originName: shortText(input.provenance?.originName || input.originName || input.name || input.label, '', 80) || undefined,
  };
  return {
    schemaVersion: MATERIAL_RECORD_SCHEMA_VERSION,
    id,
    label: shortText(input.label || input.name, source.kind === 'recorded' ? '动作录制' : '波形', 60),
    selected: input.selected === true,
    sourceLabel: source.label,
    recordKind: source.kind,
    materialVersion: `matv-${versionSeed}`,
    signature: identity.signature,
    similarityKey: identity.similarityKey,
    dedupeKey: identity.dedupeKey,
    source,
    provenance: compactObject(provenance),
    preview: previewMetadata(input, tracks),
    tracks,
  };
}

export function normalizeWorkbenchMaterialRecord(record = {}) {
  return createWorkbenchMaterialRecord({
    ...record,
    id: record.id,
    label: record.label,
    selected: record.selected,
    source: record.source,
    sourceLabel: record.sourceLabel,
    recordKind: record.recordKind,
    provenance: record.provenance,
    preview: record.preview,
    tracks: Array.isArray(record.tracks) ? record.tracks : [],
  });
}

export function materialRecordsByDuplicateReview(records = []) {
  const groups = new Map();
  for (const source of Array.isArray(records) ? records : []) {
    const record = normalizeWorkbenchMaterialRecord(source);
    const key = record.dedupeKey || record.similarityKey || record.signature;
    if (!key) continue;
    const group = groups.get(key) || {
      key,
      count: 0,
      records: [],
      reviewRequired: false,
      action: 'review',
    };
    group.count += 1;
    group.records.push(record);
    group.reviewRequired = group.count > 1;
    groups.set(key, group);
  }
  return [...groups.values()]
    .filter((group) => group.reviewRequired)
    .map((group) => ({
      ...group,
      recordIds: group.records.map((record) => record.id),
      sourceLabels: [...new Set(group.records.map((record) => record.sourceLabel))],
    }));
}

export function createMaterialClipReference({ material, clip = {}, frozen = false } = {}) {
  const record = normalizeWorkbenchMaterialRecord(material || {});
  const frozenState = frozen === true || clip.frozen === true || clip.materialOverride === true;
  return {
    materialId: record.id,
    materialVersion: record.materialVersion,
    frozen: frozenState,
    fallback: frozenState ? {
      label: record.label,
      signature: record.signature,
      preview: record.preview,
    } : null,
  };
}

export function resolveMaterialClipReference({ materials = [], clip = {} } = {}) {
  const material = (Array.isArray(materials) ? materials : []).find((record) => safeIdPart(record?.id) === safeIdPart(clip.materialId));
  if (!material) {
    return {
      status: 'missing',
      materialId: safeIdPart(clip.materialId || ''),
      materialVersion: clip.materialVersion || '',
      frozen: true,
      fallback: clip.fallback || null,
    };
  }
  const record = normalizeWorkbenchMaterialRecord(material);
  const versionMatches = !clip.materialVersion || clip.materialVersion === record.materialVersion;
  if (!versionMatches || clip.frozen === true) {
    return {
      status: versionMatches ? 'frozen' : 'version-mismatch',
      material: record,
      materialId: record.id,
      materialVersion: clip.materialVersion || record.materialVersion,
      frozen: true,
      fallback: clip.fallback || { label: record.label, signature: record.signature, preview: record.preview },
    };
  }
  return {
    status: 'linked',
    material: record,
    materialId: record.id,
    materialVersion: record.materialVersion,
    frozen: false,
    fallback: null,
  };
}
