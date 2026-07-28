let changeHandler = null;

jest.mock('../services/sensorStreamService', () => ({
  getUnconsumedEvents: jest.fn(),
  getRecentEvents: jest.fn(() => []),
  getNormalizedSnapshot: jest.fn(() => ({ devices: [] })),
  onChange: jest.fn((handler) => {
    changeHandler = handler;
    return () => { changeHandler = null; };
  }),
}));

jest.mock('../services/deviceSpiritService', () => ({
  getRawConfig: jest.fn(() => ({ apiKeySaved: true, apiKey: 'test-key' })),
}));

jest.mock('../services/deviceService', () => ({
  listDevicesForApi: jest.fn(() => [
    { id: 'dev-a', connected: true },
    { id: 'dev-b', connected: true },
  ]),
}));

jest.mock('../services/reportingService', () => ({
  beginLiveMonitoring: jest.fn(() => ({ registered: true })),
  endLiveMonitoring: jest.fn(() => true),
}));

jest.mock('../routes/chat', () => ({
  autoPilotTurn: jest.fn(async () => ({ ok: true, reply: '推进了一拍', commands: [] })),
}));

jest.mock('../services/playDriverService', () => ({
  isRunning: jest.fn(() => false),
  listStatuses: jest.fn(() => []),
}));

jest.mock('../utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

describe('autoPilotService device targeting', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.useFakeTimers();
    jest.clearAllMocks();
    changeHandler = null;
    const playDriver = require('../services/playDriverService');
    playDriver.isRunning.mockReturnValue(false);
    playDriver.listStatuses.mockReturnValue([]);
  });

  afterEach(() => {
    try { require('../services/autoPilotService').shutdown(); } catch (_) {}
    try { require('../services/aiTurnControlService').__test.reset(); } catch (_) {}
    jest.useRealTimers();
  });

  it('filters unconsumed sensor events by the enabled device and forwards the same device into chat', async () => {
    const autoPilot = require('../services/autoPilotService');
    const sensorStream = require('../services/sensorStreamService');
    const chat = require('../routes/chat');

    sensorStream.getUnconsumedEvents.mockReturnValue([
      { deviceId: 'dev-a', kind: 'sphincterPressure', value: 80, prevValue: 20, delta: 60 },
    ]);

    autoPilot.setEnabled(true, 'dev-a');
    expect(typeof changeHandler).toBe('function');
    changeHandler({ trusted: true });

    await jest.advanceTimersByTimeAsync(autoPilot.AUTOPILOT_DEBOUNCE_MS + 50);

    expect(sensorStream.getUnconsumedEvents).toHaveBeenCalledWith({ deviceId: 'dev-a', trustedOnly: true });
    expect(chat.autoPilotTurn).toHaveBeenCalledWith(expect.objectContaining({
      sid: 'setup',
      deviceId: 'dev-a',
    }));
  });

  it('binds to the first connected device when enabled without an explicit target', () => {
    const autoPilot = require('../services/autoPilotService');

    const status = autoPilot.setEnabled(true, '');

    expect(status).toMatchObject({
      enabled: true,
      deviceId: 'dev-a',
    });
  });

  it('repairs the target device in status when the previous target goes offline', () => {
    const autoPilot = require('../services/autoPilotService');
    const deviceService = require('../services/deviceService');

    autoPilot.setEnabled(true, 'dev-a');
    deviceService.listDevicesForApi.mockReturnValue([
      { id: 'dev-a', connected: false },
      { id: 'dev-b', connected: true },
    ]);

    expect(autoPilot.status()).toMatchObject({
      enabled: true,
      deviceId: 'dev-b',
    });
  });

  it('repairs the target device before consuming sensor events', async () => {
    const autoPilot = require('../services/autoPilotService');
    const sensorStream = require('../services/sensorStreamService');
    const deviceService = require('../services/deviceService');
    const chat = require('../routes/chat');

    autoPilot.setEnabled(true, 'dev-a');
    deviceService.listDevicesForApi.mockReturnValue([
      { id: 'dev-a', connected: false },
      { id: 'dev-b', connected: true },
    ]);
    sensorStream.getUnconsumedEvents.mockReturnValue([
      { deviceId: 'dev-b', kind: 'sphincterPressure', value: 80, prevValue: 20, delta: 60 },
    ]);
    changeHandler({ trusted: true });

    await jest.advanceTimersByTimeAsync(autoPilot.AUTOPILOT_DEBOUNCE_MS + 50);

    expect(sensorStream.getUnconsumedEvents).toHaveBeenCalledWith({ deviceId: 'dev-b', trustedOnly: true });
    expect(chat.autoPilotTurn).toHaveBeenCalledWith(expect.objectContaining({
      sid: 'setup',
      deviceId: 'dev-b',
    }));
  });

  it('does not fire or consume sensor events while the setup manual play engine is running', async () => {
    const autoPilot = require('../services/autoPilotService');
    const sensorStream = require('../services/sensorStreamService');
    const chat = require('../routes/chat');
    const playDriver = require('../services/playDriverService');

    playDriver.isRunning.mockImplementation((sid) => sid === 'setup');
    sensorStream.getUnconsumedEvents.mockReturnValue([
      { deviceId: 'dev-a', kind: 'sphincterPressure', value: 80, prevValue: 20, delta: 60 },
    ]);

    autoPilot.setEnabled(true, 'dev-a');
    changeHandler({ trusted: true });

    await jest.advanceTimersByTimeAsync(autoPilot.AUTOPILOT_DEBOUNCE_MS + 50);

    expect(sensorStream.getUnconsumedEvents).not.toHaveBeenCalled();
    expect(chat.autoPilotTurn).not.toHaveBeenCalled();
    expect(autoPilot.status()).toMatchObject({ fireCount: 0 });
  });

  it('does not fire when another manual play driver owns the same target device', async () => {
    const autoPilot = require('../services/autoPilotService');
    const sensorStream = require('../services/sensorStreamService');
    const chat = require('../routes/chat');
    const playDriver = require('../services/playDriverService');

    playDriver.isRunning.mockReturnValue(false);
    playDriver.listStatuses.mockReturnValue([
      { sid: 'local-play-b', running: true, deviceId: 'dev-a' },
    ]);
    sensorStream.getUnconsumedEvents.mockReturnValue([
      { deviceId: 'dev-a', kind: 'sphincterPressure', value: 80, prevValue: 20, delta: 60 },
    ]);

    autoPilot.setEnabled(true, 'dev-a');
    changeHandler({ trusted: true });

    await jest.advanceTimersByTimeAsync(autoPilot.AUTOPILOT_DEBOUNCE_MS + 50);

    expect(sensorStream.getUnconsumedEvents).not.toHaveBeenCalled();
    expect(chat.autoPilotTurn).not.toHaveBeenCalled();
    expect(autoPilot.status()).toMatchObject({ fireCount: 0 });
  });

  it('reports that autopilot is yielding while a manual play owns the target device', () => {
    const autoPilot = require('../services/autoPilotService');
    const playDriver = require('../services/playDriverService');

    playDriver.listStatuses.mockReturnValue([
      { sid: 'setup', running: true, playId: 'pressure-edging', title: '气压寸止', deviceId: 'dev-a' },
    ]);

    autoPilot.setEnabled(true, 'dev-a');

    expect(autoPilot.status()).toMatchObject({
      enabled: true,
      deviceId: 'dev-a',
      yieldingToPlay: true,
      controlState: 'yielding-to-local-play',
      yieldPlay: expect.objectContaining({
        sid: 'setup',
        playId: 'pressure-edging',
        title: '气压寸止',
        deviceId: 'dev-a',
      }),
    });
  });

  it('holds one realtime reporting lease and moves it with the selected device', () => {
    const autoPilot = require('../services/autoPilotService');
    const deviceService = require('../services/deviceService');
    const reportingService = require('../services/reportingService');

    autoPilot.setEnabled(true, 'dev-a');
    autoPilot.status();
    expect(reportingService.beginLiveMonitoring).toHaveBeenCalledTimes(1);
    expect(reportingService.beginLiveMonitoring).toHaveBeenCalledWith('dev-a');

    deviceService.listDevicesForApi.mockReturnValue([
      { id: 'dev-a', connected: false },
      { id: 'dev-b', connected: true },
    ]);
    autoPilot.status();

    expect(reportingService.endLiveMonitoring).toHaveBeenCalledWith('dev-a');
    expect(reportingService.beginLiveMonitoring).toHaveBeenLastCalledWith('dev-b');
    expect(autoPilot.status()).toMatchObject({ deviceId: 'dev-b', reportingDeviceId: 'dev-b' });
  });

  it('keeps the realtime lease until both automatic modes are disabled', () => {
    const autoPilot = require('../services/autoPilotService');
    const reportingService = require('../services/reportingService');

    autoPilot.setEnabled(true, 'dev-a');
    autoPilot.setProactiveEnabled(true, 'dev-a');
    autoPilot.setEnabled(false, 'dev-a');
    expect(reportingService.endLiveMonitoring).not.toHaveBeenCalled();

    autoPilot.setProactiveEnabled(false, 'dev-a');
    expect(reportingService.endLiveMonitoring).toHaveBeenCalledTimes(1);
    expect(reportingService.endLiveMonitoring).toHaveBeenCalledWith('dev-a');
  });

  it('cancels only an in-flight sensor turn when sensor autopilot is disabled', () => {
    const autoPilot = require('../services/autoPilotService');
    const turnControl = require('../services/aiTurnControlService');

    autoPilot.setEnabled(true, 'dev-a');
    const sensorTurn = turnControl.beginTurn({ sessionId: 'setup', deviceId: 'dev-a', kind: 'sensor', supersede: false });
    const manualTurn = turnControl.beginTurn({ sessionId: 'setup', deviceId: 'dev-a', kind: 'manual', supersede: false });

    autoPilot.setEnabled(false, 'dev-a');

    expect(sensorTurn.signal.aborted).toBe(true);
    expect(turnControl.isTurnCurrent(manualTurn)).toBe(true);
  });

  it('cancels only an in-flight proactive turn when proactive mode is disabled', () => {
    const autoPilot = require('../services/autoPilotService');
    const turnControl = require('../services/aiTurnControlService');

    autoPilot.setProactiveEnabled(true, 'dev-a');
    const proactiveTurn = turnControl.beginTurn({ sessionId: 'setup', deviceId: 'dev-a', kind: 'proactive', supersede: false });
    const manualTurn = turnControl.beginTurn({ sessionId: 'setup', deviceId: 'dev-a', kind: 'manual', supersede: false });

    autoPilot.setProactiveEnabled(false, 'dev-a');

    expect(proactiveTurn.signal.aborted).toBe(true);
    expect(turnControl.isTurnCurrent(manualTurn)).toBe(true);
  });

  it('ignores simulator-only change events', async () => {
    const autoPilot = require('../services/autoPilotService');
    const sensorStream = require('../services/sensorStreamService');
    const chat = require('../routes/chat');

    autoPilot.setEnabled(true, 'dev-a');
    changeHandler({ trusted: false, source: 'simulator' });
    await jest.advanceTimersByTimeAsync(autoPilot.AUTOPILOT_DEBOUNCE_MS + 50);

    expect(sensorStream.getUnconsumedEvents).not.toHaveBeenCalled();
    expect(chat.autoPilotTurn).not.toHaveBeenCalled();
  });

  it('runs proactive idle turns from the backend with the current sensor snapshot', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    const autoPilot = require('../services/autoPilotService');
    const sensorStream = require('../services/sensorStreamService');
    const chat = require('../routes/chat');

    sensorStream.getNormalizedSnapshot.mockReturnValue({
      devices: [{
        deviceId: 'dev-a',
        sphincterPressure: 42.5,
        tiptoePressure: 12,
        rawSphincterPressure: 85,
        rawTiptoePressure: 24,
        maxSphincterPressure: 200,
        maxTiptoePressure: 200,
      }],
    });
    sensorStream.getRecentEvents.mockReturnValue([
      { kind: 'sphincterPressure', prevValue: 60, value: 85, delta: 25 },
    ]);

    autoPilot.setProactiveEnabled(true, 'dev-a');

    await jest.advanceTimersByTimeAsync(autoPilot.AUTOPILOT_PROACTIVE_MIN_MS + 50);

    expect(chat.autoPilotTurn).toHaveBeenCalledWith(expect.objectContaining({
      sid: 'setup',
      deviceId: 'dev-a',
      message: expect.stringContaining('小念主动回合'),
      systemReminder: expect.stringContaining('设备当前读数快照'),
    }));
    expect(chat.autoPilotTurn.mock.calls[0][0].systemReminder).toContain('气压=42.5/100');
    expect(autoPilot.status()).toMatchObject({
      proactiveEnabled: true,
      proactiveFireCount: 1,
      fireCount: 1,
    });

    randomSpy.mockRestore();
  });

  it('postpones proactive turns while a manual play owns the target device', async () => {
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);
    const autoPilot = require('../services/autoPilotService');
    const chat = require('../routes/chat');
    const playDriver = require('../services/playDriverService');

    playDriver.listStatuses.mockReturnValue([
      { sid: 'setup', running: true, playId: 'pressure-edging', title: '气压寸止', deviceId: 'dev-a' },
    ]);

    autoPilot.setProactiveEnabled(true, 'dev-a');

    await jest.advanceTimersByTimeAsync(autoPilot.AUTOPILOT_PROACTIVE_MIN_MS + 50);

    expect(chat.autoPilotTurn).not.toHaveBeenCalled();
    expect(autoPilot.status()).toMatchObject({
      proactiveEnabled: true,
      proactiveFireCount: 0,
      yieldingToPlay: true,
      controlState: 'yielding-to-local-play',
    });

    randomSpy.mockRestore();
  });
});
