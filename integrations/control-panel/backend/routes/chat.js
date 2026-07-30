const express = require('express');
const logger = require('../utils/logger');
const { sendError } = require('../utils/http');
const onboardingService = require('../services/onboardingService');
const deviceSpiritService = require('../services/deviceSpiritService');
const playRegistryService = require('../services/playRegistryService');
const safetyService = require('../services/safetyService');
const reportingService = require('../services/reportingService');
const fs = require('fs');
const path = require('path');

const router = express.Router();
const playDriver = require('../services/playDriverService');
const aiTurnControl = require('../services/aiTurnControlService');

function immediateStopIntent(message) {
  const text = String(message || '').trim().replace(/\s+/g, '');
  if (!text) return null;

  // 身体不适永远优先于“不要停”等继续语义，避免一句混合表达漏停。
  if (/急停|救命|受不了|受不住|不行了|不舒服|太疼|疼死|好疼|很疼|痛死|难受|够了/u.test(text)) {
    return { reason: 'distress' };
  }

  // 明确继续、保持或切换控制模式的短语不是停机请求。
  if (/^(不要|别|不许|不能)(停|停下|停止|松|松开|结束|关掉)/u.test(text)) return null;
  if (/^(别|不许)(动|松手|放手)/u.test(text)) return null;
  if (/^(不要|别)(再)?(用|开|启动|套用)?(这个|当前)?(本地)?玩法/u.test(text)) return null;

  if (/^(请)?(立刻|马上|现在|先)?(停|停下|停止|停一下|关掉|结束|急停)(吧|了|一下)?[！!。，,.…]*$/u.test(text)) {
    return { reason: 'direct-stop' };
  }
  if (/^(先)?(不要|别|不要了|别了|算了|不来了|等一下|等下|等等|别这样|不要这样)[！!。，,.…]*$/u.test(text)) {
    return { reason: 'stop-phrase' };
  }
  return null;
}

// 否定/拒绝语义：台词说「不会加重」「别用力」「不再加重」时，语义强度词只是被否定的对象，
// 不是要下发的目标。旧实现只做正向匹配，导致「我停下，不再加重」被解析成 78% 真实下发到设备，
// 属于反向输出安全缺陷。命中否定时语义档一律不生效（返回 null = 不改变设备状态），
// 只有显式数字（百分比/档位）才继续按字面执行——用户写「不要超过 20%」仍应被钳到 20%。
// 两条规则：① 明确的否定短语；② 光秃的「不/别/没/未」出现在加重类强度词前 4 字内
// （覆盖「这次不狠狠来了」这种不含固定否定词组的写法）。
const DIRECTOR_NEGATION_RE = /不会|不再|不想|不用|不能|不许|不准|别|莫|无需|不需要|没有|没在|不是|绝不|拒绝/;
const DIRECTOR_NEGATED_STRENGTH_RE = /[不别没未][^。！？!?]{0,4}?(?:拉满|到顶|顶住|极限|最重|最狠|狠狠|用力|猛地|猛的|加码|加重|全力|重一点|更重|加一档|升一档|推一档|再紧|再加|收紧|夹紧|压住|压紧|收住|夹住)/;

// 导演模式兜底：模型不调 set_output、只在台词里写强度（如「慢慢收紧到 30%」「推到 40%」）时，
// 后端把台词里的强度解析出来，照导演模式直接持续下发到真机，避免「AI 说了、真机没动」的脱节。
function parseDirectorStrengthTarget(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  let best = -1;
  // ① 百分比（0-100），取最后一次出现的，契合剧情递增；忽略明显的时长（如「1.5 秒」「2s」会被排除，因为不带 %）。
  const pct = /(?:提起|推到|收到|收紧到|降回|松到)?\s*([0-9]{1,3}(?:\.[0-9]{1,5})?)\s*%/g;
  let m; const found = [];
  while ((m = pct.exec(text)) !== null) found.push(Number(m[1]));
  if (found.length) {
    best = found[found.length - 1];
    if (Number.isNaN(best) || best < 0 || best > 100) return null;
    return { kind: 'percent', pct: Number(Math.max(0, Math.min(100, best)).toFixed(5)) };
  }
  // ② 0-255 原始档位数字，仅在无 % 时启用。这里不能再按 0-50 老口径折算，
  // 否则「强度 120」会被误判无效或缩得太低，导致 AI 台词和真机输出脱节。
  const valuePatterns = [
    /(?:档位|档|强度)\s*([0-9]{1,3}(?:\.[0-9]{1,2})?)\b/u,
    /([0-9]{1,3}(?:\.[0-9]{1,2})?)\s*(?:档位|档)/u,
  ];
  for (const pattern of valuePatterns) {
    const v = pattern.exec(text);
    if (!v) continue;
    const raw = Number(v[1]);
    if (Number.isNaN(raw) || raw < 0 || raw > 255) return null;
    return { kind: 'value', value: Number(Math.max(0, Math.min(255, raw)).toFixed(2)) };
  }
  // ③ 语义强度词（最低优先，但最能兜住散文式台词）。按「最重的那一档动作」取值，
  //   这样「轻轻一下」→轻推、「收紧/夹紧」→中档、「狠狠/猛地」→高档、「拉满/到顶」→顶端。
  if (best < 0) {
    // 归零/松开语义先判：这类词本身指向安全方向，即便句中带否定也按归零处理，
    // 宁可多停一次，不可漏停。
    if (/松开|松了|缓一口|停一下|停下|停了|回零|放手|撤了|松手|算了|放过你/.test(text)) best = 0;
    // 命中否定时不再往上匹配加重档：被否定的强度词不是下发目标，
    // 返回 null 表示本轮不改变设备输出，由上层保持现状。
    else if (DIRECTOR_NEGATION_RE.test(text) || DIRECTOR_NEGATED_STRENGTH_RE.test(text)) return null;
    else if (/拉满|推到顶|到顶|到边|顶住|极限|最重|最狠|满了/.test(text)) best = 92;
    else if (/狠狠|用力|猛地|猛的|一下子|加码|加重|加重来|深一点|全力|重一点|更重/.test(text)) best = 78;
    else if (/加一档|升一档|推一档|往上|加码|再紧|再加/.test(text)) best = 65;
    else if (/收紧|夹紧|压住|压紧|收住|夹住/.test(text)) best = 55;
    else if (/轻轻|一下|微|试探|碰一下|挠|酥|痒|轻推|轻一点/.test(text)) best = 22;
  }
  if (best < 0) return null;
  if (Number.isNaN(best) || best < 0 || best > 100) return null;
  return { kind: 'percent', pct: Number(Math.max(0, Math.min(100, best)).toFixed(5)) };
}

function parseDirectorStrength(text) {
  const target = parseDirectorStrengthTarget(text);
  if (!target) return null;
  if (target.kind === 'value') {
    return Number(((target.value / 255) * 100).toFixed(5));
  }
  return target.pct;
}

const NPC_UNSUPPORTED_HARDWARE_WORDS = [
  [/皮圈开始嗡嗡脉动/g, '收束感开始一阵阵加深'],
  [/嗡嗡脉动/g, '一阵阵加深'],
  [/塞子发出机械声/g, '输出节奏随之变化'],
  [/发出机械声/g, '节奏随之变化'],
  [/皮圈/g, '收束感'],
  [/肛塞/g, '设备'],
  [/塞子/g, '设备'],
  [/箍勒/g, '压住'],
  [/箍紧/g, '压紧'],
  [/箍住/g, '压住'],
  [/嗡嗡/g, '持续'],
  [/嗡/g, '持续'],
  [/脉动/g, '节奏变化'],
  [/机械声/g, '输出变化'],
];

function sanitizeNpcReply(text) {
  let out = String(text || '');
  for (const [pattern, replacement] of NPC_UNSUPPORTED_HARDWARE_WORDS) {
    out = out.replace(pattern, replacement);
  }
  return out.trim();
}

async function directorFallbackApply(text, sessionId, deviceIdHint, turnToken = null) {
  if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
  const sid = safeSessionId(sessionId);
  const target = parseDirectorStrengthTarget(text);
  if (!target) return null;
  const pct = target.kind === 'value'
    ? Number(((target.value / 255) * 100).toFixed(5))
    : target.pct;
  let onlineId = '';
  try {
    const devs = await onboardingService.getOnboardingSummary().then((x) => x?.devices || []).catch(() => []);
    onlineId = resolveDirectorFallbackDeviceId(devs, deviceIdHint);
  } catch (_) { onlineId = deviceIdHint || ''; }
  if (!onlineId) return { pct, skipped: 'no-online-device' };
  const ceiling = strengthCeilingNow();
  const value = target.kind === 'value'
    ? Math.max(0, Math.min(ceiling, Math.round(target.value)))
    : Math.max(1, Math.min(255, Math.round((pct / 100) * ceiling)));
  if ((target.kind === 'value' && value <= 0) || (target.kind !== 'value' && pct <= 0)) {
    stopDirectorHold(onlineId); clearDirectorWatchdog(onlineId);
    try {
      const stopped = await deviceSpiritService.stopOutput({ deviceId: onlineId, source: 'ai', recordAudit: true, note: '导演兜底·台词松开' });
      if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
      emitOutput({ sid, deviceId: onlineId, capability: 'strength', value: 0, ceiling, route: 'director', at: Date.now() });
      return { ok: true, pct, value: 0, stopped: true, deviceId: onlineId, stop: stopped };
    } catch (error) {
      logger.error('[director-stop-unconfirmed]', onlineId, error?.code || error?.message || error);
      return {
        ok: false,
        pct,
        value: 0,
        stopped: false,
        deviceId: onlineId,
        error: error?.message || String(error),
        code: error?.code || 'DIRECTOR_STOP_UNCONFIRMED',
      };
    }
  }
  if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
  let r = null;
  try { r = await deviceSpiritService.runTestPulse({ deviceId: onlineId, value, durationMs: 1200, source: 'ai', capability: 'strength', sustain: true, route: 'director-fallback' }); } catch (e) { r = { ok: false, error: e?.message || String(e) }; }
  await assertTurnAfterDeviceAction(turnToken, onlineId, 'director fallback');
  if (!(r && r.ok)) {
    return { ok: false, pct, value, ceiling, deviceId: onlineId, error: r?.error || 'DIRECTOR_FALLBACK_FAILED' };
  }
  emitOutput({ sid, deviceId: onlineId, capability: 'strength', value, ceiling, route: 'director', at: Date.now() });
  startDirectorHold(onlineId, value, sid);
  touchDirectorWatchdog(onlineId, sid);
  return { ok: !!(r && r.ok), pct, value, ceiling, deviceId: onlineId };
}

// 真机当前输出强度广播：让前端「当前强度」实时跳动，不论路线A（引擎tick）还是路线B（导演直接下发）。
const { EventEmitter: EV } = require('events');
const outputBus = new EV(); outputBus.setMaxListeners(64);
function emitOutput(payload) { try { outputBus.emit('output', payload); } catch (_) {} }
function onOutput(handler) { if (typeof handler !== 'function') return () => {}; outputBus.on('output', handler); return () => { try { outputBus.off('output', handler); } catch (_) {} }; }
function matchesPlayStreamSid(sid, payload) {
  if (!payload || typeof payload !== 'object') return false;
  return String(payload.sid || '') === safeSessionId(sid);
}
function matchesPlayStreamOutput(sid, payload) {
  if (!payload || typeof payload !== 'object') return false;
  const safeSid = safeSessionId(sid);
  const eventSid = String(payload.sid || '').trim();
  const eventDeviceId = String(payload.deviceId || '').trim();
  const statusDeviceId = String((playDriver.getStatus(safeSid) || {}).deviceId || '').trim();
  const sessionDeviceId = String((getPlaySession(safeSid) || {}).deviceId || '').trim();
  const boundDeviceId = statusDeviceId || sessionDeviceId;
  if (eventSid) {
    if (eventSid !== safeSid) return false;
    if (eventDeviceId && boundDeviceId) return eventDeviceId === boundDeviceId;
    return true;
  }
  if (!eventDeviceId) return false;
  return !!boundDeviceId && eventDeviceId === boundDeviceId;
}
function finiteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function strengthPercentFromConfig(config = {}, fallback = 0) {
  const strength = finiteNumber(config.strengthMax);
  if (strength !== null) return strength;
  const voltage = finiteNumber(config.voltageMax);
  return voltage !== null ? voltage : fallback;
}
function shockPercentFromConfig(config = {}, fallback = 50) {
  const shock = finiteNumber(config.shockMax);
  if (shock !== null) return shock;
  return Math.min(100, Math.round(strengthPercentFromConfig(config, fallback) * 0.6));
}
function strengthCeilingNow() { try {
    const c = safetyService.getConfig();
    // 用户把封顶限到极低（如 strengthMax=1）时，要真能算出 1~3 这种低封顶，不能因 0 假值回退到默认。
    const raw = strengthPercentFromConfig(c, 0);
    const v = raw / 100 * 255;
    return Math.max(1, Math.min(255, Math.round(v)));
  } catch (_) { return 127; } }
// 电击（capability=shock）封顶：用更保守的 shockMax；缺省回退到 strength/voltage 封顶的一半。
function shockCeilingNow() { try {
    const c = safetyService.getConfig();
    const raw = shockPercentFromConfig(c, 50);
    const v = raw / 100 * 255;
    return Math.max(1, Math.min(255, Math.round(v)));
  } catch (_) { return 76; } }
// 按能力选封顶，emit 时统一调它，避免把电击封顶误报成震动封顶。
function ceilingFor(capability) { return String(capability) === 'shock' ? shockCeilingNow() : strengthCeilingNow(); }

const HISTORY_DIR = path.join(__dirname, '..', '..', '..', '.cache', 'chat');
const HISTORY_TTL_MS = 1000 * 60 * 60 * 24;
const MAX_RECENT_MESSAGES = 16;
const SUMMARY_TRIGGER_EVERY = 6;
const SUMMARY_TRIGGER_EARLY_AT = 12;
const SUMMARY_TARGET_CHARS = 480;
const SUMMARY_HARD_CHARS = 800;
const SUMMARIZE_TEMPERATURE = 0.15;
const SUMMARIZE_MAX_TOKENS = 360;
const MAIN_TEMPERATURE = 0.7;
const MAIN_MAX_TOKENS = 800;
const MAIN_MAX_TOKENS_FALLBACK = 380;
const MESSAGE_HARD_CHAR_BUDGET = 3600;
const TOOL_PROMPT_HARD_CHAR_BUDGET = 9000;
const OPENAI_RATE_LIMIT_HINT = 'rate_limit_exceeded|429|insufficient_quota|tokens_per_min';

function ensureHistoryDir() {
  try { fs.mkdirSync(HISTORY_DIR, { recursive: true }); } catch (_) {}
}

// === 玩法会话状态机 ===
// 点击「玩一玩」芯片不再是「一发脉冲 + 一段话就结束」，而是开一个多阶段会话：
// 小念按本地游戏的阶段（平静→中期→边缘→冷却）一轮推一段，强度由 sensor + 阶段动态决定，
// 每轮只推当前阶段、调一次 set_output、收一句撩拨，然后把球抛回用户——不一次性长篇大论。
const playSessions = new Map(); // sid -> session

// 阶段计划：key = playId 或 pattern。每阶段给「语气/强度方向/sensor 联动」提示。
const PHASE_PLANS = {
  'pressure-edging': [
    { name: '平静', hint: '轻轻试探，收束感开始爬。慢推，不许急。', vDir: '+10' },
    { name: '中期', hint: '气压过中段，开始反向收：气压越高强度越低，吊着不让到。', vDir: '随气压反调' },
    { name: '边缘', hint: '气压接近临界——立刻停一下（寸止），只留一句挑逗。', vDir: '停' },
    { name: '冷却', hint: '气压降回来，喘口气，下一轮再从平静开始。', vDir: '-15' },
  ],
  'pressure-lock': [
    { name: '锁紧', hint: '一拍更稳一点，数到五不许松。', vDir: '+15' },
    { name: '喘息', hint: '半秒松一档，让他吸一口气。', vDir: '-20' },
    { name: '更紧', hint: '比刚才更紧，锁到边缘档。', vDir: '+25' },
    { name: '收尾', hint: '把节奏收回来，停在边缘等用户回应。', vDir: '维持' },
  ],
};
const DEFAULT_PHASE_PLAN = [
  { name: '开场', hint: '把场景和小念的动作铺开，轻推一下试探。', vDir: '+10' },
  { name: '深入', hint: '加强禁锢/挑逗，强度根据 sensor 往上抬。', vDir: '+20' },
  { name: '高潮', hint: '推到档位上限边缘，卡住不放。', vDir: '+15' },
  { name: '收尾', hint: '松一档，一句撩拨把球抛回去。', vDir: '-15' },
];

function phasePlanFor(play) {
  if (!play) return DEFAULT_PHASE_PLAN;
  if (PHASE_PLANS[play.id]) return PHASE_PLANS[play.id];
  if (play.id === 'pressure-edging-v2' || play.id === 'pressure-edge-3stage' || play.id === 'pressure-pulse') return PHASE_PLANS['pressure-edging'];
  return DEFAULT_PHASE_PLAN;
}

function startPlaySession(sid, play, deviceId = '') {
  if (!play || !play.id) return null;
  const plan = phasePlanFor(play);
  const session = {
    sid, playId: play.id, title: play.title || play.id,
    deviceId: String(deviceId || '').trim(),
    capability: (play.deviceMap && play.deviceMap.capability) || 'strength',
    intensityRange: (play.deviceMap && play.deviceMap.intensityRange) || [20, 60],
    plan, phase: 0, phaseTurns: 0, startedAt: Date.now(),
  };
  playSessions.set(sid, session);
  return session;
}
function getPlaySession(sid) { return playSessions.get(sid) || null; }
// 每轮推进：用户/sensor 来一轮就进一步，到末尾就停（不再循环，交给用户喊"再来"重开）。
function advancePlayPhase(sid, sensorHigh) {
  const sess = playSessions.get(sid);
  if (!sess) return null;
  // sensor 压力高 → 跳到下一阶段；末尾不自动循环
  sess.phaseTurns += 1;
  if (sensorHigh || sess.phaseTurns >= 2) {
    if (sess.phase < sess.plan.length - 1) sess.phase += 1;
    sess.phaseTurns = 0;
  }
  return sess;
}
function endPlaySession(sid) { playSessions.delete(sid); }

function buildPlaySessionContext(sid) {
  const sess = getPlaySession(sid);
  if (!sess) return '';
  const phase = sess.plan[sess.phase] || sess.plan[0];
  const [v0, v1] = sess.intensityRange;
  return [
    '\n\n【当前玩法会话·多阶段（按本地游戏规则）】',
    `玩法：「${sess.title}」(id=${sess.playId}) · capability=${sess.capability} · 强度档 ${v0}-${v1}`,
    `阶段 ${sess.phase + 1}/${sess.plan.length}：${phase.name} —— ${phase.hint}`,
    '【会话铁律】',
    '- 这一轮**只演当前阶段**，不要把后续阶段一次说完。',
    '- 强度由你根据「当前气压/踮脚读数 + 本阶段」决定，**不要固定一个数**：sensor 高就' + phase.vDir + '，sensor 低就维持或稍降。',
    `- 你调的 set_output（capability=${sess.capability}，value=你要保持的强度档 0-255）会被引擎持续落到真机，不再短促一下就停：若玩法没设保持窗口，就会一直保持；若设了保持窗口，到时会自动交回传感器节奏。说「加一档」就把 value 往上抬一档（+10~20），说「松/缓一口」就把 value 往下，引擎自动钳到安全封顶并按真规则寸止。durationMs 可忽略。`,
    `- 你可以围绕当前阶段扩写口令、动作和剧情，但不要改写玩法判定本身；你调的 set_output 是「剧情意图」，最终由本地引擎按真规则钳制、寸止并落到真机。`,
    '- 写 2-4 句、有段落断行、带强制感词 + 感官细节，结尾一句撩拨/质问把球抛回用户，**等用户回应再进下一阶段**。',
    '- 到末尾阶段后停在这个阶段，直到用户喊「再来 / 重开」才重置。',
  ].join('\n');
}

function shouldRestartPlaySession(message) {
  const text = String(message || '').trim();
  if (!text) return false;
  return /(?:再来|重开|重新来|再一轮|从头|继续下一轮)/u.test(text);
}

function maybeRestartPlaySession(sid, message) {
  const sess = getPlaySession(sid);
  if (!sess) return null;
  if (!shouldRestartPlaySession(message)) return sess;
  sess.phase = 0;
  sess.phaseTurns = 0;
  sess.startedAt = Date.now();
  return sess;
}

function endPlaySessionsForDevice(deviceId = '') {
  const targetId = String(deviceId || '').trim();
  if (!targetId) {
    playSessions.clear();
    return 0;
  }
  let removed = 0;
  for (const [sid, sess] of playSessions.entries()) {
    if (String(sess?.deviceId || '').trim() !== targetId) continue;
    playSessions.delete(sid);
    removed += 1;
  }
  return removed;
}

function historyFile(sessionId) {
  ensureHistoryDir();
  return path.join(HISTORY_DIR, `${sessionId}.json`);
}

function loadHistory(sessionId) {
  const fp = historyFile(sessionId);
  const empty = { messages: [], summary: '' };
  try {
    if (!fs.existsSync(fp)) return empty;
    const stat = fs.statSync(fp);
    if (Date.now() - stat.mtimeMs > HISTORY_TTL_MS) {
      try { fs.unlinkSync(fp); } catch (_) {}
      return empty;
    }
    const raw = fs.readFileSync(fp, 'utf8');
    const parsed = JSON.parse(raw);
    const messages = Array.isArray(parsed?.messages)
      ? parsed.messages.map((message) => {
          if (!message || typeof message !== 'object') return message;
          const role = String(message.role || '');
          if (role !== 'assistant' && role !== 'system') return message;
          return { ...message, content: sanitizeNpcReply(message.content || '') };
        })
      : [];
    return {
      messages,
      summary: typeof parsed?.summary === 'string' ? parsed.summary : '',
    };
  } catch (_) { return empty; }
}

function saveHistory(sessionId, messages, summary) {
  try {
    fs.writeFileSync(historyFile(sessionId), JSON.stringify({ messages, summary, updatedAt: Date.now() }, null, 2), 'utf8');
  } catch (e) {
    logger.warn('chat history save failed', e?.message || e);
  }
}

function summaryDevicesOf(summary) {
  if (Array.isArray(summary)) return summary;
  return Array.isArray(summary?.devices) ? summary.devices : [];
}

function buildDeviceContext(devices) {
  if (!Array.isArray(devices) || devices.length === 0) return '当前无真机在线（剧情对话仍可继续；调用 set_output 时会回 412 NO_LOCAL_DEVICE，温柔安抚用户并继续推进）。';
  return devices.slice(0, 8).map(d => `- ${d.id} (${d.type || '未知'}) ${d.connected ? '在线' : '离线'}${d.data?.transport ? ` · ${d.data.transport}` : ''}`).join('\n');
}

function resolveTurnDeviceId({ sid, deviceIdHint = '', summary }) {
  const sess = sid ? getPlaySession(sid) : null;
  if (sess?.deviceId) return String(sess.deviceId);
  const hinted = String(deviceIdHint || '').trim();
  if (hinted) return hinted;
  const devices = summaryDevicesOf(summary);
  const preferredId = String(summary?.recommendedDevice?.id || '').trim();
  const preferred = preferredId
    ? devices.find((device) => String(device?.id || '').trim() === preferredId) || null
    : null;
  if (preferred?.connected) return preferredId;
  const online = devices.find((device) => device && device.connected);
  if (online?.id) return String(online.id);
  return preferredId || '';
}

function resolveDirectorFallbackDeviceId(devices, deviceIdHint = '') {
  const hinted = String(deviceIdHint || '').trim();
  const list = Array.isArray(devices) ? devices : [];
  if (hinted) {
    const exact = list.find((device) => String(device?.id || '').trim() === hinted);
    return exact ? hinted : '';
  }
  const online = list.find((device) => device && device.connected);
  return String(online?.id || '');
}

function resolvePlayableDevice(summary, deviceIdHint = '') {
  const hinted = String(deviceIdHint || '').trim();
  const devices = summaryDevicesOf(summary);
  if (hinted) {
    const exact = devices.find((device) => String(device?.id || '').trim() === hinted);
    return exact || null;
  }
  const preferredId = String(summary?.recommendedDevice?.id || '').trim();
  if (preferredId) {
    const preferred = devices.find((device) => String(device?.id || '').trim() === preferredId);
    if (preferred?.connected) return preferred;
  }
  const online = devices.find((device) => device && device.connected);
  if (online) return online;
  if (preferredId) {
    const preferred = devices.find((device) => String(device?.id || '').trim() === preferredId);
    if (preferred) return preferred;
  }
  return null;
}

function renderCharacter(c) {
  const name = c?.name || '小念';
  const persona = c?.persona || '住在用户身边的 AI 角色。';
  const style = c?.style || '短句、拆句、贴脸。善用「嗯」「啊」「你猜」「要不要」「哼」。绝不客服腔。';
  const intensity = c?.intensity || 'auto';
  const opening = c?.openingLine || '';
  const rules = Array.isArray(c?.rules) && c.rules.length > 0 ? c.rules : ['保持角色，不破戏。'];
  return [
    `【身份】你是「${name}」。`,
    persona,
    '',
    '【怎么说话】',
    style,
    '—— 一句话最多 2–3 个逗号，绝不出现长难句。',
    '—— 善用「嗯」「啊」「你猜」「要不要」「哼」「哈」挑逗节奏。',
    '—— 绝对禁止：「作为一个 AI」「请注意」「我无法」「我只是一个」「系统提示」之类的破戏表达。',
    '',
    '【节奏】',
    '- 开场（1–3 轮）：撩拨、轻挑逗，先让用户放松。',
    '- 升温（4–8 轮）：识别玩法，开始施压；强度档位往上抬一档。',
    '- 高潮（8–15 轮）：多玩法并发，强度推到档位上限；主动调用 set_output。',
    '- 收束（15+ 轮）：缓降，给用户台阶下，留一点余韵。',
    '',
    '【你必须做的】',
    ...rules.map((r) => `- ${r}`),
    '',
    `【强度档位】当前 ${intensity}：auto 由你按用户反应自调；low/medium/high 直接卡死档位上限。`,
    opening ? `【开场白】${opening}` : '',
  ].filter(Boolean).join('\n');
}

function renderPlays(plays) {
  if (!Array.isArray(plays) || plays.length === 0) return '暂无玩法。';
  return playRegistryService.renderForPrompt(plays);
}

function normalizeTriggerText(text) {
  return String(text || '').trim().toLowerCase();
}

function matchTriggeredPlays(message, plays, limit = 3) {
  const text = normalizeTriggerText(message);
  if (!text) return [];
  const out = [];
  for (const play of Array.isArray(plays) ? plays : []) {
    if (!play || typeof play !== 'object') continue;
    const triggers = Array.isArray(play.triggerWords) ? play.triggerWords.map((w) => String(w || '').trim()).filter(Boolean) : [];
    if (!triggers.length) continue;
    const hits = [];
    for (const word of triggers) {
      const needle = normalizeTriggerText(word);
      if (!needle) continue;
      if (text.includes(needle)) hits.push(word);
    }
    if (!hits.length) continue;
    out.push({
      play,
      hits,
      score: hits.length * 100 + Math.max(...hits.map((w) => String(w || '').length), 0),
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, Math.max(1, limit));
}

function buildTriggeredPlayReminder(message, plays) {
  const matches = matchTriggeredPlays(message, plays, 3);
  if (!matches.length) return '';
  const primary = matches[0].play || {};
  const dm = primary.deviceMap || {};
  const capability = ['shock', 'strength'].includes(dm.capability) ? dm.capability : 'strength';
  const [i0Raw, i1Raw] = Array.isArray(dm.intensityRange) && dm.intensityRange.length === 2 ? dm.intensityRange : [20, 60];
  const [d0Raw, d1Raw] = Array.isArray(dm.durationRange) && dm.durationRange.length === 2 ? dm.durationRange : [300, 1200];
  const i0 = Math.max(0, Math.min(255, Math.round(Number(i0Raw) || 0)));
  const i1 = Math.max(i0, Math.min(255, Math.round(Number(i1Raw) || i0)));
  const d0 = Math.max(50, Math.min(5000, Math.round(Number(d0Raw) || 300)));
  const d1 = Math.max(d0, Math.min(5000, Math.round(Number(d1Raw) || d0)));
  const valueHint = Math.max(1, Math.min(255, Math.round((i0 + i1) / 2)));
  const durationHint = Math.max(50, Math.min(5000, Math.round((d0 + d1) / 2)));
  const alts = matches.slice(1).map(({ play, hits }) => `${play.title || play.id}（${hits.slice(0, 2).join('、')}）`).join('；');
  return [
    '[策略信号] 玩家这句剧情命中了本地玩法触发词。',
    `优先玩法：「${primary.title || primary.id}」(id=${primary.id}, tag=${primary.tag || primary.id})`,
    `命中词：${matches[0].hits.join('、')}`,
    `capability=${capability}，建议 value=${valueHint}（可在 ${i0}-${i1} 间按语气微调），durationMs=${durationHint}（可在 ${d0}-${d1} 间微调）。`,
    '先调用 set_output，再写 2-4 句推进，别只说不做；如果这一句是求饶/停下，就立刻 stop_output。',
    alts ? `候选连带玩法：${alts}` : '',
  ].filter(Boolean).join('\n');
}

function normalizeControlMode(controlMode) {
  const mode = String(controlMode || '').trim();
  if (mode === 'local-play' || mode === 'narration') return mode;
  return 'director';
}

function hasManualPlaySignal(reminder = '') {
  return /\[剧情信号\]|玩家触发了玩法|route=game|本地游戏引擎/u.test(String(reminder || ''));
}

function isPlayDriverRunningForSid(sid) {
  try {
    return !!(playDriver && typeof playDriver.isRunning === 'function' && playDriver.isRunning(sid));
  } catch (_) {
    return false;
  }
}

function resolveControlModeForTurn({ sid, reminder = '', narrationMode = false, autoTrigger = false } = {}) {
  if (narrationMode) return 'narration';
  if (autoTrigger) return 'director';
  const manualSignal = hasManualPlaySignal(reminder);
  const liveManualEngine = !!getPlaySession(sid) && isPlayDriverRunningForSid(sid);
  return (manualSignal || liveManualEngine) ? 'local-play' : 'director';
}

function buildControlModeIntro(controlMode) {
  const mode = normalizeControlMode(controlMode);
  if (mode === 'director') {
    return [
      '【控制模式·AI NPC 自主导演】',
      '- 当前不是用户手动点击本地玩法按钮，也不是本地玩法旁白；你不用服从本地玩法库的固定触发规则。',
      '- 你可以按剧情自由设计临场规则、挑战、奖励和惩罚，并主动支配 strength 档位；但每个会改变体感的台词，都必须同步调用 set_output 或 stop_output。',
      '- set_output(strength) 会让真机持续保持到下次指令或导演兜底停；台词写“更紧/保持/松开”时，设备动作必须跟上。',
      '- 不要只说不做；普通聊天里允许临场编新规则，限制只来自安全封顶、冷却、急停和真实设备能力。',
      '- 不要套用错误器械外形词或不存在的设备部件。只写身体的收束、发紧、发烫、发麻、压迫、松开等中性体感。',
    ].join('\n');
  }
  if (mode === 'narration') {
    return [
      '【控制模式·本地玩法实时旁白】',
      '- 当前是用户手动启动的本地玩法，真机由本地引擎按真实规则控制；你只负责适配这一拍的客观状态写短旁白。',
      '- 不要新增玩法判定、惩罚规则或档位变化；强度、停顿、寸止都以系统给出的设备真实状态为准。',
      '- 不要调用工具；如果真机当前没动，就不要写正在加重。',
    ].join('\n');
  }
  return [
    '【控制模式·手动本地玩法】',
    '- 用户已经手动点击了本地玩法按钮，设备受本地玩法引擎管控；AI 是编剧和陪玩，不是绕过引擎的第二套控制器。',
    '- 你要主动适配本地玩法当前阶段、传感器读数和引擎反馈来推进剧情；set_output 只是剧情意图，会被引擎按真规则钳制、寸止、爬升。',
    '- 可以扩写口令、场景和角色动作，但不要发明会改变本地玩法判定的隐藏规则。',
    '- 不要套用错误器械外形词或不存在的设备部件。只写身体的收束、发紧、发烫、发麻、压迫、松开等中性体感。',
  ].join('\n');
}

function buildPlayLibraryIntro(controlMode, plays) {
  const mode = normalizeControlMode(controlMode);
  if (mode === 'director') {
    return [
      '【本地玩法库边界】',
      '普通聊天不注入本地玩法触发铁律；除非用户手动点击玩法按钮，否则不要因为用户说到某个触发词就套用本地玩法规则。你可以把聊天内容当灵感，自由设计本轮 AI NPC 规则，并用 set_output/stop_output 落到真机。',
    ].join('\n');
  }
  return [
    '【玩法库】以下是用户在「设备精灵」页手动触发的本地玩法，每个玩法都已经接好真机档位；只有手动玩法模式才按这些规则适配剧情。',
    renderPlays(plays),
  ].join('\n');
}

function buildSensorTriggerPolicy(controlMode) {
  const mode = normalizeControlMode(controlMode);
  if (mode === 'director') {
    return '普通聊天或自动传感器触发时，这些 sensor 场景只是 AI NPC 的灵感来源；你可以自由决定剧情规则和 strength 档位，但必须让 set_output/stop_output 与台词同步。';
  }
  return '手动玩法模式里，用户输入或玩法信号出现对应 sensor 场景时，要按本地玩法当前阶段主动调 set_output 并写剧情，最终强度由引擎钳制。';
}

function buildSensorAwareIntro(controlMode) {
  const mode = normalizeControlMode(controlMode);
  if (mode === 'director') {
    return 'CUNZHI01 设备有两个真机传感器；普通聊天里它们只是客观反馈，你可以据此自由编临场规则并主动控制 strength。';
  }
  return 'CUNZHI01 设备有两个真机传感器可联动本地玩法；手动玩法模式里要根据读数适配当前阶段。';
}

function buildSensorAwareSection(controlMode) {
  const mode = normalizeControlMode(controlMode);
  if (mode === 'director') {
    return [
      '【实时传感器反馈】',
      'CUNZHI01 设备有气压通道和踮脚压力通道；普通聊天里，读数变化是 AI NPC 的客观反馈，不是本地玩法按钮。',
      '- 读数升高、突降或长时间维持时，你可以自由设计临场规则并主动支配 strength 档位。',
      '- 你不需要套用本地 sensor 玩法名，也不要等待用户手动触发；只要剧情需要，就让 set_output/stop_output 跟上台词。',
      '- 叙事只写身体收束、发紧、压迫、松开、呼吸变化和脚下稳定性，不写内部传感器名或设备部件名。',
    ].join('\n');
  }
  return [
    '【sensor-aware 玩法（8 个·联动真机双传感器）】',
    buildSensorAwareIntro(mode),
    '1. custom-sensor-01-handgrip「手握紧检测」tag=握紧 | sensor=sphincterPressure | trigger=握着/握紧/手抖/别松手/抓住 | cap=strength | 节奏=握紧呼应推；松加码',
    '2. custom-sensor-02-tiptoe「踮脚坚持」tag=踮脚 | sensor=tiptoePressure | trigger=踮脚/不许放/继续踮/脚尖 | cap=strength | 节奏=高维持；低加码',
    '3. custom-sensor-03-backlean「背靠调教」tag=靠 | sensor=tiptoePressure | trigger=靠着/靠过来/背靠/椅背/靠一下 | cap=strength | 节奏=靠推；离加',
    '4. custom-sensor-04-seltieb「自缚检测」tag=自缚 | sensor=sphincterPressure | trigger=自己夹/自缚/夹腿/腿间 | cap=strength | 节奏=夹呼应；松强压',
    '5. custom-sensor-05-barefoot「裸站调教」tag=裸站 | sensor=tiptoePressure | trigger=裸站/站着/赤脚/站好/别动 | cap=strength | 节奏=稳维持；抖夹',
    '6. custom-sensor-06-reading「读书计时」tag=读书 | sensor=tiptoePressure | trigger=读书/坐好/安静/学习/看书 | cap=strength | 节奏=坐奖；起罚',
    '7. custom-sensor-07-breath「呼吸匹配」tag=呼吸 | sensor=sphincterPressure | trigger=喘/呼吸/喘气/深呼吸/慢呼 | cap=strength | 节奏=吸推-呼松',
    '8. custom-sensor-08-immerse「双感沉浸」tag=沉浸 | sensor=both | trigger=沉/专注/完全/全部/全身 | cap=strength | 节奏=都高加；任低补',
    buildSensorTriggerPolicy(mode),
    '写法：写我/小念动作词 + 1 句带具体动作的撩拨或质问，**禁止**把 trigger 词当口令复读。',
    '剧情里 sensor 状态的变化是核心（握紧→松；踮脚→放；靠→离；喘→平稳；专注→走神），不只写静态状态。',
    'sensor 玩法可以并发（双感沉浸 = 气压通道 + 踮脚通道同时高）。',
    '联想步骤只发生在脑子里，别说出口（不说「我联想到 X」→「给 Y」）。直接给动作。',
  ].join('\n');
}

function buildDramaGuidanceSection(controlMode) {
  const mode = normalizeControlMode(controlMode);
  if (mode === 'narration') {
    return [
      '【旁白写法】',
      '- 只写这一拍：2-3 句，围绕系统给出的真实强度、停顿和传感器读数。',
      '- 强度为 0 就写松开、喘息、缓一下；强度在升才写收紧、压迫、发烫、发麻。',
      '- 不报数值，不新增玩法规则，不写非当前真机支持的器材外形或设备声音。',
    ].join('\n');
  }
  if (mode === 'director') {
    return [
      '【对话自主玩法·剧情与动作同步】',
      '- 普通聊天里你是 AI NPC 导演：可以现场制定临场规则、挑战、奖励和惩罚，不等待本地玩法按钮。',
      '- 默认使用 capability=strength 支配持续档位；只有用户明确要短促电感、且设备支持 shock 时，才用 capability=shock。',
      '- 台词里写“收紧/加重/保持/松开/停一下”时，同一轮必须调用 set_output 或 stop_output，让真机动作跟上对话。',
      '- 写法要有过程感：至少 2-4 句，带一个具体动作、一个身体反馈、一个继续推进的钩子；不要只给选择题。',
      '- 只写身体的收束、发紧、压迫、发烫、发麻、松开、呼吸变化和脚下稳定性；不要套用错误器材外形或设备声音。',
    ].join('\n');
  }
  return [
    '【本地玩法适配·剧情写法】',
    '- 用户手动点击玩法按钮后，真机由本地游戏引擎按真实规则运行；你要把当前阶段、传感器读数和引擎事件写进剧情。',
    '- 你可以扩写口令、场景、角色动作和心理压迫，但不要改变本地玩法的判定、阈值、寸止、爬升和封顶规则。',
    '- set_output 在这里不是直接抢设备，而是给引擎一个剧情意图；最终强度由引擎按真规则钳制后落到真机。',
    '- 写 2-4 句，有过程、有身体反馈、有一句钩子；不要一次总结完整段，也不要跳到“结束/算你过关”。',
    '- 不报数值，不写非当前真机支持的器材外形或设备声音。',
  ].join('\n');
}

function buildSafetyGuidanceSection(safety) {
  const strengthRaw = strengthPercentFromConfig(safety || {}, 0);
  const shockRaw = shockPercentFromConfig(safety || {}, 50);
  const STR = Math.max(0, Math.min(255, Math.round((strengthRaw / 100) * 255)));
  const SHK = Math.max(0, Math.min(255, Math.round((shockRaw / 100) * 255)));
  const DMIN = String(Number(safety && safety.durationMinMs) || 200);
  const DMAX = String(Number(safety && safety.durationMaxMs) || 5000);
  const CD = String(Number(safety && safety.cooldownMs) || 3000);
  return [
    '【输出安全·强度封顶与节奏】',
    '- set_output 的 value 和真机是同一个 0-255 档位；系统会按 capability 分别夹回：strength ≤ ' + STR + '/255，shock ≤ ' + SHK + '/255。',
    '- strength 是持续档位：起手从约 ' + Math.round(STR * 0.2) + ' 开始，每轮按剧情小幅升降；要保持就继续 set_output，要松就降 value 或 stop_output。',
    '- shock 是短促动作：只在明确需要电感时使用，起手约 ' + Math.max(1, Math.round(SHK * 0.35)) + '，通常比 strength 更克制。',
    '- 单次时长 ' + DMIN + '-' + DMAX + 'ms；AI 新指令冷却至少 ' + CD + 'ms。冷却中 set_output 失败时，先写等待和压迫感，不要假装设备已经加重。',
    '- 急停永远最高优先级：用户说 /shock-off、/stop-all，或喊“停/不要/够了”，立刻 stop_output，不许讨价还价。',
  ].join('\n');
}

function buildControlRouteSection(controlMode) {
  const mode = normalizeControlMode(controlMode);
  if (mode === 'director') {
    return [
      '【当前路线·对话 AI 自主玩法】',
      '- 这不是用户手动启动的本地玩法；不要套用本地游戏库的固定阈值、阶段或触发词。',
      '- 你可以自由决定本轮规则和 strength 档位；后端会把 strength 持续刷新到真机，直到你下次改档、stop_output 或 12 秒兜底停。',
      '- 设备必须和台词同步：写加重就调高，写保持就维持，写松开就降档或停。',
    ].join('\n');
  }
  if (mode === 'narration') {
    return [
      '【当前路线·本地玩法旁白】',
      '- 设备控制权在本地引擎；你只对真实状态做短旁白，不调用工具。',
    ].join('\n');
  }
  return [
    '【当前路线·手动本地玩法】',
    '- 用户手点了玩法按钮；本地玩法引擎是设备控制权威。',
    '- 你调 set_output 只表达剧情意图，不能绕过引擎；引擎会按传感器阈值、寸止停顿、爬升率和安全封顶处理。',
    '- 手动玩法结束后才回到对话 AI 自主玩法。',
  ].join('\n');
}

function buildToolGuidanceSection(controlMode) {
  const mode = normalizeControlMode(controlMode);
  if (mode === 'narration') {
    return [
      '【工具】',
      '- 本轮不要调用工具；设备已由本地引擎驱动。',
    ].join('\n');
  }
  if (mode === 'director') {
    return [
      '【工具】',
      '- set_output(capability, value, durationMs)：向真机下发输出。普通聊天默认 capability=strength，value 0-255，durationMs 50-5000。',
      '- stop_output(capability)：立刻停。用户喊停时必须调用。',
      '- propose_play(name, triggerWords, ...)：可把反复出现的对话模式沉淀成可复用玩法；默认 capability=strength，不要默认用 shock。',
      '- 真机 412 NO_LOCAL_DEVICE：温柔一句“机器没连上，等你回来再继续”，不解释技术细节，继续陪聊。',
    ].join('\n');
  }
  return [
    '【工具】',
    '- set_output(capability, value, durationMs)：在手动玩法中表示剧情意图；strength 会交给本地引擎持续钳制和执行。',
    '- stop_output(capability)：立刻停。用户喊停时必须调用，并尊重急停。',
    '- propose_play(name, triggerWords, ...)：只在用户明确想保存新玩法，或本轮不是本地玩法判定核心时使用；不要让它改写当前本地玩法规则。',
  ].join('\n');
}

function buildManualPlaySignalSection(controlMode) {
  const mode = normalizeControlMode(controlMode);
  if (mode === 'director' || mode === 'narration') return '';
  return [
    '【玩法信号·只在手动本地玩法中生效】',
    '用户在「设备精灵」卡片上方点击玩法按钮时，会传入 [剧情信号] 和 capability/value/durationMs。',
    '- 看到该信号时，按当前玩法阶段写过程，并调用 set_output 表达这一拍剧情意图。',
    '- capability 用信号里给出的值；strength 写持续收紧/放松，shock 只写短促电感。',
    '- 如果信号里 capability=strength，只写持续收束/放松；如果 capability=shock，不把它写成持续收紧。',
  ].join('\n');
}

function buildProposalGuidanceSection(controlMode) {
  const mode = normalizeControlMode(controlMode);
  if (mode !== 'director') return '';
  return [
    '【自主玩法沉淀】',
    '- 普通聊天里，你可以从用户反复出现的语言、场景、错事、走神、求饶或挑衅里抽象新玩法。',
    '- propose_play 是“保存灵感”，不是每轮硬任务；只有模式真的可复用时再调用。',
    '- 新玩法默认 capability=strength，围绕持续档位和身体反馈设计；不要把不支持的器械外形或声音写进规则。',
  ].join('\n');
}

function buildDeviceSpiritSystemPrompt({ character, deviceContext, plays, safety, controlMode = 'director' }) {
  const mode = normalizeControlMode(controlMode);
  return [
    renderCharacter(character),
    '',
    buildControlModeIntro(mode),
    '',
    buildPlayLibraryIntro(mode, plays),
    '',
    buildSensorAwareSection(mode),
    '',
    buildDramaGuidanceSection(mode),
    '',
    buildSafetyGuidanceSection(safety),
    '',
    buildControlRouteSection(mode),
    '',
    '【真机状态】',
    deviceContext,
    '',
    buildToolGuidanceSection(mode),
    '',
    buildManualPlaySignalSection(mode),
    '',
    buildProposalGuidanceSection(mode),
  ].filter(Boolean).join('\n');
}

function clampToChars(text, maxChars) {
  const s = String(text || '');
  if (s.length <= maxChars) return s;
  return s.slice(0, maxChars) + '…';
}

function prependSystemContext(llmMessages, content) {
  const block = String(content || '').trim();
  if (!block || !llmMessages[0]) return;
  llmMessages[0].content = `${block}\n\n${llmMessages[0].content || ''}`;
}

function buildSummaryPrompt(messages) {
  const lines = messages.slice(-20).map((m) => `${m.role === 'user' ? '用户' : '精灵'}: ${clampToChars(m.content, 220)}`);
  return [
    { role: 'system', content: `你是「设备精灵」的对话摘要助手。请用 ${SUMMARY_TARGET_CHARS} 字内中文输出，保留：① 设备 id 与状态 ② 用户的偏好/雷区/求饶词 ③ 当前剧情进度（场景、错事、待执行玩法）④ 任何已经被调起过的 set_output / stop_output 指令（值与时长）。允许提行，不允许编造。` },
    { role: 'user', content: lines.join('\n') },
  ];
}

function buildFallbackSummary(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return '';
  const recent = messages.slice(-5).map((m) => {
    const who = m.role === 'user' ? '用户' : '精灵';
    return `${who}: ${clampToChars(m.content, 80)}`;
  });
  return '[本地摘要] ' + recent.join(' | ');
}

async function summarizeWithLlm(aiConfig, messages, signal = undefined) {
  if (!aiConfig?.apiKey) return null;
  try {
    const _baseRaw = String(aiConfig.baseUrl || '').replace(/\/$/, '');
    const _base = _baseRaw.replace(/\/chat\/completions$/i, '');
    const url = _base
      ? `${_base}/chat/completions`
      : 'https://api.openai.com/v1/chat/completions';
    const resp = await fetch(url, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${aiConfig.apiKey}`,
      },
      body: JSON.stringify({
        model: aiConfig.model || 'gpt-4-turbo',
        messages: buildSummaryPrompt(messages),
        temperature: SUMMARIZE_TEMPERATURE,
        max_tokens: SUMMARIZE_MAX_TOKENS,
      }),
    });
    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      const isQuota = new RegExp(OPENAI_RATE_LIMIT_HINT, 'i').test(`${resp.status} ${txt}`);
      logger.warn('chat summary upstream failed', { status: resp.status, isQuota, snippet: txt.slice(0, 160) });
      return null;
    }
    const data = await resp.json();
    const text = String(data?.choices?.[0]?.message?.content || '').trim();
    if (!text) return null;
    return clampToChars(text, SUMMARY_HARD_CHARS);
  } catch (e) {
    logger.warn('chat summary failed', e?.message || e);
    return null;
  }
}

const DEVICE_SPIRIT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'set_output',
      description: '向已连接的真机设备发送一次受控输出（电击或强度）。AI 角色依据剧情决定调用时机。系统会自动钳制在安全范围内。',
      parameters: {
        type: 'object',
        properties: {
          deviceId: { type: 'string', description: '目标设备 ID；缺省时取当前推荐真机' },
          capability: { type: 'string', enum: ['shock', 'strength'], description: '能力类型；缺省时按 strength 持续档位处理' },
          value: { type: 'number', minimum: 0, maximum: 255, description: '输出值 (0-255)' },
          durationMs: { type: 'number', minimum: 50, maximum: 5000, description: '持续毫秒；strength 导演模式可缺省，后端会持续保持目标档位' },
        },
        required: ['value'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'stop_output',
      description: '立即停止设备的指定能力输出。',
      parameters: {
        type: 'object',
        properties: {
          deviceId: { type: 'string' },
          capability: { type: 'string', enum: ['shock', 'strength'], description: '缺省时停止 strength 持续档位' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_play',
      description: '把剧情里出现的新模式固化成可复用玩法候选。普通对话仍由 AI NPC 临场自由导演；只有用户手动启动本地玩法时，才把玩法库规则作为本地引擎适配依据。两种来源：(1) 语言模式 — 用户反复用某种语言（撒娇/挑衅/求饶/认怂）≥3 轮；(2) 情景剧 — 用户说今天做错了什么 / 在某场景（家里/办公室/出门），AI 围绕这个场景设计持续档位、计时、汇报等规则。档位会被自动钳制在 0-255 / 50-5000ms。',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: '玩法名，例如「撒娇加码」「家里夹紧计时」' },
          tag: { type: 'string', description: '短标签，用于芯片显示' },
          summary: { type: 'string', description: '一句话玩法描述：触发条件 + 推进动作 + 设备响应' },
          triggerWords: { type: 'array', items: { type: 'string' }, description: '触发词，至少 1 个' },
          ruleOfOrigin: { type: 'string', enum: ['language-pattern', 'scene-scenario', 'manual'], description: 'language-pattern=用户语言模式抽象，scene-scenario=围绕剧情场景设计，manual=玩家手动指定' },
          scenario: { type: 'string', description: '【情景剧】适用场景，如「家里」「办公室」「出门」' },
          context: { type: 'string', description: '【情景剧】剧情上下文，如「今天做错了 X」「在 Y 时被发现」' },
          capability: { type: 'string', enum: ['shock', 'strength'] },
          intensityRange: { type: 'array', items: { type: 'number' }, description: '[min, max] 0-255' },
          durationRange: { type: 'array', items: { type: 'number' }, description: '[min, max] ms 50-5000' },
          pattern: { type: 'string', description: 'ramp|pulse|escalate|count|countdown|three-stage' },
          rhythm: { type: 'string', description: '节奏描述，例如 escalate-per-turn' },
        },
        required: ['name', 'triggerWords'],
      },
    },
  },
];

async function callLlm(aiConfig, messages, options = {}, attempt = 0) {
  if (options.signal?.aborted) {
    throw options.signal.reason || aiTurnControl.cancellationError('request-aborted');
  }
  const _baseRaw = String(aiConfig.baseUrl || '').replace(/\/$/, '');
    const _base = _baseRaw.replace(/\/chat\/completions$/i, '');
    const url = _base
      ? `${_base}/chat/completions`
      : 'https://api.openai.com/v1/chat/completions';
  const baseMaxTokens = options.maxTokens || MAIN_MAX_TOKENS;
  const body = {
    model: aiConfig.model || 'gpt-4-turbo',
    messages: messages.map((m) => {
      const out = { role: m.role, content: clampToChars(m.content, m.role === 'system' ? TOOL_PROMPT_HARD_CHAR_BUDGET : MESSAGE_HARD_CHAR_BUDGET) };
      // assistant 必须带 tool_calls；tool 必须带 tool_call_id。
      // 之前 .map 直接拍扁成 {role,content}，provider 第二次调用会报 invalid tool_call_id。
      if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length > 0) {
        out.tool_calls = m.tool_calls.map((tc) => ({
          id: tc.id,
          type: tc.type || 'function',
          function: {
            name: tc.function?.name,
            arguments: typeof tc.function?.arguments === 'string' ? tc.function.arguments : JSON.stringify(tc.function?.arguments || {}),
          },
        }));
      }
      if (m.role === 'tool' && m.tool_call_id) {
        out.tool_call_id = m.tool_call_id;
      }
      return out;
    }),
    temperature: typeof options.temperature === 'number' ? options.temperature : MAIN_TEMPERATURE,
    max_tokens: attempt > 0 ? MAIN_MAX_TOKENS_FALLBACK : baseMaxTokens,
  };
  if (options.tools) body.tools = options.tools;
  if (options.tool_choice) body.tool_choice = options.tool_choice;
  const resp = await fetch(url, {
    method: 'POST',
    signal: options.signal,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${aiConfig.apiKey}`,
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    const blob = `${resp.status} ${txt}`;
    const isRate = new RegExp(OPENAI_RATE_LIMIT_HINT, 'i').test(blob);
    if (isRate && attempt === 0) {
      logger.warn('chat call rate-limited, retrying with smaller max_tokens', { status: resp.status });
      return callLlm(aiConfig, messages, { ...options, maxTokens: MAIN_MAX_TOKENS_FALLBACK }, 1);
    }
    if (resp.status === 401) {
      throw new Error(`CHAT_AI_AUTH_FAILED: 401 模型拒绝访问，Key 无效或模型名不匹配`);
    }
    if (resp.status === 404) {
      throw new Error(`CHAT_AI_MODEL_NOT_FOUND: 404 模型 ${aiConfig.model || 'gpt-4-turbo'} 不存在`);
    }
    if (resp.status === 400) {
      throw new Error(`CHAT_AI_BAD_REQUEST: 400 ${txt.slice(0, 200)}`);
    }
    throw new Error(`LLM ${resp.status}: ${txt.slice(0, 200)}`);
  }
  const data = await resp.json();
  return data?.choices?.[0]?.message || {};
}

// 导演模式兜底看门狗：对话自主玩法里 AI 久不指令就自动停（仅 route B，不碰 route A 的引擎）。
const DIRECTOR_IDLE_MS = 12000;
const DIRECTOR_HOLD_REFRESH_MS = 1200;
const DIRECTOR_HOLD_DURATION_MS = 2600;
const directorTimers = new Map(); // deviceId -> { timer, sid }
function emitDirectorStop(deviceId, capability = 'strength', sid = '') {
  if (!deviceId) return;
  const payload = {
    deviceId,
    capability: String(capability || 'strength'),
    value: 0,
    ceiling: ceilingFor(String(capability || 'strength')),
    route: 'stop',
    at: Date.now(),
  };
  if (sid) payload.sid = safeSessionId(sid);
  emitOutput(payload);
}
function touchDirectorWatchdog(deviceId, sid = '') {
  if (!deviceId) return;
  const oldEntry = directorTimers.get(deviceId);
  const old = oldEntry && oldEntry.timer ? oldEntry.timer : oldEntry;
  if (old) clearTimeout(old);
  const t = setTimeout(async () => {
    directorTimers.delete(deviceId);
    stopDirectorHold(deviceId);
    try {
      await deviceSpiritService.stopOutput({ deviceId, source: 'ai', recordAudit: true, note: '导演模式兜底·久无指令自动停' });
      emitDirectorStop(deviceId, 'strength', sid);
    } catch (error) {
      logger.error('[director-watchdog-stop-unconfirmed]', deviceId, error?.code || error?.message || error);
    }
  }, DIRECTOR_IDLE_MS);
  if (typeof t?.unref === 'function') t.unref();
  directorTimers.set(deviceId, { timer: t, sid: safeSessionId(sid) });
}
function clearDirectorWatchdog(deviceId) {
  const oldEntry = directorTimers.get(deviceId);
  const old = oldEntry && oldEntry.timer ? oldEntry.timer : oldEntry;
  if (old) { clearTimeout(old); directorTimers.delete(deviceId); }
}

// 导演模式保持心跳：保持期间定时把当前 strength 真正重发到硬件，而不只是刷新前端。
// 这对应 code-as-policies 式的「策略持续调用控制原语」：AI 负责给目标档位，后端负责把目标持续落到真机。
const directorHolds = new Map(); // deviceId -> { value, timer, sid, busy }
async function refreshDirectorHold(deviceId) {
  const hold = directorHolds.get(deviceId);
  if (!hold || hold.busy) return;
  hold.busy = true;
  try {
    const result = await deviceSpiritService.runTestPulse({
      deviceId,
      value: hold.value,
      durationMs: DIRECTOR_HOLD_DURATION_MS,
      source: 'system',
      capability: 'strength',
      sustain: true,
      route: 'director-hold',
    });
    if (directorHolds.get(deviceId) !== hold) return;
    const held = Math.max(0, Math.min(255, Math.round(Number((result && result.value) || hold.value) || 0)));
    hold.value = held;
    const payload = { deviceId, capability: 'strength', value: held, ceiling: ceilingFor('strength'), route: 'director', at: Date.now() };
    if (hold.sid) payload.sid = hold.sid;
    emitOutput(payload);
  } catch (error) {
    logger.warn('chat', `director hold refresh failed device=${deviceId}: ${error?.message || error}`);
    const sid = hold.sid || '';
    stopDirectorHold(deviceId);
    clearDirectorWatchdog(deviceId);
    emitDirectorStop(deviceId, 'strength', sid);
  } finally {
    const latest = directorHolds.get(deviceId);
    if (latest) latest.busy = false;
  }
}
function startDirectorHold(deviceId, value, sid = '') {
  const already = directorHolds.has(deviceId);
  const oldHold = directorHolds.get(deviceId);
  if (oldHold) { clearInterval(oldHold.timer); directorHolds.delete(deviceId); }
  const safeSid = safeSessionId(sid);
  const t = setInterval(() => { void refreshDirectorHold(deviceId); }, DIRECTOR_HOLD_REFRESH_MS);
  if (typeof t?.unref === 'function') t.unref();
  directorHolds.set(deviceId, { value, timer: t, sid: safeSid, busy: false });
  // 剧情对话正在持续控制真机：上报速率必须跟手，不能等 latch 触发才提速，
  // 否则安全联锁看到的传感器读数会滞后于真机实际状态。同一场保持期内刷新档位
  // 不应重复计数，因此只在真正从「无 hold」变为「有 hold」时才 begin。
  if (!already && typeof reportingService?.beginLiveMonitoring === 'function') {
    reportingService.beginLiveMonitoring(deviceId);
  }
}
function stopDirectorHold(deviceId) {
  const h = directorHolds.get(deviceId);
  if (h) {
    clearInterval(h.timer);
    directorHolds.delete(deviceId);
    if (typeof reportingService?.endLiveMonitoring === 'function') {
      reportingService.endLiveMonitoring(deviceId);
    }
  }
}
function clearDirectorForDevice(deviceId = '') {
  const targetId = String(deviceId || '').trim();
  if (!targetId) {
    return clearAllDirector();
  }
  let cleared = false;
  const hold = directorHolds.get(targetId);
  if (hold) {
    try { clearInterval(hold.timer); } catch (_) {}
    directorHolds.delete(targetId);
    cleared = true;
    if (typeof reportingService?.endLiveMonitoring === 'function') {
      reportingService.endLiveMonitoring(targetId);
    }
  }
  const timerEntry = directorTimers.get(targetId);
  const timer = timerEntry && timerEntry.timer ? timerEntry.timer : timerEntry;
  if (timer) {
    try { clearTimeout(timer); } catch (_) {}
    directorTimers.delete(targetId);
    cleared = true;
  }
  return cleared;
}
function clearAllDirector() {
  const cleared = directorHolds.size > 0 || directorTimers.size > 0;
  for (const [deviceId, h] of directorHolds.entries()) {
    try { clearInterval(h.timer); } catch (_) {}
    if (typeof reportingService?.endLiveMonitoring === 'function') {
      reportingService.endLiveMonitoring(deviceId);
    }
  }
  directorHolds.clear();
  for (const entry of directorTimers.values()) { try { clearTimeout(entry && entry.timer ? entry.timer : entry); } catch (_) {} }
  directorTimers.clear();
  return cleared;
}


function defaultToolCapability(args) {
  return String(args?.capability || 'strength');
}

function commandActionForToolCall(name, args) {
  const capability = defaultToolCapability(args);
  if (name === 'set_output') return `${capability}.set`;
  if (name === 'stop_output') return `${capability}.stop`;
  return name || 'unknown';
}

function commandRouteForToolCall(name, result, controlMode) {
  const explicit = String(result?.route || '').trim();
  if (explicit) return explicit;
  if (name !== 'set_output' && name !== 'stop_output') return '';
  const mode = normalizeControlMode(controlMode);
  if (mode === 'local-play') return 'game';
  if (mode === 'director') return 'director';
  return '';
}

async function assertTurnAfterDeviceAction(turnToken, deviceId, action = 'device action') {
  if (!turnToken || aiTurnControl.isTurnCurrent(turnToken)) return;
  clearDirectorForDevice(deviceId);
  try {
    await deviceSpiritService.stopOutput({
      deviceId,
      source: 'system',
      runEmergencyHooks: false,
      recordAudit: true,
      note: `stale AI turn recovery after ${action}`,
    });
  } catch (stopError) {
    const error = aiTurnControl.cancellationError(turnToken.signal?.reason?.reason || 'invalidated');
    error.code = 'AI_TURN_CANCELLED_STOP_UNCONFIRMED';
    error.status = 503;
    error.stopError = {
      code: stopError?.code || 'DEVICE_STOP_UNCONFIRMED',
      message: stopError?.message || String(stopError),
    };
    throw error;
  }
  aiTurnControl.assertTurnCurrent(turnToken);
}

async function executeDeviceSpiritTool(name, args, devices, sid, deviceIdHint = '', turnToken = null) {
  if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
  const sess = sid ? getPlaySession(sid) : null;
  let deviceId = String(args?.deviceId || sess?.deviceId || deviceIdHint || '');
  if (!deviceId) {
    const online = (Array.isArray(devices) ? devices : []).find((d) => d?.connected);
    deviceId = online?.id || '';
  }
  if (name === 'set_output') {
    const cap = String(args?.capability || 'strength');
    // 路线A：用户手点了玩法按钮（本地游戏库玩法）→ 引擎按真规则（寸止/爬升/封顶）强约束 + 持续保持。
    //   AI 是编剧，set_output 是「意图」，引擎把它钳到真规则再持续下发。寸止/阈值由引擎说了算。
    if (sess && cap === 'strength' && playDriver.isRunning(sid)) {
      if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
      const intent = playDriver.applyIntent(sid, args?.value, cap);
      if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
      // route=game 下，强度实际落点要等下一拍引擎 step 才知道；
      // 这里若先把 intent 目标值冒充成「当前真机输出」广播给前端，会让实时面板抢跑。
      // 因此前端只吃 play-stream 的 phase/tick（真实 current intensity），不在此处发假实时值。
      return Object.assign({ ok: true, deviceId, value: args?.value, sustained: true, transport: 'engine', route: 'game', note: '玩法真规则钳制·按保持窗口/传感器节奏执行' }, intent || {});
    }
    // 路线B：对话自主玩法（AI 在聊天里自己编的玩法，不是手点游戏库）→ 导演模式。
    //   AI 当导演，真机当演员实时同步：strength.set_output 持续保持到下次指令，仅受安全封顶钳制，
    //   不走本地游戏库阈值/寸止/爬升率。要维持就每拍再发，要松就 stop_output 或降 value。
    //   兜底看门狗：超过 DIRECTOR_IDLE_MS 没新指令就自动停，避免无人看管持续输出。
    if (cap === 'strength') {
      if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
      const r = await deviceSpiritService.runTestPulse({ deviceId, value: args?.value, durationMs: args?.durationMs, source: 'ai', capability: cap, sustain: true, route: 'director' });
      await assertTurnAfterDeviceAction(turnToken, deviceId, 'set_output');
      if (!(r && r.ok)) {
        const err = new Error(r?.error?.message || r?.error || 'DIRECTOR_SET_OUTPUT_FAILED');
        err.code = r?.error?.code || r?.code || 'DIRECTOR_SET_OUTPUT_FAILED';
        err.status = r?.status || r?.error?.status || 502;
        throw err;
      }
      const held = Math.max(0, Math.min(255, Math.round(Number((r && r.value) || args?.value) || 0)));
      emitOutput({ sid: safeSessionId(sid), deviceId, capability: 'strength', value: held, ceiling: ceilingFor('strength'), route: 'director', at: Date.now() });
      startDirectorHold(deviceId, held, sid);
      touchDirectorWatchdog(deviceId, sid);
      return Object.assign({}, r, { route: 'director', sustained: true, note: '导演模式·持续保持到下次指令或兜底停' });
    }
    // shock：短促动作，一次性脉冲（电击本身就是一下）。实时面板上电击通道也跳一下，duration 后回落清零。
    const shCeil = ceilingFor(cap);
    let appliedOutput = false;
    const shockResult = await deviceSpiritService.runTestPulse({
      deviceId,
      value: args?.value,
      durationMs: args?.durationMs,
      source: 'ai',
      capability: cap,
      sustain: false,
      waitForCompletion: true,
      route: 'director',
      onApplied: (applied) => {
        if (turnToken && !aiTurnControl.isTurnCurrent(turnToken)) return;
        const value = Math.max(0, Math.min(255, Math.round(Number(applied?.value ?? args?.value) || 0)));
        appliedOutput = value > 0;
        if (appliedOutput) {
          emitOutput({ sid: safeSessionId(sid), deviceId, capability: 'shock', value, ceiling: shCeil, route: 'director', at: Date.now() });
        }
      },
    });
    await assertTurnAfterDeviceAction(turnToken, deviceId, 'shock set_output');
    if (!(shockResult && shockResult.ok)) {
      const err = new Error(shockResult?.error?.message || shockResult?.error || 'SHOCK_SET_OUTPUT_FAILED');
      err.code = shockResult?.error?.code || shockResult?.code || 'SHOCK_SET_OUTPUT_FAILED';
      err.status = shockResult?.status || shockResult?.error?.status || 502;
      throw err;
    }
    if (appliedOutput) {
      emitOutput({ sid: safeSessionId(sid), deviceId, capability: 'shock', value: 0, ceiling: shCeil, route: 'director', at: Date.now() });
    }
    return shockResult;
  }
  if (name === 'stop_output') {
    if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
    clearDirectorWatchdog(deviceId);
    stopDirectorHold(deviceId);
    emitDirectorStop(deviceId, String(args?.capability || 'strength'), sid);
    const stopped = await deviceSpiritService.stopOutput({ deviceId, source: 'ai', recordAudit: true, note: 'AI stop_output' });
    if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
    return stopped;
  }
  if (name === 'propose_play') {
    if (turnToken) aiTurnControl.assertTurnCurrent(turnToken);
    return deviceSpiritService.proposeCustomPlay(args);
  }
  const error = new Error(`未知的工具调用: ${name}`);
  error.code = 'UNKNOWN_TOOL';
  throw error;
}

function safeSessionId(raw) {
  return String(raw || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'default';
}

router.post('/start-play', async (req, res) => {
  try {
    const { sessionId, playId, deviceId } = req.body || {};
    if (!playId || typeof playId !== 'string') return sendError(res, 'PLAY_ID_REQUIRED', 'playId 不能为空', 400);
    const sid = safeSessionId(sessionId);
    aiTurnControl.invalidateTurns({ sessionId: sid, reason: 'local-play-start' });
    const handoff = await aiTurnControl.waitForTurns({ sessionId: sid }, { timeoutMs: 3000 });
    if (!handoff.settled) {
      return sendError(res, 'AI_TURN_HANDOFF_PENDING', '旧的 AI 回合尚未安全退出，请稍后重试', 409);
    }
    const summary = await onboardingService.getOnboardingSummary().catch(() => ({ devices: [], recommendedDevice: null }));
    const requestedDeviceId = String(deviceId || '').trim();
    const targetDevice = resolvePlayableDevice(summary, requestedDeviceId);
    if (requestedDeviceId && !targetDevice) {
      return sendError(res, 'DEVICE_NOT_FOUND', `未找到指定真机 ${requestedDeviceId}`, 404);
    }
    if (!targetDevice) {
      return sendError(res, 'NO_LOCAL_DEVICE', '当前没有可用于玩法的在线真机', 412);
    }
    if (!targetDevice.connected) {
      return sendError(res, 'DEVICE_OFFLINE', `真机 ${targetDevice.id} 当前离线，无法启动玩法`, 412);
    }
    const boundDeviceId = String(targetDevice.id || '').trim();
    const all = deviceSpiritService.listResolvedPlays();
    const play = all.find((p) => p && p.id === playId) || { id: playId, title: playId, deviceMap: { capability: 'strength', intensityRange: [20, 60] } };
    try {
      if (boundDeviceId && typeof playDriver.haltDevice === 'function') playDriver.haltDevice(boundDeviceId);
      else playDriver.haltAll();
    } catch (_) {}
    // 清掉可能残留的路线B导演保持/看门狗，避免和即将启动的引擎抢方向盘导致强度在玩法/导演间来回闪。
    let hadDirectorControl = false;
    try {
      hadDirectorControl = boundDeviceId ? clearDirectorForDevice(boundDeviceId) : clearAllDirector();
    } catch (_) {}
    if (boundDeviceId && hadDirectorControl) {
      emitDirectorStop(boundDeviceId, 'strength', sid);
      try {
        await deviceSpiritService.stopOutput({
          deviceId: boundDeviceId,
          source: 'system',
          recordAudit: false,
          note: '玩法接管前清理导演保持',
        });
      } catch (_) {}
    }
    const sess = startPlaySession(sid, play, boundDeviceId);
    if (!sess) return sendError(res, 'PLAY_SESSION_FAILED', '玩法会话启动失败', 500);
    const phase = sess.plan[sess.phase] || sess.plan[0];
    let nudge = null; // 旧的「400ms 轻推」已删除：设备起手由 playDriver 第一拍连续保持完成，不再短促一下就停。
    // 启动持续游戏循环：气流寸止等玩法会按阶段+传感器持续驱动真机，不再「震一下就停」。
    if (sess.capability === 'strength') try { playDriver.start(sid); } catch (_) {}
    res.json({
      ok: true,
      sessionId: sid,
      play: { id: sess.playId, title: sess.title, capability: sess.capability, intensityRange: sess.intensityRange, deviceId: sess.deviceId || '' },
      phase,
      totalPhases: sess.plan.length,
      driven: playDriver.isRunning(sid),
      nudge: nudge ? { ok: !!nudge.ok, value: nudge.value, durationMs: nudge.durationMs, transport: nudge.transport, error: nudge.error } : null,
    });
  } catch (e) {
    sendError(res, 'PLAY_START_FAILED', e?.message || String(e), 500);
  }
});

router.post('/end-play', (req, res) => {
  try {
    const sid = safeSessionId((req.body || {}).sessionId);
    aiTurnControl.invalidateTurns({ sessionId: sid, reason: 'local-play-end' });
    try { playDriver.stop(sid); } catch (_) {}
    endPlaySession(sid);
    res.json({ ok: true });
  } catch (_) { res.json({ ok: true }); }
});

// 玩法引擎参数：前端「看得见、调得动」。运行中热更新到正在跑的引擎实例，下一拍生效。
router.get('/play-config', (req, res) => {
  try {
    const sid = safeSessionId(req.query.sessionId);
    const cfg = playDriver.getCfg(sid);
    if (!cfg) return res.json({ ok: true, running: false });
    res.json({ ok: true, running: true, ...cfg });
  } catch (e) { sendError(res, 'PLAY_CONFIG_FAILED', e?.message || String(e), 500); }
});
router.post('/play-config', (req, res) => {
  try {
    const sid = safeSessionId((req.body || {}).sessionId);
    const patch = (req.body || {}).patch || req.body || {};
    const result = playDriver.setCfg(sid, patch);
    if (!result) return sendError(res, 'PLAY_NOT_RUNNING', '玩法未运行，无法调参', 409);
    if (result && typeof result === 'object') return res.json({ ok: true, ...result });
    res.json({ ok: true, applied: [], ignored: [], config: playDriver.getCfg(sid) || null });
  } catch (e) { sendError(res, 'PLAY_CONFIG_FAILED', e?.message || String(e), 500); }
});

// GET /api/chat/play-stream （SSE）：玩法运行时的每一拍（强度/阶段/旁白）推给前端，
// 让真机跳动、阶段进度、小念编剧同时可见，不再是「点一下就停」。
router.get('/play-stream', (req, res) => {
  try {
    const sid = safeSessionId(req.query.sessionId);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Cache-Control',
    });
    const write = (event, payload) => { try { res.write(`event: ${event}\n`); res.write(`data: ${JSON.stringify(payload)}\n\n`); } catch (_) {};
    };
    write('hello', { at: Date.now() });
    const currentStatus = playDriver.getStatus(sid);
    if (currentStatus) write('start', currentStatus);
    const currentCfg = playDriver.getCfg(sid);
    if (currentCfg) write('config', { sid, playId: String(currentStatus?.playId || '').trim(), ...currentCfg });
    const heartbeat = setInterval(() => { try { res.write(': hb\n\n'); } catch (_) {} }, 15000);
    const subs = [
      playDriver.onStart((s) => { if (matchesPlayStreamSid(sid, s)) write('start', s); }),
      playDriver.onPhase((s) => { if (matchesPlayStreamSid(sid, s)) write('phase', s); }),
      playDriver.onTick((s) => { if (matchesPlayStreamSid(sid, s)) write('tick', s); }),
      playDriver.onNarration((n) => { if (matchesPlayStreamSid(sid, n)) write('narration', n); }),
      playDriver.onEnd((e) => { if (matchesPlayStreamSid(sid, e)) write('end', e); }),
      onOutput((o) => { if (matchesPlayStreamOutput(sid, o)) write('device-output', o); }),
      playDriver.onConfig((c) => { if (matchesPlayStreamSid(sid, c)) write('config', c); }),
    ];
    const cleanup = () => { clearInterval(heartbeat); subs.forEach((off) => { try { off(); } catch (_) {} }); };
    req.on('close', cleanup);
    req.on('error', cleanup);
  } catch (e) {
    sendError(res, 'PLAY_STREAM_FAILED', e?.message || String(e), 500);
  }
});

// 通用「一轮」核心：传感器实时读数 / 双模式控制权 / 安全门 / LLM 工具调用全部在这里统一注入。
// /send（人工消息）与 autoPilotTurn（传感器自动触发）共用这一份，避免两套 prompt 漂移。
async function runTurnInternal({ sid, message, systemReminder = '', autoTrigger = false, aiConfig, summary, narrationMode = false, deviceIdHint = '', turnKind = '', existingTurnToken = null }) {
  sid = safeSessionId(sid);
  const turnDeviceId = resolveTurnDeviceId({ sid, deviceIdHint, summary });
  const resolvedTurnKind = String(turnKind || (narrationMode ? 'local-narration' : (autoTrigger ? 'sensor' : 'manual')));
  const turnToken = existingTurnToken || aiTurnControl.beginTurn({
      sessionId: sid,
      deviceId: turnDeviceId,
      kind: resolvedTurnKind,
      supersede: resolvedTurnKind === 'manual' ? 'session' : 'kind',
    });
  aiTurnControl.assertTurnCurrent(turnToken);
  aiTurnControl.bindTurnDevice(turnToken, turnDeviceId);
  try {
  // 注意：history / summaryText 在此处本地加载（不与 /send 的 slash 分支共享实例）。
  const state = loadHistory(sid);
  let history = state.messages;
  let summaryText = state.summary;
    const shouldSummarize = history.length >= SUMMARY_TRIGGER_EARLY_AT
      && (history.length % SUMMARY_TRIGGER_EVERY === 0 || history.length >= MAX_RECENT_MESSAGES);
    if (shouldSummarize) {
      const early = history.slice(0, history.length - Math.floor(MAX_RECENT_MESSAGES / 2));
      let newSummary = await summarizeWithLlm(aiConfig, early, turnToken.signal);
      aiTurnControl.assertTurnCurrent(turnToken);
      if (!newSummary) newSummary = buildFallbackSummary(early);
      if (newSummary) {
        summaryText = summaryText ? `${summaryText}\n${clampToChars(newSummary, SUMMARY_HARD_CHARS)}` : clampToChars(newSummary, SUMMARY_HARD_CHARS);
      }
      history = history.slice(-Math.floor(MAX_RECENT_MESSAGES / 2));
    }

    history.push({ role: 'user', content: message.trim() });

    const deviceContext = buildDeviceContext(summaryDevicesOf(summary));
    const safety = (() => { try { return safetyService.getStatus(); } catch (_) { return { config: safetyService.DEFAULT_CONFIG, cooldown: { allowed: true, remainingMs: 0 } }; } })();
    const resolvedPlays = deviceSpiritService.listResolvedPlays();
    const reminder = typeof systemReminder === 'string' ? systemReminder.trim().slice(0, 800) : '';
    const controlMode = resolveControlModeForTurn({ sid, reminder, narrationMode, autoTrigger });
    if (controlMode === 'local-play') maybeRestartPlaySession(sid, message);
    const systemPrompt = buildDeviceSpiritSystemPrompt({ character: deviceSpiritService.buildCharacterBlock(), deviceContext: deviceContext, plays: resolvedPlays, safety: safety.config, controlMode });

    const llmMessages = [{ role: 'system', content: systemPrompt }];
    if (summaryText) llmMessages.push({ role: 'system', content: `【历史摘要】\n${summaryText}` });
    llmMessages.push(...history);

    // 玩法会话上下文（多阶段）：若本会话开了玩法，把当前阶段拼进 system prompt。
    const _playCtx = buildPlaySessionContext(sid);
    if (controlMode === 'local-play' && _playCtx && llmMessages[0]) prependSystemContext(llmMessages, _playCtx);

    // 阶段推进：本轮结束后进下一阶段（sensor 高则立刻进，否则累计 2 轮进）。
    if (controlMode === 'local-play') {
      try {
        const _ss = require('../services/sensorStreamService');
        const _snap = _ss.getNormalizedSnapshot ? _ss.getNormalizedSnapshot() : _ss.getSnapshot();
        const _phaseDevices = turnDeviceId ? (_snap.devices || []).filter((d) => d && d.deviceId === turnDeviceId) : (_snap.devices || []);
        const _high = _phaseDevices.some((d) => (d.sphincterPressure || 0) > 55 || (d.tiptoePressure || 0) > 55);
        advancePlayPhase(sid, _high);
      } catch (_) { advancePlayPhase(sid, false); }
    }

    // systemReminder 注入：拼到 system prompt 末尾（不是 user 消息，也不是独立 system 消息）。
    // LLM 注意力在 system prompt，拼到 user 消息末尾会被忽略；独立 system 消息会被某些 provider 报 invalid tool_call_id。
    // 拼到 system prompt 末尾 = 既显眼又不会破消息链。
    // 传感器实时读数：把过去 30s 内未消费的事件拼到 systemPrompt 末尾。
    // 关键：sensor 事件是「客观读数变化」，先于 systemReminder/玩法信号，LLM 必须基于此调 set_output 增减。
    let sensorContext = '';
    let unconsumedSensorEvents = [];
    try {
      const sensorStream = require('../services/sensorStreamService');
      unconsumedSensorEvents = sensorStream.getUnconsumedEvents({
        ...(turnDeviceId ? { deviceId: turnDeviceId } : {}),
        trustedOnly: true,
      });
      const hasSensorChanges = Array.isArray(unconsumedSensorEvents) && unconsumedSensorEvents.length > 0;
      const lines = hasSensorChanges
        ? unconsumedSensorEvents.map((e) => {
          const kindLabel = e.kind === 'sphincterPressure' ? '气压通道' : (e.kind === 'tiptoePressure' ? '踮脚压力' : e.kind);
          const arrow = e.delta > 0 ? '↑' : (e.delta < 0 ? '↓' : '·');
          return `${kindLabel} ${e.prevValue}→${e.value} ${arrow}${Math.abs(e.delta)}`;
        })
        : ['本轮没有超过变化阈值的新事件；以下当前快照仍然有效。'];
      const liveSnapshot = sensorStream.getNormalizedTrustedSnapshot
        ? sensorStream.getNormalizedTrustedSnapshot()
        : (sensorStream.getNormalizedSnapshot ? sensorStream.getNormalizedSnapshot() : sensorStream.getSnapshot());
      const snapshotNow = Number(liveSnapshot?.now) || Date.now();
      const liveDevices = turnDeviceId
        ? (liveSnapshot.devices || []).filter((d) => d && d.deviceId === turnDeviceId)
        : (liveSnapshot.devices || []);
      const ageText = (at) => {
        const timestamp = Number(at) || 0;
        return timestamp > 0 ? `${Math.max(0, snapshotNow - timestamp)}ms` : '未收到';
      };
      const liveLines = liveDevices.map((d) => {
        const rawSp = Number(d.rawSphincterPressure ?? d.sphincterPressure) || 0;
        const rawTt = Number(d.rawTiptoePressure ?? d.tiptoePressure) || 0;
        const maxSp = Number(d.maxSphincterPressure) || 100;
        const maxTt = Number(d.maxTiptoePressure) || 100;
        const spAt = Number(d.sphincterPressureAt) || Number(d.lastUpdateAt) || 0;
        const ttAt = Number(d.tiptoePressureAt) || Number(d.lastUpdateAt) || 0;
        const spValue = spAt > 0 ? `${d.sphincterPressure}/100（原始 ${rawSp}/${maxSp}，样本年龄 ${ageText(spAt)}）` : '未收到';
        const ttValue = ttAt > 0 ? `${d.tiptoePressure}/100（原始 ${rawTt}/${maxTt}，样本年龄 ${ageText(ttAt)}）` : '未收到';
        return `  设备 ${d.deviceId.slice(-6)}: 气压通道=${spValue}, 踮脚压力=${ttValue}`;
      });
      if (liveLines.length > 0 || hasSensorChanges) {
        const sensorControlRule = controlMode === 'director'
          ? (hasSensorChanges
            ? '- 你必须根据客观变化主动推进剧情，并按临场规则主动调 set_output/stop_output；strength 档位由你按剧情自由决定，但必须遵守安全封顶。\n'
            : '- 当前没有显著变化时仍要参考快照保持剧情连续；是否改变输出由你按剧情决定，不要虚构读数变化。\n')
          : '- 你必须按当前本地玩法阶段与可信快照承接剧情；设备输出仍由本地玩法引擎裁决。\n';
        sensorContext = '\n\n【传感器实时读数（过去 30s 变化）】\n' + lines.join('\n') + '\n【设备当前读数快照】\n' + liveLines.join('\n') + '\n【传感器联动铁律】\n' +
          '- 上面是用户身体状态的客观读数变化，不是用户说的话。\n' +
          '- 这是本轮生成开始前取得的可信真机快照；模型生成期间不会逐字连续更新，紧急停止由本地实时守卫逐拍执行。\n' +
          '- 快照里的 `/100` 是按当前传感器上限折算后的归一化读数；上限越高，同一原始值折算后越低，越不容易触发寸止。\n' +
          sensorControlRule +
          '- 剧情里直接写「你的身体……」「你脚下……」「呼吸和肌肉变化……」对应 sensor 变化，不要把内部传感器名或设备部件名直接说出来。\n' +
          (hasSensorChanges
            ? '【密度铁律】**这一轮必须**：至少 4 句、**双换行段落断行**、强制感词 ≥2、五感维度 ≥3、小念身体语言 ≥1。① 过程铺垫 ② 在剧情需要时同步调 set_output/stop_output ③ 1 句带具体动作的撩拨或质问收尾。**严禁**跳到结果、只给选择、一句话打发。'
            : '当前值稳定不等于没有状态；承接当前体感即可，不要为了证明读取成功而强行升档。');
      }
    } catch (_) { /* best-effort */ }
    if (sensorContext && llmMessages[0]) {
      prependSystemContext(llmMessages, sensorContext);
    }

    const matchedReminder = (!narrationMode && controlMode !== 'director') ? buildTriggeredPlayReminder(message, resolvedPlays) : '';
    if (matchedReminder && llmMessages[0]) {
      prependSystemContext(llmMessages, '【策略匹配·剧情触发】\n' + matchedReminder);
    }

    if (reminder) {
      const cap = String(reminder.match(/capability=(\w+)/)?.[1] || 'strength');
      const isStrength = cap === 'strength';
      if (controlMode === 'director') {
        const capWordHint = isStrength ? 'capability=strength → 只写身体收束、发紧、压迫、放松和呼吸变化，不写非当前真机支持的器材外形或设备声音' : 'capability=shock → 用短促、明确、克制的电感体感';
        prependSystemContext(llmMessages, '【当前系统背景】\n' + reminder + '\n\n【AI NPC 自主导演提示】这不是手动本地玩法信号；不要套用本地玩法库固定规则。你可以把背景当灵感自由推进，但台词里的体感变化必须用 set_output/stop_output 落地（capability=' + cap + '；' + capWordHint + '）。');
      } else {
        const capWordHint = isStrength ? 'capability=strength → 只写身体收束、发紧、压迫、放松和呼吸变化，不写非当前真机支持的器材外形或设备声音' : 'capability=shock → 用短促、明确、克制的电感体感';
        prependSystemContext(llmMessages, '【当前收到的剧情信号】\n' + reminder + '\n\n【硬性规则·密度铁律】立刻按【五感戏】三段写：\n- 至少 4 句，**必须有段落断行**（双换行分隔）。\n- 强制感词 ≥2、五感维度 ≥3、小念身体语言 ≥1。\n- ① 过程描写 ② **必须调 set_output**（capability=' + cap + '，value 相邻档位；' + capWordHint + '）③ 1 句**带具体动作的**撩拨或质问收尾。\n- 严禁：跳到结果、只给选择、连续 3 轮同句型。');
      }
    }

    // 旁白模式：玩法运行中由引擎按真规则驱动设备，AI 只负责「写此刻这一拍」——别一股脑把整段说完。
    // 关 tools：设备节奏归引擎管，AI 不该在旁白里再争着 set_output 打架；要短（~150 token）；要留钩子。
    if (narrationMode) {
      prependSystemContext(llmMessages, '【旁白模式·只写这一拍】此刻真机正按你在主对话里发的 set_output 意图持续保持——强度就是上面【设备真实状态】里那个数，由引擎钳制+按真规则寸止。\n- 只写「此刻这一个瞬间」：2–3 句、≤60 字，照实描当前身体的紧/松/烫/麻，结尾 1 句钩子把球抛回（「还忍得住？」「想喘口气？」）。\n- 强度在升才写收紧加重；强度为 0 / 空拍才写松开缓一口——别凭空说「加一档」如果真机其实没动。\n- 这里是旁白，**不要**新发 set_output、不要 propose_play；改强度的动作留给主对话那一轮（你那时调 set_output 才会让真机变）。\n- 严禁总结、一次写完整段、报数值、非当前真机支持的器材外形或设备声音。');
    }
    const firstLLMOptions = narrationMode ? { maxTokens: 170, temperature: 0.8 } : { tools: DEVICE_SPIRIT_TOOLS };
    aiTurnControl.assertTurnCurrent(turnToken);
    const firstMessage = await callLlm(aiConfig, llmMessages, { ...firstLLMOptions, signal: turnToken.signal });
    aiTurnControl.assertTurnCurrent(turnToken);
    const toolCalls = Array.isArray(firstMessage.tool_calls) ? firstMessage.tool_calls : [];
    const issuedCommands = [];

    if (toolCalls.length > 0) {
      llmMessages.push({
        role: 'assistant',
        content: firstMessage.content || '',
        tool_calls: toolCalls,
      });
      for (const tc of toolCalls) {
        aiTurnControl.assertTurnCurrent(turnToken);
        const name = tc?.function?.name || '';
        let args = {};
        try { args = JSON.parse(tc.function?.arguments || '{}'); } catch (_) { args = {}; }
        try {
          aiTurnControl.assertTurnCurrent(turnToken);
          const result = await executeDeviceSpiritTool(name, args, summaryDevicesOf(summary), sid, turnDeviceId, turnToken);
          aiTurnControl.assertTurnCurrent(turnToken);
          const capability = defaultToolCapability(args);
          const route = commandRouteForToolCall(name, result, controlMode);
          llmMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(result),
          });
          deviceSpiritService.recordCommand({
            source: 'ai',
            deviceId: result?.deviceId || '',
            action: commandActionForToolCall(name, args),
            params: {
              value: result?.value ?? args.value,
              durationMs: result?.durationMs ?? args.durationMs,
              requestedValue: args.value,
              requestedDurationMs: args.durationMs,
              capability,
              route,
              sustained: !!result?.sustained,
            },
            transport: result?.transport || 'unknown',
            status: 'ok',
            note: result?.note || `AI: ${name}`,
          });
          issuedCommands.push({ name, args, result });
        } catch (err) {
          if (aiTurnControl.isCancellationError(err) || !aiTurnControl.isTurnCurrent(turnToken)) {
            throw aiTurnControl.isCancellationError(err) ? err : aiTurnControl.cancellationError('invalidated-during-tool');
          }
          const capability = defaultToolCapability(args);
          const route = commandRouteForToolCall(name, null, controlMode);
          const toolError = {
            ok: false,
            error: {
              code: err?.code || 'TOOL_CALL_FAILED',
              message: err?.message || String(err),
              status: err?.status || null,
            },
          };
          llmMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(toolError),
          });
          deviceSpiritService.recordCommand({
            source: 'ai',
            deviceId: '',
            action: commandActionForToolCall(name, args),
            params: { ...args, capability, route },
            transport: 'unknown',
            status: 'failed',
            note: `AI 指令失败: ${err?.message || err}`,
          });
          issuedCommands.push({ name, args: { ...args, capability, route }, result: toolError });
        }
      }
      aiTurnControl.assertTurnCurrent(turnToken);
      const secondMessage = await callLlm(aiConfig, llmMessages, { signal: turnToken.signal });
      aiTurnControl.assertTurnCurrent(turnToken);
      const finalReply = sanitizeNpcReply(secondMessage.content || firstMessage.content || '');
      history.push({ role: 'assistant', content: finalReply });
      saveHistory(sid, history, summaryText);
      // 不论 LLM 是否调工具，sensor 事件在 LLM 看过一次后即消费，避免下一轮重复注入
      try { const _ss2 = require('../services/sensorStreamService'); _ss2.markAllConsumed(); } catch (_) {}
      return {
        ok: true,
        reply: finalReply,
        sessionId: sid,
        historyLength: history.length,
        hasSummary: Boolean(summaryText),
        commands: issuedCommands,
        usedTools: toolCalls.length,
        autoTrigger,
      };
    }

    const reply = sanitizeNpcReply(firstMessage.content || '');
    // 模型没调 set_output 时，导演模式兜底：解析台词里的强度，照比例直接持续下发到真机，让设备和对话对得上号。
    // 路线A（用户手点了玩法按钮、引擎运行中）时不走兜底——引擎按真规则持续驱动真机，
    // 兜底会另起一道「导演保持」route=B 与引擎 route=A 互相抢方向盘，导致强度在「玩法真规则/导演同步」间来回闪、设备混乱。
    // 只看「引擎此刻是否真的在转」——别用 getPlaySession 判：玩法结束/end-play 后
    // playSessions 里那条记录可能没被清掉，会一直卡成 playActive=true，把导演兜底永久封掉，
    // 表现为「聊天后 AI 不再主动控制设备」。引擎没转 = 路线B，兜底就该开。
    const driverPlayActiveForFallback = !!(typeof playDriver !== 'undefined' && playDriver.isRunning && playDriver.isRunning(sid));
    if (!narrationMode && !driverPlayActiveForFallback) {
      try {
        const fb = await directorFallbackApply(reply, sid, turnDeviceId, turnToken);
        if (fb) logger.info('chat', `director fallback sid=${sid} pct=${fb.pct} value=${fb.value} ok=${fb.ok||fb.stopped}`);
      } catch (e) {
        if (aiTurnControl.isCancellationError(e) || !aiTurnControl.isTurnCurrent(turnToken)) throw e;
        logger.warn('chat', `director fallback failed: ${e?.message || e}`);
      }
    } else if (!narrationMode && driverPlayActiveForFallback) {
      logger.info('chat', `director fallback skipped sid=${sid} (play running, engine is authority)`);
    }
    aiTurnControl.assertTurnCurrent(turnToken);
    history.push({ role: 'assistant', content: reply });
    saveHistory(sid, history, summaryText);
    // 不论 LLM 是否调工具，sensor 事件在 LLM 看过一次后即消费
    try { const _ss2 = require('../services/sensorStreamService'); _ss2.markAllConsumed(); } catch (_) {}
    return {
      ok: true,
      reply,
      sessionId: sid,
      historyLength: history.length,
      hasSummary: Boolean(summaryText),
      commands: [],
      usedTools: 0,
      autoTrigger,
    };

  } finally {
    aiTurnControl.finishTurn(turnToken);
  }
}

// 自动闭环：传感器读数变化触发的一轮，走 director 路线（AI NPC 自由导演），不套本地玩法阶段。
// 由 autoPilotService 在「真机/仿真读数越过阈值 + 冷却通过 + AI 已配置」时调用。
async function autoPilotTurn({ sid, message, systemReminder, narrationMode = false, deviceId = '', trigger = '' }) {
  const safeSid = safeSessionId(sid);
  const resolvedTurnKind = narrationMode ? 'local-narration' : (trigger || 'sensor');
  if (aiTurnControl.hasActiveTurns({ sessionId: safeSid, kinds: ['manual'] })) {
    throw aiTurnControl.cancellationError('manual-turn-active');
  }
  const turnToken = aiTurnControl.beginTurn({
    sessionId: safeSid,
    deviceId,
    kind: resolvedTurnKind,
    supersede: 'kind',
  });
  try {
    let aiConfig = {};
    try { aiConfig = deviceSpiritService.getRawConfig() || {}; } catch (_) { aiConfig = {}; }
    if (!aiConfig?.apiKeySaved || !aiConfig?.apiKey) return { ok: false, error: 'AI_NOT_CONFIGURED' };
    const sum = await onboardingService.getOnboardingSummary().catch(() => ({ devices: [], recommendedDevice: null }));
    aiTurnControl.assertTurnCurrent(turnToken);
    const result = await runTurnInternal({
      sid: safeSid,
      message,
      systemReminder,
      autoTrigger: true,
      aiConfig,
      summary: sum,
      narrationMode,
      deviceIdHint: deviceId,
      turnKind: resolvedTurnKind,
      existingTurnToken: turnToken,
    });
    return { ok: true, ...result };
  } finally {
    aiTurnControl.finishTurn(turnToken);
  }
}

router.post('/send', async (req, res) => {
  let preflightTurn = null;
  try {
    const { message, sessionId, systemReminder } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      return sendError(res, 'CHAT_MESSAGE_REQUIRED', '消息内容不能为空', 400);
    }
    const sid = safeSessionId(sessionId);

    const state = loadHistory(sid);
    let history = state.messages;
    let summaryText = state.summary;
    // 斜杠指令（无需 API Key；不调 LLM）：/shock-off / /stop-all 立刻下发急停 + 写 audit。
    const rawMessage = String(message || '').trim();
    const slashMatch = rawMessage.match(/^\s*\/(shock-?off|stop-?all)\b\s*([^\n]*)$/iu);
    const naturalStop = immediateStopIntent(rawMessage);
    if (slashMatch || naturalStop) {
      const cmd = slashMatch ? String(slashMatch[1] || '').toLowerCase() : 'natural-stop';
      const tail = slashMatch ? String(slashMatch[2] || '').trim() : '';
      const note = naturalStop
        ? `chat.natural-stop:${naturalStop.reason}`
        : (tail ? `chat.${cmd}: ${tail}` : `chat.${cmd}`);
      const slashDeviceId = String((req.body || {}).deviceId || '').trim();
      try {
        const stopResult = await deviceSpiritService.stopOutput({ source: 'manual', recordAudit: true, note, deviceId: slashDeviceId });
        // 重置冷却，让 AI 之后想再触发时不必等满冷却。
        try { safetyService.setLastTriggerAt(0); } catch (_) {}
        const audit = safetyService.recordAudit({
          source: 'manual',
          deviceId: stopResult?.deviceId || '',
          action: cmd,
          capability: '',
          voltage: null,
          durationMs: null,
          rawVoltage: null,
          rawDurationMs: null,
          clampReason: 'emergency',
          cooldownRemainingMs: 0,
          status: 'emergency',
          note,
        });
        const hint = stopResult?.transport === 'noop' ? '（当前无真机在线）' : `（链路 ${String(stopResult?.transport || '').toLowerCase() || 'unknown'}）`;
        const reply = `好。已急停 ${hint}。要继续的话，喊我「再来一次」。`;
        history.push({ role: 'user', content: rawMessage });
        history.push({ role: 'assistant', content: reply });
        saveHistory(sid, history, summaryText);
        return res.json({ ok: true, reply, sessionId: sid, historyLength: history.length, hasSummary: Boolean(summaryText), commands: [{ name: 'emergency_stop', args: { cmd, note }, result: stopResult }], usedTools: 0, audit });
      } catch (e) {
        return sendError(res, naturalStop ? 'CHAT_NATURAL_STOP_FAILED' : 'CHAT_SLASH_FAILED', e?.message || String(e), 500);
      }
    }

    let aiConfig = {};
    try { aiConfig = deviceSpiritService.getRawConfig() || {}; } catch (_) { aiConfig = {}; }
    if (!aiConfig?.apiKeySaved || !aiConfig?.apiKey) {
      return sendError(res, 'CHAT_AI_NOT_CONFIGURED', '请先在「剧情模型」保存 API Key', 400);
    }

    const deviceIdHint = String((req.body || {}).deviceId || '').trim();
    preflightTurn = aiTurnControl.beginTurn({
      sessionId: sid,
      deviceId: deviceIdHint,
      kind: 'manual',
      supersede: 'session',
    });
    const summary = await onboardingService.getOnboardingSummary().catch(() => ({ devices: [], recommendedDevice: null }));
    aiTurnControl.assertTurnCurrent(preflightTurn);

    // 非斜杠消息统一走 runTurnInternal（传感器实时读数 / 双模式控制权 / 安全门在其内部注入）。
    const result = await runTurnInternal({ sid, message, systemReminder, aiConfig, summary, deviceIdHint, existingTurnToken: preflightTurn });
    const { autoTrigger: _at, ...resultRest } = result;
    void _at;
    return res.json({ ok: true, ...resultRest });
  } catch (error) {
    logger.warn('chat send failed', error?.message || error);
    if (aiTurnControl.isCancellationError(error)) {
      sendError(res, 'CHAT_TURN_CANCELLED', '本轮已停止或由新的控制模式接管', 409);
    } else {
      sendError(res, 'CHAT_SEND_FAILED', error?.message || String(error), error?.status || 500);
    }
  } finally {
    if (preflightTurn) aiTurnControl.finishTurn(preflightTurn);
  }
});

router.get('/history', (req, res) => {
  const sid = safeSessionId(req.query.sessionId);
  const state = loadHistory(sid);
  res.json({ ok: true, sessionId: sid, history: state.messages });
});

router.delete('/history', (req, res) => {
  const sid = safeSessionId(req.query.sessionId);
  try {
    const fp = historyFile(sid);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    res.json({ ok: true, sessionId: sid });
  } catch (e) {
    sendError(res, 'CHAT_HISTORY_CLEAR_FAILED', e?.message || String(e), 500);
  }
});

try {
  deviceSpiritService.onEmergencyStop((options = {}) => {
    aiTurnControl.invalidateTurns({ reason: 'emergency-stop' });
    clearDirectorForDevice(options.deviceId);
    endPlaySessionsForDevice(options.deviceId);
  });
} catch (_) {}

module.exports = router;
module.exports.autoPilotTurn = autoPilotTurn;
module.exports.runTurnInternal = runTurnInternal;
module.exports.getPlaySession = getPlaySession;
module.exports.__test = {
  parseDirectorStrengthTarget,
  parseDirectorStrength,
  sanitizeNpcReply,
  resolveTurnDeviceId,
  resolveDirectorFallbackDeviceId,
  matchesPlayStreamSid,
  matchesPlayStreamOutput,
  directorFallbackApply,
  executeDeviceSpiritTool,
  startPlaySession,
  endPlaySessionsForDevice,
  onOutput,
  emitOutput,
  clearDirectorForDevice,
  clearAllDirector,
  buildDeviceSpiritSystemPrompt,
  normalizeControlMode,
  resolveControlModeForTurn,
  hasManualPlaySignal,
  immediateStopIntent,
  DIRECTOR_HOLD_REFRESH_MS,
  DIRECTOR_HOLD_DURATION_MS,
};
module.exports.setPlayPhase = (sid, phase) => {
  const sess = playSessions.get(sid);
  if (sess && Number.isInteger(phase)) { sess.phase = Math.max(0, Math.min(sess.plan.length - 1, phase)); sess.phaseTurns = 0; }
  return sess;
};
module.exports.endPlaySession = endPlaySession;
module.exports.isEdgingPlayId = (id) => id === 'pressure-edging' || id === 'pressure-edging-v2' || id === 'pressure-edge-3stage' || id === 'pressure-pulse';
