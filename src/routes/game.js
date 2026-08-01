// Game API routes - start/stop/query active games
const { GameRunner, GAME_TYPES } = require('../gameEngine');
const config = require('../config');
const reportingManager = require('../reportingManager');
const { requireSideEffectAccess, requireAiAutonomyAccess, isLlmToolRequest } = require('../safetyConsent');
const { appendAuditLog } = require('../auditLog');
const { flushPendingStops } = require('../outputScheduler');

const runner = new GameRunner();
let reportingRelease = Promise.resolve(false);
runner.onLifecycleChange((event) => {
    if (event?.running !== false) return;
    reportingRelease = reportingManager.setSessionPinnedFast(false).catch(() => false);
});

function interpretState(state) {
    const last = state.lastResult || {};
    const pressure = Number(last.pressure || 0);
    const strikes = Number(state.strikes || last.strikes || 0);
    const edge = Boolean(last.edgeZone || pressure >= 20);
    if (last.complete || state.state === 'complete') return { riskLevel: 'low', userCondition: 'completed', recommendedAction: 'praise' };
    if (last.forced || strikes >= 3) return { riskLevel: 'high', userCondition: 'failed', recommendedAction: 'pause_or_stop' };
    if (edge || strikes > 0) return { riskLevel: 'high', userCondition: 'struggling', recommendedAction: 'hold_or_soften' };
    if (pressure > 0 || state.running) return { riskLevel: 'medium', userCondition: 'engaged', recommendedAction: 'continue_scene' };
    return { riskLevel: 'low', userCondition: 'idle', recommendedAction: 'start_or_talk' };
}

const { requireControlAccess } = require('../auth');
function requireEnabled(res) {
    return requireSideEffectAccess(config, res);
}

async function handleGameStart(req, res) {
    if (!requireControlAccess(req, res)) return;
    if (!requireEnabled(res)) return;
    if (!requireAiAutonomyAccess(config, req, res, 'game-start')) return;
    const { type, config: gameConfig } = req.body || {};
    if (!type || !GAME_TYPES[type]) {
        return res.status(400).json({ ok: false, error: `Unknown game type. Available: ${Object.keys(GAME_TYPES).join(', ')}` });
    }
    const result = runner.start(type, gameConfig || {});
    if (!result.ok) return res.status(422).json(result);
    if (isLlmToolRequest(req)) {
        appendAuditLog({ kind: 'game-start', ok: true, source: String(req.headers['x-st-source'] || 'api'), gameType: type });
    }
    const realtimeReporting = await reportingManager.setSessionPinnedFast(true);
    res.json({ ...result, realtimeReporting });
}

async function handleGameStop(req, res) {
    if (!requireControlAccess(req, res)) return;
    const wasRunning = runner.getState().running === true;
    runner.stop();
    const stopped = await flushPendingStops('game-stop');
    if (wasRunning) await reportingRelease;
    else await reportingManager.setSessionPinnedFast(false);
    res.json({ ok: stopped.every((item) => item.ok), message: 'Game stopped', stopped });
}

async function handleGameState(req, res) {
    if (!requireControlAccess(req, res)) return;
    res.json(runner.getState());
}


async function handleGameContext(req, res) {
    if (!requireControlAccess(req, res)) return;
    const state = runner.getState();
    if (!state.running) {
        return res.json({
            ok: true,
            running: false,
            summary: '当前没有活动挑战。可以根据剧情选择 start_game，或保持纯对话。',
            safety: '设备默认受 IOT_ENABLED、强度上限、时长上限和冷却限制保护。',
        });
    }
    const last = state.lastResult || {};
    const cues = [];
    if (last.pressure !== undefined) cues.push(`压力=${last.pressure}`);
    if (last.weight !== undefined) cues.push(`重量=${last.weight}`);
    if (last.tiptoe !== undefined) cues.push(`踮脚=${last.tiptoe ? '是' : '否'}`);
    if (last.cooldownMs !== undefined) cues.push(`冷却=${last.cooldownMs}ms`);
    const cueText = cues.length ? cues.join('，') : '暂无传感器读数';
    const interpretation = interpretState(state);
    res.json({
        ok: true,
        running: true,
        type: state.type,
        phase: state.state,
        riskLevel: interpretation.riskLevel,
        userCondition: interpretation.userCondition,
        recommendedAction: interpretation.recommendedAction,
        summary: `当前挑战 ${state.type} / ${state.state}。${cueText}。状态=${interpretation.userCondition}，风险=${interpretation.riskLevel}。`,
        suggestion: `建议：${interpretation.recommendedAction}。先叙事，再触发工具；不要连续绕过冷却。`,
        safety: '任何设备输出仍会被服务端强制限幅、限时和急停保护。',
    });
}

async function handleGameAdjust(req, res) {
    if (!requireControlAccess(req, res)) return;
    if (!requireEnabled(res)) return;
    if (!requireAiAutonomyAccess(config, req, res, 'game-adjust')) return;
    const { config: gameConfig } = req.body || {};
    if (!gameConfig || typeof gameConfig !== 'object' || Array.isArray(gameConfig)) {
        return res.status(400).json({ ok: false, error: 'config object required' });
    }
    const result = runner.adjust(gameConfig);
    if (!result.ok) return res.status(result.error === 'No active game' ? 409 : 422).json(result);
    if (isLlmToolRequest(req)) {
        appendAuditLog({ kind: 'game-adjust', ok: true, source: String(req.headers['x-st-source'] || 'api') });
    }
    res.json(result);
}

async function handleGameTrigger(req, res) {
    if (!requireControlAccess(req, res)) return;
    if (!requireEnabled(res)) return;
    if (!requireAiAutonomyAccess(config, req, res, 'game-trigger')) return;
    const { event, data } = req.body || {};
    if (!event) {
        return res.status(400).json({ ok: false, error: 'event name required' });
    }
    const result = runner.triggerEvent(event, data || {});
    if (result.ok && result.result) {
        await runner.executeCommands(result.result.command || result.result);
    }
    if (isLlmToolRequest(req) && result.ok) {
        appendAuditLog({ kind: 'game-trigger', ok: true, source: String(req.headers['x-st-source'] || 'api'), event });
    }
    res.json(result);
}

module.exports = { handleGameStart, handleGameStop, handleGameState, handleGameContext, handleGameAdjust, handleGameTrigger, runner };
