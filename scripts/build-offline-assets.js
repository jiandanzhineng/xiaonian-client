#!/usr/bin/env node

const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  createOfflineAssetManifest,
  electronCacheRelative,
  releaseSpecs,
  sha256File,
  verifyOfflineAssetManifest,
} = require('./offline-assets');
const {
  downloadArchive,
  installArchiveAtomically,
} = require('./sillytavern-acquisition');
const { GIB, createManagedRunRoot } = require('./disk-run-guard');
const { spawnNpmSync } = require('./npm-runtime');

const SOURCE_ROOT = path.resolve(__dirname, '..');
const NPM_MIRROR = 'https://registry.npmmirror.com';
const PYPI_MIRROR = 'https://pypi.tuna.tsinghua.edu.cn/simple';
const OUTPUT_MARKER = '.st-iot-offline-assets-owned.json';
const OUTPUT_MARKER_VALUE = Object.freeze({
  product: 'st-iot-bridge',
  kind: 'offline-assets',
  formatVersion: 1,
});

function option(name, fallback = '') {
  const index = process.argv.indexOf(name);
  return index >= 0 ? String(process.argv[index + 1] || '') : fallback;
}

function hasFlag(name) {
  return process.argv.includes(name);
}

function run(command, args, { cwd = SOURCE_ROOT, env = process.env, capture = true, maxBuffer = 128 * 1024 * 1024 } = {}) {
  const options = {
    cwd,
    env,
    encoding: capture ? 'utf8' : undefined,
    stdio: capture ? 'pipe' : 'inherit',
    maxBuffer,
  };
  const result = command === 'npm'
    ? spawnNpmSync(args, options)
    : spawnSync(command, args, options);
  if (result.error || result.status !== 0) {
    const detail = String(result.stderr || result.stdout || result.error?.message || '').trim();
    throw new Error(`${command} ${args.join(' ')} failed${detail ? `: ${detail}` : ''}`);
  }
  return result;
}

function runBuffer(command, args, { cwd = SOURCE_ROOT } = {}) {
  const result = spawnSync(command, args, { cwd, encoding: null, maxBuffer: 256 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error(`${command} failed: ${String(result.stderr || result.error?.message || '').trim()}`);
  }
  return result.stdout;
}

function log(message) {
  process.stdout.write(`[offline] ${message}\n`);
}

function pathIsInside(parent, candidate) {
  const relative = path.relative(path.resolve(parent), path.resolve(candidate));
  return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
}

function canonicalOutputPath(candidate) {
  const missing = [];
  let current = path.resolve(candidate);
  while (!fs.lstatSync(current, { throwIfNoEntry: false })) {
    const parent = path.dirname(current);
    if (parent === current) break;
    missing.unshift(path.basename(current));
    current = parent;
  }
  return path.join(fs.realpathSync(current), ...missing);
}

function assertNoSymlinkAncestors(candidate) {
  let current = path.resolve(candidate);
  while (true) {
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (stat?.isSymbolicLink()) throw new Error(`offline output path contains a symbolic-link ancestor: ${current}`);
    const parent = path.dirname(current);
    if (parent === current) return;
    current = parent;
  }
}

function assertOutputParentIdentity(output, expectedParent = null) {
  assertNoSymlinkAncestors(output);
  const actualPath = fs.realpathSync(path.dirname(path.resolve(output)));
  const stat = fs.statSync(actualPath);
  const actual = { path: actualPath, dev: stat.dev, ino: stat.ino };
  const expectedMatches = !expectedParent
    || (typeof expectedParent === 'string' && actual.path === expectedParent)
    || (typeof expectedParent === 'object'
      && actual.path === expectedParent.path
      && actual.dev === expectedParent.dev
      && actual.ino === expectedParent.ino);
  if (!expectedMatches) {
    throw new Error(`offline output parent identity changed during build: ${actual.path}`);
  }
  return actual;
}

function readOutputMarker(output) {
  try {
    const marker = JSON.parse(fs.readFileSync(path.join(output, OUTPUT_MARKER), 'utf8'));
    return marker.product === OUTPUT_MARKER_VALUE.product
      && marker.kind === OUTPUT_MARKER_VALUE.kind
      && marker.formatVersion === OUTPUT_MARKER_VALUE.formatVersion;
  } catch (_) {
    return false;
  }
}

function readOwnedOutputIdentity(output) {
  const stat = fs.lstatSync(output, { throwIfNoEntry: false });
  if (!stat) return null;
  if (!stat.isDirectory() || stat.isSymbolicLink() || !readOutputMarker(output)) {
    throw new Error(`offline output ownership changed during build: ${output}`);
  }
  return { dev: stat.dev, ino: stat.ino };
}

function assertSafeOutputPath(output, { sourceRoot = SOURCE_ROOT, home = os.homedir(), force = false } = {}) {
  const resolved = canonicalOutputPath(output);
  assertNoSymlinkAncestors(resolved);
  const source = fs.realpathSync(sourceRoot);
  const resolvedHome = fs.realpathSync(home);
  const releaseRoot = path.join(source, 'dist', 'offline-assets');
  const externalNameAllowed = /^st-iot-offline-assets-[A-Za-z0-9._-]+$/.test(path.basename(resolved));
  if (!pathIsInside(releaseRoot, resolved) && !externalNameAllowed) {
    throw new Error('offline output must be inside dist/offline-assets or use the st-iot-offline-assets-* name');
  }
  if (resolved === path.parse(resolved).root
      || resolved === source
      || pathIsInside(resolved, source)
      || resolved === resolvedHome
      || pathIsInside(resolved, resolvedHome)) {
    throw new Error(`unsafe offline output path: ${resolved}`);
  }
  const existing = fs.lstatSync(resolved, { throwIfNoEntry: false });
  if (existing?.isSymbolicLink() || (existing && !existing.isDirectory())) {
    throw new Error(`offline output must be a regular directory: ${resolved}`);
  }
  if (existing && force && !readOutputMarker(resolved)) {
    throw new Error(`refusing to replace unowned output directory: ${resolved}`);
  }
  return resolved;
}

function writeOutputMarker(directory) {
  fs.writeFileSync(path.join(directory, OUTPUT_MARKER), `${JSON.stringify(OUTPUT_MARKER_VALUE, null, 2)}\n`, { mode: 0o644 });
}

function createDirectoryBoundFilesystem(parent, expectedParent, pythonCommand) {
  if (process.platform === 'win32') throw new Error('secure offline publication is not implemented on Windows');
  const descriptor = fs.openSync(parent, fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY || 0));
  const stat = fs.fstatSync(descriptor);
  if (stat.dev !== expectedParent.dev || stat.ino !== expectedParent.ino) {
    fs.closeSync(descriptor);
    throw new Error('offline output parent changed before directory binding');
  }
  const helper = [
    'import json, os, stat, sys',
    'parent_fd = 3',
    'def remove_at(parent, name):',
    '    current = os.stat(name, dir_fd=parent, follow_symlinks=False)',
    '    if stat.S_ISDIR(current.st_mode):',
    '        child_fd = os.open(name, os.O_RDONLY | os.O_DIRECTORY, dir_fd=parent)',
    '        try:',
    '            for child in os.listdir(child_fd): remove_at(child_fd, child)',
    '        finally:',
    '            os.close(child_fd)',
    '        os.rmdir(name, dir_fd=parent)',
    '    else:',
    '        os.unlink(name, dir_fd=parent)',
    "if sys.argv[1] == 'rename': os.rename(sys.argv[2], sys.argv[3], src_dir_fd=parent_fd, dst_dir_fd=parent_fd)",
    "elif sys.argv[1] == 'remove-matching':",
    '    expected = json.loads(sys.argv[3])',
    '    target_fd = os.open(sys.argv[2], os.O_RDONLY | os.O_DIRECTORY | getattr(os, "O_NOFOLLOW", 0), dir_fd=parent_fd)',
    '    try:',
    '        current = os.fstat(target_fd)',
    '        marker_fd = os.open(".st-iot-offline-assets-owned.json", os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0), dir_fd=target_fd)',
    '        try: marker = json.loads(os.read(marker_fd, 4096).decode("utf-8"))',
    '        finally: os.close(marker_fd)',
    '        owned = marker.get("product") == "st-iot-bridge" and marker.get("kind") == "offline-assets" and marker.get("formatVersion") == 1',
    '        if not owned or current.st_dev != expected.get("dev") or current.st_ino != expected.get("ino"):',
    '            raise RuntimeError("offline output identity changed before cleanup")',
    '        for child in os.listdir(target_fd): remove_at(target_fd, child)',
    '    finally:',
    '        os.close(target_fd)',
    '    current = os.stat(sys.argv[2], dir_fd=parent_fd, follow_symlinks=False)',
    '    if current.st_dev != expected.get("dev") or current.st_ino != expected.get("ino"):',
    '        raise RuntimeError("offline output identity changed during cleanup")',
    '    os.rmdir(sys.argv[2], dir_fd=parent_fd)',
    "elif sys.argv[1] == 'inspect':",
    '    try:',
    '        target_fd = os.open(sys.argv[2], os.O_RDONLY | os.O_DIRECTORY | getattr(os, "O_NOFOLLOW", 0), dir_fd=parent_fd)',
    '    except FileNotFoundError:',
    '        print("null")',
    '    else:',
    '        try:',
    '            current = os.fstat(target_fd)',
    '            marker_fd = os.open(".st-iot-offline-assets-owned.json", os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0), dir_fd=target_fd)',
    '            try: marker = json.loads(os.read(marker_fd, 4096).decode("utf-8"))',
    '            finally: os.close(marker_fd)',
    '            owned = marker.get("product") == "st-iot-bridge" and marker.get("kind") == "offline-assets" and marker.get("formatVersion") == 1',
    '            print(json.dumps({"dev": current.st_dev, "ino": current.st_ino, "owned": owned}))',
    '        finally:',
    '            os.close(target_fd)',
    "else: raise RuntimeError('unknown directory-bound operation')",
  ].join('\n');

  function safeEntry(value) {
    const entry = String(value || '');
    if (!entry || entry === '.' || entry === '..' || path.basename(entry) !== entry) {
      throw new Error(`unsafe directory-bound entry: ${value}`);
    }
    return entry;
  }

  function operation(kind, from, to = '') {
    const args = ['-I', '-c', helper, kind, safeEntry(from)];
    if (kind === 'rename') args.push(safeEntry(to));
    if (kind === 'remove-matching') args.push(JSON.stringify(to));
    const result = spawnSync(pythonCommand, args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe', descriptor],
    });
    if (result.error || result.status !== 0) {
      throw new Error(`directory-bound ${kind} failed: ${String(result.stderr || result.error?.message || '').trim()}`);
    }
    return String(result.stdout || '').trim();
  }

  return {
    rename(from, to) { operation('rename', from, to); },
    remove(entry, identity) {
      if (!identity || !Number.isInteger(identity.dev) || !Number.isInteger(identity.ino)) {
        throw new Error('directory-bound cleanup requires the original output identity');
      }
      operation('remove-matching', entry, identity);
    },
    inspect(entry) { return JSON.parse(operation('inspect', entry)); },
    close() { fs.closeSync(descriptor); },
  };
}

function replaceOutputAtomically({
  output,
  stage,
  expectedParent = null,
  beforeFinalRename = null,
  beforeRename = null,
  beforeRemove = null,
  pythonCommand = '/usr/bin/python3',
  expectedOutput = undefined,
}) {
  output = canonicalOutputPath(output);
  stage = canonicalOutputPath(stage);
  const parentIdentity = assertOutputParentIdentity(output, expectedParent);
  const parent = path.dirname(output);
  if (path.dirname(stage) !== parent) throw new Error('offline output and staging directory must share one parent');
  const outputEntry = path.basename(output);
  const stageEntry = path.basename(stage);
  const backupEntry = `.${outputEntry}.previous-${crypto.randomUUID()}`;
  const originalOutput = expectedOutput === undefined ? readOwnedOutputIdentity(output) : expectedOutput;
  const hadOutput = Boolean(originalOutput);
  const bound = createDirectoryBoundFilesystem(parent, parentIdentity, pythonCommand);
  let installed = false;
  let backedUp = false;
  const rename = (from, to, operation) => {
    if (beforeRename) beforeRename({ from, to, operation });
    bound.rename(from, to);
  };
  const sameOutputIdentity = (actual) => Boolean(actual)
    && actual.owned === true
    && actual.dev === originalOutput.dev
    && actual.ino === originalOutput.ino;
  try {
    const currentOutput = bound.inspect(outputEntry);
    if (hadOutput ? !sameOutputIdentity(currentOutput) : currentOutput !== null) {
      throw new Error('offline output identity changed before replacement');
    }
    if (hadOutput) {
      rename(outputEntry, backupEntry, 'backup-current-output');
      backedUp = true;
      const backupIdentity = bound.inspect(backupEntry);
      if (!sameOutputIdentity(backupIdentity)) {
        rename(backupEntry, outputEntry, 'restore-unexpected-output');
        backedUp = false;
        throw new Error('offline output identity changed during backup');
      }
    }
    assertOutputParentIdentity(output, parentIdentity);
    if (beforeFinalRename) beforeFinalRename({ output, stage });
    assertOutputParentIdentity(output, parentIdentity);
    rename(stageEntry, outputEntry, 'install-new-output');
    installed = true;
    assertOutputParentIdentity(output, parentIdentity);
  } catch (error) {
    let failure = error;
    try {
      if (installed) rename(outputEntry, stageEntry, 'rollback-new-output');
      if (backedUp) rename(backupEntry, outputEntry, 'restore-current-output');
    } catch (rollbackError) {
      failure = new AggregateError([error, rollbackError], 'offline output replacement and rollback both failed');
    }
    bound.close();
    throw failure;
  }
  if (hadOutput) {
    try {
      if (beforeRemove) beforeRemove({ entry: backupEntry, operation: 'remove-backup' });
      bound.remove(backupEntry, originalOutput);
    } catch (cleanupError) {
      console.warn(`offline output replaced; previous output cleanup is pending: ${cleanupError.message || cleanupError}`);
    }
  }
  bound.close();
}

function copyPackageFiles(source, destination) {
  fs.mkdirSync(destination, { recursive: true });
  for (const file of ['package.json', 'package-lock.json']) {
    const from = path.join(source, file);
    if (!fs.statSync(from, { throwIfNoEntry: false })?.isFile()) throw new Error(`missing ${from}`);
    fs.copyFileSync(from, path.join(destination, file));
  }
}

function normalizedLicense(value) {
  if (typeof value === 'string') return value.trim() || 'NOASSERTION';
  if (Array.isArray(value)) return value.map(normalizedLicense).join(' OR ') || 'NOASSERTION';
  if (value && typeof value === 'object') return normalizedLicense(value.type || value.name);
  return 'NOASSERTION';
}

function collectNpmLicenses(projectDir, projectId, omitDev, target) {
  const lock = JSON.parse(fs.readFileSync(path.join(projectDir, 'package-lock.json'), 'utf8'));
  for (const [location, locked] of Object.entries(lock.packages || {})) {
    if (!location.includes('node_modules/') || (omitDev && locked.dev)) continue;
    const packageFile = path.join(projectDir, location, 'package.json');
    if (!fs.statSync(packageFile, { throwIfNoEntry: false })?.isFile()) continue;
    const installed = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
    const name = String(installed.name || '').trim();
    const version = String(installed.version || locked.version || '').trim();
    if (!name || !version) continue;
    const key = `npm:${name}@${version}`;
    const current = target.get(key) || {
      ecosystem: 'npm',
      name,
      version,
      license: normalizedLicense(installed.license || locked.license),
      repository: typeof installed.repository === 'string' ? installed.repository : installed.repository?.url || '',
      projects: [],
    };
    if (!current.projects.includes(projectId)) current.projects.push(projectId);
    target.set(key, current);
  }
}

function generateSbom(projectDir, projectId, sbomDir, omitDev) {
  const args = ['sbom', '--package-lock-only', '--sbom-format', 'cyclonedx'];
  if (omitDev) args.push('--omit=dev');
  const result = run('npm', args, { cwd: projectDir });
  const parsed = JSON.parse(result.stdout);
  if (parsed.bomFormat !== 'CycloneDX') throw new Error(`npm did not generate CycloneDX for ${projectId}`);
  fs.mkdirSync(sbomDir, { recursive: true });
  fs.writeFileSync(path.join(sbomDir, `${projectId}.cdx.json`), `${JSON.stringify(parsed, null, 2)}\n`);
}

function npmCiWithFallback(projectDir, cacheDir, electronCache, omitDev) {
  const common = [
    'ci',
    '--ignore-scripts',
    '--no-audit',
    '--fund=false',
    '--prefer-online',
    `--cache=${cacheDir}`,
  ];
  if (omitDev) common.push('--omit=dev');
  const env = {
    ...process.env,
    npm_config_cache: cacheDir,
    PUPPETEER_SKIP_DOWNLOAD: '1',
    electron_config_cache: electronCache,
  };
  let lastError;
  for (const args of [common, [...common, `--registry=${NPM_MIRROR}`]]) {
    fs.rmSync(path.join(projectDir, 'node_modules'), { recursive: true, force: true });
    try {
      run('npm', args, { cwd: projectDir, env, capture: false });
      const verifyArgs = ['ls', '--depth=0'];
      if (omitDev) verifyArgs.push('--omit=dev');
      run('npm', verifyArgs, { cwd: projectDir, env });
      return;
    } catch (error) {
      lastError = error;
      log(`dependency source failed for ${path.basename(projectDir)}; trying fallback`);
    }
  }
  throw lastError || new Error(`npm cache build failed for ${projectDir}`);
}

function verifyNpmProjectOffline(projectDir, cacheDir, electronCache, omitDev) {
  const args = [
    'ci',
    '--offline',
    '--no-audit',
    '--fund=false',
    `--cache=${cacheDir}`,
  ];
  if (omitDev) args.push('--omit=dev');
  const env = {
    ...process.env,
    npm_config_cache: cacheDir,
    npm_config_offline: 'true',
    electron_config_cache: electronCache,
    ELECTRON_MIRROR: '',
    npm_config_electron_mirror: '',
    PUPPETEER_SKIP_DOWNLOAD: '1',
  };
  fs.rmSync(path.join(projectDir, 'node_modules'), { recursive: true, force: true });
  run('npm', args, { cwd: projectDir, env, capture: false });
  const verifyArgs = ['ls', '--depth=0'];
  if (omitDev) verifyArgs.push('--omit=dev');
  run('npm', verifyArgs, { cwd: projectDir, env });
}

function buildNpmCache({ projects, cacheDir, electronCache, sbomDir, licenses, workRoot }) {
  fs.mkdirSync(cacheDir, { recursive: true });
  for (const project of projects) {
    log(`caching npm project ${project.id}`);
    const working = fs.mkdtempSync(path.join(workRoot, `npm-${project.id}-`));
    try {
      copyPackageFiles(project.source, working);
      npmCiWithFallback(working, cacheDir, electronCache, project.omitDev);
      collectNpmLicenses(working, project.id, project.omitDev, licenses);
      generateSbom(working, project.id, sbomDir, project.omitDev);
      log(`verifying npm project ${project.id} from offline cache with lifecycle scripts`);
      verifyNpmProjectOffline(working, cacheDir, electronCache, project.omitDev);
    } finally {
      fs.rmSync(working, { recursive: true, force: true });
    }
  }
}

function packageLockFingerprint(projects) {
  const hash = crypto.createHash('sha256');
  for (const project of projects) {
    hash.update(`\0${project.id}\0`);
    hash.update(fs.readFileSync(path.join(project.source, 'package-lock.json')));
    hash.update(project.omitDev ? '\0omit-dev' : '\0include-dev');
  }
  return hash.digest('hex').slice(0, 20);
}

function sanitizeNpmCache(cacheDir) {
  fs.rmSync(path.join(cacheDir, '_logs'), { recursive: true, force: true });
  fs.rmSync(path.join(cacheDir, '_update-notifier-last-checked'), { force: true });
}

function parsePythonMetadata(body) {
  const field = (name) => body.match(new RegExp(`^${name}:\\s*(.+)$`, 'mi'))?.[1]?.trim() || '';
  return {
    ecosystem: 'PyPI',
    name: field('Name'),
    version: field('Version'),
    license: field('License-Expression') || field('License') || 'NOASSERTION',
    repository: field('Project-URL'),
    projects: ['ble-runtime'],
    requiresDist: [...body.matchAll(/^Requires-Dist:\s*(.+)$/gmi)].map((match) => match[1].trim()),
  };
}

async function collectPythonLicenses(wheelDir, licenses) {
  const wheels = [];
  for (const file of fs.readdirSync(wheelDir).filter((name) => name.endsWith('.whl')).sort()) {
    const wheel = path.join(wheelDir, file);
    const body = run('unzip', ['-p', wheel, '*.dist-info/METADATA']).stdout;
    const metadata = parsePythonMetadata(body);
    if (!metadata.name || !metadata.version) throw new Error(`wheel metadata is incomplete: ${file}`);
    licenses.set(`pypi:${metadata.name}@${metadata.version}`, metadata);
    wheels.push({
      file,
      name: metadata.name,
      version: metadata.version,
      sha256: await sha256File(wheel),
      requiresDist: metadata.requiresDist,
    });
  }
  return wheels;
}

function generatePythonSbom(wheels, sbomDir) {
  const sbom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber: `urn:uuid:${crypto.randomUUID()}`,
    version: 1,
    metadata: { component: { type: 'application', name: 'st-iot-bridge-ble-runtime' } },
    components: wheels.map((wheel) => ({
      type: 'library',
      name: wheel.name,
      version: wheel.version,
      purl: `pkg:pypi/${encodeURIComponent(wheel.name.toLowerCase().replace(/_/g, '-'))}@${wheel.version}`,
      hashes: [{ alg: 'SHA-256', content: wheel.sha256 }],
    })),
  };
  fs.writeFileSync(path.join(sbomDir, 'python.cdx.json'), `${JSON.stringify(sbom, null, 2)}\n`);
}

async function buildWheelhouse({ python, pythonSpec, wheelDir, licenses, metadataDir, sbomDir, workRoot }) {
  fs.mkdirSync(wheelDir, { recursive: true });
  const requirements = path.join(SOURCE_ROOT, 'integrations', 'control-panel', 'backend', 'inner-tools', 'requirements.txt');
  const common = ['-m', 'pip', 'download', '--disable-pip-version-check', '--only-binary=:all:', '--dest', wheelDir, '--requirement', requirements];
  let downloaded = false;
  for (const args of [common, [...common, '--index-url', PYPI_MIRROR]]) {
    try {
      run(python, args, { capture: false });
      downloaded = true;
      break;
    } catch (_) {
      log('Python dependency source failed; trying fallback');
    }
  }
  if (!downloaded) throw new Error('failed to build Python wheelhouse');

  const checkRoot = fs.mkdtempSync(path.join(workRoot, 'wheel-check-'));
  try {
    run(python, ['-m', 'venv', checkRoot], { capture: false });
    const venvPython = path.join(checkRoot, 'bin', 'python3');
    run(venvPython, ['-m', 'pip', 'install', '--disable-pip-version-check', '--no-index', '--find-links', wheelDir, '--requirement', requirements], { capture: false });
    run(venvPython, ['-c', 'import bleak; print(bleak.__version__ if hasattr(bleak, "__version__") else bleak.__package__)']);
  } finally {
    fs.rmSync(checkRoot, { recursive: true, force: true });
  }
  const wheels = await collectPythonLicenses(wheelDir, licenses);
  generatePythonSbom(wheels, sbomDir);
  fs.writeFileSync(path.join(metadataDir, 'python-lock.json'), `${JSON.stringify({
    pythonVersion: pythonSpec.version,
    abi: pythonSpec.abi,
    requirementsSha256: await sha256File(requirements),
    wheels,
  }, null, 2)}\n`);
}

function writeCoreLicenses({ metadataDir, stSource, nodeArchive, nodeVersion, electronArchive, pythonArchive, pythonVersion }) {
  const destination = path.join(metadataDir, 'core-licenses');
  fs.mkdirSync(destination, { recursive: true });
  fs.copyFileSync(path.join(stSource, 'LICENSE'), path.join(destination, 'SillyTavern-AGPL-3.0.txt'));
  fs.writeFileSync(
    path.join(destination, 'Node.js-MIT.txt'),
    runBuffer('/usr/bin/tar', ['-xOf', nodeArchive, `node-v${nodeVersion}-darwin-${process.arch}/LICENSE`]),
  );
  fs.writeFileSync(path.join(destination, 'Electron-MIT.txt'), runBuffer('unzip', ['-p', electronArchive, 'LICENSE']));
  fs.writeFileSync(
    path.join(destination, 'Electron-Chromium-third-party.html'),
    runBuffer('unzip', ['-p', electronArchive, 'LICENSES.chromium.html']),
  );
  fs.writeFileSync(
    path.join(destination, 'Python-PSF.txt'),
    runBuffer('/usr/bin/tar', ['-xOf', pythonArchive, `python/lib/python${pythonVersion.split('.').slice(0, 2).join('.')}/LICENSE.txt`]),
  );
}

function extractPortablePython(archive, destination, spec) {
  const listing = run('/usr/bin/tar', ['-tzf', archive]).stdout.split(/\r?\n/).filter(Boolean);
  if (!listing.length) throw new Error('portable Python archive is empty');
  for (const entry of listing) {
    const normalized = entry.replace(/\\/g, '/');
    const parts = normalized.split('/').filter(Boolean);
    if (normalized.startsWith('/') || parts.includes('..') || parts[0] !== spec.artifact.archiveRoot) {
      throw new Error(`portable Python archive contains unsafe path: ${entry}`);
    }
  }
  run('/usr/bin/tar', ['-xzf', archive, '-C', destination], { capture: false });
  const python = path.join(destination, spec.artifact.archiveRoot, 'bin', 'python3');
  const version = run(python, ['--version']).stdout.trim();
  if (version !== `Python ${spec.version}`) throw new Error(`portable Python version mismatch: ${version}`);
  return python;
}

async function fixedDownload({ urls, destination, cacheDir, sha256, label }) {
  log(`downloading ${label}`);
  fs.mkdirSync(cacheDir, { recursive: true });
  const cached = path.join(cacheDir, path.basename(destination));
  await downloadArchive({
    urls,
    destination: cached,
    expectedSha256: sha256,
    retries: 2,
    timeoutMs: 180_000,
    onProgress(event) {
      if (event.phase === 'download-complete' || event.phase === 'download-cache') log(`${label}: ${event.message}`);
    },
  });
  fs.copyFileSync(cached, destination);
}

async function main() {
  if (hasFlag('--help')) {
    console.log('Usage: node scripts/build-offline-assets.js [--output <directory>] [--force]');
    return;
  }
  const output = assertSafeOutputPath(
    option('--output', path.join(SOURCE_ROOT, 'dist', 'offline-assets', `${process.platform}-${process.arch}`, 'offline')),
    { force: hasFlag('--force') },
  );
  if (fs.existsSync(output) && !hasFlag('--force')) throw new Error(`output already exists: ${output}; use --force to replace generated assets`);

  const specs = releaseSpecs(SOURCE_ROOT);
  const parent = path.dirname(output);
  const stage = path.join(parent, `.${path.basename(output)}.staging-${crypto.randomUUID()}`);
  const explicitDownloadCache = option('--download-cache', '').trim();
  const managedRun = createManagedRunRoot({
    prefix: 'st-offline-build-',
    label: '完整离线资源构建',
    estimatedBytes: 10 * GIB,
    additionalAllocations: [
      { label: '离线包 staging 与最终输出', targetPath: parent, estimatedBytes: 6 * GIB },
      ...(explicitDownloadCache
        ? [{ label: '用户指定下载缓存', targetPath: explicitDownloadCache, estimatedBytes: 4 * GIB }]
        : []),
    ],
  });
  const tempRoot = managedRun.root;
  const downloadCache = path.resolve(explicitDownloadCache || path.join(tempRoot, 'download-cache', specs.key));
  fs.mkdirSync(parent, { recursive: true });
  const outputParent = assertOutputParentIdentity(output);
  assertSafeOutputPath(output, { force: hasFlag('--force') });
  const expectedOutput = readOwnedOutputIdentity(output);
  let stageIdentity = null;
  const cleanupStage = () => {
    if (!stageIdentity) return;
    assertOutputParentIdentity(output, outputParent);
    const bound = createDirectoryBoundFilesystem(parent, outputParent, '/usr/bin/python3');
    try {
      const current = bound.inspect(path.basename(stage));
      if (current === null) return;
      if (!current.owned || current.dev !== stageIdentity.dev || current.ino !== stageIdentity.ino) {
        throw new Error('offline staging identity changed before cleanup');
      }
      bound.remove(path.basename(stage), stageIdentity);
      stageIdentity = null;
    } finally {
      bound.close();
    }
  };
  managedRun.setSignalCleanup(cleanupStage);
  fs.mkdirSync(stage, { recursive: true, mode: 0o700 });
  try {
    const stArchive = path.join(stage, specs.sillyTavern.archiveFile);
    const nodeArchive = path.join(stage, specs.node.artifact.file);
    const pythonArchive = path.join(stage, specs.python.artifact.file);
    const electronDir = path.join(stage, 'electron-cache', specs.key);
    const electronArchive = path.join(stage, electronCacheRelative(specs));
    fs.mkdirSync(path.dirname(electronArchive), { recursive: true });
    writeOutputMarker(stage);
    stageIdentity = readOwnedOutputIdentity(stage);
    fs.copyFileSync(path.join(SOURCE_ROOT, 'offline', 'README.md'), path.join(stage, 'README.md'));

    await fixedDownload({
      urls: specs.sillyTavern.downloadUrls,
      destination: stArchive,
      cacheDir: downloadCache,
      sha256: specs.sillyTavern.sha256,
      label: `SillyTavern ${specs.sillyTavern.version}`,
    });
    await fixedDownload({
      urls: [
        `${specs.node.baseUrl}/${specs.node.artifact.file}`,
        `${specs.node.mirrorBaseUrl}/${specs.node.artifact.file}`,
      ],
      destination: nodeArchive,
      cacheDir: downloadCache,
      sha256: specs.node.artifact.sha256,
      label: `Node.js ${specs.node.version}`,
    });
    await fixedDownload({
      urls: specs.electron.artifact.downloadUrls,
      destination: electronArchive,
      cacheDir: downloadCache,
      sha256: specs.electron.artifact.sha256,
      label: `Electron ${specs.electron.version}`,
    });
    await fixedDownload({
      urls: specs.python.artifact.downloadUrls,
      destination: pythonArchive,
      cacheDir: downloadCache,
      sha256: specs.python.artifact.sha256,
      label: `Python ${specs.python.version}`,
    });

    const stSource = path.join(tempRoot, 'SillyTavern-release');
    await installArchiveAtomically({
      archivePath: stArchive,
      targetDir: stSource,
      manifest: specs.sillyTavern,
    });
    const python = extractPortablePython(pythonArchive, tempRoot, specs.python);

    const metadataDir = path.join(stage, 'metadata');
    const sbomDir = path.join(metadataDir, 'sbom');
    const licenses = new Map();
    const npmProjects = [
      { id: 'plugin', source: SOURCE_ROOT, omitDev: true },
      { id: 'sillytavern', source: stSource, omitDev: false },
      { id: 'control-panel', source: path.join(SOURCE_ROOT, 'integrations', 'control-panel'), omitDev: true },
      { id: 'control-backend', source: path.join(SOURCE_ROOT, 'integrations', 'control-panel', 'backend'), omitDev: false },
      { id: 'control-frontend', source: path.join(SOURCE_ROOT, 'integrations', 'control-panel', 'frontend'), omitDev: false },
    ];
    const npmBuildCache = path.join(downloadCache, `npm-cache-${packageLockFingerprint(npmProjects)}`);
    buildNpmCache({
      cacheDir: npmBuildCache,
      electronCache: electronDir,
      sbomDir,
      licenses,
      projects: npmProjects,
      workRoot: tempRoot,
    });
    sanitizeNpmCache(npmBuildCache);
    fs.cpSync(npmBuildCache, path.join(stage, 'npm-cache', specs.key), { recursive: true });
    await buildWheelhouse({
      python,
      pythonSpec: specs.python,
      wheelDir: path.join(stage, 'python-wheels', specs.key),
      licenses,
      metadataDir,
      sbomDir,
      workRoot: tempRoot,
    });
    writeCoreLicenses({
      metadataDir,
      stSource,
      nodeArchive,
      nodeVersion: specs.node.version,
      electronArchive,
      pythonArchive,
      pythonVersion: specs.python.version,
    });
    fs.writeFileSync(
      path.join(metadataDir, 'THIRD_PARTY_LICENSES.json'),
      `${JSON.stringify({ generatedAt: new Date().toISOString(), packages: [...licenses.values()].sort((a, b) => `${a.ecosystem}:${a.name}@${a.version}`.localeCompare(`${b.ecosystem}:${b.name}@${b.version}`)) }, null, 2)}\n`,
    );
    const sourceHead = run('git', ['rev-parse', 'HEAD']).stdout.trim();
    const sourceDirty = Boolean(run('git', ['status', '--porcelain', '--untracked-files=all']).stdout.trim());
    const sourceCommit = `${sourceHead}${sourceDirty ? '+working-tree' : ''}`;
    await createOfflineAssetManifest({ assetsRoot: stage, sourceRoot: SOURCE_ROOT, sourceCommit });
    const verified = await verifyOfflineAssetManifest({ assetsRoot: stage, sourceRoot: SOURCE_ROOT });

    replaceOutputAtomically({ output, stage, expectedParent: outputParent, expectedOutput, pythonCommand: python });
    console.log(JSON.stringify({ ...verified, output }, null, 2));
  } finally {
    try {
      cleanupStage();
    } catch (_) {
      // Never clean a path after its parent identity changed.
    }
    managedRun.cleanup();
  }
}

module.exports = {
  OUTPUT_MARKER,
  OUTPUT_MARKER_VALUE,
  assertNoSymlinkAncestors,
  assertOutputParentIdentity,
  assertSafeOutputPath,
  createDirectoryBoundFilesystem,
  readOwnedOutputIdentity,
  replaceOutputAtomically,
  writeOutputMarker,
};

if (require.main === module) {
  main().catch((error) => {
    console.error(`Offline asset build failed: ${error.message || error}`);
    process.exitCode = 1;
  });
}
