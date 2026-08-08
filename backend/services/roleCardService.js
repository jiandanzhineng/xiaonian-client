'use strict';

const { randomUUID } = require('node:crypto');
const { XiaoNianError } = require('../errors');
const { DEFAULT_PROFILE, normalizeProfile } = require('./personaService');

const MAX_ROLE_CARD_BYTES = 256 * 1024;
const DEFAULT_PREVIEW_TTL_MS = 10 * 60 * 1000;
const DEFAULT_MAX_PREVIEWS = 16;
const MAX_TREE_DEPTH = 24;
const MAX_TREE_NODES = 4096;
const PROTOTYPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const NATIVE_ROOT_FIELDS = new Set(['format', 'version', 'profile']);
const V1_IDENTITY_FIELDS = new Set(['name', 'description', 'personality', 'first_mes']);
const V2_ROOT_FIELDS = new Set(['spec', 'spec_version', 'data']);
const V2_IDENTITY_FIELDS = new Set(['name', 'description', 'personality', 'first_mes', 'extensions']);
const XIAONIAN_EXTENSION_FIELDS = new Set(['intensity', 'rules']);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function roleCardError(code, message, status = 400, details) {
  return new XiaoNianError(code, message, status, details);
}

function assertSafeTree(root) {
  const stack = [{ value: root, depth: 0 }];
  let nodes = 0;
  while (stack.length) {
    const { value, depth } = stack.pop();
    nodes += 1;
    if (nodes > MAX_TREE_NODES || depth > MAX_TREE_DEPTH) {
      throw roleCardError('ROLE_CARD_COMPLEXITY_LIMIT', '角色卡结构过于复杂');
    }
    if (!value || typeof value !== 'object') continue;
    if (!Array.isArray(value) && !isPlainObject(value)) {
      throw roleCardError('ROLE_CARD_INVALID', '角色卡只能包含普通 JSON 数据');
    }
    for (const key of Object.keys(value)) {
      if (PROTOTYPE_KEYS.has(key)) {
        throw roleCardError('ROLE_CARD_PROTOTYPE_KEY_REJECTED', '角色卡包含不允许的结构字段');
      }
      stack.push({ value: value[key], depth: depth + 1 });
    }
  }
}

function parseCard(input, maxBytes) {
  if (typeof input === 'string') {
    const content = input.trim();
    if (!content) throw roleCardError('ROLE_CARD_INVALID', '角色卡内容不能为空');
    if (Buffer.byteLength(content, 'utf8') > maxBytes) {
      throw roleCardError('ROLE_CARD_TOO_LARGE', '角色卡超过大小上限', 413, { maxBytes });
    }
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch (_) {
      throw roleCardError('ROLE_CARD_JSON_INVALID', '角色卡不是有效的 JSON');
    }
    assertSafeTree(parsed);
    return parsed;
  }

  assertSafeTree(input);
  let serialized;
  try {
    serialized = JSON.stringify(input);
  } catch (_) {
    throw roleCardError('ROLE_CARD_INVALID', '角色卡无法转换为 JSON');
  }
  if (!serialized) throw roleCardError('ROLE_CARD_INVALID', '角色卡内容不能为空');
  if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
    throw roleCardError('ROLE_CARD_TOO_LARGE', '角色卡超过大小上限', 413, { maxBytes });
  }
  return input;
}

function unsupportedFields(input, allowed) {
  return Object.keys(input).filter((key) => !allowed.has(key));
}

function mergeSafetyRules(profile) {
  const normalized = normalizeProfile(profile, DEFAULT_PROFILE);
  const importedRules = profile.rules === undefined ? [] : normalized.rules;
  const rules = [];
  for (const rule of [...DEFAULT_PROFILE.rules, ...importedRules]) {
    if (!rules.includes(rule)) rules.push(rule);
    if (rules.length === 12) break;
  }
  return normalizeProfile({ ...normalized, rules }, DEFAULT_PROFILE);
}

function mappedString(target, field, value) {
  if (typeof value === 'string' && value.trim()) target[field] = value;
}

function normalizeNative(card) {
  const unknown = unsupportedFields(card, NATIVE_ROOT_FIELDS);
  if (unknown.length) {
    throw roleCardError('ROLE_CARD_FIELD_UNSUPPORTED', '小念角色卡包含不支持的顶层字段', 400, { fields: unknown });
  }
  if (card.version !== 1) throw roleCardError('ROLE_CARD_VERSION_UNSUPPORTED', '暂不支持该小念角色卡版本');
  if (!isPlainObject(card.profile)) throw roleCardError('ROLE_CARD_INVALID', '小念角色卡缺少有效的 profile');
  return { format: 'xiaonian', profile: mergeSafetyRules(card.profile), warnings: [] };
}

function xiaonianExtension(value) {
  if (!isPlainObject(value)) return {};
  const result = {};
  if (value.intensity !== undefined) result.intensity = value.intensity;
  if (value.rules !== undefined) result.rules = value.rules;
  return result;
}

function mapSillyTavernIdentity(data) {
  const profile = {};
  mappedString(profile, 'name', data.name);
  mappedString(profile, 'persona', data.description);
  mappedString(profile, 'style', data.personality);
  mappedString(profile, 'openingLine', data.first_mes);
  const extension = xiaonianExtension(data.extensions?.xiaonian);
  return mergeSafetyRules({ ...profile, ...extension });
}

function normalizeSillyTavernV1(card) {
  const ignored = unsupportedFields(card, V1_IDENTITY_FIELDS).length > 0;
  return {
    format: 'sillytavern-v1',
    profile: mapSillyTavernIdentity(card),
    warnings: ignored ? ['已忽略不属于角色身份的字段。'] : [],
  };
}

function normalizeSillyTavernV2(card) {
  if (!isPlainObject(card.data)) throw roleCardError('ROLE_CARD_INVALID', 'SillyTavern V2 角色卡缺少有效的 data');
  const extension = card.data.extensions?.xiaonian;
  const ignoredExtension = isPlainObject(extension)
    && unsupportedFields(extension, XIAONIAN_EXTENSION_FIELDS).length > 0;
  const ignored = unsupportedFields(card, V2_ROOT_FIELDS).length > 0
    || unsupportedFields(card.data, V2_IDENTITY_FIELDS).length > 0
    || ignoredExtension;
  return {
    format: 'sillytavern-v2',
    profile: mapSillyTavernIdentity(card.data),
    warnings: ignored ? ['已忽略不属于角色身份的字段。'] : [],
  };
}

function detectAndNormalize(card) {
  if (!isPlainObject(card)) throw roleCardError('ROLE_CARD_INVALID', '角色卡根节点必须是 JSON 对象');
  if (card.format === 'xiaonian-role-card') return normalizeNative(card);
  if (card.spec === 'chara_card_v2') return normalizeSillyTavernV2(card);
  if (typeof card.name === 'string' && ['description', 'personality', 'first_mes'].some((field) => Object.hasOwn(card, field))) {
    return normalizeSillyTavernV1(card);
  }
  throw roleCardError('ROLE_CARD_FORMAT_UNSUPPORTED', '暂不支持该角色卡格式');
}

class RoleCardService {
  constructor({
    personaService,
    now = Date.now,
    idFactory = randomUUID,
    maxBytes = MAX_ROLE_CARD_BYTES,
    previewTtlMs = DEFAULT_PREVIEW_TTL_MS,
    maxPreviews = DEFAULT_MAX_PREVIEWS,
  } = {}) {
    if (!personaService || typeof personaService.get !== 'function' || typeof personaService.save !== 'function') {
      throw new TypeError('RoleCardService requires a persona service');
    }
    this.personaService = personaService;
    this.now = now;
    this.idFactory = idFactory;
    this.maxBytes = Math.max(1024, Math.min(MAX_ROLE_CARD_BYTES, Number(maxBytes) || MAX_ROLE_CARD_BYTES));
    this.previewTtlMs = Math.max(1, Math.min(60 * 60 * 1000, Number(previewTtlMs) || DEFAULT_PREVIEW_TTL_MS));
    this.maxPreviews = Math.max(1, Math.min(64, Math.round(Number(maxPreviews) || DEFAULT_MAX_PREVIEWS)));
    this.previews = new Map();
  }

  pruneExpired(now = this.now()) {
    for (const [id, entry] of this.previews) {
      if (entry.expiresAt <= now) this.previews.delete(id);
    }
  }

  nextId() {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const id = String(this.idFactory() || '').trim().slice(0, 128);
      if (id && !this.previews.has(id)) return id;
    }
    throw roleCardError('ROLE_CARD_PREVIEW_ID_FAILED', '无法创建角色卡预览', 500);
  }

  preview(input) {
    const normalized = detectAndNormalize(parseCard(input, this.maxBytes));
    const now = this.now();
    this.pruneExpired(now);
    while (this.previews.size >= this.maxPreviews) {
      this.previews.delete(this.previews.keys().next().value);
    }
    const previewId = this.nextId();
    const expiresAt = now + this.previewTtlMs;
    this.previews.set(previewId, {
      format: normalized.format,
      profile: clone(normalized.profile),
      expiresAt,
    });
    return {
      ok: true,
      previewId,
      format: normalized.format,
      expiresAt,
      profile: clone(normalized.profile),
      warnings: [...normalized.warnings],
    };
  }

  apply({ previewId, confirmed } = {}) {
    if (confirmed !== true) {
      throw roleCardError('ROLE_CARD_CONFIRMATION_REQUIRED', '需要再次确认后才能替换当前角色');
    }
    const id = typeof previewId === 'string' ? previewId.trim().slice(0, 128) : '';
    if (!id) throw roleCardError('ROLE_CARD_PREVIEW_NOT_FOUND', '未找到角色卡预览', 404);
    const entry = this.previews.get(id);
    if (!entry) throw roleCardError('ROLE_CARD_PREVIEW_NOT_FOUND', '角色卡预览不存在或已使用', 404);
    this.previews.delete(id);
    if (entry.expiresAt <= this.now()) {
      throw roleCardError('ROLE_CARD_PREVIEW_EXPIRED', '角色卡预览已过期，请重新预览', 410);
    }
    const persona = this.personaService.save(entry.profile);
    return { ok: true, format: entry.format, persona };
  }

  export(format = 'xiaonian') {
    const profile = mergeSafetyRules(this.personaService.get());
    if (format === 'xiaonian') {
      return {
        ok: true,
        format,
        filename: 'xiaonian-role-card.json',
        mimeType: 'application/json',
        card: { format: 'xiaonian-role-card', version: 1, profile },
      };
    }
    if (format === 'sillytavern-v2') {
      return {
        ok: true,
        format,
        filename: 'xiaonian-sillytavern-v2.json',
        mimeType: 'application/json',
        card: {
          spec: 'chara_card_v2',
          spec_version: '2.0',
          data: {
            name: profile.name,
            description: profile.persona,
            personality: profile.style,
            first_mes: profile.openingLine,
            extensions: {
              xiaonian: { intensity: profile.intensity, rules: clone(profile.rules) },
            },
          },
        },
      };
    }
    throw roleCardError('ROLE_CARD_EXPORT_FORMAT_UNSUPPORTED', '暂不支持该角色卡导出格式');
  }
}

module.exports = {
  MAX_ROLE_CARD_BYTES,
  RoleCardService,
  assertSafeTree,
  detectAndNormalize,
};
