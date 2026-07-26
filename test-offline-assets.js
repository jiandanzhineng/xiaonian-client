#!/usr/bin/env node

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  createOfflineAssetManifest,
  sha256File,
  verifyOfflineAssetManifest,
} = require('./scripts/offline-assets');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-offline-assets-test-'));
const sourceRoot = path.join(tempDir, 'source');
const assetsRoot = path.join(tempDir, 'assets');
const key = `${process.platform}-${process.arch}`;

function write(relative, content = relative) {
  const destination = path.join(assetsRoot, relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, content);
  return destination;
}

function writeSource(relative, content) {
  const destination = path.join(sourceRoot, relative);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, content);
  return destination;
}

function writeJson(relative, value) {
  writeSource(relative, `${JSON.stringify(value, null, 2)}\n`);
}

async function createFixture() {
  for (const relative of [
    'package-lock.json',
    'integrations/control-panel/package-lock.json',
    'integrations/control-panel/backend/package-lock.json',
    'integrations/control-panel/frontend/package-lock.json',
  ]) writeSource(relative, JSON.stringify({ name: relative, lockfileVersion: 3 }));

  const stFile = write('SillyTavern-1.18.0.zip', 'sillytavern archive');
  const nodeFile = write('node-v22.23.0-test.tar.gz', 'node archive');
  const electronName = 'electron-v39.0.0-test.zip';
  const electronFile = write(`electron-cache/${key}/${electronName}`, 'electron archive');
  write(`npm-cache/${key}/_cacache/content-v2/sha512/aa/content`, 'content');
  write(`npm-cache/${key}/_cacache/index-v5/aa/index`, 'index');
  write(`python-wheels/${key}/bleak-1.1.1-py3-none-any.whl`, 'wheel');
  for (const id of ['plugin', 'sillytavern', 'control-panel', 'control-backend', 'control-frontend']) {
    write(`metadata/sbom/${id}.cdx.json`, JSON.stringify({ bomFormat: 'CycloneDX', specVersion: '1.6' }));
  }
  write('metadata/THIRD_PARTY_LICENSES.json', JSON.stringify({ packages: [{ name: 'fixture', version: '1.0.0', license: 'MIT' }] }));

  writeJson('scripts/sillytavern-release.json', {
    version: '1.18.0',
    archiveFile: path.basename(stFile),
    archiveRoot: 'SillyTavern-1.18.0',
    sha256: await sha256File(stFile),
    downloadUrls: ['https://example.com/st.zip'],
  });
  writeJson('scripts/node-runtime-release.json', {
    version: '22.23.0',
    artifacts: { [key]: { file: path.basename(nodeFile), sha256: await sha256File(nodeFile) } },
  });
  writeJson('scripts/electron-runtime-release.json', {
    version: '39.0.0',
    artifacts: { [key]: { file: electronName, sha256: await sha256File(electronFile), downloadUrls: ['https://example.com/electron.zip'] } },
  });
}

async function rebuildManifest() {
  fs.rmSync(path.join(assetsRoot, 'offline-assets.json'), { force: true });
  return createOfflineAssetManifest({
    assetsRoot,
    sourceRoot,
    createdAt: '2026-07-27T00:00:00.000Z',
    sourceCommit: 'fixture',
  });
}

async function main() {
  await createFixture();
  const manifest = await rebuildManifest();
  assert.strictEqual(manifest.platformKey, key);
  const valid = await verifyOfflineAssetManifest({ assetsRoot, sourceRoot });
  assert.strictEqual(valid.ok, true);
  assert.strictEqual(valid.wheelCount, 1);

  fs.appendFileSync(path.join(assetsRoot, 'SillyTavern-1.18.0.zip'), 'tampered');
  await assert.rejects(
    verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
    /size mismatch|hash mismatch/,
  );
  fs.writeFileSync(path.join(assetsRoot, 'SillyTavern-1.18.0.zip'), 'sillytavern archive');
  await rebuildManifest();

  write('unexpected.bin', 'unexpected');
  await assert.rejects(
    verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
    /file set mismatch/,
  );
  fs.rmSync(path.join(assetsRoot, 'unexpected.bin'));

  const wheel = path.join(assetsRoot, `python-wheels/${key}/bleak-1.1.1-py3-none-any.whl`);
  fs.rmSync(wheel);
  await assert.rejects(
    verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
    /file set mismatch/,
  );
  write(`python-wheels/${key}/bleak-1.1.1-py3-none-any.whl`, 'wheel');
  await rebuildManifest();

  writeSource('package-lock.json', JSON.stringify({ name: 'changed-lock', lockfileVersion: 3 }));
  await assert.rejects(
    verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
    /different package locks/,
  );
  writeSource('package-lock.json', JSON.stringify({ name: 'package-lock.json', lockfileVersion: 3 }));

  const backendLock = path.join(sourceRoot, 'integrations/control-panel/backend/package-lock.json');
  fs.writeFileSync(backendLock, JSON.stringify({ lockfileVersion: 3, packages: { '..': { extraneous: true } } }));
  await assert.rejects(
    rebuildManifest(),
    /parent-project entry/,
  );
  fs.writeFileSync(backendLock, JSON.stringify({ name: 'integrations/control-panel/backend/package-lock.json', lockfileVersion: 3 }));
  await rebuildManifest();

  if (process.platform !== 'win32') {
    fs.symlinkSync(path.join(assetsRoot, 'SillyTavern-1.18.0.zip'), path.join(assetsRoot, 'linked-archive'));
    await assert.rejects(
      verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
      /cannot contain symlinks/,
    );
  }

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: [
      'platform-bound offline manifest',
      'critical artifact hashes',
      'exact file inventory',
      'npm cache and wheelhouse structure',
      'five CycloneDX SBOM documents',
      'source package-lock binding',
      'parent-project package-lock rejection',
      'tamper, deletion, extra-file, and symlink rejection',
    ],
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});
