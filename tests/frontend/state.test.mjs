import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  compactDeviceName,
  createOutputPayload,
  deriveOutputPermission,
  deviceOnline,
  formatMetricValue,
  normalizeHistory,
  normalizeWaveformBars,
  watchdogView,
} from '../../frontend/src/state.mjs';

const settings = {
  enabled: true,
  safetyConsentAccepted: true,
  strengthEnabled: true,
  shockEnabled: true,
  strengthMax: 50,
  voltageMax: 20,
  minDurationMs: 200,
  maxDurationMs: 5000,
};

const device = { id: 'virtual-1', online: true, capabilities: ['strength', 'shock'] };
const ycyDevice = { id: 'ycy-1', online: true, capabilities: ['ycy.speed', 'ycy.mode'] };
const dglabDevice = { id: 'dg-1', online: true, capabilities: ['dglab.pulse', 'dglab.intensity'] };
const status = { gatewayReachable: true, watchdog: { state: 'idle', valid: false } };

describe('frontend fail-closed state', () => {
  test('unknown runtime state never enables output', () => {
    const result = deriveOutputPermission({});
    assert.equal(result.allowed, false);
    assert.ok(result.reasons.includes('小念服务未连接'));
    assert.ok(result.reasons.includes('安全保护不可用'));
  });

  test('a cached device cannot be controlled after its refresh fails', () => {
    const result = deriveOutputPermission({ backendOnline: true, devicesFresh: false, status, settings, device, capability: 'strength' });
    assert.equal(result.allowed, false);
    assert.ok(result.reasons.includes('设备状态尚未确认'));
  });

  test('idle watchdog is valid before first output but blocked or expired active watchdog is not', () => {
    const idle = deriveOutputPermission({ backendOnline: true, devicesFresh: true, status, settings, device, capability: 'strength' });
    const blocked = deriveOutputPermission({
      backendOnline: true,
      devicesFresh: true,
      status: { ...status, watchdog: { state: 'blocked', valid: false } },
      settings,
      device,
      capability: 'strength',
    });
    const expiredActive = deriveOutputPermission({
      backendOnline: true,
      devicesFresh: true,
      status: { ...status, watchdog: { state: 'active', valid: false } },
      settings,
      device,
      capability: 'strength',
    });
    assert.equal(idle.allowed, true);
    assert.equal(blocked.allowed, false);
    assert.equal(expiredActive.allowed, false);
    assert.ok(blocked.reasons.includes('安全保护不可用'));
    assert.ok(expiredActive.reasons.includes('安全保护不可用'));
  });

  test('online state must be explicitly reported', () => {
    assert.equal(deviceOnline({ id: 'unknown' }), false);
    assert.equal(deviceOnline({ id: 'online', connected: true }), true);
    assert.equal(deviceOnline({ id: 'offline', connected: false }), false);
  });

  test('live metrics use bounded stable precision instead of leaking sensor floats into compact UI', () => {
    assert.equal(formatMetricValue(78.3394317626953), '78.3');
    assert.equal(formatMetricValue(-0.0001), '0');
    assert.equal(formatMetricValue(12.3456, 2), '12.35');
    assert.equal(formatMetricValue(Number.NaN), '—');
    assert.equal(formatMetricValue(1.23456, 99), '1.235');
  });

  test('compact device names preserve short names and replace long brand labels without truncation', () => {
    assert.equal(compactDeviceName({ id: 'short-1', name: '卧室设备' }), '卧室设备');
    assert.equal(compactDeviceName({ id: 'ycy-1', name: 'GDDZ YCY/Yokonex virtual FJB', brand: 'YCY/Yokonex', model: 'FJB' }), 'YCY FJB');
    assert.equal(compactDeviceName({ id: 'dg-2', name: 'A very long DG-Lab development fixture', brand: 'DG-Lab', model: 'Coyote 3' }), 'DG-Lab Coyote 3');
    assert.equal(compactDeviceName({ id: 'unknown-9876', name: 'A very long unnamed device without family metadata' }), '设备 · 9876');
  });

  test('frontend payload clamps to configured limits without trusting form bounds', () => {
    assert.deepEqual(
      createOutputPayload({ device, capability: 'shock', value: 999, durationMs: 999999, settings }),
      { deviceId: 'virtual-1', capability: 'shock', value: 20, durationMs: 5000 },
    );
    assert.throws(
      () => createOutputPayload({ device, capability: 'strength', value: Number.NaN, durationMs: 1000, settings }),
      /输出值必须大于 0/,
    );
    const zeroLimit = { ...settings, strengthMax: 0 };
    assert.equal(
      deriveOutputPermission({ backendOnline: true, devicesFresh: true, status, settings: zeroLimit, device, capability: 'strength' }).allowed,
      false,
    );
    assert.throws(
      () => createOutputPayload({ device, capability: 'strength', value: 1, durationMs: 1000, settings: zeroLimit }),
      /输出上限为 0/,
    );
  });

  test('YCY replay capabilities use the same visible fail-closed safety explanation', () => {
    const ycySettings = { ...settings, ycyEnabled: true, ycySpeedRawMax: 20, ycyModeMax: 7 };
    assert.equal(
      deriveOutputPermission({ backendOnline: true, devicesFresh: true, status, settings: ycySettings, device: ycyDevice, capability: 'ycy.speed' }).allowed,
      true,
    );
    const disabled = deriveOutputPermission({
      backendOnline: true,
      devicesFresh: true,
      status,
      settings: { ...ycySettings, ycyEnabled: false },
      device: ycyDevice,
      capability: 'ycy.mode',
    });
    assert.equal(disabled.allowed, false);
    assert.ok(disabled.reasons.includes('YCY/Yokonex 通道已关闭'));
    const unsupported = deriveOutputPermission({ backendOnline: true, devicesFresh: true, status, settings: ycySettings, device, capability: 'ycy.speed' });
    assert.equal(unsupported.allowed, false);
    assert.ok(unsupported.reasons.includes('设备不支持当前通道'));
    const paused = deriveOutputPermission({
      backendOnline: true,
      devicesFresh: true,
      status: {
        ...status,
        ycyPause: {
          paused: true,
          remainingMs: 12_500,
          pauseUntil: '2026-08-08T12:00:12.500Z',
          reason: 'visual-test',
          targetDeviceId: 'secret-target-should-not-render',
        },
      },
      settings: ycySettings,
      device: ycyDevice,
      capability: 'ycy.speed',
    });
    assert.equal(paused.allowed, false);
    assert.ok(paused.reasons.includes('YCY/Yokonex 定时暂停中'));
    assert.doesNotMatch(JSON.stringify(paused), /secret-target|targetDeviceId|visual-test/);
  });

  test('DG-Lab replay capabilities use the same visible fail-closed safety explanation', () => {
    const dglabSettings = { ...settings, dglabEnabled: true, dglabIntensityMax: 80 };
    assert.equal(
      deriveOutputPermission({ backendOnline: true, devicesFresh: true, status, settings: dglabSettings, device: dglabDevice, capability: 'dglab.pulse' }).allowed,
      true,
    );
    const disabled = deriveOutputPermission({
      backendOnline: true,
      devicesFresh: true,
      status,
      settings: { ...dglabSettings, dglabEnabled: false },
      device: dglabDevice,
      capability: 'dglab.pulse',
    });
    assert.equal(disabled.allowed, false);
    assert.ok(disabled.reasons.includes('DG-Lab 通道已关闭'));
    const unsupported = deriveOutputPermission({ backendOnline: true, devicesFresh: true, status, settings: dglabSettings, device, capability: 'dglab.pulse' });
    assert.equal(unsupported.allowed, false);
    assert.ok(unsupported.reasons.includes('设备不支持当前通道'));
    const zeroLimit = deriveOutputPermission({
      backendOnline: true,
      devicesFresh: true,
      status,
      settings: { ...dglabSettings, dglabIntensityMax: 0 },
      device: dglabDevice,
      capability: 'dglab.pulse',
    });
    assert.equal(zeroLimit.allowed, false);
    assert.ok(zeroLimit.reasons.includes('输出上限尚未确认'));
  });

  test('long and markup-like chat text remains plain data without truncation', () => {
    const content = `<img src=x onerror=alert(1)>${'长文本'.repeat(2500)}`;
    const rows = normalizeHistory({ history: [{ role: 'assistant', content }, { role: 'system', content: 'drop' }] });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].content, content);
    assert.ok(rows[0].content.length > 5000);
  });

  test('waveform previews remain bounded and tolerate invalid samples', () => {
    const bars = normalizeWaveformBars([0, -3, 25, Number.NaN, 150, ...Array.from({ length: 100 }, (_, index) => index)], 20);
    assert.equal(bars.length, 20);
    assert.ok(bars.every((value) => Number.isFinite(value) && value >= 0 && value <= 100));
  });

  test('missing watchdog fields have an explicit unsafe presentation', () => {
    assert.deepEqual(watchdogView(), { tone: 'warning', label: '未知', detail: '尚未确认安全保护状态' });
  });
});
