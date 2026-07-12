const { runDoctor } = require('../doctor');
const { requireControlAccess } = require('../auth');

async function handleDoctor(req, res) {
    if (!requireControlAccess(req, res)) return;
    const result = await runDoctor();
    res.status(result.ok ? 200 : 207).json(result);
}

module.exports = handleDoctor;
