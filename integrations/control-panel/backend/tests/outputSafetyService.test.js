jest.mock('../utils/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
}));

describe('outputSafetyService', () => {
  beforeEach(() => {
    jest.resetModules();
    jest.useFakeTimers();
  });

  afterEach(async () => {
    const service = require('../services/outputSafetyService');
    await service.flush('test-cleanup');
    jest.useRealTimers();
  });

  it('replaces an older stop on the same device channel', async () => {
    const service = require('../services/outputSafetyService');
    const oldStop = jest.fn(async () => ({ ok: true }));
    const newStop = jest.fn(async () => ({ ok: true }));

    service.schedule({ deviceId: 'dev01', channel: 'strength', durationMs: 100, stop: oldStop });
    service.schedule({ deviceId: 'dev01', channel: 'strength', durationMs: 200, stop: newStop });

    await jest.advanceTimersByTimeAsync(100);
    expect(oldStop).not.toHaveBeenCalled();
    expect(newStop).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(100);
    expect(newStop).toHaveBeenCalledTimes(1);
  });

  it('flushes every pending channel during shutdown', async () => {
    const service = require('../services/outputSafetyService');
    const strengthStop = jest.fn(async () => ({ ok: true }));
    const shockStop = jest.fn(async () => ({ ok: true }));
    service.schedule({ deviceId: 'dev01', channel: 'strength', durationMs: 5000, stop: strengthStop });
    service.schedule({ deviceId: 'dev01', channel: 'shock', durationMs: 5000, stop: shockStop });

    const results = await service.flush('test-shutdown');
    expect(results.every((item) => item.ok)).toBe(true);
    expect(strengthStop).toHaveBeenCalledTimes(1);
    expect(shockStop).toHaveBeenCalledTimes(1);
    expect(service.pendingCount()).toBe(0);
  });
});
