'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');
const {
  assertProjectInputSafe,
  normalizeWaveformProject,
} = require('./waveformProjectSchema');

const COMPILED_SCENE_VERSION = 'xiaonian.compiled-scene.v1';
const MAX_COMPILED_ACTIONS = 8192;
const MAX_SCENE_ACTIONS = 16384;
const BINDING_FIELDS = new Set(['role', 'profileId', 'latencyCompensationMs', 'allowLossyEnvelope']);

const TARGET_PROFILES = Object.freeze({
  'dglab.coyote.v3': Object.freeze({
    id: 'dglab.coyote.v3', brand: 'DG-Lab', deviceFamily: 'electrical', protocol: 'v3', channels: ['A', 'B'],
    electrical: Object.freeze({ frequencyHz: [10, 240], amplitudePercent: [0, 100], pulseWidth: 'unsupported' }),
    source: 'official-public-protocol-facts',
  }),
  'dglab.coyote.v4': Object.freeze({
    id: 'dglab.coyote.v4', brand: 'DG-Lab', deviceFamily: 'electrical', protocol: 'v4', channels: ['A', 'B'],
    electrical: Object.freeze({ frequencyHz: [10, 240], amplitudePercent: [0, 100], pulseWidth: 'unsupported' }),
    source: 'official-public-protocol-facts',
  }),
  'ycy.ems.v1': Object.freeze({
    id: 'ycy.ems.v1', brand: 'YCY/Yokonex', deviceFamily: 'electrical', protocol: 'YSKJ_EMS_BLE v1.6', channels: ['A', 'B'],
    electrical: Object.freeze({ frequencyHz: [1, 100], pulseWidthUs: [0, 100], strength: [0, 276], cadenceMs: 100, packetMode: 'per-channel-custom' }),
    source: 'official-manufacturer-protocol-facts',
  }),
  'ycy.ems.v2': Object.freeze({
    id: 'ycy.ems.v2', brand: 'YCY/Yokonex', deviceFamily: 'electrical', protocol: 'YSKJ_EMS_BLE v2.0', channels: ['A', 'B'],
    electrical: Object.freeze({ frequencyHz: [1, 100], pulseWidthUs: [0, 100], strength: [0, 276], cadenceMs: 100, packetMode: 'dual-channel-realtime', maxFrequencyPairs: 100 }),
    source: 'official-manufacturer-protocol-facts',
  }),
  'cunzhi01.first-party': Object.freeze({
    id: 'cunzhi01.first-party', brand: 'CUNZHI01', deviceFamily: 'hybrid', protocol: 'first-party-capability-contract', channels: ['E', 'M'],
    electrical: Object.freeze({ envelopeOnly: true, carrierFrequency: 'unproven', pulseWidth: 'unproven', calibration: 'required' }),
    source: 'first-party-user-authorized-registry-facts',
  }),
  'ycy.cup.v1': Object.freeze({
    id: 'ycy.cup.v1', brand: 'YCY/Yokonex', deviceFamily: 'cup', protocol: 'YSKJ_TOY_BLE v1.1', channels: ['A', 'B', 'C'],
    actuators: Object.freeze(['vibration.speed', 'vibration.mode']), speedLevel: [0, 20], modeCount: 'device-reported',
    source: 'official-manufacturer-protocol-facts',
  }),
  'ycy.enema.v1': Object.freeze({
    id: 'ycy.enema.v1', brand: 'YCY/Yokonex', deviceFamily: 'enema', protocol: 'TDL_YISKJ-003 v1.0', channels: [],
    actuators: Object.freeze(['pump.peristaltic', 'pump.extraction']), durationSeconds: [0, 65535], pressureReportMs: 200,
    source: 'official-manufacturer-protocol-facts-no-credential-material',
  }),
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function diagnostic(code, severity, message, details = {}, lossy = false) {
  return { code, severity, message, details, lossy };
}

function stableId(prefix, value) {
  return `${prefix}-${crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 14)}`;
}

function assertKnownFields(input, allowed, code, path) {
  const unknown = Object.keys(input || {}).filter((key) => !allowed.has(key));
  if (unknown.length) throw new XiaoNianError(code, `${path} contains unsupported fields`, 400, { path, fields: unknown });
}

function integer(value, field, min, max, fallback) {
  const raw = value ?? fallback;
  const number = Number(raw);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new XiaoNianError('WAVEFORM_BINDING_NUMBER_INVALID', `${field} must be an integer from ${min} to ${max}`, 400, { field, value });
  }
  return number;
}

function normalizeBindings(input) {
  assertProjectInputSafe(input, 'compileOptions');
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('WAVEFORM_COMPILE_OPTIONS_INVALID', 'Compile options must be an object', 400);
  }
  assertKnownFields(input, new Set(['bindings']), 'WAVEFORM_COMPILE_OPTION_UNSUPPORTED', 'compileOptions');
  if (!Array.isArray(input.bindings) || input.bindings.length === 0 || input.bindings.length > 32) {
    throw new XiaoNianError('WAVEFORM_BINDINGS_INVALID', 'Compile options require 1 to 32 bindings', 400);
  }
  const seen = new Set();
  return input.bindings.map((binding, index) => {
    const path = `compileOptions.bindings[${index}]`;
    if (!binding || typeof binding !== 'object' || Array.isArray(binding)) {
      throw new XiaoNianError('WAVEFORM_BINDING_INVALID', `${path} must be an object`, 400, { path });
    }
    assertKnownFields(binding, BINDING_FIELDS, 'WAVEFORM_BINDING_FIELD_UNSUPPORTED', path);
    const role = String(binding.role || '').trim();
    const profileId = String(binding.profileId || '').trim();
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(role)) {
      throw new XiaoNianError('WAVEFORM_BINDING_ROLE_INVALID', `${path}.role is invalid`, 400, { role });
    }
    if (!TARGET_PROFILES[profileId]) {
      throw new XiaoNianError('WAVEFORM_TARGET_PROFILE_UNSUPPORTED', `${path}.profileId is unsupported`, 400, { profileId });
    }
    const key = `${role}\u0000${profileId}`;
    if (seen.has(key)) throw new XiaoNianError('WAVEFORM_BINDING_DUPLICATE', 'Compile options contain a duplicate role/profile binding', 400, { role, profileId });
    seen.add(key);
    return {
      id: stableId('binding', { role, profileId }),
      role,
      profileId,
      latencyCompensationMs: integer(binding.latencyCompensationMs, `${path}.latencyCompensationMs`, 0, 2000, 0),
      allowLossyEnvelope: binding.allowLossyEnvelope === true,
    };
  });
}

function compileAction(binding, ordinal, input) {
  const logicalAtMs = input.logicalAtMs;
  return {
    id: `${binding.id}:${String(ordinal).padStart(5, '0')}`,
    logicalAtMs,
    scheduledAtMs: Math.max(0, logicalAtMs - binding.latencyCompensationMs),
    capability: input.capability,
    action: input.action,
    ...(input.channel ? { channel: input.channel } : {}),
    input: input.input || {},
    dispatch: input.dispatch || 'plan-only-no-device-write',
  };
}

function sortActions(actions) {
  return actions.sort((left, right) => (
    left.scheduledAtMs - right.scheduledAtMs
    || left.logicalAtMs - right.logicalAtMs
    || left.id.localeCompare(right.id)
  ));
}

function expandedElectricalPoints(track) {
  const points = [];
  for (const clip of track.clips) {
    for (let loop = 0; loop < clip.loopCount; loop += 1) {
      const loopStart = clip.startMs + (loop * clip.durationMs);
      clip.frames.forEach((frame, index) => {
        const nextAt = clip.frames[index + 1]?.atMs ?? clip.durationMs;
        points.push({
          ...frame,
          atMs: loopStart + frame.atMs,
          durationMs: nextAt - frame.atMs,
          clipId: clip.id,
          loop,
        });
      });
      points.push({
        atMs: loopStart + clip.durationMs,
        durationMs: 0,
        amplitudePercent: 0,
        frequencyHz: clip.frames.at(-1).frequencyHz,
        periodMs: clip.frames.at(-1).periodMs,
        pulseWidthUs: clip.frames.at(-1).pulseWidthUs,
        dutyCyclePercent: clip.frames.at(-1).dutyCyclePercent,
        clipId: clip.id,
        loop,
        stop: true,
      });
    }
  }
  return points.sort((left, right) => left.atMs - right.atMs || left.clipId.localeCompare(right.clipId));
}

function overlappingElectricalClips(tracks) {
  for (const channel of [...new Set(tracks.map((track) => track.channel))]) {
    const intervals = tracks.filter((track) => track.channel === channel).flatMap((track) => track.clips.map((clip) => ({
      start: clip.startMs,
      end: clip.startMs + (clip.durationMs * clip.loopCount),
      trackId: track.id,
    }))).sort((left, right) => left.start - right.start || left.end - right.end);
    for (let index = 1; index < intervals.length; index += 1) {
      if (intervals[index].start < intervals[index - 1].end) return { channel, left: intervals[index - 1], right: intervals[index] };
    }
  }
  return null;
}

function compileDglab(binding, profile, tracks, project) {
  const diagnostics = [];
  const actions = [];
  let ordinal = 0;
  const overlap = overlappingElectricalClips(tracks);
  if (overlap) diagnostics.push(diagnostic('ELECTRICAL_CLIP_OVERLAP', 'error', 'Two electrical clips overlap on one target channel', overlap));
  for (const track of tracks) {
    if (track.kind !== 'electrical') {
      diagnostics.push(diagnostic('TARGET_TRACK_KIND_UNSUPPORTED', 'error', 'DG-Lab electrical profiles accept only electrical tracks', { trackId: track.id, kind: track.kind }));
      continue;
    }
    if (!profile.channels.includes(track.channel)) {
      diagnostics.push(diagnostic('TARGET_CHANNEL_UNSUPPORTED', 'error', 'DG-Lab target does not support this channel', { trackId: track.id, channel: track.channel, supported: profile.channels }));
      continue;
    }
    for (const clip of track.clips) {
      const invalidFrequency = clip.frames.find((frame) => frame.frequencyHz < profile.electrical.frequencyHz[0] || frame.frequencyHz > profile.electrical.frequencyHz[1]);
      if (invalidFrequency) {
        diagnostics.push(diagnostic('TARGET_FREQUENCY_OUT_OF_RANGE', 'error', 'A frame frequency is outside the DG-Lab target range', { trackId: track.id, clipId: clip.id, value: invalidFrequency.frequencyHz, range: profile.electrical.frequencyHz }));
        continue;
      }
      if (clip.frames.some((frame) => frame.pulseWidthUs !== null)) {
        diagnostics.push(diagnostic('TARGET_PULSE_WIDTH_OMITTED', 'warning', 'DG-Lab pulse frames do not preserve explicit pulse-width input', { trackId: track.id, clipId: clip.id, lostField: 'pulseWidthUs' }, true));
      }
      if (clip.frames.some((frame) => frame.phaseDegrees !== 0)) {
        diagnostics.push(diagnostic('TARGET_PHASE_OMITTED', 'warning', 'DG-Lab pulse frames do not preserve explicit phase input', { trackId: track.id, clipId: clip.id, lostField: 'phaseDegrees' }, true));
      }
      for (let loop = 0; loop < clip.loopCount; loop += 1) {
        const logicalAtMs = clip.startMs + (loop * clip.durationMs);
        actions.push(compileAction(binding, ordinal++, {
          logicalAtMs,
          capability: 'dglab.pulse.sequence',
          action: 'append',
          channel: track.channel,
          input: {
            protocolVersion: profile.protocol,
            durationMs: clip.durationMs,
            frames: clip.frames.map((frame) => ({
              atMs: frame.atMs,
              frequencyHz: frame.frequencyHz,
              intensityPercent: frame.amplitudePercent,
              periodMs: frame.periodMs,
            })),
          },
        }));
        actions.push(compileAction(binding, ordinal++, {
          logicalAtMs: logicalAtMs + clip.durationMs,
          capability: 'dglab.clear',
          action: 'stop',
          channel: track.channel,
          input: { channel: track.channel },
        }));
      }
    }
  }
  return { actions, diagnostics, stopActions: profile.channels.map((channel) => ({ capability: 'dglab.clear', action: 'stop', channel, input: { channel } })) };
}

function ycyStrength(amplitudePercent) {
  if (amplitudePercent <= 0) return 0;
  return Math.max(1, Math.round((amplitudePercent / 100) * 276));
}

function sampledYcyEvents(track, cadenceMs, diagnostics) {
  const rows = [];
  for (const clip of track.clips) {
    const hasSubCadenceDetail = clip.frames.some((frame, index) => index > 0 && (
      frame.atMs - clip.frames[index - 1].atMs < cadenceMs || frame.atMs % cadenceMs !== 0
    ));
    if (hasSubCadenceDetail) diagnostics.push(diagnostic(
      'YCY_CADENCE_QUANTIZED',
      'warning',
      'Source detail is resampled to the official YCY realtime cadence',
      { trackId: track.id, clipId: clip.id, cadenceMs },
      true,
    ));
    for (let loop = 0; loop < clip.loopCount; loop += 1) {
      const loopStart = clip.startMs + (loop * clip.durationMs);
      let frameIndex = 0;
      for (let localAtMs = 0; localAtMs < clip.durationMs; localAtMs += cadenceMs) {
        while (clip.frames[frameIndex + 1] && clip.frames[frameIndex + 1].atMs <= localAtMs) frameIndex += 1;
        rows.push({ atMs: loopStart + localAtMs, channel: track.channel, frame: clip.frames[frameIndex] });
      }
      rows.push({ atMs: loopStart + clip.durationMs, channel: track.channel, frame: { ...clip.frames.at(-1), amplitudePercent: 0 } });
    }
  }
  return rows;
}

function compileYcyEms(binding, profile, tracks) {
  const diagnostics = [];
  const actions = [];
  let ordinal = 0;
  const overlap = overlappingElectricalClips(tracks.filter((track) => track.kind === 'electrical'));
  if (overlap) diagnostics.push(diagnostic('ELECTRICAL_CLIP_OVERLAP', 'error', 'Two electrical clips overlap on one target channel', overlap));
  const events = [];
  for (const track of tracks) {
    if (track.kind !== 'electrical') {
      diagnostics.push(diagnostic('TARGET_TRACK_KIND_UNSUPPORTED', 'error', 'YCY EMS profiles accept only electrical tracks', { trackId: track.id, kind: track.kind }));
      continue;
    }
    if (!profile.channels.includes(track.channel)) {
      diagnostics.push(diagnostic('TARGET_CHANNEL_UNSUPPORTED', 'error', 'YCY EMS target does not support this channel', { trackId: track.id, channel: track.channel, supported: profile.channels }));
      continue;
    }
    const frames = track.clips.flatMap((clip) => clip.frames);
    const invalidFrequency = frames.find((frame) => frame.frequencyHz < profile.electrical.frequencyHz[0] || frame.frequencyHz > profile.electrical.frequencyHz[1]);
    const invalidPulseWidth = frames.find((frame) => (frame.pulseWidthUs ?? 0) < profile.electrical.pulseWidthUs[0] || (frame.pulseWidthUs ?? 0) > profile.electrical.pulseWidthUs[1]);
    if (invalidFrequency) diagnostics.push(diagnostic('TARGET_FREQUENCY_OUT_OF_RANGE', 'error', 'A frame frequency is outside the YCY EMS range', { trackId: track.id, value: invalidFrequency.frequencyHz, range: profile.electrical.frequencyHz }));
    if (invalidPulseWidth) diagnostics.push(diagnostic('TARGET_PULSE_WIDTH_OUT_OF_RANGE', 'error', 'A frame pulse width is outside the YCY EMS range', { trackId: track.id, value: invalidPulseWidth.pulseWidthUs, range: profile.electrical.pulseWidthUs }));
    if (frames.some((frame) => frame.phaseDegrees !== 0)) diagnostics.push(diagnostic('TARGET_PHASE_OMITTED', 'warning', 'YCY EMS realtime packets do not preserve explicit phase input', { trackId: track.id, lostField: 'phaseDegrees' }, true));
    if (!invalidFrequency && !invalidPulseWidth) events.push(...sampledYcyEvents(track, profile.electrical.cadenceMs, diagnostics));
  }
  events.sort((left, right) => left.atMs - right.atMs || left.channel.localeCompare(right.channel));
  if (profile.electrical.packetMode === 'dual-channel-realtime') {
    const state = { A: null, B: null };
    for (let index = 0; index < events.length;) {
      const atMs = events[index].atMs;
      while (events[index] && events[index].atMs === atMs) {
        state[events[index].channel] = events[index].frame;
        index += 1;
      }
      const channels = Object.fromEntries(profile.channels.map((channel) => {
        const frame = state[channel];
        return [channel, frame ? {
          strength: ycyStrength(frame.amplitudePercent),
          frequencyHz: frame.frequencyHz,
          pulseWidthUs: frame.pulseWidthUs ?? 0,
        } : { strength: 0, frequencyHz: 1, pulseWidthUs: 0 }];
      }));
      actions.push(compileAction(binding, ordinal++, {
        logicalAtMs: atMs,
        capability: 'ycy.ems.realtime',
        action: 'set',
        input: { channels },
      }));
    }
  } else {
    for (const event of events) {
      actions.push(compileAction(binding, ordinal++, {
        logicalAtMs: event.atMs,
        capability: 'ycy.ems.custom',
        action: event.frame.amplitudePercent > 0 ? 'set' : 'stop',
        channel: event.channel,
        input: event.frame.amplitudePercent > 0 ? {
          channel: event.channel,
          strength: ycyStrength(event.frame.amplitudePercent),
          frequencyHz: event.frame.frequencyHz,
          pulseWidthUs: event.frame.pulseWidthUs ?? 0,
        } : { channel: event.channel },
      }));
    }
  }
  return {
    actions,
    diagnostics,
    stopActions: profile.channels.map((channel) => ({ capability: 'ycy.ems', action: 'stop', channel, input: { channel } })),
  };
}

function compileCunzhiElectrical(binding, profile, tracks) {
  const diagnostics = [];
  if (!binding.allowLossyEnvelope) {
    diagnostics.push(diagnostic(
      'CUNZHI01_CARRIER_SEMANTICS_UNPROVEN',
      'error',
      'CUNZHI01 carrier frequency and pulse-width control are unproven; electrical compilation is blocked',
      { requiredOption: 'allowLossyEnvelope', lostFields: ['frequencyHz', 'pulseWidthUs', 'phase'] },
    ));
    return { actions: [], diagnostics, stopActions: [{ capability: 'shock', action: 'stop', channel: 'E', input: {} }] };
  }
  diagnostics.push(diagnostic(
    'CUNZHI01_ENVELOPE_ONLY',
    'warning',
    'CUNZHI01 preview preserves only the amplitude envelope and requires target calibration',
    { lostFields: ['frequencyHz', 'pulseWidthUs', 'phase'], calibration: 'required' },
    true,
  ));
  const actions = [];
  let ordinal = 0;
  for (const track of tracks) {
    if (track.kind !== 'electrical') {
      diagnostics.push(diagnostic('TARGET_TRACK_KIND_UNSUPPORTED', 'error', 'CUNZHI01 envelope compilation accepts electrical tracks only in this role', { trackId: track.id, kind: track.kind }));
      continue;
    }
    for (const point of expandedElectricalPoints(track)) {
      actions.push(compileAction(binding, ordinal++, {
        logicalAtMs: point.atMs,
        capability: 'shock.envelope-preview',
        action: point.amplitudePercent > 0 ? 'start' : 'stop',
        channel: 'E',
        input: point.amplitudePercent > 0 ? { intensityPercent: point.amplitudePercent, durationMs: point.durationMs, calibrationRequired: true } : {},
        dispatch: 'blocked-requires-calibration-and-confirmation',
      }));
    }
  }
  return { actions, diagnostics, stopActions: [{ capability: 'shock', action: 'stop', channel: 'E', input: {} }] };
}

function eventDuration(track, index, projectDurationMs) {
  const event = track.events[index];
  return event.durationMs ?? Math.max(1, (track.events[index + 1]?.atMs ?? projectDurationMs) - event.atMs);
}

function compileYcyCup(binding, profile, tracks, project) {
  const diagnostics = [];
  const actions = [];
  let ordinal = 0;
  const speedEvents = [];
  for (const track of tracks) {
    if (track.kind !== 'actuator' || !profile.actuators.includes(track.actuator)) {
      diagnostics.push(diagnostic('TARGET_TRACK_KIND_UNSUPPORTED', 'error', 'YCY cup target accepts vibration speed or fixed-mode tracks', { trackId: track.id, kind: track.kind, actuator: track.actuator }));
      continue;
    }
    if (!profile.channels.includes(track.channel)) {
      diagnostics.push(diagnostic('TARGET_CHANNEL_UNSUPPORTED', 'error', 'YCY cup target does not support this motor channel', { trackId: track.id, channel: track.channel }));
      continue;
    }
    track.events.forEach((event, index) => {
      if (track.actuator === 'vibration.speed') {
        speedEvents.push({ atMs: event.atMs, channel: track.channel, level: Math.round((event.valuePercent / 100) * 20) });
        if (event.durationMs) speedEvents.push({ atMs: event.atMs + event.durationMs, channel: track.channel, level: 0 });
      } else {
        if (event.modeIndex > 0) diagnostics.push(diagnostic('YCY_CUP_MODE_COUNT_PREFLIGHT_REQUIRED', 'warning', 'Fixed mode index must be checked against the connected product information before execution', { trackId: track.id, channel: track.channel, modeIndex: event.modeIndex }));
        actions.push(compileAction(binding, ordinal++, {
          logicalAtMs: event.atMs,
          capability: 'ycy.cup.fixed-mode',
          action: event.modeIndex > 0 ? 'set' : 'stop',
          channel: track.channel,
          input: { channels: [track.channel], modeIndex: event.modeIndex },
        }));
      }
    });
  }
  speedEvents.sort((left, right) => left.atMs - right.atMs || left.channel.localeCompare(right.channel));
  const motorState = { A: 0, B: 0, C: 0 };
  for (let index = 0; index < speedEvents.length;) {
    const atMs = speedEvents[index].atMs;
    while (speedEvents[index] && speedEvents[index].atMs === atMs) {
      motorState[speedEvents[index].channel] = speedEvents[index].level;
      index += 1;
    }
    actions.push(compileAction(binding, ordinal++, {
      logicalAtMs: atMs,
      capability: 'ycy.cup.speed',
      action: 'set',
      input: { motors: { ...motorState } },
    }));
  }
  actions.push(compileAction(binding, ordinal++, {
    logicalAtMs: project.durationMs,
    capability: 'ycy.cup.speed',
    action: 'stop',
    input: { motors: { A: 0, B: 0, C: 0 } },
  }));
  return {
    actions,
    diagnostics,
    stopActions: [
      { capability: 'ycy.cup.speed', action: 'stop', input: { motors: { A: 0, B: 0, C: 0 } } },
      { capability: 'ycy.cup.fixed-mode', action: 'stop', input: { channels: ['A', 'B', 'C'], modeIndex: 0 } },
    ],
  };
}

function compileYcyEnema(binding, profile, tracks, project) {
  const diagnostics = [];
  const actions = [];
  let ordinal = 0;
  for (const track of tracks) {
    if (track.kind !== 'actuator' || !profile.actuators.includes(track.actuator)) {
      diagnostics.push(diagnostic('TARGET_TRACK_KIND_UNSUPPORTED', 'error', 'YCY enema target accepts only typed pump tracks', { trackId: track.id, kind: track.kind, actuator: track.actuator }));
      continue;
    }
    track.events.forEach((event, index) => {
      const durationMs = eventDuration(track, index, project.durationMs);
      const durationSeconds = event.state === 'stop' ? 0 : Math.ceil(durationMs / 1000);
      if (durationMs % 1000 !== 0 && event.state !== 'stop') diagnostics.push(diagnostic(
        'YCY_ENEMA_DURATION_ROUNDED',
        'warning',
        'Pump transport duration uses whole seconds; the scene clock retains the exact local stop time',
        { trackId: track.id, atMs: event.atMs, durationMs, durationSeconds },
        true,
      ));
      actions.push(compileAction(binding, ordinal++, {
        logicalAtMs: event.atMs,
        capability: `ycy.enema.${track.actuator === 'pump.peristaltic' ? 'peristaltic' : 'extraction'}`,
        action: event.state === 'stop' ? 'stop' : 'start',
        input: { state: event.state, durationSeconds },
      }));
      if (event.state !== 'stop') actions.push(compileAction(binding, ordinal++, {
        logicalAtMs: Math.min(project.durationMs, event.atMs + durationMs),
        capability: `ycy.enema.${track.actuator === 'pump.peristaltic' ? 'peristaltic' : 'extraction'}`,
        action: 'stop',
        input: { state: 'stop', durationSeconds: 0 },
      }));
    });
  }
  return {
    actions,
    diagnostics,
    stopActions: [{ capability: 'ycy.enema.all-pumps', action: 'stop', input: { state: 'stop' } }],
  };
}

function compileCunzhiActuator(binding, tracks, project) {
  const diagnostics = [];
  const actions = [];
  let ordinal = 0;
  for (const track of tracks) {
    if (track.kind !== 'actuator' || track.actuator !== 'generic.strength') {
      diagnostics.push(diagnostic('TARGET_TRACK_KIND_UNSUPPORTED', 'error', 'CUNZHI01 actuator role accepts only generic strength tracks', { trackId: track.id, kind: track.kind, actuator: track.actuator }));
      continue;
    }
    diagnostics.push(diagnostic('CUNZHI01_STRENGTH_CALIBRATION_REQUIRED', 'warning', 'Generic strength percentage requires the current target capability range before execution', { trackId: track.id }, true));
    track.events.forEach((event, index) => {
      const durationMs = eventDuration(track, index, project.durationMs);
      actions.push(compileAction(binding, ordinal++, {
        logicalAtMs: event.atMs,
        capability: 'strength.relative-preview',
        action: event.valuePercent > 0 ? 'set' : 'stop',
        channel: 'M',
        input: event.valuePercent > 0 ? { valuePercent: event.valuePercent, durationMs, calibrationRequired: true } : {},
        dispatch: 'blocked-requires-target-range-and-confirmation',
      }));
    });
  }
  return { actions, diagnostics, stopActions: [{ capability: 'strength', action: 'stop', channel: 'M', input: {} }] };
}

function compileBinding(binding, profile, tracks, project) {
  let result;
  if (profile.deviceFamily === 'electrical' && profile.brand === 'DG-Lab') result = compileDglab(binding, profile, tracks, project);
  else if (profile.deviceFamily === 'electrical') result = compileYcyEms(binding, profile, tracks, project);
  else if (profile.deviceFamily === 'cup') result = compileYcyCup(binding, profile, tracks, project);
  else if (profile.deviceFamily === 'enema') result = compileYcyEnema(binding, profile, tracks, project);
  else if (tracks.every((track) => track.kind === 'electrical')) result = compileCunzhiElectrical(binding, profile, tracks, project);
  else result = compileCunzhiActuator(binding, tracks, project);

  const hasError = result.diagnostics.some((item) => item.severity === 'error');
  const hasLoss = result.diagnostics.some((item) => item.lossy === true);
  const actions = hasError ? [] : sortActions(result.actions);
  if (actions.length > MAX_COMPILED_ACTIONS) {
    return {
      ...result,
      actions: [],
      diagnostics: [...result.diagnostics, diagnostic('COMPILED_ACTION_LIMIT_EXCEEDED', 'error', 'Target plan contains too many actions', { actionCount: actions.length, max: MAX_COMPILED_ACTIONS })],
      fidelity: 'blocked',
    };
  }
  return { ...result, actions, fidelity: hasError ? 'blocked' : hasLoss ? 'degraded' : 'full' };
}

function createVirtualTargetFixture(profileId) {
  const profile = TARGET_PROFILES[profileId];
  if (!profile) throw new XiaoNianError('WAVEFORM_TARGET_PROFILE_UNSUPPORTED', 'Virtual fixture profile is unsupported', 400, { profileId });
  let state;
  if (profile.deviceFamily === 'electrical') {
    state = { channels: Object.fromEntries(profile.channels.map((channel) => [channel, { active: false, amplitude: 0 }])) };
  } else if (profile.deviceFamily === 'cup') {
    state = { motors: { A: 0, B: 0, C: 0 }, modes: { A: 0, B: 0, C: 0 } };
  } else if (profile.deviceFamily === 'enema') {
    state = { peristaltic: 'stop', extraction: 'stop', pressureA: 0, pressureB: 0 };
  } else {
    state = { channels: { E: 0, M: 0 }, sphincterPressure: 0, tiptoePressure: 0 };
  }
  return {
    kind: 'virtual-waveform-target-fixture',
    profile: clone(profile),
    state,
    outputFree: true,
    readback: 'simulated-zero-only',
    transport: null,
  };
}

class WaveformProjectCompiler {
  profiles() {
    return Object.values(TARGET_PROFILES).map(clone);
  }

  normalize(input) {
    return normalizeWaveformProject(input);
  }

  compile(input, compileOptions) {
    const project = normalizeWaveformProject(input);
    const bindings = normalizeBindings(compileOptions);
    const diagnostics = [];
    const targets = bindings.map((binding) => {
      const profile = TARGET_PROFILES[binding.profileId];
      const tracks = project.tracks.filter((track) => track.role === binding.role);
      if (tracks.length === 0) {
        const missing = diagnostic('WAVEFORM_BINDING_ROLE_UNUSED', 'error', 'Binding role does not match a project track', { role: binding.role, profileId: binding.profileId });
        return {
          id: binding.id,
          role: binding.role,
          profile: clone(profile),
          fidelity: 'blocked',
          diagnostics: [missing],
          actions: [],
          stopActions: [],
          latencyCompensationMs: binding.latencyCompensationMs,
          executionReady: false,
        };
      }
      const compiled = compileBinding(binding, profile, tracks, project);
      return {
        id: binding.id,
        role: binding.role,
        profile: clone(profile),
        fidelity: compiled.fidelity,
        diagnostics: compiled.diagnostics,
        actions: compiled.actions,
        stopActions: compiled.stopActions,
        latencyCompensationMs: binding.latencyCompensationMs,
        executionReady: false,
      };
    });
    const boundRoles = new Set(bindings.map((binding) => binding.role));
    for (const track of project.tracks) {
      if (track.required && !boundRoles.has(track.role)) diagnostics.push(diagnostic(
        'WAVEFORM_REQUIRED_ROLE_UNBOUND',
        'error',
        'A required project role has no target binding',
        { role: track.role, trackId: track.id },
      ));
    }
    const targetDiagnostics = targets.flatMap((target) => target.diagnostics.map((item) => ({ ...item, bindingId: target.id, role: target.role })));
    const allDiagnostics = [...diagnostics, ...targetDiagnostics];
    const hasError = allDiagnostics.some((item) => item.severity === 'error');
    const hasLoss = allDiagnostics.some((item) => item.lossy === true);
    let totalActions = targets.reduce((count, target) => count + target.actions.length, 0);
    if (totalActions > MAX_SCENE_ACTIONS) {
      allDiagnostics.push(diagnostic('COMPILED_SCENE_ACTION_LIMIT_EXCEEDED', 'error', 'Compiled scene contains too many actions across all bindings', { actionCount: totalActions, max: MAX_SCENE_ACTIONS }));
      for (const target of targets) target.actions = [];
      totalActions = 0;
    }
    const status = allDiagnostics.some((item) => item.severity === 'error') ? 'blocked' : hasLoss ? 'degraded' : 'full';
    const planSeed = {
      projectId: project.id,
      bindings: bindings.map(({ role, profileId, latencyCompensationMs, allowLossyEnvelope }) => ({ role, profileId, latencyCompensationMs, allowLossyEnvelope })),
    };
    return {
      version: COMPILED_SCENE_VERSION,
      id: stableId('compiled-scene', planSeed),
      project,
      status,
      targets,
      diagnostics: allDiagnostics,
      totalActions,
      clock: {
        type: 'monotonic',
        durationMs: project.durationMs,
        maxDriftMs: project.policies.maxDriftMs,
        lateActionPolicy: 'stop-scene',
      },
      policies: {
        readback: { required: true, staleAfterMs: project.policies.staleReadbackMs },
        disconnect: project.policies.disconnect,
        ownership: 'single-scene-lease',
        cancellation: 'fence-pending-actions-then-stop-all-targets',
      },
      barriers: [{
        kind: 'scene-final-zero',
        logicalAtMs: project.durationMs,
        bindingIds: targets.map((target) => target.id).sort(),
        requireStopAcknowledgement: true,
        requireFinalZeroReadback: true,
        onFailure: 'remain-dangerous-and-escalate',
      }],
      requiresUserPreview: true,
      previewOnly: true,
      executionReady: false,
      dispatch: 'plan-only-no-device-write',
      exportSafe: true,
    };
  }
}

module.exports = {
  COMPILED_SCENE_VERSION,
  MAX_COMPILED_ACTIONS,
  MAX_SCENE_ACTIONS,
  TARGET_PROFILES,
  WaveformProjectCompiler,
  createVirtualTargetFixture,
};
