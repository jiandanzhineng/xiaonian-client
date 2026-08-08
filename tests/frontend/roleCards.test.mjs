import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  MAX_ROLE_CARD_FILE_BYTES,
  roleCardImportPayload,
  sanitizedRoleCardText,
  validateRoleCardFile,
} from '../../frontend/src/roleCards.mjs';
import { XiaoNianApi } from '../../frontend/src/api/client.mjs';
import { createXiaoNianRuntime } from '../../frontend/src/runtime.mjs';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('role-card frontend contract', () => {
  test('accepts bounded JSON files and rejects wrong, empty or oversized files', () => {
    assert.deepEqual(validateRoleCardFile({ name: 'xiaonian.json', type: 'application/json', size: 20 }), { ok: true });
    assert.deepEqual(validateRoleCardFile({ name: 'legacy.JSON', type: '', size: 20 }), { ok: true });
    assert.throws(() => validateRoleCardFile({ name: 'card.yaml', type: 'text/yaml', size: 20 }), /JSON/);
    assert.throws(() => validateRoleCardFile({ name: 'card.json', type: 'application/json', size: 0 }), /空文件/);
    assert.throws(
      () => validateRoleCardFile({ name: 'card.json', type: 'application/json', size: MAX_ROLE_CARD_FILE_BYTES + 1 }),
      /大小上限/,
    );
    assert.deepEqual(roleCardImportPayload(' {"name":"小念"} '), { content: '{"name":"小念"}' });
    assert.throws(() => roleCardImportPayload('not json'), /JSON/);
    const sanitized = sanitizedRoleCardText({
      name: '清洗角色',
      persona: '保留人物描述',
      style: '简短',
      intensity: 'low',
      openingLine: '你好',
      rules: ['保留规则'],
      systemPrompt: 'must-not-render',
      privateExtension: { secret: 'must-not-render' },
    });
    assert.equal(sanitized.includes('must-not-render'), false);
    assert.deepEqual(Object.keys(JSON.parse(sanitized).profile), ['name', 'persona', 'style', 'intensity', 'openingLine', 'rules']);
  });

  test('uses only relative preview, apply, persona and export routes', async () => {
    const calls = [];
    const client = new XiaoNianApi({
      fetchImpl: async (url, options = {}) => {
        calls.push({ url, options });
        return jsonResponse({ ok: true, persona: { name: '小念' }, card: {}, filename: 'role.json' });
      },
    });
    await client.persona();
    await client.previewRoleCard({ content: '{"name":"小念"}' });
    await client.applyRoleCard({ previewId: 'preview one', confirmed: true });
    await client.exportRoleCard('sillytavern-v2');
    assert.deepEqual(calls.map((call) => call.url), [
      '/api/persona',
      '/api/role-cards/preview',
      '/api/role-cards/apply',
      '/api/role-cards/export?format=sillytavern-v2',
    ]);
    assert.equal(calls.some((call) => /5278|3000|token|secret|device/i.test(call.url)), false);
    assert.equal(JSON.parse(calls[2].options.body).confirmed, true);
  });

  test('invalidates stale preview on edit and requires a second explicit apply action', async () => {
    const calls = [];
    const api = {
      async persona() { return { ok: true, persona: { name: '当前小念', persona: '当前描述', style: '当前风格', rules: [] } }; },
      async previewRoleCard(input) {
        calls.push(['preview', input]);
        return {
          ok: true,
          previewId: 'preview-1',
          format: 'sillytavern-v2',
          profile: { name: '新小念', persona: '新描述', style: '新风格', intensity: 'auto', openingLine: '', rules: [] },
          warnings: ['已忽略不属于角色身份的字段。'],
        };
      },
      async applyRoleCard(input) {
        calls.push(['apply', input]);
        return { ok: true, persona: { name: '新小念', persona: '新描述', style: '新风格', rules: [] } };
      },
    };
    const runtime = createXiaoNianRuntime({ api, windowRef: {}, documentRef: {}, storage: null });
    await runtime.loadRoleCardCurrent();
    assert.equal(runtime.state.roleCardCurrent.name, '当前小念');

    await runtime.previewRoleCardJson('{"spec":"chara_card_v2","data":{"name":"新小念"}}');
    assert.equal(runtime.state.roleCardPreview.previewId, 'preview-1');
    assert.equal(runtime.state.roleCardArmed, false);
    assert.equal(runtime.state.notice.message, '');
    assert.deepEqual(await runtime.armOrApplyRoleCard(), { armed: true });
    assert.equal(runtime.state.roleCardArmed, true);
    assert.equal(calls.filter(([kind]) => kind === 'apply').length, 0);

    runtime.invalidateRoleCardPreview();
    assert.equal(runtime.state.roleCardPreview, null);
    assert.equal(runtime.state.roleCardArmed, false);
    assert.equal(await runtime.armOrApplyRoleCard(), null);

    await runtime.previewRoleCardJson('{"name":"新小念","description":"新描述"}');
    await runtime.armOrApplyRoleCard();
    const applied = await runtime.armOrApplyRoleCard();
    assert.equal(applied.persona.name, '新小念');
    assert.equal(runtime.state.roleCardCurrent.name, '新小念');
    assert.equal(runtime.state.roleCardPreview, null);
    assert.equal(runtime.state.roleCardArmed, false);
    assert.deepEqual(calls.at(-1), ['apply', { previewId: 'preview-1', confirmed: true }]);
    runtime.dispose();
  });

  test('exports both formats as bounded JSON downloads without exposing a backend URL', async () => {
    const downloads = [];
    const revoked = [];
    const documentRef = {
      createElement(tag) {
        assert.equal(tag, 'a');
        return {
          click() { downloads.push({ href: this.href, download: this.download }); },
          remove() {},
        };
      },
      body: { append() {} },
    };
    const windowRef = {
      Blob,
      URL: {
        createObjectURL(blob) {
          assert.equal(blob.type, 'application/json');
          return `blob:role-${downloads.length + 1}`;
        },
        revokeObjectURL(url) { revoked.push(url); },
      },
    };
    const api = {
      async exportRoleCard(format) {
        return {
          ok: true,
          filename: format === 'xiaonian' ? 'xiaonian-role-card.json' : 'sillytavern-role-card.json',
          mimeType: 'application/json',
          card: format === 'xiaonian' ? { format: 'xiaonian-role-card', version: 1 } : { spec: 'chara_card_v2' },
        };
      },
    };
    const runtime = createXiaoNianRuntime({ api, windowRef, documentRef, storage: null, setTimeoutFn: (fn) => { fn(); return 1; } });
    await runtime.exportRoleCard('xiaonian');
    await runtime.exportRoleCard('sillytavern-v2');
    assert.deepEqual(downloads.map(({ download }) => download), ['xiaonian-role-card.json', 'sillytavern-role-card.json']);
    assert.deepEqual(revoked, ['blob:role-1', 'blob:role-2']);
    runtime.dispose();
  });
});
