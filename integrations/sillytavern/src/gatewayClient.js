// HTTP client to local IoT device gateway (port 5278)
const config = require('./config');

async function sendCommand(deviceId, operation, params = {}) {
    const url = `${config.gatewayUrl}/api/devices/${deviceId}/operations/${operation}`;
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params }),
    });
    return response.json();
}

async function getDevices() {
    const url = `${config.gatewayUrl}/api/devices`;
    const response = await fetch(url);
    return response.json();
}

module.exports = { sendCommand, getDevices };
