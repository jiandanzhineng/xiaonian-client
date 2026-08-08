'use strict';

const assert = require('node:assert/strict');
const { afterEach, describe, test } = require('node:test');
const { startBackend } = require('../index');
const { LocalStore } = require('../services/localStore');
const {
  BROWSER_PET_MIGRATION_VERSION,
  DEFAULT_PET_PREFERENCES,
  PetPreferencesService,
} = require('../services/petPreferencesService');
const { createRuntime } = require('../runtime');
const { InMemoryControlPanelClient } = require('../services/inMemoryControlPanelClient');
const { createTestRuntime } = require('./helpers');

const backends = [];
afterEach(async () => Promise.all(backends.splice(0).map((backend) => backend.close('pet-preferences-test'))));

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

async function request(backend, path, options = {}) {
  const response = await fetch(`${backend.url}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  return { response, body: await response.json() };
}

describe('pet preference service', () => {
  test('persists a strict independent preference record and returns clones', () => {
    const store = new LocalStore({ memory: true });
    const service = new PetPreferencesService(store);
    const initial = service.get();
    assert.deepEqual(initial, {
      ...DEFAULT_PET_PREFERENCES,
      interactionIntervalSeconds: 120,
    });

    const saved = service.save({
      appearance: 'blush',
      motion: 'soft',
      size: 'large',
      density: 'roomy',
      dock: 'left',
      opacity: 88,
      interactionFrequency: 'lively',
      behaviorMode: 'focused',
      performanceTier: 'efficient',
      position: { x: 24, y: 36 },
    }, { expectedRevision: 0 });
    assert.equal(saved.revision, 1);
    assert.equal(saved.interactionIntervalSeconds, 60);
    saved.position.x = 9000;

    const restored = new PetPreferencesService(store).get();
    assert.equal(restored.position.x, 24);
    assert.equal(restored.appearance, 'blush');
    assert.equal(restored.browserMigrationVersion, 0);
    assert.equal(restored.interactionIntervalSeconds, 60);
  });

  test('rejects unknown, prototype, secret-shaped, invalid and stale input', () => {
    const service = new PetPreferencesService(new LocalStore({ memory: true }));
    const invalid = [
      [{ unknown: true }, 'PET_PREFERENCES_FIELD_UNSUPPORTED'],
      [JSON.parse('{"__proto__":{"polluted":true}}'), 'PET_PREFERENCES_PROTOTYPE_KEY_REJECTED'],
      [{ apiKey: 'not-allowed' }, 'PET_PREFERENCES_FIELD_UNSUPPORTED'],
      [{ appearance: 'remote-theme' }, 'PET_PREFERENCES_INVALID'],
      [{ opacity: true }, 'PET_PREFERENCES_INVALID'],
      [{ opacity: 71 }, 'PET_PREFERENCES_INVALID'],
      [{ position: { x: -1, y: 10 } }, 'PET_PREFERENCES_INVALID'],
      [{ position: { x: 10, y: 10, token: 'no' } }, 'PET_PREFERENCES_FIELD_UNSUPPORTED'],
    ];
    for (const [patch, code] of invalid) {
      assert.throws(() => service.save(patch, { expectedRevision: 0 }), (error) => error.code === code);
    }
    service.save({ opacity: 90 }, { expectedRevision: 0 });
    assert.throws(
      () => service.save({ opacity: 92 }, { expectedRevision: 0 }),
      (error) => error.code === 'PET_PREFERENCES_CONFLICT' && error.status === 409,
    );
  });

  test('falls back from malformed stored data and retains confirmed state after a write failure', () => {
    const store = new LocalStore({ memory: true });
    store.write('pet-preferences', {
      ...DEFAULT_PET_PREFERENCES,
      revision: 2,
      opacity: 20,
    });
    const service = new PetPreferencesService(store);
    assert.equal(service.get().opacity, DEFAULT_PET_PREFERENCES.opacity);
    assert.equal(service.get().revision, 0);

    const write = store.write.bind(store);
    store.write = () => { throw Object.assign(new Error('disk full'), { code: 'ENOSPC' }); };
    assert.throws(() => service.save({ opacity: 90 }, { expectedRevision: 0 }), /disk full/);
    assert.equal(service.get().opacity, DEFAULT_PET_PREFERENCES.opacity);
    assert.equal(service.get().revision, 0);
    store.write = write;
  });

  test('migrates legacy browser values once and reset never reopens migration', () => {
    const service = new PetPreferencesService(new LocalStore({ memory: true }));
    const migrated = service.migrateBrowser({
      version: BROWSER_PET_MIGRATION_VERSION,
      expectedRevision: 0,
      legacy: { density: 'roomy', opacity: '86', position: { x: 40, y: 60 } },
    });
    assert.equal(migrated.migrated, true);
    assert.equal(migrated.preferences.browserMigrationVersion, BROWSER_PET_MIGRATION_VERSION);
    assert.equal(migrated.preferences.density, 'roomy');
    assert.equal(migrated.preferences.opacity, 86);
    assert.deepEqual(migrated.preferences.position, { x: 40, y: 60 });

    const repeated = service.migrateBrowser({
      version: BROWSER_PET_MIGRATION_VERSION,
      expectedRevision: migrated.preferences.revision,
      legacy: { density: 'compact', opacity: 100, position: { x: 900, y: 900 } },
    });
    assert.equal(repeated.migrated, false);
    assert.equal(repeated.preferences.opacity, 86);

    const reset = service.reset({ expectedRevision: repeated.preferences.revision });
    assert.equal(reset.opacity, DEFAULT_PET_PREFERENCES.opacity);
    assert.equal(reset.browserMigrationVersion, BROWSER_PET_MIGRATION_VERSION);
    assert.equal(reset.revision, repeated.preferences.revision + 1);
  });

  test('moves the legacy settings cadence to the dedicated authority', () => {
    const store = new LocalStore({ memory: true });
    store.write('settings', { proactiveIntervalSeconds: 45, enabled: false });
    const runtime = createRuntime({
      store,
      controlPanelClient: new InMemoryControlPanelClient({ devices: [] }),
    });
    assert.equal(runtime.petPreferences.get().interactionFrequency, 'lively');
    assert.equal(runtime.petPreferences.get().interactionIntervalSeconds, 60);
    assert.equal(Object.hasOwn(runtime.settings.get(), 'proactiveIntervalSeconds'), false);
    assert.equal(Object.hasOwn(store.read('settings', {}), 'proactiveIntervalSeconds'), false);

    const restarted = createRuntime({
      store,
      controlPanelClient: new InMemoryControlPanelClient({ devices: [] }),
    });
    assert.equal(restarted.petPreferences.get().interactionFrequency, 'lively');
    assert.equal(restarted.petPreferences.get().interactionIntervalSeconds, 60);
  });

  test('retains the legacy cadence when the new preference record cannot be persisted', () => {
    const store = new LocalStore({ memory: true });
    store.write('settings', { proactiveIntervalSeconds: 45, enabled: false });
    const write = store.write.bind(store);
    store.write = (key, value) => {
      if (key === 'pet-preferences') throw Object.assign(new Error('disk full'), { code: 'ENOSPC' });
      return write(key, value);
    };
    assert.throws(() => createRuntime({
      store,
      controlPanelClient: new InMemoryControlPanelClient({ devices: [] }),
    }), /disk full/);
    assert.equal(store.read('settings', {}).proactiveIntervalSeconds, 45);
  });

  test('save, migration and reset cannot alter settings, resume automation or issue commands', async () => {
    const { runtime, client } = createTestRuntime();
    const settingsBefore = JSON.stringify(runtime.settings.get());
    await runtime.emergencyStop('preference-isolation');
    const commandCount = client.commands.length;

    const saved = runtime.savePetPreferences({ behaviorMode: 'playful', interactionFrequency: 'quiet' }, { expectedRevision: 0 });
    runtime.migratePetPreferences({
      version: BROWSER_PET_MIGRATION_VERSION,
      expectedRevision: saved.revision,
      legacy: { opacity: 82 },
    });
    runtime.resetPetPreferences({ expectedRevision: saved.revision + 1 });

    assert.equal(JSON.stringify(runtime.settings.get()), settingsBefore);
    assert.equal(runtime.autoPilot.status().paused, true);
    assert.equal(client.commands.length, commandCount);
    await runtime.shutdown('preference-isolation-complete');
  });
});

describe('pet preference runtime and routes', () => {
  test('uses pet cadence and fixed behavior guidance without overriding emergency pause', async () => {
    const intervals = [];
    const cleared = [];
    const { runtime } = createTestRuntime({
      setIntervalFn(callback, delayMs) {
        const timer = { callback, delayMs, unref() {} };
        intervals.push(timer);
        return timer;
      },
      clearIntervalFn(timer) { cleared.push(timer); },
    });
    runtime.savePetPreferences({ interactionFrequency: 'lively', behaviorMode: 'focused' }, { expectedRevision: 0 });
    runtime.settings.save({ proactiveEnabled: true });
    runtime.resumeAutomation('enable-focused-test');
    const timer = intervals.find((candidate) => candidate.delayMs === 60000);
    assert.ok(timer, 'lively preference creates the only 60 second proactive timer');
    const intervalsBeforeAppearance = intervals.length;
    const clearedBeforeAppearance = cleared.length;
    runtime.savePetPreferences({ appearance: 'mint' }, { expectedRevision: 1 });
    assert.equal(intervals.length, intervalsBeforeAppearance);
    assert.equal(cleared.length, clearedBeforeAppearance);

    let message = '';
    runtime.xiaonian.chat = async (input) => {
      message = input.message;
      return { ok: true, message: { role: 'assistant', content: 'focused' } };
    };
    timer.callback();
    await tick();
    assert.match(message, /优先回应当前任务/);

    await runtime.emergencyStop('preference-pause-test');
    const intervalsBeforeSave = intervals.length;
    runtime.savePetPreferences({ interactionFrequency: 'quiet' }, { expectedRevision: 2 });
    assert.equal(runtime.autoPilot.status().paused, true);
    assert.equal(intervals.length, intervalsBeforeSave, 'preference save cannot recreate a paused automation timer');
    assert.ok(cleared.includes(timer));
    await runtime.shutdown('preference-runtime-complete');
  });

  test('exposes revision-aware relative CRUD and one-time migration routes', async () => {
    const { runtime } = createTestRuntime();
    const backend = await startBackend({ runtime, port: 0 });
    backends.push(backend);

    const initial = await request(backend, '/api/pet/preferences');
    assert.equal(initial.response.status, 200);
    assert.equal(initial.body.preferences.revision, 0);

    const saved = await request(backend, '/api/pet/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences: { appearance: 'mint' }, expectedRevision: 0 }),
    });
    assert.equal(saved.response.status, 200);
    assert.equal(saved.body.preferences.appearance, 'mint');

    const conflict = await request(backend, '/api/pet/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences: { opacity: 80 }, expectedRevision: 0 }),
    });
    assert.equal(conflict.response.status, 409);
    assert.equal(conflict.body.error.code, 'PET_PREFERENCES_CONFLICT');

    const smuggledSettings = await request(backend, '/api/pet/preferences', {
      method: 'PUT',
      body: JSON.stringify({ preferences: {}, expectedRevision: 1, settings: { enabled: true } }),
    });
    assert.equal(smuggledSettings.response.status, 400);
    assert.equal(smuggledSettings.body.error.code, 'PET_PREFERENCES_FIELD_UNSUPPORTED');

    const migrated = await request(backend, '/api/pet/preferences/migrate', {
      method: 'POST',
      body: JSON.stringify({
        version: BROWSER_PET_MIGRATION_VERSION,
        legacy: { density: 'roomy' },
        expectedRevision: 1,
      }),
    });
    assert.equal(migrated.response.status, 200);
    assert.equal(migrated.body.preferences.browserMigrationVersion, BROWSER_PET_MIGRATION_VERSION);

    const reset = await request(backend, '/api/pet/preferences/reset', {
      method: 'POST',
      body: JSON.stringify({ expectedRevision: 2 }),
    });
    assert.equal(reset.response.status, 200);
    assert.equal(reset.body.preferences.appearance, DEFAULT_PET_PREFERENCES.appearance);
    assert.equal(reset.body.preferences.browserMigrationVersion, BROWSER_PET_MIGRATION_VERSION);
  });
});
