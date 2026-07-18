const fs = require('fs');
const path = require('path');

function logsDir() {
    return path.join(__dirname, '..', 'logs');
}

function auditLogPath() {
    return path.join(logsDir(), 'audit.log');
}

function ensureLogsDir() {
    fs.mkdirSync(logsDir(), { recursive: true });
}

function appendAuditLog(entry = {}) {
    const payload = {
        ts: entry.ts || new Date().toISOString(),
        ...entry,
    };

    ensureLogsDir();
    fs.appendFileSync(auditLogPath(), `${JSON.stringify(payload)}\n`, 'utf8');
    return payload;
}

function readRecentAuditLogs(limit = 20) {
    const filePath = auditLogPath();
    if (!fs.existsSync(filePath)) return [];

    const lines = fs.readFileSync(filePath, 'utf8')
        .split(/\r?\n/)
        .filter(Boolean);

    return lines
        .slice(-Math.max(1, Math.min(200, Number(limit) || 20)))
        .reverse()
        .map((line) => {
            try {
                return JSON.parse(line);
            } catch (_) {
                return { ts: new Date().toISOString(), kind: 'audit-parse-error', raw: line };
            }
        });
}

module.exports = {
    appendAuditLog,
    auditLogPath,
    readRecentAuditLogs,
};
