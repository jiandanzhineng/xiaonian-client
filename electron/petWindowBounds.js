'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PET_WINDOW_LIMITS = Object.freeze({
  defaultWidth: 420,
  defaultHeight: 620,
  minWidth: 320,
  minHeight: 360,
  maxWidth: 760,
  maxHeight: 900,
  margin: 24,
  maxDelta: 100000,
});

const RESIZE_EDGES = Object.freeze(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);

function finiteInteger(value) {
  return Number.isFinite(value) ? Math.round(value) : null;
}

function normalizeBounds(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const bounds = {
    x: finiteInteger(value.x),
    y: finiteInteger(value.y),
    width: finiteInteger(value.width),
    height: finiteInteger(value.height),
  };
  return Object.values(bounds).every(Number.isFinite) ? bounds : null;
}

function normalizeWorkArea(value) {
  const area = normalizeBounds(value);
  return area && area.width > 0 && area.height > 0 ? area : null;
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), Math.max(minimum, maximum));
}

function clampPetWindowBounds(value, workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea);
  const source = normalizeBounds(value);
  if (!area || !source) return null;
  const minWidth = Math.min(limits.minWidth, area.width);
  const minHeight = Math.min(limits.minHeight, area.height);
  const width = clamp(source.width, minWidth, Math.min(limits.maxWidth, area.width));
  const height = clamp(source.height, minHeight, Math.min(limits.maxHeight, area.height));
  return {
    x: clamp(source.x, area.x, area.x + area.width - width),
    y: clamp(source.y, area.y, area.y + area.height - height),
    width,
    height,
  };
}

function defaultPetWindowBounds(workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea) || {
    x: 0,
    y: 0,
    width: limits.defaultWidth + limits.margin * 2,
    height: limits.defaultHeight + limits.margin * 2,
  };
  const width = Math.min(limits.defaultWidth, area.width);
  const height = Math.min(limits.defaultHeight, area.height);
  return clampPetWindowBounds({
    x: area.x + area.width - width - limits.margin,
    y: area.y + area.height - height - limits.margin,
    width,
    height,
  }, area, limits);
}

function centerOf(bounds) {
  return {
    x: Math.round(bounds.x + bounds.width / 2),
    y: Math.round(bounds.y + bounds.height / 2),
  };
}

function workAreaForBounds(screen, bounds) {
  const normalized = normalizeBounds(bounds);
  const matching = normalized && screen.getDisplayMatching?.(normalized);
  if (normalizeWorkArea(matching?.workArea)) return normalizeWorkArea(matching.workArea);
  const nearest = normalized && screen.getDisplayNearestPoint?.(centerOf(normalized));
  if (normalizeWorkArea(nearest?.workArea)) return normalizeWorkArea(nearest.workArea);
  return normalizeWorkArea(screen.getPrimaryDisplay?.()?.workArea);
}

function validateInteractionInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (input.kind === 'move') return { kind: 'move', edge: '' };
  if (input.kind !== 'resize' || !RESIZE_EDGES.includes(input.edge)) return null;
  return { kind: 'resize', edge: input.edge };
}

function normalizeDelta(value, limits = PET_WINDOW_LIMITS) {
  const normalized = finiteInteger(value);
  return normalized !== null && Math.abs(normalized) <= limits.maxDelta ? normalized : null;
}

function applyPetWindowInteraction(baseValue, interaction, deltaValue, workArea, limits = PET_WINDOW_LIMITS) {
  const base = normalizeBounds(baseValue);
  const mode = validateInteractionInput(interaction);
  const dx = normalizeDelta(deltaValue?.dx, limits);
  const dy = normalizeDelta(deltaValue?.dy, limits);
  const area = normalizeWorkArea(workArea);
  if (!base || !mode || dx === null || dy === null || !area) return null;

  if (mode.kind === 'move') {
    return clampPetWindowBounds({ ...base, x: base.x + dx, y: base.y + dy }, area, limits);
  }

  const right = base.x + base.width;
  const bottom = base.y + base.height;
  const growsWest = mode.edge.includes('w');
  const growsEast = mode.edge.includes('e');
  const growsNorth = mode.edge.includes('n');
  const growsSouth = mode.edge.includes('s');
  const minWidth = Math.min(limits.minWidth, area.width);
  const minHeight = Math.min(limits.minHeight, area.height);
  let width = base.width;
  let height = base.height;
  let x = base.x;
  let y = base.y;

  if (growsWest) {
    width = clamp(base.width - dx, minWidth, Math.min(limits.maxWidth, right - area.x));
    x = right - width;
  } else if (growsEast) {
    width = clamp(base.width + dx, minWidth, Math.min(limits.maxWidth, area.x + area.width - base.x));
  }
  if (growsNorth) {
    height = clamp(base.height - dy, minHeight, Math.min(limits.maxHeight, bottom - area.y));
    y = bottom - height;
  } else if (growsSouth) {
    height = clamp(base.height + dy, minHeight, Math.min(limits.maxHeight, area.y + area.height - base.y));
  }
  return clampPetWindowBounds({ x, y, width, height }, area, limits);
}

function createPetWindowBoundsStore({ filePath, fsModule = fs } = {}) {
  if (!filePath) throw new TypeError('pet window bounds file path is required');
  const target = path.resolve(filePath);

  function read() {
    try {
      const stat = fsModule.lstatSync(target);
      if (stat.isSymbolicLink() || !stat.isFile() || stat.size > 4096) return null;
      const payload = JSON.parse(fsModule.readFileSync(target, 'utf8'));
      if (payload?.version !== 1) return null;
      return normalizeBounds(payload.petWindow);
    } catch (_) {
      return null;
    }
  }

  function write(bounds) {
    const normalized = normalizeBounds(bounds);
    if (!normalized) throw new TypeError('valid pet window bounds are required');
    fsModule.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    try {
      if (fsModule.lstatSync(target).isSymbolicLink()) throw new Error('pet window state file must not be a symbolic link');
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
    const temporary = `${target}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`;
    let descriptor;
    try {
      descriptor = fsModule.openSync(temporary, 'wx', 0o600);
      fsModule.writeFileSync(descriptor, `${JSON.stringify({ version: 1, petWindow: normalized }, null, 2)}\n`, 'utf8');
      fsModule.fsyncSync?.(descriptor);
      fsModule.closeSync(descriptor);
      descriptor = undefined;
      fsModule.renameSync(temporary, target);
      if (process.platform !== 'win32') fsModule.chmodSync?.(target, 0o600);
      return { ...normalized };
    } finally {
      if (descriptor !== undefined) fsModule.closeSync(descriptor);
      try { fsModule.unlinkSync(temporary); } catch (_) {}
    }
  }

  return Object.freeze({ read, write });
}

module.exports = {
  PET_WINDOW_LIMITS,
  RESIZE_EDGES,
  applyPetWindowInteraction,
  clampPetWindowBounds,
  createPetWindowBoundsStore,
  defaultPetWindowBounds,
  normalizeBounds,
  validateInteractionInput,
  workAreaForBounds,
};
