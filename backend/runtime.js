'use strict';

const { EventEmitter } = require('events');
const { LocalStore } = require('./services/localStore');
const { HttpControlPanelClient, assertControlPanelClient } = require('./services/controlPanelClient');
const { SettingsService } = require('./services/settingsService');
const { PetPreferencesService } = require('./services/petPreferencesService');
const { AuditService } = require('./services/auditService');
const { WatchdogClient } = require('./services/watchdogClient');
const { OutputScheduler } = require('./services/outputScheduler');
const { XiaoNianService } = require('./services/xiaonianService');
const { AutoPilotService } = require('./services/autoPilotService');
const { VoiceService } = require('./services/voiceService');
const { WaveformService } = require('./services/waveformService');
const { GameService } = require('./services/gameService');
const { DeviceContextService } = require('./services/deviceContextService');
const { PersonaService } = require('./services/personaService');
const { RoleCardService } = require('./services/roleCardService');
const { ReplayCompiler } = require('./services/replayCompiler');
const { ReplayPlayer } = require('./services/replayPlayer');
const { WaveformProjectCompiler } = require('./services/waveformProjectCompiler');
const { SceneProjectV2VirtualRunner } = require('./services/sceneProjectV2Runner');
const { YcyFeatureMapper } = require('./services/ycyFeatureMapper');
const { LatencyDiagnosticsService } = require('./services/latencyDiagnosticsService');

function createRuntime(options = {}) {
  const store = options.store || new LocalStore({ dataDir: options.dataDir, memory: options.memoryStore });
  const legacySettings = store.read('settings', {});
  const petPreferences = options.petPreferences || new PetPreferencesService(store, { legacySettings });
  const settings = options.settings || new SettingsService(store);
  const audit = options.audit || new AuditService(store, { now: options.now });
  const latencyDiagnostics = options.latencyDiagnostics || new LatencyDiagnosticsService({
    now: options.now,
    maxSamples: options.latencyMaxSamples,
  });
  const controlPanelClient = assertControlPanelClient(options.controlPanelClient || new HttpControlPanelClient({
    baseUrl: options.controlPanelUrl,
    fetchImpl: options.fetchImpl,
    timeoutMs: options.controlPanelTimeoutMs,
    candidates: options.controlPanelCandidates,
  }));
  const deviceContext = options.deviceContext || new DeviceContextService({ controlPanelClient, now: options.now });
  const persona = options.persona || new PersonaService(store);
  const roleCards = options.roleCards || new RoleCardService({
    personaService: persona,
    now: options.now,
    idFactory: options.roleCardIdFactory,
    maxBytes: options.roleCardMaxBytes,
    previewTtlMs: options.roleCardPreviewTtlMs,
    maxPreviews: options.roleCardMaxPreviews,
  });
  let outputScheduler;
  const watchdog = options.watchdog || new WatchdogClient({
    controlPanelClient,
    ttlSeconds: options.watchdogTtlSeconds,
    refreshMs: options.watchdogRefreshMs,
    now: options.now,
    setIntervalFn: options.setIntervalFn,
    clearIntervalFn: options.clearIntervalFn,
    onUnsafe: (error) => outputScheduler?.handleWatchdogUnsafe(error),
  });
  outputScheduler = options.outputScheduler || new OutputScheduler({
    controlPanelClient,
    watchdog,
    settings,
    audit,
    now: options.now,
    setTimeoutFn: options.setTimeoutFn,
    clearTimeoutFn: options.clearTimeoutFn,
    shutdownFlushMs: options.shutdownFlushMs,
    latencyDiagnostics,
    ycyAudioSessionIdFactory: options.ycyAudioSessionIdFactory,
    ycyAudioPreviewIdFactory: options.ycyAudioPreviewIdFactory,
  });
  const games = options.games || new GameService({
    outputScheduler,
    controlPanelClient,
    deviceContext,
    audit,
    now: options.now,
    random: options.random,
    tickIntervalMs: options.gameTickIntervalMs,
    setIntervalFn: options.setIntervalFn,
    clearIntervalFn: options.clearIntervalFn,
  });
  const xiaonian = options.xiaonian || new XiaoNianService({
    outputScheduler,
    controlPanelClient,
    personaService: persona,
    store,
    fetchImpl: options.fetchImpl,
    now: options.now,
  });
  const autoPilot = options.autoPilot || new AutoPilotService({
    xiaonianService: xiaonian,
    settings,
    petPreferences,
    deviceContext,
    games,
    now: options.now,
    setIntervalFn: options.setIntervalFn,
    clearIntervalFn: options.clearIntervalFn,
    setTimeoutFn: options.setTimeoutFn,
    clearTimeoutFn: options.clearTimeoutFn,
    sensorPollMs: options.sensorPollMs,
    sensorDebounceMs: options.sensorDebounceMs,
    minTurnIntervalMs: options.minTurnIntervalMs,
  });
  const voiceOptions = {
    fetchImpl: options.voiceFetchImpl ?? options.fetchImpl,
    ...(Object.hasOwn(options, 'voiceProviderKey') ? { providerKey: options.voiceProviderKey } : {}),
  };
  const voice = options.voice || new VoiceService(settings, voiceOptions);
  const waveforms = options.waveforms || new WaveformService({
    store,
    outputScheduler,
    settings,
    setTimeoutFn: options.setTimeoutFn,
    clearTimeoutFn: options.clearTimeoutFn,
  });
  const replayCompiler = options.replayCompiler || new ReplayCompiler();
  const waveformProjects = options.waveformProjects || new WaveformProjectCompiler();
  const sceneProjects = options.sceneProjects || new SceneProjectV2VirtualRunner({
    now: options.now,
    idFactory: options.sceneProjectRunIdFactory,
    audit,
  });
  const replayPlayer = options.replayPlayer || new ReplayPlayer({
    replayCompiler,
    outputScheduler,
    audit,
    now: options.now,
    setTimeoutFn: options.setTimeoutFn,
    clearTimeoutFn: options.clearTimeoutFn,
    latencyDiagnostics,
  });
  const ycyFeatures = options.ycyFeatures || new YcyFeatureMapper({
    store,
    personaService: persona,
    waveformService: waveforms,
    replayCompiler,
    audit,
    now: options.now,
  });
  const events = new EventEmitter();
  const unsubscribeAutoPilot = autoPilot.subscribe((event) => events.emit('event', event));
  let shutdownPromise = null;

  const runtime = {
    store,
    settings,
    petPreferences,
    audit,
    latencyDiagnostics,
    controlPanelClient,
    deviceContext,
    persona,
    roleCards,
    watchdog,
    outputScheduler,
    xiaonian,
    autoPilot,
    voice,
    waveforms,
    waveformProjects,
    sceneProjects,
    replayCompiler,
    replayPlayer,
    ycyFeatures,
    games,
    events,
    resumeAutomation(reason = 'settings-saved') {
      outputScheduler.resumeAutomation(reason);
      return autoPilot.applySettings();
    },
    savePetPreferences(patch, saveOptions) {
      const preferences = petPreferences.save(patch, saveOptions);
      if (Object.hasOwn(patch, 'interactionFrequency') || Object.hasOwn(patch, 'behaviorMode')) {
        autoPilot.applyPreferences();
      }
      return preferences;
    },
    migratePetPreferences(input) {
      return petPreferences.migrateBrowser(input);
    },
    resetPetPreferences(resetOptions) {
      const preferences = petPreferences.reset(resetOptions);
      autoPilot.applyPreferences();
      return preferences;
    },
    async emergencyStop(reason = 'emergency-stop') {
      outputScheduler.pauseAutomation(reason);
      replayPlayer.cancelAll(reason);
      autoPilot.pause(reason);
      const gameActive = games.getState?.().running === true || games.getState?.().stopping === true;
      if (gameActive) {
        const game = await games.stop(reason);
        return { ...(game.stopped || {}), ok: game.ok !== false, automationPaused: true, gameStopped: true, game };
      }
      const stopped = await outputScheduler.emergencyStop(reason);
      return { ...stopped, automationPaused: true, gameStopped: false };
    },
    shutdown(reason = 'backend-shutdown', { retry = false } = {}) {
      if (!shutdownPromise || retry) {
        const operation = (async () => {
          autoPilot.shutdown();
          unsubscribeAutoPilot();
          replayPlayer.shutdown(reason);
          waveforms.shutdown();
          let gameResult;
          let gameError;
          try {
            gameResult = await games.shutdown?.(`${reason}-game`, { delegateOutputStop: true });
          } catch (error) { gameError = error; }
          const outputResult = await outputScheduler.shutdown(reason, { retry });
          if (gameError) throw gameError;
          return { ...outputResult, game: gameResult };
        })();
        shutdownPromise = operation;
        void operation.then(
          (result) => {
            if (result?.ok === false && shutdownPromise === operation) shutdownPromise = null;
          },
          () => {
            if (shutdownPromise === operation) shutdownPromise = null;
          },
        );
      }
      return shutdownPromise;
    },
  };
  return runtime;
}

module.exports = { createRuntime };
