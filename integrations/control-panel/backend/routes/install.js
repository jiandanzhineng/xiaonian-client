'use strict';

const express = require('express');
const { spawn, exec } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { sendError } = require('../utils/http');

const router = express.Router();

const SILLYTAVERN_DEFAULT_PORTS = [8001, 8000];
const SILLYTAVERN_PREFERRED_PORT = 8001;
const SILLYTAVERN_PROBE_TIMEOUT_MS = 1500;
const INSTALL_TIMEOUT_MS = 180_000;
const PLUGIN_ID = 'st-iot-bridge';
const REQUIRED_PLUGIN_DEPS = ['express', 'node-fetch'];

function resolveInstallScriptPath() {
  return path.resolve(__dirname, '..', '..', '..', '..', 'scripts', 'install-plugin.js');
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
      platform: process.platform,
      arch: process.arch,
      preferredPort: SILLYTAVERN_PREFERRED_PORT,
    });
  } catch (error) {
    sendError(res, 'INSTALL_STATUS_FAILED', error?.message || String(error), 500);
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
    if (pluginFiles.dependencies || req.body?.skipNpmInstall === true) {
      scriptArgs.push('--skip-npm-install');
    }
    const child = spawn(process.execPath, [
      ...scriptArgs,
    ], {
      cwd: path.resolve(__dirname, '..', '..', '..', '..'),
      env: { ...process.env, SILLYTAVERN_DIR: stDir, CI: '1' },
      // 关键：关闭 stdin/stdout/stderr 默认连接到父进程，
      // 否则 install-plugin 内部的 readline prompt 会 hang 整个 http handler。
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    const settle = (status, payload) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      res.status(status).json(payload);
    };
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch (_) {}
      settle(504, { ok: false, code: 'INSTALL_TIMEOUT', message: '安装脚本超时', stdout, stderr });
    }, INSTALL_TIMEOUT_MS);
    child.on('error', (error) => {
      settle(500, { ok: false, code: 'INSTALL_SPAWN_FAILED', message: error?.message || String(error), stdout, stderr });
    });
    child.on('close', (code, signal) => {
      const ok = code === 0;
      settle(200, {
        ok,
        code: code ?? -1,
        signal: signal || null,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        installDir: stDir,
        mode: pluginFiles.dependencies ? 'fast-redeploy' : 'install',
        message: ok
          ? '酒馆插件部署完成。'
          : (stderr.trim().split('\n').filter(Boolean).slice(-3).join('\n') || stdout.trim().split('\n').filter(Boolean).slice(-3).join('\n') || '安装脚本返回失败。'),
      });
    });
  } catch (error) {
    sendError(res, error?.code || 'INSTALL_PLUGIN_FAILED', error?.message || String(error), error?.status || 500);
  }
});

module.exports = router;
