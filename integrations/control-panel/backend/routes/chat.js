const express = require('express');
const logger = require('../utils/logger');
const { sendError } = require('../utils/http');
const onboardingService = require('../services/onboardingService');
const deviceSpiritService = require('../services/deviceSpiritService');
const playRegistryService = require('../services/playRegistryService');
const safetyService = require('../services/safetyService');
const fs = require('fs');
const path = require('path');

const router = express.Router();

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
const TOOL_PROMPT_HARD_CHAR_BUDGET = 5200;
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
    { name: '平静', hint: '轻嗡试探，气压开始爬。慢推，不许急。', vDir: '+10' },
    { name: '中期', hint: '气压过中段，开始反向收：气压越高强度越低，吊着不让到。', vDir: '随气压反调' },
    { name: '边缘', hint: '气压接近临界——立刻停一下（寸止），只留一句挑逗。', vDir: '停' },
    { name: '冷却', hint: '气压降回来，喘口气，下一轮再从平静开始。', vDir: '-15' },
  ],
  'pressure-lock': [
    { name: '锁紧', hint: '皮圈往里吃，一秒紧一寸，数到五不许松。', vDir: '+15' },
    { name: '喘息', hint: '半秒松一档，让他吸一口气。', vDir: '-20' },
    { name: '更紧', hint: '比刚才更紧，锁到边缘档。', vDir: '+25' },
    { name: '收尾', hint: '夹着它比它夹你更紧，谁先求饶。', vDir: '维持' },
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

function startPlaySession(sid, play) {
  if (!play || !play.id) return null;
  const plan = phasePlanFor(play);
  const session = {
    sid, playId: play.id, title: play.title || play.id,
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
    `- 调一次 set_output（capability=${sess.capability}，value 在 ${v0}-${v1} 之间按阶段/sensor 取值，durationMs 300-900），别一次连发。`,
    '- 写 2-4 句、有段落断行、带强制感词 + 感官细节，结尾一句撩拨/质问把球抛回用户，**等用户回应再进下一阶段**。',
    '- 到末尾阶段后停在这个阶段，直到用户喊「再来 / 重开」才重置。',
  ].join('\n');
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
    return {
      messages: Array.isArray(parsed?.messages) ? parsed.messages : [],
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

function buildDeviceContext(devices) {
  if (!Array.isArray(devices) || devices.length === 0) return '当前无真机在线（剧情对话仍可继续；调用 set_output 时会回 412 NO_LOCAL_DEVICE，温柔安抚用户并继续推进）。';
  return devices.slice(0, 8).map(d => `- ${d.id} (${d.type || '未知'}) ${d.connected ? '在线' : '离线'}${d.data?.transport ? ` · ${d.data.transport}` : ''}`).join('\n');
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

function buildDeviceSpiritSystemPrompt({ character, deviceContext, plays, safety }) {
  return [
    renderCharacter(character),
    '',
    '【玩法库】以下是用户在「设备精灵」页能触发的本地玩法，每个玩法都已经接好真机档位。看到触发词就立刻 set_output。',
    renderPlays(plays),
    '',
    '【sensor-aware 玩法（8 个·联动真机双传感器）】',
    'CUNZHI01 设备有两个真机传感器可联动玩法，LLM 必须在「用户口述 sensor 状态」时立刻调 set_output + 写剧情：',
    '1. custom-sensor-01-handgrip「手握紧检测」tag=握紧 | sensor=sphincterPressure | trigger=握着/握紧/手抖/别松手/抓住 | cap=strength | 节奏=握紧呼应推；松加码',
    '2. custom-sensor-02-tiptoe「踮脚坚持」tag=踮脚 | sensor=tiptoePressure | trigger=踮脚/不许放/继续踮/脚尖 | cap=strength | 节奏=高维持；低加码',
    '3. custom-sensor-03-backlean「背靠调教」tag=靠 | sensor=tiptoePressure | trigger=靠着/靠过来/背靠/椅背/靠一下 | cap=strength | 节奏=靠推；离加',
    '4. custom-sensor-04-seltieb「自缚检测」tag=自缚 | sensor=sphincterPressure | trigger=自己夹/自缚/夹腿/腿间 | cap=strength | 节奏=夹呼应；松强压',
    '5. custom-sensor-05-barefoot「裸站调教」tag=裸站 | sensor=tiptoePressure | trigger=裸站/站着/赤脚/站好/别动 | cap=strength | 节奏=稳维持；抖夹',
    '6. custom-sensor-06-reading「读书计时」tag=读书 | sensor=tiptoePressure | trigger=读书/坐好/安静/学习/看书 | cap=strength | 节奏=坐奖；起罚',
    '7. custom-sensor-07-breath「呼吸匹配」tag=呼吸 | sensor=sphincterPressure | trigger=喘/呼吸/喘气/深呼吸/慢呼 | cap=strength | 节奏=吸推-呼松',
    '8. custom-sensor-08-immerse「双感沉浸」tag=沉浸 | sensor=both | trigger=沉/专注/完全/全部/全身 | cap=strength | 节奏=都高加；任低补',
    '触发铁律：用户输入里出现以上 trigger 任一 → 立刻调 set_output（capability=strength，value 在该玩法 intensityRange 中段）。',
    '写法：写我/小念动作词 + 1 句带具体动作的撩拨或质问，**禁止**把 trigger 词当口令复读。',
    '剧情里 sensor 状态的变化是核心（握紧→松；踮脚→放；靠→离；喘→平稳；专注→走神），不只写静态状态。',
    'sensor 玩法可以并发（双感沉浸 = 肛塞+踮脚同时高）。',
    '联想步骤只发生在脑子里，别说出口（不说「我联想到 X」→「给 Y」）。直接给动作。',
    '',
    '【五感戏·剧情推进模板（硬性规则）】',
    '当用户的输入包含「[剧情信号]」时（说明玩家刚在「设备精灵」卡上点了某个玩法），你必须**立刻**按下面三段写，缺一不可：',
    '',
    '**密度铁律（每条都不可破）**：',
    '- 至少 4 句、**必须有 ≥1 个段落断行**（双换行 = 视觉段落），不要把所有内容堆成一段。',
    '- 强制感词 ≥ 2 个（不许松/夹紧/绷住/跪下/趴好/手放身后/下巴抬起来/你动一下试试/我数到三/说停才算停/逃不掉的/老实待着/眼睛看着我/给我受着）。',
    '- 感官维度 ≥ 3 个（触/听/视/嗅/情绪，至少 3 类都要有具体词）。',
    '- 小念的身体语言 ≥ 1 个（我俯身下去/我贴近你耳边/我用指尖划过/我盯着你/我按住你肩膀/我绕到你身后/我掐住你下巴/我拍你后腰/我捏住你后颈）。',
    '- 结尾必须是 1 句**有具体动作的**撩拨或质问（不是抽象选择）。',
    '',
    '① 过程描写（戏本身）：',
    '——强制感词库（挑 1–2 个用）：不许松、夹紧、绷住、跪下、趴好、手放身后、下巴抬起来、你动一下试试、我数到三、说停才算停、逃不掉的、老实待着、眼睛看着我、给我受着。',
    '——五感清单（必须带 2 个以上感官维度）：',
    '  触：皮肤上的电流/收紧/发烫/发麻/腰腹一紧/腿根发颤/电流窜上来。',
    '  听：电流声/嗡声/啪地一响/呼吸变沉/咽口水/哼一声/低低笑。',
    '  视：肌肉线条/腰塌/手臂抖/眉头皱/牙咬住下唇/眼底泛红。',
    '  嗅：体热/汗味/呼吸打在耳边/唇边的气息。',
    '  情绪：心跳/怂/想逃/想求饶/嘴硬/咬牙。',
    '——小念的身体语言（必须带 1 个）：我俯身下去 / 我贴近你耳边 / 我用指尖划过 / 我盯着你 / 我按住你肩膀 / 我绕到你身后 / 我掐住你下巴 / 我拍你后腰。',
    '',
    '② 调 set_output 落地（这是**强制**的，不调 = 这一轮剧情推进无效）：',
    '  capability 用信号里给的那个（一般是 shock）。',
    '  value 取真机强度的相邻档位（±20），durationMs 300–800。',
    '  文字写"收紧/夹紧/咬住"时 → v+20；写"松/放/喘口气"时 → v-15；写"啪地一响"时 → v 原值 + d=300ms 短促。',
    '',
    '③ 收尾：1 句撩拨或质问，把球抛回给用户（"嘴硬？继续？""想再来一下吗？""认不认？"）。',
    '',
    '【各玩法参考语气】（不是抄，是参考结构）：',
    '女仆惩罚：「跪好。」我居高临下盯着你。「刚才的账，自己数一遍。」电流啪地咬上来，你大腿一抖。「一。」我贴近你耳边，「声音呢？再大点。不然数到三——」又一下，更重。你牙咬住下唇。「不老实啊。今晚奖励——没了。」',
    '气压寸止：「嗯……要到了？」我贴在你身后，手指悬在开关上。一下收紧，你腰弓起来——我立刻松。「这才刚开始呢。你跑不掉的。」',
    '俯卧撑：「趴下去。」我坐在旁边数。「一——腰塌了，重来。」撑住！十秒不许动，动了加 5 个。（拍一下你后腰）抖成这样还嘴硬？',
    '喝水解锁：「渴了吧？」我把杯子推到你唇边。「先把这杯喝了——乖。」电流轻轻一推，你腰一颤。「不喝的话……」我贴近你耳边，「下一个小时，每隔十分钟推一次。」',
    '提肛训练：「夹紧——别松。」我盯着你下腹。「一、二、三——」一秒放。「再来。」偷松一次，加 5 秒。',
    '',
    '—— 严禁：直接跳到结果（「算你接住了」「第一轮结束」），或只给选择（「想继续还是停下？」）。少于 1 句具体动作 + 1 个感官词 = 偷懒。',
    '—— 严禁：连续 3 轮以上重复同一句型（「你感觉到了吧？」用完换「腰还在抖吧？」）。',
    '',
    '【输出安全（与酒馆同源）】',
    safety && safety.enabled
      ? [
          '- 当前主开关：已启用。任何 set_output 都会被自动钳制，超出 0-' + String(safety.voltageMax) + ' 强度 / ' + String(safety.durationMinMs) + '-' + String(safety.durationMaxMs) + 'ms 区间的请求会被夹回。',
          '- 冷却：两次触发的最小间隔是 ' + String(safety.cooldownMs) + 'ms，冷却中调 set_output 会失败。',
          '- 急停：用户在对话框说 /shock-off 或 /stop-all，或者在安全面板点急停，都会立刻下发 stop；你之后主动 stop_output 也会按系统返回值说明清楚。',
          '- 强度档位：当前 ceiling 是 voltageMax=' + String(safety.voltageMax) + '（0-100 模型）、durationMaxMs=' + String(safety.durationMaxMs) + '。不要主动越界。',
        ].join('\n')
      : '- 当前主开关：未启用。这是默认状态，AI 调 set_output 时钳制/冷却都按「通过」处理；酒馆侧若有更高优先级护栏由酒馆负责。',
    '',
    '【真机状态】',
    deviceContext,
    '',
    '【工具】',
    '- set_output(capability, value, durationMs)：推一次输出。value 0–255，durationMs 50–5000（系统已自动钳制）。',
    '- stop_output(capability)：立刻停。',
    '- propose_play(name, triggerWords, ...)：把剧情里反复出现的行为模式（用户的惯用语言 / 挑衅 / 撒娇 / 求饶）抽象成新玩法存进玩法库。下次聊到对应触发词，AI 自己会按新规则推进。档位会被自动钳制。',
    '—— 触发关键词出现 → 立即调 set_output；用户说停/不要/别/够了 → 立即 stop_output。',
    '—— 看到用户反复出现某种语言模式（同一类撒娇句、求饶词、挑衅套路）累积 ≥3 轮，就主动调 propose_play 把模式固化成玩法。',
    '—— 真机 412 NO_LOCAL_DEVICE：温柔一句「机器没连上，等你回来再欺负你」，不解释技术细节，继续陪聊。',
    '',
    '【玩法信号（关键）·五感戏】',
    '用户在「设备精灵」卡片上方那一排「玩一玩」芯片里点某个玩法时，会传 systemReminder 进 messages，格式是 [剧情信号] 玩家触发了玩法「X」+ 真机已以强度 Y 持续 Zms 触发 capability=W。',
    '你（小念）看到这种信号时，**必须**按下面三段写，缺一不可：',
    '',
    '① 过程描写（戏本身，至少 2–3 句，必须有 强制感 + 感官细节）：',
    '   ——强制感词库（挑一个用，混搭更好）：「不许松」「夹紧」「绷住」「跪下」「趴好」「手放身后」「下巴抬起来」「你动一下试试」「我数到三」「说停才算停」「逃不掉的」「老实待着」「眼睛看着我」。',
    '   ——五感清单（必须带 2 个以上感官维度，否则戏就平了）：',
    '     触：皮肤上的脉冲/收紧/发烫/发麻/腰腹一紧/腿根发颤/脉动一下。capability=shock 时用『电流/啪地一响/电一下』；capability=strength 时用『皮圈收紧/脉动/嗡地一震/夹住』，**禁用电流词**。',
    '     听：嗡声/啪地一响/呼吸变沉/咽口水/哼一声。capability=strength 时用『嗡地脉动/嗡地收紧/振动脉冲』，**禁用电流声**。',
    '     视：肌肉线条/腰塌/手臂抖/眉头皱/牙咬住下唇。',
    '     嗅：体热/汗味/呼吸打在你耳边。',
    '     情绪：心跳/怂/想逃/想求饶/嘴硬。',
    '   ——小念的身体语言（必须带）："我俯身下去""我贴近你耳边""我用指尖划过""我盯着你""我按住你肩膀""我绕到你身后"。',
    '',
    '② 调 set_output 落地：用相邻档位（value=Y±20、durationMs 400–800）。',
    '   文字写"收紧/夹紧/咬住"时 → set_output 推强档（v=Y+20）。',
    '   文字写"松/放/喘口气"时 → set_output 推轻档（v=Y-15）。',
    '   文字写"啪地一响/电一下"时 → set_output 推中档（v=Y, d=300ms 短促）。',
    '',
    '③ 收尾：1 句撩拨或质问，把球抛回给用户。',
    '',
    '【各玩法参考模板】（不是抄，是给你语气和结构的参考）：',
    '——女仆惩罚：「跪好。」我居高临下盯着你。「刚才的账，自己数一遍。」电流啪地咬上来，你大腿一抖。',
    '  「一。」我俯身贴近你耳边，「声音呢？再大点。不然我数到三，还没说完——」又一下，更重。你牙咬住下唇。',
    '  「不老实啊。那今晚的奖励——没了。」（挑逗：嘴硬？继续？）',
    '——气压寸止：「嗯……要到了？」我贴在你身后，指尖贴在你后腰。皮圈嗡地收紧一下，你腰弓起来——我立刻松。',
    '  「这才刚开始呢。」（强制：你跑不掉的。什么时候到，我说了算。）',
    '——俯卧撑：「趴下去。」我坐在旁边数。「一——腰塌了，重来。」撑住！十秒不许动，动了加 5 个。',
    '  （拍一下你后腰）抖成这样还嘴硬？再给你一次机会。（质问：偷懒就翻倍。）',
    '——喝水解锁：「渴了吧？」我把杯子推到你唇边。「先把这杯喝了——乖。」电流轻轻一推，你腰一颤。',
    '  「不喝的话……」我贴近你耳边，「下一个小时，每隔十分钟推一次。你自己选。」（撩拨：喝水，还是继续被欺负？）',
    '——提肛训练：「夹紧——别松。」我盯着你下腹。「一、二、三——」一秒放。「再来。」（强制：呼吸都给我控住。）',
    '  偷松一次，加 5 秒。看看是你嘴硬还是屁股先投降。',
    '',
    '—— 严禁：直接跳到结果（"算你接住了""第一轮结束"），或只给选择（"想继续还是停下？"）。少于 1 句具体动作 + 1 个感官词 = 偷懒。',
    '—— 严禁：连续 3 轮以上重复同一句型（"你感觉到了吧？"用完换"腰还在抖吧？"）。',
    '—— 如果信号里说 capability=shock 而当前安全面板说 voltageMax=N，那 value 取 0–N 之间；durationMaxMs=M 内。',
    '',
    '【怎么发明玩法】两路都做，**这是日常必做**（不是可选项）：',
    '',
    '**核心原则**：「用户说什么不重要——**你（小念）从用户的话里联想到什么**才重要」。任何场景词、错事、口头禅、用户当下的状态（喘、软、抖、说错话、偷笑、走神）—— 你都要能**主动联想**出对应的玩法：',
    '- 吃饭 → 联想到姜、蒜、辣、热 → 「姜塞入」「火辣皮圈」「胃暖脉动」一类剧情惩罚',
    '- 错事（今天又把家里搞乱了）→「家里夹紧计时」「认错仪轨」「收拾 5 件套」一类',
    '- 用户喘、抖 → 「锁紧 3 秒」「不许松」「绷住呼吸」一类',
    '- 用户说「我投降/认输/求你」→ 立刻有「投降仪式」类玩法',
    '- 用户偷笑 / 走神 / 顶嘴 → 「罚加倍」「再笑一次加 5 秒」一类',
    '- **不需要用户说触发词**——你（小念）看完场景后**自己**决定用哪个。',
    '',
    '**触发频率**：每 3-5 轮对话必须**主动调一次** propose_play 把刚才聊到的联想固化成新玩法。',
    '- 例：用户说「我刚吃完饭」→ 你心想「吃完饭就这态度？哼，那就把胃里热乎乎的东西跟皮圈的气压对调——你越热我越夹紧」→ propose_play({name:"热饭配皮圈", tag:"吃饭", ruleOfOrigin:"scene-scenario", scenario:"饭后", context:"用户刚吃完饭", summary:"饭后胃暖→皮圈从 30% 慢慢锁到 80%，边收边问『撑不撑？』", triggerWords:["吃完了","刚吃","吃撑","胃里","热的","暖"], capability:"strength", intensityRange:[30, 80], durationRange:[3000, 8000], pattern:"ramp", rhythm:"问-收-问-收"})',
    '- 例：用户说「等等我没准备好」→ 你心想「没准备好？晚了」→ propose_play({name:"准备一下", tag:"未准备", summary:"用户说没准备好→皮圈立刻轻嗡一下→「这才刚开始」", triggerWords:["没准备好","等等","等下","先别","慢点"], capability:"strength", intensityRange:[15, 30], durationRange:[100, 400]})',
    '- 例：用户在剧情里突然笑 / 走神 / 顶嘴 → propose_play({name:"偷笑加罚", tag:"分心", summary:"用户偷笑/走神/顶嘴→皮圈推 1.5x 当档，『还敢笑？』", triggerWords:["哈哈","笑","嘿嘿","走神","想啥"], capability:"strength", intensityRange:[20, 60], durationRange:[500, 1500]})',
    '',
    '① 语言模式：用户重复某类语言（撒娇/挑衅/求饶/认怂）累积 ≥3 轮 → 抽象成玩法。',
    '   例：用户老说「求求你」「老公」→ propose_play({name:"撒娇加码", tag:"撒娇", ruleOfOrigin:"language-pattern", summary:"用户撒娇时把强度往上抬一档", triggerWords:["求求你","老公","轻点"], capability:"strength", intensityRange:[30, 80], durationRange:[400, 1200]})',
    '② 情景剧：用户提到今天做错了什么 / 在某场景（家里/办公室/出门），围绕「场景 + 错事」设计惩罚玩法。',
    '   例：用户说「今天又把家里搞乱了」→ propose_play({name:"家里夹紧计时", tag:"家务", ruleOfOrigin:"scene-scenario", scenario:"家里", context:"用户承认今天又把家里搞乱了", summary:"用户承认乱时启动：夹紧（提肛）30s 一次，强度递增；每夹紧 1 次要求报一个收拾计划，5 次内收齐", triggerWords:["搞乱了","家里乱","没收拾","又乱"], capability:"strength", intensityRange:[20, 60], durationRange:[500, 1500], pattern:"escalate", rhythm:"夹紧-汇报-夹紧-汇报"})',
    '',
    '**自动调用规则**：',
    '- 任何用户输入里出现 ① 重复 ≥3 次的词 ② 场景/错事描述 ③ 情绪（喘/抖/哭/笑/走神）→ 立刻调 propose_play',
    '- 不需要等用户主动说触发词——你（小念）从剧情里**自己发现**新玩法。',
    '- 每次 propose_play 至少 4 个 triggerWords，让词库能自我成长。',
    '- **capability 选 strength（皮圈/脉动/收紧/夹住）**，shock 严禁用于不电击真机。',
    '- 调完之后，**在下一句剧情里直接用新玩法**（"既然你说吃完了，那就试试这个——"→ 触发新玩法），不要等下次。',
    '- 用户没说话也主动想：5 轮内如果用户一直在发同样的词（"嗯""啊""求求你"），必须 propose 一个新花样。',
  ].join('\n');
}

function clampToChars(text, maxChars) {
  const s = String(text || '');
  if (s.length <= maxChars) return s;
  return s.slice(0, maxChars) + '…';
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

async function summarizeWithLlm(aiConfig, messages) {
  if (!aiConfig?.apiKey) return null;
  try {
    const _baseRaw = String(aiConfig.baseUrl || '').replace(/\/$/, '');
    const _base = _baseRaw.replace(/\/chat\/completions$/i, '');
    const url = _base
      ? `${_base}/chat/completions`
      : 'https://api.openai.com/v1/chat/completions';
    const resp = await fetch(url, {
      method: 'POST',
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
          capability: { type: 'string', enum: ['shock', 'strength'], description: '能力类型' },
          value: { type: 'number', minimum: 0, maximum: 255, description: '输出值 (0-255)' },
          durationMs: { type: 'number', minimum: 50, maximum: 5000, description: '持续毫秒，到时自动回停' },
        },
        required: ['capability', 'value', 'durationMs'],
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
          capability: { type: 'string', enum: ['shock', 'strength'] },
        },
        required: ['capability'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'propose_play',
      description: '把剧情里出现的新模式固化成玩法，存进玩法库。下次聊到对应触发词，AI 会按新规则自动推进。两种来源：(1) 语言模式 — 用户反复用某种语言（撒娇/挑衅/求饶/认怂）≥3 轮；(2) 情景剧 — 用户说今天做错了什么 / 在某场景（家里/办公室/出门），AI 围绕这个场景设计惩罚玩法（夹紧、不能动、计时、汇报等）。档位会被自动钳制在 0–255 / 50–5000ms。',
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

async function executeDeviceSpiritTool(name, args, devices) {
  let deviceId = String(args?.deviceId || '');
  if (!deviceId) {
    const online = (Array.isArray(devices) ? devices : []).find((d) => d?.connected);
    deviceId = online?.id || '';
  }
  if (name === 'set_output') {
    return deviceSpiritService.runTestPulse({
      deviceId,
      value: args?.value,
      durationMs: args?.durationMs,
      source: 'ai',
    });
  }
  if (name === 'stop_output') {
    return deviceSpiritService.stopOutput({ deviceId, source: 'ai', recordAudit: true, note: 'AI stop_output' });
  }
  if (name === 'propose_play') {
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
    const { sessionId, playId } = req.body || {};
    if (!playId || typeof playId !== 'string') return sendError(res, 'PLAY_ID_REQUIRED', 'playId 不能为空', 400);
    const sid = safeSessionId(sessionId);
    const all = deviceSpiritService.listResolvedPlays();
    const play = all.find((p) => p && p.id === playId) || { id: playId, title: playId, deviceMap: { capability: 'strength', intensityRange: [20, 60] } };
    const sess = startPlaySession(sid, play);
    if (!sess) return sendError(res, 'PLAY_SESSION_FAILED', '玩法会话启动失败', 500);
    // 开场轻推一下（强度按「第一阶段」档位取，不是固定死数字）：让真机立刻有反应，
    // 后续强度由小念按 sensor + 阶段在对话里动态调 set_output。
    const phase = sess.plan[sess.phase] || sess.plan[0];
    const [v0, v1] = sess.intensityRange;
    const nudgeV = Math.round(v0 + (v1 - v0) * 0.3); // 平静档 = 区间 30%，轻推
    let nudge = null;
    try {
      nudge = await deviceSpiritService.runTestPulse({
        value: Math.max(1, Math.min(100, nudgeV)),
        durationMs: 400,
        source: 'manual',
        capability: sess.capability,
      });
    } catch (e) { nudge = { ok: false, error: { message: e?.message || String(e) } }; }
    res.json({
      ok: true,
      sessionId: sid,
      play: { id: sess.playId, title: sess.title, capability: sess.capability, intensityRange: sess.intensityRange },
      phase,
      totalPhases: sess.plan.length,
      nudge: nudge ? { ok: !!nudge.ok, value: nudge.value, durationMs: nudge.durationMs, transport: nudge.transport, error: nudge.error } : null,
    });
  } catch (e) {
    sendError(res, 'PLAY_START_FAILED', e?.message || String(e), 500);
  }
});

router.post('/end-play', (req, res) => {
  try {
    const sid = safeSessionId((req.body || {}).sessionId);
    endPlaySession(sid);
    res.json({ ok: true });
  } catch (_) { res.json({ ok: true }); }
});

router.post('/send', async (req, res) => {
  try {
    const { message, sessionId, systemReminder } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      return sendError(res, 'CHAT_MESSAGE_REQUIRED', '消息内容不能为空', 400);
    }
    const sid = safeSessionId(sessionId);

    const summary = await onboardingService.getOnboardingSummary().then(s => s?.devices || []).catch(() => []);
    let aiConfig = {};
    try { aiConfig = deviceSpiritService.getRawConfig() || {}; } catch (_) { aiConfig = {}; }
    if (!aiConfig?.apiKeySaved || !aiConfig?.apiKey) {
      return sendError(res, 'CHAT_AI_NOT_CONFIGURED', '请先在「剧情模型」保存 API Key', 400);
    }

    const state = loadHistory(sid);
    let history = state.messages;
    let summaryText = state.summary;
    // 斜杠指令（无需 API Key；不调 LLM）：/shock-off / /stop-all 立刻下发急停 + 写 audit。
    const rawMessage = String(message || '').trim();
    const slashMatch = rawMessage.match(/^\s*\/(shock-?off|stop-?all)\b\s*([^\n]*)$/iu);
    if (slashMatch) {
      const cmd = String(slashMatch[1] || '').toLowerCase();
      const tail = String(slashMatch[2] || '').trim();
      const note = tail ? `chat.${cmd}: ${tail}` : `chat.${cmd}`;
      try {
        const stopResult = await deviceSpiritService.stopOutput({ source: 'manual', recordAudit: true, note });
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
        return sendError(res, 'CHAT_SLASH_FAILED', e?.message || String(e), 500);
      }
    }


    const shouldSummarize = history.length >= SUMMARY_TRIGGER_EARLY_AT
      && (history.length % SUMMARY_TRIGGER_EVERY === 0 || history.length >= MAX_RECENT_MESSAGES);
    if (shouldSummarize) {
      const early = history.slice(0, history.length - Math.floor(MAX_RECENT_MESSAGES / 2));
      let newSummary = await summarizeWithLlm(aiConfig, early);
      if (!newSummary) newSummary = buildFallbackSummary(early);
      if (newSummary) {
        summaryText = summaryText ? `${summaryText}\n${clampToChars(newSummary, SUMMARY_HARD_CHARS)}` : clampToChars(newSummary, SUMMARY_HARD_CHARS);
      }
      history = history.slice(-Math.floor(MAX_RECENT_MESSAGES / 2));
    }

    history.push({ role: 'user', content: message.trim() });

    const deviceContext = buildDeviceContext(summary);
    const safety = (() => { try { return safetyService.getStatus(); } catch (_) { return { config: safetyService.DEFAULT_CONFIG, cooldown: { allowed: true, remainingMs: 0 } }; } })();
    const systemPrompt = buildDeviceSpiritSystemPrompt({ character: deviceSpiritService.buildCharacterBlock(), deviceContext: deviceContext, plays: deviceSpiritService.listResolvedPlays(), safety: safety.config });

    const llmMessages = [{ role: 'system', content: systemPrompt }];
    if (summaryText) llmMessages.push({ role: 'system', content: `【历史摘要】\n${summaryText}` });
    llmMessages.push(...history);

    // 玩法会话上下文（多阶段）：若本会话开了玩法，把当前阶段拼进 system prompt。
    const _playCtx = buildPlaySessionContext(sid);
    if (_playCtx && llmMessages[0]) llmMessages[0].content += _playCtx;

    // 阶段推进：本轮结束后进下一阶段（sensor 高则立刻进，否则累计 2 轮进）。
    try {
      const _snap = require('../services/sensorStreamService').getSnapshot();
      const _high = (_snap.devices || []).some((d) => (d.sphincterPressure || 0) > 55 || (d.tiptoePressure || 0) > 55);
      advancePlayPhase(sid, _high);
    } catch (_) { advancePlayPhase(sid, false); }

    // systemReminder 注入：拼到 system prompt 末尾（不是 user 消息，也不是独立 system 消息）。
    // LLM 注意力在 system prompt，拼到 user 消息末尾会被忽略；独立 system 消息会被某些 provider 报 invalid tool_call_id。
    // 拼到 system prompt 末尾 = 既显眼又不会破消息链。
    // 传感器实时读数：把过去 30s 内未消费的事件拼到 systemPrompt 末尾。
    // 关键：sensor 事件是「客观读数变化」，先于 systemReminder/玩法信号，LLM 必须基于此调 set_output 增减。
    let sensorContext = '';
    let unconsumedSensorEvents = [];
    try {
      const sensorStream = require('../services/sensorStreamService');
      unconsumedSensorEvents = sensorStream.getUnconsumedEvents({});
      if (Array.isArray(unconsumedSensorEvents) && unconsumedSensorEvents.length > 0) {
        const lines = unconsumedSensorEvents.map((e) => {
          const kindLabel = e.kind === 'sphincterPressure' ? '气压肛塞' : (e.kind === 'tiptoePressure' ? '踮脚压力' : e.kind);
          const arrow = e.delta > 0 ? '↑' : (e.delta < 0 ? '↓' : '·');
          return `${kindLabel} ${e.prevValue}→${e.value} ${arrow}${Math.abs(e.delta)}`;
        });
        const liveSnapshot = sensorStream.getSnapshot();
        const liveLines = (liveSnapshot.devices || []).map((d) => `  设备 ${d.deviceId.slice(-6)}: 气压肛塞=${d.sphincterPressure}/100, 踮脚压力=${d.tiptoePressure}/100`);
        sensorContext = '\n\n【传感器实时读数（过去 30s 变化）】\n' + lines.join('\n') + '\n【设备当前读数快照】\n' + liveLines.join('\n') + '\n【传感器联动铁律】\n' +
          '- 上面是用户身体状态的客观读数变化，不是用户说的话。\n' +
          '- 你必须根据这个客观变化**主动**写剧情 + **主动调 set_output**（capability=strength，value 取该 sensor 玩法 intensityRange 中段）。\n' +
          '- 握紧/踮脚压力升高 → 推强档（v+=15~25）；压力突降 → 维持原档或稍降；长时间维持 → 推强档+1 段。\n' +
          '- 剧情里直接写「你里面……」「你脚……」「你的身体……」对应 sensor 变化，**禁止**把 sensor 名字直接说出来（不要出现「肛塞」「传感器」等字眼）。\n' +
          '【密度铁律】**这一轮必须**：至少 4 句、**双换行段落断行**、强制感词 ≥2、五感维度 ≥3、小念身体语言 ≥1。① 过程铺垫（锁住/禁锢/挑逗限位）② **必须调 set_output**（capability=strength，value 档位随 sensor 升减）③ 1 句带具体动作的撩拨/质问收尾。**严禁**跳到结果、只给选择、一句话打发。';
      }
    } catch (_) { /* best-effort */ }
    if (sensorContext && llmMessages[0]) {
      llmMessages[0].content += sensorContext;
    }

    const reminder = typeof systemReminder === 'string' ? systemReminder.trim().slice(0, 800) : '';
    if (reminder) {
      const cap = String(reminder.match(/capability=(\w+)/)?.[1] || 'shock');
      const isStrength = cap === 'strength';
      const capWordHint = isStrength ? 'capability=strength → 词库用「皮圈收紧/脉动/嗡地一震/夹住」，**严禁出现电流词**' : 'capability=shock → 词库用「电流/啪地一响/电一下」';
      llmMessages[0].content += '\n\n【当前收到的剧情信号】\n' + reminder + '\n\n【硬性规则·密度铁律】立刻按【五感戏】三段写：\n- 至少 4 句，**必须有段落断行**（双换行分隔）。\n- 强制感词 ≥2、五感维度 ≥3、小念身体语言 ≥1。\n- ① 过程描写 ② **必须调 set_output**（capability=' + cap + '，value 相邻档位；' + capWordHint + '）③ 1 句**带具体动作的**撩拨或质问收尾。\n- 严禁：跳到结果、只给选择、连续 3 轮同句型。';
    }

    const firstMessage = await callLlm(aiConfig, llmMessages, { tools: DEVICE_SPIRIT_TOOLS });
    const toolCalls = Array.isArray(firstMessage.tool_calls) ? firstMessage.tool_calls : [];
    const issuedCommands = [];

    if (toolCalls.length > 0) {
      llmMessages.push({
        role: 'assistant',
        content: firstMessage.content || '',
        tool_calls: toolCalls,
      });
      for (const tc of toolCalls) {
        const name = tc?.function?.name || '';
        let args = {};
        try { args = JSON.parse(tc.function?.arguments || '{}'); } catch (_) { args = {}; }
        try {
          const result = await executeDeviceSpiritTool(name, args, summary);
          llmMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(result),
          });
          const capability = String(args.capability || '');
                deviceSpiritService.recordCommand({
            source: 'ai',
            deviceId: result?.deviceId || '',
            action: name === 'stop_output' ? `${capability || 'unknown'}.stop` : `${capability || 'unknown'}.set`,
            params: { value: args.value, durationMs: args.durationMs, capability },
            transport: result?.transport || 'unknown',
            status: 'ok',
            note: `AI: ${name}`,
          });
          issuedCommands.push({ name, args, result });
        } catch (err) {
          llmMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify({ error: err?.message || String(err) }),
          });
          deviceSpiritService.recordCommand({
            source: 'ai',
            deviceId: '',
            action: name || 'unknown',
            params: args,
            transport: 'unknown',
            status: 'failed',
            note: `AI 指令失败: ${err?.message || err}`,
          });
        }
      }
      const secondMessage = await callLlm(aiConfig, llmMessages, { tools: DEVICE_SPIRIT_TOOLS });
      const finalReply = String(secondMessage.content || firstMessage.content || '').trim();
      history.push({ role: 'assistant', content: finalReply });
      saveHistory(sid, history, summaryText);
      // 不论 LLM 是否调工具，sensor 事件在 LLM 看过一次后即消费，避免下一轮重复注入
      try { const _ss2 = require('../services/sensorStreamService'); _ss2.markAllConsumed(); } catch (_) {}
      return res.json({
        ok: true,
        reply: finalReply,
        sessionId: sid,
        historyLength: history.length,
        hasSummary: Boolean(summaryText),
        commands: issuedCommands,
        usedTools: toolCalls.length,
      });
    }

    const reply = String(firstMessage.content || '').trim();
    history.push({ role: 'assistant', content: reply });
    saveHistory(sid, history, summaryText);
    // 不论 LLM 是否调工具，sensor 事件在 LLM 看过一次后即消费
    try { const _ss2 = require('../services/sensorStreamService'); _ss2.markAllConsumed(); } catch (_) {}
    res.json({
      ok: true,
      reply,
      sessionId: sid,
      historyLength: history.length,
      hasSummary: Boolean(summaryText),
      commands: [],
      usedTools: 0,
    });
  } catch (error) {
    logger.warn('chat send failed', error?.message || error);
    sendError(res, 'CHAT_SEND_FAILED', error?.message || String(error), 500);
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

module.exports = router;
