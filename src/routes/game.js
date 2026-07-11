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

module.exports = { handleGameStart, handleGameStop, handleGameState, runner };
