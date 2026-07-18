const config = require('../config');
const gatewayClient = require('../gatewayClient');
const deviceRegistry = require('../deviceRegistry');
const { readRecentAuditLogs } = require('../auditLog');
const { requireControlAccess } = require('../auth');

function check(name, ok, details) {
    return { name, ok: Boolean(ok), details };
}

async function handleAudit(req, res) {
    if (!requireControlAccess(req, res)) return;

    const checks = [
        check('bridge enabled', config.enabled, config.enabled ? 'IOT_ENABLED=true' : 'IOT_ENABLED is not enabled'),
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
        const targetEntries = entries.filter((entry) => entry?.ok && entry.deviceId === config.defaultDeviceId);
        const hasControlEvidence = targetEntries.some((entry) => entry.kind === 'command' || entry.kind === 'capability');
        const hasStopEvidence = targetEntries.some((entry) => (
            entry.kind === 'stop'
            || (entry.kind === 'capability' && entry.action === 'stop')
            || entry.autoStopAction === 'stop'
        ));

        checks.push(
            check('gateway reachable', true, `${Array.isArray(devices) ? devices.length : 0} device(s) returned`),
            check('default device online', targetOnline, target ? (targetOnline ? config.defaultDeviceId : `${config.defaultDeviceId} is offline`) : 'default device not found'),
            check('actuator capability mapped', hasActuator, capabilities.length ? capabilities.join(', ') : 'no capabilities mapped'),
            check('recent controlled output', hasControlEvidence, hasControlEvidence ? 'successful bridge command recorded' : 'run a low-risk bridge test before delivery'),
            check('recent stop evidence', hasStopEvidence, hasStopEvidence ? 'successful stop recorded' : 'send and verify a stop command before delivery'),
        );
    } catch (error) {
        checks.push(check('gateway reachable', false, error?.message || 'Gateway unreachable'));
    }

    const overall = checks.every((item) => item.ok) ? 'pass' : 'fail';
    res.json({ ok: overall === 'pass', overall, checks });
}

module.exports = handleAudit;
