const config = require('../config');
const gatewayClient = require('../gatewayClient');
const deviceRegistry = require('../deviceRegistry');
const { readRecentAuditLogs } = require('../auditLog');
const { requireControlAccess } = require('../auth');
const { isSafetyConsentAccepted } = require('../safetyConsent');

const AUDIT_FRESHNESS_MS = 10 * 60 * 1000;

function check(name, ok, details) {
    return { name, ok: Boolean(ok), details };
}

function isFreshEntry(entry, nowMs = Date.now()) {
    const timestamp = new Date(entry?.ts || 0).getTime();
    return Number.isFinite(timestamp)
        && timestamp >= nowMs - AUDIT_FRESHNESS_MS
        && timestamp <= nowMs + 60 * 1000;
}

function entryTargetsDevice(entry, deviceId) {
    if (entry?.deviceId === deviceId) return true;
    return Array.isArray(entry?.stopped)
        && entry.stopped.some((item) => item?.deviceId === deviceId && item?.ok);
}

function isPhysicalOutputEntry(entry) {
    if (entry?.confirmed !== true || entry?.verification !== 'device-readback') return false;
    if (entry.kind === 'verified-output') return true;
    if (entry.kind === 'command' || entry.kind === 'game-output') return true;
    if (entry.kind !== 'capability') return false;
    if (entry.capability === 'strength' && entry.action === 'set') return true;
    if (entry.capability === 'shock' && entry.action === 'start') return true;
    return entry.capability === 'lock'
        && entry.action === 'setOpen'
        && entry.input?.open === false;
}

function evaluateEvidence(entries, deviceId, nowMs = Date.now()) {
    const targetEntries = (Array.isArray(entries) ? entries : [])
        .filter((entry) => entry?.ok && isFreshEntry(entry, nowMs) && entryTargetsDevice(entry, deviceId));
    const hasControlEvidence = targetEntries.some(isPhysicalOutputEntry);
    const hasStopEvidence = targetEntries.some((entry) => (
        entry.confirmed === true
        && entry.verification === 'device-readback'
        && (
            entry.kind === 'verified-stop'
            || entry.kind === 'auto-stop'
            || entry.kind === 'stop'
            || (entry.kind === 'capability' && entry.action === 'stop')
            || (entry.kind === 'capability' && entry.capability === 'lock' && entry.action === 'setOpen' && entry.input?.open === true)
        )
    ));
    return { hasControlEvidence, hasStopEvidence };
}

async function handleAudit(req, res) {
    if (!requireControlAccess(req, res)) return;

    const checks = [
        check('bridge enabled', config.enabled, config.enabled ? 'IOT_ENABLED=true' : 'IOT_ENABLED is not enabled'),
        check('safety consent accepted', isSafetyConsentAccepted(config), isSafetyConsentAccepted(config) ? 'current safety notice accepted' : 'current safety notice has not been accepted'),
        check('default device configured', Boolean(config.defaultDeviceId), config.defaultDeviceId || 'IOT_DEVICE_ID is empty'),
    ];

    try {
        const devices = await gatewayClient.getDevices();
        const target = Array.isArray(devices)
            ? devices.find((device) => (device.id || device.deviceId) === config.defaultDeviceId)
            : null;
        const targetOnline = Boolean(target?.connected ?? target?.online);
        const capabilities = deviceRegistry.capabilitiesOf(target || {});
        const hasActuator = capabilities.includes('strength') || capabilities.includes('shock') || capabilities.includes('lock');
        const entries = readRecentAuditLogs(80);
        const { hasControlEvidence, hasStopEvidence } = evaluateEvidence(entries, config.defaultDeviceId);

        checks.push(
            check('gateway reachable', true, `${Array.isArray(devices) ? devices.length : 0} device(s) returned`),
            check('default device online', targetOnline, target ? (targetOnline ? config.defaultDeviceId : `${config.defaultDeviceId} is offline`) : 'default device not found'),
            check('actuator capability mapped', hasActuator, capabilities.length ? capabilities.join(', ') : 'no capabilities mapped'),
            check('recent controlled output', hasControlEvidence, hasControlEvidence ? 'device-confirmed output recorded within 10 minutes' : 'run a readback-verified low-risk bridge test within 10 minutes before delivery'),
            check('recent stop evidence', hasStopEvidence, hasStopEvidence ? 'device-confirmed stop recorded within 10 minutes' : 'send and verify a readback-confirmed physical stop within 10 minutes before delivery'),
        );
    } catch (error) {
        checks.push(check('gateway reachable', false, error?.message || 'Gateway unreachable'));
    }

    const overall = checks.every((item) => item.ok) ? 'pass' : 'fail';
    res.json({ ok: overall === 'pass', overall, checks });
}

module.exports = handleAudit;
module.exports.evaluateEvidence = evaluateEvidence;
module.exports.isPhysicalOutputEntry = isPhysicalOutputEntry;
module.exports.isFreshEntry = isFreshEntry;
module.exports.AUDIT_FRESHNESS_MS = AUDIT_FRESHNESS_MS;
