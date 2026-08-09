'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { InMemoryControlPanelClient } = require('../services/inMemoryControlPanelClient');
const { createGddzVirtualDglabDevice } = require('../services/deviceCapabilityContracts');
const { LatencyDiagnosticsService } = require('../services/latencyDiagnosticsService');
const { DEEPSEEK_BASE_URL, DEEPSEEK_MODEL } = require('../services/xiaonianService');
const { GROQ_API_BASE, PROVIDER_TIMEOUT_MS, STT_MODEL, VISION_MODEL, VoiceService } = require('../services/voiceService');
const { createTestRuntime, ycyDevice } = require('./helpers');

describe('XiaoNian product services', () => {
  test('DeepSeek always uses the official endpoint, fixed model and process-only key', async () => {
    const previous = process.env.DEEPSEEK_API_KEY;
    process.env.DEEPSEEK_API_KEY = 'temporary-test-key';
    let request;
    const fetchImpl = async (url, options) => {
      request = { url, body: JSON.parse(options.body), authorization: options.headers.Authorization };
      return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '你好，我在。' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const { runtime, store } = createTestRuntime({ fetchImpl });
    try {
      const result = await runtime.xiaonian.chat({ message: '你好' });
      assert.equal(result.message.content, '你好，我在。');
      assert.equal(request.url, `${DEEPSEEK_BASE_URL}/chat/completions`);
      assert.equal(request.body.model, DEEPSEEK_MODEL);
      assert.match(request.authorization, /^Bearer /);
      assert.equal(JSON.stringify([...store.values.values()]).includes('temporary-test-key'), false);
    } finally {
      if (previous === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = previous;
      await runtime.shutdown('test-complete');
    }
  });

  test('settings reject attempts to persist provider secrets', () => {
    const { runtime } = createTestRuntime();
    assert.throws(() => runtime.settings.save({ deepseekApiKey: 'must-not-save' }), (error) => error.code === 'SECRET_PERSISTENCE_DISABLED');
  });

  test('latency diagnostics computes bounded percentiles without storing sensitive input', () => {
    let now = 1_000;
    const latency = new LatencyDiagnosticsService({ now: () => now, maxSamples: 3 });
    latency.record({ kind: 'http', route: '/api/chat?token=must-not-store', method: 'post', statusCode: 200, durationMs: 10, body: { message: 'private prompt' } });
    now += 1;
    latency.record({ kind: 'http', route: '/api/chat', method: 'post', statusCode: 200, durationMs: 20, authorization: 'Bearer must-not-store' });
    now += 1;
    latency.record({ kind: 'output', stage: 'scheduler.start', capability: 'dglab.pulse', durationMs: 30, frames: [{ frequency: 10, intensity: 50 }] });
    now += 1;
    latency.record({ kind: 'output', stage: 'scheduler.start', durationMs: Number.NaN });
    now += 1;
    latency.record({ kind: 'output', stage: 'scheduler.start', durationMs: 40 });

    const summary = latency.summary({ recentLimit: 5 });
    assert.equal(summary.sampleCount, 3);
    const scheduler = summary.summaries.find((item) => item.name === 'output:scheduler.start');
    assert.equal(scheduler.count, 2);
    assert.equal(scheduler.p50Ms, 30);
    assert.equal(scheduler.p95Ms, 40);
    assert.equal(scheduler.p99Ms, 40);
    const serialized = JSON.stringify(summary);
    assert.equal(serialized.includes('must-not-store'), false);
    assert.equal(serialized.includes('private prompt'), false);
    assert.equal(serialized.includes('frequency'), false);
  });

  test('model tools require and preserve the trusted device target', async () => {
    const { runtime, client } = createTestRuntime();
    const call = (args) => ({
      function: {
        name: 'set_device_strength',
        arguments: JSON.stringify({ value: 9, durationMs: 50, ...args }),
      },
    });
    runtime.settings.save({ proactiveEnabled: true });
    try {
      await assert.rejects(runtime.xiaonian.executeTool(call({}), 'ai'), (error) => error.code === 'AI_TOOL_DEVICE_REQUIRED');
      await assert.rejects(
        runtime.xiaonian.executeTool(call({ deviceId: 'shock-1' }), 'proactive', { targetDeviceId: 'motor-1' }),
        (error) => error.code === 'AI_TOOL_TARGET_MISMATCH',
      );
      await assert.rejects(
        runtime.xiaonian.executeTool(call({}), 'proactive', { targetUnavailable: true, requireDeviceId: true }),
        (error) => error.code === 'AI_TOOL_TARGET_UNAVAILABLE',
      );
      const result = await runtime.xiaonian.executeTool(call({}), 'proactive', { targetDeviceId: 'motor-1' });
      assert.equal(result.deviceId, 'motor-1');
      assert.equal(client.commands.some((command) => command.kind === 'capability' && command.deviceId === 'shock-1'), false);
    } finally {
      await runtime.shutdown('test-complete');
    }
  });

  test('waveforms require preview confirmation and use the shared scheduler', async () => {
    const { runtime, client } = createTestRuntime();
    const waveform = runtime.waveforms.list()[0];
    await assert.rejects(runtime.waveforms.play(waveform.id, { deviceId: 'motor-1' }), (error) => error.code === 'WAVEFORM_PREVIEW_REQUIRED');
    const result = await runtime.waveforms.play(waveform.id, { deviceId: 'motor-1', previewConfirmed: true, durationMs: 100, intensity: 12 });
    assert.equal(result.ok, true);
    assert.equal(client.commands[0].kind, 'watchdog-heartbeat');
    await runtime.shutdown('test-complete');
  });

  test('YCY mapper imports first-party personality, pattern, recording and feedback without device writes', () => {
    const { runtime, client, store } = createTestRuntime();

    const personality = runtime.ycyFeatures.importPersonality({
      name: '小念 YCY',
      description: '融合第一方 YCY 控制器的人格设定。',
      narrativeStyle: '贴近反馈，短句回应。',
      maxIntensity: 35,
      channelWeights: { A: 1, B: 0.5, C: 0.25 },
      preferredPatterns: ['wave', 'pulse'],
    });
    assert.equal(personality.persona.name, '小念 YCY');
    assert.equal(runtime.persona.get().intensity, 'medium');
    assert.deepEqual(personality.mapping.channelWeights, { A: 1, B: 0.5, C: 0.25 });

    const pattern = runtime.ycyFeatures.importPattern({
      name: 'YCY wave smoke test',
      type: 'wave',
      speedPercent: 50,
      points: 12,
      durationMs: 1200,
      channels: ['A', 'B'],
    });
    assert.equal(pattern.ok, true);
    assert.equal(pattern.dispatch, 'preview-required');
    assert.equal(pattern.waveform.source, 'ycy-controller-public-pattern');
    assert.equal(pattern.waveform.safety.requiresUserPreview, true);

    const recording = runtime.ycyFeatures.importRecording({
      name: 'YCY recording smoke test',
      events: [
        { atMs: 0, channel: 'A', speedRaw: 0 },
        { atMs: 200, channel: 'A', speedRaw: 20 },
        { atMs: 500, channel: 'A', speedPercent: 25 },
      ],
    });
    assert.equal(recording.recording.dispatch, 'replay-plan-only');
    assert.equal(recording.recording.events[1].speedPercent, 50);
    assert.equal(recording.waveform.source, 'ycy-controller-public-recording');
    assert.equal(recording.compiledReplay.dispatch, 'plan-only-no-device-write');
    assert.equal(recording.compiledReplay.source.ownership, 'first-party-user-authorized');
    assert.equal(recording.compiledReplay.actionCount, 3);

    const feedback = runtime.ycyFeatures.recordFeedback({
      waveformId: pattern.waveform.id,
      outcome: 'tooStrong',
      rating: 2,
      intensity: 50,
      tags: ['wave'],
    });
    assert.equal(feedback.feedback.safetyEffect, 'decrease-future-recommendations');
    assert.equal(feedback.waveformFeedback.summary.tooStrong, 1);

    const voice = runtime.ycyFeatures.mapVoiceClimax({
      dimensions: { volume: 90, pitch: 70, density: 80, urgency: 90, sustain: 85 },
      threshold: 80,
      holdMs: 300,
      sustainMs: 500,
    });
    assert.equal(voice.event.action, 'trigger');
    assert.equal(voice.event.safetyPlan.type, 'stop-all');

    const audio = runtime.ycyFeatures.mapAudioReactive({ rms: 0.5, channels: ['A'], writeHz: 30 });
    assert.equal(audio.event.input.writeHz, 20);
    assert.deepEqual(audio.event.suggestedOutput.channels, ['A']);
    assert.equal(audio.event.suggestedOutput.dispatch, 'requires-outputScheduler');

    assert.equal(client.commands.length, 0);
    assert.equal(JSON.stringify([...store.values.values()]).includes('sk-proj-'), false);
  });

  test('cross-brand replay compiler normalizes YCY recordings and DG-Lab pulses without output', () => {
    const { runtime, client } = createTestRuntime();

    const ycyPlan = runtime.replayCompiler.compileYcyRecording({
      name: 'two-brand replay smoke',
      events: [
        { atMs: 200, channel: 'B', mode: 3, durationMs: 120 },
        { atMs: 0, channel: 'A', speedPercent: 50 },
        { atMs: 200, channel: 'A', speedRaw: 0 },
      ],
    });
    assert.equal(ycyPlan.brand, 'YCY/Yokonex');
    assert.equal(ycyPlan.source.ownership, 'first-party-user-authorized');
    assert.equal(ycyPlan.requiresUserPreview, true);
    assert.deepEqual(
      ycyPlan.actions.map(({ atMs, capability, action, channel, value }) => ({ atMs, capability, action, channel, value })),
      [
        { atMs: 0, capability: 'ycy.speed', action: 'set', channel: 'A', value: 20 },
        { atMs: 200, capability: 'ycy.speed', action: 'stop', channel: 'A', value: 0 },
        { atMs: 200, capability: 'ycy.mode', action: 'set', channel: 'B', value: 3 },
      ],
    );
    assert.equal(ycyPlan.actions[0].input.durationMs, 200);
    assert.equal(ycyPlan.durationMs, 500);
    assert.ok(ycyPlan.actions.every((action) => action.atMs + (action.durationMs || 0) <= ycyPlan.durationMs));

    const dglabPlan = runtime.replayCompiler.compileDglabPulse({
      name: 'DG-Lab preview pulse',
      channel: 'B',
      frames: [[25, 0], { frequency: 30, intensity: 80 }],
      durationMs: 500,
      version: 3,
    });
    assert.equal(dglabPlan.brand, 'DG-Lab');
    assert.equal(dglabPlan.source.protocolFactsOnly, true);
    assert.equal(dglabPlan.dispatch, 'plan-only-no-device-write');
    assert.deepEqual(
      dglabPlan.actions.map(({ atMs, capability, action, channel }) => ({ atMs, capability, action, channel })),
      [
        { atMs: 0, capability: 'dglab.pulse', action: 'append', channel: 'B' },
        { atMs: 500, capability: 'dglab.clear', action: 'stop', channel: 'B' },
      ],
    );
    assert.deepEqual(dglabPlan.actions[0].input.frames, [
      { frequency: 25, intensity: 0 },
      { frequency: 30, intensity: 80 },
    ]);
    assert.equal(client.commands.length, 0);
  });

  test('cross-brand replay compiler rejects identifiers, executable text and unsafe sizes', () => {
    const { runtime, client, store } = createTestRuntime();

    assert.throws(
      () => runtime.replayCompiler.compileYcyRecording({
        events: [
          { atMs: 0, channel: 'A', speedRaw: 1 },
          { atMs: 1, clientId: 'must-not-compile', channel: 'A', speedRaw: 2 },
        ],
      }),
      (error) => error.code === 'REPLAY_IDENTIFIER_FIELD_REJECTED',
    );
    assert.throws(
      () => runtime.replayCompiler.compileYcyRecording({
        name: 'https://ngrok.example/replay',
        events: [
          { atMs: 0, channel: 'A', speedRaw: 1 },
          { atMs: 1, channel: 'A', speedRaw: 2 },
        ],
      }),
      (error) => error.code === 'REPLAY_REMOTE_TUNNEL_REJECTED',
    );
    assert.throws(
      () => runtime.replayCompiler.compileDglabPulse({
        channel: 'A',
        frames: [[25, 0], [25, 50]],
        script: 'setSpeed(40)',
      }),
      (error) => error.code === 'REPLAY_EXECUTABLE_TEXT_REJECTED',
    );
    assert.throws(
      () => runtime.replayCompiler.compileDglabPulse({ channel: 'A', frames: [[9, 50], [25, 50]] }),
      (error) => error.code === 'INVALID_DGLAB_WAVEFORM_FREQUENCY',
    );
    assert.throws(
      () => runtime.replayCompiler.compileYcyRecording({
        channels: ['A', 'B', 'C'],
        events: Array.from({ length: 512 }, (_, index) => ({ atMs: index, speedRaw: 1, mode: 1 })),
      }),
      (error) => error.code === 'REPLAY_ACTION_LIMIT_EXCEEDED',
    );
    assert.equal(client.commands.length, 0);
    assert.equal(JSON.stringify([...store.values.values()]).includes('ngrok'), false);
  });

  test('YCY replay player requires preview and an enabled virtual YCY channel', async () => {
    const { runtime, client } = createTestRuntime({ devices: [ycyDevice()] });
    const recording = {
      events: [
        { atMs: 0, channel: 'A', speedRaw: 8, durationMs: 80 },
        { atMs: 80, channel: 'A', speedRaw: 0 },
      ],
    };

    await assert.rejects(
      runtime.replayPlayer.playYcyRecording({ ...recording, deviceId: 'ycy-1' }),
      (error) => error.code === 'REPLAY_PREVIEW_REQUIRED',
    );
    assert.equal(client.commands.length, 0);

    await assert.rejects(
      runtime.replayPlayer.playYcyRecording({ ...recording, previewConfirmed: true, deviceId: 'ycy-1' }),
      (error) => error.code === 'YCY_DISABLED',
    );
    assert.equal(client.commands.length, 0);

    await assert.rejects(
      runtime.replayPlayer.playYcyRecording({ ...recording, previewConfirmed: true, deviceId: 'ycy-1', clientId: 'must-not-play' }),
      (error) => error.code === 'REPLAY_PLAYER_FIELD_UNSUPPORTED',
    );
    assert.equal(client.commands.length, 0);
  });

  test('YCY replay player schedules confirmed recordings and ends at all-zero', async () => {
    const { runtime, client } = createTestRuntime({ devices: [ycyDevice()] });
    runtime.settings.save({ ycyEnabled: true });

    const played = await runtime.replayPlayer.playYcyRecording({
      previewConfirmed: true,
      deviceId: 'ycy-1',
      events: [
        { atMs: 0, channel: 'A', speedRaw: 10 },
        { atMs: 80, channel: 'B', mode: 2, durationMs: 80 },
      ],
    });
    assert.equal(played.dispatch, 'outputScheduler-confirmed-preview');
    assert.equal(client.commands[0].kind, 'watchdog-heartbeat');
    assert.equal(client.commands[1].capability, 'ycy.speed');
    assert.equal(client.commands[1].input.channel, 'A');
    assert.equal((await client.getDevice('ycy-1')).data.speeds.A, 10);

    const deadline = Date.now() + 1500;
    let state;
    do {
      state = (await client.getDevice('ycy-1')).data;
      if (state.speeds.A === 0 && state.modes.B === 0) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    } while (Date.now() < deadline);
    assert.equal(state.speeds.A, 0);
    assert.equal(state.modes.B, 0);
    assert.equal(client.commands.some((command) => command.capability === 'ycy.mode' && command.input.channel === 'B'), true);
  });

  test('emergency stop cancels pending YCY replay actions before they can restart output', async () => {
    const { runtime, client } = createTestRuntime({ devices: [ycyDevice()] });
    runtime.settings.save({ ycyEnabled: true });

    await runtime.replayPlayer.playYcyRecording({
      previewConfirmed: true,
      deviceId: 'ycy-1',
      durationMs: 400,
      events: [
        { atMs: 0, channel: 'A', speedRaw: 9, durationMs: 300 },
        { atMs: 120, channel: 'B', speedRaw: 9, durationMs: 80 },
      ],
    });
    assert.equal((await client.getDevice('ycy-1')).data.speeds.A, 9);
    await runtime.emergencyStop('test-emergency');
    await new Promise((resolve) => setTimeout(resolve, 170));

    const state = (await client.getDevice('ycy-1')).data;
    assert.equal(state.speeds.A, 0);
    assert.equal(state.speeds.B, 0);
    assert.equal(client.commands.some((command) => command.capability === 'ycy.speed' && command.input.channel === 'B'), false);
  });

  test('YCY replay stop compensates an action that finishes after cancellation', async () => {
    const client = new InMemoryControlPanelClient({ devices: [ycyDevice()] });
    const invokeCapability = client.invokeCapability.bind(client);
    let releaseDelayedWrite;
    client.invokeCapability = async (...args) => {
      const [, capability, action, input] = args;
      if (capability === 'ycy.speed' && action === 'set' && input?.channel === 'B') {
        await new Promise((resolve) => { releaseDelayedWrite = resolve; });
      }
      return invokeCapability(...args);
    };
    const { runtime } = createTestRuntime({ controlPanelClient: client });
    runtime.settings.save({ ycyEnabled: true });

    const played = await runtime.replayPlayer.playYcyRecording({
      previewConfirmed: true,
      deviceId: 'ycy-1',
      durationMs: 400,
      events: [
        { atMs: 0, channel: 'A', speedRaw: 8, durationMs: 60 },
        { atMs: 60, channel: 'B', speedRaw: 8, durationMs: 200 },
      ],
    });
    for (let index = 0; index < 10 && !releaseDelayedWrite; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(typeof releaseDelayedWrite, 'function');
    const stopped = await runtime.replayPlayer.stop(played.playbackId, 'test-stop-during-write');
    assert.equal(stopped.ok, true);

    releaseDelayedWrite();
    await new Promise((resolve) => setTimeout(resolve, 40));
    const state = (await client.getDevice('ycy-1')).data;
    assert.equal(state.speeds.B, 0);
    assert.equal(client.commands.some((command) => command.capability === 'ycy.speed' && command.action === 'stop' && command.input.channel === 'B'), true);
  });

  test('DG-Lab replay player requires preview and an enabled virtual DG-Lab channel', async () => {
    const { runtime, client } = createTestRuntime({ devices: [createGddzVirtualDglabDevice({ id: 'dglab-1' })] });
    const pulse = {
      channel: 'A',
      frames: [{ frequency: 10, intensity: 20 }, { frequency: 120, intensity: 80 }],
      durationMs: 120,
    };

    await assert.rejects(
      runtime.replayPlayer.playDglabPulse({ ...pulse, deviceId: 'dglab-1' }),
      (error) => error.code === 'REPLAY_PREVIEW_REQUIRED',
    );
    assert.equal(client.commands.length, 0);

    await assert.rejects(
      runtime.replayPlayer.playDglabPulse({ ...pulse, previewConfirmed: true, deviceId: 'dglab-1' }),
      (error) => error.code === 'DGLAB_DISABLED',
    );
    assert.equal(client.commands.length, 0);

    await assert.rejects(
      runtime.replayPlayer.playDglabPulse({ ...pulse, previewConfirmed: true, deviceId: 'dglab-1', [`client${'Id'}`]: 'must-not-play' }),
      (error) => error.code === 'REPLAY_PLAYER_FIELD_UNSUPPORTED',
    );
    assert.equal(client.commands.length, 0);
  });

  test('DG-Lab replay player schedules confirmed pulse and ends at all-zero', async () => {
    const { runtime, client } = createTestRuntime({ devices: [createGddzVirtualDglabDevice({ id: 'dglab-1' })] });
    runtime.settings.save({ dglabEnabled: true });
    const frames = [{ frequency: 10, intensity: 20 }, { frequency: 120, intensity: 80 }];

    const played = await runtime.replayPlayer.playDglabPulse({
      previewConfirmed: true,
      deviceId: 'dglab-1',
      channel: 'B',
      frames,
      durationMs: 120,
      version: 3,
    });
    assert.equal(played.dispatch, 'outputScheduler-confirmed-preview');
    assert.equal(played.brand, 'DG-Lab');
    assert.equal(client.commands[0].kind, 'watchdog-heartbeat');
    assert.equal(client.commands[1].capability, 'dglab.pulse');
    assert.equal(client.commands[1].action, 'append');
    assert.deepEqual(client.commands[1].input, { channel: 'B', frames, version: 3, durationMs: 120 });
    assert.equal((await client.getDevice('dglab-1')).data.pulses.B.running, true);

    await new Promise((resolve) => setTimeout(resolve, 190));
    const state = (await client.getDevice('dglab-1')).data;
    assert.equal(state.pulses.B.running, false);
    assert.deepEqual(state.pulses.B.frames, []);
    const latency = runtime.latencyDiagnostics.summary({ recentLimit: 20 });
    assert.equal(Boolean(latency.summaries.find((item) => item.name === 'replay:player.play')), true);
    assert.equal(Boolean(latency.summaries.find((item) => item.name === 'output:scheduler.start')), true);
    assert.equal(JSON.stringify(latency).includes('frequency'), false);
  });

  test('DG-Lab replay stop compensates a pulse append that finishes after cancellation', async () => {
    const client = new InMemoryControlPanelClient({ devices: [createGddzVirtualDglabDevice({ id: 'dglab-1' })] });
    const invokeCapability = client.invokeCapability.bind(client);
    let releaseDelayedWrite;
    client.invokeCapability = async (...args) => {
      const [, capability, action, input] = args;
      if (capability === 'dglab.pulse' && action === 'append' && input?.channel === 'B') {
        await new Promise((resolve) => { releaseDelayedWrite = resolve; });
      }
      return invokeCapability(...args);
    };
    const { runtime } = createTestRuntime({ controlPanelClient: client });
    runtime.settings.save({ dglabEnabled: true });

    const frames = [{ frequency: 10, intensity: 30 }, { frequency: 120, intensity: 60 }];
    const played = await runtime.replayPlayer.playPlan({
      ok: true,
      kind: 'cross-brand-replay-plan',
      brand: 'DG-Lab',
      id: 'delayed-dglab-plan',
      durationMs: 400,
      actionCount: 2,
      requiresUserPreview: true,
      previewOnly: true,
      actions: [
        {
          id: 'delayed-dglab-plan:append',
          atMs: 40,
          capability: 'dglab.pulse',
          action: 'append',
          channel: 'B',
          input: { channel: 'B', frames, version: 3, durationMs: 300 },
          durationMs: 300,
        },
        {
          id: 'delayed-dglab-plan:clear',
          atMs: 340,
          capability: 'dglab.clear',
          action: 'stop',
          channel: 'B',
          input: { channel: 'B' },
        },
      ],
    }, {
      previewConfirmed: true,
      deviceId: 'dglab-1',
    });
    for (let index = 0; index < 10 && !releaseDelayedWrite; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(typeof releaseDelayedWrite, 'function');
    const stopped = await runtime.replayPlayer.stop(played.playbackId, 'test-stop-during-dglab-write');
    assert.equal(stopped.ok, true);

    releaseDelayedWrite();
    await new Promise((resolve) => setTimeout(resolve, 40));
    const state = (await client.getDevice('dglab-1')).data;
    assert.equal(state.pulses.B.running, false);
    assert.deepEqual(state.pulses.B.frames, []);
    assert.equal(client.commands.some((command) => command.capability === 'dglab.pulse' && command.action === 'stop' && command.input.channel === 'B'), true);
  });

  test('YCY mapper rejects secrets, remote tunnels and executable pattern scripts', () => {
    const { runtime, store } = createTestRuntime();

    assert.throws(
      () => runtime.ycyFeatures.importPersonality({ name: 'bad', apiKey: `sk-proj-${'abcdefghijklmnopqrstuvwxyz'}` }),
      (error) => error.code === 'YCY_SECRET_FIELD_REJECTED',
    );
    assert.throws(
      () => runtime.ycyFeatures.importPersonality({ name: 'bad', description: `sk-proj-${'abcdefghijklmnopqrstuvwxyz'}` }),
      (error) => error.code === 'YCY_SECRET_VALUE_REJECTED',
    );
    assert.throws(
      () => runtime.ycyFeatures.importPattern({ type: 'wave', name: 'https://localhost.run/ycy' }),
      (error) => error.code === 'YCY_REMOTE_TUNNEL_REJECTED',
    );
    assert.throws(
      () => runtime.ycyFeatures.importPattern({ type: 'script', script: 'setSpeed(40)' }),
      (error) => error.code === 'YCY_PATTERN_SCRIPT_EXECUTABLE_REJECTED',
    );
    assert.throws(
      () => runtime.ycyFeatures.importRecording({ events: [{ atMs: 0, token: 'local-token' }, { atMs: 1, speedRaw: 1 }] }),
      (error) => error.code === 'YCY_SECRET_FIELD_REJECTED',
    );
    assert.throws(
      () => runtime.ycyFeatures.mapAudioReactive({ channels: ['D'], intensity: 20 }),
      (error) => error.code === 'INVALID_YCY_CHANNEL',
    );
    assert.throws(
      () => runtime.ycyFeatures.importRecording({ events: Array.from({ length: 2049 }, (_, index) => ({ atMs: index, speedRaw: 1 })) }),
      (error) => error.code === 'YCY_FEATURE_INPUT_TOO_LARGE',
    );
    assert.throws(
      () => runtime.ycyFeatures.importPersonality({ name: 'wide', rhythm: Object.fromEntries(Array.from({ length: 129 }, (_, index) => [`k${index}`, index])) }),
      (error) => error.code === 'YCY_FEATURE_INPUT_TOO_LARGE',
    );
    assert.throws(
      () => runtime.ycyFeatures.importPersonality({ name: 'long', description: 'x'.repeat(64 * 1024 + 1) }),
      (error) => error.code === 'YCY_FEATURE_INPUT_TOO_LARGE',
    );
    assert.equal(JSON.stringify([...store.values.values()]).includes('local-token'), false);
    assert.equal(store.read('ycy_feature_personality', null), null);
  });

  test('voice settings remain browser-only and never accept a cloud mode', () => {
    const { runtime } = createTestRuntime();
    assert.equal(runtime.voice.speak({ text: '测试' }).mode, 'browser');
    assert.throws(() => runtime.voice.saveConfig({ mode: 'cloud' }), (error) => error.code === 'VOICE_MODE_UNSUPPORTED');
    assert.throws(
      () => runtime.voice.saveConfig({ GROQ_API_KEY: 'must-not-persist' }),
      (error) => error.code === 'VOICE_PROVIDER_KEY_PERSISTENCE_DISABLED',
    );
  });

  test('voice transcription and screen vision use a process-only provider key', async () => {
    const requests = [];
    const fetchImpl = async (url, options) => {
      requests.push({ url, options });
      const payload = url.endsWith('/audio/transcriptions')
        ? { text: '识别后的文字' }
        : { choices: [{ message: { content: '屏幕摘要' } }] };
      return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const voice = new VoiceService(null, { fetchImpl, providerKey: 'test-key' });

    const transcribed = await voice.transcribe({ buffer: Buffer.from('audio'), mimeType: 'audio/webm', filename: '../../voice.exe' });
    const analyzed = await voice.analyzeImage({ buffer: Buffer.from('image'), mimeType: 'image/jpeg', prompt: '概括画面' });

    assert.equal(transcribed.text, '识别后的文字');
    assert.equal(transcribed.model, STT_MODEL);
    assert.equal(analyzed.text, '屏幕摘要');
    assert.equal(analyzed.model, VISION_MODEL);
    assert.deepEqual(requests.map((entry) => entry.url), [
      `${GROQ_API_BASE}/audio/transcriptions`,
      `${GROQ_API_BASE}/chat/completions`,
    ]);
    assert.ok(requests.every((entry) => /^Bearer /.test(entry.options.headers.Authorization)));
    assert.equal(requests[0].options.body.get('file').name, 'voice.webm');
    assert.equal(Object.keys(voice).includes('providerKey'), false);
    assert.equal(JSON.stringify(voice).includes('test-key'), false);
    assert.equal(JSON.stringify(voice.getConfig()).includes('test-key'), false);
  });

  test('voice cloud features fail closed without a process key or valid media', async () => {
    const voice = new VoiceService(null, { providerKey: '', fetchImpl: async () => { throw new Error('must not fetch'); } });
    assert.equal(voice.getConfig().cloudConfigured, false);
    await assert.rejects(
      voice.transcribe({ buffer: Buffer.from('audio'), mimeType: 'audio/webm' }),
      (error) => error.code === 'VOICE_PROVIDER_KEY_REQUIRED',
    );
    const configured = new VoiceService(null, { providerKey: 'test-key', fetchImpl: async () => { throw new Error('must not fetch'); } });
    await assert.rejects(
      configured.analyzeImage({ buffer: Buffer.alloc(0), mimeType: 'image/jpeg' }),
      (error) => error.code === 'VOICE_IMAGE_REQUIRED',
    );
  });

  test('voice provider failures are bounded and never expose the provider key', async () => {
    let timeoutDelay = 0;
    let requestSignal;
    const timedOut = new VoiceService(null, {
      providerKey: 'timeout-secret',
      fetchImpl: async (_url, options) => {
        requestSignal = options.signal;
        return new Promise(() => {});
      },
      setTimeoutFn: (callback, delay) => {
        timeoutDelay = delay;
        queueMicrotask(callback);
        return { unref() {} };
      },
      clearTimeoutFn: () => {},
    });
    await assert.rejects(
      timedOut.transcribe({ buffer: Buffer.from('audio'), mimeType: 'audio/webm' }),
      (error) => error.code === 'VOICE_PROVIDER_TIMEOUT' && !error.message.includes('timeout-secret'),
    );
    assert.equal(timeoutDelay, PROVIDER_TIMEOUT_MS);
    assert.equal(requestSignal.aborted, true);

    const rejected = new VoiceService(null, {
      providerKey: 'rejected-secret',
      fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'rejected-secret invalid' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    });
    await assert.rejects(
      rejected.analyzeImage({ buffer: Buffer.from('image'), mimeType: 'image/jpeg' }),
      (error) => error.code === 'VOICE_VISION_FAILED'
        && error.details.upstreamStatus === 401
        && !error.message.includes('rejected-secret'),
    );
  });
});
