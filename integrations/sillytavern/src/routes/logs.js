const { requireControlAccess } = require('../auth');
const { auditLogPath, readRecentAuditLogs } = require('../auditLog');

function handleLogs(req, res) {
    if (!requireControlAccess(req, res)) return;
    const limit = Math.max(1, Math.min(200, Math.round(Number(req.query?.limit) || 20)));
    res.json({ ok: true, path: auditLogPath(), entries: readRecentAuditLogs(limit) });
}

module.exports = handleLogs;
