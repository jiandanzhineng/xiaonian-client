#!/usr/bin/env node

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const {
    acquireSillyTavern,
    defaultInstallDir,
    readReleaseManifest,
    validateSillyTavernInstall,
} = require('./sillytavern-acquisition');

const ROOT_DIR = path.resolve(__dirname, '..');
const PLUGIN_ID = 'st-iot-bridge';
const INSTALLER_MINIMUM_NODE_MAJOR = 20;
const REQUIRED_PLUGIN_DEPS = ['express', 'node-fetch'];
const REQUIRED_SILLYTAVERN_DEPS = ['express', 'node-persist'];
const CONTROL_PANEL_PORT = normalizePort(process.env.ST_IOT_CONTROL_PANEL_PORT) || 3000;
const DEFAULT_SILLYTAVERN_PORT = 8001;
const DEFAULT_NPM_REGISTRY_MIRROR = 'https://registry.npmmirror.com';
const DEFAULT_ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/';
const NPM_BACKUP_DIRNAME = '.node_modules.st-iot-backup';
const MANAGED_PLUGIN_FILES = ['index.js', '.env.example', 'package.json', 'package-lock.json', 'install.sh', 'install-integrated.sh', 'install-integrated.cmd', 'install-macos.command', 'install-windows.cmd', 'install-windows.ps1', 'test-smoke.js', 'test-install.js', 'test-installer-node.js', 'test-installer-runtime.js', 'test-installer-sources.js', 'test-node-bootstrap.js', 'test-sillytavern-acquisition.js'];
const MANAGED_PLUGIN_DIRS = ['src', 'ui', 'scripts', 'docs'];

function readOption(name) {
    const index = process.argv.indexOf(name);
    return index >= 0 ? process.argv[index + 1] || '' : '';
}

function readOptions(name) {
    const values = [];
    for (let index = 0; index < process.argv.length; index += 1) {
        if (process.argv[index] === name && process.argv[index + 1]) values.push(process.argv[index + 1]);
    }
    return values;
}

function hasOption(name) {
    return process.argv.includes(name);
}

function isInteractive() {
    return !hasOption('--no-tty')
        && process.env.CI !== '1'
        && Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

function uniquePaths(paths) {
    return Array.from(new Set(paths.filter(Boolean).map((item) => path.resolve(item))));
}

function isSillyTavernDir(candidate) {
    return fs.existsSync(path.join(candidate, 'default', 'config.yaml'))
        || (fs.existsSync(path.join(candidate, 'config.yaml')) && fs.existsSync(path.join(candidate, 'public')));
}

function parseNodeMajor(version) {
    const match = String(version || '').trim().match(/^v?(\d+)/i);
    const major = match ? Number.parseInt(match[1], 10) : NaN;
    return Number.isInteger(major) ? major : null;
}

function minimumNodeMajorFromRange(range) {
    const value = String(range || '').trim();
    if (!value) return null;
    if (value === '*' || /^(?:<=?\s*)?\d+\.x$/i.test(value)) {
        return value === '*' ? 0 : parseNodeMajor(value.replace(/^<=?\s*/, ''));
    }

    const majors = [];
    for (const alternative of value.split('||')) {
        const match = alternative.match(/(?:^|\s)(>=|>|\^|~|=)?\s*v?(\d+)(?=\.|\s|$|x)/i);
        if (!match) continue;
        const major = Number.parseInt(match[2], 10);
        if (Number.isInteger(major)) majors.push(match[1] === '>' ? major + 1 : major);
    }
    if (majors.length) return Math.min(...majors);
    if (value.split('||').every((alternative) => /^\s*<=?\s*v?\d+/i.test(alternative))) return 0;
    return null;
}

function readSillyTavernNodeRequirement(stDir) {
    const fallback = {
        major: INSTALLER_MINIMUM_NODE_MAJOR,
        range: `>=${INSTALLER_MINIMUM_NODE_MAJOR}`,
        source: 'installer',
    };
    if (!stDir) return fallback;

    const packagePath = path.join(stDir, 'package.json');
    if (!fs.existsSync(packagePath)) return fallback;

    let packageJson;
    try {
        packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
    } catch (error) {
        throw new Error(`无法读取 SillyTavern 的 package.json：${error.message || error}`);
    }

    const range = String(packageJson?.engines?.node || '').trim();
    if (!range) return fallback;
    const targetMajor = minimumNodeMajorFromRange(range);
    if (!Number.isInteger(targetMajor)) {
        throw new Error(`无法识别 SillyTavern 的 Node.js 版本要求“${range}”，请按酒馆官方说明升级 Node.js 后重试。`);
    }
    return {
        major: Math.max(INSTALLER_MINIMUM_NODE_MAJOR, targetMajor),
        range,
        source: 'sillytavern',
    };
}

function assertNodeVersion({ stDir = '', runtimeVersion = process.version } = {}) {
    const major = parseNodeMajor(runtimeVersion);
    const requirement = readSillyTavernNodeRequirement(stDir);
    if (!Number.isInteger(major) || major < requirement.major) {
        const targetNote = requirement.source === 'sillytavern'
            ? `；当前 SillyTavern 声明为 ${requirement.range}`
            : '';
        throw new Error(`需要 Node.js ${requirement.major} 或更高版本，当前版本为 ${runtimeVersion || '未知'}${targetNote}。请先升级 Node.js，安装器尚未修改任何酒馆文件。`);
    }
    return requirement;
}

async function askForSillyTavernDir() {
    if (!isInteractive()) return '';

    const readline = require('readline/promises');
    const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
    try {
        const answer = await prompt.question('\n未自动找到 SillyTavern。请粘贴其安装目录，或直接按回车取消：\n> ');
        return answer.trim().replace(/^['"]|['"]$/g, '');
    } finally {
        prompt.close();
    }
}

async function resolveSillyTavernDir({ manifest: releaseManifest, acquire = acquireSillyTavern } = {}) {
    const explicit = readOption('--sillytavern-dir') || process.env.SILLYTAVERN_DIR || '';
    if (explicit) {
        const resolved = path.resolve(explicit);
        if (!isSillyTavernDir(resolved)) {
            throw new Error(`目录不是有效的 SillyTavern 安装目录：${resolved}`);
        }
        return resolved;
    }

    const requestedTarget = readOption('--install-sillytavern-dir') || process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR || '';
    const requestedArchive = readOption('--sillytavern-archive') || process.env.ST_IOT_SILLYTAVERN_ARCHIVE || '';

    if (!requestedTarget && !requestedArchive) {
        const home = os.homedir();
        const candidates = uniquePaths([
            path.join(home, 'SillyTavern-release'),
            path.join(home, 'SillyTavern'),
            path.join(home, 'Documents', 'SillyTavern-release'),
            path.join(home, 'Documents', 'SillyTavern'),
            path.join(home, 'Desktop', 'SillyTavern-release'),
            path.join(home, 'Desktop', 'SillyTavern'),
            path.join(home, 'Downloads', 'SillyTavern-release'),
            path.join(home, 'Downloads', 'SillyTavern'),
        ]);
        const detected = candidates.find(isSillyTavernDir);
        if (detected) return detected;
    }

    if (hasOption('--choose-existing-sillytavern')) {
        const selected = await askForSillyTavernDir();
        const resolved = path.resolve(selected);
        if (selected && isSillyTavernDir(resolved)) return resolved;
        if (!selected) throw new Error('未选择 SillyTavern，安装已取消。');
        throw new Error(`目录不是有效的 SillyTavern 安装目录：${resolved}`);
    }

    const manifest = releaseManifest || readReleaseManifest();
    const targetDir = path.resolve(
        requestedTarget
        || defaultInstallDir(),
    );
    const archivePath = requestedArchive;
    const optionUrls = readOptions('--sillytavern-url');
    const environmentUrls = String(process.env.ST_IOT_SILLYTAVERN_URLS || '').split(',').map((value) => value.trim()).filter(Boolean);

    console.log(`未找到现有 SillyTavern，将准备官方固定版本 ${manifest.version}。`);
    const result = await acquire({
        rootDir: ROOT_DIR,
        targetDir,
        archivePath,
        manifest,
        downloadUrls: optionUrls.length ? optionUrls : environmentUrls.length ? environmentUrls : undefined,
        allowDownload: !hasOption('--no-download-sillytavern'),
        onProgress: ({ message }) => {
            if (message) console.log(message);
        },
    });
    return result.directory;
}

function copy(source, target) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
}

function copyDirectory(source, target) {
    fs.rmSync(target, { recursive: true, force: true });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(source, target, { recursive: true, force: true });
}

function enableServerPlugins(stDir) {
    const configPath = path.join(stDir, 'config.yaml');
    const defaultConfigPath = path.join(stDir, 'default', 'config.yaml');

    if (!fs.existsSync(configPath) && fs.existsSync(defaultConfigPath)) {
        copy(defaultConfigPath, configPath);
    }
    if (!fs.existsSync(configPath)) {
        throw new Error(`未找到 config.yaml：${configPath}`);
    }

    const current = fs.readFileSync(configPath, 'utf8');
    const next = /^\s*enableServerPlugins:/m.test(current)
        ? current.replace(/^\s*enableServerPlugins:.*$/m, 'enableServerPlugins: true')
        : `${current.trimEnd()}\n\nenableServerPlugins: true\n`;
    fs.writeFileSync(configPath, next, 'utf8');
}

function normalizePort(value) {
    if (!String(value || '').trim()) return 0;
    const port = Number.parseInt(value, 10);
    return Number.isInteger(port) && port > 0 && port <= 65535 ? port : 0;
}

function setSillyTavernPort(stDir, port) {
    if (!port) return false;
    const configPath = path.join(stDir, 'config.yaml');
    if (!fs.existsSync(configPath)) return false;
    const current = fs.readFileSync(configPath, 'utf8');
    const next = /^\s*port:\s*\d+\s*$/m.test(current)
        ? current.replace(/^\s*port:\s*\d+\s*$/m, `port: ${port}`)
        : `${current.trimEnd()}\n\n# Server port\nport: ${port}\n`;
    if (next === current) return false;
    fs.writeFileSync(configPath, next, 'utf8');
    console.log(`已将 SillyTavern 端口设置为 ${port}，8000 可继续留给其他本地项目。`);
    return true;
}

function copyServerPlugin(pluginDir) {
    for (const file of MANAGED_PLUGIN_FILES.filter((candidate) => candidate !== 'package-lock.json')) {
        copy(path.join(ROOT_DIR, file), path.join(pluginDir, file));
    }
    const lockPath = path.join(ROOT_DIR, 'package-lock.json');
    if (fs.existsSync(lockPath)) copy(lockPath, path.join(pluginDir, 'package-lock.json'));
    for (const directory of MANAGED_PLUGIN_DIRS) {
        copyDirectory(path.join(ROOT_DIR, directory), path.join(pluginDir, directory));
    }

    const envPath = path.join(pluginDir, '.env');
    if (!fs.existsSync(envPath)) {
        copy(path.join(ROOT_DIR, '.env.example'), envPath);
        console.log('已创建安全默认配置，真实设备控制保持关闭。');
    }
}

function deployServerPlugin(pluginDir, { installImpl = installDependencies } = {}) {
    fs.mkdirSync(path.dirname(pluginDir), { recursive: true });
    const backupDir = fs.mkdtempSync(path.join(path.dirname(pluginDir), `.${PLUGIN_ID}-files-backup-`));
    const envExisted = fs.existsSync(path.join(pluginDir, '.env'));
    let filesModified = false;
    try {
        for (const entry of [...MANAGED_PLUGIN_FILES, ...MANAGED_PLUGIN_DIRS]) {
            const current = path.join(pluginDir, entry);
            if (!fs.existsSync(current)) continue;
            const backup = path.join(backupDir, entry);
            fs.mkdirSync(path.dirname(backup), { recursive: true });
            fs.cpSync(current, backup, { recursive: true, force: true });
        }
        filesModified = true;
        copyServerPlugin(pluginDir);
        installImpl(pluginDir);
    } catch (error) {
        if (filesModified) {
            for (const entry of [...MANAGED_PLUGIN_FILES, ...MANAGED_PLUGIN_DIRS]) {
                fs.rmSync(path.join(pluginDir, entry), { recursive: true, force: true });
                const backup = path.join(backupDir, entry);
                if (fs.existsSync(backup)) fs.cpSync(backup, path.join(pluginDir, entry), { recursive: true, force: true });
            }
            if (!envExisted) fs.rmSync(path.join(pluginDir, '.env'), { force: true });
        }
        throw error;
    } finally {
        fs.rmSync(backupDir, { recursive: true, force: true });
    }
}

function copyUiExtension(stDir) {
    const sourceDir = path.join(ROOT_DIR, 'ui');
    const currentDir = path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', PLUGIN_ID);
    const legacyDir = path.join(stDir, 'public', 'extensions', 'third-party', PLUGIN_ID);
    const files = ['extension.js', 'manifest.json', 'settings.html', 'style.css', 'dashboard.html'];

    for (const file of files) {
        const source = path.join(sourceDir, file);
        if (!fs.existsSync(source)) continue;
        copy(source, path.join(currentDir, file));
        if (fs.existsSync(legacyDir)) copy(source, path.join(legacyDir, file));
    }
}

function pluginDependenciesReady(pluginDir) {
    return REQUIRED_PLUGIN_DEPS.every((dependency) => {
        try {
            return fs.existsSync(path.join(pluginDir, 'node_modules', dependency, 'package.json'));
        } catch (_) {
            return false;
        }
    });
}

function validateInstallerSourceUrl(value, label = '依赖镜像') {
    let parsed;
    try {
        parsed = new URL(String(value || '').trim());
    } catch (error) {
        throw new Error(`${label}地址无效：${value}`, { cause: error });
    }
    const loopback = ['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname);
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback)) {
        throw new Error(`${label}必须使用 HTTPS，本机测试地址除外。`);
    }
    if (parsed.username || parsed.password) {
        throw new Error(`${label}不能在地址中包含账号或密码。`);
    }
    if (parsed.search || parsed.hash) {
        throw new Error(`${label}不能包含查询参数或片段。`);
    }
    return parsed.href.replace(/\/$/, '');
}

function packageRequiresElectron(directory = '') {
    try {
        const manifest = JSON.parse(fs.readFileSync(path.join(directory, 'package.json'), 'utf8'));
        return Boolean(manifest.dependencies?.electron || manifest.devDependencies?.electron);
    } catch (_) {
        return false;
    }
}

function electronPackageSpec(directory = '') {
    try {
        const lock = JSON.parse(fs.readFileSync(path.join(directory, 'package-lock.json'), 'utf8'));
        const version = String(lock.packages?.['node_modules/electron']?.version || '').trim();
        if (!/^\d+\.\d+\.\d+(?:[-+].+)?$/.test(version)) return null;
        const platform = process.platform === 'darwin' ? 'darwin' : process.platform === 'win32' ? 'win32' : process.platform;
        return {
            version,
            archive: `electron-v${version}-${platform}-${process.arch}.zip`,
        };
    } catch (_) {
        return null;
    }
}

function findElectronArchive(cacheDir, archive, maxDepth = 4) {
    if (!cacheDir || !archive) return '';
    const root = path.resolve(cacheDir);
    const queue = [{ directory: root, depth: 0 }];
    let visited = 0;
    while (queue.length && visited < 512) {
        const { directory, depth } = queue.shift();
        let entries;
        try {
            entries = fs.readdirSync(directory, { withFileTypes: true });
        } catch (_) {
            continue;
        }
        for (const entry of entries) {
            visited += 1;
            if (visited > 512) break;
            const target = path.join(directory, entry.name);
            if (entry.isFile() && entry.name === archive && fs.statSync(target).size > 0) return target;
            if (entry.isDirectory() && depth < maxDepth) queue.push({ directory: target, depth: depth + 1 });
        }
    }
    return '';
}

function npmSourcePlan({ directory = '', rootDir = ROOT_DIR, env = process.env } = {}) {
    const attempts = [];
    const platformCache = `${process.platform}-${process.arch}`;
    const offlineCache = uniquePaths([
        env.ST_IOT_NPM_CACHE,
        path.join(rootDir, 'offline', 'npm-cache', platformCache),
        path.join(rootDir, 'offline', 'npm-cache'),
    ]).find((candidate) => fs.statSync(path.join(candidate, '_cacache'), { throwIfNoEntry: false })?.isDirectory());
    const electronCacheCandidates = uniquePaths([
        env.ST_IOT_ELECTRON_CACHE,
        path.join(rootDir, 'offline', 'electron-cache', platformCache),
        path.join(rootDir, 'offline', 'electron-cache'),
    ]);

    const needsElectron = packageRequiresElectron(directory);
    const electronSpec = needsElectron ? electronPackageSpec(directory) : null;
    const electronCache = electronSpec
        ? electronCacheCandidates.find((candidate) => findElectronArchive(candidate, electronSpec.archive))
        : '';
    if (offlineCache && (!needsElectron || electronCache)) {
        attempts.push({
            id: 'offline-cache',
            label: '随包离线依赖',
            args: ['--offline', `--cache=${offlineCache}`],
            env: {
                npm_config_cache: offlineCache,
                npm_config_offline: 'true',
                ...(electronCache ? { electron_config_cache: electronCache } : {}),
            },
        });
    }

    const customElectronMirror = env.ST_IOT_ELECTRON_MIRROR
        ? validateInstallerSourceUrl(env.ST_IOT_ELECTRON_MIRROR, 'Electron 镜像') + '/'
        : '';
    const explicitRegistries = String(env.ST_IOT_NPM_REGISTRIES || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean)
        .map((value) => validateInstallerSourceUrl(value, 'npm 镜像'));
    const seenSourcePairs = new Set();
    for (const [index, registry] of explicitRegistries.entries()) {
        const electronMirror = needsElectron ? customElectronMirror : '';
        const sourceKey = `${registry}|${electronMirror}`;
        if (seenSourcePairs.has(sourceKey)) continue;
        seenSourcePairs.add(sourceKey);
        attempts.push({
            id: `user-registry-${index + 1}`,
            label: `用户依赖源 ${index + 1}`,
            args: [`--registry=${registry}`],
            env: {
                npm_config_registry: registry,
                ...(electronMirror ? { ELECTRON_MIRROR: electronMirror } : {}),
            },
        });
    }

    attempts.push({
        id: 'current-config',
        label: '当前依赖源',
        args: [],
        env: customElectronMirror ? { ELECTRON_MIRROR: customElectronMirror } : {},
    });

    const fallbackElectronMirror = needsElectron ? (customElectronMirror || DEFAULT_ELECTRON_MIRROR) : '';
    const fallbackKey = `${DEFAULT_NPM_REGISTRY_MIRROR}|${fallbackElectronMirror}`;
    if (env.ST_IOT_DISABLE_MIRRORS !== '1' && !seenSourcePairs.has(fallbackKey)) {
        attempts.push({
            id: 'domestic-mirror',
            label: '国内备用依赖源',
            args: [`--registry=${DEFAULT_NPM_REGISTRY_MIRROR}`],
            env: {
                npm_config_registry: DEFAULT_NPM_REGISTRY_MIRROR,
                ...(fallbackElectronMirror ? { ELECTRON_MIRROR: fallbackElectronMirror } : {}),
            },
        });
    }
    return attempts;
}

function dependencyTreeReady(directory, { omitDev = false, env = process.env, spawnImpl = spawnSync } = {}) {
    if (!fs.existsSync(path.join(directory, 'package.json'))) return false;
    const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const args = ['ls', '--depth=0', '--json'];
    if (omitDev) args.push('--omit=dev');
    const result = spawnImpl(npmCommand, args, {
        cwd: directory,
        stdio: 'pipe',
        encoding: 'utf8',
        env,
        windowsHide: true,
    });
    return !result.error && result.status === 0;
}

function runNpmInstallWithFallback({
    directory,
    omitDev = false,
    rootDir = ROOT_DIR,
    env = process.env,
    spawnImpl = spawnSync,
    logger = console,
} = {}) {
    const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const hasLockfile = fs.existsSync(path.join(directory, 'package-lock.json'));
    const baseArgs = [
        hasLockfile ? 'ci' : 'install',
        '--no-audit',
        '--no-fund',
        '--fetch-retries=1',
        '--fetch-retry-mintimeout=1000',
        '--fetch-retry-maxtimeout=3000',
        '--fetch-timeout=30000',
    ];
    if (omitDev) baseArgs.push('--omit=dev');

    const sources = npmSourcePlan({ directory, rootDir, env });
    const nodeModules = path.join(directory, 'node_modules');
    const backup = path.join(directory, NPM_BACKUP_DIRNAME);
    if (fs.existsSync(backup)) {
        fs.rmSync(nodeModules, { recursive: true, force: true });
        fs.renameSync(backup, nodeModules);
        logger.warn('检测到上次中断的依赖安装，已先恢复原依赖。');
    }
    const hadNodeModules = fs.existsSync(nodeModules);
    if (hadNodeModules) fs.renameSync(nodeModules, backup);

    const failures = [];
    let completed = null;
    try {
        for (const source of sources) {
            logger.log(`正在使用${source.label}准备依赖...`);
            const attemptEnv = {
                ...env,
                PUPPETEER_SKIP_DOWNLOAD: '1',
                ...source.env,
            };
            const result = spawnImpl(npmCommand, [...baseArgs, ...source.args], {
                cwd: directory,
                stdio: 'inherit',
                env: attemptEnv,
                windowsHide: true,
            });
            if (!result.error && result.status === 0
                && dependencyTreeReady(directory, { omitDev, env: attemptEnv, spawnImpl })) {
                completed = { ok: true, source: source.id, failures };
                break;
            }
            const detail = result.error?.message
                || (result.status === 0 ? '依赖树校验未通过' : `npm 退出代码 ${result.status ?? '未知'}`);
            failures.push({ source: source.id, label: source.label, detail });
            logger.warn(`${source.label}未完成，正在尝试下一来源。`);
        }
    } catch (error) {
        failures.push({ source: 'installer', label: '依赖安装事务', detail: error?.message || String(error) });
    }

    if (completed) {
        fs.rmSync(backup, { recursive: true, force: true });
        return completed;
    }
    fs.rmSync(nodeModules, { recursive: true, force: true });
    if (hadNodeModules && fs.existsSync(backup)) fs.renameSync(backup, nodeModules);
    return { ok: false, failures };
}

function formatNpmFailures(failures = []) {
    return failures.map((failure) => `${failure.label}：${failure.detail}`).join('；');
}

function installDependencies(pluginDir) {
    if (hasOption('--skip-npm-install') || process.env.ST_IOT_SKIP_NPM_INSTALL === '1') {
        console.log('已跳过依赖安装。');
        return;
    }
    if (!hasOption('--force-npm-install')
        && pluginDependenciesReady(pluginDir)
        && dependencyTreeReady(pluginDir, { omitDev: true })) {
        console.log('插件依赖已就绪，重新部署仅刷新插件文件。需要强制重装依赖时添加 --force-npm-install。');
        return;
    }

    const result = runNpmInstallWithFallback({ directory: pluginDir, omitDev: true });
    if (!result.ok) {
        const detail = formatNpmFailures(result.failures);
        throw new Error(`插件依赖安装失败（${detail}）。Node.js 已通过预检，请检查网络、磁盘空间、目录权限或上方 npm 错误后重试。`);
    }
}

function dependenciesReady(directory, dependencies) {
    return dependencies.every((dependency) => fs.existsSync(path.join(directory, 'node_modules', dependency, 'package.json')));
}

function prepareSillyTavernDependencies(stDir) {
    if (hasOption('--skip-sillytavern-npm-install') || hasOption('--skip-npm-install') || process.env.ST_IOT_SKIP_NPM_INSTALL === '1') {
        console.log('已跳过 SillyTavern 依赖安装。');
        return;
    }
    if (dependenciesReady(stDir, REQUIRED_SILLYTAVERN_DEPS)
        && dependencyTreeReady(stDir)) {
        console.log('SillyTavern 运行依赖已就绪。');
        return;
    }
    const result = runNpmInstallWithFallback({ directory: stDir });
    if (!result.ok || !dependenciesReady(stDir, REQUIRED_SILLYTAVERN_DEPS)) {
        const detail = formatNpmFailures(result.failures);
        throw new Error(`SillyTavern 本体已准备，但运行依赖安装失败（${detail}）。可重新运行继续，或改用包含依赖的离线发行包。`);
    }
}

function runNpmInstall(directory, { omitDev = false } = {}) {
    const result = runNpmInstallWithFallback({ directory, omitDev });
    if (!result.ok) {
        throw new Error(`控制终端依赖安装失败：${directory}。${formatNpmFailures(result.failures)}`);
    }
}

function latestMtimeMs(target) {
    if (!fs.existsSync(target)) return 0;
    const stat = fs.statSync(target);
    if (!stat.isDirectory()) return stat.mtimeMs;
    let latest = stat.mtimeMs;
    for (const entry of fs.readdirSync(target)) {
        latest = Math.max(latest, latestMtimeMs(path.join(target, entry)));
    }
    return latest;
}

function frontendBuildReady(frontendDir) {
    const output = path.join(frontendDir, 'dist', 'index.html');
    if (!fs.existsSync(output)) return false;
    const sourceMtime = Math.max(
        latestMtimeMs(path.join(frontendDir, 'src')),
        latestMtimeMs(path.join(frontendDir, 'patches')),
        ...['index.html', 'package.json', 'vite.config.ts', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json']
            .map((file) => latestMtimeMs(path.join(frontendDir, file))),
    );
    return fs.statSync(output).mtimeMs >= sourceMtime;
}

function buildControlPanelFrontend(controlPanelDir) {
    const frontendDir = path.join(controlPanelDir, 'frontend');
    if (frontendBuildReady(frontendDir)) {
        console.log('控制终端页面已是最新版本。');
        return;
    }
    const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const result = spawnSync(npmCommand, ['run', 'build'], {
        cwd: frontendDir,
        stdio: 'inherit',
        env: process.env,
    });
    if (result.error || result.status !== 0 || !frontendBuildReady(frontendDir)) {
        throw new Error('控制终端依赖已安装，但页面构建失败');
    }
}

function controlPanelDependenciesReady(controlPanelDir, {
    electronReadyImpl = electronRuntimeReady,
    dependencyTreeReadyImpl = dependencyTreeReady,
} = {}) {
    const electronBin = process.platform === 'win32'
        ? path.join(controlPanelDir, 'node_modules', '.bin', 'electron.cmd')
        : path.join(controlPanelDir, 'node_modules', '.bin', 'electron');
    return fs.existsSync(electronBin)
        && electronReadyImpl(controlPanelDir)
        && fs.existsSync(path.join(controlPanelDir, 'backend', 'node_modules', 'express', 'package.json'))
        && fs.existsSync(path.join(controlPanelDir, 'frontend', 'node_modules', 'vite', 'package.json'))
        && dependencyTreeReadyImpl(controlPanelDir, { omitDev: true })
        && dependencyTreeReadyImpl(path.join(controlPanelDir, 'backend'))
        && dependencyTreeReadyImpl(path.join(controlPanelDir, 'frontend'));
}

function electronRuntimeReady(controlPanelDir, { spawnImpl = spawnSync } = {}) {
    const electronDir = path.join(controlPanelDir, 'node_modules', 'electron');
    const pathFile = path.join(electronDir, 'path.txt');
    try {
        if (!fs.lstatSync(pathFile).isFile()) return false;
        const relativeExecutable = fs.readFileSync(pathFile, 'utf8').trim();
        if (!relativeExecutable || path.isAbsolute(relativeExecutable) || relativeExecutable.split(/[\\/]/).includes('..')) {
            return false;
        }
        const distDir = fs.realpathSync(path.join(electronDir, 'dist'));
        const executable = fs.realpathSync(path.resolve(distDir, relativeExecutable));
        const relativeToDist = path.relative(distDir, executable);
        if (!relativeToDist || relativeToDist.startsWith(`..${path.sep}`) || relativeToDist === '..' || path.isAbsolute(relativeToDist)) {
            return false;
        }
        if (!fs.statSync(executable).isFile()) return false;
        fs.accessSync(executable, process.platform === 'win32' ? fs.constants.F_OK : fs.constants.X_OK);
        const expectedVersion = String(JSON.parse(fs.readFileSync(path.join(electronDir, 'package.json'), 'utf8')).version || '');
        const version = spawnImpl(executable, ['--version'], {
            cwd: controlPanelDir,
            stdio: 'pipe',
            encoding: 'utf8',
            timeout: 10_000,
            windowsHide: true,
        });
        return !version.error && version.status === 0
            && String(version.stdout || version.stderr || '').trim().replace(/^v/, '') === expectedVersion;
    } catch (_) {
        return false;
    }
}

function isPortOpen(port, host = '127.0.0.1') {
    return new Promise((resolve) => {
        const socket = net.connect({ port, host });
        const done = (open) => {
            socket.destroy();
            resolve(open);
        };
        socket.once('connect', () => done(true));
        socket.once('error', () => done(false));
        socket.setTimeout(500, () => done(false));
    });
}

async function waitForPort(port, timeoutMs = 12_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (await isPortOpen(port)) return true;
        await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return false;
}

async function probeControlPanel(port, fetchImpl = fetch) {
    try {
        const response = await fetchImpl(`http://127.0.0.1:${port}/api/device-adapters/catalog`, { signal: AbortSignal.timeout(2_000) });
        if (!response.ok) return false;
        const payload = await response.json();
        return payload?.ok === true
            && Array.isArray(payload.adapters)
            && payload.adapters.some((adapter) => adapter?.adapterId === 'native-control-panel');
    } catch (_) {
        return false;
    }
}

async function waitForControlPanel(port, timeoutMs = 12_000, probeImpl = probeControlPanel) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (await probeImpl(port)) return true;
        await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return false;
}

async function startControlPanel(controlPanelDir, {
    port = CONTROL_PANEL_PORT,
    skipStart = hasOption('--no-start-control-panel'),
    isPortOpenImpl = isPortOpen,
    probeImpl = probeControlPanel,
    spawnImpl = spawn,
    waitImpl = waitForControlPanel,
} = {}) {
    if (await isPortOpenImpl(port)) {
        if (!(await probeImpl(port))) {
            throw new Error(`端口 ${port} 已被其他程序占用，安装器不会把它误认成控制终端。`);
        }
        return { startState: 'running' };
    }
    if (skipStart) return { startState: 'manual' };

    const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const child = spawnImpl(npmCommand, ['run', 'electron:prod'], {
        cwd: controlPanelDir,
        detached: true,
        stdio: 'ignore',
    });
    child.unref?.();
    if (!(await waitImpl(port))) {
        terminateStartedProcess(child);
        throw new Error(`控制终端已安装，但未能在 ${port} 端口完成身份与启动验证。请查看控制终端日志后重试。`);
    }
    console.log('控制终端已启动并通过身份检查。');
    return { startState: 'started' };
}

async function probeSillyTavern(port) {
    try {
        const response = await fetch(`http://127.0.0.1:${port}/csrf-token`, { signal: AbortSignal.timeout(2_000) });
        if (!response.ok) return false;
        const payload = await response.json();
        return typeof payload?.token === 'string' && payload.token.length >= 32;
    } catch (_) {
        return false;
    }
}

async function probeSillyTavernPlugin(port) {
    try {
        const response = await fetch(`http://127.0.0.1:${port}/api/plugins/${PLUGIN_ID}/status`, { signal: AbortSignal.timeout(3_000) });
        if (!response.ok) return false;
        const payload = await response.json();
        return payload?.ok === true;
    } catch (_) {
        return false;
    }
}

async function waitForSillyTavern(port, timeoutMs = 45_000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        if (await probeSillyTavern(port)) return true;
        await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return false;
}

function terminateStartedProcess(child) {
    if (!child?.pid) return;
    try {
        process.kill(child.pid, 'SIGTERM');
    } catch (_) {
        // The process may already have exited after reporting its startup error.
    }
}

async function startSillyTavern(stDir, port) {
    if (hasOption('--no-start-sillytavern')) return { state: 'skipped', port };
    if (await isPortOpen(port)) {
        if (!(await probeSillyTavern(port))) {
            throw new Error(`端口 ${port} 已被其他网站占用，安装器不会替换或误开。请关闭占用后重试。`);
        }
        if (!(await probeSillyTavernPlugin(port))) {
            throw new Error(`端口 ${port} 是 SillyTavern，但设备插件尚未加载。请重启酒馆后重新运行检查。`);
        }
        console.log(`SillyTavern 已在 ${port} 端口运行。插件服务端更新需要重启酒馆后生效。`);
        return { state: 'running', port };
    }

    const child = spawn(process.execPath, ['server.js'], {
        cwd: stDir,
        detached: true,
        stdio: 'ignore',
        env: process.env,
    });
    child.unref();
    if (!(await waitForSillyTavern(port))) {
        terminateStartedProcess(child);
        throw new Error(`SillyTavern 已安装但未能在 ${port} 端口完成启动验证。请查看酒馆日志后重新运行。`);
    }
    const stateDir = path.join(stDir, '.st-iot-bridge');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'sillytavern.pid'), `${child.pid}\n`, 'utf8');
    if (!(await probeSillyTavernPlugin(port))) {
        terminateStartedProcess(child);
        fs.rmSync(path.join(stateDir, 'sillytavern.pid'), { force: true });
        throw new Error(`SillyTavern 已启动，但设备插件没有在 ${port} 端口通过状态检查。请查看酒馆服务端日志。`);
    }
    console.log(`SillyTavern 已启动并确认运行在 http://127.0.0.1:${port}/。`);
    return { state: 'started', port, pid: child.pid };
}

async function prepareControlPanel() {
    if (hasOption('--skip-control-panel')) {
        return { available: false, skipped: true };
    }
    const controlPanelDir = path.join(ROOT_DIR, 'integrations', 'control-panel');
    if (!fs.existsSync(path.join(controlPanelDir, 'package.json'))) {
        console.log('当前安装包不含控制终端源码；保留现有控制终端配置。');
        return { available: false, skipped: false };
    }

    if (hasOption('--skip-npm-install') || process.env.ST_IOT_SKIP_NPM_INSTALL === '1') {
        console.log('已跳过控制终端依赖与 BLE 运行时准备。');
        return { available: true, skipped: true, controlPanelDir };
    }

    console.log('\n正在准备本机控制终端...');
    if (!controlPanelDependenciesReady(controlPanelDir)) {
        runNpmInstall(controlPanelDir, { omitDev: true });
        runNpmInstall(path.join(controlPanelDir, 'backend'));
        runNpmInstall(path.join(controlPanelDir, 'frontend'));
    } else {
        console.log('控制终端依赖已就绪。');
    }

    if (!controlPanelDependenciesReady(controlPanelDir)) {
        throw new Error('控制终端依赖安装结束，但完整依赖树或 Electron 运行文件仍未就绪。');
    }

    buildControlPanelFrontend(controlPanelDir);

    let bleState = 'ready';
    if (process.platform !== 'win32') {
        const runtime = spawnSync(process.execPath, [path.join(controlPanelDir, 'tools', 'setup-runtime.js')], {
            cwd: controlPanelDir,
            stdio: 'inherit',
        });
        if (runtime.error || runtime.status !== 0) {
            throw new Error('控制终端已安装，但 BLE 运行时准备失败');
        }
    } else {
        bleState = 'mqtt-only';
        console.warn('Windows 当前已完成 MQTT 设备接入；本机 BLE 尚未交付，本次安装不会把 BLE 标为完成。');
    }

    const started = await startControlPanel(controlPanelDir);
    return { available: true, skipped: false, controlPanelDir, bleState, ...started };
}

function printHelp() {
    console.log('用法：node scripts/install-plugin.js [--sillytavern-dir <已有目录>] [--install-sillytavern-dir <新目录>] [--sillytavern-archive <离线包>] [--sillytavern-url <镜像>] [--no-download-sillytavern] [--sillytavern-port <端口>] [--skip-npm-install] [--skip-sillytavern-npm-install] [--force-npm-install] [--skip-control-panel] [--no-start-control-panel] [--no-start-sillytavern] [--no-tty]');
    console.log('不传目录时，安装器会先查找现有酒馆；找不到则优先使用离线包，否则下载固定官方版本。');
}

async function main() {
    if (hasOption('--help') || hasOption('-h')) {
        printHelp();
        return;
    }

    assertNodeVersion();
    const stDir = await resolveSillyTavernDir();
    validateSillyTavernInstall(stDir);
    const nodeRequirement = assertNodeVersion({ stDir });
    const pluginDir = path.join(stDir, 'plugins', PLUGIN_ID);
    const sillyTavernPort = normalizePort(readOption('--sillytavern-port') || process.env.ST_IOT_SILLYTAVERN_PORT || DEFAULT_SILLYTAVERN_PORT);

    console.log('ST IoT Bridge 安装器');
    console.log(`SillyTavern：${stDir}`);
    console.log(`Node.js：${process.version}（安装要求 ${nodeRequirement.range}）`);

    prepareSillyTavernDependencies(stDir);
    deployServerPlugin(pluginDir);
    enableServerPlugins(stDir);
    setSillyTavernPort(stDir, sillyTavernPort);
    copyUiExtension(stDir);
    const sillyTavern = await startSillyTavern(stDir, sillyTavernPort);
    const controlPanel = await prepareControlPanel();

    const controlPanelStep = controlPanel.startState === 'started'
        ? '控制终端已启动；'
        : controlPanel.startState === 'running'
            ? '控制终端已在运行；'
            : controlPanel.available && !controlPanel.skipped
                ? '控制终端已准备，请手动启动；'
                : '启动控制终端，';

    console.log('\n安装完成。');
    const sillyTavernStep = sillyTavern.state === 'running'
        ? '1. 重启正在运行的 SillyTavern，使服务端插件更新生效。'
        : sillyTavern.state === 'started'
            ? `1. SillyTavern 已启动：http://127.0.0.1:${sillyTavernPort}/。`
            : `1. 已按要求跳过 SillyTavern 自动启动；请从 ${sillyTavernPort} 端口启动或重启，以加载本次更新。`;
    console.log(sillyTavernStep);
    console.log(`2. ${controlPanelStep}在“设备接入”确认真机在线。`);
    console.log('3. 在酒馆主聊天页完成安全确认，然后使用真机 HUD。');
    console.log('4. 控制终端左侧“使用指南”提供设备接入、模型配置和问题排查说明。');
    console.log(`5. 需要诊断时运行：cd "${pluginDir}" && ${process.platform === 'win32' ? 'npm.cmd' : 'npm'} run doctor`);
}

module.exports = {
    DEFAULT_ELECTRON_MIRROR,
    DEFAULT_NPM_REGISTRY_MIRROR,
    INSTALLER_MINIMUM_NODE_MAJOR,
    assertNodeVersion,
    controlPanelDependenciesReady,
    deployServerPlugin,
    dependencyTreeReady,
    electronPackageSpec,
    electronRuntimeReady,
    findElectronArchive,
    minimumNodeMajorFromRange,
    npmSourcePlan,
    parseNodeMajor,
    readSillyTavernNodeRequirement,
    prepareSillyTavernDependencies,
    probeControlPanel,
    probeSillyTavern,
    probeSillyTavernPlugin,
    resolveSillyTavernDir,
    runNpmInstallWithFallback,
    startControlPanel,
    startSillyTavern,
    validateInstallerSourceUrl,
};

if (require.main === module) {
    main().catch((error) => {
        console.error(`\n安装未完成：${error.message || error}`);
        process.exitCode = 1;
    });
}
