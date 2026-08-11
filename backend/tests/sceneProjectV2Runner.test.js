'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const {
  SCENE_PROJECT_V2_VERSION,
} = require('../services/sceneProjectV2Schema');
const {
  RUNNER_DISPATCH,
  SceneProjectV2VirtualRunner,
} = require('../services/sceneProjectV2Runner');

function runner() {
  let index = 0;
  return new SceneProjectV2VirtualRunner({
    now: () => 1_786_291_200_000,
    idFactory: (prefix) => `${prefix}-${++index}`,
  });
}

function electricalTrack({ id, slotId, channel, startMs = 0, durationMs = 1000, loopCount = 1, valuePercent = 40, endpointId = 'electrical.pulse' }) {
  return {
    id,
    name: `${slotId} ${channel}`,
    kind: 'electrical',
    slotId,
    endpointId,
    channel,
    clips: [{
      id: `${id}-clip`,
      startMs,
      durationMs,
      loopCount,
      points: [
        { atMs: 0, valuePercent, frequencyHz: 25, pulseWidthUs: 50 },
        { atMs: Math.max(1, durationMs - 100), valuePercent: Math.max(0, valuePercent - 10), frequencyHz: 35, pulseWidthUs: 60 },
      ],
    }],
  };
}

function actuatorTrack({
  id,
  slotId,
  endpointId,
  channel,
  startMs = 0,
  atMs = 0,
  durationMs = 500,
  clipDurationMs = atMs + durationMs + 100,
  valuePercent = 60,
}) {
  return {
    id,
    name: `${slotId} ${endpointId}`,
    kind: 'actuator',
    slotId,
    endpointId,
    ...(channel ? { channel } : {}),
    clips: [{
      id: `${id}-clip`,
      startMs,
      durationMs: clipDurationMs,
      loopCount: 1,
      events: [{ atMs, durationMs, valuePercent }],
    }],
  };
}

function scene(overrides = {}) {
  return {
    version: SCENE_PROJECT_V2_VERSION,
    name: '虚拟多设备场景',
    totalDurationMs: 3000,
    deviceSlots: [
      { id: 'dg-1', label: 'DG-Lab 1', profileId: 'dglab.coyote.v3', role: 'electrical-host', instanceIndex: 1 },
      { id: 'ycy-ems-1', label: 'YCY EMS 1', profileId: 'ycy.ems.v2', role: 'electrical-host', instanceIndex: 1 },
      { id: 'cunzhi-1', label: 'CUNZHI01 1', profileId: 'cunzhi01.v1', role: 'hybrid', instanceIndex: 1 },
    ],
    tracks: [
      electricalTrack({ id: 'dg-a', slotId: 'dg-1', channel: 'A', durationMs: 1000, loopCount: 2, valuePercent: 35 }),
      electricalTrack({ id: 'ycy-b', slotId: 'ycy-ems-1', channel: 'B', durationMs: 1000, valuePercent: 45 }),
      actuatorTrack({ id: 'cunzhi-m', slotId: 'cunzhi-1', endpointId: 'vibration.power', channel: 'M', startMs: 250, durationMs: 600, valuePercent: 70 }),
    ],
    policies: { disconnect: 'stop-scene' },
    ...overrides,
  };
}

function target(run, slotId, endpointId, channel) {
  const row = run.outputTargets.find((item) => (
    item.slotId === slotId && item.endpointId === endpointId && (item.channel || null) === (channel || null)
  ));
  assert.ok(row, `missing target ${slotId}:${endpointId}:${channel || 'unit'}`);
  return row;
}

function allZero(run) {
  assert.equal(run.finalZeroAcknowledged, true);
  for (const row of run.outputTargets) {
    assert.equal(row.active, false, row.targetKey);
    assert.equal(row.zero, true, row.targetKey);
    assert.equal(Number(row.valuePercent || 0), 0, row.targetKey);
  }
}

describe('scene project v2 virtual runner', () => {
  test('advances DG-Lab, YCY EMS and CUNZHI01 targets on one virtual clock without device dispatch', () => {
    const service = runner();
    const started = service.start(scene());

    assert.equal(started.status, 'running');
    assert.equal(started.dispatch, RUNNER_DISPATCH);
    assert.equal(started.executionReady, false);
    assert.equal(started.previewOnly, true);
    assert.equal(started.outputTargets.length, 3);

    let advanced = service.advanceTo(started.runId, 0, { leaseId: started.leaseId }).run;
    assert.equal(target(advanced, 'dg-1', 'electrical.pulse', 'A').valuePercent, 35);
    assert.equal(target(advanced, 'ycy-ems-1', 'electrical.pulse', 'B').valuePercent, 45);
    assert.equal(target(advanced, 'cunzhi-1', 'vibration.power', 'M').zero, true);

    advanced = service.advanceTo(started.runId, 250, { leaseId: started.leaseId }).run;
    assert.equal(target(advanced, 'cunzhi-1', 'vibration.power', 'M').active, true);
    assert.equal(target(advanced, 'cunzhi-1', 'vibration.power', 'M').valuePercent, 70);

    advanced = service.advanceTo(started.runId, 1000, { leaseId: started.leaseId }).run;
    assert.equal(target(advanced, 'dg-1', 'electrical.pulse', 'A').valuePercent, 35);
    assert.equal(target(advanced, 'ycy-ems-1', 'electrical.pulse', 'B').zero, true);
  });

  test('natural completion creates a final-zero acknowledgement for every output target', () => {
    const service = runner();
    const started = service.start(scene());
    const completed = service.advanceTo(started.runId, 3000, { leaseId: started.leaseId }).run;

    assert.equal(completed.status, 'completed');
    assert.equal(completed.reason, 'scene-duration-complete');
    assert.equal(completed.leaseActive, false);
    allZero(completed);
    assert.equal(completed.eventLog.some((event) => event.kind === 'scene-final-zero' && event.acknowledged), true);
  });

  test('explicit stop revokes the lease and fences late actions from restarting output', () => {
    const service = runner();
    const started = service.start(scene());
    service.advanceTo(started.runId, 250, { leaseId: started.leaseId });
    const stopped = service.stop(started.runId, 'user-stop', { leaseId: started.leaseId }).run;

    assert.equal(stopped.status, 'stopped');
    assert.equal(stopped.reason, 'user-stop');
    assert.equal(stopped.leaseActive, false);
    allZero(stopped);
    assert.equal(stopped.eventLog.some((event) => event.kind === 'scene-final-zero' && event.acknowledged), true);

    const late = service.advanceTo(started.runId, 1000, { leaseId: started.leaseId });
    assert.equal(late.stale, true);
    allZero(late.run);
    assert.equal(late.run.eventLog.some((event) => event.kind === 'advance-fenced'), true);
    assert.throws(
      () => service.stop(started.runId, 'wrong-lease', { leaseId: 'stale-lease' }),
      (error) => error.code === 'SCENE_V2_RUNNER_LEASE_MISMATCH',
    );
  });

  test('stop-scene disconnect zeros every target and blocks late scene actions', () => {
    const service = runner();
    const started = service.start(scene());
    service.advanceTo(started.runId, 250, { leaseId: started.leaseId });
    const disconnected = service.disconnectSlot(started.runId, 'dg-1', 'device-lost', { leaseId: started.leaseId }).run;

    assert.equal(disconnected.status, 'stopped');
    assert.deepEqual(disconnected.disconnectedSlots, ['dg-1']);
    allZero(disconnected);

    const late = service.advanceTo(started.runId, 1000, { leaseId: started.leaseId });
    assert.equal(late.stale, true);
    allZero(late.run);
    assert.equal(late.run.eventLog.some((event) => event.kind === 'slot-disconnect' && event.policy === 'stop-scene'), true);
  });

  test('allows overlapping output clips in virtual preview and keeps covered targets active', () => {
    const service = runner();
    const started = service.start(scene({
      totalDurationMs: 2600,
      tracks: [
        electricalTrack({ id: 'left', slotId: 'dg-1', channel: 'A', startMs: 0, durationMs: 1000 }),
        electricalTrack({ id: 'right', slotId: 'dg-1', channel: 'A', startMs: 900, durationMs: 1000, valuePercent: 65 }),
      ],
    }));
    const overlapped = service.advanceTo(started.runId, 1000, { leaseId: started.leaseId }).run;
    assert.equal(target(overlapped, 'dg-1', 'electrical.pulse', 'A').active, true);
    assert.equal(target(overlapped, 'dg-1', 'electrical.pulse', 'A').valuePercent, 65);
    assert.equal(overlapped.eventLog.some((event) => event.kind === 'target-zero-skipped-overlap'), true);

    const zeroed = service.advanceTo(started.runId, 1900, { leaseId: started.leaseId }).run;
    assert.equal(target(zeroed, 'dg-1', 'electrical.pulse', 'A').zero, true);
  });

  test('keeps interval ordering while rejecting actuator events outside clips and stale scene ids', () => {
    const service = runner();
    const unorderedButSeparate = service.start(scene({
      totalDurationMs: 2600,
      tracks: [
        electricalTrack({ id: 'later', slotId: 'dg-1', channel: 'A', startMs: 1200, durationMs: 1000 }),
        electricalTrack({ id: 'earlier', slotId: 'dg-1', channel: 'A', startMs: 0, durationMs: 1000 }),
      ],
    }));
    assert.equal(unorderedButSeparate.status, 'running');

    assert.throws(
      () => service.start(scene({
        tracks: [
          actuatorTrack({
            id: 'too-long',
            slotId: 'cunzhi-1',
            endpointId: 'vibration.power',
            channel: 'M',
            durationMs: 1000,
            clipDurationMs: 900,
          }),
        ],
        totalDurationMs: 2000,
      })),
      (error) => error.code === 'SCENE_V2_RUNNER_EVENT_OUTSIDE_CLIP',
    );
    assert.throws(
      () => service.start(scene(), { expectedSceneId: 'not-current' }),
      (error) => error.code === 'SCENE_V2_RUNNER_STALE_SCENE',
    );
    assert.throws(
      () => service.start(scene({
        tracks: [{
          id: 'bad-sensor',
          name: 'bad sensor',
          kind: 'sensor',
          slotId: 'cunzhi-1',
          endpointId: 'tiptoe.pressure',
          channel: 'pressure1',
          clips: [{
            id: 'bad',
            startMs: 0,
            durationMs: 1000,
            loopCount: 1,
            events: [{ atMs: 0, durationMs: 100, valuePercent: 1 }],
          }],
        }],
      })),
      (error) => error.code === 'SCENE_V2_SENSOR_TRACK_UNSCHEDULED',
    );
  });
});
