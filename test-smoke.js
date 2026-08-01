const assert = require('assert');
const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function startMockGateway() {
    const app = express();
    app.use(express.json());
    const calls = [];
    const failedCapabilityStops = new Set();
    let heldCapability = null;
    const devices = [
        { id: 'td01', type: 'TD01', properties: { value: 0 } },
        { id: 'shock1', type: 'DIANJI', properties: { value: 0 } },
        { id: 'lock1', type: 'ZIDONGSUO', properties: {} },
        { id: 'sensor1', type: 'QIYA', properties: { pressure: 22 } },
    ];

    app.get('/api/devices', (req, res) => {
        res.json(devices);
    });

    app.post('/api/devices/:id/reporting-lease', (req, res) => {
        calls.push({ id: req.params.id, op: 'reporting-lease:touch', body: req.body || {} });
        res.json({ ok: true, reporting: { registered: true, desiredDelayMs: 100 } });
    });

    app.delete('/api/devices/:id/reporting-lease', (req, res) => {
        calls.push({ id: req.params.id, op: 'reporting-lease:release', body: req.body || {} });
        res.json({ ok: true, released: true });
    });

    app.post('/api/devices/:id/operations/:op', (req, res) => {
        if (req.params.id === 'hang1') {
            return; // Simulate a stalled backend (SIGSTOP-like): accept the connection, never respond.
        }
        if (req.params.id === 'timeout1') {
            return res.status(504).json({
                ok: false,
                error: {
                    code: 'DEVICE_STATE_ACK_TIMEOUT',
                    message: '设备未回报目标状态',
                },
            });
        }
        if (req.params.id === 'fail1') {
            return res.status(502).json({ ok: false, error: 'Mock gateway failure' });
        }
        if (req.params.id === 'busy1') {
            return res.status(409).json({ error: { code: 'CONTROLLER_IN_USE', message: '设备正在由另一个控制端控制' } });
        }
        calls.push({ id: req.params.id, op: req.params.op, body: req.body || {} });
        res.json({ ok: true, id: req.params.id, op: req.params.op });
    });

    app.post('/api/devices/:id/capabilities/:capability/actions/:action', async (req, res) => {
        if (req.params.id === 'fail1') {
            return res.status(502).json({ ok: false, error: 'Mock gateway failure' });
        }
        if (req.params.id === 'busy1') {
            return res.status(409).json({ error: { code: 'CONTROLLER_IN_USE', message: '设备正在由另一个控制端控制' } });
        }
        const operation = `${req.params.capability}.${req.params.action}`;
        calls.push({
            id: req.params.id,
            op: operation,
            body: req.body || {},
        });
        if (req.params.action === 'stop' && failedCapabilityStops.has(req.params.id)) {
            return res.status(502).json({ ok: false, error: 'Mock stop failure' });
        }
        if (heldCapability && heldCapability.id === req.params.id && heldCapability.op === operation) {
            const current = heldCapability;
            current.markStarted();
            await current.waitForRelease;
            if (heldCapability === current) heldCapability = null;
        }
        res.json({ ok: true, id: req.params.id, capability: req.params.capability, action: req.params.action });
    });

    app.post('/api/device-spirit/test-pulse', (req, res) => {
        const deviceId = String(req.body?.deviceId || '');
        if (deviceId === 'fail1') {
            return res.status(502).json({ ok: false, error: 'Mock gateway failure' });
        }
        const value = Number(req.body?.value) || 0;
        const durationMs = Number(req.body?.durationMs) || 0;
        calls.push({ id: deviceId, op: 'verified-test-pulse', body: req.body || {} });
        res.json({
            ok: true,
            deviceId,
            value,
            durationMs,
            transport: 'mock',
            capabilities: [{
                ok: true,
                capability: req.body?.capability || 'strength',
                applied: { mode: 'correlated-readback', sequence: 10, observed: { power: value } },
            }],
            completion: {
                ok: true,
                applied: { mode: 'correlated-readback', sequence: 11, observed: { power: 0 } },
            },
        });
    });

    app.post('/api/device-spirit/stop', (req, res) => {
        const deviceId = String(req.body?.deviceId || '');
        const capability = String(req.body?.capability || '');
        calls.push({ id: deviceId, op: `${capability || 'all'}.verified-stop`, body: req.body || {} });
        if (failedCapabilityStops.has(deviceId)) {
            return res.status(504).json({ ok: false, error: 'Mock stop readback failure' });
        }
        if (!devices.some(device => device.id === deviceId)) {
            return res.json({ ok: true, deviceId, transport: 'noop', note: 'Mock device is missing' });
        }
        res.json({
            ok: true,
            deviceId,
            transport: 'mock',
            applied: { mode: 'correlated-readback', sequence: 20, observed: { power: 0, shock: 0, voltage: 0 } },
            capabilities: capability ? [{ ok: true, capability }] : [],
        });
    });

    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    return {
        server,
        calls,
        devices,
        baseUrl: `http://127.0.0.1:${server.address().port}`,
        failCapabilityStop(deviceId, fail = true) {
            if (fail) failedCapabilityStops.add(deviceId);
            else failedCapabilityStops.delete(deviceId);
        },
        holdNextCapability(id, op) {
            if (heldCapability) throw new Error('A capability call is already held');
            let markStarted;
            let release;
            const started = new Promise(resolve => { markStarted = resolve; });
            const waitForRelease = new Promise(resolve => { release = resolve; });
            heldCapability = { id, op, markStarted, waitForRelease };
            return { started, release };
        },
    };
}

async function startPluginServer() {
    const plugin = require('./index.js');
    const app = express();
    app.use(express.json());
    const router = express.Router();
    await plugin.init(router);
    app.use('/api/plugins/st-iot-bridge', router);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    return { server, plugin, base: `http://127.0.0.1:${server.address().port}/api/plugins/st-iot-bridge` };
}

async function requestJson(base, path, options = {}) {
    const response = await fetch(base + path, options);
    const text = await response.text();
    const body = text ? JSON.parse(text) : null;
    return { status: response.status, body };
}

function numericOf(call) {
    const payload = call?.body?.params && typeof call.body.params === 'object'
        ? call.body.params
        : (call?.body || {});
    return payload.value ?? payload.voltage;
}

async function main() {
    const userEnvPath = path.join(__dirname, '.env');
    const userEnvBefore = fs.existsSync(userEnvPath) ? fs.readFileSync(userEnvPath) : null;
    const testStateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-bridge-smoke-'));
    const envPath = path.join(testStateDir, '.env');
    fs.writeFileSync(envPath, '# Isolated smoke-test settings.\n', { mode: 0o600 });
    const previousTestEnvPath = process.env.ST_IOT_TEST_ENV_PATH;
    const previousSmokeTest = process.env.ST_IOT_SMOKE_TEST;
    process.env.ST_IOT_TEST_ENV_PATH = envPath;
    process.env.ST_IOT_SMOKE_TEST = '1';
    process.env.IOT_ENABLED = 'false';
    process.env.IOT_DEVICE_ID = 'td01';
    process.env.IOT_MAX_VALUE = '50';
    process.env.IOT_MAX_DURATION_MS = '500';
    process.env.IOT_MIN_DURATION_MS = '50';
    process.env.IOT_COOLDOWN_MS = '25';
    process.env.IOT_STRENGTH_ENABLED = 'true';
    process.env.IOT_SHOCK_ENABLED = 'true';
    process.env.IOT_SAFETY_CONSENT_VERSION = '';
    const config = require('./src/config');
    delete process.env.IOT_STRENGTH_MAX;
    delete process.env.IOT_VOLTAGE_MAX;
    process.env.IOT_MAX_VALUE = '140';
    assert.strictEqual(config.strengthMax, 140, 'legacy max must migrate unchanged to the 0..255 strength channel');
    assert.strictEqual(config.voltageMax, 100, 'legacy max must not exceed the physical 0..100V shock range');
    process.env.IOT_MAX_VALUE = '50';

    const gateway = await startMockGateway();
    process.env.IOT_GATEWAY_URL = gateway.baseUrl;
    const pluginServer = await startPluginServer();
    let pluginExited = false;

    try {
        const { requireControlAccess } = require('./src/auth');
        process.env.IOT_CONTROL_TOKEN = 'secret-token';
        const deniedRes = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
        const denied = requireControlAccess({ ip: '192.168.1.9', headers: {}, query: {} }, deniedRes);
        assert.strictEqual(denied, false);
        assert.strictEqual(deniedRes.statusCode, 403);
        const allowedRes = { status() { return this; }, json() { return this; } };
        const allowed = requireControlAccess({ ip: '192.168.1.9', headers: { 'x-st-iot-token': 'secret-token' }, query: {} }, allowedRes);
        assert.strictEqual(allowed, true);

        for (const [name, handler] of [
            ['status', require('./src/routes/status')],
            ['game context', require('./src/routes/game').handleGameContext],
        ]) {
            const routeRes = {
                statusCode: 200,
                body: null,
                status(code) { this.statusCode = code; return this; },
                json(body) { this.body = body; return this; },
            };
            await handler({ ip: '192.168.1.9', headers: {}, query: {} }, routeRes);
            assert.strictEqual(routeRes.statusCode, 403, `${name} must reject unauthenticated remote reads`);
            assert.strictEqual(routeRes.body?.error, 'Control access denied');
        }
        process.env.IOT_CONTROL_TOKEN = '';

        const { resolveTarget } = require('./src/targetResolver');
        const routingDevices = [
            { id: 'fixed-offline', type: 'TD01', connected: false, properties: { power: 0 } },
            { id: 'strength-online', type: 'TD01', connected: true, properties: { power: 0 } },
            { id: 'shock-online', type: 'DIANJI', connected: true, properties: { shock: 0, voltage: 0 } },
            { id: 'reporting-sensor-online', type: 'QIYA', connected: true, properties: { pressure: 12, report_delay_ms: 250 } },
        ];
        const savedDefaultDeviceId = process.env.IOT_DEVICE_ID;
        try {
            process.env.IOT_DEVICE_ID = 'fixed-offline';
            const fixedOffline = await resolveTarget({ getDevices: async () => routingDevices });
            assert.strictEqual(fixedOffline.ok, false);
            assert.strictEqual(fixedOffline.statusCode, 409);
            assert.strictEqual(fixedOffline.code, 'FIXED_DEVICE_OFFLINE');
            assert.deepStrictEqual(fixedOffline.candidates.map(item => item.id), ['strength-online', 'shock-online']);

            process.env.IOT_DEVICE_ID = '';
            const explicitOffline = await resolveTarget({
                requestedId: 'fixed-offline',
                requestedCapability: 'strength',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(explicitOffline.ok, false);
            assert.strictEqual(explicitOffline.code, 'SELECTED_DEVICE_OFFLINE');

            const explicitMissing = await resolveTarget({
                requestedId: 'missing-device',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(explicitMissing.ok, false);
            assert.strictEqual(explicitMissing.statusCode, 404);
            assert.strictEqual(explicitMissing.code, 'SELECTED_DEVICE_NOT_FOUND');

            const explicitSensorReporting = await resolveTarget({
                requestedId: 'reporting-sensor-online',
                requestedCapability: 'reporting',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(explicitSensorReporting.ok, true);
            assert.strictEqual(explicitSensorReporting.deviceId, 'reporting-sensor-online');

            const explicitSensorStrength = await resolveTarget({
                requestedId: 'reporting-sensor-online',
                requestedCapability: 'strength',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(explicitSensorStrength.ok, false);
            assert.strictEqual(explicitSensorStrength.code, 'SELECTED_DEVICE_CAPABILITY_MISMATCH');

            const explicitSensorWithoutCapability = await resolveTarget({
                requestedId: 'reporting-sensor-online',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(explicitSensorWithoutCapability.ok, false);
            assert.strictEqual(explicitSensorWithoutCapability.code, 'SELECTED_DEVICE_NOT_CONTROLLABLE');

            process.env.IOT_DEVICE_ID = 'reporting-sensor-online';
            const fixedSensorReporting = await resolveTarget({
                requestedCapability: 'reporting',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(fixedSensorReporting.ok, true);
            assert.strictEqual(fixedSensorReporting.deviceId, 'reporting-sensor-online');
            assert.strictEqual(fixedSensorReporting.resolution, 'fixed-device-id');

            process.env.IOT_DEVICE_ID = 'strength-online';
            const fixedCapabilityMismatch = await resolveTarget({
                requestedCapability: 'shock',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(fixedCapabilityMismatch.ok, false);
            assert.strictEqual(fixedCapabilityMismatch.code, 'FIXED_DEVICE_CAPABILITY_MISMATCH');

            process.env.IOT_DEVICE_ID = '';
            const automaticReporting = await resolveTarget({
                requestedCapability: 'reporting',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(automaticReporting.ok, true);
            assert.strictEqual(automaticReporting.deviceId, 'reporting-sensor-online');
            assert.strictEqual(automaticReporting.resolution, 'gateway-capability-match');

            const automaticUnique = await resolveTarget({
                requestedCapability: 'strength',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(automaticUnique.ok, true);
            assert.strictEqual(automaticUnique.deviceId, 'strength-online');
            assert.strictEqual(automaticUnique.resolution, 'gateway-capability-match');

            const automaticWithoutCapability = await resolveTarget({
                getDevices: async () => [
                    routingDevices.find(device => device.id === 'strength-online'),
                    routingDevices.find(device => device.id === 'reporting-sensor-online'),
                ],
            });
            assert.strictEqual(automaticWithoutCapability.ok, true);
            assert.strictEqual(automaticWithoutCapability.deviceId, 'strength-online');
            assert.strictEqual(automaticWithoutCapability.resolution, 'single-online-device');

            const nestedBleOffline = await resolveTarget({
                requestedCapability: 'strength',
                getDevices: async () => [
                    { id: 'nested-ble-offline', type: 'TD01', properties: { ble_connected: false, power: 0 } },
                ],
            });
            assert.strictEqual(nestedBleOffline.ok, false, 'nested BLE offline state must not be mistaken for an online target');
            assert.strictEqual(nestedBleOffline.statusCode, 400);

            const constrainedMismatch = await resolveTarget({
                requestedType: 'PJ01',
                requestedCapability: 'strength',
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(constrainedMismatch.ok, false);
            assert.strictEqual(constrainedMismatch.statusCode, 400);
            assert.deepStrictEqual(constrainedMismatch.candidates.map(item => item.id), ['strength-online']);

            const automaticAmbiguous = await resolveTarget({
                requestedCapability: 'strength',
                getDevices: async () => [
                    ...routingDevices,
                    { id: 'strength-online-2', type: 'TD01', connected: true, properties: { power: 0 } },
                ],
            });
            assert.strictEqual(automaticAmbiguous.ok, false);
            assert.strictEqual(automaticAmbiguous.statusCode, 409);

            process.env.IOT_DEVICE_ID = 'fixed-offline';
            const emergencyStopTarget = await resolveTarget({
                requestedId: 'fixed-offline',
                requestedCapability: 'strength',
                allowOffline: true,
                getDevices: async () => routingDevices,
            });
            assert.strictEqual(emergencyStopTarget.ok, true, 'an explicit stop must still be allowed to attempt an offline target');
            assert.strictEqual(emergencyStopTarget.deviceId, 'fixed-offline');
        } finally {
            process.env.IOT_DEVICE_ID = savedDefaultDeviceId;
        }

        const outputScheduler = require('./src/outputScheduler');
        let staleStopCount = 0;
        let currentStopCount = 0;
        outputScheduler.scheduleStop({
            deviceId: 'scheduler-test',
            channel: 'strength',
            durationMs: 10,
            stop: async () => { staleStopCount += 1; },
            audit: { source: 'smoke-test' },
        });
        outputScheduler.scheduleStop({
            deviceId: 'scheduler-test',
            channel: 'strength',
            durationMs: 20,
            stop: async () => { currentStopCount += 1; },
            audit: { source: 'smoke-test' },
        });
        await sleep(30);
        assert.strictEqual(staleStopCount, 0);
        assert.strictEqual(currentStopCount, 1);

        const { parseJsonResponse, requestGateway } = require('./src/gatewayClient');
        await assert.rejects(
            () => parseJsonResponse(new Response(JSON.stringify({ error: { code: 'CONTROLLER_IN_USE', message: '设备正在使用中' } }), {
                status: 409,
                headers: { 'content-type': 'application/json' },
            })),
            (error) => error.message === '设备正在使用中' && error.statusCode === 409,
        );
        await assert.rejects(
            () => requestGateway('/api/devices/timeout1/operations/start', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ params: { power: 1 } }),
            }),
            (error) => error.message === '设备未回报目标状态'
                && error.statusCode === 504
                && error.responseBody?.error?.code === 'DEVICE_STATE_ACK_TIMEOUT',
        );

        const savedGatewayTimeoutMs = process.env.IOT_GATEWAY_TIMEOUT_MS;
        process.env.IOT_GATEWAY_TIMEOUT_MS = '300';
        try {
            const hangStarted = Date.now();
            await assert.rejects(
                () => requestGateway('/api/devices/hang1/operations/start', {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ params: { power: 1 } }),
                }),
                (error) => error.message === 'Gateway request timed out'
                    && error.statusCode === 504
                    && error.code === 'GATEWAY_TIMEOUT',
            );
            const hangElapsedMs = Date.now() - hangStarted;
            assert.ok(hangElapsedMs < 2000, `stalled backend must surface a timeout near the configured 300ms budget, took ${hangElapsedMs}ms`);
        } finally {
            if (savedGatewayTimeoutMs === undefined) delete process.env.IOT_GATEWAY_TIMEOUT_MS;
            else process.env.IOT_GATEWAY_TIMEOUT_MS = savedGatewayTimeoutMs;
        }

        const status = await requestJson(pluginServer.base, '/status');
        assert.strictEqual(status.status, 200);
        assert.strictEqual(status.body.ok, true);
        assert.strictEqual(status.body.onlineDevices[0].transport, 'mqtt', 'status transport remains a lowercase API code');

        const connectionFixtures = [
            { id: 'ble-only', type: 'QIYA', properties: { ble_connected: true, pressure: 9 } },
            { id: 'mqtt-with-stale-ble', type: 'TD01', connected: true, properties: { transport: 'MQTT', ble_name: 'old-pairing' } },
            { id: 'gateway-only', type: 'QIYA', properties: { pressure: 7 } },
            { id: 'nested-ble-offline', type: 'TD01', properties: { ble_connected: false, power: 0 } },
        ];
        gateway.devices.push(...connectionFixtures);
        const connectionDevices = await requestJson(pluginServer.base, '/devices');
        assert.strictEqual(connectionDevices.status, 200);
        const byConnectionId = Object.fromEntries(connectionDevices.body.devices.map(device => [device.id, device]));
        assert.deepStrictEqual(byConnectionId['ble-only'].connection, {
            reportedOnline: true,
            onlineState: 'online',
            bleLinked: true,
            transport: 'BLE',
            transportCode: 'ble',
            transportSource: 'ble-state',
            source: '',
            summary: 'BLE 直连在线',
            controlReady: true,
        });
        assert.strictEqual(byConnectionId['mqtt-with-stale-ble'].connection.transportCode, 'mqtt');
        assert.strictEqual(byConnectionId['mqtt-with-stale-ble'].connection.transport, 'MQTT');
        assert.strictEqual(byConnectionId['mqtt-with-stale-ble'].connection.transportSource, 'transport');
        assert.strictEqual(byConnectionId['gateway-only'].connection.reportedOnline, false);
        assert.strictEqual(byConnectionId['gateway-only'].connection.onlineState, 'unknown');
        assert.strictEqual(byConnectionId['gateway-only'].connection.controlReady, false);
        assert.strictEqual(byConnectionId['gateway-only'].connection.summary, '网关已发现设备，但未上报在线状态');
        const connectionStatus = await requestJson(pluginServer.base, '/status');
        assert.strictEqual(connectionStatus.body.onlineDevices.find(device => device.id === 'mqtt-with-stale-ble').transport, 'mqtt');
        assert.strictEqual(connectionStatus.body.onlineDevices.some(device => device.id === 'nested-ble-offline'), false);
        gateway.devices.splice(gateway.devices.length - connectionFixtures.length, connectionFixtures.length);

        const disabled = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(disabled.status, 403);

        const disabledGameStart = await requestJson(pluginServer.base, '/game/start', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ type: 'roulette', config: { rounds: 1 } }),
        });
        assert.strictEqual(disabledGameStart.status, 403);
        process.env.IOT_ENABLED = 'true';

        const consentRequired = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(consentRequired.status, 428);
        assert.strictEqual(consentRequired.body.requiredVersion, '2026-07-safety-v6');

        const settingsBefore = await requestJson(pluginServer.base, '/settings');
        assert.strictEqual(settingsBefore.status, 200);
        assert.strictEqual(settingsBefore.body.ok, true);
        assert.strictEqual(settingsBefore.body.envPath, envPath, 'smoke settings must use isolated temporary state');

        const settingsSaved = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { defaultDeviceId: 'td01', maxValue: 45, maxDurationMs: 400, minDurationMs: 50, cooldownMs: 25, enabled: true, strengthEnabled: true, shockEnabled: true, safetyConsentVersion: '2026-07-safety-v6' } }),
        });
        assert.strictEqual(settingsSaved.status, 200);
        assert.strictEqual(settingsSaved.body.settings.maxValue, 45);
        assert.strictEqual(settingsSaved.body.settings.strengthMax, 45);
        assert.strictEqual(settingsSaved.body.settings.voltageMax, 45);
        assert.strictEqual(settingsSaved.body.settings.strengthEnabled, true);
        assert.strictEqual(settingsSaved.body.settings.shockEnabled, true);
        assert.strictEqual(settingsSaved.body.settings.safetyConsentVersion, '2026-07-safety-v6');
        assert.ok(fs.readFileSync(envPath, 'utf8').includes('IOT_STRENGTH_MAX=45'));
        assert.ok(fs.readFileSync(envPath, 'utf8').includes('IOT_VOLTAGE_MAX=45'));
        assert.ok(fs.readFileSync(envPath, 'utf8').includes('IOT_STRENGTH_ENABLED=true'));
        assert.ok(fs.readFileSync(envPath, 'utf8').includes('IOT_SHOCK_ENABLED=true'));

        const splitSettings = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthMax: 180, voltageMax: 24, maxDurationMs: 400, cooldownMs: 0 } }),
        });
        assert.strictEqual(splitSettings.status, 200);
        assert.strictEqual(splitSettings.body.settings.strengthMax, 180);
        assert.strictEqual(splitSettings.body.settings.voltageMax, 24);
        assert.strictEqual(splitSettings.body.settings.maxValue, 24, 'legacy readers must receive the conservative common ceiling');

        const splitStrengthCommand = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 240, durationMs: 50 }),
        });
        assert.strictEqual(splitStrengthCommand.status, 200);
        assert.strictEqual(splitStrengthCommand.body.value, 180, 'direct strength command must clamp with strengthMax');

        const splitShockCommand = await requestJson(pluginServer.base, '/shock', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'shock1', intensity: 90, durationMs: 50 }),
        });
        assert.strictEqual(splitShockCommand.status, 200);
        assert.strictEqual(splitShockCommand.body.value, 24, 'direct shock command must clamp with voltageMax, not strengthMax');

        const splitStrengthCapability = await requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceCapability: 'strength', action: 'set', value: 220, durationMs: 50 }),
        });
        assert.strictEqual(splitStrengthCapability.status, 200);
        assert.strictEqual(splitStrengthCapability.body.value, 180, 'strength capability must clamp with strengthMax');

        const splitShockCapability = await requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'shock1', deviceCapability: 'shock', action: 'start', voltage: 80, durationMs: 50 }),
        });
        assert.strictEqual(splitShockCapability.status, 200);
        assert.strictEqual(splitShockCapability.body.value, 24, 'shock capability must clamp with voltageMax, not strengthMax');

        assert.strictEqual(config.aiAutonomy, 'active', 'aiAutonomy must default to active');

        const passiveSettings = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { aiAutonomy: 'passive' } }),
        });
        assert.strictEqual(passiveSettings.status, 200);
        assert.strictEqual(passiveSettings.body.settings.aiAutonomy, 'passive');
        assert.strictEqual(config.aiAutonomy, 'passive');

        const blockedLlmCapability = await requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-st-source': 'sillytavern-ai' },
            body: JSON.stringify({ deviceId: 'td01', deviceCapability: 'strength', action: 'set', value: 50, durationMs: 50 }),
        });
        assert.strictEqual(blockedLlmCapability.status, 403, 'passive autonomy must block llm-tool capability calls');
        assert.strictEqual(blockedLlmCapability.body.aiAutonomy, 'passive');

        const allowedManualCapability = await requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceCapability: 'strength', action: 'set', value: 50, durationMs: 50 }),
        });
        assert.strictEqual(allowedManualCapability.status, 200, 'passive autonomy must not block manual (non llm-tool) calls');

        const allowedStopCapability = await requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-st-source': 'sillytavern-ai' },
            body: JSON.stringify({ deviceId: 'td01', deviceCapability: 'strength', action: 'stop' }),
        });
        assert.notStrictEqual(allowedStopCapability.status, 403, 'passive autonomy must still allow llm-tool stop calls');

        const blockedLlmCommand = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-st-source': 'sillytavern-ai' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(blockedLlmCommand.status, 403, 'passive autonomy must block llm-tool command calls');

        const statusPassive = await requestJson(pluginServer.base, '/status');
        assert.strictEqual(statusPassive.body.aiAutonomy, 'passive');

        const diagnostics = await requestJson(pluginServer.base, '/diagnostics');
        assert.strictEqual(diagnostics.status, 200);
        assert.strictEqual(diagnostics.body.ok, true);
        assert.strictEqual(diagnostics.body.settings.aiAutonomy, 'passive');
        assert.ok(Array.isArray(diagnostics.body.doctor?.checks));
        assert.ok(Array.isArray(diagnostics.body.recentAuditLogs));
        assert.ok(diagnostics.body.plugin?.name);

        const activeSettings = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { aiAutonomy: 'active' } }),
        });
        assert.strictEqual(activeSettings.status, 200);
        assert.strictEqual(activeSettings.body.settings.aiAutonomy, 'active');

        const zeroLimits = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthMax: 0, voltageMax: 0 } }),
        });
        assert.strictEqual(zeroLimits.status, 200);
        assert.strictEqual(zeroLimits.body.settings.strengthMax, 0);
        assert.strictEqual(zeroLimits.body.settings.voltageMax, 0);

        const zeroStrength = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 10, durationMs: 50 }),
        });
        assert.strictEqual(zeroStrength.status, 200);
        assert.strictEqual(zeroStrength.body.value, 0, 'an explicit zero strength ceiling must not fall back to a default');
        await sleep(80);

        const invalidLimits = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthMax: 'not-a-number', voltageMax: 50 } }),
        });
        assert.strictEqual(invalidLimits.status, 400);
        assert.strictEqual(config.strengthMax, 0, 'invalid input must not raise the previously saved ceiling');
        assert.strictEqual(config.voltageMax, 0, 'a partially invalid settings request must be atomic');

        for (const invalidLimit of [false, null, [], {}]) {
            const malformedLimits = await requestJson(pluginServer.base, '/settings', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ settings: { strengthMax: invalidLimit, voltageMax: 50 } }),
            });
            assert.strictEqual(malformedLimits.status, 400, `non-numeric safety limit must be rejected: ${JSON.stringify(invalidLimit)}`);
            assert.strictEqual(config.strengthMax, 0, 'malformed input must not change the saved strength ceiling');
            assert.strictEqual(config.voltageMax, 0, 'malformed input must not partially change the voltage ceiling');
        }

        const restoredSplitLimits = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthMax: 50, voltageMax: 50, maxDurationMs: 500, cooldownMs: 25 } }),
        });
        assert.strictEqual(restoredSplitLimits.status, 200);
        const reportingManager = require('./src/reportingManager');
        const directorTouches = gateway.calls.filter(call => call.op === 'reporting-lease:touch'
            && call.body?.leaseId === 'sillytavern-director');
        assert.strictEqual(directorTouches.length, 1, 'enabling AI control must acquire one director reporting lease');
        assert.strictEqual(directorTouches[0].id, 'sensor1');
        assert.deepStrictEqual(reportingManager.getStatus(), {
            director: { active: true, deviceId: 'sensor1', leaseId: 'sillytavern-director' },
            game: { active: false, deviceId: '', leaseId: 'sillytavern-game' },
        });

        const touchCountBeforeIdempotentSave = gateway.calls.filter(call => call.op === 'reporting-lease:touch').length;
        const idempotentSettingsSave = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { enabled: true, safetyConsentVersion: '2026-07-safety-v6' } }),
        });
        assert.strictEqual(idempotentSettingsSave.status, 200);
        assert.strictEqual(
            gateway.calls.filter(call => call.op === 'reporting-lease:touch').length,
            touchCountBeforeIdempotentSave,
            'saving an unchanged permission state must not duplicate the lease touch',
        );
        if (process.platform !== 'win32') {
            assert.strictEqual(fs.statSync(envPath).mode & 0o777, 0o600, 'settings file must be private to the current user');
        }
        process.env.IOT_MAX_DURATION_MS = '500';

        gateway.devices.push({ id: 'td02', type: 'TD01', properties: { value: 0 } });
        const callsBeforeStrengthPause = gateway.calls.length;
        const pauseStrength = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: false } }),
        });
        assert.strictEqual(pauseStrength.status, 200);
        assert.strictEqual(pauseStrength.body.settings.strengthEnabled, false);
        assert.strictEqual(pauseStrength.body.settings.shockEnabled, true);
        assert.strictEqual(pauseStrength.body.pause.ok, true);
        const strengthPauseStops = gateway.calls.slice(callsBeforeStrengthPause)
            .filter(call => call.op === 'strength.verified-stop')
            .map(call => call.id);
        assert.deepStrictEqual(new Set(strengthPauseStops), new Set(['td01', 'td02']), 'pausing strength must stop every online strength device');
        gateway.devices.splice(gateway.devices.findIndex(device => device.id === 'td02'), 1);

        const callsBeforeStrengthDenials = gateway.calls.length;
        const deniedStrengthCommand = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(deniedStrengthCommand.status, 403);
        assert.strictEqual(deniedStrengthCommand.body.error, 'Strength channel paused');

        const deniedStrengthCapability = await requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceCapability: 'strength', action: 'set', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(deniedStrengthCapability.status, 403);
        assert.strictEqual(deniedStrengthCapability.body.error, 'Strength channel paused');
        assert.strictEqual(gateway.calls.length, callsBeforeStrengthDenials, 'paused strength must not reach gateway');

        const strengthStopWhilePaused = await requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceCapability: 'strength', action: 'stop' }),
        });
        assert.strictEqual(strengthStopWhilePaused.status, 200);
        assert.ok(gateway.calls.some(call => call.id === 'td01' && call.op === 'strength.stop'));

        const callsBeforeStrengthResume = gateway.calls.length;
        const resumeStrength = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: true } }),
        });
        assert.strictEqual(resumeStrength.status, 200);
        assert.strictEqual(resumeStrength.body.settings.strengthEnabled, true);
        assert.strictEqual(gateway.calls.length, callsBeforeStrengthResume, 'resuming strength permission must not produce output');

        const heldStrength = gateway.holdNextCapability('td01', 'strength.set');
        const inFlightStrength = requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        await heldStrength.started;
        const pauseDuringDispatch = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: false } }),
        });
        assert.strictEqual(pauseDuringDispatch.status, 200);
        const resumeBeforeDispatchReturns = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: true } }),
        });
        assert.strictEqual(resumeBeforeDispatchReturns.status, 200);
        heldStrength.release();
        const staleStrength = await inFlightStrength;
        assert.strictEqual(staleStrength.status, 409);
        assert.strictEqual(staleStrength.body.stopped, true);
        assert.match(staleStrength.body.error, /permission changed/i);
        const staleSetIndex = gateway.calls.findIndex(call => call.id === 'td01' && call.op === 'strength.set');
        assert.ok(staleSetIndex >= 0);
        assert.ok(gateway.calls.slice(staleSetIndex + 1).filter(call => call.id === 'td01' && call.op === 'strength.verified-stop').length >= 2,
            'pause and stale-command recovery must both stop the in-flight target');

        const heldCapability = gateway.holdNextCapability('td01', 'strength.set');
        const inFlightCapability = requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', deviceCapability: 'strength', action: 'set', value: 21, durationMs: 50 }),
        });
        await heldCapability.started;
        const pauseCapabilityDuringDispatch = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: false } }),
        });
        assert.strictEqual(pauseCapabilityDuringDispatch.status, 200);
        const resumeCapabilityBeforeReturn = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: true } }),
        });
        assert.strictEqual(resumeCapabilityBeforeReturn.status, 200);
        heldCapability.release();
        const staleCapability = await inFlightCapability;
        assert.strictEqual(staleCapability.status, 409);
        assert.strictEqual(staleCapability.body.stopped, true);

        gateway.devices.push({ id: 'td-stop-fail', type: 'TD01', connected: false, properties: { value: 0 } });
        gateway.failCapabilityStop('td-stop-fail', true);
        const failedStrengthPause = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: false } }),
        });
        assert.strictEqual(failedStrengthPause.status, 502);
        assert.strictEqual(failedStrengthPause.body.settings.strengthEnabled, false, 'failed stop must keep the permission closed');
        assert.ok(failedStrengthPause.body.pause.failures.some(item => item.deviceId === 'td-stop-fail'));
        assert.deepStrictEqual(failedStrengthPause.body.pause.summary, {
            confirmedDeviceCount: 1,
            unconfirmedDeviceCount: 1,
            offlineUnconfirmedDeviceCount: 1,
            onlineUnconfirmedDeviceCount: 0,
            unknownUnconfirmedDeviceCount: 0,
        }, 'partial pause must distinguish confirmed output from an offline unconfirmed record');
        gateway.failCapabilityStop('td-stop-fail', false);
        const retryStrengthPause = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: false } }),
        });
        assert.strictEqual(retryStrengthPause.status, 200, 'repeating a closed permission must retry device stop');
        gateway.devices.splice(gateway.devices.findIndex(device => device.id === 'td-stop-fail'), 1);

        const devicesBeforeMissingPauseTarget = gateway.devices.splice(0, gateway.devices.length, {
            id: 'sensor-only',
            type: 'QIYA',
            properties: { pressure: 22 },
        });
        process.env.IOT_DEVICE_ID = '';
        const missingPauseTarget = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: false } }),
        });
        assert.strictEqual(missingPauseTarget.status, 502);
        assert.strictEqual(missingPauseTarget.body.settings.strengthEnabled, false);
        assert.ok(missingPauseTarget.body.pause.failures.some(item => item.scope === 'discovery'));
        assert.deepStrictEqual(missingPauseTarget.body.pause.summary, {
            confirmedDeviceCount: 0,
            unconfirmedDeviceCount: 1,
            offlineUnconfirmedDeviceCount: 0,
            onlineUnconfirmedDeviceCount: 0,
            unknownUnconfirmedDeviceCount: 1,
        });
        process.env.IOT_DEVICE_ID = 'td01';
        gateway.devices.splice(0, gateway.devices.length, ...devicesBeforeMissingPauseTarget);

        const resumeAfterFailedStop = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { strengthEnabled: true } }),
        });
        assert.strictEqual(resumeAfterFailedStop.status, 200);

        const pauseShock = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { shockEnabled: false } }),
        });
        assert.strictEqual(pauseShock.status, 200);
        assert.strictEqual(pauseShock.body.settings.strengthEnabled, true);
        assert.strictEqual(pauseShock.body.settings.shockEnabled, false);

        const callsBeforeShockDenials = gateway.calls.length;
        const deniedShockAlias = await requestJson(pluginServer.base, '/shock', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'shock1', intensity: 20, durationMs: 50 }),
        });
        assert.strictEqual(deniedShockAlias.status, 403);
        assert.strictEqual(deniedShockAlias.body.error, 'Shock channel paused');

        const deniedShockCapability = await requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'shock1', deviceCapability: 'shock', action: 'start', voltage: 20, durationMs: 50 }),
        });
        assert.strictEqual(deniedShockCapability.status, 403);
        assert.strictEqual(deniedShockCapability.body.error, 'Shock channel paused');
        assert.strictEqual(gateway.calls.length, callsBeforeShockDenials, 'paused shock must not reach gateway');

        const shockStopWhilePaused = await requestJson(pluginServer.base, '/capability', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'shock1', deviceCapability: 'shock', action: 'stop' }),
        });
        assert.strictEqual(shockStopWhilePaused.status, 200);
        assert.ok(gateway.calls.some(call => call.id === 'shock1' && call.op === 'shock.stop'));

        const callsBeforeShockResume = gateway.calls.length;
        const resumeShock = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { shockEnabled: true } }),
        });
        assert.strictEqual(resumeShock.status, 200);
        assert.strictEqual(resumeShock.body.settings.shockEnabled, true);
        assert.strictEqual(gateway.calls.length, callsBeforeShockResume, 'resuming shock permission must not produce output');

        const invalidPermission = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { shockEnabled: 'maybe' } }),
        });
        assert.strictEqual(invalidPermission.status, 400);
        assert.strictEqual(process.env.IOT_SHOCK_ENABLED, 'true');

        const channelStatus = await requestJson(pluginServer.base, '/status');
        assert.strictEqual(channelStatus.status, 200);
        assert.strictEqual(channelStatus.body.strengthEnabled, true);
        assert.strictEqual(channelStatus.body.shockEnabled, true);

        const doctor = await requestJson(pluginServer.base, '/doctor');
        assert.ok([200, 207].includes(doctor.status));
        assert.ok(Array.isArray(doctor.body.checks));

        gateway.devices[0].connected = false;
        const offlineDoctor = await requestJson(pluginServer.base, '/doctor');
        assert.strictEqual(offlineDoctor.status, 207);
        assert.strictEqual(
            offlineDoctor.body.checks.find(check => check.name === 'target routing ready')?.ok,
            false,
        );
        gateway.devices[0].connected = true;

        const devices = await requestJson(pluginServer.base, '/devices');
        assert.strictEqual(devices.status, 200);
        assert.strictEqual(devices.body.ok, true);
        assert.ok(Array.isArray(devices.body.devices));

        gateway.devices.push(
            { id: 'fail1', type: 'TD01', connected: true, properties: { value: 0 } },
            { id: 'busy1', type: 'TD01', connected: true, properties: { value: 0 } },
        );
        const gatewayFailure = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'fail1', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(gatewayFailure.status, 502);

        const controllerConflict = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'busy1', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(controllerConflict.status, 409);
        assert.strictEqual(controllerConflict.body.error, '设备正在由另一个控制端控制');
        gateway.devices.splice(gateway.devices.findIndex(device => device.id === 'fail1'), 1);
        gateway.devices.splice(gateway.devices.findIndex(device => device.id === 'busy1'), 1);

        const command = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 120, durationMs: 999 }),
        });
        assert.strictEqual(command.status, 200);
        assert.strictEqual(command.body.ok, true);
        assert.strictEqual(command.body.value, 50);
        assert.strictEqual(command.body.durationMs, 500);
        assert.strictEqual(command.body.wasClamped, true);

        await sleep(30);
        process.env.IOT_DEVICE_ID = '';
        const autoResolved = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceType: 'DIANJI', value: 25, durationMs: 50 }),
        });
        assert.strictEqual(autoResolved.status, 200);
        assert.strictEqual(autoResolved.body.deviceId, 'shock1');
        assert.strictEqual(autoResolved.body.resolution, 'gateway-type-match');
        await sleep(30);

        const shockAlias = await requestJson(pluginServer.base, '/shock', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ intensity: 40, durationMs: 50 }),
        });
        assert.strictEqual(shockAlias.status, 200);
        assert.strictEqual(shockAlias.body.deviceId, 'shock1');
        assert.strictEqual(shockAlias.body.value, 40);
        await sleep(30);

        gateway.devices[1].type = 'CUNZHI01';
        const cunzhiShockAlias = await requestJson(pluginServer.base, '/shock', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ intensity: 35, durationMs: 50 }),
        });
        assert.strictEqual(cunzhiShockAlias.status, 200);
        assert.strictEqual(cunzhiShockAlias.body.deviceId, 'shock1');
        assert.strictEqual(cunzhiShockAlias.body.value, 35);
        await sleep(30);
        gateway.devices[1].type = 'DIANJI';

        process.env.IOT_DEVICE_ID = 'td01';
        process.env.IOT_COOLDOWN_MS = '0';

        const freshCommand = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(freshCommand.status, 200);

        // Keep this deterministic on busy hosts where two local fetches can be tens of milliseconds apart.
        process.env.IOT_COOLDOWN_MS = '5000';
        const cooldown = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(cooldown.status, 429);
        process.env.IOT_COOLDOWN_MS = '25';

        await sleep(30);
        const pulse = await requestJson(pluginServer.base, '/test-pulse', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ confirm: true, deviceId: 'td01', value: 99, durationMs: 999 }),
        });
        assert.strictEqual(pulse.status, 200);
        assert.strictEqual(pulse.body.value, 10);
        assert.ok(pulse.body.durationMs <= 500);
        assert.strictEqual(pulse.body.controlPath, 'strength.set');

        gateway.devices.push({ id: 'cunzhi1', type: 'CUNZHI01', properties: {} });
        const cunzhiPulse = await requestJson(pluginServer.base, '/test-pulse', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ confirm: true, deviceId: 'cunzhi1', value: 99, durationMs: 50 }),
        });
        assert.strictEqual(cunzhiPulse.status, 200);
        assert.strictEqual(cunzhiPulse.body.controlPath, 'strength.set');
        assert.strictEqual(cunzhiPulse.body.value, 10);
        assert.strictEqual(cunzhiPulse.body.confirmed, true);
        assert.strictEqual(cunzhiPulse.body.verification, 'device-readback');
        assert.ok(gateway.calls.some(call => call.id === 'cunzhi1' && call.op === 'verified-test-pulse' && call.body.value === 10));
        const recentPulseAudit = require('./src/auditLog').readRecentAuditLogs(20);
        assert.ok(recentPulseAudit.some(entry => entry.kind === 'verified-output' && entry.deviceId === 'cunzhi1' && entry.confirmed === true));
        assert.ok(recentPulseAudit.some(entry => entry.kind === 'verified-stop' && entry.deviceId === 'cunzhi1' && entry.confirmed === true));
        gateway.devices.pop();

        const stop = await requestJson(pluginServer.base, '/stop', { method: 'POST' });
        assert.strictEqual(stop.status, 200);
        assert.strictEqual(stop.body.ok, true);
        assert.ok(stop.body.stopped.length >= 2);

        gateway.devices.push({ id: 'mystery1', type: 'MYSTERY', properties: {} });
        const unknownDeviceStop = await requestJson(pluginServer.base, '/stop', { method: 'POST' });
        assert.strictEqual(unknownDeviceStop.status, 200);
        assert.strictEqual(unknownDeviceStop.body.stopped.find(item => item.deviceId === 'mystery1')?.confirmed, true,
            'a capability-less non-lock device must still require verified stop readback');
        gateway.devices.splice(gateway.devices.findIndex(device => device.id === 'mystery1'), 1);

        gateway.devices.push({ id: 'td-stop-fail', type: 'TD01', properties: { value: 0 } });
        gateway.failCapabilityStop('td-stop-fail', true);
        const partialStopFailure = await requestJson(pluginServer.base, '/stop', { method: 'POST' });
        assert.strictEqual(partialStopFailure.status, 502);
        assert.strictEqual(partialStopFailure.body.ok, false);
        assert.ok(partialStopFailure.body.stopped.some(item => item.deviceId === 'td-stop-fail' && item.ok === false));
        gateway.failCapabilityStop('td-stop-fail', false);
        gateway.devices.splice(gateway.devices.findIndex(device => device.id === 'td-stop-fail'), 1);

        const singleUnlock = await requestJson(pluginServer.base, '/stop', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'lock1' }),
        });
        assert.strictEqual(singleUnlock.status, 200);
        assert.strictEqual(singleUnlock.body.stopped[0].operation, 'unlock');

        const fixedMismatchStop = await requestJson(pluginServer.base, '/stop', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceCapability: 'shock' }),
        });
        assert.strictEqual(fixedMismatchStop.status, 409, 'a fixed strength device must not silently redirect even for a channel stop');
        assert.strictEqual(fixedMismatchStop.body.code, 'FIXED_DEVICE_CAPABILITY_MISMATCH');
        process.env.IOT_DEVICE_ID = '';
        const shockStopByType = await requestJson(pluginServer.base, '/stop', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceCapability: 'shock' }),
        });
        assert.strictEqual(shockStopByType.status, 200);
        assert.strictEqual(shockStopByType.body.stopped.length, 1);
        assert.strictEqual(shockStopByType.body.stopped[0].deviceId, 'shock1');
        process.env.IOT_DEVICE_ID = 'td01';

        // fallback stop when gateway lists no controllable devices still stops default device
        const originalDevices = gateway.devices.splice(0, gateway.devices.length, { id: 'sensor1', type: 'QIYA', properties: { pressure: 22 } });
        const fallbackStop = await requestJson(pluginServer.base, '/stop', { method: 'POST' });
        assert.strictEqual(fallbackStop.status, 502);
        assert.strictEqual(fallbackStop.body.ok, false);
        assert.strictEqual(fallbackStop.body.fallback, true);
        process.env.IOT_DEVICE_ID = '';
        const missingStopTarget = await requestJson(pluginServer.base, '/stop', { method: 'POST' });
        assert.strictEqual(missingStopTarget.status, 502);
        assert.strictEqual(missingStopTarget.body.ok, false);
        assert.match(missingStopTarget.body.error, /No controllable devices available/);
        process.env.IOT_DEVICE_ID = 'td01';
        gateway.devices.splice(0, gateway.devices.length, ...originalDevices);


        const { GameRunner, GAME_TYPES } = require('./src/gameEngine');
        const { validateGameConfigPatch } = require('./src/gameConfigValidation');
        const gatewayClient = require('./src/gatewayClient');
        const originalGetDevices = gatewayClient.getDevices;
        const originalSendCommand = gatewayClient.sendCommand;
        const runnerCalls = [];
        let heldRunnerCapability = null;
        let failedRunnerCapability = null;
        gatewayClient.getDevices = async () => [
            { id: 'td01', type: 'TD01', properties: { value: 0 } },
            { id: 'shock1', type: 'DIANJI', properties: { value: 0 } },
            { id: 'lock1', type: 'ZIDONGSUO', properties: {} },
            { id: 'sensor1', type: 'QIYA', properties: { pressure: 22 } },
            { id: 'scale1', type: 'DZC01', properties: { weight: 600 } },
            { id: 'tiptoe1', type: 'QTZ', properties: { button0: 1 } },
        ];
        gatewayClient.sendCommand = async (id, op, body = {}) => {
            runnerCalls.push({ id, op, body });
            return { ok: true, id, op };
        };
        const originalInvokeCapabilityAction = gatewayClient.invokeCapabilityAction;
        const originalStopDeviceOutput = gatewayClient.stopDeviceOutput;
        gatewayClient.invokeCapabilityAction = async (id, capability, action, body = {}) => {
            runnerCalls.push({ id, op: `${capability}.${action}`, body });
            if (failedRunnerCapability === `${id}:${capability}.${action}`) {
                throw new Error('focused game dispatch failure');
            }
            if (heldRunnerCapability && heldRunnerCapability.id === id && heldRunnerCapability.op === `${capability}.${action}`) {
                const current = heldRunnerCapability;
                current.markStarted();
                await current.waitForRelease;
                if (heldRunnerCapability === current) heldRunnerCapability = null;
            }
            return { ok: true, id, capability, action };
        };
        gatewayClient.stopDeviceOutput = async ({ deviceId, capability }) => {
            runnerCalls.push({ id: deviceId, op: `${capability || 'all'}.verified-stop`, body: {} });
            return { ok: true, deviceId, transport: 'mock', applied: { observed: { power: 0, shock: 0, voltage: 0 } } };
        };
        const fallbackCommand = new GameRunner().fallbackEventCommand('punish', { intensity: 999, duration: 99 });
        assert.strictEqual(fallbackCommand.shock, true);
        assert.strictEqual(fallbackCommand.shockIntensity, 999);

        for (const taskType of ['pressure', 'weight_change', 'tiptoe_hold', 'combo', 'squeeze', 'relax', 'deep', 'shallow']) {
            assert.strictEqual(validateGameConfigPatch('timer', { taskType }).ok, true, `timer task ${taskType}`);
        }
        for (const [type, patch] of [
            ['roulette', { rounds: NaN }],
            ['roulette', { rounds: Infinity }],
            ['roulette', { rounds: true }],
            ['roulette', { minDuration: -1 }],
            ['hold', { vibeStartProb: 1.01 }],
            ['hold', { mode: 'unsupported' }],
            ['edging', { middlePressure: 20, criticalPressure: 20 }],
            ['endurance', { pressureMin: 30, pressureMax: 10 }],
            ['roulette', { minDuration: 5001, maxDuration: 5000 }],
            ['program', { phases: [{ name: 'broken', duration: 2, vibeMin: 90, vibeMax: 10 }] }],
        ]) {
            const invalid = validateGameConfigPatch(type, patch);
            assert.strictEqual(invalid.ok, false, `${type} rejects ${JSON.stringify(patch)}`);
            assert.ok(invalid.rejected.length > 0);
        }
        const prototypeLikePatch = JSON.parse('{"rounds":2,"__proto__":{"polluted":true},"constructor":{"polluted":true}}');
        const prototypeLikeResult = validateGameConfigPatch('roulette', prototypeLikePatch);
        assert.strictEqual(prototypeLikeResult.ok, true);
        assert.deepStrictEqual(new Set(prototypeLikeResult.ignored), new Set(['__proto__', 'constructor']));
        assert.strictEqual({}.polluted, undefined);

        const atomicRunner = new GameRunner();
        assert.strictEqual(atomicRunner.start('roulette', { minIntensity: 20, maxIntensity: 80 }).ok, true);
        const atomicGame = atomicRunner.activeGame;
        const atomicGeneration = atomicRunner.generation;
        const atomicConfig = { ...atomicRunner.activeGame.cfg };
        atomicRunner.lastResult = { pressure: 99 };
        const mixedInvalid = atomicRunner.adjust({ minIntensity: 30, maxDuration: -1 });
        assert.strictEqual(mixedInvalid.ok, false);
        assert.deepStrictEqual(atomicRunner.activeGame.cfg, atomicConfig, 'mixed adjustment must not write its valid subset');
        const invalidReplacement = atomicRunner.start('roulette', { rounds: 0 });
        assert.strictEqual(invalidReplacement.ok, false);
        assert.strictEqual(atomicRunner.activeGame, atomicGame, 'invalid start must preserve the active game');
        assert.strictEqual(atomicRunner.generation, atomicGeneration, 'invalid start must not restart the active game');
        assert.deepStrictEqual(atomicRunner.lastResult, { pressure: 99 }, 'invalid start must preserve active game context');
        assert.strictEqual(atomicRunner.start('timer', { timeLimit: 5 }).ok, true);
        assert.strictEqual(atomicRunner.lastResult, null, 'valid replacement must not expose stale game context');
        atomicRunner.stop();

        process.env.IOT_COOLDOWN_MS = '0';
        failedRunnerCapability = 'td01:strength.set';
        await new GameRunner().executeCommands({ reward: { intensity: 12, duration: 1 } });
        failedRunnerCapability = null;
        const { readRecentAuditLogs } = require('./src/auditLog');
        assert.ok(readRecentAuditLogs(40).some(entry => (
            entry.kind === 'game-output'
            && entry.ok === false
            && entry.deviceId === 'td01'
            && entry.controlPath === 'strength.set'
            && entry.error === 'focused game dispatch failure'
        )), 'failed game output must leave a structured audit entry');

        const permissionRunner = new GameRunner();
        process.env.IOT_ENABLED = 'false';
        const callsBeforeDisabledGameTick = runnerCalls.length;
        permissionRunner.activeGame = {
            update: () => ({ reward: { intensity: 20, duration: 1 } }),
            stop: () => {},
            sm: { getState: () => 'running' },
        };
        permissionRunner.gameType = 'hold';
        await permissionRunner.tick();
        assert.strictEqual(runnerCalls.length, callsBeforeDisabledGameTick, 'active game tick must not output after global permission is paused');
        permissionRunner.stop();

        process.env.IOT_ENABLED = 'true';
        process.env.IOT_STRENGTH_ENABLED = 'false';
        const callsBeforePausedStrengthGame = runnerCalls.length;
        await new GameRunner().executeCommands({ reward: { intensity: 20, duration: 1 } });
        assert.strictEqual(runnerCalls.length, callsBeforePausedStrengthGame, 'local game must not bypass paused strength permission');

        process.env.IOT_STRENGTH_ENABLED = 'true';
        const { invalidateOutputPermits } = require('./src/channelPermissions');
        let markRunnerStarted;
        let releaseRunner;
        heldRunnerCapability = {
            id: 'td01',
            op: 'strength.set',
            markStarted: () => markRunnerStarted(),
            waitForRelease: new Promise(resolve => { releaseRunner = resolve; }),
        };
        const runnerStarted = new Promise(resolve => { markRunnerStarted = resolve; });
        const inFlightGameOutput = new GameRunner().executeCommands({ reward: { intensity: 18, duration: 1 } });
        await runnerStarted;
        process.env.IOT_STRENGTH_ENABLED = 'false';
        invalidateOutputPermits(['strength']);
        releaseRunner();
        await inFlightGameOutput;
        assert.ok(runnerCalls.some(call => call.id === 'td01' && call.op === 'strength.verified-stop'),
            'an in-flight local game output must stop after its channel permit is invalidated');
        process.env.IOT_STRENGTH_ENABLED = 'true';

        process.env.IOT_SHOCK_ENABLED = 'false';
        const callsBeforePausedShockGame = runnerCalls.length;
        await new GameRunner().executeCommands({ device: 'shock', intensity: 20, duration: 1000 });
        assert.strictEqual(runnerCalls.length, callsBeforePausedShockGame, 'roulette-style game command must not bypass paused shock permission');

        process.env.IOT_SHOCK_ENABLED = 'true';
        process.env.IOT_STRENGTH_MAX = '40';
        process.env.IOT_VOLTAGE_MAX = '17';
        const splitGameCallIndex = runnerCalls.length;
        const splitGameRunner = new GameRunner();
        await splitGameRunner.executeCommands({ reward: { intensity: 49, duration: 2 } });
        await splitGameRunner.executeCommands({ punish: { intensity: 49, duration: 2 } });
        const splitGameCalls = runnerCalls.slice(splitGameCallIndex);
        assert.ok(splitGameCalls.some(call => call.op === 'strength.set' && numericOf(call) === 40),
            'game strength output must clamp with strengthMax');
        assert.ok(splitGameCalls.some(call => call.op === 'shock.start' && numericOf(call) === 17),
            'game shock output must clamp with voltageMax');
        process.env.IOT_STRENGTH_MAX = '50';
        process.env.IOT_VOLTAGE_MAX = '50';
        const immediateRunner = new GameRunner();
        await immediateRunner.executeCommands({ reward: { intensity: 33, duration: 2 } });
        await immediateRunner.executeCommands({ punish: { intensity: 44, duration: 2 } });

        for (const type of Object.keys(GAME_TYPES)) {
            const runner = new GameRunner();
            const started = runner.start(type, { rounds: 1, timeLimit: 5, durationSec: 1, gameDurationMin: 0.01, cooldownBetween: 1 });
            assert.strictEqual(started.ok, true, `start ${type}`);
            await runner.tick();
            const state = runner.getState();
            assert.strictEqual(state.running, true, `state ${type}`);
            const forced = runner.triggerEvent('punish', { intensity: 999, duration: 99 });
            assert.strictEqual(forced.ok, true, `trigger ${type}`);
            await runner.executeCommands(forced.result?.command || forced.result || runner.lastResult);
            const adjusted = runner.adjust({ shockIntensity: 9, unknownField: 1 });
            assert.strictEqual(adjusted.ok, true, `adjust ${type}`);
            assert.ok(Array.isArray(adjusted.applied) || adjusted.config, `adjust shape ${type}`);
            runner.stop();
        }
        assert.ok(runnerCalls.every(call => {
            const numeric = numericOf(call);
            return typeof numeric !== 'number' || numeric <= 50;
        }), 'all game type outputs are capped');
        gatewayClient.getDevices = originalGetDevices;
        gatewayClient.sendCommand = originalSendCommand;
        gatewayClient.invokeCapabilityAction = originalInvokeCapabilityAction;
        gatewayClient.stopDeviceOutput = originalStopDeviceOutput;

        // all game types smoke
        const gameStartCallIndex = gateway.calls.length;
        const gameStart = await requestJson(pluginServer.base, '/game/start', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ type: 'roulette', config: { rounds: 1, cooldownBetween: 1 } }),
        });
        assert.strictEqual(gameStart.status, 200);
        assert.strictEqual(gameStart.body.ok, true);
        assert.strictEqual(gameStart.body.realtimeReporting, true);
        const gameLeaseTouches = gateway.calls.slice(gameStartCallIndex)
            .filter(call => call.op === 'reporting-lease:touch')
            .map(call => call.body?.leaseId);
        assert.deepStrictEqual(gameLeaseTouches, ['sillytavern-game']);
        assert.strictEqual(reportingManager.getStatus().director.active, true);
        assert.strictEqual(reportingManager.getStatus().game.active, true);

        const invalidGameStart = await requestJson(pluginServer.base, '/game/start', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ type: 'roulette', config: { rounds: 0 } }),
        });
        assert.strictEqual(invalidGameStart.status, 422);
        assert.strictEqual(invalidGameStart.body.ok, false);
        const stateAfterInvalidStart = await requestJson(pluginServer.base, '/game/state');
        assert.strictEqual(stateAfterInvalidStart.body.running, true);
        assert.strictEqual(stateAfterInvalidStart.body.type, 'roulette');

        const invalidGameAdjust = await requestJson(pluginServer.base, '/game/adjust', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ config: { minIntensity: 30, maxDuration: -1 } }),
        });
        assert.strictEqual(invalidGameAdjust.status, 422);
        assert.strictEqual(invalidGameAdjust.body.ok, false);

        const gameAdjust = await requestJson(pluginServer.base, '/game/adjust', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ config: { shockIntensity: 10 } }),
        });
        assert.strictEqual(gameAdjust.status, 200);
        assert.strictEqual(gameAdjust.body.ok, true);

        const gameTrigger = await requestJson(pluginServer.base, '/game/trigger', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ event: 'punish', data: {} }),
        });
        assert.strictEqual(gameTrigger.status, 200);
        assert.strictEqual(typeof gameTrigger.body.ok, 'boolean');
        assert.ok(gateway.calls.some(call => call.id === 'shock1' && ['start', 'shock.start'].includes(call.op)));

        const context = await requestJson(pluginServer.base, '/game/context');
        assert.strictEqual(context.status, 200);
        assert.strictEqual(context.body.ok, true);
        assert.ok(typeof context.body.summary === 'string');

        const gameStopCallIndex = gateway.calls.length;
        const gameStop = await requestJson(pluginServer.base, '/game/stop', { method: 'POST' });
        assert.strictEqual(gameStop.status, 200);
        assert.strictEqual(gameStop.body.ok, true);
        const gameStopLeaseReleases = gateway.calls.slice(gameStopCallIndex)
            .filter(call => call.op === 'reporting-lease:release')
            .map(call => call.body?.leaseId);
        assert.deepStrictEqual(gameStopLeaseReleases, ['sillytavern-game']);
        assert.strictEqual(reportingManager.getStatus().director.active, true, 'stopping local gameplay must preserve AI sensing');
        assert.strictEqual(reportingManager.getStatus().game.active, false);
        assert.ok(!gateway.calls.some(call => call.op === 'reporting.setReportDelay'));

        const reportingManagerSource = fs.readFileSync(path.join(__dirname, 'src', 'reportingManager.js'), 'utf8');
        assert.ok(reportingManagerSource.includes('touchReportingLease'));
        assert.ok(!reportingManagerSource.includes("invokeCapabilityAction(deviceId, 'reporting', 'setReportDelay'"));

        const adjustWithoutGame = await requestJson(pluginServer.base, '/game/adjust', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ config: { minIntensity: 30 } }),
        });
        assert.strictEqual(adjustWithoutGame.status, 409);

        assert.ok(gateway.calls.some(call => call.id === 'td01' && ['start', 'strength.set'].includes(call.op)));
        const startCalls = gateway.calls.filter(call => call.op === 'start');
        const capabilityCalls = gateway.calls.filter(call => call.op.includes('.'));
        assert.ok([...startCalls, ...capabilityCalls].every(call => {
            const numeric = numericOf(call);
            if (typeof numeric !== 'number') return true;
            if (call.op === 'start' || call.op.startsWith('shock.')) return numeric <= 100;
            if (call.op.startsWith('strength.')) return numeric <= 255;
            return numeric <= 255;
        }));
        assert.ok(runnerCalls.some(call => call.id === 'td01' && numericOf(call) === 33));
        assert.ok(runnerCalls.some(call => call.id === 'shock1' && numericOf(call) === 44));
        assert.ok(gateway.calls.some(call => call.id === 'lock1' && call.op === 'unlock'));
        assert.ok(gateway.calls.some(call => call.id === 'td01' && ['stop', 'strength.stop', 'strength.verified-stop', 'all.verified-stop'].includes(call.op)));
        const { evaluateEvidence, AUDIT_FRESHNESS_MS } = require('./src/routes/audit');
        const now = Date.now();
        assert.deepStrictEqual(evaluateEvidence([
            { ts: new Date(now - AUDIT_FRESHNESS_MS - 1).toISOString(), kind: 'command', ok: true, deviceId: 'td01' },
            { ts: new Date(now).toISOString(), kind: 'capability', ok: true, deviceId: 'td01', capability: 'strength', action: 'set', autoStopAction: 'stop' },
        ], 'td01', now), { hasControlEvidence: false, hasStopEvidence: false });
        assert.deepStrictEqual(evaluateEvidence([
            { ts: new Date(now).toISOString(), kind: 'capability', ok: true, deviceId: 'td01', capability: 'reporting', action: 'setReportDelay' },
        ], 'td01', now), { hasControlEvidence: false, hasStopEvidence: false });
        assert.deepStrictEqual(evaluateEvidence([
            { ts: new Date(now).toISOString(), kind: 'verified-output', ok: true, confirmed: true, verification: 'device-readback', deviceId: 'td01' },
            { ts: new Date(now).toISOString(), kind: 'verified-stop', ok: true, confirmed: true, verification: 'device-readback', deviceId: 'td01' },
        ], 'td01', now), { hasControlEvidence: true, hasStopEvidence: true });

        // AI autonomy gate: passive blocks sillytavern-ai game routes; active allows and writes audit
        const passiveForGame = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { aiAutonomy: 'passive' } }),
        });
        assert.strictEqual(passiveForGame.status, 200);

        const blockedAiGameStart = await requestJson(pluginServer.base, '/game/start', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-st-source': 'sillytavern-ai' },
            body: JSON.stringify({ type: 'roulette', config: { rounds: 1, cooldownBetween: 1 } }),
        });
        assert.strictEqual(blockedAiGameStart.status, 403, 'passive mode must block AI game-start');
        assert.strictEqual(blockedAiGameStart.body.aiAutonomy, 'passive');

        const activeForGame = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { aiAutonomy: 'active' } }),
        });
        assert.strictEqual(activeForGame.status, 200);

        const auditBeforeAiGame = readRecentAuditLogs(100).length;
        const aiGameStart = await requestJson(pluginServer.base, '/game/start', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-st-source': 'sillytavern-ai' },
            body: JSON.stringify({ type: 'roulette', config: { rounds: 1, cooldownBetween: 1 } }),
        });
        assert.strictEqual(aiGameStart.status, 200, 'active mode must allow AI game-start');
        assert.strictEqual(aiGameStart.body.ok, true);
        const auditAfterStart = readRecentAuditLogs(100);
        assert.ok(
            auditAfterStart.some(e => e.kind === 'game-start' && e.ok === true && e.source === 'sillytavern-ai'),
            'AI game-start must write audit entry with kind=game-start, ok=true, source=sillytavern-ai'
        );

        const aiGameAdjust = await requestJson(pluginServer.base, '/game/adjust', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-st-source': 'sillytavern-ai' },
            body: JSON.stringify({ config: { shockIntensity: 15 } }),
        });
        assert.strictEqual(aiGameAdjust.status, 200, 'active mode must allow AI game-adjust');
        assert.ok(
            readRecentAuditLogs(100).some(e => e.kind === 'game-adjust' && e.ok === true && e.source === 'sillytavern-ai'),
            'AI game-adjust must write audit entry'
        );

        const aiGameTrigger = await requestJson(pluginServer.base, '/game/trigger', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-st-source': 'sillytavern-ai' },
            body: JSON.stringify({ event: 'punish', data: {} }),
        });
        assert.strictEqual(aiGameTrigger.status, 200, 'active mode must allow AI game-trigger');
        if (aiGameTrigger.body.ok) {
            assert.ok(
                readRecentAuditLogs(100).some(e => e.kind === 'game-trigger' && e.ok === true && e.source === 'sillytavern-ai'),
                'successful AI game-trigger must write audit entry'
            );
        }

        const aiGameStop = await requestJson(pluginServer.base, '/game/stop', { method: 'POST' });
        assert.strictEqual(aiGameStop.status, 200);

        const disableCallIndex = gateway.calls.length;
        const disableControl = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { enabled: false } }),
        });
        assert.strictEqual(disableControl.status, 200);
        assert.strictEqual(disableControl.body.settings.enabled, false);
        const disableLeaseReleases = gateway.calls.slice(disableCallIndex)
            .filter(call => call.op === 'reporting-lease:release')
            .map(call => call.body?.leaseId);
        assert.deepStrictEqual(disableLeaseReleases, ['sillytavern-director']);
        assert.strictEqual(reportingManager.getStatus().director.active, false);
        assert.strictEqual(reportingManager.getStatus().game.active, false);

        const reenableControl = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { enabled: true } }),
        });
        assert.strictEqual(reenableControl.status, 200);
        assert.strictEqual(reportingManager.getStatus().director.active, true);
        assert.strictEqual(await reportingManager.setSessionPinnedFast(true), true);

        const exitCallIndex = gateway.calls.length;
        await pluginServer.plugin.exit();
        pluginExited = true;
        const exitLeaseReleases = gateway.calls.slice(exitCallIndex)
            .filter(call => call.op === 'reporting-lease:release')
            .map(call => call.body?.leaseId)
            .sort();
        assert.deepStrictEqual(exitLeaseReleases, ['sillytavern-director', 'sillytavern-game']);
        assert.strictEqual(reportingManager.getStatus().director.active, false);
        assert.strictEqual(reportingManager.getStatus().game.active, false);

        const restartCallIndex = gateway.calls.length;
        pluginExited = false;
        await pluginServer.plugin.init(express.Router());
        await reportingManager.setDirectorPinnedFast(true);
        const restartTouches = gateway.calls.slice(restartCallIndex)
            .filter(call => call.op === 'reporting-lease:touch')
            .map(call => call.body?.leaseId);
        assert.deepStrictEqual(restartTouches, ['sillytavern-director'], 'plugin restart must restore AI sensing without opening the HUD');
        await pluginServer.plugin.exit();
        pluginExited = true;

        console.log(JSON.stringify({ ok: true, checked: ['status', 'remote auth rejects', 'settings', 'director reporting lease', 'idempotent permission save', 'all-device channel pause', 'in-flight command revocation', 'in-flight capability revocation', 'pause failure retry', 'missing pause target fails closed', 'doctor', 'devices', 'test pulse', 'command clamp', 'gateway failure surfaces', 'stalled gateway backend times out', 'cooldown', 'stop', 'capability-less device verified stop', 'partial stop failure', 'single lock stop uses unlock', 'fallback stop', 'missing stop target fails closed', 'game permission persistence', 'in-flight game revocation', 'paused active game tick', 'all game types smoke', 'manual reward/punish commands', 'game start', 'game context', 'game adjust', 'game trigger immediate execution', 'game stop preserves director sensing', 'AI game-start blocked in passive mode', 'AI game-start audit in active mode', 'AI game-adjust audit', 'AI game-trigger audit', 'global disable releases sensing', 'plugin exit releases leases', 'plugin restart restores sensing'], gatewayCalls: gateway.calls.length }, null, 2));
    } finally {
        if (!pluginExited) await pluginServer.plugin.exit().catch(() => {});
        pluginServer.server.close();
        gateway.server.close();
        const userEnvAfter = fs.existsSync(userEnvPath) ? fs.readFileSync(userEnvPath) : null;
        try {
            assert.deepStrictEqual(userEnvAfter, userEnvBefore, 'smoke test must never modify the plugin user .env');
        } finally {
            fs.rmSync(testStateDir, { recursive: true, force: true });
            if (previousTestEnvPath === undefined) delete process.env.ST_IOT_TEST_ENV_PATH;
            else process.env.ST_IOT_TEST_ENV_PATH = previousTestEnvPath;
            if (previousSmokeTest === undefined) delete process.env.ST_IOT_SMOKE_TEST;
            else process.env.ST_IOT_SMOKE_TEST = previousSmokeTest;
        }
    }
}

main()
    .then(() => process.exit(0))
    .catch(error => {
        console.error(error);
        process.exit(1);
    });
