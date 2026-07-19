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
      isBridgeSession: true,
    });
    expect(status.viewerOwnsControl).toBe(false);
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
});
