#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const originalHome = process.env.HOME;
const originalUserProfile = process.env.USERPROFILE;
const testHome = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-installer-home-'));
const cleanupTestHome = () => {
    try { fs.rmSync(testHome, { recursive: true, force: true }); } catch (_) {}
};
process.env.HOME = testHome;
process.env.USERPROFILE = testHome;
process.once('exit', cleanupTestHome);
const {
    DEFAULT_ELECTRON_MIRROR,
    DEFAULT_NPM_REGISTRY_MIRROR,
    acquireInstallLock,
    acquireInstallerLease,
    aggregateInstallErrors,
    controlPanelDependenciesReady,
    deployServerPlugin,
    assertSillyTavernManagedPathsSafe,
    createManagedInstallTransaction,
    electronPackageSpec,
    electronRuntimeReady,
    npmInstallEnvironment,
    npmSourcePlan,
    interruptedInstallTransactions,
    recoverInterruptedInstallTransactions,
    replaceTopLevelScalar,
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
            if (args[0] === 'ls') return { status: fallbackInstalled ? 0 : 1 };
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
            if (args[0] === 'ls') return { status: offlineInstalled ? 0 : 1 };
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
            return { status: args[0] === 'ls' ? 1 : 0 };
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
            if (args[0] === 'ls') return { status: productionInstalled ? 0 : 1 };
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
            if (args[0] !== 'ls') {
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

    const pluginRollbackDir = path.join(tempDir, 'plugin-rollback');
    fs.mkdirSync(path.join(pluginRollbackDir, 'src'), { recursive: true });
    fs.mkdirSync(path.join(pluginRollbackDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(pluginRollbackDir, 'index.js'), 'old plugin');
    fs.writeFileSync(path.join(pluginRollbackDir, 'src', 'old.js'), 'old source');
    fs.writeFileSync(path.join(pluginRollbackDir, '.env'), 'IOT_ENABLED=true\n');
    fs.writeFileSync(path.join(pluginRollbackDir, 'logs', 'audit.log'), 'preserved audit\n');
    assert.throws(() => deployServerPlugin(pluginRollbackDir, {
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
    const transaction = createManagedInstallTransaction(transactionalSillyTavern);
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

    const installerModulePath = path.join(__dirname, 'scripts', 'install-plugin.js');
    const leaseProbe = spawnSync(process.execPath, ['-e', [
        `const { spawn } = require('child_process');`,
        `const net = require('net');`,
        `const { acquireInstallerLease } = require(${JSON.stringify(installerModulePath)});`,
        `(async () => {`,
        `  const unrelated = net.createServer((socket) => socket.destroy());`,
        `  const candidate = net.createServer();`,
        `  const listen = (server) => new Promise((resolve, reject) => { server.once('error', reject); server.listen({ host: '127.0.0.1', port: 0 }, resolve); });`,
        `  const close = (server) => new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));`,
        `  await listen(unrelated);`,
        `  await listen(candidate);`,
        `  const ports = [unrelated.address().port, candidate.address().port];`,
        `  await close(candidate);`,
        `  const first = await acquireInstallerLease({ ports });`,
        `  if (first.port !== ports[1] || first.ports.length !== 1) process.exit(30);`,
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

    const rollbackFailureTransaction = createManagedInstallTransaction(transactionalSillyTavern);
    fs.writeFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'corrupted again\n');
    const originalCpSync = fs.cpSync;
    fs.cpSync = (source, target, options) => {
        if (source.startsWith(rollbackFailureTransaction.backupRoot) && target.endsWith('config.yaml')) {
            throw new Error('injected rollback copy failure');
        }
        return originalCpSync(source, target, options);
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
        fs.cpSync = originalCpSync;
        rollbackFailureTransaction.rollback();
    }
    assert.strictEqual(fs.readFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'utf8'), 'enableServerPlugins: false\n');
    assert.strictEqual(fs.existsSync(rollbackFailureTransaction.backupRoot), false);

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
    assert.strictEqual(recoverInterruptedInstallTransactions(interrupted), true);
    assert.strictEqual(fs.readFileSync(path.join(transactionalSillyTavern, 'config.yaml'), 'utf8'), 'enableServerPlugins: false\n');
    assert.strictEqual(fs.existsSync(crashRecoveryTransaction.backupRoot), false);

    const guardedRecoveryTransaction = createManagedInstallTransaction(transactionalSillyTavern);
    const guardedManifestPath = path.join(guardedRecoveryTransaction.backupRoot, 'transaction.json');
    const guardedTokenPath = path.join(guardedRecoveryTransaction.backupRoot, 'owner-token');
    const guardedManifestBody = fs.readFileSync(guardedManifestPath, 'utf8');
    const guardedTokenBody = fs.readFileSync(guardedTokenPath, 'utf8');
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
            'transaction cleanup and rollback faults preserve recoverable backups',
            'interrupted transactions recover from persisted manifests before retry',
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
    if (originalHome === undefined) delete process.env.HOME;
    else process.env.HOME = originalHome;
    if (originalUserProfile === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = originalUserProfile;
}
