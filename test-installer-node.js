const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { resolveNpmInvocation } = require('./scripts/npm-runtime');

const rootDir = __dirname;
const installerPath = path.join(rootDir, 'scripts', 'install-plugin.js');
const {
    DEFAULT_NPM_REGISTRY_MIRROR,
    INSTALLER_MINIMUM_NODE_MAJOR,
    assertNodeVersion,
    minimumNodeMajorFromRange,
    readSillyTavernNodeRequirement,
    runNpmInstallWithFallback,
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
    const fakeRuntime = path.join(tempDir, 'node-runtime');
    const fakeNode = path.join(fakeRuntime, 'node.exe');
    const fakeNpmCli = path.join(fakeRuntime, 'node_modules', 'npm', 'bin', 'npm-cli.js');
    fs.mkdirSync(path.dirname(fakeNpmCli), { recursive: true });
    fs.writeFileSync(fakeNode, 'fixture');
    fs.writeFileSync(fakeNpmCli, 'fixture');
    assert.deepStrictEqual(resolveNpmInvocation({
        platform: 'win32',
        execPath: fakeNode,
    }), {
        command: fakeNode,
        argsPrefix: [fakeNpmCli],
    });
    assert.deepStrictEqual(resolveNpmInvocation({
        platform: 'linux',
        execPath: '/usr/bin/node',
    }), {
        command: 'npm',
        argsPrefix: [],
    });
    assert.throws(() => resolveNpmInvocation({
        platform: 'win32',
        execPath: path.join(tempDir, 'missing-runtime', 'node.exe'),
    }), (error) => error?.code === 'NPM_CLI_NOT_FOUND' && /npm CLI/.test(error.message));

    if (process.platform === 'win32') {
        const invocation = resolveNpmInvocation();
        const probe = spawnSync(invocation.command, [...invocation.argsPrefix, '--version'], {
            encoding: 'utf8',
            windowsHide: true,
        });
        assert.strictEqual(probe.error, undefined, probe.error?.message);
        assert.strictEqual(probe.status, 0, probe.stderr || probe.error?.message);
        assert.match(probe.stdout.trim(), /^\d+\.\d+\.\d+$/);
    }

    const npmProject = path.join(tempDir, 'npm-project');
    fs.mkdirSync(npmProject, { recursive: true });
    fs.writeFileSync(path.join(npmProject, 'package.json'), JSON.stringify({
        name: 'npm-entry-regression',
        version: '1.0.0',
    }));
    fs.writeFileSync(path.join(npmProject, 'package-lock.json'), JSON.stringify({
        name: 'npm-entry-regression',
        version: '1.0.0',
        lockfileVersion: 3,
        packages: { '': { name: 'npm-entry-regression', version: '1.0.0' } },
    }));
    const npmCalls = [];
    let npmInstalled = false;
    const npmInstallResult = runNpmInstallWithFallback({
        directory: npmProject,
        rootDir: tempDir,
        env: {},
        logger: { log() {}, warn() {} },
        spawnImpl(command, args) {
            npmCalls.push({ command, args });
            if (args.includes('ls')) return { status: npmInstalled ? 0 : 1 };
            if (args.includes(`--registry=${DEFAULT_NPM_REGISTRY_MIRROR}`)) {
                npmInstalled = true;
                return { status: 0 };
            }
            return { status: 1 };
        },
    });
    assert.strictEqual(npmInstallResult.ok, true);
    assert.strictEqual(npmInstallResult.source, 'domestic-mirror');
    const npmInvocation = resolveNpmInvocation();
    assert.ok(npmCalls.some((call) => call.args.includes('ls')));
    for (const call of npmCalls) {
        assert.strictEqual(call.command, npmInvocation.command);
        assert.deepStrictEqual(call.args.slice(0, npmInvocation.argsPrefix.length), npmInvocation.argsPrefix);
    }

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
        'Windows npm uses the current Node distribution CLI',
        'missing Windows npm CLI fails closed',
        'real Windows npm entry probe succeeds',
        'npm source fallback and dependency verification share the safe entry',
    ],
}, null, 2));
