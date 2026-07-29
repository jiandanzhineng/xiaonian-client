// GET /api/plugins/st-iot-bridge/diagnostics - one-shot self-diagnosis bundle
// for users to capture logs/bugs/incomplete areas without digging through files.
const os = require('os');
const config = require('../config');
const { requireControlAccess } = require('../auth');
const { runDoctor } = require('../doctor');
const handleAudit = require('./audit');
const { readRecentAuditLogs, auditLogPath } = require('../auditLog');

const pkg = require('../../package.json');

function runAuditInline() {
    return new Promise((resolve) => {
        const fakeRes = {
            statusCode: 200,
            status(code) {
                this.statusCode = code;
                return this;
            },
            json(payload) {
                resolve({ statusCode: this.statusCode, body: payload });
            },
        };
        const fakeReq = { ip: '127.0.0.1', headers: {}, query: {} };
        handleAudit(fakeReq, fakeRes).catch(() => resolve({
            statusCode: 502,
            body: { ok: false, overall: 'fail', checks: [], error: 'audit check threw' },
        }));
    });
}

async function handleDiagnostics(req, res) {
    if (!requireControlAccess(req, res)) return;

    const [doctorResult, auditResult] = await Promise.all([
        runDoctor().catch((err) => ({ ok: false, checks: [], error: err?.message || String(err) })),
        runAuditInline(),
    ]);

    const recentAuditLogs = readRecentAuditLogs(50);
    const recentErrors = recentAuditLogs.filter((entry) => entry.ok === false);

    res.json({
        ok: true,
        generatedAt: new Date().toISOString(),
        plugin: { name: pkg.name, version: pkg.version },
        environment: {
            node: process.version,
            platform: os.platform(),
            arch: os.arch(),
        },
        settings: {
            enabled: config.enabled,
            strengthEnabled: config.strengthEnabled,
            shockEnabled: config.shockEnabled,
            aiAutonomy: config.aiAutonomy,
            gatewayUrl: config.gatewayUrl,
            defaultDeviceId: config.defaultDeviceId || '',
        },
        doctor: doctorResult,
        audit: auditResult.body,
        recentAuditLogs,
        recentErrors,
        auditLogPath: auditLogPath(),
    });
}

module.exports = handleDiagnostics;
