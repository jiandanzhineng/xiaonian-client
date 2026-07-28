jest.mock('../config/deviceTypes', () => ({
  deviceTypeMap: {},
  getDeviceTypeName: jest.fn(() => 'Mock Device'),
  hasOperations: jest.fn(() => false),
  getDeviceTypeConfig: jest.fn(() => ({})),
}));

jest.mock('../devices/registry', () => ({
  getDeviceType: jest.fn(() => ({
    invokeCapability: jest.fn(),
    invokeClose: jest.fn(),
  })),
  hasCapabilities: jest.fn(() => false),
}));

jest.mock('../utils/fileStorage', () => ({
  getItem: jest.fn(() => null),
  setItem: jest.fn(),
}));

jest.mock('../services/mqttClientService', () => ({
  publish: jest.fn(),
}));

jest.mock('../services/nicknameService', () => ({
  getNickname: jest.fn(() => ''),
}));

jest.mock('../services/firmwareOtaService', () => ({
  getJobByDeviceId: jest.fn(() => null),
}));

jest.mock('../services/logService', () => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

jest.mock('../services/sensorStreamService', () => ({
  recordReading: jest.fn(),
}));

const deviceService = require('../services/deviceService');
const sensorStreamService = require('../services/sensorStreamService');
const mqttClient = require('../services/mqttClientService');
const fileStorage = require('../utils/fileStorage');

describe('deviceService sensor sync', () => {
  beforeEach(() => {
    deviceService.state.devices = [];
    deviceService.state.selectedDeviceId = null;
    deviceService.state.dataChangeHandlers = [];
    sensorStreamService.recordReading.mockClear();
    mqttClient.publish.mockClear();
    fileStorage.setItem.mockClear();
    fileStorage.getItem.mockReset().mockReturnValue(null);
  });

  afterEach(() => {
    deviceService.stopOfflineCheck();
    deviceService.flushPendingDeviceSave();
    jest.useRealTimers();
  });

  it('persists the trusted MQTT ingress instead of a transport claimed by the payload', async () => {
    await deviceService.handleDeviceMessage({
      topic: '/dpub/mqtt-dev',
      text: JSON.stringify({
        method: 'report',
        device_type: 'CUNZHI01',
        transport: 'ble',
        connection_source: 'local-ble',
        pressure: 12,
      }),
    });

    expect(deviceService.getDeviceById('mqtt-dev').data).toMatchObject({
      transport: 'mqtt',
      connection_source: 'mqtt',
      pressure: 12,
    });
    expect(sensorStreamService.recordReading).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'mqtt-dev',
      kind: 'sphincterPressure',
      trusted: true,
    }));
  });

  it('preserves BLE provenance only for the trusted local bridge envelope', async () => {
    await deviceService.handleDeviceMessage({
      topic: '/dpub/CUNZHI01',
      transport: 'ble',
      text: JSON.stringify({
        method: 'report',
        device_type: 'CUNZHI01',
        transport: 'mqtt',
        pressure: 18,
      }),
    });

    expect(deviceService.getDeviceById('CUNZHI01').data).toMatchObject({
      transport: 'ble',
      connection_source: 'local-ble',
      pressure: 18,
    });
    expect(sensorStreamService.recordReading).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'CUNZHI01',
      kind: 'sphincterPressure',
      trusted: true,
    }));
  });

  it('migrates persisted native records with reports but no transport as legacy MQTT', () => {
    fileStorage.getItem.mockReturnValueOnce(JSON.stringify([{
      id: 'legacy-mqtt',
      name: 'Legacy Device',
      type: 'CUNZHI01',
      connected: false,
      lastReport: Date.now() - 120000,
      data: { pressure: 9 },
    }]));

    deviceService.initDeviceList();

    expect(deviceService.getDeviceById('legacy-mqtt').data).toMatchObject({
      transport: 'mqtt',
      connection_source: 'mqtt',
    });
    expect(fileStorage.setItem).toHaveBeenCalled();
  });

  it('only forwards sensor readings when device reports are updated', () => {
    deviceService.addDevice({ id: 'dev-1', name: 'Bridge Device', type: 'CUNZHI01' });

    expect(sensorStreamService.recordReading).not.toHaveBeenCalled();

    deviceService.updateDeviceData('dev-1', {
      pressure: 81.3,
      pressure1: 42.2,
    });

    expect(sensorStreamService.recordReading).toHaveBeenNthCalledWith(1, {
      deviceId: 'dev-1',
      kind: 'sphincterPressure',
      value: 81.3,
      source: 'device',
      sourceAt: expect.any(Number),
      trusted: false,
    });
    expect(sensorStreamService.recordReading).toHaveBeenNthCalledWith(2, {
      deviceId: 'dev-1',
      kind: 'tiptoePressure',
      value: 42.2,
      source: 'device',
      sourceAt: expect.any(Number),
      trusted: false,
    });
    expect(sensorStreamService.recordReading.mock.calls[0][0].sourceAt)
      .toBe(sensorStreamService.recordReading.mock.calls[1][0].sourceAt);
  });

  it('coalesces high-frequency device persistence without delaying live state', async () => {
    jest.useFakeTimers();
    deviceService.addDevice({ id: 'fast-dev', name: 'Fast Device', type: 'CUNZHI01' });
    expect(fileStorage.setItem).toHaveBeenCalledTimes(1);

    for (let pressure = 1; pressure <= 12; pressure += 1) {
      deviceService.updateDeviceData('fast-dev', { pressure });
    }

    expect(deviceService.getDeviceById('fast-dev').data.pressure).toBe(12);
    expect(sensorStreamService.recordReading).toHaveBeenCalledTimes(12);
    expect(fileStorage.setItem).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(1000);
    expect(fileStorage.setItem).toHaveBeenCalledTimes(2);
  });

  it('returns an unsubscribe function for live device data listeners', () => {
    deviceService.addDevice({ id: 'stream-dev', name: 'Stream Device', type: 'CUNZHI01' });
    const handler = jest.fn();
    const unsubscribe = deviceService.onDeviceDataChange(handler);

    deviceService.updateDeviceData('stream-dev', { pressure: 10 });
    expect(handler).toHaveBeenCalledTimes(1);

    unsubscribe();
    deviceService.updateDeviceData('stream-dev', { pressure: 20 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('waits for a report newer than the dispatch cursor and ignores mismatched state', async () => {
    deviceService.addDevice({ id: 'ack-dev-1', name: 'Ack Device', type: 'CUNZHI01' });
    deviceService.updateDeviceData('ack-dev-1', { power: 5 });
    const cursor = deviceService.getDeviceDataReportCursor('ack-dev-1');
    let settled = false;
    const pending = deviceService.waitForDeviceState('ack-dev-1', { power: 5 }, {
      afterSequence: cursor,
      timeoutMs: 200,
    }).then((result) => {
      settled = true;
      return result;
    });

    await Promise.resolve();
    expect(settled).toBe(false);

    deviceService.updateDeviceData('ack-dev-1', { pressure: 66, battery: 91 });
    await Promise.resolve();
    expect(settled).toBe(false);

    deviceService.updateDeviceData('ack-dev-1', { power: 0 });
    await Promise.resolve();
    expect(settled).toBe(false);

    deviceService.updateDeviceData('ack-dev-1', { power: 5 });
    await expect(pending).resolves.toMatchObject({
      deviceId: 'ack-dev-1',
      expected: { power: 5 },
      observed: { power: 5 },
      explicitFields: ['power'],
    });
  });

  it('requires every zero target to be present in the same new report', async () => {
    deviceService.addDevice({ id: 'ack-dev-stop', name: 'Ack Device', type: 'CUNZHI01' });
    deviceService.updateDeviceData('ack-dev-stop', {
      power: 0,
      shock: 0,
      voltage: 0,
    });
    const cursor = deviceService.getDeviceDataReportCursor('ack-dev-stop');
    let settled = false;
    const pending = deviceService.waitForDeviceState('ack-dev-stop', {
      power: 0,
      shock: 0,
      voltage: 0,
    }, {
      afterSequence: cursor,
      timeoutMs: 200,
    }).then((result) => {
      settled = true;
      return result;
    });

    deviceService.updateDeviceData('ack-dev-stop', { pressure: 18, pressure1: 9 });
    await Promise.resolve();
    expect(settled).toBe(false);

    deviceService.updateDeviceData('ack-dev-stop', { power: 0 });
    await Promise.resolve();
    expect(settled).toBe(false);

    deviceService.updateDeviceData('ack-dev-stop', {
      power: 0,
      shock: 0,
      voltage: 0,
      battery: 88,
    });
    await expect(pending).resolves.toMatchObject({
      deviceId: 'ack-dev-stop',
      expected: { power: 0, shock: 0, voltage: 0 },
      observed: { power: 0, shock: 0, voltage: 0 },
      explicitFields: ['power', 'shock', 'voltage'],
    });
  });

  it('actively reads back and accumulates only correlated key/value responses', async () => {
    deviceService.addDevice({ id: 'readback-dev', name: 'Readback Device', type: 'CUNZHI01' });
    deviceService.updateDeviceData('readback-dev', {
      game_mode: 2,
      shock: 1,
      voltage: 36,
      power: 9,
    });
    const cursor = deviceService.getDeviceDataReportCursor('readback-dev');
    let settled = false;
    const pending = deviceService.readBackDeviceState('readback-dev', {
      game_mode: 0,
      shock: 0,
      voltage: 0,
      power: 0,
    }, {
      afterSequence: cursor,
      timeoutMs: 300,
      settleMs: 0,
    }).then((result) => {
      settled = true;
      return result;
    });

    const requests = mqttClient.publish.mock.calls.map(([topic, message]) => ({ topic, ...message }));
    expect(requests.map(({ topic, method, key }) => ({ topic, method, key }))).toEqual([
      { topic: '/drecv/readback-dev', method: 'get', key: 'game_mode' },
      { topic: '/drecv/readback-dev', method: 'get', key: 'shock' },
      { topic: '/drecv/readback-dev', method: 'get', key: 'voltage' },
      { topic: '/drecv/readback-dev', method: 'get', key: 'power' },
    ]);
    expect(new Set(requests.map((request) => request.msg_id)).size).toBe(4);

    await deviceService.handleDeviceMessage({
      topic: '/dpub/readback-dev',
      text: JSON.stringify({ method: 'update', game_mode: 0, shock: 0, voltage: 0, power: 0 }),
    });
    await Promise.resolve();
    expect(settled).toBe(false);

    await deviceService.handleDeviceMessage({
      topic: '/dpub/readback-dev',
      text: JSON.stringify({ method: 'update', key: 'power', value: 0, msg_id: requests[0].msg_id }),
    });
    await Promise.resolve();
    expect(settled).toBe(false);

    for (const request of requests.slice(0, 3)) {
      await deviceService.handleDeviceMessage({
        topic: '/dpub/readback-dev',
        text: JSON.stringify({ method: 'update', key: request.key, value: 0, msg_id: request.msg_id }),
      });
    }
    await Promise.resolve();
    expect(settled).toBe(false);

    await deviceService.handleDeviceMessage({
      topic: '/dpub/readback-dev',
      text: JSON.stringify({
        method: 'update',
        key: requests[3].key,
        value: 0,
        msg_id: requests[3].msg_id,
      }),
    });

    await expect(pending).resolves.toMatchObject({
      deviceId: 'readback-dev',
      expected: { game_mode: 0, shock: 0, voltage: 0, power: 0 },
      observed: { game_mode: 0, shock: 0, voltage: 0, power: 0 },
      explicitFields: ['game_mode', 'shock', 'voltage', 'power'],
      readback: {
        deliveryCount: 4,
        publishErrors: [],
      },
    });
    expect(deviceService.getDeviceById('readback-dev').data).not.toHaveProperty('msg_id');
  });

  it('returns the last observed state when device acknowledgement times out', async () => {
    jest.useFakeTimers();
    deviceService.addDevice({ id: 'ack-dev-2', name: 'Ack Device', type: 'CUNZHI01' });
    deviceService.updateDeviceData('ack-dev-2', { power: 0 });
    const cursor = deviceService.getDeviceDataReportCursor('ack-dev-2');
    const pending = deviceService.waitForDeviceState('ack-dev-2', { power: 7 }, {
      afterSequence: cursor,
      timeoutMs: 50,
    });
    const assertion = expect(pending).rejects.toMatchObject({
      code: 'DEVICE_STATE_ACK_TIMEOUT',
      deviceId: 'ack-dev-2',
      expected: { power: 7 },
      observed: { power: 0 },
      reported: { power: undefined },
      reportedFields: [],
    });

    deviceService.updateDeviceData('ack-dev-2', { pressure: 24 });
    await jest.advanceTimersByTimeAsync(50);
    await assertion;
    jest.useRealTimers();
  });
});
