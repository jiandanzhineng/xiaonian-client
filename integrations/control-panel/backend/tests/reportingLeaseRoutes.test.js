const express = require('express');
const request = require('supertest');

jest.mock('../services/deviceService', () => ({
  getDeviceById: jest.fn(),
  deviceHasCapabilities: jest.fn(),
}));

jest.mock('../services/reportingService', () => ({
  touchLiveLease: jest.fn(),
  releaseLiveLease: jest.fn(),
  noteDeviceActivity: jest.fn(),
  beginLiveMonitoring: jest.fn(),
  endLiveMonitoring: jest.fn(),
  getReportingStatus: jest.fn(),
  getStrategy: jest.fn(() => ({ fastReportMs: 100 })),
  waitForFastReporting: jest.fn(),
}));

jest.mock('../services/firmwareOtaService', () => ({}));
jest.mock('../services/nicknameService', () => ({}));
jest.mock('../services/controllerHubService', () => ({
  acquireControl: jest.fn(() => ({ ok: true, caller: { clientId: 'test' } })),
  releaseDevice: jest.fn(),
  releaseClient: jest.fn(),
  noteActivity: jest.fn(),
}));
jest.mock('../services/outputSafetyService', () => ({
  cancel: jest.fn(),
  cancelDevice: jest.fn(),
  durationFromRequest: jest.fn(() => 5000),
  hasPendingDevice: jest.fn(() => false),
  schedule: jest.fn(),
}));
jest.mock('../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const deviceService = require('../services/deviceService');
const reportingService = require('../services/reportingService');
const deviceRouter = require('../routes/devices');

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/devices', deviceRouter);
  return app;
}

describe('reporting lease routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    deviceService.getDeviceById.mockReturnValue({ id: 'sensor-a', type: 'CUNZHI01', connected: true });
    deviceService.deviceHasCapabilities.mockReturnValue(true);
    reportingService.touchLiveLease.mockReturnValue({ registered: true, leaseCount: 1, desiredDelayMs: 100 });
    reportingService.waitForFastReporting.mockResolvedValue({ registered: true, confirmed: true, desiredDelayMs: 100 });
    reportingService.releaseLiveLease.mockReturnValue(true);
    reportingService.getReportingStatus.mockReturnValue({
      registered: true,
      monitorCount: 0,
      leaseCount: 1,
      desiredDelayMs: 100,
      observedDelayMs: 100,
      confirmed: true,
    });
  });

  it('reports realtime demand without exposing lease identifiers', async () => {
    const response = await request(makeApp()).get('/api/devices/sensor-a/reporting-status');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      reporting: {
        registered: true,
        monitorCount: 0,
        leaseCount: 1,
        desiredDelayMs: 100,
        observedDelayMs: 100,
        confirmed: true,
      },
    });
    expect(reportingService.getReportingStatus).toHaveBeenCalledWith('sensor-a');
    expect(reportingService.touchLiveLease).not.toHaveBeenCalled();
  });

  it('touches a bounded backend-owned lease', async () => {
    const response = await request(makeApp())
      .post('/api/devices/sensor-a/reporting-lease')
      .send({ leaseId: 'sillytavern-game', ttlMs: 10000 });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ ok: true, reporting: { registered: true, desiredDelayMs: 100 } });
    expect(reportingService.touchLiveLease).toHaveBeenCalledWith('sensor-a', 'sillytavern-game', 10000);
    expect(reportingService.waitForFastReporting).toHaveBeenCalledWith('sensor-a');
  });

  it('rejects malformed lease ids and unsupported devices', async () => {
    const malformed = await request(makeApp())
      .post('/api/devices/sensor-a/reporting-lease')
      .send({ leaseId: '../../escape', ttlMs: 10000 });
    expect(malformed.status).toBe(400);
    expect(reportingService.touchLiveLease).not.toHaveBeenCalled();

    deviceService.deviceHasCapabilities.mockReturnValue(false);
    const unsupported = await request(makeApp())
      .post('/api/devices/sensor-a/reporting-lease')
      .send({ leaseId: 'client-a', ttlMs: 10000 });
    expect(unsupported.status).toBe(400);
    expect(unsupported.body.error.code).toBe('DEVICE_REPORTING_UNSUPPORTED');
  });

  it('releases the matching lease idempotently', async () => {
    const response = await request(makeApp())
      .delete('/api/devices/sensor-a/reporting-lease')
      .send({ leaseId: 'sillytavern-game' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, released: true });
    expect(reportingService.releaseLiveLease).toHaveBeenCalledWith('sensor-a', 'sillytavern-game');
  });

  it('returns accepted but not ready when fresh device confirmation times out', async () => {
    reportingService.waitForFastReporting.mockResolvedValue({
      registered: true,
      confirmed: false,
      pending: false,
      desiredDelayMs: 100,
    });

    const response = await request(makeApp())
      .post('/api/devices/sensor-a/reporting-lease')
      .send({ leaseId: 'client-a', ttlMs: 10000 });

    expect(response.status).toBe(202);
    expect(response.body).toMatchObject({ ok: false, accepted: true, reporting: { confirmed: false } });
  });
});
