// 断连后传输层标记必须跟着落下的回归测试。
//
// 真实缺陷现场（2026-07-29）：CUNZHI01 的 lastReport 停在 5 小时前、
// SSE 6 秒零 update、高速上报租约未被确认，设备实际离线；
// 但 data.ble_connected 仍是 true、电量 100%、气压是冻结的旧值，
// 顶层 connected=false 与 data 里的 true 互相矛盾，
// 导致排查时误判成「设备在线只是数据没刷新」。

jest.mock('../config/deviceTypes', () => ({
  deviceTypeMap: {},
  getDeviceTypeName: jest.fn(() => 'Mock Device'),
  hasOperations: jest.fn(() => false),
  getDeviceTypeConfig: jest.fn(() => ({})),
}));

jest.mock('../devices/registry', () => ({
  getDeviceType: jest.fn(() => ({ invokeCapability: jest.fn(), invokeClose: jest.fn() })),
  hasCapabilities: jest.fn(() => false),
}));

jest.mock('../utils/fileStorage', () => ({
  getItem: jest.fn(() => null),
  setItem: jest.fn(),
}));

jest.mock('../services/mqttClientService', () => ({ publish: jest.fn() }));

jest.mock('../services/cunzhiBleService', () => ({
  canHandleDevice: jest.fn(() => false),
  publishDeviceMessage: jest.fn(() => null),
}));

jest.mock('../services/nicknameService', () => ({ getNickname: jest.fn(() => '') }));
jest.mock('../services/firmwareOtaService', () => ({ getJobByDeviceId: jest.fn(() => null) }));

jest.mock('../services/logService', () => ({
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

jest.mock('../services/sensorStreamService', () => ({ recordReading: jest.fn() }));

const deviceService = require('../services/deviceService');
const fileStorage = require('../utils/fileStorage');

function bleDevice(overrides = {}) {
  return {
    id: 'CUNZHI01',
    name: '寸止玩法设备',
    type: 'CUNZHI01',
    connected: true,
    lastReport: Date.now(),
    data: {
      device_type: 'CUNZHI01',
      transport: 'ble',
      connection_source: 'local-ble',
      ble_connected: true,
      battery: 100,
      pressure: 77.89,
      power: 0,
      ble: { name: 'BLUFI_DEVICE', address: 'AA-BB', rssi: -55, characteristics: {} },
    },
    ...overrides,
  };
}

describe('transport connection flags follow the offline transition', () => {
  beforeEach(() => {
    deviceService.state.devices = [];
    deviceService.state.selectedDeviceId = null;
    deviceService.state.dataChangeHandlers = [];
    fileStorage.setItem.mockClear();
    fileStorage.getItem.mockReset().mockReturnValue(null);
  });

  afterEach(() => {
    deviceService.stopOfflineCheck();
    deviceService.flushPendingDeviceSave();
  });

  it('clears ble_connected and rssi when a connected device goes offline', () => {
    deviceService.state.devices = [bleDevice()];

    deviceService.markDeviceOffline('CUNZHI01');

    const device = deviceService.getDeviceById('CUNZHI01');
    expect(device.connected).toBe(false);
    expect(device.data.ble_connected).toBe(false);
    expect(device.data.ble.rssi).toBeNull();
  });

  // 本次真实现场：设备早已 connected=false，标记却停在 true。
  // 只在 connected 为真时才清理的实现修不了这种已错位状态。
  it('also converges a device already stuck at connected=false with ble_connected=true', () => {
    deviceService.state.devices = [bleDevice({ connected: false })];

    deviceService.markDeviceOffline('CUNZHI01');

    const device = deviceService.getDeviceById('CUNZHI01');
    expect(device.data.ble_connected).toBe(false);
    expect(device.data.ble.rssi).toBeNull();
  });

  it('converges the mismatched state during the periodic offline sweep', () => {
    deviceService.state.devices = [bleDevice({ connected: false })];

    deviceService.checkDevicesOfflineStatus();

    expect(deviceService.getDeviceById('CUNZHI01').data.ble_connected).toBe(false);
  });

  // 反向断言：修复不能造成「连上了却显示离线」。
  // BLE 侧每条上报都由 buildSyntheticReport 带 ble_connected: true。
  it('restores ble_connected when the device reports again', () => {
    deviceService.state.devices = [bleDevice({ connected: false })];
    deviceService.markDeviceOffline('CUNZHI01');
    expect(deviceService.getDeviceById('CUNZHI01').data.ble_connected).toBe(false);

    deviceService.handleDeviceMessage({
      topic: '/dpub/CUNZHI01',
      transport: 'ble',
      trustedDeviceIngress: true,
      text: JSON.stringify({
        method: 'report',
        device_type: 'CUNZHI01',
        ble_connected: true,
        battery: 100,
        pressure: 78.1,
        ble: { name: 'BLUFI_DEVICE', address: 'AA-BB', rssi: -50, characteristics: {} },
      }),
    });

    const device = deviceService.getDeviceById('CUNZHI01');
    expect(device.data.ble_connected).toBe(true);
    expect(device.data.ble.rssi).toBe(-50);
  });

  it('leaves non-ble devices untouched', () => {
    deviceService.state.devices = [{
      id: 'mqtt-dev',
      connected: true,
      lastReport: Date.now(),
      data: { transport: 'mqtt', battery: 50, power: 0 },
    }];

    deviceService.markDeviceOffline('mqtt-dev');

    const device = deviceService.getDeviceById('mqtt-dev');
    expect(device.connected).toBe(false);
    expect(device.data).not.toHaveProperty('ble_connected');
    expect(device.data.battery).toBe(50);
  });
});
