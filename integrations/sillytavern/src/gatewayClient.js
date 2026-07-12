// HTTP client to local IoT device gateway (port 5278)
// Uses node-fetch for Node < 18 compatibility
let fetchImpl;
try {
    fetchImpl = globalThis.fetch;
} catch {
    fetchImpl = require('node-fetch');
}
const config = require('./config');

async function sendCommand(deviceId, operation, params = {}) {
    const url = `${config.gatewayUrl}/api/devices/${deviceId}/operations/${operation}`;
    const response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params }),
    });
    return response.json();
}

async function getDevices() {
    const url = `${config.gatewayUrl}/api/devices`;
    const response = await fetchImpl(url);
    return response.json();
}

module.exports = { sendCommand, getDevices };
