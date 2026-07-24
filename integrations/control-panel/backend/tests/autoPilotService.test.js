let changeHandler = null;

jest.mock('../services/sensorStreamService', () => ({
  getUnconsumedEvents: jest.fn(),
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
    changeHandler = null;
    const playDriver = require('../services/playDriverService');
    playDriver.isRunning.mockReturnValue(false);
    playDriver.listStatuses.mockReturnValue([]);
  });

  afterEach(() => {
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
    changeHandler();

    await jest.advanceTimersByTimeAsync(autoPilot.AUTOPILOT_DEBOUNCE_MS + 50);

    expect(sensorStream.getUnconsumedEvents).toHaveBeenCalledWith({ deviceId: 'dev-a' });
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
    changeHandler();

    await jest.advanceTimersByTimeAsync(autoPilot.AUTOPILOT_DEBOUNCE_MS + 50);

    expect(sensorStream.getUnconsumedEvents).toHaveBeenCalledWith({ deviceId: 'dev-b' });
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
    changeHandler();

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
    changeHandler();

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
});
