// Game API routes - start/stop/query active games
const { GameRunner, GAME_TYPES } = require('../gameEngine');
const config = require('../config');

const runner = new GameRunner();

function requireEnabled(res) {
    if (config.enabled) return true;
    res.status(403).json({ ok: false, error: 'Bridge disabled' });
    return false;
}

async function handleGameStart(req, res) {
    if (!requireEnabled(res)) return;
    const { type, config: gameConfig } = req.body || {};
    if (!type || !GAME_TYPES[type]) {
        return res.status(400).json({ ok: false, error: `Unknown game type. Available: ${Object.keys(GAME_TYPES).join(', ')}` });
    }
    const result = runner.start(type, gameConfig || {});
    res.json(result);
}

async function handleGameStop(req, res) {
    runner.stop();
    res.json({ ok: true, message: 'Game stopped' });
}

async function handleGameState(req, res) {
    res.json(runner.getState());
}

async function handleGameAdjust(req, res) {
    if (!requireEnabled(res)) return;
    const { config: gameConfig } = req.body || {};
    if (!gameConfig || typeof gameConfig !== 'object') {
        return res.status(400).json({ ok: false, error: 'config object required' });
    }
    const result = runner.adjust(gameConfig);
    res.json(result);
}

async function handleGameTrigger(req, res) {
    if (!requireEnabled(res)) return;
    const { event, data } = req.body || {};
    if (!event) {
        return res.status(400).json({ ok: false, error: 'event name required' });
    }
    const result = runner.triggerEvent(event, data || {});
    res.json(result);
}

module.exports = { handleGameStart, handleGameStop, handleGameState, handleGameAdjust, handleGameTrigger, runner };
