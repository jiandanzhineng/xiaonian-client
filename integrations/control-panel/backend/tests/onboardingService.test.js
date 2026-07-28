jest.mock('../services/deviceSpiritService', () => ({
  getRawConfig: jest.fn(),
  saveConfig: jest.fn(),
}));

const deviceSpiritService = require('../services/deviceSpiritService');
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
  getSillyTavernAiConfig,
  saveSillyTavernAiConfig,
  updateBridgeSafetySettings,
  createAsyncSnapshotCache,
  getBridgeSnapshot,
  invalidateOnboardingReadCaches,
} = require('../services/onboardingService');

describe('onboardingService', () => {
  let previousFetch;

  beforeEach(() => {
    previousFetch = global.fetch;
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-07-25T12:00:00.000Z'));
    invalidateOnboardingReadCaches();
    deviceSpiritService.getRawConfig.mockReturnValue({
      provider: 'deepseek',
      providerLabel: 'DeepSeek',
      model: 'deepseek-v4-flash',
      baseUrl: '',
      apiKey: 'local-secret-key',
      apiKeySaved: true,
      functionCalling: true,
      ready: true,
    });
    deviceSpiritService.saveConfig.mockImplementation(async (input = {}) => ({
      ...input,
      apiKeySaved: !!input.apiKey,
      functionCalling: true,
      ready: !!input.apiKey,
    }));
  });

  afterEach(() => {
    global.fetch = previousFetch;
    jest.clearAllMocks();
    jest.useRealTimers();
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

  it('coalesces concurrent snapshot reads and refreshes after the TTL', async () => {
    const cache = createAsyncSnapshotCache({ ttlMs: 1000 });
    const firstValue = { sequence: 1 };
    const secondValue = { sequence: 2 };
    const loader = jest.fn()
      .mockResolvedValueOnce(firstValue)
      .mockResolvedValueOnce(secondValue);

    const [first, concurrent] = await Promise.all([
      cache.get(loader),
      cache.get(loader),
    ]);

    expect(first).toBe(firstValue);
    expect(concurrent).toBe(firstValue);
    expect(loader).toHaveBeenCalledTimes(1);
    await expect(cache.get(loader)).resolves.toBe(firstValue);
    expect(loader).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(1001);
    await expect(cache.get(loader)).resolves.toBe(secondValue);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('does not let an invalidated in-flight snapshot overwrite a newer value', async () => {
    const cache = createAsyncSnapshotCache({ ttlMs: 1000 });
    let resolveOld;
    let resolveFresh;
    const oldRequest = new Promise((resolve) => { resolveOld = resolve; });
    const freshRequest = new Promise((resolve) => { resolveFresh = resolve; });
    const loader = jest.fn()
      .mockReturnValueOnce(oldRequest)
      .mockReturnValueOnce(freshRequest);

    const oldRead = cache.get(loader);
    cache.invalidate();
    const freshRead = cache.get(loader);
    resolveFresh({ sequence: 2 });
    await expect(freshRead).resolves.toEqual({ sequence: 2 });
    resolveOld({ sequence: 1 });
    await expect(oldRead).resolves.toEqual({ sequence: 1 });
    await expect(cache.get(loader)).resolves.toEqual({ sequence: 2 });
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('serves stale snapshots immediately while one shared refresh runs', async () => {
    const cache = createAsyncSnapshotCache({ ttlMs: 1000, staleWhileRevalidate: true });
    let resolveRefresh;
    const refresh = new Promise((resolve) => { resolveRefresh = resolve; });
    const loader = jest.fn()
      .mockResolvedValueOnce({ sequence: 1 })
      .mockReturnValueOnce(refresh);

    await expect(cache.get(loader)).resolves.toEqual({ sequence: 1 });
    jest.advanceTimersByTime(1001);

    await expect(cache.get(loader)).resolves.toEqual({ sequence: 1 });
    await expect(cache.get(loader)).resolves.toEqual({ sequence: 1 });
    expect(loader).toHaveBeenCalledTimes(2);

    resolveRefresh({ sequence: 2 });
    await refresh;
    await Promise.resolve();
    await expect(cache.get(loader)).resolves.toEqual({ sequence: 2 });
  });

  it('shares the bridge snapshot across concurrent onboarding readers and supports invalidation', async () => {
    const response = (body) => ({
      ok: true,
      status: 200,
      headers: {},
      text: async () => JSON.stringify(body),
    });
    global.fetch = jest.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/status')) return response({ ok: true, enabled: true });
      if (target.endsWith('/settings')) return response({ ok: true, settings: { gatewayUrl: 'http://127.0.0.1:5278' } });
      if (target.endsWith('/doctor')) return response({ ok: true });
      if (target.endsWith('/audit')) return response({ overall: 'pass' });
      throw new Error(`Unexpected request: ${target}`);
    });

    const [first, concurrent] = await Promise.all([
      getBridgeSnapshot(),
      getBridgeSnapshot(),
    ]);

    expect(first.reachable).toBe(true);
    expect(concurrent).toBe(first);
    expect(global.fetch).toHaveBeenCalledTimes(5);
    await expect(getBridgeSnapshot()).resolves.toBe(first);
    expect(global.fetch).toHaveBeenCalledTimes(5);

    invalidateOnboardingReadCaches({ gateway: false, aiConfig: false });
    await expect(getBridgeSnapshot()).resolves.toMatchObject({ reachable: true });
    expect(global.fetch).toHaveBeenCalledTimes(10);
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
        strengthMax: 80,
        voltageMax: 20,
        maxDurationMs: 800,
        minDurationMs: 200,
        cooldownMs: 1500,
      },
    })).toEqual({
      gatewayUrl: 'http://127.0.0.1:5278',
      defaultDeviceId: 'dcda0cfa2734',
      strengthMax: 80,
      voltageMax: 20,
      maxDurationMs: 800,
      minDurationMs: 200,
      cooldownMs: 1500,
      enabled: false,
    });
  });

  it('migrates a legacy shared bridge ceiling without exceeding the voltage protocol', () => {
    expect(buildRecommendedBridgeSettings({
      gatewayUrl: 'http://127.0.0.1:5278',
      deviceId: 'legacy-device',
      currentSettings: { maxValue: 140 },
    })).toMatchObject({
      strengthMax: 140,
      voltageMax: 100,
    });
  });

  it('preserves independent channel ceilings when the control panel updates one bridge limit', async () => {
    let postedSettings = null;
    const response = (body) => ({
      ok: true,
      status: 200,
      headers: { getSetCookie: () => [] },
      text: async () => JSON.stringify(body),
    });
    global.fetch = jest.fn(async (url, init = {}) => {
      const target = String(url);
      if (target.endsWith('/status')) return response({ ok: true });
      if (target.endsWith('/csrf-token')) return response({ token: 'csrf-token' });
      if (target.endsWith('/settings') && init.method === 'POST') {
        postedSettings = JSON.parse(init.body);
        return response({ ok: true, settings: postedSettings });
      }
      if (target.endsWith('/settings')) {
        return response({
          ok: true,
          settings: {
            maxValue: 140,
            maxDurationMs: 5000,
            minDurationMs: 200,
            cooldownMs: 3000,
          },
        });
      }
      throw new Error(`Unexpected request: ${target}`);
    });

    const result = await updateBridgeSafetySettings({ voltageMax: 24 });

    expect(postedSettings).toEqual({
      strengthMax: 140,
      voltageMax: 24,
      maxDurationMs: 5000,
      minDurationMs: 200,
      cooldownMs: 3000,
    });
    expect(result.settings).toEqual(postedSettings);
  });

  it('rejects an invalid bridge limit before the control panel posts settings', async () => {
    let postCount = 0;
    const response = (body) => ({
      ok: true,
      status: 200,
      headers: { getSetCookie: () => [] },
      text: async () => JSON.stringify(body),
    });
    global.fetch = jest.fn(async (url, init = {}) => {
      const target = String(url);
      if (target.endsWith('/status')) return response({ ok: true });
      if (target.endsWith('/csrf-token')) return response({ token: 'csrf-token' });
      if (target.endsWith('/settings') && init.method === 'POST') {
        postCount += 1;
        return response({ ok: true, settings: {} });
      }
      if (target.endsWith('/settings')) {
        return response({ ok: true, settings: { strengthMax: 80, voltageMax: 24 } });
      }
      throw new Error(`Unexpected request: ${target}`);
    });

    await expect(updateBridgeSafetySettings({ strengthMax: 'not-a-number', voltageMax: 50 }))
      .rejects.toMatchObject({ code: 'BRIDGE_SAFETY_LIMIT_INVALID', status: 400 });
    await expect(updateBridgeSafetySettings({ strengthMax: false, voltageMax: 50 }))
      .rejects.toMatchObject({ code: 'BRIDGE_SAFETY_LIMIT_INVALID', status: 400 });
    expect(postCount).toBe(0);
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
    expect(readiness.strictAuditEvidence).toMatchObject({
      source: 'plugin',
      output: true,
      stop: true,
      label: '酒馆验证通过',
    });
  });

  it('explains that local strict audit still needs stop evidence after output only', () => {
    const readiness = computeReadiness({
      context: { mqtt: { broker: { running: true } }, mdns: { running: true } },
      devices: [{ id: 'dcda0cfa2734', type: 'CUNZHI01', connected: true, data: { transport: 'mqtt' } }],
      recommendedDevice: { id: 'dcda0cfa2734', type: 'CUNZHI01', connected: true, data: { transport: 'mqtt' } },
      bridge: {
        reachable: false,
        settings: { settings: {} },
        status: { enabled: false },
        doctor: { ok: false },
        audit: { overall: 'fail' },
        sillyTavern: { serverPlugins: { enabled: false } },
      },
      localControlAuditRecords: [
        { action: 'pulse', deviceId: 'dcda0cfa2734', at: '2026-07-25T11:59:00.000Z', transport: 'mqtt' },
      ],
    });

    expect(readiness.strictAuditPass).toBe(false);
    expect(readiness.strictAuditSource).toBe('none');
    expect(readiness.strictAuditEvidence).toMatchObject({
      source: 'none',
      output: true,
      stop: false,
      missing: ['stop'],
      label: '缺少回停证据',
    });
  });

  it('accepts local strict audit only when fresh output and stop evidence both exist', () => {
    const readiness = computeReadiness({
      context: { mqtt: { broker: { running: true } }, mdns: { running: true } },
      devices: [{ id: 'dcda0cfa2734', type: 'CUNZHI01', connected: true, data: { transport: 'mqtt' } }],
      recommendedDevice: { id: 'dcda0cfa2734', type: 'CUNZHI01', connected: true, data: { transport: 'mqtt' } },
      bridge: {
        reachable: false,
        settings: { settings: {} },
        status: { enabled: false },
        doctor: { ok: false },
        audit: { overall: 'fail' },
        sillyTavern: { serverPlugins: { enabled: false } },
      },
      localControlAuditRecords: [
        { action: 'pulse', deviceId: 'dcda0cfa2734', at: '2026-07-25T11:58:00.000Z', transport: 'mqtt' },
        { action: 'stop', deviceId: 'dcda0cfa2734', at: '2026-07-25T11:58:01.000Z', transport: 'mqtt' },
      ],
    });

    expect(readiness.strictAuditPass).toBe(true);
    expect(readiness.strictAuditSource).toBe('local-control');
    expect(readiness.strictAuditEvidence).toMatchObject({
      source: 'local-control',
      output: true,
      stop: true,
      missing: [],
      label: '本机试运行已回停',
    });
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

  it('marks a usable local model as pending sync when SillyTavern is not configured', async () => {
    const response = (body) => ({
      ok: true,
      status: 200,
      headers: {},
      text: async () => JSON.stringify(body),
    });
    global.fetch = jest.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/csrf-token')) return response({ token: 'csrf-token' });
      if (target.endsWith('/api/settings/get')) {
        return response({
          settings: {
            main_api: 'openai',
            oai_settings: {
              chat_completion_source: 'openai',
              openai_model: 'gpt-4-turbo',
              function_calling: false,
            },
          },
        });
      }
      if (target.endsWith('/api/secrets/read')) return response({});
      throw new Error(`Unexpected request: ${target}`);
    });

    const result = await getSillyTavernAiConfig({ force: true });

    expect(result).toMatchObject({
      reachable: true,
      provider: 'deepseek',
      model: 'deepseek-v4-flash',
      apiKeySaved: true,
      source: 'local-pending-sync',
      syncRequired: true,
      syncTarget: 'sillytavern',
    });
    expect(JSON.stringify(result)).not.toContain('local-secret-key');
  });

  it('reuses only the matching local provider key and synchronizes both stores', async () => {
    let currentSettings = {
      main_api: 'openai',
      oai_settings: {
        chat_completion_source: 'openai',
        openai_model: 'gpt-4-turbo',
        function_calling: false,
      },
    };
    let secretSaved = false;
    let secretWriteBody = null;
    const response = (body) => ({
      ok: true,
      status: 200,
      headers: {},
      text: async () => JSON.stringify(body),
    });
    global.fetch = jest.fn(async (url, init = {}) => {
      const target = String(url);
      if (target.endsWith('/csrf-token')) return response({ token: 'csrf-token' });
      if (target.endsWith('/api/settings/get')) return response({ settings: currentSettings });
      if (target.endsWith('/api/secrets/read')) {
        return response(secretSaved ? { api_key_deepseek: ['Control Panel'] } : {});
      }
      if (target.endsWith('/api/secrets/write')) {
        secretWriteBody = JSON.parse(init.body);
        secretSaved = true;
        return response({ ok: true });
      }
      if (target.endsWith('/api/settings/save')) {
        currentSettings = JSON.parse(init.body);
        return response({ ok: true });
      }
      throw new Error(`Unexpected request: ${target}`);
    });

    const result = await saveSillyTavernAiConfig({
      provider: 'deepseek',
      model: 'deepseek-v4-flash',
      apiKey: '',
    });

    expect(deviceSpiritService.saveConfig).toHaveBeenCalledWith(expect.objectContaining({
      provider: 'deepseek',
      model: 'deepseek-v4-flash',
      apiKey: 'local-secret-key',
    }));
    expect(secretWriteBody).toMatchObject({ key: 'api_key_deepseek', value: 'local-secret-key' });
    expect(result).toMatchObject({
      ok: true,
      source: 'synchronized',
      apiKeyUpdated: false,
      apiKeyReused: true,
      aiConfig: { source: 'synchronized', syncRequired: false },
    });
    expect(JSON.stringify(result)).not.toContain('local-secret-key');
  });

  it('requires a new key when switching model providers', async () => {
    global.fetch = jest.fn();

    await expect(saveSillyTavernAiConfig({
      provider: 'openrouter',
      model: 'openrouter/auto',
      apiKey: '',
    })).rejects.toMatchObject({
      code: 'AI_API_KEY_REQUIRED',
      status: 400,
    });

    expect(deviceSpiritService.saveConfig).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('fails closed when a completed write cannot be read back as synchronized', async () => {
    let currentSettings = {
      main_api: 'openai',
      oai_settings: {
        chat_completion_source: 'openai',
        openai_model: 'gpt-4-turbo',
        function_calling: false,
      },
    };
    const response = (body) => ({
      ok: true,
      status: 200,
      headers: {},
      text: async () => JSON.stringify(body),
    });
    global.fetch = jest.fn(async (url, init = {}) => {
      const target = String(url);
      if (target.endsWith('/csrf-token')) return response({ token: 'csrf-token' });
      if (target.endsWith('/api/settings/get')) return response({ settings: currentSettings });
      if (target.endsWith('/api/secrets/read')) return response({});
      if (target.endsWith('/api/secrets/write')) return response({ ok: true });
      if (target.endsWith('/api/settings/save')) {
        currentSettings = JSON.parse(init.body);
        return response({ ok: true });
      }
      throw new Error(`Unexpected request: ${target}`);
    });

    await expect(saveSillyTavernAiConfig({
      provider: 'deepseek',
      model: 'deepseek-v4-flash',
      apiKey: '',
    })).rejects.toMatchObject({
      code: 'AI_CONFIG_SYNC_UNCONFIRMED',
      status: 502,
    });

    expect(deviceSpiritService.saveConfig).toHaveBeenCalledTimes(1);
  });

  it('does not expose a submitted key when SillyTavern rejects synchronization', async () => {
    const submittedKey = 'fresh-secret-never-return';
    const response = (body, ok = true, status = 200) => ({
      ok,
      status,
      headers: {},
      text: async () => JSON.stringify(body),
    });
    global.fetch = jest.fn(async (url) => {
      const target = String(url);
      if (target.endsWith('/csrf-token')) return response({ token: 'csrf-token' });
      if (target.endsWith('/api/settings/get')) return response({ settings: { oai_settings: {} } });
      if (target.endsWith('/api/secrets/write')) {
        return response({ error: { message: `rejected ${submittedKey}` } }, false, 500);
      }
      throw new Error(`Unexpected request: ${target}`);
    });

    let failure;
    try {
      await saveSillyTavernAiConfig({
        provider: 'deepseek',
        model: 'deepseek-v4-flash',
        apiKey: submittedKey,
      });
    } catch (error) {
      failure = error;
    }

    expect(failure).toMatchObject({
      code: 'SILLYTAVERN_AI_CONFIG_SYNC_FAILED',
      status: 500,
    });
    expect(failure.message).not.toContain(submittedKey);
  });

  it('turns off visible thoughts when saving a story model configuration', async () => {
    const savedSettings = [];
    let currentSettings = {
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
      if (String(url).endsWith('/api/secrets/write')) return response({ ok: true });
      if (String(url).endsWith('/api/settings/save')) {
        currentSettings = JSON.parse(init.body);
        savedSettings.push(currentSettings);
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
