import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  createWaveformPresentation,
  filterWaveformsByBodyPart,
} from '../../frontend/src/waveformPresentation.mjs';

describe('waveform presentation', () => {
  test('builds the original WaveformStudio chart geometry and derived metrics', () => {
    const result = createWaveformPresentation({
      samples: [0, 50, 100, 50, 0],
      playback: { durationMs: 1850 },
    });

    assert.equal(result.linePath, 'M8,100 L84,58 L160,16 L236,58 L312,100');
    assert.equal(result.areaPath, `${result.linePath} L312,104 L8,104 Z`);
    assert.deepEqual(result.metrics, {
      max: 100,
      mean: 40,
      movement: 50,
      peakCount: 1,
      duration: '1.9s',
    });
    assert.equal(result.buckets.length, 12);
    assert.ok(result.buckets.every((bucket) => Number.isFinite(bucket) && bucket >= 0 && bucket <= 10));
  });

  test('uses bounded backend features and first twelve mini-wave buckets', () => {
    const result = createWaveformPresentation({
      samples: [-20, '25', 200],
      features: {
        max: 120,
        mean: '12.34',
        movement: -5,
        peakCount: 4.8,
        buckets: [0, 2.25, Number.NaN, -1, 12, 4, 5, 6, 7, 8, 9, 10, 3],
      },
      durationMs: 500,
    });

    assert.deepEqual(result.metrics, {
      max: 100,
      mean: 12.3,
      movement: 0,
      peakCount: 5,
      duration: '0.5s',
    });
    assert.deepEqual(result.buckets, [0, 2.3, 0, 0, 10, 4, 5, 6, 7, 8, 9, 10]);
    assert.equal(result.linePath, 'M8,100 L160,79 L312,16');
  });

  test('degenerate input has empty paths and never leaks non-finite values', () => {
    const result = createWaveformPresentation({
      samples: [null, '', false, Number.NaN, Number.POSITIVE_INFINITY, {}, []],
      features: {
        max: Number.POSITIVE_INFINITY,
        mean: Number.NaN,
        movement: 'not-a-number',
        peakCount: Number.NEGATIVE_INFINITY,
        buckets: [Number.NaN, Number.POSITIVE_INFINITY],
      },
      playback: { durationMs: Number.POSITIVE_INFINITY },
    });

    assert.deepEqual(result, {
      linePath: '',
      areaPath: '',
      metrics: { max: 0, mean: 0, movement: 0, peakCount: 0, duration: '0s' },
      buckets: [],
    });
    assert.doesNotMatch(JSON.stringify(result), /NaN|Infinity/);
    assert.deepEqual(createWaveformPresentation(null), result);
  });

  test('filters both legacy and normalized body-part fields without mutation', () => {
    const legacy = { id: 'legacy', bodyParts: [' Arm ', '腰部'] };
    const normalized = { id: 'normalized', labels: { bodyParts: ['arm', '腿部'] } };
    const other = { id: 'other', bodyParts: ['腹部'], labels: { bodyParts: ['手臂'] } };
    const rows = [legacy, normalized, other, null];

    assert.deepEqual(filterWaveformsByBodyPart(rows, ' ARM '), [legacy, normalized]);
    assert.deepEqual(filterWaveformsByBodyPart(rows, '手臂'), [other]);
    const unfiltered = filterWaveformsByBodyPart(rows, '  ');
    assert.deepEqual(unfiltered, rows);
    assert.notEqual(unfiltered, rows);
    assert.deepEqual(filterWaveformsByBodyPart(null, '手臂'), []);
    assert.deepEqual(rows, [legacy, normalized, other, null]);
  });
});
