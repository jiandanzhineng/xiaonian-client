'use strict';

const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const projectRoot = path.join(__dirname, '..');
const children = new Set();
let stopping = false;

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

function probeVite() {
  return new Promise((resolve) => {
    const request = http.get('http://127.0.0.1:5174/', (response) => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 500);
    });
    request.setTimeout(500, () => request.destroy());
    request.once('error', () => resolve(false));
  });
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
  const vite = spawnChild(process.execPath, [
    viteCli,
    '--host', '127.0.0.1',
    '--port', '5174',
    '--strictPort',
  ]);
  await waitForVite(vite);

  const env = { ...process.env, XIAONIAN_ELECTRON_DEV: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const electron = spawnChild(electronBinary, [projectRoot], env);
  const exitCode = await new Promise((resolve, reject) => {
    electron.once('error', reject);
    electron.once('exit', (code) => resolve(code ?? 1));
  });
  stopChildren();
  process.exitCode = exitCode;
}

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
