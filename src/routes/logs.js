const { requireControlAccess } = require('../auth');
const { auditLogPath, readRecentAuditLogs } = require('../auditLog');

function clampLimit(value) {
    const parsed = Math.round(Number(value) || 20);
    return Math.max(1, Math.min(200, parsed));
}

function handleLogs(req, res) {
    if (!requireControlAccess(req, res)) return;
    const limit = clampLimit(req.query?.limit);
    res.json({
        ok: true,
        path: auditLogPath(),
        entries: readRecentAuditLogs(limit),
    });
}

module.exports = handleLogs;
