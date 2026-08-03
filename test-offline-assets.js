#!/usr/bin/env node

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  createOfflineAssetManifest,
  electronCacheDirectory,
  sha256File,
  verifyOfflineAssetManifest,
} = require('./scripts/offline-assets');
const {
  OUTPUT_MARKER,
  assertOutputParentIdentity,
  assertSafeOutputPath,
  readOwnedOutputIdentity,
  replaceOutputAtomically,
  writeOutputMarker,
} = require('./scripts/build-offline-assets');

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
  for (const relative of [
    'package.json',
    'integrations/control-panel/package.json',
    'integrations/control-panel/backend/package.json',
    'integrations/control-panel/frontend/package.json',
    'integrations/control-panel/tools/setup-runtime.js',
    'install.sh',
    'install-integrated.sh',
    'install-macos.command',
    'install-integrated.cmd',
    'install-windows.ps1',
    'install-windows.cmd',
    'scripts/install-plugin.js',
    'scripts/npm-runtime.js',
    'scripts/bootstrap-node-macos.sh',
    'scripts/bootstrap-node-windows.ps1',
    'scripts/build-offline-assets.js',
    'scripts/offline-assets.js',
    'scripts/sillytavern-acquisition.js',
  ]) writeSource(relative, `${relative}\n`);
  const requirements = writeSource('integrations/control-panel/backend/inner-tools/requirements.txt', 'bleak>=0.22,<2\n');

  const stFile = write('SillyTavern-1.18.0.zip', 'sillytavern archive');
  const nodeFile = write('node-v22.23.0-test.tar.gz', 'node archive');
  const pythonFile = write('cpython-3.12.13-test.tar.gz', 'python archive');
  const electronName = 'electron-v39.0.0-test.zip';
  const electronUrl = `https://example.com/releases/v39.0.0/${electronName}`;
  const electronFile = write(`electron-cache/${key}/${electronCacheDirectory(electronUrl)}/${electronName}`, 'electron archive');
  write(`npm-cache/${key}/_cacache/content-v2/sha512/aa/content`, 'content');
  write(`npm-cache/${key}/_cacache/index-v5/aa/index`, 'index');
  const wheel = write(`python-wheels/${key}/bleak-1.1.1-py3-none-any.whl`, 'wheel');
  for (const id of ['plugin', 'sillytavern', 'control-panel', 'control-backend', 'control-frontend', 'python']) {
    write(`metadata/sbom/${id}.cdx.json`, JSON.stringify({ bomFormat: 'CycloneDX', specVersion: '1.6' }));
  }
  write('metadata/THIRD_PARTY_LICENSES.json', JSON.stringify({ packages: [{ name: 'fixture', version: '1.0.0', license: 'MIT' }] }));
  write('metadata/python-lock.json', JSON.stringify({
    pythonVersion: '3.12.13',
    abi: 'cp312',
    requirementsSha256: await sha256File(requirements),
    wheels: [{
      file: path.basename(wheel),
      name: 'bleak',
      version: '1.1.1',
      sha256: await sha256File(wheel),
      requiresDist: [],
    }],
  }));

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
    artifacts: { [key]: { file: electronName, sha256: await sha256File(electronFile), downloadUrls: [electronUrl] } },
  });
  writeJson('integrations/control-panel/package.json', {
    dependencies: { electron: '39.0.0' },
  });
  writeJson('integrations/control-panel/package-lock.json', {
    lockfileVersion: 3,
    packages: {
      '': { dependencies: { electron: '39.0.0' } },
      'node_modules/electron': { version: '39.0.0' },
    },
  });
  writeJson('scripts/python-runtime-release.json', {
    version: '3.12.13',
    abi: 'cp312',
    artifacts: { [key]: { file: path.basename(pythonFile), archiveRoot: 'python', sha256: await sha256File(pythonFile), downloadUrls: ['https://example.com/python.tar.gz'] } },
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
  assert.strictEqual(valid.pythonAbi, 'cp312');

  const controlPackage = path.join(sourceRoot, 'integrations/control-panel/package.json');
  fs.writeFileSync(controlPackage, JSON.stringify({ dependencies: { electron: '^39.0.0' } }));
  await assert.rejects(rebuildManifest(), /Electron version contract mismatch/);
  fs.writeFileSync(controlPackage, JSON.stringify({ dependencies: { electron: '39.0.0' } }));
  await rebuildManifest();

  write(`electron-cache/${key}/unexpected/electron-v39.1.0-test.zip`, 'second electron archive');
  await rebuildManifest();
  await assert.rejects(
    verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
    /exactly one contracted Electron archive/,
  );
  fs.rmSync(path.join(assetsRoot, `electron-cache/${key}/unexpected/electron-v39.1.0-test.zip`));
  await rebuildManifest();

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

  const pythonLock = path.join(assetsRoot, 'metadata', 'python-lock.json');
  const originalPythonLock = fs.readFileSync(pythonLock, 'utf8');
  fs.writeFileSync(pythonLock, JSON.stringify({ ...JSON.parse(originalPythonLock), abi: 'cp314' }));
  await rebuildManifest();
  await assert.rejects(
    verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
    /runtime mismatch/,
  );
  fs.writeFileSync(pythonLock, originalPythonLock);
  await rebuildManifest();

  writeSource('package-lock.json', JSON.stringify({ name: 'changed-lock', lockfileVersion: 3 }));
  await assert.rejects(
    verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
    /different package locks/,
  );
  writeSource('package-lock.json', JSON.stringify({ name: 'package-lock.json', lockfileVersion: 3 }));

  const requirements = path.join(sourceRoot, 'integrations/control-panel/backend/inner-tools/requirements.txt');
  fs.writeFileSync(requirements, 'bleak==0.22.0\n');
  await assert.rejects(
    verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
    /different source inputs/,
  );
  fs.writeFileSync(requirements, 'bleak>=0.22,<2\n');

  const shellEntry = path.join(sourceRoot, 'install.sh');
  fs.appendFileSync(shellEntry, '# changed entry\n');
  await assert.rejects(
    verifyOfflineAssetManifest({ assetsRoot, sourceRoot }),
    /different source inputs/,
  );
  fs.writeFileSync(shellEntry, 'install.sh\n');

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
    fs.rmSync(path.join(assetsRoot, 'linked-archive'));
  }

  const safeHome = path.join(tempDir, 'home');
  fs.mkdirSync(safeHome);
  const externalOutput = path.join(tempDir, 'st-iot-offline-assets-fixture');
  assert.strictEqual(
    assertSafeOutputPath(externalOutput, { sourceRoot, home: safeHome }),
    path.join(fs.realpathSync(tempDir), 'st-iot-offline-assets-fixture'),
  );
  if (process.platform !== 'win32') {
    const realParent = path.join(tempDir, 'real-output-parent');
    const linkedParent = path.join(tempDir, 'linked-output-parent');
    fs.mkdirSync(realParent);
    fs.symlinkSync(realParent, linkedParent);
    assert.strictEqual(
      assertSafeOutputPath(path.join(linkedParent, 'st-iot-offline-assets-escape'), { sourceRoot, home: safeHome }),
      path.join(fs.realpathSync(realParent), 'st-iot-offline-assets-escape'),
    );
  }
  const unowned = path.join(tempDir, 'st-iot-offline-assets-unowned');
  fs.mkdirSync(unowned);
  assert.throws(
    () => assertSafeOutputPath(unowned, { sourceRoot, home: safeHome, force: true }),
    /unowned output directory/,
  );
  writeOutputMarker(unowned);
  assert.ok(fs.existsSync(path.join(unowned, OUTPUT_MARKER)));
  assert.strictEqual(assertSafeOutputPath(unowned, { sourceRoot, home: safeHome, force: true }), fs.realpathSync(unowned));
  assert.throws(
    () => assertSafeOutputPath(path.dirname(sourceRoot), { sourceRoot, home: safeHome, force: true }),
    /st-iot-offline-assets|unsafe offline output/,
  );

  const transactionOutput = path.join(tempDir, 'st-iot-offline-assets-transaction');
  const transactionStage = path.join(tempDir, 'transaction-stage');
  fs.mkdirSync(transactionOutput);
  fs.mkdirSync(transactionStage);
  writeOutputMarker(transactionOutput);
  fs.writeFileSync(path.join(transactionOutput, 'old'), 'preserve');
  fs.writeFileSync(path.join(transactionStage, 'new'), 'replace');
  let renames = 0;
  assert.throws(() => replaceOutputAtomically({
    output: transactionOutput,
    stage: transactionStage,
    beforeRename({ operation }) {
      renames += 1;
      if (operation === 'install-new-output') throw new Error('injected replacement failure');
    },
  }), /injected replacement failure/);
  assert.strictEqual(fs.readFileSync(path.join(transactionOutput, 'old'), 'utf8'), 'preserve');
  assert.strictEqual(fs.existsSync(path.join(transactionOutput, 'new')), false);

  const canonicalTempDir = fs.realpathSync(tempDir);
  const raceParent = path.join(canonicalTempDir, 'race-output-parent');
  const movedRaceParent = path.join(canonicalTempDir, 'race-output-parent-moved');
  const raceOutput = path.join(raceParent, 'st-iot-offline-assets-race');
  const raceStage = path.join(raceParent, 'race-stage');
  fs.mkdirSync(raceOutput, { recursive: true });
  fs.mkdirSync(raceStage);
  writeOutputMarker(raceOutput);
  fs.writeFileSync(path.join(raceOutput, 'old'), 'preserve');
  fs.writeFileSync(path.join(raceStage, 'new'), 'replace');
  const raceIdentity = assertOutputParentIdentity(raceOutput);
  fs.renameSync(raceParent, movedRaceParent);
  fs.mkdirSync(raceParent);
  assert.throws(
    () => replaceOutputAtomically({ output: raceOutput, stage: raceStage, expectedParent: raceIdentity }),
    /parent identity changed/,
  );
  assert.strictEqual(
    fs.readFileSync(path.join(movedRaceParent, 'st-iot-offline-assets-race', 'old'), 'utf8'),
    'preserve',
  );

  const lateRaceParent = path.join(canonicalTempDir, 'late-race-output-parent');
  const movedLateRaceParent = path.join(canonicalTempDir, 'late-race-output-parent-moved');
  const lateRaceOutput = path.join(lateRaceParent, 'st-iot-offline-assets-late-race');
  const lateRaceStage = path.join(lateRaceParent, 'unpredictable-stage-fixture');
  fs.mkdirSync(lateRaceOutput, { recursive: true });
  writeOutputMarker(lateRaceOutput);
  fs.writeFileSync(path.join(lateRaceOutput, 'old'), 'preserve');
  fs.mkdirSync(lateRaceStage, { recursive: true });
  fs.writeFileSync(path.join(lateRaceStage, 'verified'), 'verified-stage');
  const lateRaceIdentity = assertOutputParentIdentity(lateRaceOutput);
  assert.throws(() => replaceOutputAtomically({
    output: lateRaceOutput,
    stage: lateRaceStage,
    expectedParent: lateRaceIdentity,
    beforeRename({ from, operation }) {
      if (operation !== 'install-new-output') return;
      const fromPath = path.join(lateRaceParent, from);
      fs.renameSync(lateRaceParent, movedLateRaceParent);
      fs.mkdirSync(lateRaceParent);
      fs.mkdirSync(fromPath);
      fs.writeFileSync(path.join(fromPath, 'attacker'), 'attacker-stage');
    },
  }), /parent identity changed/);
  assert.strictEqual(
    fs.readFileSync(path.join(movedLateRaceParent, 'st-iot-offline-assets-late-race', 'old'), 'utf8'),
    'preserve',
  );
  assert.strictEqual(fs.existsSync(lateRaceOutput), false, 'directory-bound publication must not write into the replacement parent');
  assert.strictEqual(fs.readFileSync(path.join(lateRaceStage, 'attacker'), 'utf8'), 'attacker-stage');

  const swapParent = path.join(canonicalTempDir, 'swap-output-parent');
  const swapOutput = path.join(swapParent, 'st-iot-offline-assets-swap');
  const swapOriginal = path.join(swapParent, 'original-output-moved');
  const swapStage = path.join(swapParent, 'swap-stage');
  fs.mkdirSync(swapOutput, { recursive: true });
  fs.mkdirSync(swapStage);
  writeOutputMarker(swapOutput);
  fs.writeFileSync(path.join(swapOutput, 'old'), 'owned-original');
  fs.writeFileSync(path.join(swapStage, 'new'), 'verified-new');
  const expectedSwapOutput = readOwnedOutputIdentity(swapOutput);
  fs.renameSync(swapOutput, swapOriginal);
  fs.mkdirSync(swapOutput);
  writeOutputMarker(swapOutput);
  fs.writeFileSync(path.join(swapOutput, 'unrelated'), 'do-not-delete');
  assert.throws(() => replaceOutputAtomically({
    output: swapOutput,
    stage: swapStage,
    expectedOutput: expectedSwapOutput,
  }), /output identity changed/);
  assert.strictEqual(fs.readFileSync(path.join(swapOutput, 'unrelated'), 'utf8'), 'do-not-delete');
  assert.strictEqual(fs.readFileSync(path.join(swapOriginal, 'old'), 'utf8'), 'owned-original');

  const cleanupParent = path.join(canonicalTempDir, 'cleanup-output-parent');
  const cleanupOutput = path.join(cleanupParent, 'st-iot-offline-assets-cleanup');
  const cleanupStage = path.join(cleanupParent, 'cleanup-stage');
  fs.mkdirSync(cleanupOutput, { recursive: true });
  fs.mkdirSync(cleanupStage);
  writeOutputMarker(cleanupOutput);
  fs.writeFileSync(path.join(cleanupOutput, 'old'), 'old-output');
  fs.writeFileSync(path.join(cleanupStage, 'new'), 'new-output');
  assert.doesNotThrow(() => replaceOutputAtomically({
    output: cleanupOutput,
    stage: cleanupStage,
    beforeRemove() { throw new Error('injected cleanup failure'); },
  }));
  assert.strictEqual(fs.readFileSync(path.join(cleanupOutput, 'new'), 'utf8'), 'new-output');
  assert.strictEqual(
    fs.readdirSync(cleanupParent).filter((entry) => entry.includes('.previous-')).length,
    1,
    'cleanup failure must retain one backup without rolling back the complete new output',
  );

  const cleanupSwapParent = path.join(canonicalTempDir, 'cleanup-swap-parent');
  const cleanupSwapOutput = path.join(cleanupSwapParent, 'st-iot-offline-assets-cleanup-swap');
  const cleanupSwapStage = path.join(cleanupSwapParent, 'cleanup-swap-stage');
  const movedCleanupBackup = path.join(cleanupSwapParent, 'original-backup-moved');
  fs.mkdirSync(cleanupSwapOutput, { recursive: true });
  fs.mkdirSync(cleanupSwapStage);
  writeOutputMarker(cleanupSwapOutput);
  fs.writeFileSync(path.join(cleanupSwapOutput, 'old'), 'owned-old-output');
  fs.writeFileSync(path.join(cleanupSwapStage, 'new'), 'verified-new-output');
  assert.doesNotThrow(() => replaceOutputAtomically({
    output: cleanupSwapOutput,
    stage: cleanupSwapStage,
    beforeRemove({ entry }) {
      const backup = path.join(cleanupSwapParent, entry);
      fs.renameSync(backup, movedCleanupBackup);
      fs.mkdirSync(backup);
      writeOutputMarker(backup);
      fs.writeFileSync(path.join(backup, 'unrelated'), 'must-survive');
    },
  }));
  assert.strictEqual(fs.readFileSync(path.join(cleanupSwapOutput, 'new'), 'utf8'), 'verified-new-output');
  const replacementBackup = fs.readdirSync(cleanupSwapParent).find((entry) => entry.includes('.previous-'));
  assert.ok(replacementBackup, 'identity mismatch must leave the replacement backup untouched');
  assert.strictEqual(
    fs.readFileSync(path.join(cleanupSwapParent, replacementBackup, 'unrelated'), 'utf8'),
    'must-survive',
  );
  assert.strictEqual(fs.readFileSync(path.join(movedCleanupBackup, 'old'), 'utf8'), 'owned-old-output');

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: [
      'platform-bound offline manifest',
      'critical artifact hashes',
      'exact file inventory',
      'npm cache and wheelhouse structure',
      'six exact CycloneDX SBOM documents',
      'source package-lock and build-input binding',
      'Electron package, lock, release, and unique archive contract',
      'portable Python ABI and wheel lock binding',
      'owned output path, directory-bound publication, identity-bound cleanup, and transactional replacement recovery',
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
