const express = require('express');
const request = require('supertest');

jest.mock('../services/deviceService', () => ({
  invokeDeviceCapability: jest.fn(),
}));

jest.mock('../services/firmwareOtaService', () => ({
  getLatestFirmwareForDevice: jest.fn(),
  getLatestFirmwareForDevices: jest.fn(),
  updateDeviceToLatest: jest.fn(),
  updateDevicesToLatest: jest.fn(),
  blinkLatestDevices: jest.fn(),
  getOtaStatus: jest.fn(),
  onOtaStatus: jest.fn(),
}));

jest.mock('../services/nicknameService', () => ({
  setNickname: jest.fn(),
}));

jest.mock('../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
}));

const deviceService = require('../services/deviceService');
const controllerHubService = require('../services/controllerHubService');
const outputSafetyService = require('../services/outputSafetyService');

const TEST_DEVICE_IDS = ['dev01', 'exclusive01', 'missing', 'CUNZHI01'];

function resetRouteState() {
  for (const deviceId of TEST_DEVICE_IDS) {
    outputSafetyService.cancelDevice(deviceId);
    controllerHubService.releaseDevice(deviceId);
  }
}

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/devices', require('../routes/devices'));
  return app;
}

describe('device capability routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    deviceService.invokeDeviceCapability.mockReset();
    resetRouteState();
  });

  afterEach(() => {
    resetRouteState();
  });

  it('invokes a capability action with input body', async () => {
    deviceService.invokeDeviceCapability.mockReturnValue({ ok: true, transport: 'mqtt', deliveryCount: 1 });

    const res = await request(createApp())
      .post('/api/devices/dev01/capabilities/strength/actions/set')
      .send({ input: { value: 128 } });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, ok: true, transport: 'mqtt', deliveryCount: 1 });
    expect(res.body.hardStop).toMatchObject({ deviceId: 'dev01', channel: 'strength', durationMs: 5000 });
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledWith(
      'dev01',
      'strength',
      'set',
      { value: 128 },
    );
  });

  it('accepts params alias for capability action input', async () => {
    deviceService.invokeDeviceCapability.mockReturnValue({ ok: true });

    const res = await request(createApp())
      .post('/api/devices/dev01/capabilities/reporting/actions/setReportDelay')
      .send({ params: { ms: 250 } });

    expect(res.status).toBe(200);
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledWith(
      'dev01',
      'reporting',
      'setReportDelay',
      { ms: 250 },
    );
  });

  it('rejects a second controller while the device lease is active but always allows stop', async () => {
    deviceService.invokeDeviceCapability.mockReturnValue({ ok: true });

    const first = await request(createApp())
      .post('/api/devices/exclusive01/capabilities/strength/actions/set')
      .set('X-Control-Client', 'sillytavern-bridge')
      .set('X-Control-Duration-Ms', '500')
      .send({ input: { value: 20 } });
    expect(first.status).toBe(200);

    const conflict = await request(createApp())
      .post('/api/devices/exclusive01/capabilities/shock/actions/start')
      .set('X-Control-Client', 'control-panel-hud')
      .send({ input: { voltage: 10 } });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('CONTROLLER_IN_USE');

    const stop = await request(createApp())
      .post('/api/devices/exclusive01/capabilities/strength/actions/stop')
      .set('X-Control-Client', 'control-panel-hud')
      .send({});
    expect(stop.status).toBe(200);

    const afterStop = await request(createApp())
      .post('/api/devices/exclusive01/capabilities/shock/actions/start')
      .set('X-Control-Client', 'control-panel-hud')
      .set('X-Control-Duration-Ms', '100')
      .send({ input: { voltage: 10 } });
    expect(afterStop.status).toBe(200);
  });

  it('maps missing device to 404', async () => {
    const error = new Error('设备不存在');
    error.code = 'DEVICE_NOT_FOUND';
    deviceService.invokeDeviceCapability.mockImplementation(() => {
      throw error;
    });

    const res = await request(createApp())
      .post('/api/devices/missing/capabilities/strength/actions/set')
      .send({ input: { value: 64 } });

    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({
      code: 'DEVICE_NOT_FOUND',
      message: '设备不存在',
    });
  });

  it('maps unsupported capability action to 400', async () => {
    const error = new Error('设备类型 TD01 不支持能力动作: strength.boost');
    error.code = 'DEVICE_CAPABILITY_ACTION_NOT_SUPPORTED';
    deviceService.invokeDeviceCapability.mockImplementation(() => {
      throw error;
    });

    const res = await request(createApp())
      .post('/api/devices/dev01/capabilities/strength/actions/boost')
      .send({ input: { value: 255 } });

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'DEVICE_CAPABILITY_ACTION_NOT_SUPPORTED',
      message: '设备类型 TD01 不支持能力动作: strength.boost',
    });
  });

  it('maps BLE write guard to 501', async () => {
    const error = new Error('CUNZHI01 的 BLE 控制写入映射尚未验证，已先禁用危险指令');
    error.code = 'BLE_WRITE_NOT_IMPLEMENTED';
    deviceService.invokeDeviceCapability.mockImplementation(() => {
      throw error;
    });

    const res = await request(createApp())
      .post('/api/devices/CUNZHI01/capabilities/shock/actions/start')
      .send({ input: { voltage: 24 } });

    expect(res.status).toBe(501);
    expect(res.body.error).toEqual({
      code: 'BLE_WRITE_NOT_IMPLEMENTED',
      message: 'CUNZHI01 的 BLE 控制写入映射尚未验证，已先禁用危险指令',
    });
  });
});
