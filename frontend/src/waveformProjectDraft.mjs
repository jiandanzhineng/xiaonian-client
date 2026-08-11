const ELECTRICAL_PROFILES = Object.freeze([
  'dglab.coyote.v3',
  'dglab.coyote.v4',
  'ycy.ems.v1',
  'ycy.ems.v2',
  'cunzhi01.first-party',
]);

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function integer(value, fallback, min, max) {
  return Math.min(max, Math.max(min, Math.round(finite(value, fallback))));
}

function optionalInteger(value, fallback, min, max) {
  if (value === undefined || value === null || value === '') return fallback;
  return integer(value, fallback, min, max);
}

function percent(value) {
  return Math.min(100, Math.max(0, finite(value, 0)));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function selectedElectricalChannels(engineering = {}) {
  if (engineering.channels && typeof engineering.channels === 'object' && !Array.isArray(engineering.channels)) {
    const channels = ['A', 'B'].filter((channel) => engineering.channels[channel] === true);
    if (channels.length === 0) throw new TypeError('至少保留一个 A/B 电刺激轨道');
    return channels;
  }
  const channel = String(engineering.channel || 'A').toUpperCase();
  return /^[A-H]$/.test(channel) ? [channel] : ['A'];
}

function electricalTracksForChannels(baseTrack, engineering = {}) {
  const channels = selectedElectricalChannels(engineering);
  const usesExplicitChannelMap = engineering.channels && typeof engineering.channels === 'object' && !Array.isArray(engineering.channels);
  return channels.map((channel) => {
    const track = clone(baseTrack);
    track.channel = channel;
    if (usesExplicitChannelMap || channels.length > 1) {
      track.id = `${baseTrack.id}-${channel.toLowerCase()}`;
      track.name = `${baseTrack.name} ${channel}`;
      if (track.clips?.[0]) track.clips[0].id = `${track.clips[0].id}-${channel.toLowerCase()}`;
    }
    return track;
  });
}

function safeIdPart(value) {
  return String(value || 'slot')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'slot';
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function stableHash(value) {
  const text = typeof value === 'string' ? value : stableStringify(value);
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(7, '0');
}

function roundedNumber(value, digits = 3) {
  const factor = 10 ** digits;
  return Math.round(finite(value, 0) * factor) / factor;
}

function compactObject(value) {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined && entry !== null && entry !== ''));
}

function sampledRows(rows, maxRows = 96) {
  if (!Array.isArray(rows) || rows.length <= maxRows) return Array.isArray(rows) ? rows : [];
  return Array.from({ length: maxRows }, (_, index) => rows[Math.floor((index * (rows.length - 1)) / (maxRows - 1))]);
}

function signatureFrame(frame = {}) {
  return compactObject({
    t: integer(frame.atMs, 0, 0, 3_600_000),
    a: frame.amplitudePercent === undefined ? undefined : roundedNumber(percent(frame.amplitudePercent), 2),
    v: frame.valuePercent === undefined ? undefined : roundedNumber(percent(frame.valuePercent), 2),
    f: frame.frequencyHz === undefined ? undefined : roundedNumber(frame.frequencyHz, 3),
    w: frame.pulseWidthUs === undefined ? undefined : roundedNumber(frame.pulseWidthUs, 3),
    p: frame.phaseDegrees === undefined ? undefined : roundedNumber(frame.phaseDegrees, 3),
  });
}

function signatureEvent(event = {}) {
  return compactObject({
    t: integer(event.atMs, 0, 0, 3_600_000),
    d: event.durationMs === undefined ? undefined : integer(event.durationMs, 1, 1, 3_600_000),
    v: event.valuePercent === undefined ? undefined : roundedNumber(percent(event.valuePercent), 2),
    m: event.modeIndex === undefined ? undefined : integer(event.modeIndex, 0, 0, 255),
    s: event.state === undefined ? undefined : String(event.state || 'stop'),
  });
}

function signatureClip(clip = {}) {
  return compactObject({
    start: integer(clip.startMs, 0, 0, 3_600_000),
    duration: integer(clip.durationMs, 1, 1, 3_600_000),
    loops: integer(clip.loopCount, 1, 1, 512),
    frames: sampledRows(clip.frames).map(signatureFrame),
    points: sampledRows(clip.points).map(signatureFrame),
    events: sampledRows(clip.events).map(signatureEvent),
  });
}

function materialTrackSignaturePayload(track = {}, { includeChannel = true } = {}) {
  return compactObject({
    kind: String(track.kind || 'unknown'),
    role: String(track.role || ''),
    actuator: String(track.actuator || ''),
    channel: includeChannel ? String(track.channel || '') : undefined,
    clips: sampledRows(track.clips).map(signatureClip),
    events: sampledRows(track.events).map(signatureEvent),
  });
}

function sortedTrackPayloads(tracks = [], options = {}) {
  return (Array.isArray(tracks) ? tracks : [])
    .map((track) => materialTrackSignaturePayload(track, options))
    .sort((left, right) => stableStringify(left).localeCompare(stableStringify(right)));
}

export function buildWaveformMaterialIdentity(material = {}) {
  const tracks = Array.isArray(material?.tracks) ? material.tracks : [];
  const exactPayload = { tracks: sortedTrackPayloads(tracks, { includeChannel: true }) };
  const shapePayload = { tracks: sortedTrackPayloads(tracks, { includeChannel: false }) };
  const signature = `mat-${stableHash(exactPayload)}`;
  const similarityKey = `shape-${stableHash(shapePayload)}`;
  return {
    signature,
    similarityKey,
    dedupeKey: similarityKey,
  };
}

function withMaterialIdentity(material) {
  return {
    ...material,
    ...buildWaveformMaterialIdentity(material),
  };
}

export function sceneTrackEditKey(slotId, endpointId, channel = null) {
  return [safeIdPart(slotId), safeIdPart(endpointId), safeIdPart(channel || 'unit')].join(':');
}

function trackEditFor(trackEdits = {}, slot, endpointId, channel = null) {
  const raw = trackEdits?.[sceneTrackEditKey(slot.id, endpointId, channel)];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { enabled: true };
  const clips = Array.isArray(raw.clips)
    ? raw.clips.slice(0, 64).map((clip, index) => ({
      id: typeof clip?.id === 'string' ? clip.id.slice(0, 80) : `clip-${index + 1}`,
      materialId: typeof clip?.materialId === 'string' ? clip.materialId.slice(0, 80) : undefined,
      startMs: optionalInteger(clip?.startMs, undefined, 0, 3_600_000),
      durationMs: optionalInteger(clip?.durationMs, undefined, 1, 3_600_000),
      loopCount: optionalInteger(clip?.loopCount, undefined, 1, 512),
    })).filter((clip) => clip.durationMs !== undefined || clip.materialId !== undefined || clip.startMs !== undefined || clip.loopCount !== undefined)
    : undefined;
  return {
    enabled: raw.enabled !== false,
    materialId: typeof raw.materialId === 'string' ? raw.materialId.slice(0, 80) : undefined,
    startMs: optionalInteger(raw.startMs, undefined, 0, 3_600_000),
    durationMs: optionalInteger(raw.durationMs, undefined, 1, 3_600_000),
    loopCount: optionalInteger(raw.loopCount, undefined, 1, 512),
    countdownIncluded: raw.countdownIncluded !== false,
    ...(clips?.length ? { clips } : {}),
  };
}

function scaleClipAtMs(atMs, fromDuration, toDuration) {
  if (fromDuration <= 1 || toDuration <= 1) return 0;
  return Math.min(toDuration - 1, Math.max(0, Math.round((Number(atMs) || 0) * (toDuration / fromDuration))));
}

function applyClipEdit(clip = {}, edit = {}) {
  const originalDuration = Math.max(1, Number(clip.durationMs) || 1);
  const durationMs = edit.durationMs === undefined
    ? originalDuration
    : friendlyClipDuration(edit.durationMs, originalDuration);
  const next = {
    ...clip,
    startMs: edit.startMs === undefined ? (Number(clip.startMs) || 0) : edit.startMs,
    durationMs,
    loopCount: edit.loopCount === undefined ? (Number(clip.loopCount) || 1) : edit.loopCount,
  };
  if (Array.isArray(clip.points)) {
    next.points = clip.points.map((point) => ({
      ...point,
      atMs: scaleClipAtMs(point.atMs, originalDuration, durationMs),
    }));
  }
  if (Array.isArray(clip.frames)) {
    next.frames = clip.frames.map((frame) => ({
      ...frame,
      atMs: scaleClipAtMs(frame.atMs, originalDuration, durationMs),
    }));
  }
  if (Array.isArray(clip.events)) {
    next.events = clip.events.map((event) => {
      const atMs = scaleClipAtMs(event.atMs, originalDuration, durationMs);
      const duration = event.durationMs === undefined
        ? undefined
        : Math.max(1, Math.min(durationMs - atMs, Math.round((Number(event.durationMs) || 1) * (durationMs / originalDuration))));
      return { ...event, atMs, ...(duration === undefined ? {} : { durationMs: duration }) };
    });
  }
  return next;
}

function applyTrackEdit(track, edit = {}) {
  if (!track || edit.enabled === false) return null;
  const sourceClips = track.clips || [];
  const clips = Array.isArray(edit.clips) && edit.clips.length
    ? edit.clips.map((clipEdit, index) => applyClipEdit(sourceClips[Math.min(index, sourceClips.length - 1)] || sourceClips[0] || {}, clipEdit))
    : sourceClips.map((clip) => applyClipEdit(clip, edit));
  return {
    ...track,
    ...(edit.countdownIncluded === false ? { required: false } : {}),
    clips,
  };
}

function friendlyStrength(value) {
  return Math.min(150, Math.max(10, finite(value, 100)));
}

function friendlySpeed(value) {
  return Math.min(200, Math.max(25, finite(value, 100)));
}

function scaleAmplitude(value, engineering = {}) {
  return percent((percent(value) * friendlyStrength(engineering.strengthPercent)) / 100);
}

function scaleTime(value, engineering = {}, minimum = 1) {
  return Math.max(minimum, Math.round((finite(value, minimum) * 100) / friendlySpeed(engineering.speedPercent)));
}

function friendlyClipDuration(value, fallback) {
  return optionalInteger(value, fallback, 50, 3_600_000);
}

function friendlyTotalDuration(value, fallback = 0) {
  return optionalInteger(value, fallback, 0, 3_600_000);
}

function spreadAtMs(index, count, durationMs) {
  if (count <= 1) return 0;
  return Math.min(durationMs - 1, Math.floor((index * durationMs) / count));
}

function selectedWaveform(state = {}) {
  const rows = Array.isArray(state.waveforms) ? state.waveforms : [];
  return rows.find((waveform) => waveform?.id === state.selectedWaveformId) || rows[0] || null;
}

function libraryTrackFromWaveform(waveform, engineering, idPrefix = 'electrical-library') {
  const samples = Array.isArray(waveform?.samples) ? waveform.samples : [];
  if (!waveform || samples.length === 0) throw new TypeError('波形库中还没有可用素材');
  const intervalMs = scaleTime(integer(engineering.sampleIntervalMs, 100, 1, 60_000), engineering);
  const loopCount = integer(engineering.loopCount, 1, 1, 256);
  const clipDurationMs = friendlyClipDuration(engineering.loopDurationMs, samples.length * intervalMs);
  const safePrefix = safeIdPart(idPrefix);
  return {
    durationMs: clipDurationMs * loopCount,
    tracks: electricalTracksForChannels({
      id: safePrefix,
      name: String(waveform.name || '波形库轨道'),
      kind: 'electrical',
      role: 'electrical.primary',
      channel: 'A',
      clips: [{
        id: `${safePrefix}-clip`,
        startMs: 0,
        durationMs: clipDurationMs,
        loopCount,
        frames: samples.map((sample, index) => ({
          atMs: spreadAtMs(index, samples.length, clipDurationMs),
          amplitudePercent: scaleAmplitude(sample, engineering),
          frequencyHz: finite(engineering.frequencyHz, 25),
          pulseWidthUs: finite(engineering.pulseWidthUs, 50),
          phaseDegrees: finite(engineering.phaseDegrees, 0),
        })),
      }],
    }, engineering),
  };
}

function sourceLibraryTrack(state, engineering) {
  return libraryTrackFromWaveform(selectedWaveform(state), engineering);
}

function sourceLibraryMaterials(state = {}, engineering = {}) {
  const rows = Array.isArray(state.waveforms) ? state.waveforms : [];
  const selected = selectedWaveform(state);
  const materials = [];
  const ids = new Set();
  for (const [index, waveform] of rows.entries()) {
    const samples = Array.isArray(waveform?.samples) ? waveform.samples : [];
    if (!samples.length) continue;
    const id = safeIdPart(waveform.id || waveform.name || `waveform-${index + 1}`);
    if (ids.has(id)) continue;
    ids.add(id);
    const source = libraryTrackFromWaveform(waveform, engineering, `electrical-library-${id}`);
    materials.push(withMaterialIdentity({
      id,
      label: String(waveform.name || `波形 ${index + 1}`).slice(0, 60),
      selected: waveform === selected || String(waveform.id || '') === String(selected?.id || ''),
      sourceLabel: '波形库',
      tracks: source.tracks,
    }));
    if (materials.length >= 24) break;
  }
  return materials;
}

function sourceAdapterMaterial(source, state = {}, base = {}) {
  if (source === 'dglab') {
    const selected = selectedWaveform(state);
    const pulse = state?.dglabReplayImport?.pulse || selected;
    return [withMaterialIdentity({
      id: safeIdPart(pulse?.id || pulse?.name || selected?.id || 'dglab-imported-pulse'),
      label: String(pulse?.name || selected?.name || '导入波形').slice(0, 60),
      selected: true,
      sourceLabel: '导入文件',
      recordKind: 'imported',
      tracks: Array.isArray(base.tracks) ? base.tracks : [],
    })];
  }
  if (source === 'ycy') {
    const recording = state?.ycyReplayImport?.recording || {};
    return [withMaterialIdentity({
      id: safeIdPart(recording.id || recording.name || 'ycy-recording'),
      label: String(recording.name || '动作录制').slice(0, 60),
      selected: true,
      sourceLabel: '录制动作',
      recordKind: 'recorded',
      tracks: Array.isArray(base.tracks) ? base.tracks : [],
    })];
  }
  return [];
}

function pulseRows(pulse = {}, engineering = {}) {
  if (Array.isArray(pulse.frames) && pulse.frames.length) {
    return pulse.frames.map((frame) => {
      const row = Array.isArray(frame)
        ? { frequencyHz: frame[0], amplitudePercent: frame[1] }
        : {
          frequencyHz: frame?.frequency ?? frame?.frequencyHz ?? frame?.freq ?? frame?.f,
          amplitudePercent: frame?.intensity ?? frame?.strength ?? frame?.value ?? frame?.s,
        };
      return {
        frequencyHz: finite(row.frequencyHz, engineering.frequencyHz || 25),
        amplitudePercent: scaleAmplitude(row.amplitudePercent, engineering),
      };
    });
  }
  const samples = pulse.samples ?? pulse.data ?? pulse.waveform?.samples;
  if (!Array.isArray(samples) || samples.length === 0) return [];
  const frequencyHz = finite(pulse.frequencyHz ?? pulse.frequency, engineering.frequencyHz || 25);
  return samples.map((sample) => ({ frequencyHz, amplitudePercent: scaleAmplitude(sample, engineering) }));
}

function sourcePulseTrack(state, engineering) {
  const waveform = selectedWaveform(state);
  const importedPulse = waveform?.playback?.sourceFormat === 'dungeonlab-pulse'
    ? { ...waveform, durationMs: waveform.playback?.durationMs }
    : null;
  const pulse = state?.dglabReplayImport?.pulse || importedPulse;
  if (!pulse) throw new TypeError('请先导入一份波形文件');
  const rows = pulseRows(pulse, engineering);
  if (rows.length === 0) throw new TypeError('请先导入一份波形文件');
  const fallbackInterval = integer(engineering.sampleIntervalMs, 100, 1, 60_000);
  const requestedDuration = scaleTime(finite(pulse.durationMs, rows.length * fallbackInterval), engineering);
  const durationMs = friendlyClipDuration(engineering.loopDurationMs, Math.max(rows.length, requestedDuration));
  const loopCount = integer(engineering.loopCount, 1, 1, 256);
  let previousAtMs = -1;
  const frames = rows.map((row, index) => {
    const atMs = Math.max(previousAtMs + 1, spreadAtMs(index, rows.length, durationMs));
    previousAtMs = atMs;
    return {
      atMs,
      amplitudePercent: row.amplitudePercent,
      frequencyHz: row.frequencyHz,
      pulseWidthUs: finite(engineering.pulseWidthUs, 50),
      phaseDegrees: finite(engineering.phaseDegrees, 0),
    };
  });
  return {
    durationMs: durationMs * loopCount,
    tracks: electricalTracksForChannels({
      id: 'electrical-pulse',
      name: String(pulse.name || '导入波形轨道'),
      kind: 'electrical',
      role: 'electrical.primary',
      channel: String(pulse.channel || 'A').toUpperCase(),
      clips: [{ id: 'pulse-clip', startMs: 0, durationMs, loopCount, frames }],
    }, engineering.channels ? engineering : { ...engineering, channel: pulse.channel || engineering.channel || 'A' }),
  };
}

function eventChannels(event, recording) {
  const values = Array.isArray(event.channels)
    ? event.channels
    : event.channel
      ? [event.channel]
      : Array.isArray(recording.channels)
        ? recording.channels
        : ['A'];
  return [...new Set(values.map((value) => String(value || '').toUpperCase()).filter((value) => ['A', 'B', 'C'].includes(value)))];
}

function eventSpeedPercent(event) {
  if (event.speedPercent !== undefined || event.percent !== undefined || event.value !== undefined) {
    return percent(event.speedPercent ?? event.percent ?? event.value);
  }
  if (event.speedRaw !== undefined || event.rawSpeed !== undefined || event.speed !== undefined) {
    return percent((finite(event.speedRaw ?? event.rawSpeed ?? event.speed, 0) / 40) * 100);
  }
  return null;
}

function dedupeEvents(events) {
  const byTime = new Map();
  for (const event of events) byTime.set(event.atMs, event);
  return [...byTime.values()].sort((left, right) => left.atMs - right.atMs);
}

function sourceYcyTracks(state, engineering) {
  const recording = state?.ycyReplayImport?.recording;
  const events = Array.isArray(recording?.events) ? recording.events : Array.isArray(recording?.steps) ? recording.steps : [];
  if (!recording || events.length === 0) throw new TypeError('请先加入一份动作录制');
  const grouped = new Map();
  let durationMs = Math.max(50, scaleTime(recording.durationMs ?? state.ycyReplayImport?.compiledReplay?.durationMs, engineering, 50));
  for (const source of events) {
    const atMs = Math.max(0, scaleTime(source?.atMs ?? source?.timeMs ?? source?.t, engineering, 0));
    const eventDurationMs = source?.durationMs === undefined ? undefined : scaleTime(source.durationMs, engineering);
    durationMs = Math.max(durationMs, atMs + (eventDurationMs || 1));
    for (const channel of eventChannels(source || {}, recording)) {
      const speed = eventSpeedPercent(source || {});
      if (speed !== null) {
        const key = `speed:${channel}`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push({ atMs, ...(eventDurationMs ? { durationMs: eventDurationMs } : {}), valuePercent: scaleAmplitude(speed, engineering) });
      }
      if (source?.mode !== undefined) {
        const key = `mode:${channel}`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push({ atMs, ...(eventDurationMs ? { durationMs: eventDurationMs } : {}), modeIndex: integer(source.mode, 0, 0, 255) });
      }
    }
  }
  const tracks = [...grouped.entries()].map(([key, rows]) => {
    const [kind, channel] = key.split(':');
    return {
      id: `cup-${kind}-${channel.toLowerCase()}`,
      name: `飞机杯 ${channel} ${kind === 'speed' ? '速度' : '模式'}`,
      kind: 'actuator',
      role: 'cup.primary',
      actuator: kind === 'speed' ? 'vibration.speed' : 'vibration.mode',
      channel,
      events: dedupeEvents(rows),
    };
  });
  if (tracks.length === 0) throw new TypeError('YCY 录制没有可映射的速度或模式事件');
  return { tracks, durationMs };
}

function optionalTracks(config = {}, engineering = {}) {
  const tracks = [];
  let durationMs = 50;
  if (config.cup?.enabled) {
    const duration = scaleTime(integer(config.cup.durationMs, 1000, 50, 60_000), engineering, 50);
    durationMs = Math.max(durationMs, duration);
    for (const channel of ['A', 'B', 'C']) {
      tracks.push({
        id: `cup-live-${channel.toLowerCase()}`,
        name: `飞机杯 ${channel} 速度`,
        kind: 'actuator',
        role: 'cup.primary',
        actuator: 'vibration.speed',
        channel,
        events: [{ atMs: 0, durationMs: duration, valuePercent: scaleAmplitude(config.cup[channel], engineering) }],
      });
    }
  }
  if (config.enema?.enabled) {
    const duration = scaleTime(integer(config.enema.durationMs, 1000, 50, 60_000), engineering, 50);
    const actuator = config.enema.pump === 'extraction' ? 'pump.extraction' : 'pump.peristaltic';
    const state = actuator === 'pump.extraction'
      ? (config.enema.state === 'stop' ? 'stop' : 'forward')
      : (['stop', 'forward', 'reverse'].includes(config.enema.state) ? config.enema.state : 'forward');
    durationMs = Math.max(durationMs, duration);
    tracks.push({
      id: 'enema-pump',
      name: actuator === 'pump.extraction' ? '灌肠机抽水泵' : '灌肠机蠕动泵',
      kind: 'actuator',
      role: 'enema.primary',
      actuator,
      events: [{ atMs: 0, durationMs: duration, state }],
    });
  }
  if (config.cunzhiMotion?.enabled) {
    const duration = scaleTime(integer(config.cunzhiMotion.durationMs, 1000, 50, 60_000), engineering, 50);
    durationMs = Math.max(durationMs, duration);
    tracks.push({
      id: 'cunzhi-motion',
      name: 'CUNZHI01 M 通道',
      kind: 'actuator',
      role: 'cunzhi.motion',
      actuator: 'generic.strength',
      events: [{ atMs: 0, durationMs: duration, valuePercent: scaleAmplitude(config.cunzhiMotion.valuePercent, engineering) }],
    });
  }
  return { tracks, durationMs };
}

function normalizeSceneSlot(slot, index) {
  const profileId = slot?.profileId === 'cunzhi01.first-party' ? 'cunzhi01.v1' : String(slot?.profileId || '');
  const role = String(slot?.role || 'device');
  const instanceIndex = integer(slot?.instanceIndex, index + 1, 1, 999);
  const id = String(slot?.id || `${safeIdPart(profileId)}-${instanceIndex}`);
  return {
    id: safeIdPart(id),
    label: String(slot?.label || `${profileId} #${instanceIndex}`).slice(0, 80),
    profileId,
    role,
    instanceIndex,
    optional: slot?.blocked === true,
    blocked: slot?.blocked === true,
  };
}

function clipFramesToPoints(clip = {}) {
  return (Array.isArray(clip.frames) ? clip.frames : []).map((frame) => ({
    atMs: integer(frame.atMs, 0, 0, 3_600_000),
    valuePercent: percent(frame.amplitudePercent),
    frequencyHz: finite(frame.frequencyHz, 25),
    pulseWidthUs: finite(frame.pulseWidthUs, 50),
  }));
}

function electricalSceneTrack(sourceTrack, slot, endpointId, channel, suffix = '', edit = {}) {
  const clips = (sourceTrack.clips || []).map((clip, index) => ({
    id: `${safeIdPart(sourceTrack.id)}-${safeIdPart(channel)}-${index + 1}${suffix}`,
    label: `${sourceTrack.name || '波形'} ${channel}`,
    startMs: integer(clip.startMs, 0, 0, 3_600_000),
    durationMs: integer(clip.durationMs, 1000, 1, 3_600_000),
    loopCount: integer(clip.loopCount, 1, 1, 512),
    points: clipFramesToPoints(clip),
  })).filter((clip) => clip.points.length > 0);
  if (!clips.length) return null;
  return {
    id: `${slot.id}-${safeIdPart(endpointId)}-${safeIdPart(channel)}${suffix}`,
    name: `${slot.label} ${channel} 波形`,
    kind: 'electrical',
    slotId: slot.id,
    endpointId,
    channel,
    clips,
  };
}

function editableElectricalSceneTrack(sourceTrack, slot, endpointId, channel, suffix = '', edit = {}) {
  return applyTrackEdit(electricalSceneTrack(sourceTrack, slot, endpointId, channel, suffix), edit);
}

function editedElectricalSourceTrack(project, sourceTrack, edit = {}, channel = 'A') {
  const materialId = safeIdPart(edit.materialId || '');
  if (!materialId) return sourceTrack;
  const material = (project?.materials?.waveforms || []).find((item) => safeIdPart(item?.id) === materialId);
  const track = material?.tracks?.find((item) => (item.channel || 'A') === channel);
  return track || sourceTrack;
}

function sourceTrackForClipMaterial(project, sourceTrack, materialId, channel = 'A') {
  const safeMaterialId = safeIdPart(materialId || '');
  if (!safeMaterialId) return sourceTrack;
  const material = (project?.materials?.waveforms || []).find((item) => safeIdPart(item?.id) === safeMaterialId);
  return material?.tracks?.find((item) => (item.channel || 'A') === channel) || sourceTrack;
}

function editableElectricalSceneTrackFromEdit(project, sourceTrack, slot, endpointId, channel, suffix = '', edit = {}) {
  if (!Array.isArray(edit.clips) || edit.clips.length === 0) {
    return editableElectricalSceneTrack(
      editedElectricalSourceTrack(project, sourceTrack, edit, channel),
      slot,
      endpointId,
      channel,
      suffix,
      edit,
    );
  }
  if (edit.enabled === false) return null;
  const clips = edit.clips.flatMap((clipEdit, index) => {
    const materialTrack = sourceTrackForClipMaterial(project, sourceTrack, clipEdit.materialId || edit.materialId, channel);
    const sourceClip = materialTrack?.clips?.[0] || sourceTrack?.clips?.[0];
    if (!sourceClip) return [];
    const editedClip = applyClipEdit(sourceClip, clipEdit);
    const points = clipFramesToPoints(editedClip);
    if (!points.length) return [];
    return [{
      id: `${safeIdPart(materialTrack.id || sourceTrack.id)}-${safeIdPart(channel)}-${index + 1}${suffix}`,
      label: `${materialTrack.name || sourceTrack.name || '波形'} ${channel}`,
      startMs: integer(editedClip.startMs, 0, 0, 3_600_000),
      durationMs: integer(editedClip.durationMs, 1000, 1, 3_600_000),
      loopCount: integer(editedClip.loopCount, 1, 1, 512),
      points,
    }];
  });
  if (!clips.length) return null;
  return {
    id: `${slot.id}-${safeIdPart(endpointId)}-${safeIdPart(channel)}${suffix}`,
    name: `${slot.label} ${channel} 波形`,
    kind: 'electrical',
    slotId: slot.id,
    endpointId,
    channel,
    ...(edit.countdownIncluded === false ? { required: false } : {}),
    clips,
  };
}

function actuatorEventsToClip(track, label) {
  const events = (Array.isArray(track.events) ? track.events : []).map((event) => ({
    atMs: integer(event.atMs, 0, 0, 3_600_000),
    ...(event.durationMs === undefined ? {} : { durationMs: integer(event.durationMs, 1, 1, 3_600_000) }),
    ...(event.valuePercent === undefined ? {} : { valuePercent: percent(event.valuePercent) }),
    ...(event.state === undefined ? {} : { state: String(event.state || 'stop') }),
    ...(event.modeIndex === undefined ? {} : { modeIndex: integer(event.modeIndex, 0, 0, 255) }),
  })).sort((left, right) => left.atMs - right.atMs);
  if (!events.length) return null;
  const durationMs = Math.max(1, ...events.map((event) => (
    integer(event.atMs, 0, 0, 3_600_000) + integer(event.durationMs, 1, 1, 3_600_000)
  )));
  return {
    id: `${safeIdPart(track.id)}-clip`,
    label,
    startMs: 0,
    durationMs,
    loopCount: 1,
    events,
  };
}

function actuatorSceneTrack(sourceTrack, slot, endpointId, channel = null, label = sourceTrack.name, edit = {}) {
  const clip = actuatorEventsToClip(sourceTrack, label);
  if (!clip) return null;
  return applyTrackEdit({
    id: `${slot.id}-${safeIdPart(endpointId)}${channel ? `-${safeIdPart(channel)}` : ''}-${safeIdPart(sourceTrack.id)}`,
    name: `${slot.label} ${label || '动作'}`,
    kind: 'actuator',
    slotId: slot.id,
    endpointId,
    ...(channel ? { channel } : {}),
    clips: [clip],
  }, edit);
}

function actuatorEndpoint(track) {
  if (track.role === 'cup.primary') {
    return track.actuator === 'vibration.mode' ? 'cup.motor.mode' : 'cup.motor.speed';
  }
  if (track.role === 'enema.primary') return track.actuator === 'pump.extraction' ? 'pump.extraction' : 'pump.peristaltic';
  if (track.role === 'cunzhi.motion') return 'vibration.power';
  return '';
}

export function buildWorkspaceSceneProjectV2({
  project,
  slots = [],
  allowCunzhiEnvelope = false,
  trackEdits = {},
} = {}) {
  if (!project || !Array.isArray(project.tracks)) throw new TypeError('请先建立时间线素材');
  const deviceSlots = slots.map(normalizeSceneSlot);
  if (deviceSlots.length === 0) throw new TypeError('至少添加一个设备实例');

  const tracks = [];
  const electricalTracks = project.tracks.filter((track) => track.kind === 'electrical' && track.role === 'electrical.primary');
  const actuatorTracks = project.tracks.filter((track) => track.kind === 'actuator');

  for (const slot of deviceSlots) {
    if (slot.blocked) continue;
    if (['dglab.coyote.v3', 'dglab.coyote.v4', 'ycy.ems.v1', 'ycy.ems.v2'].includes(slot.profileId)) {
      for (const sourceTrack of electricalTracks) {
        const channel = sourceTrack.channel || 'A';
        const edit = trackEditFor(trackEdits, slot, 'electrical.pulse', channel);
        const track = editableElectricalSceneTrackFromEdit(
          project,
          sourceTrack,
          slot,
          'electrical.pulse',
          channel,
          '',
          edit,
        );
        if (track) tracks.push(track);
      }
      continue;
    }
    if (slot.profileId === 'cunzhi01.v1') {
      if (allowCunzhiEnvelope) {
        for (const sourceTrack of electricalTracks.slice(0, 1)) {
          const edit = trackEditFor(trackEdits, slot, 'electrical.envelope', 'E');
          const track = editableElectricalSceneTrackFromEdit(
            project,
            sourceTrack,
            slot,
            'electrical.envelope',
            'E',
            '-envelope',
            edit,
          );
          if (track) tracks.push(track);
        }
      }
      for (const sourceTrack of actuatorTracks.filter((track) => track.role === 'cunzhi.motion')) {
        const track = actuatorSceneTrack(
          sourceTrack,
          slot,
          'vibration.power',
          'M',
          '震动',
          trackEditFor(trackEdits, slot, 'vibration.power', 'M'),
        );
        if (track) tracks.push(track);
      }
      continue;
    }
    if (slot.profileId === 'ycy.cup.v1') {
      for (const sourceTrack of actuatorTracks.filter((track) => track.role === 'cup.primary')) {
        const endpointId = actuatorEndpoint(sourceTrack);
        const channel = sourceTrack.channel || null;
        const track = endpointId ? actuatorSceneTrack(
          sourceTrack,
          slot,
          endpointId,
          channel,
          sourceTrack.name,
          trackEditFor(trackEdits, slot, endpointId, channel),
        ) : null;
        if (track) tracks.push(track);
      }
      continue;
    }
    if (slot.profileId === 'ycy.enema.v1') {
      for (const sourceTrack of actuatorTracks.filter((track) => track.role === 'enema.primary')) {
        const endpointId = actuatorEndpoint(sourceTrack);
        const track = endpointId ? actuatorSceneTrack(
          sourceTrack,
          slot,
          endpointId,
          null,
          sourceTrack.name,
          trackEditFor(trackEdits, slot, endpointId, null),
        ) : null;
        if (track) tracks.push(track);
      }
    }
  }

  if (tracks.length === 0) throw new TypeError('当前设备联动还没有可检查轨道');
  const sceneDurationMs = Math.max(
    integer(project.durationMs, 1000, 50, 3_600_000),
    ...tracks.flatMap((track) => (track.clips || []).map((clip) => (
      (Number(clip.startMs) || 0) + (Number(clip.durationMs) || 0) * (Number(clip.loopCount) || 1)
    ))),
  );

  return {
    version: 'xiaonian.scene-project.v2',
    name: `${project.name || '工作区'}同步场景草稿`,
    totalDurationMs: sceneDurationMs,
    timing: {
      tempoBpm: finite(project.timing?.tempoBpm, 120),
      beatsPerBar: integer(project.timing?.beatsPerBar, 4, 1, 16),
      beatUnit: integer(project.timing?.beatUnit, 4, 2, 16),
    },
    countdown: {
      enabled: true,
      label: '总倒计时',
      totalMs: sceneDurationMs,
    },
    deviceSlots: deviceSlots.map(({ blocked, ...slot }) => slot),
    tracks,
    policies: {
      disconnect: 'stop-scene',
      sampling: {
        mode: 'automatic',
        activeLatency: 'lowest-safe-latency',
        idlePower: 'power-saving-backoff',
      },
    },
  };
}

function sceneTrackLabel(track) {
  const channel = track.channel ? ` ${track.channel}` : '';
  if (track.endpointId === 'electrical.pulse') return `电刺激${channel}`;
  if (track.endpointId === 'electrical.envelope') return '强弱轮廓 E';
  if (track.endpointId === 'cup.motor.speed') return `电机${channel}速度`;
  if (track.endpointId === 'cup.motor.mode') return `电机${channel}模式`;
  if (track.endpointId === 'pump.peristaltic') return '蠕动泵';
  if (track.endpointId === 'pump.extraction') return '抽水泵';
  if (track.endpointId === 'vibration.power') return '震动 M';
  return track.channel ? `通道 ${track.channel}` : '动作';
}

export function summarizeWorkspaceSceneProjectV2(scene = {}) {
  const trackMap = new Map();
  for (const track of scene.tracks || []) {
    const rows = trackMap.get(track.slotId) || [];
    rows.push(sceneTrackLabel(track));
    trackMap.set(track.slotId, rows);
  }
  const slotRows = (scene.deviceSlots || []).map((slot) => {
    const labels = [...new Set(trackMap.get(slot.id) || [])];
    return {
      id: slot.id,
      label: slot.label,
      profileId: slot.profileId,
      optional: slot.optional === true,
      detail: labels.length ? labels.join(' / ') : '待证据或待映射',
    };
  });
  return {
    slotCount: slotRows.length,
    trackCount: Array.isArray(scene.tracks) ? scene.tracks.length : 0,
    outputCount: new Set((scene.tracks || []).map((track) => `${track.slotId}:${track.endpointId}:${track.channel || 'unit'}`)).size,
    countdownMs: finite(scene.totalDurationMs, 0),
    candidateSlotCount: slotRows.filter((slot) => slot.optional).length,
    slotRows,
  };
}

export function scenePreviewTargetDisplay(scene = {}, target = {}) {
  const slot = (scene.deviceSlots || []).find((item) => item.id === target.slotId);
  const value = (() => {
    if (target.zero === true) return '归零';
    if (target.valuePercent !== null && target.valuePercent !== undefined) return `${Math.round(Number(target.valuePercent) || 0)}%`;
    if (target.modeIndex !== null && target.modeIndex !== undefined) return `模式 ${target.modeIndex}`;
    return target.state || '活动';
  })();
  return {
    label: `${slot?.label || target.slotId || '设备实例'} · ${sceneTrackLabel(target)}`,
    value,
  };
}

export function buildWorkspaceWaveformProject({ source = 'library', state = {}, engineering = {}, linked = {} } = {}) {
  let base;
  if (source === 'dglab') base = sourcePulseTrack(state, engineering);
  else if (source === 'ycy') base = sourceYcyTracks(state, engineering);
  else base = sourceLibraryTrack(state, engineering);
  const extras = optionalTracks({
    ...linked,
    cup: { ...linked.cup, enabled: linked.cup?.enabled && source !== 'ycy' },
  }, engineering);
  const tracks = [...base.tracks, ...extras.tracks];
  const ids = new Set();
  for (const track of tracks) {
    if (ids.has(track.id)) throw new TypeError(`场景轨道标识重复：${track.id}`);
    ids.add(track.id);
  }
  const totalDurationMs = friendlyTotalDuration(engineering.totalDurationMs, 0);
  const materials = source === 'library'
    ? sourceLibraryMaterials(state, engineering)
    : sourceAdapterMaterial(source, state, base);
  return {
    version: 'xiaonian.waveform-project.v1',
    name: `${source === 'dglab' ? '导入文件' : source === 'ycy' ? '录制素材' : '波形库'}联动工程`,
    timing: {
      tempoBpm: finite(engineering.tempoBpm, 120),
      beatsPerBar: integer(engineering.beatsPerBar, 4, 1, 16),
      beatUnit: integer(engineering.beatUnit, 4, 2, 16),
    },
    durationMs: Math.max(50, base.durationMs, extras.durationMs, totalDurationMs),
    tracks,
    ...(materials.length ? { materials: { waveforms: materials } } : {}),
    policies: {
      maxDriftMs: integer(engineering.maxDriftMs, 100, 10, 2000),
      staleReadbackMs: integer(engineering.staleReadbackMs, 500, 50, 10_000),
      disconnect: 'stop-scene',
    },
  };
}

export function buildWorkspaceBindings({ project, electricalTargets = [], allowCunzhiEnvelope = false } = {}) {
  const roles = new Set((project?.tracks || []).map((track) => track.role));
  const bindings = [];
  if (roles.has('electrical.primary')) {
    const selected = [...new Set(electricalTargets)].filter((profileId) => ELECTRICAL_PROFILES.includes(profileId));
    if (selected.length === 0) throw new TypeError('至少选择一个电刺激目标');
    for (const profileId of selected) bindings.push({
      role: 'electrical.primary',
      profileId,
      latencyCompensationMs: profileId === 'ycy.ems.v2' ? 40 : profileId === 'cunzhi01.first-party' ? 20 : 30,
      ...(profileId === 'cunzhi01.first-party' ? { allowLossyEnvelope: allowCunzhiEnvelope === true } : {}),
    });
  }
  if (roles.has('cup.primary')) bindings.push({ role: 'cup.primary', profileId: 'ycy.cup.v1', latencyCompensationMs: 25 });
  if (roles.has('enema.primary')) bindings.push({ role: 'enema.primary', profileId: 'ycy.enema.v1', latencyCompensationMs: 80 });
  if (roles.has('cunzhi.motion')) bindings.push({ role: 'cunzhi.motion', profileId: 'cunzhi01.first-party', latencyCompensationMs: 20 });
  return bindings;
}

export function sceneEngineeringSummary(project = {}) {
  const timing = project.timing || {};
  const electrical = (project.tracks || []).find((track) => track.kind === 'electrical');
  const clip = electrical?.clips?.[0] || {};
  const frame = clip?.frames?.[0] || {};
  const frequencyHz = finite(frame.frequencyHz, 0);
  return {
    trackCount: Array.isArray(project.tracks) ? project.tracks.length : 0,
    durationMs: finite(project.durationMs, 0),
    clipDurationMs: finite(clip.durationMs, 0),
    loopCount: finite(clip.loopCount, 0),
    frequencyHz,
    periodMs: frequencyHz > 0 ? 1000 / frequencyHz : 0,
    pulseWidthUs: finite(frame.pulseWidthUs, 0),
    beatDurationMs: timing.tempoBpm ? (60_000 / timing.tempoBpm) * (4 / finite(timing.beatUnit, 4)) : 0,
    barDurationMs: timing.tempoBpm ? ((60_000 / timing.tempoBpm) * (4 / finite(timing.beatUnit, 4))) * finite(timing.beatsPerBar, 4) : 0,
  };
}

export { ELECTRICAL_PROFILES };
