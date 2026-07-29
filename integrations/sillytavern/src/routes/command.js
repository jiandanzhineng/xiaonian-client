// POST /api/plugins/st-iot-bridge/command
// Receives function tool calls from LLM, validates, forwards to gateway
const gatewayClient = require('../gatewayClient');
const cooldown = require('../cooldownManager');
const deviceRegistry = require('../deviceRegistry');
const config = require('../config');
const { resolveTarget } = require('../targetResolver');
const { appendAuditLog } = require('../auditLog');
const { requireSideEffectAccess, isLlmToolRequest } = require('../safetyConsent');
const outputScheduler = require('../outputScheduler');
const {
    channelForBinding,
    createOutputPermit,
    isOutputPermitCurrent,
    requireChannelEnabled,
} = require('../channelPermissions');
const { stopOutputTarget } = require('../channelControlService');

const { requireControlAccess } = require('../auth');
async function handleCommand(req, res) {
    if (!requireControlAccess(req, res)) return;
    if (!requireSideEffectAccess(config, res)) return;

    const { deviceId, deviceType, deviceCapability, value, intensity, voltage, durationMs } = req.body || {};
    const requestedValue = value ?? intensity ?? voltage ?? 0;
    const requestedDurationMs = durationMs ?? config.minDurationMs;
    const target = await resolveTarget({
        requestedId: deviceId,
        requestedType: deviceType,
        requestedCapability: deviceCapability,
        getDevices: gatewayClient.getDevices,
    }).catch(() => ({ ok: false, statusCode: 502, error: 'Gateway unreachable' }));
    if (!target.ok) {
        return res.status(target.statusCode || 400).json({ ok: false, code: target.code || '', error: target.error, candidates: target.candidates || [] });
    }
    const targetId = target.deviceId;

    if (isLlmToolRequest(req) && config.aiAutonomy !== 'active') {
        appendAuditLog({
            kind: 'command',
            ok: false,
            deviceId: targetId,
            deviceType: target.deviceType || deviceType || null,
            source: req.headers['x-st-source'] || 'api',
            error: 'AI autonomy is passive; model-initiated device control is disabled',
        });
        return res.status(403).json({
            ok: false,
            error: 'AI autonomy is passive; model-initiated device control is disabled',
            aiAutonomy: config.aiAutonomy,
        });
    }

    const resolvedType = deviceType || target.deviceType || 'pwm-output';
    const binding = deviceRegistry.getDirectCommandBinding({
        deviceType: resolvedType,
        requestedCapability: deviceCapability,
        prefersVoltage: voltage !== undefined && value === undefined && intensity === undefined,
    });
    const outputChannel = channelForBinding(binding);
    const outputCeiling = config.maxValueForChannel(outputChannel);
    const validated = cooldown.validateParams(requestedValue, requestedDurationMs, outputCeiling);
    if (!requireChannelEnabled(outputChannel, res)) return;
    const outputPermit = createOutputPermit(outputChannel);

    const cd = cooldown.checkCooldown();
    if (!cd.allowed) {
        return res.status(429).json({ ok: false, error: 'Cooldown active', remainingMs: cd.remainingMs });
    }

    try {
        let result;
        if (binding.mode === 'capability') {
            result = await gatewayClient.invokeCapabilityAction(
                targetId,
                binding.capability,
                binding.action,
                { [binding.valueKey]: validated.value },
                { durationMs: validated.durationMs },
            );
        } else {
            result = await gatewayClient.sendCommand(
                targetId,
                binding.operation,
                { [binding.valueKey]: validated.value },
                { durationMs: validated.durationMs },
            );
        }

        if (!isOutputPermitCurrent(outputPermit)) {
            const stop = await stopOutputTarget({
                deviceId: targetId,
                deviceType: resolvedType,
                channel: outputChannel,
            });
            appendAuditLog({
                kind: 'command',
                ok: false,
                deviceId: targetId,
                deviceType: resolvedType,
                requestedValue,
                requestedDurationMs,
                source: req.headers['x-st-source'] || 'api',
                error: 'Output permission changed while command was in flight',
                recovered: stop.ok,
                stop,
            });
            return res.status(stop.ok ? 409 : 502).json({
                ok: false,
                error: stop.ok
                    ? 'Output permission changed while command was in flight; the device was stopped'
                    : 'Output permission changed while command was in flight, and stop confirmation failed',
                channel: outputChannel,
                stopped: stop.ok,
                stop,
            });
        }

        if (validated.durationMs > 0 && (binding.stopAction || binding.stopOperation)) {
            outputScheduler.scheduleStop({
                deviceId: targetId,
                channel: outputChannel,
                durationMs: validated.durationMs,
                stop: () => gatewayClient.stopDeviceOutput({
                    deviceId: targetId,
                    capability: outputChannel,
                    source: 'sillytavern-auto-stop',
                    note: '酒馆命令到时并确认归零',
                }),
                audit: {
                    source: req.headers['x-st-source'] || 'api',
                    controlPath: binding.mode === 'capability'
                        ? `${binding.capability}.${binding.stopAction}`
                        : binding.stopOperation,
                },
            });
        }

        cooldown.recordTrigger();
        
        // Audit log
        const logEntry = {
            ts: new Date().toISOString(),
            kind: 'command',
            ok: true,
            deviceId: targetId,
            deviceType: resolvedType,
            value: validated.value,
            requestedValue,
            durationMs: validated.durationMs,
            requestedDurationMs,
            wasClamped: validated.wasClamped,
            outputCeiling,
            confirmed: false,
            verification: 'gateway-response',
            source: req.headers['x-st-source'] || 'api',
            resolution: target.resolution,
            transport: result?.transport || result?.result?.transport || null,
            controlPath: binding.mode === 'capability'
                ? `${binding.capability}.${binding.action}`
                : binding.operation,
        };
        appendAuditLog(logEntry);
        console.log('[st-iot-bridge]', JSON.stringify(logEntry));
        
        res.json({
            ok: true,
            deviceId: targetId,
            resolution: target.resolution,
            mode: binding.mode,
            controlPath: binding.mode === 'capability'
                ? `${binding.capability}.${binding.action}`
                : binding.operation,
            value: validated.value,
            requestedValue,
            durationMs: validated.durationMs,
            requestedDurationMs,
            wasClamped: validated.wasClamped,
            outputCeiling,
            confirmed: false,
            verification: 'gateway-response',
            transport: result?.transport || result?.result?.transport || null,
        });
    } catch (err) {
        appendAuditLog({
            kind: 'command',
            ok: false,
            deviceId: targetId,
            deviceType: resolvedType,
            requestedValue,
            requestedDurationMs,
            source: req.headers['x-st-source'] || 'api',
            error: err?.message || 'Gateway unreachable',
        });
        res.status(err.statusCode || 502).json({ ok: false, error: err.message || 'Gateway unreachable' });
    }
}

module.exports = { handleCommand };
