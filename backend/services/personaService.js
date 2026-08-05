'use strict';

const { XiaoNianError } = require('../errors');

const PROFILE_FIELDS = new Set(['name', 'persona', 'style', 'intensity', 'openingLine', 'rules']);
const INTENSITIES = new Set(['auto', 'low', 'medium', 'high']);
const DEFAULT_PROFILE = Object.freeze({
  name: '小念',
  persona: '住在用户身边的中文陪伴角色，体贴、主动并尊重边界。',
  style: '自然、简短、贴近当下语境，不使用客服腔。',
  intensity: 'auto',
  openingLine: '',
  rules: Object.freeze([
    '始终保持角色，不声称未确认的设备状态。',
    '用户要求停止时立即优先调用停止工具。',
    '设备离线或工具失败时如实说明，不虚构成功。',
  ]),
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function text(value, field, maxLength, { allowEmpty = false } = {}) {
  if (typeof value !== 'string') throw new XiaoNianError('PERSONA_INVALID', `${field} 必须是字符串`, 400);
  const normalized = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLength);
  if (!allowEmpty && !normalized) throw new XiaoNianError('PERSONA_INVALID', `${field} 不能为空`, 400);
  return normalized;
}

function normalizeProfile(input = {}, base = DEFAULT_PROFILE) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new XiaoNianError('PERSONA_INVALID', '人格配置必须是对象', 400);
  }
  const unknown = Object.keys(input).filter((key) => !PROFILE_FIELDS.has(key));
  if (unknown.length) throw new XiaoNianError('PERSONA_FIELD_UNSUPPORTED', `不支持的人格字段: ${unknown.join(', ')}`, 400, { fields: unknown });
  const next = clone(base);
  if (input.name !== undefined) next.name = text(input.name, 'name', 40);
  if (input.persona !== undefined) next.persona = text(input.persona, 'persona', 600);
  if (input.style !== undefined) next.style = text(input.style, 'style', 360);
  if (input.openingLine !== undefined) next.openingLine = text(input.openingLine, 'openingLine', 240, { allowEmpty: true });
  if (input.intensity !== undefined) {
    const intensity = String(input.intensity || '').trim();
    if (!INTENSITIES.has(intensity)) throw new XiaoNianError('PERSONA_INVALID', 'intensity 必须是 auto、low、medium 或 high', 400);
    next.intensity = intensity;
  }
  if (input.rules !== undefined) {
    if (!Array.isArray(input.rules) || input.rules.length < 1 || input.rules.length > 12) {
      throw new XiaoNianError('PERSONA_INVALID', 'rules 必须包含 1 到 12 条规则', 400);
    }
    next.rules = input.rules.map((rule, index) => text(rule, `rules[${index}]`, 240));
  }
  return next;
}

class PersonaService {
  constructor(store) {
    if (!store || typeof store.read !== 'function' || typeof store.write !== 'function') {
      throw new TypeError('PersonaService requires a readable and writable store');
    }
    this.store = store;
    let saved = store.read('persona_profile', null);
    try { this.profile = normalizeProfile(saved || {}, DEFAULT_PROFILE); } catch (_) { this.profile = clone(DEFAULT_PROFILE); }
  }

  get() { return clone(this.profile); }

  save(patch = {}) {
    this.profile = normalizeProfile(patch, this.profile);
    this.store.write('persona_profile', this.profile);
    return this.get();
  }

  renderPrompt() {
    const profile = this.profile;
    return [
      `【人格】你是「${profile.name}」。`,
      profile.persona,
      `【表达方式】${profile.style}`,
      `【互动强度】${profile.intensity}。auto 表示根据用户明确反馈调整；其它档位只约束表达倾向，不能突破设备安全限制。`,
      ...(profile.openingLine ? [`【开场偏好】${profile.openingLine}`] : []),
      '【人格规则】',
      ...profile.rules.map((rule) => `- ${rule}`),
    ].join('\n');
  }
}

module.exports = { DEFAULT_PROFILE, PersonaService, normalizeProfile };
