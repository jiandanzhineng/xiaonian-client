'use strict';

const { randomUUID } = require('crypto');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');
const { DEVELOPMENT_INSTANCE_CONFLICT_EXIT_CODE } = require('../electron/processExitCodes');

const projectRoot = path.join(__dirname, '..');
const viteUrl = 'http://127.0.0.1:5174/';
const viteConfig = path.join(projectRoot, 'frontend', 'vite.config.mjs');
const children = new Set();
const DEVELOPMENT_INSTANCE_ENV = 'XIAONIAN_VITE_INSTANCE_ID';
const DEVELOPMENT_INSTANCE_HEADER = 'x-xiaonian-dev-instance';
const DEVELOPMENT_INSTANCE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const FRONTEND_ENVIRONMENT_KEYS = new Set([
  'ALLUSERSPROFILE', 'APPDATA', 'COMSPEC', 'HOME', 'HOMEDRIVE', 'HOMEPATH',
  'LANG', 'LC_ALL', 'LOCALAPPDATA', 'NO_COLOR', 'NUMBER_OF_PROCESSORS', 'OS',
  'PATH', 'PATHEXT', 'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)',
  'PROGRAMW6432', 'PSMODULEPATH', 'PUBLIC', 'SHELL', 'SYSTEMDRIVE', 'SYSTEMROOT',
  'TEMP', 'TERM', 'TMP', 'TMPDIR', 'USER', 'USERDOMAIN', 'USERNAME', 'USERPROFILE',
  'WINDIR',
]);

function normalizeDevelopmentInstanceId(value) {
  const instanceId = String(value || '').toLowerCase();
  if (!DEVELOPMENT_INSTANCE_PATTERN.test(instanceId)) {
    throw new TypeError('Development instance id must be a UUID v4');
  }
  return instanceId;
}

function createFrontendEnvironment(source = process.env, instanceId) {
  const environment = {};
  for (const [name, value] of Object.entries(source || {})) {
    if (FRONTEND_ENVIRONMENT_KEYS.has(name.toUpperCase())) environment[name] = value;
  }
  environment.NODE_ENV = 'development';
  if (instanceId !== undefined) {
    environment[DEVELOPMENT_INSTANCE_ENV] = normalizeDevelopmentInstanceId(instanceId);
  }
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

function signalChildren(childSet, signal = 'SIGTERM') {
  let signaled = 0;
  for (const child of childSet) {
    if (child.exitCode !== null) continue;
    if (child.kill(signal)) signaled += 1;
  }
  return signaled;
}

function stopChildren(signal = 'SIGTERM') {
  return signalChildren(children, signal);
}

function probeVite({ get = http.get, url = viteUrl, expectedInstanceId } = {}) {
  let instanceId;
  try {
    instanceId = normalizeDevelopmentInstanceId(expectedInstanceId);
  } catch (_) {
    return Promise.resolve(false);
  }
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
          && /\bid=["']app["']/.test(body)
          && response.headers?.[DEVELOPMENT_INSTANCE_HEADER] === instanceId,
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

function developmentElectronExitError(exitCode) {
  if (exitCode !== DEVELOPMENT_INSTANCE_CONFLICT_EXIT_CODE) return null;
  return new Error('Another XiaoNian Electron process owns the development windows; quit it before restarting');
}

async function waitForVite(vite, { timeoutMs = 30_000, expectedInstanceId } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (vite.exitCode !== null) throw new Error(`Vite exited before becoming ready (${vite.exitCode})`);
    if (await probeVite({ expectedInstanceId })) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('Timed out waiting for Vite on http://127.0.0.1:5174');
}

async function main() {
  const viteCli = path.join(path.dirname(require.resolve('vite')), '..', '..', 'bin', 'vite.js');
  const electronBinary = require('electron');
  const instanceId = randomUUID();
  const vite = spawnChild(
    process.execPath,
    createViteArguments(viteCli),
    createFrontendEnvironment(process.env, instanceId),
  );
  await waitForVite(vite, { expectedInstanceId: instanceId });

  const env = { ...process.env, XIAONIAN_ELECTRON_DEV: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const electron = spawnChild(electronBinary, createElectronArguments(), env);
  const exitCode = await new Promise((resolve, reject) => {
    electron.once('error', reject);
    electron.once('exit', (code) => resolve(code ?? 1));
  });
  const exitError = developmentElectronExitError(exitCode);
  if (exitError) throw exitError;
  stopChildren();
  process.exitCode = exitCode;
}

if (require.main === module) {
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => {
      stopChildren(signal);
      process.exitCode = 0;
    });
  }
  process.once('exit', () => stopChildren());
  void main().catch((error) => {
    stopChildren();
    process.stderr.write(`Electron development startup failed: ${error?.message || error}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  DEVELOPMENT_INSTANCE_ENV,
  DEVELOPMENT_INSTANCE_HEADER,
  createElectronArguments,
  createFrontendEnvironment,
  createViteArguments,
  developmentElectronExitError,
  normalizeDevelopmentInstanceId,
  probeVite,
  signalChildren,
  viteConfig,
  viteUrl,
  waitForVite,
};
