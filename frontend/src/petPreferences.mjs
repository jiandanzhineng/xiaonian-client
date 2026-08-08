export const BROWSER_PET_MIGRATION_VERSION = 1;
export const DEFAULT_PET_PREFERENCES = Object.freeze({
  schemaVersion: 1,
  revision: 0,
  browserMigrationVersion: 0,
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
});

const LEGACY_KEYS = Object.freeze([
  'xiaonian-pet-density',
  'xiaonian-pet-opacity',
  'xiaonian-pet-position',
]);
const FREQUENCY_SECONDS = Object.freeze({ quiet: 300, balanced: 120, lively: 60 });

function stored(storage, key) {
  try { return storage?.getItem?.(key); } catch (_) { return null; }
}

function enumValue(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

function integer(value, min, max, fallback) {
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

function positionValue(value) {
  if (value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  if (Object.keys(value).some((key) => !['x', 'y'].includes(key))) return null;
  if (!Number.isInteger(value.x) || !Number.isInteger(value.y)) return null;
  if (value.x < 0 || value.x > 10000 || value.y < 0 || value.y > 10000) return null;
  return { x: value.x, y: value.y };
}

export function normalizePetPreferences(value = {}) {
  const frequency = enumValue(value.interactionFrequency, ['quiet', 'balanced', 'lively'], DEFAULT_PET_PREFERENCES.interactionFrequency);
  return {
    schemaVersion: 1,
    revision: integer(value.revision, 0, Number.MAX_SAFE_INTEGER, 0),
    browserMigrationVersion: integer(value.browserMigrationVersion, 0, BROWSER_PET_MIGRATION_VERSION, 0),
    appearance: enumValue(value.appearance, ['classic', 'blush', 'mint'], DEFAULT_PET_PREFERENCES.appearance),
    motion: enumValue(value.motion, ['system', 'soft', 'still'], DEFAULT_PET_PREFERENCES.motion),
    size: enumValue(value.size, ['small', 'medium', 'large'], DEFAULT_PET_PREFERENCES.size),
    density: enumValue(value.density, ['compact', 'roomy'], DEFAULT_PET_PREFERENCES.density),
    dock: enumValue(value.dock, ['free', 'left', 'right'], DEFAULT_PET_PREFERENCES.dock),
    opacity: integer(value.opacity, 72, 100, DEFAULT_PET_PREFERENCES.opacity),
    interactionFrequency: frequency,
    interactionIntervalSeconds: FREQUENCY_SECONDS[frequency],
    behaviorMode: enumValue(value.behaviorMode, ['gentle', 'playful', 'focused'], DEFAULT_PET_PREFERENCES.behaviorMode),
    performanceTier: enumValue(value.performanceTier, ['efficient', 'balanced', 'quality'], DEFAULT_PET_PREFERENCES.performanceTier),
    position: positionValue(value.position),
  };
}

export function readLegacyPetPreferences(storage) {
  const legacy = {};
  const density = stored(storage, LEGACY_KEYS[0]);
  if (['compact', 'roomy'].includes(density)) legacy.density = density;
  const opacity = Number(stored(storage, LEGACY_KEYS[1]));
  if (Number.isInteger(opacity) && opacity >= 72 && opacity <= 100) legacy.opacity = opacity;
  try {
    const position = positionValue(JSON.parse(stored(storage, LEGACY_KEYS[2]) || 'null'));
    if (position) legacy.position = position;
  } catch (_) {}
  return legacy;
}

export function clearLegacyPetPreferences(storage) {
  for (const key of LEGACY_KEYS) {
    try { storage?.removeItem?.(key); } catch (_) {}
  }
}
