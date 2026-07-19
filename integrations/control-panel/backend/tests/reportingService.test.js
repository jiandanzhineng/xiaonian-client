jest.mock('../services/deviceService', () => ({
  getDeviceById: jest.fn(),
  invokeDeviceCapability: jest.fn(),
}));

const deviceService = require('../services/deviceService');
const reportingService = require('../services/reportingService');

describe('reportingService', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-07-19T00:00:00.000Z'));
    jest.clearAllMocks();
    deviceService.getDeviceById.mockReturnValue({ id: 'mqtt-device' });
  });

  afterEach(() => {
    reportingService.cleanup();
    jest.useRealTimers();
  });

  it('keeps real-time reporting only while recent activity needs it', () => {
    reportingService.noteDeviceActivity('mqtt-device');

    expect(deviceService.invokeDeviceCapability).toHaveBeenLastCalledWith(
      'mqtt-device',
      'reporting',
      'setReportDelay',
      { ms: 250 },
    );

    jest.advanceTimersByTime(60_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenLastCalledWith(
      'mqtt-device',
      'reporting',
      'setReportDelay',
      { ms: 1000 },
    );

    jest.advanceTimersByTime(240_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenLastCalledWith(
      'mqtt-device',
      'reporting',
      'setReportDelay',
      { ms: 5000 },
    );
  });

  it('keeps the fast interval while at least one live monitor remains open', () => {
    reportingService.beginLiveMonitoring('mqtt-device');
    reportingService.beginLiveMonitoring('mqtt-device');
    reportingService.endLiveMonitoring('mqtt-device');

    jest.advanceTimersByTime(300_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(1);

    reportingService.endLiveMonitoring('mqtt-device');
    jest.advanceTimersByTime(60_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenLastCalledWith(
      'mqtt-device',
      'reporting',
      'setReportDelay',
      { ms: 1000 },
    );
  });
});
