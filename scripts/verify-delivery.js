#!/usr/bin/env node

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FULL = process.argv.includes('--full');
const REPORT_DIR = path.join(os.homedir(), '.cache', 'st-iot-bridge', 'delivery');

const checks = [
  { id: 'diff', level: 'implemented', command: 'git', args: ['diff', '--check'] },
  { id: 'plugin', level: 'mock-tested', command: 'npm', args: ['test'] },
  {
    id: 'ui-contracts',
    level: 'mock-tested',
    command: 'npm',
    args: ['--prefix', 'integrations/control-panel', 'run', 'verify:ui'],
  },
];

if (FULL) {
  checks.push(
    { id: 'fresh-plugin-install', level: 'fresh-install-tested', command: 'npm', args: ['run', 'test:install:fresh'] },
    {
      id: 'ble-runtime',
      level: 'fresh-install-tested',
      command: 'npm',
      args: ['--prefix', 'integrations/control-panel', 'run', 'setup:runtime'],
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
  const result = spawnSync(check.command, check.args, {
    cwd: ROOT,
    env: process.env,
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
  if (!result.ok) break;
}

const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  mode: FULL ? 'full' : 'quick',
  branch: spawnSync('git', ['branch', '--show-current'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim(),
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
