#!/usr/bin/env node

const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  createOfflineAssetManifest,
  releaseSpecs,
  verifyOfflineAssetManifest,
} = require('./offline-assets');
const {
  downloadArchive,
  installArchiveAtomically,
} = require('./sillytavern-acquisition');

const SOURCE_ROOT = path.resolve(__dirname, '..');
const NPM_MIRROR = 'https://registry.npmmirror.com';
const PYPI_MIRROR = 'https://pypi.tuna.tsinghua.edu.cn/simple';

function option(name, fallback = '') {
  const index = process.argv.indexOf(name);
  return index >= 0 ? String(process.argv[index + 1] || '') : fallback;
}

function hasFlag(name) {
  return process.argv.includes(name);
}

function run(command, args, { cwd = SOURCE_ROOT, env = process.env, capture = true, maxBuffer = 128 * 1024 * 1024 } = {}) {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: capture ? 'utf8' : undefined,
    stdio: capture ? 'pipe' : 'inherit',
    maxBuffer,
  });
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

function buildNpmCache({ projects, cacheDir, electronCache, sbomDir, licenses }) {
  fs.mkdirSync(cacheDir, { recursive: true });
  for (const project of projects) {
    log(`caching npm project ${project.id}`);
    const working = fs.mkdtempSync(path.join(os.tmpdir(), `st-offline-${project.id}-`));
    try {
      copyPackageFiles(project.source, working);
      npmCiWithFallback(working, cacheDir, electronCache, project.omitDev);
      collectNpmLicenses(working, project.id, project.omitDev, licenses);
      generateSbom(working, project.id, sbomDir, project.omitDev);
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

function parsePythonMetadata(body) {
  const field = (name) => body.match(new RegExp(`^${name}:\\s*(.+)$`, 'mi'))?.[1]?.trim() || '';
  return {
    ecosystem: 'PyPI',
    name: field('Name'),
    version: field('Version'),
    license: field('License-Expression') || field('License') || 'NOASSERTION',
    repository: field('Project-URL'),
    projects: ['ble-runtime'],
  };
}

function collectPythonLicenses(wheelDir, licenses) {
  for (const file of fs.readdirSync(wheelDir).filter((name) => name.endsWith('.whl')).sort()) {
    const wheel = path.join(wheelDir, file);
    const body = run('unzip', ['-p', wheel, '*.dist-info/METADATA']).stdout;
    const metadata = parsePythonMetadata(body);
    if (!metadata.name || !metadata.version) throw new Error(`wheel metadata is incomplete: ${file}`);
    licenses.set(`pypi:${metadata.name}@${metadata.version}`, metadata);
  }
}

function buildWheelhouse({ wheelDir, licenses }) {
  fs.mkdirSync(wheelDir, { recursive: true });
  const requirements = path.join(SOURCE_ROOT, 'integrations', 'control-panel', 'backend', 'inner-tools', 'requirements.txt');
  const common = ['-m', 'pip', 'download', '--disable-pip-version-check', '--only-binary=:all:', '--dest', wheelDir, '--requirement', requirements];
  let downloaded = false;
  for (const args of [common, [...common, '--index-url', PYPI_MIRROR]]) {
    try {
      run('python3', args, { capture: false });
      downloaded = true;
      break;
    } catch (_) {
      log('Python dependency source failed; trying fallback');
    }
  }
  if (!downloaded) throw new Error('failed to build Python wheelhouse');

  const checkRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'st-offline-wheel-check-'));
  try {
    run('python3', ['-m', 'venv', checkRoot], { capture: false });
    const python = path.join(checkRoot, 'bin', 'python3');
    run(python, ['-m', 'pip', 'install', '--disable-pip-version-check', '--no-index', '--find-links', wheelDir, '--requirement', requirements], { capture: false });
    run(python, ['-c', 'import bleak; print(bleak.__version__ if hasattr(bleak, "__version__") else bleak.__package__)']);
  } finally {
    fs.rmSync(checkRoot, { recursive: true, force: true });
  }
  collectPythonLicenses(wheelDir, licenses);
}

function writeCoreLicenses({ metadataDir, stSource, nodeArchive, nodeVersion, electronArchive }) {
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
  const output = path.resolve(option('--output', path.join(SOURCE_ROOT, 'dist', 'offline-assets', `${process.platform}-${process.arch}`, 'offline')));
  if (output === SOURCE_ROOT || output === path.parse(output).root) throw new Error('unsafe offline output path');
  if (fs.existsSync(output) && !hasFlag('--force')) throw new Error(`output already exists: ${output}; use --force to replace generated assets`);

  const specs = releaseSpecs(SOURCE_ROOT);
  const downloadCache = path.resolve(option(
    '--download-cache',
    path.join(os.homedir(), 'Library', 'Caches', 'st-iot-bridge', 'offline-builder', specs.key),
  ));
  const parent = path.dirname(output);
  const stage = path.join(parent, `.${path.basename(output)}.staging-${process.pid}-${Date.now()}`);
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'st-offline-build-'));
  fs.mkdirSync(parent, { recursive: true });
  fs.mkdirSync(stage, { recursive: true });
  try {
    const stArchive = path.join(stage, specs.sillyTavern.archiveFile);
    const nodeArchive = path.join(stage, specs.node.artifact.file);
    const electronDir = path.join(stage, 'electron-cache', specs.key);
    const electronArchive = path.join(electronDir, specs.electron.artifact.file);
    fs.mkdirSync(electronDir, { recursive: true });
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

    const stSource = path.join(tempRoot, 'SillyTavern-release');
    await installArchiveAtomically({
      archivePath: stArchive,
      targetDir: stSource,
      manifest: specs.sillyTavern,
    });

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
    });
    fs.cpSync(npmBuildCache, path.join(stage, 'npm-cache', specs.key), { recursive: true });
    buildWheelhouse({ wheelDir: path.join(stage, 'python-wheels', specs.key), licenses });
    writeCoreLicenses({ metadataDir, stSource, nodeArchive, nodeVersion: specs.node.version, electronArchive });
    fs.writeFileSync(
      path.join(metadataDir, 'THIRD_PARTY_LICENSES.json'),
      `${JSON.stringify({ generatedAt: new Date().toISOString(), packages: [...licenses.values()].sort((a, b) => `${a.ecosystem}:${a.name}@${a.version}`.localeCompare(`${b.ecosystem}:${b.name}@${b.version}`)) }, null, 2)}\n`,
    );
    const sourceCommit = run('git', ['rev-parse', 'HEAD']).stdout.trim();
    await createOfflineAssetManifest({ assetsRoot: stage, sourceRoot: SOURCE_ROOT, sourceCommit });
    const verified = await verifyOfflineAssetManifest({ assetsRoot: stage, sourceRoot: SOURCE_ROOT });

    if (fs.existsSync(output)) fs.rmSync(output, { recursive: true, force: true });
    fs.renameSync(stage, output);
    console.log(JSON.stringify({ ...verified, output }, null, 2));
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`Offline asset build failed: ${error.message || error}`);
  process.exitCode = 1;
});
