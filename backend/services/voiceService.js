'use strict';

const { XiaoNianError } = require('../errors');

class VoiceService {
  constructor(settings) {
    this.settings = settings;
  }

  getConfig() {
    const config = this.settings.get();
    return { mode: config.voiceMode, voiceName: config.voiceName, browserSupported: true, cloudConfigured: false };
  }

  saveConfig(input = {}) {
    return this.settings.save({ voiceMode: input.mode ?? input.voiceMode, voiceName: input.voiceName }).voiceMode
      ? this.getConfig()
      : this.getConfig();
  }

  speak(input = {}) {
    const text = String(input.text || input.input || '').trim();
    if (!text) throw new XiaoNianError('VOICE_TEXT_REQUIRED', '请输入要朗读的文本', 400);
    if (text.length > 1200) throw new XiaoNianError('VOICE_TEXT_TOO_LONG', '朗读文本过长', 413);
    return { ok: true, ...this.getConfig(), text };
  }

  transcribe() {
    throw new XiaoNianError('VOICE_TRANSCRIPTION_NOT_AVAILABLE', '本版本尚未配置语音识别', 501);
  }
}

module.exports = { VoiceService };
