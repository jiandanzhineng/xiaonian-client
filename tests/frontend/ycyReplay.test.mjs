import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  formatYcyReplayDuration,
  parseYcyRecordingImport,
  summarizeYcyReplayPlan,
  ycyRecordingLocalSummary,
  ycyReplayCapabilities,
} from '../../frontend/src/ycyReplay.mjs';

describe('YCY replay presentation helpers', () => {
  test('parses object, envelope and event-array recording imports', () => {
    const object = parseYcyRecordingImport('{"name":"demo","events":[{"atMs":0,"speedRaw":1},{"atMs":100,"speedRaw":0}]}');
    assert.equal(object.name, 'demo');
    const envelope = parseYcyRecordingImport({ recording: { steps: [{ atMs: 0, mode: 2 }, { atMs: 300, mode: 0 }] } });
    assert.equal(envelope.steps.length, 2);
    const array = parseYcyRecordingImport([{ atMs: 0, speedRaw: 2 }, { atMs: 100, speedRaw: 0 }]);
    assert.equal(array.events.length, 2);
  });

  test('rejects malformed recording previews before sending them to the backend', () => {
    assert.throws(() => parseYcyRecordingImport('not-json'), SyntaxError);
    assert.throws(() => parseYcyRecordingImport('{"events":[{"atMs":0,"speedRaw":1}]}'), /至少需要 2 个事件/);
    assert.throws(() => parseYcyRecordingImport('[]'), /至少需要 2 个事件/);
  });

  test('summarizes local recordings and backend replay plans without exposing protocol internals', () => {
    const local = ycyRecordingLocalSummary({
      name: '短回放',
      channels: ['A'],
      events: [{ atMs: 0, speedRaw: 8 }, { atMs: 1200, channel: 'B', speedRaw: 0 }],
    });
    assert.deepEqual(local.channels, ['A', 'B']);
    assert.equal(local.durationLabel, '1.2 秒');

    const plan = summarizeYcyReplayPlan({
      actionCount: 3,
      durationMs: 1850,
      requiresUserPreview: true,
      actions: [
        { capability: 'ycy.speed', channel: 'A' },
        { capability: 'ycy.mode', channel: 'B' },
      ],
    });
    assert.deepEqual(plan.capabilityLabels, ['速度', '模式']);
    assert.equal(plan.durationLabel, '1.9 秒');
    assert.equal(plan.requiresPreview, true);
    assert.deepEqual(ycyReplayCapabilities({ actions: [{ capability: 'dglab.pulse' }] }), ['ycy.speed']);
    assert.equal(formatYcyReplayDuration(60_000), '1 分');
  });
});
