const { WebSocketServer } = require('ws');
const deviceService = require('./deviceService');
const deviceRegistry = require('../devices/registry');
const { getCapabilityDefinition } = require('../devices/capabilities');
const logService = require('./logService');
const virtualDeviceService = require('./virtualDeviceService');
const { BRIDGE_INTERNAL_HEADER } = require('../constants/bridgeAccess');
const outputSafetyService = require('./outputSafetyService');

const BRIDGE_MAX_VALUE = 50;
const BRIDGE_MAX_DURATION_MS = 5000;

let wss = null;
const sessions = new Map();
let activeSession = null;
let pendingDisconnect = null;
const DISCONNECT_GRACE_MS = 60000;

function generateId() {
  return require('crypto').randomUUID();
}

class GameSession {
  constructor(ws, config) {
    this.ws = ws;
    this.id = generateId();
    this.deviceMap = config.deviceMap || {};
    this.params = config.params || {};
    this.kind = config.kind || 'play';
    this.origin = config.origin || '';
    this.subscriptions = new Map();
    this.propertySubscriptions = new Map();
    this.messageSubscriptions = new Set();
    this.active = true;
    this.pendingCloseTimer = null;
    this.pendingCloseAt = 0;
    this.createdAt = Date.now();
    this.lastActivityAt = Date.now();
    this.lastAction = 'init';
    this.lastShockAt = 0;
    this.shockCount = 0;
  }

  send(data) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify(data));
    }
  }

  getPhysicalIds(logicalId) {
    const ids = this.deviceMap[logicalId];
    if (!ids) return [];
    return Array.isArray(ids) ? ids : [ids];
  }

  touch(action = 'activity') {
    this.lastActivityAt = Date.now();
    this.lastAction = action;
  }

  destroy() {
    this.active = false;
    if (this.pendingCloseTimer) {
      clearTimeout(this.pendingCloseTimer);
      this.pendingCloseTimer = null;
    }
    this.pendingCloseAt = 0;
    this.subscriptions.clear();
    this.propertySubscriptions.clear();
    this.messageSubscriptions.clear();
  }
}

function init(server) {
  wss = new WebSocketServer({
    server,
    path: '/bridge',
    // 只放行控制台同机来源（同 hostname，忽略端口）。外部游戏经 /games/proxy 同源化后
    // Origin 即控制台自身。无 Origin（原生客户端 / Electron）放行。
    // 注意：前端 dev/Electron 经代理转发时 changeOrigin 会改写 Host，故只比 hostname。
    verifyClient: (info) => {
      const origin = info.origin || info.req.headers.origin;
      if (!origin) return true;
      try {
        if (info.req.headers[BRIDGE_INTERNAL_HEADER] !== '1') return false;
        const originHost = new URL(origin).hostname;
        const hostHeader = info.req.headers.host || '';
        const reqHost = hostHeader.split(':')[0];
        const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
        if (localHosts.has(originHost) && localHosts.has(reqHost)) return true;
        return !!reqHost && originHost === reqHost;
      } catch (_) {
        return false;
      }
    },
  });

  wss.on('connection', (ws, req) => {
    let session = null;

    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch (_) { return; }
      if (!msg || !msg.action) return;

      if (msg.action === 'exitCurrent') {
        if (session) session.touch('exitCurrent');
        resetActiveSession('explicit-exit');
        ws.send(JSON.stringify({ id: msg.id, result: { ok: true } }));
        return;
      }

      if (!session && msg.action === 'init') {
        const config = {
          deviceMap: msg.deviceMap || {},
          params: msg.params || {},
        };
        if (pendingDisconnect && activeSession === pendingDisconnect && isSameSessionConfig(pendingDisconnect, config)) {
          removeSession(pendingDisconnect);
        } else {
          replaceActiveSession();
        }
        session = new GameSession(ws, {
          deviceMap: config.deviceMap,
          params: config.params,
        });
        session.touch('init');
        sessions.set(session.id, session);
        activeSession = session;
        pendingDisconnect = null;
        session.send({ id: msg.id, result: { sessionId: session.id, ready: true } });
        return;
      }

      if (!session) {
        ws.send(JSON.stringify({ id: msg.id, error: 'Session not initialized' }));
        return;
      }

      session.touch(msg.action || 'message');
      handleMessage(session, msg);
    });

    ws.on('close', () => {
      if (session) {
        scheduleGracefulClose(session);
      }
    });
  });

  deviceService.onDeviceDataChange(handleDeviceDataChange);
  // 原始消息统一来源：真实 MQTT 与虚拟设备注入都经 deviceService.handleDeviceMessage 广播
  deviceService.onDeviceRawMessage(({ deviceId, payload }) => handleRawMessageForBridge(deviceId, payload));
}

function handleMessage(session, msg) {
  const { id, action } = msg;

  try {
    switch (action) {
      case 'invoke': {
        session.send({ id, result: invokeForSession(session, msg) });
        break;
      }

      case 'writeProps': {
        session.send({ id, result: writePropsForSession(session, msg) });
        break;
      }

      case 'operate': {
        session.send({ id, result: operateForSession(session, msg) });
        break;
      }

      case 'sendMessage': {
        session.send({ id, result: sendMessageForSession(session, msg) });
        break;
      }

      case 'read': {
        session.send({ id, result: readForSession(session, msg) });
        break;
      }

      case 'subscribe': {
        const key = `${msg.deviceId}:${msg.capability}:${msg.event}`;
        session.subscriptions.set(key, { logicalId: msg.deviceId, capability: msg.capability, event: msg.event });
        session.send({ id, result: { ok: true } });
        break;
      }

      case 'unsubscribe': {
        const key = `${msg.deviceId}:${msg.capability}:${msg.event}`;
        session.subscriptions.delete(key);
        session.send({ id, result: { ok: true } });
        break;
      }

      case 'subscribeProperty': {
        const pKey = `${msg.deviceId}:${msg.property}`;
        session.propertySubscriptions.set(pKey, { logicalId: msg.deviceId, property: msg.property });
        session.send({ id, result: { ok: true } });
        break;
      }

      case 'unsubscribeProperty': {
        const pKey = `${msg.deviceId}:${msg.property}`;
        session.propertySubscriptions.delete(pKey);
        session.send({ id, result: { ok: true } });
        break;
      }

      case 'subscribeMessages': {
        session.messageSubscriptions.add(msg.deviceId);
        session.send({ id, result: { ok: true } });
        break;
      }

      case 'unsubscribeMessages': {
        session.messageSubscriptions.delete(msg.deviceId);
        session.send({ id, result: { ok: true } });
        break;
      }

      case 'getDevices': {
        session.send({ id, result: listDevicesWithCapabilities() });
        break;
      }

      case 'getDeviceMap': {
        session.send({ id, result: session.deviceMap });
        break;
      }

      case 'log': {
        logService.info('GameLog', `[${msg.level}] ${msg.message}`);
        break;
      }

      default:
        session.send({ id, error: `Unknown action: ${action}` });
    }
  } catch (e) {
    session.send({ id, error: e.message || String(e) });
  }
}

function handleDeviceDataChange(evt) {
  const { deviceId, changes } = evt;
  for (const session of sessions.values()) {
    if (!session.active) continue;
    const reverseMap = buildReverseMap(session.deviceMap);
    const logicalIds = reverseMap.get(deviceId);
    if (!logicalIds) continue;

    for (const logicalId of logicalIds) {
      for (const [prop, change] of Object.entries(changes || {})) {
        const pKey = `${logicalId}:${prop}`;
        if (session.propertySubscriptions.has(pKey)) {
          session.send({
            event: 'propertyChange',
            deviceId: logicalId,
            property: prop,
            value: change.new,
            oldValue: change.old,
            physicalId: deviceId,
          });
        }

        checkCapabilityEvents(session, logicalId, deviceId, 'prop', prop, change);
      }
    }
  }
}

function handleRawMessageForBridge(physicalId, payload) {
  if (!physicalId || !payload || typeof payload !== 'object') return;

  for (const session of sessions.values()) {
    if (!session.active) continue;
    const reverseMap = buildReverseMap(session.deviceMap);
    const logicalIds = reverseMap.get(physicalId);
    if (!logicalIds) continue;

    for (const logicalId of logicalIds) {
      if (session.messageSubscriptions.has(logicalId)) {
        session.send({
          event: 'deviceMessage',
          deviceId: logicalId,
          payload,
          physicalId,
        });
      }

      checkCapabilityEvents(session, logicalId, physicalId, 'msg', null, null, payload);
    }
  }
}

function checkCapabilityEvents(session, logicalId, physicalId, watchType, prop, change, msgPayload) {
  for (const [key, sub] of session.subscriptions) {
    if (sub.logicalId !== logicalId) continue;
    const cap = getCapabilityDefinition(sub.capability);
    if (!cap?.events?.[sub.event]) continue;
    const evDef = cap.events[sub.event];
    if (!evDef.watch) continue;

    for (const w of evDef.watch) {
      let matched = false;
      if (watchType === 'prop' && w.type === 'prop' && w.key === prop) {
        matched = true;
      }
      if (watchType === 'msg' && w.type === 'msg' && msgPayload) {
        if (matchMessage(w.match, msgPayload)) matched = true;
      }
      if (!matched) continue;

      const dev = deviceService.getDeviceById(physicalId);
      const data = {
        props: dev?.data || {},
        changed: prop || null,
        msg: msgPayload || null,
        physicalId,
      };
      if (typeof evDef.trigger === 'function' && !evDef.trigger(data)) continue;

      session.send({
        event: 'capabilityEvent',
        deviceId: logicalId,
        capability: sub.capability,
        eventName: sub.event,
        data,
      });
    }
  }
}

function matchMessage(match, payload) {
  if (!match || typeof match !== 'object') return false;
  for (const [k, v] of Object.entries(match)) {
    if (payload[k] !== v) return false;
  }
  return true;
}

function getCloneableTypeConfig(type) {
  try {
    return JSON.parse(JSON.stringify(deviceRegistry.getDeviceTypeConfig(type) || {}));
  } catch (_) {
    return {};
  }
}

function listDevicesWithCapabilities() {
  return deviceService.listDevicesForApi().map((d) => ({
    id: d.id,
    type: d.type,
    name: d.name,
    nickname: d.nickname,
    connected: d.connected,
    data: d.data || {},
    capabilities: deviceRegistry.getDeviceCapabilities(d.type),
    typeConfig: getCloneableTypeConfig(d.type),
  }));
}

function getAllDeviceMap() {
  const map = {};
  const devices = deviceService.listDevicesForApi();
  for (const device of devices) {
    map[device.id] = [device.id];
    const caps = deviceRegistry.getDeviceCapabilities(device.type);
    if (caps.includes('shock') && !map.shock) map.shock = [device.id];
    if (caps.includes('strength') && !map.vibrator) map.vibrator = [device.id];
  }
  return map;
}

function resolvePhysicalIds(session, logicalOrPhysicalId) {
  const mapped = session.getPhysicalIds(logicalOrPhysicalId);
  if (mapped.length) return mapped;
  const direct = deviceService.getDeviceById(logicalOrPhysicalId);
  return direct ? [logicalOrPhysicalId] : [];
}

function requirePhysicalIds(session, logicalOrPhysicalId) {
  const physIds = resolvePhysicalIds(session, logicalOrPhysicalId);
  if (!physIds.length) {
    emitSystemLog(session, 'warn', `设备 ${logicalOrPhysicalId} 未映射或离线`);
    return [];
  }
  return physIds;
}

function ensureCapability(physId, capability) {
  const device = deviceService.getDeviceById(physId);
  if (!device) {
    const error = new Error('设备不存在');
    error.code = 'DEVICE_NOT_FOUND';
    throw error;
  }
  if (!deviceRegistry.hasCapability(device.type, capability)) {
    const error = new Error(`设备 ${physId} 不支持能力 ${capability}`);
    error.code = 'CAPABILITY_NOT_SUPPORTED';
    throw error;
  }
  return device;
}

function invokeForSession(session, msg) {
  const physIds = requirePhysicalIds(session, msg.deviceId);
  if (!physIds.length) return null;
  if (msg.capability === 'shock' && msg.actionName === 'start') {
    const gate = checkShockSafetyGate(session);
    if (!gate.ok) {
      emitSystemLog(session, 'warn', gate.message);
      return { ok: false, skipped: true, reason: gate.reason };
    }
    // 无上限、无冷却：仅记录用于展示/日志，不参与拦截。
    session.lastShockAt = Date.now();
    session.shockCount += 1;
  }
  for (const physId of physIds) {
    ensureCapability(physId, msg.capability);
    const safeParams = sanitizeCapabilityInput(msg.capability, msg.actionName, msg.params || {});
    if (virtualDeviceService.isVirtualDevice(physId)) {
      virtualDeviceService.interceptCommand(physId, { action: 'invoke', capability: msg.capability, actionName: msg.actionName, params: safeParams });
    } else {
      deviceService.invokeDeviceCapability(physId, msg.capability, msg.actionName, safeParams);
    }
    scheduleCapabilityAutoStop(session, physId, msg.capability, msg.actionName, safeParams);
  }
  return { ok: true };
}

function writePropsForSession(session, msg) {
  const physIds = requirePhysicalIds(session, msg.deviceId);
  if (!physIds.length) return null;
  for (const physId of physIds) {
    const props = sanitizeRawProps(msg.props || {});
    if (virtualDeviceService.isVirtualDevice(physId)) {
      virtualDeviceService.interceptCommand(physId, { action: 'writeProps', props });
    } else {
      deviceService.publishDeviceMessage(physId, { method: 'update', ...props });
      scheduleRawPropsAutoStop(session, physId, props);
    }
  }
  return { ok: true };
}

function operateForSession(session, msg) {
  const physIds = requirePhysicalIds(session, msg.deviceId);
  if (!physIds.length) return null;
  for (const physId of physIds) {
    deviceService.executeDeviceOperation(physId, msg.operationKey, msg.params || {});
    scheduleOperationAutoStop(session, physId, msg.operationKey);
  }
  return { ok: true };
}

function sendMessageForSession(session, msg) {
  const physIds = requirePhysicalIds(session, msg.deviceId);
  if (!physIds.length) return null;
  for (const physId of physIds) {
    const payload = msg.msg?.method === 'update'
      ? { ...msg.msg, ...sanitizeRawProps(msg.msg) }
      : msg.msg;
    if (virtualDeviceService.isVirtualDevice(physId)) {
      virtualDeviceService.interceptCommand(physId, { action: 'sendMessage', msg: payload });
    } else {
      deviceService.publishDeviceMessage(physId, payload);
      if (payload?.method === 'update') scheduleRawPropsAutoStop(session, physId, payload);
    }
  }
  return { ok: true };
}

function readForSession(session, msg) {
  const physIds = resolvePhysicalIds(session, msg.deviceId);
  return physIds.map((physId) => {
    const dev = deviceService.getDeviceById(physId);
    return dev?.data?.[msg.property] ?? null;
  });
}

function buildReverseMap(deviceMap) {
  const rev = new Map();
  for (const [logicalId, ids] of Object.entries(deviceMap || {})) {
    const arr = Array.isArray(ids) ? ids : (ids ? [ids] : []);
    for (const id of arr) {
      if (!rev.has(id)) rev.set(id, new Set());
      rev.get(id).add(logicalId);
    }
  }
  return rev;
}

function replaceActiveSession() {
  if (!activeSession) return;
  resetSessionDevices(activeSession);
  try {
    if (activeSession.ws && activeSession.ws.readyState === 1) {
      activeSession.ws.close(4000, 'Replaced by a new play session');
    }
  } catch (_) {}
  removeSession(activeSession);
}

function isSameSessionConfig(session, config) {
  try {
    return JSON.stringify(session.deviceMap || {}) === JSON.stringify(config.deviceMap || {})
      && JSON.stringify(session.params || {}) === JSON.stringify(config.params || {});
  } catch (_) {
    return false;
  }
}

function resetActiveSession(reason) {
  if (!activeSession) return;
  const session = activeSession;
  resetSessionDevices(session);
  try {
    if (session.ws && session.ws.readyState === 1) {
      session.ws.close(1000, reason || 'exit');
    }
  } catch (_) {}
  removeSession(session);
}

function scheduleGracefulClose(session) {
  if (!session.active) return;
  pendingDisconnect = session;
  session.touch('pending-close');
  session.pendingCloseAt = Date.now() + DISCONNECT_GRACE_MS;
  if (session.pendingCloseTimer) clearTimeout(session.pendingCloseTimer);
  session.pendingCloseTimer = setTimeout(() => {
    if (!session.active) return;
    resetSessionDevices(session);
    removeSession(session);
  }, DISCONNECT_GRACE_MS);
}

function removeSession(session) {
  if (!session) return;
  session.destroy();
  sessions.delete(session.id);
  if (activeSession === session) activeSession = null;
  if (pendingDisconnect === session) pendingDisconnect = null;
}

function resetSessionDevices(session) {
  const logicalEntries = Object.entries(session.deviceMap || {});
  const seenPhysicalIds = new Set();
  for (const [logicalId, ids] of logicalEntries) {
    const arr = Array.isArray(ids) ? ids : (ids ? [ids] : []);
    for (const physId of arr) {
      if (seenPhysicalIds.has(physId)) continue;
      seenPhysicalIds.add(physId);
      resetPhysicalDevice(session, logicalId, physId);
    }
  }
}

function resetPhysicalDevice(session, logicalId, physId) {
  outputSafetyService.cancelDevice(physId);
  const manifestCapabilities = [];
  if (logicalId === 'shock') manifestCapabilities.push('shock');
  if (logicalId === 'vibrator') manifestCapabilities.push('strength');

  const device = deviceService.getDeviceById(physId);
  const caps = device ? deviceRegistry.getDeviceCapabilities(device.type) : manifestCapabilities;
  const resetCaps = new Set([
    ...manifestCapabilities,
    ...(Array.isArray(caps) ? caps : []),
  ]);

  try {
    if (resetCaps.has('shock')) {
      if (virtualDeviceService.isVirtualDevice(physId)) {
        virtualDeviceService.interceptCommand(physId, { action: 'invoke', capability: 'shock', actionName: 'stop', params: {} });
      } else {
        deviceService.invokeDeviceCapability(physId, 'shock', 'stop', {});
      }
    }
  } catch (error) {
    emitSystemLog(session, 'warn', `复位电击设备失败: ${logicalId}`, { physId, error: error?.message || String(error) });
  }

  try {
    if (resetCaps.has('strength')) {
      if (virtualDeviceService.isVirtualDevice(physId)) {
        virtualDeviceService.interceptCommand(physId, { action: 'invoke', capability: 'strength', actionName: 'stop', params: {} });
      } else {
        deviceService.invokeDeviceCapability(physId, 'strength', 'stop', {});
      }
    }
  } catch (error) {
    emitSystemLog(session, 'warn', `复位强度设备失败: ${logicalId}`, { physId, error: error?.message || String(error) });
  }
}

function closeSession(session) {
  resetSessionDevices(session);
  removeSession(session);
}

function getOrCreateBrowserSession(origin) {
  const normalizedOrigin = String(origin || '');
  if (!normalizedOrigin) {
    const error = new Error('origin is required');
    error.code = 'ORIGIN_REQUIRED';
    throw error;
  }
  if (activeSession?.kind === 'browser' && activeSession.origin === normalizedOrigin) {
    activeSession.touch('browser-session-reuse');
    return activeSession;
  }
  replaceActiveSession();
  const session = new GameSession(null, {
    kind: 'browser',
    origin: normalizedOrigin,
    deviceMap: getAllDeviceMap(),
    params: {},
  });
  sessions.set(session.id, session);
  activeSession = session;
  session.touch('browser-session-create');
  return session;
}

function ensureBrowserSession(origin) {
  const normalizedOrigin = String(origin || '');
  if (activeSession?.kind === 'browser' && activeSession.origin === normalizedOrigin) {
    activeSession.deviceMap = getAllDeviceMap();
    activeSession.touch('browser-session-ensure');
    return activeSession;
  }
  return getOrCreateBrowserSession(normalizedOrigin);
}

function runBrowserCommand(origin, action, payload = {}) {
  if (action === 'getDevices') return listDevicesWithCapabilities();
  if (action === 'getDeviceMap') return getAllDeviceMap();

  const session = action === 'read'
    ? new GameSession(null, {
      kind: 'browser-query',
      origin: String(origin || ''),
      deviceMap: getAllDeviceMap(),
      params: {},
    })
    : ensureBrowserSession(origin);
  const msg = {
    ...payload,
    action,
  };
  if (session?.touch) session.touch(action);
  switch (action) {
    case 'invoke':
      return invokeForSession(session, msg);
    case 'writeProps':
      return writePropsForSession(session, msg);
    case 'operate':
      return operateForSession(session, msg);
    case 'sendMessage':
      return sendMessageForSession(session, msg);
    case 'read':
      return readForSession(session, msg);
    default: {
      const error = new Error(`Unknown browser device action: ${action}`);
      error.code = 'UNKNOWN_BROWSER_DEVICE_ACTION';
      throw error;
    }
  }
}

function exitBrowserOrigin(origin) {
  const normalizedOrigin = String(origin || '');
  if (activeSession?.kind === 'browser' && activeSession.origin === normalizedOrigin) {
    resetActiveSession('browser-origin-exit');
  }
  return { ok: true };
}

function getActiveSessionSnapshot() {
  const session = activeSession;
  if (!session) return null;
  const pendingUntil = pendingDisconnect === session && session.pendingCloseAt
    ? new Date(session.pendingCloseAt).toISOString()
    : null;
  return {
    id: session.id,
    kind: session.kind,
    origin: session.origin || '',
    active: !!session.active,
    createdAt: session.createdAt ? new Date(session.createdAt).toISOString() : null,
    lastActivityAt: session.lastActivityAt ? new Date(session.lastActivityAt).toISOString() : null,
    lastAction: session.lastAction || '',
    deviceMap: session.deviceMap || {},
    pendingClose: pendingDisconnect === session,
    pendingUntil,
    state: pendingDisconnect === session ? 'grace-disconnect' : 'active',
  };
}

function sanitizeCapabilityInput(capability, actionName, params = {}) {
  if (capability === 'shock' && actionName === 'start') {
    return {
      ...params,
      voltage: Math.min(BRIDGE_MAX_VALUE, Math.max(0, Number(params.voltage) || 0)),
    };
  }
  if (capability === 'strength' && actionName === 'set') {
    return {
      ...params,
      value: Math.min(BRIDGE_MAX_VALUE, Math.max(0, Number(params.value) || 0)),
    };
  }
  return params;
}

function sanitizeRawProps(props = {}) {
  const safe = { ...props };
  if (safe.voltage !== undefined) safe.voltage = Math.min(BRIDGE_MAX_VALUE, Math.max(0, Number(safe.voltage) || 0));
  if (safe.power !== undefined) safe.power = Math.min(BRIDGE_MAX_VALUE, Math.max(0, Number(safe.power) || 0));
  return safe;
}

function sessionDurationMs(session) {
  const seconds = Number(session.params?.shockDuration);
  const requested = Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : BRIDGE_MAX_DURATION_MS;
  return Math.max(50, Math.min(BRIDGE_MAX_DURATION_MS, Math.round(requested)));
}

// 玩法会话不额外施加次数限制；统一输出调度器仍强制限幅、限时和自动停止。
function checkShockSafetyGate() {
  return { ok: true };
}

// 同一设备通道只保留最新的停止期限，避免旧计时器误停新动作。
function scheduleCapabilityAutoStop(session, physId, capability, actionName, params) {
  if (capability === 'shock' && actionName === 'stop') {
    outputSafetyService.cancel(physId, 'shock');
    return;
  }
  if (capability === 'strength' && (actionName === 'stop' || (actionName === 'set' && Number(params.value) <= 0))) {
    outputSafetyService.cancel(physId, 'strength');
    return;
  }

  const isShockStart = capability === 'shock' && actionName === 'start';
  const isStrengthStart = capability === 'strength' && actionName === 'set' && Number(params.value) > 0;
  if (!isShockStart && !isStrengthStart) return;
  const channel = isShockStart ? 'shock' : 'strength';
  outputSafetyService.schedule({
    deviceId: physId,
    channel,
    durationMs: sessionDurationMs(session),
    ownerClientId: `bridge:${session.id}`,
    stop: () => deviceService.invokeDeviceCapability(physId, channel, 'stop', {}),
  });
}

function scheduleOperationAutoStop(session, physId, operationKey) {
  if (operationKey === 'stop' || operationKey === 'unlock') {
    outputSafetyService.cancelDevice(physId);
    return;
  }
  if (operationKey !== 'start' && operationKey !== 'lock') return;
  outputSafetyService.schedule({
    deviceId: physId,
    channel: operationKey === 'lock' ? 'lock' : 'device-output',
    durationMs: sessionDurationMs(session),
    ownerClientId: `bridge:${session.id}`,
    stop: () => deviceService.executeDeviceOperation(physId, operationKey === 'lock' ? 'unlock' : 'stop', {}),
  });
}

function scheduleRawPropsAutoStop(session, physId, props) {
  if (Number(props.shock) > 0) {
    outputSafetyService.schedule({
      deviceId: physId,
      channel: 'shock',
      durationMs: sessionDurationMs(session),
      ownerClientId: `bridge:${session.id}`,
      stop: () => deviceService.publishDeviceMessage(physId, { method: 'update', shock: 0, voltage: 0 }),
    });
  } else if (props.shock !== undefined) {
    outputSafetyService.cancel(physId, 'shock');
  }

  if (Number(props.power) > 0) {
    outputSafetyService.schedule({
      deviceId: physId,
      channel: 'strength',
      durationMs: sessionDurationMs(session),
      ownerClientId: `bridge:${session.id}`,
      stop: () => deviceService.publishDeviceMessage(physId, { method: 'update', power: 0 }),
    });
  } else if (props.power !== undefined) {
    outputSafetyService.cancel(physId, 'strength');
  }
}

function emitSystemLog(session, level, message, meta) {
  session.send({ event: 'systemLog', level, message, meta: meta || {} });
}

function getActiveSessions() {
  return Array.from(sessions.values()).filter((s) => s.active);
}

function exitCurrent() {
  resetActiveSession('explicit-exit');
  return { ok: true };
}

module.exports = {
  init,
  getActiveSessions,
  closeSession,
  exitCurrent,
  resetActiveSession,
  runBrowserCommand,
  exitBrowserOrigin,
  getActiveSessionSnapshot,
  getAllDeviceMap,
  listDevicesWithCapabilities,
};
