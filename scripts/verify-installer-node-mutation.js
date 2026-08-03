#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-node-mutation-'));

try {
    const scriptsDir = path.join(tempDir, 'scripts');
    fs.cpSync(path.join(rootDir, 'scripts'), scriptsDir, { recursive: true });
    const installerPath = path.join(scriptsDir, 'install-plugin.js');
    const installer = fs.readFileSync(path.join(rootDir, 'scripts', 'install-plugin.js'), 'utf8');
    const mutated = installer.replace(
        'const INSTALLER_MINIMUM_NODE_MAJOR = 20;',
        'const INSTALLER_MINIMUM_NODE_MAJOR = 18;',
    );
    assert.notStrictEqual(mutated, installer, 'installer minimum mutation was not applied');
    fs.writeFileSync(installerPath, mutated, 'utf8');
    fs.copyFileSync(path.join(rootDir, 'test-installer-node.js'), path.join(tempDir, 'test-installer-node.js'));

    const result = spawnSync(process.execPath, ['test-installer-node.js'], {
        cwd: tempDir,
        encoding: 'utf8',
        timeout: 30_000,
    });
    assert.notStrictEqual(result.status, 0, 'Node 18 regression mutation unexpectedly passed');
    const output = `${result.stdout}\n${result.stderr}`;
    assert.doesNotMatch(output, /MODULE_NOT_FOUND/, 'mutation fixture failed before exercising the Node version guard');
    assert.match(output, /18 !== 20|Node 18 rejected/);

    fs.writeFileSync(installerPath, installer, 'utf8');
    const npmRuntimePath = path.join(scriptsDir, 'npm-runtime.js');
    const npmRuntime = fs.readFileSync(npmRuntimePath, 'utf8');
    const unsafeNpmRuntime = npmRuntime.replace(
        'return { command: execPath, argsPrefix: [npmCli] };',
        "return { command: 'npm.cmd', argsPrefix: [] };",
    );
    assert.notStrictEqual(unsafeNpmRuntime, npmRuntime, 'Windows npm entry mutation was not applied');
    fs.writeFileSync(npmRuntimePath, unsafeNpmRuntime, 'utf8');

    const npmEntryResult = spawnSync(process.execPath, ['test-installer-node.js'], {
        cwd: tempDir,
        encoding: 'utf8',
        timeout: 30_000,
    });
    assert.notStrictEqual(npmEntryResult.status, 0, 'unsafe npm.cmd regression mutation unexpectedly passed');
    const npmEntryOutput = `${npmEntryResult.stdout}\n${npmEntryResult.stderr}`;
    assert.doesNotMatch(npmEntryOutput, /MODULE_NOT_FOUND/, 'npm mutation fixture failed before exercising the Windows entry guard');
    assert.match(npmEntryOutput, /npm\.cmd|node\.exe|deepStrictEqual/);

    console.log(JSON.stringify({
        ok: true,
        checked: [
            'minimum Node version mutation is detected by focused regression test',
            'unsafe direct npm.cmd mutation is detected by focused regression test',
        ],
    }, null, 2));
} finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
}
