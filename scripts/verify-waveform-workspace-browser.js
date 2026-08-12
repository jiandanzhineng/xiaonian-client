'use strict';

const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { startBackend } = require('../backend');
const { createTestRuntime } = require('../backend/tests/helpers');

let baseUrl = process.env.XIAONIAN_FRONTEND_URL || '';
const outputRoot = path.join(__dirname, '..', 'output', 'playwright', 'waveform-workspace');
const cleanupOnly = process.argv.includes('--cleanup-only') || process.env.XIAONIAN_VERIFY_CLEANUP_ONLY === '1';
const keepOutputOnCleanup = process.argv.includes('--keep-output') || process.env.XIAONIAN_VERIFY_KEEP_OUTPUT === '1';
const verifierScriptName = path.basename(__filename);
const activeCleanSplitChildPids = new Set();
let terminationCleanupInstalled = false;
const defaultWidths = Object.freeze([320, 375, 768, 1024, 1440, 1920]);
const defaultThemes = Object.freeze(['light', 'dark']);
const defaultSources = Object.freeze(['library', 'dglab', 'ycy']);
const defaultDeepInteractionPoints = Object.freeze([
  Object.freeze({ width: 320, theme: 'light', source: 'library' }),
  Object.freeze({ width: 768, theme: 'dark', source: 'library' }),
  Object.freeze({ width: 1440, theme: 'light', source: 'library' }),
]);
const widths = parseNumberList(process.env.XIAONIAN_VERIFY_WIDTHS, defaultWidths, 'XIAONIAN_VERIFY_WIDTHS');
const themes = parseStringList(process.env.XIAONIAN_VERIFY_THEMES, defaultThemes, 'XIAONIAN_VERIFY_THEMES');
const sources = parseStringList(process.env.XIAONIAN_VERIFY_SOURCES, defaultSources, 'XIAONIAN_VERIFY_SOURCES');
const deepInteractionMode = normalizeDeepInteractionMode(process.env.XIAONIAN_VERIFY_DEEP_INTERACTIONS || 'representative');
const deepInteractionPoints = parseDeepInteractionPoints(process.env.XIAONIAN_VERIFY_DEEP_POINTS, defaultDeepInteractionPoints);
const shouldRunMatrix = process.env.XIAONIAN_VERIFY_SKIP_MATRIX !== '1';
const shouldRunExtras = process.env.XIAONIAN_VERIFY_SKIP_EXTRAS !== '1';
const appendOutput = process.env.XIAONIAN_VERIFY_APPEND_OUTPUT === '1';
const splitChild = process.env.XIAONIAN_VERIFY_CHILD === '1';
const cleanSplitParent = !splitChild
  && process.env.XIAONIAN_VERIFY_SINGLE_PROCESS !== '1'
  && process.env.XIAONIAN_VERIFY_CLEAN_SPLIT !== '0';
const lowMemoryCompatibilityMode = process.env.XIAONIAN_VERIFY_LOW_MEMORY === '1';
const hostTotalMemoryMb = Math.round(os.totalmem() / 1024 / 1024);
const hostParallelism = typeof os.availableParallelism === 'function'
  ? os.availableParallelism()
  : Math.max(1, os.cpus().length || 1);
const defaultFastCleanSplitConcurrency = Math.max(
  4,
  Math.min(
    14,
    Math.max(1, hostParallelism - 1),
    Math.max(4, Math.floor(hostTotalMemoryMb / 1536)),
  ),
);
const lowMemoryConcurrency = boundedInteger(
  process.env.XIAONIAN_VERIFY_LOW_MEMORY_CONCURRENCY,
  4,
  1,
  8,
);
const cleanSplitConcurrency = boundedInteger(
  process.env.XIAONIAN_VERIFY_CLEAN_SPLIT_CONCURRENCY,
  lowMemoryCompatibilityMode ? lowMemoryConcurrency : defaultFastCleanSplitConcurrency,
  1,
  32,
);
const maxChildRssMb = optionalPositiveInteger(
  process.env.XIAONIAN_VERIFY_MAX_CHILD_RSS_MB,
  lowMemoryCompatibilityMode ? 2048 : 0,
);
const childOldSpaceMb = boundedInteger(
  process.env.XIAONIAN_VERIFY_CHILD_OLD_SPACE_MB,
  lowMemoryCompatibilityMode ? 512 : 1536,
  256,
  8192,
);
const rendererOldSpaceMb = boundedInteger(
  process.env.XIAONIAN_VERIFY_RENDERER_OLD_SPACE_MB,
  lowMemoryCompatibilityMode ? 128 : 384,
  64,
  4096,
);
const materialRecordsStorageKey = 'xiaonian.signalLoom.materialRecords.v1';
const projectVersionStorageKey = 'xiaonian.signalLoom.projectVersions.v1';
const scenePreviewResponses = [];

function progress(label) {
  if (process.env.XIAONIAN_VERIFY_QUIET === '1') return;
  process.stderr.write(`[waveform-workspace] ${label}\n`);
}

function parseStringList(value, allowed, label) {
  if (!value) return [...allowed];
  const picked = value.split(',').map((item) => item.trim()).filter(Boolean);
  assert.ok(picked.length > 0, `${label} must not be empty`);
  for (const item of picked) assert.ok(allowed.includes(item), `${label} includes unsupported value ${item}`);
  return picked;
}

function parseNumberList(value, allowed, label) {
  if (!value) return [...allowed];
  const picked = value.split(',').map((item) => Number(item.trim())).filter((item) => Number.isFinite(item));
  assert.ok(picked.length > 0, `${label} must contain numeric widths`);
  for (const item of picked) assert.ok(allowed.includes(item), `${label} includes unsupported width ${item}`);
  return picked;
}

function normalizeDeepInteractionMode(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (['0', 'false', 'off', 'none', 'layout'].includes(normalized)) return 'none';
  if (['1', 'true', 'on', 'all', 'full'].includes(normalized)) return 'all';
  assert.equal(normalized, 'representative', 'XIAONIAN_VERIFY_DEEP_INTERACTIONS must be representative, all or none');
  return 'representative';
}

function parseDeepInteractionPoints(value, fallback) {
  if (!value) return fallback.map((point) => ({ ...point }));
  const points = value.split(',').map((item) => item.trim()).filter(Boolean).map((item) => {
    const [widthText, theme, source] = item.split(':').map((part) => part.trim());
    const width = Number(widthText);
    assert.ok(Number.isFinite(width), `XIAONIAN_VERIFY_DEEP_POINTS has invalid width in ${item}`);
    assert.ok(defaultWidths.includes(width), `XIAONIAN_VERIFY_DEEP_POINTS includes unsupported width ${width}`);
    assert.ok(defaultThemes.includes(theme), `XIAONIAN_VERIFY_DEEP_POINTS includes unsupported theme ${theme}`);
    assert.ok(defaultSources.includes(source), `XIAONIAN_VERIFY_DEEP_POINTS includes unsupported source ${source}`);
    return { width, theme, source };
  });
  assert.ok(points.length > 0, 'XIAONIAN_VERIFY_DEEP_POINTS must not be empty');
  return points;
}

function shouldRunDeepWorkspaceInteraction(width, theme, source) {
  if (source !== 'library') return false;
  if (deepInteractionMode === 'all') return true;
  if (deepInteractionMode === 'none') return false;
  return deepInteractionPoints.some((point) => (
    point.width === width && point.theme === theme && point.source === source
  ));
}

function plannedDeepInteractionCount() {
  if (!shouldRunMatrix) return 0;
  let count = 0;
  for (const width of widths) {
    for (const theme of themes) {
      for (const source of sources) {
        if (shouldRunDeepWorkspaceInteraction(width, theme, source)) count += 1;
      }
    }
  }
  return count;
}

function boundedInteger(value, fallback, min, max) {
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

function optionalPositiveInteger(value, fallback) {
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(0, parsed);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function chromiumLaunchArgs() {
  const args = [
    '--disable-background-networking',
    '--disable-breakpad',
    '--disable-component-update',
    '--disable-dev-shm-usage',
    '--disable-extensions',
    '--disable-gpu',
    '--disable-renderer-backgrounding',
    '--disable-sync',
    '--metrics-recording-only',
    '--mute-audio',
    '--no-default-browser-check',
    '--no-first-run',
    '--disable-features=BackForwardCache,CalculateNativeWinOcclusion,Translate',
  ];
  if (splitChild) args.push(`--js-flags=--max-old-space-size=${rendererOldSpaceMb}`);
  return args;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function processTreeRssMb(rootPid) {
  if (!rootPid) return 0;
  let output = '';
  try {
    output = execFileSync('ps', ['-axo', 'pid=,ppid=,rss='], { encoding: 'utf8' });
  } catch (_) {
    return 0;
  }
  const rows = output.split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
    .filter(([pid, ppid, rss]) => Number.isFinite(pid) && Number.isFinite(ppid) && Number.isFinite(rss));
  const childrenByParent = new Map();
  const rssByPid = new Map();
  for (const [pid, ppid, rss] of rows) {
    rssByPid.set(pid, rss);
    const children = childrenByParent.get(ppid) || [];
    children.push(pid);
    childrenByParent.set(ppid, children);
  }
  let totalKb = 0;
  const stack = [rootPid];
  const seen = new Set();
  while (stack.length) {
    const pid = stack.pop();
    if (seen.has(pid)) continue;
    seen.add(pid);
    totalKb += rssByPid.get(pid) || 0;
    for (const child of childrenByParent.get(pid) || []) stack.push(child);
  }
  return Math.round(totalKb / 1024);
}

function processTreePids(rootPid) {
  if (!rootPid) return [];
  let output = '';
  try {
    output = execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8' });
  } catch (_) {
    return [rootPid];
  }
  const rows = output.split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
    .filter(([pid, ppid]) => Number.isFinite(pid) && Number.isFinite(ppid));
  const childrenByParent = new Map();
  for (const [pid, ppid] of rows) {
    const children = childrenByParent.get(ppid) || [];
    children.push(pid);
    childrenByParent.set(ppid, children);
  }
  const pids = [];
  const stack = [rootPid];
  const seen = new Set();
  while (stack.length) {
    const pid = stack.pop();
    if (seen.has(pid)) continue;
    seen.add(pid);
    pids.push(pid);
    for (const child of childrenByParent.get(pid) || []) stack.push(child);
  }
  return pids;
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

function verifierDescendantPids(rootPid = process.pid) {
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

function peerVerifierProcessPids() {
  return processRowsWithArgs()
    .filter((row) => row.pid !== process.pid)
    .filter((row) => row.args.includes(verifierScriptName))
    .filter((row) => !row.args.includes('--cleanup-only'))
    .map((row) => row.pid)
    .sort((a, b) => a - b);
}

function signalProcessTree(rootPid, signal) {
  const pids = processTreePids(rootPid).sort((a, b) => b - a);
  let signalled = 0;
  for (const pid of pids) {
    if (pid === process.pid) continue;
    try {
      process.kill(pid, signal);
      signalled += 1;
    } catch (_) {
      // A process may have already exited between ps sampling and signalling.
    }
  }
  return signalled;
}

async function settleVerifierCleanup(label) {
  const parentRssMbBeforeGc = processTreeRssMb(process.pid);
  if (global.gc) global.gc();
  await sleep(50);
  const descendants = verifierDescendantPids(process.pid);
  const checkpoint = {
    label,
    parentRssMbBeforeGc,
    parentRssMb: processTreeRssMb(process.pid),
    activeChildPids: activeCleanSplitChildPids.size,
    remainingVerifierDescendants: descendants.length,
  };
  if (descendants.length > 0) checkpoint.remainingVerifierDescendantPids = descendants;
  return checkpoint;
}

function installParentTerminationCleanup() {
  if (terminationCleanupInstalled) return;
  terminationCleanupInstalled = true;
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      for (const pid of [...activeCleanSplitChildPids]) signalProcessTree(pid, 'SIGTERM');
      if (global.gc) global.gc();
      const exitCode = signal === 'SIGINT' ? 130 : 143;
      setTimeout(() => process.exit(exitCode), 200).unref();
    });
  }
}

function runCleanupOnly() {
  const peers = peerVerifierProcessPids();
  let signalled = 0;
  for (const pid of peers) signalled += signalProcessTree(pid, 'SIGTERM');
  if (!keepOutputOnCleanup) fs.rmSync(outputRoot, { recursive: true, force: true });
  if (global.gc) global.gc();
  process.stdout.write(`${JSON.stringify({
    evidence: 'implemented',
    mode: 'cleanup-only',
    outputRootReset: !keepOutputOnCleanup,
    signalledVerifierRoots: peers.length,
    signalledProcesses: signalled,
    parentRssMb: processTreeRssMb(process.pid),
  }, null, 2)}\n`);
}

function childNodeArgs() {
  return ['--expose-gc', `--max-old-space-size=${childOldSpaceMb}`, __filename];
}

function runCleanSplitChild(label, envPatch) {
  return new Promise((resolve, reject) => {
    progress(`clean-split child start ${label}`);
    const child = spawn(process.execPath, childNodeArgs(), {
      cwd: path.join(__dirname, '..'),
      env: {
        ...process.env,
        ...envPatch,
        XIAONIAN_VERIFY_CHILD: '1',
        XIAONIAN_VERIFY_APPEND_OUTPUT: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (child.pid) activeCleanSplitChildPids.add(child.pid);
    let stdout = '';
    let stderr = '';
    let killedForRss = false;
    let highWaterRssMb = 0;
    const timer = setInterval(() => {
      const rssMb = processTreeRssMb(child.pid);
      if (rssMb > highWaterRssMb) highWaterRssMb = rssMb;
      if (maxChildRssMb > 0 && rssMb > maxChildRssMb) {
        killedForRss = true;
        signalProcessTree(child.pid, 'SIGTERM');
      }
    }, 1000);
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderr += text;
      process.stderr.write(text);
    });
    child.on('error', (error) => {
      clearInterval(timer);
      if (child.pid) activeCleanSplitChildPids.delete(child.pid);
      reject(error);
    });
    child.on('close', (code, signal) => {
      clearInterval(timer);
      if (child.pid) activeCleanSplitChildPids.delete(child.pid);
      if (global.gc) global.gc();
      const result = { label, code, signal, highWaterRssMb, activeChildPidsAfterClose: activeCleanSplitChildPids.size };
      if (code === 0 && !killedForRss) {
        progress(`clean-split child done ${label} · ${highWaterRssMb}MB peak`);
        resolve(result);
        return;
      }
      const error = new Error(`${label} failed with code=${code} signal=${signal} highWater=${highWaterRssMb}MB${killedForRss ? ` over ${maxChildRssMb}MB cap` : ''}`);
      error.stdout = stdout.slice(-4000);
      error.stderr = stderr.slice(-4000);
      reject(error);
    });
  });
}

async function runCleanSplitMatrix() {
  installParentTerminationCleanup();
  fs.rmSync(outputRoot, { recursive: true, force: true });
  fs.mkdirSync(outputRoot, { recursive: true });
  const tasks = [];
  if (shouldRunMatrix) {
    for (const width of widths) {
      for (const theme of themes) {
        for (const source of sources) {
          tasks.push({
            label: `${width}px ${theme} ${source}`,
            env: {
              XIAONIAN_VERIFY_WIDTHS: String(width),
              XIAONIAN_VERIFY_THEMES: theme,
              XIAONIAN_VERIFY_SOURCES: source,
              XIAONIAN_VERIFY_SKIP_EXTRAS: '1',
            },
          });
        }
      }
    }
  }
  if (shouldRunExtras) {
    tasks.push({
      label: 'extras continuous+zoom+intake+mutations',
      env: {
        XIAONIAN_VERIFY_WIDTHS: widths.join(','),
        XIAONIAN_VERIFY_THEMES: themes.join(','),
        XIAONIAN_VERIFY_SOURCES: sources.join(','),
        XIAONIAN_VERIFY_SKIP_MATRIX: '1',
      },
    });
  }
  const childRuns = [];
  const concurrency = Math.min(cleanSplitConcurrency, Math.max(1, tasks.length));
  const cleanupCheckpoints = [];
  for (let index = 0; index < tasks.length; index += concurrency) {
    const batch = tasks.slice(index, index + concurrency);
    const results = await Promise.allSettled(batch.map((task) => runCleanSplitChild(task.label, task.env)));
    for (const result of results) {
      if (result.status === 'fulfilled') childRuns.push(result.value);
    }
    const checkpoint = await settleVerifierCleanup(`after batch ${Math.floor(index / concurrency) + 1}`);
    cleanupCheckpoints.push({
      afterChildren: Math.min(index + batch.length, tasks.length),
      batchSize: batch.length,
      ...checkpoint,
    });
    if (checkpoint.remainingVerifierDescendants > 0) {
      for (const pid of checkpoint.remainingVerifierDescendantPids || []) signalProcessTree(pid, 'SIGTERM');
      throw new Error(`clean-split cleanup left ${checkpoint.remainingVerifierDescendants} verifier descendant process(es) after batch`);
    }
    const rejected = results.find((result) => result.status === 'rejected');
    if (rejected) throw rejected.reason;
  }
  process.stdout.write(`${JSON.stringify({
    evidence: 'mock-tested',
    mode: lowMemoryCompatibilityMode ? 'low-memory-split' : 'full-speed-clean-split',
    concurrency,
    hostParallelism,
    hostTotalMemoryMb,
    defaultFastCleanSplitConcurrency,
    childOldSpaceMb,
    rendererOldSpaceMb,
    baseUrl: baseUrl || 'per-child-current-worktree-backend',
    widths,
    themes,
    sources,
    deepInteractions: {
      mode: deepInteractionMode,
      points: deepInteractionPoints,
      matrixChildren: plannedDeepInteractionCount(),
    },
    matrixChildren: shouldRunMatrix ? widths.length * themes.length * sources.length : 0,
    extrasChild: shouldRunExtras,
    maxChildRssMb,
    rssCap: maxChildRssMb > 0 ? 'enforced' : 'report-only',
    theoreticalConcurrentRssCapMb: maxChildRssMb > 0 ? maxChildRssMb * concurrency : null,
    highWaterRssMb: Math.max(0, ...childRuns.map((run) => run.highWaterRssMb || 0)),
    cleanup: {
      outputRootReset: !appendOutput,
      perChildBrowserBackendFinally: true,
      parentBatchGc: true,
      parentTerminationCleanup: true,
      residualVerifierDescendantCheck: true,
      cleanupCheckpoints,
    },
    childRuns,
    screenshots: fs.readdirSync(outputRoot).sort(),
  }, null, 2)}\n`);
}

async function releaseBrowserMemory(page) {
  try {
    await page.evaluate(() => {
      if (window.__xiaonianReleaseVerifierMemory) window.__xiaonianReleaseVerifierMemory();
    });
  } catch (_) {
    // The next navigation or child process boundary is the real cleanup path.
  }
  if (global.gc) global.gc();
}

async function closeVerifierResources(browser, backend, reason) {
  const results = await Promise.allSettled([
    browser ? browser.close() : Promise.resolve(),
    backend?.close ? backend.close(reason) : Promise.resolve(),
  ]);
  if (global.gc) global.gc();
  return results;
}

async function launchCurrentWorktreeBackend() {
  if (baseUrl) return null;
  const frontendDir = path.join(__dirname, '..', 'frontend', 'dist');
  assert.equal(fs.existsSync(path.join(frontendDir, 'index.html')), true, 'current frontend build is missing');
  const { runtime } = createTestRuntime();
  const backend = await startBackend({ runtime, frontendDir, port: 0 });
  baseUrl = backend.url;
  return backend;
}

async function collectScenePreviewDebug(page) {
  return page.evaluate(() => {
    const text = (selector) => document.querySelector(selector)?.textContent?.trim().replace(/\s+/g, ' ') || '';
    const button = Array.from(document.querySelectorAll('button'))
      .find((item) => item.textContent?.includes('检查编排') || item.textContent?.includes('检查中') || item.textContent?.includes('停止检查'));
    return {
      actionButtonText: button?.textContent?.trim().replace(/\s+/g, ' ') || '',
      actionButtonDisabled: button?.disabled ?? null,
      actionButtonState: button?.getAttribute?.('data-state') || '',
      previewStatus: document.querySelector('.scene-project__preview')?.getAttribute('data-status') || '',
      previewText: text('.scene-project__preview'),
      commandActionsText: text('.scene-project__command-actions'),
      commandHeroText: text('.scene-project__command-hero'),
      localErrorText: text('.scene-project__actions span[data-tone]'),
    };
  });
}

async function seedDuplicateShapeWaveforms(page) {
  const response = await page.request.post(`${baseUrl}/api/waveforms/import`, {
    data: {
      waveforms: [
        { id: 'browser-same-shape-a', name: '同形样本 A', samples: [0, 25, 50, 0], durationMs: 1600, frequencyMs: 80 },
        { id: 'browser-same-shape-b', name: '同形样本 B', samples: [0, 25, 50, 0], durationMs: 2400, frequencyMs: 95 },
      ],
    },
  });
  assert.equal(response.ok(), true, 'duplicate-shape waveform seed import should succeed');
  const payload = await response.json();
  assert.equal(payload.imported, 2, 'duplicate-shape seed should import two candidate records');
  assert.equal(Array.isArray(payload.waveforms) && payload.waveforms.length, 2, 'duplicate-shape seed should return two records for the current test backend');
}

async function inspectWorkspace(page) {
  return page.evaluate(() => {
    const failures = [];
    const root = document.querySelector('[data-testid="waveform-workspace"]');
    if (!root) return ['waveform workspace is missing'];
    if (document.documentElement.scrollWidth > document.documentElement.clientWidth) {
      const offenders = Array.from(root.querySelectorAll('*'))
        .filter((element) => {
          const style = getComputedStyle(element);
          if (style.display === 'none' || style.visibility === 'hidden' || element.closest('details:not([open])')) return false;
          if (!element.getClientRects().length) return false;
          const rect = element.getBoundingClientRect();
          return rect.width > innerWidth + 2 || rect.right > innerWidth + 2 || rect.left < -2;
        })
        .slice(0, 5)
        .map((element) => {
          const rect = element.getBoundingClientRect();
          const label = (element.textContent || element.getAttribute('aria-label') || element.className)
            .trim().replace(/\s+/g, ' ').slice(0, 48);
          return `${element.tagName.toLowerCase()}.${String(element.className || '').replace(/\s+/g, '.').slice(0, 48)}:${Math.round(rect.left)}..${Math.round(rect.right)} ${label}`;
        });
      failures.push(`document overflow ${document.documentElement.scrollWidth}/${document.documentElement.clientWidth}; offenders=${offenders.join(' | ')}`);
    }
    const selectors = [
      '.app-header__nav button',
      '.app-header__actions button',
      '.flow-dashboard__copy strong',
      '.flow-dashboard__device-pill',
      '.flow-dashboard__tile > span',
      '.flow-dashboard__tile > em',
      '.flow-dashboard__battery-pair strong',
      '.flow-dashboard__model-value',
      '.waveform-workspace__source-panel > summary strong',
      '.waveform-workspace__source-panel > summary small',
      '.wave-head strong',
      '.wave-stage__head strong',
      '.wave-metrics strong',
      '.wave-list button > strong',
      '.wave-tools button',
      '.trial-controls label span',
      '.trial-button strong',
      '.ycy-replay__head strong',
      '.ycy-audio__title strong',
      '.ycy-audio__meter span',
      '.ycy-audio__meter strong',
      '.ycy-audio__meter em',
      '.ycy-audio__controls label > span',
      '.ycy-audio__actions button',
      '.ycy-replay__metrics strong',
      '.ycy-replay__run label > span',
      '.ycy-replay__run button',
      '.scene-project__head h2',
      '.scene-project__head small',
      '.scene-project__mode',
      '.scene-project__command-kicker',
      '.scene-project__command-title-row h2',
      '.scene-project__command-safe',
      '.scene-project__xiaonian-projection strong',
      '.scene-project__xiaonian-projection em',
      '.scene-project__xiaonian-projection span',
      '.scene-project__xiaonian-next',
      '.scene-project__command-track span',
      '.scene-project__command-track strong',
      '.scene-project__command-track small',
      '.scene-project__command-stats dt',
      '.scene-project__command-stats dd',
      '.scene-project__command-actions button',
      '.scene-project__history-live em',
      '.scene-project__history-buttons button',
      '.scene-project__material-shelf strong',
      '.scene-project__material-shelf small',
      '.scene-project__material-status',
      '.scene-project__material-restore-all',
      '.scene-project__material-expand',
      '.scene-project__material-batch-actions button',
      '.scene-project__material-mini-card strong',
      '.scene-project__material-mini-card small',
      '.scene-project__material-mini-card em',
      '.scene-project__source-adapters strong',
      '.scene-project__source-adapters small',
      '.scene-project__source-adapters em',
      '.scene-project__default-head strong',
      '.scene-project__default-head small',
      '.scene-project__default-summary em',
      '.scene-project__segments button',
      '.scene-project__metrics em',
      '.scene-project__metrics strong',
      '.scene-project__timeline > header strong',
      '.scene-project__timeline > header span',
      '.scene-project__fleet-strip > header strong',
      '.scene-project__fleet-strip > header small',
      '.scene-project__fleet-strip-title strong',
      '.scene-project__fleet-strip-title small',
      '.scene-project__fleet-strip-main strong',
      '.scene-project__fleet-strip-main small',
      '.scene-project__lane-group-head strong',
      '.scene-project__lane-group-head small',
      '.scene-project__lane-group-head em',
      '.scene-project__lane-group-channel strong',
      '.scene-project__lane-group-channel small',
      '.scene-project__lane-group-channel em',
      '.scene-project__lane > header strong',
      '.scene-project__lane > header small',
      '.scene-project__lane-current',
      '.scene-project__lane-inline-meta em',
      '.scene-project__lane-inline-meta strong',
      '.scene-project__lane-clip strong',
      '.scene-project__lane-clip em',
      '.scene-project__ruler i',
      '.scene-project__blocked-lane em',
      '.scene-project__sync > header strong',
      '.scene-project__sync > header span',
      '.scene-project__sync-grid em',
      '.scene-project__sync-grid strong',
      '.scene-project__sync-slots strong',
      '.scene-project__sync-slots small',
      '.scene-project__sync > p',
      '.scene-project__board > header strong',
      '.scene-project__board > header span',
      '.scene-project__track-editor > header span',
      '.scene-project__track-editor > header strong',
      '.scene-project__track-editor > header small',
      '.scene-project__editor-switch strong',
      '.scene-project__editor-switch small',
      '.scene-project__clip-source em',
      '.scene-project__clip-source strong',
      '.scene-project__clip-source select',
      '.scene-project__value-picker > header em',
      '.scene-project__value-picker > header strong',
      '.scene-project__value-picker > header small',
      '.scene-project__value-range',
      '.scene-project__value-stepper label > span',
      '.scene-project__value-stepper input',
      '.scene-project__preset-drawer summary span',
      '.scene-project__preset-drawer summary em',
      '.scene-project__preset-tools button',
      '.scene-project__preset-cloud button',
      '.scene-project__editor-countdown strong',
      '.scene-project__editor-countdown small',
      '.scene-project__editor-countdown em',
      '.scene-project__track-total',
      '.scene-project__track-blocker',
      '.scene-project__track-readonly',
      '.scene-project__templates > summary strong',
      '.scene-project__templates > summary small',
      '.scene-project__template-summary-values em',
      '.scene-project__template-chip strong',
      '.scene-project__template-chip small',
      '.scene-project__template-kicker',
      '.scene-project__template-chips em',
      '.scene-project__template-lesson',
      '.scene-project__default-summary em',
      '.scene-project__sidecar-summary-values em',
      '.scene-project__preview > header strong',
      '.scene-project__preview > header span',
      '.scene-project__preview > header button',
      '.scene-project__preview-grid em',
      '.scene-project__preview-grid strong',
      '.scene-project__preview-targets strong',
      '.scene-project__preview-targets small',
      '.scene-project__preview > p',
      '.scene-project__device strong',
      '.scene-project__device small',
      '.scene-project__device > em',
      '.scene-project__motor-values strong',
      '.scene-project__motor-values small',
      '.scene-project__device-note',
      '.scene-project__device-editor summary strong',
      '.scene-project__device-editor summary small',
      '.scene-project__advanced summary strong',
      '.scene-project__advanced summary small',
      '.scene-project__fields > label > span:first-child',
      '.scene-project__fields select',
      '.scene-project__profile-summary strong',
      '.scene-project__profile-summary small',
      '.scene-project__number input',
      '.scene-project__number em',
      '.scene-project__lossy strong',
      '.scene-project__lossy small',
      '.scene-project__linked-fields > label > span:first-child',
      '.scene-project__linked-fields select',
      '.scene-project__actions > span',
      '.scene-project__actions button',
      '.scene-project__result > header strong',
      '.scene-project__result > header span',
      '.scene-project__result-targets strong',
      '.scene-project__result-targets span',
      '.scene-project__result-targets small',
    ];
    for (const element of document.querySelectorAll(selectors.join(','))) {
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || element.closest('details:not([open])')) continue;
      const rect = element.getBoundingClientRect();
      if (!element.getClientRects().length) continue;
      const label = (element.textContent || element.getAttribute('aria-label') || element.className)
        .trim().replace(/\s+/g, ' ').slice(0, 80);
      if (rect.width <= 0 || rect.height <= 0) failures.push(`${label}: no visible box`);
      if (style.writingMode !== 'horizontal-tb') failures.push(`${label}: writing-mode=${style.writingMode}`);
      if (style.whiteSpace === 'nowrap' && (
        element.scrollWidth > element.clientWidth + 1
        || element.scrollHeight > element.clientHeight + 1
      )) failures.push(`${label}: clipped ${element.scrollWidth}/${element.clientWidth}`);
    }
    const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    for (const button of root.querySelectorAll('button')) {
      const style = getComputedStyle(button);
      if (style.display === 'none' || style.visibility === 'hidden' || button.closest('details:not([open])')) continue;
      if (!button.getClientRects().length) continue;
      const rect = button.getBoundingClientRect();
      if (rect.right <= viewport.left || rect.left >= viewport.right) {
        failures.push(`${button.textContent.trim().slice(0, 50)}: button is off-screen`);
      }
    }
    const mobileStop = document.querySelector('.native-shell__mobile-stop');
    if (mobileStop && getComputedStyle(mobileStop).display !== 'none') {
      const stopRect = mobileStop.getBoundingClientRect();
      for (const button of root.querySelectorAll('button')) {
        const rect = button.getBoundingClientRect();
        const scrollerRect = button.closest('.native-shell__content')?.getBoundingClientRect();
        const visibleRect = {
          left: Math.max(rect.left, viewport.left, scrollerRect?.left ?? viewport.left),
          top: Math.max(rect.top, viewport.top, scrollerRect?.top ?? viewport.top),
          right: Math.min(rect.right, viewport.right, scrollerRect?.right ?? viewport.right),
          bottom: Math.min(rect.bottom, viewport.bottom, scrollerRect?.bottom ?? viewport.bottom),
        };
        if (visibleRect.right <= visibleRect.left || visibleRect.bottom <= visibleRect.top) continue;
        const overlapWidth = Math.min(visibleRect.right, stopRect.right) - Math.max(visibleRect.left, stopRect.left);
        const overlapHeight = Math.min(visibleRect.bottom, stopRect.bottom) - Math.max(visibleRect.top, stopRect.top);
        if (overlapWidth > 1 && overlapHeight > 1) {
          failures.push(`${button.textContent.trim().slice(0, 50)}: overlapped by mobile stop`);
        }
      }
    }
    return failures;
  });
}

async function assertEmbeddedSourceIntakeOnly(page, source) {
  const sourcePanel = page.locator('.waveform-workspace__source-panel');
  await sourcePanel.evaluate((element) => { element.open = true; });
  const sourcePanelText = await sourcePanel.evaluate((element) => element.textContent || '');
  assert.match(sourcePanelText, /加入统一时间线/, `${source} source panel must describe intake into the unified timeline`);
  assert.doesNotMatch(
    sourcePanelText,
    /兼容工具|兼容试用|兼容回放|试用设备|播放设备|确认播放|预览确认|停止回放|停止当前波形/,
    `${source} embedded source panel must not expose legacy single-device playback controls`,
  );
  assert.equal(
    await sourcePanel.locator('.source-compatibility, .wave-compatibility, .wave-trial, .ycy-replay__run').count(),
    0,
    `${source} embedded source panel must not render duplicate replay/trial sections`,
  );
  if (source === 'ycy') {
    assert.equal(
      await sourcePanel.locator('.ycy-audio').count(),
      0,
      'embedded YCY recording source must not render microphone-follow device execution controls',
    );
  }
}

async function collapseWorkspaceDisclosures(page) {
  await page.locator('.waveform-workspace__source-panel, .scene-project__sidecar-panel, .scene-project__preset-drawer').evaluateAll((elements) => {
    for (const element of elements) element.open = false;
  });
  const materialExpand = page.locator('.scene-project__material-expand');
  if (await materialExpand.count()) {
    if (await materialExpand.first().getAttribute('aria-expanded') === 'true') {
      await materialExpand.first().click();
    }
  }
  await page.locator('.native-shell__content').evaluate((element) => { element.scrollTop = 0; });
}

async function assertKeyboardOrder(page) {
  const sourceButtons = page.locator('.scene-project__source-adapters button');
  await sourceButtons.first().focus();
  await page.keyboard.press('Tab');
  assert.equal(await sourceButtons.nth(1).evaluate((element) => element === document.activeElement), true, 'source keyboard order is broken');
}

async function assertMobileTimelineFirstViewport(page, width, source, theme) {
  if (width > 375) return;
  await page.locator('.native-shell__content').evaluate((element) => { element.scrollTop = 0; });
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  const geometry = await page.evaluate(() => {
    const scroller = document.querySelector('.native-shell__content') || document.scrollingElement || document.documentElement;
    const scrollerRect = scroller.getBoundingClientRect();
    const stopRect = document.querySelector('.native-shell__mobile-stop')?.getBoundingClientRect();
    const viewportTop = Math.max(0, scrollerRect.top);
    const viewportBottom = Math.min(innerHeight, scrollerRect.bottom, stopRect?.top ?? innerHeight);
    const timeline = document.querySelector('.scene-project__timeline');
    const firstLane = document.querySelector('.scene-project__lane');
    const timelineRect = timeline?.getBoundingClientRect();
    const laneRect = firstLane?.getBoundingClientRect();
    const visibleHeight = (rect) => rect
      ? Math.max(0, Math.min(rect.bottom, viewportBottom) - Math.max(rect.top, viewportTop))
      : 0;
    return {
      viewportTop: Math.round(viewportTop),
      viewportBottom: Math.round(viewportBottom),
      timelineTop: timelineRect ? Math.round(timelineRect.top) : null,
      timelineVisibleHeight: Math.round(visibleHeight(timelineRect)),
      firstLaneTop: laneRect ? Math.round(laneRect.top) : null,
      firstLaneVisibleHeight: Math.round(visibleHeight(laneRect)),
      firstLaneText: firstLane?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80) || '',
    };
  });
  if (source !== 'library' && geometry.timelineTop === null) return;
  assert.ok(geometry.timelineVisibleHeight >= 40, `${width}px ${theme} ${source} timeline must be visible in first viewport: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.firstLaneVisibleHeight >= 18, `${width}px ${theme} ${source} first timeline lane must be visible in first viewport: ${JSON.stringify(geometry)}`);
}

async function assertMobileStatusRailCompact(page, width, theme) {
  if (width > 375) return;
  const geometry = await page.evaluate(() => {
    const command = document.querySelector('.app-command-center');
    const dashboard = document.querySelector('.app-command-center .flow-dashboard');
    const safety = Array.from(document.querySelectorAll('.app-command-center .flow-dashboard__tile'))
      .find((element) => element.textContent?.includes('安全'));
    const commandRect = command?.getBoundingClientRect();
    const dashboardRect = dashboard?.getBoundingClientRect();
    const safetyStyle = safety ? getComputedStyle(safety) : null;
    return {
      commandHeight: commandRect ? Math.round(commandRect.height) : null,
      dashboardHeight: dashboardRect ? Math.round(dashboardRect.height) : null,
      dashboardLayout: dashboard?.getAttribute('data-layout') || '',
      safetyGridColumnStart: safetyStyle?.gridColumnStart || '',
      safetyGridColumnEnd: safetyStyle?.gridColumnEnd || '',
      safetyText: safety?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80) || '',
    };
  });
  assert.equal(geometry.dashboardLayout, 'compact-global-spine', `${width}px ${theme} global status rail must declare the compact global-spine contract: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.commandHeight <= 72, `${width}px ${theme} global status rail must stay compact on phones: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.dashboardHeight <= 58, `${width}px ${theme} global dashboard capsule must stay compact on phones: ${JSON.stringify(geometry)}`);
  assert.notEqual(geometry.safetyGridColumnStart, '1', `${width}px ${theme} safety tile must not span the phone rail: ${JSON.stringify(geometry)}`);
  assert.notEqual(geometry.safetyGridColumnEnd, '-1', `${width}px ${theme} safety tile must not span the phone rail: ${JSON.stringify(geometry)}`);
}

async function assertTabletStatusRailCompact(page, width, theme) {
  if (width < 768) return;
  const geometry = await page.evaluate(() => {
    const command = document.querySelector('.app-command-center');
    const dashboard = document.querySelector('.app-command-center .flow-dashboard');
    const actions = Array.from(document.querySelectorAll('.app-command-center .flow-dashboard__ghost'));
    const commandRect = command?.getBoundingClientRect();
    const dashboardRect = dashboard?.getBoundingClientRect();
    return {
      commandHeight: commandRect ? Math.round(commandRect.height) : null,
      dashboardHeight: dashboardRect ? Math.round(dashboardRect.height) : null,
      dashboardLayout: dashboard?.getAttribute('data-layout') || '',
      actions: actions.map((button) => {
        const rect = button.getBoundingClientRect();
        return {
          text: button.textContent?.trim() || '',
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          visible: rect.width > 0 && rect.height > 0,
        };
      }),
      text: dashboard?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 160) || '',
    };
  });
  assert.equal(geometry.dashboardLayout, 'compact-global-spine', `${width}px ${theme} global status rail must declare the compact global-spine contract: ${JSON.stringify(geometry)}`);
  const commandLimit = width >= 1024 ? 72 : 82;
  const dashboardLimit = width >= 1024 ? 60 : 66;
  assert.ok(geometry.commandHeight <= commandLimit, `${width}px ${theme} global status rail must not become a thick support block: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.dashboardHeight <= dashboardLimit, `${width}px ${theme} dashboard capsule must stay compact: ${JSON.stringify(geometry)}`);
  if (width <= 900) {
    assert.deepEqual(geometry.actions.map((action) => action.text), ['链路', '记录'], `${width}px ${theme} chain and command-record actions must remain visible: ${JSON.stringify(geometry)}`);
    for (const action of geometry.actions) {
      assert.ok(action.visible && action.width >= 44 && action.height >= 44, `${width}px ${theme} action ${action.text} must keep a usable target: ${JSON.stringify(geometry)}`);
    }
  }
}

async function assertWaveformSpaceBudget(page, width, theme, source) {
  await page.locator('.native-shell__content').evaluate((element) => { element.scrollTop = 0; });
  await page.evaluate(() => window.scrollTo(0, 0));
  const geometry = await page.evaluate(() => {
    const shell = document.querySelector('.scene-project__board-shell');
    const page = document.querySelector('.native-page.waveform-workspace');
    const stage = document.querySelector('.scene-project__device-stage');
    const sidecar = document.querySelector('.scene-project__sidecar');
    const timeline = document.querySelector('.scene-project__timeline');
    const timelineToolbar = document.querySelector('.scene-project__timeline-toolbar');
    const rail = document.querySelector('.scene-project__material-mini-rail');
    const materialShelf = document.querySelector('.scene-project__material-shelf');
    const materialHeader = document.querySelector('.scene-project__material-shelf > header');
    const materialHeaderTools = document.querySelector('.scene-project__material-header-tools');
    const commandHero = document.querySelector('.scene-project__command-hero');
    const commandFocus = document.querySelector('.scene-project__command-focus');
    const commandActions = document.querySelector('.scene-project__command-actions');
    const board = document.querySelector('.scene-project__board');
    const xiaonianChip = document.querySelector('.scene-project__xiaonian-projection');
    const xiaonianNext = document.querySelector('.scene-project__xiaonian-next');
    const templateRail = document.querySelector('.scene-project__template-rail');
    const templateGrid = document.querySelector('.scene-project__template-rail-grid');
    const defaultDock = document.querySelector('.scene-project__default-dock');
    const defaultHead = document.querySelector('.scene-project__default-head');
    const defaultChipStrip = document.querySelector('.scene-project__default-chip-strip');
    const defaultValuePickers = Array.from(document.querySelectorAll('.scene-project__default-dock .scene-project__value-picker'))
      .filter((element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          text: (element.innerText || element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        };
      });
    const selectedTrackValuePickers = Array.from(document.querySelectorAll('.scene-project__track-editor .scene-project__value-picker'))
      .filter((element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          text: (element.innerText || element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        };
      });
    const selectedObjectLens = document.querySelector('.scene-project__selected-object-lens');
    const selectedObjectLensWaveform = selectedObjectLens?.querySelector('.scene-project__object-wave polyline') || null;
    const selectedObjectRhythm = selectedObjectLens?.querySelector('.scene-project__object-rhythm') || null;
    const selectedObjectMetricCount = selectedObjectLens?.querySelectorAll('.scene-project__object-metrics div').length || 0;
    const staleObjectLensBoards = Array.from(document.querySelectorAll('.scene-project__object-lens-drawer, .scene-project__object-lens-board, .scene-project__object-lens-manager')).length;
    const staleControlPanels = Array.from(document.querySelectorAll('.scene-project__sidecar-panel--controls, .scene-project__control-deck, .scene-project__quick')).length;
    const reviewDock = document.querySelector('.scene-project__review-dock');
    const reviewSummary = document.querySelector('.scene-project__review-dock > summary');
    const reviewBody = document.querySelector('.scene-project__review-body');
    const staleReviewPanels = Array.from(document.querySelectorAll('.scene-project__sidecar-panel--preview, .scene-project__sidecar-panel--compatibility')).length;
    const fleetStrip = document.querySelector('.scene-project__fleet-strip');
    const fleetCards = Array.from(document.querySelectorAll('.scene-project__fleet-strip-card'))
      .filter((element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          text: (element.innerText || element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        };
      });
    const firstLaneGroupHead = document.querySelector('.scene-project__lane-group-head');
    const firstLaneStack = document.querySelector('.scene-project__lane-stack--nle');
    const firstLane = document.querySelector('.scene-project__lane-stack--nle .scene-project__lane');
    const firstLaneHeader = document.querySelector('.scene-project__lane-stack--nle .scene-project__lane > header');
    const firstLaneCanvas = document.querySelector('.scene-project__lane-stack--nle .scene-project__lane-canvas');
    const clipActions = document.querySelector('.scene-project__clip-actions');
    const sourceAdapters = document.querySelector('.scene-project__source-adapters');
    const sourceAdapterButtons = Array.from(document.querySelectorAll('.scene-project__source-adapters button'))
      .filter((element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          text: (element.innerText || element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
          ariaLabel: element.getAttribute('aria-label') || '',
        };
      });
    const cards = Array.from(document.querySelectorAll('.scene-project__material-mini-card'))
      .filter((element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          text: element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 80) || '',
        };
      });
    const templateCards = Array.from(document.querySelectorAll('.scene-project__template-chip'))
      .filter((element) => {
        const style = getComputedStyle(element);
        return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
      })
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          text: (element.innerText || element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        };
      });
    const isVisibleElement = (element) => {
      if (!element) return false;
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && element.getClientRects().length > 0;
    };
    const textFromVisibleLeaves = (element) => {
      if (!element || !isVisibleElement(element)) return '';
      const parts = [];
      const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent?.replace(/\s+/g, ' ').trim();
          if (text) parts.push(text);
          return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        if (!isVisibleElement(node)) return;
        for (const child of node.childNodes) walk(child);
      };
      walk(element);
      return parts.join(' ').trim().replace(/\s+/g, ' ');
    };
    const timelineToolbarButtons = Array.from(timelineToolbar?.querySelectorAll('button') || [])
      .filter(isVisibleElement)
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          text: textFromVisibleLeaves(element).slice(0, 60),
          ariaLabel: element.getAttribute('aria-label') || '',
          disabled: Boolean(element.disabled),
        };
      });
    const rectOf = (element) => {
      const rect = element?.getBoundingClientRect?.();
      return rect ? {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        x: Math.round(rect.x),
        y: Math.round(rect.y),
      } : null;
    };
    return {
      page: rectOf(page),
      shell: rectOf(shell),
      stage: rectOf(stage),
      sidecar: rectOf(sidecar),
      timeline: rectOf(timeline),
      timelineToolbar: rectOf(timelineToolbar),
      timelineToolbarVisibleText: textFromVisibleLeaves(timelineToolbar).slice(0, 180),
      timelineToolbarButtons,
      timelineToolbarVisibleButtonCount: timelineToolbarButtons.length,
      commandHeroHistoryCount: commandHero?.querySelectorAll('.scene-project__history-dock, .scene-project__history-buttons, .scene-project__timeline-toolbar').length || 0,
      rail: rectOf(rail),
      materialShelf: rectOf(materialShelf),
      materialHeader: rectOf(materialHeader),
      materialHeaderTools: rectOf(materialHeaderTools),
      commandHero: rectOf(commandHero),
      commandFocus: rectOf(commandFocus),
      commandActions: rectOf(commandActions),
      board: rectOf(board),
      xiaonianChip: rectOf(xiaonianChip),
      xiaonianNext: rectOf(xiaonianNext),
      boardLayout: board?.getAttribute('data-layout') || '',
      shellLayout: shell?.getAttribute('data-layout') || '',
      timelineLayout: timeline?.getAttribute('data-layout') || '',
      commandHeroLayout: commandHero?.getAttribute('data-layout') || '',
      sidecarLayout: sidecar?.getAttribute('data-layout') || '',
      templateRail: rectOf(templateRail),
      templateRailLayout: templateRail?.getAttribute('data-layout') || '',
      templateGrid: rectOf(templateGrid),
      defaultDock: rectOf(defaultDock),
      defaultDockLayout: defaultDock?.getAttribute('data-layout') || '',
      defaultHead: rectOf(defaultHead),
      defaultChipStrip: rectOf(defaultChipStrip),
      defaultValuePickers,
      defaultValuePickerRowCount: defaultValuePickers.length
        ? new Set(defaultValuePickers.map((picker) => picker.y)).size
        : 0,
      selectedTrackValuePickers,
      selectedObjectLens: rectOf(selectedObjectLens),
      selectedObjectLensLayout: selectedObjectLens?.getAttribute('data-layout') || '',
      selectedObjectLensText: (selectedObjectLens?.innerText || selectedObjectLens?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 260),
      selectedObjectLensWaveformPoints: (selectedObjectLensWaveform?.getAttribute('points') || '').trim(),
      selectedObjectRhythmText: (selectedObjectRhythm?.innerText || selectedObjectRhythm?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 140),
      selectedObjectMetricCount,
      staleObjectLensBoards,
      defaultDockText: (defaultDock?.innerText || defaultDock?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 240),
      staleControlPanels,
      reviewDock: rectOf(reviewDock),
      reviewSummary: rectOf(reviewSummary),
      reviewBody: rectOf(reviewBody),
      reviewDockOpen: reviewDock?.hasAttribute('open') || false,
      reviewSummaryText: reviewSummary?.textContent?.trim().replace(/\s+/g, ' ').slice(0, 180) || '',
      staleReviewPanels,
      fleetStrip: rectOf(fleetStrip),
      fleetStripLayout: fleetStrip?.getAttribute('data-layout') || '',
      fleetCards,
      firstFleetRowCount: fleetCards.filter((card, _, all) => Math.abs(card.y - (all[0]?.y ?? card.y)) <= 2).length,
      firstLaneGroupHead: rectOf(firstLaneGroupHead),
      firstLaneGroupHeadLayout: firstLaneGroupHead?.getAttribute('data-layout') || '',
      firstLaneStack: rectOf(firstLaneStack),
      firstLane: rectOf(firstLane),
      firstLaneHeader: rectOf(firstLaneHeader),
      firstLaneCanvas: rectOf(firstLaneCanvas),
      clipActions: rectOf(clipActions),
      sourceAdapters: rectOf(sourceAdapters),
      sourceAdapterLayout: sourceAdapters?.getAttribute('data-layout') || '',
      sourceAdapterButtons,
      railExpanded: rail?.getAttribute('data-expanded') || '',
      cards,
      firstRowCardCount: cards.filter((card, _, all) => Math.abs(card.y - (all[0]?.y ?? card.y)) <= 2).length,
      templateCards,
      firstRowTemplateCount: templateCards.filter((card, _, all) => Math.abs(card.y - (all[0]?.y ?? card.y)) <= 2).length,
    };
  });
  assert.ok(geometry.xiaonianChip?.height <= 30, `${width}px ${theme} ${source} XiaoNian guidance must be a compact status chip, not a full card: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.commandHeroLayout, 'compact-task-spine', `${width}px ${theme} ${source} command hero must declare the compact task-spine contract: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.commandHero?.height <= (width <= 480 ? 190 : width <= 700 ? 154 : width <= 1100 ? 96 : 70), `${width}px ${theme} ${source} command hero must be a compact task spine, not a tall card row: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.commandFocus?.height <= (width <= 480 ? 58 : 64), `${width}px ${theme} ${source} command focus must leave vertical budget for the timeline: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.commandActions?.height <= (width <= 480 ? 104 : width <= 700 ? 100 : width <= 980 ? 76 : 64), `${width}px ${theme} ${source} command actions must stay compact beside status, not become a control board: ${JSON.stringify(geometry)}`);
  if (geometry.commandHero && geometry.board && width >= 1024) {
    assert.ok(geometry.board.y - geometry.commandHero.y <= 96, `${width}px ${theme} ${source} timeline board must start close to the compact task spine: ${JSON.stringify(geometry)}`);
  }
  assert.ok(geometry.xiaonianNext?.height <= 22, `${width}px ${theme} ${source} next action must stay a compact line: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.boardLayout, 'timeline-theater', `${width}px ${theme} ${source} board must declare the timeline-theater contract: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.shellLayout, 'canvas-dominant-stage', `${width}px ${theme} ${source} board shell must declare the canvas-dominant-stage contract: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.timelineLayout, 'timeline-theater-canvas', `${width}px ${theme} ${source} timeline must declare the timeline-theater-canvas contract: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.timelineToolbar && geometry.timelineToolbar.width > 0 && geometry.timelineToolbar.height > 0, `${width}px ${theme} ${source} timeline must expose a visible stage toolbar for undo/history: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.commandHeroHistoryCount, 0, `${width}px ${theme} ${source} command hero must not own undo/history controls: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.timelineToolbarVisibleButtonCount, 3, `${width}px ${theme} ${source} timeline toolbar must keep undo/redo and the real local project version control visible in context: ${JSON.stringify(geometry)}`);
  assert.match(geometry.timelineToolbarVisibleText, /(?:未修改|刚|撤|重)[\s\S]*撤销[\s\S]*重做/, `${width}px ${theme} ${source} timeline toolbar must expose recent action plus undo/redo: ${JSON.stringify(geometry)}`);
  assert.match(geometry.timelineToolbarVisibleText, /(?:保存版本|版本\s+\d+)/, `${width}px ${theme} ${source} timeline toolbar must expose the real local project version control, not a fake placeholder: ${JSON.stringify(geometry)}`);
  assert.doesNotMatch(geometry.timelineToolbarVisibleText, /版本待接/, `${width}px ${theme} ${source} timeline toolbar must not show the retired fake version placeholder: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.materialHeaderTools, `${width}px ${theme} ${source} source intake must live in the waveform-pool header tools: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.materialHeader?.height <= (width <= 480 ? 104 : width <= 700 ? 76 : 42), `${width}px ${theme} ${source} waveform-pool header must stay compact after absorbing source tools: ${JSON.stringify(geometry)}`);
  if (geometry.materialHeader && geometry.sourceAdapters && width > 480) {
    assert.ok(Math.abs(geometry.sourceAdapters.y - geometry.materialHeader.y) <= 10, `${width}px ${theme} ${source} source intake must sit in the pool header, not a detached source row: ${JSON.stringify(geometry)}`);
  }
  if (width > 480 && geometry.cards.length > 1) {
    const maxCardWidth = Math.max(...geometry.cards.map((card) => card.width));
    const minCardWidth = Math.min(...geometry.cards.map((card) => card.width));
    assert.ok(maxCardWidth <= 102, `${width}px ${theme} ${source} waveform mini cards must not stretch into big blocks: ${JSON.stringify(geometry)}`);
    assert.ok(minCardWidth >= 76, `${width}px ${theme} ${source} waveform mini cards must preserve thumbnail/metadata width: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.firstRowCardCount >= Math.min(width >= 1024 ? 5 : 3, geometry.cards.length), `${width}px ${theme} ${source} waveform pool should use the row before growing down: ${JSON.stringify(geometry)}`);
  }
  assert.equal(geometry.sourceAdapterLayout, 'compact-intake-chips', `${width}px ${theme} ${source} source intake must declare compact chips, not a source board: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.sourceAdapterButtons.length, 3, `${width}px ${theme} ${source} source intake must keep library/import/recording entry points visible: ${JSON.stringify(geometry)}`);
  assert.match(geometry.sourceAdapterButtons.map((button) => `${button.text} ${button.ariaLabel}`).join(' '), /波形库[\s\S]*导入文件[\s\S]*录制动作/, `${width}px ${theme} ${source} source intake labels must remain recognizable: ${JSON.stringify(geometry)}`);
  if (width > 480) {
    const maxSourceButtonHeight = Math.max(...geometry.sourceAdapterButtons.map((button) => button.height));
    const maxSourceButtonWidth = Math.max(...geometry.sourceAdapterButtons.map((button) => button.width));
    assert.ok(maxSourceButtonHeight <= 34, `${width}px ${theme} ${source} source intake chips must stay compact, not 44px card buttons: ${JSON.stringify(geometry)}`);
    assert.ok(maxSourceButtonWidth <= 72, `${width}px ${theme} ${source} source intake chips must not become wide source cards: ${JSON.stringify(geometry)}`);
  } else {
    const minSourceButtonHeight = Math.min(...geometry.sourceAdapterButtons.map((button) => button.height));
    assert.ok(minSourceButtonHeight >= 44, `${width}px ${theme} ${source} phone source intake must keep touch targets: ${JSON.stringify(geometry)}`);
  }
  if (geometry.fleetCards.length > 1 && width > 480) {
    const maxFleetHeight = Math.max(...geometry.fleetCards.map((card) => card.height));
    assert.equal(geometry.fleetStripLayout, 'compact-routing-rail', `${width}px ${theme} ${source} device fleet must declare the compact routing-rail contract: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.fleetStrip?.height <= (width <= 700 ? 92 : width <= 1100 ? 78 : 54), `${width}px ${theme} ${source} device fleet must be a compact routing rail, not a card section: ${JSON.stringify(geometry)}`);
    assert.ok(maxFleetHeight <= (width <= 700 ? 72 : 46), `${width}px ${theme} ${source} device fleet cards must stay low-height: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.firstFleetRowCount >= Math.min(width >= 1440 ? 4 : 2, geometry.fleetCards.length), `${width}px ${theme} ${source} device fleet should use horizontal space before growing down: ${JSON.stringify(geometry)}`);
  }
  if (geometry.firstLaneGroupHead && geometry.firstLaneCanvas) {
    assert.equal(geometry.firstLaneGroupHeadLayout, 'compact-score-head', `${width}px ${theme} ${source} device group header must declare compact score-head ownership: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.firstLaneGroupHead.height <= (width <= 480 ? 44 : width <= 700 ? 54 : 42), `${width}px ${theme} ${source} device lane group header must not dominate the timeline: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.firstLaneCanvas.height >= geometry.firstLaneGroupHead.height * (width <= 480 ? 1.1 : 1.35), `${width}px ${theme} ${source} timeline canvas must visually dominate the device header: ${JSON.stringify(geometry)}`);
  }
  if (geometry.firstLaneHeader && geometry.firstLaneCanvas) {
    assert.ok(geometry.firstLaneCanvas.height >= geometry.firstLaneHeader.height * 1.9, `${width}px ${theme} ${source} waveform canvas must be the track's visual body, not a thin strip under labels: ${JSON.stringify(geometry)}`);
  }
  if (geometry.clipActions) {
    assert.ok(geometry.clipActions.height <= (width <= 480 ? 94 : 42), `${width}px ${theme} ${source} selected-clip actions must stay inline, not a bulky action board: ${JSON.stringify(geometry)}`);
  }
  if (geometry.templateCards.length > 1) {
    const maxTemplateHeight = Math.max(...geometry.templateCards.map((card) => card.height));
    const maxTemplateWidth = Math.max(...geometry.templateCards.map((card) => card.width));
    assert.equal(geometry.templateRailLayout, 'compact-template-rail', `${width}px ${theme} ${source} recommended projects must declare compact-template-rail, not a gallery drawer: ${JSON.stringify(geometry)}`);
    assert.ok(maxTemplateHeight <= (width <= 480 ? 60 : 64), `${width}px ${theme} ${source} recommended projects must be compact template chips, not tall cards: ${JSON.stringify(geometry)}`);
    assert.ok(maxTemplateWidth <= (width <= 480 ? 120 : 180), `${width}px ${theme} ${source} recommended projects must not stretch into gallery cards: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.firstRowTemplateCount >= Math.min(3, geometry.templateCards.length), `${width}px ${theme} ${source} recommended projects should use one rail before growing down: ${JSON.stringify(geometry)}`);
  }
  assert.equal(geometry.sidecarLayout, 'selected-object-dock', `${width}px ${theme} ${source} right sidecar must be selected-object-first: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.selectedObjectLensLayout, 'selected-object-lens', `${width}px ${theme} ${source} selected inspector must start with an object lens, not form controls: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.staleObjectLensBoards, 0, `${width}px ${theme} ${source} selected-object lens must not become another drawer or board: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.selectedObjectMetricCount >= 4, `${width}px ${theme} ${source} selected-object lens must preserve concrete start/duration/loop/track metrics: ${JSON.stringify(geometry)}`);
  assert.match(geometry.selectedObjectLensText, /片段|轨道/, `${width}px ${theme} ${source} selected-object lens should identify the current clip or track: ${JSON.stringify(geometry)}`);
  assert.match(geometry.selectedObjectLensText, /起点[\s\S]*片段[\s\S]*循环[\s\S]*轨道/, `${width}px ${theme} ${source} selected-object lens should show concrete timing metrics before form controls: ${JSON.stringify(geometry)}`);
  assert.match(geometry.selectedObjectLensText, /起止[\s\S]*每圈[\s\S]*循环/, `${width}px ${theme} ${source} selected-object lens should expose rhythm/loop span before controls: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.selectedObjectLens?.height <= (width <= 480 ? 160 : 118), `${width}px ${theme} ${source} selected-object lens must stay compact, not become a tall card board: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.defaultDockLayout, 'compact-defaults', `${width}px ${theme} ${source} rhythm/countdown defaults must be a compact dock, not a sidecar control center: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.staleControlPanels, 0, `${width}px ${theme} ${source} old rhythm/control sidecar panels must not exist: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.defaultDock?.height <= (width <= 480 ? 620 : width <= 900 ? 440 : 218), `${width}px ${theme} ${source} global defaults must remain a current-value dock, not a tall parameter manager: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.defaultHead?.height <= (width <= 480 ? 52 : 38), `${width}px ${theme} ${source} global defaults summary must stay compact: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.defaultChipStrip?.height <= (width <= 480 ? 520 : width <= 900 ? 420 : 122), `${width}px ${theme} ${source} global defaults controls must not become a tall management board: ${JSON.stringify(geometry)}`);
  if (width >= 1024 && geometry.defaultValuePickers.length >= 5) {
    const maxDefaultPickerHeight = Math.max(...geometry.defaultValuePickers.map((picker) => picker.height));
    assert.ok(geometry.defaultValuePickerRowCount <= 3, `${width}px ${theme} ${source} global defaults must use a dense two-column current-value grid before growing down: ${JSON.stringify(geometry)}`);
    assert.ok(maxDefaultPickerHeight <= 38, `${width}px ${theme} ${source} global default current-value controls must stay compact, not form cards: ${JSON.stringify(geometry)}`);
  }
  if (width >= 1024 && geometry.selectedTrackValuePickers.length >= 3) {
    const maxSelectedPickerHeight = Math.max(...geometry.selectedTrackValuePickers.map((picker) => picker.height));
    assert.ok(maxSelectedPickerHeight <= 50, `${width}px ${theme} ${source} selected-track current-value controls must stay inline, not tall form cards: ${JSON.stringify(geometry)}`);
  }
  assert.match(geometry.defaultDockText, /全局默认[\s\S]*强\s*\d+%[\s\S]*速\s*\d+%[\s\S]*倒计时/, `${width}px ${theme} ${source} global defaults must expose current values in place: ${JSON.stringify(geometry)}`);
  assert.equal(geometry.staleReviewPanels, 0, `${width}px ${theme} ${source} preview and compatibility checks must share one review dock, not two sidecar panels: ${JSON.stringify(geometry)}`);
  assert.ok(geometry.reviewSummary?.height <= (width <= 480 ? 44 : 38), `${width}px ${theme} ${source} review dock summary must stay compact: ${JSON.stringify(geometry)}`);
  assert.match(geometry.reviewSummaryText, /检查[\s\S]*(待设备|\d+ 设备)[\s\S]*(待轨道|\d+ 轨)/, `${width}px ${theme} ${source} review dock should summarize preview and compatibility in one row: ${JSON.stringify(geometry)}`);
  if (geometry.reviewBody?.height && !geometry.reviewDockOpen) {
    assert.fail(`${width}px ${theme} ${source} collapsed review dock should not expose a separate review body: ${JSON.stringify(geometry)}`);
  }
  if (width >= 1440 && geometry.shell && geometry.stage && geometry.sidecar && geometry.timeline) {
    assert.ok(geometry.sidecar.width <= 250, `${width}px ${theme} ${source} right inspector must stay compact, not become a management column: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.stage.width >= geometry.sidecar.width * 4.2, `${width}px ${theme} ${source} timeline stage must dominate the inspector like a canvas, not share equal page weight: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.timeline.width >= geometry.shell.width * 0.8, `${width}px ${theme} ${source} waveform timeline must keep the main visual budget: ${JSON.stringify(geometry)}`);
    assert.ok((geometry.materialShelf?.height || 0) + (geometry.fleetStrip?.height || 0) <= (geometry.timeline?.height || 0) * 0.22, `${width}px ${theme} ${source} source and routing rails must remain service layers under the timeline theater: ${JSON.stringify(geometry)}`);
  }
  if (width >= 1920 && geometry.page && geometry.shell && geometry.stage) {
    assert.ok(geometry.page.width >= 1600, `${width}px ${theme} ${source} Workspace must use large-canvas width instead of the old centered 1280px page: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.shell.width >= 1500, `${width}px ${theme} ${source} board shell must expand beyond the old 1280px cap: ${JSON.stringify(geometry)}`);
    assert.ok(geometry.stage.width >= 1180, `${width}px ${theme} ${source} device timeline stage must gain meaningful large-screen working width: ${JSON.stringify(geometry)}`);
  }
}

async function setSettledViewport(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.waitForFunction((expectedWidth) => innerWidth === expectedWidth, width);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollLeft = 0;
    document.body.scrollLeft = 0;
    const scroller = document.querySelector('.native-shell__content');
    if (scroller) scroller.scrollLeft = 0;
  });
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  await page.waitForTimeout(50);
}

async function visibleElementHandle(page, locator, label) {
  await locator.waitFor({ state: 'attached' });
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const handles = await locator.elementHandles();
    for (const handle of handles) {
      const visible = await handle.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 0
          && rect.height > 0
          && style.display !== 'none'
          && style.visibility !== 'hidden'
          && style.pointerEvents !== 'none';
      });
      if (visible) return handle;
    }
    await page.evaluate(() => new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
  }
  assert.fail(`${label} must resolve to a visible non-zero element`);
}

async function visibleText(locator) {
  return locator.evaluate((element) => {
    const isVisibleElement = (node) => {
      if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return rect.width > 0
        && rect.height > 0
        && node.getClientRects().length > 0
        && style.display !== 'none'
        && style.visibility !== 'hidden'
        && Number(style.opacity) !== 0;
    };
    const parts = [];
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent?.replace(/\s+/g, ' ').trim();
        if (text) parts.push(text);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || !isVisibleElement(node)) return;
      for (const child of node.childNodes) walk(child);
    };
    walk(element);
    return parts.join(' ').trim().replace(/\s+/g, ' ');
  });
}

async function storedProjectVersionAudit(page) {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key) || '';
    let parsed = null;
    try {
      parsed = raw ? JSON.parse(raw) : null;
    } catch (error) {
      return { parseError: error?.message || 'parse error', raw };
    }
    const text = JSON.stringify(parsed || {});
    return {
      rawLength: raw.length,
      schemaVersion: parsed?.schemaVersion || '',
      versionCount: Array.isArray(parsed?.versions) ? parsed.versions.length : 0,
      latestName: parsed?.versions?.[0]?.name || '',
      latestSummary: parsed?.versions?.[0]?.summaryText || '',
      sensitiveHit: /token|secret|apiKey|providerKey|deviceId|targetId|clientId|bluetoothAddress|bleAddress|macAddress|endpointUrl|remoteEndpoint|physicalEndpoint|chatDraft|chatHistory|hardwareAuthorization|consentGrant/i.test(text),
    };
  }, projectVersionStorageKey);
}

async function assertLocalProjectVersionFlow(page, historyDock, historyMessage, width, theme) {
  const timelineToolbar = page.locator('.scene-project__timeline-toolbar');
  const versionButton = timelineToolbar.locator('.scene-project__timeline-tool--version');
  const versionName = `浏览器验收-${width}-${theme}-${Date.now().toString(36)}`;
  const initialToolbarText = await visibleText(timelineToolbar);
  assert.match(initialToolbarText, /(?:保存版本|版本\s+\d+)/, `${width}px ${theme} version toolbar should expose a real save/version affordance`);
  assert.doesNotMatch(initialToolbarText, /版本待接|SaveOff/, `${width}px ${theme} version toolbar must not expose the retired fake placeholder`);
  await clickVerified(page, versionButton, 'open local project version panel');
  const versionPanel = page.locator('.scene-project__version-panel');
  await versionPanel.waitFor({ state: 'visible' });
  assert.match(await versionPanel.innerText(), /保存本机版本[\s\S]*不会保存设备授权、密钥、聊天或物理设备标识/s, 'local project version panel must explain the local-only save path');
  await versionPanel.getByLabel('本地项目版本名称').fill(versionName);
  await clickVerified(page, versionPanel.getByRole('button', { name: /保存本机版本/ }), 'save local project version');
  await page.waitForFunction((expectedName) => document.querySelector('.scene-project__version-message')?.textContent?.includes(`已保存：${expectedName}`), versionName);
  assert.match(await versionPanel.innerText(), new RegExp(`已保存：${escapeRegExp(versionName)}[\\s\\S]*${escapeRegExp(versionName)}[\\s\\S]*恢复`), 'saving a local version should list a restorable named version in place');
  const savedAudit = await storedProjectVersionAudit(page);
  assert.equal(savedAudit.schemaVersion, 'xiaonian.workbench.project.v1', `stored local version should use the stable schema: ${JSON.stringify(savedAudit)}`);
  assert.ok(savedAudit.versionCount >= 1 && savedAudit.versionCount <= 12, `stored local version count should stay bounded: ${JSON.stringify(savedAudit)}`);
  assert.equal(savedAudit.sensitiveHit, false, `stored local version must not contain secrets, chat or physical identifiers: ${JSON.stringify(savedAudit)}`);
  assert.equal(savedAudit.latestName, versionName, `stored local version should keep the newest user-visible name first: ${JSON.stringify(savedAudit)}`);

  const savedTrackText = await page.locator('.scene-project__command-track').innerText();
  const savedStatsText = await page.locator('.scene-project__command-stats').innerText();
  const ycyBLane = page.locator('.scene-project__lane-group').filter({ hasText: 'YCY EMS V2 #1' })
    .locator('.scene-project__lane').filter({ hasText: 'B 通道' });
  await assertCenterClickable(page, ycyBLane, 'local version restore mutation lane');
  await ycyBLane.click();
  const ycyBEditor = page.locator('.scene-project__track-editor').filter({ hasText: 'YCY EMS V2 #1' }).filter({ hasText: 'B 通道' });
  const ycyBDurationControl = ycyBEditor.locator('.scene-project__value-picker').filter({
    has: page.locator('input[aria-label="拖动调整选中轨道片段时长"]'),
  });
  await setRangeValue(page, ycyBDurationControl.locator('.scene-project__value-range'), '3.5', 'mutate after saving local version');
  assert.match(await ycyBEditor.innerText(), /3\.5 秒/, 'post-save edit should visibly diverge before restoring the saved version');
  assert.match(await historyMessage(), /刚刚：[\s\S]*(调整|片段)/, 'post-save edit should enter normal workspace history before restore');

  await clickVerified(page, versionPanel.locator('li').filter({ hasText: versionName }).getByRole('button', { name: /恢复/ }), 'restore local project version');
  await page.waitForFunction((expectedName) => document.querySelector('.scene-project__version-message')?.textContent?.includes(`已恢复：${expectedName}`), versionName);
  assert.equal(await page.locator('.scene-project__command-track').innerText(), savedTrackText, 'restoring a local project version should restore the saved selected track state');
  assert.equal(await page.locator('.scene-project__command-stats').innerText(), savedStatsText, 'restoring a local project version should restore the saved summary state');
  assert.match(await historyMessage(), new RegExp(`刚刚：恢复版本 ${escapeRegExp(versionName)}`), 'restore should enter shared undo history so the user can recover from the restore itself');
  await clickVerified(page, historyDock.getByRole('button', { name: new RegExp(`撤销 恢复版本 ${escapeRegExp(versionName)}`) }), 'undo local project version restore');
  await page.waitForFunction((expectedName) => document.querySelector('.scene-project__history-live')?.getAttribute('aria-label')?.includes(`已撤销：恢复版本 ${expectedName}`), versionName);
  assert.match(await ycyBEditor.innerText(), /3\.5 秒/, 'undoing the restore should recover the post-save edit');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[data-testid="scene-project-panel"]').waitFor();
  await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
  const reloadedToolbar = page.locator('.scene-project__timeline-toolbar');
  assert.match(await visibleText(reloadedToolbar), /版本\s+\d+/, 'local project version button should show saved count after reload');
  await clickVerified(page, reloadedToolbar.locator('.scene-project__timeline-tool--version'), 'reopen local project version panel after reload');
  const reloadedPanel = page.locator('.scene-project__version-panel');
  await reloadedPanel.waitFor({ state: 'visible' });
  assert.match(await reloadedPanel.innerText(), new RegExp(`已载入\\s+\\d+\\s+个本地版本[\\s\\S]*${escapeRegExp(versionName)}[\\s\\S]*恢复`), 'saved local project version should persist after a normal browser refresh');
  const reloadedAudit = await storedProjectVersionAudit(page);
  assert.equal(reloadedAudit.sensitiveHit, false, `reloaded project version storage must remain sanitized: ${JSON.stringify(reloadedAudit)}`);
  await clickVerified(page, reloadedToolbar.locator('.scene-project__timeline-tool--version'), 'close local project version panel after reload');
  await reloadedPanel.waitFor({ state: 'detached' });
}

async function assertCenterClickable(page, locator, label) {
  const handle = await visibleElementHandle(page, locator, label);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await handle.evaluate((element) => {
      const scroller = element.closest('.native-shell__content') || document.scrollingElement;
      if (!scroller) return;
      const scrollerRect = scroller.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      const elementTopInScroller = rect.top - scrollerRect.top + scroller.scrollTop;
      const desiredOffset = Math.max(24, (scrollerRect.height - rect.height) / 2);
      const nextScrollTop = Math.max(0, elementTopInScroller - desiredOffset);
      scroller.scrollTop = nextScrollTop;
    });
    await page.evaluate(() => new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
  }
  const result = await handle.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2);
    const y = Math.round(rect.top + rect.height / 2);
    const top = document.elementFromPoint(x, y);
    const topLabel = top ? `${top.tagName.toLowerCase()}.${String(top.className || '').replace(/\s+/g, '.')}` : 'none';
    const stack = document.elementsFromPoint(x, y).slice(0, 8).map((item) => `${item.tagName.toLowerCase()}.${String(item.className || '').replace(/\s+/g, '.')}`);
    const style = getComputedStyle(element);
    const parentStyle = element.parentElement ? getComputedStyle(element.parentElement) : null;
    const parentRect = element.parentElement?.getBoundingClientRect?.();
    const scroller = element.closest('.native-shell__content') || document.scrollingElement;
    const scrollerRect = scroller?.getBoundingClientRect?.();
    const dashboardRect = document.querySelector('.app-command-center')?.getBoundingClientRect?.();
    return {
      ok: rect.width > 0 && rect.height > 0 && (top === element || element.contains(top) || top?.closest?.('button') === element),
      x,
      y,
      topLabel,
      stack,
      targetStyle: {
        position: style.position,
        zIndex: style.zIndex,
        pointerEvents: style.pointerEvents,
        visibility: style.visibility,
        opacity: style.opacity,
        display: style.display,
        overflow: style.overflow,
      },
      parentStyle: parentStyle ? {
        tag: element.parentElement.tagName.toLowerCase(),
        className: String(element.parentElement.className || ''),
        position: parentStyle.position,
        zIndex: parentStyle.zIndex,
        pointerEvents: parentStyle.pointerEvents,
        overflow: parentStyle.overflow,
        rect: parentRect ? {
          top: Math.round(parentRect.top),
          bottom: Math.round(parentRect.bottom),
          height: Math.round(parentRect.height),
        } : null,
      } : null,
      rect: { top: Math.round(rect.top), bottom: Math.round(rect.bottom), height: Math.round(rect.height) },
      scroller: scrollerRect ? {
        top: Math.round(scrollerRect.top),
        bottom: Math.round(scrollerRect.bottom),
        height: Math.round(scrollerRect.height),
        scrollTop: Math.round(scroller.scrollTop),
        scrollHeight: Math.round(scroller.scrollHeight),
      } : null,
      dashboard: dashboardRect ? {
        top: Math.round(dashboardRect.top),
        bottom: Math.round(dashboardRect.bottom),
        height: Math.round(dashboardRect.height),
      } : null,
    };
  });
  assert.equal(result.ok, true, `${label} center is intercepted at ${result.x},${result.y} by ${result.topLabel}; geometry=${JSON.stringify(result)}`);
  return handle;
}

async function clickVerified(page, locator, label) {
  const handle = await assertCenterClickable(page, locator, label);
  const clicked = await handle.evaluate((element) => {
    if (element instanceof HTMLButtonElement && element.disabled) return false;
    element.click();
    return true;
  });
  assert.equal(clicked, true, `${label} should be enabled before click`);
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function pointerClickVerified(page, locator, label) {
  const handle = await assertCenterClickable(page, locator, label);
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const enabled = await handle.evaluate((element) => !(element instanceof HTMLButtonElement) || !element.disabled);
    if (enabled) break;
    await page.evaluate(() => new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    if (attempt === 11) assert.fail(`${label} stayed disabled before pointer click`);
  }
  const point = await handle.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return {
      x: Math.round(rect.left + rect.width / 2),
      y: Math.round(rect.top + rect.height / 2),
    };
  });
  await page.mouse.click(point.x, point.y);
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function clickRunningPreviewStop(page, label) {
  const result = await page.evaluate(() => {
    const button = Array.from(document.querySelectorAll('.scene-project__command-hero button'))
      .find((element) => /停止检查/.test(element.textContent || ''));
    if (!button) {
      return {
        clicked: false,
        reason: 'missing-stop-button',
        actionText: document.querySelector('.scene-project__command-hero')?.textContent?.trim() || '',
      };
    }
    if (button.disabled) {
      return {
        clicked: false,
        reason: 'stop-button-disabled',
        actionText: button.textContent?.trim() || '',
      };
    }
    button.click();
    return {
      clicked: true,
      reason: '',
      actionText: button.textContent?.trim() || '',
    };
  });
  assert.equal(result.clicked, true, `${label} should click the currently running stop action: ${JSON.stringify(result)}`);
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function clickCompatibilityCheck(page, label) {
  const panel = page.locator('.scene-project__review-dock').first();
  await panel.waitFor({ state: 'attached' });
  await panel.evaluate((element) => { element.open = true; });
  const section = page.locator('.scene-project__compatibility').first();
  await section.waitFor({ state: 'attached' });
  await section.scrollIntoViewIfNeeded();
  const button = section.locator('button.native-button').filter({ hasText: /检查类型兼容性|检查中/ }).first();
  await button.waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const candidate = Array.from(document.querySelectorAll('.scene-project__compatibility button.native-button'))
      .find((item) => /检查类型兼容性|检查中/.test(item.textContent || ''));
    return candidate && !candidate.disabled && /检查类型兼容性/.test(candidate.textContent || '');
  });
  await clickVerified(page, button, `${label} compatibility check`);
}

async function dragMaterialCardToTimeline(page, materialCard, targetCanvas, label) {
  await materialCard.waitFor({ state: 'visible' });
  await targetCanvas.waitFor({ state: 'visible' });
  const sourceHandle = await materialCard.elementHandle();
  const targetHandle = await targetCanvas.elementHandle();
  assert.ok(sourceHandle, `${label} source material card must exist`);
  assert.ok(targetHandle, `${label} target timeline canvas must exist`);
  const dispatched = await page.evaluate(([source, target]) => {
    const dataTransfer = new DataTransfer();
    const sourceRect = source.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const eventInit = (rect) => ({
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: rect.left + Math.min(Math.max(32, rect.width / 2), Math.max(32, rect.width - 12)),
      clientY: rect.top + Math.min(Math.max(18, rect.height / 2), Math.max(18, rect.height - 8)),
    });
    const events = [
      [source, 'dragstart', eventInit(sourceRect)],
      [target, 'dragenter', eventInit(targetRect)],
      [target, 'dragover', eventInit(targetRect)],
      [target, 'drop', eventInit(targetRect)],
      [source, 'dragend', eventInit(sourceRect)],
    ];
    for (const [element, type, init] of events) {
      const event = new DragEvent(type, init);
      element.dispatchEvent(event);
    }
    return dataTransfer.getData('application/x-xiaonian-materials') || dataTransfer.getData('text/plain');
  }, [sourceHandle, targetHandle]);
  assert.ok(dispatched, `${label} drag contract should carry material ids through DataTransfer`);
}

async function assertSiblingChannelsShareNleTimeline(page, groupLocator, label) {
  const aLane = groupLocator.locator('.scene-project__lane').filter({ hasText: 'A 通道' }).first();
  const bLane = groupLocator.locator('.scene-project__lane').filter({ hasText: 'B 通道' }).first();
  const [aBox, bBox] = await Promise.all([aLane.boundingBox(), bLane.boundingBox()]);
  assert.ok(aBox, `${label} A channel tile must be visible`);
  assert.ok(bBox, `${label} B channel tile must be visible`);
  const headBox = await groupLocator.locator('.scene-project__lane-group-head').boundingBox();
  const stackBox = await groupLocator.locator('.scene-project__lane-stack--nle').boundingBox();
  assert.ok(headBox?.width > 320 && stackBox?.width > 320, `${label} needs a full-width device score header plus NLE track stack: ${JSON.stringify({ headBox, stackBox })}`);
  assert.ok(stackBox.y > headBox.y + headBox.height * 0.55, `${label} NLE stack should sit below the device score header, not beside a heavy identity rail: ${JSON.stringify({ headBox, stackBox })}`);
  assert.ok(Math.abs(stackBox.x - headBox.x) <= 12, `${label} device score header and NLE stack should share the same parent width: ${JSON.stringify({ headBox, stackBox })}`);
  const headChannels = groupLocator.locator('.scene-project__lane-group-channel');
  assert.ok(await headChannels.count() >= 2, `${label} device score header needs per-channel summary chips`);
  assert.match(await headChannels.first().innerText(), /(?:A|B|E|M)[\s\S]*(?:%|秒|s|启用|停用|待证据)/, `${label} device score header should expose channel identity, current value and enable state`);
  const firstHeadChannelState = await headChannels.first().getAttribute('data-enabled');
  await assertCenterClickable(page, headChannels.first(), `${label} header channel capsule`);
  await headChannels.first().click();
  assert.notEqual(await headChannels.first().getAttribute('data-enabled'), firstHeadChannelState, `${label} header channel capsule should toggle the concrete lane state`);
  await headChannels.first().click();
  assert.equal(await headChannels.first().getAttribute('data-enabled'), firstHeadChannelState, `${label} header channel capsule should toggle back without opening a side deck`);
  for (const [name, lane] of [['A', aLane], ['B', bLane]]) {
    assert.equal(await lane.getAttribute('role'), 'group', `${label} ${name} channel card must be a group, not a nested button`);
    assert.ok(await lane.locator('.scene-project__lane-current').count() >= 1, `${label} ${name} channel needs its current-value chip`);
    assert.ok(await lane.locator('.scene-project__lane-inline-meta').count() >= 1, `${label} ${name} channel needs inline waveform/start/loop/countdown metadata`);
    assert.match(await lane.locator('.scene-project__lane-inline-meta').innerText(), /波形[\s\S]*起点[\s\S]*循环[\s\S]*倒计时/, `${label} ${name} channel metadata should stay readable`);
    assert.ok(await lane.locator('.scene-project__lane-canvas').count() >= 1, `${label} ${name} channel needs a real timeline canvas`);
    const clips = lane.locator('.scene-project__lane-clip');
    const clipCount = await clips.count();
    assert.ok(clipCount >= 1, `${label} ${name} channel needs at least one draggable clip body`);
    for (let index = 0; index < clipCount; index += 1) {
      assert.equal(await clips.nth(index).locator('.scene-project__clip-handle').count(), 2, `${label} ${name} clip ${index + 1} needs start/end resize handles`);
    }
  }
  assert.equal(await groupLocator.locator('.scene-project__device-workbench, .scene-project__device-bus, .scene-project__channel-deck, .scene-project__channel-map').count(), 0, `${label} old duplicate workbench/bus/deck shortcut layers must not return`);
  await assertCenterClickable(page, aLane, `${label} A NLE channel lane`);
  await aLane.click();
  assert.equal(await aLane.getAttribute('data-selected'), 'true', `${label} A lane should select the authoritative editor`);
}

async function assertMobileNleTimelineReadable(page, label) {
  const groupLocator = page.locator('.scene-project__lane-group').filter({ hasText: label }).first();
  const stackBox = await groupLocator.locator('.scene-project__lane-stack--nle').boundingBox();
  assert.ok(stackBox?.width > 120 && stackBox.height >= 96, `${label} phone NLE track stack should remain visible: ${JSON.stringify(stackBox)}`);
  assert.equal(await groupLocator.locator('.scene-project__device-workbench, .scene-project__device-bus, .scene-project__channel-deck').count(), 0, `${label} phone must not keep retired workbench/bus/deck wrappers`);
  const firstLane = groupLocator.locator('.scene-project__lane').first();
  assert.ok(await firstLane.locator('.scene-project__lane-current').count() >= 1, `${label} phone first channel card should keep a current-value chip`);
  assert.ok(await firstLane.locator('.scene-project__lane-inline-meta').count() >= 1, `${label} phone first channel card should keep semantic waveform/start/loop/countdown metadata`);
  assert.match(
    await firstLane.locator('.scene-project__lane-inline-meta').getAttribute('aria-label') || '',
    /波形[\s\S]*起点[\s\S]*循环[\s\S]*倒计时[\s\S]*叠放/,
    `${label} phone compact header should retain concrete parameters semantically while the canvas owns the visible budget`,
  );
  assert.ok(await firstLane.locator('.scene-project__lane-canvas').count() >= 1, `${label} phone first channel card should keep the timeline canvas`);
  assert.ok(await firstLane.locator('.scene-project__lane-clip').count() >= 1, `${label} phone first channel card should keep a visible clip`);
  assert.match(
    await firstLane.innerText(),
    /(?:A 通道|B 通道|E 强弱|M 震动|游戏短拍|导入波形|动作录制|待证据)[\s\S]*(?:单层|叠\d+|\d+(?:\.\d+)?s|\d+(?:\.\d+)? 秒|%|待证据)/,
    `${label} phone channel visible text should keep track identity, current value and timeline clip recognition without five parameter boxes`,
  );
  await assertCenterClickable(page, firstLane, `${label} phone first NLE lane`);
  assert.equal(await groupLocator.locator('.scene-project__channel-map').count(), 0, `${label} phone must not rely on the old duplicate channel shortcut layer`);
}

async function dragLocatorHorizontally(page, locator, deltaX, label) {
  const box = await locator.boundingBox();
  assert.ok(box, `${label} must have a visible bounding box before drag`);
  const viewport = page.viewportSize() || { width: 1024, height: 768 };
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;
  const targetX = Math.min(Math.max(startX + deltaX, 5), viewport.width - 5);
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(targetX, startY, { steps: 6 });
  await page.mouse.up();
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function dragClipStartToMs(page, clip, lane, targetStartMs, totalMs, label) {
  const clipBox = await clip.boundingBox();
  const laneBox = await lane.boundingBox();
  assert.ok(clipBox, `${label} clip must have a visible bounding box before target-time drag`);
  assert.ok(laneBox, `${label} lane must have a visible bounding box before target-time drag`);
  const currentStartMs = Number(await clip.getAttribute('data-start-ms')) || 0;
  const activeMs = Math.max(1, Number(await clip.getAttribute('data-active-ms')) || 1);
  const layout = await clip.evaluate((element) => {
    const inlineLeft = Number.parseFloat(element.style.left || '');
    const inlineWidth = Number.parseFloat(element.style.width || '');
    return {
      leftPercent: Number.isFinite(inlineLeft) ? inlineLeft : 0,
      widthPercent: Number.isFinite(inlineWidth) ? inlineWidth : 0,
    };
  });
  const totalFromLeft = currentStartMs > 0 && layout.leftPercent > 0
    ? currentStartMs / (layout.leftPercent / 100)
    : 0;
  const totalFromWidth = layout.widthPercent > 0
    ? activeMs / (layout.widthPercent / 100)
    : 0;
  const inferredTotalMs = Math.max(totalFromLeft, totalFromWidth);
  const dragTotalMs = Number.isFinite(inferredTotalMs) && inferredTotalMs > 1
    ? inferredTotalMs
    : Math.max(1, totalFromLeft, totalFromWidth, Number(totalMs) || 0, currentStartMs + activeMs, activeMs);
  const deltaX = ((Number(targetStartMs) - currentStartMs) / dragTotalMs) * laneBox.width;
  const startX = clipBox.x + clipBox.width / 2;
  const startY = clipBox.y + clipBox.height / 2;
  const viewport = page.viewportSize() || { width: 1024, height: 768 };
  const targetX = Math.min(Math.max(startX + deltaX, 5), viewport.width - 5);
  const hitBefore = await page.evaluate(({ x, y }) => {
    const stack = document.elementsFromPoint(x, y).slice(0, 8).map((element) => (
      `${element.tagName.toLowerCase()}.${String(element.className || '').replace(/\s+/g, '.')}`
    ));
    return stack;
  }, { x: Math.round(startX), y: Math.round(startY) });
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(targetX, startY, { steps: 8 });
  await page.mouse.up();
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  const nextStartMs = Number(await clip.getAttribute('data-start-ms')) || 0;
  return {
    currentStartMs,
    nextStartMs,
    targetStartMs: Number(targetStartMs) || 0,
    activeMs,
    layout,
    dragTotalMs,
    deltaX,
    startX,
    targetX,
    laneWidth: laneBox.width,
    hitBefore,
  };
}

async function dragClipToMagneticStart(page, clip, lane, label) {
  const clipBox = await clip.boundingBox();
  const laneBox = await lane.boundingBox();
  assert.ok(clipBox, `${label} clip must have a visible bounding box before magnetic drag`);
  assert.ok(laneBox, `${label} lane must have a visible bounding box before magnetic drag`);
  const startX = clipBox.x + clipBox.width / 2;
  const startY = clipBox.y + clipBox.height / 2;
  const targetX = laneBox.x + 8;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(Math.min(Math.max(targetX, laneBox.x + 6), laneBox.x + laneBox.width - 6), startY, { steps: 5 });
  await page.waitForFunction(() => document.querySelector('.scene-project__lane[data-snap-state="magnetic"] .scene-project__snap-guide'));
  const snapText = await page.locator('.scene-project__lane[data-snap-state="magnetic"] .scene-project__snap-guide').innerText();
  assert.match(snapText, /吸附[\s\S]*(起点|终点)/, `${label} should expose a magnetic alignment guide while dragging`);
  await page.mouse.up();
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function setRangeValue(page, locator, value, label) {
  await locator.waitFor({ state: 'attached' });
  const actual = await locator.evaluate((element, nextValue) => {
    if (!(element instanceof HTMLInputElement)) throw new Error('range target must be an input element');
    if (element.type !== 'range') throw new Error('range target must be input[type=range]');
    element.value = String(nextValue);
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: String(nextValue) }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
    return element.value;
  }, String(value));
  assert.equal(actual, String(value), `${label} range should accept ${value}`);
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function main() {
  if (cleanupOnly) {
    runCleanupOnly();
    return;
  }
  if (cleanSplitParent) {
    await runCleanSplitMatrix();
    return;
  }
  let backend = null;
  let browser = null;
  try {
    if (!appendOutput) fs.rmSync(outputRoot, { recursive: true, force: true });
    fs.mkdirSync(outputRoot, { recursive: true });
    backend = await launchCurrentWorktreeBackend();
    browser = await chromium.launch({ headless: true, args: chromiumLaunchArgs() });
    const page = await browser.newPage({ viewport: { width: 1024, height: 900 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(`pageerror:${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console:${message.text()}`);
    });
    page.on('response', async (response) => {
      if (!response.url().includes('/api/scene-projects/v2/preview')) return;
      let body = '';
      try {
        body = await response.text();
      } catch (_) {
        body = '<unreadable>';
      }
      scenePreviewResponses.push({
        status: response.status(),
        url: response.url().replace(baseUrl, ''),
        body: body.slice(0, 600),
      });
      if (scenePreviewResponses.length > 12) scenePreviewResponses.shift();
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await page.goto(`${baseUrl}/?view=workspace&source=library`, { waitUntil: 'domcontentloaded' });
    await page.evaluate((keys) => {
      for (const key of keys) localStorage.removeItem(key);
    }, [materialRecordsStorageKey, projectVersionStorageKey]);
    const seededDuplicateShapes = Boolean(backend);
    if (seededDuplicateShapes) await seedDuplicateShapeWaveforms(page);
    if (shouldRunMatrix) {
      for (const width of widths) {
        const height = width <= 420 ? 812 : width <= 768 ? 900 : 960;
        progress(`viewport ${width}x${height}`);
        await setSettledViewport(page, width, height);
        for (const theme of themes) {
          progress(`theme ${theme} @ ${width}px`);
          await page.goto(`${baseUrl}/?view=workspace&source=library`, { waitUntil: 'domcontentloaded' });
          await page.locator('[data-testid="waveform-workspace"]').waitFor();
          await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
          await assertTabletStatusRailCompact(page, width, theme);
          await assertMobileStatusRailCompact(page, width, theme);
          for (const source of sources) {
          progress(`source ${source} @ ${width}px ${theme}`);
          const labels = {
            library: /波形库/,
            dglab: /导入文件/,
            ycy: /录制动作/,
          };
          await page.locator('.scene-project__source-adapters').getByRole('button', { name: labels[source] }).click();
          const editorSelector = source === 'library' ? '.wave-studio' : source === 'ycy' ? '.ycy-replay:not(.dglab-replay)' : '.dglab-replay';
          await page.locator(`[data-testid="waveform-workspace"] ${editorSelector}`).waitFor();
          await assertEmbeddedSourceIntakeOnly(page, source);
          if (source === 'dglab') {
            assert.equal(await page.locator('.dglab-replay__engineering').getAttribute('open'), null, 'file engineering detail must start collapsed');
            assert.match(await page.locator('.dglab-replay__preview').innerText(), /还没有选择文件[\s\S]*等待波形/);
            const materialShelfText = await page.locator('.scene-project__material-shelf').innerText();
            assert.match(materialShelfText, /导入入口/);
            if (width > 480) assert.match(materialShelfText, /当前时间线继续使用波形库/);
            assert.match(await page.locator('.scene-project__timeline').innerText(), /DG-Lab V[34] #1[\s\S]*YCY EMS V[12] #1/);
          }
          if (source === 'ycy') {
            const materialShelfText = await page.locator('.scene-project__material-shelf').innerText();
            assert.match(materialShelfText, /录制入口/);
            if (width > 480) assert.match(materialShelfText, /当前时间线继续使用波形库/);
            assert.match(await page.locator('.scene-project__timeline').innerText(), /DG-Lab V[34] #1[\s\S]*YCY EMS V[12] #1/);
          }
          await page.locator('.waveform-workspace__source-panel').evaluate((element) => { element.open = false; });
          await assertWaveformSpaceBudget(page, width, theme, source);
          if (source === 'library' && shouldRunDeepWorkspaceInteraction(width, theme, source)) {
            progress(`library interactions @ ${width}px ${theme}`);
            const templatePanel = page.locator('.scene-project__templates');
            const templateSummaryText = await templatePanel.locator(':scope > summary').innerText();
            assert.match(templateSummaryText, /推荐工程[\s\S]*\d+\s*个[\s\S]*(?:可拆|已套用)/);
            assert.doesNotMatch(templateSummaryText, /三设备错峰|不是黑盒播放|E 电输出默认等证据/, 'collapsed template helper must be a compact summary, not a visible card board');
            assert.equal(await templatePanel.getAttribute('open'), null, 'recommended projects must start closed so the timeline owns the first task surface');
            await templatePanel.evaluate((element) => { element.open = true; });
            const templatePanelText = await templatePanel.innerText();
            assert.match(templatePanelText, /推荐工程[\s\S]*三设备错峰/);
            assert.doesNotMatch(templatePanelText, /不是黑盒播放[\s\S]*E 电输出默认等证据/, 'expanded template rail must still avoid long lesson copy bloat');
            const triDeviceTemplate = templatePanel.getByRole('button', { name: /三设备错峰[\s\S]*不是黑盒播放/ });
            await assertCenterClickable(page, triDeviceTemplate, 'transparent waveform project template');
            const preTemplateTrackText = await page.locator('.scene-project__command-track').innerText();
            const preTemplateStatsText = await page.locator('.scene-project__command-stats').innerText();
            const timelineToolbar = page.locator('.scene-project__timeline-toolbar');
            const historyDock = timelineToolbar.locator('.scene-project__history-dock');
            const historyMessage = async () => await historyDock.locator('.scene-project__history-live').getAttribute('aria-label') || '';
            assert.equal(await page.locator('.scene-project__history-drawer, .scene-project__history-page, .scene-project__history-manager, .scene-project__history-board').count(), 0, 'workspace history must stay in the timeline toolbar, not become another manager surface');
            assert.equal(await page.locator('.scene-project__command-hero .scene-project__history-dock, .scene-project__command-hero .scene-project__timeline-toolbar').count(), 0, 'command hero must not own the timeline undo/history toolbar');
            const freshTimelineToolbarText = await visibleText(timelineToolbar);
            assert.match(freshTimelineToolbarText, /(?:未修改|还没有修改)[\s\S]*撤销[\s\S]*重做/, 'fresh timeline toolbar should explain there is no reversible edit yet');
            assert.match(freshTimelineToolbarText, /保存版本/, 'fresh timeline toolbar should expose the real local project version affordance');
            assert.doesNotMatch(freshTimelineToolbarText, /版本待接|SaveOff/, 'timeline toolbar must not expose the retired fake version placeholder');
            assert.equal(await historyDock.getByRole('button', { name: /没有可撤销操作/ }).isDisabled(), true, 'undo starts disabled before any workspace edit');
            assert.equal(await historyDock.getByRole('button', { name: /没有可重做操作/ }).isDisabled(), true, 'redo starts disabled before any workspace edit');
            await triDeviceTemplate.click();
            await page.waitForFunction(() => document.querySelector('.scene-project__history-live')?.getAttribute('aria-label')?.includes('刚刚：套用 三设备错峰'));
            assert.match(await historyMessage(), /刚刚：套用 三设备错峰/, 'template application should preserve the full recent-action meaning for assistive tech');
            assert.match(await historyDock.innerText(), /刚 套模板[\s\S]*撤销[\s\S]*重做/, 'template application should create compact visible recent-action feedback');
            assert.equal(await historyDock.getByRole('button', { name: /撤销 套用 三设备错峰/ }).isEnabled(), true, 'template application should enable undo');
            assert.equal(await historyDock.getByRole('button', { name: /没有可重做操作/ }).isDisabled(), true, 'new edit should clear redo');
            assert.equal(await triDeviceTemplate.getAttribute('data-active'), 'true', `${width}px ${theme} template card should show active state`);
            await clickVerified(page, historyDock.getByRole('button', { name: /撤销 套用 三设备错峰/ }), 'workspace history undo');
            await page.waitForFunction(() => document.querySelector('.scene-project__history-live')?.getAttribute('aria-label')?.includes('已撤销：套用 三设备错峰'));
            assert.match(await historyMessage(), /已撤销：套用 三设备错峰/, 'undo should preserve the full reverted-action meaning for assistive tech');
            assert.equal(await triDeviceTemplate.getAttribute('data-active'), 'false', `${width}px ${theme} undo should clear the active template state`);
            assert.equal(await page.locator('.scene-project__command-track').innerText(), preTemplateTrackText, `${width}px ${theme} undo should restore the pre-template selected track`);
            assert.equal(await page.locator('.scene-project__command-stats').innerText(), preTemplateStatsText, `${width}px ${theme} undo should restore the pre-template summary stats`);
            assert.equal(await historyDock.getByRole('button', { name: /重做 套用 三设备错峰/ }).isEnabled(), true, 'undo should enable redo for the same template edit');
            await clickVerified(page, historyDock.getByRole('button', { name: /重做 套用 三设备错峰/ }), 'workspace history redo');
            await page.waitForFunction(() => document.querySelector('.scene-project__history-live')?.getAttribute('aria-label')?.includes('已重做：套用 三设备错峰'));
            assert.match(await historyMessage(), /已重做：套用 三设备错峰/, 'redo should preserve the full replayed-action meaning for assistive tech');
            assert.match(await historyDock.innerText(), /重 套模板[\s\S]*撤销[\s\S]*重做/, 'redo should keep visible history compact instead of forcing long log text');
            assert.equal(await triDeviceTemplate.getAttribute('data-active'), 'true', `${width}px ${theme} redo should restore the active template state`);
            assert.equal(await historyDock.getByRole('button', { name: /没有可重做操作/ }).isDisabled(), true, 'redo should be empty immediately after replaying the template edit');
            const templatedCommand = page.locator('.scene-project__command-hero');
            const templatedCommandText = await templatedCommand.innerText();
            assert.equal(await page.locator('.scene-project__transport-pills, .scene-project__transport').count(), 0, 'old duplicate transport/pills strip must not return');
            assert.match(templatedCommandText, /正在编辑[\s\S]*YCY EMS V2 #1 · B 通道/);
            assert.match(templatedCommandText, /小念[\s\S]*波形[\s\S]*游戏短拍[\s\S]*设备[\s\S]*3 实例[\s\S]*轨道[\s\S]*5 启用[\s\S]*倒计时[\s\S]*24 秒/);
            assert.match(templatedCommandText, /小念[\s\S]*(可继续|需要修复|正在检查|检查中)[\s\S]*下一步/);
            const templatedTimelineText = await page.locator('.scene-project__timeline').innerText();
            assert.match(templatedTimelineText, /DG-Lab V4 #1[\s\S]*A 通道[\s\S]*B 通道/);
            assert.match(templatedTimelineText, /YCY EMS V2 #1[\s\S]*A 通道[\s\S]*B 通道/);
            assert.match(templatedTimelineText, /CUNZHI01 V1 #1[\s\S]*M 震动/);
            assert.match(templatedTimelineText, /B 通道[\s\S]*(?:2s|2 秒) × 5[\s\S]*1s-11s[\s\S]*2s×5/);
            await clickCompatibilityCheck(page, `${width}px ${theme} library`);
            await page.locator('.scene-project__result').waitFor();
            const resultText = await page.locator('.scene-project__result').innerText();
            assert.match(resultText, /DG-Lab V[34] 电击主机/);
            assert.match(resultText, /YCY EMS V[12] 电击主机/);
            assert.match(resultText, /末端归零/);
            const syncText = await page.locator('.scene-project__sync').innerText();
            assert.match(syncText, /兼容[\s\S]*设备实例[\s\S]*输出轨道/);
            assert.match(syncText, /DG-Lab V4 #1[\s\S]*电刺激 A \/ 电刺激 B/);
            const commandText = await page.locator('.scene-project__command-hero').innerText();
            assert.match(commandText, /正在编辑[\s\S]*YCY EMS V2 #1 · B 通道/);
            assert.match(commandText, /波形[\s\S]*游戏短拍[\s\S]*设备[\s\S]*3 实例[\s\S]*轨道[\s\S]*5 启用[\s\S]*倒计时[\s\S]*24 秒/);
            assert.match(commandText, /小念[\s\S]*(可继续|需要修复|正在检查|检查中)[\s\S]*下一步/);
            assert.match(commandText, /检查编排/);
            assert.match(commandText, /问小念/);
            if (width > 480) assert.match(commandText, /补充波形/);
            if (width === 1440 && theme === 'light') {
              await page.getByRole('button', { name: /问小念/ }).click();
              await page.locator('[data-testid="companion-view"]').waitFor();
              const draftText = await page.locator('.companion-compose textarea').inputValue();
              assert.match(draftText, /当前波形工作台/);
              assert.match(draftText, /当前轨道：YCY EMS V2 #1 · B 通道/);
              assert.match(draftText, /当前波形：游戏短拍/);
              assert.match(draftText, /设备：3 个实例/);
              assert.match(draftText, /不要直接控制任何设备/);
              const handoff = page.locator('.companion-compose__handoff');
              const handoffText = await handoff.innerText();
              assert.match(handoffText, /来自工作区/);
              assert.match(handoffText, /YCY EMS V2 #1 · B 通道/);
              assert.match(handoffText, /游戏短拍/);
              assert.match(handoffText, /3 设备/);
              assert.match(handoffText, /24 秒/);
              assert.match(handoffText, /继续微调/);
              assert.equal(await page.locator('.companion-message[data-pending="true"]').count(), 0, 'workspace handoff must fill a draft, not auto-send chat');
              await page.getByRole('button', { name: '只保留文字' }).click();
              await handoff.waitFor({ state: 'detached' });
              assert.match(await page.locator('.companion-compose textarea').inputValue(), /当前波形工作台/);
              await page.locator('.app-header__nav button').filter({ hasText: '工作区' }).click();
              await page.locator('[data-testid="waveform-workspace"]').waitFor();
              await page.getByRole('button', { name: /问小念/ }).click();
              await page.locator('[data-testid="companion-view"]').waitFor();
              await page.locator('.companion-compose__handoff').getByRole('button', { name: /定位轨道/ }).click();
              await page.locator('[data-testid="waveform-workspace"]').waitFor();
              await page.waitForFunction(() => document.querySelector('.scene-project__command-track')?.textContent?.includes('YCY EMS V2 #1 · B 通道'));
              assert.equal(
                await page.locator('.scene-project__lane[data-track-key][data-selected="true"]').filter({ hasText: 'B 通道' }).count(),
                1,
                'workspace return should reselect the exact carried track',
              );
              await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
            }
            const boardText = await page.locator('.scene-project__board').innerText();
            assert.match(boardText, /时间线[\s\S]*DG-Lab V4 #1[\s\S]*A 通道[\s\S]*B 通道[\s\S]*YCY EMS V2 #1[\s\S]*CUNZHI01 V1 #1/);
            assert.doesNotMatch(boardText, /先确定设备，再在同一张时间线里分配波形、循环、起点和倒计时。/);
            assert.doesNotMatch(boardText, /联动编队|设备编队/);
            assert.equal(await page.locator('.scene-project__device-board, .scene-project__device-card, .scene-project__track-chip, .scene-project__device-library').count(), 0, 'old duplicate device board/library must not return');
            const firstGroupHeadText = await page.locator('.scene-project__lane-group-head').first().innerText();
            if (width > 480) assert.match(firstGroupHeadText, /19\.5 秒[\s\S]*2 启用[\s\S]*2 轨/);
            else assert.match(firstGroupHeadText, /DG-Lab V[34] #1/);
            const fleetStripText = await page.locator('.scene-project__fleet-strip').innerText();
            assert.match(fleetStripText, /DG-Lab 电击主机[\s\S]*YCY\/Yokonex EMS[\s\S]*CUNZHI01[\s\S]*YCY 飞机杯[\s\S]*YCY 灌肠机/);
            assert.doesNotMatch(fleetStripText, /素材|三设备错峰|热门工程|推荐工程|设备族/);
            await assertCenterClickable(page, page.getByLabel(/增加YCY EMS V2 数量/), 'fleet strip YCY EMS add');
            const materialShelfText = await page.locator('.scene-project__material-shelf').innerText();
            assert.match(materialShelfText, /波形池[\s\S]*(游戏短拍|导入文件|录制动作)/);
            assert.match(materialShelfText, /拖到(?:某条)?时间线|拖到电刺激轨|拖到轨道|可拖/);
            assert.doesNotMatch(materialShelfText, /铺到轨道|可铺/);
            assert.match(materialShelfText, /波形库[\s\S]*导入文件[\s\S]*录制动作/);
            assert.equal(await page.locator('.scene-project__material-dock, .sample-gallery, .concept-poster, .standalone-sample').count(), 0, 'material salvage must not create standalone gallery/sample surfaces');
            const miniMaterialCards = page.locator('.scene-project__material-mini-card');
            assert.ok(await miniMaterialCards.count() >= 2, 'default waveform pool should show multiple mini material cards, not just a count');
            const firstMiniMaterialText = await miniMaterialCards.first().innerText();
            assert.match(firstMiniMaterialText, /体感[\s\S]*\d+(?:\.\d+)?s[\s\S]*(?:点|无波形|高密|高密度|可编辑|轻量)/, 'mini waveform cards must preserve body-feel, duration and quality/sample parameters while collapsed');
            assert.ok(await miniMaterialCards.first().locator('.scene-project__material-mini-wave i').count() >= 10, 'collapsed mini material cards need waveform thumbnail bars');
            if (seededDuplicateShapes) {
              const duplicateShapeCards = page.locator('.scene-project__material-mini-item[data-duplicate="true"]');
              assert.ok(await duplicateShapeCards.count() >= 2, 'same-shape imported waveforms should stay as compact cards with duplicate hints');
              assert.match(await duplicateShapeCards.first().innerText(), /同形\s*2/, 'duplicate hint must stay on the mini waveform card, not in a detached gallery');
            }
            const firstMiniMaterialCard = miniMaterialCards.first();
            await firstMiniMaterialCard.hover();
            assert.equal(await firstMiniMaterialCard.getAttribute('data-preview'), 'true', 'hovering a material mini card should start output-free preview in place');
            assert.equal(await firstMiniMaterialCard.getAttribute('data-preview-intent'), 'hover', 'hover preview should record its interaction source');
            assert.match(await firstMiniMaterialCard.innerText(), /预览\s*·\s*不输出/, 'previewed material card should show an in-card output-free note');
            assert.match(await firstMiniMaterialCard.getAttribute('aria-label'), /当前正在不输出设备预览/, 'natural hover preview should keep the output-free state on the previewed card without stealing the shelf status');
            await page.locator('.scene-project__source-adapters button').first().hover();
            assert.notEqual(await firstMiniMaterialCard.getAttribute('data-preview'), 'true', 'material hover preview should clear when pointer leaves the card');
            await firstMiniMaterialCard.focus();
            assert.equal(await firstMiniMaterialCard.getAttribute('data-preview'), 'true', 'keyboard focus should start the same output-free material preview');
            assert.equal(await firstMiniMaterialCard.getAttribute('data-preview-intent'), 'focus', 'focus preview should record its interaction source');
            assert.match(await firstMiniMaterialCard.getAttribute('aria-label'), /当前正在不输出设备预览/, 'keyboard focus preview should keep the output-free state on the previewed card');
            await page.keyboard.press('Escape');
            assert.notEqual(await firstMiniMaterialCard.getAttribute('data-preview'), 'true', 'Escape should clear keyboard material preview without changing selection');
            await firstMiniMaterialCard.dispatchEvent('pointerdown', { pointerId: 41, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1 });
            assert.equal(await firstMiniMaterialCard.getAttribute('data-preview'), 'true', 'touch-style press should preview without requiring hover');
            assert.equal(await firstMiniMaterialCard.getAttribute('data-preview-intent'), 'press', 'press preview should record its interaction source');
            await firstMiniMaterialCard.dispatchEvent('pointerup', { pointerId: 41, pointerType: 'touch', isPrimary: true, button: 0, buttons: 0 });
            assert.notEqual(await firstMiniMaterialCard.getAttribute('data-preview'), 'true', 'touch-style release should clear the transient preview');
            assert.equal(await page.locator('.scene-project__material-drawer, .scene-project__material-chip, .scene-project__material-check, .scene-project__material-detail-card').count(), 0, 'old drawer/gallery material pool must not return');
            const materialExpand = page.locator('.scene-project__material-expand');
            await assertCenterClickable(page, materialExpand, 'expand waveform pool in place');
            assert.equal(await materialExpand.getAttribute('aria-expanded'), 'false', 'waveform pool should stay compact by default');
            await materialExpand.click();
            assert.equal(await materialExpand.getAttribute('aria-expanded'), 'true', 'expanding waveform pool should happen in place');
            assert.equal(await page.locator('.scene-project__material-mini-rail').getAttribute('data-expanded'), 'true', 'expanded waveform pool should reuse the mini-card rail, not create a separate board');
            assert.ok(await page.locator('.scene-project__material-mini-item').count() >= 2, 'expanded waveform pool should show selectable material mini cards');
            assert.ok(await page.locator('.scene-project__material-mini-wave i').count() >= 10, 'expanded mini material cards need waveform thumbnail bars');
            assert.equal(await page.locator('.scene-project__material-tools').count(), 0, 'expanded waveform pool must not show the old separate multi-select toolbar before the user selects cards');
            assert.equal(await page.locator('.scene-project__material-batch-actions').count(), 0, 'expanded waveform pool must not show batch actions before the user selects cards');
            if (width > 480) assert.match(await page.locator('.scene-project__lane-group-head').first().innerText(), /DG-Lab V[34] #1[\s\S]*2 轨/);
            const selectedMaterialChip = page.locator('.scene-project__material-mini-item[data-state="selected"]').first();
            await assertCenterClickable(page, selectedMaterialChip.locator('.scene-project__material-mini-card'), 'selected material mini card');
            const selectedMaterialText = await selectedMaterialChip.evaluate((element) => element.textContent || '');
            assert.match(selectedMaterialText, /体感[\s\S]*\d+(?:\.\d+)?s[\s\S]*(?:点|无波形|高密|高密度|可编辑|轻量)/, 'selected waveform card needs body-feel, duration and quality metadata');
            assert.ok(await selectedMaterialChip.locator('.scene-project__material-grip').count() >= 1, 'material mini cards need direct drag reorder affordance');
            const materialGrip = selectedMaterialChip.locator('.scene-project__material-grip');
            assert.match(await materialGrip.getAttribute('aria-label'), /拖动[\s\S]*调整波形顺序/, 'material reorder needs an accessible direct-manipulation label');
            assert.equal(await page.locator('.scene-project__material-controls').count(), 0, 'material management must not expose old per-card button rows');
            if (width > 480) {
              const reorderTarget = page.locator('.scene-project__material-mini-item[data-state="available"]').first();
              assert.ok(await reorderTarget.count(), 'desktop material shelf needs another visible card to drop onto');
              const gripBox = await selectedMaterialChip.locator('.scene-project__material-grip').boundingBox();
              const targetBox = await reorderTarget.boundingBox();
              assert.ok(gripBox && targetBox, 'material drag reorder needs visible source grip and target card');
              await page.mouse.move(gripBox.x + gripBox.width / 2, gripBox.y + gripBox.height / 2);
              await page.mouse.down();
              await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 6 });
              await page.mouse.up();
              assert.match(await page.locator('.scene-project__material-shelf').innerText(), /已调整顺序/, 'material shelf should confirm direct drag reorder on the production card');
            }
            const selectableMaterials = page.locator('.scene-project__material-mini-item').filter({ has: page.locator('.scene-project__material-mini-card[draggable="true"]') });
            assert.ok(await selectableMaterials.count() >= 2, 'direct timeline drop needs at least two selectable mini-card waveforms');
            const firstTimelineMaterial = selectableMaterials.nth(0);
            const secondTimelineMaterial = selectableMaterials.nth(1);
            await clickVerified(page, firstTimelineMaterial.locator('.scene-project__material-mini-card'), 'first timeline material card selection');
            await clickVerified(page, secondTimelineMaterial.locator('.scene-project__material-mini-card'), 'second timeline material card selection');
            assert.equal(await firstTimelineMaterial.getAttribute('data-batch-selected'), 'true', 'clicking a material card should select it for multi-card drag');
            assert.equal(await secondTimelineMaterial.getAttribute('data-batch-selected'), 'true', 'clicking another material card should extend multi-card drag selection');
            const materialBatchActions = page.locator('.scene-project__material-batch-actions');
            const materialBatchActionsText = await materialBatchActions.innerText();
            if (width > 480) {
              assert.match(materialBatchActionsText, /选\s+\d+[\s\S]*(?:拖到|可拖)[\s\S]*预览[\s\S]*移出[\s\S]*清空/, 'expanded pool should expose compact in-place selected-waveform actions without a separate row or lay button');
            } else {
              assert.match(materialBatchActionsText, /预览[\s\S]*移出[\s\S]*清空/, 'expanded phone pool should keep compact selected-waveform actions visible in the source slot');
            }
            const selectedBatchLabels = (await page.locator('.scene-project__material-mini-item[data-batch-selected="true"] .scene-project__material-mini-copy strong').allTextContents()).map((text) => text.trim()).filter(Boolean);
            assert.ok(selectedBatchLabels.length >= 2, 'multi-card timeline drag should carry at least two selected waveform labels');
            const targetLane = page.locator('.scene-project__lane[data-track-key]').filter({ hasText: 'A 通道' }).first();
            const targetLaneCanvas = targetLane.locator('.scene-project__lane-canvas');
            const targetTrackKey = await targetLane.getAttribute('data-track-key');
            assert.ok(targetTrackKey, 'direct waveform drop target lane should expose a stable track key');
            const waitForTargetLaneClipCount = async (expected, label) => {
              await page.waitForFunction(({ trackKey, expectedCount }) => {
                const lane = Array.from(document.querySelectorAll('.scene-project__lane[data-track-key]'))
                  .find((element) => element.getAttribute('data-track-key') === trackKey);
                return lane && lane.querySelectorAll('.scene-project__lane-clip').length === expectedCount;
              }, { trackKey: targetTrackKey, expectedCount: expected }, { timeout: 5000 });
              const actual = await targetLane.locator('.scene-project__lane-clip').count();
              assert.equal(actual, expected, `${label} should leave ${expected} clips on the selected lane`);
              return actual;
            };
            const clipCountBeforeDrop = await targetLane.locator('.scene-project__lane-clip').count();
            await assertCenterClickable(page, targetLaneCanvas, 'direct waveform drop target lane');
            progress(`drag material to timeline @ ${width}px ${theme}`);
            await dragMaterialCardToTimeline(page, firstTimelineMaterial.locator('.scene-project__material-mini-card'), targetLaneCanvas, 'direct waveform drop');
            progress(`drag material completed @ ${width}px ${theme}`);
            const afterLayText = await page.locator('.scene-project__material-shelf').innerText();
            assert.match(afterLayText, /已加入\s+\d+\s+段/, `direct multi-select drag should report concrete added clips, not vague track laying; shelf=${afterLayText.slice(0, 500)}`);
            const clipCountAfterDrop = await targetLane.locator('.scene-project__lane-clip').count();
            assert.ok(clipCountAfterDrop >= clipCountBeforeDrop + 2, `dropping two selected waveforms should append multiple clips to the same lane: ${clipCountBeforeDrop} -> ${clipCountAfterDrop}`);
            const addedStartValues = await targetLane.locator('.scene-project__lane-clip').evaluateAll((clips, beforeCount) => (
              clips.slice(beforeCount).map((clip) => clip.getAttribute('data-start-ms') || '')
            ), clipCountBeforeDrop);
            assert.ok(addedStartValues.length >= 2, `direct multi-card drop should expose start metadata for added clips: ${JSON.stringify(addedStartValues)}`);
            assert.equal(new Set(addedStartValues.slice(0, 2)).size, 1, `selected waveform cards dropped together should keep the same chosen start instead of auto-avoiding overlap: ${JSON.stringify(addedStartValues)}`);
            assert.equal(await targetLane.getAttribute('data-overlap'), 'true', 'same-start multi-card drop should mark the lane as visibly overlapped/stacked');
            assert.ok(Number(await targetLane.getAttribute('data-overlap-count')) >= 1, 'same-start stacked lane must expose overlap count metadata');
            assert.ok(Number(await targetLane.getAttribute('data-stack-depth')) >= 2, 'same-start stacked lane must expose stack depth metadata');
            assert.ok(Number(await targetLane.getAttribute('data-clip-rows')) >= 2, 'timeline lane must expose multiple clip rows for stacked same-lane clips');
            const laneWaveform = targetLane.locator('.scene-project__lane-waveform-line');
            assert.equal(await laneWaveform.count(), 1, 'electrical lane needs one aggregate waveform line tied to the timeline canvas');
            assert.ok(Number(await laneWaveform.getAttribute('data-rendered-clips')) >= 2, 'aggregate waveform must render from all same-lane clips, not only the first clip');
            const aggregatePoints = String(await laneWaveform.getAttribute('points') || '').trim().split(/\s+/).filter(Boolean);
            assert.ok(aggregatePoints.length >= 24, `aggregate waveform needs enough points for multi-clip timeline recognition: ${aggregatePoints.length}`);
            const clipWaveformCount = await targetLane.locator('.scene-project__lane-clip .scene-project__clip-waveform polyline').count();
            assert.ok(clipWaveformCount >= clipCountAfterDrop, `each timeline clip should carry its own mini waveform preview: clips=${clipCountAfterDrop}, waveforms=${clipWaveformCount}`);
            const stackBadge = targetLane.locator('.scene-project__lane-stack-badge');
            await stackBadge.waitFor({ state: 'visible' });
            const stackBadgeText = await stackBadge.innerText();
            assert.match(stackBadgeText, /叠放|同起点/, `stacked lane needs compact visible stack copy, not only hidden layout rows: ${stackBadgeText}`);
            assert.match(await stackBadge.getAttribute('aria-label'), /叠放|重叠|覆盖/, 'stack badge aria label should explain overlap/cover semantics');
            const stackInline = targetLane.locator('.scene-project__lane-inline-stack');
            await stackInline.waitFor({ state: 'visible' });
            assert.equal(await stackInline.getAttribute('data-active'), 'true', 'lane header stack current-value pill should mark stacked lanes active');
            assert.match(await stackInline.innerText(), /叠放[\s\S]*(?:同起点|\d+\s*层|\d+\s*段)/, 'lane header stack current-value pill should expose the stack state in the same track context');
            assert.match(await stackInline.getAttribute('aria-label'), /叠放|重叠|覆盖/, 'lane header stack current-value pill aria should explain overlap/cover semantics');
            if (selectedBatchLabels.length > 1) {
              const activeLaneText = await targetLane.innerText();
              assert.match(activeLaneText, /段波形|2 段|3 段/, 'same target lane should summarize multiple clips after direct drag');
              assert.match(activeLaneText, new RegExp(escapeRegExp(selectedBatchLabels[1])), 'second selected material should become visible on the same concrete lane after drag-drop');
            }
            const secondAddedClipIndex = Math.min(clipCountAfterDrop - 1, clipCountBeforeDrop + 1);
            const firstVisibleClipTextBefore = await targetLane.locator('.scene-project__lane-clip').nth(0).innerText();
            const secondAddedClip = targetLane.locator('.scene-project__lane-clip').nth(secondAddedClipIndex);
            await assertCenterClickable(page, secondAddedClip, 'second added timeline clip');
            await clickVerified(page, secondAddedClip, 'second added timeline clip selection');
            progress(`second clip selected @ ${width}px ${theme}`);
            assert.equal(await secondAddedClip.getAttribute('data-selected'), 'true', 'clicking the second added clip should select that exact clip on the timeline');
            assert.ok(Number(await secondAddedClip.getAttribute('data-layout-rows')) >= 1, 'each visible clip should expose the same-lane layout row count');
            assert.ok(Number(await secondAddedClip.getAttribute('data-layout-row')) >= 0, 'each visible clip should expose its visual row inside the lane');
            assert.ok(Number(await secondAddedClip.getAttribute('data-stack-depth')) >= 2, 'stacked clip should carry the visible lane stack depth');
            assert.ok(Number(await secondAddedClip.getAttribute('data-overlap-count')) >= 1, 'stacked clip should carry overlap count metadata');
            assert.match(await secondAddedClip.getAttribute('aria-label'), /叠放|重叠|覆盖/, 'stacked clip accessible name should explain overlap/cover context');
            assert.ok(await secondAddedClip.locator('.scene-project__clip-waveform polyline').count() >= 1, 'the selected second clip should show its own waveform shape inside the clip body');
            assert.ok(String(await secondAddedClip.locator('.scene-project__clip-waveform polyline').getAttribute('points') || '').trim().length > 0, 'selected clip mini waveform needs real SVG points');
            const secondClipRhythmTicks = await secondAddedClip.locator('.scene-project__clip-rhythm i').count();
            assert.ok(secondClipRhythmTicks >= 1, `selected second clip should show object-local rhythm/loop ticks: ${secondClipRhythmTicks}`);
            assert.ok(await secondAddedClip.locator('.scene-project__clip-rhythm i[data-kind="edge"]').count() >= 2, 'selected second clip should show start/end boundaries, not only waveform decoration');
            assert.match(await secondAddedClip.getAttribute('aria-label'), /起止[\s\S]*每圈[\s\S]*循环/, 'selected second clip accessible name should include start/end, loop span and loop count');
            const secondClipVisibleRhythm = await secondAddedClip.locator('.scene-project__clip-content em').innerText();
            assert.match(secondClipVisibleRhythm, /\d+(?:\.\d+)?s-\d+(?:\.\d+)?s[\s\S]*(?:\d+(?:\.\d+)?s×\d+|1圈)/, 'timeline clip body should show a compact visible rhythm label');
            assert.doesNotMatch(secondClipVisibleRhythm, /每圈|循环/, 'timeline clip body must not carry the full semantic rhythm sentence that caused clipping');
            const selectedClipEditor = page.locator('.scene-project__track-editor').first();
            assert.match(await selectedClipEditor.innerText(), new RegExp(`片段\\s+${secondAddedClipIndex + 1}/${clipCountAfterDrop}`), 'inspector should identify the selected clip, not only the first clip');
            const selectedObjectLens = selectedClipEditor.locator('.scene-project__selected-object-lens');
            assert.equal(await selectedObjectLens.count(), 1, 'inspector should begin with one selected-object lens, not raw form controls');
            assert.equal(await selectedObjectLens.getAttribute('data-layout'), 'selected-object-lens', 'selected-object lens must declare its layout contract');
            const selectedObjectLensText = await selectedObjectLens.innerText();
            assert.match(selectedObjectLensText, new RegExp(`片段\\s+${secondAddedClipIndex + 1}/${clipCountAfterDrop}`), 'selected-object lens should mirror the clicked second clip');
            assert.match(selectedObjectLensText, /起点[\s\S]*片段[\s\S]*循环[\s\S]*轨道/, 'selected-object lens should show start, duration, loop and track span before controls');
            assert.match(selectedObjectLensText, /起止[\s\S]*每圈[\s\S]*循环/, 'selected-object lens should mirror rhythm/loop span in human timeline language');
            assert.match(selectedObjectLensText, new RegExp(escapeRegExp(selectedBatchLabels[1])), 'selected-object lens should name the selected waveform material');
            assert.ok(await selectedObjectLens.locator('.scene-project__object-wave polyline').count() >= 1, 'selected-object lens needs its own waveform miniature');
            assert.ok(String(await selectedObjectLens.locator('.scene-project__object-wave polyline').getAttribute('points') || '').trim().length > 0, 'selected-object lens waveform must have real SVG points');
            assert.match(await selectedObjectLens.locator('.scene-project__object-rhythm').innerText(), /起止[\s\S]*每圈[\s\S]*循环/, 'selected-object rhythm line should be a compact same-object summary');
            const clipSourceControl = selectedClipEditor.locator('.scene-project__clip-source');
            assert.equal(await clipSourceControl.count(), 1, 'inspector should use one compact current-clip waveform selector instead of sparse waveform buttons');
            assert.doesNotMatch(await clipSourceControl.innerText(), /电刺激波形|选择波形/, 'clip source selector should not expose old professional or panel-style wording');
            assert.ok(await clipSourceControl.locator('select').count(), 'clip source selector should keep waveform replacement available without a button board');
            const selectedClipDurationControl = selectedClipEditor.locator('.scene-project__value-picker').filter({
              has: page.locator('input[aria-label="拖动调整选中轨道片段时长"]'),
            });
            await setRangeValue(page, selectedClipDurationControl.locator('.scene-project__value-range'), '3.5', 'selected second clip duration');
            assert.match(await selectedClipEditor.innerText(), /片段[\s\S]*3\.5 秒/, 'selected-clip inspector should edit the clicked second clip');
            assert.equal(await targetLane.locator('.scene-project__lane-clip').nth(0).innerText(), firstVisibleClipTextBefore, 'editing the selected second clip must not mutate the first visible clip');
            const clipActions = selectedClipEditor.locator('.scene-project__clip-actions');
            assert.equal(await clipActions.count(), 1, 'selected-clip inspector needs one compact object action row');
            assert.match(await clipActions.innerText(), /复制片段[\s\S]*拆分片段[\s\S]*删除片段/, 'clip object actions should stay near the selected clip inspector');
            assert.equal(await page.locator('.scene-project__clip-action-drawer, .scene-project__clip-action-board, .scene-project__clip-action-panel, .scene-project__clip-action-manager').count(), 0, 'clip object actions must not become another drawer or board');
            const clipCountBeforeActions = await targetLane.locator('.scene-project__lane-clip').count();
            await clickVerified(page, clipActions.getByRole('button', { name: '复制片段' }), 'copy selected timeline clip');
            const clipCountAfterCopy = await waitForTargetLaneClipCount(clipCountBeforeActions + 1, 'copy selected clip');
            assert.match(await historyMessage(), /刚刚：[\s\S]*复制片段/, 'copying a clip should enter the shared undo history');
            assert.match(await selectedClipEditor.innerText(), new RegExp(`片段\\s+\\d+/${clipCountAfterCopy}`), 'copy should select the duplicated clip in the same inspector');
            await clickVerified(page, clipActions.getByRole('button', { name: '拆分片段' }), 'split selected timeline clip');
            const clipCountAfterSplit = await waitForTargetLaneClipCount(clipCountAfterCopy + 1, 'split selected clip');
            assert.match(await historyMessage(), /刚刚：[\s\S]*拆分片段/, 'splitting a clip should enter the shared undo history');
            assert.equal(await targetLane.locator('.scene-project__lane-clip[data-selected="true"]').count(), 1, 'split should keep exactly one selected clip on the lane');
            await clickVerified(page, clipActions.getByRole('button', { name: '删除片段' }), 'delete selected timeline clip');
            await waitForTargetLaneClipCount(clipCountAfterSplit - 1, 'delete selected clip');
            assert.match(await historyMessage(), /刚刚：[\s\S]*删除片段/, 'deleting a clip should enter the shared undo history');
            await clickVerified(page, historyDock.getByRole('button', { name: /撤销 .*删除片段/ }), 'undo selected timeline clip delete');
            await waitForTargetLaneClipCount(clipCountAfterSplit, 'undo selected clip delete');
            assert.match(await historyMessage(), /已撤销：[\s\S]*删除片段/, 'undo should restore the deleted clip state through the shared history message');
            const postLayCandidate = page.locator('.scene-project__material-mini-item[data-state="selected"], .scene-project__material-mini-item[data-state="available"]').first();
            await assertCenterClickable(page, postLayCandidate.locator('.scene-project__material-mini-card'), 'post-lay material mini card');
            await clickVerified(page, postLayCandidate.locator('.scene-project__material-mini-card'), 'post-lay material mini card selection');
            assert.equal(await postLayCandidate.getAttribute('data-batch-selected'), 'true', 'expanded pool should allow selecting again after direct timeline drag');
            await clickVerified(page, materialBatchActions.getByRole('button', { name: '预览' }), 'selected material preview action');
            assert.match(await page.locator('.scene-project__material-shelf').innerText(), /正在缩略预览[\s\S]*不输出设备|预览中\s*·\s*不输出/, 'material shelf should announce output-free preview state');
            await clickVerified(page, materialBatchActions.getByRole('button', { name: '移出' }), 'selected material hide action');
            progress(`selected waveform actions verified @ ${width}px ${theme}`);
            const hiddenMaterialText = await page.locator('.scene-project__material-shelf').innerText();
            assert.match(hiddenMaterialText, /隐藏|已移出当前工作台/, 'material hide should be workbench-local and visible');
            assert.match(hiddenMaterialText, /恢复隐藏|源波形保留/, 'waveform hide must provide a restore path without source deletion');
            const restoreMaterialsButton = page.locator('.scene-project__material-restore-all').first();
            await assertCenterClickable(page, restoreMaterialsButton, 'restore hidden material button');
            await restoreMaterialsButton.click();
            assert.ok(await page.locator('.scene-project__material-mini-item[data-state="selected"]').count() >= 1, 'restored material should return to the selectable material shelf');
            await materialExpand.click();
            assert.equal(await materialExpand.getAttribute('aria-expanded'), 'false', 'waveform pool should return to compact mini-card state before first-viewport checks');
            await assertWaveformSpaceBudget(page, width, theme, source);
            const defaultDock = page.locator('.scene-project__default-dock');
            const deckText = await defaultDock.innerText();
            assert.match(await defaultDock.locator('.scene-project__default-head').innerText(), /全局默认[\s\S]*强 88%[\s\S]*速 96%[\s\S]*24 秒/);
            const defaultDockGeometry = await defaultDock.evaluate((element) => {
              const rect = element.getBoundingClientRect();
              return {
                width: Math.round(rect.width),
                height: Math.round(rect.height),
                text: element.textContent?.trim().replace(/\s+/g, ' ').slice(0, 180) || '',
              };
            });
            assert.ok(defaultDockGeometry.height <= (width <= 480 ? 720 : 520), `${width}px ${theme} rhythm/countdown defaults must stay compact and selected-object-secondary: ${JSON.stringify(defaultDockGeometry)}`);
            assert.match(deckText, /强弱[\s\S]*88%/);
            assert.match(deckText, /速度[\s\S]*96%/);
            assert.match(deckText, /循环[\s\S]*3 次/);
            assert.match(deckText, /片段时长[\s\S]*6 秒/);
            assert.match(deckText, /倒计时[\s\S]*24 秒/);
            assert.match(deckText, /翻译[\s\S]*循环/);
            assert.equal(await page.locator('.scene-project__value-stepper button').count(), 0, 'current-value steppers must not expose button-remote controls');
            assert.equal(await page.locator('.scene-project__lane-stepper, .scene-project__lane-current-controls, .scene-project__lane-position-control').count(), 0, 'timeline lanes must not expose retired inline remote controls');
            assert.ok(await page.locator('.scene-project__value-range').count() >= 8, 'current-value controls must provide range scrubbing as the primary visible adjustment');
            assert.ok(await page.locator('.scene-project__track-editor .scene-project__value-range').count() >= 3, 'selected-track inspector must provide range scrubbing for duration, loop and start');
            const strengthControl = defaultDock.locator('.scene-project__value-picker--feel').filter({ hasText: '强弱' }).first();
            assert.equal(await strengthControl.locator('strong').getAttribute('title'), '明显 · 88%');
            const speedControl = defaultDock.locator('.scene-project__value-picker--feel').filter({ hasText: '速度' }).first();
            assert.equal(await speedControl.locator('strong').getAttribute('title'), '平稳 · 96%');
            await setRangeValue(page, strengthControl.locator('.scene-project__value-range'), '118', 'global strength current-value');
            assert.match(await strengthControl.innerText(), /118%/);
            assert.equal(await strengthControl.locator('strong').getAttribute('title'), '推进 · 118%');
            await strengthControl.locator('input[type="number"]').fill('123');
            assert.match(await strengthControl.innerText(), /123%/);
            assert.equal(await strengthControl.locator('strong').getAttribute('title'), '推进 · 123%');
            await strengthControl.locator('.scene-project__preset-drawer').evaluate((element) => { element.open = true; });
            assert.match(await strengthControl.locator('.scene-project__preset-cloud').innerText(), /轻触 · 15%[\s\S]*峰值 · 150%/);
            await strengthControl.getByRole('button', { name: '存当前' }).click();
            assert.match(await strengthControl.locator('.scene-project__preset-cloud').innerText(), /推进 · 123%/);
            await strengthControl.getByRole('button', { name: '移出' }).click();
            assert.doesNotMatch(await strengthControl.locator('.scene-project__preset-cloud').innerText(), /123%/);
            await speedControl.locator('.scene-project__preset-drawer').evaluate((element) => { element.open = true; });
            assert.match(await speedControl.locator('.scene-project__preset-cloud').innerText(), /慢推 · 25%[\s\S]*冲刺 · 200%/);
            await strengthControl.locator('.scene-project__preset-drawer').evaluate((element) => { element.open = false; });
            await speedControl.locator('.scene-project__preset-drawer').evaluate((element) => { element.open = false; });
            assert.match(boardText, /YCY EMS V2 #1[\s\S]*B 通道[\s\S]*游戏短拍[\s\S]*1s-11s[\s\S]*2s×5/);
            assert.match(boardText, /YCY EMS V2 #1[\s\S]*B 通道[\s\S]*起点 1 秒 · 2 秒 × 5/);
            const dglabGroup = page.locator('.scene-project__lane-group').filter({ hasText: 'DG-Lab V4 #1' });
            const ycyBGroup = page.locator('.scene-project__lane-group').filter({ hasText: 'YCY EMS V2 #1' });
            if (width >= 1024) {
              await assertSiblingChannelsShareNleTimeline(page, dglabGroup, `${width}px ${theme} DG-Lab V4 #1`);
              await assertSiblingChannelsShareNleTimeline(page, ycyBGroup, `${width}px ${theme} YCY EMS V2 #1`);
            }
            if (width <= 375) {
              await assertMobileNleTimelineReadable(page, 'DG-Lab V4 #1');
              await assertMobileNleTimelineReadable(page, 'YCY EMS V2 #1');
            }
            const ycyBLane = ycyBGroup.locator('.scene-project__lane').filter({ hasText: 'B 通道' });
            await assertCenterClickable(page, ycyBLane, 'YCY EMS B timeline lane');
            await ycyBLane.click();
            const ycyBEditor = page.locator('.scene-project__track-editor').filter({ hasText: 'YCY EMS V2 #1' }).filter({ hasText: 'B 通道' });
            const ycyBDurationControl = ycyBEditor.locator('.scene-project__value-picker').filter({
              has: page.locator('input[aria-label="拖动调整选中轨道片段时长"]'),
            });
            const ycyBLoopControl = ycyBEditor.locator('.scene-project__value-picker').filter({ hasText: '循环' });
            const ycyBStartControl = ycyBEditor.locator('.scene-project__value-picker').filter({ hasText: '起点' });
            await setRangeValue(page, ycyBDurationControl.locator('.scene-project__value-range'), '2.75', 'YCY EMS B inspector duration');
            assert.match(await ycyBDurationControl.innerText(), /片段[\s\S]*2\.75 秒/);
            await ycyBDurationControl.locator('input[type="number"]').fill('2.25');
            await setRangeValue(page, ycyBLoopControl.locator('.scene-project__value-range'), '4', 'YCY EMS B inspector loop count');
            await ycyBLoopControl.locator('input[type="number"]').fill('4');
            await ycyBDurationControl.locator('.scene-project__preset-drawer').evaluate((element) => { element.open = true; });
            await ycyBDurationControl.getByRole('button', { name: '存当前' }).click();
            assert.match(await ycyBDurationControl.locator('.scene-project__preset-cloud').innerText(), /2\.3 秒/);
            await ycyBDurationControl.locator('.scene-project__preset-drawer').evaluate((element) => { element.open = false; });
            await ycyBDurationControl.locator('input[type="number"]').fill('2');
            assert.match(await ycyBEditor.innerText(), /片段[\s\S]*2 秒[\s\S]*循环[\s\S]*4 次/);
            assert.match(await ycyBEditor.innerText(), /片段[\s\S]*2 秒[\s\S]*循环[\s\S]*4 次[\s\S]*当前轨道共 9 秒/);
            const ycyBLaneText = await ycyBLane.innerText();
            assert.match(ycyBLaneText, /B 通道[\s\S]*(?:2s|2 秒)/);
            const ycyBFirstClip = ycyBLane.locator('.scene-project__lane-clip').first();
            await assertCenterClickable(page, ycyBFirstClip, 'YCY EMS B timeline clip');
            assert.equal(await ycyBFirstClip.locator('.scene-project__clip-handle').count(), 2, 'selected timeline clip needs start and end handles');
            const startControlText = await ycyBStartControl.innerText();
            assert.match(startControlText, /起点[\s\S]*1 秒/);
            const startControlHint = await ycyBStartControl.locator('header small').innerText();
            assert.match(startControlHint, /拖片段|拖动片段|拉两端|拖拉片段/);
            await setRangeValue(page, ycyBStartControl.locator('.scene-project__value-range'), '0.75', 'YCY EMS B inspector start offset');
            assert.match(await ycyBEditor.innerText(), /起点 0\.75 秒/);
            await ycyBStartControl.locator('input[type="number"]').fill('0.5');
            assert.match(await ycyBEditor.innerText(), /起点 0\.5 秒/);
            await ycyBStartControl.locator('.scene-project__preset-drawer').evaluate((element) => { element.open = true; });
            assert.match(await ycyBStartControl.innerText(), /起点档[\s\S]*常用起点/);
            assert.doesNotMatch(await ycyBStartControl.innerText(), /片段动作|提前 0\.5s|后移 0\.5s|缩短 0\.5s|拉长 0\.5s/);
            await ycyBStartControl.getByRole('button', { name: '存当前' }).click();
            assert.match(await ycyBStartControl.locator('.scene-project__preset-cloud').innerText(), /500 毫秒|0\.5 秒/);
            await ycyBStartControl.locator('.scene-project__preset-drawer').evaluate((element) => { element.open = false; });
            await assertCenterClickable(page, ycyBFirstClip, 'YCY EMS B timeline clip before body drag');
            if (width > 480) {
              await dragClipToMagneticStart(page, ycyBFirstClip, ycyBLane.locator('.scene-project__lane-canvas'), 'YCY EMS B magnetic start snap');
              assert.match(await ycyBEditor.innerText(), /起点 0 秒/, 'magnetic snapping to the timeline opening should update the selected inspector immediately');
              assert.equal(await ycyBFirstClip.getAttribute('data-start-ms'), '0', 'magnetic snapping should land the clip on an exact timeline anchor');
              assert.match(await historyMessage(), /刚刚：[\s\S]*移动片段/, 'magnetic timeline movement should enter shared undo history');
              await clickVerified(page, historyDock.getByRole('button', { name: /撤销 .*移动片段/ }), 'undo magnetic timeline snap');
              assert.match(await ycyBEditor.innerText(), /起点 0\.5 秒/, 'undo should restore the pre-snap clip start');
              await assertCenterClickable(page, ycyBFirstClip, 'YCY EMS B timeline clip after magnetic undo');
              const bodyDragMetrics = await dragClipStartToMs(page, ycyBFirstClip, ycyBLane.locator('.scene-project__lane-canvas'), 1600, 60_000, 'YCY EMS B timeline clip body drag to 1.6s');
              const bodyDragStartMs = Number(await ycyBFirstClip.getAttribute('data-start-ms')) || 0;
              const bodyDragEditorText = await ycyBEditor.innerText();
              assert.ok(bodyDragStartMs >= 1500, `dragging the clip body should directly change the start on the timeline grid beyond 1.5s; start=${bodyDragStartMs}; metrics=${JSON.stringify(bodyDragMetrics)}; editor=${bodyDragEditorText}`);
              assert.match(bodyDragEditorText, /起点 (?:0\.[6-9]\d*|[1-9]\d*(?:\.\d+)?) 秒/, `dragging the clip body should update the visible start label; start=${bodyDragStartMs}; editor=${bodyDragEditorText}`);
              assert.doesNotMatch(await ycyBEditor.innerText(), /起点 0\.5 秒[\s\S]*当前轨道共 8\.5 秒/);
              await dragLocatorHorizontally(page, ycyBFirstClip.locator('.scene-project__clip-handle[data-edge="end"]'), 56, 'YCY EMS B timeline end handle drag');
              assert.match(await ycyBEditor.innerText(), /(?:2\.[1-9]\d*|3(?:\.\d+)?) 秒 × 4/);
              assert.doesNotMatch(await ycyBEditor.innerText(), /当前轨道共 8 秒/);
            } else {
              assert.match(await ycyBEditor.innerText(), /起点 0\.5 秒[\s\S]*当前轨道共 8\.5 秒/);
            }
            await page.locator('.scene-project__source-adapters').getByRole('button', { name: /导入文件/ }).click();
            await page.locator('[data-testid="waveform-workspace"] .dglab-replay').waitFor();
            await page.locator('.scene-project__source-adapters').scrollIntoViewIfNeeded();
            await page.locator('.scene-project__source-adapters').getByRole('button', { name: /波形库/ }).click();
            await page.locator('.scene-project__track-editor').filter({ hasText: 'YCY EMS V2 #1' }).filter({ hasText: 'B 通道' }).waitFor();
            await collapseWorkspaceDisclosures(page);
            assert.match(await page.locator('.scene-project__track-editor').innerText(), /YCY EMS V2 #1[\s\S]*B 通道/);
            const startButton = page.getByRole('button', { name: '检查编排' });
            progress(`virtual preview @ ${width}px ${theme}`);
            await pointerClickVerified(page, startButton, 'virtual preview start');
            try {
              await page.locator('.scene-project__preview[data-status="running"]').waitFor();
            } catch (error) {
              const debug = await collectScenePreviewDebug(page);
              assert.fail(`virtual preview did not enter running state: ${error.message}; debug=${JSON.stringify(debug)}; responses=${JSON.stringify(scenePreviewResponses)}; errors=${JSON.stringify(errors)}`);
            }
            progress(`virtual preview running @ ${width}px ${theme}`);
            await clickRunningPreviewStop(page, 'virtual preview stop');
            progress(`virtual preview stop clicked @ ${width}px ${theme}`);
            try {
              await page.locator('.scene-project__preview[data-status="stopped"]').waitFor();
            } catch (error) {
              const debug = await collectScenePreviewDebug(page);
              assert.fail(`virtual preview did not enter stopped state after top stop: ${error.message}; debug=${JSON.stringify(debug)}; responses=${JSON.stringify(scenePreviewResponses)}; errors=${JSON.stringify(errors)}`);
            }
            const previewText = await page.locator('.scene-project__preview').innerText();
            assert.match(previewText, /编排[\s\S]*已归零[\s\S]*最终归零[\s\S]*已确认/);
            assert.match(previewText, /DG-Lab V4 #1[\s\S]*电刺激 A/);
            assert.match(previewText, /YCY EMS V2 #1[\s\S]*电刺激 B/);
            await assertLocalProjectVersionFlow(page, historyDock, historyMessage, width, theme);
          } else if (source === 'library') {
            progress(`library layout-only @ ${width}px ${theme}`);
            const templatePanel = page.locator('.scene-project__templates');
            const templateSummaryText = await templatePanel.locator(':scope > summary').innerText();
            assert.match(templateSummaryText, /推荐工程[\s\S]*\d+\s*个[\s\S]*(?:可拆|已套用)/);
            assert.equal(await templatePanel.getAttribute('open'), null, 'layout-only library shards must keep recommended projects closed by default');
            const materialShelfText = await page.locator('.scene-project__material-shelf').innerText();
            assert.match(materialShelfText, /波形池[\s\S]*(游戏短拍|导入文件|录制动作)/);
            assert.doesNotMatch(materialShelfText, /铺到轨道|可铺/);
            assert.ok(await page.locator('.scene-project__material-mini-card').count() >= 2, 'layout-only library shard should still prove multiple mini material cards are visible');
            assert.deepEqual(await inspectWorkspace(page), [], `${width}px ${theme} library layout-only`);
          }
          await page.locator('.native-shell__content').evaluate((element) => { element.scrollTop = 0; });
          progress(`inspect+screenshot ${source} @ ${width}px ${theme}`);
          await assertMobileTimelineFirstViewport(page, width, source, theme);
          assert.deepEqual(await inspectWorkspace(page), [], `${width}px ${theme} ${source}`);
          await page.screenshot({
            path: path.join(outputRoot, `${width}-${theme}-${source}.png`),
            fullPage: true,
            animations: 'disabled',
          });
          if (width <= 375) {
            await page.locator('.waveform-workspace__editor').scrollIntoViewIfNeeded();
            await page.screenshot({
              path: path.join(outputRoot, `${width}-${theme}-${source}-editor.png`),
              animations: 'disabled',
            });
            await page.locator('.native-shell__content').evaluate((element) => { element.scrollTop = element.scrollHeight; });
            await page.screenshot({
              path: path.join(outputRoot, `${width}-${theme}-${source}-bottom.png`),
              animations: 'disabled',
            });
            await page.locator('.native-shell__content').evaluate((element) => { element.scrollTop = 0; });
          }
            await releaseBrowserMemory(page);
          }
          await assertKeyboardOrder(page);
          await releaseBrowserMemory(page);
        }
      }
    }

    let zoomFactor = null;
    let physicalViewport = null;
    let effectiveZoomViewport = null;
    if (shouldRunExtras) {
      await collapseWorkspaceDisclosures(page);
      for (let width = 320; width <= 1920; width += 40) {
        progress(`continuous ${width}px`);
        await setSettledViewport(page, width, width <= 420 ? 812 : 900);
        await collapseWorkspaceDisclosures(page);
        assert.deepEqual(await inspectWorkspace(page), [], `continuous resize ${width}px`);
      }

      zoomFactor = 1.25;
      physicalViewport = { width: 1024, height: 900 };
      effectiveZoomViewport = {
        width: Math.floor(physicalViewport.width / zoomFactor),
        height: Math.floor(physicalViewport.height / zoomFactor),
      };
      await setSettledViewport(page, effectiveZoomViewport.width, effectiveZoomViewport.height);
      for (const source of sources) {
        progress(`zoom ${source}`);
        const index = defaultSources.indexOf(source);
        await page.locator('.scene-project__source-adapters button').nth(index).click();
        assert.deepEqual(await inspectWorkspace(page), [], `125% zoom ${source}`);
      }

      await setSettledViewport(page, 1024, 960);
      progress('favorite persistence');
      await page.goto(`${baseUrl}/?view=workspace&source=library`, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-testid="scene-project-panel"]').waitFor();
      const favoriteMaterial = page.locator('.scene-project__material-mini-item').filter({ has: page.locator('.scene-project__material-favorite') }).nth(1);
      assert.ok(await favoriteMaterial.count(), 'material pool needs a visible card with a semantic favorite control');
      const favoriteId = await favoriteMaterial.getAttribute('data-material-id');
      const favoriteButton = favoriteMaterial.locator('.scene-project__material-favorite');
      assert.match(await favoriteButton.getAttribute('aria-label'), /收藏/, 'favorite control needs an accessible semantic label');
      await assertCenterClickable(page, favoriteButton, 'favorite waveform material');
      await favoriteButton.click();
      assert.equal(await favoriteMaterial.getAttribute('data-favorite'), 'true', 'favoriting should mark the same compact material card');
      assert.match(await favoriteMaterial.innerText(), /收藏|已收藏/, 'favorited mini card should keep recognition metadata visible');
      const storedFavoriteIds = await page.evaluate((key) => {
        const parsed = JSON.parse(localStorage.getItem(key) || '{}');
        return Array.isArray(parsed.favoriteIds) ? parsed.favoriteIds : [];
      }, materialRecordsStorageKey);
      assert.ok(storedFavoriteIds.includes(favoriteId), 'favorite must persist in the material-record layer, not chat memory');
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('[data-testid="scene-project-panel"]').waitFor();
      const persistedFavorite = await page.evaluate((id) => {
        const item = [...document.querySelectorAll('.scene-project__material-mini-item')].find((element) => element.dataset.materialId === id);
        return { exists: Boolean(item), favorite: item?.dataset.favorite || '', text: item?.textContent || '' };
      }, favoriteId);
      assert.equal(persistedFavorite.exists, true, 'favorited material should remain visible in the compact pool after a normal reload');
      assert.equal(persistedFavorite.favorite, 'true', 'favorite state should survive a normal reload/context rebuild');
      assert.match(persistedFavorite.text, /收藏|已收藏/, 'persisted favorite should keep visible recognition metadata after reload');
      assert.deepEqual(await inspectWorkspace(page), [], 'persistent material favorite compact pool');

      await setSettledViewport(page, 1024, 960);
      progress('json intake');
      await page.goto(`${baseUrl}/?view=workspace&source=dglab`, { waitUntil: 'domcontentloaded' });
      await page.locator('.scene-project__source-adapters').getByRole('button', { name: /导入文件/ }).click();
      await page.locator('[data-testid="waveform-workspace"] .dglab-replay').waitFor();
      const jsonFile = {
        name: 'shared-waveform.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ name: '共享波形', channel: 'B', durationMs: 800, frequencyHz: 30, samples: [0, 18, 42, 18, 0] })),
      };
      await page.locator('.dglab-replay input[type="file"]').setInputFiles(jsonFile);
      assert.match(await page.locator('.dglab-replay__preview').innerText(), /shared-waveform\.json|共享波形/);
      await page.getByRole('button', { name: '加入时间线' }).click();
      await page.waitForFunction(() => document.querySelectorAll('.scene-project__lane').length >= 2);
      assert.match(await page.locator('.scene-project__timeline').innerText(), /DG-Lab V[34] #1[\s\S]*YCY EMS V[12] #1/);
      assert.deepEqual(await inspectWorkspace(page), [], 'JSON file intake joins the shared timeline');

      await setSettledViewport(page, 1024, 960);
      progress('CUNZHI fail-closed');
      await page.goto(`${baseUrl}/?view=workspace&source=library`, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-testid="scene-project-panel"]').waitFor();
      await page.getByLabel(/增加CUNZHI01 V1 数量/).click();
      await clickCompatibilityCheck(page, 'CUNZHI fail-closed');
      await page.locator('.scene-project__result[data-tone="blocked"]').waitFor();
      assert.match(await page.locator('.scene-project__result').innerText(), /暂不可用[\s\S]*载波频率与脉宽语义尚未证实/);
      const cunzhiTimelineText = await page.locator('.scene-project__timeline').innerText();
      assert.match(cunzhiTimelineText, /CUNZHI01 V1 #1/);
      assert.match(cunzhiTimelineText, /E 电输出[\s\S]*M 震动[\s\S]*括约肌压力[\s\S]*踮脚压力[\s\S]*固件玩法/);
      assert.doesNotMatch(cunzhiTimelineText, /CUNZHI01 E #1|CUNZHI01 M #1/);
      assert.equal(await page.locator('.scene-project__lane[data-endpoint="vibration.power"]').count(), 1, 'CUNZHI01 should expose one M vibration lane, not duplicate motion rows');
      const cunzhiEndpointStyles = await page.evaluate(() => {
        const styleFor = (endpoint) => {
          const element = document.querySelector(`.scene-project__lane[data-endpoint="${endpoint}"] .scene-project__lane-current`);
          const style = element ? getComputedStyle(element) : null;
          return style ? { color: style.color, borderColor: style.borderColor, backgroundColor: style.backgroundColor } : null;
        };
        return {
          electrical: styleFor('electrical.envelope'),
          vibration: styleFor('vibration.power'),
        };
      });
      assert.ok(cunzhiEndpointStyles.electrical && cunzhiEndpointStyles.vibration, `CUNZHI E/M lanes need visible endpoint chips: ${JSON.stringify(cunzhiEndpointStyles)}`);
      assert.notDeepEqual(cunzhiEndpointStyles.electrical, cunzhiEndpointStyles.vibration, `CUNZHI electrical and vibration lanes must not share the same color semantics: ${JSON.stringify(cunzhiEndpointStyles)}`);
      await page.locator('.scene-project__advanced').evaluate((element) => { element.open = true; });
      await page.locator('.scene-project__lossy input').check();
      await clickCompatibilityCheck(page, 'CUNZHI lossy fallback');
      await page.locator('.scene-project__result[data-tone="degraded"]').waitFor();
      assert.match(await page.locator('.scene-project__result').innerText(), /部分兼容[\s\S]*仅保留强弱轮廓/);
      assert.deepEqual(await inspectWorkspace(page), [], 'CUNZHI01 fail-closed mutation control');

      await page.getByLabel(/增加YCY 飞机杯 V2(?: 三通道)? 数量/).click();
      progress('YCY candidate blocked');
      await page.locator('.scene-project__blocked-lane').waitFor();
      assert.match(await page.locator('.scene-project__timeline').innerText(), /YCY 飞机杯 V2[\s\S]*功能映射待核验/);
      assert.match(await page.locator('.scene-project__review-dock > summary').innerText(), /待证据[\s\S]*1/);
      assert.deepEqual(await inspectWorkspace(page), [], 'candidate generation stays visible and blocked');

      await setSettledViewport(page, 1024, 960);
      progress('YCY cup inspector');
      await page.goto(`${baseUrl}/?view=workspace&source=library`, { waitUntil: 'domcontentloaded' });
      await page.locator('[data-testid="scene-project-panel"]').waitFor();
      await page.getByLabel(/增加YCY 飞机杯 V1(?: 三通道)? 数量/).click();
      const cupGroup = page.locator('.scene-project__lane-group').filter({ hasText: /YCY 飞机杯 V1(?: 三通道)? #1/ });
      await cupGroup.waitFor();
      const cupALane = cupGroup.locator('.scene-project__lane').filter({ hasText: 'A 电机速度' }).first();
      await assertCenterClickable(page, cupALane, 'YCY cup A timeline lane');
      await cupALane.click();
      const cupEditor = page.locator('.scene-project__track-editor').filter({ hasText: /(?:YCY 飞机杯 V1(?: 三通道)?|飞机杯V1) #1/ }).filter({ hasText: 'A 电机速度' });
      await cupEditor.waitFor();
      assert.match(await cupGroup.innerText(), /YCY 飞机杯 V1(?: 三通道)? #1[\s\S]*A 电机速度[\s\S]*B 电机速度[\s\S]*C 电机速度/);
      const cupAControl = cupEditor.locator('.scene-project__track-domain-panel').filter({ hasText: 'A 电机' }).locator('.scene-project__value-picker').filter({ hasText: 'A 电机' });
      await setRangeValue(page, cupAControl.locator('.scene-project__value-range'), '64', 'YCY cup A motor current-value');
      assert.match(await cupAControl.innerText(), /A 电机[\s\S]*64%/);
      await cupAControl.locator('input[type="number"]').fill('73');
      assert.match(await cupAControl.innerText(), /A 电机[\s\S]*73%/);
      await cupAControl.locator('.scene-project__preset-drawer').evaluate((element) => { element.open = true; });
      assert.match(await cupAControl.locator('.scene-project__preset-cloud').innerText(), /轻触 · 15%[\s\S]*峰值 · 100%/);
      await cupAControl.getByRole('button', { name: '存当前' }).click();
      assert.match(await cupAControl.locator('.scene-project__preset-cloud').innerText(), /73%/);
      await cupAControl.getByRole('button', { name: '移出' }).click();
      assert.doesNotMatch(await cupAControl.locator('.scene-project__preset-cloud').innerText(), /73%/);
      assert.equal(await cupEditor.locator('summary').filter({ hasText: 'A/B/C 当前值' }).count(), 0, 'cup A/B/C values must not hide behind the old tuning drawer');
      assert.deepEqual(await inspectWorkspace(page), [], 'cup current-value controls stay direct and preset drawer only');
      await releaseBrowserMemory(page);
    }
    assert.deepEqual(errors, []);

    process.stdout.write(`${JSON.stringify({
      evidence: 'mock-tested',
      baseUrl,
      widths,
      themes,
      sources,
      mode: splitChild ? (lowMemoryCompatibilityMode ? 'low-memory-child' : 'full-speed-clean-split-child') : 'single-process',
      cleanup: {
        outputRootReset: !appendOutput,
        browserBackendFinally: true,
        parentTerminationCleanup: splitChild,
      },
      matrix: shouldRunMatrix,
      continuousResize: shouldRunExtras ? { from: 320, to: 1920, step: 40 } : false,
      zoom: shouldRunExtras ? { factor: zoomFactor, physicalViewport, effectiveCssViewport: effectiveZoomViewport } : false,
      keyboardOrder: shouldRunMatrix,
      planOnlyCompilation: shouldRunExtras,
      jsonFileIntake: shouldRunExtras,
      cunzhiFailClosedMutationControl: shouldRunExtras,
      candidateGenerationBlocked: shouldRunExtras,
      deviceBusChannelVisualization: shouldRunMatrix || shouldRunExtras,
      transparentProjectTemplates: shouldRunMatrix,
      embeddedSourceIntakeOnly: shouldRunMatrix,
      deepInteractions: {
        mode: deepInteractionMode,
        points: deepInteractionPoints,
        matrixChildren: plannedDeepInteractionCount(),
      },
      screenshots: fs.readdirSync(outputRoot).sort(),
    }, null, 2)}\n`);
  } finally {
    await closeVerifierResources(browser, backend, 'waveform-workspace-browser-complete');
  }
}

void main().catch((error) => {
  process.stderr.write(`${error?.stack || error}\n`);
  process.exitCode = 1;
});
