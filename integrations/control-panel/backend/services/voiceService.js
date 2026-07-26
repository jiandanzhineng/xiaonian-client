'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const CACHE_DIR = path.join(os.homedir(), '.cache', 'control-panel');
const CACHE_FILE = path.join(CACHE_DIR, 'voice-config.json');
const GROQ_API_BASE = 'https://api.groq.com/openai/v1';
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

const DEFAULT_CONFIG = {
  provider: 'groq',
  groqApiKey: '',
  groqApiKeySaved: false,
  sttModel: 'whisper-large-v3-turbo',
  sttLanguage: 'zh',
  sttPrompt: '中文设备精灵对话，常见词：小念、设备、气压、踮脚、玩法、酒馆、暂停。',
  ttsMode: 'browser',
  ttsModel: 'canopylabs/orpheus-v1-english',
  ttsVoice: 'hannah',
  ttsFormat: 'wav',
  visionModel: 'qwen/qwen3.6-27b',
  updatedAt: null,
};

function ensureCacheDir() {
  try { fs.mkdirSync(CACHE_DIR, { recursive: true }); } catch (_) {}
}

function cleanString(value, fallback = '', max = 240) {
  const text = String(value ?? '').trim();
  return (text || fallback).slice(0, max);
}

function normalizeConfig(input = {}) {
  const base = { ...DEFAULT_CONFIG, ...(input && typeof input === 'object' ? input : {}) };
  const mode = String(base.ttsMode || '').trim() === 'groq' ? 'groq' : 'browser';
  const format = ['wav', 'mp3', 'ogg', 'flac'].includes(String(base.ttsFormat || '').trim())
    ? String(base.ttsFormat).trim()
    : DEFAULT_CONFIG.ttsFormat;
  const key = cleanString(base.groqApiKey, '', 4096);
  return {
    provider: 'groq',
    groqApiKey: key,
    groqApiKeySaved: Boolean(key),
    sttModel: cleanString(base.sttModel, DEFAULT_CONFIG.sttModel, 96),
    sttLanguage: cleanString(base.sttLanguage, DEFAULT_CONFIG.sttLanguage, 12),
    sttPrompt: cleanString(base.sttPrompt, DEFAULT_CONFIG.sttPrompt, 224),
    ttsMode: mode,
    ttsModel: cleanString(base.ttsModel, DEFAULT_CONFIG.ttsModel, 128),
    ttsVoice: cleanString(base.ttsVoice, DEFAULT_CONFIG.ttsVoice, 64),
    ttsFormat: format,
    visionModel: cleanString(base.visionModel, DEFAULT_CONFIG.visionModel, 128),
    updatedAt: base.updatedAt || null,
  };
}

function readConfig() {
  try {
    if (!fs.existsSync(CACHE_FILE)) return normalizeConfig();
    return normalizeConfig(JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')));
  } catch (_) {
    return normalizeConfig();
  }
}

function writeConfig(next) {
  ensureCacheDir();
  const payload = normalizeConfig({ ...next, updatedAt: new Date().toISOString() });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(payload, null, 2), 'utf8');
  return payload;
}

function maskConfig(config = readConfig()) {
  const normalized = normalizeConfig(config);
  return {
    ...normalized,
    groqApiKey: '',
    sttReady: normalized.groqApiKeySaved,
    cloudTtsReady: normalized.ttsMode === 'groq' && normalized.groqApiKeySaved,
  };
}

function getConfig() {
  return maskConfig(readConfig());
}

function getRawConfig() {
  return normalizeConfig(readConfig());
}

function saveConfig(input = {}) {
  const current = readConfig();
  const incomingKey = cleanString(input.groqApiKey, '', 4096);
  const nextKey = input.clearGroqApiKey === true ? '' : (incomingKey || current.groqApiKey || '');
  return maskConfig(writeConfig({
    ...current,
    ...input,
    groqApiKey: nextKey,
  }));
}

function parseGroqError(payload, fallback) {
  if (payload && typeof payload === 'object') {
    const err = payload.error;
    if (typeof err?.message === 'string' && err.message.trim()) return err.message;
    if (typeof payload.message === 'string' && payload.message.trim()) return payload.message;
  }
  if (typeof payload === 'string' && payload.trim()) return payload.trim().slice(0, 240);
  return fallback;
}

async function readResponsePayload(res) {
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json().catch(() => null);
  }
  return res.text().catch(() => '');
}

function ensureGroqKey(config) {
  if (!config.groqApiKeySaved || !config.groqApiKey) {
    const error = new Error('请先保存 Groq Key，再使用语音识别。');
    error.code = 'VOICE_GROQ_KEY_REQUIRED';
    error.status = 400;
    throw error;
  }
}

async function transcribeAudio(file) {
  const config = getRawConfig();
  ensureGroqKey(config);
  if (!file || !file.buffer || !file.size) {
    const error = new Error('没有收到录音文件。');
    error.code = 'VOICE_AUDIO_REQUIRED';
    error.status = 400;
    throw error;
  }
  if (file.size > MAX_AUDIO_BYTES) {
    const error = new Error('录音太长了，请控制在 25MB 以内。');
    error.code = 'VOICE_AUDIO_TOO_LARGE';
    error.status = 413;
    throw error;
  }
  if (typeof FormData === 'undefined' || typeof Blob === 'undefined') {
    const error = new Error('当前 Node.js 版本不支持语音上传，请升级到 Node.js 18 或更高版本。');
    error.code = 'VOICE_RUNTIME_UNSUPPORTED';
    error.status = 500;
    throw error;
  }

  const form = new FormData();
  const filename = cleanString(file.originalname, 'recording.webm', 128);
  const mime = cleanString(file.mimetype, 'audio/webm', 96);
  form.append('file', new Blob([file.buffer], { type: mime }), filename);
  form.append('model', config.sttModel || DEFAULT_CONFIG.sttModel);
  form.append('response_format', 'json');
  form.append('temperature', '0');
  if (config.sttLanguage) form.append('language', config.sttLanguage);
  if (config.sttPrompt) form.append('prompt', config.sttPrompt);

  const res = await fetch(`${GROQ_API_BASE}/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.groqApiKey}` },
    body: form,
  });
  const payload = await readResponsePayload(res);
  if (!res.ok) {
    const error = new Error(parseGroqError(payload, `Groq 语音识别失败（HTTP ${res.status}）`));
    error.code = 'VOICE_TRANSCRIBE_FAILED';
    error.status = res.status;
    throw error;
  }
  const text = typeof payload === 'string' ? payload : String(payload?.text || '').trim();
  return { ok: true, text, provider: 'groq', model: config.sttModel };
}

async function synthesizeSpeech(inputText = '') {
  const config = getRawConfig();
  ensureGroqKey(config);
  const input = cleanString(inputText, '', 200);
  if (!input) {
    const error = new Error('没有可朗读的文本。');
    error.code = 'VOICE_TEXT_REQUIRED';
    error.status = 400;
    throw error;
  }
  const res = await fetch(`${GROQ_API_BASE}/audio/speech`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.groqApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.ttsModel || DEFAULT_CONFIG.ttsModel,
      input,
      voice: config.ttsVoice || DEFAULT_CONFIG.ttsVoice,
      response_format: config.ttsFormat || DEFAULT_CONFIG.ttsFormat,
    }),
  });
  if (!res.ok) {
    const payload = await readResponsePayload(res);
    const error = new Error(parseGroqError(payload, `Groq 语音朗读失败（HTTP ${res.status}）`));
    error.code = 'VOICE_SPEECH_FAILED';
    error.status = res.status;
    throw error;
  }
  const arrayBuffer = await res.arrayBuffer();
  return {
    ok: true,
    buffer: Buffer.from(arrayBuffer),
    contentType: res.headers.get('content-type') || `audio/${config.ttsFormat || DEFAULT_CONFIG.ttsFormat}`,
    model: config.ttsModel,
    voice: config.ttsVoice,
  };
}

async function analyzeImage(file, prompt = '') {
  const config = getRawConfig();
  ensureGroqKey(config);
  if (!file || !file.buffer || !file.size) {
    const error = new Error('没有收到屏幕截图。');
    error.code = 'VOICE_IMAGE_REQUIRED';
    error.status = 400;
    throw error;
  }
  if (file.size > 20 * 1024 * 1024) {
    const error = new Error('截图太大了，请缩小窗口或降低截图质量后重试。');
    error.code = 'VOICE_IMAGE_TOO_LARGE';
    error.status = 413;
    throw error;
  }
  const mime = cleanString(file.mimetype, 'image/jpeg', 64);
  const base64 = file.buffer.toString('base64');
  const instruction = cleanString(
    prompt,
    '请用中文简洁识别这张屏幕截图里的主要内容、可操作对象、正在播放/阅读/浏览的上下文，输出 3 句以内。',
    360,
  );
  const res = await fetch(`${GROQ_API_BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.groqApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.visionModel || DEFAULT_CONFIG.visionModel,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: instruction },
            { type: 'image_url', image_url: { url: `data:${mime};base64,${base64}` } },
          ],
        },
      ],
      temperature: 0.2,
      max_completion_tokens: 420,
      stream: false,
    }),
  });
  const payload = await readResponsePayload(res);
  if (!res.ok) {
    const error = new Error(parseGroqError(payload, `Groq 屏幕识别失败（HTTP ${res.status}）`));
    error.code = 'VOICE_VISION_FAILED';
    error.status = res.status;
    throw error;
  }
  const text = String(payload?.choices?.[0]?.message?.content || '').trim();
  return { ok: true, text, provider: 'groq', model: config.visionModel || DEFAULT_CONFIG.visionModel };
}

module.exports = {
  DEFAULT_CONFIG,
  getConfig,
  getRawConfig,
  saveConfig,
  transcribeAudio,
  synthesizeSpeech,
  analyzeImage,
};
