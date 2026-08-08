'use strict';

const crypto = require('crypto');
const { XiaoNianError } = require('../errors');
const { ReplayCompiler } = require('./replayCompiler');

const YCY_REPLAY_CAPABILITIES = Object.freeze(['ycy.speed', 'ycy.mode']);
const DGLAB_REPLAY_CAPABILITIES = Object.freeze(['dglab.pulse', 'dglab.clear']);
const RECORDING_FIELDS = Object.freeze(['id', 'name', 'events', 'steps', 'durationMs', 'tags', 'channels', 'source']);
const DGLAB_PULSE_FIELDS = Object.freeze(['id', 'name', 'channel', 'frames', 'waveform', 'samples', 'data', 'durationMs', 'frequency', 'frequencyHz', 'version', 'tags', 'source']);
const PLAYBACK_FIELDS = new Set(['recording', 'recordingId', 'deviceId', 'deviceType', 'previewConfirmed', ...RECORDING_FIELDS]);
const DGLAB_PLAYBACK_FIELDS = new Set(['pulse', 'deviceId', 'deviceType', 'previewConfirmed', ...DGLAB_PULSE_FIELDS]);

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function cleanId(value, fallback) {
  return String(value || fallback || '').trim().slice(0, 120).replace(/[^a-zA-Z0-9:_-]+/g, '-');
}

function ycyRecordingInput(input = {}) {
  const source = input.recording && typeof input.recording === 'object' && !Array.isArray(input.recording)
    ? input.recording
    : input;
  const recording = {};
  for (const field of RECORDING_FIELDS) {
    if (source[field] !== undefined) recording[field] = source[field];
  }
  return recording;
}

function dglabPulseInput(input = {}) {
  const source = input.pulse && typeof input.pulse === 'object' && !Array.isArray(input.pulse)
    ? input.pulse
    : input;
  const pulse = {};
  for (const field of DGLAB_PULSE_FIELDS) {
    if (source[field] !== undefined) pulse[field] = source[field];
  }
  return pulse;
}

function outputCapabilityForAction(action = {}) {
  return action.capability === 'dglab.clear' ? 'dglab.pulse' : action.capability;
}

function actionKey(action = {}) {
  return `${outputCapabilityForAction(action)}:${action.channel || ''}`;
}

function assertPlaybackEnvelope(input = {}, allowedFields = PLAYBACK_FIELDS) {
  const unknown = Object.keys(input || {}).filter((key) => !allowedFields.has(key));
  if (unknown.length) {
    throw new XiaoNianError('REPLAY_PLAYER_FIELD_UNSUPPORTED', '回放播放请求包含不支持字段', 400, { fields: unknown });
  }
}

class ReplayPlayer {
  constructor({
    replayCompiler = new ReplayCompiler(),
    outputScheduler,
    audit,
    now = () => Date.now(),
    setTimeoutFn = setTimeout,
    clearTimeoutFn = clearTimeout,
    latencyDiagnostics,
  } = {}) {
    if (!outputScheduler || typeof outputScheduler.start !== 'function' || typeof outputScheduler.stop !== 'function') {
      throw new TypeError('ReplayPlayer requires an outputScheduler');
    }
    this.compiler = replayCompiler;
    this.output = outputScheduler;
    this.audit = audit || null;
    this.now = now;
    this.setTimeoutFn = setTimeoutFn;
    this.clearTimeoutFn = clearTimeoutFn;
    this.playbacks = new Map();
    this.latency = latencyDiagnostics || null;
  }

  recordLatency(mark, entry = {}) {
    if (!this.latency || mark === undefined) return;
    this.latency.record({ ...entry, durationMs: this.latency.elapsed(mark) });
  }

  assertPreview(input = {}) {
    if (input.previewConfirmed !== true) {
      throw new XiaoNianError('REPLAY_PREVIEW_REQUIRED', '请先预览并确认回放计划', 403);
    }
  }

  assertPreviewPlanContract(plan = {}) {
    if (plan.requiresUserPreview !== true || plan.previewOnly !== true) {
      throw new XiaoNianError('REPLAY_PLAYER_PREVIEW_CONTRACT_REQUIRED', '回放计划必须保留预览确认合同', 400);
    }
    const actions = Array.isArray(plan.actions) ? plan.actions : [];
    if (!actions.length) throw new XiaoNianError('REPLAY_PLAYER_ACTIONS_REQUIRED', '回放计划没有可播放动作', 400);
    return actions;
  }

  assertPlayableYcyPlan(plan = {}) {
    if (plan?.kind !== 'cross-brand-replay-plan' || plan?.brand !== 'YCY/Yokonex') {
      throw new XiaoNianError('REPLAY_PLAYER_BRAND_UNSUPPORTED', '本轮只支持 YCY/Yokonex 与 DG-Lab pulse 回放播放', 400);
    }
    const actions = this.assertPreviewPlanContract(plan);
    for (const action of actions) {
      if (!YCY_REPLAY_CAPABILITIES.includes(action?.capability)) {
        throw new XiaoNianError('REPLAY_PLAYER_CAPABILITY_UNSUPPORTED', '回放播放器不接受未验收能力', 400, { capability: action?.capability });
      }
      if (!['set', 'stop'].includes(action.action)) {
        throw new XiaoNianError('REPLAY_PLAYER_ACTION_UNSUPPORTED', '回放播放器不接受未验收动作', 400, { action: action.action });
      }
    }
  }

  assertPlayableDglabPlan(plan = {}) {
    if (plan?.kind !== 'cross-brand-replay-plan' || plan?.brand !== 'DG-Lab') {
      throw new XiaoNianError('REPLAY_PLAYER_BRAND_UNSUPPORTED', '本轮只支持 YCY/Yokonex 与 DG-Lab pulse 回放播放', 400);
    }
    const actions = this.assertPreviewPlanContract(plan);
    for (const action of actions) {
      if (!DGLAB_REPLAY_CAPABILITIES.includes(action?.capability)) {
        throw new XiaoNianError('REPLAY_PLAYER_CAPABILITY_UNSUPPORTED', 'DG-Lab 回放播放器不接受未验收能力', 400, { capability: action?.capability });
      }
      if (action.capability === 'dglab.pulse' && action.action !== 'append') {
        throw new XiaoNianError('REPLAY_PLAYER_ACTION_UNSUPPORTED', 'DG-Lab pulse 只能通过 append 播放', 400, { action: action.action });
      }
      if (action.capability === 'dglab.clear' && action.action !== 'stop') {
        throw new XiaoNianError('REPLAY_PLAYER_ACTION_UNSUPPORTED', 'DG-Lab clear 只能通过 stop 清空', 400, { action: action.action });
      }
    }
  }

  assertPlayablePlan(plan = {}) {
    if (plan?.brand === 'YCY/Yokonex') return this.assertPlayableYcyPlan(plan);
    if (plan?.brand === 'DG-Lab') return this.assertPlayableDglabPlan(plan);
    throw new XiaoNianError('REPLAY_PLAYER_BRAND_UNSUPPORTED', '本轮只支持 YCY/Yokonex 与 DG-Lab pulse 回放播放', 400, { brand: plan?.brand });
  }

  createPlayback(plan, input = {}) {
    const playbackId = cleanId('', `replay-${crypto.randomBytes(6).toString('hex')}`);
    const playback = {
      playbackId,
      planId: plan.id,
      brand: plan.brand,
      startedAt: new Date(this.now()).toISOString(),
      deviceId: String(input.deviceId || '').trim(),
      deviceType: String(input.deviceType || '').trim(),
      durationMs: plan.durationMs,
      actionCount: plan.actionCount,
      timers: [],
      activeOutputs: new Map(),
      pending: new Set(),
      cancelled: false,
    };
    this.playbacks.set(playbackId, playback);
    return playback;
  }

  async playYcyRecording(input = {}) {
    this.assertPreview(input);
    assertPlaybackEnvelope(input);
    const recording = ycyRecordingInput(input);
    const plan = this.compiler.compileYcyRecording(recording);
    return this.playPlan(plan, input);
  }

  async playDglabPulse(input = {}) {
    this.assertPreview(input);
    assertPlaybackEnvelope(input, DGLAB_PLAYBACK_FIELDS);
    const pulse = dglabPulseInput(input);
    const plan = this.compiler.compileDglabPulse(pulse);
    return this.playPlan(plan, input);
  }

  async playPlan(plan, input = {}) {
    const latencyMark = this.latency?.mark();
    let latencyError = null;
    try {
      this.assertPreview(input);
      this.assertPlayablePlan(plan);
      const playback = this.createPlayback(plan, input);
      try {
        const immediate = [];
        for (const action of plan.actions) {
          const delayMs = Math.max(0, Math.round(Number(action.atMs) || 0));
          if (delayMs === 0) {
            immediate.push(action);
            continue;
          }
          const timer = this.setTimeoutFn(() => {
            if (!this.playbacks.has(playback.playbackId) || playback.cancelled) return;
            void this.runAction(playback, action).catch((error) => {
              void this.failPlayback(playback, error, action);
            });
          }, delayMs);
          timer?.unref?.();
          playback.timers.push(timer);
        }
        const finalTimer = this.setTimeoutFn(() => {
          this.finishPlayback(playback, 'duration-elapsed');
        }, Math.max(0, Math.round(Number(plan.durationMs) || 0)));
        finalTimer?.unref?.();
        playback.timers.push(finalTimer);
        for (const action of immediate) await this.runAction(playback, action);
        this.audit?.record({
          kind: 'replay-playback',
          ok: true,
          playbackId: playback.playbackId,
          planId: plan.id,
          brand: plan.brand,
          actionCount: plan.actionCount,
          durationMs: plan.durationMs,
        });
        return {
          ok: true,
          playbackId: playback.playbackId,
          planId: plan.id,
          brand: plan.brand,
          durationMs: plan.durationMs,
          actionCount: plan.actionCount,
          source: clone(plan.source),
          dispatch: 'outputScheduler-confirmed-preview',
        };
      } catch (error) {
        await this.stop(playback.playbackId, 'replay-start-failed').catch(() => {});
        throw error;
      }
    } catch (error) {
      latencyError = error;
      throw error;
    } finally {
      this.recordLatency(latencyMark, {
        kind: 'replay',
        stage: 'player.play',
        source: plan?.brand,
        ok: !latencyError,
        code: latencyError?.code,
      });
    }
  }

  track(playback, promise) {
    playback.pending.add(promise);
    promise.then(
      () => playback.pending.delete(promise),
      () => playback.pending.delete(promise),
    );
    return promise;
  }

  async runAction(playback, action = {}) {
    if (!this.playbacks.has(playback.playbackId) || playback.cancelled) return { ok: true, stale: true };
    const key = actionKey(action);
    const outputCapability = outputCapabilityForAction(action);
    if (action.action === 'stop') {
      const current = playback.activeOutputs.get(key);
      const stopped = await this.track(playback, this.output.stop({
        deviceId: current?.deviceId || playback.deviceId,
        deviceType: playback.deviceType,
        capability: outputCapability,
        channel: action.channel,
        source: 'replay-stop',
        expectedGeneration: current?.scheduleId,
      }));
      playback.activeOutputs.delete(key);
      return stopped;
    }
    const started = await this.track(playback, this.output.start({
      deviceId: playback.deviceId,
      deviceType: playback.deviceType,
      capability: outputCapability,
      channel: action.channel,
      durationMs: action.durationMs ?? action.input?.durationMs,
      ...(action.input || {}),
      source: 'replay',
    }));
    if (!this.playbacks.has(playback.playbackId) || playback.cancelled) {
      await this.output.stop({
        deviceId: started.deviceId,
        capability: started.capability,
        channel: started.channel,
        source: 'replay-cancelled',
        expectedGeneration: started.scheduleId,
      }).catch(() => {});
      return { ok: true, stale: true, cancelled: true };
    }
    playback.activeOutputs.set(key, {
      deviceId: started.deviceId,
      capability: started.capability,
      channel: started.channel,
      scheduleId: started.scheduleId,
    });
    return started;
  }

  clearTimers(playback) {
    for (const timer of playback.timers) this.clearTimeoutFn(timer);
    playback.timers = [];
  }

  finishPlayback(playback, reason = 'complete') {
    if (!this.playbacks.has(playback.playbackId)) return { ok: true, stale: true };
    this.clearTimers(playback);
    this.playbacks.delete(playback.playbackId);
    this.audit?.record({ kind: 'replay-playback-complete', ok: true, playbackId: playback.playbackId, reason });
    return { ok: true, playbackId: playback.playbackId, reason };
  }

  async failPlayback(playback, error, action = {}) {
    if (!this.playbacks.has(playback.playbackId)) return;
    playback.cancelled = true;
    this.clearTimers(playback);
    this.audit?.record({
      kind: 'replay-playback',
      ok: false,
      playbackId: playback.playbackId,
      planId: playback.planId,
      capability: action.capability,
      channel: action.channel,
      code: error?.code,
      error: error?.message,
    });
    await this.stop(playback.playbackId, 'replay-action-failed').catch(() => {});
  }

  async stop(playbackId, reason = 'replay-stop') {
    const latencyMark = this.latency?.mark();
    let latencyError = null;
    let playback = null;
    try {
      playback = this.playbacks.get(String(playbackId));
      if (!playback) return { ok: true, stale: true };
      playback.cancelled = true;
      this.clearTimers(playback);
      this.playbacks.delete(playback.playbackId);
      const active = [...playback.activeOutputs.values()];
      playback.activeOutputs.clear();
      const stopped = [];
      const failures = [];
      for (const item of active) {
        try {
          stopped.push(await this.output.stop({
            deviceId: item.deviceId,
            capability: item.capability,
            channel: item.channel,
            source: reason,
            expectedGeneration: item.scheduleId,
          }));
        } catch (error) {
          failures.push({ code: error?.code, message: error?.message, capability: item.capability, channel: item.channel });
        }
      }
      this.audit?.record({ kind: 'replay-playback-stop', ok: failures.length === 0, playbackId: playback.playbackId, reason, stopped: stopped.length, failures });
      if (failures.length) {
        throw new XiaoNianError('REPLAY_STOP_FAILED', '回放停止未能确认所有通道停止', 503, { failures });
      }
      return { ok: true, playbackId: playback.playbackId, reason, stopped };
    } catch (error) {
      latencyError = error;
      throw error;
    } finally {
      this.recordLatency(latencyMark, {
        kind: 'replay',
        stage: 'player.stop',
        source: playback?.brand,
        ok: !latencyError,
        code: latencyError?.code,
      });
    }
  }

  cancelAll(reason = 'replay-cancel-all') {
    const ids = [...this.playbacks.keys()];
    for (const id of ids) {
      const playback = this.playbacks.get(id);
      if (!playback) continue;
      playback.cancelled = true;
      this.clearTimers(playback);
      this.playbacks.delete(id);
    }
    if (ids.length) this.audit?.record({ kind: 'replay-playback-cancel-all', ok: true, reason, count: ids.length });
    return { ok: true, reason, count: ids.length };
  }

  shutdown(reason = 'backend-shutdown') {
    return this.cancelAll(reason);
  }
}

module.exports = {
  ReplayPlayer,
  ycyRecordingInput,
};
