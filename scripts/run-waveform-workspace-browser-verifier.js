'use strict';

const { execFileSync, spawn } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');
const verifierScript = path.join(__dirname, 'verify-waveform-workspace-browser.js');
const preCleanupArgs = [verifierScript, '--cleanup-only'];
const cleanupArgs = [verifierScript, '--cleanup-only', '--keep-output'];
const wrapperScriptName = path.basename(__filename);
const verifierScriptName = path.basename(verifierScript);

function parseArgs(argv) {
  const result = {
    profile: 'full',
    lowMemory: false,
    skipBuild: false,
    skipPreCleanup: false,
    verifierArgs: [],
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--profile') {
      result.profile = argv[index + 1] || '';
      index += 1;
      continue;
    }
    if (arg.startsWith('--profile=')) {
      result.profile = arg.slice('--profile='.length);
      continue;
    }
    if (arg === '--skip-build') {
      result.skipBuild = true;
      continue;
    }
    if (arg === '--low-memory') {
      result.lowMemory = true;
      continue;
    }
    if (arg === '--skip-pre-cleanup') {
      result.skipPreCleanup = true;
      continue;
    }
    result.verifierArgs.push(arg);
  }
  if (!['full', 'exhaustive', 'preview'].includes(result.profile)) {
    throw new Error('--profile must be full, exhaustive or preview');
  }
  return result;
}

function npmCommand() {
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

function runCommand(command, args, envPatch = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: root,
      env: {
        ...process.env,
        ...envPatch,
      },
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (code === 0) {
        resolve({ code, signal });
        return;
      }
      const suffix = signal ? `signal ${signal}` : `exit code ${code}`;
      reject(new Error(`${command} ${args.join(' ')} failed with ${suffix}`));
    });
  });
}

function runNode(args, envPatch = {}) {
  return runCommand(process.execPath, args, envPatch);
}

function processRowsWithArgs() {
  let output = '';
  try {
    output = execFileSync('ps', ['-axo', 'pid=,ppid=,rss=,args='], { encoding: 'utf8' });
  } catch (_) {
    return [];
  }
  return output.split('\n')
    .map((line) => line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/))
    .filter(Boolean)
    .map((match) => ({
      pid: Number(match[1]),
      ppid: Number(match[2]),
      rssKb: Number(match[3]),
      args: match[4] || '',
    }))
    .filter((row) => Number.isFinite(row.pid) && Number.isFinite(row.ppid) && Number.isFinite(row.rssKb));
}

function descendantPids(rootPid = process.pid) {
  const rows = processRowsWithArgs();
  const childrenByParent = new Map();
  const argsByPid = new Map();
  for (const row of rows) {
    argsByPid.set(row.pid, row.args);
    const children = childrenByParent.get(row.ppid) || [];
    children.push(row.pid);
    childrenByParent.set(row.ppid, children);
  }
  const pids = [];
  const stack = [...(childrenByParent.get(rootPid) || [])];
  const seen = new Set();
  while (stack.length) {
    const pid = stack.pop();
    if (seen.has(pid)) continue;
    seen.add(pid);
    const args = argsByPid.get(pid) || '';
    if (!/ps\s+-axo\s+pid=,ppid=,rss=,args=/.test(args)) pids.push(pid);
    for (const child of childrenByParent.get(pid) || []) stack.push(child);
  }
  return pids.sort((a, b) => a - b);
}

function projectScopedResidues() {
  const rootNeedle = root;
  return processRowsWithArgs()
    .filter((row) => row.pid !== process.pid)
    .filter((row) => !row.args.includes(wrapperScriptName))
    .filter((row) => {
      if (row.args.includes(verifierScriptName)) return true;
      if (row.args.includes(rootNeedle) && /playwright|chromium|vite|electron-dev/i.test(row.args)) return true;
      if (row.args.includes('frontend/vite.config.mjs') && row.args.includes('vite')) return true;
      return false;
    })
    .map((row) => ({
      pid: row.pid,
      ppid: row.ppid,
      rssMb: Math.round(row.rssKb / 1024),
      args: row.args.slice(0, 220),
    }))
    .sort((a, b) => a.pid - b.pid);
}

async function cleanupAndAssert() {
  let cleanupError = null;
  try {
    await runNode(cleanupArgs);
  } catch (error) {
    cleanupError = error;
  }
  const descendants = descendantPids();
  const residues = projectScopedResidues();
  const evidence = {
    evidence: residues.length || descendants.length || cleanupError ? 'blocked' : 'mock-tested',
    mode: 'post-run-cleanup-gate',
    cleanupCommand: `node ${path.relative(root, verifierScript)} --cleanup-only`,
    remainingWrapperDescendants: descendants.length,
    remainingProjectScopedResidues: residues.length,
  };
  if (descendants.length) evidence.remainingWrapperDescendantPids = descendants;
  if (residues.length) evidence.projectScopedResidues = residues;
  if (cleanupError) evidence.cleanupError = cleanupError.message;
  process.stdout.write(`${JSON.stringify(evidence, null, 2)}\n`);
  if (cleanupError) throw cleanupError;
  if (descendants.length || residues.length) {
    throw new Error('waveform browser verification cleanup left project-scoped residual process(es)');
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const envPatch = {
    XIAONIAN_VERIFY_CLEAN_SPLIT: process.env.XIAONIAN_VERIFY_CLEAN_SPLIT || '1',
    XIAONIAN_VERIFY_LOW_MEMORY: options.lowMemory ? '1' : '0',
  };
  if (options.profile === 'exhaustive' && !process.env.XIAONIAN_VERIFY_DEEP_INTERACTIONS) {
    envPatch.XIAONIAN_VERIFY_DEEP_INTERACTIONS = 'all';
  }
  if (options.profile === 'preview') {
    if (!process.env.XIAONIAN_VERIFY_WIDTHS) envPatch.XIAONIAN_VERIFY_WIDTHS = '1440';
    if (!process.env.XIAONIAN_VERIFY_THEMES) envPatch.XIAONIAN_VERIFY_THEMES = 'light';
    if (!process.env.XIAONIAN_VERIFY_SOURCES) envPatch.XIAONIAN_VERIFY_SOURCES = 'library';
    if (!process.env.XIAONIAN_VERIFY_SKIP_EXTRAS) envPatch.XIAONIAN_VERIFY_SKIP_EXTRAS = '1';
    if (!process.env.XIAONIAN_VERIFY_DEEP_INTERACTIONS) envPatch.XIAONIAN_VERIFY_DEEP_INTERACTIONS = 'none';
  }
  let runError = null;
  try {
    if (!options.skipPreCleanup) await runNode(preCleanupArgs);
    if (!options.skipBuild && !process.env.XIAONIAN_FRONTEND_URL) {
      await runCommand(npmCommand(), ['run', 'build', '--', '--mode', 'production']);
    }
    await runNode([verifierScript, ...options.verifierArgs], envPatch);
  } catch (error) {
    runError = error;
  } finally {
    await cleanupAndAssert();
  }
  if (runError) throw runError;
}

void main().catch((error) => {
  process.stderr.write(`${error?.stack || error}\n`);
  process.exitCode = 1;
});
