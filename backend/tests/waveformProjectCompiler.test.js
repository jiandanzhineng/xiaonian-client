'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const {
  TARGET_PROFILES,
  WaveformProjectCompiler,
  createVirtualTargetFixture,
} = require('../services/waveformProjectCompiler');
const {
  WAVEFORM_PROJECT_VERSION,
  normalizeWaveformProject,
} = require('../services/waveformProjectSchema');

function electricalTrack(overrides = {}) {
  return {
    id: 'electrical-a',
    name: 'Electrical A',
    kind: 'electrical',
    role: 'electrical.primary',
    channel: 'A',
    clips: [{
      id: 'main',
      startMs: 0,
      durationMs: 800,
      frames: [
        { atMs: 0, amplitudePercent: 0, frequencyHz: 25 },
        { atMs: 100, amplitudePercent: 50, frequencyHz: 30 },
      ],
    }],
    ...overrides,
  };
}

function projectWith(tracks, overrides = {}) {
  return {
    version: WAVEFORM_PROJECT_VERSION,
    name: 'Compiler fixture',
    durationMs: 1000,
    tracks,
    ...overrides,
  };
}

describe('canonical waveform project schema', () => {
  test('normalizes explicit engineering units deterministically without mutating source', () => {
    const source = projectWith([electricalTrack({
      clips: [{
        id: 'main',
        startMs: 100,
        durationMs: 400,
        loopCount: 2,
        frames: [
          { atMs: 0, amplitudePercent: 10, frequencyHz: 25, pulseWidthUs: 50 },
          { atMs: 200, amplitudePercent: 80, frequencyHz: 50, pulseWidthUs: 100 },
        ],
      }],
    })], {
      timing: { tempoBpm: 96, beatsPerBar: 3, beatUnit: 4 },
      policies: { maxDriftMs: 80, staleReadbackMs: 400, disconnect: 'stop-scene' },
    });
    const before = structuredClone(source);
    const first = normalizeWaveformProject(source);
    const second = normalizeWaveformProject(structuredClone(source));

    assert.deepEqual(source, before);
    assert.deepEqual(first, second);
    assert.match(first.id, /^scene-[a-f0-9]{16}$/);
    assert.equal(first.tracks[0].clips[0].frames[0].periodMs, 40);
    assert.equal(first.tracks[0].clips[0].frames[0].pulseWidthMs, 0.05);
    assert.equal(first.tracks[0].clips[0].frames[0].dutyCyclePercent, 0.125);
    assert.equal(first.tracks[0].clips[0].frames[0].phaseDegrees, 0);
    assert.equal(first.timing.beatDurationMs, 625);
    assert.equal(first.timing.barDurationMs, 1875);
    assert.equal(first.tracks[0].clips[0].loopDurationMs, 800);
    assert.equal(first.tracks[0].clips[0].endMs, 900);
    assert.equal(first.timing.tempoBpm, 96);
    assert.equal(first.policies.clock, 'monotonic');
    assert.equal(first.policies.finalZeroRequired, true);
    assert.equal(first.pointCount, 4);
    assert.equal(first.exportSafe, true);
    assert.equal(first.dispatch, 'project-only-no-device-write');
  });

  test('keeps electrical and typed actuator semantics distinct on one clock', () => {
    const normalized = normalizeWaveformProject(projectWith([
      electricalTrack(),
      {
        id: 'cup-a', kind: 'actuator', role: 'cup.primary', actuator: 'vibration.speed', channel: 'A',
        events: [{ atMs: 0, valuePercent: 40, durationMs: 250 }, { atMs: 500, valuePercent: 0 }],
      },
      {
        id: 'enema-pump', kind: 'actuator', role: 'enema.primary', actuator: 'pump.peristaltic',
        events: [{ atMs: 200, state: 'reverse', durationMs: 500 }],
      },
    ]));

    assert.deepEqual(normalized.roles, ['cup.primary', 'electrical.primary', 'enema.primary']);
    assert.equal(normalized.tracks[0].channel, 'A');
    assert.equal(normalized.tracks[1].actuator, 'vibration.speed');
    assert.equal(normalized.tracks[2].events[0].state, 'reverse');
    assert.equal(Object.hasOwn(normalized.tracks[2], 'channel'), false);
  });

  test('rejects malformed time, duplicate identity, unsafe fields and executable content', () => {
    assert.throws(
      () => normalizeWaveformProject(projectWith([electricalTrack({
        clips: [{ id: 'bad', durationMs: 100, frames: [
          { atMs: 10, amplitudePercent: 1, frequencyHz: 25 },
        ] }],
      })])),
      (error) => error.code === 'WAVEFORM_PROJECT_CLIP_ORIGIN_REQUIRED',
    );
    assert.throws(
      () => normalizeWaveformProject(projectWith([electricalTrack({
        clips: [{ id: 'bad', durationMs: 100, frames: [
          { atMs: 0, amplitudePercent: 1, frequencyHz: 25 },
          { atMs: 0, amplitudePercent: 2, frequencyHz: 25 },
        ] }],
      })])),
      (error) => error.code === 'WAVEFORM_PROJECT_TIME_NOT_MONOTONIC',
    );
    assert.throws(
      () => normalizeWaveformProject(projectWith([electricalTrack(), electricalTrack()])),
      (error) => error.code === 'WAVEFORM_PROJECT_DUPLICATE_ID',
    );
    assert.throws(
      () => normalizeWaveformProject({ ...projectWith([electricalTrack()]), deviceId: 'physical-target' }),
      (error) => error.code === 'WAVEFORM_PROJECT_SECRET_FIELD_REJECTED',
    );
    assert.throws(
      () => normalizeWaveformProject({ ...projectWith([electricalTrack()]), name: 'invokeCapability("shock")' }),
      (error) => error.code === 'WAVEFORM_PROJECT_EXECUTABLE_REJECTED',
    );
    assert.throws(
      () => normalizeWaveformProject({ ...projectWith([electricalTrack()]), name: 'https://example.test/scene' }),
      (error) => error.code === 'WAVEFORM_PROJECT_ENDPOINT_REJECTED',
    );
    assert.throws(
      () => normalizeWaveformProject(projectWith([electricalTrack()], { durationMs: 500 })),
      (error) => error.code === 'WAVEFORM_PROJECT_TRACK_OUTSIDE_DURATION',
    );
  });

  test('rejects invalid duty cycles and expanded point floods', () => {
    assert.throws(
      () => normalizeWaveformProject(projectWith([electricalTrack({
        clips: [{ id: 'duty', durationMs: 100, frames: [
          { atMs: 0, amplitudePercent: 50, frequencyHz: 1000, pulseWidthUs: 2000 },
        ] }],
      })])),
      (error) => error.code === 'WAVEFORM_PROJECT_DUTY_CYCLE_INVALID',
    );
    assert.throws(
      () => normalizeWaveformProject(projectWith([electricalTrack({
        clips: [{ id: 'flood', durationMs: 100, loopCount: 128, frames: Array.from({ length: 65 }, (_, index) => ({
          atMs: index,
          amplitudePercent: index,
          frequencyHz: 25,
        })) }],
      })], { durationMs: 12800 })),
      (error) => error.code === 'WAVEFORM_PROJECT_TOO_LARGE',
    );
  });
});

describe('capability-aware waveform project compiler', () => {
  test('compiles one electrical project to DG-Lab while exposing semantic loss', () => {
    const compiler = new WaveformProjectCompiler();
    const full = compiler.compile(projectWith([electricalTrack()]), {
      bindings: [{ role: 'electrical.primary', profileId: 'dglab.coyote.v4', latencyCompensationMs: 40 }],
    });

    assert.equal(full.status, 'full');
    assert.equal(full.targets[0].fidelity, 'full');
    assert.equal(full.targets[0].actions[0].capability, 'dglab.pulse.sequence');
    assert.equal(full.targets[0].actions[0].logicalAtMs, 0);
    assert.equal(full.targets[0].actions[0].scheduledAtMs, 0);
    assert.deepEqual(full.targets[0].actions[0].input.frames[1], {
      atMs: 100,
      frequencyHz: 30,
      intensityPercent: 50,
      periodMs: 33.333333,
    });
    assert.equal(full.barriers.length, 1);
    assert.equal(full.barriers[0].requireFinalZeroReadback, true);
    assert.equal(full.executionReady, false);
    assert.equal(full.dispatch, 'plan-only-no-device-write');

    const degraded = compiler.compile(projectWith([electricalTrack({
      clips: [{ id: 'pulse-width', durationMs: 800, frames: [
        { atMs: 0, amplitudePercent: 0, frequencyHz: 25, pulseWidthUs: 20 },
        { atMs: 100, amplitudePercent: 50, frequencyHz: 30, pulseWidthUs: 30 },
      ] }],
    })]), { bindings: [{ role: 'electrical.primary', profileId: 'dglab.coyote.v4' }] });
    assert.equal(degraded.status, 'degraded');
    assert.equal(degraded.diagnostics.some((item) => item.code === 'TARGET_PULSE_WIDTH_OMITTED' && item.lossy), true);

    const phaseLoss = compiler.compile(projectWith([electricalTrack({
      clips: [{ id: 'phase', durationMs: 800, frames: [
        { atMs: 0, amplitudePercent: 20, frequencyHz: 25, phaseDegrees: 90 },
      ] }],
    })]), { bindings: [{ role: 'electrical.primary', profileId: 'dglab.coyote.v4' }] });
    assert.equal(phaseLoss.status, 'degraded');
    assert.equal(phaseLoss.diagnostics.some((item) => item.code === 'TARGET_PHASE_OMITTED'), true);
  });

  test('blocks DG-Lab range violations and same-channel overlapping clips', () => {
    const compiler = new WaveformProjectCompiler();
    const outOfRange = compiler.compile(projectWith([electricalTrack({
      clips: [{ id: 'low-frequency', durationMs: 800, frames: [{ atMs: 0, amplitudePercent: 50, frequencyHz: 9 }] }],
    })]), { bindings: [{ role: 'electrical.primary', profileId: 'dglab.coyote.v3' }] });
    assert.equal(outOfRange.status, 'blocked');
    assert.equal(outOfRange.targets[0].actions.length, 0);
    assert.equal(outOfRange.diagnostics.some((item) => item.code === 'TARGET_FREQUENCY_OUT_OF_RANGE'), true);

    const overlap = compiler.compile(projectWith([
      electricalTrack({ id: 'left' }),
      electricalTrack({ id: 'right', clips: [{ id: 'overlap', startMs: 400, durationMs: 500, frames: [{ atMs: 0, amplitudePercent: 20, frequencyHz: 25 }] }] }),
    ]), { bindings: [{ role: 'electrical.primary', profileId: 'dglab.coyote.v4' }] });
    assert.equal(overlap.status, 'blocked');
    assert.equal(overlap.targets[0].actions.length, 0);
    assert.equal(overlap.diagnostics.some((item) => item.code === 'ELECTRICAL_CLIP_OVERLAP'), true);
  });

  test('resamples YCY EMS at 100 ms and sends one dual-channel v2 state', () => {
    const compiler = new WaveformProjectCompiler();
    const project = projectWith([
      electricalTrack({
        clips: [{ id: 'a-fast', durationMs: 400, frames: [
          { atMs: 0, amplitudePercent: 0, frequencyHz: 20, pulseWidthUs: 20 },
          { atMs: 10, amplitudePercent: 50, frequencyHz: 30, pulseWidthUs: 60 },
        ] }],
      }),
      electricalTrack({
        id: 'electrical-b', channel: 'B',
        clips: [{ id: 'b', durationMs: 400, frames: [
          { atMs: 0, amplitudePercent: 25, frequencyHz: 40, pulseWidthUs: 50 },
        ] }],
      }),
    ]);
    const plan = compiler.compile(project, { bindings: [{ role: 'electrical.primary', profileId: 'ycy.ems.v2' }] });

    assert.equal(plan.status, 'degraded');
    assert.equal(plan.diagnostics.some((item) => item.code === 'YCY_CADENCE_QUANTIZED'), true);
    const atZero = plan.targets[0].actions.find((action) => action.logicalAtMs === 0);
    const atHundred = plan.targets[0].actions.find((action) => action.logicalAtMs === 100);
    assert.deepEqual(atZero.input.channels, {
      A: { strength: 0, frequencyHz: 20, pulseWidthUs: 20 },
      B: { strength: 69, frequencyHz: 40, pulseWidthUs: 50 },
    });
    assert.deepEqual(atHundred.input.channels, {
      A: { strength: 138, frequencyHz: 30, pulseWidthUs: 60 },
      B: { strength: 69, frequencyHz: 40, pulseWidthUs: 50 },
    });
    assert.ok(plan.targets[0].actions.every((action) => action.logicalAtMs % 100 === 0));
  });

  test('blocks unsupported YCY range instead of clamping it', () => {
    const compiler = new WaveformProjectCompiler();
    const plan = compiler.compile(projectWith([electricalTrack({
      clips: [{ id: 'too-wide', durationMs: 500, frames: [
        { atMs: 0, amplitudePercent: 40, frequencyHz: 101, pulseWidthUs: 101 },
      ] }],
    })]), { bindings: [{ role: 'electrical.primary', profileId: 'ycy.ems.v2' }] });
    assert.equal(plan.status, 'blocked');
    assert.equal(plan.targets[0].actions.length, 0);
    assert.equal(plan.diagnostics.some((item) => item.code === 'TARGET_FREQUENCY_OUT_OF_RANGE'), true);
    assert.equal(plan.diagnostics.some((item) => item.code === 'TARGET_PULSE_WIDTH_OUT_OF_RANGE'), true);
  });

  test('fails CUNZHI01 frequency-sensitive compilation closed unless lossy preview is explicit', () => {
    const compiler = new WaveformProjectCompiler();
    const project = projectWith([electricalTrack()]);
    const blocked = compiler.compile(project, {
      bindings: [{ role: 'electrical.primary', profileId: 'cunzhi01.first-party' }],
    });
    assert.equal(blocked.status, 'blocked');
    assert.equal(blocked.totalActions, 0);
    assert.equal(blocked.diagnostics.some((item) => item.code === 'CUNZHI01_CARRIER_SEMANTICS_UNPROVEN'), true);

    const degraded = compiler.compile(project, {
      bindings: [{ role: 'electrical.primary', profileId: 'cunzhi01.first-party', allowLossyEnvelope: true }],
    });
    assert.equal(degraded.status, 'degraded');
    assert.equal(degraded.targets[0].fidelity, 'degraded');
    assert.ok(degraded.targets[0].actions.length > 0);
    assert.ok(degraded.targets[0].actions.every((action) => action.dispatch === 'blocked-requires-calibration-and-confirmation'));
    assert.equal(JSON.stringify(degraded.targets[0].actions).includes('frequencyHz'), false);
    assert.equal(JSON.stringify(degraded.targets[0].actions).includes('pulseWidthUs'), false);
  });

  test('compiles cup, enema and CUNZHI01 actuator roles on the same scene clock', () => {
    const compiler = new WaveformProjectCompiler();
    const project = projectWith([
      electricalTrack(),
      {
        id: 'cup-a', kind: 'actuator', role: 'cup.primary', actuator: 'vibration.speed', channel: 'A',
        events: [{ atMs: 0, valuePercent: 50, durationMs: 250 }],
      },
      {
        id: 'cup-mode-b', kind: 'actuator', role: 'cup.primary', actuator: 'vibration.mode', channel: 'B',
        events: [{ atMs: 400, modeIndex: 2, durationMs: 200 }],
      },
      {
        id: 'enema-peristaltic', kind: 'actuator', role: 'enema.primary', actuator: 'pump.peristaltic',
        events: [{ atMs: 100, state: 'reverse', durationMs: 500 }],
      },
      {
        id: 'cunzhi-strength', kind: 'actuator', role: 'cunzhi.motion', actuator: 'generic.strength',
        events: [{ atMs: 200, valuePercent: 30, durationMs: 300 }],
      },
    ]);
    const plan = compiler.compile(project, {
      bindings: [
        { role: 'electrical.primary', profileId: 'dglab.coyote.v4', latencyCompensationMs: 30 },
        { role: 'cup.primary', profileId: 'ycy.cup.v1', latencyCompensationMs: 20 },
        { role: 'enema.primary', profileId: 'ycy.enema.v1', latencyCompensationMs: 80 },
        { role: 'cunzhi.motion', profileId: 'cunzhi01.first-party', latencyCompensationMs: 10 },
      ],
    });

    assert.equal(plan.status, 'degraded');
    assert.deepEqual(plan.targets.map((target) => target.profile.id), [
      'dglab.coyote.v4', 'ycy.cup.v1', 'ycy.enema.v1', 'cunzhi01.first-party',
    ]);
    const cup = plan.targets.find((target) => target.profile.id === 'ycy.cup.v1');
    const enema = plan.targets.find((target) => target.profile.id === 'ycy.enema.v1');
    const cunzhi = plan.targets.find((target) => target.profile.id === 'cunzhi01.first-party');
    assert.deepEqual(cup.actions.find((action) => action.capability === 'ycy.cup.speed').input.motors, { A: 10, B: 0, C: 0 });
    assert.equal(cup.actions.some((action) => action.capability === 'ycy.cup.fixed-mode' && action.input.modeIndex === 2), true);
    assert.equal(enema.actions.some((action) => action.capability === 'ycy.enema.peristaltic' && action.input.state === 'reverse'), true);
    assert.equal(enema.diagnostics.some((item) => item.code === 'YCY_ENEMA_DURATION_ROUNDED'), true);
    assert.ok(cunzhi.actions.every((action) => action.dispatch === 'blocked-requires-target-range-and-confirmation'));
    assert.equal(cunzhi.fidelity, 'degraded');
    assert.equal(plan.barriers.length, 1);
    assert.equal(plan.barriers[0].bindingIds.length, 4);
    assert.equal(plan.barriers[0].logicalAtMs, 1000);
    assert.equal(plan.policies.disconnect, 'stop-scene');
    assert.equal(plan.policies.ownership, 'single-scene-lease');
  });

  test('blocks missing required roles, unused bindings and action floods', () => {
    const compiler = new WaveformProjectCompiler();
    const missing = compiler.compile(projectWith([electricalTrack()]), {
      bindings: [{ role: 'cup.primary', profileId: 'ycy.cup.v1' }],
    });
    assert.equal(missing.status, 'blocked');
    assert.equal(missing.diagnostics.some((item) => item.code === 'WAVEFORM_REQUIRED_ROLE_UNBOUND'), true);
    assert.equal(missing.diagnostics.some((item) => item.code === 'WAVEFORM_BINDING_ROLE_UNUSED'), true);

    const flood = compiler.compile(projectWith([electricalTrack({
      clips: [{ id: 'long', durationMs: 900000, frames: [{ atMs: 0, amplitudePercent: 30, frequencyHz: 25, pulseWidthUs: 30 }] }],
    })], { durationMs: 900000 }), {
      bindings: [{ role: 'electrical.primary', profileId: 'ycy.ems.v2' }],
    });
    assert.equal(flood.status, 'blocked');
    assert.equal(flood.targets[0].actions.length, 0);
    assert.equal(flood.diagnostics.some((item) => item.code === 'COMPILED_ACTION_LIMIT_EXCEEDED'), true);
  });

  test('rejects compile-time identifiers and duplicate bindings', () => {
    const compiler = new WaveformProjectCompiler();
    const project = projectWith([electricalTrack()]);
    assert.throws(
      () => compiler.compile(project, { bindings: [{ role: 'electrical.primary', profileId: 'dglab.coyote.v4', deviceId: 'physical' }] }),
      (error) => error.code === 'WAVEFORM_PROJECT_SECRET_FIELD_REJECTED',
    );
    assert.throws(
      () => compiler.compile(project, { bindings: [
        { role: 'electrical.primary', profileId: 'dglab.coyote.v4' },
        { role: 'electrical.primary', profileId: 'dglab.coyote.v4' },
      ] }),
      (error) => error.code === 'WAVEFORM_BINDING_DUPLICATE',
    );
  });

  test('provides zero-only virtual fixtures without transport or identifiers', () => {
    for (const profileId of Object.keys(TARGET_PROFILES)) {
      const fixture = createVirtualTargetFixture(profileId);
      assert.equal(fixture.profile.id, profileId);
      assert.equal(fixture.outputFree, true);
      assert.equal(fixture.transport, null);
      assert.doesNotMatch(JSON.stringify(fixture), /deviceId|targetId|clientId|bluetoothAddress|bleAddress|apiKey|token/i);
      const numbers = JSON.stringify(fixture.state).match(/\d+(?:\.\d+)?/g) || [];
      assert.equal(numbers.every((value) => Number(value) === 0), true);
    }
  });

  test('is deterministic, export-safe and cannot write through an unrelated client', () => {
    const commands = [];
    const client = { invokeCapability(...args) { commands.push(args); } };
    const compiler = new WaveformProjectCompiler({ client });
    const input = projectWith([electricalTrack()]);
    const options = { bindings: [{ role: 'electrical.primary', profileId: 'dglab.coyote.v4' }] };
    const first = compiler.compile(input, options);
    const second = compiler.compile(structuredClone(input), structuredClone(options));

    assert.deepEqual(first, second);
    assert.equal(first.exportSafe, true);
    assert.equal(first.previewOnly, true);
    assert.equal(first.executionReady, false);
    assert.equal(commands.length, 0);
    assert.doesNotMatch(JSON.stringify(first), /wss?:\/\/|deviceId|targetId|clientId|pairingCode|bluetoothAddress|bleAddress/i);
  });
});
