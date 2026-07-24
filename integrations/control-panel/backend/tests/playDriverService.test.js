let mockEmergencyStopHook = null;
const mockSessionMap = new Map();

jest.mock('../services/sensorStreamService', () => ({
  getNormalizedDeviceSnapshot: jest.fn(),
  getNormalizedSnapshot: jest.fn(),
  getSnapshot: jest.fn(),
  getMaxScale: jest.fn(() => 100),
  normalizeValue: jest.fn((value, scale) => Math.max(0, Math.min(100, Number(((Number(value) || 0) / Math.max(1, Number(scale) || 100) * 100).toFixed(5))))),
}));

jest.mock('../services/deviceService', () => ({
  listDevicesForApi: jest.fn(() => []),
}));

jest.mock('../services/deviceSpiritService', () => ({
  runTestPulse: jest.fn(async () => ({ ok: true, value: 40, durationMs: 1200, deviceId: 'dev-a' })),
  stopOutput: jest.fn(async () => ({ ok: true })),
  onEmergencyStop: jest.fn((handler) => {
    mockEmergencyStopHook = handler;
    return () => { mockEmergencyStopHook = null; };
  }),
}));
jest.mock('../services/safetyService', () => ({
  getConfig: jest.fn(() => ({ strengthMax: 50, cooldownMs: 3000 })),
}));
jest.mock('../services/gameEngineService', () => ({
  createInstance: jest.fn(() => ({ cfg: { edgingHoldMs: 0 }, rt: {} })),
  setIntent: jest.fn(),
  step: jest.fn(() => ({ intensity255: 40, target255: 40, phaseName: '开场', events: [], runtime: {} })),
}));
jest.mock('../services/playRegistryService', () => ({
  getPlayParamsDefaults: jest.fn(() => ({})),
}));
jest.mock('../routes/chat', () => ({
  getPlaySession: jest.fn((sid) => mockSessionMap.get(sid) || null),
  isEdgingPlayId: jest.fn(() => false),
  autoPilotTurn: jest.fn(async () => ({ ok: true, reply: '' })),
}));
jest.mock('../utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

const playDriver = require('../services/playDriverService');
const sensorStream = require('../services/sensorStreamService');
const deviceSpiritService = require('../services/deviceSpiritService');
const safetyService = require('../services/safetyService');
const gameEngine = require('../services/gameEngineService');
const deviceService = require('../services/deviceService');

describe('playDriverService sensor binding', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSessionMap.clear();
    sensorStream.getNormalizedDeviceSnapshot.mockReset();
    sensorStream.getNormalizedSnapshot.mockReset();
    sensorStream.getSnapshot.mockReset();
    sensorStream.getMaxScale.mockReset();
    sensorStream.normalizeValue.mockReset();
    deviceService.listDevicesForApi.mockReset();
    sensorStream.getNormalizedDeviceSnapshot.mockReturnValue(null);
    sensorStream.getNormalizedSnapshot.mockReturnValue({ devices: [] });
    sensorStream.getSnapshot.mockReturnValue({ devices: [] });
    sensorStream.getMaxScale.mockReturnValue(100);
    sensorStream.normalizeValue.mockImplementation((value, scale) => Math.max(0, Math.min(100, Number(((Number(value) || 0) / Math.max(1, Number(scale) || 100) * 100).toFixed(5)))));
    deviceService.listDevicesForApi.mockReturnValue([]);
  });

  it('prefers the bound device sensor snapshot over another device with newer readings', () => {
    const now = Date.now();
    sensorStream.getNormalizedDeviceSnapshot.mockReturnValue({
      deviceId: 'dev-a',
      sphincterPressure: 24.5,
      tiptoePressure: 9.1,
      rawSphincterPressure: 81.2,
      rawTiptoePressure: 15.4,
      maxSphincterPressure: 120,
      maxTiptoePressure: 80,
      lastUpdateAt: now,
    });
    sensorStream.getNormalizedSnapshot.mockReturnValue({
      devices: [
        {
          deviceId: 'dev-b',
          sphincterPressure: 88.8,
          tiptoePressure: 66.6,
          rawSphincterPressure: 180,
          rawTiptoePressure: 130,
          maxSphincterPressure: 200,
          maxTiptoePressure: 200,
          lastUpdateAt: now + 1000,
        },
      ],
    });

    const reading = playDriver.readSensor('dev-a');

    expect(reading).toMatchObject({
      sphincterPressure: 24.5,
      tiptoePressure: 9.1,
      rawSphincterPressure: 81.2,
      rawTiptoePressure: 15.4,
      sphincterScale: 120,
      tiptoeScale: 80,
    });
  });

  it('falls back to the live device preview before sensorStream receives its first frame', () => {
    sensorStream.getNormalizedDeviceSnapshot.mockReturnValue({
      deviceId: 'dev-a',
      sphincterPressure: 0,
      tiptoePressure: 0,
      rawSphincterPressure: 0,
      rawTiptoePressure: 0,
      maxSphincterPressure: 100,
      maxTiptoePressure: 100,
      lastUpdateAt: 0,
    });
    sensorStream.getNormalizedSnapshot.mockReturnValue({ devices: [] });
    sensorStream.getMaxScale.mockImplementation((_deviceId, kind) => (kind === 'sphincterPressure' ? 200 : 100));
    deviceService.listDevicesForApi.mockReturnValue([
      {
        id: 'dev-a',
        connected: true,
        lastReport: new Date().toISOString(),
        preview: {
          pressure: 80,
          pressure1: 25,
        },
      },
    ]);

    expect(playDriver.readSensor('dev-a')).toMatchObject({
      sphincterPressure: 40,
      tiptoePressure: 25,
      rawSphincterPressure: 80,
      rawTiptoePressure: 25,
      sphincterScale: 200,
      tiptoeScale: 100,
      source: 'device-preview',
    });
  });

  it('halts only the targeted device session on emergency stop', async () => {
    jest.useFakeTimers();
    const now = Date.now();
    sensorStream.getNormalizedDeviceSnapshot.mockImplementation((deviceId) => ({
      deviceId,
      sphincterPressure: 10,
      tiptoePressure: 5,
      rawSphincterPressure: 10,
      rawTiptoePressure: 5,
      maxSphincterPressure: 100,
      maxTiptoePressure: 100,
      lastUpdateAt: now,
    }));

    mockSessionMap.set('sid-a', {
      sid: 'sid-a',
      playId: 'pressure-edging',
      title: 'A-session',
      capability: 'strength',
      deviceId: 'dev-a',
      intensityRange: [20, 60],
      phase: 0,
      plan: [{ name: '开场' }, { name: '中期' }],
    });
    mockSessionMap.set('sid-b', {
      sid: 'sid-b',
      playId: 'pressure-edging',
      title: 'B-session',
      capability: 'strength',
      deviceId: 'dev-b',
      intensityRange: [20, 60],
      phase: 0,
      plan: [{ name: '开场' }, { name: '中期' }],
    });

    expect(playDriver.start('sid-a')).toBe(true);
    expect(playDriver.start('sid-b')).toBe(true);
    expect(playDriver.isRunning('sid-a')).toBe(true);
    expect(playDriver.isRunning('sid-b')).toBe(true);
    expect(playDriver.listStatuses()).toEqual(expect.arrayContaining([
      expect.objectContaining({ sid: 'sid-a', deviceId: 'dev-a', running: true }),
      expect.objectContaining({ sid: 'sid-b', deviceId: 'dev-b', running: true }),
    ]));

    mockEmergencyStopHook({ deviceId: 'dev-a' });

    expect(playDriver.isRunning('sid-a')).toBe(false);
    expect(playDriver.isRunning('sid-b')).toBe(true);
    expect(playDriver.listStatuses()).toEqual([
      expect.objectContaining({ sid: 'sid-b', deviceId: 'dev-b', running: true }),
    ]);

    playDriver.haltAll();
    jest.useRealTimers();
    expect(deviceSpiritService.stopOutput).not.toHaveBeenCalledWith(expect.objectContaining({ deviceId: 'dev-b' }));
  });

  it('keeps zero thresholds and clamps out-of-range live config patches', () => {
    jest.useFakeTimers();
    try {
      mockSessionMap.set('sid-cfg', {
        sid: 'sid-cfg',
        playId: 'pressure-edging',
        title: 'Config-session',
        capability: 'strength',
        deviceId: 'dev-a',
        intensityRange: [20, 60],
        phase: 0,
        plan: [{ name: '开场' }],
      });

      expect(playDriver.start('sid-cfg')).toBe(true);
      expect(playDriver.setCfg('sid-cfg', {
        criticalPressure: 0,
        maxMotorIntensity: 999,
        lowPressureDelay: -5,
        unsupportedThing: 10,
      })).toMatchObject({
        ok: true,
        applied: expect.arrayContaining([
          { key: 'criticalPressure', value: 0 },
          { key: 'maxMotorIntensity', value: 255 },
          { key: 'lowPressureDelay', value: 0 },
        ]),
        ignored: ['unsupportedThing'],
      });

      expect(playDriver.getCfg('sid-cfg')).toEqual(expect.objectContaining({
        criticalPressure: 0,
        maxMotorIntensity: 255,
        lowPressureDelay: 0,
      }));
    } finally {
      playDriver.haltAll();
      jest.useRealTimers();
    }
  });

  it('treats strengthMax=0 as an explicit local-play ceiling', () => {
    jest.useFakeTimers();
    try {
      safetyService.getConfig.mockReturnValueOnce({ strengthMax: 0, voltageMax: 80, cooldownMs: 3000 });
      mockSessionMap.set('sid-zero-ceiling', {
        sid: 'sid-zero-ceiling',
        playId: 'pressure-edging',
        title: 'Zero-ceiling-session',
        capability: 'strength',
        deviceId: 'dev-a',
        intensityRange: [20, 60],
        phase: 0,
        plan: [{ name: '开场' }],
      });

      expect(playDriver.start('sid-zero-ceiling')).toBe(true);
      expect(playDriver.getStatus('sid-zero-ceiling')).toMatchObject({
        ceiling: 1,
      });
      expect(gameEngine.setIntent).toHaveBeenCalledWith(expect.anything(), 1, 1, expect.anything());
    } finally {
      playDriver.haltAll();
      jest.useRealTimers();
    }
  });
});
