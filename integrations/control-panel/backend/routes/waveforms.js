'use strict';

const express = require('express');

const deviceService = require('../services/deviceService');
const waveformLibrary = require('../services/waveformLibraryService');
const waveformPlayback = require('../services/waveformPlaybackService');
const { sendError } = require('../utils/http');

const router = express.Router();

function statusOf(error, fallback = 500) {
  return error?.status || fallback;
}

router.get('/', (req, res) => {
  try {
    res.json({ ok: true, waveforms: waveformLibrary.readLibrary() });
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_LIBRARY_READ_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.get('/seeds', (req, res) => {
  try {
    res.json({ ok: true, waveforms: waveformLibrary.getSeedWaveforms() });
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_SEEDS_FAILED', error?.message || String(error), statusOf(error));
  }
});

router.post('/search', (req, res) => {
  try {
    res.json(waveformLibrary.searchWaveforms(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_SEARCH_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/import', (req, res) => {
  try {
    res.json(waveformLibrary.importWaveforms(req.body?.waveforms || []));
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_IMPORT_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/import-pulse', (req, res) => {
  try {
    const waveform = waveformLibrary.parseDungeonLabPulse(req.body?.content, req.body || {});
    const imported = waveformLibrary.importWaveforms([waveform]);
    const saved = waveformLibrary.getWaveformById(waveform.id, { includeSeeds: false })
      || imported.uniqueWaveforms.find((item) => item.signature === waveform.signature)
      || waveform;
    res.json({ ok: true, waveform: saved, duplicateCount: imported.duplicateCount });
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_PULSE_IMPORT_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/recommend', (req, res) => {
  try {
    res.json(waveformLibrary.recommendWaveforms(req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_RECOMMEND_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/draft', (req, res) => {
  try {
    res.json({ ok: true, waveform: waveformLibrary.createDraftWaveform(req.body || {}) });
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_DRAFT_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/preview', (req, res) => {
  try {
    res.json(waveformPlayback.preparePreview(req.body || {}, {
      devices: deviceService.listDevicesForApi(),
    }));
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_PREVIEW_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/preview/execute', async (req, res) => {
  try {
    res.json(await waveformPlayback.executePreview(req.body || {}, {
      devices: deviceService.listDevicesForApi(),
    }));
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_PREVIEW_EXECUTE_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/:id/feedback', (req, res) => {
  try {
    res.json(waveformLibrary.recordWaveformFeedback(req.params.id, req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_FEEDBACK_FAILED', error?.message || String(error), statusOf(error, 400));
  }
});

router.post('/:id/label', (req, res) => {
  try {
    res.json(waveformLibrary.labelWaveform(req.params.id, req.body || {}));
  } catch (error) {
    sendError(res, error?.code || 'WAVEFORM_LABEL_FAILED', error?.message || String(error), statusOf(error));
  }
});

module.exports = router;
