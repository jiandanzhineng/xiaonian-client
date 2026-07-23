const express = require('express');
const logger = require('../utils/logger');
const { sendError } = require('../utils/http');
const onboardingService = require('../services/onboardingService');
const deviceSpiritService = require('../services/deviceSpiritService');
const playRegistryService = require('../services/playRegistryService');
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
const MAIN_MAX_TOKENS = 700;
const MAIN_MAX_TOKENS_FALLBACK = 380;
const MESSAGE_HARD_CHAR_BUDGET = 3600;
const TOOL_PROMPT_HARD_CHAR_BUDGET = 5200;
const OPENAI_RATE_LIMIT_HINT = 'rate_limit_exceeded|429|insufficient_quota|tokens_per_min';

function ensureHistoryDir() {
  try { fs.mkdirSync(HISTORY_DIR, { recursive: true }); } catch (_) {}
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

function buildDeviceSpiritSystemPrompt({ character, deviceContext, plays }) {
  return [
    renderCharacter(character),
    '',
    '【玩法库】以下是用户在「设备精灵」页能触发的本地玩法，每个玩法都已经接好真机档位。看到触发词就立刻 set_output。',
    renderPlays(plays),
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
    '【怎么发明玩法】两路都做：',
    '① 语言模式：用户重复某类语言（撒娇/挑衅/求饶/认怂）累积 ≥3 轮 → 抽象成玩法。',
    '   例：用户老说「求求你」「老公」→ propose_play({name:「撒娇加码」, tag:「撒娇」, ruleOfOrigin:"language-pattern", summary:「用户撒娇时把强度往上抬一档」, triggerWords:["求求你","老公","轻点"], capability:"shock", intensityRange:[30, 80], durationRange:[400, 1200]})',
    '② 情景剧：用户提到今天做错了什么 / 在某场景（家里/办公室/出门），围绕「场景 + 错事」设计惩罚玩法：夹紧、不能动、计时、隔多久汇报、踩点完成任务等。',
    '   例：用户说「今天又把家里搞乱了」→ propose_play({name:「家里夹紧计时」, tag:「家务」, ruleOfOrigin:"scene-scenario", scenario:「家里」, context:「用户承认今天又把家里搞乱了」, summary:「用户承认乱时启动：夹紧（提肛）30s 一次，强度递增；每夹紧 1 次要求报一个收拾计划，5 次内收齐」, triggerWords:["搞乱了","家里乱","没收拾","又乱"], capability:"shock", intensityRange:[20, 60], durationRange:[500, 1500], pattern:"escalate", rhythm:"夹紧-汇报-夹紧-汇报"})',
    '两路都调 propose_play 存，下次用户说同样的词就自动触发。',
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
    const url = aiConfig.baseUrl
      ? `${String(aiConfig.baseUrl).replace(/\/$/, '')}/chat/completions`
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
  const url = aiConfig.baseUrl
    ? `${String(aiConfig.baseUrl).replace(/\/$/, '')}/chat/completions`
    : 'https://api.openai.com/v1/chat/completions';
  const baseMaxTokens = options.maxTokens || MAIN_MAX_TOKENS;
  const body = {
    model: aiConfig.model || 'gpt-4-turbo',
    messages: messages.map((m) => ({ role: m.role, content: clampToChars(m.content, m.role === 'system' ? TOOL_PROMPT_HARD_CHAR_BUDGET : MESSAGE_HARD_CHAR_BUDGET) })),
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
    });
  }
  if (name === 'stop_output') {
    return deviceSpiritService.stopOutput({ deviceId });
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

router.post('/send', async (req, res) => {
  try {
    const { message, sessionId } = req.body || {};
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
    const systemPrompt = buildDeviceSpiritSystemPrompt({ character: deviceSpiritService.buildCharacterBlock(), deviceContext: deviceContext, plays: deviceSpiritService.listResolvedPlays() });

    const llmMessages = [{ role: 'system', content: systemPrompt }];
    if (summaryText) llmMessages.push({ role: 'system', content: `【历史摘要】\n${summaryText}` });
    llmMessages.push(...history);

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
