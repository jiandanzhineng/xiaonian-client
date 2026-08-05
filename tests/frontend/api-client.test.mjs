import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ApiError, XiaoNianApi } from '../../frontend/src/api/client.mjs';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('frontend API client', () => {
  test('uses only the relative XiaoNian backend seam', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true });
      },
    });
    await client.startOutput({ deviceId: 'virtual one', capability: 'strength', value: 10, durationMs: 500 });
    await client.stopAll();
    assert.deepEqual(calls.map((call) => call.url), ['/api/output/start', '/api/output/stop-all']);
    assert.equal(calls.some((call) => /5278|3000/.test(call.url)), false);
    assert.deepEqual(JSON.parse(calls[0].options.body), { deviceId: 'virtual one', capability: 'strength', value: 10, durationMs: 500 });
  });

  test('preserves structured backend failures', async () => {
    const client = new XiaoNianApi({
      fetchImpl: async () => jsonResponse({ ok: false, error: { code: 'WATCHDOG_BLOCKED', message: '设备保护已锁定', details: { failures: 2 } } }, 503),
    });
    await assert.rejects(
      client.startOutput({}),
      (error) => error instanceof ApiError
        && error.code === 'WATCHDOG_BLOCKED'
        && error.status === 503
        && error.details.failures === 2,
    );
  });

  test('invalid success bodies and network failures never become optimistic success', async () => {
    const invalid = new XiaoNianApi({ fetchImpl: async () => new Response('<html>wrong service</html>', { status: 200 }) });
    const offline = new XiaoNianApi({ fetchImpl: async () => { throw new Error('ECONNREFUSED'); } });
    await assert.rejects(invalid.health(), (error) => error.code === 'INVALID_RESPONSE');
    await assert.rejects(offline.health(), (error) => error.code === 'BACKEND_UNREACHABLE');
  });

  test('path parameters and queries are encoded', async () => {
    const urls = [];
    const client = new XiaoNianApi({ fetchImpl: async (url) => { urls.push(url); return jsonResponse({ ok: true }); } });
    await client.history('session/with spaces');
    await client.waveforms('舒缓 & pulse');
    assert.deepEqual(urls, ['/api/chat/history/session%2Fwith%20spaces', '/api/waveforms?q=%E8%88%92%E7%BC%93%20%26%20pulse']);
  });
});
