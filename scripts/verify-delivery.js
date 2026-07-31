#!/usr/bin/env node

const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createFingerprintGuard, validateDeliverySnapshotTicket } = require('./red-team-offline-evidence');
const { deliveryCheckEnvironmentFor } = require('./delivery-check-environment');

const ROOT = path.resolve(__dirname, '..');
const FULL = process.argv.includes('--full');
const REPORT_DIR = path.resolve(
  process.env.ST_IOT_DELIVERY_REPORT_DIR
    || path.join(os.homedir(), '.cache', 'st-iot-bridge', 'delivery'),
);
const QUALITY_LEDGER = 'integrations/control-panel/docs/agent/quality-decay-ledger.md';
const DUPLICATE_FILES = [
  ['.env.example', 'integrations/sillytavern/.env.example'],
  ['index.js', 'integrations/sillytavern/index.js'],
  ['install-integrated.cmd', 'integrations/sillytavern/install-integrated.cmd'],
  ['install-integrated.sh', 'integrations/sillytavern/install-integrated.sh'],
  ['install-macos.command', 'integrations/sillytavern/install-macos.command'],
  ['install-windows.cmd', 'integrations/sillytavern/install-windows.cmd'],
  ['install-windows.ps1', 'integrations/sillytavern/install-windows.ps1'],
  ['install.sh', 'integrations/sillytavern/install.sh'],
  ['package-lock.json', 'integrations/sillytavern/package-lock.json'],
  ['test-install.js', 'integrations/sillytavern/test-install.js'],
  ['test-disk-run-guard.js', 'integrations/sillytavern/test-disk-run-guard.js'],
  ['test-installer-runtime.js', 'integrations/sillytavern/test-installer-runtime.js'],
  ['test-installer-node.js', 'integrations/sillytavern/test-installer-node.js'],
  ['test-installer-sources.js', 'integrations/sillytavern/test-installer-sources.js'],
  ['test-node-bootstrap.js', 'integrations/sillytavern/test-node-bootstrap.js'],
  ['test-sillytavern-acquisition.js', 'integrations/sillytavern/test-sillytavern-acquisition.js'],
  ['test-smoke.js', 'integrations/sillytavern/test-smoke.js'],
];
const DUPLICATE_TREES = [
  ['src', 'integrations/sillytavern/src'],
  ['ui', 'integrations/sillytavern/ui'],
  ['scripts', 'integrations/sillytavern/scripts'],
];
const SOURCE_ONLY_TREE_FILES = {
  scripts: new Set([
    'dev-keep.sh',
    'dev-up.sh',
    'quick-start.sh',
    'verify-ble-mutations.js',
    'verify-ble-protocol.js',
    'verify-delivery.js',
    'verify-installer-node-mutation.js',
    'verify-installer-hardening-mutations.js',
    'delivery-check-environment.js',
    'offline-test-fixture.js',
    'red-team-offline-evidence.js',
    'release-report-collection.js',
    'verify-release-snapshot.js',
    'verify-red-team.js',
    'verify-workflow-supply-chain.js',
  ]),
};
const EXECUTABLE_INSTALLERS = ['install-integrated.sh', 'install-integrated.cmd'];
const RUN_ID = String(process.env.ST_IOT_DELIVERY_RUN_ID || '');

function gitLines(args) {
  const result = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    throw new Error(result.error?.message || result.stderr || `git ${args.join(' ')} failed`);
  }
  return String(result.stdout || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function workingTreeFingerprint() {
  const hash = crypto.createHash('sha256');
  hash.update(gitLines(['rev-parse', 'HEAD']).join('\n'));
  const files = [...new Set([
    ...gitLines(['diff', '--name-only', 'HEAD']),
    ...gitLines(['ls-files', '--others', '--exclude-standard']),
  ])].sort();
  for (const file of files) {
    hash.update(`\0${file}\0`);
    const absolute = path.join(ROOT, file);
    if (!fs.existsSync(absolute)) {
      hash.update('deleted');
      continue;
    }
    const stat = fs.statSync(absolute);
    hash.update(String(stat.mode & 0o777));
    if (stat.isFile()) hash.update(fs.readFileSync(absolute));
  }
  return hash.digest('hex');
}

function isProductCode(file) {
  if (!file || file === QUALITY_LEDGER || file.startsWith('docs/') || file.includes('/docs/')) return false;
  return /\.(?:cjs|cmd|css|html|js|json|jsx|mjs|ps1|py|sh|ts|tsx|vue)$/i.test(file);
}

function checkQualityDecayLedger() {
  const ledgerPath = path.join(ROOT, QUALITY_LEDGER);
  if (!fs.existsSync(ledgerPath)) throw new Error(`missing ${QUALITY_LEDGER}`);
  const ledger = fs.readFileSync(ledgerPath, 'utf8');
  for (const required of ['修改前隐患', '本轮攻击性用例', '修改后证据', '质量维度评估', '丢失与残余']) {
    if (!ledger.includes(required)) throw new Error(`${QUALITY_LEDGER} missing section: ${required}`);
  }

  let changed = [
    ...gitLines(['diff', '--name-only', 'HEAD']),
    ...gitLines(['ls-files', '--others', '--exclude-standard']),
  ];
  changed = [...new Set(changed)];
  const scope = changed.length ? 'working diff' : 'latest commit';
  if (!changed.length) changed = gitLines(['show', '--pretty=format:', '--name-only', 'HEAD']);
  const productChanges = changed.filter(isProductCode);
  if (productChanges.length > 0 && !changed.includes(QUALITY_LEDGER)) {
    throw new Error(`product code changed in ${scope} without updating ${QUALITY_LEDGER}`);
  }
}

function checkDuplicateFiles() {
  for (const [left, right] of DUPLICATE_FILES) {
    const leftPath = path.join(ROOT, left);
    const rightPath = path.join(ROOT, right);
    const leftBody = fs.readFileSync(leftPath);
    const rightBody = fs.readFileSync(rightPath);
    if (!leftBody.equals(rightBody)) throw new Error(`delivery copies drifted: ${left} != ${right}`);
    if (process.platform !== 'win32') {
      const leftMode = fs.statSync(leftPath).mode & 0o111;
      const rightMode = fs.statSync(rightPath).mode & 0o111;
      if (leftMode !== rightMode) throw new Error(`delivery copy modes drifted: ${left} != ${right}`);
    }
  }

  function treeFiles(treeRoot) {
    const files = [];
    const pending = [treeRoot];
    while (pending.length) {
      const current = pending.pop();
      for (const entry of fs.readdirSync(path.join(ROOT, current), { withFileTypes: true })) {
        const relativePath = path.join(current, entry.name);
        if (entry.isDirectory()) {
          pending.push(relativePath);
          continue;
        }
        if (!entry.isFile()) continue;
        files.push(path.relative(treeRoot, relativePath));
      }
    }
    return files.sort();
  }

  for (const [sourceRoot, copyRoot] of DUPLICATE_TREES) {
    const sourceFiles = treeFiles(sourceRoot);
    const copyFiles = treeFiles(copyRoot);
    const expectedCopyFiles = sourceFiles.filter((file) => !SOURCE_ONLY_TREE_FILES[sourceRoot]?.has(file));
    const expectedCopySet = new Set(expectedCopyFiles);
    const copySet = new Set(copyFiles);
    const unionFiles = [...new Set([...expectedCopyFiles, ...copyFiles])].sort();
    const missingFromCopy = unionFiles.filter((file) => expectedCopySet.has(file) && !copySet.has(file));
    const staleInCopy = unionFiles.filter((file) => copySet.has(file) && !expectedCopySet.has(file));
    if (missingFromCopy.length || staleInCopy.length) {
      throw new Error(`delivery tree file set drifted: ${sourceRoot} != ${copyRoot}; missing=${missingFromCopy.join(',') || '-'}; stale=${staleInCopy.join(',') || '-'}`);
    }
    for (const relative of expectedCopyFiles) {
        const source = path.join(sourceRoot, relative);
        const relativeCopy = path.join(copyRoot, relative);
        const sourcePath = path.join(ROOT, source);
        const copyPath = path.join(ROOT, relativeCopy);
        const sourceBody = fs.readFileSync(sourcePath);
        const copyBody = fs.readFileSync(copyPath);
        if (!sourceBody.equals(copyBody)) {
          throw new Error(`delivery copies drifted: ${source} != ${relativeCopy}`);
        }
        if (process.platform !== 'win32') {
          const sourceMode = fs.statSync(sourcePath).mode & 0o111;
          const copyMode = fs.statSync(copyPath).mode & 0o111;
          if (sourceMode !== copyMode) {
            throw new Error(`delivery copy modes drifted: ${source} != ${relativeCopy}`);
          }
        }
    }
  }

  const rootPackage = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const copyPackage = JSON.parse(fs.readFileSync(path.join(ROOT, 'integrations/sillytavern/package.json'), 'utf8'));
  for (const field of ['name', 'version', 'main', 'engines', 'dependencies']) {
    if (JSON.stringify(rootPackage[field]) !== JSON.stringify(copyPackage[field])) {
      throw new Error(`shared package metadata drifted: ${field}`);
    }
  }
  const expectedVersion = rootPackage.version;
  for (const file of ['README.md', 'integrations/sillytavern/README.md']) {
    const body = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (!body.includes(`v${expectedVersion}`)) throw new Error(`stale user-facing version in ${file}: expected v${expectedVersion}`);
  }
  for (const file of ['docs/RELEASE_NOTES.md', 'integrations/sillytavern/docs/RELEASE_NOTES.md']) {
    const body = fs.readFileSync(path.join(ROOT, file), 'utf8');
    if (!body.includes(`## ${expectedVersion}`)) throw new Error(`missing release notes for ${expectedVersion}: ${file}`);
  }
  for (const file of ['ui/manifest.json', 'integrations/sillytavern/ui/manifest.json']) {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
    if (manifest.version !== expectedVersion) throw new Error(`stale UI version in ${file}: ${manifest.version}`);
  }
}

function checkInstallerModes() {
  if (process.platform === 'win32') return;
  for (const file of EXECUTABLE_INSTALLERS) {
    const mode = fs.statSync(path.join(ROOT, file)).mode;
    if ((mode & 0o111) === 0) throw new Error(`installer is not executable: ${file}`);
  }
}

const checks = [
  { id: 'quality-decay', level: 'implemented', validate: checkQualityDecayLedger },
  { id: 'duplicate-delivery', level: 'implemented', validate: checkDuplicateFiles },
  { id: 'installer-modes', level: 'implemented', validate: checkInstallerModes },
  { id: 'diff', level: 'implemented', command: 'git', args: ['diff', '--check'] },
  { id: 'workflow-supply-chain', level: 'mock-tested', command: 'node', args: ['test-workflow-supply-chain.js'] },
  { id: 'plugin', level: 'mock-tested', command: 'npm', args: ['test'] },
  { id: 'offline-assets', level: 'mock-tested', command: 'npm', args: ['run', 'test:offline-assets'] },
  {
    id: 'ble-runtime-sources',
    level: 'mock-tested',
    command: 'npm',
    args: ['--prefix', 'integrations/control-panel', 'run', 'test:runtime-sources'],
  },
  {
    id: 'ui-contracts',
    level: 'mock-tested',
    command: 'npm',
    args: ['--prefix', 'integrations/control-panel', 'run', 'verify:ui'],
  },
];
const sourceGuard = createFingerprintGuard(workingTreeFingerprint);

if (FULL) {
  if (!RUN_ID) {
    throw new Error('full delivery verification must run through verify-release-snapshot.js');
  }
  validateDeliverySnapshotTicket({ purpose: 'full-delivery', root: ROOT, runId: RUN_ID });
  const dirty = gitLines(['status', '--porcelain', '--untracked-files=all']);
  if (dirty.length) throw new Error(`full delivery source snapshot is dirty: ${dirty.join(', ')}`);
}

if (FULL) {
  checks.push(
    { id: 'fresh-plugin-install', level: 'fresh-install-tested', command: 'npm', args: ['run', 'test:install:fresh'] },
    {
      id: 'ble-runtime',
      level: 'implemented',
      command: 'npm',
      args: ['--prefix', 'integrations/control-panel', 'run', 'setup:runtime'],
    },
    {
      id: 'ble-protocol',
      level: 'mock-tested',
      command: 'node',
      args: ['scripts/verify-ble-protocol.js'],
    },
    {
      id: 'backend',
      level: 'mock-tested',
      command: 'npm',
      args: ['--prefix', 'integrations/control-panel/backend', 'test', '--', '--runInBand'],
    },
    {
      id: 'frontend-build',
      level: 'mock-tested',
      command: 'npm',
      args: ['--prefix', 'integrations/control-panel/frontend', 'run', 'build'],
    },
    {
      id: 'frontend-performance',
      level: 'mock-tested',
      command: 'npm',
      args: ['--prefix', 'integrations/control-panel', 'run', 'verify:perf'],
    },
  );
}

function run(check) {
  const startedAt = new Date().toISOString();
  const started = Date.now();
  process.stdout.write(`\n[delivery] ${check.id}\n`);
  if (typeof check.validate === 'function') {
    try {
      check.validate();
      return {
        id: check.id,
        evidenceLevel: check.level,
        ok: true,
        status: check.level,
        startedAt,
        durationMs: Date.now() - started,
        exitCode: 0,
        signal: null,
        error: '',
      };
    } catch (error) {
      process.stderr.write(`[delivery] ${error?.message || error}\n`);
      return {
        id: check.id,
        evidenceLevel: check.level,
        ok: false,
        status: 'blocked',
        startedAt,
        durationMs: Date.now() - started,
        exitCode: 1,
        signal: null,
        error: error?.message || String(error),
      };
    }
  }
  const result = spawnSync(check.command, check.args, {
    cwd: ROOT,
    env: deliveryCheckEnvironmentFor(check.id),
    stdio: 'inherit',
  });
  const ok = !result.error && result.status === 0;
  return {
    id: check.id,
    evidenceLevel: check.level,
    ok,
    status: ok ? check.level : 'blocked',
    startedAt,
    durationMs: Date.now() - started,
    exitCode: result.status,
    signal: result.signal || null,
    error: result.error?.message || '',
  };
}

const results = [];
for (const check of checks) {
  const result = run(check);
  results.push(result);
  sourceGuard.assertUnchanged(`delivery check ${check.id}`);
  if (!result.ok) break;
}

const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  mode: FULL ? 'full' : 'quick',
  runId: RUN_ID || crypto.randomUUID(),
  branch: spawnSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(),
  sourceFingerprint: sourceGuard.fingerprint,
  overall: results.length === checks.length && results.every((item) => item.ok) ? 'pass' : 'blocked',
  hardwareAcceptance: 'not-run',
  hardwareNote: 'Hardware acceptance is separate and requires command, target readback, automatic-stop readback, and final zeros.',
  results,
};

fs.mkdirSync(REPORT_DIR, { recursive: true });
const reportPath = path.join(REPORT_DIR, 'latest.json');
fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
process.stdout.write(`\n[delivery] report: ${reportPath}\n`);
process.stdout.write(`[delivery] overall: ${report.overall}\n`);
process.exitCode = report.overall === 'pass' ? 0 : 1;
