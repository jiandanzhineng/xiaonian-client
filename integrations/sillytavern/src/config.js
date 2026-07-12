// Config from environment variables only - no hardcoded values
function intEnv(name, fallback) {
    const value = Number.parseInt(process.env[name] || String(fallback), 10);
    return Number.isFinite(value) ? value : fallback;
}

module.exports = {
    get gatewayUrl() {
        return process.env.IOT_GATEWAY_URL || 'http://127.0.0.1:5278';
    },
    get defaultDeviceId() {
        return process.env.IOT_DEVICE_ID || '';
    },
    get maxValue() {
        return intEnv('IOT_MAX_VALUE', 100);
    },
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
    get controlToken() {
        return process.env.IOT_CONTROL_TOKEN || '';
    },
};
