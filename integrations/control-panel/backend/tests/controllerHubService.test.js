function loadControllerHubService(snapshot) {
  jest.resetModules();
  jest.doMock('../services/bridgeService', () => ({
    getActiveSessionSnapshot: jest.fn(() => snapshot),
  }));
  return require('../services/controllerHubService');
}

function makeReq(headers = {}) {
  const map = {
    Origin: headers.Origin || '',
    'X-Control-Client': headers['X-Control-Client'] || '',
    'X-Control-Channel': headers['X-Control-Channel'] || '',
    'X-Control-Label': headers['X-Control-Label'] || '',
  };
  return {
    get(name) {
      return map[name] || '';
    },
  };
}

describe('controllerHubService', () => {
  afterEach(() => {
    jest.dontMock('../services/bridgeService');
    jest.resetModules();
  });

  it('prefers the most recent HTTP controller over an older bridge session', () => {
    const service = loadControllerHubService({
      id: 'bridge-1',
      kind: 'browser',
      origin: 'http://127.0.0.1:8001',
      active: true,
      lastActivityAt: '2026-07-17T10:00:00.000Z',
      lastAction: 'invoke',
      state: 'active',
    });

    const req = makeReq({
      Origin: 'http://127.0.0.1:5278',
      'X-Control-Client': 'control-panel-hud',
      'X-Control-Channel': 'control-panel',
      'X-Control-Label': '控制端 HUD',
    });

    service.noteActivity(req, {
      action: 'device-capability:strength.set',
      deviceId: 'dcda0cfa2734',
    });

    const status = service.getStatus(req);
    expect(status.owner).toMatchObject({
      clientId: 'control-panel-hud',
      channel: 'control-panel',
      deviceId: 'dcda0cfa2734',
    });
    expect(status.viewerOwnsControl).toBe(true);
  });

  it('still reports the bridge session as owner when it is the freshest controller', () => {
    const service = loadControllerHubService({
      id: 'bridge-2',
      kind: 'browser',
      origin: 'http://127.0.0.1:8001',
      active: true,
      lastActivityAt: '2099-07-18T10:00:00.000Z',
      lastAction: 'invoke',
      state: 'active',
      deviceMap: {
        vibrator: ['bridge-dev-1'],
      },
    });

    const req = makeReq({
      Origin: 'http://127.0.0.1:5278',
      'X-Control-Client': 'control-panel-hud',
      'X-Control-Channel': 'control-panel',
      'X-Control-Label': '控制端 HUD',
    });

    service.noteActivity(req, {
      action: 'manual-claim',
      deviceId: 'dcda0cfa2734',
    });

    const status = service.getStatus(req);
    expect(status.owner).toMatchObject({
      clientId: 'bridge:bridge-2',
      channel: 'deviceapi-browser',
      deviceId: 'bridge-dev-1',
      deviceIds: ['bridge-dev-1'],
      isBridgeSession: true,
    });
    expect(status.viewerOwnsControl).toBe(false);
  });

  it('only blocks devices actually mapped by the active bridge session', () => {
    const service = loadControllerHubService({
      id: 'bridge-3',
      kind: 'browser',
      origin: 'http://127.0.0.1:8001',
      active: true,
      lastActivityAt: '2099-07-19T10:00:00.000Z',
      lastAction: 'invoke',
      state: 'active',
      deviceMap: {
        vibrator: ['bridge-dev-1'],
        shock: ['bridge-dev-1'],
      },
    });

    const hud = makeReq({ 'X-Control-Client': 'control-panel-hud' });
    const altHud = makeReq({ 'X-Control-Client': 'control-panel-web' });

    expect(service.acquireControl(hud, { deviceId: 'free-dev', action: 'start' }).ok).toBe(true);

    const conflict = service.acquireControl(altHud, { deviceId: 'bridge-dev-1', action: 'start' });
    expect(conflict.ok).toBe(false);
    expect(conflict.conflict).toMatchObject({
      clientId: 'bridge:bridge-3',
      deviceId: 'bridge-dev-1',
      deviceIds: ['bridge-dev-1'],
    });
  });

  it('does not globally block devices when the active bridge session has no mapped physical device yet', () => {
    const service = loadControllerHubService({
      id: 'bridge-4',
      kind: 'browser',
      origin: 'http://127.0.0.1:8001',
      active: true,
      lastActivityAt: '2099-07-20T10:00:00.000Z',
      lastAction: 'idle',
      state: 'active',
      deviceMap: {},
    });

    const hud = makeReq({ 'X-Control-Client': 'control-panel-hud' });

    const claim = service.acquireControl(hud, { deviceId: 'free-dev', action: 'start' });
    expect(claim.ok).toBe(true);
    expect(claim.record).toMatchObject({
      clientId: 'control-panel-hud',
      deviceId: 'free-dev',
    });
  });

  it('enforces a device lease until the owner releases it', () => {
    const service = loadControllerHubService(null);
    const tavern = makeReq({ 'X-Control-Client': 'sillytavern-bridge' });
    const hud = makeReq({ 'X-Control-Client': 'control-panel-hud' });

    expect(service.acquireControl(tavern, { deviceId: 'dev-exclusive', action: 'start' }).ok).toBe(true);
    const conflict = service.acquireControl(hud, { deviceId: 'dev-exclusive', action: 'start' });
    expect(conflict.ok).toBe(false);
    expect(conflict.conflict.clientId).toBe('sillytavern-bridge');

    service.releaseDevice('dev-exclusive');
    expect(service.acquireControl(hud, { deviceId: 'dev-exclusive', action: 'start' }).ok).toBe(true);
  });

  it('does not serialize missing request headers as the word undefined', () => {
    const service = loadControllerHubService(null);
    const req = {
      get() {
        return undefined;
      },
    };

    const viewer = service.describeRequester(req);
    expect(viewer).toMatchObject({
      clientId: 'local-gateway',
      channel: 'local-gateway',
      label: '本机控制客户端',
      origin: '',
    });
  });
});
