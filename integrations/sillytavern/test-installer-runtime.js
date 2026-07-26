#!/usr/bin/env node

const assert = require('assert');
const http = require('http');
const { startSillyTavern } = require('./scripts/install-plugin');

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

    console.log(JSON.stringify({
        ok: true,
        evidenceLevel: 'mock-tested',
        checked: [
            'unrelated local website is rejected',
            'SillyTavern without the device plugin is rejected',
            'SillyTavern identity plus plugin status is accepted',
        ],
    }, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
});
