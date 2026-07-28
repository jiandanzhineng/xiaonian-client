let mockDevice;
let mockReportSequence;
let mockPendingConfirmations;

jest.mock('../services/deviceService', () => ({
  getDeviceById: jest.fn(() => mockDevice),
  invokeDeviceCapability: jest.fn(),
  getDeviceDataReportCursor: jest.fn(() => mockReportSequence),
  waitForDeviceState: jest.fn((deviceId, expected, options) => new Promise((resolve, reject) => {
    mockPendingConfirmations.push({ deviceId, expected, options, resolve, reject });
  })),
}));

const deviceService = require('../services/deviceService');
const reportingService = require('../services/reportingService');

describe('reportingService', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-07-19T00:00:00.000Z'));
    jest.clearAllMocks();
    mockDevice = { id: 'mqtt-device', connected: true, data: { report_delay_ms: 5000 } };
    mockReportSequence = 10;
    mockPendingConfirmations = [];
  });

  afterEach(() => {
    reportingService.cleanup();
    jest.useRealTimers();
  });

  async function confirmDelay(ms) {
    mockDevice.data.report_delay_ms = ms;
    mockReportSequence += 1;
    const confirmation = mockPendingConfirmations.shift();
    confirmation?.resolve({ deviceId: mockDevice.id, sequence: mockReportSequence, receivedAt: Date.now(), observed: { report_delay_ms: ms } });
    await Promise.resolve();
  }

  it('keeps real-time reporting only while recent activity needs it', async () => {
    reportingService.noteDeviceActivity('mqtt-device');

    expect(deviceService.invokeDeviceCapability).toHaveBeenLastCalledWith(
      'mqtt-device',
      'reporting',
      'setReportDelay',
      { ms: 100 },
    );
    await confirmDelay(100);

    jest.advanceTimersByTime(60_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenLastCalledWith(
      'mqtt-device',
      'reporting',
      'setReportDelay',
      { ms: 1000 },
    );
    await confirmDelay(1000);

    jest.advanceTimersByTime(240_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenLastCalledWith(
      'mqtt-device',
      'reporting',
      'setReportDelay',
      { ms: 5000 },
    );
  });

  it('keeps the fast interval while at least one live monitor remains open', async () => {
    const registration = reportingService.beginLiveMonitoring('mqtt-device');
    expect(registration).toMatchObject({ registered: true, confirmed: false, pending: true });
    await confirmDelay(100);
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

  it('retries until the device reports the requested interval', async () => {
    reportingService.beginLiveMonitoring('mqtt-device');
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(1);

    mockPendingConfirmations.shift().reject(new Error('readback timeout'));
    await jest.advanceTimersByTimeAsync(1_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(2);
    expect(reportingService.getReportingStatus('mqtt-device')).toMatchObject({
      confirmed: false,
      pending: true,
      observedDelayMs: null,
    });

    await confirmDelay(100);
    jest.advanceTimersByTime(10_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(2);
  });

  it('retries a synchronous dispatch failure without fabricating confirmation', async () => {
    deviceService.invokeDeviceCapability
      .mockImplementationOnce(() => { throw new Error('transport unavailable'); })
      .mockImplementation(() => ({ ok: true }));

    reportingService.beginLiveMonitoring('mqtt-device');
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(2);
    expect(mockDevice.data.report_delay_ms).toBe(5000);

    mockPendingConfirmations.shift();
    await confirmDelay(100);
    jest.advanceTimersByTime(10_000);
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(2);
  });

  it('does not trust a persisted 100ms snapshot without fresh post-command readback', async () => {
    mockDevice.data.report_delay_ms = 100;

    const registration = reportingService.beginLiveMonitoring('mqtt-device');

    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(1);
    expect(registration).toMatchObject({ registered: true, confirmed: false, pending: true, observedDelayMs: null });
    expect(reportingService.getReportingStatus('mqtt-device')).toMatchObject({ confirmed: false, pending: true });

    await confirmDelay(100);
    expect(reportingService.getReportingStatus('mqtt-device')).toMatchObject({ confirmed: true, pending: false, observedDelayMs: 100 });
  });

  it('requires fresh readback when live monitoring is reopened', async () => {
    reportingService.beginLiveMonitoring('mqtt-device');
    await confirmDelay(100);
    reportingService.endLiveMonitoring('mqtt-device');

    const reopened = reportingService.beginLiveMonitoring('mqtt-device');

    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(2);
    expect(reopened).toMatchObject({ registered: true, confirmed: false, pending: true });
    await confirmDelay(100);
    expect(reportingService.getReportingStatus('mqtt-device')).toMatchObject({ confirmed: true, pending: false });
  });

  it('renegotiates fast reporting after an offline monitored device reconnects', async () => {
    mockDevice.connected = false;

    const registration = reportingService.beginLiveMonitoring('mqtt-device');

    expect(registration).toMatchObject({ registered: true, confirmed: false, pending: false });
    expect(deviceService.invokeDeviceCapability).not.toHaveBeenCalled();

    mockDevice.connected = true;
    await jest.advanceTimersByTimeAsync(1_000);

    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledTimes(1);
    expect(reportingService.getReportingStatus('mqtt-device')).toMatchObject({ confirmed: false, pending: true });
    await confirmDelay(100);
    expect(reportingService.getReportingStatus('mqtt-device')).toMatchObject({ confirmed: true, pending: false });
  });
});
