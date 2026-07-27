#!/usr/bin/env node

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
    DEFAULT_ELECTRON_MIRROR,
    DEFAULT_NPM_REGISTRY_MIRROR,
    controlPanelDependenciesReady,
    deployServerPlugin,
    electronPackageSpec,
    electronRuntimeReady,
    npmInstallEnvironment,
    npmSourcePlan,
    runNpmInstallWithFallback,
    shouldReuseDependencies,
    strictRuntimeEnvironment,
    validateInstallerSourceUrl,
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
            'invalid and credential-bearing source URLs fail closed',
            'npm exit zero cannot hide an incomplete dependency tree',
            'runtime-only installs omit development packages in install and verification',
            'control terminal readiness uses the same production dependency scope',
            'mirror fallback can be explicitly disabled',
        ],
    }, null, 2));
} finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
}
