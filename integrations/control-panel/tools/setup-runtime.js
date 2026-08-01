#!/usr/bin/env node

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_PYPI_MIRROR = 'https://pypi.tuna.tsinghua.edu.cn/simple';

const RUNTIME_TARGETS = {
  ble: {
    id: 'ble',
    label: 'BLE',
    venvDir: path.join(ROOT_DIR, '.venv-ble'),
    requirements: path.join(ROOT_DIR, 'backend', 'inner-tools', 'requirements.txt'),
    checkModule: 'bleak',
  },
  mdns: {
    id: 'mdns',
    label: 'mDNS',
    venvDir: path.join(ROOT_DIR, '.venv-mdns'),
    requirements: path.join(ROOT_DIR, 'backend', 'inner-tools', 'requirements-mdns.txt'),
    checkModule: 'zeroconf',
  },
};

function resolveTarget(id = 'ble') {
  const target = RUNTIME_TARGETS[String(id || 'ble')];
  if (!target) throw new Error(`未知运行时目标：${id}`);
  return target;
}

const VENV_DIR = RUNTIME_TARGETS.ble.venvDir;
const REQUIREMENTS = RUNTIME_TARGETS.ble.requirements;

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT_DIR,
    stdio: options.capture ? 'pipe' : 'inherit',
    encoding: options.capture ? 'utf8' : undefined,
    env: options.env || process.env,
  });
  return result;
}

function pythonRuntimeEnvironment(env = process.env, { strict = env.ST_IOT_REQUIRE_OFFLINE === '1' } = {}) {
  if (!strict) return { ...env };
  const allowed = new Set([
    'PATH', 'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH',
    'TMPDIR', 'TMP', 'TEMP', 'SYSTEMROOT', 'WINDIR', 'COMSPEC',
    'PATHEXT', 'LANG', 'LC_ALL', 'CI', 'ST_IOT_REQUIRE_OFFLINE',
    'ST_IOT_DISABLE_MIRRORS', 'CUNZHI_BLE_PYTHON_BIN',
    'ST_IOT_PYTHON_WHEELHOUSE',
  ]);
  const clean = {};
  for (const [key, value] of Object.entries(env)) {
    if (allowed.has(key.toUpperCase())) clean[key] = value;
  }
  clean.PYTHONNOUSERSITE = '1';
  clean.PYTHONSAFEPATH = '1';
  clean.PIP_CONFIG_FILE = process.platform === 'win32' ? 'NUL' : '/dev/null';
  clean.PIP_DISABLE_PIP_VERSION_CHECK = '1';
  return clean;
}

function findPython() {
  const explicit = String(process.env.CUNZHI_BLE_PYTHON_BIN || '').trim();
  const candidates = process.env.ST_IOT_REQUIRE_OFFLINE === '1'
    ? [explicit].filter(Boolean)
    : [explicit, process.platform === 'win32' ? 'py' : 'python3', 'python'].filter(Boolean);
  for (const command of candidates) {
    const args = command === 'py' ? ['-3', '--version'] : ['--version'];
    const result = run(command, args, { capture: true, env: pythonRuntimeEnvironment() });
    if (!result.error && result.status === 0) return { command, prefix: command === 'py' ? ['-3'] : [] };
  }
  return null;
}

function venvPython(venvDir = VENV_DIR) {
  return process.platform === 'win32'
    ? path.join(venvDir, 'Scripts', 'python.exe')
    : path.join(venvDir, 'bin', 'python3');
}

function checkRuntime({
  python = venvPython(),
  env = process.env,
  runImpl = run,
  checkModule = RUNTIME_TARGETS.ble.checkModule,
} = {}) {
  if (!fs.existsSync(python)) return { ok: false, python, reason: 'virtual environment missing' };
  const strict = env.ST_IOT_REQUIRE_OFFLINE === '1';
  const result = runImpl(python, [...(strict ? ['-I'] : []), '-c', `import ${checkModule}`], {
    capture: true,
    env: pythonRuntimeEnvironment(env, { strict }),
  });
  return {
    ok: !result.error && result.status === 0,
    python,
    reason: result.error?.message || String(result.stderr || '').trim(),
  };
}

function validateIndexUrl(value, label = 'Python 依赖源') {
  let parsed;
  try {
    parsed = new URL(String(value || '').trim());
  } catch (error) {
    throw new Error(`${label}地址无效：${value}`, { cause: error });
  }
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback)) {
    throw new Error(`${label}必须使用 HTTPS，本机测试地址除外。`);
  }
  if (parsed.username || parsed.password) throw new Error(`${label}不能在地址中包含账号或密码。`);
  if (parsed.search || parsed.hash) throw new Error(`${label}不能包含查询参数或片段。`);
  return parsed.href.replace(/\/$/, '');
}

function existingWheelhouse(rootDir = ROOT_DIR, env = process.env) {
  const candidates = [
    env.ST_IOT_PYTHON_WHEELHOUSE,
    path.join(rootDir, 'offline', 'python-wheels', `${process.platform}-${process.arch}`),
    path.join(rootDir, 'offline', 'python-wheels'),
    path.resolve(rootDir, '..', '..', 'offline', 'python-wheels', `${process.platform}-${process.arch}`),
    path.resolve(rootDir, '..', '..', 'offline', 'python-wheels'),
  ].filter(Boolean).map((candidate) => path.resolve(candidate));
  return Array.from(new Set(candidates)).find((candidate) => {
    if (!fs.statSync(candidate, { throwIfNoEntry: false })?.isDirectory()) return false;
    return fs.readdirSync(candidate).some((file) => file.endsWith('.whl'));
  }) || '';
}

function pipSourcePlan({ rootDir = ROOT_DIR, env = process.env, targetLabel = 'BLE' } = {}) {
  const attempts = [];
  const wheelhouse = existingWheelhouse(rootDir, env);
  if (wheelhouse) {
    attempts.push({
      id: 'offline-wheelhouse',
      label: `随包离线 ${targetLabel} 依赖`,
      args: ['--no-index', '--find-links', wheelhouse],
    });
  }

  if (env.ST_IOT_REQUIRE_OFFLINE === '1') {
    if (!wheelhouse) throw new Error(`完整离线模式缺少 ${targetLabel} wheelhouse，已拒绝联网回退。`);
    return attempts;
  }

  const explicitIndexes = String(env.ST_IOT_PYPI_INDEX_URLS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean)
    .map((value) => validateIndexUrl(value));
  const seen = new Set();
  for (const [index, indexUrl] of explicitIndexes.entries()) {
    if (seen.has(indexUrl)) continue;
    seen.add(indexUrl);
    attempts.push({
      id: `user-index-${index + 1}`,
      label: `用户 Python 依赖源 ${index + 1}`,
      args: ['--index-url', indexUrl],
    });
  }

  attempts.push({ id: 'current-config', label: '当前 Python 依赖源', args: [] });
  const configuredIndex = String(env.PIP_INDEX_URL || '').replace(/\/$/, '');
  if (env.ST_IOT_DISABLE_MIRRORS !== '1'
      && configuredIndex !== DEFAULT_PYPI_MIRROR
      && !seen.has(DEFAULT_PYPI_MIRROR)) {
    attempts.push({
      id: 'domestic-mirror',
      label: '国内备用 Python 依赖源',
      args: ['--index-url', DEFAULT_PYPI_MIRROR],
    });
  }
  return attempts;
}

function installBleRequirements({
  python = venvPython(),
  rootDir = ROOT_DIR,
  requirements = REQUIREMENTS,
  env = process.env,
  runImpl = run,
  logger = console,
  checkModule = RUNTIME_TARGETS.ble.checkModule,
  targetLabel = 'BLE',
} = {}) {
  const failures = [];
  const strict = env.ST_IOT_REQUIRE_OFFLINE === '1';
  const attemptEnv = pythonRuntimeEnvironment(env, { strict });
  for (const source of pipSourcePlan({ rootDir, env, targetLabel })) {
    logger.log(`正在使用${source.label}准备 ${targetLabel} 运行环境...`);
    const install = runImpl(python, [
      ...(strict ? ['-I'] : []),
      '-m',
      'pip',
      'install',
      '--disable-pip-version-check',
      '--retries',
      '1',
      '--timeout',
      '30',
      ...source.args,
      '--requirement',
      requirements,
    ], { env: attemptEnv });
    const runtime = !install.error && install.status === 0
      ? checkRuntime({ python, env: attemptEnv, runImpl, checkModule })
      : { ok: false, reason: install.error?.message || `pip 退出代码 ${install.status ?? '未知'}` };
    if (runtime.ok) return { ok: true, source: source.id, failures };
    failures.push({ source: source.id, label: source.label, detail: runtime.reason || `${checkModule} 导入失败` });
    logger.warn(`${source.label}未完成，正在尝试下一来源。`);
  }
  return { ok: false, failures };
}

function main() {
  const targetArg = process.argv.find((arg) => arg.startsWith('--target='));
  const target = resolveTarget(targetArg ? targetArg.slice('--target='.length) : 'mdns');

  if (process.argv.includes('--check')) {
    const status = checkRuntime({ python: venvPython(target.venvDir), checkModule: target.checkModule });
    console.log(JSON.stringify(status));
    process.exitCode = status.ok ? 0 : 1;
    return;
  }

  if (target.id === 'ble' && process.platform === 'win32') {
    throw new Error(`Windows 本机 ${target.label} 尚未交付；当前 Windows 版本仅支持 MQTT 设备接入，不能把 ${target.label} 标为安装完成。`);
  }

  const python = findPython();
  if (!python) throw new Error(`未找到 Python 3，无法准备 ${target.label} 运行时`);
  if (!fs.existsSync(target.requirements)) throw new Error(`缺少 ${target.label} 依赖清单：${target.requirements}`);

  const python3 = venvPython(target.venvDir);
  if (!fs.existsSync(python3)) {
    const create = run(python.command, [...python.prefix, '-m', 'venv', target.venvDir], {
      env: pythonRuntimeEnvironment(),
    });
    if (create.error || create.status !== 0) throw new Error(`创建 ${target.label} Python 隔离环境失败`);
  }

  const install = installBleRequirements({
    python: python3,
    requirements: target.requirements,
    checkModule: target.checkModule,
    targetLabel: target.label,
  });
  if (!install.ok) {
    const detail = install.failures.map((failure) => `${failure.label}：${failure.detail}`).join('；');
    throw new Error(`安装 ${target.label} Python 依赖失败。${detail}`);
  }

  const status = checkRuntime({ python: python3, checkModule: target.checkModule });
  if (!status.ok) throw new Error(`${target.label} 运行时验证失败：${status.reason || 'unknown error'}`);
  console.log(`${target.label} 运行时已就绪：${status.python}`);

  if (target.checkModule === 'bleak' && process.platform === 'darwin') {
    ensureMacBluetoothPermission(python3);
  }
}

function ensureMacBluetoothPermission(pythonBin) {
  try {
    const res = run(pythonBin, ['-c', 'import sys,os;p=os.path.realpath(sys.executable);print(os.path.join(os.path.dirname(os.path.dirname(p)),"Resources","Python.app","Contents","Info.plist"))'], { capture: true });
    if (res.error || res.status !== 0) return;
    const plistPath = String(res.stdout || '').trim();
    if (!plistPath || !fs.existsSync(plistPath)) return;

    let content = fs.readFileSync(plistPath, 'utf8');
    const hasDesc = content.includes('NSBluetoothAlwaysUsageDescription');
    if (!hasDesc) {
      content = content.replace('</dict>\n</plist>', '\t<key>NSBluetoothAlwaysUsageDescription</key>\n\t<string>ST IoT Bridge uses Bluetooth to communicate with nearby BLE devices.</string>\n</dict>\n</plist>');
      fs.writeFileSync(plistPath, content, 'utf8');
    }

    const appDir = path.dirname(path.dirname(plistPath));
    const entitlementsPath = path.join(path.dirname(plistPath), 'ble-entitlements.plist');
    const entitlementsContent = '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n'
      + '<plist version="1.0"><dict>\n'
      + '<key>com.apple.security.device.bluetooth</key><true/>\n'
      + '<key>com.apple.security.cs.allow-jit</key><true/>\n'
      + '<key>com.apple.security.cs.allow-unsigned-executable-memory</key><true/>\n'
      + '<key>com.apple.security.cs.disable-library-validation</key><true/>\n'
      + '</dict></plist>\n';
    fs.writeFileSync(entitlementsPath, entitlementsContent, 'utf8');

    const csRes = run('codesign', ['--force', '--sign', '-', '--options', 'runtime', '--entitlements', entitlementsPath, '--deep', appDir], { capture: true });
    try { fs.unlinkSync(entitlementsPath); } catch (_) {}

    if (csRes.error || csRes.status !== 0) {
      console.log('提示：未能自动授予 Python 蓝牙权限，可能需要手动授权。');
      console.log('  可在终端执行: tccutil reset Bluetooth org.python.python');
      return;
    }
    console.log('macOS: Python.app 已签名（含硬运行时）并授予蓝牙权限。');
  } catch (_) {}
}

module.exports = {
  DEFAULT_PYPI_MIRROR,
  RUNTIME_TARGETS,
  resolveTarget,
  checkRuntime,
  existingWheelhouse,
  installBleRequirements,
  pipSourcePlan,
  pythonRuntimeEnvironment,
  validateIndexUrl,
  venvPython,
};

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error?.message || String(error));
    process.exitCode = 1;
  }
}
