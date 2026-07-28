'use strict';

// 玩法「游戏循环」驱动器：把「点一下震一下就停」改成按玩法库真规则持续驱动真机。
//
// 用户手动点某个玩法按钮（气压寸止等）→ 本驱动按该玩法在 games/ 里的真实阈值/爬升/寸止规则，
// 持续 set_output 让设备保持与「真实游戏循环」一致的节奏（连续收紧/边缘停顿/台阶），
// 并把每一拍 + 阶段变化 + 引擎事件回调给 SSE，前端实时看到强度跳动，AI 据此写「只写这一拍」的短旁白。
//
// 不再像旧版那样：一次性发 400ms 短促输出 → 之后干等。也不让 AI 一次性把整段话说完。

const { EventEmitter } = require('events');
const deviceSpiritService = require('./deviceSpiritService');
const safetyService = require('./safetyService');
const sensorStream = require('./sensorStreamService');
const gameEngine = require('./gameEngineService');
const playRegistry = require('./playRegistryService');
const logger = require('../utils/logger');
const aiTurnControl = require('./aiTurnControlService');

const RHYTHM_MS = 800;         // 一拍：贴近 games 的 loop（200ms）量级，让强度爬升/寸止判定贴合真规则
const PULSE_HOLD_MS = 1400;    // 每拍输出保持时长 > 周期：设备连续收紧，不留短促一下就停的空隙
const NARRATE_COOLDOWN_MS = 7000; // 两次旁白最小间隔，避免 AI 一次把整段倒完
const OPENING_DELAY_MS = 1200; // 起手后多久让 AI 先说第一句短旁白

const bus = new EventEmitter();
bus.setMaxListeners(64);

const drivers = new Map();

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, Math.round(v))); }
function finiteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function strengthCeilingPercent(config = {}) {
  const strength = finiteNumber(config.strengthMax);
  if (strength !== null) return strength;
  const voltage = finiteNumber(config.voltageMax);
  return voltage !== null ? voltage : 0;
}

const SENSOR_STALE_MS = 3000;
function readDevicePreviewSensor(deviceId = '') {
  try {
    const targetId = String(deviceId || '').trim();
    const deviceService = require('./deviceService');
    const list = typeof deviceService.listDevicesForApi === 'function' ? deviceService.listDevicesForApi() : [];
    if (!Array.isArray(list) || list.length === 0) return null;
    const device = (targetId ? list.find((item) => String(item?.id || '') === targetId) : null)
      || list.find((item) => item && item.connected && item.id)
      || null;
    if (!device) return null;
    const preview = device.preview && typeof device.preview === 'object' ? device.preview : {};
    const rawSp = Number(preview.pressure ?? preview.sphincterPressure);
    const rawTt = Number(preview.pressure1 ?? preview.tiptoePressure);
    const hasSp = Number.isFinite(rawSp);
    const hasTt = Number.isFinite(rawTt);
    if (!hasSp && !hasTt) return null;
    const maxSp = typeof sensorStream.getMaxScale === 'function' ? sensorStream.getMaxScale(device.id, 'sphincterPressure') : 100;
    const maxTt = typeof sensorStream.getMaxScale === 'function' ? sensorStream.getMaxScale(device.id, 'tiptoePressure') : 100;
    const normalize = typeof sensorStream.normalizeValue === 'function'
      ? sensorStream.normalizeValue
      : ((value, scale) => Math.max(0, Math.min(100, (Number(value) || 0) / Math.max(1, Number(scale) || 100) * 100)));
    return {
      sphincterPressure: hasSp ? normalize(rawSp, maxSp) : 0,
      tiptoePressure: hasTt ? normalize(rawTt, maxTt) : 0,
      rawSphincterPressure: hasSp ? rawSp : 0,
      rawTiptoePressure: hasTt ? rawTt : 0,
      sphincterScale: Number(maxSp) || 100,
      tiptoeScale: Number(maxTt) || 100,
      lastUpdateAt: new Date(String(device.lastReport || '')).getTime() || Date.now(),
      source: 'device-preview',
    };
  } catch (_) {
    return null;
  }
}

function readSensor(deviceId) {
  try {
    const targetId = String(deviceId || '').trim();
    let d = null;
    if (targetId && typeof sensorStream.getNormalizedDeviceSnapshot === 'function') {
      const snap = sensorStream.getNormalizedDeviceSnapshot(targetId);
      if (snap && (Number(snap.lastUpdateAt) > 0 || Number(snap.rawSphincterPressure) > 0 || Number(snap.rawTiptoePressure) > 0)) {
        d = snap;
      }
    }
    if (!d) {
      const snap = sensorStream.getNormalizedSnapshot ? sensorStream.getNormalizedSnapshot() : sensorStream.getSnapshot();
      const devs = snap.devices || [];
      // 优先取「最近有更新」的那台（真机在线的那台），而不是 devices[0]——否则会取到离线占位设备恒为 0。
      d = devs[0] || null;
      for (const dev of devs) {
        if (Number(dev.lastUpdateAt) > Number((d && d.lastUpdateAt) || 0)) d = dev;
      }
    }
    if (!d || (!Number(d.lastUpdateAt) && !Number(d.rawSphincterPressure ?? d.sphincterPressure) && !Number(d.rawTiptoePressure ?? d.tiptoePressure))) {
      const fallback = readDevicePreviewSensor(targetId);
      if (fallback) return fallback;
    }
    if (!d) return { sphincterPressure: 0, tiptoePressure: 0 };
    // 陈旧读数当 0：避免上一次仿真/旧上报的高压残留，让引擎一直停在寸止、设备恒为 0。
    if (d.lastUpdateAt && (Date.now() - Number(d.lastUpdateAt) > SENSOR_STALE_MS)) {
      const fallback = readDevicePreviewSensor(targetId);
      if (fallback) return fallback;
      return { sphincterPressure: 0, tiptoePressure: 0 };
    }
    return {
      sphincterPressure: Number(d.sphincterPressure) || 0,
      tiptoePressure: Number(d.tiptoePressure) || 0,
      rawSphincterPressure: Number(d.rawSphincterPressure ?? d.sphincterPressure) || 0,
      rawTiptoePressure: Number(d.rawTiptoePressure ?? d.tiptoePressure) || 0,
      sphincterScale: Number(d.maxSphincterPressure) || 100,
      tiptoeScale: Number(d.maxTiptoePressure) || 100,
    };
  } catch (_) { return { sphincterPressure: 0, tiptoePressure: 0 }; }
}

async function pushPulse(sess, value) {
  try {
    return await deviceSpiritService.runTestPulse({
      deviceId: sess.deviceId || '',
      value,
      durationMs: PULSE_HOLD_MS,
      capability: sess.capability,
      source: 'system',
      sustain: true,
      route: 'game',
    });
  } catch (e) {
    return { ok: false, error: { code: e?.code || 'PULSE_FAILED', message: e?.message || String(e) } };
  }
}

// 寸止/空拍：主动停设备，制造「到边了猛地松开」的呼吸感（而不是让数值停在 0 却残留保持）
async function stopHold(sess) {
  try {
    return await deviceSpiritService.stopOutput({ deviceId: sess.deviceId || '', source: 'system', recordAudit: false, note: '玩法寸止·空拍' });
  } catch (error) {
    logger.error('[play-stop-unconfirmed]', sess.deviceId || '', error?.code || error?.message || error);
    return { ok: false, error: { code: error?.code || 'PLAY_STOP_UNCONFIRMED', message: error?.message || String(error) } };
  }
}

// 旁白：玩法运行时只写「此刻这一拍」，由引擎管设备；旁白短、留钩子（narrationMode=true）
// truth = { intensity255, target255, phaseName, events[], runtime{}, sensor{} }：设备刚刚真正发生的事。
// AI 旁白只能照实搬，绝对不许虚构规则/惩罚/档位变化。
async function narrate(sess, truth) {
  try {
    const chat = require('../routes/chat');
    if (typeof chat.autoPilotTurn !== 'function') return null;
    const pkg = truth || {};
    const i = Number(pkg.intensity255) || 0;
    const sp = Number(pkg.sensor && pkg.sensor.sphincterPressure) || 0;
    const tt = Number(pkg.sensor && pkg.sensor.tiptoePressure) || 0;
    const evs = Array.isArray(pkg.events) && pkg.events.length ? pkg.events.map(e => e.message).join('；') : '';
    const grounded =
      '【设备真实状态·只准照实写】刚刚真机收到的强度=' + i + '/255，气压通道读数=' + sp + '/100、踮脚读数=' + tt + '/100，阶段=' + (pkg.phaseName || '此刻') + '。' +
      (evs ? '引擎判定：' + evs + '。' : '') +
      (i <= 0 ? '（此刻设备处于空拍/停顿，强度为 0）' : '（设备正按此强度连续输出）') + '\n' +
      '只写「此刻这一个瞬间」：强度高就写收紧/闷胀到顶，空拍就写猛地松开的呼吸感。结尾 1 句钩子。\n' +
      '【本地玩法约束】不要新增当前玩法规则、惩罚或档位变化；规则只在玩法库里，强度只来自上面真实状态。不要报数值、设备部件名或不存在的设备声音。';
    const out = await chat.autoPilotTurn({
      sid: sess.sid,
      narrationMode: true,
      systemReminder: '',
      message: '[系统·玩法实时推进] ' + grounded,
    });
    return out && out.ok ? out : null;
  } catch (_) { return null; }
}

function emit(type, payload) { try { bus.emit(type, payload); } catch (_) {} }
function intentWindowMsOf(engine) {
  return Math.max(0, Number(engine?.cfg?.edgingHoldMs) || 0);
}

function statusOf(sess, d) {
  const phase = { name: d.phaseName || (sess.plan[sess.phase] && sess.plan[sess.phase].name) || '开场' };
  return {
    sid: sess.sid, playId: sess.playId, title: sess.title, capability: sess.capability,
    deviceId: sess.deviceId || '',
    phaseIndex: sess.phase, phaseName: phase.name, totalPhases: sess.plan.length,
    intensity: d.intensity, ceiling: d.ceiling, running: true, tick: d.tick,
    sensor: d.lastSensor, looping: d.looping,
  };
}

function start(sid) {
  const chat = require('../routes/chat');
  const sess = chat.getPlaySession ? chat.getPlaySession(sid) : null;
  if (!sess) return false;
  stop(sid, true);

  let safety;
  try { safety = safetyService.getConfig(); } catch (_) { safety = { voltageMax: 50, durationMaxMs: 5000, cooldownMs: 3000 }; }
  const ceiling = clamp((strengthCeilingPercent(safety) / 100) * 255, 1, 255);
  const edging = chat.isEdgingPlayId ? chat.isEdgingPlayId(sess.playId) : false;

  // 用该玩法在游戏库里的真规则（manifest params 默认值）建引擎实例
  let engineCfg = {};
  try { engineCfg = playRegistry.getPlayParamsDefaults(sess.playId) || {}; } catch (_) {}
  const dm = (sess && sess.intensityRange) ? { intensityRange: sess.intensityRange } : {};
  const engine = gameEngine.createInstance(sess.playId, Object.assign({}, engineCfg, dm));
  // 起手就给一个温和的持续意图（开场档），让真机立刻连续收紧——而不是没传感器时傻等 5 秒冷却再慢爬（用户会觉得「几秒就停了」）。
  // 真规则仍保留：传感器读数一旦超过 criticalPressure，引擎照样寸止覆盖这个起手意图。
  const openingIntent = clamp(Math.round(Number(sess.intensityRange && sess.intensityRange[0]) || 0), 0, ceiling);
  gameEngine.setIntent(engine, openingIntent, ceiling, { holdMs: intentWindowMsOf(engine) });

  const d = {
    sess, sid, ceiling, engine,
    intensity: clamp(sess.intensityRange[0], 1, ceiling),
    tick: 0, lastTickAt: 0,
    phaseName: '开场',
    intentValue: clamp(Math.round(Number(sess.intensityRange && sess.intensityRange[0]) || 0), 0, ceiling),
    lastNarrateAt: 0,
    lastSensor: { sphincterPressure: 0, tiptoePressure: 0 },
    looping: edging,
    timer: null, stopping: false,
    openingFired: false, openingTimer: null,
  };
  drivers.set(sid, d);
  emit('start', statusOf(sess, d));

  const beat = async () => {
    if (d.stopping) return;
    const cur = chat.getPlaySession(sid);
    if (!cur) { stop(sid); return; }
    d.tick += 1;
    const now = Date.now();
    const dtSec = d.lastTickAt ? Math.max(0, (now - d.lastTickAt) / 1000) : 0;
    d.lastTickAt = now;
    d.lastSensor = readSensor(cur.deviceId || d.sess.deviceId || '');

    // —— 真规则：引擎按该玩法库的阈值/爬升/寸止算出下一拍强度 + 事件 ——
    const r = gameEngine.step(engine, d.lastSensor, dtSec, d.ceiling);
    d.intensity = r.intensity255;
    d.phaseName = r.phaseName;

    // 寸止/空拍：主动停设备；否则连续保持
    if (r.intensity255 <= 0) {
      await stopHold(cur);
    } else {
      await pushPulse(cur, r.intensity255);
    }
    emit('tick', { ...statusOf(cur, d), engine: r.runtime });

    // 引擎关键事件（边缘寸止/喘息开始/开始爬升）→ 让 AI 写「这一拍」的短旁白（节流）
    let narrateNow = false;
    let hint = '';
    if (Array.isArray(r.events) && r.events.length > 0) {
      const ev = r.events.find((e) => ['edging', 'delay-start', 'ramp-start', 'shock-fail'].includes(e.kind));
      if (ev) { hint = ev.message || ''; narrateNow = (now - d.lastNarrateAt) >= NARRATE_COOLDOWN_MS; emit('phase', statusOf(cur, d)); }
    }
    if (narrateNow) {
      d.lastNarrateAt = now;
      void narrate(cur, { intensity255: r.intensity255, target255: r.target255, phaseName: d.phaseName, events: r.events, runtime: r.runtime, sensor: d.lastSensor }).then((out) => {
        if (out && out.reply) emit('narration', { sid, reply: out.reply, commands: [], engineEvent: hint });
      });
    }
    return r;
  };

  // 本地玩法引擎走持续保持路径：节拍要贴近真 loop，本身不吃自由 AI 的冷却窗口。
  const period = RHYTHM_MS;
  d.timer = setInterval(() => { void beat(); }, period);

  // 起手：先用引擎算一拍让设备立刻进入连续保持（取代旧的 400ms 短促输出），
  // 稍后让 AI 说一句短开场（旁白模式），把球抛给用户，等用户回应 = 过程感。
  void beat();
  emit('phase', { ...statusOf(sess, d), value: openingIntent, ceiling, route: 'game' });
  emitConfig(d);
  d.openingTimer = setTimeout(() => {
    d.openingTimer = null;
    d.lastNarrateAt = Date.now();
    void narrate(sess, { intensity255: d.intensity, phaseName: '开场', events: [], runtime: {}, sensor: d.lastSensor }).then((out) => {
      if (out && out.reply) emit('narration', { sid, reply: out.reply, commands: [], engineEvent: 'opening' });
    });
  }, OPENING_DELAY_MS);

  logger.info('play-driver', `start ${sess.playId} sid=${sid} ceiling=${ceiling} loop=${d.looping} period=${period}ms`);
  return true;
}

// AI 编剧意图落地：把 set_output(value) 当成「小念想把这个强度保持住」交给引擎。
// 引擎按真规则钳制（封顶 ceiling + 超压寸止），tick 循环会持续把该强度保持到真机——
// 不再是一次性 400ms 脉冲就停。这把「AI 说加一档」与「真机真的加一档」对接起来。
function applyIntent(sid, value, capability) {
  const d = drivers.get(sid);
  if (!d) return { ok: false, error: { code: 'PLAY_NOT_RUNNING', message: '玩法未运行' } };
  const cap = String(capability || d.sess.capability || 'strength');
  if (cap !== 'strength') return { ok: false, error: { code: 'CAP_NOT_STRENGTH', message: '仅 strength 玩法支持意图驱动' } };
  const v = clamp(Number(value) || 0, 0, 255);
  const holdMs = intentWindowMsOf(d.engine);
  gameEngine.setIntent(d.engine, v, d.ceiling, { holdMs });
  d.intentValue = v;
  d.phaseName = v > 0 ? '收紧' : '空拍';
  emit('phase', statusOf(d.sess, d));
  logger.info('play-driver', `applyIntent sid=${sid} intent=${v} ceiling=${d.ceiling}`);
  return { ok: true, intent: v, ceiling: d.ceiling, holdMs, sustained: true, note: holdMs > 0 ? `已交给引擎保持 ${holdMs}ms 后再回到传感器节奏` : '已交给引擎持续保持' };
}

function stop(sid, silent) {
  aiTurnControl.invalidateTurns({
    sessionId: String(sid || 'default'),
    kinds: ['local-narration'],
    reason: 'local-play-stopped',
  });
  const d = drivers.get(sid);
  if (!d) return false;
  d.stopping = true;
  if (d.timer) { clearInterval(d.timer); d.timer = null; }
  if (d.openingTimer) { clearTimeout(d.openingTimer); d.openingTimer = null; }
  drivers.delete(sid);
  void deviceSpiritService.stopOutput({
    deviceId: d.sess.deviceId || '',
    source: 'system',
    recordAudit: false,
    note: '玩法结束·停输出',
  }).catch((error) => {
    logger.error('[play-end-stop-unconfirmed]', d.sess.deviceId || '', error?.code || error?.message || error);
  });
  if (!silent) emit('end', { sid, playId: d.sess.playId });
  logger.info('play-driver', `stop sid=${sid}`);
  return true;
}

function haltForEmergency(options = {}) {
  const targetId = String(options?.deviceId || '').trim();
  let halted = 0;
  for (const sid of Array.from(drivers.keys())) {
    const d = drivers.get(sid);
    if (!d) continue;
    const boundDeviceId = String(d?.sess?.deviceId || '').trim();
    if (targetId && boundDeviceId !== targetId) continue;
    aiTurnControl.invalidateTurns({
      sessionId: String(sid || 'default'),
      kinds: ['local-narration'],
      reason: 'local-play-emergency-stop',
    });
    d.stopping = true;
    if (d.timer) { clearInterval(d.timer); d.timer = null; }
    if (d.openingTimer) { clearTimeout(d.openingTimer); d.openingTimer = null; }
    drivers.delete(sid);
    halted += 1;
    try { emit('end', { sid, playId: (d.sess && d.sess.playId) || '', deviceId: boundDeviceId, emergency: true }); } catch (_) {}
  }
  if (targetId) logger.info('play-driver', `haltForEmergency device=${targetId} halted=${halted}`);
  else logger.info('play-driver', `haltForEmergency all halted=${halted}`);
  return halted;
}

// 急停专用：停掉所有玩法循环的 timer/开场定时器并清空 driver，但不调 stopOutput——
// 设备 stop 由 deviceSpiritService.stopOutput 统一下发，避免递归覆盖。
function haltAll() {
  haltForEmergency({});
}

function haltDevice(deviceId = '') {
  return haltForEmergency({ deviceId });
}

function isRunning(sid) { return drivers.has(sid); }
function getStatus(sid) { const d = drivers.get(sid); return d ? statusOf(d.sess, d) : null; }
function listStatuses() {
  return Array.from(drivers.values()).map((d) => statusOf(d.sess, d));
}

// 玩法引擎参数：让用户在前端「看得见、调得动」。改完热更新到正在运行的引擎实例，下一拍生效。
const TUNABLE = ['criticalPressure','edgingDwellMs','edgingHoldMs','rampRate','intentRampRate','lowPressureDelay','maxMotorIntensity','gradualIncrease','sensitivity'];
const TUNABLE_RANGES = {
  criticalPressure: [0, 100],
  edgingDwellMs: [100, 60000],
  edgingHoldMs: [0, 60000],
  rampRate: [0, 255],
  intentRampRate: [0, 255],
  lowPressureDelay: [0, 60],
  maxMotorIntensity: [0, 255],
  gradualIncrease: [0, 255],
  sensitivity: [0.01, 10],
};
function cfgOf(d) {
  const c = d.engine.cfg || {};
  const rt = d.engine.rt || {};
  return {
    intentTarget: Number(d.intentValue) || 0,
    ceiling: d.ceiling,
    baselinePressure: Number(rt.baselinePressure) || 0,
    baselinePressureRaw: Number(rt.baselinePressureRaw) || 0,
    criticalPressure: Number(c.criticalPressure) || 0,
    edgingDwellMs: Number(c.edgingDwellMs) || 0,
    edgingHoldMs: Number(c.edgingHoldMs) || 0,
    rampRate: Number(c.rampRate) || 0,
    intentRampRate: Number(c.intentRampRate) || 0,
    lowPressureDelay: Number(c.lowPressureDelay) || 0,
    maxMotorIntensity: Number(c.maxMotorIntensity) || 0,
    gradualIncrease: Number(c.gradualIncrease) || 0,
    sensitivity: Number(c.sensitivity) || 0,
    currentPressure: Number(rt.currentPressure) || 0,
    currentPressureRaw: Number(rt.currentPressureRaw) || 0,
    pressureScale: Number(rt.pressureScale) || 100,
    squeezePressure: Number(rt.squeezePressure) || 0,
    stopPressure: Number(rt.stopPressure) || 0,
    stopPressureRaw: Number(rt.stopPressureRaw) || 0,
    gapToStop: Number(rt.gapToStop) || 0,
    rawGapToStop: Number(rt.rawGapToStop) || 0,
  };
}
function emitConfig(d) { try { bus.emit('config', { sid: d.sid, playId: (d.sess && d.sess.playId) || '', ...cfgOf(d) }); } catch (_) {} }
function getCfg(sid) { const d = drivers.get(sid); return d ? cfgOf(d) : null; }
function setCfg(sid, patch) {
  const d = drivers.get(sid);
  if (!d) return false;
  const c = d.engine.cfg || (d.engine.cfg = {});
  let holdWindowTouched = false;
  const applied = [];
  const requestedKeys = new Set(Object.keys((patch && typeof patch === 'object') ? patch : {}).filter((key) => !['sessionId', 'patch'].includes(key)));
  if (patch && typeof patch === 'object') {
    for (const k of TUNABLE) {
      if (k in patch && patch[k] !== undefined && patch[k] !== null && !Number.isNaN(Number(patch[k]))) {
        const [lo, hi] = TUNABLE_RANGES[k] || [-Infinity, Infinity];
        c[k] = Math.max(lo, Math.min(hi, Number(patch[k])));
        applied.push({ key: k, value: c[k] });
        if (k === 'edgingHoldMs') holdWindowTouched = true;
      }
    }
    if ('intentTarget' in patch && patch.intentTarget !== undefined && patch.intentTarget !== null) {
      const v = clamp(Number(patch.intentTarget) || 0, 0, d.ceiling);
      gameEngine.setIntent(d.engine, v, d.ceiling, { holdMs: intentWindowMsOf(d.engine) });
      d.intentValue = v;
      d.phaseName = v > 0 ? '收紧' : '空拍';
      applied.push({ key: 'intentTarget', value: v });
    } else if (holdWindowTouched && d.engine?.rt?.intentTarget != null) {
      gameEngine.setIntent(d.engine, Number(d.intentValue) || 0, d.ceiling, { holdMs: intentWindowMsOf(d.engine) });
    }
  }
  emitConfig(d);
  const config = cfgOf(d);
  const appliedKeys = new Set(applied.map((item) => item.key));
  const ignored = Array.from(requestedKeys).filter((key) => !appliedKeys.has(key));
  logger.info('play-driver', `setCfg sid=${sid} applied=${JSON.stringify(applied)} ignored=${JSON.stringify(ignored)} cfg=${JSON.stringify(config)}`);
  return { ok: true, applied, ignored, config };
}


function onTick(handler) { if (typeof handler !== 'function') return () => {}; bus.on('tick', handler); return () => bus.off('tick', handler); }
function onPhase(handler) { if (typeof handler !== 'function') return () => {}; bus.on('phase', handler); return () => bus.off('phase', handler); }
function onNarration(handler) { if (typeof handler !== 'function') return () => {}; bus.on('narration', handler); return () => bus.off('narration', handler); }
function onStart(handler) { if (typeof handler !== 'function') return () => {}; bus.on('start', handler); return () => bus.off('start', handler); }
function onEnd(handler) { if (typeof handler !== 'function') return () => {}; bus.on('end', handler); return () => bus.off('end', handler); }
function onConfig(handler) { if (typeof handler !== 'function') return () => {}; bus.on('config', handler); return () => bus.off('config', handler); }

function stopAll() { for (const sid of Array.from(drivers.keys())) stop(sid); }

// 安全封顶变更后调用：用新 ceiling 重算每个运行中玩法的封顶 + 重钳 intent，并广播 config 给前端，
// 让「上面安全上限」和「下面设备实时控制」始终同一份口径、同步更新。
function reclampAll(newCeiling255) {
  const ce = Math.max(1, Math.min(255, Math.round(Number(newCeiling255) || 255)));
  for (const d of drivers.values()) {
    d.ceiling = Math.max(1, Math.min(255, ce || 1));
    if (d.intentValue != null) {
      const v = clamp(Number(d.intentValue) || 0, 0, d.ceiling);
      gameEngine.setIntent(d.engine, v, d.ceiling, { refreshWindow: false });
      d.intentValue = v;
    }
    emitConfig(d);
  }
  logger.info('play-driver', `reclampAll ceiling=${ce}`);
}


module.exports = {
  start, stop, isRunning, getStatus, listStatuses, stopAll, haltAll, haltDevice, applyIntent, getCfg, setCfg, reclampAll, readSensor,

  onTick, onPhase, onNarration, onStart, onEnd, onConfig,
  RHYTHM_MS, PULSE_HOLD_MS,
};
try { deviceSpiritService.onEmergencyStop((options = {}) => haltForEmergency(options)); } catch (_) {}
