import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  WORKBENCH_PROJECT_SCHEMA_VERSION,
  WORKBENCH_PROJECT_VERSION_STORAGE_KEY,
  addWorkbenchProjectVersion,
  createWorkbenchProjectSnapshot,
  createWorkbenchProjectVersion,
  parseWorkbenchProjectVersionStore,
  projectSnapshotToWorkspaceState,
  readWorkbenchProjectVersionStore,
  serializeWorkbenchProjectVersionStore,
} from '../../frontend/src/workbenchProjectVersions.mjs';

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
  };
}

function baseWorkspaceSnapshot(extra = {}) {
  return {
    engineering: { strengthPercent: 88, loopDurationMs: 2750, loopCount: 3, totalDurationMs: 12000 },
    fleet: { dglab: { 'dglab.coyote.v4': 1 }, ycyEms: { 'ycy.ems.v2': 1 } },
    targets: { allowCunzhiEnvelope: false },
    linked: { cup: { A: 30, B: 20, C: 0, durationMs: 1000 } },
    trackCellOverrides: {
      'dg-v4-1:electrical-pulse:a': {
        materialId: 'wave-1',
        startMs: 750,
        durationMs: 2750,
        loopCount: 3,
        countdownIncluded: true,
      },
    },
    selectedTrackKey: 'dg-v4-1:electrical-pulse:a',
    selectedTrackBySource: { library: 'dg-v4-1:electrical-pulse:a' },
    selectedClipByTrack: { 'dg-v4-1:electrical-pulse:a': 0 },
    materialWorkbench: {
      expanded: false,
      order: ['wave-1', 'wave-2'],
      hiddenIds: ['wave-hidden'],
      favoriteIds: ['wave-1'],
      previewId: 'wave-1',
      selectedIds: ['wave-1'],
      lastMovedId: 'wave-2',
      lastAssignedSummary: '已加入 DG-Lab A',
      timelineDragIds: ['volatile-drag'],
      dragId: 'volatile-pointer',
    },
    customPresetValues: { trackDurationMs: [2750] },
    hiddenPresetValues: {},
    activeTemplateKey: 'tri-device',
    ...extra,
  };
}

test('workbench project snapshot keeps only the local project allow-list', () => {
  const project = createWorkbenchProjectSnapshot(baseWorkspaceSnapshot(), {
    source: 'library',
    mappingLabel: '8 条同步轨道 · 2 个设备实例',
    selectedTrack: 'DG-Lab V4 #1 · A 通道',
    devices: 2,
    enabledTracks: 4,
    blockers: 0,
    countdown: '12 秒',
    now: Date.UTC(2026, 7, 13, 6, 30, 0),
  });

  assert.equal(project.schemaVersion, WORKBENCH_PROJECT_SCHEMA_VERSION);
  assert.equal(project.source, 'library');
  assert.equal(project.savedAt, '2026-08-13T06:30:00.000Z');
  assert.equal(project.summary.mapping, '8 条同步轨道 · 2 个设备实例');
  assert.equal(project.summary.enabledTracks, 4);
  assert.equal(project.workspace.trackCellOverrides['dg-v4-1:electrical-pulse:a'].durationMs, 2750);
  assert.deepEqual(project.workspace.materialWorkbench.order, ['wave-1', 'wave-2']);
  assert.equal(project.workspace.materialWorkbench.timelineDragIds, undefined);
  assert.equal(project.workspace.materialWorkbench.dragId, undefined);
  assert.doesNotMatch(JSON.stringify(project), /token|apiKey|deviceId|targetId|bluetoothAddress|endpointUrl|chatDraft/i);
});
test('local project versions save list restore and serialize through the storage key', () => {
  const storage = memoryStorage();
  const first = createWorkbenchProjectVersion({
    name: '三设备错峰',
    snapshot: baseWorkspaceSnapshot(),
    context: {
      source: 'library',
      mappingLabel: '8 条同步轨道 · 2 个设备实例',
      selectedTrack: 'DG-Lab V4 #1 · A 通道',
      devices: 2,
      enabledTracks: 4,
      blockers: 0,
      countdown: '12 秒',
    },
    now: Date.UTC(2026, 7, 13, 6, 30, 0),
  });

  const afterSave = addWorkbenchProjectVersion(storage, first);
  assert.equal(afterSave.versions.length, 1);
  assert.equal(afterSave.versions[0].name, '三设备错峰');
  assert.match(storage.getItem(WORKBENCH_PROJECT_VERSION_STORAGE_KEY), /xiaonian\.workbench\.project\.v1/);

  const reread = readWorkbenchProjectVersionStore(storage);
  assert.equal(reread.versions[0].summaryText, '8 条同步轨道 · 2 个设备实例 · DG-Lab V4 #1 · A 通道 · 4 轨');
  const workspace = projectSnapshotToWorkspaceState(reread.versions[0].project);
  assert.equal(workspace.engineering.loopDurationMs, 2750);
  assert.equal(workspace.selectedTrackKey, 'dg-v4-1:electrical-pulse:a');
  assert.equal(workspace.materialWorkbench.lastAssignedSummary, '已加入 DG-Lab A');
});

test('workbench project version store rejects malformed and unsupported migrations', () => {
  assert.throws(() => parseWorkbenchProjectVersionStore('{not json'), /损坏/);
  assert.throws(() => parseWorkbenchProjectVersionStore(JSON.stringify({ schemaVersion: 'legacy.v0', versions: [] })), /暂不支持/);
  assert.throws(() => serializeWorkbenchProjectVersionStore([{ schemaVersion: 'legacy.v0' }]), /暂不支持/);
});

test('workbench project versions reject secrets physical identifiers and private chat fields', () => {
  const forbidden = [
    { token: 'abc' },
    { providerKey: 'abc' },
    { apiKey: 'abc' },
    { deviceId: 'real-device' },
    { targetId: 'real-target' },
    { bluetoothAddress: 'AA:BB:CC:DD:EE:FF' },
    { endpointUrl: 'https://example.invalid/device' },
    { chatDraft: 'private conversation' },
    { hardwareAuthorization: true },
  ];
  for (const extra of forbidden) {
    assert.throws(
      () => createWorkbenchProjectVersion({
        name: 'should reject',
        snapshot: baseWorkspaceSnapshot(extra),
        context: { source: 'library' },
        now: Date.UTC(2026, 7, 13, 6, 30, 0),
      }),
      /不允许保存/,
    );
  }
});
