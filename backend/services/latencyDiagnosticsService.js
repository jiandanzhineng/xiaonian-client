'use strict';

const DEFAULT_MAX_SAMPLES = 512;
const MAX_DURATION_MS = 600_000;

function finiteDuration(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.min(MAX_DURATION_MS, Math.round(number * 1000) / 1000);
}

function cleanPart(value, fallback = 'unknown') {
  const text = String(value || fallback)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/[^a-zA-Z0-9._:/ -]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return (text || fallback).slice(0, 120);
}

function normalizeRoute(route = '') {
  const path = String(route || '/').split('?')[0] || '/';
  const parts = path.split('/').filter(Boolean).map((part) => {
    const decoded = decodeURIComponentSafe(part);
    if (/^\d+$/.test(decoded)) return ':num';
    if (/^[a-f0-9]{8,}$/i.test(decoded)) return ':id';
    if (decoded.length > 40) return ':id';
    return cleanPart(decoded, 'segment');
  });
  return `/${parts.join('/')}`.replace(/\/+/g, '/') || '/';
}

function decodeURIComponentSafe(value) {
  try {
    return decodeURIComponent(value);
  } catch (_) {
    return value;
  }
}

function percentile(sorted, ratio) {
  if (!sorted.length) return 0;
  const index = Math.max(0, Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1));
  return sorted[index];
}

function summarizeRows(name, rows) {
  const sorted = rows.map((row) => row.durationMs).sort((left, right) => left - right);
  return {
    name,
    count: sorted.length,
    p50Ms: percentile(sorted, 0.50),
    p95Ms: percentile(sorted, 0.95),
    p99Ms: percentile(sorted, 0.99),
    maxMs: sorted[sorted.length - 1] || 0,
    recent: rows.slice(-5).map((row) => ({
      at: row.at,
      durationMs: row.durationMs,
      status: row.status,
      ok: row.ok,
      code: row.code,
    })),
  };
}

class LatencyDiagnosticsService {
  constructor({ now = () => Date.now(), maxSamples = DEFAULT_MAX_SAMPLES } = {}) {
    this.now = now;
    this.maxSamples = Math.max(1, Math.min(10_000, Math.round(Number(maxSamples) || DEFAULT_MAX_SAMPLES)));
    this.samples = [];
  }

  mark() {
    return Number(this.now());
  }

  elapsed(mark) {
    return finiteDuration(Number(this.now()) - Number(mark)) ?? 0;
  }

  label(entry = {}) {
    const kind = cleanPart(entry.kind || 'custom');
    if (kind === 'http') {
      return `http:${cleanPart(String(entry.method || 'GET').toUpperCase())} ${normalizeRoute(entry.route)}`;
    }
    const stage = cleanPart(entry.stage || entry.name || 'unknown');
    return `${kind}:${stage}`;
  }

  record(entry = {}) {
    const durationMs = finiteDuration(entry.durationMs);
    if (durationMs === null) return null;
    const sample = {
      at: new Date(this.now()).toISOString(),
      name: this.label(entry),
      kind: cleanPart(entry.kind || 'custom'),
      durationMs,
      ok: entry.ok === undefined ? undefined : entry.ok === true,
      status: Number.isFinite(Number(entry.statusCode)) ? Math.round(Number(entry.statusCode)) : undefined,
      statusClass: Number.isFinite(Number(entry.statusCode)) ? `${Math.floor(Number(entry.statusCode) / 100)}xx` : undefined,
      capability: entry.capability ? cleanPart(entry.capability) : undefined,
      source: entry.source ? cleanPart(entry.source) : undefined,
      code: entry.code ? cleanPart(entry.code) : undefined,
    };
    this.samples.push(sample);
    if (this.samples.length > this.maxSamples) {
      this.samples = this.samples.slice(-this.maxSamples);
    }
    return { ...sample };
  }

  recordHttp({ method, route, statusCode, durationMs } = {}) {
    return this.record({
      kind: 'http',
      method,
      route,
      statusCode,
      durationMs,
      ok: Number(statusCode) < 500,
    });
  }

  summary({ recentLimit = 20 } = {}) {
    const groups = new Map();
    for (const sample of this.samples) {
      const rows = groups.get(sample.name) || [];
      rows.push(sample);
      groups.set(sample.name, rows);
    }
    const summaries = [...groups.entries()]
      .map(([name, rows]) => summarizeRows(name, rows))
      .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name));
    const limit = Math.max(1, Math.min(100, Math.round(Number(recentLimit) || 20)));
    return {
      ok: true,
      generatedAt: new Date(this.now()).toISOString(),
      sampleCount: this.samples.length,
      maxSamples: this.maxSamples,
      summaries,
      recent: this.samples.slice(-limit).reverse().map((sample) => ({ ...sample })),
    };
  }

  reset() {
    this.samples = [];
    return { ok: true };
  }
}

module.exports = {
  LatencyDiagnosticsService,
  normalizeRoute,
};
