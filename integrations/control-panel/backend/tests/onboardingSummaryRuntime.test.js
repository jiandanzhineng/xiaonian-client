describe('onboardingService runtime summary', () => {
  let previousFetch;

  beforeEach(() => {
    jest.resetModules();
    previousFetch = global.fetch;
  });

  afterEach(() => {
    global.fetch = previousFetch;
    jest.clearAllMocks();
  });

  it('embeds autoplay, bridge owner, and local play runtime into the onboarding summary', async () => {
    jest.doMock('fs', () => ({
      existsSync: jest.fn(() => false),
      mkdirSync: jest.fn(),
      readFileSync: jest.fn(() => ''),
      writeFileSync: jest.fn(),
      unlinkSync: jest.fn(),
    }));

    jest.doMock('../services/deviceService', () => ({
      listDevicesForApi: jest.fn(() => ([
        {
          id: 'dev-a',
          nickname: 'Device A',
          type: 'CUNZHI01',
          connected: false,
          lastReport: '2026-07-24T10:00:00.000Z',
          data: { transport: 'mqtt', report_delay_ms: 5000 },
        },
        {
          id: 'dev-b',
          nickname: 'Device B',
          type: 'CUNZHI01',
          connected: true,
          lastReport: '2026-07-24T10:01:00.000Z',
          data: { transport: 'mqtt', report_delay_ms: 250 },
        },
      ])),
    }));

    jest.doMock('../services/provisionService', () => ({
      getContext: jest.fn(async () => ({
        mqtt: { broker: { running: true } },
        mdns: { running: true },
      })),
    }));

    jest.doMock('../services/controllerHubService', () => ({
      CLAIM_TTL_MS: 120000,
      getStatus: jest.fn(() => ({
        ok: true,
        hasOwner: true,
        owner: {
          clientId: 'bridge:session-1',
          channel: 'play-session',
          label: '本地玩法会话',
          isBridgeSession: true,
          deviceIds: ['dev-b'],
        },
        activeBridgeSession: {
          active: true,
          id: 'session-1',
          kind: 'browser',
        },
        controllers: [],
        viewerOwnsControl: false,
      })),
    }));

    jest.doMock('../services/autoPilotService', () => ({
      status: jest.fn(() => ({
        enabled: true,
        busy: false,
        lastFireAt: 111,
        lastReplyAt: 222,
        fireCount: 3,
        sessionId: 'setup',
        deviceId: 'dev-b',
      })),
    }));

    const localPlayStatus = {
      running: true,
      sid: 'setup',
      playId: 'pressure-edging',
      title: '气压寸止',
      capability: 'strength',
      deviceId: 'dev-b',
      phaseIndex: 1,
      phaseName: '收紧',
      totalPhases: 4,
      intensity: 42,
      ceiling: 127,
      tick: 7,
      looping: true,
    };
    jest.doMock('../services/playDriverService', () => ({
      getStatus: jest.fn(() => localPlayStatus),
      listStatuses: jest.fn(() => [localPlayStatus]),
    }));

    jest.doMock('../services/reportingService', () => ({}));
    jest.doMock('../services/mdnsService', () => ({ status: jest.fn(() => ({ running: true })) }));
    jest.doMock('../services/mqttService', () => ({}));
    jest.doMock('../devices/registry', () => ({
      getDeviceCapabilities: jest.fn(() => ['strength', 'reporting']),
    }));
    jest.doMock('../services/deviceSpiritService', () => ({
      hasFreshUserPulseAudit: jest.fn(() => true),
    }));

    const jsonResponse = (body) => ({
      ok: true,
      status: 200,
      headers: {
        getSetCookie: () => [],
      },
      text: async () => JSON.stringify(body),
    });

    global.fetch = jest.fn(async (url) => {
      const target = String(url);
      if (target === 'http://127.0.0.1:5278/api') return jsonResponse({ ok: true });
      if (target === 'http://127.0.0.1:8001/api/plugins/st-iot-bridge/status') return jsonResponse({ ok: true, enabled: true });
      if (target === 'http://127.0.0.1:8001/api/plugins/st-iot-bridge/settings') {
        return jsonResponse({
          ok: true,
          settings: {
            gatewayUrl: 'http://127.0.0.1:5278',
            defaultDeviceId: 'dev-b',
          },
        });
      }
      if (target === 'http://127.0.0.1:8001/api/plugins/st-iot-bridge/doctor') return jsonResponse({ ok: true });
      if (target === 'http://127.0.0.1:8001/api/plugins/st-iot-bridge/audit') return jsonResponse({ overall: 'pass' });
      if (target === 'http://127.0.0.1:8001/csrf-token') {
        return {
          ok: true,
          status: 200,
          headers: {
            getSetCookie: () => ['session=abc123; Path=/; HttpOnly'],
          },
          text: async () => JSON.stringify({ token: 'csrf-token' }),
        };
      }
      if (target === 'http://127.0.0.1:8001/api/settings/get') {
        return jsonResponse({
          settings: {
            main_api: 'openai',
            oai_settings: {
              chat_completion_source: 'openai',
              openai_model: 'gpt-4o',
              function_calling: true,
            },
          },
        });
      }
      if (target === 'http://127.0.0.1:8001/api/secrets/read') {
        return jsonResponse({
          api_key_openai: ['saved'],
        });
      }
      throw new Error(`Unexpected request: ${target}`);
    });

    const onboardingService = require('../services/onboardingService');
    const summary = await onboardingService.getOnboardingSummary();

    expect(summary.recommendedDevice).toMatchObject({
      id: 'dev-b',
      connected: true,
    });
    expect(summary.autoPilot).toMatchObject({
      enabled: true,
      deviceId: 'dev-b',
      fireCount: 3,
    });
    expect(summary.controllerHub).toMatchObject({
      hasOwner: true,
      owner: expect.objectContaining({
        isBridgeSession: true,
        deviceIds: ['dev-b'],
      }),
      activeBridgeSession: expect.objectContaining({
        active: true,
      }),
    });
    expect(summary.localPlay).toMatchObject({
      running: true,
      playId: 'pressure-edging',
      deviceId: 'dev-b',
      intensity: 42,
    });
    expect(summary.localPlays).toEqual([
      expect.objectContaining({
        running: true,
        sid: 'setup',
        deviceId: 'dev-b',
      }),
    ]);
  });
});
