#!/usr/bin/env node

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const VENV_DIR = path.join(ROOT_DIR, '.venv-ble');
const REQUIREMENTS = path.join(ROOT_DIR, 'backend', 'inner-tools', 'requirements.txt');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT_DIR,
    stdio: options.capture ? 'pipe' : 'inherit',
    encoding: options.capture ? 'utf8' : undefined,
    env: process.env,
  });
  return result;
}

function findPython() {
  const explicit = String(process.env.CUNZHI_BLE_PYTHON_BIN || '').trim();
  const candidates = [explicit, process.platform === 'win32' ? 'py' : 'python3', 'python'].filter(Boolean);
  for (const command of candidates) {
    const args = command === 'py' ? ['-3', '--version'] : ['--version'];
    const result = run(command, args, { capture: true });
    if (!result.error && result.status === 0) return { command, prefix: command === 'py' ? ['-3'] : [] };
  }
  return null;
}

function venvPython() {
  return process.platform === 'win32'
    ? path.join(VENV_DIR, 'Scripts', 'python.exe')
    : path.join(VENV_DIR, 'bin', 'python3');
}

function checkRuntime() {
  const python = venvPython();
  if (!fs.existsSync(python)) return { ok: false, python, reason: 'virtual environment missing' };
  const result = run(python, ['-c', 'import bleak'], { capture: true });
  return {
    ok: !result.error && result.status === 0,
    python,
    reason: result.error?.message || String(result.stderr || '').trim(),
  };
}

function main() {
  if (process.argv.includes('--check')) {
    const status = checkRuntime();
    console.log(JSON.stringify(status));
    process.exitCode = status.ok ? 0 : 1;
    return;
  }

  if (process.platform === 'win32') {
    console.log('当前 Windows 构建不启用本机 BLE 桥，MQTT 路径不需要 Python 运行时。');
    return;
  }

  const python = findPython();
  if (!python) throw new Error('未找到 Python 3，无法准备 BLE 运行时');
  if (!fs.existsSync(REQUIREMENTS)) throw new Error(`缺少 BLE 依赖清单：${REQUIREMENTS}`);

  if (!fs.existsSync(venvPython())) {
    const create = run(python.command, [...python.prefix, '-m', 'venv', VENV_DIR]);
    if (create.error || create.status !== 0) throw new Error('创建 BLE Python 隔离环境失败');
  }

  const install = run(venvPython(), [
    '-m',
    'pip',
    'install',
    '--disable-pip-version-check',
    '--requirement',
    REQUIREMENTS,
  ]);
  if (install.error || install.status !== 0) throw new Error('安装 BLE Python 依赖失败');

  const status = checkRuntime();
  if (!status.ok) throw new Error(`BLE 运行时验证失败：${status.reason || 'unknown error'}`);
  console.log(`BLE 运行时已就绪：${status.python}`);
}

try {
  main();
} catch (error) {
  console.error(error?.message || String(error));
  process.exitCode = 1;
}
