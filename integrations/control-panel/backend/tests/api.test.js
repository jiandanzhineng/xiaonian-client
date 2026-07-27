const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

let mockFrontendDistDir = '';
let mockFrontendIndexPath = '';
let backendLoaded = false;

function cleanupFrontendFixture() {
  if (backendLoaded) {
    try { require('../services/mqttClientService').disconnect(); } catch (_) {}
    try { require('../services/deviceService').cleanup(); } catch (_) {}
  }
  if (mockFrontendDistDir) {
    try { fs.rmSync(mockFrontendDistDir, { recursive: true, force: true }); } catch (_) {}
  }
}

process.once('exit', cleanupFrontendFixture);
afterAll(() => {
  process.removeListener('exit', cleanupFrontendFixture);
  cleanupFrontendFixture();
});

mockFrontendDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-backend-frontend-'));
mockFrontendIndexPath = path.join(mockFrontendDistDir, 'index.html');

jest.mock('../config/frontendPaths', () => ({
  frontendDistDir: mockFrontendDistDir,
  frontendIndexPath: mockFrontendIndexPath,
}));

fs.writeFileSync(mockFrontendIndexPath, '<!doctype html><html><body><div id="app">test-shell</div></body></html>', 'utf8');

jest.mock('../services/mqttService', () => ({
  getAutoStartConfig: jest.fn(() => null),
  start: jest.fn(async ({ port = 1883, bind = '127.0.0.1' } = {}) => ({
    running: true,
    broker: 'mock',
    port,
    bind,
  })),
  status: jest.fn(async () => ({ running: false, broker: 'mock' })),
  stop: jest.fn(async () => ({ running: false, broker: 'mock' })),
}));

jest.mock('../services/mdnsService', () => {
  let current = { running: false };
  return {
    publish: jest.fn(() => {
      current = { pid: 12345, running: true };
      return current;
    }),
    unpublish: jest.fn(() => {
      current = { running: false };
      return current;
    }),
    status: jest.fn(() => current),
  };
});

const app = require('../index');
backendLoaded = true;

jest.setTimeout(20000);

function pickCandidateIp(rows) {
  const ips = Array.isArray(rows) ? rows.filter((x) => x && x.ip && x.ip !== '127.0.0.1') : [];
  return ips.length ? ips[0].ip : null;
}

describe('Backend API (Express)', () => {
  it('GET /api should be OK', async () => {
    const res = await request(app).get('/api');
    expect(res.status).toBe(200);
    expect(typeof res.text).toBe('string');
  });

  it('GET /setup should serve the SPA shell', async () => {
    const res = await request(app).get('/setup');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('<div id="app">');
  });

  it('refreshes the SPA shell when frontend index.html changes after backend start', async () => {
    const marker = `dynamic-shell-${Date.now()}`;
    fs.writeFileSync(mockFrontendIndexPath, `<!doctype html><html><body><div id="app">${marker}</div></body></html>`, 'utf8');
    const updatedTime = new Date(Date.now() + 1000);
    fs.utimesSync(mockFrontendIndexPath, updatedTime, updatedTime);

    const res = await request(app).get('/setup');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-cache');
    expect(res.text).toContain(marker);
  });

  it('missing frontend assets should stay 404 instead of falling back to the SPA shell', async () => {
    const res = await request(app).get('/assets/definitely-missing.js');
    expect(res.status).toBe(404);
  });

  it('MQTT status/start/stop should respond (skip running assertions when env missing)', async () => {
    let res = await request(app).get('/api/mqtt/status');
    expect(res.status).toBe(200);
    expect(typeof res.body.running).toBe('boolean');

    // Try start (may fail if mosquitto not installed)
    res = await request(app)
      .post('/api/mqtt/start')
      .send({ port: 1883, bind: '127.0.0.1' })
      .set('Content-Type', 'application/json');
    expect(res.status).toBe(200);
    // wait a little and check status again
    await new Promise((r) => setTimeout(r, 250));
    res = await request(app).get('/api/mqtt/status');
    expect(res.status).toBe(200);
    expect(typeof res.body.running).toBe('boolean');

    // Stop should set running=false (even if not actually started)
    res = await request(app).post('/api/mqtt/stop');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('running', false);
  });

  it('GET /network/ips should return an array with IPv4 items', async () => {
    const res = await request(app).get('/api/network/ips');
    expect([200, 500]).toContain(res.status); // env without IPv4 may return 500 per route logic
    if (res.status === 200) {
      expect(Array.isArray(res.body)).toBe(true);
      for (const r of res.body) {
        expect(typeof r.ip).toBe('string');
        expect(r.ip).not.toBe('127.0.0.1');
        expect(typeof r.cidr).toBe('number');
        expect(r.cidr).toBeGreaterThanOrEqual(1);
        expect(r.cidr).toBeLessThanOrEqual(32);
        expect(typeof r.interface).toBe('string');
        expect(r.interface.length).toBeGreaterThan(0);
      }
    }
  });

  it('mDNS publish/status/unpublish should respond (skip when env missing)', async () => {
    // First, get candidate IP
    const net = await request(app).get('/api/network/ips');
    if (net.status !== 200 || !Array.isArray(net.body) || net.body.length === 0) {
      // No IPv4 available, skip
      return;
    }
    const candidateIp = pickCandidateIp(net.body);
    if (!candidateIp) return;

    // Try publish
    let res = await request(app)
      .post('/api/mdns/publish')
      .send({ ip: candidateIp })
      .set('Content-Type', 'application/json');

    // If failed (missing python/zeroconf), just skip assertions
    if (res.status !== 200 || (res.body && res.body.error)) {
      return;
    }

    const id = res.body.id;
    expect(res.body.running).toBe(true);
    expect(typeof res.body.pid).toBe('number');

    // status
    res = await request(app).get('/api/mdns/status');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('running', true);
    expect(typeof res.body.pid).toBe('number');

    // unpublish
    res = await request(app)
      .post('/api/mdns/unpublish')
      .send({ id })
      .set('Content-Type', 'application/json');
    expect(res.status).toBe(200);
    expect(res.body.running).toBe(false);
  });
});
