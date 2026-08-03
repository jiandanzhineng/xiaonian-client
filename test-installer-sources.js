#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const originalInstallerStateRoot = process.env.ST_IOT_INSTALLER_STATE_ROOT;
const testHome = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-installer-home-'));
const testInstallerStateRoot = path.join(testHome, 'installer-state');
const cleanupTestHome = () => {
    try { fs.rmSync(testHome, { recursive: true, force: true }); } catch (_) {}
};
process.env.ST_IOT_INSTALLER_STATE_ROOT = testInstallerStateRoot;
process.once('exit', cleanupTestHome);
const {
    DEFAULT_ELECTRON_MIRROR,
    DEFAULT_NPM_REGISTRY_MIRROR,
    acquireInstallLock,
    acquireInstallerLease,
    captureProcessIdentity,
    installLockOwnerIsAlive,
    installerTransactionsRoot,
    inspectGlobalInstallLock,
    probeActiveInstallerLease,
    aggregateInstallErrors,
    controlPanelDependenciesReady,
    deployServerPlugin,
    assertSillyTavernManagedPathsSafe,
    createManagedInstallTransaction,
    electronPackageSpec,
    electronRuntimeReady,
    finalizeRecoveredInstallTransactions,
    fsyncPath,
    npmInstallEnvironment,
    npmSourcePlan,
    interruptedInstallTransactions,
    recoverInterruptedInstallTransactions,
    replaceTopLevelScalar,
    resolveNpmInvocation,
    runNpmInstallWithFallback,
    shouldReuseDependencies,
    strictRuntimeEnvironment,
    validateInstallerSourceUrl,
    verifyPluginRuntime,
    writeInstallState,
} = require('./scripts/install-plugin');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-installer-sources-'));

function createProject(name) {
    const directory = path.join(tempDir, name);
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'package.json'), JSON.stringify({ name, version: '1.0.0' }));
    fs.writeFileSync(path.join(directory, 'package-lock.json'), JSON.stringify({
        name,
        version: '1.0.0',
        lockfileVersion: 3,
        requires: true,
        packages: { '': { name, version: '1.0.0' } },
    }));
    return directory;
}

function silentLogger() {
    return { log() {}, warn() {} };
}

try {
    const durableStateRoot = path.join(testHome, 'durable-installer-state');
    const previousStateRoot = process.env.ST_IOT_INSTALLER_STATE_ROOT;
    const durableSyncCalls = [];
    process.env.ST_IOT_INSTALLER_STATE_ROOT = durableStateRoot;
    try {
        const durableTransactionsRoot = installerTransactionsRoot({
            syncPath(target) { durableSyncCalls.push(path.resolve(target)); },
        });
        assert.deepStrictEqual(durableSyncCalls, [
            path.resolve(durableStateRoot),
            path.resolve(testHome),
            path.resolve(durableTransactionsRoot),
            path.resolve(durableStateRoot),
        ]);
        const existingSyncCalls = [];
        installerTransactionsRoot({
            syncPath(target) { existingSyncCalls.push(path.resolve(target)); },
        });
        assert.deepStrictEqual(existingSyncCalls, [
            path.resolve(durableTransactionsRoot),
            path.resolve(durableStateRoot),
        ]);
    } finally {
        process.env.ST_IOT_INSTALLER_STATE_ROOT = previousStateRoot;
        fs.rmSync(durableStateRoot, { recursive: true, force: true });
    }

    const fsyncOpenFlags = [];
    assert.strictEqual(fsyncPath('/virtual/windows-directory', {
        platform: 'win32',
        openSync(_target, flags) { fsyncOpenFlags.push(flags); return 41; },
        fsyncSync(descriptor) { assert.strictEqual(descriptor, 41); },
        closeSync(descriptor) { assert.strictEqual(descriptor, 41); },
    }), true);
    assert.strictEqual(fsyncPath('/virtual/posix-directory', {
        platform: 'linux',
        openSync(_target, flags) { fsyncOpenFlags.push(flags); return 42; },
        fsyncSync(descriptor) { assert.strictEqual(descriptor, 42); },
        closeSync(descriptor) { assert.strictEqual(descriptor, 42); },
    }), true);
    assert.deepStrictEqual(fsyncOpenFlags, ['r+', 'r']);
    for (const code of ['EINVAL', 'ENOTSUP', 'EPERM', 'EISDIR']) {
        let descriptorClosed = false;
        assert.throws(() => fsyncPath(`/virtual/failing-directory-${code}`, {
            platform: 'win32',
            openSync(_target, flags) { assert.strictEqual(flags, 'r+'); return 43; },
            fsyncSync() { throw Object.assign(new Error(`injected ${code}`), { code }); },
            closeSync(descriptor) { assert.strictEqual(descriptor, 43); descriptorClosed = true; },
        }), (error) => {
            assert.strictEqual(error.code, 'INSTALL_DURABILITY_UNAVAILABLE');
            assert.strictEqual(Array.from(error.errors || []).some((cause) => cause.code === code), true);
            return true;
        });
        assert.strictEqual(descriptorClosed, true);
    }

    assert.strictEqual(shouldReuseDependencies(true, { env: {} }), true);
    assert.strictEqual(shouldReuseDependencies(true, { env: { ST_IOT_REQUIRE_OFFLINE: '1' } }), false);
    assert.strictEqual(shouldReuseDependencies(true, { force: true, env: {} }), false);
    assert.strictEqual(shouldReuseDependencies(false, { env: {} }), false);
    assert.strictEqual(validateInstallerSourceUrl('https://registry.example.com/'), 'https://registry.example.com');
    assert.strictEqual(validateInstallerSourceUrl('http://127.0.0.1:4873/'), 'http://127.0.0.1:4873');
    assert.throws(() => validateInstallerSourceUrl('http://registry.example.com/'), /必须使用 HTTPS/);
    assert.throws(() => validateInstallerSourceUrl('https://token@registry.example.com/'), /账号或密码/);
    assert.throws(() => validateInstallerSourceUrl('https://registry.example.com/?token=secret'), /查询参数或片段/);
    const nestedConfig = 'profile:\n  port: 9999\n  enableServerPlugins: false\n';
    const withServerPlugins = replaceTopLevelScalar(nestedConfig, 'enableServerPlugins', 'true');
    const withPort = replaceTopLevelScalar(withServerPlugins, 'port', '8001');
    assert.match(withPort, /profile:\n  port: 9999\n  enableServerPlugins: false/);
    assert.match(withPort, /^enableServerPlugins: true$/m);
    assert.match(withPort, /^port: 8001$/m);
    assert.throws(
        () => replaceTopLevelScalar('port: 8001\nport: 8002\n', 'port', '8001'),
        /多个顶层 port/,
    );

    const defaultPlan = npmSourcePlan({ rootDir: tempDir, env: {} });
    assert.deepStrictEqual(defaultPlan.map((attempt) => attempt.id), ['current-config', 'domestic-mirror']);
    assert.ok(defaultPlan[1].args.includes(`--registry=${DEFAULT_NPM_REGISTRY_MIRROR}`));
    assert.strictEqual(defaultPlan[1].env.ELECTRON_MIRROR, undefined);

    const offlineCache = path.join(tempDir, 'offline', 'npm-cache');
    const electronCache = path.join(tempDir, 'offline', 'electron-cache');
    fs.mkdirSync(path.join(offlineCache, '_cacache'), { recursive: true });
    fs.mkdirSync(electronCache, { recursive: true });
    const offlinePlan = npmSourcePlan({ rootDir: tempDir, env: {} });
    assert.strictEqual(offlinePlan[0].id, 'offline-cache');
    assert.ok(offlinePlan[0].args.includes('--offline'));

    const electronProject = createProject('electron-project');
    const electronManifest = JSON.parse(fs.readFileSync(path.join(electronProject, 'package.json'), 'utf8'));
    electronManifest.devDependencies = { electron: '39.0.0' };
    fs.writeFileSync(path.join(electronProject, 'package.json'), JSON.stringify(electronManifest));
    const electronLock = JSON.parse(fs.readFileSync(path.join(electronProject, 'package-lock.json'), 'utf8'));
    electronLock.packages['node_modules/electron'] = { version: '39.0.0' };
    fs.writeFileSync(path.join(electronProject, 'package-lock.json'), JSON.stringify(electronLock));
    fs.rmSync(electronCache, { recursive: true, force: true });
    assert.notStrictEqual(npmSourcePlan({ directory: electronProject, rootDir: tempDir, env: {} })[0].id, 'offline-cache');
    fs.mkdirSync(electronCache, { recursive: true });
    assert.notStrictEqual(npmSourcePlan({ directory: electronProject, rootDir: tempDir, env: {} })[0].id, 'offline-cache', 'empty Electron cache must not claim offline readiness');
    const electronSpec = electronPackageSpec(electronProject);
    assert.strictEqual(electronSpec.version, '39.0.0');
    assert.strictEqual(electronSpec.archive, `electron-v39.0.0-${process.platform}-${process.arch}.zip`);
    assert.strictEqual(electronSpec.downloadUrl, `https://github.com/electron/electron/releases/download/v39.0.0/${electronSpec.archive}`);
    assert.match(electronSpec.cacheDirectory, /^[a-f0-9]{64}$/);
    const wrongElectronDir = path.join(electronCache, 'cache-key');
    fs.mkdirSync(wrongElectronDir, { recursive: true });
    fs.writeFileSync(path.join(wrongElectronDir, electronSpec.archive), 'wrong layout');
    assert.notStrictEqual(npmSourcePlan({ directory: electronProject, rootDir: tempDir, env: {} })[0].id, 'offline-cache', 'recursive filename match must not impersonate Electron cache layout');
    const cachedElectronDir = path.join(electronCache, electronSpec.cacheDirectory);
    fs.mkdirSync(cachedElectronDir, { recursive: true });
    fs.writeFileSync(path.join(cachedElectronDir, electronSpec.archive), 'cached archive');
    const electronOfflinePlan = npmSourcePlan({ directory: electronProject, rootDir: tempDir, env: {} });
    assert.strictEqual(electronOfflinePlan[0].id, 'offline-cache');
    assert.strictEqual(electronOfflinePlan[0].env.electron_config_cache, electronCache);
    assert.strictEqual(electronOfflinePlan[0].env.ELECTRON_MIRROR, '');

    const strictElectronPlan = npmSourcePlan({
        directory: electronProject,
        rootDir: tempDir,
        env: { ST_IOT_REQUIRE_OFFLINE: '1' },
    });
    assert.deepStrictEqual(strictElectronPlan.map((attempt) => attempt.id), ['offline-cache']);
    const strictEnvironment = npmInstallEnvironment({
        PATH: process.env.PATH,
        ELECTRON_CUSTOM_DIR: 'hostile-dir',
        ELECTRON_CUSTOM_FILENAME: 'hostile.zip',
        ELECTRON_CUSTOM_VERSION: '0.0.0',
        ELECTRON_RUN_AS_NODE: '1',
        npm_config_electron_custom_dir: 'hostile-npm-dir',
        npm_config_platform: 'win32',
        npm_config_arch: 'x64',
        force_no_cache: 'true',
    }, {
        electron_config_cache: electronCache,
        npm_config_offline: 'true',
    }, { strict: true });
    assert.strictEqual(strictEnvironment.PATH, process.env.PATH);
    assert.strictEqual(strictEnvironment.electron_config_cache, electronCache);
    assert.strictEqual(strictEnvironment.npm_config_offline, 'true');
    for (const key of ['ELECTRON_CUSTOM_DIR', 'ELECTRON_CUSTOM_FILENAME', 'ELECTRON_CUSTOM_VERSION', 'ELECTRON_RUN_AS_NODE', 'npm_config_electron_custom_dir', 'npm_config_platform', 'npm_config_arch', 'force_no_cache']) {
        assert.strictEqual(strictEnvironment[key], undefined, `${key} must not influence strict offline Electron consumption`);
    }
    const isolatedEnvironment = strictRuntimeEnvironment({
        PATH: process.env.PATH,
        HOME: tempDir,
        NODE_OPTIONS: '--require=/tmp/hostile.js',
        HTTP_PROXY: 'http://127.0.0.1:9',
        npm_config_script_shell: '/tmp/hostile-shell',
        npm_package_config_electron_custom_dir: 'hostile-package-config',
    });
    assert.strictEqual(isolatedEnvironment.PATH, process.env.PATH);
    assert.strictEqual(isolatedEnvironment.HOME, tempDir);
    for (const key of ['NODE_OPTIONS', 'HTTP_PROXY', 'npm_config_script_shell', 'npm_package_config_electron_custom_dir']) {
        assert.strictEqual(isolatedEnvironment[key], undefined, `${key} must be removed from a strict runtime`);
    }
    assert.ok(isolatedEnvironment.npm_config_userconfig);
    assert.ok(isolatedEnvironment.npm_config_globalconfig);
    assert.notStrictEqual(isolatedEnvironment.npm_config_userconfig, isolatedEnvironment.npm_config_globalconfig);
    assert.strictEqual(fs.readFileSync(isolatedEnvironment.npm_config_userconfig, 'utf8'), '');
    assert.strictEqual(fs.readFileSync(isolatedEnvironment.npm_config_globalconfig, 'utf8'), '');
    assert.throws(() => npmSourcePlan({
        directory: electronProject,
        rootDir: path.join(tempDir, 'no-offline'),
        env: { ST_IOT_REQUIRE_OFFLINE: '1' },
    }), /缺少可用 npm cache|缺少 Electron/);

    const electronDir = path.join(electronProject, 'node_modules', 'electron');
    fs.mkdirSync(path.join(electronDir, 'dist', 'Electron.app', 'Contents', 'MacOS'), { recursive: true });
    fs.writeFileSync(path.join(electronDir, 'package.json'), JSON.stringify({ version: '39.0.0' }));
    fs.writeFileSync(path.join(electronDir, 'path.txt'), 'Electron.app/Contents/MacOS/Electron\n');
    assert.strictEqual(electronRuntimeReady(electronProject), false);
    const electronExecutable = path.join(electronDir, 'dist', 'Electron.app', 'Contents', 'MacOS', 'Electron');
    fs.writeFileSync(electronExecutable, 'fixture', { mode: 0o755 });
    const matchingElectronVersion = () => ({ status: 0, stdout: 'v39.0.0\n' });
    assert.strictEqual(electronRuntimeReady(electronProject, { spawnImpl: matchingElectronVersion }), true);
    assert.strictEqual(electronRuntimeReady(electronProject, { spawnImpl: () => ({ status: 0, stdout: 'v38.0.0\n' }) }), false);
    const originalElectronLockBody = fs.readFileSync(path.join(electronProject, 'package-lock.json'), 'utf8');
    const newerElectronLock = JSON.parse(originalElectronLockBody);
    newerElectronLock.packages['node_modules/electron'].version = '39.8.10';
    fs.writeFileSync(path.join(electronProject, 'package-lock.json'), JSON.stringify(newerElectronLock));
    assert.strictEqual(
        electronRuntimeReady(electronProject, { spawnImpl: matchingElectronVersion }),
        false,
        'an installed legacy Electron must not satisfy the current source lock',
    );
    fs.writeFileSync(path.join(electronProject, 'package-lock.json'), originalElectronLockBody);
    if (process.platform !== 'win32') {
        fs.chmodSync(electronExecutable, 0o644);
        assert.strictEqual(electronRuntimeReady(electronProject, { spawnImpl: matchingElectronVersion }), false, 'non-executable Electron runtime must fail closed');
        fs.chmodSync(electronExecutable, 0o755);

        const externalExecutable = path.join(tempDir, 'outside-electron');
        fs.writeFileSync(externalExecutable, 'fixture', { mode: 0o755 });
        fs.symlinkSync(externalExecutable, path.join(electronDir, 'dist', 'escape'));
        fs.writeFileSync(path.join(electronDir, 'path.txt'), 'escape');
        assert.strictEqual(electronRuntimeReady(electronProject, { spawnImpl: matchingElectronVersion }), false, 'Electron symlink escape must fail closed');
    }
    fs.writeFileSync(path.join(electronDir, 'path.txt'), '../outside');
    assert.strictEqual(electronRuntimeReady(electronProject), false, 'Electron path traversal must fail closed');

    const customElectronPlan = npmSourcePlan({
        directory: electronProject,
        rootDir: path.join(tempDir, 'no-offline'),
        env: { ST_IOT_ELECTRON_MIRROR: 'https://electron.example.com/releases/' },
    });
    assert.strictEqual(customElectronPlan.find((attempt) => attempt.id === 'current-config').env.ELECTRON_MIRROR, 'https://electron.example.com/releases/');
    assert.strictEqual(customElectronPlan.find((attempt) => attempt.id === 'domestic-mirror').env.ELECTRON_MIRROR, 'https://electron.example.com/releases/');

    const sameRegistryPlan = npmSourcePlan({
        directory: electronProject,
        rootDir: path.join(tempDir, 'no-offline'),
        env: { ST_IOT_NPM_REGISTRIES: DEFAULT_NPM_REGISTRY_MIRROR },
    });
    assert.ok(sameRegistryPlan.find((attempt) => attempt.id === 'domestic-mirror'), 'Electron mirror fallback must remain when npm registry already uses npmmirror');
    assert.strictEqual(sameRegistryPlan.find((attempt) => attempt.id === 'domestic-mirror').env.ELECTRON_MIRROR, DEFAULT_ELECTRON_MIRROR);

    assert.throws(() => npmSourcePlan({
        rootDir: path.join(tempDir, 'no-offline'),
        env: { ST_IOT_NPM_REGISTRIES: 'http://packages.example.com' },
    }), /必须使用 HTTPS/);

    const fallbackProject = createProject('fallback-project');
    const fallbackCalls = [];
    let fallbackInstalled = false;
    const fallbackEnv = { HOME: tempDir };
    const fallbackResult = runNpmInstallWithFallback({
        directory: fallbackProject,
        rootDir: path.join(tempDir, 'no-offline'),
        env: fallbackEnv,
        logger: silentLogger(),
        spawnImpl(command, args, options) {
            fallbackCalls.push({ command, args, env: options.env });
            if (args.includes('ls')) return { status: fallbackInstalled ? 0 : 1 };
            if (args.includes(`--registry=${DEFAULT_NPM_REGISTRY_MIRROR}`)) {
                fallbackInstalled = true;
                return { status: 0 };
            }
            return { status: 1 };
        },
    });
    assert.strictEqual(fallbackResult.ok, true);
    assert.strictEqual(fallbackResult.source, 'domestic-mirror');
    assert.strictEqual(fallbackResult.failures.length, 1);
    const expectedNpmInvocation = resolveNpmInvocation();
    for (const call of fallbackCalls) {
        assert.strictEqual(call.command, expectedNpmInvocation.command);
        assert.deepStrictEqual(
            call.args.slice(0, expectedNpmInvocation.argsPrefix.length),
            expectedNpmInvocation.argsPrefix,
        );
    }
    const mirrorCall = fallbackCalls.find((call) => call.args.includes(`--registry=${DEFAULT_NPM_REGISTRY_MIRROR}`));
    assert.ok(mirrorCall);
    assert.strictEqual(mirrorCall.env.ELECTRON_MIRROR, undefined, 'non-Electron packages must not receive Electron-specific mirror state');
    assert.strictEqual(fallbackEnv.PUPPETEER_SKIP_DOWNLOAD, undefined, 'fallback must not mutate the caller environment');

    const offlineProject = createProject('offline-project');
    let offlineInstalled = false;
    const offlineCalls = [];
    const offlineResult = runNpmInstallWithFallback({
        directory: offlineProject,
        rootDir: tempDir,
        env: {},
        logger: silentLogger(),
        spawnImpl(_command, args) {
            offlineCalls.push(args);
            if (args.includes('ls')) return { status: offlineInstalled ? 0 : 1 };
            offlineInstalled = true;
            return { status: 0 };
        },
    });
    assert.strictEqual(offlineResult.source, 'offline-cache');
    assert.ok(offlineCalls[0].includes('--offline'));

    const falseGreenProject = createProject('false-green-project');
    const falseGreen = runNpmInstallWithFallback({
        directory: falseGreenProject,
        rootDir: path.join(tempDir, 'no-offline'),
        env: { ST_IOT_DISABLE_MIRRORS: '1' },
        logger: silentLogger(),
        spawnImpl(_command, args) {
            return { status: args.includes('ls') ? 1 : 0 };
        },
    });
    assert.strictEqual(falseGreen.ok, false, 'npm exit 0 must not pass when the dependency tree is incomplete');
    assert.deepStrictEqual(falseGreen.failures.map((failure) => failure.source), ['current-config']);

    const productionProject = createProject('production-project');
    let productionInstalled = false;
    const productionCalls = [];
    const productionResult = runNpmInstallWithFallback({
        directory: productionProject,
        rootDir: path.join(tempDir, 'no-offline'),
        env: { ST_IOT_DISABLE_MIRRORS: '1' },
        omitDev: true,
        logger: silentLogger(),
        spawnImpl(_command, args) {
            productionCalls.push(args);
            if (args.includes('ls')) return { status: productionInstalled ? 0 : 1 };
            productionInstalled = true;
            return { status: 0 };
        },
    });
    assert.strictEqual(productionResult.ok, true);
    assert.ok(productionCalls[0].includes('--omit=dev'), 'runtime dependency install must omit development packages');
    assert.ok(productionCalls.at(-1).includes('--omit=dev'), 'runtime dependency verification must omit development packages');

    const controlReadyDir = path.join(tempDir, 'control-ready');
    const electronLauncher = process.platform === 'win32' ? 'electron.cmd' : 'electron';
    for (const relative of [
        `node_modules/.bin/${electronLauncher}`,
        'backend/node_modules/express/package.json',
        'frontend/node_modules/vite/package.json',
    ]) {
        const target = path.join(controlReadyDir, relative);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, relative.endsWith('.json') ? '{}' : 'electron');
    }
    const readyChecks = [];
    assert.strictEqual(controlPanelDependenciesReady(controlReadyDir, {
        electronReadyImpl: () => true,
        dependencyTreeReadyImpl(directory, options = {}) {
            readyChecks.push({ directory, options });
            return true;
        },
    }), true);
    assert.deepStrictEqual(readyChecks, [
        { directory: controlReadyDir, options: { omitDev: true } },
        { directory: path.join(controlReadyDir, 'backend'), options: { omitDev: true } },
        { directory: path.join(controlReadyDir, 'frontend'), options: {} },
    ]);

    const rollbackProject = createProject('rollback-project');
    fs.mkdirSync(path.join(rollbackProject, 'node_modules', 'legacy'), { recursive: true });
    fs.writeFileSync(path.join(rollbackProject, 'node_modules', 'legacy', 'marker'), 'keep');
    const rolledBack = runNpmInstallWithFallback({
        directory: rollbackProject,
        rootDir: path.join(tempDir, 'no-offline'),
        env: { ST_IOT_DISABLE_MIRRORS: '1' },
        logger: silentLogger(),
        spawnImpl(_command, args) {
            if (!args.includes('ls')) {
                fs.mkdirSync(path.join(rollbackProject, 'node_modules', 'partial'), { recursive: true });
                fs.writeFileSync(path.join(rollbackProject, 'node_modules', 'partial', 'marker'), 'partial');
            }
            return { status: 1 };
        },
    });
    assert.strictEqual(rolledBack.ok, false);
    assert.strictEqual(fs.readFileSync(path.join(rollbackProject, 'node_modules', 'legacy', 'marker'), 'utf8'), 'keep');
    assert.strictEqual(fs.existsSync(path.join(rollbackProject, 'node_modules', 'partial')), false);
    assert.strictEqual(fs.existsSync(path.join(rollbackProject, '.node_modules.st-iot-backup')), false);

    const pluginRollbackStDir = path.join(tempDir, 'plugin-rollback-sillytavern');
    const pluginRollbackDir = path.join(pluginRollbackStDir, 'plugins', 'st-iot-bridge');
    fs.mkdirSync(path.join(pluginRollbackDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(pluginRollbackDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(pluginRollbackDir, 'index.js'), 'old plugin');
    fs.writeFileSync(path.join(pluginRollbackDir, 'src', 'old.js'), 'old source');
    fs.writeFileSync(path.join(pluginRollbackDir, '.env'), 'IOT_ENABLED=true\n');
    fs.writeFileSync(path.join(pluginRollbackDir, 'logs', 'audit.log'), 'preserved audit\n');
    assert.throws(() => deployServerPlugin(pluginRollbackDir, {
        stDir: pluginRollbackStDir,
        installImpl() { throw new Error('injected dependency failure'); },
    }), /injected dependency failure/);
    assert.strictEqual(fs.readFileSync(path.join(pluginRollbackDir, 'index.js'), 'utf8'), 'old plugin');
    assert.strictEqual(fs.readFileSync(path.join(pluginRollbackDir, 'src', 'old.js'), 'utf8'), 'old source');
    assert.strictEqual(fs.readFileSync(path.join(pluginRollbackDir, '.env'), 'utf8'), 'IOT_ENABLED=true\n');
    assert.strictEqual(fs.readFileSync(path.join(pluginRollbackDir, 'logs', 'audit.log'), 'utf8'), 'preserved audit\n');

    const unsafeSillyTavern = path.join(tempDir, 'unsafe-sillytavern');
    const outsidePlugin = path.join(tempDir, 'outside-plugin');
    fs.mkdirSync(path.join(unsafeSillyTavern, 'default'), { recursive: true });
    fs.mkdirSync(path.join(unsafeSillyTavern, 'public'), { recursive: true });
    fs.mkdirSync(path.join(unsafeSillyTavern, 'plugins'), { recursive: true });
    fs.mkdirSync(outsidePlugin, { recursive: true });
    fs.writeFileSync(path.join(unsafeSillyTavern, 'default', 'config.yaml'), 'enableServerPlugins: false\n');
    fs.writeFileSync(path.join(outsidePlugin, 'sentinel'), 'outside must remain unchanged');
    fs.symlinkSync(outsidePlugin, path.join(unsafeSillyTavern, 'plugins', 'st-iot-bridge'));
    assert.throws(
        () => assertSillyTavernManagedPathsSafe(unsafeSillyTavern),
        /不能包含符号链接/,
    );
    assert.strictEqual(fs.readFileSync(path.join(outsidePlugin, 'sentinel'), 'utf8'), 'outside must remain unchanged');
    assert.strictEqual(fs.existsSync(path.join(outsidePlugin, 'index.js')), false);
    const brokenLink = path.join(unsafeSillyTavern, 'public', 'scripts');
    fs.symlinkSync(path.join(tempDir, 'missing-target'), brokenLink);
    assert.throws(
        () => assertSillyTavernManagedPathsSafe(unsafeSillyTavern),
        /不能包含符号链接/,
    );
    fs.unlinkSync(brokenLink);
    fs.unlinkSync(path.join(unsafeSillyTavern, 'plugins', 'st-iot-bridge'));

    const managedPluginDir = path.join(unsafeSillyTavern, 'plugins', 'st-iot-bridge');
    const outsideFile = path.join(outsidePlugin, 'outside-index.js');
    fs.mkdirSync(managedPluginDir, { recursive: true });
    fs.writeFileSync(outsideFile, 'outside file must remain unchanged\n');
    fs.symlinkSync(outsideFile, path.join(managedPluginDir, 'index.js'));
    assert.throws(
        () => deployServerPlugin(managedPluginDir, { stDir: unsafeSillyTavern, installImpl() {} }),
        /不能包含符号链接/,
    );
    assert.strictEqual(fs.readFileSync(outsideFile, 'utf8'), 'outside file must remain unchanged\n');

    fs.unlinkSync(path.join(managedPluginDir, 'index.js'));
    fs.linkSync(outsideFile, path.join(managedPluginDir, 'index.js'));
    deployServerPlugin(managedPluginDir, { stDir: unsafeSillyTavern, installImpl() {} });
    assert.strictEqual(fs.readFileSync(outsideFile, 'utf8'), 'outside file must remain unchanged\n');
    assert.strictEqual(
        fs.readFileSync(path.join(managedPluginDir, 'index.js'), 'utf8'),
        fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8'),
    );

    const transactionalSillyTavern = path.join(tempDir, 'transactional-sillytavern');
    fs.mkdirSync(path.join(transactionalSillyTavern, 'default'), { recursive: true });
    fs.mkdirSync(path.join(transactionalSillyTavern, 'public'), { recursive: true });
    fs.writeFileSync(path.join(transactionalSillyTavern, 'default', 'config.yaml'), 'enableServerPlugins: false\n');
    fs.writeFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'enableServerPlugins: false\n');

    const symlinkUpgradeSillyTavern = path.join(tempDir, 'symlink-upgrade-sillytavern');
    const symlinkUpgradePlugin = path.join(symlinkUpgradeSillyTavern, 'plugins', 'st-iot-bridge');
    const symlinkBin = path.join(symlinkUpgradePlugin, 'node_modules', '.bin');
    const symlinkCli = path.join(symlinkUpgradePlugin, 'node_modules', 'mime', 'cli.js');
    fs.mkdirSync(path.join(symlinkUpgradeSillyTavern, 'default'), { recursive: true });
    fs.mkdirSync(path.join(symlinkUpgradeSillyTavern, 'public'), { recursive: true });
    fs.mkdirSync(symlinkBin, { recursive: true });
    fs.mkdirSync(path.dirname(symlinkCli), { recursive: true });
    fs.writeFileSync(path.join(symlinkUpgradeSillyTavern, 'default', 'config.yaml'), 'enableServerPlugins: false\n');
    fs.writeFileSync(path.join(symlinkUpgradeSillyTavern, 'config.yaml'), 'enableServerPlugins: false\n');
    fs.writeFileSync(path.join(symlinkUpgradePlugin, 'index.js'), 'existing plugin\n');
    fs.writeFileSync(symlinkCli, 'existing cli\n');
    fs.symlinkSync('../mime/cli.js', path.join(symlinkBin, 'mime'));

    const symlinkTransaction = createManagedInstallTransaction(symlinkUpgradeSillyTavern);
    const symlinkManifest = JSON.parse(fs.readFileSync(path.join(symlinkTransaction.backupRoot, 'transaction.json'), 'utf8'));
    const pluginBackupEntry = symlinkManifest.targets.find((entry) => (
        path.resolve(entry.target) === path.resolve(symlinkUpgradePlugin)
    ));
    assert.ok(pluginBackupEntry, 'transaction must back up the existing plugin directory');
    const backupLink = path.join(symlinkTransaction.backupRoot, String(pluginBackupEntry.index), 'node_modules', '.bin', 'mime');
    const backupLinkTarget = fs.readlinkSync(backupLink);
    assert.strictEqual(path.isAbsolute(backupLinkTarget), false, 'recovery backup must preserve npm relative links');
    assert.strictEqual(
        path.resolve(path.dirname(backupLink), backupLinkTarget),
        path.resolve(symlinkTransaction.backupRoot, String(pluginBackupEntry.index), 'node_modules', 'mime', 'cli.js'),
    );
    fs.writeFileSync(path.join(symlinkUpgradePlugin, 'index.js'), 'corrupted plugin\n');
    fs.unlinkSync(path.join(symlinkBin, 'mime'));
    symlinkTransaction.rollback();
    assert.strictEqual(fs.readFileSync(path.join(symlinkUpgradePlugin, 'index.js'), 'utf8'), 'existing plugin\n');
    const restoredLinkTarget = fs.readlinkSync(path.join(symlinkBin, 'mime'));
    assert.strictEqual(path.isAbsolute(restoredLinkTarget), false, 'rollback must restore npm relative links');
    assert.strictEqual(path.resolve(symlinkBin, restoredLinkTarget), symlinkCli);

    fs.unlinkSync(path.join(symlinkBin, 'mime'));
    const outsideRecoveryTarget = path.join(tempDir, 'outside-recovery-target.js');
    fs.writeFileSync(outsideRecoveryTarget, 'outside\n');
    fs.symlinkSync(outsideRecoveryTarget, path.join(symlinkBin, 'escape'));
    const transactionDirectoriesBeforeEscape = fs.readdirSync(installerTransactionsRoot())
        .filter((entry) => entry.startsWith('transaction-'))
        .sort();
    assert.throws(
        () => createManagedInstallTransaction(symlinkUpgradeSillyTavern),
        /不能包含绝对或空符号链接|超出备份树/,
    );
    assert.deepStrictEqual(
        fs.readdirSync(installerTransactionsRoot()).filter((entry) => entry.startsWith('transaction-')).sort(),
        transactionDirectoriesBeforeEscape,
        'transaction preparation failure must not leave an orphan directory',
    );

    let transactionParentSync = '';
    const transaction = createManagedInstallTransaction(transactionalSillyTavern, {
        syncTransactionParent(target) {
            transactionParentSync = path.resolve(target);
            const manifests = fs.readdirSync(target)
                .filter((entry) => entry.startsWith('transaction-'))
                .map((entry) => path.join(target, entry, 'transaction.json'));
            assert.strictEqual(manifests.some((manifest) => fs.existsSync(manifest)), true);
        },
    });
    assert.strictEqual(transactionParentSync, path.resolve(testInstallerStateRoot, 'transactions'));
    assert.match(
        JSON.parse(fs.readFileSync(path.join(transaction.backupRoot, 'transaction.json'), 'utf8')).processIdentity || '',
        /^(?:linux-proc-start|posix-ps-lstart|windows-cim-creation):/,
        'new transaction manifests must persist the process birth identity',
    );
    fs.writeFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'corrupted\n');
    fs.mkdirSync(path.join(transactionalSillyTavern, 'plugins', 'st-iot-bridge'), { recursive: true });
    fs.writeFileSync(path.join(transactionalSillyTavern, 'plugins', 'st-iot-bridge', 'partial'), 'partial');
    transaction.rollback();
    assert.strictEqual(fs.readFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'utf8'), 'enableServerPlugins: false\n');
    assert.strictEqual(fs.existsSync(path.join(transactionalSillyTavern, 'plugins', 'st-iot-bridge')), false);
    const firstRecoveryPath = path.join(tempDir, 'recovery-a');
    const secondRecoveryPath = path.join(tempDir, 'recovery-b');
    const metadataError = Object.assign(new Error('recoverable failure'), {
        code: 'INSTALL_RECOVERY_INCOMPLETE',
        recoveryPath: firstRecoveryPath,
    });
    const nestedMetadataError = aggregateInstallErrors(
        [metadataError],
        'nested recovery failure',
        { recoveryPaths: [secondRecoveryPath] },
    );
    const combinedMetadataError = aggregateInstallErrors(
        [nestedMetadataError, new Error('state write failed')],
        'combined recovery failure',
    );
    assert.strictEqual(combinedMetadataError.code, 'INSTALL_RECOVERY_INCOMPLETE');
    assert.strictEqual(combinedMetadataError.recoveryPath, secondRecoveryPath);
    assert.deepStrictEqual(combinedMetadataError.recoveryPaths, [secondRecoveryPath, firstRecoveryPath]);
    const firstLock = acquireInstallLock(transactionalSillyTavern);
    assert.throws(() => acquireInstallLock(transactionalSillyTavern), /另一个安装任务仍在运行/);
    const childLockAttempt = spawnSync(process.execPath, ['-e', [
        `const { acquireInstallLock } = require(${JSON.stringify(path.join(__dirname, 'scripts', 'install-plugin.js'))});`,
        `try { acquireInstallLock(${JSON.stringify(transactionalSillyTavern)}); process.exit(0); }`,
        `catch (error) { console.error(error.message); process.exit(23); }`,
    ].join('\n')], { encoding: 'utf8' });
    assert.strictEqual(childLockAttempt.status, 23);
    assert.match(childLockAttempt.stderr, /另一个安装任务仍在运行/);
    firstLock.release();

    const staleLockPath = path.join(transactionalSillyTavern, '.st-iot-bridge-install.lock');
    fs.writeFileSync(staleLockPath, `${JSON.stringify({ pid: 2147483647, token: 'stale' })}\n`);
    fs.mkdirSync(`${staleLockPath}.recovery`);
    assert.throws(
        () => acquireInstallLock(transactionalSillyTavern),
        /另一个安装任务正在核对异常中断状态/,
    );
    assert.strictEqual(JSON.parse(fs.readFileSync(staleLockPath, 'utf8')).token, 'stale');
    fs.rmSync(`${staleLockPath}.recovery`, { recursive: true });
    const secondLock = acquireInstallLock(transactionalSillyTavern);
    secondLock.release();
    assert.strictEqual(fs.existsSync(path.join(transactionalSillyTavern, '.st-iot-bridge-install.lock')), false);

    const currentProcessIdentity = captureProcessIdentity(process.pid);
    assert.match(currentProcessIdentity || '', /^(?:linux-proc-start|posix-ps-lstart|windows-cim-creation):/);
    const reusedPidIdentity = process.platform === 'linux'
        ? 'linux-proc-start:1'
        : process.platform === 'win32'
            ? 'windows-cim-creation:1'
            : 'posix-ps-lstart:Thu Jan  1 00:00:00 1970';
    assert.notStrictEqual(reusedPidIdentity, currentProcessIdentity);
    assert.strictEqual(installLockOwnerIsAlive({
        pid: process.pid,
        processIdentity: currentProcessIdentity,
    }), true);
    assert.strictEqual(installLockOwnerIsAlive({
        pid: process.pid,
        processIdentity: `mismatched-${currentProcessIdentity}`,
    }), false, 'a reused live PID must not inherit a lock from another process birth');
    assert.strictEqual(installLockOwnerIsAlive({ pid: process.pid }), true, 'legacy PID-only locks must fail closed');

    fs.writeFileSync(staleLockPath, `${JSON.stringify({
        pid: process.pid,
        processIdentity: `mismatched-${currentProcessIdentity}`,
        token: 'pid-reuse-lock',
    })}\n`, { mode: 0o600 });
    const pidReuseLock = acquireInstallLock(transactionalSillyTavern);
    pidReuseLock.release();

    fs.writeFileSync(staleLockPath, `${JSON.stringify({ pid: 2147483647, token: 'stale-after-pid-reuse' })}\n`, { mode: 0o600 });
    fs.mkdirSync(`${staleLockPath}.recovery`, { mode: 0o700 });
    fs.writeFileSync(path.join(`${staleLockPath}.recovery`, 'owner.json'), `${JSON.stringify({
        pid: process.pid,
        processIdentity: `mismatched-${currentProcessIdentity}`,
        token: 'reused-recovery-owner',
    })}\n`, { mode: 0o600 });
    const recoveredGuardLock = acquireInstallLock(transactionalSillyTavern, { serializedRecovery: true });
    recoveredGuardLock.release();

    const inheritedRecoveryPath = path.join(testInstallerStateRoot, 'transactions', 'transaction-missing');
    fs.writeFileSync(staleLockPath, `${JSON.stringify({
        pid: 2147483647,
        token: 'stale-recovery-required',
        recoveryRequired: true,
        recoveryPaths: [inheritedRecoveryPath],
    })}\n`, { mode: 0o600 });
    const inheritedRecoveryLock = acquireInstallLock(transactionalSillyTavern, { serializedRecovery: true });
    assert.strictEqual(inheritedRecoveryLock.recoveryRequired, true);
    assert.deepStrictEqual(inheritedRecoveryLock.recoveryPaths, [inheritedRecoveryPath]);
    assert.strictEqual(inheritedRecoveryLock.recoveryPhase, 'restore');
    assert.deepStrictEqual(
        JSON.parse(fs.readFileSync(staleLockPath, 'utf8')).recoveryPaths,
        [inheritedRecoveryPath],
    );
    assert.strictEqual(JSON.parse(fs.readFileSync(staleLockPath, 'utf8')).recoveryPhase, 'restore');
    inheritedRecoveryLock.release();

    const immutableRecoveryLock = acquireInstallLock(transactionalSillyTavern);
    const immutableRecoveryBefore = JSON.parse(fs.readFileSync(staleLockPath, 'utf8'));
    immutableRecoveryLock.markRecoveryRequired({
        recoveryPaths: [inheritedRecoveryPath],
        recoveryPhase: 'restore',
        target: path.resolve('tampered-target'),
        pid: 1,
        processIdentity: reusedPidIdentity,
        token: 'tampered-token',
        startedAt: '1970-01-01T00:00:00.000Z',
    });
    const immutableRecoveryAfter = JSON.parse(fs.readFileSync(staleLockPath, 'utf8'));
    for (const field of ['target', 'pid', 'processIdentity', 'token', 'startedAt']) {
        assert.strictEqual(
            immutableRecoveryAfter[field],
            immutableRecoveryBefore[field],
            `recovery details must not overwrite lock field ${field}`,
        );
    }
    assert.deepStrictEqual(immutableRecoveryAfter.recoveryPaths, [inheritedRecoveryPath]);
    assert.strictEqual(immutableRecoveryAfter.recoveryPhase, 'restore');
    immutableRecoveryLock.clearRecoveryRequired();
    immutableRecoveryLock.release();

    const isolatedGlobalStateRoot = path.join(testHome, 'global-lock-inspection');
    const isolatedGlobalLockPath = path.join(isolatedGlobalStateRoot, 'active-install.lock');
    fs.mkdirSync(isolatedGlobalStateRoot, { recursive: true, mode: 0o700 });
    try {
        const globalLockPayload = {
            pid: process.pid,
            processIdentity: `mismatched-${currentProcessIdentity}`,
            token: 'isolated-global-lock',
            target: path.resolve('all-sillytavern-targets'),
            startedAt: new Date().toISOString(),
        };
        fs.writeFileSync(isolatedGlobalLockPath, `${JSON.stringify(globalLockPayload)}\n`, { mode: 0o600 });
        assert.deepStrictEqual(inspectGlobalInstallLock({ stateRoot: isolatedGlobalStateRoot }), {
            present: true,
            ownerAlive: false,
            recoveryRequired: false,
        });
        fs.writeFileSync(isolatedGlobalLockPath, `${JSON.stringify({
            ...globalLockPayload,
            processIdentity: currentProcessIdentity,
        })}\n`, { mode: 0o600 });
        assert.strictEqual(inspectGlobalInstallLock({ stateRoot: isolatedGlobalStateRoot }).ownerAlive, true);
        delete globalLockPayload.processIdentity;
        fs.writeFileSync(isolatedGlobalLockPath, `${JSON.stringify(globalLockPayload)}\n`, { mode: 0o600 });
        assert.strictEqual(inspectGlobalInstallLock({ stateRoot: isolatedGlobalStateRoot }).ownerAlive, true);
    } finally {
        fs.rmSync(isolatedGlobalStateRoot, { recursive: true, force: true });
    }

    const installerModulePath = path.join(__dirname, 'scripts', 'install-plugin.js');
    const installerSource = fs.readFileSync(installerModulePath, 'utf8');
    const mainStart = installerSource.indexOf('async function main()');
    const mainEnd = installerSource.indexOf('\nmodule.exports = {', mainStart);
    const mainSource = installerSource.slice(mainStart, mainEnd);
    const readyBoundary = mainSource.indexOf('await prepareInstallerAfterLock(installLock);');
    assert.ok(readyBoundary >= 0, 'main must establish the installer ready boundary');
    for (const protectedWork of [
        'await assertOfflineBundle()',
        'await resolveSillyTavernDir()',
        'writeInstallState(stDir',
        'prepareSillyTavernDependencies(stDir)',
    ]) {
        assert.ok(
            mainSource.indexOf(protectedWork) > readyBoundary,
            `${protectedWork} must remain after the installer ready boundary`,
        );
    }

    const handshakeProbe = spawnSync(process.execPath, ['-e', [
        `const { EventEmitter } = require('events');`,
        `const path = require('path');`,
        `const { INSTALLER_READY_ACK_TYPE, INSTALLER_READY_MESSAGE_TYPE, prepareInstallerAfterLock, recoverInterruptedGlobalInstallTransactions } = require(${JSON.stringify(installerModulePath)});`,
        `(async () => {`,
        `  const lifecycle = [];`,
        `  const processMock = new EventEmitter();`,
        `  processMock.pid = 919191;`,
        `  processMock.connected = true;`,
        `  processMock.disconnect = () => { processMock.connected = false; lifecycle.push('disconnect'); };`,
        `  processMock.send = (message, callback) => {`,
        `    if (message.type !== INSTALLER_READY_MESSAGE_TYPE || message.pid !== processMock.pid || !message.processIdentity || !message.nonce) process.exit(51);`,
        `    lifecycle.push('ready');`,
        `    if (callback) callback(null);`,
        `    setImmediate(() => processMock.emit('message', { type: INSTALLER_READY_ACK_TYPE, nonce: message.nonce }));`,
        `  };`,
        `  await prepareInstallerAfterLock({ processIdentity: 'linux-proc-start:9191910' }, {`,
        `    processImpl: processMock,`,
        `    readyTimeoutMs: 100,`,
        `    recoverInterrupted: async () => { lifecycle.push('recover'); return true; },`,
        `  });`,
        `  if (lifecycle.indexOf('ready') < 0 || lifecycle.indexOf('recover') <= lifecycle.indexOf('ready')) throw new Error('INSTALL_READY_BEFORE_RECOVERY_GUARD_MISSING');`,
        `  const silentProcess = new EventEmitter();`,
        `  silentProcess.pid = 929292;`,
        `  silentProcess.connected = true;`,
        `  silentProcess.send = () => {};`,
        `  let recoveredAfterTimeout = false;`,
        `  try {`,
        `    await prepareInstallerAfterLock({ processIdentity: 'linux-proc-start:9292920' }, {`,
        `      processImpl: silentProcess,`,
        `      readyTimeoutMs: 5,`,
        `      recoverInterrupted: async () => { recoveredAfterTimeout = true; },`,
        `    });`,
        `    process.exit(53);`,
        `  } catch (error) {`,
        `    if (error.code !== 'INSTALL_READY_HANDSHAKE_TIMEOUT' || recoveredAfterTimeout) process.exit(54);`,
        `  }`,
        `  const missingRecoveryPath = path.join(process.env.ST_IOT_INSTALLER_STATE_ROOT, 'transactions', 'transaction-missing');`,
        `  let preservedRecoveryPaths = null;`,
        `  try {`,
        `    await recoverInterruptedGlobalInstallTransactions({`,
        `      recoveryRequired: true,`,
        `      recoveryPaths: [missingRecoveryPath],`,
        `      markRecoveryRequired: async ({ recoveryPaths }) => { preservedRecoveryPaths = recoveryPaths; },`,
        `      clearRecoveryRequired() { process.exit(55); },`,
        `    }, { listTransactions: () => [], recoverTransactions() { process.exit(56); } });`,
        `    throw new Error('INSTALL_RECOVERY_LOCK_INVENTORY_GUARD_MISSING');`,
        `  } catch (error) {`,
        `    if (error.code !== 'INSTALL_RECOVERY_REQUIRED' || !preservedRecoveryPaths || preservedRecoveryPaths[0] !== missingRecoveryPath) process.exit(58);`,
        `  }`,
        `  const matchedRecoveryPath = path.join(process.env.ST_IOT_INSTALLER_STATE_ROOT, 'transactions', 'transaction-matched');`,
        `  let recoveredMatched = false;`,
        `  let clearedMatched = false;`,
        `  let finalizedMatched = false;`,
        `  const matchedResult = await recoverInterruptedGlobalInstallTransactions({`,
        `    recoveryRequired: true,`,
        `    recoveryPaths: [matchedRecoveryPath],`,
        `    markRecoveryRequired() { process.exit(59); },`,
        `    clearRecoveryRequired() { clearedMatched = true; },`,
        `  }, {`,
        `    listTransactions: () => [{ root: matchedRecoveryPath }],`,
        `    recoverTransactions: () => { recoveredMatched = true; },`,
        `    finalizeTransactions: () => { if (!clearedMatched) throw new Error('INSTALL_RECOVERY_TWO_PHASE_ORDER_GUARD_MISSING'); finalizedMatched = true; },`,
        `  });`,
        `  if (!matchedResult || !recoveredMatched || !clearedMatched || !finalizedMatched) process.exit(61);`,
        `  const finalSyncPath = path.join(process.env.ST_IOT_INSTALLER_STATE_ROOT, 'transactions', 'transaction-final-sync');`,
        `  let finalSyncListCalls = 0;`,
        `  let preservedFinalSync = null;`,
        `  try {`,
        `    await recoverInterruptedGlobalInstallTransactions({`,
        `      recoveryRequired: false,`,
        `      recoveryPaths: [],`,
        `      clearRecoveryRequired() { process.exit(67); },`,
        `      markRecoveryRequired: async (details) => { preservedFinalSync = details; },`,
        `    }, {`,
        `      listTransactions: () => finalSyncListCalls++ === 0 ? [{ root: finalSyncPath, status: 'active' }] : [],`,
        `      recoverTransactions() {},`,
        `      finalizeTransactions() { throw new Error('injected final parent fsync failure'); },`,
        `    });`,
        `    process.exit(68);`,
        `  } catch (error) {`,
        `    if (error.code !== 'INSTALL_RECOVERY_REQUIRED' || preservedFinalSync?.recoveryPhase !== 'finalize-pending' || preservedFinalSync?.recoveryPaths?.[0] !== finalSyncPath) process.exit(69);`,
        `  }`,
        `  let clearedFinalSync = false;`,
        `  let finalizedEmptyInventory = false;`,
        `  const resumedFinalSync = await recoverInterruptedGlobalInstallTransactions({`,
        `    recoveryRequired: true,`,
        `    recoveryPhase: 'finalize-pending',`,
        `    recoveryPaths: [finalSyncPath],`,
        `    clearRecoveryRequired() { clearedFinalSync = true; },`,
        `    markRecoveryRequired() { process.exit(70); },`,
        `  }, {`,
        `    listTransactions: () => [],`,
        `    recoverTransactions() { process.exit(71); },`,
        `    finalizeTransactions(records) { if (records.length) process.exit(72); finalizedEmptyInventory = true; },`,
        `  });`,
        `  if (!resumedFinalSync || !finalizedEmptyInventory || !clearedFinalSync) process.exit(73);`,
        `  const survivingFinalizePath = path.join(process.env.ST_IOT_INSTALLER_STATE_ROOT, 'transactions', 'transaction-final-survivor');`,
        `  let clearedSurvivingFinalize = false;`,
        `  let finalizedSurvivingSubset = false;`,
        `  const resumedSurvivingFinalize = await recoverInterruptedGlobalInstallTransactions({`,
        `    recoveryRequired: true,`,
        `    recoveryPhase: 'finalize-pending',`,
        `    recoveryPaths: [finalSyncPath, survivingFinalizePath],`,
        `    clearRecoveryRequired() { clearedSurvivingFinalize = true; },`,
        `    markRecoveryRequired() { process.exit(77); },`,
        `  }, {`,
        `    listTransactions: () => [{ root: survivingFinalizePath, status: 'recovered' }],`,
        `    recoverTransactions() { process.exit(78); },`,
        `    finalizeTransactions(records) { if (records.length !== 1 || records[0].root !== survivingFinalizePath) process.exit(79); finalizedSurvivingSubset = true; },`,
        `  });`,
        `  if (!resumedSurvivingFinalize || !finalizedSurvivingSubset || !clearedSurvivingFinalize) process.exit(80);`,
        `  const partialFinalizeA = path.join(process.env.ST_IOT_INSTALLER_STATE_ROOT, 'transactions', 'transaction-finalize-a');`,
        `  const partialFinalizeB = path.join(process.env.ST_IOT_INSTALLER_STATE_ROOT, 'transactions', 'transaction-finalize-b');`,
        `  let partialFinalizeListCalls = 0;`,
        `  let preservedPartialFinalize = null;`,
        `  try {`,
        `    await recoverInterruptedGlobalInstallTransactions({`,
        `      recoveryRequired: false,`,
        `      recoveryPaths: [],`,
        `      clearRecoveryRequired() { process.exit(74); },`,
        `      markRecoveryRequired: async (details) => { preservedPartialFinalize = details; },`,
        `    }, {`,
        `      listTransactions: () => {`,
        `        partialFinalizeListCalls += 1;`,
        `        if (partialFinalizeListCalls === 1) return [{ root: partialFinalizeA, status: 'active' }, { root: partialFinalizeB, status: 'active' }];`,
        `        throw new Error('injected recovery rescan failure');`,
        `      },`,
        `      recoverTransactions() {},`,
        `      finalizeTransactions() { throw new Error('injected partial finalization failure'); },`,
        `    });`,
        `    process.exit(75);`,
        `  } catch (error) {`,
        `    if (error.code !== 'INSTALL_RECOVERY_REQUIRED' || preservedPartialFinalize?.recoveryPhase !== 'finalize-pending' || preservedPartialFinalize?.recoveryPaths?.length !== 2) process.exit(76);`,
        `  }`,
        `  const clearFailurePath = path.join(process.env.ST_IOT_INSTALLER_STATE_ROOT, 'transactions', 'transaction-clear-failure');`,
        `  let finalizedAfterClearFailure = false;`,
        `  let preservedAfterClearFailure = null;`,
        `  try {`,
        `    await recoverInterruptedGlobalInstallTransactions({`,
        `      recoveryRequired: true,`,
        `      recoveryPaths: [clearFailurePath],`,
        `      clearRecoveryRequired() { throw new Error('injected clear failure'); },`,
        `      markRecoveryRequired: async ({ recoveryPaths }) => { preservedAfterClearFailure = recoveryPaths; },`,
        `    }, {`,
        `      listTransactions: () => [{ root: clearFailurePath }],`,
        `      recoverTransactions() {},`,
        `      finalizeTransactions() { finalizedAfterClearFailure = true; },`,
        `    });`,
        `    process.exit(62);`,
        `  } catch (error) {`,
        `    if (error.code !== 'INSTALL_RECOVERY_REQUIRED' || finalizedAfterClearFailure || preservedAfterClearFailure?.[0] !== clearFailurePath) process.exit(63);`,
        `  }`,
        `  const partialA = path.join(process.env.ST_IOT_INSTALLER_STATE_ROOT, 'transactions', 'transaction-partial-a');`,
        `  const partialB = path.join(process.env.ST_IOT_INSTALLER_STATE_ROOT, 'transactions', 'transaction-partial-b');`,
        `  let finalizedPartial = false;`,
        `  let preservedPartial = null;`,
        `  try {`,
        `    await recoverInterruptedGlobalInstallTransactions({`,
        `      recoveryRequired: true,`,
        `      recoveryPaths: [partialA, partialB],`,
        `      clearRecoveryRequired() { process.exit(64); },`,
        `      markRecoveryRequired: async ({ recoveryPaths }) => { preservedPartial = recoveryPaths; },`,
        `    }, {`,
        `      listTransactions: () => [{ root: partialA }, { root: partialB }],`,
        `      recoverTransactions() { throw new Error('injected second transaction failure'); },`,
        `      finalizeTransactions() { finalizedPartial = true; },`,
        `    });`,
        `    process.exit(65);`,
        `  } catch (error) {`,
        `    if (error.code !== 'INSTALL_RECOVERY_REQUIRED' || finalizedPartial || preservedPartial?.length !== 2) process.exit(66);`,
        `  }`,
        `})().catch((error) => { console.error(error); process.exit(50); });`,
    ].join('\n')], { encoding: 'utf8', timeout: 2000 });
    assert.strictEqual(handshakeProbe.status, 0, JSON.stringify({
        status: handshakeProbe.status,
        signal: handshakeProbe.signal,
        error: handshakeProbe.error?.message || '',
        stdout: handshakeProbe.stdout,
        stderr: handshakeProbe.stderr,
    }));

    const leaseProbe = spawnSync(process.execPath, ['-e', [
        `const { spawn } = require('child_process');`,
        `const { EventEmitter } = require('events');`,
        `const fs = require('fs');`,
        `const net = require('net');`,
        `const os = require('os');`,
        `const path = require('path');`,
        `const { acquireInstallerLease, captureProcessIdentity, captureProcessIdentityAsync, inspectGlobalInstallerActivity, probeActiveInstallerLease } = require(${JSON.stringify(installerModulePath)});`,
        `(async () => {`,
        `  const stateRoot = ${JSON.stringify(path.join(testHome, 'lease-probe-state'))};`,
        `  const asyncIdentitySpawn = () => {`,
        `    const child = new EventEmitter();`,
        `    child.stdout = new EventEmitter();`,
        `    child.kill = () => {};`,
        `    setTimeout(() => {`,
        `      child.stdout.emit('data', '6387654321\\n');`,
        `      child.emit('close', 0);`,
        `    }, 20);`,
        `    return child;`,
        `  };`,
        `  let asyncIdentityTurnCompleted = false;`,
        `  const asyncIdentityPromise = captureProcessIdentityAsync(process.pid, { platform: 'win32', spawnImpl: asyncIdentitySpawn });`,
        `  setImmediate(() => { asyncIdentityTurnCompleted = true; });`,
        `  const asyncIdentity = await asyncIdentityPromise;`,
        `  if (!asyncIdentityTurnCompleted || asyncIdentity !== 'windows-cim-creation:6387654321') process.exit(44);`,
        `  const leaseLockRaceRoot = ${JSON.stringify(path.join(testHome, 'lease-lock-race-state'))};`,
        `  const leaseLockRacePath = path.join(leaseLockRaceRoot, 'active-install.lock');`,
        `  fs.mkdirSync(leaseLockRaceRoot, { recursive: true, mode: 0o700 });`,
        `  try {`,
        `    const leaseLockRaceNet = { createConnection() {`,
        `      const socket = new EventEmitter();`,
        `      socket.destroy = () => {};`,
        `      socket.write = () => {`,
        `        fs.writeFileSync(leaseLockRacePath, JSON.stringify({ pid: process.pid, processIdentity: captureProcessIdentity(process.pid), token: 'lease-lock-race', target: path.resolve('all-sillytavern-targets'), startedAt: new Date().toISOString() }) + '\\n', { mode: 0o600 });`,
        `        process.nextTick(() => socket.emit('close'));`,
        `      };`,
        `      process.nextTick(() => socket.emit('connect'));`,
        `      return socket;`,
        `    } };`,
        `    const leaseLockRace = await inspectGlobalInstallerActivity({ ports: [43879], netImpl: leaseLockRaceNet, stateRoot: leaseLockRaceRoot, captureIdentity: async (pid) => captureProcessIdentity(pid) });`,
        `    if (leaseLockRace.active || !leaseLockRace.uncertain || !leaseLockRace.lockOwnerAlive) process.exit(47);`,
        `  } finally {`,
        `    fs.rmSync(leaseLockRaceRoot, { recursive: true, force: true });`,
        `  }`,
        `  const splitNet = { createConnection() {`,
        `    const socket = new EventEmitter();`,
        `    socket.setTimeout = () => {};`,
        `    socket.destroy = () => {};`,
        `    socket.write = () => {`,
        `      process.nextTick(() => socket.emit('data', Buffer.from('ST_IOT_BRIDGE_INSTALLER_LEASE_')));`,
        `      setImmediate(() => {`,
        `        socket.emit('data', Buffer.from('V1:active\\n'));`,
        `        socket.emit('close');`,
        `      });`,
        `    };`,
        `    process.nextTick(() => socket.emit('connect'));`,
        `    return socket;`,
        `  } };`,
        `  const deterministicSplit = await probeActiveInstallerLease({ ports: [43879], netImpl: splitNet });`,
        `  if (!deterministicSplit.active) process.exit(41);`,
        `  const unrelated = net.createServer((socket) => socket.destroy());`,
        `  const candidate = net.createServer();`,
        `  const listen = (server, port = 0) => new Promise((resolve, reject) => { server.once('error', reject); server.listen({ host: '127.0.0.1', port }, resolve); });`,
        `  const close = (server) => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));`,
        `  await listen(unrelated);`,
        `  await listen(candidate);`,
        `  const ports = [unrelated.address().port, candidate.address().port];`,
        `  await close(candidate);`,
        `  const first = await acquireInstallerLease({ ports });`,
        `  if (first.port !== ports[1] || first.ports.length !== 1) process.exit(30);`,
        `  const activeProbe = await probeActiveInstallerLease({ ports });`,
        `  if (!activeProbe.active || activeProbe.ports.length !== 1 || activeProbe.ports[0] !== ports[1]) process.exit(34);`,
        `  fs.mkdirSync(stateRoot, { recursive: true, mode: 0o700 });`,
        `  const activeLockPath = path.join(stateRoot, 'active-install.lock');`,
        `  try {`,
        `    fs.writeFileSync(activeLockPath, JSON.stringify({ pid: process.pid, processIdentity: captureProcessIdentity(process.pid), token: 'active-test-lock', target: path.resolve('all-sillytavern-targets'), startedAt: new Date().toISOString() }) + '\\n', { mode: 0o600 });`,
        `    let activeIdentityCalls = 0;`,
        `    const activeActivity = await inspectGlobalInstallerActivity({ ports: [first.port], stateRoot, captureIdentity: async () => { activeIdentityCalls += 1; return null; } });`,
        `    if (!activeActivity.active || activeIdentityCalls !== 0) process.exit(45);`,
        `  } finally {`,
        `    fs.rmSync(activeLockPath, { force: true });`,
        `  }`,
        `  const splitRequestNet = { createConnection(options) {`,
        `    const socket = net.createConnection(options);`,
        `    const write = socket.write.bind(socket);`,
        `    socket.write = () => {`,
        `      write('ST_IOT_BRIDGE_INSTALLER_LEASE_');`,
        `      setTimeout(() => write('V1:probe\\n'), 20);`,
        `      return true;`,
        `    };`,
        `    return socket;`,
        `  } };`,
        `  const splitRequestProbe = await probeActiveInstallerLease({ ports: [first.port], netImpl: splitRequestNet });`,
        `  if (!splitRequestProbe.active || splitRequestProbe.ports[0] !== first.port) process.exit(42);`,
        `  await close(unrelated);`,
        `  const contender = spawn(process.execPath, ['-e', ${JSON.stringify([
            `const { acquireInstallerLease } = require(${JSON.stringify(installerModulePath)});`,
            `(async () => { try {`,
            `const ports = JSON.parse(process.argv[1]);`,
            `const lease = await acquireInstallerLease({ ports });`,
            `await lease.release();`,
            `process.exit(0); }`,
            `catch (error) { console.error(error.message); process.exit(29); } })();`,
        ].join('\n'))}, JSON.stringify(ports)], { stdio: ['ignore', 'ignore', 'pipe'] });`,
        `  let contenderError = '';`,
        `  contender.stderr.setEncoding('utf8');`,
        `  contender.stderr.on('data', (chunk) => { contenderError += chunk; });`,
        `  const contenderStatus = await new Promise((resolve, reject) => { contender.once('error', reject); contender.once('close', resolve); });`,
        `  if (contenderStatus !== 29 || !/另一个安装任务/.test(contenderError)) process.exit(31);`,
        `  await first.release();`,
        `  const releasedProbe = await probeActiveInstallerLease({ ports });`,
        `  if (releasedProbe.active || releasedProbe.ports.length !== 0) process.exit(35);`,
        `  const splitLease = net.createServer((socket) => socket.once('data', () => {`,
        `    socket.write('ST_IOT_BRIDGE_INSTALLER_LEASE_');`,
        `    setImmediate(() => socket.end('V1:active\\n'));`,
        `  }));`,
        `  await listen(splitLease, ports[0]);`,
        `  const splitProbe = await probeActiveInstallerLease({ ports: [ports[0]] });`,
        `  if (!splitProbe.active || splitProbe.ports[0] !== ports[0]) process.exit(36);`,
        `  await close(splitLease);`,
        `  const dripService = net.createServer((socket) => {`,
        `    socket.once('data', () => {`,
        `      const drip = setInterval(() => socket.write('x'), 100);`,
        `      const stop = () => clearInterval(drip);`,
        `      socket.once('close', stop);`,
        `      socket.once('error', stop);`,
        `    });`,
        `  });`,
        `  await listen(dripService, ports[0]);`,
        `  const dripStartedAt = Date.now();`,
        `  const dripProbe = await probeActiveInstallerLease({ ports: [ports[0]] });`,
        `  const dripElapsedMs = Date.now() - dripStartedAt;`,
        `  if (dripProbe.active || !dripProbe.uncertain || dripElapsedMs < 650 || dripElapsedMs > 2000) process.exit(43);`,
        `  await close(dripService);`,
        `  const silentService = net.createServer(() => {});`,
        `  await listen(silentService, ports[0]);`,
        `  const uncertainProbe = await probeActiveInstallerLease({ ports: [ports[0]] });`,
        `  if (uncertainProbe.active || !uncertainProbe.uncertain || uncertainProbe.uncertainPorts[0] !== ports[0]) process.exit(37);`,
        `  const blockedProbe = await inspectGlobalInstallerActivity({ ports: [ports[0]], stateRoot });`,
        `  if (blockedProbe.active || !blockedProbe.uncertain) process.exit(38);`,
        `  const fallbackProbe = await inspectGlobalInstallerActivity({ ports, stateRoot });`,
        `  if (fallbackProbe.active || fallbackProbe.uncertain) process.exit(39);`,
        `  const lockRoot = stateRoot;`,
        `  fs.mkdirSync(lockRoot, { recursive: true, mode: 0o700 });`,
        `  const lockPath = path.join(lockRoot, 'active-install.lock');`,
        `  try {`,
        `    fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, processIdentity: captureProcessIdentity(process.pid), token: 'test-lock-token', target: path.resolve('all-sillytavern-targets'), startedAt: new Date().toISOString() }) + '\\n', { mode: 0o600 });`,
        `    let asyncLockIdentityCalls = 0;`,
        `    const lockedProbe = await inspectGlobalInstallerActivity({ ports, stateRoot, captureIdentity: async (pid) => { asyncLockIdentityCalls += 1; await new Promise((resolve) => setImmediate(resolve)); return captureProcessIdentity(pid); } });`,
        `    if (lockedProbe.active || !lockedProbe.uncertain || !lockedProbe.lockOwnerAlive || asyncLockIdentityCalls !== 1) process.exit(40);`,
        `  } finally {`,
        `    fs.rmSync(lockPath, { force: true });`,
        `  }`,
        `  await close(silentService);`,
        `  const afterRelease = await acquireInstallerLease({ ports });`,
        `  if (afterRelease.ports.length !== 2) process.exit(33);`,
        `  await afterRelease.release();`,
        `})().catch((error) => { console.error(error); process.exit(32); });`,
    ].join('\n')], { encoding: 'utf8', timeout: 10_000 });
    assert.strictEqual(leaseProbe.status, 0, JSON.stringify({
        status: leaseProbe.status,
        signal: leaseProbe.signal,
        error: leaseProbe.error?.message || '',
        stdout: leaseProbe.stdout,
        stderr: leaseProbe.stderr,
    }));

    const commitFailureTransaction = createManagedInstallTransaction(transactionalSillyTavern);
    const originalRmSync = fs.rmSync;
    fs.rmSync = (target, options) => {
        if (target === commitFailureTransaction.backupRoot) throw new Error('injected commit cleanup failure');
        return originalRmSync(target, options);
    };
    try {
        assert.throws(() => commitFailureTransaction.commit(), /安装已提交，但旧文件备份清理失败/);
        assert.strictEqual(commitFailureTransaction.committed, true);
        assert.strictEqual(fs.existsSync(commitFailureTransaction.backupRoot), true);
    } finally {
        fs.rmSync = originalRmSync;
        fs.rmSync(commitFailureTransaction.backupRoot, { recursive: true, force: true });
    }

    const digestGuardTransaction = createManagedInstallTransaction(transactionalSillyTavern);
    const digestGuardManifestPath = path.join(digestGuardTransaction.backupRoot, 'transaction.json');
    const digestGuardManifest = JSON.parse(fs.readFileSync(digestGuardManifestPath, 'utf8'));
    const digestGuardConfig = digestGuardManifest.targets.find(
        (entry) => path.resolve(entry.target) === path.resolve(transactionalSillyTavern, 'config.yaml'),
    );
    assert.ok(digestGuardConfig, 'transaction must include the top-level config backup');
    const digestGuardBackup = path.join(digestGuardTransaction.backupRoot, String(digestGuardConfig.index));
    const originalDigestGuardBackup = fs.readFileSync(digestGuardBackup);
    fs.writeFileSync(digestGuardBackup, 'tampered recovery backup\n');
    fs.writeFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'digest guard target\n');
    fs.mkdirSync(path.join(transactionalSillyTavern, 'plugins', 'st-iot-bridge'), { recursive: true });
    fs.writeFileSync(path.join(transactionalSillyTavern, 'plugins', 'st-iot-bridge', 'partial'), 'must remain until preflight passes');
    try {
        assert.throws(() => digestGuardTransaction.rollback(), (error) => {
            assert.strictEqual(error.code, 'INSTALL_RECOVERY_INCOMPLETE');
            assert.match(error.message, /恢复前检查未通过/);
            assert.strictEqual(
                Array.from(error.errors || []).some((failure) => /恢复备份摘要不匹配/.test(failure.message || '')),
                true,
            );
            return true;
        });
        assert.strictEqual(
            fs.readFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'utf8'),
            'digest guard target\n',
            'a digest failure must happen before any managed target is changed',
        );
        assert.strictEqual(
            fs.readFileSync(path.join(transactionalSillyTavern, 'plugins', 'st-iot-bridge', 'partial'), 'utf8'),
            'must remain until preflight passes',
        );
        assert.strictEqual(JSON.parse(fs.readFileSync(digestGuardManifestPath, 'utf8')).status, 'active');
    } finally {
        if (fs.existsSync(digestGuardTransaction.backupRoot)) {
            fs.writeFileSync(digestGuardBackup, originalDigestGuardBackup);
            digestGuardTransaction.rollback();
        }
    }
    assert.strictEqual(fs.readFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'utf8'), 'enableServerPlugins: false\n');
    assert.strictEqual(fs.existsSync(path.join(transactionalSillyTavern, 'plugins', 'st-iot-bridge')), false);

    const rollbackFailureTransaction = createManagedInstallTransaction(transactionalSillyTavern);
    fs.writeFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'corrupted again\n');
    const rollbackFailureManifest = JSON.parse(fs.readFileSync(
        path.join(rollbackFailureTransaction.backupRoot, 'transaction.json'),
        'utf8',
    ));
    const rollbackFailureConfig = rollbackFailureManifest.targets.find(
        (entry) => path.resolve(entry.target) === path.resolve(transactionalSillyTavern, 'config.yaml'),
    );
    assert.ok(rollbackFailureConfig, 'rollback fault injection requires the config backup');
    const rollbackFailureSource = path.join(
        rollbackFailureTransaction.backupRoot,
        String(rollbackFailureConfig.index),
    );
    const originalCopyFileSync = fs.copyFileSync;
    fs.copyFileSync = (source, target, options) => {
        if (path.resolve(source) === path.resolve(rollbackFailureSource)) {
            throw new Error('injected rollback copy failure');
        }
        return originalCopyFileSync(source, target, options);
    };
    try {
        let rollbackError;
        try {
            rollbackFailureTransaction.rollback();
            assert.fail('rollback fault injection must fail');
        } catch (error) {
            rollbackError = error;
        }
        assert.match(rollbackError.message, /恢复备份已保留/);
        assert.strictEqual(rollbackError.code, 'INSTALL_RECOVERY_INCOMPLETE');
        assert.strictEqual(rollbackError.recoveryPath, rollbackFailureTransaction.backupRoot);
        assert.deepStrictEqual(rollbackError.recoveryPaths, [rollbackFailureTransaction.backupRoot]);
        assert.strictEqual(fs.existsSync(rollbackFailureTransaction.backupRoot), true);
    } finally {
        fs.copyFileSync = originalCopyFileSync;
        rollbackFailureTransaction.rollback();
    }
    assert.strictEqual(fs.readFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'utf8'), 'enableServerPlugins: false\n');
    assert.strictEqual(fs.existsSync(rollbackFailureTransaction.backupRoot), false);

    const rollbackCleanupRetry = createManagedInstallTransaction(transactionalSillyTavern);
    fs.writeFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'cleanup retry target\n');
    const removeBeforeRollbackCleanup = fs.rmSync;
    let rollbackCleanupInjected = false;
    fs.rmSync = (target, options) => {
        if (!rollbackCleanupInjected && target === rollbackCleanupRetry.backupRoot) {
            rollbackCleanupInjected = true;
            throw new Error('injected rollback cleanup failure');
        }
        return removeBeforeRollbackCleanup(target, options);
    };
    try {
        assert.throws(() => rollbackCleanupRetry.rollback(), /文件已恢复，但恢复备份清理失败/);
    } finally {
        fs.rmSync = removeBeforeRollbackCleanup;
    }
    assert.strictEqual(rollbackCleanupInjected, true);
    assert.strictEqual(rollbackCleanupRetry.recoveryPhase, 'finalize-pending');
    assert.strictEqual(
        JSON.parse(fs.readFileSync(path.join(rollbackCleanupRetry.backupRoot, 'transaction.json'), 'utf8')).status,
        'recovered',
    );
    assert.strictEqual(fs.readFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'utf8'), 'enableServerPlugins: false\n');
    rollbackCleanupRetry.rollback();
    assert.strictEqual(fs.existsSync(rollbackCleanupRetry.backupRoot), false);

    const rollbackFinalSyncRetry = createManagedInstallTransaction(transactionalSillyTavern);
    fs.writeFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'final sync retry target\n');
    const fsyncBeforeRollbackFinalization = fs.fsyncSync;
    let rollbackFinalSyncInjected = false;
    fs.fsyncSync = (descriptor) => {
        if (!rollbackFinalSyncInjected && !fs.existsSync(rollbackFinalSyncRetry.backupRoot)) {
            rollbackFinalSyncInjected = true;
            throw new Error('injected rollback final parent fsync failure');
        }
        return fsyncBeforeRollbackFinalization(descriptor);
    };
    try {
        assert.throws(() => rollbackFinalSyncRetry.rollback(), /文件已恢复，但恢复备份清理失败/);
    } finally {
        fs.fsyncSync = fsyncBeforeRollbackFinalization;
    }
    assert.strictEqual(rollbackFinalSyncInjected, true);
    assert.strictEqual(rollbackFinalSyncRetry.recoveryPhase, 'finalize-pending');
    assert.strictEqual(fs.existsSync(rollbackFinalSyncRetry.backupRoot), false);
    assert.strictEqual(fs.readFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'utf8'), 'enableServerPlugins: false\n');
    rollbackFinalSyncRetry.rollback();

    const crashRecoveryTransaction = createManagedInstallTransaction(transactionalSillyTavern);
    fs.writeFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'interrupted install\n');
    const cleanupBeforeCrash = fs.rmSync;
    fs.rmSync = (target, options) => {
        if (target === crashRecoveryTransaction.backupRoot) throw new Error('simulated process crash before cleanup');
        return cleanupBeforeCrash(target, options);
    };
    try {
        assert.throws(() => crashRecoveryTransaction.commit(), /旧文件备份清理失败/);
    } finally {
        fs.rmSync = cleanupBeforeCrash;
    }
    const crashManifestPath = path.join(crashRecoveryTransaction.backupRoot, 'transaction.json');
    const crashManifest = JSON.parse(fs.readFileSync(crashManifestPath, 'utf8'));
    fs.writeFileSync(crashManifestPath, `${JSON.stringify({ ...crashManifest, status: 'active', pid: 2147483647 }, null, 2)}\n`);
    const interrupted = interruptedInstallTransactions().filter((item) => item.root === crashRecoveryTransaction.backupRoot);
    assert.strictEqual(interrupted.length, 1);
    assert.strictEqual(recoverInterruptedInstallTransactions(interrupted, { finalize: false }), true);
    assert.strictEqual(fs.readFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'utf8'), 'enableServerPlugins: false\n');
    assert.strictEqual(fs.existsSync(crashRecoveryTransaction.backupRoot), true);
    if (JSON.parse(fs.readFileSync(crashManifestPath, 'utf8')).status !== 'recovered') {
        throw new Error('INSTALL_RECOVERY_DURABLE_STAGE_GUARD_MISSING');
    }
    const recoveredAfterRestart = interruptedInstallTransactions()
        .filter((item) => item.root === crashRecoveryTransaction.backupRoot);
    assert.strictEqual(recoveredAfterRestart.length, 1);
    assert.strictEqual(recoveredAfterRestart[0].status, 'recovered');
    let finalSyncAttempted = false;
    assert.throws(
        () => finalizeRecoveredInstallTransactions(recoveredAfterRestart, {
            syncPath() {
                finalSyncAttempted = true;
                throw new Error('injected final parent fsync failure');
            },
        }),
        /injected final parent fsync failure/,
    );
    assert.strictEqual(finalSyncAttempted, true);
    assert.strictEqual(fs.existsSync(crashRecoveryTransaction.backupRoot), false);
    assert.strictEqual(finalizeRecoveredInstallTransactions([]), true);

    const pidReuseTransaction = createManagedInstallTransaction(transactionalSillyTavern);
    const removeBeforePidReuse = fs.rmSync;
    fs.rmSync = (target, options) => {
        if (target === pidReuseTransaction.backupRoot) throw new Error('simulated process exit before transaction cleanup');
        return removeBeforePidReuse(target, options);
    };
    try {
        assert.throws(() => pidReuseTransaction.commit(), /旧文件备份清理失败/);
    } finally {
        fs.rmSync = removeBeforePidReuse;
    }
    const pidReuseManifestPath = path.join(pidReuseTransaction.backupRoot, 'transaction.json');
    const pidReuseManifest = JSON.parse(fs.readFileSync(pidReuseManifestPath, 'utf8'));
    const legacyPidOnlyManifest = {
        ...pidReuseManifest,
        status: 'active',
        pid: process.pid,
    };
    delete legacyPidOnlyManifest.processIdentity;
    fs.writeFileSync(pidReuseManifestPath, `${JSON.stringify(legacyPidOnlyManifest, null, 2)}\n`, { mode: 0o600 });
    assert.throws(
        () => recoverInterruptedInstallTransactions([{ root: pidReuseTransaction.backupRoot }], { finalize: false }),
        /所属进程仍在运行/,
        'legacy PID-only transactions must fail closed while that PID is alive',
    );
    fs.writeFileSync(pidReuseManifestPath, `${JSON.stringify({
        ...legacyPidOnlyManifest,
        processIdentity: reusedPidIdentity,
    }, null, 2)}\n`, { mode: 0o600 });
    assert.strictEqual(
        recoverInterruptedInstallTransactions([{ root: pidReuseTransaction.backupRoot }], { finalize: false }),
        true,
    );
    assert.strictEqual(
        JSON.parse(fs.readFileSync(pidReuseManifestPath, 'utf8')).status,
        'recovered',
        'a reused live PID must not retain a transaction from a different process birth',
    );
    finalizeRecoveredInstallTransactions([{ root: pidReuseTransaction.backupRoot }]);

    const leaveInterruptedTransaction = () => {
        const transaction = createManagedInstallTransaction(transactionalSillyTavern);
        const remove = fs.rmSync;
        fs.rmSync = (target, options) => {
            if (target === transaction.backupRoot) throw new Error('simulated crash before transaction cleanup');
            return remove(target, options);
        };
        try {
            assert.throws(() => transaction.commit(), /旧文件备份清理失败/);
        } finally {
            fs.rmSync = remove;
        }
        const manifestPath = path.join(transaction.backupRoot, 'transaction.json');
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const activeManifest = { ...manifest, status: 'active', pid: 2147483647 };
        fs.writeFileSync(manifestPath, `${JSON.stringify(activeManifest, null, 2)}\n`, { mode: 0o600 });
        return { root: transaction.backupRoot, manifestPath, activeManifest };
    };
    const removalSyncRecovery = leaveInterruptedTransaction();
    let removalSyncAttempted = false;
    assert.throws(
        () => recoverInterruptedInstallTransactions([{ root: removalSyncRecovery.root }], {
            finalize: false,
            syncRemovedTargetParent(stDir, target) {
                removalSyncAttempted = true;
                assert.strictEqual(stDir, path.resolve(transactionalSillyTavern));
                assert.strictEqual(target.startsWith(`${path.resolve(transactionalSillyTavern)}${path.sep}`), true);
                throw new Error('injected removed-target parent sync failure');
            },
        }),
        /injected removed-target parent sync failure/,
    );
    assert.strictEqual(removalSyncAttempted, true);
    assert.strictEqual(JSON.parse(fs.readFileSync(removalSyncRecovery.manifestPath, 'utf8')).status, 'active');
    assert.strictEqual(fs.existsSync(removalSyncRecovery.root), true);
    assert.strictEqual(
        recoverInterruptedInstallTransactions([{ root: removalSyncRecovery.root }], { finalize: false }),
        true,
    );
    finalizeRecoveredInstallTransactions([{ root: removalSyncRecovery.root }]);

    const partialRecoveryA = leaveInterruptedTransaction();
    const partialRecoveryB = leaveInterruptedTransaction();
    const partialDuplicateSource = partialRecoveryB.activeManifest.targets[0];
    const partialDuplicateIndex = partialRecoveryB.activeManifest.targets.length - 1;
    fs.cpSync(
        path.join(partialRecoveryB.root, String(partialDuplicateSource.index)),
        path.join(partialRecoveryB.root, String(partialDuplicateIndex)),
        { recursive: true },
    );
    const invalidPartialManifest = {
        ...partialRecoveryB.activeManifest,
        targets: partialRecoveryB.activeManifest.targets.map((entry, index) => (
            index === partialDuplicateIndex ? { ...partialDuplicateSource, index } : entry
        )),
    };
    fs.writeFileSync(
        partialRecoveryB.manifestPath,
        `${JSON.stringify(invalidPartialManifest, null, 2)}\n`,
        { mode: 0o600 },
    );
    assert.throws(
        () => recoverInterruptedInstallTransactions([
            { root: partialRecoveryA.root },
            { root: partialRecoveryB.root },
        ], { finalize: false }),
        /重复目标|目标集合不完整/,
    );
    assert.strictEqual(JSON.parse(fs.readFileSync(partialRecoveryA.manifestPath, 'utf8')).status, 'recovered');
    assert.strictEqual(JSON.parse(fs.readFileSync(partialRecoveryB.manifestPath, 'utf8')).status, 'active');
    fs.rmSync(path.join(partialRecoveryB.root, String(partialDuplicateIndex)), { recursive: true, force: true });
    fs.writeFileSync(
        partialRecoveryB.manifestPath,
        `${JSON.stringify(partialRecoveryB.activeManifest, null, 2)}\n`,
        { mode: 0o600 },
    );
    const partialRecoveryRecords = [
        { root: partialRecoveryA.root },
        { root: partialRecoveryB.root },
    ];
    try {
        assert.strictEqual(recoverInterruptedInstallTransactions(partialRecoveryRecords, { finalize: false }), true);
    } catch (error) {
        throw new Error('INSTALL_RECOVERY_PARTIAL_RESUME_GUARD_MISSING', { cause: error });
    }
    assert.strictEqual(JSON.parse(fs.readFileSync(partialRecoveryA.manifestPath, 'utf8')).status, 'recovered');
    assert.strictEqual(JSON.parse(fs.readFileSync(partialRecoveryB.manifestPath, 'utf8')).status, 'recovered');
    assert.strictEqual(finalizeRecoveredInstallTransactions(partialRecoveryRecords), true);
    assert.strictEqual(fs.existsSync(partialRecoveryA.root), false);
    assert.strictEqual(fs.existsSync(partialRecoveryB.root), false);

    const duplicateTargetTransaction = createManagedInstallTransaction(transactionalSillyTavern);
    const duplicateManifestPath = path.join(duplicateTargetTransaction.backupRoot, 'transaction.json');
    const duplicateManifest = JSON.parse(fs.readFileSync(duplicateManifestPath, 'utf8'));
    const duplicateSource = duplicateManifest.targets[0];
    const duplicateIndex = duplicateManifest.targets.length - 1;
    assert.strictEqual(duplicateSource.exists, true);
    fs.rmSync(path.join(duplicateTargetTransaction.backupRoot, String(duplicateIndex)), { recursive: true, force: true });
    fs.cpSync(
        path.join(duplicateTargetTransaction.backupRoot, String(duplicateSource.index)),
        path.join(duplicateTargetTransaction.backupRoot, String(duplicateIndex)),
        { recursive: true },
    );
    duplicateManifest.targets[duplicateIndex] = { ...duplicateSource, index: duplicateIndex };
    duplicateManifest.pid = 2147483647;
    fs.writeFileSync(duplicateManifestPath, `${JSON.stringify(duplicateManifest, null, 2)}\n`, { mode: 0o600 });
    let duplicateTargetRejected = false;
    try {
        recoverInterruptedInstallTransactions([{ root: duplicateTargetTransaction.backupRoot }]);
    } catch (error) {
        duplicateTargetRejected = /重复目标|目标集合不完整/.test(error?.message || '');
    }
    if (!duplicateTargetRejected) throw new Error('INSTALL_RECOVERY_TARGET_SET_GUARD_MISSING');
    assert.strictEqual(fs.existsSync(duplicateTargetTransaction.backupRoot), true);
    duplicateTargetTransaction.rollback();

    const guardedRecoveryTransaction = createManagedInstallTransaction(transactionalSillyTavern);
    const guardedManifestPath = path.join(guardedRecoveryTransaction.backupRoot, 'transaction.json');
    const guardedTokenPath = path.join(guardedRecoveryTransaction.backupRoot, 'owner-token');
    const guardedManifestBody = fs.readFileSync(guardedManifestPath, 'utf8');
    const guardedTokenBody = fs.readFileSync(guardedTokenPath, 'utf8');
    const guardedManifest = JSON.parse(guardedManifestBody);
    fs.writeFileSync(guardedManifestPath, `${JSON.stringify({
        ...guardedManifest,
        processIdentity: process.platform === 'win32'
            ? 'linux-proc-start:1'
            : 'windows-cim-creation:1',
    }, null, 2)}\n`, { mode: 0o600 });
    assert.throws(
        () => recoverInterruptedInstallTransactions([{ root: guardedRecoveryTransaction.backupRoot }]),
        /进程出生身份无效/,
    );
    fs.writeFileSync(guardedManifestPath, guardedManifestBody, { mode: 0o600 });
    const externalTransactionRoot = path.join(tempDir, 'transaction-external');
    fs.cpSync(guardedRecoveryTransaction.backupRoot, externalTransactionRoot, { recursive: true });
    assert.throws(
        () => recoverInterruptedInstallTransactions([{ root: externalTransactionRoot }]),
        /不在受管事务目录中/,
    );
    fs.rmSync(externalTransactionRoot, { recursive: true, force: true });

    if (process.platform !== 'win32') {
        const externalManifest = path.join(tempDir, 'external-transaction.json');
        fs.writeFileSync(externalManifest, guardedManifestBody, { mode: 0o600 });
        fs.rmSync(guardedManifestPath);
        fs.symlinkSync(externalManifest, guardedManifestPath);
        assert.throws(
            () => recoverInterruptedInstallTransactions([{ root: guardedRecoveryTransaction.backupRoot }]),
            /恢复清单无法读取/,
        );
        fs.rmSync(guardedManifestPath);
        fs.writeFileSync(guardedManifestPath, guardedManifestBody, { mode: 0o600 });

        const externalToken = path.join(tempDir, 'external-owner-token');
        fs.writeFileSync(externalToken, guardedTokenBody, { mode: 0o600 });
        fs.rmSync(guardedTokenPath);
        fs.linkSync(externalToken, guardedTokenPath);
        assert.throws(
            () => recoverInterruptedInstallTransactions([{ root: guardedRecoveryTransaction.backupRoot }]),
            /无硬链接的普通文件/,
        );
        fs.rmSync(guardedTokenPath);
        fs.rmSync(externalToken);
        fs.writeFileSync(guardedTokenPath, guardedTokenBody, { mode: 0o600 });

        fs.chmodSync(guardedManifestPath, 0o644);
        assert.throws(
            () => recoverInterruptedInstallTransactions([{ root: guardedRecoveryTransaction.backupRoot }]),
            /权限过宽/,
        );
        fs.chmodSync(guardedManifestPath, 0o600);
    }
    guardedRecoveryTransaction.rollback();

    if (process.platform !== 'win32' && typeof process.getuid === 'function') {
        fs.chmodSync(transactionalSillyTavern, 0o777);
        assert.throws(() => assertSillyTavernManagedPathsSafe(transactionalSillyTavern), /允许其他用户写入/);
        fs.chmodSync(transactionalSillyTavern, 0o755);
    }

    const state = writeInstallState(transactionalSillyTavern, { status: 'running', phase: 'fixture' });
    assert.strictEqual(state.status, 'running');
    assert.deepStrictEqual(
        JSON.parse(fs.readFileSync(path.join(transactionalSillyTavern, '.st-iot-bridge', 'install-state.json'), 'utf8')).phase,
        'fixture',
    );
    assert.strictEqual(verifyPluginRuntime(managedPluginDir, {
        spawnImpl() { return { status: 0, stdout: 'plugin-import-ok\n', stderr: '' }; },
    }), true);
    assert.throws(() => verifyPluginRuntime(managedPluginDir, {
        spawnImpl() { return { status: 1, stdout: '', stderr: 'broken runtime' }; },
    }), /插件运行导入检查失败：broken runtime/);

    console.log(JSON.stringify({
        ok: true,
        evidenceLevel: 'mock-tested',
        checked: [
            'offline npm cache has first priority',
            'current registry failure falls back without changing global config',
            'domestic Electron mirror is scoped to the fallback attempt',
            'Electron packages require the exact platform archive in the binary cache',
            'strict offline mode rejects every network fallback',
            'Electron readiness matches source lock, installed package, and executable version',
            'strict npm runtime ignores host scripts, proxy, and package configuration',
            'failed dependency and plugin upgrades restore the previous installation',
            'managed paths reject symlinks and failed writes restore config and plugin targets',
            'managed file replacement does not follow symbolic or hard links',
            'cross-process and stale-lock recovery races fail closed',
            'the OS lease serializes independent installer processes',
            'lease probes use absolute deadlines and parse fragmented requests and responses',
            'installer locks bind a live PID to its process birth identity',
            'installer IPC acknowledgement precedes recovery, acquisition, dependencies, and target writes',
            'installer handshake timeout cannot enter recovery or target work',
            'recovery-required locks survive takeover and must match the private transaction inventory',
            'recovery manifests require a unique and complete managed-target set before writes',
            'recovery completion is durably staged before lock clearing and backup deletion',
            'finalization failures preserve a non-empty resumable candidate set',
            'partially recovered transaction sets resume without replaying completed targets',
            'transaction ownership binds a PID to its process birth identity',
            'read-only lock inspection uses non-blocking platform identity probes',
            'installer tests keep all persistent state under a disposable root',
            'transaction directories are durably linked before target writes',
            'every newly created transaction-state directory is linked durably from its nearest existing ancestor',
            'critical path synchronization fails closed and Windows opens flushable write handles',
            'instant rollback verifies every backup digest before changing any managed target',
            'instant rollback uses atomic managed copies and preserves retryable recovery material on copy faults',
            'instant rollback persists recovered state before cleanup and resumes cleanup or final sync faults',
            'transaction cleanup and rollback faults preserve recoverable backups',
            'interrupted transactions recover from persisted manifests before retry',
            'removed targets are durably absent before recovery is committed',
            'recovery metadata cannot overwrite immutable lock ownership fields',
            'persisted transaction recovery revalidates managed roots, private files, links, and permissions',
            'unsafe POSIX directory permissions fail closed',
            'staged state and plugin runtime import fail closed',
            'top-level YAML edits preserve nested keys and reject ambiguous duplicates',
            'invalid and credential-bearing source URLs fail closed',
            'npm exit zero cannot hide an incomplete dependency tree',
            'runtime-only installs omit development packages in install and verification',
            'control terminal readiness uses the same production dependency scope',
            'mirror fallback can be explicitly disabled',
        ],
    }, null, 2));
} finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    process.removeListener('exit', cleanupTestHome);
    cleanupTestHome();
    if (originalInstallerStateRoot === undefined) delete process.env.ST_IOT_INSTALLER_STATE_ROOT;
    else process.env.ST_IOT_INSTALLER_STATE_ROOT = originalInstallerStateRoot;
}
