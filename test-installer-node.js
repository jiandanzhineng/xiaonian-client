const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = __dirname;
const installerPath = path.join(rootDir, 'scripts', 'install-plugin.js');
const {
    INSTALLER_MINIMUM_NODE_MAJOR,
    assertNodeVersion,
    minimumNodeMajorFromRange,
    readSillyTavernNodeRequirement,
} = require(installerPath);

assert.strictEqual(INSTALLER_MINIMUM_NODE_MAJOR, 20);
assert.strictEqual(minimumNodeMajorFromRange('>= 20'), 20);
assert.strictEqual(minimumNodeMajorFromRange('^20 || >=22'), 20);
assert.strictEqual(minimumNodeMajorFromRange('>=22 <24'), 22);
assert.strictEqual(minimumNodeMajorFromRange('lts/iron'), null);

for (const runtimeVersion of ['18.20.8', 'v19.9.0']) {
    assert.throws(
        () => assertNodeVersion({ runtimeVersion }),
        /需要 Node\.js 20 或更高版本.*尚未修改任何酒馆文件/,
        `${runtimeVersion} must fail before installation`,
    );
}
assert.doesNotThrow(() => assertNodeVersion({ runtimeVersion: '20.0.0' }));
assert.doesNotThrow(() => assertNodeVersion({ runtimeVersion: '22.23.0' }));

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-node-requirement-'));
try {
    fs.writeFileSync(path.join(tempDir, 'package.json'), JSON.stringify({
        name: 'sillytavern',
        engines: { node: '>= 22' },
    }), 'utf8');

    assert.deepStrictEqual(readSillyTavernNodeRequirement(tempDir), {
        major: 22,
        range: '>= 22',
        source: 'sillytavern',
    });
    assert.throws(
        () => assertNodeVersion({ stDir: tempDir, runtimeVersion: '20.19.5' }),
        /需要 Node\.js 22 或更高版本.*SillyTavern 声明为 >= 22/,
    );
    assert.doesNotThrow(() => assertNodeVersion({ stDir: tempDir, runtimeVersion: '22.0.0' }));

    fs.writeFileSync(path.join(tempDir, 'package.json'), JSON.stringify({
        name: 'sillytavern',
        engines: { node: 'lts/iron' },
    }), 'utf8');
    assert.throws(
        () => readSillyTavernNodeRequirement(tempDir),
        /无法识别 SillyTavern 的 Node\.js 版本要求/,
    );
} finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
}

const source = fs.readFileSync(installerPath, 'utf8');
const baselineCheck = source.indexOf('assertNodeVersion();');
const globalLock = source.indexOf('const installLock = await acquireGlobalInstallLock();');
const resolveTarget = source.indexOf('stDir = await resolveSillyTavernDir();');
const targetCheck = source.indexOf('assertNodeVersion({ stDir });');
const firstTargetMutation = Math.min(
    ...['enableServerPlugins(stDir);', 'setSillyTavernPort(stDir,', 'copyServerPlugin(pluginDir, stDir);']
        .map((needle) => source.indexOf(needle, targetCheck))
        .filter((index) => index >= 0),
);
assert.ok(baselineCheck >= 0 && baselineCheck < globalLock, 'baseline Node check must precede the global install lock');
assert.ok(globalLock < resolveTarget, 'global install lock must precede target resolution and acquisition');
assert.ok(resolveTarget < targetCheck, 'target requirement check must follow target resolution');
assert.ok(targetCheck < firstTargetMutation, 'all Node checks must precede target writes');

console.log(JSON.stringify({
    ok: true,
    checked: [
        'Node 18 rejected',
        'Node 19 rejected',
        'Node 20 accepted',
        'target engine requirement honored',
        'unknown target requirement fails closed',
        'preflight precedes target writes',
    ],
}, null, 2));
