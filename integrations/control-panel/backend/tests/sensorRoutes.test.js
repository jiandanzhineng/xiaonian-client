const express = require('express');
const http = require('http');
const request = require('supertest');

jest.mock('../utils/http', () => ({
  sendError: jest.fn((res, code, message, status = 500) => res.status(status).json({ error: { code, message } })),
}));

jest.mock('../services/logService', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

jest.mock('../services/reportingService', () => ({
  beginLiveMonitoring: jest.fn(() => ({
    registered: true,
    confirmed: true,
    pending: false,
    observedDelayMs: 100,
  })),
  endLiveMonitoring: jest.fn(() => true),
  getStrategy: jest.fn(() => ({ fastReportMs: 100 })),
}));

const sensorStream = require('../services/sensorStreamService');
const reportingService = require('../services/reportingService');
const sensorRouter = require('../routes/sensors');

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/sensors', sensorRouter);
  return app;
}

describe('sensor routes', () => {
  beforeEach(() => {
    sensorStream.reset();
    jest.clearAllMocks();
  });

  it('persists normalization scales per device through the HTTP API', async () => {
    const app = makeApp();

    const saved = await request(app)
      .post('/api/sensors/scale')
      .send({
        deviceId: 'dev-a',
        sphincterPressure: 80.4,
        tiptoePressure: 160.2,
      });

    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      ok: true,
      sphincterPressure: 80.4,
      tiptoePressure: 160.2,
    });

    const current = await request(app)
      .get('/api/sensors/scale')
      .query({ deviceId: 'dev-a' });

    expect(current.status).toBe(200);
    expect(current.body).toMatchObject({
      ok: true,
      sphincterPressure: 80.4,
      tiptoePressure: 160.2,
    });

    const otherDevice = await request(app)
      .get('/api/sensors/scale')
      .query({ deviceId: 'dev-b' });

    expect(otherDevice.status).toBe(200);
    expect(otherDevice.body).toMatchObject({
      ok: true,
      sphincterPressure: 100,
      tiptoePressure: 100,
    });
  });

  it('returns raw readings plus configured scales in snapshots', async () => {
    const app = makeApp();

    await request(app)
      .post('/api/sensors/scale')
      .send({
        deviceId: 'dev-a',
        sphincterPressure: 80,
        tiptoePressure: 140,
      });

    await request(app)
      .post('/api/sensors/event')
      .send({
        deviceId: 'dev-a',
        kind: 'sphincterPressure',
        value: 120.4,
        source: 'simulator',
      });

    const response = await request(app).get('/api/sensors/snapshot');

    expect(response.status).toBe(200);
    expect(response.body.devices).toEqual([
      expect.objectContaining({
        deviceId: 'dev-a',
        sphincterPressure: 120.4,
        maxSphincterPressure: 80,
        maxTiptoePressure: 140,
      }),
    ]);
  });

  it('forces HTTP sensor injection to remain untrusted even when the caller claims a device source', async () => {
    const trustedReadings = [];
    const off = sensorStream.onTrustedReading((reading) => trustedReadings.push(reading));

    const response = await request(makeApp())
      .post('/api/sensors/event')
      .send({
        deviceId: 'dev-a',
        kind: 'sphincterPressure',
        value: 91,
        source: 'device',
        trusted: true,
      });

    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({ source: 'simulator', trusted: false });
    expect(trustedReadings).toHaveLength(0);
    expect(sensorStream.getTrustedSnapshot().devices).toHaveLength(0);
    off();
  });

  it('clamps scale updates to the supported slider range', async () => {
    const response = await request(makeApp())
      .post('/api/sensors/scale')
      .send({
        deviceId: 'dev-a',
        sphincterPressure: 5,
        tiptoePressure: 999,
      });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      ok: true,
      sphincterPressure: 20,
      tiptoePressure: 500,
    });
  });

  it('rejects scale updates without a target device', async () => {
    const response = await request(makeApp())
      .post('/api/sensors/scale')
      .send({
        sphincterPressure: 80,
      });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('SENSOR_DEVICE_REQUIRED');
  });

  it('keeps device reporting fast while a sensor SSE stream is open', (done) => {
    const app = makeApp();
    const server = app.listen(0, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      const client = http.get(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/sensors/stream?deviceId=dev-a',
          headers: { Accept: 'text/event-stream' },
        },
        (res) => {
          try {
            expect(res.statusCode).toBe(200);
            expect(reportingService.beginLiveMonitoring).toHaveBeenCalledWith('dev-a');
            expect(res.headers['content-type']).toContain('text/event-stream');
          } catch (error) {
            server.close(() => done(error));
            return;
          }
          res.on('close', () => {
            const deadline = Date.now() + 1000;
            const verifyCleanup = () => {
              try {
                if (!reportingService.endLiveMonitoring.mock.calls.some(([id]) => id === 'dev-a')) {
                  if (Date.now() < deadline) {
                    setTimeout(verifyCleanup, 10);
                    return;
                  }
                  throw new Error('sensor SSE monitoring cleanup timed out');
                }
                server.close(done);
              } catch (error) {
                server.close(() => done(error));
              }
            };
            verifyCleanup();
          });
          res.once('data', () => {
            client.destroy();
          });
        },
      );
      client.on('error', (error) => {
        server.close(() => done(error));
      });
    });
  });

  it('only streams readings for the requested device', (done) => {
    const app = makeApp();
    sensorStream.recordReading({ deviceId: 'dev-b', kind: 'sphincterPressure', value: 91, source: 'device' });
    sensorStream.recordReading({ deviceId: 'dev-a', kind: 'sphincterPressure', value: 11, source: 'device' });
    const server = app.listen(0, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      let received = '';
      let finished = false;
      let readingsSent = false;
      const finish = (error) => {
        if (finished) return;
        finished = true;
        client.destroy();
        server.close(() => done(error));
      };
      const timeout = setTimeout(() => finish(new Error('sensor SSE device filter timed out')), 3000);
      const client = http.get(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/sensors/stream?deviceId=dev-a',
          headers: { Accept: 'text/event-stream' },
        },
        (res) => {
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            received += chunk;
            if (!received.includes('event: snapshot')) return;
            if (!readingsSent) {
              readingsSent = true;
              sensorStream.recordReading({ deviceId: 'dev-b', kind: 'sphincterPressure', value: 92, source: 'device' });
              sensorStream.recordReading({ deviceId: 'dev-a', kind: 'sphincterPressure', value: 22, source: 'device' });
              return;
            }
            if (!received.includes('"value":22')) return;
            clearTimeout(timeout);
            try {
              expect(received).toContain('"deviceId":"dev-a"');
              expect(received).not.toContain('"deviceId":"dev-b"');
              expect(received).not.toContain('"value":91');
              expect(received).not.toContain('"value":92');
              finish();
            } catch (error) {
              finish(error);
            }
          });
        },
      );
      client.on('error', (error) => {
        if (!finished) finish(error);
      });
    });
  });
});
