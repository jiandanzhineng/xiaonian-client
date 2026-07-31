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

async function fetchWithTimeout(url, init) {
    const timeoutMs = config.gatewayTimeoutMs;
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    if (init.signal) {
        if (init.signal.aborted) onAbort();
        else init.signal.addEventListener('abort', onAbort);
    }
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetchImpl(url, { ...init, signal: controller.signal });
    } catch (err) {
        if (err?.name === 'AbortError') {
            const error = new Error('Gateway request timed out');
            error.statusCode = 504;
            error.code = 'GATEWAY_TIMEOUT';
            error.retryable = false;
            throw error;
        }
        throw err;
    } finally {
        clearTimeout(timer);
        if (init.signal) init.signal.removeEventListener('abort', onAbort);
    }
}

function gatewayUrls() {
    const preferred = [config.gatewayUrl].filter(Boolean);
    if (lastHealthyGatewayUrl && !preferred.includes(lastHealthyGatewayUrl)) preferred.push(lastHealthyGatewayUrl);
    for (const item of config.gatewayUrls || [config.gatewayUrl]) {
        if (!preferred.includes(item)) preferred.push(item);
    }
    return preferred;
}

function hasStructuredGatewayError(data) {
    if (!data || typeof data !== 'object') return false;
    if (typeof data.error === 'string' && data.error.trim()) return true;
    if (data.error && typeof data.error === 'object') {
        if (typeof data.error.code === 'string' && data.error.code.trim()) return true;
        if (typeof data.error.message === 'string' && data.error.message.trim()) return true;
    }
    return Boolean(
        (typeof data.code === 'string' && data.code.trim())
        || (typeof data.message === 'string' && data.message.trim())
    );
}

function shouldRetryGateway(response, data, text) {
    if (response.status >= 500) return !hasStructuredGatewayError(data);
    if (response.status === 404) {
        const code = data?.error?.code || data?.code || '';
        if (code === 'DEVICE_NOT_FOUND') return false;
        if (typeof text === 'string' && /not found/i.test(text)) return true;
        return !data;
    }
    return false;
}

function errorMessageOf(data, status) {
    const error = data?.error;
    if (typeof error === 'string' && error) return error;
    if (error && typeof error.message === 'string' && error.message) return error.message;
    if (typeof data?.message === 'string' && data.message) return data.message;
    return `Gateway request failed (${status})`;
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
        const error = new Error(errorMessageOf(data, response.status));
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
            const response = await fetchWithTimeout(`${baseUrl}${path}`, requestInit);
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
                const errorCode = data?.error?.code || data?.code || '';
                const isFallbackDeviceMiss = response.status === 404
                    && errorCode === 'DEVICE_NOT_FOUND'
                    && baseUrl !== config.gatewayUrl
                    && lastError;
                if (isFallbackDeviceMiss) continue;
                if (shouldRetryGateway(response, data, text) && urls.length > 1) {
                    lastError = new Error(errorMessageOf(data, response.status));
                    lastError.statusCode = response.status;
                    lastError.responseBody = data;
                    continue;
                }

                const error = new Error(errorMessageOf(data, response.status));
                error.statusCode = response.status;
                error.responseBody = data;
                error.retryable = false;
                throw error;
            }

            lastHealthyGatewayUrl = baseUrl;
            return data;
        } catch (error) {
            if (error?.retryable === false) throw error;
            lastError = error;
        }
    }

    throw lastError || new Error('Gateway unreachable');
}

function durationHeaders(options = {}) {
    const durationMs = Math.round(Number(options.durationMs) || 0);
    return durationMs > 0 ? { 'X-Control-Duration-Ms': String(durationMs) } : {};
}

async function sendCommand(deviceId, operation, params = {}, options = {}) {
    return requestGateway(`/api/devices/${deviceId}/operations/${operation}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...durationHeaders(options) },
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

async function invokeCapabilityAction(deviceId, capability, action, input = {}, options = {}) {
    return requestGateway(`/api/devices/${deviceId}/capabilities/${encodeURIComponent(capability)}/actions/${encodeURIComponent(action)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...durationHeaders(options) },
        body: JSON.stringify(input || {}),
    });
}

async function touchReportingLease(deviceId, { leaseId, ttlMs } = {}) {
    return requestGateway(`/api/devices/${encodeURIComponent(deviceId)}/reporting-lease`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leaseId, ttlMs }),
    });
}

async function releaseReportingLease(deviceId, { leaseId } = {}) {
    return requestGateway(`/api/devices/${encodeURIComponent(deviceId)}/reporting-lease`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ leaseId }),
    });
}

async function runVerifiedTestPulse({ deviceId = '', value = 10, durationMs = 200, capability = 'strength' } = {}) {
    return requestGateway('/api/device-spirit/test-pulse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            deviceId,
            value,
            durationMs,
            capability,
            source: 'plugin-audit',
            route: 'plugin-delivery-audit',
        }),
    });
}

async function stopDeviceOutput({ deviceId = '', capability = '', source = 'sillytavern', note = '' } = {}) {
    const result = await requestGateway('/api/device-spirit/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, capability, source, note, recordAudit: true }),
    });
    if (result?.ok !== true || result?.transport === 'noop' || !result?.applied) {
        const error = new Error(result?.note || 'Device stop state was not confirmed');
        error.code = 'DEVICE_STOP_UNCONFIRMED';
        error.statusCode = 504;
        error.responseBody = result;
        throw error;
    }
    return result;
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

async function getProvisionContext() {
    return requestGateway('/api/provision/context');
}

async function scanProvisionDevices({ deviceId, scanTimeout, force } = {}) {
    const params = new URLSearchParams();
    if (deviceId) params.set('deviceId', deviceId);
    if (scanTimeout !== undefined && scanTimeout !== null) params.set('scanTimeout', String(scanTimeout));
    if (force === '1' || force === 'true') params.set('force', '1');
    const query = params.toString();
    return requestGateway(`/api/provision/devices${query ? `?${query}` : ''}`);
}

async function listProvisionSessions() {
    return requestGateway('/api/provision/sessions');
}

async function createProvisionSession(input = {}) {
    return requestGateway('/api/provision/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
    });
}

async function getProvisionSession(sessionId) {
    return requestGateway(`/api/provision/sessions/${encodeURIComponent(sessionId)}`);
}

async function removeProvisionSession(sessionId) {
    return requestGateway(`/api/provision/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
    });
}

async function updateProvisionWifi(sessionId, input = {}) {
    return requestGateway(`/api/provision/sessions/${encodeURIComponent(sessionId)}/wifi`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
    });
}

async function connectProvisionWifi(sessionId, input = {}) {
    return requestGateway(`/api/provision/sessions/${encodeURIComponent(sessionId)}/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
    });
}

async function updateProvisionBroker(sessionId, input = {}) {
    return requestGateway(`/api/provision/sessions/${encodeURIComponent(sessionId)}/broker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
    });
}

async function applyProvisionSession(sessionId) {
    return requestGateway(`/api/provision/sessions/${encodeURIComponent(sessionId)}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
    });
}

async function checkProvisionSessionMqtt(sessionId) {
    return requestGateway(`/api/provision/sessions/${encodeURIComponent(sessionId)}/check-mqtt`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
    });
}

async function checkProvisionMqttForDevice(input = {}) {
    return requestGateway('/api/provision/check-mqtt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
    });
}

module.exports = {
    sendCommand,
    getDevices,
    getDevice,
    getDeviceTypeConfig,
    getDeviceCapabilities,
    invokeCapabilityAction,
    touchReportingLease,
    releaseReportingLease,
    runVerifiedTestPulse,
    stopDeviceOutput,
    getControllerHubStatus,
    claimController,
    releaseController,
    getLastHealthyGatewayUrl,
    requestGateway,
    parseJsonResponse,
    hasStructuredGatewayError,
    CONTROL_CLIENT_HEADERS,
    getProvisionContext,
    scanProvisionDevices,
    listProvisionSessions,
    createProvisionSession,
    getProvisionSession,
    removeProvisionSession,
    updateProvisionWifi,
    connectProvisionWifi,
    updateProvisionBroker,
    applyProvisionSession,
    checkProvisionSessionMqtt,
    checkProvisionMqttForDevice,
};
