import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, XiaoNianApi } from '../../frontend/src/api/client.mjs';
import {
  BROWSER_PET_MIGRATION_VERSION,
  clearLegacyPetPreferences,
  readLegacyPetPreferences,
} from '../../frontend/src/petPreferences.mjs';
import { createXiaoNianRuntime } from '../../frontend/src/runtime.mjs';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((onResolve, onReject) => { resolve = onResolve; reject = onReject; });
  return { promise, resolve, reject };
}

function memoryStorage(entries = {}) {
  const values = new Map(Object.entries(entries));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    values,
  };
}

function preferences(patch = {}) {
  return {
    schemaVersion: 1,
    revision: 0,
    browserMigrationVersion: 1,
    appearance: 'classic',
    motion: 'system',
    size: 'medium',
    density: 'compact',
    dock: 'free',
    opacity: 94,
    interactionFrequency: 'balanced',
    interactionIntervalSeconds: 120,
    behaviorMode: 'gentle',
    performanceTier: 'balanced',
    position: null,
    ...patch,
  };
}

test('reads only bounded legacy pet values and clears them explicitly', () => {
  const storage = memoryStorage({
    'xiaonian-pet-density': 'roomy',
    'xiaonian-pet-opacity': '88',
    'xiaonian-pet-position': '{"x":24,"y":36}',
    'xiaonian-device': 'must-remain',
  });
  assert.deepEqual(readLegacyPetPreferences(storage), {
    density: 'roomy',
    opacity: 88,
    position: { x: 24, y: 36 },
  });
  clearLegacyPetPreferences(storage);
  assert.equal(storage.getItem('xiaonian-pet-density'), null);
  assert.equal(storage.getItem('xiaonian-pet-opacity'), null);
  assert.equal(storage.getItem('xiaonian-pet-position'), null);
  assert.equal(storage.getItem('xiaonian-device'), 'must-remain');

  const hostile = memoryStorage({
    'xiaonian-pet-density': 'ultra',
    'xiaonian-pet-opacity': 'NaN',
    'xiaonian-pet-position': '{"x":-1,"y":999999,"token":"no"}',
  });
  assert.deepEqual(readLegacyPetPreferences(hostile), {});
});

test('uses only relative pet-preference routes with explicit revisions', async () => {
  const calls = [];
  const client = new XiaoNianApi({
    fetchImpl: async (url, options = {}) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ ok: true, preferences: preferences() }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  await client.petPreferences();
  await client.savePetPreferences({ preferences: { opacity: 90 }, expectedRevision: 0 });
  await client.migratePetPreferences({ version: 1, legacy: {}, expectedRevision: 1 });
  await client.resetPetPreferences({ expectedRevision: 2 });
  assert.deepEqual(calls.map(({ url }) => url), [
    '/api/pet/preferences',
    '/api/pet/preferences',
    '/api/pet/preferences/migrate',
    '/api/pet/preferences/reset',
  ]);
  assert.deepEqual(JSON.parse(calls[1].options.body), { preferences: { opacity: 90 }, expectedRevision: 0 });
});

test('migrates local values once and clears them only after backend confirmation', async () => {
  const storage = memoryStorage({
    'xiaonian-pet-density': 'roomy',
    'xiaonian-pet-opacity': '86',
    'xiaonian-pet-position': '{"x":40,"y":60}',
  });
  const calls = [];
  const api = {
    async petPreferences() { return { ok: true, preferences: preferences({ browserMigrationVersion: 0 }) }; },
    async migratePetPreferences(input) {
      calls.push(input);
      return { ok: true, preferences: preferences({ revision: 1, density: 'roomy', opacity: 86, position: { x: 40, y: 60 } }) };
    },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage });
  const loaded = await runtime.loadPetPreferences();
  assert.equal(loaded.revision, 1);
  assert.deepEqual(calls, [{
    version: BROWSER_PET_MIGRATION_VERSION,
    expectedRevision: 0,
    legacy: { density: 'roomy', opacity: 86, position: { x: 40, y: 60 } },
  }]);
  assert.equal(storage.getItem('xiaonian-pet-density'), null);
  assert.equal(runtime.state.petPreferencesLoaded, true);
  runtime.dispose();
});

test('keeps legacy inputs after migration failure and exposes recovery state', async () => {
  const storage = memoryStorage({ 'xiaonian-pet-opacity': '82' });
  const api = {
    async petPreferences() { return { ok: true, preferences: preferences({ browserMigrationVersion: 0 }) }; },
    async migratePetPreferences() { throw new Error('偏好迁移失败'); },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage });
  assert.equal(await runtime.loadPetPreferences(), null);
  assert.equal(storage.getItem('xiaonian-pet-opacity'), '82');
  assert.equal(runtime.state.petPreferencesLoaded, false);
  assert.equal(runtime.state.petPreferencesError, '偏好迁移失败');
  runtime.dispose();
});

test('recovers a concurrent first-load migration conflict from backend authority', async () => {
  const storage = memoryStorage({ 'xiaonian-pet-opacity': '82' });
  let reads = 0;
  const api = {
    async petPreferences() {
      reads += 1;
      return { ok: true, preferences: preferences(reads === 1
        ? { browserMigrationVersion: 0 }
        : { revision: 1, browserMigrationVersion: 1, opacity: 88 }) };
    },
    async migratePetPreferences() {
      throw new ApiError('设置已在别处更新', { code: 'PET_PREFERENCES_CONFLICT', status: 409 });
    },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage });
  const loaded = await runtime.loadPetPreferences();
  assert.equal(reads, 2);
  assert.equal(loaded.revision, 1);
  assert.equal(loaded.opacity, 88);
  assert.equal(runtime.state.petPreferencesLoaded, true);
  assert.equal(runtime.state.petPreferencesError, '');
  assert.equal(storage.getItem('xiaonian-pet-opacity'), '82');
  runtime.dispose();
});

test('serializes preference saves and reconciles conflicts without stale UI state', async () => {
  const first = deferred();
  const second = deferred();
  const calls = [];
  let reads = 0;
  const api = {
    async petPreferences() {
      reads += 1;
      return { ok: true, preferences: preferences({ revision: reads === 1 ? 0 : 4, opacity: reads === 1 ? 94 : 80 }) };
    },
    savePetPreferences(input) {
      calls.push(input);
      return calls.length === 1 ? first.promise : second.promise;
    },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage: null });
  await runtime.loadPetPreferences();
  const saveOne = runtime.savePetPreferences({ appearance: 'mint' });
  const saveTwo = runtime.savePetPreferences({ opacity: 88 });
  assert.equal(calls.length, 1);
  first.resolve({ ok: true, preferences: preferences({ revision: 1, appearance: 'mint' }) });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 2);
  assert.equal(calls[1].expectedRevision, 1);
  second.resolve({ ok: true, preferences: preferences({ revision: 2, appearance: 'mint', opacity: 88 }) });
  await Promise.all([saveOne, saveTwo]);
  assert.equal(runtime.state.petPreferences.revision, 2);
  assert.equal(runtime.state.petPreferences.opacity, 88);

  api.savePetPreferences = async () => { throw new ApiError('设置已在别处更新', { code: 'PET_PREFERENCES_CONFLICT', status: 409 }); };
  assert.equal(await runtime.savePetPreferences({ opacity: 90 }), null);
  assert.equal(runtime.state.petPreferences.revision, 4);
  assert.equal(runtime.state.petPreferences.opacity, 80);
  assert.equal(runtime.state.petPreferencesBusy, false);
  assert.match(runtime.state.petPreferencesError, /设置已在别处更新/);
  runtime.dispose();
});

test('serializes save and reset mutations in invocation order with current revisions', async () => {
  const saveResponse = deferred();
  const resetResponse = deferred();
  const calls = [];
  const api = {
    async petPreferences() { return { ok: true, preferences: preferences() }; },
    savePetPreferences(input) {
      calls.push({ operation: 'save', input });
      return saveResponse.promise;
    },
    resetPetPreferences(input) {
      calls.push({ operation: 'reset', input });
      return resetResponse.promise;
    },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage: null });
  await runtime.loadPetPreferences();

  const save = runtime.savePetPreferences({ appearance: 'mint' });
  const reset = runtime.resetPetPreferences();
  assert.deepEqual(calls.map(({ operation }) => operation), ['save']);
  saveResponse.resolve({ ok: true, preferences: preferences({ revision: 1, appearance: 'mint' }) });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls.map(({ operation }) => operation), ['save', 'reset']);
  assert.equal(calls[1].input.expectedRevision, 1);
  resetResponse.resolve({ ok: true, preferences: preferences({ revision: 2 }) });
  await Promise.all([save, reset]);
  assert.equal(runtime.state.petPreferences.revision, 2);
  assert.equal(runtime.state.petPreferences.appearance, 'classic');
  runtime.dispose();

  const resetFirstResponse = deferred();
  const reverseCalls = [];
  const reverseApi = {
    async petPreferences() { return { ok: true, preferences: preferences() }; },
    resetPetPreferences(input) {
      reverseCalls.push({ operation: 'reset', input });
      return resetFirstResponse.promise;
    },
    async savePetPreferences(input) {
      reverseCalls.push({ operation: 'save', input });
      return { ok: true, preferences: preferences({ revision: 2, opacity: 88 }) };
    },
  };
  const reverseRuntime = createXiaoNianRuntime({ api: reverseApi, windowRef: {}, storage: null });
  await reverseRuntime.loadPetPreferences();
  const resetFirst = reverseRuntime.resetPetPreferences();
  const saveSecond = reverseRuntime.savePetPreferences({ opacity: 88 });
  assert.deepEqual(reverseCalls.map(({ operation }) => operation), ['reset']);
  resetFirstResponse.resolve({ ok: true, preferences: preferences({ revision: 1 }) });
  await Promise.all([resetFirst, saveSecond]);
  assert.deepEqual(reverseCalls.map(({ operation }) => operation), ['reset', 'save']);
  assert.equal(reverseCalls[1].input.expectedRevision, 1);
  assert.equal(reverseRuntime.state.petPreferences.revision, 2);
  assert.equal(reverseRuntime.state.petPreferences.opacity, 88);
  reverseRuntime.dispose();
});

test('reloads backend authority after a reset revision conflict', async () => {
  let reads = 0;
  const api = {
    async petPreferences() {
      reads += 1;
      return { ok: true, preferences: preferences(reads === 1
        ? { revision: 2, appearance: 'mint' }
        : { revision: 3, appearance: 'blush' }) };
    },
    async resetPetPreferences() {
      throw new ApiError('设置已在别处更新', { code: 'PET_PREFERENCES_CONFLICT', status: 409 });
    },
  };
  const runtime = createXiaoNianRuntime({ api, windowRef: {}, storage: null });
  await runtime.loadPetPreferences({ migrateLegacy: false });
  assert.equal(await runtime.resetPetPreferences(), null);
  assert.equal(reads, 2);
  assert.equal(runtime.state.petPreferences.revision, 3);
  assert.equal(runtime.state.petPreferences.appearance, 'blush');
  assert.equal(runtime.state.petPreferencesBusy, false);
  assert.match(runtime.state.petPreferencesError, /设置已在别处更新/);
  runtime.dispose();
});
