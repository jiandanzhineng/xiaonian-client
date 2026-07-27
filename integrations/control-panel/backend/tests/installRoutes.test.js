const express = require('express');
const { EventEmitter } = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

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

describe('install routes', () => {
  let tempDir;
  let previousDir;
  let previousFetch;

  beforeEach(() => {
    childProcess.exec.mockClear();
    childProcess.spawn.mockClear();
    childProcess.exec.mockImplementation((cmd, options, callback) => callback(new Error('not listening'), ''));
    childProcess.spawn.mockImplementation(() => createChildProcessMock());
    previousFetch = global.fetch;
    global.fetch = jest.fn();
    previousDir = process.env.SILLYTAVERN_DIR;
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-install-route-'));
    fs.mkdirSync(path.join(tempDir, 'default'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'public'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'default', 'config.yaml'), 'enableServerPlugins: true\n', 'utf8');
    process.env.SILLYTAVERN_DIR = tempDir;
  });

  afterEach(() => {
    if (previousDir === undefined) delete process.env.SILLYTAVERN_DIR;
    else process.env.SILLYTAVERN_DIR = previousDir;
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
    });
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

  it('uses a lightweight redeploy path from the control panel when plugin dependencies already exist', async () => {
    fs.mkdirSync(path.join(tempDir, 'plugins', 'st-iot-bridge', 'node_modules', 'express'), { recursive: true });
    fs.mkdirSync(path.join(tempDir, 'plugins', 'st-iot-bridge', 'node_modules', 'node-fetch'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, 'plugins', 'st-iot-bridge', 'node_modules', 'express', 'package.json'), '{}', 'utf8');
    fs.writeFileSync(path.join(tempDir, 'plugins', 'st-iot-bridge', 'node_modules', 'node-fetch', 'package.json'), '{}', 'utf8');
    childProcess.spawn.mockImplementation(() => createChildProcessMock({ stdout: '部署完成\n' }));

    const res = await request(createApp()).post('/api/install/install-plugin').send({});

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, mode: 'fast-redeploy', installDir: tempDir });
    const args = childProcess.spawn.mock.calls[0][1];
    expect(args).toEqual(expect.arrayContaining(['--skip-control-panel', '--skip-npm-install', '--sillytavern-port', '8001']));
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
