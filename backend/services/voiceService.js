'use strict';

const { XiaoNianError } = require('../errors');

const GROQ_API_BASE = 'https://api.groq.com/openai/v1';
const STT_MODEL = 'whisper-large-v3-turbo';
const VISION_MODEL = 'qwen/qwen3.6-27b';
const PROVIDER_TIMEOUT_MS = 30000;
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_VISION_PROMPT_CHARS = 1000;

const AUDIO_MIME_TYPES = Object.freeze({
  'audio/flac': 'flac',
  'audio/m4a': 'm4a',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/mpga': 'mpga',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/webm': 'webm',
  'audio/x-flac': 'flac',
  'audio/x-wav': 'wav',
});

const IMAGE_MIME_TYPES = Object.freeze({
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
});

function mediaType(value) {
  return String(value || '').split(';', 1)[0].trim().toLowerCase();
}

function requireMedia(input, {
  kind,
  mimeTypes,
  maxBytes,
} = {}) {
  const buffer = input?.buffer;
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new XiaoNianError(`VOICE_${kind}_REQUIRED`, kind === 'AUDIO' ? '没有收到录音数据' : '没有收到图片数据', 400);
  }
  if (buffer.length > maxBytes) {
    throw new XiaoNianError(`VOICE_${kind}_TOO_LARGE`, kind === 'AUDIO' ? '录音文件超过大小上限' : '图片文件超过大小上限', 413, { maxBytes });
  }
  const mimeType = mediaType(input.mimeType);
  if (!Object.hasOwn(mimeTypes, mimeType)) {
    throw new XiaoNianError(`VOICE_${kind}_TYPE_UNSUPPORTED`, kind === 'AUDIO' ? '不支持该录音格式' : '不支持该图片格式', 415);
  }
  return { buffer, mimeType, extension: mimeTypes[mimeType] };
}

function safeFilename(value, extension) {
  const suffix = `.${extension}`;
  const basename = String(value || 'recording').split(/[\\/]/).pop();
  const cleaned = basename
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .replace(/\.[^.]*$/, '')
    .replace(/\.+$/, '')
    .slice(0, 96 - suffix.length);
  return `${cleaned || 'recording'}${suffix}`;
}

function providerTimeoutError() {
  return new XiaoNianError('VOICE_PROVIDER_TIMEOUT', '语音服务响应超时', 504);
}

class VoiceService {
  constructor(settings, options = {}) {
    this.settings = settings;
    this.fetch = options.fetchImpl ?? globalThis.fetch;
    this.setTimeoutFn = options.setTimeoutFn || setTimeout;
    this.clearTimeoutFn = options.clearTimeoutFn || clearTimeout;
    const key = Object.hasOwn(options, 'providerKey') ? options.providerKey : process.env.GROQ_API_KEY;
    Object.defineProperty(this, 'providerKey', {
      configurable: false,
      enumerable: false,
      value: String(key || '').trim(),
      writable: false,
    });
  }

  getConfig() {
    const config = this.settings?.get?.() || {};
    return {
      mode: config.voiceMode || 'browser',
      voiceName: config.voiceName || '',
      browserSupported: true,
      cloudConfigured: Boolean(this.providerKey),
      sttModel: STT_MODEL,
      visionModel: VISION_MODEL,
    };
  }

  saveConfig(input = {}) {
    const secretFields = new Set(['apikey', 'providerkey', 'groqapikey', 'groqkey', 'groqtoken', 'token', 'secret']);
    if (Object.keys(input).some((field) => secretFields.has(field.replace(/[_-]/g, '').toLowerCase()))) {
      throw new XiaoNianError('VOICE_PROVIDER_KEY_PERSISTENCE_DISABLED', '服务密钥只能通过后端进程环境提供', 400);
    }
    if (!this.settings?.save) throw new XiaoNianError('VOICE_SETTINGS_UNAVAILABLE', '语音设置不可用', 503);
    this.settings.save({ voiceMode: input.mode ?? input.voiceMode, voiceName: input.voiceName });
    return this.getConfig();
  }

  speak(input = {}) {
    const text = String(input.text || input.input || '').trim();
    if (!text) throw new XiaoNianError('VOICE_TEXT_REQUIRED', '请输入要朗读的文本', 400);
    if (text.length > 1200) throw new XiaoNianError('VOICE_TEXT_TOO_LONG', '朗读文本过长', 413);
    return { ok: true, ...this.getConfig(), text };
  }

  requireProviderKey() {
    if (!this.providerKey) throw new XiaoNianError('VOICE_PROVIDER_KEY_REQUIRED', '语音服务尚未配置', 503);
    if (typeof this.fetch !== 'function') throw new XiaoNianError('VOICE_PROVIDER_UNAVAILABLE', '当前运行时无法访问语音服务', 503);
  }

  async requestProvider(path, options, failureCode) {
    const controller = new AbortController();
    let timer;
    const timeout = new Promise((_, reject) => {
      timer = this.setTimeoutFn(() => {
        controller.abort();
        reject(providerTimeoutError());
      }, PROVIDER_TIMEOUT_MS);
      timer.unref?.();
    });
    let result;
    try {
      const operation = Promise.resolve().then(async () => {
        const response = await this.fetch(`${GROQ_API_BASE}${path}`, { ...options, signal: controller.signal });
        let payload;
        try {
          payload = await response.json();
        } catch (_) {
          throw new XiaoNianError('VOICE_PROVIDER_RESPONSE_INVALID', '语音服务返回了无效响应', 502);
        }
        return { response, payload };
      });
      result = await Promise.race([
        operation,
        timeout,
      ]);
    } catch (error) {
      if (error instanceof XiaoNianError) throw error;
      if (controller.signal.aborted || error?.name === 'AbortError') throw providerTimeoutError();
      throw new XiaoNianError('VOICE_PROVIDER_UNAVAILABLE', '无法连接语音服务', 503);
    } finally {
      this.clearTimeoutFn(timer);
    }

    const { response, payload } = result;
    if (!response.ok) {
      throw new XiaoNianError(failureCode, '语音服务请求失败', 502, { upstreamStatus: Number(response.status) || 0 });
    }
    return payload;
  }

  async transcribe(input = {}) {
    this.requireProviderKey();
    const media = requireMedia(input, {
      kind: 'AUDIO',
      mimeTypes: AUDIO_MIME_TYPES,
      maxBytes: MAX_AUDIO_BYTES,
    });
    const form = new FormData();
    form.append('file', new Blob([media.buffer], { type: media.mimeType }), safeFilename(input.filename, media.extension));
    form.append('model', STT_MODEL);
    form.append('response_format', 'json');
    form.append('temperature', '0');
    form.append('language', 'zh');

    const payload = await this.requestProvider('/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.providerKey}` },
      body: form,
    }, 'VOICE_TRANSCRIBE_FAILED');
    const text = String(payload?.text || '').trim();
    if (!text) throw new XiaoNianError('VOICE_TRANSCRIBE_RESPONSE_INVALID', '语音服务没有返回转写文本', 502);
    return { ok: true, text, provider: 'groq', model: STT_MODEL };
  }

  async analyzeImage(input = {}) {
    this.requireProviderKey();
    const media = requireMedia(input, {
      kind: 'IMAGE',
      mimeTypes: IMAGE_MIME_TYPES,
      maxBytes: MAX_IMAGE_BYTES,
    });
    const rawPrompt = String(input.prompt || '').trim();
    if (rawPrompt.length > MAX_VISION_PROMPT_CHARS) {
      throw new XiaoNianError('VOICE_VISION_PROMPT_TOO_LONG', '图片分析提示词过长', 400, { maxChars: MAX_VISION_PROMPT_CHARS });
    }
    const prompt = rawPrompt || '请用中文简洁概括这张屏幕截图的主要内容和当前上下文，不超过 3 句。';
    const payload = await this.requestProvider('/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.providerKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: VISION_MODEL,
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${media.mimeType};base64,${media.buffer.toString('base64')}` } },
          ],
        }],
        temperature: 0.2,
        max_completion_tokens: 420,
        stream: false,
      }),
    }, 'VOICE_VISION_FAILED');
    const text = String(payload?.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new XiaoNianError('VOICE_VISION_RESPONSE_INVALID', '语音服务没有返回图片分析结果', 502);
    return { ok: true, text, provider: 'groq', model: VISION_MODEL };
  }
}

module.exports = {
  AUDIO_MIME_TYPES,
  GROQ_API_BASE,
  IMAGE_MIME_TYPES,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
  MAX_VISION_PROMPT_CHARS,
  PROVIDER_TIMEOUT_MS,
  STT_MODEL,
  VISION_MODEL,
  VoiceService,
  mediaType,
};
