#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { redTeamCheckEnvironmentFor } = require('./delivery-check-environment');
const {
  assertFullDeliveryReport,
  assertOfflineBundleUnchanged,
  assertRedTeamCheckSet,
  createFingerprintGuard,
  createNpmAuditRuntimeSnapshot,
  createOfflineBundleSnapshot,
  inspectRedTeamBleRuntime,
  offlineBundleEvidence,
  validateDeliverySnapshotTicket,
} = require('./red-team-offline-evidence');

const root = path.resolve(__dirname, '..');
const reportDir = path.resolve(
  process.env.ST_IOT_DELIVERY_REPORT_DIR
    || path.join(os.homedir(), '.cache', 'st-iot-bridge', 'delivery'),
);
const checks = [];
const REQUIRED_FULL_CHECKS = [
  'quality-decay', 'duplicate-delivery', 'installer-modes', 'diff',
  'plugin', 'offline-assets', 'ble-runtime-sources', 'ui-contracts',
  'fresh-plugin-install', 'ble-runtime', 'ble-protocol', 'backend',
  'frontend-build', 'frontend-performance',
];
const runId = String(process.env.ST_IOT_DELIVERY_RUN_ID || '');

function gitLines(args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  assert.strictEqual(result.status, 0, result.stderr || `git ${args.join(' ')} failed`);
  return String(result.stdout || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function workingTreeFingerprint() {
  const hash = crypto.createHash('sha256');
  hash.update(gitLines(['rev-parse', 'HEAD']).join('\n'));
  const files = [...new Set([
    ...gitLines(['diff', '--name-only', 'HEAD']),
    ...gitLines(['ls-files', '--others', '--exclude-standard']),
  ])].sort();
  for (const relative of files) {
    hash.update(`\0${relative}\0`);
    const absolute = path.join(root, relative);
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

function run(id, command, args, options = {}) {
  const started = Date.now();
  const result = spawnSync(command, args, {
    cwd: options.cwd || root,
    env: redTeamCheckEnvironmentFor(id, process.env, options.env),
    encoding: 'utf8',
    timeout: options.timeout || 900_000,
    maxBuffer: 24 * 1024 * 1024,
  });
  const record = {
    id,
    ok: !result.error && result.status === 0,
    durationMs: Date.now() - started,
    exitCode: result.status,
    error: result.error?.message || '',
  };
  checks.push(record);
  if (!record.ok) {
    process.stderr.write(result.stdout || '');
    process.stderr.write(result.stderr || '');
    throw new Error(`${id} failed: ${record.error || `exit ${result.status}`}`);
  }
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  sourceGuard.assertUnchanged(id);
}

function createNpmAuditEnvironment() {
  fs.mkdirSync(reportDir, { recursive: true, mode: 0o700 });
  const directory = fs.realpathSync(fs.mkdtempSync(path.join(reportDir, '.npm-audit-')));
  fs.chmodSync(directory, 0o700);
  const home = path.join(directory, 'home');
  const cache = path.join(directory, 'cache');
  const logs = path.join(directory, 'logs');
  const userConfig = path.join(directory, 'user.npmrc');
  const globalConfig = path.join(directory, 'global.npmrc');
  for (const child of [home, cache, logs]) fs.mkdirSync(child, { recursive: true, mode: 0o700 });
  fs.writeFileSync(userConfig, '', { mode: 0o600 });
  fs.writeFileSync(globalConfig, '', { mode: 0o600 });
  return {
    env: {
      HOME: home,
      USERPROFILE: home,
      npm_config_cache: cache,
      npm_config_userconfig: userConfig,
      npm_config_globalconfig: globalConfig,
      npm_config_logs_dir: logs,
    },
    cleanup() {
      fs.rmSync(directory, { recursive: true, force: true });
      assert.strictEqual(fs.existsSync(directory), false, `npm audit environment remains after cleanup: ${directory}`);
    },
  };
}

function scanSecretsAndArtifacts() {
  const result = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'buffer',
  });
  assert.strictEqual(result.status, 0, String(result.stderr || 'git file inventory failed'));
  const files = result.stdout.toString('utf8').split('\0').filter(Boolean);
  const forbiddenNames = /(^|\/)(?:\.env|id_rsa|id_ed25519|.*\.(?:pem|p12|pfx|key)|audit\.log)$/i;
  const secretPatterns = [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /\bsk-[A-Za-z0-9_-]{24,}\b/,
    /\bgsk_[A-Za-z0-9_-]{24,}\b/,
    /\bgh[oprsu]_[A-Za-z0-9]{30,}\b/,
    /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/,
    /\bAIza[0-9A-Za-z_-]{30,}\b/,
  ];
  const findings = [];
  for (const relative of files) {
    if (forbiddenNames.test(relative) && !/\.env\.example$/i.test(relative)) {
      findings.push(`${relative}: forbidden secret/runtime artifact name`);
      continue;
    }
    const absolute = path.join(root, relative);
    if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) continue;
    const body = fs.readFileSync(absolute);
    if (body.length > 2 * 1024 * 1024 || body.includes(0)) continue;
    const text = body.toString('utf8');
    for (const pattern of secretPatterns) {
      if (pattern.test(text)) findings.push(`${relative}: matches ${pattern}`);
    }
  }
  assert.deepStrictEqual(findings, [], `secret/artifact findings:\n${findings.join('\n')}`);
  checks.push({ id: 'secret-and-runtime-artifact-scan', ok: true, filesScanned: files.length });
}

function scanDuplicateRoutes() {
  const backend = fs.readFileSync(path.join(root, 'integrations', 'control-panel', 'backend', 'index.js'), 'utf8');
  const routes = new Map();
  const pattern = /app\.use\(\s*(['"])([^'"]+)\1\s*,\s*require\(\s*(['"])([^'"]+)\3\s*\)\s*\)/g;
  for (const match of backend.matchAll(pattern)) {
    const key = `${match[2]} -> ${match[4]}`;
    routes.set(key, (routes.get(key) || 0) + 1);
  }
  const duplicates = [...routes.entries()].filter(([, count]) => count > 1);
  assert.deepStrictEqual(duplicates, [], `duplicate route registrations: ${JSON.stringify(duplicates)}`);
  checks.push({ id: 'duplicate-route-scan', ok: true, routesScanned: routes.size });
}

function scanBrowserSecretPersistence() {
  const extension = fs.readFileSync(path.join(root, 'ui', 'extension.js'), 'utf8');
  const settings = fs.readFileSync(path.join(root, 'ui', 'settings.html'), 'utf8');
  for (const [name, body] of [['extension', extension], ['settings', settings]]) {
    assert.doesNotMatch(body, /localStorage\.setItem\(['"]st_iot_control_token['"]/, `${name} persists the control token beyond the tab session`);
  }
  assert.doesNotMatch(settings, /\.value\s*=\s*(?:legacyT|t)oken\b/, 'settings page repopulates a secret input');
  assert.match(extension, /sessionStorage\.getItem\(['"]st_iot_control_token['"]/, 'extension does not share the session-scoped token');
  checks.push({ id: 'browser-secret-persistence-scan', ok: true });
}

let offlineBundle = null;
let cleanupOfflineBundle = () => {};
const sourceGuard = createFingerprintGuard(workingTreeFingerprint);

try {
  assert.ok(runId, 'red-team acceptance is missing the one-time delivery run id');
  validateDeliverySnapshotTicket({ purpose: 'red-team', root, runId });
  assert.deepStrictEqual(gitLines(['status', '--porcelain', '--untracked-files=all']), [], 'red-team source snapshot must remain clean');
  const fullReport = JSON.parse(fs.readFileSync(path.join(reportDir, 'latest.json'), 'utf8'));
  assertFullDeliveryReport(fullReport, {
    runId,
    branch: spawnSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).stdout.trim(),
    sourceFingerprint: sourceGuard.fingerprint,
    requiredChecks: REQUIRED_FULL_CHECKS,
  });
  checks.push({ id: 'full-report-provenance', ok: true, generatedAt: fullReport.generatedAt });
  checks.push({ id: 'red-team-ble-runtime-provenance', ok: true, ...inspectRedTeamBleRuntime({ root }) });

  scanSecretsAndArtifacts();
  scanDuplicateRoutes();
  scanBrowserSecretPersistence();
  sourceGuard.assertUnchanged('static red-team scans');
  run('red-team-offline-provenance-contract', process.execPath, ['test-red-team-provenance.js']);
  run('installer-node-mutation-negative-control', process.execPath, ['scripts/verify-installer-node-mutation.js']);
  run('installer-hardening-mutation-negative-controls', process.execPath, ['scripts/verify-installer-hardening-mutations.js']);
  run('ble-mutation-negative-controls', process.execPath, ['scripts/verify-ble-mutations.js']);
  run('clean-room-integrated-install', process.execPath, ['test-install-clean-room.js'], { timeout: 900_000 });
  if (process.platform === 'darwin') {
    const sourceOfflineAssets = path.resolve(process.env.ST_IOT_OFFLINE_ASSETS || '/tmp/st-iot-offline-assets-darwin-arm64-v2');
    assert.ok(fs.statSync(path.join(sourceOfflineAssets, 'offline-assets.json'), { throwIfNoEntry: false })?.isFile(), `strict offline assets are missing: ${sourceOfflineAssets}`);
    const snapshot = createOfflineBundleSnapshot(sourceOfflineAssets, { tempParent: reportDir });
    cleanupOfflineBundle = snapshot.cleanup;
    const offlineAssets = snapshot.root;
    const before = snapshot.evidence;
    run('offline-bundle-initial-verification', process.execPath, [
      'scripts/verify-offline-assets.js', '--assets', offlineAssets,
    ]);
    run('strict-offline-clean-room-install', process.execPath, ['test-install-offline-clean-room.js'], {
      timeout: 1_800_000,
      env: { ST_IOT_OFFLINE_ASSETS: offlineAssets },
    });
    run('offline-bundle-final-verification', process.execPath, [
      'scripts/verify-offline-assets.js', '--assets', offlineAssets,
    ]);
    const after = offlineBundleEvidence(offlineAssets);
    assertOfflineBundleUnchanged(before, after);
    offlineBundle = after;
    checks.push({ id: 'offline-bundle-provenance', ok: true, ...after });
  }

  const npmAuditEnvironment = createNpmAuditEnvironment();
  let npmAuditFailure = null;
  try {
    const npmAuditRuntime = createNpmAuditRuntimeSnapshot({
      cwd: root,
      env: redTeamCheckEnvironmentFor('dependency-audit:.', process.env, npmAuditEnvironment.env),
      reportDir,
    });
    const { cleanup: cleanupNpmAuditRuntime, ...npmAuditRuntimeEvidence } = npmAuditRuntime;
    void cleanupNpmAuditRuntime;
    checks.push({ id: 'npm-audit-runtime-provenance', ok: true, ...npmAuditRuntimeEvidence });
    for (const { directory, omitDev } of [
      { directory: '.', omitDev: true },
      { directory: 'integrations/control-panel', omitDev: true },
      { directory: 'integrations/control-panel/backend', omitDev: true },
      { directory: 'integrations/control-panel/frontend', omitDev: false },
    ]) {
      run(`dependency-audit:${directory}`, npmAuditRuntime.node, [
        '--require', npmAuditRuntime.moduleGuard,
        '--experimental-loader', npmAuditRuntime.esmModuleGuard,
        npmAuditRuntime.npmCli, 'audit', ...(omitDev ? ['--omit=dev'] : []), '--audit-level=high', '--no-fund',
      ], { cwd: path.resolve(root, directory), timeout: 180_000, env: npmAuditEnvironment.env });
    }
  } catch (error) {
    npmAuditFailure = error;
  }
  try {
    npmAuditEnvironment.cleanup();
  } catch (cleanupError) {
    npmAuditFailure = npmAuditFailure
      ? new AggregateError([npmAuditFailure, cleanupError], 'dependency audit and environment cleanup both failed')
      : cleanupError;
  }
  if (npmAuditFailure) throw npmAuditFailure;

  cleanupOfflineBundle();
  cleanupOfflineBundle = () => {};
  sourceGuard.assertUnchanged('red-team report generation');
  assertRedTeamCheckSet(checks);
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), runId, overall: 'pass', sourceFingerprint: sourceGuard.fingerprint, offlineBundle, checks };
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'red-team-latest.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`Red-team acceptance passed with ${checks.length} checks.`);
} catch (error) {
  let failure = error;
  try {
    cleanupOfflineBundle();
    cleanupOfflineBundle = () => {};
  } catch (cleanupError) {
    failure = new AggregateError([error, cleanupError], 'red-team acceptance and snapshot cleanup both failed');
  }
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), runId, overall: 'blocked', sourceFingerprint: sourceGuard.fingerprint, currentSourceFingerprint: workingTreeFingerprint(), offlineBundle, error: failure.message, checks };
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'red-team-latest.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.error(failure.message || failure);
  process.exitCode = 1;
}
