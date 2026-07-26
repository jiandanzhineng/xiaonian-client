#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const reportDir = path.join(os.homedir(), '.cache', 'st-iot-bridge', 'delivery');
const checks = [];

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
    env: { ...process.env, ...options.env },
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

try {
  const fullReport = JSON.parse(fs.readFileSync(path.join(reportDir, 'latest.json'), 'utf8'));
  assert.strictEqual(fullReport.overall, 'pass', 'full delivery report must pass immediately before red-team checks');
  assert.strictEqual(fullReport.branch, spawnSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).stdout.trim());
  assert.strictEqual(fullReport.sourceFingerprint, workingTreeFingerprint(), 'full delivery report is stale for the current working tree');
  checks.push({ id: 'full-report-provenance', ok: true, generatedAt: fullReport.generatedAt });

  scanSecretsAndArtifacts();
  scanDuplicateRoutes();
  scanBrowserSecretPersistence();
  run('installer-node-mutation-negative-control', process.execPath, ['scripts/verify-installer-node-mutation.js']);
  run('ble-mutation-negative-controls', process.execPath, ['scripts/verify-ble-mutations.js']);
  run('clean-room-integrated-install', process.execPath, ['test-install-clean-room.js'], { timeout: 900_000 });

  for (const directory of ['.', 'integrations/control-panel', 'integrations/control-panel/backend', 'integrations/control-panel/frontend']) {
    run(`dependency-audit:${directory}`, process.platform === 'win32' ? 'npm.cmd' : 'npm', [
      'audit', '--omit=dev', '--audit-level=high', '--no-fund',
    ], { cwd: path.resolve(root, directory), timeout: 180_000 });
  }

  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), overall: 'pass', sourceFingerprint: workingTreeFingerprint(), checks };
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'red-team-latest.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`Red-team acceptance passed with ${checks.length} checks.`);
} catch (error) {
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), overall: 'blocked', sourceFingerprint: workingTreeFingerprint(), error: error.message, checks };
  fs.mkdirSync(reportDir, { recursive: true });
  fs.writeFileSync(path.join(reportDir, 'red-team-latest.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.error(error.message || error);
  process.exitCode = 1;
}
