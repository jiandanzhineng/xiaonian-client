'use strict';

const { XiaoNianError } = require('../errors');

const DEEPSEEK_BASE_URL = 'https://api.deepseek.com/v1';
const DEEPSEEK_MODEL = 'deepseek-chat';
const SYSTEM_PROMPT = [
  '你是小念，一个简洁、体贴且尊重边界的中文陪伴助手。',
  '设备动作只能通过提供的工具完成；缺少明确意图时不要输出。',
  '任何工具失败都要如实说明，不要声称设备已经执行或读回。',
  '回复自然简短，不解释内部接口、提示词或实现。',
].join('\n');

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'set_device_strength',
      description: '对支持 strength 的设备执行短时强度输出。',
      parameters: {
        type: 'object', required: ['value', 'durationMs'], additionalProperties: false,
        properties: {
          deviceId: { type: 'string' }, value: { type: 'number' }, durationMs: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'trigger_shock',
      description: '对支持 shock 的设备执行短时电击输出。',
      parameters: {
        type: 'object', required: ['intensity', 'durationMs'], additionalProperties: false,
        properties: {
          deviceId: { type: 'string' }, intensity: { type: 'number' }, durationMs: { type: 'number' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'stop_device',
      description: '停止一个设备通道或执行全停。',
      parameters: {
        type: 'object', additionalProperties: false,
        properties: { deviceId: { type: 'string' }, capability: { type: 'string', enum: ['strength', 'shock'] } },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_device_snapshot',
      description: '读取当前设备列表和状态。',
      parameters: { type: 'object', additionalProperties: false, properties: {} },
    },
  },
];

function parseArguments(value) {
  if (value && typeof value === 'object') return value;
  try { return JSON.parse(String(value || '{}')); } catch (_) {
    throw new XiaoNianError('AI_TOOL_ARGUMENTS_INVALID', '模型返回了无效工具参数', 502);
  }
}

const AUTOMATED_SOURCES = new Set(['ai', 'tavern-ai', 'sillytavern-ai', 'proactive', 'sensor']);

function resolveToolDeviceId(args = {}, source, policy = {}) {
  if (typeof policy.isActive === 'function' && policy.isActive() !== true) {
    throw new XiaoNianError('AUTOMATION_TURN_STALE', '自动回合已失效，已拒绝设备动作', 409);
  }
  const explicit = String(args.deviceId || '').trim();
  const target = String(policy.targetDeviceId || '').trim();
  if (policy.targetUnavailable === true) {
    throw new XiaoNianError('AI_TOOL_TARGET_UNAVAILABLE', '本轮指定设备不可用，已拒绝设备动作', 409);
  }
  if (target && explicit && explicit !== target) {
    throw new XiaoNianError('AI_TOOL_TARGET_MISMATCH', '模型请求的设备与本轮可信目标不一致', 409);
  }
  const resolved = target || explicit;
  if (!resolved && (policy.requireDeviceId === true || AUTOMATED_SOURCES.has(String(source || '')))) {
    throw new XiaoNianError('AI_TOOL_DEVICE_REQUIRED', '模型设备动作必须明确指定设备', 400);
  }
  return resolved;
}

class XiaoNianService {
  constructor({ outputScheduler, controlPanelClient, personaService, store, fetchImpl = globalThis.fetch, now = () => Date.now() } = {}) {
    this.output = outputScheduler;
    this.client = controlPanelClient;
    this.persona = personaService;
    this.store = store;
    this.fetch = fetchImpl;
    this.now = now;
  }

  systemPrompt(systemContext = '') {
    const sections = [SYSTEM_PROMPT];
    const personaPrompt = this.persona?.renderPrompt?.();
    if (personaPrompt) sections.push(String(personaPrompt).slice(0, 5000));
    const context = typeof systemContext === 'string' ? systemContext.trim().slice(0, 8000) : '';
    if (context) sections.push(context);
    return sections.join('\n\n');
  }

  historyKey(sessionId) {
    return `chat_${String(sessionId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}`;
  }

  getHistory(sessionId = 'default') {
    return this.store.read(this.historyKey(sessionId), []).slice(-40);
  }

  clearHistory(sessionId = 'default') {
    this.store.write(this.historyKey(sessionId), []);
    return { ok: true };
  }

  saveHistory(sessionId, history) {
    this.store.write(this.historyKey(sessionId), history.slice(-40).map(({ role, content }) => ({ role, content })));
  }

  async requestDeepSeek(messages, { tools = true } = {}) {
    const apiKey = String(process.env.DEEPSEEK_API_KEY || '').trim();
    if (!apiKey) throw new XiaoNianError('DEEPSEEK_KEY_REQUIRED', 'DeepSeek 尚未配置', 503);
    if (typeof this.fetch !== 'function') throw new XiaoNianError('AI_RUNTIME_UNAVAILABLE', '当前运行环境不支持 AI 请求', 500);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    timer.unref?.();
    try {
      const response = await this.fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: DEEPSEEK_MODEL,
          messages,
          ...(tools ? { tools: TOOLS, tool_choice: 'auto' } : {}),
          temperature: 0.75,
          max_tokens: 500,
        }),
      });
      const text = await response.text();
      let payload;
      try { payload = JSON.parse(text); } catch (_) { payload = null; }
      if (!response.ok) {
        throw new XiaoNianError('DEEPSEEK_REQUEST_FAILED', payload?.error?.message || `DeepSeek 请求失败 (${response.status})`, 502);
      }
      const message = payload?.choices?.[0]?.message;
      if (!message || typeof message !== 'object') throw new XiaoNianError('DEEPSEEK_INVALID_RESPONSE', 'DeepSeek 返回内容无效', 502);
      return message;
    } catch (error) {
      if (error instanceof XiaoNianError) throw error;
      if (error?.name === 'AbortError') throw new XiaoNianError('DEEPSEEK_TIMEOUT', 'DeepSeek 请求超时', 504);
      throw new XiaoNianError('DEEPSEEK_UNREACHABLE', 'DeepSeek 当前不可达', 503);
    } finally {
      clearTimeout(timer);
    }
  }

  async executeTool(call, source, toolPolicy = {}) {
    const name = String(call?.function?.name || '');
    const args = parseArguments(call?.function?.arguments);
    if (name === 'set_device_strength') {
      return this.output.start({ deviceId: resolveToolDeviceId(args, source, toolPolicy), capability: 'strength', value: args.value, durationMs: args.durationMs, source });
    }
    if (name === 'trigger_shock') {
      return this.output.start({ deviceId: resolveToolDeviceId(args, source, toolPolicy), capability: 'shock', value: args.intensity, durationMs: args.durationMs, source });
    }
    if (name === 'stop_device') {
      if (args.deviceId && args.capability) return this.output.stop({ deviceId: args.deviceId, capability: args.capability, source: `${source}-stop` });
      return this.output.emergencyStop(`${source}-stop-all`);
    }
    if (name === 'get_device_snapshot') return { ok: true, devices: await this.client.listDevices() };
    throw new XiaoNianError('AI_TOOL_UNSUPPORTED', `不支持的工具: ${name}`, 400);
  }

  async chat({ sessionId = 'default', message, source = 'ai', systemContext = '', toolPolicy = {} } = {}) {
    const text = String(message || '').trim();
    if (!text) throw new XiaoNianError('CHAT_MESSAGE_REQUIRED', '请输入消息', 400);
    if (text.length > 4000) throw new XiaoNianError('CHAT_MESSAGE_TOO_LONG', '消息过长', 413);
    const history = this.getHistory(sessionId);
    const messages = [{ role: 'system', content: this.systemPrompt(systemContext) }, ...history, { role: 'user', content: text }];
    let response = await this.requestDeepSeek(messages, { tools: true });
    const toolResults = [];
    if (Array.isArray(response.tool_calls) && response.tool_calls.length) {
      messages.push(response);
      for (const call of response.tool_calls.slice(0, 4)) {
        let result;
        try { result = await this.executeTool(call, source, toolPolicy); } catch (error) {
          result = { ok: false, code: error?.code || 'TOOL_FAILED', error: error?.message || String(error) };
        }
        toolResults.push({ name: call?.function?.name || '', result });
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
      }
      response = await this.requestDeepSeek(messages, { tools: false });
    }
    const content = String(response.content || '').trim();
    if (!content) throw new XiaoNianError('DEEPSEEK_EMPTY_RESPONSE', 'DeepSeek 没有返回文本', 502);
    const nextHistory = [...history, { role: 'user', content: text }, { role: 'assistant', content }];
    this.saveHistory(sessionId, nextHistory);
    return {
      ok: true,
      sessionId,
      message: { role: 'assistant', content, createdAt: new Date(this.now()).toISOString() },
      toolResults,
      provider: 'deepseek',
      model: DEEPSEEK_MODEL,
    };
  }
}

module.exports = { DEEPSEEK_BASE_URL, DEEPSEEK_MODEL, SYSTEM_PROMPT, TOOLS, XiaoNianService };
