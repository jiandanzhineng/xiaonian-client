jest.mock('../services/cunzhiBleService', () => ({
  status: jest.fn(),
  getBridgeRuntimeConfig: jest.fn(),
  stop: jest.fn(),
  start: jest.fn(),
}));

jest.mock('../services/mqttService', () => ({
  status: jest.fn(),
  start: jest.fn(),
}));

jest.mock('../services/mqttClientService', () => ({
  status: jest.fn(),
}));

jest.mock('../services/mdnsService', () => ({
  status: jest.fn(),
  publish: jest.fn(),
}));

jest.mock('../services/deviceService', () => {
  const ingressReports = new Map();
  return {
    state: { DEVICE_OFFLINE_TIMEOUT: 60_000 },
    getDeviceById: jest.fn(),
    listDevicesForApi: jest.fn(),
    probeDeviceProperty: jest.fn(),
    getLastDeviceDataReport: jest.fn((deviceId) => ingressReports.get(String(deviceId).toUpperCase()) || null),
    toApiDevice: jest.fn((device) => ({
      ...device,
      lastReport: new Date(device.lastReport).toISOString(),
    })),
    __setIngressReport(deviceId, input = {}) {
      const key = String(deviceId).toUpperCase();
      const previous = ingressReports.get(key);
      const sequence = Number.isFinite(Number(input.sequence))
        ? Number(input.sequence)
        : Number(previous?.sequence || 0) + 1;
      ingressReports.set(key, {
        deviceId: String(deviceId),
        sequence,
        receivedAt: Number(input.receivedAt) || Date.now(),
        incomingData: {},
        nextData: {},
        message: {
          method: input.method || 'report',
          transport: input.transport || 'mqtt',
          ingressSource: input.ingressSource || 'mqtt-client',
          trustedDeviceIngress: input.trustedDeviceIngress !== false,
          connectionEpoch: Number(input.connectionEpoch) || 1,
          retained: input.retained === true,
          duplicate: input.duplicate === true,
          replayed: input.replayed === true,
        },
      });
    },
    __clearIngressReports() {
      ingressReports.clear();
    },
  };
});

jest.mock('../services/networkService', () => ({
  getIps: jest.fn(),
  getCurrentWifi: jest.fn(),
  resolveNeighborMac: jest.fn(),
}));

jest.mock('../utils/fileStorage', () => {
  const values = new Map();
  return {
    getItem: jest.fn((key) => values.get(key) ?? null),
    setItem: jest.fn((key, value) => values.set(key, String(value))),
    __reset: () => values.clear(),
  };
});

jest.mock('child_process', () => {
  const { PassThrough } = require('stream');
  const children = [];

  function createChild() {
    const handlers = {};
    const child = {
      stdin: { end: jest.fn() },
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      on(event, cb) {
        handlers[event] = handlers[event] || [];
        handlers[event].push(cb);
      },
      close(code = 0) {
        (handlers.close || []).forEach((fn) => fn(code));
      },
      fail(error) {
        (handlers.error || []).forEach((fn) => fn(error));
      },
    };
    children.push(child);
    return child;
  }

  return {
    spawn: jest.fn(() => createChild()),
    __mockChildren: children,
  };
});

describe('provisionService', () => {
  let provisionService;
  let bleService;
  let cp;
  let deviceService;
  let mdnsService;
  let mqttService;
  let mqttClientService;
  let networkService;
  let fileStorage;

  beforeEach(() => {
    jest.resetModules();
    bleService = require('../services/cunzhiBleService');
    cp = require('child_process');
    deviceService = require('../services/deviceService');
    mdnsService = require('../services/mdnsService');
    mqttService = require('../services/mqttService');
    mqttClientService = require('../services/mqttClientService');
    networkService = require('../services/networkService');
    fileStorage = require('../utils/fileStorage');
    fileStorage.__reset();
    deviceService.__clearIngressReports();
    provisionService = require('../services/provisionService');
    provisionService.resetForTests();

    bleService.status.mockReturnValue({
      enabled: true,
      running: true,
      state: 'connected',
      targetDeviceId: 'CUNZHI01',
      devices: [
        {
          deviceId: 'CUNZHI01',
          deviceType: 'CUNZHI01',
          bleName: 'BLUFI_DEVICE',
          bleAddress: 'AA-BB-CC',
          connected: true,
          rssi: -58,
        },
      ],
    });
    bleService.start.mockReturnValue({ enabled: true, running: true });
    bleService.stop.mockReturnValue({ enabled: true, running: false });
    bleService.getBridgeRuntimeConfig.mockReturnValue({
      enabled: true,
      pythonBin: '/usr/bin/python3',
      scriptPath: '/tmp/cunzhi01_ble_bridge.py',
      targetDeviceId: 'CUNZHI01',
    });
    mqttService.status.mockResolvedValue({
      running: true,
      broker: 'mosquitto',
      port: 1883,
    });
    mqttService.start.mockResolvedValue({
      running: true,
      broker: 'mosquitto',
      port: 1883,
    });
    mqttClientService.status.mockReturnValue({
      url: 'mqtt://127.0.0.1:1883',
      clientId: 'fb-client-test',
      connected: true,
      connecting: false,
      subscriptions: ['#'],
      handlerCount: 1,
      connectionEpoch: 1,
      lastError: null,
    });
    networkService.getIps.mockResolvedValue([
      { interface: 'en0', ip: '192.168.1.10', cidr: 24 },
    ]);
    networkService.getCurrentWifi.mockResolvedValue({
      ssid: '4-101',
      source: 'networksetup-en0',
    });
    networkService.resolveNeighborMac.mockResolvedValue('');
    mdnsService.status.mockReturnValue({
      running: true,
      ip: '192.168.1.10',
    });
    mdnsService.publish.mockReturnValue({
      running: true,
      ip: '192.168.1.10',
    });
    const now = Date.now();
    deviceService.getDeviceById.mockImplementation((id) => ({
      id,
      name: '寸止玩法设备-HI01',
      type: 'CUNZHI01',
      connected: true,
      lastReport: now,
      data: {},
    }));
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'legacy-online-id',
        name: '旧设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(now - 60_000).toISOString(),
        data: {},
      },
    ]);
    deviceService.probeDeviceProperty.mockImplementation(async (deviceId, key, options = {}) => ({
      deviceId,
      key,
      value: 100,
      msgId: 1001,
      sequence: 1,
      receivedAt: Date.now(),
      message: {
        transport: 'mqtt',
        trustedDeviceIngress: true,
        connectionEpoch: options.connectionEpoch,
      },
    }));
  });

  function reportMqtt(deviceId, input = {}) {
    deviceService.__setIngressReport(deviceId, input);
  }

  afterEach(() => {
    provisionService.resetForTests();
    jest.clearAllMocks();
  });

  it('builds provisioning context with recommended MQTT host', async () => {
    fileStorage.setItem('provision_device_bindings', JSON.stringify({
      version: 1,
      items: [{
        bleAddress: 'AA-BB-CC',
        bleDeviceId: 'CUNZHI01',
        deviceType: 'CUNZHI01',
        mqttDeviceId: 'ws-device',
        source: 'fresh-mqtt-report',
        updatedAt: Date.now(),
      }],
    }));
    provisionService.resetForTests();
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'mqtt-online',
        name: '在线设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'mqtt-offline',
        name: '离线设备',
        type: 'CUNZHI01',
        connected: false,
        lastReport: new Date(Date.now() - 60_000).toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'ws-device',
        name: '其它链路设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: { transport: 'websocket' },
      },
      {
        id: 'virtual-device',
        name: '虚拟测试设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: { transport: 'virtual', virtual: true },
      },
    ]);
    reportMqtt('mqtt-online');
    reportMqtt('virtual-device', { transport: 'virtual', trustedDeviceIngress: false });
    const context = await provisionService.getContext();

    expect(context.transport).toEqual({
      acceptancePath: 'ble_or_mqtt',
      onboardingPath: 'ble',
      runtimePrimary: 'mqtt',
      fallback: 'ble',
      handoff: 'ble_to_mqtt',
    });
    expect(context.ble.knownDevices).toHaveLength(1);
    expect(context.ble.knownDevices[0]).toMatchObject({
      mqttDeviceId: 'ws-device',
      mqttConnected: false,
    });
    expect(context.mdns).toMatchObject({
      running: true,
      ip: '192.168.1.10',
    });
    expect(context.mqtt.recommendation).toMatchObject({
      host: '192.168.1.10',
      port: 1883,
      source: 'network-interface',
    });
    expect(context.network.currentWifi).toMatchObject({
      ssid: '4-101',
      source: 'networksetup-en0',
    });
    expect(context.mqtt.devices).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'mqtt-online', connected: true }),
      expect.objectContaining({ id: 'mqtt-offline', connected: false }),
    ]));
    expect(context.mqtt.devices).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'ws-device' }),
      expect.objectContaining({ id: 'virtual-device' }),
    ]));
  });

  it('creates a session from scanned BLE devices and completes BLUFI apply', async () => {
    const scan = await provisionService.scanDevices({ deviceId: 'CUNZHI01', scanTimeout: 2 });
    expect(scan.source).toBe('ble-bridge');
    expect(scan.devices[0]).toMatchObject({
      deviceId: 'CUNZHI01',
      bleName: 'BLUFI_DEVICE',
    });

    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    expect(created.stage).toBe('awaiting_wifi');
    expect(created.device).toMatchObject({
      deviceId: 'CUNZHI01',
      bleAddress: 'AA-BB-CC',
      source: 'ble-bridge',
    });

    const wifiUpdated = provisionService.updateWifi(created.id, {
      ssid: 'HomeWiFi',
      password: 'secret123',
    });
    expect(wifiUpdated.stage).toBe('ready_to_apply');
    expect(wifiUpdated.wifi.password).toEqual({ set: true, length: 9 });

    const brokerUpdated = provisionService.updateBroker(created.id, {
      host: '192.168.1.10',
      port: 1883,
    });
    expect(brokerUpdated.stage).toBe('ready_to_apply');
    expect(brokerUpdated.broker).toMatchObject({
      host: '192.168.1.10',
      port: 1883,
    });

    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'legacy-online-id',
        name: '旧设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(Date.now() - 60_000).toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'dcda0cfa2734',
        name: '寸止玩法设备-2734',
        type: 'CUNZHI01',
        connected: false,
        lastReport: new Date(Date.now() - 60_000).toISOString(),
        data: { transport: 'mqtt' },
      },
    ]);
    expect(provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'dcda0cfa2734' }))
      .toMatchObject({ mqttTargetMode: 'manual', device: { mqttDeviceId: 'dcda0cfa2734' } });

    const applyPromise = provisionService.applySession(created.id);
    await new Promise((resolve) => setTimeout(resolve, 650));

    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'legacy-online-id',
        name: '旧设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(Date.now() - 60_000).toISOString(),
        data: {},
      },
      {
        id: 'dcda0cfa2734',
        name: '寸止玩法设备-2734',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: {},
      },
    ]);
    reportMqtt('dcda0cfa2734');

    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'provision_result',
      ok: true,
      wifi_status: {
        sta_state: 0,
        sta_state_name: 'connected',
        extras: { station_ip: '192.168.1.88' },
      },
      broker_config: { requested: true, acknowledged: true },
    })}\n`);
    child.close(0);

    const result = await applyPromise;
    expect(result.ok).toBe(true);
    expect(result.session.stage).toBe('completed');
    expect(result.session.transport).toBe('mqtt');

    const stored = provisionService.getSession(created.id);
    expect(stored.stage).toBe('completed');
    expect(stored.apply.lastError).toBeNull();
    expect(stored.apply.lastResult).toMatchObject({
      mqttDevice: {
        id: 'dcda0cfa2734',
        connected: true,
      },
    });
    expect(cp.spawn).toHaveBeenCalledWith(
      '/usr/bin/python3',
      expect.arrayContaining([
        '--password-stdin',
        '--broker-uri',
        'mqtt://192.168.1.10:1883',
      ]),
      expect.any(Object)
    );
    const spawnArgs = cp.spawn.mock.calls[0][1];
    expect(spawnArgs).not.toContain('secret123');
    expect(child.stdin.end).toHaveBeenCalledWith('secret123\n');
    expect(fileStorage.setItem).toHaveBeenCalledWith(
      'provision_device_bindings',
      expect.stringContaining('dcda0cfa2734')
    );
  });

  it('does not require custom Broker acknowledgement from the original firmware', async () => {
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });
    deviceService.listDevicesForApi.mockReturnValue([{
      id: 'dcda0cfa2734',
      name: '寸止玩法设备',
      type: 'CUNZHI01',
      connected: false,
      lastReport: new Date(Date.now() - 60_000).toISOString(),
      data: { transport: 'mqtt' },
    }]);
    provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'dcda0cfa2734' });

    const applyPromise = provisionService.applySession(created.id);
    await new Promise((resolve) => setTimeout(resolve, 650));

    const child = cp.__mockChildren[0];
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'dcda0cfa2734',
        name: '寸止玩法设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: {},
      },
    ]);
    reportMqtt('dcda0cfa2734');
    child.stdout.write(`${JSON.stringify({
      type: 'provision_result',
      ok: true,
      wifi_status: { sta_state: 0, sta_state_name: 'connected', extras: {} },
      broker_config: { requested: true, acknowledged: false, reason: 'no_firmware_ack' },
    })}\n`);
    child.close(0);

    await expect(applyPromise).resolves.toMatchObject({
      ok: true,
      mqtt: { observed: true },
    });
    expect(provisionService.getSession(created.id).stage).toBe('completed');
  });

  it('does not check MQTT before a provisioning attempt wrote Wi-Fi', async () => {
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'dcda0cfa2734',
        name: '寸止玩法设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: {},
      },
    ]);

    await expect(provisionService.checkMqttOnline(created.id, 10)).rejects.toMatchObject({
      code: 'PROVISION_NOT_READY',
    });
    expect(cp.spawn).not.toHaveBeenCalled();
  });

  it('requires explicit identity confirmation for one fresh candidate and still enforces the correlated probe', async () => {
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });
    const applyPromise = provisionService.applySession(created.id);
    await new Promise((resolve) => setTimeout(resolve, 650));

    deviceService.listDevicesForApi.mockReturnValue([{
      id: 'mqtt-unconfirmed',
      name: '待确认设备',
      type: 'CUNZHI01',
      connected: true,
      lastReport: new Date().toISOString(),
      data: { transport: 'mqtt' },
    }]);
    reportMqtt('mqtt-unconfirmed');

    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'provision_result',
      ok: true,
      wifi_status: { sta_state: 0, sta_state_name: 'connected', extras: {} },
      broker_config: { requested: true, acknowledged: true },
    })}\n`);
    child.close(0);

    await expect(applyPromise).rejects.toMatchObject({
      code: 'PROVISION_MQTT_IDENTITY_CONFIRMATION_REQUIRED',
      status: 409,
      details: { candidateDeviceIds: ['mqtt-unconfirmed'] },
    });
    expect(deviceService.probeDeviceProperty).not.toHaveBeenCalled();
    expect(fileStorage.setItem).not.toHaveBeenCalled();
    expect(provisionService.getSession(created.id)).toMatchObject({
      stage: 'awaiting_mqtt',
      transport: 'ble',
      mqttTargetMode: 'auto',
      device: { mqttDeviceId: '' },
      wifi: { password: { set: false, length: 0 } },
    });
    expect(bleService.start).toHaveBeenCalledTimes(1);

    provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'mqtt-unconfirmed' });
    reportMqtt('mqtt-unconfirmed');
    const probeCause = new Error('probe timed out');
    probeCause.code = 'DEVICE_PROBE_TIMEOUT';
    deviceService.probeDeviceProperty.mockRejectedValueOnce(probeCause);

    await expect(provisionService.checkMqttOnline(created.id, 10)).rejects.toMatchObject({
      code: 'PROVISION_MQTT_LIVENESS_NOT_CONFIRMED',
      status: 504,
      details: {
        deviceId: 'mqtt-unconfirmed',
        key: 'report_delay_ms',
        connectionEpoch: 1,
        causeCode: 'DEVICE_PROBE_TIMEOUT',
      },
    });
    expect(deviceService.probeDeviceProperty).toHaveBeenCalledWith(
      'mqtt-unconfirmed',
      'report_delay_ms',
      expect.objectContaining({ connectionEpoch: 1 })
    );
    expect(provisionService.getSession(created.id)).toMatchObject({
      stage: 'awaiting_mqtt',
      transport: 'ble',
      wifi: { password: { set: false, length: 0 } },
    });
    expect(fileStorage.setItem).not.toHaveBeenCalled();
  });

  it('does not infer a generic BLE model is an arbitrary MQTT device', async () => {
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'dcda0cfa2734',
        name: '寸止玩法设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: {},
      },
    ]);

    const result = await provisionService.checkMqttForDevice({ deviceId: 'CUNZHI01', deviceType: 'CUNZHI01' }, 10);

    expect(result.mqtt).toMatchObject({ observed: false, reason: 'binding_required' });
    expect(result.device).toBeNull();
    expect(cp.spawn).not.toHaveBeenCalled();
  });

  it('lets the user resolve multiple compatible MQTT candidates without repeating BLUFI', async () => {
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });

    const applyPromise = provisionService.applySession(created.id);
    await new Promise((resolve) => setTimeout(resolve, 650));
    const reportedAt = Date.now();
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'mqtt-a',
        name: '卧室设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(reportedAt).toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'mqtt-b',
        name: '客厅设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(reportedAt + 1).toISOString(),
        data: { transport: 'mqtt' },
      },
    ]);
    reportMqtt('mqtt-a');
    reportMqtt('mqtt-b');
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'provision_result',
      ok: true,
      wifi_status: { sta_state: 0, sta_state_name: 'connected', extras: {} },
      broker_config: { requested: true, acknowledged: true },
    })}\n`);
    child.close(0);

    await expect(applyPromise).rejects.toMatchObject({
      code: 'PROVISION_MQTT_IDENTITY_AMBIGUOUS',
      details: { candidateDeviceIds: expect.arrayContaining(['mqtt-a', 'mqtt-b']) },
    });
    expect(bleService.start).toHaveBeenCalledTimes(1);

    const selected = provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'mqtt-a' });
    expect(selected.device.mqttDeviceId).toBe('mqtt-a');
    expect(selected.mqttTargetMode).toBe('manual');

    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'mqtt-a',
        name: '卧室设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'mqtt-b',
        name: '客厅设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(reportedAt + 1).toISOString(),
        data: { transport: 'mqtt' },
      },
    ]);
    const pendingCheck = provisionService.checkMqttOnline(created.id, 25);
    await expect(provisionService.checkMqttOnline(created.id, 25)).rejects.toMatchObject({
      code: 'PROVISION_IN_PROGRESS',
    });
    await expect(pendingCheck).resolves.toMatchObject({ mqtt: { observed: false } });

    reportMqtt('mqtt-a', { retained: true });
    await expect(provisionService.checkMqttOnline(created.id, 10)).resolves.toMatchObject({
      mqtt: { observed: false },
    });

    reportMqtt('mqtt-a', { duplicate: true });
    await expect(provisionService.checkMqttOnline(created.id, 10)).resolves.toMatchObject({
      mqtt: { observed: false },
    });

    reportMqtt('mqtt-a', { replayed: true });
    await expect(provisionService.checkMqttOnline(created.id, 10)).resolves.toMatchObject({
      mqtt: { observed: false },
    });

    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'mqtt-a',
        name: '卧室设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(Date.now()).toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'mqtt-b',
        name: '客厅设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(Date.now()).toISOString(),
        data: { transport: 'mqtt' },
      },
    ]);
    reportMqtt('mqtt-a');
    reportMqtt('mqtt-b');
    const checked = await provisionService.checkMqttOnline(created.id, 10);
    expect(checked).toMatchObject({
      mqtt: { observed: true },
      session: { transport: 'mqtt', stage: 'completed' },
      device: { id: 'mqtt-a' },
    });
    expect(cp.spawn).toHaveBeenCalledTimes(1);
    expect(bleService.stop).toHaveBeenCalledTimes(2);
  });

  it('rejects unknown, wrong-transport, and model-incompatible MQTT targets at every entry', () => {
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'mqtt-other-type',
        name: '其它协议设备',
        type: 'DIANJI',
        connected: true,
        lastReport: new Date().toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'ws-same-type',
        name: 'WebSocket 设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: { transport: 'websocket' },
      },
    ]);
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });

    expect(() => provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'missing' }))
      .toThrow(expect.objectContaining({ code: 'PROVISION_MQTT_TARGET_NOT_FOUND' }));
    expect(() => provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'mqtt-other-type' }))
      .toThrow(expect.objectContaining({ code: 'PROVISION_MQTT_TARGET_INCOMPATIBLE' }));
    expect(() => provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'ws-same-type' }))
      .toThrow(expect.objectContaining({ code: 'PROVISION_MQTT_TARGET_INCOMPATIBLE' }));
    expect(() => provisionService.createSession({ deviceId: 'CUNZHI01', mqttDeviceId: 'missing' }))
      .toThrow(expect.objectContaining({ code: 'PROVISION_MQTT_TARGET_NOT_FOUND' }));
  });

  it('keeps BLE available when recheck binding persistence fails', async () => {
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });
    const applyPromise = provisionService.applySession(created.id);
    await new Promise((resolve) => setTimeout(resolve, 650));

    const reportedAt = Date.now();
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'mqtt-a',
        name: '卧室设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(reportedAt).toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'mqtt-b',
        name: '客厅设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(reportedAt + 1).toISOString(),
        data: { transport: 'mqtt' },
      },
    ]);
    reportMqtt('mqtt-a');
    reportMqtt('mqtt-b');
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'provision_result',
      ok: true,
      wifi_status: { sta_state: 0, sta_state_name: 'connected', extras: {} },
      broker_config: { requested: true, acknowledged: true },
    })}\n`);
    child.close(0);
    await expect(applyPromise).rejects.toMatchObject({ code: 'PROVISION_MQTT_IDENTITY_AMBIGUOUS' });

    provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'mqtt-a' });
    reportMqtt('mqtt-a');
    fileStorage.setItem.mockImplementationOnce(() => {
      throw new Error('disk full');
    });
    const stopCountBeforeRecheck = bleService.stop.mock.calls.length;

    await expect(provisionService.checkMqttOnline(created.id, 10)).rejects.toMatchObject({
      code: 'PROVISION_BINDING_PERSIST_FAILED',
    });
    expect(bleService.stop).toHaveBeenCalledTimes(stopCountBeforeRecheck);
    expect(provisionService.getSession(created.id)).toMatchObject({
      stage: 'awaiting_mqtt',
      transport: 'ble',
    });

    reportMqtt('mqtt-a');
    await expect(provisionService.checkMqttOnline(created.id, 10)).resolves.toMatchObject({
      mqtt: { observed: true },
      session: { stage: 'completed', transport: 'mqtt' },
    });
    expect(bleService.stop).toHaveBeenCalledTimes(stopCountBeforeRecheck + 1);
  });

  it('keeps a verified binding deterministic after the user returns to automatic selection', async () => {
    fileStorage.setItem('provision_device_bindings', JSON.stringify({
      version: 1,
      items: [{
        bleAddress: 'AA-BB-CC',
        bleDeviceId: 'CUNZHI01',
        deviceType: 'CUNZHI01',
        mqttDeviceId: 'mqtt-bound',
        source: 'fresh-mqtt-report',
        updatedAt: Date.now(),
      }],
    }));
    provisionService.resetForTests();
    const baselineAt = Date.now() - 5_000;
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'mqtt-bound',
        name: '已验证设备',
        type: 'CUNZHI01',
        connected: false,
        lastReport: new Date(baselineAt).toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'mqtt-other',
        name: '另一台设备',
        type: 'CUNZHI01',
        connected: false,
        lastReport: new Date(baselineAt).toISOString(),
        data: { transport: 'mqtt' },
      },
    ]);

    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    expect(created).toMatchObject({
      mqttTargetMode: 'bound',
      device: { mqttDeviceId: 'mqtt-bound' },
    });
    const automatic = provisionService.updateMqttTarget(created.id, { mqttDeviceId: '' });
    expect(automatic).toMatchObject({ mqttTargetMode: 'auto', device: { mqttDeviceId: '' } });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });

    const applyPromise = provisionService.applySession(created.id);
    await new Promise((resolve) => setTimeout(resolve, 650));
    const reportedAt = Date.now();
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'MQTT-BOUND',
        name: '已验证设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(reportedAt).toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'mqtt-other',
        name: '另一台设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(reportedAt + 1).toISOString(),
        data: { transport: 'mqtt' },
      },
    ]);
    reportMqtt('MQTT-BOUND');
    reportMqtt('mqtt-other');
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'provision_result',
      ok: true,
      wifi_status: { sta_state: 0, sta_state_name: 'connected', extras: {} },
      broker_config: { requested: true, acknowledged: true },
    })}\n`);
    child.close(0);

    await expect(applyPromise).resolves.toMatchObject({
      device: { id: 'MQTT-BOUND' },
      mqtt: { observed: true, identitySource: 'fresh-mqtt-report' },
      session: { stage: 'completed', transport: 'mqtt' },
    });

    const rebound = provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'mqtt-other' });
    expect(rebound).toMatchObject({
      stage: 'awaiting_mqtt',
      mqttTargetMode: 'manual',
      device: { mqttDeviceId: 'mqtt-other' },
      apply: { lastResult: { blufi: expect.any(Object) } },
    });
    expect(rebound.apply.lastResult.mqttDevice).toBeUndefined();

    await expect(provisionService.checkMqttOnline(created.id, 10)).resolves.toMatchObject({
      mqtt: { observed: false },
      session: { stage: 'awaiting_mqtt', transport: 'ble' },
    });
    reportMqtt('mqtt-other');
    await expect(provisionService.checkMqttOnline(created.id, 10)).resolves.toMatchObject({
      mqtt: { observed: true },
      device: { id: 'mqtt-other' },
      session: { stage: 'completed', transport: 'mqtt' },
    });
  });

  it('requires the BLE address when multiple physical devices share a model id', () => {
    bleService.status.mockReturnValue({
      enabled: true,
      running: true,
      state: 'connected',
      targetDeviceId: 'CUNZHI01',
      devices: [
        {
          deviceId: 'CUNZHI01',
          deviceType: 'CUNZHI01',
          bleName: 'BLUFI_DEVICE_A',
          bleAddress: 'AA-BB-CC',
          connected: true,
        },
        {
          deviceId: 'CUNZHI01',
          deviceType: 'CUNZHI01',
          bleName: 'BLUFI_DEVICE_B',
          bleAddress: 'DD-EE-FF',
          connected: true,
        },
      ],
    });

    expect(() => provisionService.createSession({ deviceId: 'CUNZHI01' }))
      .toThrow(expect.objectContaining({ code: 'PROVISION_BLE_IDENTITY_AMBIGUOUS' }));
    expect(provisionService.createSession({
      deviceId: 'CUNZHI01',
      bleAddress: 'DD-EE-FF',
    })).toMatchObject({
      device: {
        deviceId: 'CUNZHI01',
        bleAddress: 'DD-EE-FF',
        bleName: 'BLUFI_DEVICE_B',
      },
    });
  });

  it('starts only one BLUFI process for concurrent connect attempts and restores BLE on failure', async () => {
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    const duplicate = provisionService.createSession({ deviceId: 'CUNZHI01', bleAddress: 'aa:bb:cc' });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });
    provisionService.updateWifi(duplicate.id, { ssid: 'HomeWiFi', password: 'secret456' });

    const first = provisionService.applySession(created.id);
    await expect(provisionService.applySession(created.id)).rejects.toMatchObject({
      code: 'PROVISION_IN_PROGRESS',
    });
    await expect(provisionService.applySession(duplicate.id)).rejects.toMatchObject({
      code: 'PROVISION_IN_PROGRESS',
    });
    expect(provisionService.getSession(created.id)).toMatchObject({
      wifi: { password: { set: true, length: 9 } },
    });
    expect(provisionService.getSession(duplicate.id)).toMatchObject({
      wifi: { password: { set: false, length: 0 } },
    });
    await new Promise((resolve) => setTimeout(resolve, 650));
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'error',
      code: 'WIFI_CONNECT_FAILED',
      message: 'Wi-Fi 密码错误',
    })}\n`);
    child.close(1);

    await expect(first).rejects.toMatchObject({ code: 'WIFI_CONNECT_FAILED' });
    expect(cp.spawn).toHaveBeenCalledTimes(1);
    expect(bleService.start).toHaveBeenCalledTimes(1);
    expect(provisionService.getSession(created.id)).toMatchObject({
      transport: 'ble',
      wifi: { password: { set: false, length: 0 } },
      apply: { provisionedAt: null, lastError: 'Wi-Fi 密码错误' },
    });
    await expect(provisionService.checkMqttOnline(created.id, 10)).rejects.toMatchObject({
      code: 'PROVISION_NOT_READY',
    });
  });

  it('serializes unresolved same-model BLE sessions before touching the runtime', async () => {
    bleService.status.mockReturnValue({
      enabled: true,
      running: false,
      state: 'idle',
      targetDeviceId: '',
      devices: [],
    });
    const firstSession = provisionService.createSession({ deviceId: 'CUNZHI01' });
    const secondSession = provisionService.createSession({ deviceId: 'CUNZHI01' });
    provisionService.updateWifi(firstSession.id, { ssid: 'HomeWiFi', password: 'secret123' });
    provisionService.updateWifi(secondSession.id, { ssid: 'HomeWiFi', password: 'secret456' });

    const first = provisionService.applySession(firstSession.id);
    await expect(provisionService.applySession(secondSession.id)).rejects.toMatchObject({
      code: 'PROVISION_IN_PROGRESS',
    });
    expect(provisionService.getSession(secondSession.id)).toMatchObject({
      wifi: { password: { set: false, length: 0 } },
    });
    await expect(first).rejects.toMatchObject({ code: 'PROVISION_INVALID_INPUT' });
  });

  it('serializes different devices because provisioning uses one shared BLE and broker runtime', async () => {
    bleService.status.mockReturnValue({
      enabled: true,
      running: true,
      state: 'connected',
      targetDeviceId: 'CUNZHI01',
      devices: [
        {
          deviceId: 'CUNZHI01',
          deviceType: 'CUNZHI01',
          bleName: 'BLUFI_DEVICE_A',
          bleAddress: 'AA-BB-CC',
          connected: true,
        },
        {
          deviceId: 'CUNZHI01',
          deviceType: 'CUNZHI01',
          bleName: 'BLUFI_DEVICE_B',
          bleAddress: 'DD-EE-FF',
          connected: true,
        },
      ],
    });
    const firstSession = provisionService.createSession({
      deviceId: 'CUNZHI01',
      bleAddress: 'AA-BB-CC',
    });
    const secondSession = provisionService.createSession({
      deviceId: 'CUNZHI01',
      bleAddress: 'DD-EE-FF',
    });
    provisionService.updateWifi(firstSession.id, { ssid: 'HomeWiFi', password: 'secret123' });
    provisionService.updateWifi(secondSession.id, { ssid: 'HomeWiFi', password: 'secret456' });

    const first = provisionService.applySession(firstSession.id);
    await expect(provisionService.applySession(secondSession.id)).rejects.toMatchObject({
      code: 'PROVISION_IN_PROGRESS',
    });
    expect(provisionService.getSession(secondSession.id)).toMatchObject({
      wifi: { password: { set: false, length: 0 } },
    });

    await new Promise((resolve) => setTimeout(resolve, 650));
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'error',
      code: 'WIFI_CONNECT_FAILED',
      message: 'Wi-Fi 密码错误',
    })}\n`);
    child.close(1);
    await expect(first).rejects.toMatchObject({ code: 'WIFI_CONNECT_FAILED' });
    expect(cp.spawn).toHaveBeenCalledTimes(1);
  });

  it('reports BLE recovery failure instead of claiming a fallback that did not start', async () => {
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });
    bleService.start.mockReturnValue({
      enabled: true,
      running: false,
      state: 'error',
      lastError: 'Bluetooth permission denied',
    });

    const applying = provisionService.applySession(created.id);
    await new Promise((resolve) => setTimeout(resolve, 650));
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'error',
      code: 'WIFI_CONNECT_FAILED',
      message: 'Wi-Fi 密码错误',
    })}\n`);
    child.close(1);

    await expect(applying).rejects.toMatchObject({
      code: 'PROVISION_BLE_RECOVERY_FAILED',
      details: {
        originalCode: 'WIFI_CONNECT_FAILED',
        recoveryState: 'error',
        recoveryError: 'Bluetooth permission denied',
      },
    });
    expect(provisionService.getSession(created.id)).toMatchObject({
      transport: 'unavailable',
      apply: {
        lastError: expect.stringContaining('BLE 恢复也失败'),
      },
    });
  });

  it('keeps BLE recoverable when binding persistence fails and never accepts a fresher wrong device', async () => {
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });
    deviceService.listDevicesForApi.mockReturnValue([{
      id: 'mqtt-bound',
      name: '目标设备',
      type: 'CUNZHI01',
      connected: false,
      lastReport: new Date(Date.now() - 60_000).toISOString(),
      data: { transport: 'mqtt' },
    }]);
    provisionService.updateMqttTarget(created.id, { mqttDeviceId: 'mqtt-bound' });
    fileStorage.setItem.mockImplementationOnce(() => {
      throw new Error('disk full');
    });

    const applyPromise = provisionService.applySession(created.id);
    await new Promise((resolve) => setTimeout(resolve, 650));
    const reportedAt = Date.now();
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'mqtt-bound',
        name: '目标设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(reportedAt).toISOString(),
        data: { transport: 'mqtt' },
      },
    ]);
    reportMqtt('mqtt-bound');
    const child = cp.__mockChildren[0];
    child.stdout.write(`${JSON.stringify({
      type: 'provision_result',
      ok: true,
      wifi_status: { sta_state: 0, sta_state_name: 'connected', extras: {} },
      broker_config: { requested: true, acknowledged: true },
    })}\n`);
    child.close(0);

    await expect(applyPromise).rejects.toMatchObject({ code: 'PROVISION_BINDING_PERSIST_FAILED' });
    expect(provisionService.getSession(created.id)).toMatchObject({
      stage: 'awaiting_mqtt',
      transport: 'ble',
      mqttTargetMode: 'manual',
      device: { mqttDeviceId: 'mqtt-bound' },
    });
    expect(bleService.start).toHaveBeenCalledTimes(1);

    mqttClientService.status.mockReturnValue({
      url: 'mqtt://127.0.0.1:1883',
      connected: false,
      connecting: true,
      subscriptions: ['#'],
      connectionEpoch: 1,
      lastError: 'connection closed',
    });
    await expect(provisionService.checkMqttOnline(created.id, 10)).rejects.toMatchObject({
      code: 'PROVISION_RUNTIME_NOT_READY',
    });

    let statusChecks = 0;
    mqttClientService.status.mockImplementation(() => ({
      url: 'mqtt://127.0.0.1:1883',
      connected: true,
      connecting: false,
      subscriptions: ['#'],
      connectionEpoch: statusChecks++ === 0 ? 1 : 2,
      lastError: null,
    }));
    await expect(provisionService.checkMqttOnline(created.id, 25)).rejects.toMatchObject({
      code: 'PROVISION_MQTT_CONNECTION_CHANGED',
    });

    mqttClientService.status.mockReturnValue({
      url: 'mqtt://127.0.0.1:1883',
      connected: true,
      connecting: false,
      subscriptions: ['#'],
      connectionEpoch: 2,
      lastError: null,
    });
    await expect(provisionService.checkMqttOnline(created.id, 10)).resolves.toMatchObject({
      mqtt: { observed: false },
    });
    reportMqtt('mqtt-bound', { connectionEpoch: 2 });
    const recovered = await provisionService.checkMqttOnline(created.id, 10);
    expect(recovered).toMatchObject({
      mqtt: { observed: true },
      device: { id: 'mqtt-bound' },
      session: { stage: 'completed', transport: 'mqtt' },
    });

    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'mqtt-bound',
        name: '目标设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date(Date.now() - 5_000).toISOString(),
        data: { transport: 'mqtt' },
      },
      {
        id: 'mqtt-wrong',
        name: '其它设备',
        type: 'CUNZHI01',
        connected: true,
        lastReport: new Date().toISOString(),
        data: { transport: 'mqtt' },
      },
    ]);
    const checked = await provisionService.checkMqttForDevice({
      deviceId: 'CUNZHI01',
      deviceType: 'CUNZHI01',
      bleAddress: 'AA-BB-CC',
    }, 10);
    expect(checked).toMatchObject({ device: null, mqtt: { observed: false } });
    await expect(provisionService.checkMqttForDevice({
      deviceId: 'CUNZHI01',
      deviceType: 'CUNZHI01',
      bleAddress: 'AA-BB-CC',
      mqttDeviceId: 'mqtt-wrong',
    }, 10)).rejects.toMatchObject({ code: 'PROVISION_MQTT_TARGET_INCOMPATIBLE' });
  });
});
