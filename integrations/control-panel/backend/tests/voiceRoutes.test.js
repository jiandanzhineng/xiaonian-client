const express = require('express');
const request = require('supertest');

jest.mock('../services/voiceService', () => ({
  getConfig: jest.fn(() => ({
    groqApiKey: '',
    groqApiKeySaved: true,
    sttModel: 'whisper-large-v3-turbo',
    ttsMode: 'browser',
  })),
  saveConfig: jest.fn(() => ({
    groqApiKey: '',
    groqApiKeySaved: true,
    sttModel: 'whisper-large-v3-turbo',
    ttsMode: 'groq',
  })),
  transcribeAudio: jest.fn(async () => ({ ok: true, text: '小念暂停一下' })),
  synthesizeSpeech: jest.fn(async () => ({
    ok: true,
    buffer: Buffer.from('RIFF'),
    contentType: 'audio/wav',
    model: 'playai-tts',
    voice: 'Aaliyah-PlayAI',
  })),
  analyzeImage: jest.fn(async () => ({ ok: true, text: '屏幕里正在播放视频。' })),
}));

jest.mock('../utils/http', () => ({
  sendError: jest.fn((res, code, message, status = 500) => res.status(status).json({ error: { code, message } })),
}));

const voiceService = require('../services/voiceService');
const voiceRouter = require('../routes/voice');

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/voice', voiceRouter);
  return app;
}

describe('voice routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns public voice config without exposing the Groq key', async () => {
    const res = await request(createApp()).get('/api/voice/config');

    expect(res.status).toBe(200);
    expect(res.body.config).toMatchObject({
      groqApiKey: '',
      groqApiKeySaved: true,
    });
  });

  it('saves voice config through the local voice service', async () => {
    const res = await request(createApp())
      .post('/api/voice/config')
      .send({ groqApiKey: 'gsk_secret', ttsMode: 'groq' })
      .set('Content-Type', 'application/json');

    expect(res.status).toBe(200);
    expect(voiceService.saveConfig).toHaveBeenCalledWith({ groqApiKey: 'gsk_secret', ttsMode: 'groq' });
    expect(res.body.config.groqApiKey).toBe('');
  });

  it('accepts an uploaded recording for Groq transcription', async () => {
    const res = await request(createApp())
      .post('/api/voice/transcribe')
      .attach('audio', Buffer.from('fake-audio'), 'clip.webm');

    expect(res.status).toBe(200);
    expect(voiceService.transcribeAudio).toHaveBeenCalledWith(expect.objectContaining({
      originalname: 'clip.webm',
    }));
    expect(res.body.text).toBe('小念暂停一下');
  });

  it('accepts an explicit screenshot upload for screen understanding', async () => {
    const res = await request(createApp())
      .post('/api/voice/vision')
      .field('prompt', '看一下屏幕')
      .attach('image', Buffer.from('fake-image'), 'screen.jpg');

    expect(res.status).toBe(200);
    expect(voiceService.analyzeImage).toHaveBeenCalledWith(expect.objectContaining({
      originalname: 'screen.jpg',
    }), '看一下屏幕');
    expect(res.body.text).toContain('视频');
  });
});
