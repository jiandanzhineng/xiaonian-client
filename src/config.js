const fs = require('fs');
const path = require('path');

// Load .env lazily without pulling in an extra dependency.
function loadEnvFile() {
    const filePath = path.join(__dirname, '..', '.env');
    if (!fs.existsSync(filePath)) return;

    const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eq = line.indexOf('=');
        if (eq <= 0) continue;

        const key = line.slice(0, eq).trim();
        if (!key || process.env[key] !== undefined) continue;

        let value = line.slice(eq + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith('\'') && value.endsWith('\''))) {
            value = value.slice(1, -1);
        }
        process.env[key] = value;
    }
}

loadEnvFile();

// Config from environment variables with safe fallbacks
function intEnv(name, fallback) {
    const value = Number.parseInt(process.env[name] || String(fallback), 10);
    return Number.isFinite(value) ? value : fallback;
}

function boundedIntEnv(name, fallback, min, max) {
    return Math.min(Math.max(intEnv(name, fallback), min), max);
}

function legacyMaxValue() {
    return boundedIntEnv('IOT_MAX_VALUE', 50, 0, 255);
}

function strengthMax() {
    return boundedIntEnv('IOT_STRENGTH_MAX', legacyMaxValue(), 0, 255);
}

function voltageMax() {
    return boundedIntEnv('IOT_VOLTAGE_MAX', Math.min(legacyMaxValue(), 100), 0, 100);
}

function maxValueForChannel(channel) {
    const normalized = String(channel || '').trim().toLowerCase();
    return normalized === 'shock' || normalized === 'voltage' ? voltageMax() : strengthMax();
}

function normalizeUrl(value) {
    const raw = String(value || '').trim();
    if (!raw) return '';
    try {
        return new URL(raw).toString().replace(/\/$/, '');
    } catch (_) {
        return raw.replace(/\/$/, '');
    }
}

function gatewayCandidates() {
    const values = [
        process.env.IOT_GATEWAY_URL,
        'http://127.0.0.1:3000',
        'http://127.0.0.1:5278',
    ]
        .map(normalizeUrl)
        .filter(Boolean);

    return Array.from(new Set(values));
}

module.exports = {
    get gatewayUrl() {
        return gatewayCandidates()[0] || 'http://127.0.0.1:3000';
    },
    get gatewayUrls() {
        return gatewayCandidates();
    },
    get defaultDeviceId() {
        return process.env.IOT_DEVICE_ID || '';
    },
    get strengthMax() {
        return strengthMax();
    },
    get voltageMax() {
        return voltageMax();
    },
    get maxValue() {
        return Math.min(strengthMax(), voltageMax());
    },
    maxValueForChannel,
    get maxDurationMs() {
        return intEnv('IOT_MAX_DURATION_MS', 5000);
    },
    get minDurationMs() {
        return intEnv('IOT_MIN_DURATION_MS', 200);
    },
    get cooldownMs() {
        return intEnv('IOT_COOLDOWN_MS', 3000);
    },
    get enabled() {
        return process.env.IOT_ENABLED === 'true';
    },
    get strengthEnabled() {
        return process.env.IOT_STRENGTH_ENABLED !== 'false';
    },
    get shockEnabled() {
        return process.env.IOT_SHOCK_ENABLED !== 'false';
    },
    get controlToken() {
        return process.env.IOT_CONTROL_TOKEN || '';
    },
    get safetyConsentVersion() {
        return process.env.IOT_SAFETY_CONSENT_VERSION || '';
    },
    get aiAutonomy() {
        const raw = String(process.env.IOT_AI_AUTONOMY || 'active').trim().toLowerCase();
        return raw === 'passive' ? 'passive' : 'active';
    },
    get realtimeReportMs() {
        return intEnv('IOT_REALTIME_REPORT_MS', 250);
    },
    get idleReportMs() {
        return intEnv('IOT_IDLE_REPORT_MS', 1000);
    },
    get reportHoldMs() {
        return intEnv('IOT_REPORT_HOLD_MS', 60000);
    },
    get deepIdleReportMs() {
        return intEnv('IOT_DEEP_IDLE_REPORT_MS', 5000);
    },
    get deepIdleHoldMs() {
        return intEnv('IOT_DEEP_IDLE_HOLD_MS', 300000);
    },
    get gameTickMs() {
        return intEnv('IOT_GAME_TICK_MS', 250);
    },
    get gatewayTimeoutMs() {
        return intEnv('IOT_GATEWAY_TIMEOUT_MS', 8000);
    },
};
