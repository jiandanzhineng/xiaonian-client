jest.mock('fs', () => ({
  existsSync: jest.fn(() => false),
  mkdirSync: jest.fn(),
  readFileSync: jest.fn(() => ''),
  writeFileSync: jest.fn(),
  unlinkSync: jest.fn(),
}));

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
  buildCharacterBlock: jest.fn(() => ({
    name: '小念',
    persona: '测试角色',
    style: '短句。',
    rules: ['保持角色。'],
  })),
  listResolvedPlays: jest.fn(() => [
    {
      id: 'pressure-edging',
      title: '气压寸止',
      triggerWords: ['握紧', '别松手'],
      summary: '按气压变化寸止',
      deviceMap: { capability: 'strength', intensityRange: [20, 60], durationRange: [400, 900] },
    },
  ]),
  runTestPulse: jest.fn(async (options = {}) => ({
    ok: true,
    deviceId: options.deviceId || 'dev-a',
    value: options.value || 40,
    durationMs: options.durationMs || 1200,
  })),
  stopOutput: jest.fn(async () => ({ ok: true })),
  recordCommand: jest.fn(),
  onEmergencyStop: jest.fn(() => () => {}),
}));

jest.mock('../services/playRegistryService', () => ({
  renderForPrompt: jest.fn((plays = []) => plays.map((p) => `- ${p.id} | ${p.title}`).join('\n')),
}));

jest.mock('../services/safetyService', () => ({
  getStatus: jest.fn(() => ({
    config: { strengthMax: 50, voltageMax: 50, shockMax: 30, durationMinMs: 200, durationMaxMs: 5000, cooldownMs: 3000 },
    cooldown: { allowed: true, remainingMs: 0 },
  })),
  getConfig: jest.fn(() => ({ strengthMax: 50, voltageMax: 50, shockMax: 30 })),
}));

jest.mock('../services/sensorStreamService', () => ({
  getNormalizedTrustedSnapshot: jest.fn(() => ({ devices: [] })),
  getNormalizedSnapshot: jest.fn(() => ({ devices: [] })),
  getSnapshot: jest.fn(() => ({ devices: [] })),
  getUnconsumedEvents: jest.fn(() => []),
  markAllConsumed: jest.fn(),
}));

jest.mock('../services/playDriverService', () => ({
  isRunning: jest.fn(() => false),
  applyIntent: jest.fn(),
  start: jest.fn(),
  stop: jest.fn(),
  haltAll: jest.fn(),
  getStatus: jest.fn(() => null),
  getCfg: jest.fn(() => null),
  onStart: jest.fn(() => () => {}),
  onPhase: jest.fn(() => () => {}),
  onTick: jest.fn(() => () => {}),
  onNarration: jest.fn(() => () => {}),
  onEnd: jest.fn(() => () => {}),
  onConfig: jest.fn(() => () => {}),
}));

const chat = require('../routes/chat');
const deviceSpiritService = require('../services/deviceSpiritService');
const playDriver = require('../services/playDriverService');
const sensorStream = require('../services/sensorStreamService');

const baseArgs = {
  character: { name: '小念', persona: '测试角色', style: '短句。', rules: ['保持角色。'] },
  deviceContext: '- dev-a (CUNZHI01) 在线',
  plays: deviceSpiritService.listResolvedPlays(),
  safety: { strengthMax: 50, voltageMax: 50, shockMax: 30, durationMinMs: 200, durationMaxMs: 5000, cooldownMs: 3000 },
};

describe('chat prompt control modes', () => {
  let oldFetch;

  beforeEach(() => {
    oldFetch = global.fetch;
    jest.clearAllMocks();
    playDriver.isRunning.mockReturnValue(false);
    sensorStream.getNormalizedTrustedSnapshot.mockReturnValue({ devices: [] });
    sensorStream.getUnconsumedEvents.mockReturnValue([]);
  });

  afterEach(() => {
    chat.endPlaySession('local-prompt');
    chat.endPlaySession('free-prompt');
    chat.endPlaySession('stale-prompt');
    chat.endPlaySession('setup');
    chat.__test.clearAllDirector();
    global.fetch = oldFetch;
  });

  it('keeps ordinary chat in AI director mode instead of local play rules', () => {
    const prompt = chat.__test.buildDeviceSpiritSystemPrompt({ ...baseArgs, controlMode: 'director' });

    expect(prompt).toContain('【控制模式·AI NPC 自主导演】');
    expect(prompt).toContain('普通聊天里允许临场编新规则');
    expect(prompt).toContain('普通聊天不注入本地玩法触发铁律');
    expect(prompt).toContain('你可以自由决定本轮规则和 strength 档位');
    expect(prompt).not.toContain('【玩法库】以下是用户');
    expect(prompt).not.toContain('custom-sensor-01-handgrip');
    expect(prompt).not.toContain('路线A·本地游戏库玩法');
    expect(prompt).not.toContain('【玩法信号');
    expect(prompt).not.toContain('一般是 shock');
    expect(prompt).not.toContain('皮圈');
    expect(prompt).not.toContain('禁止虚构任何规则');
    expect(prompt).not.toContain('不要发明会改变本地玩法判定的隐藏规则');
  });

  it('keeps explicit zero safety ceilings in the AI prompt', () => {
    const prompt = chat.__test.buildDeviceSpiritSystemPrompt({
      ...baseArgs,
      safety: {
        strengthMax: 0,
        voltageMax: 80,
        shockMax: 0,
        durationMinMs: 200,
        durationMaxMs: 5000,
        cooldownMs: 3000,
      },
      controlMode: 'director',
    });

    expect(prompt).toContain('strength ≤ 0/255');
    expect(prompt).toContain('shock ≤ 0/255');
  });

  it('keeps manual play mode grounded in the local engine', () => {
    const prompt = chat.__test.buildDeviceSpiritSystemPrompt({ ...baseArgs, controlMode: 'local-play' });

    expect(prompt).toContain('【控制模式·手动本地玩法】');
    expect(prompt).toContain('设备受本地玩法引擎管控');
    expect(prompt).toContain('【玩法库】以下是用户');
    expect(prompt).toContain('pressure-edging');
    expect(prompt).toContain('custom-sensor-01-handgrip');
    expect(prompt).toContain('不要发明会改变本地玩法判定的隐藏规则');
    expect(prompt).not.toContain('皮圈');
  });

  it('does not inject local play trigger matches during ordinary chat turns', async () => {
    const prompts = [];
    global.fetch = jest.fn(async (_url, init = {}) => {
      const body = JSON.parse(init.body || '{}');
      prompts.push(body.messages?.[0]?.content || '');
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: '我会配合。' } }] }),
      };
    });

    await chat.runTurnInternal({
      sid: 'free-prompt',
      message: '握紧一下，别松手',
      aiConfig: { apiKey: 'test-key', model: 'test-model' },
      summary: {
        devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
        recommendedDevice: { id: 'dev-a' },
      },
    });

    expect(prompts[0]).toContain('【控制模式·AI NPC 自主导演】');
    expect(prompts[0]).not.toContain('【策略匹配·剧情触发】');
    expect(prompts[0]).not.toContain('优先玩法');
    expect(prompts[0]).not.toContain('皮圈');
  });

  it('injects the current trusted snapshot even when no significant change event is pending', async () => {
    const prompts = [];
    const now = Date.now();
    sensorStream.getNormalizedTrustedSnapshot.mockReturnValue({
      now,
      devices: [{
        deviceId: 'dev-a',
        sphincterPressure: 42.5,
        tiptoePressure: 18,
        rawSphincterPressure: 85,
        rawTiptoePressure: 36,
        maxSphincterPressure: 200,
        maxTiptoePressure: 200,
        sphincterPressureAt: now - 75,
        tiptoePressureAt: now - 110,
        lastUpdateAt: now - 75,
        trusted: true,
      }],
    });
    global.fetch = jest.fn(async (_url, init = {}) => {
      const body = JSON.parse(init.body || '{}');
      prompts.push(body.messages?.[0]?.content || '');
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: '我会看着现在的状态。' } }] }),
      };
    });

    await chat.runTurnInternal({
      sid: 'free-prompt',
      message: '继续说下去',
      aiConfig: { apiKey: 'test-key', model: 'test-model' },
      summary: {
        devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
        recommendedDevice: { id: 'dev-a' },
      },
    });

    expect(prompts[0]).toContain('【设备当前读数快照】');
    expect(prompts[0]).toContain('气压通道=42.5/100');
    expect(prompts[0]).toContain('样本年龄 75ms');
    expect(prompts[0]).toContain('生成开始前取得的可信真机快照');
    expect(prompts[0]).toContain('当前值稳定不等于没有状态');
  });

  it('injects local play trigger matches only after a manual play session exists', async () => {
    const prompts = [];
    playDriver.isRunning.mockImplementation((sid) => sid === 'local-prompt');
    global.fetch = jest.fn(async (_url, init = {}) => {
      const body = JSON.parse(init.body || '{}');
      prompts.push(body.messages?.[0]?.content || '');
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: '我会配合。' } }] }),
      };
    });

    chat.__test.startPlaySession('local-prompt', {
      id: 'pressure-edging',
      title: '气压寸止',
      triggerWords: ['握紧', '别松手'],
      deviceMap: { capability: 'strength', intensityRange: [20, 60], durationRange: [400, 900] },
    }, 'dev-a');

    await chat.runTurnInternal({
      sid: 'local-prompt',
      message: '握紧一下，别松手',
      aiConfig: { apiKey: 'test-key', model: 'test-model' },
      summary: {
        devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
        recommendedDevice: { id: 'dev-a' },
      },
    });

    expect(prompts[0]).toContain('【控制模式·手动本地玩法】');
    expect(prompts[0]).toContain('【策略匹配·剧情触发】');
    expect(prompts[0]).toContain('优先玩法：「气压寸止」');
    expect(prompts[0]).not.toContain('皮圈');
  });

  it('treats a stale manual play session as ordinary director chat when the engine is not running', async () => {
    const prompts = [];
    playDriver.isRunning.mockReturnValue(false);
    global.fetch = jest.fn(async (_url, init = {}) => {
      const body = JSON.parse(init.body || '{}');
      prompts.push(body.messages?.[0]?.content || '');
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: '我按当前对话自由接管。' } }] }),
      };
    });

    chat.__test.startPlaySession('stale-prompt', {
      id: 'pressure-edging',
      title: '气压寸止',
      triggerWords: ['握紧', '别松手'],
      deviceMap: { capability: 'strength', intensityRange: [20, 60], durationRange: [400, 900] },
    }, 'dev-a');

    await chat.runTurnInternal({
      sid: 'stale-prompt',
      message: '现在不要本地玩法，你作为 NPC 自己决定',
      aiConfig: { apiKey: 'test-key', model: 'test-model' },
      summary: {
        devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
        recommendedDevice: { id: 'dev-a' },
      },
    });

    expect(prompts[0]).toContain('【控制模式·AI NPC 自主导演】');
    expect(prompts[0]).toContain('普通聊天里允许临场编新规则');
    expect(prompts[0]).not.toContain('【当前玩法会话·多阶段');
    expect(prompts[0]).not.toContain('【策略匹配·剧情触发】');
    expect(prompts[0]).not.toContain('【控制模式·手动本地玩法】');
  });

  it('keeps auto-triggered sensor turns in director mode even if the setup session has manual play state', async () => {
    const prompts = [];
    playDriver.isRunning.mockImplementation((sid) => sid === 'setup');
    global.fetch = jest.fn(async (_url, init = {}) => {
      const body = JSON.parse(init.body || '{}');
      prompts.push(body.messages?.[0]?.content || '');
      return {
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: '我会按读数自己接管这一轮。' } }] }),
      };
    });

    chat.__test.startPlaySession('setup', {
      id: 'pressure-edging',
      title: '气压寸止',
      triggerWords: ['握紧', '别松手'],
      deviceMap: { capability: 'strength', intensityRange: [20, 60], durationRange: [400, 900] },
    }, 'dev-a');

    await chat.runTurnInternal({
      sid: 'setup',
      message: '（自动传感器变化）',
      systemReminder: '[剧情信号] 玩家触发了玩法 route=game',
      autoTrigger: true,
      aiConfig: { apiKey: 'test-key', model: 'test-model' },
      summary: {
        devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
        recommendedDevice: { id: 'dev-a' },
      },
    });

    expect(prompts[0]).toContain('【控制模式·AI NPC 自主导演】');
    expect(prompts[0]).toContain('这不是手动本地玩法信号');
    expect(prompts[0]).not.toContain('【控制模式·手动本地玩法】');
    expect(prompts[0]).not.toContain('【策略匹配·剧情触发】');
  });

  it('executes ordinary chat strength tool calls through sustained director control', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{
                id: 'call-set-strength',
                type: 'function',
                function: {
                  name: 'set_output',
                  arguments: JSON.stringify({
                    deviceId: 'dev-a',
                    capability: 'strength',
                    value: 64,
                    durationMs: 1200,
                  }),
                },
              }],
            },
          }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: '我让它保持住。' } }] }),
      });

    const result = await chat.runTurnInternal({
      sid: 'free-prompt',
      message: '你自己决定规则和强度',
      aiConfig: { apiKey: 'test-key', model: 'test-model' },
      summary: {
        devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
        recommendedDevice: { id: 'dev-a' },
      },
    });

    expect(result).toMatchObject({
      ok: true,
      reply: '我让它保持住。',
      usedTools: 1,
      commands: [{
        name: 'set_output',
        args: expect.objectContaining({
          capability: 'strength',
          value: 64,
        }),
        result: expect.objectContaining({
          route: 'director',
          sustained: true,
        }),
      }],
    });
    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      deviceId: 'dev-a',
      capability: 'strength',
      value: 64,
      durationMs: 1200,
      source: 'ai',
      sustain: true,
    }));
    expect(deviceSpiritService.recordCommand).toHaveBeenCalledWith(expect.objectContaining({
      source: 'ai',
      action: 'strength.set',
      params: expect.objectContaining({ route: 'director' }),
      status: 'ok',
    }));
    expect(playDriver.applyIntent).not.toHaveBeenCalled();
  });

  it('records the clamped physical output separately from the AI requested value', async () => {
    deviceSpiritService.runTestPulse.mockResolvedValueOnce({
      ok: true,
      deviceId: 'dev-a',
      value: 1,
      durationMs: 200,
      transport: 'mqtt',
      route: 'director',
      sustained: true,
      note: '钳制 clamped-voltage',
    });
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{
                id: 'call-set-strength-clamped',
                type: 'function',
                function: {
                  name: 'set_output',
                  arguments: JSON.stringify({
                    deviceId: 'dev-a',
                    capability: 'strength',
                    value: 200,
                    durationMs: 5000,
                  }),
                },
              }],
            },
          }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: '我已经压到安全上限内。' } }] }),
      });

    await chat.runTurnInternal({
      sid: 'free-prompt',
      message: '你自己决定规则和强度',
      aiConfig: { apiKey: 'test-key', model: 'test-model' },
      summary: {
        devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
        recommendedDevice: { id: 'dev-a' },
      },
    });

    expect(deviceSpiritService.recordCommand).toHaveBeenCalledWith(expect.objectContaining({
      source: 'ai',
      action: 'strength.set',
      params: expect.objectContaining({
        value: 1,
        durationMs: 200,
        requestedValue: 200,
        requestedDurationMs: 5000,
        route: 'director',
        sustained: true,
      }),
    }));
  });

  it('records omitted set_output capability as strength instead of unknown', async () => {
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{
                id: 'call-set-default-strength',
                type: 'function',
                function: {
                  name: 'set_output',
                  arguments: JSON.stringify({
                    deviceId: 'dev-a',
                    value: 88,
                  }),
                },
              }],
            },
          }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: '我直接把强度接上。' } }] }),
      });

    await chat.runTurnInternal({
      sid: 'free-prompt',
      message: '不要本地玩法，你自己掌控',
      aiConfig: { apiKey: 'test-key', model: 'test-model' },
      summary: {
        devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
        recommendedDevice: { id: 'dev-a' },
      },
    });

    expect(deviceSpiritService.runTestPulse).toHaveBeenCalledWith(expect.objectContaining({
      capability: 'strength',
      value: 88,
      sustain: true,
    }));
    expect(deviceSpiritService.recordCommand).toHaveBeenCalledWith(expect.objectContaining({
      action: 'strength.set',
      params: expect.objectContaining({ capability: 'strength', route: 'director' }),
    }));
  });

  it('returns failed tool calls so the UI can count output failures', async () => {
    deviceSpiritService.runTestPulse.mockRejectedValueOnce(Object.assign(new Error('dispatch failed'), {
      code: 'DEVICE_CAPABILITY_DISPATCH_FAILED',
      status: 502,
    }));
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [{
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [{
                id: 'call-set-failed',
                type: 'function',
                function: {
                  name: 'set_output',
                  arguments: JSON.stringify({
                    deviceId: 'dev-a',
                    value: 90,
                  }),
                },
              }],
            },
          }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { role: 'assistant', content: '这一下没落地，我先稳住你。' } }] }),
      });

    const result = await chat.runTurnInternal({
      sid: 'free-prompt',
      message: '你自己控制一下',
      aiConfig: { apiKey: 'test-key', model: 'test-model' },
      summary: {
        devices: [{ id: 'dev-a', connected: true, type: 'CUNZHI01' }],
        recommendedDevice: { id: 'dev-a' },
      },
    });

    expect(result.commands).toEqual([expect.objectContaining({
      name: 'set_output',
      args: expect.objectContaining({ capability: 'strength', value: 90 }),
      result: expect.objectContaining({
        ok: false,
        error: expect.objectContaining({
          code: 'DEVICE_CAPABILITY_DISPATCH_FAILED',
          message: 'dispatch failed',
          status: 502,
        }),
      }),
    })]);
    expect(deviceSpiritService.recordCommand).toHaveBeenCalledWith(expect.objectContaining({
      action: 'strength.set',
      params: expect.objectContaining({ route: 'director' }),
      status: 'failed',
    }));
  });

  it('sanitizes unsupported hardware metaphors from model replies', async () => {
    const cleaned = chat.__test.sanitizeNpcReply('皮圈开始嗡嗡脉动，塞子发出机械声。');

    expect(cleaned).toBe('收束感开始一阵阵加深，输出节奏随之变化。');
    expect(cleaned).not.toContain('皮圈');
    expect(cleaned).not.toContain('塞子');
    expect(cleaned).not.toContain('嗡');
    expect(cleaned).not.toContain('脉动');
    expect(cleaned).not.toContain('机械声');
  });
});
