const express = require('express');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const { browserApiCors } = require('../middleware/browserApiAccess');

jest.mock('child_process', () => ({
  exec: jest.fn((cmd, options, callback) => callback(new Error('not listening'), '')),
  spawn: jest.fn(() => ({ unref: jest.fn() })),
}));

const childProcess = require('child_process');
const installRouter = require('../routes/install');

function mockResponse(body, { status = 200, contentType = 'application/json' } = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: jest.fn(() => contentType) },
    text: jest.fn(async () => text),
  };
}

function createChildProcessMock({ code = 0, stdout = '', stderr = '' } = {}) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = jest.fn();
  child.unref = jest.fn();
  process.nextTick(() => {
    if (stdout) child.stdout.emit('data', stdout);
    if (stderr) child.stderr.emit('data', stderr);
    child.emit('close', code, null);
  });
  return child;
}

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/install', installRouter);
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
  let previousFetch;

  beforeEach(() => {
    childProcess.exec.mockClear();
    childProcess.spawn.mockClear();
    childProcess.exec.mockImplementation((cmd, options, callback) => callback(new Error('not listening'), ''));
    childProcess.spawn.mockImplementation(() => createChildProcessMock());
    previousFetch = global.fetch;
    global.fetch = jest.fn();
    previousDir = process.env.SILLYTAVERN_DIR;
    previousManagedDir = process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR;
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-install-route-'));
    fs.mkdirSync(path.join(tempDir, 'default'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'public'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'default', 'config.yaml'), 'enableServerPlugins: true\n', 'utf8');
    process.env.SILLYTAVERN_DIR = tempDir;
  });

  afterEach(() => {
    if (previousDir === undefined) delete process.env.SILLYTAVERN_DIR;
    else process.env.SILLYTAVERN_DIR = previousDir;
    if (previousManagedDir === undefined) delete process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR;
    else process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR = previousManagedDir;
    global.fetch = previousFetch;
    fs.rmSync(tempDir, { recursive: true, force: true });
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
        offline: { available: false, verification: 'sha256-before-install' },
      },
    });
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
    childProcess.spawn.mockImplementation(() => child);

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
    expect(childProcess.spawn).toHaveBeenCalledTimes(1);
    child.emit('close', 0, null);
    const first = await firstRequest;
    expect(first.status).toBe(200);
    expect(first.body.ok).toBe(true);
  });

  it('keeps the install lock after timeout until the child process actually closes', async () => {
    const targetDir = path.join(tempDir, 'timeout-target');
    process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR = targetDir;
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = jest.fn();
    child.pid = 424242;
    childProcess.spawn
      .mockImplementationOnce(() => child)
      .mockImplementationOnce(() => createChildProcessMock({ stdout: 'retry completed\n' }));
    let processGroupAlive = true;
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
      return realSetTimeout(callback, delay, ...args);
    });

    try {
      const first = await request(createApp())
        .post('/api/install/sillytavern/provision')
        .send({ mode: 'managed' });
      expect(first.status).toBe(504);
      expect(first.body).toMatchObject({ ok: false, code: 'INSTALL_TIMEOUT' });
      expect(killSpy).toHaveBeenCalledWith(-child.pid, 'SIGTERM');

      child.emit('close', null, 'SIGTERM');

      const whileClosing = await request(createApp())
        .post('/api/install/sillytavern/provision')
        .send({ mode: 'managed' });
      expect(whileClosing.status).toBe(409);
      expect(whileClosing.body.error).toMatchObject({ code: 'INSTALL_ALREADY_RUNNING' });
      expect(childProcess.spawn).toHaveBeenCalledTimes(1);

      processGroupAlive = false;
      await new Promise((resolve) => realSetTimeout(resolve, 70));
      const afterClose = await request(createApp())
        .post('/api/install/sillytavern/provision')
        .send({ mode: 'managed' });
      expect(afterClose.status).toBe(200);
      expect(afterClose.body.ok).toBe(true);
      expect(childProcess.spawn).toHaveBeenCalledTimes(2);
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
    child.pid = 515151;
    const killer = new EventEmitter();
    let installStarts = 0;
    const spawnImpl = jest.fn((command) => {
      if (command === 'taskkill') {
        process.nextTick(() => killer.emit('close', 1));
        return killer;
      }
      if (command === process.execPath) {
        installStarts += 1;
        return installStarts === 1 ? child : createChildProcessMock({ stdout: 'retry completed\n' });
      }
      throw new Error('unexpected command: ' + command);
    });
    let confirmTreeExit;
    const processTreeProbe = jest.fn(() => new Promise((resolve) => {
      confirmTreeExit = resolve;
    }));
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
      });
      const first = await firstResponse.completed;
      expect(first).toMatchObject({ status: 504, body: { code: 'INSTALL_TIMEOUT' } });
      child.emit('close', null, 'SIGTERM');

      const probeDeadline = Date.now() + 250;
      while (processTreeProbe.mock.calls.length === 0 && Date.now() < probeDeadline) {
        await new Promise((resolve) => realSetTimeout(resolve, 1));
      }
      expect(processTreeProbe).toHaveBeenCalledTimes(1);
      const blockedResponse = createDirectResponse();
      installRouter.__test.runInstaller(blockedResponse.res, {
        args: ['installer.js'],
        installDir: tempDir,
        mode: 'managed',
        platform: 'win32',
        spawnImpl,
        processTreeProbe,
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
    const exited = await installRouter.__test.probeWindowsProcessTreeExit(616161, { spawnImpl: exitedSpawn });
    expect(exited).toEqual({ confirmed: true, error: null });
    expect(exitedSpawn.mock.calls[0][0]).toBe('powershell.exe');
    expect(exitedSpawn.mock.calls[0][1]).toEqual(expect.arrayContaining(['-NoProfile', '-NonInteractive']));

    const active = await installRouter.__test.probeWindowsProcessTreeExit(616161, { spawnImpl: spawnProbe(3) });
    expect(active).toEqual({ confirmed: false, error: null });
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

  it('refuses to open a listening non-SillyTavern website as SillyTavern', async () => {
    mockListeningPorts([8000]);
    global.fetch.mockImplementation(async (url) => {
      if (String(url).endsWith('/csrf-token')) return mockResponse('<html>not json</html>', { status: 404, contentType: 'text/html' });
      return mockResponse('<html><title>Other local site</title></html>', { contentType: 'text/html' });
    });

    const res = await request(createApp()).post('/api/install/sillytavern/open').send({});

    expect(res.status).toBe(200);
    expect(res.body.reachable).toBe(false);
    expect(res.body.blockedByOtherService).toBe(true);
    expect(res.body.action).toBe('opened-install-dir');
    const openedTargets = childProcess.spawn.mock.calls.map((call) => call[1]).flat();
    expect(openedTargets).not.toContain('http://127.0.0.1:8000');
    expect(openedTargets.some((target) => String(target).startsWith('file://'))).toBe(true);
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
    expect(res.body).toMatchObject({ ok: true, mode: 'install', installDir: tempDir });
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
