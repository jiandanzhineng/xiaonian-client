jest.mock('../utils/logger', () => ({
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
}));

jest.mock('../utils/http', () => ({
  sendError: jest.fn(),
}));

jest.mock('../services/onboardingService', () => ({
  getOnboardingSummary: jest.fn(),
}));

jest.mock('../services/deviceSpiritService', () => ({
  runTestPulse: jest.fn(),
  stopOutput: jest.fn(),
  onEmergencyStop: jest.fn(() => {}),
}));

jest.mock('../services/playRegistryService', () => ({
  PLAY_DEFINITIONS: {},
  getPlay: jest.fn(() => null),
  listPlays: jest.fn(() => []),
  applyOverrides: jest.fn((plays) => plays),
  getPlayParamsDefaults: jest.fn(() => ({})),
}));

jest.mock('../services/safetyService', () => ({
  getConfig: jest.fn(() => ({
    strengthMax: 50,
    voltageMax: 50,
    shockMax: 30,
  })),
}));

jest.mock('../services/playDriverService', () => ({
  isRunning: jest.fn(() => false),
  applyIntent: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  haltAll: jest.fn(),
}));

jest.mock('../services/reportingService', () => ({
  beginLiveMonitoring: jest.fn(),
  endLiveMonitoring: jest.fn(),
}));

const chat = require('../routes/chat');
const onboardingService = require('../services/onboardingService');
const deviceSpiritService = require('../services/deviceSpiritService');
const reportingService = require('../services/reportingService');

describe('chat director fallback device targeting', () => {
  afterEach(() => {
    chat.__test.clearAllDirector();
    jest.clearAllMocks();
  });

  it('resolves the exact hinted device instead of another connected device', () => {
    expect(
      chat.__test.resolveDirectorFallbackDeviceId(
        [
          { id: 'dev-b', connected: true },
          { id: 'dev-a', connected: false },
        ],
        'dev-a',
      ),
    ).toBe('dev-a');

    expect(
      chat.__test.resolveDirectorFallbackDeviceId(
        [{ id: 'dev-b', connected: true }],
        'missing-dev',
      ),
    ).toBe('');
  });

  it('parses fine-grained percentage strength from director narration', () => {
    expect(chat.__test.parseDirectorStrength('先收紧到 30.12345%，再看你反应。')).toBe(30.12345);
    expect(chat.__test.parseDirectorStrength('慢慢推到 100.00001%')).toBeNull();
  });

  // 反向输出安全回归：旧实现只做正向关键词匹配，「我停下，不再加重」曾被解析成 78%
  // 并经 runTestPulse 真实下发到设备——AI 说停、真机反而加重。否定语义必须让语义档失效。
  describe('negated narration must never yield a non-zero output', () => {
    const mustBeNull = [
      '我不会加重的，放心',
      '这次不狠狠来了',
      '别用力',
      '没有收紧',
      '不是拉满',
      '我不打算收紧',
      '没在用力',
      '今天天气不错',
    ];
    it.each(mustBeNull)('yields no target for %p', (text) => {
      expect(chat.__test.parseDirectorStrengthTarget(text)).toBeNull();
    });

    // 归零语义优先于否定：宁可多停一次，不可漏停。
    const mustBeZero = ['我停下，不再加重', '松开', '算了，不玩了', '0%'];
    it.each(mustBeZero)('yields zero for %p', (text) => {
      expect(chat.__test.parseDirectorStrength(text)).toBe(0);
    });

    // 正向档位不能被否定检测误伤。
    it('keeps positive semantic and explicit numeric targets intact', () => {
      expect(chat.__test.parseDirectorStrength('狠狠加重')).toBe(78);
      expect(chat.__test.parseDirectorStrength('拉满')).toBe(92);
      expect(chat.__test.parseDirectorStrength('收紧')).toBe(55);
      expect(chat.__test.parseDirectorStrength('轻轻碰一下')).toBe(22);
      // 显式数字即便句中带否定也按字面钳制执行。
      expect(chat.__test.parseDirectorStrength('不要超过 20%')).toBe(20);
    });
  });

  it('parses raw 0-255 strength values without the old 0-50 scaling', () => {
    expect(chat.__test.parseDirectorStrengthTarget('把强度 120 保持住。')).toEqual({
      kind: 'value',
      value: 120,
    });
    expect(chat.__test.parseDirectorStrength('把强度 120 保持住。')).toBe(47.05882);
    expect(chat.__test.parseDirectorStrengthTarget('推到 120 档。')).toEqual({
      kind: 'value',
      value: 120,
    });
  });

  it('does not emit fake output when the hinted device pulse fails', async () => {
    onboardingService.getOnboardingSummary.mockResolvedValue({
      devices: [
        { id: 'dev-b', connected: true },
        { id: 'dev-a', connected: false },
      ],
    });
    deviceSpiritService.runTestPulse.mockRejectedValue(new Error('DEVICE_OFFLINE'));

    const outputs = [];
    const off = chat.__test.onOutput((payload) => outputs.push(payload));
    const result = await chat.__test.directorFallbackApply('收紧到 30%', 'setup', 'dev-a');
    off();

    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'dev-a',
      capability: 'strength',
      sustain: true,
    }));
    expect(outputs).toEqual([]);
    expect(result).toMatchObject({
      ok: false,
      pct: 30,
      deviceId: 'dev-a',
      error: 'DEVICE_OFFLINE',
    });
  });

  it('skips fallback entirely when the hinted device is absent from the current summary', async () => {
    onboardingService.getOnboardingSummary.mockResolvedValue({
      devices: [{ id: 'dev-b', connected: true }],
    });

    const outputs = [];
    const off = chat.__test.onOutput((payload) => outputs.push(payload));
    const result = await chat.__test.directorFallbackApply('推到 40%', 'setup', 'dev-a');
    off();

    expect(deviceSpiritService.runTestPulse).not.toHaveBeenCalled();
    expect(outputs).toEqual([]);
    expect(result).toMatchObject({
      pct: 40,
      skipped: 'no-online-device',
    });
  });

  it('applies raw 0-255 director fallback values directly before safety clamp', async () => {
    onboardingService.getOnboardingSummary.mockResolvedValue({
      devices: [{ id: 'dev-a', connected: true }],
    });
    deviceSpiritService.runTestPulse.mockResolvedValue({
      ok: true,
      deviceId: 'dev-a',
      value: 120,
      durationMs: 1200,
    });

    const result = await chat.__test.directorFallbackApply('把强度 120 保持住。', 'setup', 'dev-a');

    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'dev-a',
      capability: 'strength',
      value: 120,
      source: 'ai',
      sustain: true,
    }));
    expect(result).toMatchObject({
      ok: true,
      pct: 47.05882,
      value: 120,
      deviceId: 'dev-a',
    });
  });

  it('does not emit fake shock output when the shock pulse fails', async () => {
    deviceSpiritService.runTestPulse.mockRejectedValue(new Error('SHOCK_FAIL'));

    const outputs = [];
    const off = chat.__test.onOutput((payload) => outputs.push(payload));
    await expect(
      chat.__test.executeDeviceSpiritTool(
        'set_output',
        { capability: 'shock', value: 96, durationMs: 500 },
        [{ id: 'dev-a', connected: true }],
        'setup',
        'dev-a',
      ),
    ).rejects.toThrow('SHOCK_FAIL');
    off();

    expect(outputs).toEqual([]);
  });

  it('waits for shock auto-stop and reports the applied and confirmed-zero states in order', async () => {
    deviceSpiritService.runTestPulse.mockImplementationOnce(async (options) => {
      options.onApplied({ ok: true, deviceId: 'dev-a', value: 48, durationMs: 300 });
      return { ok: true, deviceId: 'dev-a', value: 48, durationMs: 300, completion: { ok: true } };
    });

    const outputs = [];
    const off = chat.__test.onOutput((payload) => outputs.push(payload));
    const result = await chat.__test.executeDeviceSpiritTool(
      'set_output',
      { capability: 'shock', value: 48, durationMs: 300 },
      [{ id: 'dev-a', connected: true }],
      'setup',
      'dev-a',
    );
    off();

    expect(result).toMatchObject({ ok: true, completion: { ok: true } });
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      capability: 'shock',
      sustain: false,
      waitForCompletion: true,
      onApplied: expect.any(Function),
    }));
    expect(outputs.map((payload) => payload.value)).toEqual([48, 0]);
  });

  it('does not broadcast a director stop when the device never confirms zero', async () => {
    onboardingService.getOnboardingSummary.mockResolvedValue({
      devices: [{ id: 'dev-a', connected: true }],
    });
    deviceSpiritService.stopOutput.mockRejectedValueOnce(Object.assign(new Error('归零未确认'), {
      code: 'DEVICE_STATE_ACK_TIMEOUT',
    }));

    const outputs = [];
    const off = chat.__test.onOutput((payload) => outputs.push(payload));
    const result = await chat.__test.directorFallbackApply('松开', 'setup', 'dev-a');
    off();

    expect(result).toMatchObject({
      ok: false,
      stopped: false,
      code: 'DEVICE_STATE_ACK_TIMEOUT',
    });
    expect(outputs).toEqual([]);
  });

  it('does not emit fake strength output when the sustained pulse reports failure', async () => {
    deviceSpiritService.runTestPulse.mockResolvedValue({
      ok: false,
      error: { code: 'DISPATCH_FAIL', message: 'dispatch failed' },
    });

    const outputs = [];
    const off = chat.__test.onOutput((payload) => outputs.push(payload));
    await expect(
      chat.__test.executeDeviceSpiritTool(
        'set_output',
        { capability: 'strength', value: 96, durationMs: 1200 },
        [{ id: 'dev-a', connected: true }],
        'setup',
        'dev-a',
      ),
    ).rejects.toThrow('dispatch failed');
    off();

    expect(outputs).toEqual([]);
  });

  it('defaults missing set_output capability to sustained strength director control', async () => {
    deviceSpiritService.runTestPulse.mockResolvedValue({
      ok: true,
      deviceId: 'dev-a',
      value: 88,
      durationMs: 1500,
    });

    const result = await chat.__test.executeDeviceSpiritTool(
      'set_output',
      { value: 88, durationMs: 1500 },
      [{ id: 'dev-a', connected: true }],
      'setup',
      'dev-a',
    );

    expect(result).toMatchObject({
      ok: true,
      route: 'director',
      sustained: true,
    });
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'dev-a',
      capability: 'strength',
      value: 88,
      durationMs: 1500,
      source: 'ai',
      sustain: true,
    }));
  });

  it('accepts a director strength value even when capability and duration are omitted', async () => {
    deviceSpiritService.runTestPulse.mockResolvedValue({
      ok: true,
      deviceId: 'dev-a',
      value: 66,
      durationMs: 200,
    });

    const result = await chat.__test.executeDeviceSpiritTool(
      'set_output',
      { value: 66 },
      [{ id: 'dev-a', connected: true }],
      'setup',
      'dev-a',
    );

    expect(result).toMatchObject({
      ok: true,
      route: 'director',
      sustained: true,
    });
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'dev-a',
      capability: 'strength',
      value: 66,
      source: 'ai',
      sustain: true,
    }));
  });

  it('clears director hold heartbeats and emits a stop update after idle auto-stop', async () => {
    jest.useFakeTimers();
    try {
      deviceSpiritService.runTestPulse.mockResolvedValue({
        ok: true,
        deviceId: 'dev-a',
        value: 72,
        durationMs: 1200,
      });

      const outputs = [];
      const off = chat.__test.onOutput((payload) => outputs.push(payload));

      await chat.__test.executeDeviceSpiritTool(
        'set_output',
        { capability: 'strength', value: 72, durationMs: 1200 },
        [{ id: 'dev-a', connected: true }],
        'setup',
        'dev-a',
      );

      jest.advanceTimersByTime(12000);
      await Promise.resolve();

      const stopEvents = outputs.filter((payload) => payload?.deviceId === 'dev-a' && payload?.route === 'stop' && payload?.value === 0);
      expect(stopEvents.length).toBeGreaterThan(0);
      expect(deviceSpiritService.stopOutput).toHaveBeenCalledWith(expect.objectContaining({
        deviceId: 'dev-a',
        source: 'ai',
        note: '导演模式兜底·久无指令自动停',
      }));

      const countAfterStop = outputs.length;
      jest.advanceTimersByTime(3000);
      await Promise.resolve();
      off();

      expect(outputs).toHaveLength(countAfterStop);
    } finally {
      jest.useRealTimers();
    }
  });

  it('refreshes sustained director strength by re-dispatching to the real device', async () => {
    jest.useFakeTimers();
    try {
      deviceSpiritService.runTestPulse.mockResolvedValue({
        ok: true,
        deviceId: 'dev-a',
        value: 72,
        durationMs: 1200,
      });

      await chat.__test.executeDeviceSpiritTool(
        'set_output',
        { capability: 'strength', value: 72, durationMs: 1200 },
        [{ id: 'dev-a', connected: true }],
        'setup',
        'dev-a',
      );

      expect(deviceSpiritService.runTestPulse).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(chat.__test.DIRECTOR_HOLD_REFRESH_MS + 10);
      await Promise.resolve();
      await Promise.resolve();

      expect(deviceSpiritService.runTestPulse).toHaveBeenCalledTimes(2);
      expect(deviceSpiritService.runTestPulse).toHaveBeenLastCalledWith(expect.objectContaining({
        deviceId: 'dev-a',
        capability: 'strength',
        value: 72,
        durationMs: chat.__test.DIRECTOR_HOLD_DURATION_MS,
        source: 'system',
        sustain: true,
      }));
    } finally {
      chat.__test.clearAllDirector();
      jest.useRealTimers();
    }
  });

  it('does not publish a stale hold refresh after director control is cleared', async () => {
    jest.useFakeTimers();
    try {
      let resolveRefresh;
      const refresh = new Promise((resolve) => { resolveRefresh = resolve; });
      deviceSpiritService.runTestPulse
        .mockResolvedValueOnce({ ok: true, deviceId: 'dev-a', value: 72, durationMs: 1200 })
        .mockImplementationOnce(() => refresh);

      const outputs = [];
      const off = chat.__test.onOutput((payload) => outputs.push(payload));
      await chat.__test.executeDeviceSpiritTool(
        'set_output',
        { capability: 'strength', value: 72, durationMs: 1200 },
        [{ id: 'dev-a', connected: true }],
        'setup',
        'dev-a',
      );
      const countBeforeRefresh = outputs.length;

      jest.advanceTimersByTime(chat.__test.DIRECTOR_HOLD_REFRESH_MS + 10);
      await Promise.resolve();
      expect(deviceSpiritService.runTestPulse).toHaveBeenCalledTimes(2);

      chat.__test.clearDirectorForDevice('dev-a');
      resolveRefresh({ ok: true, deviceId: 'dev-a', value: 72, durationMs: 1200 });
      await Promise.resolve();
      await Promise.resolve();
      off();

      expect(outputs).toHaveLength(countBeforeRefresh);
    } finally {
      chat.__test.clearAllDirector();
      jest.useRealTimers();
    }
  });

  // 剧情对话正在持续控制真机时，上报速率必须一直保持快档，不能等 latch 触发才提速。
  it('boosts device reporting while director hold is active and releases it on stop_output', async () => {
    deviceSpiritService.runTestPulse.mockResolvedValue({
      ok: true,
      deviceId: 'dev-a',
      value: 72,
      durationMs: 1200,
    });
    deviceSpiritService.stopOutput.mockResolvedValue({ ok: true, deviceId: 'dev-a' });

    await chat.__test.executeDeviceSpiritTool(
      'set_output',
      { capability: 'strength', value: 72, durationMs: 1200 },
      [{ id: 'dev-a', connected: true }],
      'setup',
      'dev-a',
    );

    expect(reportingService.beginLiveMonitoring).toHaveBeenCalledWith('dev-a');
    expect(reportingService.beginLiveMonitoring).toHaveBeenCalledTimes(1);
    expect(reportingService.endLiveMonitoring).not.toHaveBeenCalled();

    // 同一场对话里 AI 再调一次 set_output 刷新档位，不应重复叠加引用计数。
    await chat.__test.executeDeviceSpiritTool(
      'set_output',
      { capability: 'strength', value: 90, durationMs: 1200 },
      [{ id: 'dev-a', connected: true }],
      'setup',
      'dev-a',
    );
    expect(reportingService.beginLiveMonitoring).toHaveBeenCalledTimes(1);

    await chat.__test.executeDeviceSpiritTool(
      'stop_output',
      { capability: 'strength' },
      [{ id: 'dev-a', connected: true }],
      'setup',
      'dev-a',
    );

    expect(reportingService.endLiveMonitoring).toHaveBeenCalledWith('dev-a');
    expect(reportingService.endLiveMonitoring).toHaveBeenCalledTimes(1);
  });

  it('releases the reporting boost when director hold auto-stops from the idle watchdog', async () => {
    jest.useFakeTimers();
    try {
      deviceSpiritService.runTestPulse.mockResolvedValue({
        ok: true,
        deviceId: 'dev-a',
        value: 72,
        durationMs: 1200,
      });
      deviceSpiritService.stopOutput.mockResolvedValue({ ok: true, deviceId: 'dev-a' });

      await chat.__test.executeDeviceSpiritTool(
        'set_output',
        { capability: 'strength', value: 72, durationMs: 1200 },
        [{ id: 'dev-a', connected: true }],
        'setup',
        'dev-a',
      );
      expect(reportingService.beginLiveMonitoring).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(12000);
      await Promise.resolve();
      await Promise.resolve();

      expect(reportingService.endLiveMonitoring).toHaveBeenCalledWith('dev-a');
      expect(reportingService.endLiveMonitoring).toHaveBeenCalledTimes(1);
    } finally {
      chat.__test.clearAllDirector();
      jest.useRealTimers();
    }
  });

  it('releases the reporting boost when clearDirectorForDevice cleans up an active hold', async () => {
    deviceSpiritService.runTestPulse.mockResolvedValue({
      ok: true,
      deviceId: 'dev-a',
      value: 72,
      durationMs: 1200,
    });

    await chat.__test.executeDeviceSpiritTool(
      'set_output',
      { capability: 'strength', value: 72, durationMs: 1200 },
      [{ id: 'dev-a', connected: true }],
      'setup',
      'dev-a',
    );
    expect(reportingService.beginLiveMonitoring).toHaveBeenCalledTimes(1);

    chat.__test.clearDirectorForDevice('dev-a');

    expect(reportingService.endLiveMonitoring).toHaveBeenCalledWith('dev-a');
    expect(reportingService.endLiveMonitoring).toHaveBeenCalledTimes(1);
  });
});
