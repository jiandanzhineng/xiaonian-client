'use strict';

const express = require('express');
const multer = require('multer');

const voiceService = require('../services/voiceService');
const { sendError } = require('../utils/http');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function statusOf(error, fallback = 500) {
  return error?.status || fallback;
}

router.get('/config', (req, res) => {
  try {
    res.json({ ok: true, config: voiceService.getConfig() });
  } catch (error) {
    sendError(res, error?.code || 'VOICE_CONFIG_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/config', (req, res) => {
  try {
    res.json({ ok: true, config: voiceService.saveConfig(req.body || {}) });
  } catch (error) {
    sendError(res, error?.code || 'VOICE_CONFIG_SAVE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/transcribe', upload.single('audio'), async (req, res) => {
  try {
    res.json(await voiceService.transcribeAudio(req.file));
  } catch (error) {
    sendError(res, error?.code || 'VOICE_TRANSCRIBE_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/speech', async (req, res) => {
  try {
    const out = await voiceService.synthesizeSpeech(req.body?.input || '');
    res.setHeader('Content-Type', out.contentType);
    res.setHeader('X-Voice-Model', out.model || '');
    res.setHeader('X-Voice-Name', out.voice || '');
    res.send(out.buffer);
  } catch (error) {
    sendError(res, error?.code || 'VOICE_SPEECH_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/vision', upload.single('image'), async (req, res) => {
  try {
    res.json(await voiceService.analyzeImage(req.file, req.body?.prompt || ''));
  } catch (error) {
    sendError(res, error?.code || 'VOICE_VISION_FAILED', error?.message || String(error), statusOf(error));
  }
});

module.exports = router;
