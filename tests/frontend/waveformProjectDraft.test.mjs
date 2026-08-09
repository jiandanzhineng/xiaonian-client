import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildWorkspaceBindings,
  buildWorkspaceWaveformProject,
  sceneEngineeringSummary,
} from '../../frontend/src/waveformProjectDraft.mjs';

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
  assert.deepEqual(buildWorkspaceBindings({ project }), [{ role: 'cup.primary', profileId: 'ycy.cup.v1', latencyCompensationMs: 25 }]);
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

test('summary keeps frequency, period, pulse width, beat and bar concepts separate', () => {
  const project = buildWorkspaceWaveformProject({
    source: 'library',
    state: { waveforms: [{ id: 'wave-1', samples: [0, 10] }] },
    engineering: { ...engineering, frequencyHz: 40, pulseWidthUs: 75, tempoBpm: 120, beatsPerBar: 3 },
  });
  assert.deepEqual(sceneEngineeringSummary(project), {
    trackCount: 1,
    durationMs: 200,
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
