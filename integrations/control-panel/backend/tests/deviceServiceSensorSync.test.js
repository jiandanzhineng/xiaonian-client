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

jest.mock('../services/cunzhiBleService', () => ({
  canHandleDevice: jest.fn(() => false),
  publishDeviceMessage: jest.fn(() => null),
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
const bleService = require('../services/cunzhiBleService');
const fileStorage = require('../utils/fileStorage');
const virtualDeviceService = require('../services/virtualDeviceService');

describe('deviceService sensor sync', () => {
  beforeEach(() => {
    deviceService.state.devices = [];
    deviceService.state.selectedDeviceId = null;
    deviceService.state.dataChangeHandlers = [];
    sensorStreamService.recordReading.mockClear();
    mqttClient.publish.mockClear();
    bleService.canHandleDevice.mockReset().mockReturnValue(false);
    bleService.publishDeviceMessage.mockReset().mockReturnValue(null);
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
      transport: 'mqtt',
      ingressSource: 'mqtt-client',
      trustedDeviceIngress: true,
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
      ingressSource: 'local-ble-bridge',
      trustedDeviceIngress: true,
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

  it('keeps virtual reports untrusted and outside the MQTT transport', () => {
    virtualDeviceService.createDevice({
      id: 'virtual-provision-guard',
      type: 'CUNZHI01',
      properties: { pressure: 9, report_delay_ms: 0 },
    });

    const device = deviceService.getDeviceById('virtual-provision-guard');
    const report = deviceService.getLastDeviceDataReport('virtual-provision-guard');
    expect(device.data).toMatchObject({
      transport: 'virtual',
      connection_source: 'virtual',
      virtual: true,
    });
    expect(report.message).toMatchObject({
      transport: 'virtual',
      ingressSource: 'virtual-device',
      trustedDeviceIngress: false,
    });

    virtualDeviceService.deleteDevice('virtual-provision-guard');
  });

  it('prevents virtual devices from taking over or deleting a physical device identity', async () => {
    await deviceService.handleDeviceMessage({
      topic: '/dpub/physical-identity',
      transport: 'ble',
      ingressSource: 'local-ble-bridge',
      trustedDeviceIngress: true,
      text: JSON.stringify({
        method: 'report',
        device_type: 'CUNZHI01',
        pressure: 21,
      }),
    });

    expect(() => virtualDeviceService.createDevice({
      id: 'physical-identity',
      type: 'CUNZHI01',
      properties: { pressure: 99 },
    })).toThrow(expect.objectContaining({ code: 'VIRTUAL_DEVICE_ID_CONFLICT' }));

    virtualDeviceService.createDevice({
      id: 'virtual-then-physical',
      type: 'CUNZHI01',
      properties: { pressure: 9, report_delay_ms: 0 },
    });
    await deviceService.handleDeviceMessage({
      topic: '/dpub/virtual-then-physical',
      transport: 'mqtt',
      ingressSource: 'mqtt-client',
      trustedDeviceIngress: true,
      connectionEpoch: 1,
      text: JSON.stringify({
        method: 'report',
        device_type: 'CUNZHI01',
        pressure: 22,
      }),
    });

    virtualDeviceService.setProperties('virtual-then-physical', { pressure: 99 });
    expect(deviceService.getDeviceById('virtual-then-physical').data).toMatchObject({
      transport: 'mqtt',
      virtual: false,
      pressure: 22,
    });
    expect(virtualDeviceService.deleteDevice('virtual-then-physical')).toBe(true);
    expect(deviceService.getDeviceById('virtual-then-physical')).not.toBeNull();
  });

  it.each([
    ['retained', { packet: { retain: true, qos: 1, messageId: 42 } }],
    ['duplicate', { packet: { dup: true, qos: 1, messageId: 43 } }],
    ['replayed', { replayed: true }],
  ])('drops %s MQTT frames before they can overwrite authoritative BLE state', async (_, staleMeta) => {
    const deviceId = 'shared-authority-device';
    await deviceService.handleDeviceMessage({
      topic: `/dpub/${deviceId}`,
      transport: 'ble',
      ingressSource: 'local-ble-bridge',
      trustedDeviceIngress: true,
      text: JSON.stringify({
        method: 'report',
        device_type: 'CUNZHI01',
        pressure: 12,
        power: 0,
      }),
    });
    const beforeDevice = JSON.parse(JSON.stringify(deviceService.getDeviceById(deviceId)));
    const beforeReport = deviceService.getLastDeviceDataReport(deviceId);
    const beforeCursor = deviceService.getDeviceDataReportCursor(deviceId);
    const beforeSensorCalls = sensorStreamService.recordReading.mock.calls.length;
    const rawHandler = jest.fn();
    deviceService.onDeviceRawMessage(rawHandler);

    await deviceService.handleDeviceMessage({
      topic: `/dpub/${deviceId}`,
      transport: 'mqtt',
      ingressSource: 'mqtt-client',
      trustedDeviceIngress: true,
      connectionEpoch: 2,
      ...staleMeta,
      text: JSON.stringify({
        method: 'report',
        device_type: 'CUNZHI01',
        pressure: 99,
        power: 255,
      }),
    });

    expect(deviceService.getDeviceById(deviceId)).toEqual(beforeDevice);
    expect(deviceService.getLastDeviceDataReport(deviceId)).toEqual(beforeReport);
    expect(deviceService.getDeviceDataReportCursor(deviceId)).toBe(beforeCursor);
    expect(sensorStreamService.recordReading).toHaveBeenCalledTimes(beforeSensorCalls);
    expect(rawHandler).not.toHaveBeenCalled();
  });

  it('does not create a device from a retained MQTT report', async () => {
    await deviceService.handleDeviceMessage({
      topic: '/dpub/retained-only-device',
      transport: 'mqtt',
      ingressSource: 'mqtt-client',
      trustedDeviceIngress: true,
      packet: { retain: true, qos: 1, messageId: 44 },
      text: JSON.stringify({ method: 'report', device_type: 'CUNZHI01', power: 255 }),
    });

    expect(deviceService.getDeviceById('retained-only-device')).toBeUndefined();
    expect(deviceService.getLastDeviceDataReport('retained-only-device')).toBeNull();
  });

  it('proves MQTT liveness only with a correlated response from the current MQTT connection', async () => {
    deviceService.addDevice({ id: 'mqtt-probe', name: 'Probe Device', type: 'CUNZHI01' });
    bleService.canHandleDevice.mockReturnValue(true);
    bleService.publishDeviceMessage.mockReturnValue({ ok: true, transport: 'ble' });

    let settled = false;
    const pending = deviceService.probeDeviceProperty('mqtt-probe', 'report_delay_ms', {
      connectionEpoch: 7,
      timeoutMs: 500,
    }).then((result) => {
      settled = true;
      return result;
    });
    const request = mqttClient.publish.mock.calls[0][1];

    expect(mqttClient.publish).toHaveBeenCalledWith('/drecv/mqtt-probe', expect.objectContaining({
      method: 'get',
      key: 'report_delay_ms',
      msg_id: expect.any(Number),
    }));
    expect(bleService.publishDeviceMessage).not.toHaveBeenCalled();

    const rejectedReplies = [
      { transport: 'mqtt', connectionEpoch: 7, key: 'report_delay_ms' },
      { transport: 'mqtt', connectionEpoch: 7, key: 'pressure', msgId: request.msg_id },
      { transport: 'mqtt', connectionEpoch: 6, key: 'report_delay_ms', msgId: request.msg_id },
      { transport: 'ble', connectionEpoch: 7, key: 'report_delay_ms', msgId: request.msg_id },
    ];
    for (const reply of rejectedReplies) {
      await deviceService.handleDeviceMessage({
        topic: '/dpub/mqtt-probe',
        transport: reply.transport,
        ingressSource: reply.transport === 'mqtt' ? 'mqtt-client' : 'local-ble-bridge',
        trustedDeviceIngress: true,
        connectionEpoch: reply.connectionEpoch,
        text: JSON.stringify({
          method: 'update',
          key: reply.key,
          value: 100,
          ...(reply.msgId ? { msg_id: reply.msgId } : {}),
        }),
      });
      await Promise.resolve();
      expect(settled).toBe(false);
    }

    await deviceService.handleDeviceMessage({
      topic: '/dpub/mqtt-probe',
      transport: 'mqtt',
      ingressSource: 'mqtt-client',
      trustedDeviceIngress: true,
      connectionEpoch: 7,
      text: JSON.stringify({
        method: 'update',
        key: 'report_delay_ms',
        value: 100,
        msg_id: request.msg_id,
      }),
    });

    await expect(pending).resolves.toMatchObject({
      deviceId: 'mqtt-probe',
      key: 'report_delay_ms',
      value: 100,
      msgId: request.msg_id,
      message: { transport: 'mqtt', connectionEpoch: 7 },
    });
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
