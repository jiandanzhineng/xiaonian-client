'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const {
  DEVICE_PROFILE_CATALOG,
  SCENE_PROJECT_V2_VERSION,
  normalizeSceneProjectV2,
} = require('../services/sceneProjectV2Schema');

function electricalTrack({ id, slotId, channel, startMs = 0, durationMs = 1000, loopCount = 1, endpointId = 'electrical.pulse' }) {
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
        { atMs: 0, valuePercent: 0, frequencyHz: 25, pulseWidthUs: 50 },
        { atMs: Math.max(1, durationMs - 100), valuePercent: 40, frequencyHz: 35, pulseWidthUs: 60 },
      ],
    }],
  };
}

function actuatorTrack({ id, slotId, endpointId, channel, state = 'forward', valuePercent = 40, durationMs = 1000, loopCount = 1 }) {
  const event = endpointId.startsWith('pump.')
    ? { atMs: 0, durationMs, state }
    : { atMs: 0, durationMs, valuePercent };
  return {
    id,
    name: id,
    kind: 'actuator',
    slotId,
    endpointId,
    ...(channel ? { channel } : {}),
    clips: [{
      id: `${id}-clip`,
      startMs: 0,
      durationMs,
      loopCount,
      events: [event],
    }],
  };
}

function baseScene(overrides = {}) {
  return {
    version: SCENE_PROJECT_V2_VERSION,
    name: '三设备联动场景',
    totalDurationMs: 90_000,
    countdown: { enabled: true, label: '本场景剩余', totalMs: 90_000 },
    deviceSlots: [
      { id: 'dg-host-1', label: 'DG-Lab 主机 1', profileId: 'dglab.coyote.v3', role: 'electrical-host', instanceIndex: 1 },
      { id: 'ycy-enema-1', label: 'YCY 灌肠机一代 1', profileId: 'ycy.enema.v1', role: 'enema', instanceIndex: 1 },
      { id: 'cunzhi-1', label: 'CUNZHI01 1', profileId: 'cunzhi01.v1', role: 'hybrid', instanceIndex: 1 },
    ],
    tracks: [
      electricalTrack({ id: 'dg-a', slotId: 'dg-host-1', channel: 'A', durationMs: 8000, loopCount: 3 }),
      electricalTrack({ id: 'dg-b', slotId: 'dg-host-1', channel: 'B', durationMs: 6000, loopCount: 2 }),
      actuatorTrack({ id: 'enema-pump', slotId: 'ycy-enema-1', endpointId: 'pump.peristaltic', state: 'reverse', durationMs: 12_000 }),
      electricalTrack({ id: 'cunzhi-e', slotId: 'cunzhi-1', endpointId: 'electrical.envelope', channel: 'E', durationMs: 5000, loopCount: 4 }),
      actuatorTrack({ id: 'cunzhi-m', slotId: 'cunzhi-1', endpointId: 'vibration.power', channel: 'M', durationMs: 7000 }),
    ],
    policies: {
      disconnect: 'stop-scene',
      sampling: { mode: 'manual-toggle-ignored', activeLatency: 'fastest', idlePower: 'sleepy' },
    },
    ...overrides,
  };
}

describe('scene project v2 schema', () => {
  test('models one DG-Lab host, one arbitrary YCY device and one CUNZHI01 on one countdown clock', () => {
    const scene = normalizeSceneProjectV2(baseScene());

    assert.equal(scene.version, SCENE_PROJECT_V2_VERSION);
    assert.equal(scene.totalDurationMs, 90_000);
    assert.equal(scene.countdown.totalMs, 90_000);
    assert.equal(scene.previewOnly, true);
    assert.equal(scene.executionReady, false);
    assert.equal(scene.dispatch, 'scene-contract-only-no-device-write');
    assert.deepEqual(scene.deviceInstanceBindings.map((binding) => binding.profileId), [
      'dglab.coyote.v3',
      'ycy.enema.v1',
      'cunzhi01.v1',
    ]);
    assert.equal(scene.tracks.find((track) => track.id === 'dg-a').clips[0].loopDurationMs, 24_000);
    assert.equal(scene.tracks.find((track) => track.id === 'dg-b').clips[0].loopDurationMs, 12_000);
    assert.deepEqual(scene.outputTargets.map((target) => `${target.slotId}:${target.endpointId}:${target.channel || 'unit'}`).sort(), [
      'cunzhi-1:electrical.envelope:E',
      'cunzhi-1:vibration.power:M',
      'dg-host-1:electrical.pulse:A',
      'dg-host-1:electrical.pulse:B',
      'ycy-enema-1:pump.peristaltic:unit',
    ]);
    assert.equal(scene.barriers[0].kind, 'scene-final-zero');
    assert.equal(scene.barriers[0].logicalAtMs, 90_000);
    assert.equal(scene.barriers[0].outputTargets.length, 5);
    assert.equal(scene.policies.sampling.mode, 'automatic-active-lowest-safe-idle-backoff');
    assert.equal(scene.policies.sampling.userFacingToggle, false);
    assert.doesNotMatch(JSON.stringify(scene), /deviceId|targetId|clientId|bluetoothAddress|bleAddress|apiKey|token/i);
  });

  test('supports multiple concrete instances of the same brand and profile without role fan-out', () => {
    const scene = normalizeSceneProjectV2({
      version: SCENE_PROJECT_V2_VERSION,
      name: '多主机场景',
      totalDurationMs: 20_000,
      deviceSlots: [
        { id: 'dg-1', profileId: 'dglab.coyote.v3', role: 'electrical-host', instanceIndex: 1 },
        { id: 'dg-2', profileId: 'dglab.coyote.v3', role: 'electrical-host', instanceIndex: 2 },
        { id: 'ycy-ems-1', profileId: 'ycy.ems.v2', role: 'electrical-host', instanceIndex: 1 },
        { id: 'ycy-ems-2', profileId: 'ycy.ems.v2', role: 'electrical-host', instanceIndex: 2 },
      ],
      tracks: [
        electricalTrack({ id: 'dg-1-a', slotId: 'dg-1', channel: 'A' }),
        electricalTrack({ id: 'dg-1-b', slotId: 'dg-1', channel: 'B' }),
        electricalTrack({ id: 'dg-2-a', slotId: 'dg-2', channel: 'A' }),
        electricalTrack({ id: 'dg-2-b', slotId: 'dg-2', channel: 'B' }),
        electricalTrack({ id: 'ycy-1-a', slotId: 'ycy-ems-1', channel: 'A' }),
        electricalTrack({ id: 'ycy-1-b', slotId: 'ycy-ems-1', channel: 'B' }),
        electricalTrack({ id: 'ycy-2-a', slotId: 'ycy-ems-2', channel: 'A' }),
        electricalTrack({ id: 'ycy-2-b', slotId: 'ycy-ems-2', channel: 'B' }),
      ],
    });

    assert.equal(scene.deviceInstanceBindings.filter((binding) => binding.profileId === 'dglab.coyote.v3').length, 2);
    assert.equal(scene.deviceInstanceBindings.filter((binding) => binding.profileId === 'ycy.ems.v2').length, 2);
    assert.equal(new Set(scene.deviceInstanceBindings.map((binding) => binding.localInstanceId)).size, 4);
    assert.equal(new Set(scene.outputTargets.map((target) => target.targetKey)).size, 8);
    assert.deepEqual(scene.outputTargets.filter((target) => target.slotId === 'dg-1').map((target) => target.channel), ['A', 'B']);
    assert.deepEqual(scene.outputTargets.filter((target) => target.slotId === 'ycy-ems-2').map((target) => target.channel), ['A', 'B']);

    assert.throws(
      () => normalizeSceneProjectV2({
        version: SCENE_PROJECT_V2_VERSION,
        name: '重复设备编号',
        deviceSlots: [
          { id: 'dg-alpha', profileId: 'dglab.coyote.v3', role: 'electrical-host', instanceIndex: 1 },
          { id: 'dg-beta', profileId: 'dglab.coyote.v3', role: 'electrical-host', instanceIndex: 1 },
        ],
        tracks: [electricalTrack({ id: 'dg-alpha-a', slotId: 'dg-alpha', channel: 'A' })],
      }),
      (error) => error.code === 'SCENE_V2_DUPLICATE_LOCAL_INSTANCE',
    );
  });

  test('keeps the visible DG-Lab V4 draft profile aligned with the v2 scene contract', () => {
    const scene = normalizeSceneProjectV2({
      version: SCENE_PROJECT_V2_VERSION,
      name: '当前可见 DG-Lab V4 草稿',
      totalDurationMs: 10_000,
      deviceSlots: [
        { id: 'dg-v4-1', label: 'DG-Lab V4 #1', profileId: 'dglab.coyote.v4', role: 'electrical-host', instanceIndex: 1 },
      ],
      tracks: [
        electricalTrack({ id: 'dg-v4-a', slotId: 'dg-v4-1', channel: 'A' }),
        electricalTrack({ id: 'dg-v4-b', slotId: 'dg-v4-1', channel: 'B' }),
      ],
    });

    assert.deepEqual(scene.outputTargets.map((target) => target.channel), ['A', 'B']);
    assert.equal(scene.deviceInstanceBindings[0].profileId, 'dglab.coyote.v4');
    assert.equal(scene.executionReady, false);
  });

  test('keeps generation-specific YCY capabilities honest instead of showing unsupported controls', () => {
    assert.equal(Object.hasOwn(DEVICE_PROFILE_CATALOG['ycy.enema.v1'].outputs, 'pump.air'), false);
    assert.equal(Object.hasOwn(DEVICE_PROFILE_CATALOG['ycy.enema.v1'].sensors, 'water.temperature'), false);
    assert.equal(Object.hasOwn(DEVICE_PROFILE_CATALOG['ycy.cup.v1'].outputs, 'cup.rotation'), false);
    assert.deepEqual(Object.keys(DEVICE_PROFILE_CATALOG['ycy.ems.v2'].sensors).sort(), ['motion.imu', 'step.count']);
    assert.equal(Object.hasOwn(DEVICE_PROFILE_CATALOG['ycy.ems.v2'].outputs, 'feedback.motor'), true);
    assert.throws(
      () => normalizeSceneProjectV2(baseScene({
        tracks: [
          actuatorTrack({ id: 'bad-air', slotId: 'ycy-enema-1', endpointId: 'pump.air', durationMs: 1000 }),
        ],
      })),
      (error) => error.code === 'SCENE_V2_ENDPOINT_UNSUPPORTED',
    );

    const candidate = normalizeSceneProjectV2({
      version: SCENE_PROJECT_V2_VERSION,
      name: '候选二代灌肠机预览',
      totalDurationMs: 10_000,
      deviceSlots: [{ id: 'enema-2', profileId: 'ycy.enema.v2.candidate', role: 'enema', instanceIndex: 1 }],
      tracks: [actuatorTrack({ id: 'candidate-air', slotId: 'enema-2', endpointId: 'pump.air', durationMs: 1000 })],
    });
    assert.equal(candidate.executionReady, false);
    assert.equal(candidate.diagnostics.some((item) => item.code === 'SCENE_V2_PROFILE_EVIDENCE_BLOCKED'), true);

    const candidateCup = normalizeSceneProjectV2({
      version: SCENE_PROJECT_V2_VERSION,
      name: '候选三代飞机杯预览',
      totalDurationMs: 10_000,
      deviceSlots: [{ id: 'cup-3', profileId: 'ycy.cup.v3.candidate', role: 'cup', instanceIndex: 1 }],
      tracks: [actuatorTrack({ id: 'candidate-suction', slotId: 'cup-3', endpointId: 'cup.suction', channel: 'B', durationMs: 1000 })],
    });
    assert.equal(candidateCup.executionReady, false);
    assert.equal(candidateCup.diagnostics.some((item) => item.code === 'SCENE_V2_PROFILE_EVIDENCE_BLOCKED'), true);
  });

  test('keeps CUNZHI01 outputs, pressure and tiptoe sensing separate', () => {
    const scene = normalizeSceneProjectV2(baseScene());
    const binding = scene.deviceInstanceBindings.find((item) => item.profileId === 'cunzhi01.v1');

    assert.deepEqual(binding.outputEndpointIds.sort(), ['electrical.envelope', 'vibration.power']);
    assert.deepEqual(binding.sensorEndpointIds.sort(), ['firmware.game-mode', 'pressure.kegel', 'tiptoe.pressure']);
    assert.equal(scene.tracks.find((track) => track.id === 'cunzhi-e').endpointId, 'electrical.envelope');
    assert.equal(scene.tracks.find((track) => track.id === 'cunzhi-m').endpointId, 'vibration.power');
    assert.equal(scene.outputTargets.some((target) => target.endpointId === 'pressure.kegel'), false);
    assert.equal(scene.outputTargets.some((target) => target.endpointId === 'tiptoe.pressure'), false);
    assert.throws(
      () => normalizeSceneProjectV2(baseScene({
        tracks: [
          ...baseScene().tracks,
          {
            id: 'bad-tiptoe-schedule',
            name: '错误的踮脚排程',
            kind: 'sensor',
            slotId: 'cunzhi-1',
            endpointId: 'tiptoe.pressure',
            channel: 'pressure1',
            clips: [{
              id: 'bad-tiptoe-clip',
              startMs: 0,
              durationMs: 1000,
              loopCount: 1,
              events: [{ atMs: 0, durationMs: 1000, valuePercent: 10 }],
            }],
          },
        ],
      })),
      (error) => error.code === 'SCENE_V2_SENSOR_TRACK_UNSCHEDULED',
    );
  });

  test('rejects old profile-only fan-out fields, physical identifiers and executable/remote text', () => {
    assert.throws(
      () => normalizeSceneProjectV2({
        ...baseScene(),
        electricalTargets: ['dglab.coyote.v3'],
      }),
      (error) => error.code === 'SCENE_V2_FIELD_UNSUPPORTED',
    );
    assert.throws(
      () => normalizeSceneProjectV2({
        ...baseScene(),
        tracks: [{ ...baseScene().tracks[0], profileId: 'dglab.coyote.v3' }],
      }),
      (error) => error.code === 'SCENE_V2_TRACK_FIELD_UNSUPPORTED',
    );
    assert.throws(
      () => normalizeSceneProjectV2({ ...baseScene(), deviceId: 'physical-target' }),
      (error) => error.code === 'SCENE_V2_SECRET_FIELD_REJECTED',
    );
    assert.throws(
      () => normalizeSceneProjectV2({ ...baseScene(), name: 'https://example.test/remote-scene' }),
      (error) => error.code === 'SCENE_V2_ENDPOINT_REJECTED',
    );
    assert.throws(
      () => normalizeSceneProjectV2({ ...baseScene(), name: 'invokeCapability("shock")' }),
      (error) => error.code === 'SCENE_V2_EXECUTABLE_REJECTED',
    );
  });
});
