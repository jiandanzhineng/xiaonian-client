#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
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
assert.match(manifest.mirrorBaseUrl, /^https:\/\/npmmirror\.com\/mirrors\/node\//);
for (const [platform, artifact] of Object.entries(manifest.artifacts)) {
    assert.match(artifact.file, new RegExp(`^node-v${manifest.version.replace(/\./g, '\\.')}-(?:darwin|win|linux)-`));
    assert.match(artifact.sha256, /^[a-f0-9]{64}$/);
    // linux 档位目前只服务离线包 releaseSpecs()，没有专属交互式 bootstrap 脚本，跳过脚本内容校验。
    if (platform.startsWith('linux-')) continue;
    const source = platform.startsWith('darwin-') ? macSource : windowsSource;
    assert.match(source, new RegExp(manifest.version.replace(/\./g, '\\.')));
    assert.match(source, new RegExp(platform.replace('win32-', 'win-').replace(/-/g, '-')));
    assert.match(source, new RegExp(artifact.sha256));
}
assert.match(macSource, /ST_IOT_FORCE_PORTABLE_NODE/);
assert.match(macSource, /ST_IOT_NODE_URL/);
assert.match(macSource, /ST_IOT_DISABLE_MIRRORS/);
assert.match(macSource, /不能包含查询参数或片段/);
assert.match(macSource, /offline\/\$ARCHIVE/);
assert.match(macSource, /https:\/\/npmmirror\.com\/mirrors\/node/);
assert.match(macSource, /if \[ "\$\{ST_IOT_DISABLE_MIRRORS:-0\}" != "1" \]; then\s+URLS\+=\("https:\/\/npmmirror\.com\/mirrors\/node/s);
assert.match(macSource, /for URL in "\$\{URLS\[@\]\}"/);
assert.match(macSource, /shasum -a 256/);
assert.match(macSource, /ST_IOT_REQUIRE_OFFLINE[\s\S]*CANDIDATES\+=\("\$CACHE_FILE"\)/);
assert.match(macSource, /ARCHIVE_SNAPSHOT[\s\S]*verify_archive "\$ARCHIVE_SNAPSHOT"/);
assert.match(windowsSource, /ST_IOT_FORCE_PORTABLE_NODE/);
assert.match(windowsSource, /ST_IOT_NODE_URL/);
assert.match(windowsSource, /ST_IOT_DISABLE_MIRRORS/);
assert.match(windowsSource, /\$customUri\.Query/);
assert.match(windowsSource, /\$customUri\.Fragment/);
assert.match(windowsSource, /offline\\\$archive/);
assert.match(windowsSource, /https:\/\/npmmirror\.com\/mirrors\/node/);
assert.match(windowsSource, /if \(\$env:ST_IOT_DISABLE_MIRRORS -ne '1'\) \{\s+\$urls \+= "https:\/\/npmmirror\.com\/mirrors\/node/s);
assert.match(windowsSource, /foreach \(\$url in \(\$urls \| Select-Object -Unique\)\)/);
assert.match(windowsSource, /Get-FileHash/);
assert.match(windowsSource, /ST_IOT_REQUIRE_OFFLINE -ne '1'[\s\S]*\$archiveCandidates \+= \$cacheFile/);
assert.match(windowsSource, /\$archiveSnapshot = [\s\S]*Copy-Item -LiteralPath \$selectedArchive -Destination \$archiveSnapshot/);
assert.match(windowsSource, /Test-ArchiveHash \$archiveSnapshot/);
assert.match(windowsSource, /OpenRead\(\$archiveSnapshot\)/);
assert.match(windowsSource, /Expand-Archive -LiteralPath \$archiveSnapshot/);
assert.doesNotMatch(windowsSource, /OpenRead\(\$selectedArchive\)|Expand-Archive -LiteralPath \$selectedArchive/);
assert.ok(
    windowsSource.indexOf("ST_IOT_REQUIRE_OFFLINE -eq '1'") < windowsSource.indexOf('New-Item -ItemType Directory -Path $cacheDir'),
    'strict Windows bootstrap must fail before creating cache or attempting downloads',
);
assert.match(integratedMac, /bootstrap-node-macos\.sh/);
assert.match(integratedMac, /export PATH="\$\(dirname "\$NODE_BIN"\):\$PATH"/);
assert.match(integratedMac, /ST_IOT_REQUIRE_OFFLINE=1/);
assert.match(integratedWindows, /bootstrap-node-windows\.ps1/);
assert.ok(
    integratedWindows.indexOf("ST_IOT_REQUIRE_OFFLINE = '1'") < integratedWindows.indexOf('bootstrap-node-windows.ps1'),
    'Windows entry must propagate strict offline mode before Node bootstrap',
);
assert.doesNotMatch(integratedMac, /请先安装 Node\.js/);
assert.doesNotMatch(integratedWindows, /请先安装 Node\.js/);

function isolatedBootstrapEnvironment(overrides = {}, source = process.env) {
    const env = { ...source };
    for (const key of Object.keys(env)) {
        if (key.toUpperCase().startsWith('ST_IOT_')) delete env[key];
    }
    return { ...env, ...overrides };
}

const pollutedEnvironment = isolatedBootstrapEnvironment({}, {
    ...process.env,
    ST_IOT_REQUIRE_OFFLINE: '1',
    ST_IOT_NODE_URL: 'https://hostile.invalid/node.tar.gz',
    st_iot_disable_mirrors: '1',
});
assert.strictEqual(pollutedEnvironment.ST_IOT_REQUIRE_OFFLINE, undefined);
assert.strictEqual(pollutedEnvironment.ST_IOT_NODE_URL, undefined);
assert.strictEqual(pollutedEnvironment.st_iot_disable_mirrors, undefined);

const invalidSourceTemp = fs.mkdtempSync(path.join(os.tmpdir(), 'st-node-source-validation-'));
try {
    const tempScriptDir = path.join(invalidSourceTemp, 'scripts');
    fs.mkdirSync(tempScriptDir, { recursive: true });
    const tempScript = path.join(tempScriptDir, 'bootstrap-node-macos.sh');
    fs.writeFileSync(tempScript, macSource, { mode: 0o755 });
    const rejected = spawnSync('bash', [tempScript], {
        encoding: 'utf8',
        env: isolatedBootstrapEnvironment({
            HOME: invalidSourceTemp,
            ST_IOT_FORCE_PORTABLE_NODE: '1',
            ST_IOT_NODE_URL: 'https://downloads.example.com/node.tar.gz?token=secret',
        }),
    });
    assert.notStrictEqual(rejected.status, 0, 'custom Node URL query credentials must fail before download');
    assert.match(rejected.stderr, /不能包含查询参数或片段/);

    const strictOffline = spawnSync('bash', [tempScript], {
        encoding: 'utf8',
        env: isolatedBootstrapEnvironment({
            HOME: invalidSourceTemp,
            ST_IOT_FORCE_PORTABLE_NODE: '1',
            ST_IOT_REQUIRE_OFFLINE: '1',
        }),
    });
    assert.notStrictEqual(strictOffline.status, 0, 'strict offline bootstrap must not download a missing runtime');
    assert.match(strictOffline.stderr, /已拒绝联网下载/);
} finally {
    fs.rmSync(invalidSourceTemp, { recursive: true, force: true });
}

console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: [
        'Node release manifest is pinned for macOS and Windows',
        'bootstrap scripts contain matching artifact hashes',
        'offline runtime is preferred before download',
        'official Node download falls back to a hash-verified domestic mirror',
        'custom Node source is limited to HTTPS or loopback testing',
        'integrated entrypoints no longer require preinstalled Node.js',
        'strict offline bootstrap fails closed before any network source',
        'strict mode ignores user download caches and snapshots Node before extraction',
        'test scenarios ignore unrelated parent ST_IOT variables',
    ],
}, null, 2));
