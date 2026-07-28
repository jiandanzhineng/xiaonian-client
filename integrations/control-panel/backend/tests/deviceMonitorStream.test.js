const express = require('express');
const http = require('http');

let mockDataReportHandler = null;
const mockUnsubscribe = jest.fn();
const mockDevice = {
  id: 'monitor-dev',
  type: 'CUNZHI01',
  data: { pressure: 11, power: 0 },
  lastReport: 1720000000000,
};

jest.mock('../services/deviceService', () => ({
  getDeviceById: jest.fn(() => mockDevice),
  onDeviceDataReport: jest.fn((handler) => {
    mockDataReportHandler = handler;
    return mockUnsubscribe;
  }),
  getDeviceDataReportCursor: jest.fn(() => 7),
  listDevicesForApi: jest.fn(() => [mockDevice]),
}));

jest.mock('../services/reportingService', () => ({
  beginLiveMonitoring: jest.fn(() => true),
  endLiveMonitoring: jest.fn(() => true),
}));

jest.mock('../services/firmwareOtaService', () => ({
  getOtaStatus: jest.fn(() => ({})),
  onOtaStatus: jest.fn(() => () => {}),
}));

jest.mock('../services/nicknameService', () => ({ setNickname: jest.fn() }));
jest.mock('../services/controllerHubService', () => ({
  acquireControl: jest.fn(() => ({ ok: true })),
  releaseClient: jest.fn(),
  releaseDevice: jest.fn(),
  noteActivity: jest.fn(),
}));
jest.mock('../services/outputSafetyService', () => ({
  cancel: jest.fn(),
  cancelDevice: jest.fn(),
  durationFromRequest: jest.fn(() => 5000),
  hasPendingDevice: jest.fn(() => false),
  schedule: jest.fn(() => null),
}));
jest.mock('../utils/logger', () => ({ debug: jest.fn(), error: jest.fn(), info: jest.fn(), warn: jest.fn() }));

const deviceService = require('../services/deviceService');
const reportingService = require('../services/reportingService');
const deviceRouter = require('../routes/devices');

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/devices', deviceRouter);
  return app;
}

describe('device monitor SSE', () => {
  beforeEach(() => {
    mockDataReportHandler = null;
    mockDevice.data = { pressure: 11, power: 0 };
    jest.clearAllMocks();
  });

  it('streams live updates and releases monitoring after disconnect', (done) => {
    const server = makeApp().listen(0, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      let received = '';
      let updateSent = false;
      let finished = false;
      const finish = (error) => {
        if (finished) return;
        finished = true;
        client.destroy();
        const deadline = Date.now() + 1000;
        const verifyCleanup = () => {
          if (!mockUnsubscribe.mock.calls.length || !reportingService.endLiveMonitoring.mock.calls.length) {
            if (Date.now() < deadline) return setTimeout(verifyCleanup, 10);
            error = error || new Error('device monitor cleanup timed out');
          }
          server.close(() => done(error));
        };
        verifyCleanup();
      };
      const timeout = setTimeout(() => finish(new Error('device monitor update timed out')), 3000);
      const client = http.get(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/devices/monitor-dev/monitor-stream',
          headers: { Accept: 'text/event-stream' },
        },
        (res) => {
          res.setEncoding('utf8');
          res.on('data', (chunk) => {
            received += chunk;
            if (!received.includes('event: history')) return;
            if (!updateSent) {
              updateSent = true;
              mockDataReportHandler?.({
                deviceId: 'monitor-dev',
                sequence: 8,
                receivedAt: 1720000000123,
                incomingData: { pressure: 11 },
                nextData: { pressure: 11, power: 0, transport: 'ble' },
                message: { transport: 'ble' },
              });
              return;
            }
            if (!received.includes('event: update') || !received.includes('"sequence":8')) return;
            clearTimeout(timeout);
            try {
              expect(deviceService.onDeviceDataReport).toHaveBeenCalledTimes(1);
              expect(reportingService.beginLiveMonitoring).toHaveBeenCalledWith('monitor-dev');
              expect(received).toContain('"receivedAt":1720000000123');
              expect(received).toContain('"transport":"ble"');
              expect(received).toContain('"updatedFields":["pressure"]');
              expect(received).toContain('"pressure":11');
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
