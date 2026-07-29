const gatewayClient = require('../gatewayClient');
const cooldown = require('../cooldownManager');
const config = require('../config');
const deviceRegistry = require('../deviceRegistry');
const { resolveTarget } = require('../targetResolver');
const { requireControlAccess } = require('../auth');
const { appendAuditLog } = require('../auditLog');
const { requireSideEffectAccess, isLlmToolRequest } = require('../safetyConsent');
const outputScheduler = require('../outputScheduler');
const {
    createOutputPermit,
    isOutputPermitCurrent,
    isStopAction,
    normalizeChannel,
    requireChannelEnabled,
} = require('../channelPermissions');
const { stopOutputTarget } = require('../channelControlService');

const RESERVED_KEYS = new Set([
    'deviceId',
    'deviceType',
    'deviceCapability',
    'capability',
    'action',
    'durationMs',
    'input',
    'params',
    'value',
    'intensity',
    'voltage',
    'reportDelayMs',
    'ms',
    'open',
]);

function extractInput(body = {}) {
    if (body.input && typeof body.input === 'object') return { ...body.input };
    if (body.params && typeof body.params === 'object') return { ...body.params };

    const input = {};
    for (const [key, value] of Object.entries(body)) {
        if (!RESERVED_KEYS.has(key)) input[key] = value;
    }
    return input;
}

function clampReportingDelay(raw) {
    const value = Math.round(Number(raw) || 0);
    return Math.max(0, Math.min(99999, value));
}

function normalizeCapabilityInput(capability, action, body = {}) {
    const input = extractInput(body);

    if (capability === 'strength' && action === 'set') {
        input.value = input.value ?? body.value ?? body.intensity ?? body.voltage ?? 0;
    }

    if (capability === 'shock' && action === 'start') {
        input.voltage = input.voltage ?? body.voltage ?? body.intensity ?? body.value ?? 0;
    }

    if (capability === 'reporting' && action === 'setReportDelay') {
        input.ms = clampReportingDelay(input.ms ?? input.reportDelayMs ?? body.ms ?? body.reportDelayMs);
        delete input.reportDelayMs;
    }

    if (capability === 'lock' && action === 'setOpen') {
        input.open = Boolean(input.open ?? body.open);
    }

    return input;
}

function clampActuatorInput(capability, action, input) {
    if (capability === 'strength' && action === 'set') {
        const value = cooldown.clamp(Number(input.value), 0, config.strengthMax);
        return {
            input: { ...input, value },
            value,
        };
    }

    if (capability === 'shock' && action === 'start') {
        const voltage = cooldown.clamp(Number(input.voltage), 0, config.voltageMax);
        return {
            input: { ...input, voltage },
            value: voltage,
        };
    }

    return { input, value: null };
}

function getAutoStopAction(capability, action) {
    if (capability === 'strength' && action === 'set') return 'stop';
    if (capability === 'shock' && action === 'start') return 'stop';
    return '';
}

async function handleCapability(req, res) {
    if (!requireControlAccess(req, res)) return;

    const body = req.body || {};
    const capability = deviceRegistry.resolveCapabilityAlias(body.capability || body.deviceCapability || '');
    const action = String(body.action || '').trim();

    if (!capability || !action) {
        return res.status(400).json({ ok: false, error: 'capability and action are required' });
    }

    const stopAction = isStopAction(capability, action);
    if (!stopAction && !requireSideEffectAccess(config, res)) return;

    const target = await resolveTarget({
        requestedId: body.deviceId,
        requestedType: body.deviceType,
        requestedCapability: capability,
        getDevices: gatewayClient.getDevices,
        allowOffline: stopAction,
    }).catch(() => ({ ok: false, statusCode: 502, error: 'Gateway unreachable' }));

    if (!target.ok) {
        return res.status(target.statusCode || 400).json({ ok: false, code: target.code || '', error: target.error, candidates: target.candidates || [] });
    }

    const rawInput = normalizeCapabilityInput(capability, action, body);
    const isActuator = (capability === 'strength' && action === 'set') || (capability === 'shock' && action === 'start');
    const requestedValue = isActuator
        ? (capability === 'shock' ? Number(rawInput.voltage) : Number(rawInput.value))
        : null;
    const requestedDurationMs = isActuator && body.durationMs !== undefined ? Number(body.durationMs) : 0;

    if (isActuator && !requireChannelEnabled(normalizeChannel(capability), res)) return;

    if (isActuator && !stopAction && isLlmToolRequest(req) && config.aiAutonomy !== 'active') {
        appendAuditLog({
            kind: 'capability',
            ok: false,
            deviceId: target.deviceId,
            deviceType: target.deviceType || body.deviceType || null,
            capability,
            action,
            source: req.headers['x-st-source'] || 'api',
            error: 'AI autonomy is passive; model-initiated device control is disabled',
        });
        return res.status(403).json({
            ok: false,
            error: 'AI autonomy is passive; model-initiated device control is disabled',
            aiAutonomy: config.aiAutonomy,
        });
    }

    const outputPermit = isActuator ? createOutputPermit(capability) : null;

    if (isActuator) {
        const cd = cooldown.checkCooldown();
        if (!cd.allowed) {
            return res.status(429).json({ ok: false, error: 'Cooldown active', remainingMs: cd.remainingMs });
        }
    }

    const { input, value } = clampActuatorInput(capability, action, rawInput);
    const durationMs = isActuator && body.durationMs !== undefined
        ? cooldown.clamp(Number(body.durationMs), config.minDurationMs, config.maxDurationMs)
        : 0;

    try {
        const result = await gatewayClient.invokeCapabilityAction(
            target.deviceId,
            capability,
            action,
            input,
            { durationMs },
        );
        if (isActuator && !isOutputPermitCurrent(outputPermit)) {
            const stop = await stopOutputTarget({
                deviceId: target.deviceId,
                deviceType: target.deviceType || body.deviceType || '',
                channel: capability,
            });
            appendAuditLog({
                kind: 'capability',
                ok: false,
                deviceId: target.deviceId,
                deviceType: target.deviceType || body.deviceType || null,
                capability,
                action,
                input,
                value,
                requestedValue,
                requestedDurationMs,
                source: req.headers['x-st-source'] || 'api',
                error: 'Output permission changed while capability call was in flight',
                recovered: stop.ok,
                stop,
            });
            return res.status(stop.ok ? 409 : 502).json({
                ok: false,
                error: stop.ok
                    ? 'Output permission changed while capability call was in flight; the device was stopped'
                    : 'Output permission changed while capability call was in flight, and stop confirmation failed',
                channel: capability,
                stopped: stop.ok,
                stop,
            });
        }
        const autoStopAction = durationMs > 0 ? getAutoStopAction(capability, action) : '';

        if (autoStopAction) {
            outputScheduler.scheduleStop({
                deviceId: target.deviceId,
                channel: capability,
                durationMs,
                stop: () => gatewayClient.stopDeviceOutput({
                    deviceId: target.deviceId,
                    capability,
                    source: 'sillytavern-auto-stop',
                    note: '酒馆能力调用到时并确认归零',
                }),
                audit: {
                    source: req.headers['x-st-source'] || 'api',
                    controlPath: `${capability}.${autoStopAction}`,
                },
            });
        }

        if (isActuator) {
            cooldown.recordTrigger();
        }

        appendAuditLog({
            kind: 'capability',
            ok: true,
            deviceId: target.deviceId,
            deviceType: target.deviceType || body.deviceType || null,
            capability,
            action,
            input,
            value,
            requestedValue,
            durationMs,
            requestedDurationMs,
            autoStopAction: autoStopAction || '',
            confirmed: false,
            verification: 'gateway-response',
            source: req.headers['x-st-source'] || 'api',
            resolution: target.resolution,
            transport: result?.transport || result?.result?.transport || null,
        });

        res.json({
            ok: true,
            deviceId: target.deviceId,
            deviceType: target.deviceType || body.deviceType || null,
            capability,
            action,
            input,
            value,
            requestedValue,
            durationMs,
            requestedDurationMs,
            autoStopAction: autoStopAction || null,
            confirmed: false,
            verification: 'gateway-response',
            resolution: target.resolution,
            transport: result?.transport || result?.result?.transport || null,
            result,
        });
    } catch (err) {
        appendAuditLog({
            kind: 'capability',
            ok: false,
            deviceId: target.deviceId,
            deviceType: target.deviceType || body.deviceType || null,
            capability,
            action,
            input,
            value,
            durationMs,
            source: req.headers['x-st-source'] || 'api',
            resolution: target.resolution,
            error: err?.message || 'Gateway unreachable',
        });
        res.status(err.statusCode || 502).json({ ok: false, error: err.message || 'Gateway unreachable' });
    }
}

module.exports = handleCapability;
