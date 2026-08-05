'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { afterEach, describe, test } = require('node:test');
const YAML = require('yaml');
const {
  SERVER_FILES,
  SILLYTAVERN_PORT,
  SILLYTAVERN_VERSION,
  UI_FILES,
  hashFiles,
  installPlugin,
  probeSillyTavernIdentity,
} = require('../../scripts/install-sillytavern-plugin');

const temporaryRoots = [];
afterEach(() => {
  for (const root of temporaryRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xiaonian-st-install-'));
  temporaryRoots.push(root);
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'SillyTavern', version: SILLYTAVERN_VERSION }));
  fs.writeFileSync(path.join(root, 'config.yaml'), 'port: 8001\nenableServerPlugins: false\n');
  return root;
}

describe('SillyTavern plugin installer', () => {
  test('copies only the canonical plugin source and preserves port 8001', () => {
    const sillyTavernDir = fixture();
    const sourceDir = path.resolve(__dirname, '..', '..', 'integrations', 'sillytavern');
    const result = installPlugin({ sillyTavernDir, sourceDir });
    assert.equal(result.ok, true);
    assert.equal(result.sillyTavernVersion, SILLYTAVERN_VERSION);
    const config = YAML.parse(fs.readFileSync(path.join(sillyTavernDir, 'config.yaml'), 'utf8'));
    assert.equal(config.port, 8001);
    assert.equal(config.enableServerPlugins, true);
    assert.deepEqual(result.serverHashes, hashFiles(sourceDir, SERVER_FILES));
    assert.deepEqual(result.uiHashes, hashFiles(path.join(sourceDir, 'ui'), UI_FILES));
    assert.equal(fs.existsSync(path.join(result.serverTarget, 'src', 'gatewayClient.js')), false);
  });

  test('pins the managed port and rejects a different SillyTavern version', () => {
    const sillyTavernDir = fixture();
    fs.writeFileSync(path.join(sillyTavernDir, 'config.yaml'), 'port: 9000\nenableServerPlugins: false\n');
    const sourceDir = path.resolve(__dirname, '..', '..', 'integrations', 'sillytavern');
    const result = installPlugin({ sillyTavernDir, sourceDir });
    assert.equal(result.config.port, SILLYTAVERN_PORT);
    assert.equal(YAML.parse(fs.readFileSync(path.join(sillyTavernDir, 'config.yaml'), 'utf8')).port, SILLYTAVERN_PORT);

    const wrongVersion = fixture();
    fs.writeFileSync(path.join(wrongVersion, 'package.json'), JSON.stringify({ name: 'SillyTavern', version: '1.17.0' }));
    assert.throws(() => installPlugin({ sillyTavernDir: wrongVersion, sourceDir }), /需要 SillyTavern 1\.18\.0/);
  });

  test('uses the CSRF endpoint to confirm a running SillyTavern identity', async () => {
    const accepted = await probeSillyTavernIdentity({
      fetchImpl: async (url) => {
        assert.equal(url, `http://127.0.0.1:${SILLYTAVERN_PORT}/csrf-token`);
        return new Response(JSON.stringify({ token: 'a'.repeat(64) }), { status: 200 });
      },
    });
    assert.equal(accepted, true);
    assert.equal(await probeSillyTavernIdentity({ fetchImpl: async () => new Response('<html>wrong app</html>', { status: 200 }) }), false);
    assert.equal(await probeSillyTavernIdentity({ fetchImpl: async () => { throw new Error('offline'); } }), false);
  });

  test('is idempotent and removes unmanaged files from its own target', () => {
    const sillyTavernDir = fixture();
    const sourceDir = path.resolve(__dirname, '..', '..', 'integrations', 'sillytavern');
    const first = installPlugin({ sillyTavernDir, sourceDir });
    fs.writeFileSync(path.join(first.serverTarget, 'obsolete.js'), 'old');
    const second = installPlugin({ sillyTavernDir, sourceDir });
    assert.equal(second.ok, true);
    assert.equal(fs.existsSync(path.join(second.serverTarget, 'obsolete.js')), false);
    assert.deepEqual(second.serverHashes, first.serverHashes);
  });

  test('rejects a non-SillyTavern directory without creating managed targets', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xiaonian-invalid-install-'));
    temporaryRoots.push(root);
    const sourceDir = path.resolve(__dirname, '..', '..', 'integrations', 'sillytavern');
    assert.throws(() => installPlugin({ sillyTavernDir: root, sourceDir }));
    assert.equal(fs.existsSync(path.join(root, 'plugins', 'st-iot-bridge')), false);
  });

  test('rejects a linked plugin parent that resolves outside SillyTavern', () => {
    const sillyTavernDir = fixture();
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'xiaonian-st-outside-'));
    temporaryRoots.push(outside);
    fs.symlinkSync(outside, path.join(sillyTavernDir, 'plugins'), 'junction');
    const sourceDir = path.resolve(__dirname, '..', '..', 'integrations', 'sillytavern');
    assert.throws(() => installPlugin({ sillyTavernDir, sourceDir }), /链接|之外/);
    assert.equal(fs.existsSync(path.join(outside, 'st-iot-bridge')), false);
  });

  test('a cleanup failure after commit preserves the verified new installation', () => {
    const sillyTavernDir = fixture();
    const oldTarget = path.join(sillyTavernDir, 'plugins', 'st-iot-bridge');
    fs.mkdirSync(oldTarget, { recursive: true });
    fs.writeFileSync(path.join(oldTarget, 'old-only.txt'), 'old');
    const sourceDir = path.resolve(__dirname, '..', '..', 'integrations', 'sillytavern');
    const originalRmSync = fs.rmSync;
    let injected = false;
    fs.rmSync = (target, options) => {
      if (!injected && String(target).includes('.xiaonian-plugin-install-')) {
        injected = true;
        throw Object.assign(new Error('injected cleanup failure'), { code: 'EACCES' });
      }
      return originalRmSync(target, options);
    };
    try {
      assert.throws(
        () => installPlugin({ sillyTavernDir, sourceDir }),
        (error) => error.code === 'INSTALL_CLEANUP_FAILED' && error.installationApplied === true,
      );
    } finally {
      fs.rmSync = originalRmSync;
    }
    assert.equal(fs.existsSync(path.join(oldTarget, 'old-only.txt')), false);
    assert.equal(fs.readFileSync(path.join(oldTarget, 'index.js'), 'utf8'), fs.readFileSync(path.join(sourceDir, 'index.js'), 'utf8'));
  });
});
