const express = require('express');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { browserApiCors } = require('../middleware/browserApiAccess');

const installRouteBootstrapRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'st-install-route-bootstrap-'));
const originalInstallRouteDataDir = process.env.BACKEND_DATA_DIR;
process.env.BACKEND_DATA_DIR = path.join(installRouteBootstrapRoot, 'backend-data');

jest.mock('child_process', () => ({
  exec: jest.fn((cmd, options, callback) => callback(new Error('not listening'), '')),
  spawn: jest.fn(() => ({ unref: jest.fn() })),
}));

const childProcess = require('child_process');
const installRouteModule = process.env.ST_IOT_INSTALL_ROUTE_MODULE || '../routes/install';
const installRouter = require(installRouteModule);

let installerChildPidSequence = 220_000;

function installerIdentity(platform, pid) {
  if (platform === 'win32') return `windows-cim-creation:${638800000000000000n + BigInt(pid)}`;
  if (platform === 'linux') return `linux-proc-start:${pid * 10}`;
  return 'posix-ps-lstart:Mon Jul 27 12:00:00 2026';
}

function enableInstallerHandshake(child, {
  autoReady = true,
  platform = process.platform,
  pid = ++installerChildPidSequence,
  processIdentity = installerIdentity(platform, pid),
  nonce = '11111111-2222-4333-8444-555555555555',
  ackSendError = null,
} = {}) {
  child.pid = pid;
  child.connected = true;
  let settleAcknowledgement;
  let acknowledgementSettled = false;
  const acknowledgement = new Promise((resolve) => { settleAcknowledgement = resolve; });
  const settle = (value) => {
    if (acknowledgementSettled) return;
    acknowledgementSettled = true;
    settleAcknowledgement(value);
  };
  child.send = jest.fn((message, callback) => {
    if (ackSendError) {
      process.nextTick(() => {
        settle(false);
        callback?.(ackSendError);
      });
      return false;
    }
    const accepted = message?.type === installRouter.__test.INSTALLER_READY_ACK_TYPE
      && message?.nonce === nonce;
    settle(accepted);
    process.nextTick(() => callback?.(null));
    return accepted;
  });
  child.waitForInstallerAck = (timeoutMs = 100) => new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), timeoutMs);
    acknowledgement.then((accepted) => {
      clearTimeout(timer);
      resolve(accepted);
    });
  });
  child.installerReadyAcknowledged = () => acknowledgementSettled;
  child.emitInstallerReady = (overrides = {}) => child.emit('message', {
    type: installRouter.__test.INSTALLER_READY_MESSAGE_TYPE,
    pid,
    processIdentity,
    nonce,
    ...overrides,
  });
  if (autoReady) process.nextTick(() => child.emitInstallerReady());
  return child;
}

function mockResponse(body, { status = 200, contentType = 'application/json' } = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: jest.fn(() => contentType) },
    text: jest.fn(async () => text),
  };
}

function createChildProcessMock({
  code = 0,
  stdout = '',
  stderr = '',
  platform = process.platform,
  handshake = true,
  ackSendError = null,
} = {}) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = jest.fn();
  child.unref = jest.fn();
  if (handshake) enableInstallerHandshake(child, { platform, ackSendError });
  process.nextTick(async () => {
    if (handshake && !await child.waitForInstallerAck()) {
      child.stderr.emit('data', 'installer ready acknowledgement failed\n');
      child.emit('close', 1, null);
      return;
    }
    if (stdout) child.stdout.emit('data', stdout);
    if (stderr) child.stderr.emit('data', stderr);
    child.emit('close', code, null);
  });
  return child;
}

function createApp(targetRouter = installRouter) {
  const app = express();
  app.use(express.json());
  app.use('/api/install', targetRouter);
  return app;
}

function createGuardedApp() {
  const app = express();
  app.use(express.json());
  app.use('/api', browserApiCors);
  app.use('/api/install', installRouter);
  return app;
}

function createDirectResponse() {
  let statusCode = 200;
  let resolveCompleted;
  const completed = new Promise((resolve) => { resolveCompleted = resolve; });
  const res = {
    status(code) {
      statusCode = code;
      return res;
    },
    json(body) {
      resolveCompleted({ status: statusCode, body });
      return res;
    },
  };
  return { res, completed };
}

describe('install routes', () => {
  let tempDir;
  let previousDir;
  let previousManagedDir;
  let previousDataDir;
  let previousFetch;

  beforeEach(() => {
    installRouter.__test.resetState();
    installRouter.__test.setGlobalInstallActivityInspector(jest.fn().mockResolvedValue({ active: false, ports: [] }));
    childProcess.exec.mockClear();
    childProcess.spawn.mockClear();
    childProcess.exec.mockImplementation((cmd, options, callback) => callback(new Error('not listening'), ''));
    childProcess.spawn.mockImplementation(() => createChildProcessMock());
    previousFetch = global.fetch;
    global.fetch = jest.fn();
    previousDir = process.env.SILLYTAVERN_DIR;
    previousManagedDir = process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR;
    previousDataDir = process.env.BACKEND_DATA_DIR;
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-install-route-'));
    process.env.BACKEND_DATA_DIR = path.join(tempDir, 'backend-data');
    fs.mkdirSync(path.join(tempDir, 'default'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'public'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'default', 'config.yaml'), 'enableServerPlugins: true\n', 'utf8');
    process.env.SILLYTAVERN_DIR = tempDir;
  });

  afterEach(() => {
    installRouter.__test.resetState();
    delete process.env.ST_IOT_TAVERN_START_TIMEOUT_MS;
    if (previousDir === undefined) delete process.env.SILLYTAVERN_DIR;
    else process.env.SILLYTAVERN_DIR = previousDir;
    if (previousManagedDir === undefined) delete process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR;
    else process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR = previousManagedDir;
    if (previousDataDir === undefined) delete process.env.BACKEND_DATA_DIR;
    else process.env.BACKEND_DATA_DIR = previousDataDir;
    global.fetch = previousFetch;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  afterAll(() => {
    installRouter.__test.resetState();
    if (originalInstallRouteDataDir === undefined) delete process.env.BACKEND_DATA_DIR;
    else process.env.BACKEND_DATA_DIR = originalInstallRouteDataDir;
    fs.rmSync(installRouteBootstrapRoot, { recursive: true, force: true });
  });

  function mockListeningPorts(ports = []) {
    childProcess.exec.mockImplementation((cmd, options, callback) => {
      const match = String(cmd).match(/(?:TCP:|:)(\d+)/);
      const port = match ? Number(match[1]) : 0;
      if (ports.includes(port)) {
        callback(null, `node 123 apple 9u IPv4 TCP *:${port} (LISTEN)`);
        return;
      }
      callback(new Error('not listening'), '');
    });
  }

  it('reports installer availability and copied plugin files before opening SillyTavern', async () => {
    fs.mkdirSync(path.join(tempDir, 'plugins', 'st-iot-bridge'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'plugins', 'st-iot-bridge', 'index.js'), '', 'utf8');
    fs.mkdirSync(path.join(tempDir, 'public', 'scripts', 'extensions', 'third-party', 'st-iot-bridge'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'public', 'scripts', 'extensions', 'third-party', 'st-iot-bridge', 'extension.js'), '', 'utf8');

    const res = await request(createApp()).get('/api/install/sillytavern/status');

    expect(res.status).toBe(200);
    expect(res.body.reachable).toBe(false);
    expect(res.body.installDir).toBe(tempDir);
    expect(res.body.installDirValid).toBe(true);
    expect(res.body.installScript).toMatchObject({ exists: true });
    expect(res.body.pluginFiles).toMatchObject({ server: true, ui: true });
    expect(res.body).toMatchObject({
      platform: process.platform,
      arch: process.arch,
      preferredPort: 8001,
      acquisition: {
        official: {
          guideUrl: 'https://docs.sillytavern.app/installation/',
          launcherUrl: 'https://github.com/SillyTavern/SillyTavern-Launcher',
          version: '1.18.0',
        },
        managed: { available: true, busy: false, version: '1.18.0' },
        offline: {
          available: false,
          verification: 'complete-manifest-sha256',
          reasonCode: 'bundle-not-included',
        },
      },
    });
  });

  it('does not treat a standalone SillyTavern archive as a complete offline bundle', async () => {
    const assetsRoot = path.join(tempDir, 'offline-assets');
    const release = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../scripts/sillytavern-release.json'), 'utf8'));
    fs.mkdirSync(assetsRoot, { recursive: true });
    fs.writeFileSync(path.join(assetsRoot, release.archiveFile), 'partial archive', 'utf8');
    const verifier = jest.fn();

    const result = await installRouter.__test.inspectOfflineBundle({ assetsRoot, verifier });

    expect(result).toMatchObject({
      available: false,
      verification: 'complete-manifest-sha256',
      reasonCode: 'manifest-missing',
    });
    expect(verifier).not.toHaveBeenCalled();
  });

  it('reports a present but invalid offline manifest as unavailable', async () => {
    const assetsRoot = path.join(tempDir, 'offline-assets');
    fs.mkdirSync(assetsRoot, { recursive: true });
    fs.writeFileSync(path.join(assetsRoot, 'offline-assets.json'), '{}\n', 'utf8');
    const verifier = jest.fn().mockRejectedValue(new Error(`offline asset platform mismatch: expected ${process.platform}-${process.arch}`));

    const result = await installRouter.__test.inspectOfflineBundle({ assetsRoot, verifier });

    expect(result).toMatchObject({ available: false, reasonCode: 'platform-mismatch' });
    expect(result.reason).toBe('离线包与当前设备平台不匹配。');
    expect(result.verificationDetail).toContain('platform mismatch');
    expect(verifier).toHaveBeenCalledWith(expect.objectContaining({
      assetsRoot,
      platform: process.platform,
      arch: process.arch,
    }));
  });

  it('revalidates the complete offline bundle immediately before spawn', async () => {
    const verified = {
      available: true,
      verification: 'complete-manifest-sha256',
      reasonCode: 'verified',
      reason: 'verified',
    };
    const invalid = {
      available: false,
      verification: 'complete-manifest-sha256',
      reasonCode: 'verification-failed',
      reason: '离线包不完整或校验未通过。',
      verificationDetail: 'hash mismatch',
    };
    const inspector = jest.fn()
      .mockResolvedValueOnce(verified)
      .mockResolvedValueOnce(invalid);
    installRouter.__test.setOfflineBundleInspector(inspector);

    const status = await request(createApp()).get('/api/install/sillytavern/status');
    expect(status.body.acquisition.offline).toMatchObject({ available: true, reasonCode: 'verified' });

    const provision = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'offline' });

    expect(provision.status).toBe(412);
    expect(provision.body.error).toMatchObject({ code: 'OFFLINE_BUNDLE_UNAVAILABLE' });
    expect(inspector).toHaveBeenCalledTimes(2);
    expect(childProcess.spawn).not.toHaveBeenCalled();
  });

  it('starts explicit offline mode only after a fresh complete-bundle verification', async () => {
    installRouter.__test.setOfflineBundleInspector(jest.fn().mockResolvedValue({
      available: true,
      verification: 'complete-manifest-sha256',
      reasonCode: 'verified',
      reason: 'verified',
    }));
    childProcess.spawn.mockImplementation(() => createChildProcessMock({ stdout: '离线发行资源校验通过\n' }));

    const provision = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'offline' });

    if (provision.status !== 200 || provision.body?.ok !== true) {
      throw new Error('INSTALL_READY_ACK_BINDING_GUARD_MISSING');
    }
    expect(provision.status).toBe(200);
    expect(childProcess.spawn).toHaveBeenCalledTimes(1);
    expect(childProcess.spawn.mock.calls[0][1]).toContain('--require-offline');
    expect(childProcess.spawn.mock.calls[0][2].stdio).toEqual(['ignore', 'pipe', 'pipe', 'ipc']);
  });

  it('shares concurrent offline verification and caches repeated status reads briefly', async () => {
    const inspector = jest.fn().mockResolvedValue({
      available: true,
      verification: 'complete-manifest-sha256',
      reasonCode: 'verified',
      reason: 'verified',
    });
    installRouter.__test.setOfflineBundleInspector(inspector);

    const [first, second] = await Promise.all([
      request(createApp()).get('/api/install/sillytavern/status'),
      request(createApp()).get('/api/install/sillytavern/status'),
    ]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(inspector).toHaveBeenCalledTimes(1);

    const cached = await request(createApp()).get('/api/install/sillytavern/status');
    expect(cached.body.acquisition.offline).toMatchObject({ available: true, cached: true });
    expect(inspector).toHaveBeenCalledTimes(1);
  });

  it('does not amplify concurrent offline POST verification', async () => {
    let completeInspection;
    const inspector = jest.fn(() => new Promise((resolve) => { completeInspection = resolve; }));
    installRouter.__test.setOfflineBundleInspector(inspector);
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    enableInstallerHandshake(child, { autoReady: false });
    childProcess.spawn.mockImplementation(() => {
      process.nextTick(() => child.emitInstallerReady());
      return child;
    });

    const requests = [1, 2].map(() => request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'offline' })
      .then((response) => response));
    const deadline = Date.now() + 250;
    while (inspector.mock.calls.length === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    expect(inspector).toHaveBeenCalledTimes(1);
    completeInspection({
      available: true,
      verification: 'complete-manifest-sha256',
      reasonCode: 'verified',
      reason: 'verified',
    });
    while (childProcess.spawn.mock.calls.length === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setImmediate(resolve));
    }
    expect(childProcess.spawn).toHaveBeenCalledTimes(1);
    child.emit('close', 0, null);

    const responses = await Promise.all(requests);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(inspector).toHaveBeenCalledTimes(1);
  });

  it('provisions a fixed managed target without accepting caller download sources', async () => {
    const targetDir = path.join(tempDir, 'managed-target');
    process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR = targetDir;
    childProcess.spawn.mockImplementation(() => createChildProcessMock({ stdout: '安装完成\n' }));

    const res = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed', sillytavernUrl: 'https://attacker.invalid/archive.zip' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, mode: 'managed', installDir: targetDir });
    const [runtime, args, options] = childProcess.spawn.mock.calls[0];
    expect(runtime).toBe(process.execPath);
    expect(args).toEqual(expect.arrayContaining([
      '--install-sillytavern-dir', targetDir,
      '--skip-control-panel',
      '--sillytavern-port', '8001',
    ]));
    expect(args).not.toContain('--sillytavern-url');
    expect(options.env.SILLYTAVERN_DIR).toBeUndefined();
    expect(options.env.ST_DIR).toBeUndefined();
  });

  it('stages updates for an existing SillyTavern and requires a restart', async () => {
    childProcess.spawn.mockImplementation(() => createChildProcessMock({ stdout: '部署完成\n' }));

    const res = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, mode: 'managed', restartRequired: true });
    const args = childProcess.spawn.mock.calls[0][1];
    expect(args).toEqual(expect.arrayContaining([
      '--sillytavern-dir', tempDir,
      '--no-start-sillytavern',
      '--sillytavern-port', '8001',
    ]));
    expect(args).not.toContain('--install-sillytavern-dir');
  });

  it('fails closed when the offline route is selected without a complete bundle', async () => {
    process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR = path.join(tempDir, 'offline-target');

    const res = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'offline' });

    expect(res.status).toBe(412);
    expect(res.body.error).toMatchObject({ code: 'OFFLINE_BUNDLE_UNAVAILABLE' });
    expect(childProcess.spawn).not.toHaveBeenCalled();
  });

  it('rejects overlapping install tasks instead of spawning two writers', async () => {
    const targetDir = path.join(tempDir, 'concurrent-target');
    process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR = targetDir;
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    enableInstallerHandshake(child, { autoReady: false });
    childProcess.spawn.mockImplementation(() => {
      process.nextTick(() => child.emitInstallerReady());
      return child;
    });

    const firstRequest = request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' })
      .then((response) => response);
    await new Promise((resolve) => setImmediate(resolve));

    const second = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' });

    expect(second.status).toBe(409);
    expect(second.body.error).toMatchObject({ code: 'INSTALL_ALREADY_RUNNING' });
    expect(second.body.progress).toMatchObject({ active: true, mode: 'managed', phase: 'preflight' });
    expect(childProcess.spawn).toHaveBeenCalledTimes(1);
    child.emit('close', 0, null);
    const first = await firstRequest;
    expect(first.status).toBe(200);
    expect(first.body.ok).toBe(true);
  });

  it('reports monotonic progress from observed installer output', async () => {
    const targetDir = path.join(tempDir, 'progress-target');
    process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR = targetDir;
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    enableInstallerHandshake(child, { autoReady: false });
    childProcess.spawn.mockImplementation(() => {
      process.nextTick(() => child.emitInstallerReady());
      return child;
    });

    const provision = request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' })
      .then((response) => response);
    await new Promise((resolve) => setImmediate(resolve));

    const initial = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(initial.body).toMatchObject({ active: true, mode: 'managed', phase: 'preflight', percent: 8 });

    child.stdout.emit('data', '未找到现有 SillyTavern，将准备官方固定版本。\n');
    const acquiring = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(acquiring.body).toMatchObject({ active: true, phase: 'acquisition', percent: 22 });

    child.stdout.emit('data', '酒馆安装包下载并校验完成。\n');
    const verifying = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(verifying.body).toMatchObject({ active: true, phase: 'verification', percent: 38 });

    child.stdout.emit('data', '正在获取酒馆 2/3\n');
    const monotonic = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(monotonic.body).toMatchObject({ active: true, phase: 'verification', percent: 38 });

    child.stdout.emit('data', '安装完成，但进程尚未退出。\n');
    const notPremature = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(notPremature.body).toMatchObject({ active: true, phase: 'verification', percent: 38 });

    child.emit('close', 0, null);
    const completed = await provision;
    expect(completed.body).toMatchObject({
      ok: true,
      progress: { active: false, phase: 'complete', percent: 100 },
    });
    const retained = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(retained.body).toMatchObject({
      active: false,
      phase: 'complete',
      percent: 100,
      code: 'INSTALL_COMPLETED',
    });
    expect(retained.body.taskId).toMatch(/^install-/);
    expect(retained.body.finishedAt).toBeTruthy();
    expect(retained.body.expiresAt).toBeTruthy();
    const refreshedStatus = await request(createApp()).get('/api/install/sillytavern/status');
    expect(refreshedStatus.body.acquisition.managed.progress).toMatchObject({
      active: false,
      phase: 'complete',
      code: 'INSTALL_COMPLETED',
    });
  });

  it('matches installer phases when UTF-8 output phrases span stream chunks', async () => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    enableInstallerHandshake(child, { autoReady: false });
    childProcess.spawn.mockImplementation(() => {
      process.nextTick(() => child.emitInstallerReady());
      return child;
    });

    const provision = request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' })
      .then((response) => response);
    await new Promise((resolve) => setImmediate(resolve));
    const initial = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(initial.body).toMatchObject({ active: true, phase: 'preflight' });

    const verificationPhrase = Buffer.from('酒馆安装包下载并校验完成。\n');
    child.stdout.emit('data', verificationPhrase.subarray(0, 17));
    child.stdout.emit('data', verificationPhrase.subarray(17));
    const verification = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(verification.body).toMatchObject({ phase: 'verification', percent: 38 });

    child.stderr.emit('data', '插件依');
    child.stderr.emit('data', '赖已就绪\n');
    const plugin = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(plugin.body).toMatchObject({ phase: 'plugin', percent: 78 });

    child.emit('close', 0, null);
    expect((await provision).status).toBe(200);
  });

  it('expires the bounded terminal snapshot back to idle', async () => {
    const response = createDirectResponse();
    installRouter.__test.runInstaller(response.res, {
      args: ['installer.js'],
      installDir: tempDir,
      mode: 'managed',
      resultTtlMs: 5,
      spawnImpl: () => createChildProcessMock({ stdout: 'done\n' }),
    });
    expect(await response.completed).toMatchObject({ status: 200, body: { ok: true } });

    const retained = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(retained.body).toMatchObject({ active: false, phase: 'complete' });
    await new Promise((resolve) => setTimeout(resolve, 15));
    const expired = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(expired.body).toMatchObject({ active: false, phase: 'idle', percent: 0 });
    expect(fs.existsSync(path.join(process.env.BACKEND_DATA_DIR, 'sillytavern-install-result.json'))).toBe(false);
  });

  it('retains a failed terminal result for refresh recovery', async () => {
    childProcess.spawn.mockImplementation(() => createChildProcessMock({ code: 9, stderr: 'dependency failed\n' }));

    const provision = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' });
    expect(provision.status).toBe(500);

    const retained = await request(createApp()).get('/api/install/sillytavern/progress');
    expect(retained.body).toMatchObject({
      active: false,
      phase: 'failed',
      code: 'INSTALL_PROCESS_FAILED',
      resultMessage: 'dependency failed',
    });
  });

  it('atomically persists a scrubbed terminal result and restores it after module reload', async () => {
    childProcess.spawn.mockImplementation(() => createChildProcessMock({
      code: 9,
      stderr: 'dependency failed SECRET_TOKEN=must-not-persist\n',
    }));

    const provision = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' });
    expect(provision.status).toBe(500);

    const statePath = path.join(process.env.BACKEND_DATA_DIR, 'sillytavern-install-result.json');
    const serialized = fs.readFileSync(statePath, 'utf8');
    const persisted = JSON.parse(serialized);
    expect(serialized).not.toContain('SECRET_TOKEN');
    expect(serialized).not.toContain('dependency failed');
    expect(Object.keys(persisted).sort()).toEqual([
      'code',
      'expiresAt',
      'finishedAt',
      'mode',
      'percent',
      'phase',
      'restartRequired',
      'schemaVersion',
      'startedAt',
      'taskId',
    ].sort());
    if (process.platform !== 'win32') {
      expect(fs.statSync(statePath).mode & 0o077).toBe(0);
    }
    expect(fs.readdirSync(path.dirname(statePath)).filter((name) => name.endsWith('.tmp'))).toEqual([]);

    let reloadedRouter;
    jest.isolateModules(() => {
      reloadedRouter = require(installRouteModule);
    });
    expect(reloadedRouter.__test.installerProgressSnapshot()).toMatchObject({
      active: false,
      phase: 'failed',
      code: 'INSTALL_PROCESS_FAILED',
      resultMessage: '部署未完成；请检查环境后重试。',
    });
    reloadedRouter.__test.resetState();
  });

  it('keeps a long recovery result valid for its bounded future retention window', () => {
    const now = Date.now();
    const normalized = installRouter.__test.normalizePersistedInstallResult({
      schemaVersion: 1,
      taskId: `install-${now - 600_000}-1`,
      mode: 'managed',
      phase: 'failed',
      percent: 78,
      startedAt: new Date(now - 600_000).toISOString(),
      finishedAt: new Date(now - 360_000).toISOString(),
      expiresAt: new Date(now + 60_000).toISOString(),
      code: 'INSTALL_TIMEOUT',
      restartRequired: false,
    }, now);

    expect(normalized).toMatchObject({
      active: false,
      phase: 'failed',
      code: 'INSTALL_TIMEOUT',
    });
  });

  it('reports a fixed warning without leaking install output when terminal persistence fails', async () => {
    const blockedParent = path.join(tempDir, 'not-a-directory');
    fs.writeFileSync(blockedParent, 'blocked', 'utf8');
    const previous = process.env.BACKEND_DATA_DIR;
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    process.env.BACKEND_DATA_DIR = path.join(blockedParent, 'backend-data');
    childProcess.spawn.mockImplementation(() => createChildProcessMock({
      stdout: 'completed SECRET_TOKEN=must-not-log\n',
    }));

    try {
      const result = await request(createApp())
        .post('/api/install/sillytavern/provision')
        .send({ mode: 'managed' });
      expect(result.status).toBe(200);
      expect(warning).toHaveBeenCalledWith('[installer-state] 终态无法保存；页面刷新后将无法恢复本次结果。');
      expect(warning.mock.calls.flat().join(' ')).not.toContain('SECRET_TOKEN');
    } finally {
      process.env.BACKEND_DATA_DIR = previous;
      warning.mockRestore();
    }
  });

  it('rejects oversized and expired persisted terminal state on module reload', () => {
    const statePath = path.join(process.env.BACKEND_DATA_DIR, 'sillytavern-install-result.json');
    fs.mkdirSync(path.dirname(statePath), { recursive: true });
    fs.writeFileSync(statePath, 'x'.repeat(8192), 'utf8');

    let oversizedRouter;
    jest.isolateModules(() => {
      oversizedRouter = require(installRouteModule);
    });
    expect(oversizedRouter.__test.installerProgressSnapshot()).toMatchObject({ phase: 'idle' });
    expect(fs.existsSync(statePath)).toBe(false);

    fs.writeFileSync(statePath, JSON.stringify({
      schemaVersion: 1,
      taskId: 'install-100-1',
      mode: 'managed',
      phase: 'complete',
      percent: 100,
      startedAt: new Date(10).toISOString(),
      finishedAt: new Date(20).toISOString(),
      expiresAt: new Date(30).toISOString(),
      code: 'INSTALL_COMPLETED',
      restartRequired: false,
    }), 'utf8');

    let expiredRouter;
    jest.isolateModules(() => {
      expiredRouter = require(installRouteModule);
    });
    expect(expiredRouter.__test.installerProgressSnapshot()).toMatchObject({ phase: 'idle' });
    expect(fs.existsSync(statePath)).toBe(false);

    const now = Date.now();
    expect(expiredRouter.__test.normalizePersistedInstallResult({
      schemaVersion: 1,
      taskId: `install-${now}-1`,
      mode: 'managed',
      phase: 'complete',
      percent: 100,
      startedAt: new Date(now - 2000).toISOString(),
      finishedAt: new Date(now - 1000).toISOString(),
      expiresAt: new Date(now + 60_000).toISOString(),
      code: 'INSTALL_COMPLETED',
      restartRequired: false,
      unexpectedLog: 'must not be accepted',
    }, now)).toBeNull();
    oversizedRouter.__test.resetState();
    expiredRouter.__test.resetState();
  });

  it('rejects malformed installer ready identity without acknowledging the child', async () => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    enableInstallerHandshake(child, { autoReady: false });
    const response = createDirectResponse();

    installRouter.__test.runInstaller(response.res, {
      args: ['installer.js'],
      installDir: tempDir,
      mode: 'managed',
      readyTimeoutMs: 50,
      spawnImpl: () => child,
    });
    child.emitInstallerReady({ nonce: 'not-a-uuid' });

    const result = await response.completed;
    expect(result).toMatchObject({
      status: 500,
      body: { code: 'INSTALL_READY_HANDSHAKE_INVALID' },
    });
    expect(child.send).not.toHaveBeenCalled();
    expect(child.kill).toHaveBeenCalledTimes(1);
    let mismatchedPidRejected = false;
    try {
      installRouter.__test.validateInstallerReadyMessage({
        type: installRouter.__test.INSTALLER_READY_MESSAGE_TYPE,
        pid: child.pid + 1,
        processIdentity: installerIdentity(process.platform, child.pid),
        nonce: '11111111-2222-4333-8444-555555555555',
      }, { pid: child.pid });
    } catch (error) {
      mismatchedPidRejected = error?.code === 'INSTALL_READY_HANDSHAKE_INVALID';
    }
    if (!mismatchedPidRejected) throw new Error('INSTALL_READY_MESSAGE_IDENTITY_GUARD_MISSING');
    child.emit('close', 1, null);
  });

  it('fails closed when the installer ready acknowledgement cannot be delivered', async () => {
    const response = createDirectResponse();
    const child = createChildProcessMock({ ackSendError: new Error('injected IPC send failure') });

    installRouter.__test.runInstaller(response.res, {
      args: ['installer.js'],
      installDir: tempDir,
      mode: 'managed',
      spawnImpl: () => child,
    });

    await expect(response.completed).resolves.toMatchObject({
      status: 500,
      body: { code: 'INSTALL_READY_CHANNEL_CLOSED' },
    });
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  it('does not report success when close arrives before the ready ACK failure callback', async () => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    enableInstallerHandshake(child, { autoReady: false });
    child.send = jest.fn((message, callback) => {
      process.nextTick(() => {
        child.emit('close', 0, null);
        setImmediate(() => callback(new Error('late IPC send failure')));
      });
      return true;
    });
    const response = createDirectResponse();

    installRouter.__test.runInstaller(response.res, {
      args: ['installer.js'],
      installDir: tempDir,
      mode: 'managed',
      spawnImpl: () => child,
      readyTimeoutMs: 100,
    });
    process.nextTick(() => child.emitInstallerReady());

    const result = await response.completed;
    if (result.status === 200 || result.body?.ok === true) {
      throw new Error('INSTALL_READY_ACK_CALLBACK_ORDER_GUARD_MISSING');
    }
    expect(result).toMatchObject({
      status: 500,
      body: { code: 'INSTALL_READY_CHANNEL_CLOSED' },
    });
  });

  it('can finish after close only when the delayed ready ACK callback succeeds', async () => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    enableInstallerHandshake(child, { autoReady: false });
    child.send = jest.fn((message, callback) => {
      process.nextTick(() => {
        child.emit('close', 0, null);
        setImmediate(() => callback(null));
      });
      return true;
    });
    const response = createDirectResponse();

    installRouter.__test.runInstaller(response.res, {
      args: ['installer.js'],
      installDir: tempDir,
      mode: 'managed',
      spawnImpl: () => child,
      readyTimeoutMs: 100,
    });
    process.nextTick(() => child.emitInstallerReady());

    await expect(response.completed).resolves.toMatchObject({
      status: 200,
      body: { ok: true, code: 'INSTALL_COMPLETED' },
    });
  });

  it('never probes or taskkills a Windows PID before ready and unlocks when that child closes', async () => {
    const firstChild = new EventEmitter();
    firstChild.stdout = new EventEmitter();
    firstChild.stderr = new EventEmitter();
    firstChild.kill = jest.fn();
    firstChild.pid = 727272;
    const processIdentityProbe = jest.fn().mockResolvedValue('windows-cim-creation:638800000000099999');
    let installStarts = 0;
    const spawnImpl = jest.fn((command) => {
      if (command === 'taskkill') throw new Error('taskkill must not run before ready');
      if (command !== process.execPath) throw new Error(`unexpected command: ${command}`);
      installStarts += 1;
      return installStarts === 1
        ? firstChild
        : createChildProcessMock({ platform: 'win32', stdout: 'retry completed\n' });
    });

    const firstResponse = createDirectResponse();
    installRouter.__test.runInstaller(firstResponse.res, {
      args: ['installer.js'],
      installDir: tempDir,
      mode: 'managed',
      platform: 'win32',
      readyTimeoutMs: 5,
      timeoutMs: 100,
      spawnImpl,
      processIdentityProbe,
    });
    await expect(firstResponse.completed).resolves.toMatchObject({
      status: 504,
      body: { code: 'INSTALL_READY_HANDSHAKE_TIMEOUT' },
    });
    expect(firstChild.kill).toHaveBeenCalledTimes(1);
    if (processIdentityProbe.mock.calls.length !== 0) {
      throw new Error('INSTALL_READY_PARENT_IDENTITY_PROBE_GUARD_MISSING');
    }
    expect(processIdentityProbe).not.toHaveBeenCalled();
    expect(spawnImpl.mock.calls.some(([command]) => command === 'taskkill')).toBe(false);

    const blockedResponse = createDirectResponse();
    installRouter.__test.runInstaller(blockedResponse.res, {
      args: ['installer.js'],
      installDir: tempDir,
      mode: 'managed',
      platform: 'win32',
      spawnImpl,
    });
    await expect(blockedResponse.completed).resolves.toMatchObject({
      status: 409,
      body: { error: { code: 'INSTALL_ALREADY_RUNNING' } },
    });

    firstChild.emit('close', 1, null);
    await new Promise((resolve) => setImmediate(resolve));
    const retryResponse = createDirectResponse();
    installRouter.__test.runInstaller(retryResponse.res, {
      args: ['installer.js'],
      installDir: tempDir,
      mode: 'managed',
      platform: 'win32',
      spawnImpl,
    });
    const retry = await retryResponse.completed;
    if (retry.status !== 200 || retry.body?.ok !== true) {
      throw new Error('INSTALL_READY_CLOSE_UNLOCK_GUARD_MISSING');
    }
    expect(retry).toMatchObject({ status: 200, body: { ok: true } });
    expect(installStarts).toBe(2);
  });

  it('keeps the install lock after timeout until the child process actually closes', async () => {
    const targetDir = path.join(tempDir, 'timeout-target');
    process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR = targetDir;
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    enableInstallerHandshake(child, { autoReady: false, platform: 'linux', pid: 424242 });
    const spawnImpl = jest.fn(() => {
      process.nextTick(() => child.emitInstallerReady());
      return child;
    });
    let processGroupAlive = true;
    const processTreeProbe = jest.fn(async () => ({
      confirmed: !processGroupAlive,
      error: processGroupAlive ? new Error('process group still active') : null,
    }));
    const killSpy = jest.spyOn(process, 'kill').mockImplementation((pid, signal) => {
      if (pid === -child.pid && signal === 0) {
        if (processGroupAlive) return true;
        const error = new Error('process group exited');
        error.code = 'ESRCH';
        throw error;
      }
      return true;
    });

    const realSetTimeout = global.setTimeout;
    const timeoutSpy = jest.spyOn(global, 'setTimeout').mockImplementation((callback, delay, ...args) => {
      if (delay === 20 * 60_000) return realSetTimeout(callback, 0, ...args);
      if (delay === 1000) return realSetTimeout(callback, 10, ...args);
      return realSetTimeout(callback, delay, ...args);
    });

    try {
      const firstResponse = createDirectResponse();
      installRouter.__test.runInstaller(firstResponse.res, {
        args: ['installer.js'],
        installDir: targetDir,
        mode: 'managed',
        timeoutMs: 20 * 60_000,
        platform: 'linux',
        spawnImpl,
        processTreeProbe,
      });
      const first = await firstResponse.completed;
      expect(first.status).toBe(504);
      expect(first.body).toMatchObject({
        ok: false,
        code: 'INSTALL_TIMEOUT',
        progress: { active: true, recovering: true, phase: 'failed' },
      });
      expect(killSpy).toHaveBeenCalledWith(-child.pid, 'SIGTERM');

      child.stdout.emit('data', '插件依赖已就绪\n');
      const terminalCannotRegress = await request(createApp()).get('/api/install/sillytavern/progress');
      expect(terminalCannotRegress.body).toMatchObject({
        active: true,
        phase: 'failed',
        code: 'INSTALL_TIMEOUT',
      });

      child.emit('close', null, 'SIGTERM');

      const whileClosing = await request(createApp())
        .post('/api/install/sillytavern/provision')
        .send({ mode: 'managed' });
      expect(whileClosing.status).toBe(409);
      expect(whileClosing.body.error).toMatchObject({ code: 'INSTALL_ALREADY_RUNNING' });
      expect(spawnImpl).toHaveBeenCalledTimes(1);
      expect(childProcess.spawn).not.toHaveBeenCalled();

      processGroupAlive = false;
      await new Promise((resolve) => realSetTimeout(resolve, 70));
      const retainedFailure = await request(createApp()).get('/api/install/sillytavern/progress');
      expect(retainedFailure.body).toMatchObject({
        active: false,
        phase: 'failed',
        code: 'INSTALL_TIMEOUT',
      });
      const afterClose = await request(createApp())
        .post('/api/install/sillytavern/provision')
        .send({ mode: 'managed' });
      expect(afterClose.status).toBe(200);
      expect(afterClose.body.ok).toBe(true);
      expect(childProcess.spawn).toHaveBeenCalledTimes(1);
    } finally {
      processGroupAlive = false;
      killSpy.mockRestore();
      timeoutSpy.mockRestore();
      child.emit('close', null, 'SIGTERM');
    }
  });

  it('releases a timed-out Windows install only after the process-tree probe confirms exit', async () => {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    enableInstallerHandshake(child, {
      platform: 'win32',
      pid: 515151,
      processIdentity: 'windows-cim-creation:638800000000000001',
    });
    const killer = new EventEmitter();
    let installStarts = 0;
    const spawnImpl = jest.fn((command) => {
      if (command === 'taskkill') {
        process.nextTick(() => killer.emit('close', 1));
        return killer;
      }
      if (command === process.execPath) {
        installStarts += 1;
        return installStarts === 1
          ? child
          : createChildProcessMock({ stdout: 'retry completed\n', platform: 'win32' });
      }
      throw new Error('unexpected command: ' + command);
    });
    let confirmTreeExit;
    const processTreeProbe = jest.fn(() => new Promise((resolve) => {
      confirmTreeExit = resolve;
    }));
    const processIdentityProbe = jest.fn().mockResolvedValue('windows-cim-creation:638800000000000001');
    const realSetTimeout = global.setTimeout;
    const timeoutSpy = jest.spyOn(global, 'setTimeout').mockImplementation((callback, delay, ...args) => (
      realSetTimeout(callback, delay === 1000 ? 0 : delay, ...args)
    ));

    try {
      const firstResponse = createDirectResponse();
      installRouter.__test.runInstaller(firstResponse.res, {
        args: ['installer.js'],
        installDir: tempDir,
        mode: 'managed',
        timeoutMs: 1,
        platform: 'win32',
        spawnImpl,
        processTreeProbe,
        processIdentityProbe,
      });
      const first = await firstResponse.completed;
      expect(first).toMatchObject({ status: 504, body: { code: 'INSTALL_TIMEOUT' } });
      child.emit('close', null, 'SIGTERM');

      const probeDeadline = Date.now() + 250;
      while (processTreeProbe.mock.calls.length === 0 && Date.now() < probeDeadline) {
        await new Promise((resolve) => realSetTimeout(resolve, 1));
      }
      expect(processTreeProbe).toHaveBeenCalledTimes(1);
      if (processTreeProbe.mock.calls[0][1]?.processIdentity !== 'windows-cim-creation:638800000000000001') {
        throw new Error('WINDOWS_RECOVERY_PROCESS_IDENTITY_MISSING');
      }
      expect(processTreeProbe.mock.calls[0][1]).toMatchObject({
        processIdentity: 'windows-cim-creation:638800000000000001',
      });
      expect(processIdentityProbe).toHaveBeenCalledTimes(1);
      const blockedResponse = createDirectResponse();
      installRouter.__test.runInstaller(blockedResponse.res, {
        args: ['installer.js'],
        installDir: tempDir,
        mode: 'managed',
        platform: 'win32',
        spawnImpl,
        processTreeProbe,
        processIdentityProbe,
      });
      const blocked = await blockedResponse.completed;
      expect(blocked).toMatchObject({
        status: 409,
        body: { error: { code: 'INSTALL_ALREADY_RUNNING' } },
      });
      expect(installStarts).toBe(1);

      confirmTreeExit({ confirmed: true, error: null });
      await new Promise((resolve) => realSetTimeout(resolve, 5));
      const retryResponse = createDirectResponse();
      installRouter.__test.runInstaller(retryResponse.res, {
        args: ['installer.js'],
        installDir: tempDir,
        mode: 'managed',
        platform: 'win32',
        spawnImpl,
        processTreeProbe,
        processIdentityProbe,
      });
      const retry = await retryResponse.completed;
      expect(retry).toMatchObject({ status: 200, body: { ok: true } });
      expect(installStarts).toBe(2);
    } finally {
      if (confirmTreeExit) confirmTreeExit({ confirmed: true, error: null });
      timeoutSpy.mockRestore();
      child.emit('close', null, 'SIGTERM');
    }
  });

  it('maps Windows CIM process-tree probe results without treating a live descendant as exited', async () => {
    const spawnProbe = (code) => jest.fn(() => {
      const probe = new EventEmitter();
      process.nextTick(() => probe.emit('close', code));
      return probe;
    });
    const exitedSpawn = spawnProbe(0);
    const expectedIdentity = 'windows-cim-creation:638800000000000002';
    const exited = await installRouter.__test.probeWindowsProcessTreeExit(616161, {
      spawnImpl: exitedSpawn,
      expectedIdentity,
    });
    expect(exited).toEqual({ confirmed: true, error: null });
    expect(exitedSpawn.mock.calls[0][0]).toBe('powershell.exe');
    expect(exitedSpawn.mock.calls[0][1]).toEqual(expect.arrayContaining(['-NoProfile', '-NonInteractive']));
    expect(exitedSpawn.mock.calls[0][1].join(' ')).toContain('638800000000000002');

    const active = await installRouter.__test.probeWindowsProcessTreeExit(616161, {
      spawnImpl: spawnProbe(3),
      expectedIdentity,
    });
    expect(active).toEqual({ confirmed: false, error: null });
  });

  it('refuses to stop an unrelated Windows process after installer PID reuse', async () => {
    const killer = new EventEmitter();
    const spawnImpl = jest.fn(() => {
      process.nextTick(() => killer.emit('close', 0));
      return killer;
    });
    const result = await installRouter.__test.runTaskkill({ pid: 717170 }, {
      expectedIdentity: 'windows-cim-creation:638800000000000003',
      processIdentityProbe: jest.fn().mockResolvedValue('windows-cim-creation:638800000000000004'),
      spawnImpl,
    });

    if (result.confirmed || spawnImpl.mock.calls.length > 0) {
      throw new Error('WINDOWS_INSTALLER_PID_REUSE_GUARD_MISSING');
    }
    expect(result.confirmed).toBe(false);
    expect(result.error).toMatchObject({ code: 'INSTALL_PROCESS_IDENTITY_CHANGED' });
    expect(spawnImpl).not.toHaveBeenCalled();
  });

  it('times out and terminates hung Windows taskkill and CIM probes', async () => {
    const hungTaskkill = new EventEmitter();
    hungTaskkill.kill = jest.fn();
    const taskkill = await installRouter.__test.runTaskkill({ pid: 717171 }, {
      spawnImpl: jest.fn(() => hungTaskkill),
      timeoutMs: 5,
    });
    expect(taskkill.confirmed).toBe(false);
    expect(taskkill.error).toMatchObject({ code: 'INSTALL_TASKKILL_TIMEOUT' });
    expect(hungTaskkill.kill).toHaveBeenCalled();

    const hungProbe = new EventEmitter();
    hungProbe.kill = jest.fn();
    const probe = await installRouter.__test.probeWindowsProcessTreeExit(717171, {
      spawnImpl: jest.fn(() => hungProbe),
      timeoutMs: 5,
    });
    expect(probe.confirmed).toBe(false);
    expect(probe.error).toMatchObject({ code: 'INSTALL_PROCESS_PROBE_TIMEOUT' });
    expect(hungProbe.kill).toHaveBeenCalled();
  });

  it('does not let an older fresh activity inspection overwrite a newer cache result', async () => {
    let resolveOlder;
    let resolveNewer;
    const inspector = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOlder = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNewer = resolve; }));
    installRouter.__test.setGlobalInstallActivityInspector(inspector);

    const olderInspection = installRouter.__test.inspectGlobalInstallActivity({ fresh: true });
    const newerInspection = installRouter.__test.inspectGlobalInstallActivity({ fresh: true });
    await Promise.resolve();

    resolveNewer({ active: false, uncertain: false, ports: [], uncertainPorts: [] });
    await expect(newerInspection).resolves.toMatchObject({ active: false, uncertain: false });
    resolveOlder({ active: true, uncertain: false, ports: [43879], uncertainPorts: [] });
    const olderResult = await olderInspection;
    if (olderResult.active || olderResult.ports.length > 0) {
      throw new Error('INSTALL_ACTIVITY_SUCCESS_ORDER_GUARD_MISSING');
    }
    expect(olderResult).toMatchObject({ active: false, uncertain: false, ports: [] });

    await expect(installRouter.__test.inspectGlobalInstallActivity()).resolves.toMatchObject({
      active: false,
      uncertain: false,
      ports: [],
    });
    expect(inspector).toHaveBeenCalledTimes(2);
  });

  it('prefers a newer in-flight fresh inspection over a still-valid older cache entry', async () => {
    let resolveFresh;
    const inspector = jest.fn()
      .mockResolvedValueOnce({ active: false, uncertain: false, ports: [], uncertainPorts: [] })
      .mockImplementationOnce(() => new Promise((resolve) => { resolveFresh = resolve; }));
    installRouter.__test.setGlobalInstallActivityInspector(inspector);

    await expect(installRouter.__test.inspectGlobalInstallActivity()).resolves.toMatchObject({ active: false });
    const freshInspection = installRouter.__test.inspectGlobalInstallActivity({ fresh: true });
    await Promise.resolve();
    const follower = installRouter.__test.inspectGlobalInstallActivity();
    resolveFresh({ active: true, uncertain: false, ports: [43883], uncertainPorts: [] });

    const [freshResult, followerResult] = await Promise.all([freshInspection, follower]);
    if (!freshResult.active || !followerResult.active || followerResult.ports?.[0] !== 43883) {
      throw new Error('INSTALL_ACTIVITY_INFLIGHT_CACHE_PRIORITY_GUARD_MISSING');
    }
    expect(inspector).toHaveBeenCalledTimes(2);
  });

  it('does not cache an older result after a newer fresh activity inspection fails', async () => {
    let resolveOlder;
    let rejectNewer;
    const inspector = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOlder = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve, reject) => { rejectNewer = reject; }))
      .mockResolvedValueOnce({ active: true, uncertain: false, ports: [43880], uncertainPorts: [] });
    installRouter.__test.setGlobalInstallActivityInspector(inspector);

    const olderInspection = installRouter.__test.inspectGlobalInstallActivity();
    const newerInspection = installRouter.__test.inspectGlobalInstallActivity({ fresh: true });
    await Promise.resolve();

    rejectNewer(new Error('newer inspection failed'));
    await expect(newerInspection).rejects.toMatchObject({ code: 'INSTALL_ACTIVITY_CHECK_FAILED' });
    const replacementInspection = installRouter.__test.inspectGlobalInstallActivity();
    resolveOlder({ active: false, uncertain: false, ports: [], uncertainPorts: [] });
    await expect(replacementInspection).resolves.toMatchObject({
      active: true,
      uncertain: false,
      ports: [43880],
    });
    await expect(olderInspection).resolves.toMatchObject({ active: true, ports: [43880] });
    expect(inspector).toHaveBeenCalledTimes(3);
  });

  it('does not let an older shared failure discard a newer fresh activity inspection', async () => {
    let rejectOlder;
    let resolveNewer;
    const inspector = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve, reject) => { rejectOlder = reject; }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNewer = resolve; }));
    installRouter.__test.setGlobalInstallActivityInspector(inspector);

    const olderInspection = installRouter.__test.inspectGlobalInstallActivity();
    const newerInspection = installRouter.__test.inspectGlobalInstallActivity({ fresh: true });
    const sharedInspection = installRouter.__test.inspectGlobalInstallActivity();
    await Promise.resolve();

    rejectOlder(new Error('older inspection failed'));
    expect(inspector).toHaveBeenCalledTimes(2);

    resolveNewer({ active: true, uncertain: false, ports: [43881], uncertainPorts: [] });
    const outcomes = await Promise.allSettled([olderInspection, newerInspection, sharedInspection]);
    const allFollowNewer = outcomes.every((outcome) => (
      outcome.status === 'fulfilled'
      && outcome.value.active === true
      && outcome.value.ports?.[0] === 43881
    ));
    if (!allFollowNewer || inspector.mock.calls.length !== 2) {
      throw new Error('INSTALL_ACTIVITY_INFLIGHT_ORDER_GUARD_MISSING');
    }
  });

  it('does not return older shared idle after a newer active result expires from the fast cache', async () => {
    let resolveOlder;
    let resolveNewer;
    const inspector = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOlder = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { resolveNewer = resolve; }));
    installRouter.__test.setGlobalInstallActivityInspector(inspector);

    const olderInspection = installRouter.__test.inspectGlobalInstallActivity();
    const olderFollower = installRouter.__test.inspectGlobalInstallActivity();
    const newerInspection = installRouter.__test.inspectGlobalInstallActivity({ fresh: true });
    await Promise.resolve();

    resolveNewer({ active: true, uncertain: false, ports: [43882], uncertainPorts: [] });
    await expect(newerInspection).resolves.toMatchObject({ active: true, ports: [43882] });
    await new Promise((resolve) => setTimeout(resolve, 275));
    resolveOlder({ active: false, uncertain: false, ports: [], uncertainPorts: [] });

    await expect(olderInspection).resolves.toMatchObject({ active: true, ports: [43882] });
    await expect(olderFollower).resolves.toMatchObject({ active: true, ports: [43882] });
    expect(inspector).toHaveBeenCalledTimes(2);
  });

  it('fails older callers closed after a newer fresh activity inspection fails', async () => {
    let resolveOlder;
    let rejectNewer;
    const inspector = jest.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOlder = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve, reject) => { rejectNewer = reject; }));
    installRouter.__test.setGlobalInstallActivityInspector(inspector);

    const olderInspection = installRouter.__test.inspectGlobalInstallActivity({ fresh: true });
    const newerInspection = installRouter.__test.inspectGlobalInstallActivity({ fresh: true });
    await Promise.resolve();

    rejectNewer(new Error('newer inspection failed'));
    await expect(newerInspection).rejects.toMatchObject({ code: 'INSTALL_ACTIVITY_CHECK_FAILED' });
    resolveOlder({ active: false, uncertain: false, ports: [], uncertainPorts: [] });
    let olderFailure = null;
    try {
      await olderInspection;
    } catch (error) {
      olderFailure = error;
    }
    if (olderFailure?.code !== 'INSTALL_ACTIVITY_CHECK_FAILED') {
      throw new Error('INSTALL_ACTIVITY_FAILURE_BARRIER_MISSING');
    }
    expect(inspector).toHaveBeenCalledTimes(2);
  });

  it('reattaches to the installer global lease after a backend module reload', async () => {
    let reloadedRouter;
    jest.isolateModules(() => {
      reloadedRouter = require(installRouteModule);
    });
    const inspect = jest.fn().mockResolvedValue({ active: true, ports: [43879, 43880] });
    reloadedRouter.__test.setGlobalInstallActivityInspector(inspect);

    const progress = await request(createApp(reloadedRouter))
      .get('/api/install/sillytavern/progress');
    const status = await request(createApp(reloadedRouter))
      .get('/api/install/sillytavern/status');
    const managed = await request(createApp(reloadedRouter))
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' });
    const legacy = await request(createApp(reloadedRouter))
      .post('/api/install/install-plugin')
      .send({});

    expect(progress.body).toMatchObject({
      active: true,
      phase: 'preflight',
      taskId: 'install-external-43879-43880',
    });
    expect(status.body.acquisition.managed).toMatchObject({
      busy: true,
      progress: { active: true, taskId: 'install-external-43879-43880' },
    });
    expect(managed.status).toBe(409);
    expect(legacy.status).toBe(409);
    expect(managed.body.progress).toMatchObject({
      active: true,
      phase: 'preflight',
      taskId: 'install-external-43879-43880',
    });
    expect(childProcess.spawn).not.toHaveBeenCalled();
    expect(inspect).toHaveBeenCalled();
    reloadedRouter.__test.resetState();
  });

  it('fails closed when the global installer lease cannot be inspected', async () => {
    installRouter.__test.setGlobalInstallActivityInspector(jest.fn().mockRejectedValue(new Error('SECRET_TOKEN=hidden')));

    const result = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' });

    expect(result.status).toBe(503);
    expect(result.body.error).toMatchObject({
      code: 'INSTALL_ACTIVITY_CHECK_FAILED',
      message: '无法确认是否已有安装任务，已停止本次部署以避免重复写入。',
    });
    expect(JSON.stringify(result.body)).not.toContain('SECRET_TOKEN');
    expect(childProcess.spawn).not.toHaveBeenCalled();
  });

  it('keeps deployment locked while an occupied installer lease is temporarily unresponsive', async () => {
    installRouter.__test.setGlobalInstallActivityInspector(jest.fn().mockResolvedValue({
      active: false,
      uncertain: true,
      ports: [],
      uncertainPorts: [43879],
    }));

    const progress = await request(createApp()).get('/api/install/sillytavern/progress');
    const result = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'managed' });

    expect(progress.body).toMatchObject({
      active: true,
      recovering: true,
      phase: 'failed',
      code: 'INSTALL_ACTIVITY_UNCERTAIN',
      taskId: 'install-external-43879',
    });
    expect(result.status).toBe(503);
    expect(result.body.error).toMatchObject({ code: 'INSTALL_ACTIVITY_UNCERTAIN' });
    expect(childProcess.spawn).not.toHaveBeenCalled();
  });

  it('rejects unknown provisioning modes before starting the installer', async () => {
    const res = await request(createApp())
      .post('/api/install/sillytavern/provision')
      .send({ mode: 'remote-url' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'INSTALL_MODE_INVALID' });
    expect(childProcess.spawn).not.toHaveBeenCalled();
  });

  it('does not let an untrusted browser origin start the installer', async () => {
    const res = await request(createGuardedApp())
      .post('/api/install/sillytavern/provision')
      .set('Origin', 'https://untrusted.example')
      .send({ mode: 'managed' });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject({ code: 'BROWSER_API_FORBIDDEN' });
    expect(childProcess.spawn).not.toHaveBeenCalled();
  });

  it('does not mark a listening non-SillyTavern port as reachable', async () => {
    mockListeningPorts([8000]);
    global.fetch.mockImplementation(async (url) => {
      if (String(url).endsWith('/csrf-token')) return mockResponse('<html>not json</html>', { status: 404, contentType: 'text/html' });
      return mockResponse('<html><title>Other local site</title></html>', { contentType: 'text/html' });
    });

    const res = await request(createApp()).get('/api/install/sillytavern/status');

    expect(res.status).toBe(200);
    expect(res.body.reachable).toBe(false);
    expect(res.body.blockedByOtherService).toBe(true);
    expect(res.body.url).toBe('');
    expect(res.body.runtime.candidates).toEqual(expect.arrayContaining([
      expect.objectContaining({ port: 8000, portListening: true, isSillyTavern: false }),
    ]));
  });

  // 小白点「启动酒馆」的路径必须端到端可用，且不能假定任何一台特定机器的配置。
  // 覆盖：酒馆自配端口（非 8001）、还没装酒馆、启动后插件未加载、启动超时。
  describe('starts SillyTavern for the user instead of dead-ending', () => {
    it('reads the port from the user config instead of assuming 8001', async () => {
      // 用户按酒馆默认装成 8000，且自己改过配置。
      fs.writeFileSync(path.join(tempDir, 'config.yaml'), 'listen: false\nport: 9123\n', 'utf8');
      let started = false;
      mockListeningPorts([]);
      childProcess.exec.mockImplementation((cmd, options, callback) => {
        const match = String(cmd).match(/(?:TCP:|:)(\d+)/);
        const port = match ? Number(match[1]) : 0;
        if (started && port === 9123) {
          callback(null, `node 123 apple 9u IPv4 TCP *:${port} (LISTEN)`);
          return;
        }
        callback(new Error('not listening'), '');
      });
      childProcess.spawn.mockImplementation((cmd, args) => {
        if (Array.isArray(args) && args.includes('server.js')) started = true;
        return createChildProcessMock();
      });
      global.fetch.mockImplementation(async (url) => {
        const target = String(url);
        if (!started) throw new Error('connection refused');
        if (target.includes(':9123/csrf-token')) return mockResponse(JSON.stringify({ token: 'tk' }), { contentType: 'application/json' });
        if (target.includes(':9123/api/plugins/st-iot-bridge/status')) return mockResponse(JSON.stringify({ ok: true }), { contentType: 'application/json' });
        throw new Error('connection refused');
      });

      const res = await request(createApp()).post('/api/install/sillytavern/open').send({});

      expect(res.status).toBe(200);
      expect(res.body.action).toBe('started');
      expect(res.body.reachable).toBe(true);
      expect(res.body.port).toBe(9123);
      // 必须在用户配置的端口上启动，不是内置的 8001。
      const spawned = childProcess.spawn.mock.calls.find((call) => Array.isArray(call[1]) && call[1].includes('server.js'));
      expect(spawned).toBeTruthy();
    });

    it('asks to install rather than telling the user to start a tavern that is not there', async () => {
      delete process.env.SILLYTAVERN_DIR;
      process.env.SILLYTAVERN_DIR = path.join(tempDir, 'does-not-exist');
      mockListeningPorts([]);
      global.fetch.mockImplementation(async () => { throw new Error('connection refused'); });

      const res = await request(createApp()).post('/api/install/sillytavern/open').send({});

      expect(res.status).toBe(200);
      expect(res.body.action).toBe('need-install');
      expect(res.body.installDirValid).toBe(false);
      // 不能再出现「请先启动酒馆」这种无出路的话。
      expect(res.body.notice).not.toContain('请先启动');
      expect(res.body.notice).toContain('一键安装');
    });

    it('reports plugin-not-loaded distinctly so the user knows to redeploy', async () => {
      process.env.ST_IOT_TAVERN_START_TIMEOUT_MS = '4000';
      let started = false;
      childProcess.exec.mockImplementation((cmd, options, callback) => {
        const match = String(cmd).match(/(?:TCP:|:)(\d+)/);
        const port = match ? Number(match[1]) : 0;
        if (started && port === 8001) {
          callback(null, `node 123 apple 9u IPv4 TCP *:${port} (LISTEN)`);
          return;
        }
        callback(new Error('not listening'), '');
      });
      childProcess.spawn.mockImplementation((cmd, args) => {
        if (Array.isArray(args) && args.includes('server.js')) started = true;
        return createChildProcessMock();
      });
      global.fetch.mockImplementation(async (url) => {
        const target = String(url);
        if (!started) throw new Error('connection refused');
        if (target.endsWith('/csrf-token')) return mockResponse(JSON.stringify({ token: 'tk' }), { contentType: 'application/json' });
        // 酒馆起来了，但插件没加载。
        return mockResponse('not found', { status: 404, contentType: 'text/plain' });
      });

      const res = await request(createApp()).post('/api/install/sillytavern/open').send({});

      expect(res.status).toBe(200);
      expect(res.body.action).toBe('start-failed');
      expect(res.body.launchReason).toBe('plugin-not-loaded');
      expect(res.body.notice).toContain('重新部署');
    });
  });

  it('refuses to open a listening non-SillyTavern website as SillyTavern', async () => {
    // 让酒馆配置端口正好落在被别的网站占用的 8000 上，才构成真正的目标端口冲突。
    // 只有 8000 被占、而酒馆配在 8001 时不算冲突——那种情况应当正常启动。
    fs.writeFileSync(path.join(tempDir, 'config.yaml'), 'port: 8000\n', 'utf8');
    mockListeningPorts([8000]);
    global.fetch.mockImplementation(async (url) => {
      if (String(url).endsWith('/csrf-token')) return mockResponse('<html>not json</html>', { status: 404, contentType: 'text/html' });
      return mockResponse('<html><title>Other local site</title></html>', { contentType: 'text/html' });
    });

    const res = await request(createApp()).post('/api/install/sillytavern/open').send({});

    expect(res.status).toBe(200);
    expect(res.body.reachable).toBe(false);
    expect(res.body.blockedByOtherService).toBe(true);
    // 目标端口被别的网站占用时报 port-conflict 并说明是哪个端口。
    // 核心安全属性：绝不把那个网站当酒馆打开，也绝不在冲突端口上硬启动酒馆。
    expect(res.body.action).toBe('port-conflict');
    expect(res.body.notice).toContain('8000');
    expect(res.body.notice).toContain('占用');
    const openedTargets = childProcess.spawn.mock.calls.map((call) => call[1]).flat();
    expect(openedTargets).not.toContain('http://127.0.0.1:8000');
    // 冲突时不得启动酒馆进程。
    expect(openedTargets).not.toContain('server.js');
  });

  it('still starts when another site occupies a different port than the tavern uses', async () => {
    // 8000 上有别的网站，但酒馆配在 8001——启动路径通畅，不该被误判为冲突。
    fs.writeFileSync(path.join(tempDir, 'config.yaml'), 'port: 8001\n', 'utf8');
    let started = false;
    childProcess.exec.mockImplementation((cmd, options, callback) => {
      const match = String(cmd).match(/(?:TCP:|:)(\d+)/);
      const port = match ? Number(match[1]) : 0;
      if (port === 8000 || (started && port === 8001)) {
        callback(null, `node 123 apple 9u IPv4 TCP *:${port} (LISTEN)`);
        return;
      }
      callback(new Error('not listening'), '');
    });
    childProcess.spawn.mockImplementation((cmd, args) => {
      if (Array.isArray(args) && args.includes('server.js')) started = true;
      return createChildProcessMock();
    });
    global.fetch.mockImplementation(async (url) => {
      const target = String(url);
      if (target.includes(':8000')) return mockResponse('<html>other site</html>', { status: 404, contentType: 'text/html' });
      if (!started) throw new Error('connection refused');
      if (target.includes(':8001/csrf-token')) return mockResponse(JSON.stringify({ token: 'tk' }), { contentType: 'application/json' });
      if (target.includes(':8001/api/plugins/st-iot-bridge/status')) return mockResponse(JSON.stringify({ ok: true }), { contentType: 'application/json' });
      throw new Error('connection refused');
    });

    const res = await request(createApp()).post('/api/install/sillytavern/open').send({});

    expect(res.status).toBe(200);
    expect(res.body.action).toBe('started');
    expect(res.body.port).toBe(8001);
  });

  it('opens SillyTavern only after the csrf-token probe matches', async () => {
    mockListeningPorts([8001]);
    global.fetch.mockImplementation(async (url) => {
      if (String(url) === 'http://127.0.0.1:8001/csrf-token') return mockResponse({ token: 'csrf-ok' });
      return mockResponse('', { status: 404, contentType: 'text/html' });
    });

    const res = await request(createApp()).post('/api/install/sillytavern/open').send({});

    expect(res.status).toBe(200);
    expect(res.body.reachable).toBe(true);
    expect(res.body.url).toBe('http://127.0.0.1:8001');
    const openedTargets = childProcess.spawn.mock.calls.map((call) => call[1]).flat();
    expect(openedTargets).toContain('http://127.0.0.1:8001');
  });

  it('prefers real SillyTavern on 8001 while leaving a non-SillyTavern 8000 service alone', async () => {
    mockListeningPorts([8000, 8001]);
    global.fetch.mockImplementation(async (url) => {
      if (String(url) === 'http://127.0.0.1:8001/csrf-token') return mockResponse({ token: 'csrf-ok' });
      return mockResponse({ detail: 'Not Found' }, { status: 404, contentType: 'application/json' });
    });

    const res = await request(createApp()).post('/api/install/sillytavern/open').send({});

    expect(res.status).toBe(200);
    expect(res.body.reachable).toBe(true);
    expect(res.body.url).toBe('http://127.0.0.1:8001');
    expect(res.body.runtime.portConflict).toBe(true);
    expect(res.body.blockedByOtherService).toBe(false);
    const openedTargets = childProcess.spawn.mock.calls.map((call) => call[1]).flat();
    expect(openedTargets).toContain('http://127.0.0.1:8001');
    expect(openedTargets).not.toContain('http://127.0.0.1:8000');
  });

  it('always lets the installer verify the complete dependency tree before redeploy', async () => {
    fs.mkdirSync(path.join(tempDir, 'plugins', 'st-iot-bridge', 'node_modules', 'express'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'plugins', 'st-iot-bridge', 'node_modules', 'node-fetch'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'plugins', 'st-iot-bridge', 'node_modules', 'express', 'package.json'), '{}', 'utf8');
    fs.writeFileSync(path.join(tempDir, 'plugins', 'st-iot-bridge', 'node_modules', 'node-fetch', 'package.json'), '{}', 'utf8');
    childProcess.spawn.mockImplementation(() => createChildProcessMock({ stdout: '部署完成\n' }));

    const res = await request(createApp()).post('/api/install/install-plugin').send({ skipNpmInstall: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, mode: 'managed', installDir: tempDir });
    const args = childProcess.spawn.mock.calls[0][1];
    expect(args).toEqual(expect.arrayContaining(['--skip-control-panel', '--no-start-sillytavern', '--sillytavern-port', '8001']));
    expect(args).not.toContain('--skip-npm-install');
  });

  it('returns an error status when the installer process fails', async () => {
    childProcess.spawn.mockImplementation(() => createChildProcessMock({ code: 17, stderr: 'dependency verification failed\n' }));

    const res = await request(createApp()).post('/api/install/install-plugin').send({});

    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({
      ok: false,
      code: 'INSTALL_PROCESS_FAILED',
      exitCode: 17,
      message: 'dependency verification failed',
      progress: { active: false, phase: 'failed', percent: 8 },
    });
  });

  // 机型选择器：检测推荐 + 手动选档。档位标识会参与拼接离线资源路径，
  // 必须白名单校验，不能让任意字符串进来。
  describe('machine profiles', () => {
    it('reports the detected profile and the full selectable list', async () => {
      const res = await request(createApp()).get('/api/install/machine-profiles');

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      // 推荐档必须与真实运行环境一致，不能是硬编码的某台机器。
      expect(res.body.detectedKey).toBe(`${process.platform}-${process.arch}`);
      expect(res.body.platform).toBe(process.platform);
      expect(res.body.arch).toBe(process.arch);
      // 列表要能覆盖用户为另一台机器挑选的需求。
      const keys = res.body.profiles.map((profile) => profile.key);
      expect(keys).toEqual(expect.arrayContaining([
        'darwin-arm64', 'darwin-x64', 'win32-x64', 'win32-arm64', 'linux-x64',
      ]));
      // 有且只有一个推荐档。
      expect(res.body.profiles.filter((profile) => profile.recommended)).toHaveLength(1);
      // Mac 两档共用一个包（pyobjc 是 universal binary），不重复打包。
      const macBundles = res.body.profiles
        .filter((profile) => profile.platform === 'darwin')
        .map((profile) => profile.bundleKey);
      expect(new Set(macBundles).size).toBe(1);
    });

    it('rejects an unknown or path-traversing profile key', async () => {
      for (const bad of ['../../etc/passwd', 'darwin-arm64; rm -rf /', 'made-up']) {
        const res = await request(createApp())
          .post('/api/install/sillytavern/provision')
          .send({ mode: 'managed', profileKey: bad });

        expect(res.status).toBe(400);
        expect(res.body.error).toMatchObject({ code: 'MACHINE_PROFILE_INVALID' });
      }
      // 被拒时不得启动安装器。
      const spawnedInstaller = childProcess.spawn.mock.calls
        .filter((call) => Array.isArray(call[1]) && call[1].some((arg) => String(arg).includes('install-plugin')));
      expect(spawnedInstaller).toHaveLength(0);
    });

    it('accepts a valid non-recommended profile so users can prepare another machine', async () => {
      const other = process.platform === 'win32' ? 'darwin-arm64' : 'win32-x64';

      const res = await request(createApp())
        .post('/api/install/sillytavern/provision')
        .send({ mode: 'managed', profileKey: other });

      // 合法档位不应被机型校验拦下（后续可能因环境原因失败，但不是 400 机型错误）。
      expect(res.body?.error?.code).not.toBe('MACHINE_PROFILE_INVALID');
    });
  });

  it('rejects an invalid SillyTavern directory before spawning the installer', async () => {
    const invalidDir = path.join(tempDir, 'not-sillytavern');
    fs.mkdirSync(invalidDir, { recursive: true });

    const res = await request(createApp())
      .post('/api/install/install-plugin')
      .send({ sillytavernDir: invalidDir });

    expect(res.status).toBe(412);
    expect(res.body.error).toMatchObject({ code: 'SILLYTAVERN_DIR_INVALID' });
    expect(childProcess.spawn).not.toHaveBeenCalled();
  });
});
