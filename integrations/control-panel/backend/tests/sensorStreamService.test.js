const sensorStream = require('../services/sensorStreamService');

describe('sensorStreamService normalization scale', () => {
  beforeEach(() => {
    sensorStream.reset();
  });

  it('keeps raw sensor readings intact while normalized snapshots clamp by the configured scale', () => {
    sensorStream.setMaxScale('dev-1', 'sphincterPressure', 80);
    sensorStream.recordReading({
      deviceId: 'dev-1',
      kind: 'sphincterPressure',
      value: 120.4,
      source: 'device',
    });

    const raw = sensorStream.getDeviceSnapshot('dev-1');
    const normalized = sensorStream.getNormalizedDeviceSnapshot('dev-1');

    expect(raw.sphincterPressure).toBe(120.4);
    expect(normalized.rawSphincterPressure).toBe(120.4);
    expect(normalized.sphincterPressure).toBe(100);
    expect(normalized.maxSphincterPressure).toBe(80);
  });

  it('preserves 0.00001 precision in normalized percentages', () => {
    expect(sensorStream.normalizeValue(55.56, 123)).toBe(45.17073);
    expect(sensorStream.normalizeValue(12.34, 98)).toBe(12.59184);
  });

  it('preserves fine device precision for display without changing the decision value', () => {
    const readings = [];
    const off = sensorStream.onReading((reading) => readings.push(reading));

    sensorStream.recordReading({
      deviceId: 'dev-1',
      kind: 'sphincterPressure',
      value: 78.86360931396484,
      source: 'device',
      trusted: true,
    });

    expect(readings).toHaveLength(1);
    expect(readings[0]).toMatchObject({
      value: 78.9,
      displayValue: 78.864,
      trusted: true,
    });
    expect(sensorStream.getDeviceSnapshot('dev-1').sphincterPressure).toBe(78.9);
    off();
  });

  it('keeps normalization scales at 0.1 precision', () => {
    expect(sensorStream.setMaxScale('dev-1', 'sphincterPressure', 80.4)).toBe(80.4);
    expect(sensorStream.getMaxScale('dev-1', 'sphincterPressure')).toBe(80.4);
  });

  it('can reset a single device without wiping other devices', () => {
    sensorStream.recordReading({
      deviceId: 'dev-1',
      kind: 'sphincterPressure',
      value: 40,
      source: 'device',
    });
    sensorStream.recordReading({
      deviceId: 'dev-2',
      kind: 'sphincterPressure',
      value: 72,
      source: 'device',
    });

    const result = sensorStream.reset('dev-1');
    const snapshot = sensorStream.getSnapshot();

    expect(result.deviceId).toBe('dev-1');
    expect(snapshot.devices.map((item) => item.deviceId)).toEqual(['dev-2']);
    expect(snapshot.events.every((event) => event.deviceId !== 'dev-1')).toBe(true);
  });

  it('keeps new events unconsumed after the event buffer trims old readings', () => {
    for (let i = 0; i < sensorStream.MAX_RECENT_EVENTS; i += 1) {
      sensorStream.recordReading({
        deviceId: 'dev-1',
        kind: 'sphincterPressure',
        value: i * 10,
        source: 'device',
      });
    }
    sensorStream.markAllConsumed();

    sensorStream.recordReading({
      deviceId: 'dev-1',
      kind: 'sphincterPressure',
      value: sensorStream.MAX_RECENT_EVENTS * 10,
      source: 'device',
    });

    const unconsumed = sensorStream.getUnconsumedEvents({ deviceId: 'dev-1' });
    expect(unconsumed).toHaveLength(1);
    expect(unconsumed[0]).toMatchObject({
      deviceId: 'dev-1',
      kind: 'sphincterPressure',
      value: sensorStream.MAX_RECENT_EVENTS * 10,
    });
  });

  it('releases simulator holds when all sensor state is reset', () => {
    sensorStream.holdSimValue('dev-1', 'sphincterPressure', 88, 20000);

    sensorStream.reset();
    sensorStream.recordReading({
      deviceId: 'dev-1',
      kind: 'sphincterPressure',
      value: 14,
      source: 'device',
    });

    expect(sensorStream.getDeviceSnapshot('dev-1').sphincterPressure).toBe(14);
  });

  it('keeps trusted physical readings visible to safety and AI while a simulator hold owns the display', () => {
    const trustedReadings = [];
    const off = sensorStream.onTrustedReading((reading) => trustedReadings.push(reading));
    sensorStream.holdSimValue('dev-1', 'sphincterPressure', 88, 20000);

    sensorStream.recordReading({
      deviceId: 'dev-1',
      kind: 'sphincterPressure',
      value: 95,
      source: 'device',
      trusted: true,
    });

    expect(sensorStream.getDeviceSnapshot('dev-1').sphincterPressure).toBe(88);
    expect(sensorStream.getTrustedDeviceSnapshot('dev-1').sphincterPressure).toBe(95);
    expect(sensorStream.getNormalizedTrustedSnapshot().devices).toEqual([
      expect.objectContaining({
        deviceId: 'dev-1',
        rawSphincterPressure: 95,
        sphincterPressure: 100,
        trusted: true,
      }),
    ]);
    expect(trustedReadings).toHaveLength(1);
    expect(trustedReadings[0]).toMatchObject({ source: 'device', trusted: true, value: 95 });
    off();
  });

  it('never upgrades a caller label into a trusted device sample', () => {
    const trustedReadings = [];
    const off = sensorStream.onTrustedReading((reading) => trustedReadings.push(reading));

    sensorStream.recordReading({
      deviceId: 'dev-1',
      kind: 'tiptoePressure',
      value: 77,
      source: 'device',
      trusted: false,
    });

    expect(trustedReadings).toHaveLength(0);
    expect(sensorStream.getTrustedSnapshot().devices).toHaveLength(0);
    expect(sensorStream.getDeviceSnapshot('dev-1').tiptoePressure).toBe(77);
    off();
  });
});
