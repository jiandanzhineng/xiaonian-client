const REQUIRED_SAFETY_CONSENT_VERSION = '2026-07-safety-v6';
const reportingManager = require('./reportingManager');
const { appendAuditLog } = require('./auditLog');

function isSafetyConsentAccepted(config) {
    return config.safetyConsentVersion === REQUIRED_SAFETY_CONSENT_VERSION;
}

function requireSideEffectAccess(config, res) {
    if (!config.enabled) {
        res.status(403).json({ ok: false, error: 'Bridge disabled' });
        return false;
    }
    if (!isSafetyConsentAccepted(config)) {
        res.status(428).json({
            ok: false,
            error: 'Safety consent required',
            requiredVersion: REQUIRED_SAFETY_CONSENT_VERSION,
        });
        return false;
    }
    reportingManager.setDirectorPinnedFast(true).catch(() => {});
    return true;
}

function isLlmToolRequest(req) {
    return String(req.headers['x-st-source'] || '').trim().toLowerCase() === 'sillytavern-ai';
}

function requireAiAutonomyAccess(config, req, res, kind = 'ai-autonomy') {
    if (!isLlmToolRequest(req)) return true;
    if (config.aiAutonomy === 'active') return true;

    appendAuditLog({
        kind,
        ok: false,
        source: String(req.headers['x-st-source'] || 'api'),
        error: 'AI autonomy is passive; model-initiated device control is disabled',
    });
    res.status(403).json({
        ok: false,
        error: 'AI autonomy is passive; model-initiated device control is disabled',
        aiAutonomy: config.aiAutonomy,
    });
    return false;
}

module.exports = {
    REQUIRED_SAFETY_CONSENT_VERSION,
    isSafetyConsentAccepted,
    requireSideEffectAccess,
    isLlmToolRequest,
    requireAiAutonomyAccess,
};
