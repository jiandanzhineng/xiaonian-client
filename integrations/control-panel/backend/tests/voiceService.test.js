const fs = require('fs');
const os = require('os');
const path = require('path');

describe('voiceService local config', () => {
  let tempHome;
  let voiceService;

  beforeEach(() => {
    tempHome = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-service-'));
    jest.resetModules();
    jest.doMock('os', () => ({
      ...jest.requireActual('os'),
      homedir: () => tempHome,
    }));
    voiceService = require('../services/voiceService');
  });

  afterEach(() => {
    jest.dontMock('os');
    try { fs.rmSync(tempHome, { recursive: true, force: true }); } catch (_) {}
  });

  it('stores the Groq key locally but never returns it in public config', () => {
    const saved = voiceService.saveConfig({
      groqApiKey: 'gsk_secret_key',
      sttModel: 'whisper-large-v3',
      ttsMode: 'groq',
    });

    expect(saved.groqApiKey).toBe('');
    expect(saved.groqApiKeySaved).toBe(true);
    expect(saved.sttReady).toBe(true);
    expect(saved.cloudTtsReady).toBe(true);
    expect(voiceService.getRawConfig().groqApiKey).toBe('gsk_secret_key');
    expect(voiceService.getConfig().groqApiKey).toBe('');
  });

  it('keeps the existing key when saving voice preferences without a new key', () => {
    voiceService.saveConfig({ groqApiKey: 'gsk_keep_me' });

    const saved = voiceService.saveConfig({ ttsMode: 'browser', ttsVoice: 'Aaliyah-PlayAI' });

    expect(saved.groqApiKey).toBe('');
    expect(saved.groqApiKeySaved).toBe(true);
    expect(voiceService.getRawConfig().groqApiKey).toBe('gsk_keep_me');
  });

  it('blocks transcription until the user provides their own Groq key', async () => {
    await expect(voiceService.transcribeAudio({
      buffer: Buffer.from('fake'),
      size: 4,
      originalname: 'clip.webm',
      mimetype: 'audio/webm',
    })).rejects.toMatchObject({
      code: 'VOICE_GROQ_KEY_REQUIRED',
      status: 400,
    });
  });
});
