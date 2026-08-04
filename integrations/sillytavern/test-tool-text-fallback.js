const assert = require('assert');
const fs = require('fs');
const path = require('path');

function topLevelFunctionSource(source, name, nextName) {
    const start = source.indexOf(`function ${name}`);
    const end = [
        source.indexOf(`\nfunction ${nextName}`, start),
        source.indexOf(`\nasync function ${nextName}`, start),
    ].filter(index => index >= 0).sort((left, right) => left - right)[0] ?? -1;
    assert.notStrictEqual(start, -1, `${name} should exist in the UI extension`);
    assert.notStrictEqual(end, -1, `${name} should end before ${nextName}`);
    return source.slice(start, end).trim();
}

function loadTopLevelFunction(source, name, nextName) {
    return Function(`"use strict"; return (${topLevelFunctionSource(source, name, nextName)});`)();
}

function loadToolTextRuntime(source) {
    const requests = [];
    const resolutions = [];
    const executeToolTextCall = Function(
        'fetchPlugin',
        'aiToolHeaders',
        'resolvePreferredToolDeviceId',
        `"use strict";
        ${topLevelFunctionSource(source, 'normalizeToolTextCallArguments', 'executeToolTextCall')}
        return (${topLevelFunctionSource(source, 'executeToolTextCall', 'formatToolTextCallResult')});`,
    )(
        async (requestPath, options = {}) => {
            requests.push({ path: requestPath, options });
            return { ok: true };
        },
        headers => headers || {},
        selection => {
            resolutions.push(selection);
            return selection.explicitDeviceId || `resolved-${selection.preferredCapability || selection.preferredType || 'device'}`;
        },
    );
    return { executeToolTextCall, requests, resolutions };
}

const extensionSource = fs.readFileSync(path.join(__dirname, 'ui', 'extension.js'), 'utf8');
const normalizeToolTextCallArguments = loadTopLevelFunction(
    extensionSource,
    'normalizeToolTextCallArguments',
    'executeToolTextCall',
);

assert.match(extensionSource, /set_device_strength.*"value".*"durationMs"/);
assert.match(extensionSource, /trigger_shock.*"intensity".*"durationMs"/);
assert.deepStrictEqual(
    normalizeToolTextCallArguments('set_device_strength', {
        deviceId: 'device-1',
        strength: 15,
        duration: 3000,
    }),
    {
        ok: true,
        arguments: { deviceId: 'device-1', deviceType: '', value: 15, durationMs: 3000 },
    },
);
assert.deepStrictEqual(
    normalizeToolTextCallArguments('set_device_strength', {
        value: 12,
        strength: 99,
        durationMs: 400,
        duration: 999,
    }),
    {
        ok: true,
        arguments: { deviceId: '', deviceType: '', value: 12, durationMs: 400 },
    },
);
assert.deepStrictEqual(
    normalizeToolTextCallArguments('trigger_shock', { voltage: 5, duration: 600 }),
    {
        ok: true,
        arguments: { deviceId: '', intensity: 5, durationMs: 600 },
    },
);
assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { value: 0 }).ok, true);
assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', {}).ok, false);
assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: 'invalid' }).ok, false);
assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: Infinity }).ok, false);
assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: null }).ok, false);
assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: [] }).ok, false);
assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: false }).ok, false);
assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', []).ok, false);
assert.strictEqual(normalizeToolTextCallArguments('trigger_shock', { intensity: 5 }).ok, false);

async function verifyExecutionPath() {
    const runtime = loadToolTextRuntime(extensionSource);

    await runtime.executeToolTextCall({
        name: 'set_device_strength',
        arguments: { deviceId: 'device-1', deviceType: ' CUNZHI01 ', strength: 15, duration: 3000 },
    });
    assert.deepStrictEqual(runtime.resolutions[0], {
        explicitDeviceId: 'device-1',
        preferredCapability: 'strength',
        preferredType: 'CUNZHI01',
    });
    assert.deepStrictEqual(JSON.parse(runtime.requests[0].options.body), {
        deviceId: 'device-1',
        deviceType: 'CUNZHI01',
        deviceCapability: 'strength',
        action: 'set',
        value: 15,
        durationMs: 3000,
    });

    await runtime.executeToolTextCall({
        name: 'trigger_shock',
        arguments: { deviceId: 'shock-1', voltage: 5, duration: 600 },
    });
    assert.deepStrictEqual(JSON.parse(runtime.requests[1].options.body), {
        deviceId: 'shock-1',
        intensity: 5,
        durationMs: 600,
    });

    const requestCountBeforeInvalidCall = runtime.requests.length;
    const invalidResult = await runtime.executeToolTextCall({
        name: 'set_device_strength',
        arguments: { strength: 'invalid', duration: 3000 },
    });
    assert.strictEqual(invalidResult.ok, false);
    assert.strictEqual(runtime.requests.length, requestCountBeforeInvalidCall);

    await runtime.executeToolTextCall({
        name: 'stop_device_strength',
        arguments: { deviceId: ' strength-1 ', deviceType: ' TD01 ' },
    });
    assert.deepStrictEqual(runtime.resolutions.at(-1), {
        explicitDeviceId: 'strength-1',
        preferredCapability: 'strength',
        preferredType: 'TD01',
    });
    assert.deepStrictEqual(JSON.parse(runtime.requests.at(-1).options.body), {
        deviceId: 'strength-1',
        deviceType: 'TD01',
        deviceCapability: 'strength',
        action: 'stop',
    });

    await runtime.executeToolTextCall({ name: 'stop_shock', arguments: { deviceId: ' shock-2 ' } });
    assert.deepStrictEqual(runtime.resolutions.at(-1), {
        explicitDeviceId: 'shock-2',
        preferredCapability: 'shock',
    });

    await runtime.executeToolTextCall({
        name: 'stop_device',
        arguments: { deviceId: ' device-2 ', deviceType: ' CUNZHI01 ', deviceCapability: ' strength ' },
    });
    assert.deepStrictEqual(runtime.resolutions.at(-1), {
        explicitDeviceId: 'device-2',
        preferredCapability: 'strength',
        preferredType: 'CUNZHI01',
    });
    assert.deepStrictEqual(JSON.parse(runtime.requests.at(-1).options.body), {
        deviceId: 'device-2',
        deviceType: 'CUNZHI01',
        deviceCapability: 'strength',
    });
}

verifyExecutionPath()
    .then(() => console.log('Text tool fallback argument and execution tests passed.'))
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
