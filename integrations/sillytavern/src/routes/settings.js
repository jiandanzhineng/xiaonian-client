// GET/POST /api/plugins/st-iot-bridge/settings - runtime settings persisted to .env
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { requireControlAccess } = require('../auth');
const { pauseOutputChannels } = require('../channelControlService');
const reportingManager = require('../reportingManager');
const { isSafetyConsentAccepted } = require('../safetyConsent');

const ENV_KEYS = [
    'IOT_GATEWAY_URL',
    'IOT_DEVICE_ID',
    'IOT_MAX_VALUE',
    'IOT_STRENGTH_MAX',
    'IOT_VOLTAGE_MAX',
    'IOT_MAX_DURATION_MS',
    'IOT_MIN_DURATION_MS',
    'IOT_COOLDOWN_MS',
    'IOT_ENABLED',
    'IOT_STRENGTH_ENABLED',
    'IOT_SHOCK_ENABLED',
    'IOT_CONTROL_TOKEN',
    'IOT_SAFETY_CONSENT_VERSION',
    'IOT_AI_AUTONOMY',
];

const FIELD_TO_ENV = {
    gatewayUrl: 'IOT_GATEWAY_URL',
    defaultDeviceId: 'IOT_DEVICE_ID',
    strengthMax: 'IOT_STRENGTH_MAX',
    voltageMax: 'IOT_VOLTAGE_MAX',
    maxDurationMs: 'IOT_MAX_DURATION_MS',
    minDurationMs: 'IOT_MIN_DURATION_MS',
    cooldownMs: 'IOT_COOLDOWN_MS',
    enabled: 'IOT_ENABLED',
    strengthEnabled: 'IOT_STRENGTH_ENABLED',
    shockEnabled: 'IOT_SHOCK_ENABLED',
    controlToken: 'IOT_CONTROL_TOKEN',
    safetyConsentVersion: 'IOT_SAFETY_CONSENT_VERSION',
    aiAutonomy: 'IOT_AI_AUTONOMY',
};

function envPath() {
    const testPath = String(process.env.ST_IOT_TEST_ENV_PATH || '').trim();
    if (process.env.ST_IOT_SMOKE_TEST === '1' && testPath) return path.resolve(testPath);
    return path.join(__dirname, '..', '..', '.env');
}

function currentSettings() {
    return {
        gatewayUrl: config.gatewayUrl,
        defaultDeviceId: config.defaultDeviceId,
        strengthMax: config.strengthMax,
        voltageMax: config.voltageMax,
        maxValue: config.maxValue,
        maxDurationMs: config.maxDurationMs,
        minDurationMs: config.minDurationMs,
        cooldownMs: config.cooldownMs,
        enabled: config.enabled,
        strengthEnabled: config.strengthEnabled,
        shockEnabled: config.shockEnabled,
        controlTokenConfigured: Boolean(config.controlToken),
        safetyConsentVersion: config.safetyConsentVersion,
        aiAutonomy: config.aiAutonomy,
    };
}

function normalizeSettings(input) {
    const next = {};
    if (input.gatewayUrl !== undefined) next.gatewayUrl = normalizeUrl(input.gatewayUrl);
    if (input.defaultDeviceId !== undefined) next.defaultDeviceId = normalizeEnvValue(input.defaultDeviceId, 'defaultDeviceId');
    if (input.strengthMax !== undefined) next.strengthMax = normalizeLimit(input.strengthMax, 0, 255, 'strengthMax');
    if (input.voltageMax !== undefined) next.voltageMax = normalizeLimit(input.voltageMax, 0, 100, 'voltageMax');
    if (input.maxValue !== undefined) {
        const legacyMax = normalizeLimit(input.maxValue, 0, 255, 'maxValue');
        if (next.strengthMax === undefined) next.strengthMax = legacyMax;
        if (next.voltageMax === undefined) next.voltageMax = Math.min(legacyMax, 100);
    }
    if (input.maxDurationMs !== undefined) next.maxDurationMs = clampInt(input.maxDurationMs, 100, 30000, 5000);
    if (input.minDurationMs !== undefined) next.minDurationMs = clampInt(input.minDurationMs, 50, 30000, 200);
    if (input.cooldownMs !== undefined) next.cooldownMs = clampInt(input.cooldownMs, 0, 60000, 3000);
    if (input.enabled !== undefined) next.enabled = normalizeBoolean(input.enabled, 'enabled');
    if (input.strengthEnabled !== undefined) next.strengthEnabled = normalizeBoolean(input.strengthEnabled, 'strengthEnabled');
    if (input.shockEnabled !== undefined) next.shockEnabled = normalizeBoolean(input.shockEnabled, 'shockEnabled');
    if (input.controlToken !== undefined) next.controlToken = normalizeEnvValue(input.controlToken, 'controlToken');
    if (input.safetyConsentVersion !== undefined) {
        next.safetyConsentVersion = normalizeEnvValue(input.safetyConsentVersion, 'safetyConsentVersion');
    }
    if (input.aiAutonomy !== undefined) next.aiAutonomy = normalizeAiAutonomy(input.aiAutonomy);
    if (next.minDurationMs !== undefined && next.maxDurationMs !== undefined && next.minDurationMs > next.maxDurationMs) {
        next.minDurationMs = next.maxDurationMs;
    }
    return next;
}

function normalizeUrl(value) {
    const raw = normalizeEnvValue(value, 'gatewayUrl');
    let parsed;
    try {
        parsed = new URL(raw);
    } catch (err) {
        const error = new Error('gatewayUrl must be a valid URL');
        error.statusCode = 400;
        throw error;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        const error = new Error('gatewayUrl must use http or https');
        error.statusCode = 400;
        throw error;
    }
    return parsed.toString().replace(/\/$/, '');
}

function normalizeEnvValue(value, field) {
    const raw = String(value).trim();
    if (/[\r\n#]/.test(raw)) {
        const error = new Error(`${field} contains unsupported characters`);
        error.statusCode = 400;
        throw error;
    }
    return raw;
}

function clampInt(value, min, max, fallback) {
    const n = Number.parseInt(value, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(Math.max(n, min), max);
}

function normalizeLimit(value, min, max, field) {
    const raw = typeof value === 'string' ? value.trim() : value;
    const numericScalar = typeof raw === 'number' || typeof raw === 'string';
    const number = !numericScalar || raw === '' ? Number.NaN : Number(raw);
    if (!Number.isFinite(number)) {
        const error = new Error(`${field} must be a finite number`);
        error.statusCode = 400;
        throw error;
    }
    return Math.min(Math.max(Math.round(number), min), max);
}

function normalizeBoolean(value, field) {
    if (value === true || value === 'true') return true;
    if (value === false || value === 'false') return false;
    const error = new Error(`${field} must be true or false`);
    error.statusCode = 400;
    throw error;
}

function normalizeAiAutonomy(value) {
    const raw = String(value || '').trim().toLowerCase();
    if (raw === 'active' || raw === 'passive') return raw;
    const error = new Error('aiAutonomy must be "active" or "passive"');
    error.statusCode = 400;
    throw error;
}

function readEnvFile(filePath) {
    if (!fs.existsSync(filePath)) return [];
    return fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
}

function writeEnv(settings) {
    const filePath = envPath();
    const lines = readEnvFile(filePath);
    const values = {};
    for (const [field, key] of Object.entries(FIELD_TO_ENV)) {
        if (settings[field] !== undefined) values[key] = String(settings[field]);
    }
    for (const field of ['enabled', 'strengthEnabled', 'shockEnabled']) {
        const key = FIELD_TO_ENV[field];
        if (values[key] !== undefined) values[key] = settings[field] ? 'true' : 'false';
    }

    const seen = new Set();
    const out = lines.map((line) => {
        const match = line.match(/^\s*([A-Z0-9_]+)\s*=/);
        if (!match) return line;
        const key = match[1];
        if (!(key in values)) return line;
        seen.add(key);
        return `${key}=${values[key]}`;
    }).filter((line, index, arr) => !(line === '' && index === arr.length - 1));

    for (const key of ENV_KEYS) {
        if (key in values && !seen.has(key)) out.push(`${key}=${values[key]}`);
    }
    fs.writeFileSync(filePath, out.join('\n') + '\n', { mode: 0o600 });
    if (process.platform !== 'win32') fs.chmodSync(filePath, 0o600);
    for (const [field, key] of Object.entries(FIELD_TO_ENV)) {
        if (settings[field] !== undefined) process.env[key] = values[key];
    }
}

async function handleGetSettings(req, res) {
    if (!requireControlAccess(req, res)) return;
    res.json({ ok: true, settings: currentSettings(), envPath: envPath() });
}

async function handlePostSettings(req, res) {
    if (!requireControlAccess(req, res)) return;
    const body = req.body || {};
    try {
        const settings = normalizeSettings(body.settings || body);
        const wasControlAllowed = config.enabled && isSafetyConsentAccepted(config);
        writeEnv(settings);
        const controlAllowed = config.enabled && isSafetyConsentAccepted(config);
        const controlRevoked = wasControlAllowed && !controlAllowed;
        const stopAllControl = settings.enabled === false || controlRevoked;
        const channelsToPause = [];
        if (stopAllControl || settings.strengthEnabled === false) channelsToPause.push('strength');
        if (stopAllControl || settings.shockEnabled === false) channelsToPause.push('shock');

        let reportingUpdate;
        if (stopAllControl) {
            const { runner } = require('./game');
            runner.stop();
            reportingUpdate = reportingManager.shutdown();
        } else {
            reportingUpdate = reportingManager.setDirectorPinnedFast(controlAllowed);
        }

        let pause = null;
        if (channelsToPause.length) {
            pause = await pauseOutputChannels(channelsToPause, {
                source: req.headers['x-st-source'] || 'settings',
                reason: stopAllControl ? 'global-permission-pause' : 'channel-permission-pause',
            });
        }
        await reportingUpdate;

        const saved = currentSettings();
        if (pause && !pause.ok) {
            return res.status(502).json({
                ok: false,
                error: 'Control permission is disabled, but one or more devices did not confirm stop; use Stop All and inspect the device',
                settings: saved,
                pause,
                envPath: envPath(),
            });
        }
        res.json({ ok: true, settings: saved, pause, envPath: envPath() });
    } catch (err) {
        res.status(err.statusCode || 400).json({ ok: false, error: err.message || 'Invalid settings' });
    }
}

module.exports = { handleGetSettings, handlePostSettings, normalizeSettings, currentSettings };
