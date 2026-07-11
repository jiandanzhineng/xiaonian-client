// Game API routes - start/stop/query active games
const { GameRunner, GAME_TYPES } = require('../gameEngine');

const runner = new GameRunner();

async function handleGameStart(req, res) {
    const { type, config } = req.body || {};
    if (!type || !GAME_TYPES[type]) {
        return res.status(400).json({ ok: false, error: `Unknown game type. Available: ${Object.keys(GAME_TYPES).join(', ')}` });
    }
    const result = runner.start(type, config || {});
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
    const { config } = req.body || {};
    if (!config || typeof config !== 'object') {
        return res.status(400).json({ ok: false, error: 'config object required' });
    }
    const result = runner.adjust(config);
    res.json(result);
}

async function handleGameTrigger(req, res) {
    const { event, data } = req.body || {};
    if (!event) {
        return res.status(400).json({ ok: false, error: 'event name required' });
    }
    const result = runner.triggerEvent(event, data || {});
    res.json(result);
}

module.exports = { handleGameStart, handleGameStop, handleGameState, handleGameAdjust, handleGameTrigger, runner };
