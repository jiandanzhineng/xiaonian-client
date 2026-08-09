'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, test } = require('node:test');
const {
  ACTIVATION_QUEUE_LIMIT,
  MAIN_NAVIGATION_TARGETS,
  activationTargetFromArgv,
  createActivationQueue,
  normalizeMainNavigationTarget,
  parseProtocolActivationUrl,
} = require('../../electron/protocolActivation');

describe('installed-client activation grammar', () => {
  test('declares the packaged xiaonian protocol without command parameters', () => {
    const packageJson = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'package.json'), 'utf8'));
    const lifecycleSource = fs.readFileSync(path.join(__dirname, '..', '..', 'electron', 'lifecycle.js'), 'utf8');
    assert.deepEqual(packageJson.build.protocols, [{
      name: 'XiaoNian workspace',
      schemes: ['xiaonian'],
    }]);
    assert.match(lifecycleSource, /app\.setAsDefaultProtocolClient\(PROTOCOL_SCHEME\)/);
    assert.doesNotMatch(lifecycleSource, /setAsDefaultProtocolClient\(PROTOCOL_SCHEME\s*,/);
  });

  test('maps only the three exact public URLs to fixed waveform targets', () => {
    for (const source of ['library', 'ycy', 'dglab']) {
      assert.equal(
        parseProtocolActivationUrl(`xiaonian://open/workspace?source=${source}`),
        MAIN_NAVIGATION_TARGETS[`workspace.waveform.${source}`],
      );
    }
  });

  test('rejects ambiguous, encoded, privileged and command-shaped URLs', () => {
    const rejected = [
      null,
      '',
      ' xiaonian://open/workspace?source=ycy',
      'XIAONIAN://open/workspace?source=ycy',
      'xiaonian:open/workspace?source=ycy',
      'xiaonian://open/workspace',
      'xiaonian://open/workspace/',
      'xiaonian://open/workspace?source=unknown',
      'xiaonian://open/workspace?source=ycy&source=dglab',
      'xiaonian://open/workspace?source=ycy&deviceId=device-1',
      'xiaonian://open/workspace?source=ycy#output=100',
      'xiaonian://user:secret@open/workspace?source=ycy',
      'xiaonian://open:5280/workspace?source=ycy',
      'xiaonian://open/%77orkspace?source=ycy',
      'xiaonian://open/workspace?%73ource=ycy',
      'xiaonian://open/control?command=stop',
      `xiaonian://open/workspace?source=${'y'.repeat(600)}`,
    ];
    for (const value of rejected) assert.equal(parseProtocolActivationUrl(value), null, String(value));
  });

  test('accepts one protocol argument and rejects duplicate or malformed activation arguments', () => {
    assert.equal(
      activationTargetFromArgv(['XiaoNian.exe', '--flag', 'xiaonian://open/workspace?source=dglab']),
      MAIN_NAVIGATION_TARGETS['workspace.waveform.dglab'],
    );
    assert.equal(activationTargetFromArgv(['XiaoNian.exe', '--flag']), null);
    assert.equal(activationTargetFromArgv(['XiaoNian.exe', 'XIAONIAN://open/workspace?source=dglab']), null);
    assert.equal(activationTargetFromArgv([
      'XiaoNian.exe',
      'xiaonian://open/workspace?source=ycy',
      'xiaonian://open/workspace?source=dglab',
    ]), null);
    assert.equal(activationTargetFromArgv('xiaonian://open/workspace?source=ycy'), null);
  });

  test('normalizes only the exact internal navigation contract', () => {
    assert.equal(
      normalizeMainNavigationTarget({ view: 'workspace', section: 'waveform', source: 'library' }),
      MAIN_NAVIGATION_TARGETS['workspace.waveform.library'],
    );
    assert.equal(normalizeMainNavigationTarget({ view: 'workspace', section: 'waveform', source: 'ycy', deviceId: 'device-1' }), null);
    assert.equal(normalizeMainNavigationTarget({ view: 'devices', section: 'waveform', source: 'ycy' }), null);
    assert.equal(normalizeMainNavigationTarget(['workspace', 'ycy']), null);
  });

  test('bounds pending navigation and drops the oldest target on overflow', () => {
    const queue = createActivationQueue(2);
    assert.deepEqual(queue.enqueue(MAIN_NAVIGATION_TARGETS['workspace.waveform.library']), { accepted: true, dropped: false, size: 1 });
    assert.deepEqual(queue.enqueue(MAIN_NAVIGATION_TARGETS['workspace.waveform.ycy']), { accepted: true, dropped: false, size: 2 });
    assert.deepEqual(queue.enqueue(MAIN_NAVIGATION_TARGETS['workspace.waveform.dglab']), { accepted: true, dropped: true, size: 2 });
    assert.deepEqual(queue.enqueue({ view: 'workspace', section: 'waveform', source: 'dglab', output: 100 }), { accepted: false, dropped: false, size: 2 });
    assert.equal(queue.size(), 2);
    assert.deepEqual(queue.drain(), [
      MAIN_NAVIGATION_TARGETS['workspace.waveform.ycy'],
      MAIN_NAVIGATION_TARGETS['workspace.waveform.dglab'],
    ]);
    assert.deepEqual(queue.drain(), []);
    assert.equal(ACTIVATION_QUEUE_LIMIT, 8);
  });
});
