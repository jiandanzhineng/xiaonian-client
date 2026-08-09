'use strict';

const { LocalStore } = require('../services/localStore');
const { InMemoryControlPanelClient } = require('../services/inMemoryControlPanelClient');
const { createGddzVirtualYcyDevice } = require('../services/deviceCapabilityContracts');
const { SAFETY_CONSENT_VERSION } = require('../services/settingsService');
const { createStopAllConfirmation } = require('../services/stopAllContract');
const { createRuntime } = require('../runtime');

function confirmedStopAll(input = {}) {
  return createStopAllConfirmation(input);
}

function strengthDevice(id = 'motor-1') {
  return { id, type: 'TD01', connected: true, capabilities: ['strength'], data: { power: 0 } };
}

function shockDevice(id = 'shock-1') {
  return { id, type: 'DIANJI', connected: true, capabilities: ['shock'], data: { shock: 0, voltage: 0 } };
}

function ycyDevice(id = 'ycy-1') {
  return createGddzVirtualYcyDevice({ id });
}

function createTestRuntime(options = {}) {
  const store = options.store || new LocalStore({ memory: true });
  const client = options.controlPanelClient || new InMemoryControlPanelClient({ devices: options.devices || [strengthDevice(), shockDevice()] });
  const runtime = createRuntime({
    store,
    controlPanelClient: client,
    fetchImpl: options.fetchImpl,
    setTimeoutFn: options.setTimeoutFn,
    clearTimeoutFn: options.clearTimeoutFn,
    setIntervalFn: options.setIntervalFn,
    clearIntervalFn: options.clearIntervalFn,
    watchdogRefreshMs: options.watchdogRefreshMs,
    shutdownFlushMs: options.shutdownFlushMs,
    now: options.now,
    ycyAudioSessionIdFactory: options.ycyAudioSessionIdFactory,
    ycyAudioPreviewIdFactory: options.ycyAudioPreviewIdFactory,
  });
  runtime.settings.save({
    enabled: true,
    safetyConsentVersion: SAFETY_CONSENT_VERSION,
    strengthEnabled: true,
    shockEnabled: true,
    cooldownMs: 0,
    minDurationMs: 50,
    maxDurationMs: 1000,
  });
  return { runtime, client, store };
}

module.exports = { confirmedStopAll, createTestRuntime, shockDevice, strengthDevice, ycyDevice };
