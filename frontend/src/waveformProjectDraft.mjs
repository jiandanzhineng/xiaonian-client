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

function percent(value) {
  return Math.min(100, Math.max(0, finite(value, 0)));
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

function selectedWaveform(state = {}) {
  const rows = Array.isArray(state.waveforms) ? state.waveforms : [];
  return rows.find((waveform) => waveform?.id === state.selectedWaveformId) || rows[0] || null;
}

function sourceLibraryTrack(state, engineering) {
  const waveform = selectedWaveform(state);
  const samples = Array.isArray(waveform?.samples) ? waveform.samples : [];
  if (!waveform || samples.length === 0) throw new TypeError('波形库中还没有可用素材');
  const intervalMs = scaleTime(integer(engineering.sampleIntervalMs, 100, 1, 60_000), engineering);
  const loopCount = integer(engineering.loopCount, 1, 1, 256);
  const clipDurationMs = samples.length * intervalMs;
  return {
    durationMs: clipDurationMs * loopCount,
    tracks: [{
      id: 'electrical-library',
      name: String(waveform.name || '波形库轨道'),
      kind: 'electrical',
      role: 'electrical.primary',
      channel: String(engineering.channel || 'A').toUpperCase(),
      clips: [{
        id: 'library-clip',
        startMs: 0,
        durationMs: clipDurationMs,
        loopCount,
        frames: samples.map((sample, index) => ({
          atMs: index * intervalMs,
          amplitudePercent: scaleAmplitude(sample, engineering),
          frequencyHz: finite(engineering.frequencyHz, 25),
          pulseWidthUs: finite(engineering.pulseWidthUs, 50),
          phaseDegrees: finite(engineering.phaseDegrees, 0),
        })),
      }],
    }],
  };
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
  const durationMs = Math.max(rows.length, requestedDuration);
  const loopCount = integer(engineering.loopCount, 1, 1, 256);
  let previousAtMs = -1;
  const frames = rows.map((row, index) => {
    const atMs = Math.max(previousAtMs + 1, Math.floor((index * durationMs) / rows.length));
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
    tracks: [{
      id: 'electrical-pulse',
      name: String(pulse.name || '导入波形轨道'),
      kind: 'electrical',
      role: 'electrical.primary',
      channel: String(pulse.channel || engineering.channel || 'A').toUpperCase(),
      clips: [{ id: 'pulse-clip', startMs: 0, durationMs, loopCount, frames }],
    }],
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
  return {
    version: 'xiaonian.waveform-project.v1',
    name: `${source === 'dglab' ? '导入文件' : source === 'ycy' ? '录制素材' : '波形库'}联动工程`,
    timing: {
      tempoBpm: finite(engineering.tempoBpm, 120),
      beatsPerBar: integer(engineering.beatsPerBar, 4, 1, 16),
      beatUnit: integer(engineering.beatUnit, 4, 2, 16),
    },
    durationMs: Math.max(50, base.durationMs, extras.durationMs),
    tracks,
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
  const frame = electrical?.clips?.[0]?.frames?.[0] || {};
  const frequencyHz = finite(frame.frequencyHz, 0);
  return {
    trackCount: Array.isArray(project.tracks) ? project.tracks.length : 0,
    durationMs: finite(project.durationMs, 0),
    frequencyHz,
    periodMs: frequencyHz > 0 ? 1000 / frequencyHz : 0,
    pulseWidthUs: finite(frame.pulseWidthUs, 0),
    beatDurationMs: timing.tempoBpm ? (60_000 / timing.tempoBpm) * (4 / finite(timing.beatUnit, 4)) : 0,
    barDurationMs: timing.tempoBpm ? ((60_000 / timing.tempoBpm) * (4 / finite(timing.beatUnit, 4))) * finite(timing.beatsPerBar, 4) : 0,
  };
}

export { ELECTRICAL_PROFILES };
