const gatewayClient = require('../gatewayClient');
const config = require('../config');
const cooldown = require('../cooldownManager');
const deviceRegistry = require('../deviceRegistry');
const { resolveTarget } = require('../targetResolver');
const { requireSideEffectAccess } = require('../safetyConsent');
const { appendAuditLog } = require('../auditLog');

const { requireControlAccess } = require('../auth');

function transportOf(result) {
    return result?.transport || result?.result?.transport || null;
}

function compactReadback(applied) {
    if (!applied || typeof applied !== 'object') return null;
    return {
        mode: applied.mode || null,
        sequence: Number.isFinite(Number(applied.sequence)) ? Number(applied.sequence) : null,
        observed: applied.observed && typeof applied.observed === 'object' ? applied.observed : null,
    };
}

function verifiedPulseEvidence(result) {
    const output = Array.isArray(result?.capabilities)
        ? result.capabilities.find((entry) => entry?.ok && entry?.applied)
        : null;
    const stop = result?.completion?.ok && result.completion.applied
        ? result.completion
        : null;
    return {
        ok: result?.ok === true && Boolean(output) && Boolean(stop),
        output,
        stop,
    };
}

async function handleTestPulse(req, res) {
    if (!requireControlAccess(req, res)) return;
    if (!requireSideEffectAccess(config, res)) return;
    const body = req.body || {};
    if (body.confirm !== true) {
        return res.status(400).json({ ok: false, error: 'confirm=true required for test pulse' });
    }
    const target = await resolveTarget({
        requestedId: body.deviceId,
        requestedType: body.deviceType,
        getDevices: gatewayClient.getDevices,
    }).catch(() => ({ ok: false, statusCode: 502, error: 'Gateway unreachable' }));
    if (!target.ok) {
        return res.status(target.statusCode || 400).json({ ok: false, code: target.code || '', error: target.error, candidates: target.candidates || [] });
    }
    const deviceId = target.deviceId;
    let deviceType = body.deviceType || target.deviceType || '';
    if (!deviceType) {
        const devices = await gatewayClient.getDevices().catch(() => []);
        const discovered = Array.isArray(devices)
            ? devices.find((device) => deviceRegistry.deviceIdOf(device) === deviceId)
            : null;
        deviceType = discovered?.type || 'pwm-output';
    }
    const devConfig = deviceRegistry.getDeviceConfig(deviceType);
    if (devConfig.sensor) {
        return res.status(400).json({ ok: false, error: 'Cannot pulse a sensor-only device' });
    }
    const requestedValue = body.value ?? body.intensity ?? body.voltage ?? 10;
    const requestedDurationMs = body.durationMs ?? 200;
    const value = cooldown.clamp(Number(requestedValue), 0, Math.min(config.strengthMax, 10));
    const durationMs = cooldown.clamp(Number(requestedDurationMs), config.minDurationMs, Math.min(config.maxDurationMs, 500));
    const strengthBinding = deviceRegistry.getBindingForCapability(deviceType, 'strength');

    if (!strengthBinding && (devConfig.capabilities || []).some((capability) => capability === 'shock' || capability === 'lock')) {
        return res.status(400).json({
            ok: false,
            error: 'Low-risk test requires a strength/vibration channel; this device needs an explicit channel-specific test',
        });
    }

    try {
        const capability = strengthBinding?.capability || 'strength';
        const result = await gatewayClient.runVerifiedTestPulse({ deviceId, value, durationMs, capability });
        const evidence = verifiedPulseEvidence(result);
        if (!evidence.ok) {
            const error = new Error('Gateway did not return confirmed output and stop readback');
            error.statusCode = 502;
            throw error;
        }

        const transport = transportOf(result);
        const common = {
            ok: true,
            confirmed: true,
            verification: 'device-readback',
            deviceId,
            deviceType,
            capability,
            source: 'test-pulse',
            transport,
            resolution: target.resolution,
        };
        appendAuditLog({
            ...common,
            kind: 'verified-output',
            action: 'set',
            value: result.value ?? value,
            durationMs: result.durationMs ?? durationMs,
            readback: compactReadback(evidence.output.applied),
        });
        appendAuditLog({
            ...common,
            kind: 'verified-stop',
            action: 'stop',
            readback: compactReadback(evidence.stop.applied),
        });

        res.json({
            ok: true,
            deviceId,
            deviceType,
            resolution: target.resolution,
            controlPath: `${capability}.set`,
            transport,
            value: result.value ?? value,
            durationMs: result.durationMs ?? durationMs,
            capped: true,
            confirmed: true,
            verification: 'device-readback',
            readback: {
                output: compactReadback(evidence.output.applied),
                stop: compactReadback(evidence.stop.applied),
            },
        });
    } catch (err) {
        appendAuditLog({
            kind: 'verified-test-pulse',
            ok: false,
            confirmed: false,
            verification: 'device-readback',
            deviceId,
            deviceType,
            source: 'test-pulse',
            error: err?.message || 'Gateway unreachable',
        });
        res.status(err.statusCode || 502).json({ ok: false, error: err.message || 'Gateway unreachable' });
    }
}

module.exports = handleTestPulse;
module.exports.verifiedPulseEvidence = verifiedPulseEvidence;
