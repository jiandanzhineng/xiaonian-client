#!/usr/bin/env node

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const rootDir = __dirname;
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'scripts', 'node-runtime-release.json'), 'utf8'));
const macSource = fs.readFileSync(path.join(rootDir, 'scripts', 'bootstrap-node-macos.sh'), 'utf8');
const windowsSource = fs.readFileSync(path.join(rootDir, 'scripts', 'bootstrap-node-windows.ps1'), 'utf8');
const integratedMac = fs.readFileSync(path.join(rootDir, 'install-integrated.sh'), 'utf8');
const integratedWindows = fs.readFileSync(path.join(rootDir, 'install-windows.ps1'), 'utf8');

assert.strictEqual(manifest.version, '22.23.0');
assert.strictEqual(manifest.minimumMajor, 20);
assert.match(manifest.baseUrl, /^https:\/\/nodejs\.org\//);
for (const [platform, artifact] of Object.entries(manifest.artifacts)) {
    assert.match(artifact.file, new RegExp(`^node-v${manifest.version.replace(/\./g, '\\.')}-(?:darwin|win)-`));
    assert.match(artifact.sha256, /^[a-f0-9]{64}$/);
    const source = platform.startsWith('darwin-') ? macSource : windowsSource;
    assert.match(source, new RegExp(manifest.version.replace(/\./g, '\\.')));
    assert.match(source, new RegExp(platform.replace('win32-', 'win-').replace(/-/g, '-')));
    assert.match(source, new RegExp(artifact.sha256));
}
assert.match(macSource, /ST_IOT_FORCE_PORTABLE_NODE/);
assert.match(macSource, /offline\/\$ARCHIVE/);
assert.match(macSource, /shasum -a 256/);
assert.match(windowsSource, /ST_IOT_FORCE_PORTABLE_NODE/);
assert.match(windowsSource, /offline\\\$archive/);
assert.match(windowsSource, /Get-FileHash/);
assert.match(integratedMac, /bootstrap-node-macos\.sh/);
assert.match(integratedWindows, /bootstrap-node-windows\.ps1/);
assert.doesNotMatch(integratedMac, /请先安装 Node\.js/);
assert.doesNotMatch(integratedWindows, /请先安装 Node\.js/);

console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: [
        'Node release manifest is pinned for macOS and Windows',
        'bootstrap scripts contain matching artifact hashes',
        'offline runtime is preferred before download',
        'integrated entrypoints no longer require preinstalled Node.js',
    ],
}, null, 2));
