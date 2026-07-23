'use strict';

const express = require('express');
const { spawn, exec } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { sendError } = require('../utils/http');

const router = express.Router();

const SILLYTAVEN_DEFAULT_PORTS = [8000, 8001];

function listSillyTavernDirs() {
  const home = os.homedir();
  return [
    process.env.SILLYTAVERN_DIR,
    process.env.ST_DIR,
    path.join(home, 'SillyTavern-release'),
    path.join(home, 'SillyTavern'),
    path.join(home, 'Documents', 'SillyTavern'),
    path.join(home, 'Applications', 'SillyTavern'),
  ].filter(Boolean);
}

function resolveSillyTavernDir() {
  return listSillyTavernDirs().find((candidate) => {
    try { return fs.existsSync(candidate); } catch (_) { return false; }
  }) || '';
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

async function isSillyTavernRunning() {
  for (const port of SILLYTAVEN_DEFAULT_PORTS) {
    if (await checkPortListening(port)) return { running: true, port };
  }
  return { running: false, port: null };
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
    const status = await isSillyTavernRunning();
    res.json({
      ok: true,
      reachable: status.running,
      port: status.port,
      url: status.running ? `http://127.0.0.1:${status.port}` : '',
      installDir: resolveSillyTavernDir(),
      platform: process.platform,
    });
  } catch (error) {
    sendError(res, 'INSTALL_STATUS_FAILED', error?.message || String(error), 500);
  }
});

router.post('/sillytavern/open', async (req, res) => {
  try {
    const status = await isSillyTavernRunning();
    if (status.running) {
      const url = `http://127.0.0.1:${status.port}`;
      openInBrowser(url);
      return res.json({ ok: true, reachable: true, url, action: 'opened' });
    }
    const installDir = resolveSillyTavernDir();
    if (installDir) {
      openInBrowser(`file://${installDir}`);
    }
    res.json({
      ok: true,
      reachable: false,
      url: '',
      installDir,
      action: 'opened-install-dir',
      notice: '酒馆未启动，请双击 SillyTavern 安装目录中的 Start 脚本后刷新此页。',
    });
  } catch (error) {
    sendError(res, 'SILLYTAVERN_OPEN_FAILED', error?.message || String(error), 500);
  }
});

router.post('/install-plugin', async (req, res) => {
  try {
    const stDir = (typeof req.body?.sillytavernDir === 'string' && req.body.sillytavernDir.trim())
      ? req.body.sillytavernDir.trim()
      : resolveSillyTavernDir();
    if (!stDir) {
      const error = new Error('未检测到 SillyTavern 安装目录，请先在 SillyTavern 官网下载安装。');
      error.code = 'SILLYTAVERN_NOT_FOUND';
      error.status = 412;
      throw error;
    }
    const scriptPath = path.resolve(__dirname, '..', '..', '..', '..', 'scripts', 'install-plugin.js');
    if (!fs.existsSync(scriptPath)) {
      const error = new Error(`未找到安装脚本：${scriptPath}`);
      error.code = 'INSTALL_SCRIPT_MISSING';
      error.status = 500;
      throw error;
    }
    const child = spawn(process.execPath, [
      scriptPath,
      '--sillytavern-dir', stDir,
      '--no-tty',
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
    }, 60_000);
    child.on('error', (error) => {
      settle(500, { ok: false, code: 'INSTALL_SPAWN_FAILED', message: error?.message || String(error), stdout, stderr });
    });
    child.on('close', (code, signal) => {
      settle(200, {
        ok: code === 0,
        code: code ?? -1,
        signal: signal || null,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        installDir: stDir,
      });
    });
  } catch (error) {
    sendError(res, error?.code || 'INSTALL_PLUGIN_FAILED', error?.message || String(error), error?.status || 500);
  }
});

module.exports = router;
