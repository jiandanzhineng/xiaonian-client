jest.mock('fs', () => ({
  existsSync: jest.fn(() => false),
  mkdirSync: jest.fn(),
  readFileSync: jest.fn(() => ''),
  writeFileSync: jest.fn(),
  appendFileSync: jest.fn(),
}));

jest.mock('../services/deviceService', () => ({
  listDevicesForApi: jest.fn(() => [
    { id: 'dev-1', connected: true, data: { transport: 'mqtt' } },
  ]),
  invokeDeviceCapability: jest.fn(() => ({ ok: true, transport: 'mqtt' })),
  executeDeviceOperation: jest.fn(() => ({ success: true, transport: 'mqtt', deliveryCount: 1 })),
  deviceHasCapabilities: jest.fn(() => true),
  getDeviceDataReportCursor: jest.fn(() => 0),
  waitForDeviceState: jest.fn(async (deviceId, expected) => ({
    deviceId,
    sequence: 1,
    receivedAt: Date.now(),
    expected,
    observed: { ...expected },
  })),
  readBackDeviceState: jest.fn(async (deviceId, expected) => ({
    deviceId,
    sequence: 1,
    receivedAt: Date.now(),
    expected,
    observed: { ...expected },
    readback: { deliveryCount: Object.keys(expected).length },
  })),
}));

jest.mock('../services/virtualDeviceService', () => ({
  interceptCommand: jest.fn(),
}));

jest.mock('../services/playRegistryService', () => ({
  PLAY_DEFINITIONS: {},
  getPlay: jest.fn(() => null),
}));

jest.mock('../services/logService', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

jest.mock('../services/safetyService', () => ({
  getConfig: jest.fn(() => ({ enabled: false, capability: 'strength', cooldownMs: 3000 })),
  checkCooldown: jest.fn(() => ({ allowed: true, remainingMs: 0 })),
  clamp: jest.fn((value, durationMs) => ({
    voltage: value,
    durationMs,
    clamped: false,
    reason: 'ok',
  })),
  recordAudit: jest.fn(),
  setLastTriggerAt: jest.fn(),
}));

const deviceSpiritService = require('../services/deviceSpiritService');
const deviceService = require('../services/deviceService');
const safetyService = require('../services/safetyService');
const fs = require('fs');

describe('deviceSpiritService AI safety behavior', () => {
  let emergencyCalls = [];
  let releaseEmergencyHook = null;
  let localControlAuditContent = '';

  beforeEach(() => {
    jest.clearAllMocks();
    localControlAuditContent = '';
    fs.existsSync.mockImplementation((file) => (
      String(file || '').includes('device-spirit-audit.json')
        ? !!localControlAuditContent
        : false
    ));
    fs.readFileSync.mockImplementation((file) => (
      String(file || '').includes('device-spirit-audit.json')
        ? localControlAuditContent
        : ''
    ));
    fs.writeFileSync.mockImplementation((file, content) => {
      if (String(file || '').includes('device-spirit-audit.json')) {
        localControlAuditContent = String(content || '');
      }
    });
    emergencyCalls = [];
    if (releaseEmergencyHook) {
      releaseEmergencyHook();
      releaseEmergencyHook = null;
    }
    releaseEmergencyHook = deviceSpiritService.onEmergencyStop((options) => {
      emergencyCalls.push(options || {});
    });
    safetyService.getConfig.mockReturnValue({ enabled: false, capability: 'strength', cooldownMs: 3000 });
    safetyService.checkCooldown.mockReturnValue({ allowed: true, remainingMs: 0 });
    safetyService.clamp.mockImplementation((value, durationMs) => ({
      voltage: value,
      durationMs,
      clamped: false,
      reason: 'ok',
    }));
    deviceService.listDevicesForApi.mockReturnValue([
      { id: 'dev-1', connected: true, data: { transport: 'mqtt' } },
    ]);
    deviceService.invokeDeviceCapability.mockReturnValue({ ok: true, transport: 'mqtt' });
    deviceService.executeDeviceOperation.mockReturnValue({ success: true, transport: 'mqtt', deliveryCount: 1 });
    deviceService.deviceHasCapabilities.mockReturnValue(true);
    deviceService.getDeviceDataReportCursor.mockReturnValue(0);
    deviceService.waitForDeviceState.mockImplementation(async (deviceId, expected) => ({
      deviceId,
      sequence: 1,
      receivedAt: Date.now(),
      expected,
      observed: { ...expected },
    }));
    deviceService.readBackDeviceState.mockImplementation(async (deviceId, expected) => ({
      deviceId,
      sequence: 1,
      receivedAt: Date.now(),
      expected,
      observed: { ...expected },
      readback: { deliveryCount: Object.keys(expected).length },
    }));
  });

  afterEach(() => {
    if (releaseEmergencyHook) {
      releaseEmergencyHook();
      releaseEmergencyHook = null;
    }
  });

  function readLocalControlAuditEntries() {
    const parsed = JSON.parse(localControlAuditContent || '{"entries":[]}');
    return Array.isArray(parsed?.entries) ? parsed.entries : [];
  }

  it('enforces cooldown for AI pulses even when safety enabled is false', async () => {
    safetyService.checkCooldown.mockReturnValue({ allowed: false, remainingMs: 1200 });

    await expect(
      deviceSpiritService.runTestPulse({
        source: 'ai',
        capability: 'strength',
        value: 120,
        durationMs: 500,
      }),
    ).rejects.toMatchObject({
      code: 'SAFETY_COOLDOWN',
      remainingMs: 1200,
    });

    expect(deviceService.invokeDeviceCapability).not.toHaveBeenCalled();
    expect(safetyService.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'cooldown-block',
      capability: 'strength',
      status: 'cooldown',
    }));
  });

  it('records AI audit entries against the actual requested capability', async () => {
    await deviceSpiritService.runTestPulse({
      source: 'ai',
      capability: 'shock',
      value: 128,
      durationMs: 600,
      sustain: true,
    });

    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledWith('dev-1', 'shock', 'start', expect.objectContaining({
      voltage: expect.any(Number),
    }));
    expect(safetyService.setLastTriggerAt).toHaveBeenCalledTimes(1);
    expect(safetyService.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'set',
      capability: 'shock',
      status: 'ok',
    }));
  });

  it('records pulse route and sustained source in command telemetry', async () => {
    await deviceSpiritService.runTestPulse({
      source: 'system',
      capability: 'strength',
      value: 64,
      durationMs: 1400,
      sustain: true,
      route: 'game',
    });

    const writtenPayloads = fs.writeFileSync.mock.calls.map((call) => String(call[1] || ''));
    expect(writtenPayloads.some((body) => body.includes('本地玩法引擎持续保持'))).toBe(true);
    expect(writtenPayloads.some((body) => body.includes('"route": "game"'))).toBe(true);
    expect(writtenPayloads.some((body) => body.includes('"sustain": true'))).toBe(true);
  });

  it('summarizes legacy unrouted system output as an unknown sustained source', () => {
    const now = Date.now();
    const commands = Array.from({ length: 5 }, (_, idx) => ({
      id: `legacy-${idx}`,
      timestamp: new Date(now - idx * 900).toISOString(),
      source: 'system',
      deviceId: 'dev-1',
      action: 'strength.set',
      params: {
        value: 20,
        durationMs: 1400,
        requestedVoltage: 8,
        requestedDurationMs: 1400,
        clampReason: 'ok',
      },
      transport: 'mqtt',
      status: 'ok',
      note: '低风险试运行',
    }));

    expect(deviceSpiritService.summarizeCommands(commands)).toMatchObject({
      total: 5,
      ok: 5,
      fail: 0,
      successRate: 100,
      latestRoute: 'legacy-unrouted-system',
      latestRouteLabel: '未知持续源',
      legacyBurst: true,
      routes: {
        'legacy-unrouted-system': 5,
      },
    });
  });

  it('summarizes local play stop commands as game route instead of manual tests', () => {
    const commands = [{
      id: 'play-stop',
      timestamp: new Date().toISOString(),
      source: 'system',
      deviceId: 'dev-1',
      action: 'strength.stop',
      params: {},
      transport: 'mqtt',
      status: 'ok',
      note: '玩法寸止·空拍',
    }];

    expect(deviceSpiritService.summarizeCommands(commands)).toMatchObject({
      latestRoute: 'game',
      latestRouteLabel: '玩法引擎',
      routes: { game: 1 },
    });
  });

  it('rejects AI pulses when every real capability dispatch fails', async () => {
    deviceService.invokeDeviceCapability.mockImplementation(() => {
      throw new Error('设备类型不支持 strength');
    });

    await expect(
      deviceSpiritService.runTestPulse({
        source: 'ai',
        capability: 'strength',
        value: 128,
        durationMs: 600,
        sustain: true,
      }),
    ).rejects.toMatchObject({
      code: 'DEVICE_CAPABILITY_DISPATCH_FAILED',
      status: 502,
      deviceId: 'dev-1',
    });

    expect(safetyService.setLastTriggerAt).not.toHaveBeenCalled();
    expect(safetyService.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'set',
      capability: 'strength',
      status: 'rejected',
    }));
  });

  it('does not accept MQTT queueing as success when the device never reports the target value', async () => {
    const timeoutError = Object.assign(new Error('设备未回报目标状态'), {
      code: 'DEVICE_STATE_ACK_TIMEOUT',
      status: 504,
      expected: { power: 64 },
      observed: { power: 0 },
    });
    deviceService.waitForDeviceState.mockRejectedValue(timeoutError);

    await expect(deviceSpiritService.runTestPulse({
      source: 'ai',
      deviceId: 'dev-1',
      capability: 'strength',
      value: 64,
      durationMs: 200,
      sustain: true,
    })).rejects.toMatchObject({
      code: 'DEVICE_STATE_ACK_TIMEOUT',
      status: 504,
      deviceId: 'dev-1',
    });

    expect(readLocalControlAuditEntries()).toEqual([]);
    expect(safetyService.setLastTriggerAt).not.toHaveBeenCalled();
    expect(safetyService.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'set',
      status: 'rejected',
      note: '未收到设备应用目标值的回报',
    }));
  });

  it('uses correlated active readback for CUNZHI01 output confirmation', async () => {
    deviceService.listDevicesForApi.mockReturnValue([
      { id: 'dev-1', type: 'CUNZHI01', connected: true, data: { transport: 'mqtt' } },
    ]);

    await deviceSpiritService.runTestPulse({
      source: 'ai',
      deviceId: 'dev-1',
      capability: 'strength',
      value: 64,
      durationMs: 200,
      sustain: true,
    });

    expect(deviceService.readBackDeviceState).toHaveBeenCalledWith('dev-1', { power: 64 }, {
      afterSequence: 0,
      timeoutMs: 1800,
      settleMs: undefined,
    });
    expect(deviceService.waitForDeviceState).not.toHaveBeenCalled();
  });

  it('does not fall back to another online device when an explicit deviceId is missing', async () => {
    deviceService.listDevicesForApi.mockReturnValue([
      { id: 'dev-1', connected: true, data: { transport: 'mqtt' } },
      { id: 'dev-2', connected: true, data: { transport: 'mqtt' } },
    ]);

    await expect(
      deviceSpiritService.runTestPulse({
        source: 'manual',
        deviceId: 'missing-dev',
        capability: 'strength',
        value: 96,
        durationMs: 400,
      }),
    ).rejects.toMatchObject({
      code: 'DEVICE_NOT_FOUND',
      status: 404,
    });

    expect(deviceService.invokeDeviceCapability).not.toHaveBeenCalled();
  });

  it('treats stopOutput on a missing explicit device as noop instead of stopping another device', async () => {
    deviceService.listDevicesForApi.mockReturnValue([
      { id: 'dev-1', connected: true, data: { transport: 'mqtt' } },
      { id: 'dev-2', connected: true, data: { transport: 'mqtt' } },
    ]);

    const result = await deviceSpiritService.stopOutput({
      source: 'manual',
      deviceId: 'missing-dev',
      recordAudit: true,
    });

    expect(result).toMatchObject({
      ok: true,
      deviceId: 'missing-dev',
      transport: 'noop',
    });
    expect(deviceService.invokeDeviceCapability).not.toHaveBeenCalled();
    expect(safetyService.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'stop',
      deviceId: 'missing-dev',
      status: 'ok',
    }));
  });

  it('records local pulse and automatic stop evidence for low-risk verification', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-07-25T12:00:00.000Z'));

    await deviceSpiritService.runTestPulse({
      source: 'manual',
      deviceId: 'dev-1',
      capability: 'strength',
      value: 64,
      durationMs: 200,
    });

    expect(readLocalControlAuditEntries().map((entry) => entry.action)).toEqual(['pulse']);

    await jest.advanceTimersByTimeAsync(200);

    expect(readLocalControlAuditEntries().map((entry) => entry.action)).toEqual(['pulse', 'stop']);
    expect(deviceSpiritService.hasFreshLocalControlAuditPair('dev-1', 10 * 60 * 1000)).toBe(true);
    jest.useRealTimers();
  });

  it('records stop evidence when a user-facing stop succeeds', async () => {
    await deviceSpiritService.stopOutput({
      source: 'manual',
      deviceId: 'dev-1',
      capability: 'strength',
    });

    expect(readLocalControlAuditEntries()).toEqual([
      expect.objectContaining({
        action: 'stop',
        deviceId: 'dev-1',
        source: 'user-stop',
      }),
    ]);
    expect(deviceSpiritService.hasFreshUserStopAudit('dev-1', 10 * 60 * 1000)).toBe(true);
  });

  it('retries one atomic CUNZHI01 all-channel stop when the first report never reaches zero', async () => {
    deviceService.listDevicesForApi.mockReturnValue([
      { id: 'dev-1', type: 'CUNZHI01', connected: true, data: { transport: 'mqtt' } },
    ]);
    deviceService.getDeviceDataReportCursor
      .mockReturnValueOnce(20)
      .mockReturnValueOnce(21);
    deviceService.readBackDeviceState
      .mockRejectedValueOnce(Object.assign(new Error('首条停止未确认'), {
        code: 'DEVICE_STATE_ACK_TIMEOUT',
        status: 504,
        expected: { game_mode: 0, shock: 0, voltage: 0, power: 0 },
        observed: { game_mode: 0, shock: 0, voltage: 0, power: 5 },
      }))
      .mockResolvedValueOnce({
        deviceId: 'dev-1',
        sequence: 22,
        receivedAt: Date.now(),
        expected: { game_mode: 0, shock: 0, voltage: 0, power: 0 },
        observed: { game_mode: 0, shock: 0, voltage: 0, power: 0 },
      });

    const result = await deviceSpiritService.stopOutput({
      source: 'system',
      deviceId: 'dev-1',
      capability: 'strength',
      recordLocalEvidence: true,
      ackTimeoutMs: 1000,
    });

    expect(deviceService.executeDeviceOperation).toHaveBeenCalledTimes(2);
    expect(deviceService.executeDeviceOperation).toHaveBeenNthCalledWith(1, 'dev-1', 'stop', {});
    expect(deviceService.executeDeviceOperation).toHaveBeenNthCalledWith(2, 'dev-1', 'stop', {});
    expect(deviceService.invokeDeviceCapability).not.toHaveBeenCalled();
    expect(deviceService.readBackDeviceState).toHaveBeenNthCalledWith(1, 'dev-1', {
      game_mode: 0,
      shock: 0,
      voltage: 0,
      power: 0,
    }, expect.objectContaining({ afterSequence: 20, timeoutMs: 500, settleMs: 160 }));
    expect(deviceService.readBackDeviceState).toHaveBeenNthCalledWith(2, 'dev-1', {
      game_mode: 0,
      shock: 0,
      voltage: 0,
      power: 0,
    }, expect.objectContaining({ afterSequence: 21, timeoutMs: 500, settleMs: 160 }));
    expect(deviceService.waitForDeviceState).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      ok: true,
      atomic: true,
      expectedState: { game_mode: 0, shock: 0, voltage: 0, power: 0 },
      applied: { sequence: 22, observed: { game_mode: 0, shock: 0, voltage: 0, power: 0 } },
    });
    expect(result.attempts).toHaveLength(2);
    expect(readLocalControlAuditEntries()).toEqual([
      expect.objectContaining({ action: 'stop', source: 'auto-stop' }),
    ]);
  });

  it('does not record stop evidence or reset cooldown until the device reports zero', async () => {
    const timeoutError = Object.assign(new Error('设备归零状态未确认'), {
      code: 'DEVICE_STATE_ACK_TIMEOUT',
      status: 504,
      expected: { power: 0 },
      observed: { power: 8 },
    });
    deviceService.waitForDeviceState.mockRejectedValue(timeoutError);

    await expect(deviceSpiritService.stopOutput({
      source: 'manual',
      deviceId: 'dev-1',
      capability: 'strength',
      recordAudit: true,
    })).rejects.toMatchObject({
      code: 'DEVICE_STATE_ACK_TIMEOUT',
      status: 504,
    });

    expect(readLocalControlAuditEntries()).toEqual([]);
    expect(safetyService.setLastTriggerAt).not.toHaveBeenCalled();
    expect(safetyService.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'stop',
      status: 'failed',
    }));
  });

  it('does not run emergency hooks for internal system stopOutput calls', async () => {
    await deviceSpiritService.stopOutput({
      source: 'system',
      deviceId: 'dev-1',
      capability: 'strength',
      recordAudit: false,
      note: '玩法寸止·空拍',
    });

    expect(emergencyCalls).toEqual([]);
    expect(deviceService.invokeDeviceCapability).toHaveBeenCalledWith('dev-1', 'strength', 'stop', {});
  });

  it('keeps ordinary chat defaults on sustained strength instead of local trigger matching', () => {
    const character = deviceSpiritService.buildCharacterBlock();
    expect(character.rules.join('\n')).toContain('普通对话里由你临场设计节奏');
    expect(character.rules.join('\n')).not.toContain('匹配到就立刻 set_output');

    const normalized = deviceSpiritService.normalizeCustomPlays([{
      id: 'custom-free-director',
      title: '自由导演',
      triggerWords: ['自由'],
      deviceMap: {},
    }]);

    expect(normalized[0].deviceMap.capability).toBe('strength');
  });

  it('keeps built-in play ids while cleaning narrative play text', () => {
    const normalized = deviceSpiritService.normalizePlays([{
      id: 'pressure-edging',
      title: '皮圈寸止',
      triggerWords: ['嗡嗡', '临界'],
      deviceMap: { capability: 'strength' },
    }]);

    expect(normalized[0].id).toBe('pressure-edging');
    expect(normalized[0].id).not.toContain('custom-');
    expect(normalized[0].title).not.toContain('皮圈');
    expect(normalized[0].triggerWords.join('\n')).not.toContain('嗡');
  });

  it('defaults proposed reusable plays to strength unless shock is explicit', async () => {
    const proposed = await deviceSpiritService.proposeCustomPlay({
      name: '临场节奏',
      triggerWords: ['临场'],
    });

    expect(proposed.deviceMap.capability).toBe('strength');

    const explicitShock = await deviceSpiritService.proposeCustomPlay({
      name: '短促电感',
      triggerWords: ['短促'],
      capability: 'shock',
    });

    expect(explicitShock.deviceMap.capability).toBe('shock');
  });

  // 攻击性用例：模型给出残缺/非法意图时必须零输出。
  // 缺陷机制是 clampNumber(value, 1, 255, 10)——非有限数落到 fallback 10，
  // 0/负数被 Math.max(1,...) 抬到 1，两者都会变成真实物理输出。
  describe('rejects incomplete AI output intents instead of guessing a strength', () => {
    const rejected = [
      ['missing value (truncated tool JSON)', {}, 'SPIRIT_AI_INTENT_MISSING'],
      ['explicit null value', { value: null }, 'SPIRIT_AI_INTENT_MISSING'],
      ['empty string value', { value: '' }, 'SPIRIT_AI_INTENT_MISSING'],
      ['non-numeric value', { value: 'abc' }, 'SPIRIT_AI_INTENT_INVALID'],
      ['NaN value', { value: NaN }, 'SPIRIT_AI_INTENT_INVALID'],
      ['boolean value', { value: true }, 'SPIRIT_AI_INTENT_INVALID'],
      ['array value', { value: [] }, 'SPIRIT_AI_INTENT_INVALID'],
      ['object value', { value: {} }, 'SPIRIT_AI_INTENT_INVALID'],
      ['explicit zero', { value: 0 }, 'SPIRIT_AI_INTENT_ZERO'],
      ['zero as string', { value: '0' }, 'SPIRIT_AI_INTENT_ZERO'],
      ['negative value', { value: -5 }, 'SPIRIT_AI_INTENT_NEGATIVE'],
      ['over-range value', { value: 999 }, 'SPIRIT_AI_INTENT_OUT_OF_RANGE'],
      ['explicit zero duration', { value: 100, durationMs: 0 }, 'SPIRIT_AI_INTENT_INVALID'],
      ['negative duration', { value: 100, durationMs: -1 }, 'SPIRIT_AI_INTENT_INVALID'],
      ['non-numeric duration', { value: 100, durationMs: 'soon' }, 'SPIRIT_AI_INTENT_INVALID'],
    ];

    it.each(rejected)('rejects %s with no device dispatch', async (_label, args, code) => {
      await expect(
        deviceSpiritService.runTestPulse({ source: 'ai', capability: 'strength', ...args }),
      ).rejects.toMatchObject({ code });

      // 最关键的一条断言：拒绝必须发生在任何设备下发之前。
      expect(deviceService.invokeDeviceCapability).not.toHaveBeenCalled();
      expect(deviceService.executeDeviceOperation).not.toHaveBeenCalled();
      expect(safetyService.recordAudit).toHaveBeenCalledWith(expect.objectContaining({
        action: 'intent-reject',
        status: 'rejected',
        clampReason: code,
      }));
    });

    it('still accepts a complete legal AI intent', async () => {
      const result = await deviceSpiritService.runTestPulse({
        source: 'ai',
        capability: 'strength',
        value: 100,
        durationMs: 500,
      });
      expect(result.ok).toBe(true);
      expect(deviceService.invokeDeviceCapability).toHaveBeenCalled();
    });

    // 手动路径的既有 fallback 行为不受影响：用户点了按钮就该有输出。
    it('keeps the manual fallback behaviour untouched', async () => {
      const result = await deviceSpiritService.runTestPulse({
        source: 'manual',
        capability: 'strength',
      });
      expect(result.ok).toBe(true);
      expect(deviceService.invokeDeviceCapability).toHaveBeenCalled();
    });
  });
});
