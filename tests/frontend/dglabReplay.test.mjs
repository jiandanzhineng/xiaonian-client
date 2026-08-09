import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  dglabPulseLocalSummary,
  dglabReplayCapabilities,
  formatDglabReplayDuration,
  parseDglabPulseImport,
  summarizeDglabReplayPlan,
} from '../../frontend/src/dglabReplay.mjs';

describe('DG-Lab replay presentation helpers', () => {
  test('parses object, envelope and sample-array pulse imports', () => {
    const object = parseDglabPulseImport('{"name":"pulse","channel":"A","frames":[{"frequency":25,"intensity":15}]}');
    assert.equal(object.name, 'pulse');
    const envelope = parseDglabPulseImport({ pulse: { channel: 'B', samples: [0, 20, 0], frequency: 40 } });
    assert.deepEqual(envelope.samples, [0, 20, 0]);
    const array = parseDglabPulseImport([0, 16, 0]);
    assert.deepEqual(array.samples, [0, 16, 0]);
  });

  test('rejects malformed local previews before sending them to the backend', () => {
    assert.throws(() => parseDglabPulseImport('not-json'), SyntaxError);
    assert.throws(() => parseDglabPulseImport('{"frames":[]}'), /至少需要 1 个 frame/);
    assert.throws(() => parseDglabPulseImport('{"samples":[12]}'), /至少需要 2 个采样/);
    assert.throws(() => parseDglabPulseImport('{"targetDeviceId":"secret","frames":[{"frequency":25,"intensity":10}]}'), /不支持的字段/);
    assert.throws(() => parseDglabPulseImport('{"pulse":{"frames":[{"frequency":25,"intensity":10}]},"targetDeviceId":"secret"}'), /不支持的字段/);
  });

  test('summarizes local pulses and backend replay plans without exposing protocol internals', () => {
    const local = dglabPulseLocalSummary({
      name: '短 pulse',
      channel: 'B',
      durationMs: 1200,
      frames: [{ frequency: 25, intensity: 12 }, { frequency: 60, intensity: 0 }],
    });
    assert.equal(local.channel, 'B');
    assert.equal(local.frameCount, 2);
    assert.equal(local.frequencyLabel, '25-60 Hz');
    assert.equal(local.frameIntervalLabel, '600 ms/帧');
    assert.equal(local.amplitudeLabel, '0-12');
    assert.equal(local.durationLabel, '1.2 秒');

    const tupleFrames = dglabPulseLocalSummary({
      durationMs: 120,
      frames: [[10, 20], [120, 80]],
    });
    assert.equal(tupleFrames.frequencyLabel, '10-120 Hz');
    assert.equal(tupleFrames.frameIntervalLabel, '60 ms/帧');
    assert.equal(tupleFrames.amplitudeLabel, '20-80');
    assert.equal(tupleFrames.durationLabel, '0.1 秒');

    const malformedFrame = dglabPulseLocalSummary({ durationMs: 'invalid', frames: [{ frequency: 'invalid' }] });
    assert.equal(malformedFrame.frequencyLabel, '待校验 Hz');
    assert.equal(malformedFrame.frameIntervalLabel, '待校验 ms/帧');
    assert.equal(malformedFrame.amplitudeLabel, '待校验');
    assert.equal(malformedFrame.durationLabel, '待校验');

    const plan = summarizeDglabReplayPlan({
      actionCount: 2,
      frameCount: 3,
      durationMs: 1850,
      requiresUserPreview: true,
      actions: [
        { capability: 'dglab.pulse', channel: 'A' },
        { capability: 'dglab.clear', channel: 'A' },
      ],
    });
    assert.deepEqual(plan.capabilityLabels, ['Pulse']);
    assert.equal(plan.durationLabel, '1.9 秒');
    assert.equal(plan.requiresPreview, true);
    assert.deepEqual(dglabReplayCapabilities({ actions: [{ capability: 'ycy.speed' }] }), ['dglab.pulse']);
    assert.equal(formatDglabReplayDuration(60_000), '1 分');
    assert.doesNotMatch(JSON.stringify(plan), /targetDeviceId|token|secret/i);
  });
});
