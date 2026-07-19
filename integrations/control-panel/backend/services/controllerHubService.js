const bridgeService = require('./bridgeService');

const CLAIM_TTL_MS = Math.max(30000, Number(process.env.CONTROLLER_HUB_TTL_MS) || 120000);

const claims = new Map();

function now() {
  return Date.now();
}

function iso(value) {
  return value ? new Date(value).toISOString() : null;
}

function sanitizeId(input, fallback = 'unknown-client') {
  const value = String(input || '').trim().toLowerCase();
  if (!value) return fallback;
  return value.replace(/[^a-z0-9:_-]+/g, '-').slice(0, 80) || fallback;
}

function inferChannel(clientId, origin = '') {
  const id = sanitizeId(clientId);
  if (id.includes('sillytavern') || id.includes('st-')) return 'sillytavern';
  if (id.includes('deviceapi') || id.includes('browser')) return 'deviceapi-browser';
  if (id.includes('play') || id.includes('game')) return 'play-session';
  if (id.includes('control-panel') || id.includes('hud')) return 'control-panel';
  if (origin.includes(':8001')) return 'sillytavern';
  if (origin.includes(':5173') || origin.includes(':5277') || origin.includes(':5278') || origin.includes(':3000')) return 'control-panel';
  return 'local-gateway';
}

function inferLabel(clientId, channel, origin = '') {
  const id = sanitizeId(clientId);
  if (channel === 'sillytavern') return '酒馆剧情桥接';
  if (channel === 'control-panel') return '控制端 HUD / 面板';
  if (channel === 'deviceapi-browser') return '网页玩法 / DeviceAPI';
  if (channel === 'play-session') return '本地玩法会话';
  if (id === 'control-panel-web') return '控制端网页';
  if (origin) return `本机网页 ${origin}`;
  return clientId || '本机控制客户端';
}

function getRequestOrigin(req) {
  return String(req.get('Origin') || '').trim();
}

function describeRequester(req, overrides = {}) {
  const origin = overrides.origin !== undefined ? String(overrides.origin || '') : getRequestOrigin(req);
  const headerClient = String(req.get('X-Control-Client') || '').trim();
  const headerChannel = String(req.get('X-Control-Channel') || '').trim();
  const headerLabel = String(req.get('X-Control-Label') || '').trim();

  let clientId = sanitizeId(overrides.clientId || headerClient, '');
  if (!clientId) {
    if (origin.includes(':8001')) clientId = 'sillytavern-web';
    else if (origin.includes(':5173') || origin.includes(':5277') || origin.includes(':5278') || origin.includes(':3000')) clientId = 'control-panel-web';
    else clientId = 'local-gateway';
  }

  const channel = overrides.channel || headerChannel || inferChannel(clientId, origin);
  const label = overrides.label || headerLabel || inferLabel(clientId, channel, origin);

  return {
    clientId,
    channel,
    label,
    origin,
  };
}

function pruneClaims(nowMs = now()) {
  for (const [claimKey, record] of claims.entries()) {
    if (Number(record.expiresAt || 0) <= nowMs) {
      claims.delete(claimKey);
    }
  }
}

function claimKey(clientId, deviceId = '') {
  return `${clientId}\u0000${deviceId || '*'}`;
}

function serializeRecord(record = {}) {
  return {
    clientId: record.clientId || '',
    channel: record.channel || '',
    label: record.label || '',
    source: record.source || 'http',
    origin: record.origin || '',
    action: record.action || '',
    detail: record.detail || '',
    deviceId: record.deviceId || '',
    touchedAt: iso(record.touchedAt),
    expiresAt: iso(record.expiresAt),
    isBridgeSession: !!record.isBridgeSession,
  };
}

function noteActivity(req, meta = {}) {
  pruneClaims();
  const caller = describeRequester(req, meta);
  const touchedAt = now();
  const record = {
    clientId: caller.clientId,
    channel: caller.channel,
    label: caller.label,
    source: 'http',
    origin: caller.origin,
    action: meta.action || '',
    detail: meta.detail || '',
    deviceId: meta.deviceId || '',
    touchedAt,
    expiresAt: touchedAt + CLAIM_TTL_MS,
    isBridgeSession: false,
  };
  claims.set(claimKey(record.clientId, record.deviceId), record);
  return serializeRecord(record);
}

function releaseClient(req, meta = {}) {
  const caller = describeRequester(req, meta);
  const requestedDeviceId = String(meta.deviceId || '');
  let released = 0;
  for (const [key, record] of claims.entries()) {
    if (record.clientId !== caller.clientId) continue;
    if (requestedDeviceId && record.deviceId !== requestedDeviceId) continue;
    claims.delete(key);
    released += 1;
  }
  return { ok: true, clientId: caller.clientId, released };
}

function releaseDevice(deviceId) {
  let released = 0;
  for (const [key, record] of claims.entries()) {
    if (record.deviceId !== deviceId) continue;
    claims.delete(key);
    released += 1;
  }
  return { ok: true, deviceId, released };
}

function findConflict(caller, deviceId) {
  pruneClaims();
  const httpConflict = [...claims.values()]
    .filter((record) => record.deviceId === deviceId && record.clientId !== caller.clientId)
    .sort((a, b) => Number(b.touchedAt || 0) - Number(a.touchedAt || 0))[0];
  if (httpConflict) return serializeRecord(httpConflict);

  const bridge = getBridgeController();
  if (bridge && bridge.clientId !== caller.clientId) return bridge;
  return null;
}

function acquireControl(req, meta = {}) {
  const caller = describeRequester(req, meta);
  const deviceId = String(meta.deviceId || '');
  if (!deviceId) throw new Error('deviceId is required to acquire control');
  const conflict = findConflict(caller, deviceId);
  if (conflict) return { ok: false, caller, conflict };
  const record = noteActivity(req, { ...meta, deviceId });
  return { ok: true, caller, record };
}

function listHttpControllers(nowMs = now()) {
  pruneClaims(nowMs);
  return Array.from(claims.values())
    .sort((a, b) => Number(b.touchedAt || 0) - Number(a.touchedAt || 0))
    .map(serializeRecord);
}

function getBridgeController() {
  const snapshot = typeof bridgeService.getActiveSessionSnapshot === 'function'
    ? bridgeService.getActiveSessionSnapshot()
    : null;

  if (!snapshot || !snapshot.active) return null;

  const channel = snapshot.kind === 'browser' ? 'deviceapi-browser' : 'play-session';
  return serializeRecord({
    clientId: `bridge:${snapshot.id}`,
    channel,
    label: snapshot.kind === 'browser' ? '网页玩法 / DeviceAPI' : '本地玩法会话',
    source: 'bridge',
    origin: snapshot.origin || '',
    action: snapshot.lastAction || 'bridge-session',
    detail: snapshot.state || '',
    deviceId: '',
    touchedAt: snapshot.lastActivityAt ? new Date(snapshot.lastActivityAt).getTime() : now(),
    expiresAt: snapshot.pendingUntil ? new Date(snapshot.pendingUntil).getTime() : null,
    isBridgeSession: true,
  });
}

function chooseOwner(controllers = []) {
  if (!controllers.length) return null;
  return [...controllers]
    .sort((a, b) => {
      const touchedDelta = new Date(b.touchedAt || 0).getTime() - new Date(a.touchedAt || 0).getTime();
      if (touchedDelta) return touchedDelta;
      if (Number(b.isBridgeSession) !== Number(a.isBridgeSession)) {
        return Number(b.isBridgeSession) - Number(a.isBridgeSession);
      }
      return String(a.clientId || '').localeCompare(String(b.clientId || ''));
    })[0];
}

function getStatus(req) {
  const viewer = describeRequester(req);
  const controllers = listHttpControllers();
  const bridge = getBridgeController();
  if (bridge) controllers.unshift(bridge);
  const owner = chooseOwner(controllers);
  const activeBridgeSession = typeof bridgeService.getActiveSessionSnapshot === 'function'
    ? bridgeService.getActiveSessionSnapshot()
    : null;

  return {
    ok: true,
    viewer,
    owner,
    controllers,
    activeBridgeSession,
    claimTtlMs: CLAIM_TTL_MS,
    hasOwner: !!owner,
    viewerOwnsControl: !!(owner && owner.clientId === viewer.clientId),
  };
}

module.exports = {
  CLAIM_TTL_MS,
  describeRequester,
  noteActivity,
  acquireControl,
  releaseClient,
  releaseDevice,
  listHttpControllers,
  getBridgeController,
  getStatus,
};
