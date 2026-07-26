#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-acquisition-mutation-'));

try {
    const scriptsDir = path.join(tempDir, 'scripts');
    fs.mkdirSync(scriptsDir, { recursive: true });
    const source = fs.readFileSync(path.join(rootDir, 'scripts', 'sillytavern-acquisition.js'), 'utf8');
    const guardedLine = 'await assertArchiveHash(archivePath, manifest.sha256);';
    const mutated = source.replace(guardedLine, 'void archivePath; // mutation: integrity guard removed');
    assert.notStrictEqual(mutated, source, 'integrity mutation was not applied');
    fs.writeFileSync(path.join(scriptsDir, 'sillytavern-acquisition.js'), mutated, 'utf8');
    fs.copyFileSync(path.join(rootDir, 'scripts', 'sillytavern-release.json'), path.join(scriptsDir, 'sillytavern-release.json'));
    fs.copyFileSync(path.join(rootDir, 'test-sillytavern-acquisition.js'), path.join(tempDir, 'test-sillytavern-acquisition.js'));

    const result = spawnSync(process.execPath, ['test-sillytavern-acquisition.js'], {
        cwd: tempDir,
        encoding: 'utf8',
        timeout: 30_000,
        maxBuffer: 10 * 1024 * 1024,
    });
    assert.notStrictEqual(result.status, 0, 'removing archive integrity verification unexpectedly passed');
    assert.match(`${result.stdout}\n${result.stderr}`, /Missing expected rejection|ARCHIVE_INTEGRITY_FAILED|corrupt-target/);

    console.log(JSON.stringify({
        ok: true,
        checked: ['archive integrity regression is killed by a negative-control mutation'],
    }, null, 2));
} finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
}
