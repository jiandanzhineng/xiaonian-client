'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PET_WINDOW_LIMITS = Object.freeze({
  defaultMode: 'compact',
  defaultOrbDiameter: 72,
  minOrbDiameter: 56,
  maxOrbDiameter: 128,
  defaultCardWidth: 380,
  defaultCardHeight: 560,
  minCardWidth: 320,
  minCardHeight: 360,
  maxCardWidth: 760,
  maxCardHeight: 900,
  hitPadding: 8,
  margin: 24,
  maxDelta: 100000,
});

const RESIZE_EDGES = Object.freeze(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
const LAYOUT_MODES = Object.freeze(['compact', 'expanded']);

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

function normalizePoint(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const point = { x: finiteInteger(value.x), y: finiteInteger(value.y) };
  return Object.values(point).every(Number.isFinite) ? point : null;
}

function normalizeSize(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const size = { width: finiteInteger(value.width), height: finiteInteger(value.height) };
  return Object.values(size).every(Number.isFinite) ? size : null;
}

function normalizeWorkArea(value) {
  const area = normalizeBounds(value);
  return area && area.width > 0 && area.height > 0 ? area : null;
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), Math.max(minimum, maximum));
}

function cardLimits(area, limits = PET_WINDOW_LIMITS) {
  return {
    minWidth: Math.min(limits.minCardWidth, area.width),
    minHeight: Math.min(limits.minCardHeight, area.height),
    maxWidth: Math.min(limits.maxCardWidth, area.width),
    maxHeight: Math.min(limits.maxCardHeight, area.height),
  };
}

function clampOrbDiameter(value, area, limits = PET_WINDOW_LIMITS) {
  const maximum = Math.min(limits.maxOrbDiameter, area.width, area.height);
  const minimum = Math.min(limits.minOrbDiameter, maximum);
  return clamp(finiteInteger(value) ?? limits.defaultOrbDiameter, minimum, maximum);
}

function normalizePetWindowLayout(value, limits = PET_WINDOW_LIMITS) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const mode = LAYOUT_MODES.includes(value.mode) ? value.mode : limits.defaultMode;
  const orbAnchor = normalizePoint(value.orbAnchor);
  const rawDiameter = finiteInteger(value.orbDiameter);
  const cardSize = normalizeSize(value.cardSize);
  if (!orbAnchor || rawDiameter === null || !cardSize) return null;
  return {
    mode,
    orbAnchor,
    orbDiameter: rawDiameter,
    cardSize,
  };
}

function defaultPetWindowLayout(workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea) || {
    x: 0,
    y: 0,
    width: limits.defaultCardWidth + limits.margin * 2,
    height: limits.defaultCardHeight + limits.defaultOrbDiameter + limits.margin * 2,
  };
  const orbDiameter = clampOrbDiameter(limits.defaultOrbDiameter, area, limits);
  const sizes = cardLimits(area, limits);
  return {
    mode: limits.defaultMode,
    orbAnchor: {
      x: area.x + area.width - orbDiameter - limits.margin,
      y: area.y + area.height - orbDiameter - limits.margin,
    },
    orbDiameter,
    cardSize: {
      width: clamp(limits.defaultCardWidth, sizes.minWidth, sizes.maxWidth),
      height: clamp(limits.defaultCardHeight, sizes.minHeight, sizes.maxHeight),
    },
  };
}

function clampPetWindowLayout(value, workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea);
  const source = normalizePetWindowLayout(value, limits);
  if (!area || !source) return null;
  const orbDiameter = clampOrbDiameter(source.orbDiameter, area, limits);
  const sizes = cardLimits(area, limits);
  const cardSize = {
    width: clamp(source.cardSize.width, sizes.minWidth, sizes.maxWidth),
    height: clamp(source.cardSize.height, sizes.minHeight, sizes.maxHeight),
  };
  return {
    mode: source.mode,
    orbAnchor: {
      x: clamp(source.orbAnchor.x, area.x, area.x + area.width - orbDiameter),
      y: clamp(source.orbAnchor.y, area.y, area.y + area.height - orbDiameter),
    },
    orbDiameter,
    cardSize,
  };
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

function workAreaForLayout(screen, layout, limits = PET_WINDOW_LIMITS) {
  const source = normalizePetWindowLayout(layout, limits);
  if (!source) return normalizeWorkArea(screen.getPrimaryDisplay?.()?.workArea);
  const probe = {
    x: source.orbAnchor.x,
    y: source.orbAnchor.y,
    width: source.orbDiameter,
    height: source.orbDiameter,
  };
  return workAreaForBounds(screen, probe);
}

function chooseExpandedPlacement(layout, workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea);
  const source = normalizePetWindowLayout(layout, limits);
  if (!area || !source) return null;
  const orbCenter = {
    x: source.orbAnchor.x + source.orbDiameter / 2,
    y: source.orbAnchor.y + source.orbDiameter / 2,
  };
  return {
    horizontal: orbCenter.x < area.x + area.width / 2 ? 'start' : 'end',
    vertical: orbCenter.y < area.y + area.height / 2 ? 'top' : 'bottom',
  };
}

function visibleCardBounds(layout, workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea);
  const source = clampPetWindowLayout(layout, area, limits);
  if (!area || !source) return null;
  const placement = chooseExpandedPlacement(source, area, limits);
  let x = placement.horizontal === 'start'
    ? source.orbAnchor.x
    : source.orbAnchor.x + source.orbDiameter - source.cardSize.width;
  let y = placement.vertical === 'top'
    ? source.orbAnchor.y
    : source.orbAnchor.y + source.orbDiameter - source.cardSize.height;
  x = clamp(x, area.x, area.x + area.width - source.cardSize.width);
  y = clamp(y, area.y, area.y + area.height - source.cardSize.height);
  return { x, y, width: source.cardSize.width, height: source.cardSize.height };
}

function boundsFromPetWindowLayout(layout, workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea);
  const source = clampPetWindowLayout(layout, area, limits);
  if (!area || !source) return null;
  const pad = limits.hitPadding;
  if (source.mode === 'compact') {
    return {
      x: source.orbAnchor.x - pad,
      y: source.orbAnchor.y - pad,
      width: source.orbDiameter + pad * 2,
      height: source.orbDiameter + pad * 2,
    };
  }
  const card = visibleCardBounds(source, area, limits);
  return {
    x: card.x - pad,
    y: card.y - pad,
    width: card.width + pad * 2,
    height: card.height + pad * 2,
  };
}

function petWindowLayoutView(layout, workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea);
  const source = clampPetWindowLayout(layout, area, limits);
  const bounds = source && boundsFromPetWindowLayout(source, area, limits);
  if (!area || !source || !bounds) return null;
  const placement = source.mode === 'expanded'
    ? chooseExpandedPlacement(source, area, limits)
    : { horizontal: 'start', vertical: 'top' };
  return {
    mode: source.mode,
    orbAnchor: { ...source.orbAnchor },
    orbDiameter: source.orbDiameter,
    cardSize: { ...source.cardSize },
    hitPadding: limits.hitPadding,
    windowBounds: { ...bounds },
    orbOffset: {
      x: source.orbAnchor.x - bounds.x,
      y: source.orbAnchor.y - bounds.y,
    },
    placement,
  };
}

function validateInteractionInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  if (input.kind === 'move') return { kind: 'move', edge: '' };
  if ((input.kind === 'resize-card' || input.kind === 'resize') && RESIZE_EDGES.includes(input.edge)) {
    return { kind: 'resize-card', edge: input.edge };
  }
  if (input.kind === 'resize-orb') return { kind: 'resize-orb', edge: RESIZE_EDGES.includes(input.edge) ? input.edge : 'se' };
  return null;
}

function normalizeDelta(value, limits = PET_WINDOW_LIMITS) {
  const normalized = finiteInteger(value);
  return normalized !== null && Math.abs(normalized) <= limits.maxDelta ? normalized : null;
}

function resizeCardSize(base, interaction, dx, dy, workArea, limits = PET_WINDOW_LIMITS) {
  const sizes = cardLimits(workArea, limits);
  const growsWest = interaction.edge.includes('w');
  const growsEast = interaction.edge.includes('e');
  const growsNorth = interaction.edge.includes('n');
  const growsSouth = interaction.edge.includes('s');
  return {
    width: clamp(
      base.cardSize.width + (growsEast ? dx : 0) - (growsWest ? dx : 0),
      sizes.minWidth,
      sizes.maxWidth,
    ),
    height: clamp(
      base.cardSize.height + (growsSouth ? dy : 0) - (growsNorth ? dy : 0),
      sizes.minHeight,
      sizes.maxHeight,
    ),
  };
}

function resizeOrb(base, interaction, dx, dy, workArea, limits = PET_WINDOW_LIMITS) {
  const right = base.orbAnchor.x + base.orbDiameter;
  const bottom = base.orbAnchor.y + base.orbDiameter;
  const growsWest = interaction.edge.includes('w');
  const growsEast = interaction.edge.includes('e');
  const growsNorth = interaction.edge.includes('n');
  const growsSouth = interaction.edge.includes('s');
  const horizontal = growsEast ? dx : growsWest ? -dx : 0;
  const vertical = growsSouth ? dy : growsNorth ? -dy : 0;
  const dominant = Math.abs(horizontal) >= Math.abs(vertical) ? horizontal : vertical;
  const orbDiameter = clampOrbDiameter(base.orbDiameter + dominant, workArea, limits);
  return {
    orbDiameter,
    orbAnchor: {
      x: growsWest ? right - orbDiameter : base.orbAnchor.x,
      y: growsNorth ? bottom - orbDiameter : base.orbAnchor.y,
    },
  };
}

function applyPetWindowInteraction(baseValue, interactionValue, deltaValue, workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea);
  const base = clampPetWindowLayout(baseValue, area, limits);
  const interaction = validateInteractionInput(interactionValue);
  const dx = normalizeDelta(deltaValue?.dx, limits);
  const dy = normalizeDelta(deltaValue?.dy, limits);
  if (!area || !base || !interaction || dx === null || dy === null) return null;

  let next = { ...base, orbAnchor: { ...base.orbAnchor }, cardSize: { ...base.cardSize } };
  if (interaction.kind === 'move') {
    next.orbAnchor = { x: base.orbAnchor.x + dx, y: base.orbAnchor.y + dy };
  } else if (interaction.kind === 'resize-card') {
    next.mode = 'expanded';
    next.cardSize = resizeCardSize(base, interaction, dx, dy, area, limits);
  } else if (interaction.kind === 'resize-orb') {
    const resized = resizeOrb(base, interaction, dx, dy, area, limits);
    next.orbDiameter = resized.orbDiameter;
    next.orbAnchor = resized.orbAnchor;
  }
  return clampPetWindowLayout(next, area, limits);
}

function layoutFromLegacyBounds(boundsValue, workArea, limits = PET_WINDOW_LIMITS) {
  const area = normalizeWorkArea(workArea);
  const bounds = normalizeBounds(boundsValue);
  if (!area || !bounds) return null;
  const defaults = defaultPetWindowLayout(area, limits);
  const orbDiameter = defaults.orbDiameter;
  return clampPetWindowLayout({
    mode: 'compact',
    orbAnchor: {
      x: bounds.x + Math.max(limits.hitPadding, bounds.width - orbDiameter - limits.hitPadding),
      y: bounds.y + Math.max(limits.hitPadding, bounds.height - orbDiameter - limits.hitPadding),
    },
    orbDiameter,
    cardSize: defaults.cardSize,
  }, area, limits);
}

function createPetWindowBoundsStore({ filePath, fsModule = fs } = {}) {
  if (!filePath) throw new TypeError('pet window bounds file path is required');
  const target = path.resolve(filePath);

  function read(workArea) {
    try {
      const stat = fsModule.lstatSync(target);
      if (stat.isSymbolicLink() || !stat.isFile() || stat.size > 4096) return null;
      const payload = JSON.parse(fsModule.readFileSync(target, 'utf8'));
      if (payload?.version === 2) return normalizePetWindowLayout(payload.petWindow);
      if (payload?.version === 1) return layoutFromLegacyBounds(payload.petWindow, workArea);
      return null;
    } catch (_) {
      return null;
    }
  }

  function write(layout) {
    const normalized = normalizePetWindowLayout(layout);
    if (!normalized) throw new TypeError('valid pet window layout is required');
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
      fsModule.writeFileSync(descriptor, `${JSON.stringify({ version: 2, petWindow: normalized }, null, 2)}\n`, 'utf8');
      fsModule.fsyncSync?.(descriptor);
      fsModule.closeSync(descriptor);
      descriptor = undefined;
      fsModule.renameSync(temporary, target);
      if (process.platform !== 'win32') fsModule.chmodSync?.(target, 0o600);
      return {
        ...normalized,
        orbAnchor: { ...normalized.orbAnchor },
        cardSize: { ...normalized.cardSize },
      };
    } finally {
      if (descriptor !== undefined) fsModule.closeSync(descriptor);
      try { fsModule.unlinkSync(temporary); } catch (_) {}
    }
  }

  return Object.freeze({ read, write });
}

module.exports = {
  LAYOUT_MODES,
  PET_WINDOW_LIMITS,
  RESIZE_EDGES,
  applyPetWindowInteraction,
  boundsFromPetWindowLayout,
  clampPetWindowLayout,
  createPetWindowBoundsStore,
  defaultPetWindowLayout,
  normalizeBounds,
  normalizePetWindowLayout,
  petWindowLayoutView,
  validateInteractionInput,
  visibleCardBounds,
  workAreaForBounds,
  workAreaForLayout,
};
