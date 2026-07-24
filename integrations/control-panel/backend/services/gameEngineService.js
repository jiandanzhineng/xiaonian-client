'use strict';

// 服务端「游戏引擎」：把 games/ 里浏览器端的真实玩法规则（气压寸止的阈值/延迟/爬升/寸止计数、
// 女仆惩罚的轮次、提肛训练的计时）移植成可被 AI 闭环调用的纯函数引擎。
//
// 核心思想（AI + 引擎合一）：
//   引擎按「真规则」算出这一拍的强度与事件，AI 用这个客观结果编剧——
//   「剧情推阶段 → 引擎按真规则算强度 → 真机动作 → 传感器读数 → AI 续写」。
//
// 每个玩法实例 = 一份 config + 一份运行态 runtime。step(reading, dtSec) 算下一拍，emit 事件。
// 事件（edging/overpress/delay-end/round-done/phase-end）交给 playDriver 反馈给 AI。

const NORMALIZED_PERCENT_DIGITS = 5;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function finiteOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function normalizeByScale(value, scale) {
  return clamp(Number((((Math.max(0, Number(value) || 0) / Math.max(1, Number(scale) || 100)) * 100)).toFixed(NORMALIZED_PERCENT_DIGITS)), 0, 100);
}

// 按玩法 id 选引擎规则与默认 config。规则对齐 games/*/game.js。
const ENGINE_PROFILES = {
  // 气压寸止：对齐 games/pressure-edging/game.js 的 loop()
  'pressure-edging': { type: 'edging', defaults: {
    criticalPressure: 20, maxMotorIntensity: 50, lowPressureDelay: 5,
    rampRate: 2, sensitivity: 1.0, gradualIncrease: 2, shockVoltage: 20,
    edgingDwellMs: 1500, edgingHoldMs: 0, intentRampRate: 25,
    capability: 'strength', intensityRange: [10, 50],
  } },
  'pressure-edging-v2': { type: 'edging', defaults: {
    criticalPressure: 22, maxMotorIntensity: 55, lowPressureDelay: 4,
    rampRate: 2, sensitivity: 1.0, gradualIncrease: 2, shockVoltage: 20,
    capability: 'strength', intensityRange: [12, 55],
  } },
  'pressure-edge-3stage': { type: 'edging', defaults: {
    criticalPressure: 20, maxMotorIntensity: 50, lowPressureDelay: 5,
    rampRate: 2, sensitivity: 1.0, gradualIncrease: 3, shockVoltage: 20,
    capability: 'strength', intensityRange: [10, 50],
  } },
  'pressure-pulse': { type: 'edging', defaults: {
    criticalPressure: 18, maxMotorIntensity: 50, lowPressureDelay: 3,
    rampRate: 3, sensitivity: 1.0, gradualIncrease: 2, shockVoltage: 20,
    capability: 'strength', intensityRange: [10, 50],
  } },
  // 女仆惩罚：轮次制（对齐 maid-punishment：踮脚阈值/电击扣分）
  'maid-punishment': { type: 'rounds', defaults: {
    rounds: 5, tiptoePressureThreshold: 100, shockVoltage: 25,
    capability: 'shock', intensityRange: [10, 45],
  } },
  // 提肛训练：计时制（对齐 pelvic-training：保持 N 秒、偷松加秒）
  'pelvic-training': { type: 'timer-hold', defaults: {
    holdSeconds: 30, restSeconds: 5, cycles: 6, maxMotorIntensity: 45,
    capability: 'strength', intensityRange: [20, 45],
  } },
};

const DEFAULT_PROFILE = { type: 'edging', defaults: {
  criticalPressure: 20, maxMotorIntensity: 50, lowPressureDelay: 5,
  rampRate: 2, sensitivity: 1.0, gradualIncrease: 2,
  capability: 'strength', intensityRange: [12, 50],
} };

function profileFor(playId) {
  return ENGINE_PROFILES[playId] || DEFAULT_PROFILE;
}

// 创建一个引擎实例（运行态独立，可同会话多个玩法时各自隔离）。
function createInstance(playId, overrideConfig) {
  const profile = profileFor(playId);
  const cfg = Object.assign({}, profile.defaults, overrideConfig || {});
  const rt = {
    started: false, ended: false, type: profile.type,
    // edging 共有态
    currentPressure: 0, currentIntensity: 0, targetIntensity: 0,
    currentPressureRaw: 0,
    pressureScale: 100,
    intensity255: 0,
    isInDelayPeriod: false, delayStartTime: 0,
    baseIntensity: 0, intensityIncreaseStartTime: 0,
    wasOverPressure: false, edgingCount: 0,
    totalStimulationTime: 0,
    tick: 0,
    phaseName: '开场',
    events: [],
    intentTarget: null,
    lastIntent: null,
    intentUntilAt: 0,
    baselinePressure: null,
    baselinePressureRaw: null,
    squeezePressure: 0,
    stopPressure: null,
    stopPressureRaw: null,
    gapToStop: null,
    rawGapToStop: null,
    edgingStopAt: 0,
  };
  return { playId, type: profile.type, cfg, rt };
}

// 把 0..maxMotorIntensity（真机档位口径）钳到当前安全封顶（0-255 口径）。
function applyCeiling(target, cfg, ceiling255) {
  const ceiled = clamp(target, 0, Math.max(1, Number(ceiling255) || 255));
  return ceiled;
}

// 主步进：reading = { sphincterPressure, tiptoePressure } | number, dtSec = 距上一拍秒数。
// 返回 { intensity255, target255, phaseName, events:[...], runtime:{...} }
function step(inst, reading, dtSec, ceiling255) {
  const { cfg, rt } = inst;
  rt.tick += 1;
  rt.events = [];
  const sp = typeof reading === 'number' ? reading : Number((reading && reading.sphincterPressure) || 0);
  const tt = typeof reading === 'number' ? 0 : Number((reading && reading.tiptoePressure) || 0);
  const spRaw = typeof reading === 'number' ? sp : Number((reading && (reading.rawSphincterPressure ?? reading.sphincterPressure)) || 0);
  const spScale = typeof reading === 'number' ? 100 : Math.max(1, Number((reading && reading.sphincterScale) || 100));
  rt.currentPressure = sp;
  rt.currentPressureRaw = spRaw;
  rt.pressureScale = spScale;
  const dt = Math.max(0, Number(dtSec) || 0);

  if (inst.type === 'edging') {
    const crit = finiteOr(cfg.criticalPressure, 20);
    const maxI = finiteOr(cfg.maxMotorIntensity, 50);
    // 真机气压常驻一个本底（如 80），游戏库的 criticalPressure 是相对本底「夹紧了多少」，
    // 不是绝对值。启动时抓一次本底，超过 本底+阈值 才算真超压寸止——这才能把本地真规则忠实搬到真机。
    if (rt.baselinePressureRaw === null && spRaw > 0) rt.baselinePressureRaw = spRaw;
    const baseRaw = Number(rt.baselinePressureRaw) || 0;
    const base = normalizeByScale(baseRaw, spScale);
    rt.baselinePressure = base;
    const squeeze = Number((sp - base).toFixed(NORMALIZED_PERCENT_DIGITS));
    rt.squeezePressure = squeeze;
    rt.stopPressure = Number((base + crit).toFixed(NORMALIZED_PERCENT_DIGITS));
    rt.stopPressureRaw = Number((((rt.stopPressure / 100) * spScale)).toFixed(1));
    rt.gapToStop = Number((rt.stopPressure - sp).toFixed(NORMALIZED_PERCENT_DIGITS));
    rt.rawGapToStop = Number((rt.stopPressureRaw - spRaw).toFixed(1));
    const now = Date.now();
    const dwellMs = Math.max(100, finiteOr(cfg.edgingDwellMs, 1500)); // 寸止最小停顿保持（可调），不是定时寸止
    if (rt.intentTarget != null && Number(rt.intentUntilAt) > 0 && now >= Number(rt.intentUntilAt)) {
      rt.intentTarget = null;
      rt.intentUntilAt = 0;
      rt.lastIntent = null;
      rt.events.push({ kind: 'intent-release', message: '剧情保持窗口结束，交回传感器节奏' });
    }
    if (squeeze >= crit) {
      // 【气压触发寸止·真规则】夹紧到 本底+阈值 就停——这是"气压寸止"名字的由来。
      if (!rt.wasOverPressure) {
        rt.edgingCount += 1;
        rt.edgingStopAt = now;
        rt.events.push({ kind: 'edging', index: rt.edgingCount, pressure: sp, message: `气压 ${sp} 触顶，第 ${rt.edgingCount} 次寸止——停一下` });
      }
      rt.wasOverPressure = true;
      rt.targetIntensity = 0;
      rt.isInDelayPeriod = false; rt.baseIntensity = 0; rt.intensityIncreaseStartTime = 0;
      rt.intentPhase = null;
      rt.phaseName = '寸止';
    } else if (rt.wasOverPressure && (now - (rt.edgingStopAt || 0) < dwellMs)) {
      // 寸止最小停顿保持：气压虽已降回，但至少停 dwellMs 再恢复爬升——
      // 避免气压一抖就立刻又紧上来、没有呼吸间隙。这个 dwellMs 就是「停留间隙」，可调。
      rt.targetIntensity = 0;
      rt.phaseName = '寸止';
    } else {
      rt.wasOverPressure = false;
      if (rt.intentTarget != null) {
        // 意图驱动：持续向 intent 爬并保持，直到气压再次触发寸止才停（不再定时停）。
        rt.isInDelayPeriod = false; rt.baseIntensity = 0; rt.intensityIncreaseStartTime = 0;
        const intentCap = Math.max(0, Math.min(Number(ceiling255) || 255, 255));
        rt.targetIntensity = clamp(Number(rt.intentTarget) || 0, 0, intentCap);
        rt.phaseName = rt.targetIntensity > 0 ? '收紧' : '空拍';
        if (rt.lastIntent !== rt.intentTarget) {
          rt.events.push({ kind: 'intent', value: rt.targetIntensity, message: `小念把强度收到 ${Math.round(rt.targetIntensity)}` });
          rt.lastIntent = rt.intentTarget;
        }
      } else {
        // 无意图：原 sensor 自动爬升（喘息 lowPressureDelay → 慢爬 gradualIncrease）
        const diff = crit - squeeze;
        const norm = diff / Math.max(1e-6, crit);
        if (!rt.isInDelayPeriod) {
          rt.isInDelayPeriod = true;
          rt.delayStartTime = Date.now();
          rt.targetIntensity = 0;
          rt.baseIntensity = 0;
          rt.intensityIncreaseStartTime = 0;
          rt.phaseName = '冷却';
          rt.events.push({ kind: 'delay-start', message: `气压降至 ${sp}，进入 ${cfg.lowPressureDelay}s 喘息` });
        } else {
          const delayElapsed = (Date.now() - rt.delayStartTime) / 1000;
          if (delayElapsed >= Number(cfg.lowPressureDelay)) {
            if (rt.intensityIncreaseStartTime === 0) {
              rt.baseIntensity = norm * maxI * (Number(cfg.sensitivity) || 1);
              rt.intensityIncreaseStartTime = Date.now();
              rt.phaseName = '爬升';
              rt.events.push({ kind: 'ramp-start', base: rt.baseIntensity, message: `喘息结束，从 ${rt.baseIntensity.toFixed(1)} 开始慢爬` });
            }
            const incElapsed = (Date.now() - rt.intensityIncreaseStartTime) / 1000;
            let target = (rt.baseIntensity || 0) + incElapsed * (Number(cfg.gradualIncrease) || 0);
            rt.targetIntensity = clamp(target, 0, maxI);
          }
        }
      }
    }
    // 速率限制：AI 意图模式用更快的 255 档爬升（贴近一拍响应），传感器模式用原 rampRate
    const rampForIntent = Math.max(8, (Number(cfg.intentRampRate) || 25));
    const maxChange = (rt.intentTarget != null ? rampForIntent : Math.max(0, Number(cfg.rampRate) || 0)) * dt;
    const cur = rt.currentIntensity;
    const tgt = rt.targetIntensity;
    rt.currentIntensity = (tgt > cur) ? Math.min(cur + maxChange, tgt) : tgt;
    if (rt.currentIntensity > 0) rt.totalStimulationTime += dt;
    rt.intensity255 = Math.round(clamp(rt.currentIntensity, 0, 255));
  } else if (inst.type === 'rounds') {
    // 女仆惩罚式：踮脚达标奖励 / 偷懒电击扣分
    const thr = finiteOr(cfg.tiptoePressureThreshold, 100);
    const ok = tt >= thr * 0.5;
    rt.phaseName = ok ? '达标' : '受罚';
    if (!ok && rt.tick % 3 === 0) rt.events.push({ kind: 'shock-fail', voltage: cfg.shockVoltage, message: `踮脚 ${tt} 不达标，电一下` });
    rt.targetIntensity = ok ? (Number(cfg.intensityRange[1]) || 45) * 0.4 : 0;
    rt.currentIntensity = rt.targetIntensity;
    rt.intensity255 = applyCeiling(rt.currentIntensity, cfg, ceiling255);
  } else if (inst.type === 'timer-hold') {
    rt.targetIntensity = sp > 0 ? finiteOr(cfg.maxMotorIntensity, 45) * 0.5 : 0;
    rt.currentIntensity = rt.targetIntensity;
    rt.intensity255 = applyCeiling(rt.currentIntensity, cfg, ceiling255);
    rt.phaseName = sp > 0 ? '夹紧维持' : '放松';
  }

  return {
    intensity255: applyCeiling(rt.intensity255, cfg, ceiling255),
    target255: applyCeiling(Math.round(rt.targetIntensity), cfg, ceiling255),
    phaseName: rt.phaseName,
    events: rt.events.slice(),
    runtime: {
      edgingCount: rt.edgingCount,
      currentPressure: rt.currentPressure,
      currentPressureRaw: rt.currentPressureRaw,
      pressureScale: rt.pressureScale,
      baselinePressureRaw: rt.baselinePressureRaw,
      squeezePressure: rt.squeezePressure,
      stopPressure: rt.stopPressure,
      stopPressureRaw: rt.stopPressureRaw,
      gapToStop: rt.gapToStop,
      rawGapToStop: rt.rawGapToStop,
      stimulationSec: Number(rt.totalStimulationTime.toFixed(1)),
      tick: rt.tick,
    },
  };
}

// AI 剧情意图落地：把 0-255 的意图写入引擎运行态，下一拍 step 会据此推进（仍受超压寸止真规则约束）。
function setIntent(inst, value255, ceiling255, options) {
  if (!inst || !inst.rt) return;
  const cap = Math.max(0, Math.min(Number(ceiling255) || 255, 255));
  const next = clamp(Number(value255) || 0, 0, cap);
  const opts = options && typeof options === 'object' ? options : {};
  const refreshWindow = opts.refreshWindow !== false;
  inst.rt.intentTarget = next;
  if (refreshWindow) {
    const holdMs = Number(opts.holdMs);
    inst.rt.intentUntilAt = Number.isFinite(holdMs) && holdMs > 0 ? Date.now() + holdMs : 0;
  }
}

module.exports = { profiles: ENGINE_PROFILES, profileFor, createInstance, step, setIntent, clamp };
