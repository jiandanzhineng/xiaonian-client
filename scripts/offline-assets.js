#!/usr/bin/env node

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FORMAT_VERSION = 1;
const MANIFEST_FILENAME = 'offline-assets.json';

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function platformKey(platform = process.platform, arch = process.arch) {
  return `${platform}-${arch}`;
}

function safeRelative(value) {
  const normalized = String(value || '').replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/') || normalized.includes('\0')) {
    throw new Error(`unsafe offline asset path: ${value}`);
  }
  const parts = normalized.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..')) {
    throw new Error(`unsafe offline asset path: ${value}`);
  }
  return normalized;
}

async function sha256File(file) {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

function walkFiles(root, current = root, files = []) {
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const absolute = path.join(current, entry.name);
    const relative = safeRelative(path.relative(root, absolute));
    const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink()) throw new Error(`offline assets cannot contain symlinks: ${relative}`);
    if (stat.isDirectory()) {
      walkFiles(root, absolute, files);
      continue;
    }
    if (!stat.isFile()) throw new Error(`offline asset is not a regular file: ${relative}`);
    if (relative !== MANIFEST_FILENAME) files.push({ path: relative, size: stat.size });
  }
  return files;
}

function hasFileBelow(directory) {
  if (!fs.statSync(directory, { throwIfNoEntry: false })?.isDirectory()) return false;
  const pending = [directory];
  while (pending.length) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.isFile()) return true;
      if (entry.isDirectory()) pending.push(path.join(current, entry.name));
    }
  }
  return false;
}

function releaseSpecs(sourceRoot, platform = process.platform, arch = process.arch) {
  const key = platformKey(platform, arch);
  const sillyTavern = readJson(path.join(sourceRoot, 'scripts', 'sillytavern-release.json'));
  const node = readJson(path.join(sourceRoot, 'scripts', 'node-runtime-release.json'));
  const electron = readJson(path.join(sourceRoot, 'scripts', 'electron-runtime-release.json'));
  const nodeArtifact = node.artifacts?.[key];
  const electronArtifact = electron.artifacts?.[key];
  if (!nodeArtifact) throw new Error(`portable Node asset is not defined for ${key}`);
  if (!electronArtifact) throw new Error(`Electron asset is not defined for ${key}`);
  return {
    key,
    sillyTavern,
    node: { ...node, artifact: nodeArtifact },
    electron: { ...electron, artifact: electronArtifact },
  };
}

function localLockDescriptors(sourceRoot) {
  return [
    ['plugin', 'package-lock.json'],
    ['control-panel', 'integrations/control-panel/package-lock.json'],
    ['control-backend', 'integrations/control-panel/backend/package-lock.json'],
    ['control-frontend', 'integrations/control-panel/frontend/package-lock.json'],
  ].map(([id, relative]) => ({ id, relative, absolute: path.join(sourceRoot, relative) }));
}

function assertLockHasNoParentEntries(file) {
  const lock = readJson(file);
  const parentEntry = Object.keys(lock.packages || {}).find((location) => location === '..' || location.startsWith('../'));
  if (parentEntry) throw new Error(`package lock contains a parent-project entry: ${file} (${parentEntry})`);
}

async function sourceLockEntries(sourceRoot) {
  const result = [];
  for (const descriptor of localLockDescriptors(sourceRoot)) {
    const stat = fs.statSync(descriptor.absolute, { throwIfNoEntry: false });
    if (!stat?.isFile()) throw new Error(`missing package lock: ${descriptor.relative}`);
    assertLockHasNoParentEntries(descriptor.absolute);
    result.push({
      id: descriptor.id,
      path: descriptor.relative,
      sha256: await sha256File(descriptor.absolute),
    });
  }
  return result;
}

async function createOfflineAssetManifest({
  assetsRoot,
  sourceRoot,
  platform = process.platform,
  arch = process.arch,
  createdAt = new Date().toISOString(),
  sourceCommit = '',
} = {}) {
  const root = path.resolve(assetsRoot);
  const specs = releaseSpecs(sourceRoot, platform, arch);
  const files = walkFiles(root).sort((left, right) => left.path.localeCompare(right.path));
  for (const file of files) file.sha256 = await sha256File(path.join(root, file.path));
  const manifest = {
    formatVersion: FORMAT_VERSION,
    createdAt,
    sourceCommit: String(sourceCommit || ''),
    platform,
    arch,
    platformKey: specs.key,
    components: {
      sillyTavern: {
        version: specs.sillyTavern.version,
        file: specs.sillyTavern.archiveFile,
        sha256: specs.sillyTavern.sha256,
      },
      node: {
        version: specs.node.version,
        file: specs.node.artifact.file,
        sha256: specs.node.artifact.sha256,
      },
      electron: {
        version: specs.electron.version,
        file: `electron-cache/${specs.key}/${specs.electron.artifact.file}`,
        sha256: specs.electron.artifact.sha256,
      },
    },
    sourceLocks: await sourceLockEntries(sourceRoot),
    files,
  };
  const destination = path.join(root, MANIFEST_FILENAME);
  const temporary = `${destination}.partial`;
  fs.writeFileSync(temporary, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o644 });
  fs.renameSync(temporary, destination);
  return manifest;
}

function assertExactFileSet(manifest, actualFiles) {
  const expected = manifest.files.map((entry) => safeRelative(entry.path));
  if (new Set(expected).size !== expected.length) throw new Error('offline manifest contains duplicate paths');
  const actual = actualFiles.map((entry) => entry.path);
  if (JSON.stringify(expected) !== JSON.stringify(actual)) {
    const missing = expected.filter((file) => !actual.includes(file));
    const extra = actual.filter((file) => !expected.includes(file));
    throw new Error(`offline asset file set mismatch; missing=${missing.join(',') || '-'} extra=${extra.join(',') || '-'}`);
  }
}

function assertMetadata(assetsRoot) {
  const sbomDir = path.join(assetsRoot, 'metadata', 'sbom');
  const sboms = fs.statSync(sbomDir, { throwIfNoEntry: false })?.isDirectory()
    ? fs.readdirSync(sbomDir).filter((file) => file.endsWith('.cdx.json'))
    : [];
  if (sboms.length !== 5) throw new Error(`offline bundle requires 5 CycloneDX SBOM files, found ${sboms.length}`);
  for (const file of sboms) {
    const sbom = readJson(path.join(sbomDir, file));
    if (sbom.bomFormat !== 'CycloneDX') throw new Error(`invalid CycloneDX SBOM: ${file}`);
  }
  const licenses = readJson(path.join(assetsRoot, 'metadata', 'THIRD_PARTY_LICENSES.json'));
  if (!Array.isArray(licenses.packages) || !licenses.packages.length) {
    throw new Error('third-party license metadata is empty');
  }
}

async function verifyOfflineAssetManifest({
  assetsRoot,
  sourceRoot,
  platform = process.platform,
  arch = process.arch,
} = {}) {
  const root = path.resolve(assetsRoot);
  const manifestPath = path.join(root, MANIFEST_FILENAME);
  const manifest = readJson(manifestPath);
  const specs = releaseSpecs(sourceRoot, platform, arch);
  if (manifest.formatVersion !== FORMAT_VERSION) throw new Error('unsupported offline asset manifest version');
  if (manifest.platform !== platform || manifest.arch !== arch || manifest.platformKey !== specs.key) {
    throw new Error(`offline asset platform mismatch: expected ${specs.key}`);
  }

  const actualFiles = walkFiles(root).sort((left, right) => left.path.localeCompare(right.path));
  assertExactFileSet(manifest, actualFiles);
  for (let index = 0; index < manifest.files.length; index += 1) {
    const expected = manifest.files[index];
    const actual = actualFiles[index];
    if (!Number.isSafeInteger(expected.size) || expected.size < 0 || expected.size !== actual.size) {
      throw new Error(`offline asset size mismatch: ${expected.path}`);
    }
    if (!/^[a-f0-9]{64}$/.test(expected.sha256)) throw new Error(`invalid asset hash: ${expected.path}`);
    const digest = await sha256File(path.join(root, expected.path));
    if (digest !== expected.sha256) throw new Error(`offline asset hash mismatch: ${expected.path}`);
  }

  const critical = [
    [specs.sillyTavern.archiveFile, specs.sillyTavern.sha256],
    [specs.node.artifact.file, specs.node.artifact.sha256],
    [`electron-cache/${specs.key}/${specs.electron.artifact.file}`, specs.electron.artifact.sha256],
  ];
  for (const [relative, sha256] of critical) {
    const entry = manifest.files.find((file) => file.path === relative);
    if (!entry || entry.sha256 !== sha256) throw new Error(`missing or untrusted critical offline asset: ${relative}`);
  }

  const cacheRoot = path.join(root, 'npm-cache', specs.key, '_cacache');
  if (!hasFileBelow(path.join(cacheRoot, 'content-v2')) || !hasFileBelow(path.join(cacheRoot, 'index-v5'))) {
    throw new Error('npm offline cache is empty or incomplete');
  }
  const wheelDir = path.join(root, 'python-wheels', specs.key);
  const wheels = fs.statSync(wheelDir, { throwIfNoEntry: false })?.isDirectory()
    ? fs.readdirSync(wheelDir).filter((file) => file.endsWith('.whl'))
    : [];
  if (!wheels.length) throw new Error('Python wheelhouse is empty');
  assertMetadata(root);

  const currentLocks = await sourceLockEntries(sourceRoot);
  if (JSON.stringify(manifest.sourceLocks) !== JSON.stringify(currentLocks)) {
    throw new Error('offline assets were built for different package locks');
  }
  return {
    ok: true,
    evidenceLevel: 'implemented',
    platformKey: specs.key,
    fileCount: manifest.files.length,
    totalBytes: manifest.files.reduce((sum, file) => sum + file.size, 0),
    wheelCount: wheels.length,
  };
}

module.exports = {
  FORMAT_VERSION,
  MANIFEST_FILENAME,
  createOfflineAssetManifest,
  platformKey,
  releaseSpecs,
  safeRelative,
  sha256File,
  verifyOfflineAssetManifest,
  walkFiles,
};
