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

jest.mock('../services/deviceService', () => ({
  getDeviceById: jest.fn(),
  listDevicesForApi: jest.fn(),
  toApiDevice: jest.fn((device) => ({
    ...device,
    lastReport: new Date(device.lastReport).toISOString(),
  })),
}));

jest.mock('../services/networkService', () => ({
  getIps: jest.fn(),
  getCurrentWifi: jest.fn(),
}));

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

  beforeEach(() => {
    jest.resetModules();
    bleService = require('../services/cunzhiBleService');
    cp = require('child_process');
    deviceService = require('../services/deviceService');
    mdnsService = require('../services/mdnsService');
    mqttService = require('../services/mqttService');
    mqttClientService = require('../services/mqttClientService');
    networkService = require('../services/networkService');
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
      lastError: null,
    });
    networkService.getIps.mockResolvedValue([
      { interface: 'en0', ip: '192.168.1.10', cidr: 24 },
    ]);
    networkService.getCurrentWifi.mockResolvedValue({
      ssid: '4-101',
      source: 'networksetup-en0',
    });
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
  });

  afterEach(() => {
    provisionService.resetForTests();
    jest.clearAllMocks();
  });

  it('builds provisioning context with recommended MQTT host', async () => {
    const context = await provisionService.getContext();

    expect(context.transport).toEqual({
      acceptancePath: 'ble_or_mqtt',
      onboardingPath: 'ble',
    });
    expect(context.ble.knownDevices).toHaveLength(1);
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
  });

  it('does not require custom Broker acknowledgement from the original firmware', async () => {
    const created = provisionService.createSession({ deviceId: 'CUNZHI01' });
    provisionService.updateWifi(created.id, { ssid: 'HomeWiFi', password: 'secret123' });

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

  it('rechecks MQTT without running BLUFI again after Wi-Fi was written', async () => {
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

    const result = await provisionService.checkMqttOnline(created.id, 10);

    expect(result.mqtt.observed).toBe(true);
    expect(result.session.stage).toBe('completed');
    expect(cp.spawn).not.toHaveBeenCalled();
  });

  it('checks a known device MQTT return without a provisioning session', async () => {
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

    expect(result.mqtt.observed).toBe(true);
    expect(result.device.id).toBe('dcda0cfa2734');
    expect(cp.spawn).not.toHaveBeenCalled();
  });
});
