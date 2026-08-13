import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MATERIAL_RECORD_SCHEMA_VERSION,
  buildWaveformMaterialIdentity,
  createMaterialClipReference,
  createWorkbenchMaterialRecord,
  materialRecordsByDuplicateReview,
  normalizeWorkbenchMaterialRecord,
  resolveMaterialClipReference,
} from '../../frontend/src/workbenchMaterialRecords.mjs';

const electricalTrack = (channel = 'A', amplitude = 50) => ({
  id: `electrical-${channel.toLowerCase()}`,
  name: `电刺激 ${channel}`,
  kind: 'electrical',
  role: 'electrical.primary',
  channel,
  clips: [{
    id: `clip-${channel.toLowerCase()}`,
    startMs: 0,
    durationMs: 800,
    loopCount: 2,
    frames: [
      { atMs: 0, amplitudePercent: 0, frequencyHz: 25, pulseWidthUs: 50 },
      { atMs: 400, amplitudePercent: amplitude, frequencyHz: 25, pulseWidthUs: 50 },
    ],
  }],
});

const actuatorTrack = () => ({
  id: 'cup-speed-a',
  name: '飞机杯 A 速度',
  kind: 'actuator',
  role: 'cup.primary',
  actuator: 'vibration.speed',
  channel: 'A',
  events: [{ atMs: 0, durationMs: 300, valuePercent: 45 }],
});

test('library imported and recorded sources normalize to one MaterialRecord schema', () => {
  const library = createWorkbenchMaterialRecord({
    id: 'wave-soft',
    label: '柔和波形',
    selected: true,
    sourceLabel: '波形库',
    recordKind: 'library',
    source: { adapter: 'default-waveform-library' },
    tracks: [electricalTrack('A')],
  });
  const imported = createWorkbenchMaterialRecord({
    id: 'pulse-file',
    label: '导入 Pulse',
    sourceLabel: '导入文件',
    recordKind: 'imported',
    source: { adapter: 'dglab-pulse-file' },
    provenance: { originName: 'local-pulse.json' },
    tracks: [electricalTrack('B')],
  });
  const recorded = createWorkbenchMaterialRecord({
    id: 'cup-recording',
    label: '动作录制',
    sourceLabel: '录制动作',
    recordKind: 'recorded',
    source: { adapter: 'ycy-recording' },
    tracks: [actuatorTrack()],
  });

  for (const record of [library, imported, recorded]) {
    assert.equal(record.schemaVersion, MATERIAL_RECORD_SCHEMA_VERSION);
    assert.ok(record.materialVersion.startsWith('matv-'));
    assert.ok(record.signature.startsWith('mat-'));
    assert.ok(record.similarityKey.startsWith('shape-'));
    assert.equal(record.dedupeKey, record.similarityKey);
    assert.ok(record.source.kind);
    assert.ok(record.source.label);
    assert.ok(record.source.adapter);
    assert.ok(record.provenance.sourceKind);
    assert.ok(record.preview.sourceLabel);
    assert.ok(Number.isInteger(record.preview.durationMs));
    assert.deepEqual(record.tracks.length, 1);
  }
  assert.equal(library.source.kind, 'library');
  assert.equal(imported.source.kind, 'imported');
  assert.equal(recorded.source.kind, 'recorded');
  assert.equal(recorded.preview.bodyLabel, '动作');
});

test('same-shape duplicates become review candidates rather than automatic deletion', () => {
  const first = createWorkbenchMaterialRecord({
    id: 'first',
    label: '第一份',
    sourceLabel: '波形库',
    recordKind: 'library',
    tracks: [electricalTrack('A', 50)],
  });
  const sameShapeDifferentChannel = createWorkbenchMaterialRecord({
    id: 'second',
    label: '第二份',
    sourceLabel: '导入文件',
    recordKind: 'imported',
    tracks: [electricalTrack('B', 50)],
  });
  const changed = createWorkbenchMaterialRecord({
    id: 'changed',
    label: '不同形状',
    sourceLabel: '录制动作',
    recordKind: 'recorded',
    tracks: [electricalTrack('A', 65)],
  });

  assert.notEqual(first.signature, sameShapeDifferentChannel.signature);
  assert.equal(first.dedupeKey, sameShapeDifferentChannel.dedupeKey);
  assert.notEqual(first.dedupeKey, changed.dedupeKey);

  const reviewGroups = materialRecordsByDuplicateReview([first, sameShapeDifferentChannel, changed]);
  assert.equal(reviewGroups.length, 1);
  assert.deepEqual(reviewGroups[0].recordIds, ['first', 'second']);
  assert.equal(reviewGroups[0].reviewRequired, true);
  assert.equal(reviewGroups[0].action, 'review');
});

test('MaterialRecord rejects secrets endpoints private chat and physical identifiers', () => {
  const base = { id: 'safe', label: '安全', tracks: [electricalTrack('A')] };
  for (const field of ['token', 'apiKey', 'providerKey', 'deviceId', 'targetId', 'endpointUrl', 'chatDraft']) {
    assert.throws(
      () => createWorkbenchMaterialRecord({ ...base, [field]: 'forbidden' }),
      /forbids private or physical field/,
      field,
    );
  }
  assert.throws(
    () => createWorkbenchMaterialRecord({ ...base, provenance: { nestedDeviceId: 'physical-row' } }),
    /forbids private or physical field/,
  );

  const logicalEndpoint = createWorkbenchMaterialRecord({
    ...base,
    tracks: [{ ...electricalTrack('A'), endpointId: 'electrical.pulse' }],
  });
  assert.equal(logicalEndpoint.tracks[0].endpointId, 'electrical.pulse');
});

test('clip references preserve material version and frozen fallback semantics', () => {
  const material = createWorkbenchMaterialRecord({
    id: 'linked-material',
    label: '可引用素材',
    sourceLabel: '波形库',
    recordKind: 'library',
    tracks: [electricalTrack('A')],
  });
  const reference = createMaterialClipReference({
    material,
    clip: { startMs: 100, durationMs: 1200, loopCount: 3 },
  });

  assert.equal(reference.materialId, material.id);
  assert.equal(reference.materialVersion, material.materialVersion);
  assert.equal(reference.frozen, false);
  assert.equal(reference.fallback, null);

  const frozenReference = createMaterialClipReference({
    material,
    clip: { materialOverride: true },
  });
  assert.equal(frozenReference.frozen, true);
  assert.equal(frozenReference.fallback.label, material.label);
  assert.equal(frozenReference.fallback.signature, material.signature);

  const linked = resolveMaterialClipReference({
    materials: [material],
    clip: { materialId: material.id, materialVersion: material.materialVersion },
  });
  assert.equal(linked.status, 'linked');
  assert.equal(linked.frozen, false);

  const stale = resolveMaterialClipReference({
    materials: [material],
    clip: { materialId: material.id, materialVersion: 'matv-old', fallback: frozenReference.fallback },
  });
  assert.equal(stale.status, 'version-mismatch');
  assert.equal(stale.frozen, true);
  assert.equal(stale.fallback.label, material.label);

  const missing = resolveMaterialClipReference({
    materials: [],
    clip: { materialId: material.id, materialVersion: material.materialVersion, fallback: frozenReference.fallback },
  });
  assert.equal(missing.status, 'missing');
  assert.equal(missing.materialId, material.id);
  assert.equal(missing.frozen, true);
  assert.equal(missing.fallback.label, material.label);
});

test('normalization is deterministic and keeps identity stable across labels and source text', () => {
  const record = createWorkbenchMaterialRecord({
    id: 'stable',
    label: '原名称',
    sourceLabel: '波形库',
    recordKind: 'library',
    tracks: [electricalTrack('A')],
  });
  const renamedIdentity = buildWaveformMaterialIdentity({
    ...record,
    id: 'renamed',
    label: '改名',
    sourceLabel: '导入文件',
  });
  const normalized = normalizeWorkbenchMaterialRecord(record);

  assert.equal(renamedIdentity.dedupeKey, record.dedupeKey);
  assert.equal(normalized.id, record.id);
  assert.equal(normalized.materialVersion, record.materialVersion);
  assert.deepEqual(normalized.preview, record.preview);
});
