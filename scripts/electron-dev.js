'use strict';

const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const projectRoot = path.join(__dirname, '..');
const viteUrl = 'http://127.0.0.1:5174/';
const viteConfig = path.join(projectRoot, 'frontend', 'vite.config.mjs');
const children = new Set();
let stopping = false;

const FRONTEND_ENVIRONMENT_KEYS = new Set([
  'ALLUSERSPROFILE', 'APPDATA', 'COMSPEC', 'HOME', 'HOMEDRIVE', 'HOMEPATH',
  'LANG', 'LC_ALL', 'LOCALAPPDATA', 'NO_COLOR', 'NUMBER_OF_PROCESSORS', 'OS',
  'PATH', 'PATHEXT', 'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)',
  'PROGRAMW6432', 'PSMODULEPATH', 'PUBLIC', 'SHELL', 'SYSTEMDRIVE', 'SYSTEMROOT',
  'TEMP', 'TERM', 'TMP', 'TMPDIR', 'USER', 'USERDOMAIN', 'USERNAME', 'USERPROFILE',
  'WINDIR',
]);

function createFrontendEnvironment(source = process.env) {
  const environment = {};
  for (const [name, value] of Object.entries(source || {})) {
    if (FRONTEND_ENVIRONMENT_KEYS.has(name.toUpperCase())) environment[name] = value;
  }
  environment.NODE_ENV = 'development';
  return environment;
}

function spawnChild(command, args, env = process.env) {
  const child = spawn(command, args, {
    cwd: projectRoot,
    env,
    stdio: 'inherit',
    windowsHide: true,
  });
  children.add(child);
  child.once('exit', () => children.delete(child));
  return child;
}

function stopChildren() {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (!child.killed) child.kill();
  }
}

function probeVite({ get = http.get, url = viteUrl } = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (ready) => {
      if (settled) return;
      settled = true;
      resolve(ready);
    };
    let request;
    try {
      request = get(url, (response) => {
        let body = '';
        response.setEncoding?.('utf8');
        response.on('data', (chunk) => {
          body += chunk;
          if (body.length > 64 * 1024) {
            response.destroy?.();
            finish(false);
          }
        });
        response.once('error', () => finish(false));
        response.once('end', () => finish(
          response.statusCode === 200
          && body.includes('<title>小念</title>')
          && /\bid=["']app["']/.test(body),
        ));
      });
    } catch (_) {
      finish(false);
      return;
    }
    request.setTimeout(500, () => {
      request.destroy();
      finish(false);
    });
    request.once('error', () => finish(false));
  });
}

function createViteArguments(viteCli) {
  return [viteCli, '--config', viteConfig];
}

function createElectronArguments(args = process.argv.slice(2)) {
  return [...args, projectRoot];
}

async function waitForVite(vite, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (vite.exitCode !== null) throw new Error(`Vite exited before becoming ready (${vite.exitCode})`);
    if (await probeVite()) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('Timed out waiting for Vite on http://127.0.0.1:5174');
}

async function main() {
  const viteCli = path.join(path.dirname(require.resolve('vite')), '..', '..', 'bin', 'vite.js');
  const electronBinary = require('electron');
  const vite = spawnChild(process.execPath, createViteArguments(viteCli), createFrontendEnvironment());
  await waitForVite(vite);

  const env = { ...process.env, XIAONIAN_ELECTRON_DEV: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const electron = spawnChild(electronBinary, createElectronArguments(), env);
  const exitCode = await new Promise((resolve, reject) => {
    electron.once('error', reject);
    electron.once('exit', (code) => resolve(code ?? 1));
  });
  stopChildren();
  process.exitCode = exitCode;
}

if (require.main === module) {
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      stopChildren();
      process.exitCode = 0;
    });
  }
  process.once('exit', stopChildren);
  void main().catch((error) => {
    stopChildren();
    process.stderr.write(`Electron development startup failed: ${error?.message || error}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  createElectronArguments,
  createFrontendEnvironment,
  createViteArguments,
  probeVite,
  viteConfig,
  viteUrl,
  waitForVite,
};
