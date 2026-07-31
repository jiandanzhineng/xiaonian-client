#!/usr/bin/env node

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  DEFAULT_PYPI_MIRROR,
  installBleRequirements,
  pipSourcePlan,
  pythonRuntimeEnvironment,
  validateIndexUrl,
} = require('./setup-runtime');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-python-sources-'));
const setupSource = fs.readFileSync(path.join(__dirname, 'setup-runtime.js'), 'utf8');
const python = path.join(tempDir, 'python3');
const requirements = path.join(tempDir, 'requirements.txt');
fs.writeFileSync(python, 'fixture');
fs.writeFileSync(requirements, 'bleak>=0.22,<2\n');

const logger = { log() {}, warn() {} };

try {
  assert.match(setupSource, /Windows 本机 \$\{target\.label\} 尚未交付/);
  assert.match(setupSource, /throw new Error\(`Windows 本机 \$\{target\.label\}/);
  assert.strictEqual(validateIndexUrl('https://packages.example.com/simple/'), 'https://packages.example.com/simple');
  assert.strictEqual(validateIndexUrl('http://localhost:8080/simple/'), 'http://localhost:8080/simple');
  assert.throws(() => validateIndexUrl('http://packages.example.com/simple'), /必须使用 HTTPS/);
  assert.throws(() => validateIndexUrl('https://token@packages.example.com/simple'), /账号或密码/);
  assert.throws(() => validateIndexUrl('https://packages.example.com/simple?token=secret'), /查询参数或片段/);

  const defaultPlan = pipSourcePlan({ rootDir: tempDir, env: {} });
  assert.deepStrictEqual(defaultPlan.map((attempt) => attempt.id), ['current-config', 'domestic-mirror']);
  assert.deepStrictEqual(defaultPlan[1].args, ['--index-url', DEFAULT_PYPI_MIRROR]);

  const wheelhouse = path.join(tempDir, 'offline', 'python-wheels');
  fs.mkdirSync(wheelhouse, { recursive: true });
  fs.writeFileSync(path.join(wheelhouse, 'bleak-1.0.0-py3-none-any.whl'), 'fixture');
  const offlinePlan = pipSourcePlan({ rootDir: tempDir, env: {} });
  assert.strictEqual(offlinePlan[0].id, 'offline-wheelhouse');
  assert.deepStrictEqual(offlinePlan[0].args, ['--no-index', '--find-links', wheelhouse]);
  const strictOfflinePlan = pipSourcePlan({ rootDir: tempDir, env: { ST_IOT_REQUIRE_OFFLINE: '1' } });
  assert.deepStrictEqual(strictOfflinePlan.map((attempt) => attempt.id), ['offline-wheelhouse']);
  assert.throws(() => pipSourcePlan({
    rootDir: path.join(tempDir, 'no-offline'),
    env: { ST_IOT_REQUIRE_OFFLINE: '1' },
  }), /缺少 BLE wheelhouse/);

  assert.throws(() => pipSourcePlan({
    rootDir: path.join(tempDir, 'no-offline'),
    env: { ST_IOT_PYPI_INDEX_URLS: 'http://packages.example.com/simple' },
  }), /必须使用 HTTPS/);

  const strictPythonEnv = pythonRuntimeEnvironment({
    PATH: process.env.PATH,
    HOME: tempDir,
    ST_IOT_REQUIRE_OFFLINE: '1',
    ST_IOT_PYTHON_WHEELHOUSE: wheelhouse,
    PYTHONPATH: path.join(tempDir, 'hostile-pythonpath'),
    PYTHONHOME: path.join(tempDir, 'hostile-pythonhome'),
    PIP_CONFIG_FILE: path.join(tempDir, 'hostile-pip.ini'),
    HTTPS_PROXY: 'http://127.0.0.1:9',
  });
  assert.strictEqual(strictPythonEnv.PYTHONPATH, undefined);
  assert.strictEqual(strictPythonEnv.PYTHONHOME, undefined);
  assert.strictEqual(strictPythonEnv.HTTPS_PROXY, undefined);
  assert.strictEqual(strictPythonEnv.PYTHONNOUSERSITE, '1');
  assert.strictEqual(strictPythonEnv.PYTHONSAFEPATH, '1');
  assert.notStrictEqual(strictPythonEnv.PIP_CONFIG_FILE, path.join(tempDir, 'hostile-pip.ini'));

  const calls = [];
  let installed = false;
  const callerEnv = { HOME: tempDir };
  const fallback = installBleRequirements({
    python,
    requirements,
    rootDir: path.join(tempDir, 'no-offline'),
    env: callerEnv,
    logger,
    runImpl(_command, args, options) {
      calls.push({ args, env: options.env });
      if (args.includes('-c')) return { status: installed ? 0 : 1, stderr: installed ? '' : 'missing bleak' };
      if (args.includes(DEFAULT_PYPI_MIRROR)) {
        installed = true;
        return { status: 0 };
      }
      return { status: 1 };
    },
  });
  assert.strictEqual(fallback.ok, true);
  assert.strictEqual(fallback.source, 'domestic-mirror');
  assert.strictEqual(fallback.failures.length, 1);
  assert.ok(calls.some((call) => call.args.includes(DEFAULT_PYPI_MIRROR)));
  assert.strictEqual(callerEnv.PIP_INDEX_URL, undefined, 'fallback must not mutate the caller environment');

  let imported = false;
  const offline = installBleRequirements({
    python,
    requirements,
    rootDir: tempDir,
    env: {},
    logger,
    runImpl(_command, args) {
      if (args.includes('-c')) return { status: imported ? 0 : 1, stderr: '' };
      assert.ok(args.includes('--no-index'));
      imported = true;
      return { status: 0 };
    },
  });
  assert.strictEqual(offline.source, 'offline-wheelhouse');

  const falseGreen = installBleRequirements({
    python,
    requirements,
    rootDir: path.join(tempDir, 'no-offline'),
    env: { ST_IOT_DISABLE_MIRRORS: '1' },
    logger,
    runImpl(_command, args) {
      return args.includes('-c')
        ? { status: 1, stderr: 'cannot import bleak' }
        : { status: 0 };
    },
  });
  assert.strictEqual(falseGreen.ok, false, 'pip exit zero must not pass when bleak cannot be imported');
  assert.deepStrictEqual(falseGreen.failures.map((failure) => failure.source), ['current-config']);

  const pollutedCheck = require('./setup-runtime').checkRuntime({
    python,
    env: {
      ST_IOT_REQUIRE_OFFLINE: '1',
      PYTHONPATH: path.join(tempDir, 'fake-bleak'),
    },
    runImpl(_command, args, options) {
      assert.deepStrictEqual(args.slice(0, 2), ['-I', '-c']);
      return { status: options.env.PYTHONPATH ? 0 : 1, stderr: 'missing from isolated venv' };
    },
  });
  assert.strictEqual(pollutedCheck.ok, false, 'external PYTHONPATH must not satisfy strict BLE readiness');

  const { RUNTIME_TARGETS, resolveTarget, venvPython } = require('./setup-runtime');
  assert.strictEqual(resolveTarget('mdns').checkModule, 'zeroconf');
  assert.strictEqual(resolveTarget().id, 'ble', 'default target must remain BLE for backward compatibility');
  assert.throws(() => resolveTarget('unknown-target'), /未知运行时目标/);
  assert.match(RUNTIME_TARGETS.mdns.venvDir, /\.venv-mdns$/);
  assert.match(RUNTIME_TARGETS.mdns.requirements, /requirements-mdns\.txt$/);
  assert.match(venvPython(RUNTIME_TARGETS.mdns.venvDir), /\.venv-mdns[\\/]/);

  let mdnsImported = false;
  const mdnsFallback = installBleRequirements({
    python,
    requirements,
    rootDir: path.join(tempDir, 'no-offline'),
    env: {},
    logger,
    checkModule: 'zeroconf',
    targetLabel: 'mDNS',
    runImpl(_command, args) {
      if (args.includes('-c')) {
        assert.ok(args.some((arg) => arg.includes('zeroconf')), 'mdns target must check zeroconf, not bleak');
        return { status: mdnsImported ? 0 : 1, stderr: '' };
      }
      mdnsImported = true;
      return { status: 0 };
    },
  });
  assert.strictEqual(mdnsFallback.ok, true);

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: [
      'offline wheelhouse has first priority',
      'strict offline mode rejects every Python network fallback',
      'current pip source falls back to a domestic mirror',
      'invalid and credential-bearing Python indexes fail closed',
      'pip fallback does not mutate the caller environment',
      'pip exit zero cannot hide a missing bleak runtime',
      'strict Python checks ignore external import and pip configuration',
      'Python mirror fallback can be explicitly disabled',
      'Windows BLE cannot be reported as installed',
      'mdns target resolves its own venv, requirements, and check module',
      'unknown runtime target is rejected',
      'mdns install path checks zeroconf instead of bleak',
    ],
  }, null, 2));
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
