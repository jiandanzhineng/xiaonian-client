const REQUIRED_SAFETY_CONSENT_VERSION = '2026-07-safety-v6';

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
    return true;
}

module.exports = {
    REQUIRED_SAFETY_CONSENT_VERSION,
    isSafetyConsentAccepted,
    requireSideEffectAccess,
};
