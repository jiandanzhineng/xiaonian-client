'use strict';

const express = require('express');
const { spawn, exec } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { sendError } = require('../utils/http');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const {
  bundledArchiveCandidates,
  defaultInstallDir,
  readReleaseManifest,
} = require(path.join(PROJECT_ROOT, 'scripts', 'sillytavern-acquisition'));

const router = express.Router();

const SILLYTAVERN_DEFAULT_PORTS = [8001, 8000];
const SILLYTAVERN_PREFERRED_PORT = 8001;
const SILLYTAVERN_PROBE_TIMEOUT_MS = 1500;
const INSTALL_TIMEOUT_MS = 180_000;
const MANAGED_INSTALL_TIMEOUT_MS = 20 * 60_000;
const INSTALL_OUTPUT_LIMIT = 512 * 1024;
const PLUGIN_ID = 'st-iot-bridge';
const REQUIRED_PLUGIN_DEPS = ['express', 'node-fetch'];
const SILLYTAVERN_OFFICIAL_GUIDE_URL = 'https://docs.sillytavern.app/installation/';
const SILLYTAVERN_OFFICIAL_LAUNCHER_URL = 'https://github.com/SillyTavern/SillyTavern-Launcher';
let activeInstall = null;

function resolveInstallScriptPath() {
  return path.join(PROJECT_ROOT, 'scripts', 'install-plugin.js');
}

function managedInstallDir() {
  const configured = String(process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR || '').trim();
  return configured ? path.resolve(configured) : defaultInstallDir();
}

function acquisitionStatus() {
  const manifest = readReleaseManifest();
  const candidates = bundledArchiveCandidates(PROJECT_ROOT, manifest);
  const offlineArchive = candidates.find((candidate) => {
    try { return fs.statSync(candidate).isFile(); } catch (_) { return false; }
  }) || '';
  return {
    official: {
      guideUrl: SILLYTAVERN_OFFICIAL_GUIDE_URL,
      launcherUrl: SILLYTAVERN_OFFICIAL_LAUNCHER_URL,
      sourceUrl: manifest.source,
      version: manifest.version,
    },
    managed: {
      available: fs.existsSync(resolveInstallScriptPath()),
      busy: !!activeInstall,
      activeMode: activeInstall?.mode || '',
      targetDir: managedInstallDir(),
      version: manifest.version,
    },
    offline: {
      available: !!offlineArchive,
      archiveFile: manifest.archiveFile,
      verification: 'sha256-before-install',
    },
  };
}

function appendInstallOutput(current, chunk) {
  const next = `${current}${chunk?.toString?.() || ''}`;
  if (next.length <= INSTALL_OUTPUT_LIMIT) return next;
  return `[较早的安装日志已省略]\n${next.slice(-INSTALL_OUTPUT_LIMIT)}`;
}

function waitForProcessGroupExit(pid, timeoutMs = 1500) {
  if (!pid || process.platform === 'win32') return Promise.resolve(false);
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const inspect = () => {
      try {
        process.kill(-pid, 0);
      } catch (error) {
        if (error?.code === 'ESRCH') return resolve(true);
        if (error?.code !== 'EPERM') return resolve(false);
      }
      if (Date.now() >= deadline) return resolve(false);
      setTimeout(inspect, 50);
    };
    inspect();
  });
}

function runTaskkill(child, { spawnImpl = spawn } = {}) {
    return new Promise((resolve) => {
        let killer;
        try {
      killer = spawnImpl('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } catch (error) {
      resolve({ confirmed: false, error });
      return;
    }
    killer.once('error', (error) => resolve({ confirmed: false, error }));
    killer.once('close', (code) => resolve({
      confirmed: code === 0,
      error: code === 0 ? null : new Error(`taskkill 返回 ${code}`),
    }));
  });
}

function probeWindowsProcessTreeExit(rootPid, { spawnImpl = spawn } = {}) {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$rootPid = ' + Number(rootPid),
    '$all = @(Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId)',
    '$pending = New-Object System.Collections.Generic.Queue[uint32]',
    '$seen = New-Object System.Collections.Generic.HashSet[uint32]',
    '$pending.Enqueue([uint32]$rootPid)',
    '$found = $false',
    'while ($pending.Count -gt 0) {',
    '  $current = $pending.Dequeue()',
    '  foreach ($item in $all) {',
    '    $id = [uint32]$item.ProcessId',
    '    $parent = [uint32]$item.ParentProcessId',
    '    if (($id -eq $current -or $parent -eq $current) -and $seen.Add($id)) {',
    '      $found = $true',
    '      $pending.Enqueue($id)',
    '    }',
    '  }',
    '}',
    'if ($found) { exit 3 }',
    'exit 0',
  ].join('; ');
  return new Promise((resolve) => {
    let probe;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    try {
      probe = spawnImpl('powershell.exe', [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        script,
      ], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } catch (error) {
      finish({ confirmed: false, error });
      return;
    }
    probe.once('error', (error) => finish({ confirmed: false, error }));
    probe.once('close', (code) => {
      if (code === 0) finish({ confirmed: true, error: null });
      else if (code === 3) finish({ confirmed: false, error: null });
      else finish({ confirmed: false, error: new Error(`PowerShell 进程树探测返回 ${code}`) });
    });
  });
}

async function probeInstallerTreeExit(pid, {
  platform = process.platform,
  spawnImpl = spawn,
} = {}) {
  if (platform === 'win32') return probeWindowsProcessTreeExit(pid, { spawnImpl });
  const confirmed = await waitForProcessGroupExit(pid, 0);
  return {
    confirmed,
    error: confirmed ? null : new Error(`PID ${pid} 的安装进程树仍在运行`),
  };
}

async function terminateInstallerTree(child, {
  platform = process.platform,
  spawnImpl = spawn,
} = {}) {
  if (!child) return { confirmed: false, error: new Error('安装器进程不存在') };
  if (platform === 'win32' && child.pid) {
    return runTaskkill(child, { spawnImpl });
  }

  if (!child.pid) {
    try { child.kill('SIGTERM'); } catch (_) {}
    return { confirmed: false, error: new Error('安装器缺少 PID，无法确认进程树已经退出') };
  }

  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch (error) {
    if (error?.code === 'ESRCH') return { confirmed: true, error: null };
  }
  if (await waitForProcessGroupExit(child.pid)) return { confirmed: true, error: null };

  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch (error) {
    if (error?.code === 'ESRCH') return { confirmed: true, error: null };
  }
  const confirmed = await waitForProcessGroupExit(child.pid, 3000);
  return {
    confirmed,
    error: confirmed ? null : new Error(`PID ${child.pid} 的安装进程树未能确认退出`),
  };
}

function runInstaller(res, {
  args,
  installDir,
  mode,
  timeoutMs = INSTALL_TIMEOUT_MS,
  successMessage = '酒馆与桥接插件已准备完成。',
  restartRequired = false,
  envOverrides = {},
  platform = process.platform,
  spawnImpl = spawn,
  processTreeProbe = probeInstallerTreeExit,
}) {
  if (activeInstall) {
    return sendError(res, 'INSTALL_ALREADY_RUNNING', '已有安装任务正在运行，请等待完成后再试。', 409, {
      mode: activeInstall.mode,
      startedAt: activeInstall.startedAt,
    });
  }

  const childEnv = { ...process.env, CI: '1' };
  for (const [key, value] of Object.entries(envOverrides)) {
    if (value === null || value === undefined) delete childEnv[key];
    else childEnv[key] = String(value);
  }
  const child = spawnImpl(process.execPath, args, {
    cwd: PROJECT_ROOT,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: platform !== 'win32',
  });
  const startedAt = new Date().toISOString();
  activeInstall = { child, mode, startedAt };
  let stdout = '';
  let stderr = '';
  let responseSent = false;
  let childClosed = false;
  let terminationFinished = false;
  let terminationConfirmed = false;
  let terminationPromise = null;
  let recoveryProbeTimer = null;
  child.stdout.on('data', (chunk) => { stdout = appendInstallOutput(stdout, chunk); });
  child.stderr.on('data', (chunk) => { stderr = appendInstallOutput(stderr, chunk); });

  const respond = (status, payload) => {
    if (responseSent) return;
    responseSent = true;
    clearTimeout(timer);
    res.status(status).json(payload);
  };
  const releaseActiveInstall = () => {
    if (recoveryProbeTimer) clearTimeout(recoveryProbeTimer);
    if (activeInstall?.child === child) activeInstall = null;
  };
  const releaseWhenSafe = () => {
    if (!childClosed) return;
    if (activeInstall?.child !== child) return;
    if (activeInstall.recovering && (!terminationFinished || !terminationConfirmed)) return;
    releaseActiveInstall();
  };
  const scheduleRecoveryProbe = () => {
    if (!child.pid || recoveryProbeTimer || terminationConfirmed) return;
    recoveryProbeTimer = setTimeout(async () => {
      recoveryProbeTimer = null;
      if (activeInstall?.child !== child || terminationConfirmed) return;
      const result = await processTreeProbe(child.pid, { platform, spawnImpl });
      if (result.confirmed) {
        terminationFinished = true;
        terminationConfirmed = true;
        activeInstall.terminationConfirmed = true;
        activeInstall.terminationError = '';
        releaseWhenSafe();
      } else {
        activeInstall.terminationError = result.error?.message || '安装进程树仍在运行';
        scheduleRecoveryProbe();
      }
    }, 1000);
    recoveryProbeTimer.unref?.();
  };
  const beginTermination = () => {
    if (terminationPromise) return terminationPromise;
    if (activeInstall?.child === child) activeInstall.recovering = true;
    terminationPromise = terminateInstallerTree(child, { platform, spawnImpl }).then((result) => {
      terminationFinished = true;
      terminationConfirmed = !!result.confirmed;
      if (activeInstall?.child === child) {
        activeInstall.terminationConfirmed = terminationConfirmed;
        activeInstall.terminationError = result.error?.message || '';
      }
      releaseWhenSafe();
      if (!terminationConfirmed) scheduleRecoveryProbe();
      return result;
    });
    return terminationPromise;
  };
  const timer = setTimeout(() => {
    beginTermination();
    respond(504, {
      ok: false,
      code: 'INSTALL_TIMEOUT',
      message: '安装等待超时，已尝试停止任务。请先重新检查安装状态；确认恢复前不要重复启动安装。',
      stdout,
      stderr,
      installDir,
      mode,
    });
  }, timeoutMs);
  child.on('error', (error) => {
    if (child.pid) beginTermination();
    else releaseActiveInstall();
    respond(500, {
      ok: false,
      code: 'INSTALL_SPAWN_FAILED',
      message: error?.message || String(error),
      stdout,
      stderr,
      installDir,
      mode,
    });
  });
  child.on('close', (code, signal) => {
    childClosed = true;
    releaseWhenSafe();
    if (responseSent) return;
    const ok = code === 0;
    const detail = stderr.trim().split('\n').filter(Boolean).slice(-3).join('\n')
      || stdout.trim().split('\n').filter(Boolean).slice(-3).join('\n');
    respond(ok ? 200 : 500, {
      ok,
      code: ok ? 'INSTALL_COMPLETED' : 'INSTALL_PROCESS_FAILED',
      exitCode: code ?? -1,
      signal: signal || null,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      installDir,
      mode,
      restartRequired: ok && restartRequired,
      message: ok ? successMessage : (detail || '安装脚本返回失败。'),
    });
  });
  return undefined;
}

function uniqueDirCandidates(items) {
  const seen = new Set();
  return items
    .map((item) => ({
      ...item,
      dir: String(item?.dir || '').trim(),
    }))
    .filter((item) => item.dir)
    .map((item) => {
      let resolved = item.dir;
      try { resolved = path.resolve(item.dir); } catch (_) {}
      return { ...item, dir: resolved };
    })
    .filter((item) => {
      const key = item.dir.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function listSillyTavernDirs(explicitDir = '') {
  const home = os.homedir();
  return uniqueDirCandidates([
    { dir: explicitDir, source: 'request', explicit: true },
    { dir: process.env.SILLYTAVERN_DIR, source: 'SILLYTAVERN_DIR', explicit: true },
    { dir: process.env.ST_DIR, source: 'ST_DIR', explicit: true },
    { dir: path.join(home, 'SillyTavern-release'), source: 'home' },
    { dir: path.join(home, 'SillyTavern'), source: 'home' },
    { dir: path.join(home, 'Documents', 'SillyTavern-release'), source: 'documents' },
    { dir: path.join(home, 'Documents', 'SillyTavern'), source: 'documents' },
    { dir: path.join(home, 'Desktop', 'SillyTavern-release'), source: 'desktop' },
    { dir: path.join(home, 'Desktop', 'SillyTavern'), source: 'desktop' },
    { dir: path.join(home, 'Applications', 'SillyTavern'), source: 'applications' },
  ]);
}

function inspectSillyTavernDir(candidate = {}) {
  const dir = String(candidate?.dir || candidate || '').trim();
  if (!dir) {
    return {
      dir: '',
      source: candidate?.source || '',
      explicit: !!candidate?.explicit,
      exists: false,
      valid: false,
      reason: 'empty',
      markers: { defaultConfig: false, rootConfig: false, publicDir: false },
    };
  }

  let exists = false;
  let defaultConfig = false;
  let rootConfig = false;
  let publicDir = false;
  try {
    exists = fs.existsSync(dir);
    defaultConfig = exists && fs.existsSync(path.join(dir, 'default', 'config.yaml'));
    rootConfig = exists && fs.existsSync(path.join(dir, 'config.yaml'));
    publicDir = exists && fs.existsSync(path.join(dir, 'public'));
  } catch (_) {
    exists = false;
  }

  const valid = !!(defaultConfig || (rootConfig && publicDir));
  return {
    dir,
    source: candidate?.source || '',
    explicit: !!candidate?.explicit,
    exists,
    valid,
    reason: valid ? 'valid' : (exists ? 'missing-sillytavern-config' : 'not-found'),
    markers: { defaultConfig, rootConfig, publicDir },
  };
}

function resolveSillyTavernDirInfo(explicitDir = '') {
  const candidates = listSillyTavernDirs(explicitDir).map(inspectSillyTavernDir);
  const explicit = candidates.find((candidate) => candidate.explicit);
  if (explicit && !explicit.valid) {
    return { ...explicit, candidates };
  }

  const valid = candidates.find((candidate) => candidate.valid);
  if (valid) return { ...valid, candidates };

  const existing = candidates.find((candidate) => candidate.exists);
  if (existing) return { ...existing, candidates };
  return {
    dir: '',
    source: '',
    explicit: false,
    exists: false,
    valid: false,
    reason: 'not-found',
    markers: { defaultConfig: false, rootConfig: false, publicDir: false },
    candidates,
  };
}

function resolveSillyTavernDir() {
  const info = resolveSillyTavernDirInfo();
  return info.valid ? info.dir : '';
}

function resolvePluginPaths(stDir) {
  if (!stDir) return { serverDir: '', uiDir: '', legacyUiDir: '' };
  return {
    serverDir: path.join(stDir, 'plugins', PLUGIN_ID),
    uiDir: path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', PLUGIN_ID),
    legacyUiDir: path.join(stDir, 'public', 'extensions', 'third-party', PLUGIN_ID),
  };
}

function detectPluginFiles(stDir) {
  const pluginPaths = resolvePluginPaths(stDir);
  const uiEntry = path.join(pluginPaths.uiDir, 'extension.js');
  const legacyUiEntry = path.join(pluginPaths.legacyUiDir, 'extension.js');
  const dependencyReady = !!(pluginPaths.serverDir && REQUIRED_PLUGIN_DEPS.every((dependency) => {
    try { return fs.existsSync(path.join(pluginPaths.serverDir, 'node_modules', dependency, 'package.json')); } catch (_) { return false; }
  }));
  return {
    server: !!(pluginPaths.serverDir && fs.existsSync(path.join(pluginPaths.serverDir, 'index.js'))),
    ui: !!((pluginPaths.uiDir && fs.existsSync(uiEntry)) || (pluginPaths.legacyUiDir && fs.existsSync(legacyUiEntry))),
    dependencies: dependencyReady,
    paths: pluginPaths,
  };
}

function checkPortListening(port) {
  return new Promise((resolve) => {
    const cmd = process.platform === 'darwin' || process.platform === 'linux'
      ? `lsof -nP -iTCP:${port} -sTCP:LISTEN`
      : `netstat -ano | findstr :${port}`;
    exec(cmd, { timeout: 1500 }, (error, stdout) => {
      resolve(!error && typeof stdout === 'string' && stdout.trim().length > 0);
    });
  });
}

async function fetchWithTimeout(url, init = {}, timeoutMs = SILLYTAVERN_PROBE_TIMEOUT_MS) {
  if (typeof fetch !== 'function') {
    const error = new Error('当前 Node.js 运行时不支持 fetch，无法验证 SillyTavern。');
    error.code = 'FETCH_UNAVAILABLE';
    throw error;
  }
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      ...init,
      signal: controller?.signal || init.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseJsonText(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch (_) { return null; }
}

function responseHeader(response, name) {
  try { return String(response?.headers?.get?.(name) || ''); } catch (_) { return ''; }
}

async function probeSillyTavernOrigin(origin) {
  const csrfUrl = `${origin}/csrf-token`;
  try {
    const response = await fetchWithTimeout(csrfUrl, {
      headers: { Accept: 'application/json' },
    });
    const text = await response.text().catch(() => '');
    const data = parseJsonText(text);
    const token = String(data?.token || '').trim();
    if (response.ok && token) {
      return { isSillyTavern: true, reason: 'csrf-token', detail: 'SillyTavern CSRF token matched' };
    }

    const contentType = responseHeader(response, 'content-type').toLowerCase();
    return {
      isSillyTavern: false,
      reason: response.ok
        ? (contentType.includes('application/json') ? 'csrf-token-missing' : 'csrf-token-invalid')
        : `csrf-http-${response.status || 0}`,
      status: response.status || 0,
    };
  } catch (error) {
    const reason = error?.name === 'AbortError' ? 'csrf-timeout' : (error?.code || 'csrf-unreachable');
    return { isSillyTavern: false, reason, detail: error?.message || String(error) };
  }
}

async function detectSillyTavernRuntime() {
  const candidates = await Promise.all(SILLYTAVERN_DEFAULT_PORTS.map(async (port) => {
    const origin = `http://127.0.0.1:${port}`;
    const portListening = await checkPortListening(port);
    if (!portListening) {
      return { port, origin, portListening: false, isSillyTavern: false, reason: 'not-listening' };
    }
    const probe = await probeSillyTavernOrigin(origin);
    return { port, origin, portListening: true, ...probe };
  }));
  const active = candidates.find((candidate) => candidate.isSillyTavern);
  const portConflict = candidates.some((candidate) => candidate.portListening && !candidate.isSillyTavern);
  const blockedByOtherService = !active && portConflict;
  return {
    running: !!active,
    port: active?.port || null,
    url: active?.origin || '',
    blockedByOtherService,
    portConflict,
    candidates,
  };
}

function openInBrowser(url) {
  if (!url) return false;
  let command;
  let args;
  if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else if (process.platform === 'win32') {
    command = 'cmd';
    args = ['/c', 'start', '', url];
  } else {
    command = 'xdg-open';
    args = [url];
  }
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.unref();
    return true;
  } catch (_) {
    return false;
  }
}

router.get('/sillytavern/status', async (req, res) => {
  try {
    const status = await detectSillyTavernRuntime();
    const installDirInfo = resolveSillyTavernDirInfo();
    const installScriptPath = resolveInstallScriptPath();
    res.json({
      ok: true,
      reachable: status.running,
      port: status.port,
      url: status.url,
      blockedByOtherService: status.blockedByOtherService,
      runtime: status,
      installDir: installDirInfo.dir,
      installDirValid: installDirInfo.valid,
      installDirReason: installDirInfo.reason,
      installDirCandidates: installDirInfo.candidates,
      installScript: {
        exists: fs.existsSync(installScriptPath),
        path: installScriptPath,
      },
      pluginFiles: installDirInfo.valid ? detectPluginFiles(installDirInfo.dir) : detectPluginFiles(''),
      acquisition: acquisitionStatus(),
      platform: process.platform,
      arch: process.arch,
      preferredPort: SILLYTAVERN_PREFERRED_PORT,
    });
  } catch (error) {
    sendError(res, 'INSTALL_STATUS_FAILED', error?.message || String(error), 500);
  }
});

router.post('/sillytavern/provision', async (req, res) => {
  try {
    const mode = String(req.body?.mode || 'managed').trim().toLowerCase();
    if (!['managed', 'offline'].includes(mode)) {
      return sendError(res, 'INSTALL_MODE_INVALID', '请选择自动准备或离线安装。', 400);
    }

    const sources = acquisitionStatus();
    if (!sources.managed.available) {
      return sendError(res, 'INSTALL_SCRIPT_MISSING', '本地安装组件缺失，无法继续。', 500);
    }
    if (mode === 'offline' && !sources.offline.available) {
      return sendError(res, 'OFFLINE_BUNDLE_UNAVAILABLE', '当前版本未附带完整离线包，请改用自动准备或官方安装。', 412);
    }

    const configuredTarget = String(process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR || '').trim();
    const installDirInfo = configuredTarget
      ? inspectSillyTavernDir({ dir: configuredTarget, source: 'managed-target', explicit: true })
      : resolveSillyTavernDirInfo();
    const targetDir = installDirInfo.valid ? installDirInfo.dir : managedInstallDir();
    const args = [resolveInstallScriptPath()];
    if (installDirInfo.valid) args.push('--sillytavern-dir', targetDir);
    else args.push('--install-sillytavern-dir', targetDir);
    args.push('--no-tty', '--skip-control-panel', '--sillytavern-port', String(SILLYTAVERN_PREFERRED_PORT));
    if (installDirInfo.valid) args.push('--no-start-sillytavern');
    if (mode === 'offline') args.push('--require-offline');

    return runInstaller(res, {
      args,
      installDir: targetDir,
      mode,
      timeoutMs: MANAGED_INSTALL_TIMEOUT_MS,
      restartRequired: installDirInfo.valid,
      successMessage: installDirInfo.valid
        ? '酒馆与插件已更新；请重启酒馆以加载本次更新。'
        : '酒馆与桥接插件已准备完成。',
      envOverrides: installDirInfo.valid
        ? { SILLYTAVERN_DIR: targetDir, ST_DIR: null }
        : { SILLYTAVERN_DIR: null, ST_DIR: null },
    });
  } catch (error) {
    return sendError(res, error?.code || 'SILLYTAVERN_PROVISION_FAILED', error?.message || String(error), error?.status || 500);
  }
});

router.post('/sillytavern/open', async (req, res) => {
  try {
    const status = await detectSillyTavernRuntime();
    if (status.running) {
      openInBrowser(status.url);
      return res.json({
        ok: true,
        reachable: true,
        url: status.url,
        port: status.port,
        blockedByOtherService: false,
        portConflict: status.portConflict,
        action: 'opened',
        runtime: status,
      });
    }
    const installDirInfo = resolveSillyTavernDirInfo();
    if (installDirInfo.valid) {
      openInBrowser(pathToFileURL(installDirInfo.dir).toString());
    }
    const notice = status.blockedByOtherService
      ? '检测到 8000 端口有其他本地网站，但不是 SillyTavern；已保留 8000，并建议让酒馆使用 8001。请启动 SillyTavern 后刷新。'
      : (installDirInfo.valid
        ? '酒馆未启动；请用 8001 启动 SillyTavern 后刷新此页。'
        : '未检测到有效 SillyTavern 安装目录，请先安装 SillyTavern 或手动指定目录。');
    res.json({
      ok: true,
      reachable: false,
      url: '',
      installDir: installDirInfo.dir,
      installDirValid: installDirInfo.valid,
      installDirReason: installDirInfo.reason,
      blockedByOtherService: status.blockedByOtherService,
      runtime: status,
      action: installDirInfo.valid ? 'opened-install-dir' : 'none',
      notice,
    });
  } catch (error) {
    sendError(res, 'SILLYTAVERN_OPEN_FAILED', error?.message || String(error), 500);
  }
});

router.post('/install-plugin', async (req, res) => {
  try {
    const requestedDir = (typeof req.body?.sillytavernDir === 'string' && req.body.sillytavernDir.trim())
      ? req.body.sillytavernDir.trim()
      : '';
    const installDirInfo = resolveSillyTavernDirInfo(requestedDir);
    if (!installDirInfo.valid) {
      const message = installDirInfo.dir
        ? `目录不是有效的 SillyTavern 安装目录：${installDirInfo.dir}`
        : '未检测到 SillyTavern 安装目录，请先在 SillyTavern 官网下载安装。';
      const error = new Error(message);
      error.code = installDirInfo.dir ? 'SILLYTAVERN_DIR_INVALID' : 'SILLYTAVERN_NOT_FOUND';
      error.status = 412;
      throw error;
    }
    const stDir = installDirInfo.dir;
    const scriptPath = resolveInstallScriptPath();
    if (!fs.existsSync(scriptPath)) {
      const error = new Error(`未找到安装脚本：${scriptPath}`);
      error.code = 'INSTALL_SCRIPT_MISSING';
      error.status = 500;
      throw error;
    }
    const pluginFiles = detectPluginFiles(stDir);
    const scriptArgs = [
      scriptPath,
      '--sillytavern-dir', stDir,
      '--no-tty',
      '--skip-control-panel',
      '--sillytavern-port', String(SILLYTAVERN_PREFERRED_PORT),
    ];
    scriptArgs.push('--no-start-sillytavern');
    return runInstaller(res, {
      args: scriptArgs,
      installDir: stDir,
      mode: pluginFiles.server || pluginFiles.ui ? 'redeploy' : 'install',
      restartRequired: true,
      successMessage: '酒馆插件与依赖已部署；请启动或重启酒馆以加载本次更新。',
      envOverrides: { SILLYTAVERN_DIR: stDir },
    });
  } catch (error) {
    return sendError(res, error?.code || 'INSTALL_PLUGIN_FAILED', error?.message || String(error), error?.status || 500);
  }
});

router.__test = {
  probeWindowsProcessTreeExit,
  runInstaller,
};

module.exports = router;
