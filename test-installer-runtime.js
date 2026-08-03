#!/usr/bin/env node

const assert = require('assert');
const http = require('http');
const { probeControlPanel, resolveNpmInvocation, startControlPanel, startSillyTavern } = require('./scripts/install-plugin');

function listen(handler) {
    const server = http.createServer(handler);
    return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
    });
}

function close(server) {
    return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

async function withServer(handler, callback) {
    const { server, port } = await listen(handler);
    try {
        return await callback(port);
    } finally {
        await close(server);
    }
}

async function main() {
    await withServer((request, response) => {
        response.writeHead(200, { 'Content-Type': 'text/html' });
        response.end('<h1>another local project</h1>');
    }, async (port) => {
        await assert.rejects(
            startSillyTavern(process.cwd(), port),
            (error) => /被其他网站占用/.test(error.message),
        );
    });

    await withServer((request, response) => {
        if (request.url === '/csrf-token') {
            response.writeHead(200, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify({ token: 'a'.repeat(64) }));
            return;
        }
        response.writeHead(404);
        response.end();
    }, async (port) => {
        await assert.rejects(
            startSillyTavern(process.cwd(), port),
            (error) => /设备插件尚未加载/.test(error.message),
        );
    });

    await withServer((request, response) => {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        if (request.url === '/csrf-token') {
            response.end(JSON.stringify({ token: 'b'.repeat(64) }));
            return;
        }
        if (request.url === '/api/plugins/st-iot-bridge/status') {
            response.end(JSON.stringify({ ok: true }));
            return;
        }
        response.end('{}');
    }, async (port) => {
        const result = await startSillyTavern(process.cwd(), port);
        assert.deepStrictEqual(result, { state: 'running', port });
    });

    await withServer((request, response) => {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify(request.url === '/api/device-adapters/catalog'
            ? { ok: true, adapters: [{ adapterId: 'native-control-panel' }] }
            : {}));
    }, async (port) => {
        assert.strictEqual(await probeControlPanel(port), true);
    });

    await assert.rejects(
        startControlPanel(process.cwd(), {
            port: 3000,
            isPortOpenImpl: async () => true,
            probeImpl: async () => false,
        }),
        (error) => /其他程序占用/.test(error.message),
    );
    assert.deepStrictEqual(await startControlPanel(process.cwd(), {
        port: 3000,
        skipStart: true,
        isPortOpenImpl: async () => false,
    }), { startState: 'manual' });
    const controlStartCalls = [];
    assert.deepStrictEqual(await startControlPanel(process.cwd(), {
        port: 3000,
        isPortOpenImpl: async () => false,
        spawnImpl: (command, args) => {
            controlStartCalls.push({ command, args });
            return { unref() {} };
        },
        waitImpl: async () => true,
    }), { startState: 'started' });
    const expectedNpmInvocation = resolveNpmInvocation();
    assert.deepStrictEqual(controlStartCalls, [{
        command: expectedNpmInvocation.command,
        args: [...expectedNpmInvocation.argsPrefix, 'run', 'electron:prod'],
    }]);
    await assert.rejects(
        startControlPanel(process.cwd(), {
            port: 3000,
            isPortOpenImpl: async () => false,
            spawnImpl: () => ({ unref() {} }),
            waitImpl: async () => false,
        }),
        (error) => /身份与启动验证/.test(error.message),
    );

    console.log(JSON.stringify({
        ok: true,
        evidenceLevel: 'mock-tested',
        checked: [
            'unrelated local website is rejected',
            'SillyTavern without the device plugin is rejected',
            'SillyTavern identity plus plugin status is accepted',
            'control terminal identity is required on an occupied port',
            'explicit manual start is preserved',
            'unverified automatic start fails closed',
        ],
    }, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
