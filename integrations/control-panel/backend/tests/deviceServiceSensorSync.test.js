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
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

jest.mock('../services/sensorStreamService', () => ({
  recordReading: jest.fn(),
}));

const deviceService = require('../services/deviceService');
const sensorStreamService = require('../services/sensorStreamService');

describe('deviceService sensor sync', () => {
  beforeEach(() => {
    deviceService.state.devices = [];
    deviceService.state.selectedDeviceId = null;
    sensorStreamService.recordReading.mockClear();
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
    });
    expect(sensorStreamService.recordReading).toHaveBeenNthCalledWith(2, {
      deviceId: 'dev-1',
      kind: 'tiptoePressure',
      value: 42.2,
      source: 'device',
    });
  });
});
