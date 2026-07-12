const assert = require('assert');
const express = require('express');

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
    return { server, calls };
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

    const gateway = await startMockGateway();
    const pluginServer = await startPluginServer();

    try {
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
        const stop = await requestJson(pluginServer.base, '/stop', { method: 'POST' });
        assert.strictEqual(stop.status, 200);
        assert.strictEqual(stop.body.ok, true);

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
        console.log(JSON.stringify({ ok: true, checked: ['status', 'devices', 'command clamp', 'cooldown', 'stop', 'game start', 'game adjust', 'game trigger', 'game stop'], gatewayCalls: gateway.calls.length }, null, 2));
    } finally {
        pluginServer.server.close();
        gateway.server.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exit(1);
});
