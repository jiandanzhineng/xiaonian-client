'use strict';

const outputSafetyService = require('../services/outputSafetyService');
const waveformLibrary = require('../services/waveformLibraryService');
const waveformPlayback = require('../services/waveformPlaybackService');

const dgDevice = {
  id: 'dg-preview',
  name: 'DG-Lab Coyote',
  type: 'COYOTE',
  connected: true,
};

const mockBridge = {
  id: 'dg-preview-mock',
  adapterId: 'dglab-coyote',
  transport: 'mock',
  enabled: true,
};

describe('waveformPlaybackService', () => {
  afterEach(async () => {
    waveformPlayback.resetPreviewSessions();
    await outputSafetyService.flush('test-cleanup');
  });

  it('compiles sample curves into four DG-Lab V3 groups per 100ms frame', () => {
    const waveform = waveformLibrary.normalizeWaveform({
      id: 'compile-me',
      samples: [0, 100, 0, 50],
      durationMs: 2000,
      frequencyMs: 80,
    });
    const compiled = waveformPlayback.compileDgLabFrames(waveform, { durationMs: 2000 });

    expect(compiled).toMatchObject({
      adapterId: 'dglab-coyote',
      protocol: 'dglab-v3-waveform-frames',
      durationMs: 2000,
      frequencyMs: 80,
      frameMs: 100,
      frameCount: 20,
    });
    expect(compiled.frames).toHaveLength(20);
    expect(compiled.frames.every((frame) => frame.freqs.length === 4 && frame.strengths.length === 4)).toBe(true);
    expect(compiled.frames.flatMap((frame) => frame.strengths).every((value) => value >= 0 && value <= 100)).toBe(true);
  });

  it('does not issue an execution token until a compatible online device and bridge exist', () => {
    const visualOnly = waveformPlayback.preparePreview({ waveformId: 'seed-soft-ramp' }, { devices: [dgDevice] });
    expect(visualOnly.previewToken).toBe('');
    expect(visualOnly.compatibility.executable).toBe(false);

    const missingBridge = waveformPlayback.preparePreview({
      waveformId: 'seed-soft-ramp',
      deviceId: dgDevice.id,
    }, { devices: [dgDevice] });
    expect(missingBridge.previewToken).toBe('');
    expect(missingBridge.compatibility.reason).toMatch(/第三方桥/);
  });

  it('requires a fresh one-time token and a second confirmation for low-intensity execution', async () => {
    const prepared = waveformPlayback.preparePreview({
      waveformId: 'seed-game-tick',
      deviceId: dgDevice.id,
      intensity: 99,
      durationMs: 99999,
      channel: 'B',
    }, {
      devices: [dgDevice],
      thirdPartyBridges: [mockBridge],
    });

    expect(prepared.previewToken).toHaveLength(48);
    expect(prepared.safety).toMatchObject({ intensity: 15, durationMs: 3000 });
    expect(prepared.compatibility).toMatchObject({ executable: true, simulated: true, transport: 'mock' });
    expect(prepared.compiled.frameCount).toBe(30);

    await expect(waveformPlayback.executePreview({
      previewToken: prepared.previewToken,
    }, {
      devices: [dgDevice],
      thirdPartyBridges: [mockBridge],
    })).rejects.toMatchObject({
      code: 'WAVEFORM_PREVIEW_CONFIRMATION_REQUIRED',
      status: 428,
    });

    const executed = await waveformPlayback.executePreview({
      previewToken: prepared.previewToken,
      confirm: waveformPlayback.PREVIEW_CONFIRMATION,
    }, {
      devices: [dgDevice],
      thirdPartyBridges: [mockBridge],
    });

    expect(executed.ok).toBe(true);
    expect(executed.evidence).toMatchObject({
      transport: 'mock',
      simulated: true,
      bridgeAccepted: false,
      stopScheduled: true,
      hardwareReadbackVerified: false,
    });
    const sent = executed.result.results[0].result.result.body;
    expect(sent).toMatchObject({
      capability: 'waveform',
      intensity: 15,
      durationMs: 3000,
      waveformId: 'seed-game-tick',
      channel: 'B',
    });
    expect(sent.waveformFrames).toHaveLength(30);

    await expect(waveformPlayback.executePreview({
      previewToken: prepared.previewToken,
      confirm: waveformPlayback.PREVIEW_CONFIRMATION,
    }, {
      devices: [dgDevice],
      thirdPartyBridges: [mockBridge],
    })).rejects.toMatchObject({ code: 'WAVEFORM_PREVIEW_TOKEN_INVALID' });
  });
});
