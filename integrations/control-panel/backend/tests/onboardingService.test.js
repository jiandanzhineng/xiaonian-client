const {
  isBleShadowDevice,
  pickRecommendedDevice,
  setEnableServerPluginsInYaml,
  buildRecommendedBridgeSettings,
  computeReadiness,
  extractCookieHeader,
  extractReportDelayMs,
  isManagedReportDelay,
  resolveSillyTavernOrigin,
  requestBridgeJson,
  saveSillyTavernAiConfig,
} = require('../services/onboardingService');

describe('onboardingService', () => {
  let previousFetch;

  beforeEach(() => {
    previousFetch = global.fetch;
  });

  afterEach(() => {
    global.fetch = previousFetch;
    jest.clearAllMocks();
  });

  it('prefers a connected non-BLE actuator device', () => {
    const devices = [
      {
        id: 'CUNZHI01',
        type: 'CUNZHI01',
        connected: true,
        lastReport: '2026-07-18T08:00:00.000Z',
        data: { transport: 'ble', connection_source: 'local-ble' },
      },
      {
        id: 'dcda0cfa2734',
        type: 'CUNZHI01',
        connected: true,
        lastReport: '2026-07-18T08:01:00.000Z',
        data: { transport: 'mqtt' },
      },
    ];

    expect(isBleShadowDevice(devices[0])).toBe(true);
    expect(isBleShadowDevice(devices[1])).toBe(false);
    expect(pickRecommendedDevice(devices)?.id).toBe('dcda0cfa2734');
  });

  it('replaces or appends enableServerPlugins: true', () => {
    const replaced = setEnableServerPluginsInYaml('port: 8000\nenableServerPlugins: false\n');
    expect(replaced.changed).toBe(true);
    expect(replaced.content).toContain('enableServerPlugins: true');

    const appended = setEnableServerPluginsInYaml('port: 8000\n');
    expect(appended.changed).toBe(true);
    expect(appended.content.trimEnd().endsWith('enableServerPlugins: true')).toBe(true);

    const unchanged = setEnableServerPluginsInYaml('enableServerPlugins: true\n');
    expect(unchanged.changed).toBe(false);
  });

  it('preserves existing safety settings when aligning the bridge target', () => {
    expect(buildRecommendedBridgeSettings({
      gatewayUrl: 'http://127.0.0.1:5278',
      deviceId: 'dcda0cfa2734',
      currentSettings: {
        maxValue: 20,
        maxDurationMs: 800,
        minDurationMs: 200,
        cooldownMs: 1500,
      },
    })).toEqual({
      gatewayUrl: 'http://127.0.0.1:5278',
      defaultDeviceId: 'dcda0cfa2734',
      maxValue: 20,
      maxDurationMs: 800,
      minDurationMs: 200,
      cooldownMs: 1500,
      enabled: false,
    });
  });

  it('reports installReadyWithoutModel only when non-model steps are ready', () => {
    const readiness = computeReadiness({
      context: {
        mqtt: { broker: { running: true } },
        mdns: { running: true },
      },
      devices: [
        {
          id: 'dcda0cfa2734',
          type: 'CUNZHI01',
          connected: true,
          data: { transport: 'mqtt' },
          preview: { report_delay_ms: 250 },
        },
      ],
      recommendedDevice: {
        id: 'dcda0cfa2734',
        type: 'CUNZHI01',
        connected: true,
        data: { transport: 'mqtt' },
        preview: { report_delay_ms: 250 },
      },
      bridge: {
        reachable: true,
        settings: {
          settings: {
            gatewayUrl: 'http://127.0.0.1:5278',
            defaultDeviceId: 'dcda0cfa2734',
          },
        },
        status: { enabled: false },
        doctor: { ok: true },
        audit: { overall: 'pass' },
        sillyTavern: {
          serverPlugins: { enabled: true },
        },
      },
    });

    expect(readiness.installReadyWithoutModel).toBe(true);
    expect(readiness.bridgeEnabled).toBe(false);
    expect(readiness.strictAuditPass).toBe(true);
  });

  it('extracts a Cookie header from Set-Cookie response headers', () => {
    const headers = new Headers();
    headers.append('set-cookie', 'session=abc123; Path=/; HttpOnly');
    headers.append('set-cookie', 'prefs=xyz; Path=/; SameSite=Lax');

    expect(extractCookieHeader({ headers })).toBe('session=abc123; prefs=xyz');
  });

  it('derives the SillyTavern origin from the bridge base url', () => {
    expect(resolveSillyTavernOrigin('http://127.0.0.1:8001/api/plugins/st-iot-bridge'))
      .toBe('http://127.0.0.1:8001');
  });

  it('reads report delay from either preview or raw device data', () => {
    expect(extractReportDelayMs({ preview: { report_delay_ms: 250 } })).toBe(250);
    expect(extractReportDelayMs({ data: { report_delay_ms: 500 } })).toBe(500);
  });

  it('accepts all automatic reporting tiers as ready', () => {
    expect(isManagedReportDelay(250)).toBe(true);
    expect(isManagedReportDelay(1000)).toBe(true);
    expect(isManagedReportDelay(5000)).toBe(true);
    expect(isManagedReportDelay(2000)).toBe(false);
  });

  it('adds CSRF token and session cookie when posting to the bridge', async () => {
    const responses = [
      {
        ok: true,
        status: 200,
        headers: {
          getSetCookie: () => ['session=abc123; Path=/; HttpOnly'],
        },
        text: async () => JSON.stringify({ token: 'csrf-token-1' }),
      },
      {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ ok: true, settings: { enabled: true } }),
      },
    ];

    global.fetch = jest.fn().mockImplementation(async () => responses.shift());

    const result = await requestBridgeJson(
      'http://127.0.0.1:8001/api/plugins/st-iot-bridge',
      '/settings',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      },
    );

    expect(result).toEqual({ ok: true, settings: { enabled: true } });
    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      'http://127.0.0.1:8001/csrf-token',
      expect.objectContaining({
        headers: { Accept: 'application/json' },
      }),
    );

    const secondCall = global.fetch.mock.calls[1];
    expect(secondCall[0]).toBe('http://127.0.0.1:8001/api/plugins/st-iot-bridge/settings');
    expect(secondCall[1].method).toBe('POST');
    expect(secondCall[1].headers.get('X-CSRF-Token')).toBe('csrf-token-1');
    expect(secondCall[1].headers.get('Cookie')).toBe('session=abc123');
    expect(secondCall[1].headers.get('Content-Type')).toBe('application/json');
  });

  it('turns off visible thoughts when saving a story model configuration', async () => {
    const savedSettings = [];
    const currentSettings = {
      main_api: 'openai',
      oai_settings: {
        chat_completion_source: 'custom',
        custom_model: 'old-model',
        show_thoughts: true,
        tool_reasoning_mode: 'auto',
      },
    };
    const response = (body) => ({
      ok: true,
      status: 200,
      headers: {},
      text: async () => JSON.stringify(body),
    });

    global.fetch = jest.fn().mockImplementation(async (url, init = {}) => {
      if (String(url).endsWith('/csrf-token')) return response({ token: 'csrf-token' });
      if (String(url).endsWith('/api/settings/get')) return response({ settings: currentSettings });
      if (String(url).endsWith('/api/secrets/read')) return response({ api_key_deepseek: ['saved'] });
      if (String(url).endsWith('/api/settings/save')) {
        savedSettings.push(JSON.parse(init.body));
        return response({ ok: true });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const result = await saveSillyTavernAiConfig({
      provider: 'deepseek',
      model: 'deepseek-v4-flash',
    });

    expect(result.ok).toBe(true);
    expect(savedSettings).toHaveLength(1);
    expect(savedSettings[0].oai_settings).toMatchObject({
      function_calling: true,
      show_thoughts: false,
      tool_reasoning_mode: 'disabled',
      openai_max_tokens: 512,
      deepseek_model: 'deepseek-v4-flash',
    });
  });
});
