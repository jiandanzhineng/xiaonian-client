'use strict';

// 玩法库：从 backend/games/*/index.html 的 game-manifest 读出元数据，
// 再叠一层「触发词 + 设备映射 + 强度档位」，让 chat system prompt 能直接
// 喂给大模型作为剧情推进依据。
//
// 这里故意不依赖外部 LLM/工具：玩法列表是静态文件扫描结果，扫一次缓存起来。
// 玩家在 device-spirit config 里覆盖 triggerWords / intensityRange 即可定制。

const fs = require('fs');
const path = require('path');

const logger = require('./logService');

const GAMES_DIR = path.resolve(__dirname, '..', 'games');
const MANIFEST_RE = /<script[^>]*\bid\s*=\s*["']game-manifest["'][^>]*>([\s\S]*?)<\/script>/i;

const PLAY_DEFINITIONS = {
  'pressure-edging': {
    id: 'pressure-edging',
    title: '气压寸止',
    tag: '寸止',
    summary: '在临界点反复挑逗又收回，先把输出拉到档位上限再突然停。',
    triggerWords: ['寸止', '临界', '快到了', '差一点', '忍住', 'edge', 'edging', 'hold'],
    deviceMap: { capability: 'strength', intensityRange: [20, 60], durationRange: [200, 1200] },
    pattern: 'ramp',
    rhythm: 'ramp-then-stop',
  },
  'pressure-edging-v2': {
    id: 'pressure-edging-v2',
    title: '气压寸止 3 阶段',
    tag: '三阶段寸止',
    summary: '平静→中期→边缘，状态机逐步推，每句话强度 +10，到临界前停。',
    triggerWords: ['三阶段', '3 阶段', '升级', 'v2', '深度寸止', '推进'],
    deviceMap: { capability: 'strength', intensityRange: [30, 90], durationRange: [400, 1500] },
    pattern: 'three-stage',
    rhythm: 'escalate-per-turn',
  },
  'pelvic-training': {
    id: 'pelvic-training',
    title: '提肛训练',
    tag: '提肛',
    summary: '用户提肛时用短脉冲奖励，偷懒时电击惩罚。',
    triggerWords: ['提肛', 'kegel', '收紧', '夹紧', '放松', '保持', '撑住'],
    deviceMap: { capability: 'shock', intensityRange: [15, 40], durationRange: [300, 1200] },
    pattern: 'pulse',
    rhythm: 'reward-or-punish',
  },
  'drink-pee-unlock': {
    id: 'drink-pee-unlock',
    title: '喝水解锁',
    tag: '喝水',
    summary: '让用户每喝一杯水解锁一段剧情，不喝则倒计时惩罚。',
    triggerWords: ['喝水', '解锁', '喝一杯', '干杯', '渴', '想喝'],
    deviceMap: { capability: 'shock', intensityRange: [10, 30], durationRange: [200, 1000] },
    pattern: 'countdown',
    rhythm: 'count-then-pulse',
  },
  'maid-punishment': {
    id: 'maid-punishment',
    title: '女仆惩罚',
    tag: '女仆',
    summary: '用户顶嘴/偷懒时启动惩罚，每多说一句强度 +20，五句后升级。',
    triggerWords: ['女仆', '惩罚', '不乖', '顶嘴', '反抗', '嘴硬', '不服'],
    deviceMap: { capability: 'shock', intensityRange: [40, 120], durationRange: [800, 2500] },
    pattern: 'escalate',
    rhythm: 'per-turn-escalation',
  },
  'pushup-detection': {
    id: 'pushup-detection',
    title: '俯卧撑',
    tag: '俯卧撑',
    summary: '用户做俯卧撑时计数，做满 10 个给一次奖励，偷懒电击。',
    triggerWords: ['俯卧撑', 'pushup', '撑', '起来', '十个', '20 个', '撑起来'],
    deviceMap: { capability: 'shock', intensityRange: [20, 60], durationRange: [400, 1200] },
    pattern: 'count',
    rhythm: 'count-then-reward',
  },
  'pressure-lock': {
    id: 'pressure-lock',
    title: '气压锁紧',
    tag: '锁紧',
    summary: '长时间保持气压锁紧到边缘档不松，5 秒后给你 0.5 秒喘息，再锁更紧。',
    triggerWords: ['锁紧', '锁住', '夹住不放', '别松', 'hold on', '不放', '持续'],
    deviceMap: { capability: 'strength', intensityRange: [40, 90], durationRange: [1500, 4000] },
    pattern: 'lock-cycle',
    rhythm: 'lock-breathe-tighten',
  },
  'pressure-pulse': {
    id: 'pressure-pulse',
    title: '气压连击',
    tag: '连击',
    summary: '短促多次节拍推进，模拟心跳加速节奏，3-5 次一组。',
    triggerWords: ['连击', '连打', '快打', '心跳', '节拍', '连一下', '连三下'],
    deviceMap: { capability: 'strength', intensityRange: [30, 70], durationRange: [200, 500] },
    pattern: 'burst',
    rhythm: 'pulse-burst',
  },
  'pressure-edge-3stage': {
    id: 'pressure-edge-3stage',
    title: '气压三阶段',
    tag: '三阶段',
    summary: '平静→中期收紧→边缘锁住，每句话强度 +10，到临界前停。',
    triggerWords: ['三阶段', '平静', '中期', '边缘', '升级', 'stage', '推进'],
    deviceMap: { capability: 'strength', intensityRange: [25, 85], durationRange: [600, 2000] },
    pattern: 'three-stage',
    rhythm: 'calm-mid-edge',
  },
};

function safeParseManifest(html) {
  if (typeof html !== 'string') return null;
  const m = html.match(MANIFEST_RE);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (_) { return null; }
}

function listGameDirs() {
  try {
    if (!fs.existsSync(GAMES_DIR)) return [];
    return fs.readdirSync(GAMES_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(GAMES_DIR, entry.name));
  } catch (e) {
    logger.warn('play-registry', `scan games dir failed: ${e?.message || e}`);
    return [];
  }
}

function loadManifests() {
  const items = [];
  for (const dir of listGameDirs()) {
    const indexPath = path.join(dir, 'index.html');
    if (!fs.existsSync(indexPath)) continue;
    try {
      const html = fs.readFileSync(indexPath, 'utf8');
      const manifest = safeParseManifest(html);
      if (!manifest || !manifest.id) continue;
      items.push(manifest);
    } catch (e) {
      logger.warn('play-registry', `manifest read failed for ${dir}: ${e?.message || e}`);
    }
  }
  return items;
}

let cache = null;
function buildCache() {
  const manifests = loadManifests();
  const plays = [];
  for (const manifest of manifests) {
    const def = PLAY_DEFINITIONS[manifest.id];
    if (!def) {
      plays.push({
        id: manifest.id,
        title: manifest.title || manifest.id,
        tag: manifest.title || manifest.id,
        summary: manifest.description || '',
        triggerWords: [],
        deviceMap: { capability: 'strength', intensityRange: [10, 60], durationRange: [200, 1200] },
        pattern: 'ramp',
        rhythm: 'unspecified',
        version: manifest.version || '0.0.0',
        devices: Array.isArray(manifest.devices) ? manifest.devices : [],
        params: Array.isArray(manifest.params) ? manifest.params : [],
      });
      continue;
    }
    plays.push({
      ...def,
      version: manifest.version || def.version || '0.0.0',
      devices: Array.isArray(manifest.devices) ? manifest.devices : [],
      params: Array.isArray(manifest.params) ? manifest.params : [],
    });
  }
  cache = { plays, builtAt: Date.now() };
  return cache;
}

function listPlays() {
  if (!cache) buildCache();
  return cache ? cache.plays.slice() : [];
}

function getPlay(id) {
  if (!cache) buildCache();
  return cache ? cache.plays.find((p) => p.id === id) || null : null;
}

function invalidate() {
  cache = null;
}

function applyOverrides(plays, overrides) {
  if (!Array.isArray(overrides) || overrides.length === 0) return plays;
  const byId = new Map(plays.map((p) => [p.id, p]));
  for (const ov of overrides) {
    if (!ov || typeof ov.id !== 'string') continue;
    const base = byId.get(ov.id);
    if (!base) continue;
    byId.set(ov.id, {
      ...base,
      title: typeof ov.title === 'string' && ov.title.trim() ? ov.title.trim() : base.title,
      triggerWords: Array.isArray(ov.triggerWords) ? ov.triggerWords.map((s) => String(s)) : base.triggerWords,
      deviceMap: ov.deviceMap && typeof ov.deviceMap === 'object'
        ? { ...base.deviceMap, ...ov.deviceMap }
        : base.deviceMap,
    });
  }
  return Array.from(byId.values());
}

function renderForPrompt(plays) {
  // 紧凑版：每个玩法压缩成 1 行（id + title + 3 个 trigger + cap + 1 句话 summary）。
  // 强度档位不展开——LLM 通过 systemReminder 里真机返回的 v/d 来对齐。
  return plays.map((p) => {
    const cap = p.deviceMap?.capability || 'strength';
    const triggers = (p.triggerWords || []).slice(0, 3).join('、');
    const sum = p.summary ? String(p.summary).slice(0, 24) : '';
    return `- ${p.id} | ${p.title || p.id} | [${triggers || '无'}] | cap=${cap}${sum ? ' | ' + sum : ''}`;
  }).join('\n');
}


function getPlayParamsDefaults(playId) {
  try {
    const p = getPlay(playId);
    const out = {};
    if (p && Array.isArray(p.params)) for (const prm of p.params) {
      if (prm && prm.key && prm.default !== undefined) out[prm.key] = prm.default;
    }
    return out;
  } catch (_) { return {}; }
}

module.exports = {
  PLAY_DEFINITIONS,
  listPlays,
  listResolvedPlays: listPlays,
  getPlay,
  getPlayParamsDefaults,
  invalidate,
  applyOverrides,
  renderForPrompt,
  _internal: { loadManifests, buildCache },
};
