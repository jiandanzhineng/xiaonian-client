const assert = require('assert');
const express = require('express');
const fs = require('fs');
const path = require('path');

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function startMockGateway() {
    const app = express();
    app.use(express.json());
    const calls = [];
    const devices = [
        { id: 'td01', type: 'TD01', properties: { value: 0 } },
        { id: 'shock1', type: 'DIANJI', properties: { value: 0 } },
        { id: 'sensor1', type: 'QIYA', properties: { pressure: 22 } },
    ];

    app.get('/api/devices', (req, res) => {
        res.json(devices);
    });

    app.post('/api/devices/:id/operations/:op', (req, res) => {
        calls.push({ id: req.params.id, op: req.params.op, body: req.body || {} });
        res.json({ ok: true, id: req.params.id, op: req.params.op });
    });

    const server = app.listen(5278, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    return { server, calls, devices };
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
    return { server, base: `http://127.0.0.1:${server.address().port}/api/plugins/st-iot-bridge` };
}

async function requestJson(base, path, options = {}) {
    const response = await fetch(base + path, options);
    const text = await response.text();
    const body = text ? JSON.parse(text) : null;
    return { status: response.status, body };
}

async function main() {
    process.env.IOT_ENABLED = 'false';
    process.env.IOT_DEVICE_ID = 'td01';
    process.env.IOT_MAX_VALUE = '50';
    process.env.IOT_MAX_DURATION_MS = '500';
    process.env.IOT_MIN_DURATION_MS = '50';
    process.env.IOT_COOLDOWN_MS = '25';
    const envPath = path.join(__dirname, '.env');
    const oldEnv = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : null;

    const gateway = await startMockGateway();
    const pluginServer = await startPluginServer();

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
        process.env.IOT_CONTROL_TOKEN = '';

        const status = await requestJson(pluginServer.base, '/status');
        assert.strictEqual(status.status, 200);
        assert.strictEqual(status.body.ok, true);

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

        const settingsBefore = await requestJson(pluginServer.base, '/settings');
        assert.strictEqual(settingsBefore.status, 200);
        assert.strictEqual(settingsBefore.body.ok, true);

        const settingsSaved = await requestJson(pluginServer.base, '/settings', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: { defaultDeviceId: 'td01', maxValue: 45, maxDurationMs: 400, minDurationMs: 50, cooldownMs: 25, enabled: true } }),
        });
        assert.strictEqual(settingsSaved.status, 200);
        assert.strictEqual(settingsSaved.body.settings.maxValue, 45);
        assert.ok(fs.readFileSync(envPath, 'utf8').includes('IOT_MAX_VALUE=45'));
        process.env.IOT_MAX_VALUE = '50';
        process.env.IOT_MAX_DURATION_MS = '500';

        const doctor = await requestJson(pluginServer.base, '/doctor');
        assert.ok([200, 207].includes(doctor.status));
        assert.ok(Array.isArray(doctor.body.checks));

        const devices = await requestJson(pluginServer.base, '/devices');
        assert.strictEqual(devices.status, 200);
        assert.strictEqual(devices.body.ok, true);
        assert.ok(Array.isArray(devices.body.devices));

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

        const cooldown = await requestJson(pluginServer.base, '/command', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ deviceId: 'td01', deviceType: 'TD01', value: 20, durationMs: 50 }),
        });
        assert.strictEqual(cooldown.status, 429);

        await sleep(30);
        const pulse = await requestJson(pluginServer.base, '/test-pulse', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ confirm: true, deviceId: 'td01', value: 99, durationMs: 999 }),
        });
        assert.strictEqual(pulse.status, 200);
        assert.strictEqual(pulse.body.value, 10);
        assert.ok(pulse.body.durationMs <= 500);

        const stop = await requestJson(pluginServer.base, '/stop', { method: 'POST' });
        assert.strictEqual(stop.status, 200);
        assert.strictEqual(stop.body.ok, true);
        assert.ok(stop.body.stopped.length >= 2);

        // fallback stop when gateway lists no controllable devices still stops default device
        const originalDevices = gateway.devices.splice(0, gateway.devices.length, { id: 'sensor1', type: 'QIYA', properties: { pressure: 22 } });
        const fallbackStop = await requestJson(pluginServer.base, '/stop', { method: 'POST' });
        assert.strictEqual(fallbackStop.status, 200);
        assert.strictEqual(fallbackStop.body.fallback, true);
        gateway.devices.splice(0, gateway.devices.length, ...originalDevices);


        const { GameRunner, GAME_TYPES } = require('./src/gameEngine');
        const gatewayClient = require('./src/gatewayClient');
        const originalGetDevices = gatewayClient.getDevices;
        const originalSendCommand = gatewayClient.sendCommand;
        const runnerCalls = [];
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
        const fallbackCommand = new GameRunner().fallbackEventCommand('punish', { intensity: 999, duration: 99 });
        assert.strictEqual(fallbackCommand.shock, true);
        assert.strictEqual(fallbackCommand.shockIntensity, 999);

        for (const type of Object.keys(GAME_TYPES)) {
            const runner = new GameRunner();
            const started = runner.start(type, { rounds: 1, timeLimit: 1, durationSec: 1, gameDurationMin: 0.01, cooldownBetween: 1 });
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
            const numeric = call.body.value ?? call.body.voltage;
            return typeof numeric !== 'number' || numeric <= 50;
        }), 'all game type outputs are capped');
        gatewayClient.getDevices = originalGetDevices;
        gatewayClient.sendCommand = originalSendCommand;

        // all game types smoke
        const gameStart = await requestJson(pluginServer.base, '/game/start', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ type: 'roulette', config: { rounds: 1, cooldownBetween: 1 } }),
        });
        assert.strictEqual(gameStart.status, 200);
        assert.strictEqual(gameStart.body.ok, true);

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

        const context = await requestJson(pluginServer.base, '/game/context');
        assert.strictEqual(context.status, 200);
        assert.strictEqual(context.body.ok, true);
        assert.ok(typeof context.body.summary === 'string');

        const gameStop = await requestJson(pluginServer.base, '/game/stop', { method: 'POST' });
        assert.strictEqual(gameStop.status, 200);
        assert.strictEqual(gameStop.body.ok, true);

        assert.ok(gateway.calls.some(call => call.id === 'td01' && call.op === 'start'));
        const startCalls = gateway.calls.filter(call => call.op === 'start');
        assert.ok(startCalls.every(call => {
            const numeric = call.body.value ?? call.body.voltage;
            return typeof numeric !== 'number' || numeric <= 50;
        }));
        assert.ok(gateway.calls.some(call => call.id === 'td01' && call.op === 'stop'));
        console.log(JSON.stringify({ ok: true, checked: ['status', 'remote auth rejects', 'settings', 'doctor', 'devices', 'test pulse', 'command clamp', 'cooldown', 'stop', 'fallback stop', 'all game types smoke', 'game start', 'game context', 'game adjust', 'game trigger', 'game stop'], gatewayCalls: gateway.calls.length }, null, 2));
    } finally {
        if (oldEnv === null) {
            try { fs.unlinkSync(envPath); } catch (e) {}
        } else {
            fs.writeFileSync(envPath, oldEnv);
        }
        pluginServer.server.close();
        gateway.server.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});
