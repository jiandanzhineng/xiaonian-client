const express = require('express');
const logger = require('../utils/logger');
const { sendError } = require('../utils/http');
const onboardingService = require('../services/onboardingService');
const fs = require('fs');
const path = require('path');

const router = express.Router();

const HISTORY_DIR = path.join(__dirname, '..', '..', '..', '.cache', 'chat');
const HISTORY_TTL_MS = 1000 * 60 * 60 * 24;
const MAX_RECENT_MESSAGES = 20;
const SUMMARY_TRIGGER_EVERY = 10;

function ensureHistoryDir() {
  try { fs.mkdirSync(HISTORY_DIR, { recursive: true }); } catch (_) {}
}

function historyFile(sessionId) {
  ensureHistoryDir();
  return path.join(HISTORY_DIR, `${sessionId}.json`);
}

function loadHistory(sessionId) {
  const fp = historyFile(sessionId);
  try {
    if (!fs.existsSync(fp)) return [];
    const stat = fs.statSync(fp);
    if (Date.now() - stat.mtimeMs > HISTORY_TTL_MS) {
      try { fs.unlinkSync(fp); } catch (_) {}
      return [];
    }
    const raw = fs.readFileSync(fp, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      messages: Array.isArray(parsed?.messages) ? parsed.messages : [],
      summary: typeof parsed?.summary === 'string' ? parsed.summary : '',
    };
  } catch (_) { return { messages: [], summary: '' }; }
}

function saveHistory(sessionId, messages, summary) {
  try {
    fs.writeFileSync(historyFile(sessionId), JSON.stringify({ messages, summary, updatedAt: Date.now() }, null, 2), 'utf8');
  } catch (e) {
    logger.warn('chat history save failed', e?.message || e);
  }
}

function buildDeviceContext(devices) {
  if (!Array.isArray(devices) || devices.length === 0) return '尚无设备接入。';
  return devices.slice(0, 8).map(d => `- ${d.id} (${d.type || '未知'}) ${d.connected ? '在线' : '离线'}`).join('\n');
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
        messages: [
          { role: 'system', content: '你是摘要助手。请用 200 字内中文总结以下对话要点，保留关键信息（设备 id、用户偏好、当前问题）。' },
          { role: 'user', content: messages.map(m => `${m.role}: ${m.content}`).join('\n') },
        ],
        temperature: 0.2,
        max_tokens: 400,
      }),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    return data?.choices?.[0]?.message?.content || null;
  } catch (e) {
    logger.warn('chat summary failed', e?.message || e);
    return null;
  }
}

async function callLlm(aiConfig, messages) {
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
      messages,
      temperature: 0.7,
      max_tokens: 800,
    }),
  });
  if (!resp.ok) {
    const txt = await resp.text().catch(() => '');
    throw new Error(`LLM ${resp.status}: ${txt.slice(0, 200)}`);
  }
  const data = await resp.json();
  return data?.choices?.[0]?.message?.content || '';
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

    const [aiConfig, summary] = await Promise.all([
      onboardingService.getSillyTavernAiConfig().catch(() => ({})),
      onboardingService.getOnboardingSummary().then(s => s?.devices || []).catch(() => []),
    ]);
    if (!aiConfig?.apiKeySaved || !aiConfig?.apiKey) {
      return sendError(res, 'CHAT_AI_NOT_CONFIGURED', '请先在「剧情模型」保存 API Key', 400);
    }

    const state = loadHistory(sid);
    let history = state.messages;
    let summaryText = state.summary;

    if (history.length >= MAX_RECENT_MESSAGES && history.length % SUMMARY_TRIGGER_EVERY === 0) {
      const early = history.slice(0, history.length - MAX_RECENT_MESSAGES / 2);
      const newSummary = await summarizeWithLlm(aiConfig, early);
      if (newSummary) {
        summaryText = summaryText ? `${summaryText}\n${newSummary}` : newSummary;
      }
      history = history.slice(-MAX_RECENT_MESSAGES / 2);
    }

    history.push({ role: 'user', content: message.trim() });

    const deviceContext = buildDeviceContext(summary);
    const systemPrompt = `你是用户的设备调试助手。当前连接的真机配置如下：\n${deviceContext}\n请用简短、可操作的语言回答用户关于设备接入、剧情桥接、模型配置的问题。`;

    const llmMessages = [{ role: 'system', content: systemPrompt }];
    if (summaryText) llmMessages.push({ role: 'system', content: `【历史摘要】\n${summaryText}` });
    llmMessages.push(...history);

    const reply = await callLlm(aiConfig, llmMessages);
    history.push({ role: 'assistant', content: reply });

    saveHistory(sid, history, summaryText);

    res.json({ ok: true, reply, sessionId: sid, historyLength: history.length, hasSummary: Boolean(summaryText) });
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
