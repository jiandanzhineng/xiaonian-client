// HTTP client to the local control panel / gateway API.
const fetchImpl = typeof globalThis.fetch === 'function'
    ? globalThis.fetch.bind(globalThis)
    : require('node-fetch');
const config = require('./config');

let lastHealthyGatewayUrl = '';
const CONTROL_CLIENT_HEADERS = Object.freeze({
    'X-Control-Client': 'sillytavern-bridge',
    'X-Control-Channel': 'sillytavern',
});

function gatewayUrls() {
    const preferred = [];
    if (lastHealthyGatewayUrl) preferred.push(lastHealthyGatewayUrl);
    for (const item of config.gatewayUrls || [config.gatewayUrl]) {
        if (!preferred.includes(item)) preferred.push(item);
    }
    return preferred;
}

function shouldRetryGateway(response, data, text) {
    if (response.status >= 500) return true;
    if (response.status === 404) {
        const code = data?.error?.code || data?.code || '';
        if (code === 'DEVICE_NOT_FOUND') return false;
        if (typeof text === 'string' && /not found/i.test(text)) return true;
        return !data;
    }
    return false;
}

function mergeHeaders(headers = {}) {
    const normalized = { ...CONTROL_CLIENT_HEADERS };

    if (typeof globalThis.Headers === 'function' && headers instanceof globalThis.Headers) {
        headers.forEach((value, key) => {
            normalized[key] = value;
        });
        return normalized;
    }

    if (Array.isArray(headers)) {
        for (const [key, value] of headers) {
            normalized[String(key)] = String(value);
        }
        return normalized;
    }

    if (headers && typeof headers === 'object') {
        for (const [key, value] of Object.entries(headers)) {
            normalized[key] = String(value);
        }
    }

    return normalized;
}

async function parseJsonResponse(response) {
    const text = await response.text();
    let data = null;
    if (text) {
        try {
            data = JSON.parse(text);
        } catch (err) {
            const error = new Error('Gateway returned invalid JSON');
            error.statusCode = 502;
            error.responseText = text;
            throw error;
        }
    }

    if (!response.ok) {
        const error = new Error(data?.error || `Gateway request failed (${response.status})`);
        error.statusCode = response.status;
        error.responseBody = data;
        throw error;
    }

    return data;
}

async function requestGateway(path, init = {}) {
    const urls = gatewayUrls();
    let lastError = null;
    const requestInit = {
        ...init,
        headers: mergeHeaders(init.headers),
    };

    for (const baseUrl of urls) {
        try {
            const response = await fetchImpl(`${baseUrl}${path}`, requestInit);
            const text = await response.text();
            let data = null;
            if (text) {
                try {
                    data = JSON.parse(text);
                } catch (err) {
                    if (urls.length > 1) {
                        lastError = new Error('Gateway returned invalid JSON');
                        lastError.statusCode = 502;
                        lastError.responseText = text;
                        continue;
                    }
                    const error = new Error('Gateway returned invalid JSON');
                    error.statusCode = 502;
                    error.responseText = text;
                    throw error;
                }
            }

            if (!response.ok) {
                if (shouldRetryGateway(response, data, text) && urls.length > 1) {
                    lastError = new Error(data?.error || `Gateway request failed (${response.status})`);
                    lastError.statusCode = response.status;
                    lastError.responseBody = data;
                    continue;
                }

                const error = new Error(data?.error || `Gateway request failed (${response.status})`);
                error.statusCode = response.status;
                error.responseBody = data;
                throw error;
            }

            lastHealthyGatewayUrl = baseUrl;
            return data;
        } catch (error) {
            lastError = error;
        }
    }

    throw lastError || new Error('Gateway unreachable');
}

async function sendCommand(deviceId, operation, params = {}) {
    return requestGateway(`/api/devices/${deviceId}/operations/${operation}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params }),
    });
}

async function getDevices() {
    return requestGateway('/api/devices');
}

async function getDevice(deviceId) {
    return requestGateway(`/api/devices/${deviceId}`);
}

async function getDeviceTypeConfig(type) {
    return requestGateway(`/api/device-types/${encodeURIComponent(type)}/config`);
}

async function getDeviceCapabilities() {
    return requestGateway('/api/device-capabilities');
}

async function invokeCapabilityAction(deviceId, capability, action, input = {}) {
    return requestGateway(`/api/devices/${deviceId}/capabilities/${encodeURIComponent(capability)}/actions/${encodeURIComponent(action)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input || {}),
    });
}

async function getControllerHubStatus() {
    return requestGateway('/api/controller-hub/status');
}

async function claimController({ detail = 'sillytavern-manual-claim', deviceId = '' } = {}) {
    return requestGateway('/api/controller-hub/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ detail, deviceId }),
    });
}

async function releaseController() {
    return requestGateway('/api/controller-hub/release', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
    });
}

function getLastHealthyGatewayUrl() {
    return lastHealthyGatewayUrl;
}

module.exports = {
    sendCommand,
    getDevices,
    getDevice,
    getDeviceTypeConfig,
    getDeviceCapabilities,
    invokeCapabilityAction,
    getControllerHubStatus,
    claimController,
    releaseController,
    getLastHealthyGatewayUrl,
    requestGateway,
    parseJsonResponse,
    CONTROL_CLIENT_HEADERS,
};
