import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createWaveformDraftPayload, parseWaveformImport } from '../../frontend/src/waveformEditor.mjs';

describe('waveform editor inputs', () => {
  test('normalizes bounded draft settings', () => {
    assert.deepEqual(createWaveformDraftPayload({ prompt: '  double pulse  ', name: '  demo  ', intensity: 999, points: 2 }), {
      prompt: 'double pulse',
      name: 'demo',
      intensity: 60,
      points: 8,
    });
    assert.throws(() => createWaveformDraftPayload({ prompt: '   ' }), /请输入波形描述/);
  });

  test('accepts one waveform, an array or an export envelope', () => {
    assert.equal(parseWaveformImport('{"name":"one","samples":[0,20]}').waveforms[0].name, 'one');
    assert.equal(parseWaveformImport('[{"samples":[0,10]}]').waveforms.length, 1);
    assert.equal(parseWaveformImport('{"waveforms":[{"samples":[0,10]},{"samples":[10,0]}]}').waveforms.length, 2);
    assert.throws(() => parseWaveformImport('{bad json'), /JSON 格式无效/);
    assert.throws(() => parseWaveformImport('[]'), /对象或对象数组/);
  });
});
