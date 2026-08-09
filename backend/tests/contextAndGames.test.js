'use strict';

const assert = require('node:assert/strict');
const { describe, test } = require('node:test');
const { DeviceContextService } = require('../services/deviceContextService');
const { meaningfulSensorChanges } = require('../services/autoPilotService');
const { GAME_TYPES, createGameFlow } = require('../services/gameFlows');
const { GameService } = require('../services/gameService');
const { PersonaService } = require('../services/personaService');
const { createTestRuntime, strengthDevice } = require('./helpers');

function sensorDevice(id = 'sensor-1', data = {}) {
  return {
    id,
    type: 'SENSOR',
    connected: true,
    capabilities: [],
    data: { pressure: 17.5, tiptoe: true, weight: 321, distance: 42, ...data },
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('persona and device context', () => {
  test('persona validates, persists, and is injected into the current chat prompt', async () => {
    const previous = process.env.DEEPSEEK_API_KEY;
    process.env.DEEPSEEK_API_KEY = 'persona-test-key';
    let requestBody;
    const fetchImpl = async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '收到。' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };
    const { runtime, store } = createTestRuntime({ fetchImpl });
    try {
      const saved = runtime.persona.save({
        name: '阿念',
        persona: '沉着的训练搭档。',
        style: '短句，直接。',
        intensity: 'medium',
        openingLine: '准备好了。',
        rules: ['只依据可见事实。'],
      });
      assert.equal(saved.name, '阿念');
      assert.equal(new PersonaService(store).get().name, '阿念');
      assert.throws(() => runtime.persona.save({ hiddenPrompt: 'no' }), (error) => error.code === 'PERSONA_FIELD_UNSUPPORTED');
      assert.throws(() => runtime.persona.save({ intensity: 'extreme' }), (error) => error.code === 'PERSONA_INVALID');

      await runtime.xiaonian.chat({ message: '你好' });
      const system = requestBody.messages[0].content;
      assert.match(system, /你是「阿念」/);
      assert.match(system, /沉着的训练搭档/);
      assert.match(system, /只依据可见事实/);
    } finally {
      if (previous === undefined) delete process.env.DEEPSEEK_API_KEY;
      else process.env.DEEPSEEK_API_KEY = previous;
      await runtime.shutdown('test-complete');
    }
  });

  test('an explicitly requested unavailable device never falls back to another device', async () => {
    const service = new DeviceContextService({
      controlPanelClient: { listDevices: async () => [sensorDevice('online-sensor')] },
    });
    const snapshot = await service.capture({ deviceId: 'missing-sensor' });
    assert.equal(snapshot.requestedUnavailable, true);
    assert.equal(snapshot.targetDeviceId, '');
    assert.deepEqual(snapshot.sensors, { pressure: null, tiptoePressure: null, tiptoe: null, weight: null, distance: null });
    assert.match(service.renderPrompt(snapshot), /不得静默切换到其他设备/);
  });

  test('AutoPilot injects actual control-panel readings into its internal system context', async () => {
    const { runtime } = createTestRuntime({ devices: [sensorDevice(), strengthDevice()] });
    let input;
    runtime.xiaonian.chat = async (value) => {
      input = value;
      return { ok: true, message: { role: 'assistant', content: '状态已看到。' } };
    };
    runtime.settings.save({ proactiveEnabled: true, defaultDeviceId: 'sensor-1' });
    runtime.autoPilot.applySettings();
    try {
      const result = await runtime.autoPilot.runTurn();
      assert.equal(result.ok, true);
      assert.match(input.systemContext, /sensor-1/);
      assert.match(input.systemContext, /压力=17\.5/);
      assert.match(input.systemContext, /重量=321/);
      assert.match(input.systemContext, /距离=42/);
      assert.equal(input.toolPolicy.targetDeviceId, 'sensor-1');
      assert.equal(input.toolPolicy.targetUnavailable, false);
      assert.equal(input.toolPolicy.requireDeviceId, false);
      assert.equal(typeof input.toolPolicy.isActive, 'function');
      assert.equal(runtime.autoPilot.status().lastContext.sensors.pressure, 17.5);
    } finally {
      await runtime.shutdown('test-complete');
    }
  });

  test('AutoPilot keeps ordinary chat available when the control panel is offline', async () => {
    const offline = Object.assign(new Error('offline'), { code: 'CONTROL_PANEL_UNREACHABLE' });
    const { runtime } = createTestRuntime();
    runtime.deviceContext.capture = async () => { throw offline; };
    let input;
    runtime.xiaonian.chat = async (value) => {
      input = value;
      return { ok: true, message: { role: 'assistant', content: '只聊天。' } };
    };
    runtime.settings.save({ proactiveEnabled: true });
    runtime.autoPilot.applySettings();
    try {
      const result = await runtime.autoPilot.runTurn();
      assert.equal(result.ok, true);
      assert.match(input.systemContext, /主客户端当前不可达/);
      assert.equal(runtime.autoPilot.status().lastContext.available, false);
      assert.equal(input.toolPolicy.targetDeviceId, '');
      assert.equal(input.toolPolicy.targetUnavailable, true);
      assert.equal(input.toolPolicy.requireDeviceId, true);
    } finally {
      await runtime.shutdown('test-complete');
    }
  });

  test('AutoPilot yields without chatting while a local game is running', async () => {
    const { runtime } = createTestRuntime();
    let chatCalls = 0;
    runtime.xiaonian.chat = async () => { chatCalls += 1; return { ok: true }; };
    runtime.settings.save({ proactiveEnabled: true });
    runtime.autoPilot.applySettings();
    runtime.games.start('roulette', { rounds: 1 });
    try {
      const result = await runtime.autoPilot.runTurn();
      assert.deepEqual(result, { ok: false, skipped: true, reason: 'game-running' });
      assert.equal(chatCalls, 0);
    } finally {
      await runtime.games.stop('test-game-stop');
      await runtime.shutdown('test-complete');
    }
  });

  test('sensor loop debounces a meaningful trusted snapshot change into one context-aware turn', async () => {
    const timers = [];
    let now = 10_000;
    const { runtime, client } = createTestRuntime({
      devices: [sensorDevice()],
      setTimeoutFn: (callback, delay) => {
        const timer = { callback, delay, unref() {} };
        timers.push(timer);
        return timer;
      },
      clearTimeoutFn: () => {},
    });
    runtime.autoPilot.now = () => now;
    const turns = [];
    runtime.xiaonian.chat = async (input) => {
      turns.push(input);
      return { ok: true, message: { role: 'assistant', content: '感受到了。' } };
    };
    runtime.settings.save({ sensorLoopEnabled: true, proactiveEnabled: false, defaultDeviceId: 'sensor-1' });
    runtime.autoPilot.applySettings();
    try {
      assert.deepEqual(await runtime.autoPilot.pollSensors(), { ok: true, baseline: true });
      client.devices.get('sensor-1').data.pressure = 19;
      const changed = await runtime.autoPilot.pollSensors();
      assert.equal(changed.changed, true);
      assert.deepEqual(changed.changes.map((item) => item.key), ['pressure']);
      const debounce = timers.find((timer) => timer.delay === 1500);
      assert.ok(debounce);
      debounce.callback();
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(turns.length, 1);
      assert.equal(turns[0].source, 'sensor');
      assert.match(turns[0].message, /pressure/);
      assert.match(turns[0].systemContext, /压力=19/);
      assert.equal(runtime.autoPilot.status().sensorLoopEnabled, true);

      now += 1000;
      client.devices.get('sensor-1').data.pressure = 20;
      await runtime.autoPilot.pollSensors();
      const second = timers.filter((timer) => timer.delay === 1500).at(-1);
      second.callback();
      await new Promise((resolve) => setImmediate(resolve));
      assert.equal(turns.length, 1, 'minimum interval suppresses a rapid second sensor turn');
    } finally {
      await runtime.shutdown('test-complete');
    }
  });

  test('missing numeric sensor fields are not coerced into zero-valued changes', () => {
    assert.deepEqual(meaningfulSensorChanges({ pressure: null }, { pressure: 0 }), []);
    assert.deepEqual(meaningfulSensorChanges({}, { weight: 0 }), []);
    assert.deepEqual(meaningfulSensorChanges({ distance: 0 }, { distance: null }), []);
    assert.deepEqual(meaningfulSensorChanges({ pressure: 1 }, { pressure: 2 }), [{ key: 'pressure', before: 1, after: 2 }]);
  });

  test('an emergency stop invalidates an in-flight model turn even after settings resume automation', async () => {
    const { runtime, client } = createTestRuntime({ devices: [strengthDevice()] });
    let releaseChat;
    let announceChat;
    const chatReleased = new Promise((resolve) => { releaseChat = resolve; });
    const chatStarted = new Promise((resolve) => { announceChat = resolve; });
    runtime.xiaonian.chat = async (input) => {
      announceChat();
      await chatReleased;
      await runtime.xiaonian.executeTool({
        function: {
          name: 'set_device_strength',
          arguments: JSON.stringify({ value: 14, durationMs: 100 }),
        },
      }, input.source, input.toolPolicy);
      return { ok: true, message: { role: 'assistant', content: '旧回合' } };
    };
    runtime.settings.save({
      enabled: true,
      safetyConsentAccepted: true,
      aiAutonomy: 'active',
      proactiveEnabled: true,
      defaultDeviceId: 'motor-1',
    });
    runtime.resumeAutomation('test-start');
    try {
      const turn = runtime.autoPilot.runTurn();
      await chatStarted;
      await runtime.emergencyStop('test-emergency');
      runtime.settings.save({ proactiveEnabled: true });
      runtime.resumeAutomation('settings-saved');
      releaseChat();
      assert.deepEqual(await turn, { ok: false, skipped: true, reason: 'stale-turn' });
      assert.equal(client.commands.filter((command) => command.kind === 'capability' && command.action === 'set').length, 0);
    } finally {
      releaseChat();
      await runtime.shutdown('test-complete');
    }
  });

  test('a sensor request from an old target cannot overwrite the new target baseline', async () => {
    const { runtime } = createTestRuntime({ devices: [sensorDevice('old-sensor'), sensorDevice('new-sensor')] });
    let releaseOld;
    let announceOld;
    const oldReleased = new Promise((resolve) => { releaseOld = resolve; });
    const oldStarted = new Promise((resolve) => { announceOld = resolve; });
    let captureCount = 0;
    runtime.deviceContext.capture = async ({ deviceId }) => {
      captureCount += 1;
      if (captureCount === 1) {
        announceOld();
        await oldReleased;
      }
      return {
        available: true,
        requestedDeviceId: deviceId,
        targetDeviceId: deviceId,
        requestedUnavailable: false,
        deviceCount: 2,
        onlineCount: 2,
        sensors: { pressure: deviceId === 'old-sensor' ? 10 : 30 },
      };
    };
    runtime.settings.save({ sensorLoopEnabled: true, defaultDeviceId: 'old-sensor' });
    runtime.autoPilot.applySettings();
    try {
      const oldPoll = runtime.autoPilot.pollSensors();
      await oldStarted;
      runtime.settings.save({ defaultDeviceId: 'new-sensor' });
      runtime.autoPilot.applySettings();
      releaseOld();
      assert.deepEqual(await oldPoll, { ok: false, skipped: true, reason: 'stale-sensor-poll' });
      assert.equal(runtime.autoPilot.lastSensorSnapshot, null);
      assert.deepEqual(await runtime.autoPilot.pollSensors(), { ok: true, baseline: true });
      assert.equal(runtime.autoPilot.status().lastContext.targetDeviceId, 'new-sensor');
      assert.equal(runtime.autoPilot.lastSensorSnapshot.pressure, 30);
    } finally {
      releaseOld();
      await runtime.shutdown('test-complete');
    }
  });

  test('sensor-triggered model output obeys passive autonomy and the live sensor-loop switch', async () => {
    const { runtime, client } = createTestRuntime({ devices: [strengthDevice()] });
    try {
      runtime.settings.save({ sensorLoopEnabled: true, aiAutonomy: 'passive' });
      await assert.rejects(
        runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 10, durationMs: 50, source: 'sensor' }),
        (error) => error.code === 'AI_AUTONOMY_PASSIVE',
      );
      runtime.settings.save({ sensorLoopEnabled: false, aiAutonomy: 'active' });
      await assert.rejects(
        runtime.outputScheduler.start({ deviceId: 'motor-1', capability: 'strength', value: 10, durationMs: 50, source: 'sensor' }),
        (error) => error.code === 'SENSOR_LOOP_DISABLED',
      );
      assert.equal(client.commands.some((command) => command.kind === 'capability'), false);
    } finally {
      await runtime.shutdown('test-complete');
    }
  });
});

describe('sensor-driven game flows', () => {
  test('complete is an absorbing state for every game type', () => {
    for (const type of GAME_TYPES) {
      const flow = createGameFlow(type, {}, { now: () => 1000, random: () => 0 });
      flow.start();
      flow.trigger('complete', {});
      const result = flow.tick({ pressure: 0, weight: 0, tiptoe: false, distance: 0 });
      assert.equal(result.phase, 'complete', type);
      assert.equal(result.complete, true, type);
      assert.deepEqual(result.outputs, [], type);
    }
  });

  test('edging changes phase and emits a defined punishment from pressure changes', () => {
    let now = 1000;
    const flow = createGameFlow('edging', {
      gameDurationMin: 1,
      middlePressure: 10,
      criticalPressure: 20,
      shockIntensity: 12,
      shockDuration: 1,
    }, { now: () => now, random: () => 0.5 });
    flow.start();
    now += 1000;
    assert.equal(flow.tick({ pressure: 12 }).phase, 'middle');
    now += 1000;
    const critical = flow.tick({ pressure: 21 });
    assert.equal(critical.phase, 'edging');
    assert.deepEqual(critical.outputs, [{ capability: 'shock', value: 12, durationMs: 1000 }]);
  });

  test('roulette progresses through active and cooldown to completion', () => {
    let now = 1000;
    const flow = createGameFlow('roulette', {
      rounds: 1,
      minIntensity: 20,
      maxIntensity: 20,
      minDuration: 100,
      maxDuration: 100,
      cooldownBetween: 100,
    }, { now: () => now, random: () => 0 });
    flow.start();
    const active = flow.tick({});
    assert.equal(active.phase, 'active');
    assert.equal(active.outputs.length, 1);
    now += 100;
    assert.equal(flow.tick({}).phase, 'cooldown');
    now += 100;
    const completed = flow.tick({});
    assert.equal(completed.phase, 'complete');
    assert.equal(completed.complete, true);
  });

  test('timer and obedience time out even when required sensor readings disappear', () => {
    let now = 1000;
    const timer = createGameFlow('timer', {
      taskType: 'pressure', timeLimit: 1, gracePeriod: 0, shockDuration: 1,
    }, { now: () => now, random: () => 0 });
    timer.start();
    timer.tick({ pressure: 0 });
    timer.tick({ pressure: 0 });
    now += 1000;
    const timerTimeout = timer.tick({ pressure: 20 });
    assert.equal(timerTimeout.phase, 'punish');
    assert.equal(timerTimeout.fail, true);
    assert.equal(timerTimeout.outputs[0].capability, 'shock');

    now = 1000;
    const obedience = createGameFlow('obedience', {
      rounds: 1, commandTimeout: 1, gracePeriod: 0, holdDuration: 1, shockDuration: 1,
    }, { now: () => now, random: () => 0 });
    obedience.start();
    obedience.tick({ pressure: 0 });
    obedience.tick({ pressure: 0 });
    now += 1000;
    const obedienceTimeout = obedience.tick({});
    assert.equal(obedienceTimeout.phase, 'punish');
    assert.equal(obedienceTimeout.reason, 'timeout');
    assert.equal(obedienceTimeout.outputs[0].capability, 'shock');
  });

  test('hold establishes a weight baseline before applying change-rate punishment', () => {
    let now = 1000;
    const flow = createGameFlow('hold', {
      changeThreshold: 10,
      pressureThreshold: 15,
      tiptoeRequired: true,
      vibeStartProb: 0,
    }, { now: () => now, random: () => 1 });
    flow.start();
    now += 1000;
    const baseline = flow.tick({ weight: 1000, pressure: 20, tiptoe: true });
    assert.equal(baseline.phase, 'running');
    assert.deepEqual(baseline.outputs, []);
    now += 1000;
    const stalled = flow.tick({ weight: 1000, pressure: 20, tiptoe: true });
    assert.equal(stalled.phase, 'punish');
    assert.equal(stalled.reason, 'weight-not-improving');
  });

  test('hold completion executes the existing unlock operation on an online lock device', async () => {
    let now = 1000;
    const lock = {
      id: 'lock-1', type: 'ZIDONGSUO', connected: true, capabilities: ['lock'],
      data: { open: 0, weight: 1000, pressure: 20, tiptoe: true },
    };
    const { runtime, client } = createTestRuntime({ devices: [lock] });
    runtime.games.now = () => now;
    runtime.games.flow = null;
    try {
      runtime.games.start('hold', { targetWeight: 50, changeThreshold: 1, vibeStartProb: 0 });
      await runtime.games.tick();
      now += 1000;
      client.devices.get('lock-1').data.weight = 900;
      const completed = await runtime.games.tick();
      assert.equal(completed.result.unlock, true);
      assert.deepEqual(completed.operations.map(({ operation, deviceId, ok }) => ({ operation, deviceId, ok })), [
        { operation: 'unlock', deviceId: 'lock-1', ok: true },
      ]);
      assert.equal((await client.getDevice('lock-1')).data.open, 1);
      assert.equal(runtime.audit.list().some((entry) => entry.kind === 'game-release' && entry.deviceId === 'lock-1' && entry.ok), true);
      const unlockIndex = client.commands.findIndex((command) => command.kind === 'operation' && command.operation === 'unlock');
      const stopAllIndex = client.commands.findIndex((command) => command.kind === 'stop-all');
      assert.ok(unlockIndex >= 0 && stopAllIndex > unlockIndex);
    } finally {
      await runtime.shutdown('test-complete');
    }
  });

  test('hold never selects a different lock operation before the global safety stop', async () => {
    let now = 1000;
    const sensor = sensorDevice('sensor-1', { weight: 1000, pressure: 20, tiptoe: true });
    const lock = { id: 'lock-1', type: 'ZIDONGSUO', connected: true, capabilities: ['lock'], data: { open: 0 } };
    const { runtime, client } = createTestRuntime({ devices: [sensor, lock] });
    runtime.games.now = () => now;
    try {
      runtime.games.start('hold', { targetWeight: 50, changeThreshold: 1, vibeStartProb: 0 }, { deviceId: 'sensor-1' });
      await runtime.games.tick();
      now += 1000;
      client.devices.get('sensor-1').data.weight = 900;
      const completed = await runtime.games.tick();
      assert.equal(completed.result.unlock, true);
      assert.deepEqual(completed.operations, [{
        ok: false,
        skipped: true,
        reason: 'requested-lock-device-unavailable',
        operation: 'unlock',
        deviceId: 'sensor-1',
      }]);
      assert.equal((await client.getDevice('lock-1')).data.open, 1);
      assert.equal(client.commands.some((command) => command.kind === 'operation' && command.operation === 'unlock'), false);
      assert.equal(client.commands.some((command) => command.kind === 'stop-all'), true);
    } finally {
      await runtime.shutdown('test-complete');
    }
  });

  test('numeric config validation rejects zero durations and coercible non-scalars', () => {
    for (const patch of [
      { shockDuration: 0 },
      { shockDuration: '   ' },
      { shockDuration: [5] },
      { shockDuration: { valueOf: () => 5 } },
    ]) {
      assert.throws(() => createGameFlow('edging', patch), (error) => error.code === 'GAME_CONFIG_INVALID');
    }
    assert.throws(() => createGameFlow('program', {
      phases: [{ name: 'bad', duration: 0, vibeMin: 1, vibeMax: 2, pressureCheck: false, shockEnabled: false }],
    }), (error) => error.code === 'GAME_CONFIG_INVALID');
    assert.throws(() => createGameFlow('program', {
      phases: [{ name: 'bad', duration: 1, vibeMin: 1, vibeMax: 2, pressureCheck: true, shockEnabled: false }],
    }), (error) => error.code === 'GAME_CONFIG_INVALID');
  });

  test('program freezes phase time while a required pressure reading is missing', () => {
    let now = 1000;
    const flow = createGameFlow('program', {
      phases: [{
        name: 'sensor phase', duration: 2, vibeMin: 1, vibeMax: 2,
        pressureCheck: true, pressureMin: 10, shockEnabled: false,
      }],
      holdDuration: 1,
    }, { now: () => now, random: () => 0 });
    flow.start();
    assert.deepEqual(flow.tick({}).waitingForSensors, ['pressure']);
    now += 5000;
    const resumed = flow.tick({ pressure: 15 });
    assert.equal(resumed.phase, 'phase_active');
    assert.ok(resumed.remaining > 1.9);
    now += 1999;
    assert.equal(flow.tick({ pressure: 15 }).phase, 'phase_active');
    now += 1;
    assert.equal(flow.tick({ pressure: 15 }).phase, 'hold');
  });

  test('tease stops a warning burst when its scheduled duration expires', () => {
    let now = 1000;
    const flow = createGameFlow('tease', {
      duration: 30,
      pressureLimit: 20,
      edgeZone: 10,
      burstMin: 1,
      burstMax: 1,
      pauseMin: 1,
      pauseMax: 1,
    }, { now: () => now, random: () => 0 });
    flow.start();
    now += 1000;
    assert.equal(flow.tick({ pressure: 15 }).phase, 'burst');
    now += 500;
    assert.equal(flow.tick({ pressure: 15 }).phase, 'warning');
    now += 500;
    const expired = flow.tick({ pressure: 15 });
    assert.equal(expired.phase, 'pause');
    assert.equal(expired.currentVibe, 0);
  });

  test('ramp rates use elapsed time and all exposed tuning fields affect behavior', () => {
    let fineNow = 1000;
    const fine = createGameFlow('edging', {
      middlePressure: 100, criticalPressure: 200, intensityRampRate: 10,
    }, { now: () => fineNow, random: () => 0.5 });
    fine.start();
    for (let index = 0; index < 10; index += 1) {
      fineNow += 100;
      fine.tick({ pressure: 0 });
    }
    let coarseNow = 1000;
    const coarse = createGameFlow('edging', {
      middlePressure: 100, criticalPressure: 200, intensityRampRate: 10,
    }, { now: () => coarseNow, random: () => 0.5 });
    coarse.start();
    coarseNow += 1000;
    coarse.tick({ pressure: 0 });
    assert.equal(fine.snapshot().stats.intensity, coarse.snapshot().stats.intensity);

    let jitterNow = 1000;
    const jitter = createGameFlow('edging', {
      middlePressure: 100, criticalPressure: 200, intensityRampRate: 10, intensityJitter: 50,
    }, { now: () => jitterNow, random: () => 1 });
    jitter.start();
    jitterNow += 1000;
    assert.equal(jitter.tick({ pressure: 0 }).outputs[0].value, 15);

    let delayNow = 1000;
    const delay = createGameFlow('edging', {
      middlePressure: 10, criticalPressure: 20, lowPressureDelay: 5, delayRampRate: 7,
    }, { now: () => delayNow, random: () => 0.5 });
    delay.start();
    delayNow += 100;
    delay.tick({ pressure: 12 });
    delayNow += 100;
    delay.tick({ pressure: 21 });
    delayNow += 100;
    delay.tick({ pressure: 5 });
    delayNow += 1000;
    assert.equal(delay.tick({ pressure: 5 }).outputs[0].value, 7);

    const obedience = createGameFlow('obedience', { pressureThreshold: 7 }, { now: () => 1000, random: () => 0 });
    obedience.start();
    assert.equal(obedience.tick({ pressure: 1 }).command.target, 7);
  });

  test('trigger rejects malformed data and invalid forced-output values with business errors', () => {
    const flow = createGameFlow('timer');
    flow.start();
    assert.throws(() => flow.trigger('reward', null), (error) => error.code === 'GAME_EVENT_DATA_INVALID' && error.status === 400);
    assert.throws(() => flow.trigger('reward', { duration: 'later' }), (error) => error.code === 'GAME_CONFIG_INVALID' && error.status === 400);
    assert.throws(() => flow.trigger('punish', { intensity: 0 }), (error) => error.code === 'GAME_CONFIG_INVALID' && error.status === 400);
  });

  test('unsupported events cannot smuggle arbitrary output into the scheduler', async () => {
    const starts = [];
    const game = new GameService({
      outputScheduler: {
        start: async (intent) => { starts.push(intent); return { ok: true }; },
        emergencyStop: async () => ({ ok: true }),
      },
      deviceContext: {
        capture: async () => ({ available: true, sensors: {}, devices: [] }),
        unavailable: () => ({ available: false, sensors: {}, devices: [] }),
      },
      setIntervalFn: () => ({ unref() {} }),
      clearIntervalFn: () => {},
    });
    game.start('timer');
    await assert.rejects(
      game.trigger('arbitrary-event', { output: { capability: 'shock', value: 99, durationMs: 9999 } }),
      (error) => error.code === 'GAME_EVENT_UNSUPPORTED',
    );
    assert.equal(starts.length, 0);
    await game.stop('test-complete');
  });

  test('concurrent game triggers observe their own ordered state transitions', async () => {
    const { runtime, client } = createTestRuntime();
    const firstWriteStarted = deferred();
    const releaseFirstWrite = deferred();
    const invokeCapability = client.invokeCapability.bind(client);
    let nonzeroWrites = 0;
    client.invokeCapability = async (deviceId, capability, action, input) => {
      if (action === 'set' && Number(input?.value) > 0) {
        nonzeroWrites += 1;
        if (nonzeroWrites === 1) {
          firstWriteStarted.resolve();
          await releaseFirstWrite.promise;
        }
      }
      return invokeCapability(deviceId, capability, action, input);
    };

    runtime.games.start('roulette');
    const first = runtime.games.trigger('reward', { intensity: 20, durationMs: 100, marker: 'first' });
    await firstWriteStarted.promise;
    const second = runtime.games.trigger('reward', { intensity: 25, durationMs: 100, marker: 'second' });
    await tick();
    const markerWhileFirstWasPending = runtime.games.getState().lastEvent?.data?.marker;
    releaseFirstWrite.resolve();
    const firstResult = await first;
    const secondResult = await second;

    assert.equal(markerWhileFirstWasPending, 'first');
    assert.equal(firstResult.state.lastEvent.data.marker, 'first');
    assert.equal(secondResult.state.lastEvent.data.marker, 'second');
    client.invokeCapability = invokeCapability;
    await runtime.shutdown('test-complete');
  });

  test('a trigger queued for a stopped game cannot mutate or output through its replacement', async () => {
    const { runtime, client } = createTestRuntime();
    const captureStarted = deferred();
    const releaseCapture = deferred();
    const capture = runtime.games.deviceContext.capture.bind(runtime.games.deviceContext);
    runtime.games.deviceContext.capture = async (options) => {
      captureStarted.resolve();
      await releaseCapture.promise;
      return capture(options);
    };

    runtime.games.start('roulette');
    const oldTick = runtime.games.tick();
    await captureStarted.promise;
    const oldTrigger = runtime.games.trigger('reward', { intensity: 31, durationMs: 100, marker: 'old-game' })
      .then((value) => ({ status: 'fulfilled', value }), (error) => ({ status: 'rejected', error }));
    await runtime.games.stop('replace-game');
    runtime.games.start('roulette');
    releaseCapture.resolve();
    await oldTick;
    const oldTriggerResult = await oldTrigger;

    assert.equal(oldTriggerResult.status, 'rejected');
    assert.equal(oldTriggerResult.error?.code, 'GAME_STALE_OPERATION');
    assert.notEqual(runtime.games.getState().lastEvent?.data?.marker, 'old-game');
    assert.equal(client.commands.filter((entry) => entry.kind === 'capability' && !['stop', 'off'].includes(entry.action)).length, 0);
    runtime.games.deviceContext.capture = capture;
    await runtime.shutdown('test-complete');
  });

  test('game ticks use normalized sensors, and stop and shutdown clear their loops and stop all', async () => {
    const cleared = [];
    const outputs = [];
    const stops = [];
    const timers = [];
    let pressure = 21;
    const game = new GameService({
      outputScheduler: {
        start: async (intent) => { outputs.push(intent); return { ok: true }; },
        emergencyStop: async (reason) => { stops.push(reason); return { ok: true }; },
      },
      deviceContext: {
        capture: async () => ({ available: true, sensors: { pressure }, devices: [] }),
        unavailable: () => ({ available: false, sensors: {}, devices: [] }),
      },
      setIntervalFn: (callback) => {
        const timer = { callback, unref() {} };
        timers.push(timer);
        return timer;
      },
      clearIntervalFn: (timer) => cleared.push(timer),
    });
    game.start('edging', { middlePressure: 10, criticalPressure: 20, shockIntensity: 9, shockDuration: 1 });
    await game.tick();
    assert.equal(outputs[0].capability, 'shock');
    assert.equal(game.getState().phase, 'edging');
    await game.stop('explicit-game-stop');
    assert.deepEqual(cleared, [timers[0]]);
    assert.deepEqual(stops, ['explicit-game-stop']);

    pressure = 5;
    game.shuttingDown = false;
    game.start('edging', { middlePressure: 10, criticalPressure: 20 });
    await game.shutdown('game-shutdown');
    assert.deepEqual(cleared, [timers[0], timers[1]]);
    assert.deepEqual(stops, ['explicit-game-stop', 'game-shutdown']);
  });

  test('natural game completion clears the loop and invokes stop-all', async () => {
    let now = 1000;
    let timer;
    const cleared = [];
    const stops = [];
    const game = new GameService({
      outputScheduler: {
        start: async () => ({ ok: true }),
        emergencyStop: async (reason) => { stops.push(reason); return { ok: true }; },
      },
      deviceContext: {
        capture: async () => ({ available: true, sensors: {}, devices: [] }),
        unavailable: () => ({ available: false, sensors: {}, devices: [] }),
      },
      now: () => now,
      random: () => 0,
      setIntervalFn: (callback) => { timer = { callback, unref() {} }; return timer; },
      clearIntervalFn: (value) => cleared.push(value),
    });
    game.start('roulette', {
      rounds: 1, minDuration: 100, maxDuration: 100, cooldownBetween: 100,
    });
    await game.tick();
    now += 100;
    await game.tick();
    now += 100;
    const completed = await game.tick();
    assert.equal(completed.state.running, false);
    assert.equal(completed.state.phase, 'complete');
    assert.deepEqual(cleared, [timer]);
    assert.deepEqual(stops, ['game-complete']);
  });
});
