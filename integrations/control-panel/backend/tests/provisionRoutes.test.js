const express = require('express');
const request = require('supertest');

jest.mock('../services/provisionService', () => ({
  getContext: jest.fn(),
  scanDevices: jest.fn(),
  createSession: jest.fn(),
  listSessions: jest.fn(),
  getSession: jest.fn(),
  updateWifi: jest.fn(),
  updateMqttTarget: jest.fn(),
  connectWifiAndWaitForMqtt: jest.fn(),
  updateBroker: jest.fn(),
  applySession: jest.fn(),
  checkMqttOnline: jest.fn(),
  checkMqttForDevice: jest.fn(),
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
        acceptancePath: 'ble_or_mqtt',
        onboardingPath: 'ble',
        runtimePrimary: 'mqtt',
        fallback: 'ble',
        handoff: 'ble_to_mqtt',
      },
    });

    const res = await request(createApp()).get('/api/provision/context');

    expect(res.status).toBe(200);
    expect(res.body.transport.acceptancePath).toBe('ble_or_mqtt');
    expect(res.body.transport.runtimePrimary).toBe('mqtt');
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

  it('writes Wi-Fi and waits for MQTT through one connect request', async () => {
    provisionService.connectWifiAndWaitForMqtt.mockResolvedValue({
      ok: true,
      mqtt: { observed: true },
    });

    const res = await request(createApp())
      .post('/api/provision/sessions/s1/connect')
      .send({ ssid: 'HomeWiFi', password: 'secret123', mqttDeviceId: 'mqtt-a' });

    expect(res.status).toBe(200);
    expect(provisionService.connectWifiAndWaitForMqtt).toHaveBeenCalledWith('s1', {
      ssid: 'HomeWiFi',
      password: 'secret123',
      mqttDeviceId: 'mqtt-a',
    });
    expect(res.body.mqtt.observed).toBe(true);
  });

  it('updates the deterministic MQTT target inside the existing session', async () => {
    provisionService.updateMqttTarget.mockReturnValue({
      id: 's1',
      mqttTargetMode: 'manual',
      device: { mqttDeviceId: 'mqtt-a' },
    });

    const res = await request(createApp())
      .post('/api/provision/sessions/s1/mqtt-target')
      .send({ mqttDeviceId: 'mqtt-a' });

    expect(res.status).toBe(200);
    expect(provisionService.updateMqttTarget).toHaveBeenCalledWith('s1', { mqttDeviceId: 'mqtt-a' });
    expect(res.body.device.mqttDeviceId).toBe('mqtt-a');
  });

  it.each([
    ['PROVISION_MQTT_TARGET_NOT_FOUND', 404],
    ['PROVISION_MQTT_TARGET_INCOMPATIBLE', 409],
    ['PROVISION_MQTT_IDENTITY_CONFIRMATION_REQUIRED', 409],
    ['PROVISION_BLE_RECOVERY_FAILED', 503],
  ])('maps %s to %s', async (code, status) => {
    const error = new Error('目标不可用');
    error.code = code;
    provisionService.updateMqttTarget.mockImplementation(() => { throw error; });

    const res = await request(createApp())
      .post('/api/provision/sessions/s1/mqtt-target')
      .send({ mqttDeviceId: 'mqtt-a' });

    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
  });

  it('maps firmware endpoint support requirement to 409', async () => {
    const error = new Error('设备固件未确认 MQTT 地址配置');
    error.code = 'PROVISION_FIRMWARE_BROKER_CONFIG_REQUIRED';
    error.status = 409;
    provisionService.applySession.mockRejectedValue(error);

    const res = await request(createApp())
      .post('/api/provision/sessions/s1/apply')
      .send({});

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PROVISION_FIRMWARE_BROKER_CONFIG_REQUIRED');
  });

  it('checks MQTT return without applying Wi-Fi again', async () => {
    provisionService.checkMqttOnline.mockResolvedValue({
      ok: true,
      mqtt: { observed: false },
    });

    const res = await request(createApp())
      .post('/api/provision/sessions/s1/check-mqtt')
      .send({});

    expect(res.status).toBe(200);
    expect(provisionService.checkMqttOnline).toHaveBeenCalledWith('s1', {});
    expect(res.body.mqtt.observed).toBe(false);
  });

  it('checks a known device MQTT return without requiring a provisioning session', async () => {
    provisionService.checkMqttForDevice.mockResolvedValue({ ok: true, mqtt: { observed: false } });

    const res = await request(createApp())
      .post('/api/provision/check-mqtt')
      .send({ deviceId: 'CUNZHI01', deviceType: 'CUNZHI01' });

    expect(res.status).toBe(200);
    expect(provisionService.checkMqttForDevice).toHaveBeenCalledWith({ deviceId: 'CUNZHI01', deviceType: 'CUNZHI01' });
  });
});
