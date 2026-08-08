'use strict';

const { XiaoNianError } = require('../errors');

const PET_PREFERENCE_SCHEMA_VERSION = 1;
const BROWSER_PET_MIGRATION_VERSION = 1;
const FREQUENCY_SECONDS = Object.freeze({ quiet: 300, balanced: 120, lively: 60 });
const BEHAVIOR_GUIDANCE = Object.freeze({
  gentle: '保持温和、克制并尊重当前节奏；信息不足时先聊天或询问，不要臆测。',
  playful: '保持轻快、有回应感但不过度打扰；用简短变化维持自然互动。',
  focused: '优先回应当前任务和明确状态，减少无关展开，用简短下一步帮助用户继续。',
});
const DEFAULT_PET_PREFERENCES = Object.freeze({
  schemaVersion: PET_PREFERENCE_SCHEMA_VERSION,
  revision: 0,
  browserMigrationVersion: 0,
  appearance: 'classic',
  motion: 'system',
  size: 'medium',
  density: 'compact',
  dock: 'free',
  opacity: 94,
  interactionFrequency: 'balanced',
  behaviorMode: 'gentle',
  performanceTier: 'balanced',
  position: null,
});

const PREFERENCE_FIELDS = new Set([
  'appearance',
  'motion',
  'size',
  'density',
  'dock',
  'opacity',
  'interactionFrequency',
  'behaviorMode',
  'performanceTier',
  'position',
]);
const RECORD_FIELDS = new Set([
  'schemaVersion',
  'revision',
  'browserMigrationVersion',
  ...PREFERENCE_FIELDS,
]);
const LEGACY_FIELDS = new Set(['density', 'opacity', 'position']);
const PROTOTYPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function error(code, message, status = 400, details) {
  return new XiaoNianError(code, message, status, details);
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertObject(value, label = '桌宠偏好') {
  if (!isPlainObject(value)) throw error('PET_PREFERENCES_INVALID', `${label}必须是普通对象`);
}

function assertFields(value, allowed) {
  assertObject(value);
  for (const key of Object.keys(value)) {
    if (PROTOTYPE_KEYS.has(key)) {
      throw error('PET_PREFERENCES_PROTOTYPE_KEY_REJECTED', '桌宠偏好包含不允许的结构字段');
    }
    if (!allowed.has(key)) {
      throw error('PET_PREFERENCES_FIELD_UNSUPPORTED', '桌宠偏好包含不支持的字段', 400, { fields: [key] });
    }
  }
}

function enumValue(value, allowed, field) {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw error('PET_PREFERENCES_INVALID', `${field} 不是支持的选项`);
  }
  return value;
}

function boundedInteger(value, min, max, field) {
  if (typeof value === 'boolean' || value === null || value === '' || !Number.isFinite(Number(value))) {
    throw error('PET_PREFERENCES_INVALID', `${field} 必须是有限数字`);
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw error('PET_PREFERENCES_INVALID', `${field} 超出允许范围`);
  }
  return number;
}

function positionValue(value) {
  if (value === null) return null;
  assertFields(value, new Set(['x', 'y']));
  if (!Object.hasOwn(value, 'x') || !Object.hasOwn(value, 'y')) {
    throw error('PET_PREFERENCES_INVALID', 'position 需要 x 和 y');
  }
  return {
    x: boundedInteger(value.x, 0, 10000, 'position.x'),
    y: boundedInteger(value.y, 0, 10000, 'position.y'),
  };
}

function normalizePatch(input) {
  assertFields(input, PREFERENCE_FIELDS);
  const patch = {};
  if (Object.hasOwn(input, 'appearance')) patch.appearance = enumValue(input.appearance, ['classic', 'blush', 'mint'], 'appearance');
  if (Object.hasOwn(input, 'motion')) patch.motion = enumValue(input.motion, ['system', 'soft', 'still'], 'motion');
  if (Object.hasOwn(input, 'size')) patch.size = enumValue(input.size, ['small', 'medium', 'large'], 'size');
  if (Object.hasOwn(input, 'density')) patch.density = enumValue(input.density, ['compact', 'roomy'], 'density');
  if (Object.hasOwn(input, 'dock')) patch.dock = enumValue(input.dock, ['free', 'left', 'right'], 'dock');
  if (Object.hasOwn(input, 'opacity')) patch.opacity = boundedInteger(input.opacity, 72, 100, 'opacity');
  if (Object.hasOwn(input, 'interactionFrequency')) {
    patch.interactionFrequency = enumValue(input.interactionFrequency, Object.keys(FREQUENCY_SECONDS), 'interactionFrequency');
  }
  if (Object.hasOwn(input, 'behaviorMode')) patch.behaviorMode = enumValue(input.behaviorMode, Object.keys(BEHAVIOR_GUIDANCE), 'behaviorMode');
  if (Object.hasOwn(input, 'performanceTier')) {
    patch.performanceTier = enumValue(input.performanceTier, ['efficient', 'balanced', 'quality'], 'performanceTier');
  }
  if (Object.hasOwn(input, 'position')) patch.position = positionValue(input.position);
  return patch;
}

function mapLegacyInterval(value) {
  if (typeof value === 'boolean' || !Number.isFinite(Number(value))) return DEFAULT_PET_PREFERENCES.interactionFrequency;
  const seconds = Math.min(3600, Math.max(30, Number(value)));
  return Object.entries(FREQUENCY_SECONDS)
    .sort((left, right) => Math.abs(left[1] - seconds) - Math.abs(right[1] - seconds))[0][0];
}

function normalizeStored(value, legacySettings = {}) {
  if (value === null || value === undefined) {
    return {
      ...DEFAULT_PET_PREFERENCES,
      interactionFrequency: mapLegacyInterval(legacySettings?.proactiveIntervalSeconds),
    };
  }
  try {
    assertFields(value, RECORD_FIELDS);
    if (value.schemaVersion !== PET_PREFERENCE_SCHEMA_VERSION) throw new Error('unsupported schema');
    const editable = Object.fromEntries(Object.entries(value).filter(([key]) => PREFERENCE_FIELDS.has(key)));
    const patch = normalizePatch(editable);
    return {
      ...DEFAULT_PET_PREFERENCES,
      ...patch,
      schemaVersion: PET_PREFERENCE_SCHEMA_VERSION,
      revision: boundedInteger(value.revision, 0, Number.MAX_SAFE_INTEGER, 'revision'),
      browserMigrationVersion: boundedInteger(
        value.browserMigrationVersion,
        0,
        BROWSER_PET_MIGRATION_VERSION,
        'browserMigrationVersion',
      ),
    };
  } catch (_) {
    return { ...DEFAULT_PET_PREFERENCES };
  }
}

class PetPreferencesService {
  constructor(store, { legacySettings } = {}) {
    if (!store || typeof store.read !== 'function' || typeof store.write !== 'function') {
      throw new TypeError('PetPreferencesService requires a store');
    }
    this.store = store;
    const stored = store.read('pet-preferences', null);
    this.preferences = normalizeStored(stored, legacySettings);
    if ((stored === null || stored === undefined) && Object.hasOwn(legacySettings || {}, 'proactiveIntervalSeconds')) {
      this.store.write('pet-preferences', clone(this.preferences));
    }
  }

  get() {
    return clone({
      ...this.preferences,
      interactionIntervalSeconds: FREQUENCY_SECONDS[this.preferences.interactionFrequency],
    });
  }

  assertRevision(expectedRevision) {
    const expected = boundedInteger(expectedRevision, 0, Number.MAX_SAFE_INTEGER, 'expectedRevision');
    if (expected !== this.preferences.revision) {
      throw error('PET_PREFERENCES_CONFLICT', '桌宠设置已在别处更新，请重新加载', 409, {
        expectedRevision: expected,
        currentRevision: this.preferences.revision,
      });
    }
  }

  persist(next) {
    const persisted = clone(next);
    this.store.write('pet-preferences', persisted);
    this.preferences = persisted;
    return this.get();
  }

  save(patch = {}, { expectedRevision } = {}) {
    this.assertRevision(expectedRevision);
    const normalized = normalizePatch(patch);
    return this.persist({
      ...this.preferences,
      ...normalized,
      revision: this.preferences.revision + 1,
    });
  }

  migrateBrowser({ version, expectedRevision, legacy } = {}) {
    this.assertRevision(expectedRevision);
    if (version !== BROWSER_PET_MIGRATION_VERSION) {
      throw error('PET_PREFERENCES_MIGRATION_UNSUPPORTED', '不支持该桌宠设置迁移版本');
    }
    if (this.preferences.browserMigrationVersion >= version) {
      return { ok: true, migrated: false, preferences: this.get() };
    }
    assertFields(legacy || {}, LEGACY_FIELDS);
    const normalized = normalizePatch(legacy || {});
    const preferences = this.persist({
      ...this.preferences,
      ...normalized,
      browserMigrationVersion: version,
      revision: this.preferences.revision + 1,
    });
    return { ok: true, migrated: true, preferences };
  }

  reset({ expectedRevision } = {}) {
    this.assertRevision(expectedRevision);
    return this.persist({
      ...DEFAULT_PET_PREFERENCES,
      browserMigrationVersion: this.preferences.browserMigrationVersion,
      revision: this.preferences.revision + 1,
    });
  }

  behaviorGuidance() {
    return BEHAVIOR_GUIDANCE[this.preferences.behaviorMode];
  }
}

module.exports = {
  BROWSER_PET_MIGRATION_VERSION,
  DEFAULT_PET_PREFERENCES,
  FREQUENCY_SECONDS,
  PET_PREFERENCE_SCHEMA_VERSION,
  PetPreferencesService,
};
