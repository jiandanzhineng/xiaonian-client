const fs = require('fs');
const path = require('path');

function logsDir() {
    return path.join(__dirname, '..', 'logs');
}

function auditLogPath() {
    return path.join(logsDir(), 'audit.log');
}

function maxAuditBytes() {
    const configured = Number(process.env.IOT_AUDIT_MAX_BYTES);
    if (!Number.isFinite(configured)) return 2 * 1024 * 1024;
    return Math.max(64 * 1024, Math.min(20 * 1024 * 1024, Math.round(configured)));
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
    const line = `${JSON.stringify(payload)}\n`;
    const filePath = auditLogPath();
    try {
        const currentSize = fs.existsSync(filePath) ? fs.statSync(filePath).size : 0;
        if (currentSize + Buffer.byteLength(line, 'utf8') > maxAuditBytes()) {
            const rotatedPath = `${filePath}.1`;
            if (fs.existsSync(rotatedPath)) fs.unlinkSync(rotatedPath);
            if (fs.existsSync(filePath)) fs.renameSync(filePath, rotatedPath);
        }
    } catch (_) {
        // Logging must never block a safety command if rotation cannot complete.
    }
    try {
        fs.appendFileSync(filePath, line, 'utf8');
    } catch (error) {
        payload.auditWriteFailed = true;
        try {
            console.error('[st-iot-bridge] audit write failed:', error?.message || String(error));
        } catch (_) {}
    }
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
    maxAuditBytes,
};
