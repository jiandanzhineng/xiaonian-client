const gameEngine = require('../services/gameEngineService');

describe('gameEngineService edging precision', () => {
  it('honors fractional squeeze deltas against fractional criticalPressure', () => {
    const engine = gameEngine.createInstance('pressure-edging', {
      criticalPressure: 0.4,
      edgingDwellMs: 1500,
    });

    gameEngine.step(engine, {
      sphincterPressure: 80.2,
      rawSphincterPressure: 80.2,
      sphincterScale: 100,
      tiptoePressure: 0,
    }, 0.1, 255);

    const result = gameEngine.step(engine, {
      sphincterPressure: 80.6,
      rawSphincterPressure: 80.6,
      sphincterScale: 100,
      tiptoePressure: 0,
    }, 0.1, 255);

    expect(result.phaseName).toBe('寸止');
    expect(result.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'edging' }),
    ]));
  });

  it('honors zero criticalPressure instead of falling back to the default threshold', () => {
    const engine = gameEngine.createInstance('pressure-edging', {
      criticalPressure: 0,
      edgingDwellMs: 1500,
    });

    const result = gameEngine.step(engine, {
      sphincterPressure: 42,
      rawSphincterPressure: 42,
      sphincterScale: 100,
      tiptoePressure: 0,
    }, 0.1, 255);

    expect(result.phaseName).toBe('寸止');
    expect(result.runtime).toEqual(expect.objectContaining({
      baselinePressureRaw: 42,
      stopPressure: 42,
      stopPressureRaw: 42,
      rawGapToStop: 0,
    }));
    expect(result.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'edging' }),
    ]));
  });

  it('releases timed intent back to sensor rhythm after the hold window expires', () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date('2026-07-24T00:00:00.000Z'));

      const engine = gameEngine.createInstance('pressure-edging', {
        criticalPressure: 20,
        lowPressureDelay: 5,
        edgingHoldMs: 300,
        intentRampRate: 120,
      });

      gameEngine.setIntent(engine, 90, 255, { holdMs: 300 });

      const held = gameEngine.step(engine, {
        sphincterPressure: 0,
        rawSphincterPressure: 0,
        sphincterScale: 100,
        tiptoePressure: 0,
      }, 0.1, 255);

      expect(held.phaseName).toBe('收紧');
      expect(held.events).toEqual(expect.arrayContaining([
        expect.objectContaining({ kind: 'intent' }),
      ]));

      jest.setSystemTime(new Date('2026-07-24T00:00:00.350Z'));

      const released = gameEngine.step(engine, {
        sphincterPressure: 0,
        rawSphincterPressure: 0,
        sphincterScale: 100,
        tiptoePressure: 0,
      }, 0.25, 255);

      expect(released.phaseName).toBe('冷却');
      expect(released.intensity255).toBe(0);
      expect(released.events).toEqual(expect.arrayContaining([
        expect.objectContaining({ kind: 'intent-release' }),
        expect.objectContaining({ kind: 'delay-start' }),
      ]));
    } finally {
      jest.useRealTimers();
    }
  });

  it('makes the edging threshold harder to hit when the normalization scale is raised', () => {
    const sensitive = gameEngine.createInstance('pressure-edging', {
      criticalPressure: 4,
      edgingDwellMs: 1500,
    });

    gameEngine.step(sensitive, {
      sphincterPressure: 25,
      rawSphincterPressure: 20,
      sphincterScale: 80,
      tiptoePressure: 0,
    }, 0.1, 255);

    const sensitiveResult = gameEngine.step(sensitive, {
      sphincterPressure: 30,
      rawSphincterPressure: 24,
      sphincterScale: 80,
      tiptoePressure: 0,
    }, 0.1, 255);

    expect(sensitiveResult.phaseName).toBe('寸止');
    expect(sensitiveResult.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'edging' }),
    ]));
    expect(sensitiveResult.runtime).toEqual(expect.objectContaining({
      currentPressureRaw: 24,
      pressureScale: 80,
      baselinePressureRaw: 20,
      stopPressure: 29,
      stopPressureRaw: 23.2,
      rawGapToStop: -0.8,
    }));

    const blunt = gameEngine.createInstance('pressure-edging', {
      criticalPressure: 4,
      edgingDwellMs: 1500,
    });

    gameEngine.step(blunt, {
      sphincterPressure: 12.5,
      rawSphincterPressure: 20,
      sphincterScale: 160,
      tiptoePressure: 0,
    }, 0.1, 255);

    const bluntResult = gameEngine.step(blunt, {
      sphincterPressure: 15,
      rawSphincterPressure: 24,
      sphincterScale: 160,
      tiptoePressure: 0,
    }, 0.1, 255);

    expect(bluntResult.phaseName).not.toBe('寸止');
    expect(bluntResult.events.find((event) => event.kind === 'edging')).toBeUndefined();
    expect(bluntResult.runtime).toEqual(expect.objectContaining({
      currentPressureRaw: 24,
      pressureScale: 160,
      baselinePressureRaw: 20,
      stopPressure: 16.5,
      stopPressureRaw: 26.4,
      rawGapToStop: 2.4,
    }));
  });

  it('applies live criticalPressure changes on the very next step', () => {
    const engine = gameEngine.createInstance('pressure-edging', {
      criticalPressure: 30,
      edgingDwellMs: 1500,
    });

    gameEngine.step(engine, {
      sphincterPressure: 40,
      rawSphincterPressure: 40,
      sphincterScale: 100,
      tiptoePressure: 0,
    }, 0.1, 255);

    const beforeChange = gameEngine.step(engine, {
      sphincterPressure: 50,
      rawSphincterPressure: 50,
      sphincterScale: 100,
      tiptoePressure: 0,
    }, 0.1, 255);

    expect(beforeChange.phaseName).not.toBe('寸止');
    expect(beforeChange.runtime).toEqual(expect.objectContaining({
      stopPressure: 70,
      rawGapToStop: 20,
    }));

    engine.cfg.criticalPressure = 5;

    const afterChange = gameEngine.step(engine, {
      sphincterPressure: 50,
      rawSphincterPressure: 50,
      sphincterScale: 100,
      tiptoePressure: 0,
    }, 0.1, 255);

    expect(afterChange.phaseName).toBe('寸止');
    expect(afterChange.runtime).toEqual(expect.objectContaining({
      stopPressure: 45,
      rawGapToStop: -5,
    }));
    expect(afterChange.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'edging' }),
    ]));
  });
});
