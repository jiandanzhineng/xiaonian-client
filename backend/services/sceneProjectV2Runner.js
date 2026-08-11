'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');
const {
  normalizeSceneProjectV2,
} = require('./sceneProjectV2Schema');

const RUNNER_DISPATCH = 'scene-v2-virtual-runner-no-device-write';

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function stableId(prefix, value) {
  return `${prefix}-${crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 14)}`;
}

function cleanReason(value, fallback = 'scene-runner') {
  return String(value || fallback).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function zeroState(target, logicalAtMs, reason = 'zero') {
  return {
    targetKey: target.targetKey,
    slotId: target.slotId,
    localInstanceId: target.localInstanceId,
    profileId: target.profileId,
    endpointId: target.endpointId,
    channel: target.channel || null,
    active: false,
    zero: true,
    valuePercent: 0,
    state: 'stop',
    modeIndex: null,
    logicalAtMs,
    reason,
  };
}

function actionSort(left, right) {
  return left.logicalAtMs - right.logicalAtMs
    || left.priority - right.priority
    || left.targetKey.localeCompare(right.targetKey)
    || left.id.localeCompare(right.id);
}

function targetKeyForTrack(track) {
  return [track.localInstanceId, track.endpointId, track.channel || 'unit'].join(':');
}

function annotateCoveredZeroActions(actions) {
  const activeWindows = actions.filter((action) => action.kind === 'active-window');
  for (const action of actions) {
    if (action.kind !== 'zero') continue;
    const coveredBy = activeWindows
      .filter((window) => (
        window.targetKey === action.targetKey
        && window.startMs <= action.logicalAtMs
        && action.logicalAtMs < window.endMs
      ))
      .map((window) => ({
        trackId: window.trackId,
        clipId: window.clipId,
        startMs: window.startMs,
        endMs: window.endMs,
      }));
    if (coveredBy.length) action.coveredBy = coveredBy;
  }
}

function compileElectricalActions(track, targetKey) {
  const actions = [];
  for (const clip of track.clips) {
    for (let loop = 0; loop < clip.loopCount; loop += 1) {
      const clipStart = clip.startMs + (loop * clip.durationMs);
      const clipEnd = clipStart + clip.durationMs;
      actions.push({
        id: `${track.id}:${clip.id}:${loop}:window`,
        kind: 'active-window',
        targetKey,
        trackId: track.id,
        clipId: clip.id,
        startMs: clipStart,
        endMs: clipEnd,
      });
      for (const point of clip.points) {
        actions.push({
          id: `${track.id}:${clip.id}:${loop}:point:${point.atMs}`,
          kind: 'apply',
          priority: 10,
          targetKey,
          trackId: track.id,
          clipId: clip.id,
          logicalAtMs: clipStart + point.atMs,
          state: {
            active: Number(point.valuePercent) > 0,
            zero: Number(point.valuePercent) <= 0,
            valuePercent: point.valuePercent,
            frequencyHz: point.frequencyHz,
            pulseWidthUs: point.pulseWidthUs,
            state: Number(point.valuePercent) > 0 ? 'active' : 'stop',
          },
        });
      }
      actions.push({
        id: `${track.id}:${clip.id}:${loop}:zero`,
        kind: 'zero',
        priority: 5,
        targetKey,
        trackId: track.id,
        clipId: clip.id,
        logicalAtMs: clipEnd,
        reason: 'clip-end',
      });
    }
  }
  return actions;
}

function compileActuatorActions(track, targetKey) {
  const actions = [];
  for (const clip of track.clips) {
    for (let loop = 0; loop < clip.loopCount; loop += 1) {
      const clipStart = clip.startMs + (loop * clip.durationMs);
      const clipEnd = clipStart + clip.durationMs;
      for (const event of clip.events) {
        const eventDuration = event.durationMs ?? (clip.durationMs - event.atMs);
        if (event.atMs + eventDuration > clip.durationMs) {
          throw new XiaoNianError('SCENE_V2_RUNNER_EVENT_OUTSIDE_CLIP', 'An actuator event extends beyond its clip', 400, {
            trackId: track.id,
            clipId: clip.id,
            eventAtMs: event.atMs,
            eventDuration,
            clipDurationMs: clip.durationMs,
          });
        }
        const eventStart = clipStart + event.atMs;
        actions.push({
          id: `${track.id}:${clip.id}:${loop}:event-window:${event.atMs}`,
          kind: 'active-window',
          targetKey,
          trackId: track.id,
          clipId: clip.id,
          startMs: eventStart,
          endMs: eventStart + eventDuration,
        });
        actions.push({
          id: `${track.id}:${clip.id}:${loop}:event:${event.atMs}`,
          kind: 'apply',
          priority: 10,
          targetKey,
          trackId: track.id,
          clipId: clip.id,
          logicalAtMs: eventStart,
          state: {
            active: true,
            zero: false,
            valuePercent: event.valuePercent ?? event.flowPercent ?? event.airPercent ?? null,
            state: event.state ?? 'active',
            modeIndex: event.modeIndex ?? null,
            temperatureC: event.temperatureC ?? null,
          },
        });
        actions.push({
          id: `${track.id}:${clip.id}:${loop}:event-zero:${event.atMs}`,
          kind: 'zero',
          priority: 5,
          targetKey,
          trackId: track.id,
          clipId: clip.id,
          logicalAtMs: eventStart + eventDuration,
          reason: 'event-duration-elapsed',
        });
      }
    }
  }
  return actions;
}

function compileSceneActions(scene) {
  const outputTargets = new Map(scene.outputTargets.map((target) => [target.targetKey, target]));
  const actions = [];
  for (const track of scene.tracks) {
    const targetKey = targetKeyForTrack(track);
    if (!outputTargets.has(targetKey)) {
      throw new XiaoNianError('SCENE_V2_RUNNER_SENSOR_OR_UNKNOWN_TARGET', 'Only output tracks can be scheduled by the virtual runner', 400, {
        trackId: track.id,
        endpointId: track.endpointId,
        targetKey,
      });
    }
    if (track.kind === 'electrical') actions.push(...compileElectricalActions(track, targetKey));
    else if (track.kind === 'actuator') actions.push(...compileActuatorActions(track, targetKey));
    else {
      throw new XiaoNianError('SCENE_V2_RUNNER_SENSOR_TRACK_UNSCHEDULED', 'Sensor tracks are observed, not scheduled output', 400, {
        trackId: track.id,
        endpointId: track.endpointId,
      });
    }
  }
  annotateCoveredZeroActions(actions);
  return actions.filter((action) => action.kind !== 'active-window').sort(actionSort);
}

class SceneProjectV2VirtualRunner {
  constructor({
    now = () => Date.now(),
    idFactory = (prefix) => `${prefix}-${crypto.randomBytes(6).toString('hex')}`,
    audit = null,
  } = {}) {
    this.now = now;
    this.idFactory = idFactory;
    this.audit = audit;
    this.runs = new Map();
  }

  start(input = {}, { expectedSceneId = '', revision = '' } = {}) {
    const scene = normalizeSceneProjectV2(input);
    if (expectedSceneId && scene.id !== expectedSceneId) {
      throw new XiaoNianError('SCENE_V2_RUNNER_STALE_SCENE', 'Scene revision does not match the expected id', 409, {
        expectedSceneId,
        actualSceneId: scene.id,
      });
    }
    if (scene.dispatch !== 'scene-contract-only-no-device-write' || scene.executionReady !== false) {
      throw new XiaoNianError('SCENE_V2_RUNNER_EXECUTION_CONTRACT_INVALID', 'Scene v2 runner accepts only output-free scene contracts', 400);
    }
    const actions = compileSceneActions(scene);
    const runId = this.idFactory('scene-v2-run');
    const leaseId = stableId('scene-v2-lease', { runId, sceneId: scene.id, startedAtMs: this.now(), revision });
    const targets = new Map(scene.outputTargets.map((target) => [target.targetKey, zeroState(target, 0, 'scene-start')]));
    const run = {
      runId,
      leaseId,
      scene,
      revision: String(revision || scene.id),
      status: 'running',
      reason: 'scene-start',
      startedAtMs: this.now(),
      logicalNowMs: 0,
      nextActionIndex: 0,
      leaseActive: true,
      actions,
      targets,
      fencedTargetKeys: new Set(),
      disconnectedSlots: new Set(),
      finalZeroAcknowledged: false,
      eventLog: [{
        kind: 'scene-start',
        logicalAtMs: 0,
        sceneId: scene.id,
        targetCount: scene.outputTargets.length,
        actionCount: actions.length,
      }],
    };
    this.runs.set(runId, run);
    this.audit?.record?.({ kind: 'scene-v2-virtual-start', ok: true, runId, sceneId: scene.id, targetCount: targets.size });
    return this.publicRun(run);
  }

  requireRun(runId) {
    const run = this.runs.get(String(runId || '').trim());
    if (!run) throw new XiaoNianError('SCENE_V2_RUNNER_NOT_FOUND', 'Scene run was not found', 404, { runId });
    return run;
  }

  assertLease(run, leaseId) {
    if (leaseId !== undefined && leaseId !== run.leaseId) {
      throw new XiaoNianError('SCENE_V2_RUNNER_LEASE_MISMATCH', 'Scene run lease is stale', 409, { runId: run.runId });
    }
  }

  applyAction(run, action, actualLogicalAtMs) {
    if (run.status !== 'running' || !run.leaseActive || run.fencedTargetKeys.has(action.targetKey)) {
      run.eventLog.push({
        kind: 'action-fenced',
        logicalAtMs: actualLogicalAtMs,
        targetKey: action.targetKey,
        actionId: action.id,
        status: run.status,
      });
      return false;
    }
    const target = run.scene.outputTargets.find((item) => item.targetKey === action.targetKey);
    if (!target) return false;
    if (action.kind === 'zero' && Array.isArray(action.coveredBy) && action.coveredBy.length) {
      run.eventLog.push({
        kind: 'target-zero-skipped-overlap',
        logicalAtMs: action.logicalAtMs,
        actualLogicalAtMs,
        targetKey: action.targetKey,
        actionId: action.id,
        coveredBy: action.coveredBy.map(clone),
      });
      return false;
    }
    const state = action.kind === 'zero'
      ? zeroState(target, action.logicalAtMs, action.reason)
      : {
        ...zeroState(target, action.logicalAtMs, 'action-apply'),
        ...clone(action.state),
        zero: action.state.zero === true,
      };
    state.driftMs = actualLogicalAtMs - action.logicalAtMs;
    state.actionId = action.id;
    run.targets.set(action.targetKey, state);
    run.eventLog.push({
      kind: action.kind === 'zero' ? 'target-zero' : 'target-apply',
      logicalAtMs: action.logicalAtMs,
      actualLogicalAtMs,
      targetKey: action.targetKey,
      actionId: action.id,
      driftMs: state.driftMs,
    });
    return true;
  }

  advanceTo(runId, logicalAtMs, { leaseId } = {}) {
    const run = this.requireRun(runId);
    this.assertLease(run, leaseId);
    const targetMs = Number(logicalAtMs);
    if (!Number.isFinite(targetMs) || targetMs < 0) {
      throw new XiaoNianError('SCENE_V2_RUNNER_INVALID_CLOCK', 'logicalAtMs must be a non-negative finite number', 400, { logicalAtMs });
    }
    if (targetMs < run.logicalNowMs) {
      throw new XiaoNianError('SCENE_V2_RUNNER_CLOCK_REWIND', 'Scene clock cannot move backwards', 409, {
        runId,
        logicalNowMs: run.logicalNowMs,
        requestedMs: targetMs,
      });
    }
    if (run.status !== 'running') {
      run.eventLog.push({ kind: 'advance-fenced', logicalAtMs: targetMs, status: run.status });
      return { ok: true, stale: true, run: this.publicRun(run) };
    }
    const boundedMs = Math.min(targetMs, run.scene.totalDurationMs);
    while (run.nextActionIndex < run.actions.length && run.actions[run.nextActionIndex].logicalAtMs <= boundedMs) {
      const action = run.actions[run.nextActionIndex];
      run.nextActionIndex += 1;
      this.applyAction(run, action, boundedMs);
    }
    run.logicalNowMs = boundedMs;
    if (boundedMs >= run.scene.totalDurationMs) this.finalizeZero(run, 'scene-duration-complete');
    return { ok: true, stale: false, run: this.publicRun(run) };
  }

  zeroTargets(run, targets, reason, logicalAtMs = run.logicalNowMs) {
    for (const target of targets) {
      run.targets.set(target.targetKey, zeroState(target, logicalAtMs, reason));
      run.eventLog.push({ kind: 'target-zero', logicalAtMs, targetKey: target.targetKey, reason });
    }
  }

  finalizeZero(run, reason = 'scene-final-zero') {
    this.zeroTargets(run, run.scene.outputTargets, reason, run.scene.totalDurationMs);
    run.status = reason === 'scene-duration-complete' ? 'completed' : 'stopped';
    run.reason = reason;
    run.leaseActive = false;
    run.logicalNowMs = Math.max(run.logicalNowMs, run.scene.totalDurationMs);
    run.finalZeroAcknowledged = this.allTargetsZero(run);
    run.eventLog.push({
      kind: 'scene-final-zero',
      logicalAtMs: run.logicalNowMs,
      reason,
      acknowledged: run.finalZeroAcknowledged,
      targetCount: run.targets.size,
    });
    this.audit?.record?.({ kind: 'scene-v2-final-zero', ok: run.finalZeroAcknowledged, runId: run.runId, reason });
    return this.publicRun(run);
  }

  allTargetsZero(run) {
    return [...run.targets.values()].every((state) => state.zero === true && state.active === false && Number(state.valuePercent || 0) === 0);
  }

  stop(runId, reason = 'scene-stop', { leaseId } = {}) {
    const run = this.requireRun(runId);
    this.assertLease(run, leaseId);
    if (run.status !== 'running' && run.status !== 'paused') {
      return { ok: true, stale: true, run: this.publicRun(run) };
    }
    run.leaseActive = false;
    run.status = 'stopped';
    run.reason = cleanReason(reason, 'scene-stop');
    this.zeroTargets(run, run.scene.outputTargets, run.reason, run.logicalNowMs);
    run.finalZeroAcknowledged = this.allTargetsZero(run);
    run.eventLog.push({
      kind: 'scene-stop',
      logicalAtMs: run.logicalNowMs,
      reason: run.reason,
      acknowledged: run.finalZeroAcknowledged,
    });
    run.eventLog.push({
      kind: 'scene-final-zero',
      logicalAtMs: run.logicalNowMs,
      reason: run.reason,
      acknowledged: run.finalZeroAcknowledged,
      targetCount: run.targets.size,
    });
    this.audit?.record?.({ kind: 'scene-v2-virtual-stop', ok: run.finalZeroAcknowledged, runId: run.runId, reason: run.reason });
    return { ok: true, stale: false, run: this.publicRun(run) };
  }

  disconnectSlot(runId, slotId, reason = 'slot-disconnected', { leaseId } = {}) {
    const run = this.requireRun(runId);
    this.assertLease(run, leaseId);
    const normalizedSlotId = String(slotId || '').trim();
    const slot = run.scene.deviceSlots.find((item) => item.id === normalizedSlotId);
    if (!slot) throw new XiaoNianError('SCENE_V2_RUNNER_SLOT_NOT_FOUND', 'Scene slot was not found', 404, { slotId });
    run.disconnectedSlots.add(normalizedSlotId);
    const slotTargets = run.scene.outputTargets.filter((target) => target.slotId === normalizedSlotId);
    this.zeroTargets(run, slotTargets, cleanReason(reason, 'slot-disconnected'), run.logicalNowMs);
    for (const target of slotTargets) run.fencedTargetKeys.add(target.targetKey);
    run.eventLog.push({
      kind: 'slot-disconnect',
      logicalAtMs: run.logicalNowMs,
      slotId: normalizedSlotId,
      policy: run.scene.policies.disconnect,
      targetCount: slotTargets.length,
    });
    if (run.scene.policies.disconnect === 'stop-scene') {
      return this.stop(runId, `disconnect:${normalizedSlotId}`, { leaseId });
    }
    if (run.scene.policies.disconnect === 'pause-scene-stop-target') {
      run.status = 'paused';
      run.leaseActive = false;
      return { ok: true, stale: false, run: this.publicRun(run) };
    }
    return { ok: true, stale: false, run: this.publicRun(run) };
  }

  status(runId) {
    return this.publicRun(this.requireRun(runId));
  }

  publicRun(run) {
    return {
      ok: true,
      runId: run.runId,
      sceneId: run.scene.id,
      sceneVersion: run.scene.version,
      revision: run.revision,
      leaseId: run.leaseId,
      leaseActive: run.leaseActive,
      status: run.status,
      reason: run.reason,
      logicalNowMs: run.logicalNowMs,
      totalDurationMs: run.scene.totalDurationMs,
      finalZeroAcknowledged: run.finalZeroAcknowledged,
      dispatch: RUNNER_DISPATCH,
      previewOnly: true,
      executionReady: false,
      outputTargets: [...run.targets.values()].sort((left, right) => left.targetKey.localeCompare(right.targetKey)),
      disconnectedSlots: [...run.disconnectedSlots].sort(),
      fencedTargetKeys: [...run.fencedTargetKeys].sort(),
      eventLog: run.eventLog.map(clone),
    };
  }
}

module.exports = {
  RUNNER_DISPATCH,
  SceneProjectV2VirtualRunner,
  compileSceneActions,
};
