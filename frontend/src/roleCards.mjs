export const MAX_ROLE_CARD_FILE_BYTES = 256 * 1024;

const JSON_MEDIA_TYPES = new Set(['', 'application/json', 'text/json', 'text/plain']);

function utf8Bytes(value) {
  return new TextEncoder().encode(String(value || '')).byteLength;
}

export function validateRoleCardFile(file) {
  const name = String(file?.name || '');
  const type = String(file?.type || '').split(';', 1)[0].trim().toLowerCase();
  const size = Number(file?.size);
  if (!name.toLowerCase().endsWith('.json') || !JSON_MEDIA_TYPES.has(type)) {
    throw new TypeError('请选择 JSON 角色卡文件');
  }
  if (!Number.isFinite(size) || size <= 0) throw new TypeError('角色卡是空文件');
  if (size > MAX_ROLE_CARD_FILE_BYTES) throw new TypeError('角色卡超过 256 KiB 大小上限');
  return { ok: true };
}

export function roleCardImportPayload(value) {
  if (typeof value !== 'string') throw new TypeError('角色卡内容必须是 JSON 文本');
  const content = value.trim();
  if (!content) throw new TypeError('角色卡内容不能为空');
  if (utf8Bytes(content) > MAX_ROLE_CARD_FILE_BYTES) throw new TypeError('角色卡超过 256 KiB 大小上限');
  try {
    JSON.parse(content);
  } catch (_) {
    throw new TypeError('角色卡不是有效的 JSON');
  }
  return { content };
}

export function sanitizedRoleCardText(profile = {}) {
  const safeProfile = {
    name: typeof profile.name === 'string' ? profile.name : '',
    persona: typeof profile.persona === 'string' ? profile.persona : '',
    style: typeof profile.style === 'string' ? profile.style : '',
    intensity: typeof profile.intensity === 'string' ? profile.intensity : 'auto',
    openingLine: typeof profile.openingLine === 'string' ? profile.openingLine : '',
    rules: Array.isArray(profile.rules) ? profile.rules.filter((rule) => typeof rule === 'string').slice(0, 12) : [],
  };
  return JSON.stringify({ format: 'xiaonian-role-card', version: 1, profile: safeProfile }, null, 2);
}

export function roleCardFormatLabel(format) {
  if (format === 'xiaonian') return '小念 JSON';
  if (format === 'sillytavern-v1') return 'SillyTavern V1';
  if (format === 'sillytavern-v2') return 'SillyTavern V2';
  return '待识别';
}
