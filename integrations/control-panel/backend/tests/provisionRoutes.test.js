const express = require('express');
const request = require('supertest');

jest.mock('../services/provisionService', () => ({
  getContext: jest.fn(),
  scanDevices: jest.fn(),
  createSession: jest.fn(),
  listSessions: jest.fn(),
  getSession: jest.fn(),
  updateWifi: jest.fn(),
  updateBroker: jest.fn(),
  applySession: jest.fn(),
  removeSession: jest.fn(),
}));

const provisionService = require('../services/provisionService');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/provision', require('../routes/provision'));
  return app;
}

describe('provision routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns context payload', async () => {
    provisionService.getContext.mockResolvedValue({
      transport: {
        acceptancePath: 'mqtt',
        onboardingPath: 'ble',
      },
    });

    const res = await request(createApp()).get('/api/provision/context');

    expect(res.status).toBe(200);
    expect(res.body.transport.acceptancePath).toBe('mqtt');
  });

  it('forwards scan query params to service', async () => {
    provisionService.scanDevices.mockResolvedValue({
      transport: 'ble',
      source: 'scan-once',
      scanTimeout: 5,
      devices: [{ deviceId: 'CUNZHI01' }],
    });

    const res = await request(createApp())
      .get('/api/provision/devices')
      .query({ deviceId: 'CUNZHI01', scanTimeout: 5 });

    expect(res.status).toBe(200);
    expect(provisionService.scanDevices).toHaveBeenCalledWith({
      deviceId: 'CUNZHI01',
      scanTimeout: '5',
    });
    expect(res.body.devices).toHaveLength(1);
  });

  it('maps invalid create-session input to 400', async () => {
    const error = new Error('创建首配会话时至少需要 deviceId 或 bleAddress');
    error.code = 'PROVISION_INVALID_INPUT';
    provisionService.createSession.mockImplementation(() => {
      throw error;
    });

    const res = await request(createApp())
      .post('/api/provision/sessions')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'PROVISION_INVALID_INPUT',
      message: '创建首配会话时至少需要 deviceId 或 bleAddress',
    });
  });

  it('maps mqtt-not-observed to 504', async () => {
    const error = new Error('Wi-Fi 已写入设备，但在 45 秒内未观察到设备通过 MQTT 上线');
    error.code = 'PROVISION_MQTT_NOT_OBSERVED';
    provisionService.applySession.mockRejectedValue(error);

    const res = await request(createApp())
      .post('/api/provision/sessions/s1/apply')
      .send({});

    expect(res.status).toBe(504);
    expect(res.body.error).toEqual({
      code: 'PROVISION_MQTT_NOT_OBSERVED',
      message: 'Wi-Fi 已写入设备，但在 45 秒内未观察到设备通过 MQTT 上线',
    });
  });
});
