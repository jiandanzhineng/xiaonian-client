import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import {
  buildWaveformMaterialIdentity,
  buildWorkspaceBindings,
  buildWorkspaceSceneProjectV2,
  buildWorkspaceWaveformProject,
  sceneEngineeringSummary,
  sceneTrackEditKey,
  summarizeWorkspaceSceneProjectV2,
} from '../../frontend/src/waveformProjectDraft.mjs';
import { MATERIAL_RECORD_SCHEMA_VERSION } from '../../frontend/src/workbenchMaterialRecords.mjs';

const require = createRequire(import.meta.url);
const { normalizeSceneProjectV2 } = require('../../backend/services/sceneProjectV2Schema');

const engineering = {
  channel: 'A', frequencyHz: 25, pulseWidthUs: 50, phaseDegrees: 0,
  sampleIntervalMs: 100, tempoBpm: 120, beatsPerBar: 4, beatUnit: 4,
};

test('waveform library becomes an explicit electrical project without device identity', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', name: '测试波形', samples: [0, 25, 50, 0] }], selectedWaveformId: 'wave-1' },
    engineering,
  });
  assert.equal(project.durationMs, 400);
  assert.equal(project.tracks[0].role, 'electrical.primary');
  assert.deepEqual(project.tracks[0].clips[0].frames[2], {
    atMs: 200, amplitudePercent: 50, frequencyHz: 25, pulseWidthUs: 50, phaseDegrees: 0,
  });
  assert.doesNotMatch(JSON.stringify(project), /deviceId|targetId|clientId|bluetoothAddress|bleAddress/i);
});

test('waveform materials receive stable same-shape signatures across ids names and sources', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: {
      waveforms: [
        { id: 'wave-alpha', name: '晨间柔波', samples: [0, 25, 50, 0] },
        { id: 'wave-beta', name: '导入后改名', samples: [0, 25, 50, 0] },
        { id: 'wave-gamma', name: '采样不同', samples: [0, 25, 55, 0] },
      ],
    },
    engineering,
  });
  const [first, second, third] = project.materials.waveforms;
  assert.equal(first.signature, second.signature);
  assert.equal(first.dedupeKey, second.dedupeKey);
  assert.notEqual(first.signature, third.signature);
  assert.notEqual(first.dedupeKey, third.dedupeKey);
  assert.equal(buildWaveformMaterialIdentity({ ...first, id: 'renamed', label: '换名', sourceLabel: '导入文件' }).dedupeKey, first.dedupeKey);

  const imported = buildWorkspaceWaveformProject({
    source: 'dglab',
    state: { dglabReplayImport: { pulse: { id: 'pulse-copy', name: 'Pulse 改名', channel: 'B', durationMs: 400, frames: [[25, 0], [25, 25], [25, 50], [25, 0]] } } },
    engineering,
  }).materials.waveforms[0];
  assert.notEqual(imported.signature, first.signature);
  assert.equal(imported.dedupeKey, first.dedupeKey);
});

test('workspace sources emit durable MaterialRecord metadata for the unified pool', () => {
  const sources = [
    buildWorkspaceWaveformProject({
      source: 'library',
      state: { waveforms: [{ id: 'wave-1', name: '测试波形', samples: [0, 25, 50, 0] }] },
      engineering,
    }).materials.waveforms[0],
    buildWorkspaceWaveformProject({
      source: 'dglab',
      state: { dglabReplayImport: { pulse: { id: 'pulse-1', name: '导入文件', durationMs: 300, frames: [[20, 10], [40, 80], [30, 0]] } } },
      engineering,
    }).materials.waveforms[0],
    buildWorkspaceWaveformProject({
      source: 'ycy',
      state: { ycyReplayImport: { recording: { id: 'record-1', name: '录制动作', events: [{ atMs: 0, channel: 'A', speedRaw: 20, durationMs: 200 }] } } },
      engineering,
    }).materials.waveforms[0],
  ];

  assert.deepEqual(sources.map((record) => record.schemaVersion), [
    MATERIAL_RECORD_SCHEMA_VERSION,
    MATERIAL_RECORD_SCHEMA_VERSION,
    MATERIAL_RECORD_SCHEMA_VERSION,
  ]);
  assert.deepEqual(sources.map((record) => record.recordKind), ['library', 'imported', 'recorded']);
  for (const record of sources) {
    assert.ok(record.materialVersion.startsWith('matv-'));
    assert.ok(record.source.adapter);
    assert.ok(record.provenance.sourceKind);
    assert.ok(record.preview.durationMs >= 0);
    assert.doesNotMatch(JSON.stringify(record), /token|apiKey|providerKey|deviceId|targetId|endpointUrl|chatDraft/i);
  }
});

test('Pulse input preserves tuple frequencies and explicit total duration', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'dglab',
    state: { dglabReplayImport: { pulse: { name: 'tuple', channel: 'B', durationMs: 300, frames: [[20, 10], [40, 80], [30, 0]] } } },
    engineering,
  });
  const clip = project.tracks[0].clips[0];
  assert.equal(clip.durationMs, 300);
  assert.equal(project.tracks[0].channel, 'B');
  assert.deepEqual(clip.frames.map(({ atMs, frequencyHz, amplitudePercent }) => ({ atMs, frequencyHz, amplitudePercent })), [
    { atMs: 0, frequencyHz: 20, amplitudePercent: 10 },
    { atMs: 100, frequencyHz: 40, amplitudePercent: 80 },
    { atMs: 200, frequencyHz: 30, amplitudePercent: 0 },
  ]);
  assert.equal(project.materials.waveforms[0].sourceLabel, '导入文件');
  assert.equal(project.materials.waveforms[0].recordKind, 'imported');
  assert.equal(project.materials.waveforms[0].tracks[0].channel, 'B');
});

test('normalized DungeonLab Pulse remains available to the file source without a replay-shaped import', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'dglab',
    state: {
      selectedWaveformId: 'normalized-pulse',
      waveforms: [{
        id: 'normalized-pulse',
        name: '导入的波形',
        samples: [0, 18, 42, 0],
        playback: { sourceFormat: 'dungeonlab-pulse', durationMs: 1600 },
      }],
    },
    engineering,
  });
  assert.equal(project.durationMs, 1600);
  assert.deepEqual(project.tracks[0].clips[0].frames.map((frame) => frame.amplitudePercent), [0, 18, 42, 0]);
  assert.equal(project.tracks[0].name, '导入的波形');
});

test('electrical source loops extend total duration without duplicating source frames', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', samples: [0, 25, 0] }] },
    engineering: { ...engineering, sampleIntervalMs: 80, loopCount: 4 },
  });
  assert.equal(project.tracks[0].clips[0].durationMs, 240);
  assert.equal(project.tracks[0].clips[0].loopCount, 4);
  assert.equal(project.tracks[0].clips[0].frames.length, 3);
  assert.equal(project.durationMs, 960);
});

test('beginner loop duration and total countdown alter the real timeline without cutting clips', () => {
  const stretched = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', samples: [0, 50, 100, 0] }] },
    engineering: { ...engineering, loopDurationMs: 8000, loopCount: 2, totalDurationMs: 30_000 },
  });

  const clip = stretched.tracks[0].clips[0];
  assert.equal(clip.durationMs, 8000);
  assert.equal(clip.loopCount, 2);
  assert.deepEqual(clip.frames.map((frame) => frame.atMs), [0, 2000, 4000, 6000]);
  assert.equal(stretched.durationMs, 30_000);

  const pulse = buildWorkspaceWaveformProject({
    source: 'dglab',
    state: { dglabReplayImport: { pulse: { durationMs: 300, frames: [[20, 10], [40, 80], [30, 0]] } } },
    engineering: { ...engineering, loopDurationMs: 5000, totalDurationMs: 1000 },
  });
  assert.equal(pulse.tracks[0].clips[0].durationMs, 5000);
  assert.equal(pulse.durationMs, 5000);
});

test('explicit A/B electrical lanes compile as independent tracks without physical identity', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', name: '双通道素材', samples: [0, 40, 0] }] },
    engineering: { ...engineering, channels: { A: true, B: true }, loopCount: 2 },
  });

  assert.deepEqual(project.tracks.map((track) => track.channel), ['A', 'B']);
  assert.deepEqual(project.tracks.map((track) => track.id), ['electrical-library-a', 'electrical-library-b']);
  assert.equal(project.tracks[0].clips[0].loopCount, 2);
  assert.equal(project.tracks[1].clips[0].frames[1].amplitudePercent, 40);
  assert.doesNotMatch(JSON.stringify(project), /deviceId|targetId|clientId|bluetoothAddress|bleAddress/i);
  assert.throws(
    () => buildWorkspaceWaveformProject({
      source: 'library',
      state: { waveforms: [{ id: 'wave-1', samples: [0, 10] }] },
      engineering: { ...engineering, channels: { A: false, B: false } },
    }),
    /至少保留一个 A\/B 电刺激轨道/,
  );
});

test('first-party YCY recordings become cup tracks rather than electrical channels', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'ycy',
    state: { ycyReplayImport: { recording: { events: [
      { atMs: 0, channel: 'A', speedRaw: 20, durationMs: 200 },
      { atMs: 300, channel: 'B', mode: 2, durationMs: 100 },
    ] }, compiledReplay: { durationMs: 500 } } },
    engineering,
  });
  assert.equal(project.tracks.every((track) => track.kind === 'actuator'), true);
  assert.equal(project.tracks.every((track) => track.role === 'cup.primary'), true);
  assert.equal(project.tracks.find((track) => track.actuator === 'vibration.speed').events[0].valuePercent, 50);
  assert.equal(project.tracks.find((track) => track.actuator === 'vibration.mode').events[0].modeIndex, 2);
  assert.equal(project.materials.waveforms[0].sourceLabel, '录制动作');
  assert.equal(project.materials.waveforms[0].recordKind, 'recorded');
  assert.equal(project.materials.waveforms[0].tracks.every((track) => track.kind === 'actuator'), true);
  assert.deepEqual(buildWorkspaceBindings({ project }), [{ role: 'cup.primary', profileId: 'ycy.cup.v1', latencyCompensationMs: 25 }]);
});

test('typed YCY material signatures change when actuator events change', () => {
  const base = buildWorkspaceWaveformProject({
    source: 'ycy',
    state: { ycyReplayImport: { recording: { id: 'record-a', events: [{ atMs: 0, channel: 'A', speedRaw: 20, durationMs: 200 }] }, compiledReplay: { durationMs: 500 } } },
    engineering,
  }).materials.waveforms[0];
  const renamed = buildWorkspaceWaveformProject({
    source: 'ycy',
    state: { ycyReplayImport: { recording: { id: 'record-b', name: '改名录制', events: [{ atMs: 0, channel: 'A', speedRaw: 20, durationMs: 200 }] }, compiledReplay: { durationMs: 500 } } },
    engineering,
  }).materials.waveforms[0];
  const changed = buildWorkspaceWaveformProject({
    source: 'ycy',
    state: { ycyReplayImport: { recording: { id: 'record-c', events: [{ atMs: 0, channel: 'A', speedRaw: 25, durationMs: 200 }] }, compiledReplay: { durationMs: 500 } } },
    engineering,
  }).materials.waveforms[0];

  assert.equal(base.signature, renamed.signature);
  assert.equal(base.dedupeKey, renamed.dedupeKey);
  assert.notEqual(base.signature, changed.signature);
  assert.notEqual(base.dedupeKey, changed.dedupeKey);
});

test('optional cup, enema and CUNZHI01 tracks share one scene duration', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', samples: [0, 10] }] },
    engineering,
    linked: {
      cup: { enabled: true, A: 50, B: 25, C: 0, durationMs: 900 },
      enema: { enabled: true, pump: 'peristaltic', state: 'reverse', durationMs: 1200 },
      cunzhiMotion: { enabled: true, valuePercent: 30, durationMs: 700 },
    },
  });
  assert.equal(project.durationMs, 1200);
  assert.deepEqual([...new Set(project.tracks.map((track) => track.role))].sort(), [
    'cunzhi.motion', 'cup.primary', 'electrical.primary', 'enema.primary',
  ]);
  const enema = project.tracks.find((track) => track.role === 'enema.primary');
  assert.equal(enema.actuator, 'pump.peristaltic');
  assert.equal(enema.events[0].state, 'reverse');
});

test('bindings support three electrical profiles and typed actuator profiles without duplicates', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', samples: [0, 10] }] },
    engineering,
    linked: {
      cup: { enabled: true, A: 10, B: 0, C: 0, durationMs: 100 },
      enema: { enabled: true, pump: 'extraction', state: 'forward', durationMs: 1000 },
      cunzhiMotion: { enabled: true, valuePercent: 10, durationMs: 100 },
    },
  });
  const bindings = buildWorkspaceBindings({
    project,
    electricalTargets: ['dglab.coyote.v3', 'dglab.coyote.v4', 'ycy.ems.v1', 'ycy.ems.v2', 'cunzhi01.first-party', 'dglab.coyote.v4'],
    allowCunzhiEnvelope: true,
  });
  assert.equal(bindings.length, 8);
  assert.equal(bindings.filter((binding) => binding.profileId === 'dglab.coyote.v4').length, 1);
  assert.equal(bindings.find((binding) => binding.role === 'electrical.primary' && binding.profileId === 'cunzhi01.first-party').allowLossyEnvelope, true);
  assert.deepEqual(bindings.slice(-3).map((binding) => binding.role), ['cup.primary', 'enema.primary', 'cunzhi.motion']);
});

test('visible workspace draft becomes a valid scene v2 instance-and-channel project', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', name: '共享波形', samples: [0, 50, 0] }] },
    engineering: { ...engineering, channels: { A: true, B: true }, loopDurationMs: 8000, loopCount: 2, totalDurationMs: 30_000 },
    linked: {
      cup: { enabled: true, A: 40, B: 20, C: 0, durationMs: 1000 },
      enema: { enabled: true, pump: 'peristaltic', state: 'forward', durationMs: 1200 },
      cunzhiMotion: { enabled: true, valuePercent: 30, durationMs: 700 },
    },
  });
  const scene = buildWorkspaceSceneProjectV2({
    project,
    allowCunzhiEnvelope: true,
    slots: [
      { id: 'dg-v4-1', label: 'DG-Lab V4 #1', profileId: 'dglab.coyote.v4', role: 'electrical-host', instanceIndex: 1 },
      { id: 'ycy-ems-1', label: 'YCY EMS V2 #1', profileId: 'ycy.ems.v2', role: 'electrical-host', instanceIndex: 1 },
      { id: 'cup-1', label: 'YCY 飞机杯 #1', profileId: 'ycy.cup.v1', role: 'cup', instanceIndex: 1 },
      { id: 'enema-1', label: 'YCY 灌肠机 #1', profileId: 'ycy.enema.v1', role: 'enema', instanceIndex: 1 },
      { id: 'cunzhi-1', label: 'CUNZHI01 V1 #1', profileId: 'cunzhi01.first-party', role: 'hybrid', instanceIndex: 1 },
      { id: 'cup-candidate-2', label: 'YCY 飞机杯 V2 #1', profileId: 'ycy.cup.v2.candidate', role: 'cup', instanceIndex: 1, blocked: true },
    ],
  });
  const normalized = normalizeSceneProjectV2(scene);
  const summary = summarizeWorkspaceSceneProjectV2(scene);

  assert.equal(scene.version, 'xiaonian.scene-project.v2');
  assert.equal(scene.totalDurationMs, 30_000);
  assert.equal(normalized.previewOnly, true);
  assert.equal(normalized.executionReady, false);
  assert.equal(normalized.dispatch, 'scene-contract-only-no-device-write');
  assert.equal(normalized.deviceInstanceBindings.length, 6);
  assert.equal(normalized.deviceInstanceBindings.find((binding) => binding.slotId === 'cunzhi-1').profileId, 'cunzhi01.v1');
  assert.deepEqual(normalized.outputTargets.filter((target) => target.slotId === 'dg-v4-1').map((target) => target.channel), ['A', 'B']);
  assert.deepEqual(normalized.outputTargets.filter((target) => target.slotId === 'ycy-ems-1').map((target) => target.channel), ['A', 'B']);
  assert.equal(normalized.outputTargets.some((target) => target.slotId === 'cup-candidate-2'), false);
  assert.equal(normalized.diagnostics.some((item) => item.profileId === 'ycy.cup.v2.candidate'), true);
  assert.equal(summary.slotCount, 6);
  assert.equal(summary.candidateSlotCount, 1);
  assert.match(summary.slotRows.find((row) => row.id === 'dg-v4-1').detail, /电刺激 A \/ 电刺激 B/);
  assert.match(summary.slotRows.find((row) => row.id === 'cup-candidate-2').detail, /待证据/);
  assert.doesNotMatch(JSON.stringify(scene), /deviceId|targetId|clientId|bluetoothAddress|bleAddress|apiKey|token/i);
});

test('track matrix edits alter only the concrete device channel they target', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: {
      waveforms: [
        { id: 'wave-1', name: '共享波形', samples: [0, 50, 0] },
        { id: 'wave-2', name: '局部波形', samples: [0, 80, 0] },
      ],
    },
    engineering: { ...engineering, channels: { A: true, B: true }, loopDurationMs: 8000, loopCount: 2, totalDurationMs: 30_000 },
  });
  const editedKey = sceneTrackEditKey('ycy-ems-1', 'electrical.pulse', 'B');
  const disabledKey = sceneTrackEditKey('dg-v4-1', 'electrical.pulse', 'A');
  const scene = buildWorkspaceSceneProjectV2({
    project,
    slots: [
      { id: 'dg-v4-1', label: 'DG-Lab V4 #1', profileId: 'dglab.coyote.v4', role: 'electrical-host', instanceIndex: 1 },
      { id: 'ycy-ems-1', label: 'YCY EMS V2 #1', profileId: 'ycy.ems.v2', role: 'electrical-host', instanceIndex: 1 },
    ],
    trackEdits: {
      [editedKey]: { materialId: 'wave-2', durationMs: 2000, loopCount: 4, startMs: 1000, countdownIncluded: false },
      [disabledKey]: { enabled: false },
    },
  });
  const normalized = normalizeSceneProjectV2(scene);
  const edited = normalized.tracks.find((track) => track.slotId === 'ycy-ems-1' && track.channel === 'B');
  const sibling = normalized.tracks.find((track) => track.slotId === 'ycy-ems-1' && track.channel === 'A');

  assert.equal(normalized.tracks.some((track) => track.slotId === 'dg-v4-1' && track.channel === 'A'), false);
  assert.equal(normalized.tracks.some((track) => track.slotId === 'dg-v4-1' && track.channel === 'B'), true);
  assert.equal(edited.clips[0].startMs, 1000);
  assert.equal(edited.clips[0].durationMs, 2000);
  assert.equal(edited.clips[0].loopCount, 4);
  assert.equal(edited.required, false);
  assert.deepEqual(edited.clips[0].points.map((point) => point.atMs), [0, 667, 1333]);
  assert.deepEqual(edited.clips[0].points.map((point) => point.valuePercent), [0, 80, 0]);
  assert.equal(sibling.clips[0].durationMs, 8000);
  assert.equal(sibling.clips[0].loopCount, 2);
  assert.deepEqual(sibling.clips[0].points.map((point) => point.valuePercent), [0, 50, 0]);
  assert.equal(normalized.totalDurationMs, 30_000);
  assert.doesNotMatch(JSON.stringify(scene), /deviceId|targetId|clientId|bluetoothAddress|bleAddress|apiKey|token/i);
});

test('one concrete electrical lane can compile multiple waveform clips from direct timeline drops', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: {
      waveforms: [
        { id: 'wave-1', name: '铺底波形', samples: [0, 45, 0] },
        { id: 'wave-2', name: '叠加强拍', samples: [0, 90, 20, 0] },
      ],
      selectedWaveformId: 'wave-1',
    },
    engineering: { ...engineering, channels: { A: true, B: true }, loopDurationMs: 4000, loopCount: 2, totalDurationMs: 18_000 },
  });
  const editedKey = sceneTrackEditKey('ycy-ems-1', 'electrical.pulse', 'B');
  const scene = buildWorkspaceSceneProjectV2({
    project,
    slots: [
      { id: 'ycy-ems-1', label: 'YCY EMS V2 #1', profileId: 'ycy.ems.v2', role: 'electrical-host', instanceIndex: 1 },
    ],
    trackEdits: {
      [editedKey]: {
        clips: [
          { materialId: 'wave-1', startMs: 0, durationMs: 2000, loopCount: 2 },
          { materialId: 'wave-2', startMs: 5500, durationMs: 1500, loopCount: 3 },
        ],
      },
    },
  });
  const normalized = normalizeSceneProjectV2(scene);
  const ycyB = normalized.tracks.find((track) => track.slotId === 'ycy-ems-1' && track.channel === 'B');
  const ycyA = normalized.tracks.find((track) => track.slotId === 'ycy-ems-1' && track.channel === 'A');

  assert.equal(ycyB.clips.length, 2);
  assert.deepEqual(ycyB.clips.map((clip) => clip.startMs), [0, 5500]);
  assert.deepEqual(ycyB.clips.map((clip) => clip.durationMs), [2000, 1500]);
  assert.deepEqual(ycyB.clips.map((clip) => clip.loopCount), [2, 3]);
  assert.deepEqual(ycyB.clips[0].points.map((point) => point.valuePercent), [0, 45, 0]);
  assert.deepEqual(ycyB.clips[1].points.map((point) => point.valuePercent), [0, 90, 20, 0]);
  assert.equal(ycyA.clips.length, 1);
  assert.equal(normalized.totalDurationMs, 18_000);
  assert.doesNotMatch(JSON.stringify(scene), /deviceId|targetId|clientId|bluetoothAddress|bleAddress|apiKey|token/i);
});

test('transparent template edits become concrete DG-Lab, YCY EMS and CUNZHI tracks', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: {
      waveforms: [
        { id: 'wave-1', name: '游戏短拍', samples: [0, 50, 0] },
        { id: 'wave-2', name: '错峰片段', samples: [0, 90, 20, 0] },
      ],
      selectedWaveformId: 'wave-1',
    },
    engineering: {
      ...engineering,
      channels: { A: true, B: true },
      strengthPercent: 88,
      speedPercent: 96,
      loopDurationMs: 6000,
      loopCount: 3,
      totalDurationMs: 24_000,
    },
    linked: {
      cunzhiMotion: { enabled: true, valuePercent: 36, durationMs: 1500 },
    },
  });
  const trackEdits = {
    [sceneTrackEditKey('dglab-dglab-coyote-v4-1', 'electrical.pulse', 'A')]: { startMs: 0, durationMs: 6000, loopCount: 3, countdownIncluded: true },
    [sceneTrackEditKey('dglab-dglab-coyote-v4-1', 'electrical.pulse', 'B')]: { materialId: 'wave-2', startMs: 1500, durationMs: 3000, loopCount: 6, countdownIncluded: true },
    [sceneTrackEditKey('ycyEms-ycy-ems-v2-1', 'electrical.pulse', 'A')]: { startMs: 0, durationMs: 4000, loopCount: 4, countdownIncluded: true },
    [sceneTrackEditKey('ycyEms-ycy-ems-v2-1', 'electrical.pulse', 'B')]: { materialId: 'wave-2', startMs: 1000, durationMs: 2000, loopCount: 5, countdownIncluded: false },
    [sceneTrackEditKey('cunzhi-cunzhi01-first-party-1', 'vibration.power', 'M')]: { startMs: 3000, durationMs: 1500, loopCount: 6, countdownIncluded: false },
  };

  const scene = buildWorkspaceSceneProjectV2({
    project,
    slots: [
      { id: 'dglab-dglab-coyote-v4-1', label: 'DG-Lab V4 #1', profileId: 'dglab.coyote.v4', role: 'electrical-host', instanceIndex: 1 },
      { id: 'ycyEms-ycy-ems-v2-1', label: 'YCY EMS V2 #1', profileId: 'ycy.ems.v2', role: 'electrical-host', instanceIndex: 1 },
      { id: 'cunzhi-cunzhi01-first-party-1', label: 'CUNZHI01 V1 #1', profileId: 'cunzhi01.v1', role: 'hybrid', instanceIndex: 1 },
    ],
    trackEdits,
  });
  const normalized = normalizeSceneProjectV2(scene);
  const dgA = normalized.tracks.find((track) => track.slotId === 'dglab-dglab-coyote-v4-1' && track.channel === 'A');
  const dgB = normalized.tracks.find((track) => track.slotId === 'dglab-dglab-coyote-v4-1' && track.channel === 'B');
  const ycyA = normalized.tracks.find((track) => track.slotId === 'ycyems-ycy-ems-v2-1' && track.channel === 'A');
  const ycyB = normalized.tracks.find((track) => track.slotId === 'ycyems-ycy-ems-v2-1' && track.channel === 'B');
  const cunzhiM = normalized.tracks.find((track) => track.slotId === 'cunzhi-cunzhi01-first-party-1' && track.endpointId === 'vibration.power');

  assert.equal(normalized.totalDurationMs, 24_000);
  assert.equal(normalized.outputTargets.some((target) => target.slotId === 'cunzhi-cunzhi01-first-party-1' && target.endpointId === 'electrical.envelope'), false);
  assert.equal(dgA.clips[0].durationMs, 6000);
  assert.equal(dgA.clips[0].loopCount, 3);
  assert.equal(dgB.clips[0].startMs, 1500);
  assert.equal(dgB.clips[0].durationMs, 3000);
  assert.equal(dgB.clips[0].points[1].valuePercent, 79.2);
  assert.equal(ycyA.clips[0].durationMs, 4000);
  assert.equal(ycyA.clips[0].loopCount, 4);
  assert.equal(ycyB.required, false);
  assert.equal(ycyB.clips[0].startMs, 1000);
  assert.equal(ycyB.clips[0].durationMs, 2000);
  assert.equal(ycyB.clips[0].loopCount, 5);
  assert.deepEqual(ycyB.clips[0].points.map((point) => point.valuePercent), [0, 79.2, 17.6, 0]);
  assert.equal(cunzhiM.clips[0].startMs, 3000);
  assert.equal(cunzhiM.clips[0].durationMs, 1500);
  assert.equal(cunzhiM.clips[0].loopCount, 6);
  assert.equal(cunzhiM.required, false);
  assert.doesNotMatch(JSON.stringify(scene), /deviceId|targetId|clientId|bluetoothAddress|bleAddress|apiKey|token/i);
});

test('scene v2 draft refuses to pretend CUNZHI01 can receive frequency-sensitive output without lossy preview', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', samples: [0, 20, 0] }] },
    engineering: { ...engineering, channels: { A: true, B: false } },
    linked: { cunzhiMotion: { enabled: true, valuePercent: 30, durationMs: 700 } },
  });
  const slots = [{ id: 'cunzhi-1', label: 'CUNZHI01 V1 #1', profileId: 'cunzhi01.first-party', role: 'hybrid', instanceIndex: 1 }];
  const scene = buildWorkspaceSceneProjectV2({ project, slots, allowCunzhiEnvelope: false });
  const normalized = normalizeSceneProjectV2(scene);

  assert.equal(normalized.outputTargets.some((target) => target.endpointId === 'electrical.envelope'), false);
  assert.equal(normalized.outputTargets.some((target) => target.endpointId === 'vibration.power'), true);
});

test('summary keeps frequency, period, pulse width, beat and bar concepts separate', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', samples: [0, 10] }] },
    engineering: { ...engineering, frequencyHz: 40, pulseWidthUs: 75, tempoBpm: 120, beatsPerBar: 3 },
  });
  assert.deepEqual(sceneEngineeringSummary(project), {
    trackCount: 1,
    durationMs: 200,
    clipDurationMs: 200,
    loopCount: 1,
    frequencyHz: 40,
    periodMs: 25,
    pulseWidthUs: 75,
    beatDurationMs: 500,
    barDurationMs: 1500,
  });
});

test('engineering timing remains available before an input source exists', () => {
  assert.deepEqual(sceneEngineeringSummary({ timing: { tempoBpm: 120, beatsPerBar: 4, beatUnit: 4 } }), {
    trackCount: 0,
    durationMs: 0,
    clipDurationMs: 0,
    loopCount: 0,
    frequencyHz: 0,
    periodMs: 0,
    pulseWidthUs: 0,
    beatDurationMs: 500,
    barDurationMs: 2000,
  });
});

test('beginner strength and speed controls transform real project values', () => {
  const state = { waveforms: [{ id: 'wave-1', samples: [0, 80, 40, 0] }], selectedWaveformId: 'wave-1' };
  const baseline = buildWorkspaceWaveformProject({ source: 'library', state, engineering });
  const adjusted = buildWorkspaceWaveformProject({
    source: 'library',
    state,
    engineering: { ...engineering, strengthPercent: 50, speedPercent: 200, loopCount: 2 },
  });

  assert.equal(adjusted.tracks[0].clips[0].frames[1].amplitudePercent, baseline.tracks[0].clips[0].frames[1].amplitudePercent / 2);
  assert.equal(adjusted.tracks[0].clips[0].frames[1].atMs, baseline.tracks[0].clips[0].frames[1].atMs / 2);
  assert.equal(adjusted.durationMs, baseline.durationMs);
});

test('beginner controls also transform imported Pulse and typed actuator tracks', () => {
  const adjusted = buildWorkspaceWaveformProject({
    source: 'dglab',
    state: { dglabReplayImport: { pulse: { name: '导入波形', durationMs: 1200, samples: [0, 40, 0] } } },
    engineering: { ...engineering, strengthPercent: 50, speedPercent: 200 },
    linked: {
      cup: { enabled: true, A: 40, B: 20, C: 0, durationMs: 1000 },
      cunzhiMotion: { enabled: true, valuePercent: 30, durationMs: 1000 },
    },
  });

  assert.equal(adjusted.tracks[0].clips[0].frames[1].amplitudePercent, 20);
  assert.equal(adjusted.tracks[0].clips[0].durationMs, 600);
  assert.equal(adjusted.tracks.find((track) => track.id === 'cup-live-a').events[0].valuePercent, 20);
  assert.equal(adjusted.tracks.find((track) => track.id === 'cup-live-a').events[0].durationMs, 500);
  assert.equal(adjusted.tracks.find((track) => track.id === 'cunzhi-motion').events[0].valuePercent, 15);
});

test('missing source and missing electrical target fail before backend compilation', () => {
  assert.throws(
    () => buildWorkspaceWaveformProject({ source: 'dglab', state: {}, engineering }),
    /请先导入一份波形文件/,
  );
  const project = buildWorkspaceWaveformProject({
    source: 'library', state: { waveforms: [{ id: 'wave-1', samples: [0, 10] }] }, engineering,
  });
  assert.throws(() => buildWorkspaceBindings({ project, electricalTargets: [] }), /至少选择一个电刺激目标/);
});
