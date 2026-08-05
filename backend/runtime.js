'use strict';

const { EventEmitter } = require('events');
const { LocalStore } = require('./services/localStore');
const { HttpControlPanelClient, assertControlPanelClient } = require('./services/controlPanelClient');
const { SettingsService } = require('./services/settingsService');
const { AuditService } = require('./services/auditService');
const { WatchdogClient } = require('./services/watchdogClient');
const { OutputScheduler } = require('./services/outputScheduler');
const { XiaoNianService } = require('./services/xiaonianService');
const { AutoPilotService } = require('./services/autoPilotService');
const { VoiceService } = require('./services/voiceService');
const { WaveformService } = require('./services/waveformService');
const { GameService } = require('./services/gameService');

function createRuntime(options = {}) {
  const store = options.store || new LocalStore({ dataDir: options.dataDir, memory: options.memoryStore });
  const settings = options.settings || new SettingsService(store);
  const audit = options.audit || new AuditService(store, { now: options.now });
  const controlPanelClient = assertControlPanelClient(options.controlPanelClient || new HttpControlPanelClient({
    baseUrl: options.controlPanelUrl,
    fetchImpl: options.fetchImpl,
    timeoutMs: options.controlPanelTimeoutMs,
    candidates: options.controlPanelCandidates,
  }));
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
  });
  const xiaonian = options.xiaonian || new XiaoNianService({
    outputScheduler,
    controlPanelClient,
    store,
    fetchImpl: options.fetchImpl,
    now: options.now,
  });
  const autoPilot = options.autoPilot || new AutoPilotService({
    xiaonianService: xiaonian,
    settings,
    setIntervalFn: options.setIntervalFn,
    clearIntervalFn: options.clearIntervalFn,
  });
  const voice = options.voice || new VoiceService(settings);
  const waveforms = options.waveforms || new WaveformService({
    store,
    outputScheduler,
    settings,
    setTimeoutFn: options.setTimeoutFn,
    clearTimeoutFn: options.clearTimeoutFn,
  });
  const games = options.games || new GameService({ outputScheduler, now: options.now });
  const events = new EventEmitter();
  const unsubscribeAutoPilot = autoPilot.subscribe((event) => events.emit('event', event));
  let shutdownPromise = null;

  return {
    store,
    settings,
    audit,
    controlPanelClient,
    watchdog,
    outputScheduler,
    xiaonian,
    autoPilot,
    voice,
    waveforms,
    games,
    events,
    shutdown(reason = 'backend-shutdown') {
      if (!shutdownPromise) {
        shutdownPromise = (async () => {
          autoPilot.shutdown();
          unsubscribeAutoPilot();
          waveforms.shutdown();
          return outputScheduler.shutdown(reason);
        })();
      }
      return shutdownPromise;
    },
  };
}

module.exports = { createRuntime };
