#!/usr/bin/env node

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const url = require('url');

const FORMAT_VERSION = 1;
const MANIFEST_FILENAME = 'offline-assets.json';
const MAX_FILES = 20_000;
const MAX_DEPTH = 16;
const MAX_SINGLE_FILE_BYTES = 600 * 1024 * 1024;
const MAX_TOTAL_BYTES = 2 * 1024 * 1024 * 1024;
const REQUIRED_SBOMS = [
  'control-backend.cdx.json',
  'control-frontend.cdx.json',
  'control-panel.cdx.json',
  'plugin.cdx.json',
  'python.cdx.json',
  'sillytavern.cdx.json',
];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function assertElectronReleaseContract(sourceRoot, releaseVersion) {
  const manifest = readJson(path.join(sourceRoot, 'integrations', 'control-panel', 'package.json'));
  const lock = readJson(path.join(sourceRoot, 'integrations', 'control-panel', 'package-lock.json'));
  const declared = String(manifest.dependencies?.electron || '');
  const rootLocked = String(lock.packages?.['']?.dependencies?.electron || '');
  const installedLocked = String(lock.packages?.['node_modules/electron']?.version || '');
  if (declared !== releaseVersion || rootLocked !== releaseVersion || installedLocked !== releaseVersion) {
    throw new Error(`Electron version contract mismatch: release=${releaseVersion} package=${declared || '-'} lock=${rootLocked || '-'} installed=${installedLocked || '-'}`);
  }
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
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0);
  const descriptor = fs.openSync(file, flags);
  try {
    const stat = fs.fstatSync(descriptor);
    if (!stat.isFile()) throw new Error(`offline asset is not a regular file: ${file}`);
    const hash = crypto.createHash('sha256');
    for await (const chunk of fs.createReadStream(null, { fd: descriptor, autoClose: false })) hash.update(chunk);
    return hash.digest('hex');
  } finally {
    fs.closeSync(descriptor);
  }
}

function walkFiles(root, current = root, files = [], state = { count: 0, totalBytes: 0 }) {
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const absolute = path.join(current, entry.name);
    const relative = safeRelative(path.relative(root, absolute));
    const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink()) throw new Error(`offline assets cannot contain symlinks: ${relative}`);
    if (stat.isDirectory()) {
      if (relative.split('/').length > MAX_DEPTH) throw new Error(`offline asset nesting exceeds limit: ${relative}`);
      walkFiles(root, absolute, files, state);
      continue;
    }
    if (!stat.isFile()) throw new Error(`offline asset is not a regular file: ${relative}`);
    if (stat.size > MAX_SINGLE_FILE_BYTES) throw new Error(`offline asset exceeds size limit: ${relative}`);
    if (relative !== MANIFEST_FILENAME) {
      state.count += 1;
      state.totalBytes += stat.size;
      if (state.count > MAX_FILES) throw new Error('offline asset file count exceeds limit');
      if (state.totalBytes > MAX_TOTAL_BYTES) throw new Error('offline asset total size exceeds limit');
      files.push({ path: relative, size: stat.size });
    }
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
  const python = readJson(path.join(sourceRoot, 'scripts', 'python-runtime-release.json'));
  assertElectronReleaseContract(sourceRoot, electron.version);
  const nodeArtifact = node.artifacts?.[key];
  const electronArtifact = electron.artifacts?.[key];
  const pythonArtifact = python.artifacts?.[key];
  if (!nodeArtifact) throw new Error(`portable Node asset is not defined for ${key}`);
  if (!electronArtifact) throw new Error(`Electron asset is not defined for ${key}`);
  if (!pythonArtifact) throw new Error(`portable Python asset is not defined for ${key}`);
  const electronDownloadUrl = electronArtifact.downloadUrls?.[0];
  if (!electronDownloadUrl) throw new Error(`Electron download URL is not defined for ${key}`);
  return {
    key,
    sillyTavern,
    node: { ...node, artifact: nodeArtifact },
    electron: {
      ...electron,
      artifact: {
        ...electronArtifact,
        cacheDirectory: electronCacheDirectory(electronDownloadUrl),
      },
    },
    python: { ...python, artifact: pythonArtifact },
  };
}

function electronCacheDirectory(downloadUrl) {
  const parsed = url.parse(String(downloadUrl || ''));
  const { search: _search, hash: _hash, pathname, ...rest } = parsed;
  const stripped = url.format({ ...rest, pathname: path.dirname(pathname || 'electron') });
  return crypto.createHash('sha256').update(stripped).digest('hex');
}

function electronCacheRelative(specs) {
  return `electron-cache/${specs.key}/${specs.electron.artifact.cacheDirectory}/${specs.electron.artifact.file}`;
}

function localLockDescriptors(sourceRoot) {
  return [
    ['plugin', 'package-lock.json'],
    ['control-panel', 'integrations/control-panel/package-lock.json'],
    ['control-backend', 'integrations/control-panel/backend/package-lock.json'],
    ['control-frontend', 'integrations/control-panel/frontend/package-lock.json'],
  ].map(([id, relative]) => ({ id, relative, absolute: path.join(sourceRoot, relative) }));
}

function sourceInputDescriptors(sourceRoot) {
  return [
    ...localLockDescriptors(sourceRoot),
    ...[
      ['plugin-package', 'package.json'],
    ['control-package', 'integrations/control-panel/package.json'],
    ['control-backend-package', 'integrations/control-panel/backend/package.json'],
    ['control-frontend-package', 'integrations/control-panel/frontend/package.json'],
      ['ble-requirements', 'integrations/control-panel/backend/inner-tools/requirements.txt'],
      ['runtime-setup', 'integrations/control-panel/tools/setup-runtime.js'],
      ['install-entry-shell', 'install.sh'],
      ['install-entry-macos', 'install-integrated.sh'],
      ['install-entry-macos-command', 'install-macos.command'],
      ['install-entry-windows-cmd', 'install-integrated.cmd'],
      ['install-entry-windows', 'install-windows.ps1'],
      ['install-entry-windows-command', 'install-windows.cmd'],
      ['installer', 'scripts/install-plugin.js'],
      ['npm-runtime', 'scripts/npm-runtime.js'],
      ['node-bootstrap', 'scripts/bootstrap-node-macos.sh'],
      ['node-bootstrap-windows', 'scripts/bootstrap-node-windows.ps1'],
      ['sillytavern-acquisition', 'scripts/sillytavern-acquisition.js'],
    ['offline-builder', 'scripts/build-offline-assets.js'],
    ['offline-contract', 'scripts/offline-assets.js'],
    ['sillytavern-release', 'scripts/sillytavern-release.json'],
    ['node-release', 'scripts/node-runtime-release.json'],
    ['electron-release', 'scripts/electron-runtime-release.json'],
    ['python-release', 'scripts/python-runtime-release.json'],
    ].map(([id, relative]) => ({ id, relative, absolute: path.join(sourceRoot, relative) })),
  ];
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

async function sourceInputEntries(sourceRoot) {
  const result = [];
  for (const descriptor of sourceInputDescriptors(sourceRoot)) {
    const stat = fs.statSync(descriptor.absolute, { throwIfNoEntry: false });
    if (!stat?.isFile()) throw new Error(`missing offline build input: ${descriptor.relative}`);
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
        file: electronCacheRelative(specs),
        sha256: specs.electron.artifact.sha256,
      },
      python: {
        version: specs.python.version,
        abi: specs.python.abi,
        file: specs.python.artifact.file,
        sha256: specs.python.artifact.sha256,
      },
    },
    sourceLocks: await sourceLockEntries(sourceRoot),
    sourceInputs: await sourceInputEntries(sourceRoot),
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
    ? fs.readdirSync(sbomDir).filter((file) => file.endsWith('.cdx.json')).sort()
    : [];
  if (JSON.stringify(sboms) !== JSON.stringify(REQUIRED_SBOMS)) {
    throw new Error(`offline bundle SBOM set mismatch: ${sboms.join(',') || 'empty'}`);
  }
  for (const file of sboms) {
    const sbom = readJson(path.join(sbomDir, file));
    if (sbom.bomFormat !== 'CycloneDX') throw new Error(`invalid CycloneDX SBOM: ${file}`);
  }
  const licenses = readJson(path.join(assetsRoot, 'metadata', 'THIRD_PARTY_LICENSES.json'));
  if (!Array.isArray(licenses.packages) || !licenses.packages.length) {
    throw new Error('third-party license metadata is empty');
  }
}

function assertPythonLock(assetsRoot, specs, manifest) {
  const lock = readJson(path.join(assetsRoot, 'metadata', 'python-lock.json'));
  if (lock.pythonVersion !== specs.python.version || lock.abi !== specs.python.abi) {
    throw new Error('Python wheel lock runtime mismatch');
  }
  const requirements = manifest.sourceInputs.find((entry) => entry.id === 'ble-requirements');
  if (!requirements || lock.requirementsSha256 !== requirements.sha256) {
    throw new Error('Python wheel lock requirements mismatch');
  }
  if (!Array.isArray(lock.wheels) || !lock.wheels.length) throw new Error('Python wheel lock is empty');
  const wheelDir = path.join(assetsRoot, 'python-wheels', specs.key);
  const actual = fs.readdirSync(wheelDir).filter((file) => file.endsWith('.whl')).sort();
  const expected = lock.wheels.map((wheel) => safeRelative(wheel.file)).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Python wheel lock file set mismatch');
  for (const wheel of lock.wheels) {
    if (!wheel.name || !wheel.version || !/^[a-f0-9]{64}$/.test(wheel.sha256)) {
      throw new Error(`invalid Python wheel lock entry: ${wheel.file || 'unknown'}`);
    }
    const manifestEntry = manifest.files.find((entry) => entry.path === `python-wheels/${specs.key}/${wheel.file}`);
    if (!manifestEntry || manifestEntry.sha256 !== wheel.sha256) {
      throw new Error(`Python wheel is not bound to asset manifest: ${wheel.file}`);
    }
  }
  return lock.wheels.length;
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
    [electronCacheRelative(specs), specs.electron.artifact.sha256],
    [specs.python.artifact.file, specs.python.artifact.sha256],
  ];
  for (const [relative, sha256] of critical) {
    const entry = manifest.files.find((file) => file.path === relative);
    if (!entry || entry.sha256 !== sha256) throw new Error(`missing or untrusted critical offline asset: ${relative}`);
  }
  const expectedElectronArchive = electronCacheRelative(specs);
  const electronArchives = actualFiles
    .map((file) => file.path)
    .filter((file) => /^electron-cache\/.*\/electron-v[^/]+\.zip$/.test(file));
  if (electronArchives.length !== 1 || electronArchives[0] !== expectedElectronArchive) {
    throw new Error(`offline bundle must contain exactly one contracted Electron archive: ${electronArchives.join(',') || 'empty'}`);
  }

  const cacheRoot = path.join(root, 'npm-cache', specs.key, '_cacache');
  if (!hasFileBelow(path.join(cacheRoot, 'content-v2')) || !hasFileBelow(path.join(cacheRoot, 'index-v5'))) {
    throw new Error('npm offline cache is empty or incomplete');
  }
  assertMetadata(root);
  const wheelCount = assertPythonLock(root, specs, manifest);

  const currentLocks = await sourceLockEntries(sourceRoot);
  if (JSON.stringify(manifest.sourceLocks) !== JSON.stringify(currentLocks)) {
    throw new Error('offline assets were built for different package locks');
  }
  const currentInputs = await sourceInputEntries(sourceRoot);
  if (JSON.stringify(manifest.sourceInputs) !== JSON.stringify(currentInputs)) {
    throw new Error('offline assets were built for different source inputs');
  }
  return {
    ok: true,
    evidenceLevel: 'implemented',
    platformKey: specs.key,
    fileCount: manifest.files.length,
    totalBytes: manifest.files.reduce((sum, file) => sum + file.size, 0),
    wheelCount,
    pythonVersion: specs.python.version,
    pythonAbi: specs.python.abi,
  };
}

module.exports = {
  FORMAT_VERSION,
  MANIFEST_FILENAME,
  createOfflineAssetManifest,
  assertElectronReleaseContract,
  electronCacheDirectory,
  electronCacheRelative,
  platformKey,
  releaseSpecs,
  safeRelative,
  sha256File,
  sourceInputEntries,
  verifyOfflineAssetManifest,
  walkFiles,
};
