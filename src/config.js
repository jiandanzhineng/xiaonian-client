// Config from environment variables only - no hardcoded values
module.exports = {
    gatewayUrl: process.env.IOT_GATEWAY_URL || 'http://127.0.0.1:5278',
    defaultDeviceId: process.env.IOT_DEVICE_ID || '',
    maxValue: parseInt(process.env.IOT_MAX_VALUE || '100', 10),
    maxDurationMs: parseInt(process.env.IOT_MAX_DURATION_MS || '5000', 10),
    minDurationMs: parseInt(process.env.IOT_MIN_DURATION_MS || '200', 10),
    cooldownMs: parseInt(process.env.IOT_COOLDOWN_MS || '3000', 10),
    get enabled() {
        return process.env.IOT_ENABLED === 'true';
    },
};
