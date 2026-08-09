'use strict';

const PROTOCOL_SCHEME = 'xiaonian';
const ACTIVATION_QUEUE_LIMIT = 8;

const WORKSPACE_SOURCES = Object.freeze(['library', 'ycy', 'dglab']);
const MAIN_NAVIGATION_TARGETS = Object.freeze(Object.fromEntries(
  WORKSPACE_SOURCES.map((source) => [
    `workspace.waveform.${source}`,
    Object.freeze({ view: 'workspace', section: 'waveform', source }),
  ]),
));
const PROTOCOL_TARGETS = Object.freeze(Object.fromEntries(
  WORKSPACE_SOURCES.map((source) => [
    `${PROTOCOL_SCHEME}://open/workspace?source=${source}`,
    MAIN_NAVIGATION_TARGETS[`workspace.waveform.${source}`],
  ]),
));

function normalizeMainNavigationTarget(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const keys = Object.keys(value).sort();
  if (keys.join(',') !== 'section,source,view') return null;
  if (value.view !== 'workspace' || value.section !== 'waveform') return null;
  const target = MAIN_NAVIGATION_TARGETS[`workspace.waveform.${value.source}`];
  return target || null;
}

function parseProtocolActivationUrl(value) {
  if (typeof value !== 'string' || value.length > 512 || value !== value.trim()) return null;
  return PROTOCOL_TARGETS[value] || null;
}

function activationTargetFromArgv(argv) {
  if (!Array.isArray(argv)) return null;
  const protocolArguments = argv.filter((value) => (
    typeof value === 'string' && /^xiaonian:/i.test(value)
  ));
  if (protocolArguments.length !== 1) return null;
  return parseProtocolActivationUrl(protocolArguments[0]);
}

function createActivationQueue(limit = ACTIVATION_QUEUE_LIMIT) {
  const safeLimit = Number.isSafeInteger(limit) && limit > 0 ? limit : ACTIVATION_QUEUE_LIMIT;
  const pending = [];
  return Object.freeze({
    enqueue(value) {
      const target = normalizeMainNavigationTarget(value);
      if (!target) return { accepted: false, dropped: false, size: pending.length };
      const dropped = pending.length >= safeLimit;
      if (dropped) pending.shift();
      pending.push(target);
      return { accepted: true, dropped, size: pending.length };
    },
    drain() {
      return pending.splice(0, pending.length);
    },
    size() {
      return pending.length;
    },
  });
}

module.exports = {
  ACTIVATION_QUEUE_LIMIT,
  MAIN_NAVIGATION_TARGETS,
  PROTOCOL_SCHEME,
  WORKSPACE_SOURCES,
  activationTargetFromArgv,
  createActivationQueue,
  normalizeMainNavigationTarget,
  parseProtocolActivationUrl,
};
