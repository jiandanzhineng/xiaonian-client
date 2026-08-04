#!/usr/bin/env node

const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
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
const {
    electronCacheDirectory,
    releaseSpecs,
    verifyOfflineAssetManifest,
} = require('./offline-assets');
const {
    resolveNpmInvocation,
    spawnNpm,
    spawnNpmSync,
} = require('./npm-runtime');

const ROOT_DIR = path.resolve(__dirname, '..');
const PLUGIN_ID = 'st-iot-bridge';
const INSTALLER_MINIMUM_NODE_MAJOR = 20;
const REQUIRED_PLUGIN_DEPS = ['express', 'node-fetch'];
const REQUIRED_SILLYTAVERN_DEPS = ['express', 'node-persist'];
const CONTROL_PANEL_PORT = normalizePort(process.env.ST_IOT_CONTROL_PANEL_PORT) || 3000;
const DEFAULT_SILLYTAVERN_PORT = 8001;
const INSTALLER_LEASE_PORT = 43879;
const INSTALLER_LEASE_MAGIC = 'ST_IOT_BRIDGE_INSTALLER_LEASE_V1';
const INSTALLER_READY_MESSAGE_TYPE = 'st-iot-installer-ready-v1';
const INSTALLER_READY_ACK_TYPE = 'st-iot-installer-ready-ack-v1';
const INSTALLER_READY_ACK_TIMEOUT_MS = 5000;
const INSTALLER_LEASE_PROBE_TIMEOUT_MS = 750;
const INSTALLER_LEASE_REQUEST_TIMEOUT_MS = 1000;
const PROCESS_IDENTITY_TIMEOUT_MS = 1000;
const WINDOWS_PROCESS_IDENTITY_TIMEOUT_MS = 5000;
const DEFAULT_NPM_REGISTRY_MIRROR = 'https://registry.npmmirror.com';
const DEFAULT_ELECTRON_MIRROR = 'https://npmmirror.com/mirrors/electron/';
const NPM_BACKUP_DIRNAME = '.node_modules.st-iot-backup';
const OFFLINE_SNAPSHOT_DIRS = new Set();
const ACTIVE_INSTALL_LOCK_RELEASES = new Set();
const ACTIVE_INSTALL_TRANSACTIONS = new Set();
const MANAGED_PLUGIN_FILES = ['index.js', '.env.example', 'package.json', 'package-lock.json', 'install.sh', 'install-integrated.sh', 'install-integrated.cmd', 'install-macos.command', 'install-windows.cmd', 'install-windows.ps1', 'test-smoke.js', 'test-install.js', 'test-tool-text-fallback.js', 'test-installer-node.js', 'test-installer-runtime.js', 'test-installer-sources.js', 'test-node-bootstrap.js', 'test-sillytavern-acquisition.js'];
const MANAGED_PLUGIN_DIRS = ['src', 'ui', 'scripts', 'docs'];
const MANAGED_UI_FILES = ['extension.js', 'manifest.json', 'settings.html', 'style.css', 'dashboard.html'];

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

function requireOfflineMode(env = process.env) {
    return hasOption('--require-offline') || env.ST_IOT_REQUIRE_OFFLINE === '1';
}

function shouldReuseDependencies(ready, { force = false, env = process.env } = {}) {
    return Boolean(ready) && !force && !requireOfflineMode(env);
}

function copyVerifiedTree(source, destination) {
    fs.mkdirSync(destination, { recursive: true, mode: 0o700 });
    for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
        const from = path.join(source, entry.name);
        const to = path.join(destination, entry.name);
        const stat = fs.lstatSync(from);
        if (stat.isSymbolicLink()) throw new Error(`离线资源包含符号链接：${from}`);
        if (stat.isDirectory()) {
            copyVerifiedTree(from, to);
        } else if (stat.isFile()) {
            try {
                fs.copyFileSync(from, to, fs.constants.COPYFILE_FICLONE || 0);
            } catch (_) {
                fs.copyFileSync(from, to);
            }
        } else {
            throw new Error(`离线资源包含不支持的文件类型：${from}`);
        }
    }
}

function makeTreeReadOnly(root) {
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        const target = path.join(root, entry.name);
        if (entry.isDirectory()) makeTreeReadOnly(target);
        else fs.chmodSync(target, 0o444);
    }
    fs.chmodSync(root, 0o555);
}

function makeTreeWritable(root) {
    const stat = fs.lstatSync(root, { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isDirectory()) {
        fs.chmodSync(root, 0o700);
        for (const entry of fs.readdirSync(root)) makeTreeWritable(path.join(root, entry));
    } else {
        fs.chmodSync(root, 0o600);
    }
}

function cleanupOfflineSnapshots() {
    for (const directory of OFFLINE_SNAPSHOT_DIRS) {
        try {
            makeTreeWritable(directory);
            fs.rmSync(directory, { recursive: true, force: true });
        } catch (_) {
            // The OS temporary-directory cleanup remains a final fallback.
        }
    }
    OFFLINE_SNAPSHOT_DIRS.clear();
}

function cleanupInstallLocks() {
    for (const release of [...ACTIVE_INSTALL_LOCK_RELEASES]) {
        try { release(); } catch (_) {}
    }
}

function cleanupInstallTransactions() {
    for (const transaction of [...ACTIVE_INSTALL_TRANSACTIONS]) {
        try {
            transaction.rollback();
        } catch (error) {
            console.error(`安装事务未能自动恢复：${error.message || error}`);
        }
    }
    return ACTIVE_INSTALL_TRANSACTIONS.size === 0;
}

process.once('exit', () => {
    const recovered = cleanupInstallTransactions();
    cleanupOfflineSnapshots();
    if (recovered) cleanupInstallLocks();
    else console.error('安装锁因恢复未完成而保留，已阻止后续安装覆盖恢复材料。');
});

function registerOfflineCleanupSignals() {
    for (const [signal, exitCode] of [['SIGINT', 130], ['SIGTERM', 143]]) {
        process.once(signal, () => {
            const recovered = cleanupInstallTransactions();
            cleanupOfflineSnapshots();
            if (recovered) cleanupInstallLocks();
            else console.error('安装锁因恢复未完成而保留，已阻止后续安装覆盖恢复材料。');
            process.exit(exitCode);
        });
    }
}

async function assertOfflineBundle({ rootDir = ROOT_DIR } = {}) {
    const assetsRoot = path.join(rootDir, 'offline');
    try {
        const result = await verifyOfflineAssetManifest({ assetsRoot, sourceRoot: rootDir });
        const snapshotParent = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-offline-snapshot-'));
        OFFLINE_SNAPSHOT_DIRS.add(snapshotParent);
        const snapshotRoot = path.join(snapshotParent, 'offline');
        copyVerifiedTree(assetsRoot, snapshotRoot);
        const snapshotResult = await verifyOfflineAssetManifest({ assetsRoot: snapshotRoot, sourceRoot: rootDir });
        const specs = releaseSpecs(rootDir);
        process.env.ST_IOT_SILLYTAVERN_ARCHIVE = path.join(snapshotRoot, specs.sillyTavern.archiveFile);
        process.env.ST_IOT_NPM_CACHE = path.join(snapshotRoot, 'npm-cache', specs.key);
        process.env.ST_IOT_ELECTRON_CACHE = path.join(snapshotRoot, 'electron-cache', specs.key);
        process.env.ST_IOT_PYTHON_RUNTIME_ARCHIVE = path.join(snapshotRoot, specs.python.artifact.file);
        process.env.ST_IOT_PYTHON_WHEELHOUSE = path.join(snapshotRoot, 'python-wheels', specs.key);
        process.env.ST_IOT_OFFLINE_SNAPSHOT = snapshotRoot;
        makeTreeReadOnly(snapshotRoot);
        process.env.ST_IOT_REQUIRE_OFFLINE = '1';
        process.env.ST_IOT_DISABLE_MIRRORS = '1';
        console.log(`离线发行资源校验通过：${snapshotResult.platformKey}，${snapshotResult.fileCount} 个文件。`);
        return { ...result, snapshotRoot };
    } catch (error) {
        throw new Error(`完整离线资源校验失败，安装器尚未修改任何酒馆文件：${error.message || error}`);
    }
}

function isInteractive() {
    return !hasOption('--no-tty')
        && process.env.CI !== '1'
        && Boolean(process.stdin.isTTY && process.stdout.isTTY);
}

function installerStateRoot({ stateRoot = process.env.ST_IOT_INSTALLER_STATE_ROOT } = {}) {
    if (stateRoot) {
        if (typeof stateRoot !== 'string' || !path.isAbsolute(stateRoot)) {
            throw new Error('安装器状态根目录必须是绝对路径。');
        }
        return path.resolve(stateRoot);
    }
    return process.platform === 'win32'
        ? path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'ST-IoT-Bridge', 'installer')
        : path.join(os.homedir(), '.cache', 'st-iot-bridge', 'installer');
}

function installerTransactionsRoot({ syncPath = fsyncPath } = {}) {
    const root = path.join(installerStateRoot(), 'transactions');
    const stat = ensureDirectoryPathDurable(root, { mode: 0o700, syncPath });
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw new Error(`安装事务根目录必须是普通目录：${root}`);
    }
    assertPrivateManagedDirectory(root, stat, { privateOnly: true });
    return root;
}

function uniquePaths(paths) {
    return Array.from(new Set(paths.filter(Boolean).map((item) => path.resolve(item))));
}

function installErrorCode(errors, seen = new Set()) {
    for (const error of errors.filter(Boolean)) {
        if (seen.has(error)) continue;
        seen.add(error);
        if (typeof error.code === 'string' && error.code) return error.code;
        if (Array.isArray(error.errors)) {
            const nested = installErrorCode(error.errors, seen);
            if (nested) return nested;
        }
    }
    return '';
}

function installErrorRecoveryPaths(errors, seen = new Set()) {
    const paths = [];
    for (const error of errors.filter(Boolean)) {
        if (seen.has(error)) continue;
        seen.add(error);
        if (typeof error.recoveryPath === 'string' && error.recoveryPath) paths.push(error.recoveryPath);
        if (Array.isArray(error.recoveryPaths)) paths.push(...error.recoveryPaths);
        if (Array.isArray(error.errors)) paths.push(...installErrorRecoveryPaths(error.errors, seen));
    }
    return uniquePaths(paths);
}

function aggregateInstallErrors(errors, message, { code = '', recoveryPaths = [] } = {}) {
    const failures = errors.filter(Boolean);
    const aggregate = new AggregateError(failures, message);
    const paths = uniquePaths([...recoveryPaths, ...installErrorRecoveryPaths(failures)]);
    aggregate.code = code || installErrorCode(failures) || 'INSTALL_FAILED';
    if (paths.length) {
        aggregate.recoveryPath = paths[0];
        aggregate.recoveryPaths = paths;
    }
    return aggregate;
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
        allowDownload: !hasOption('--no-download-sillytavern') && !requireOfflineMode(),
        onProgress: ({ message }) => {
            if (message) console.log(message);
        },
    });
    return result.directory;
}

function assertManagedPathWithinRoot(rootDir, targetPath, label = '安装目标') {
    const root = path.resolve(rootDir);
    const target = path.resolve(targetPath);
    if (target !== root && !target.startsWith(`${root}${path.sep}`)) {
        throw new Error(`${label}超出 SillyTavern 安装目录：${target}`);
    }

    const rootStat = fs.lstatSync(root);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
        throw new Error(`SillyTavern 安装目录不能是符号链接或特殊文件：${root}`);
    }
    assertPrivateManagedDirectory(root, rootStat);
    const realRoot = fs.realpathSync(root);
    let current = root;
    for (const segment of path.relative(root, target).split(path.sep).filter(Boolean)) {
        current = path.join(current, segment);
        let stat;
        try {
            stat = fs.lstatSync(current);
        } catch (error) {
            if (error?.code === 'ENOENT') break;
            throw error;
        }
        if (stat.isSymbolicLink()) {
            throw new Error(`${label}路径中不能包含符号链接：${current}`);
        }
        if (stat.isDirectory()) assertPrivateManagedDirectory(current, stat);
        const realCurrent = fs.realpathSync(current);
        if (realCurrent !== realRoot && !realCurrent.startsWith(`${realRoot}${path.sep}`)) {
            throw new Error(`${label}解析后超出 SillyTavern 安装目录：${current}`);
        }
    }
    return target;
}

function assertPrivateManagedDirectory(directory, stat = fs.lstatSync(directory), { privateOnly = false } = {}) {
    if (process.platform === 'win32' || typeof process.getuid !== 'function') return;
    if (stat.uid !== process.getuid()) {
        throw new Error(`安装目标目录不属于当前用户：${directory}`);
    }
    if ((stat.mode & 0o022) !== 0) {
        throw new Error(`安装目标目录允许其他用户写入，已拒绝安装：${directory}`);
    }
    if (privateOnly && (stat.mode & 0o077) !== 0) {
        throw new Error(`安装恢复目录权限过宽，已拒绝使用：${directory}`);
    }
}

function managedInstallTargets(stDir) {
    return [
        { label: '酒馆配置', target: path.join(stDir, 'config.yaml') },
        { label: '默认配置', target: path.join(stDir, 'default', 'config.yaml') },
        { label: '服务端插件', target: path.join(stDir, 'plugins', PLUGIN_ID) },
        { label: '酒馆 HUD', target: path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', PLUGIN_ID) },
        { label: '兼容版酒馆 HUD', target: path.join(stDir, 'public', 'extensions', 'third-party', PLUGIN_ID) },
        { label: '安装状态', target: path.join(stDir, '.st-iot-bridge') },
        { label: '安装锁', target: path.join(stDir, '.st-iot-bridge-install.lock') },
    ];
}

function assertSillyTavernManagedPathsSafe(stDir) {
    for (const item of managedInstallTargets(stDir)) {
        assertManagedPathWithinRoot(stDir, item.target, item.label);
    }
    const pluginDir = path.join(stDir, 'plugins', PLUGIN_ID);
    for (const entry of [...MANAGED_PLUGIN_FILES, ...MANAGED_PLUGIN_DIRS, '.env']) {
        assertManagedPathWithinRoot(stDir, path.join(pluginDir, entry), `服务端插件 ${entry}`);
    }
    for (const base of [
        path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', PLUGIN_ID),
        path.join(stDir, 'public', 'extensions', 'third-party', PLUGIN_ID),
    ]) {
        for (const file of MANAGED_UI_FILES) {
            assertManagedPathWithinRoot(stDir, path.join(base, file), `酒馆 HUD ${file}`);
        }
    }
    return true;
}

function readPathStat(target) {
    try { return fs.lstatSync(target); } catch (error) {
        if (error?.code === 'ENOENT') return null;
        throw error;
    }
}

function captureDirectoryIdentity(directory) {
    const stat = fs.lstatSync(directory);
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw new Error(`安装目标父目录不是普通目录：${directory}`);
    }
    assertPrivateManagedDirectory(directory, stat);
    return {
        directory: path.resolve(directory),
        realpath: fs.realpathSync(directory),
        dev: stat.dev,
        ino: stat.ino,
    };
}

function assertDirectoryIdentity(expected) {
    const actual = captureDirectoryIdentity(expected.directory);
    if (actual.realpath !== expected.realpath || actual.dev !== expected.dev || actual.ino !== expected.ino) {
        throw new Error(`安装目标父目录在写入期间发生变化：${expected.directory}`);
    }
}

function fsyncPath(target, {
    platform = process.platform,
    openSync = fs.openSync,
    fsyncSync = fs.fsyncSync,
    closeSync = fs.closeSync,
} = {}) {
    let descriptor;
    const failures = [];
    try {
        descriptor = openSync(target, platform === 'win32' ? 'r+' : 'r');
        fsyncSync(descriptor);
    } catch (error) {
        failures.push(error);
    }
    if (descriptor !== undefined) {
        try { closeSync(descriptor); } catch (error) { failures.push(error); }
    }
    if (failures.length) {
        const codes = failures.map((error) => error?.code).filter(Boolean).join(', ');
        const failure = new AggregateError(
            failures,
            `无法确认安装路径已持久化：${path.resolve(target)}${codes ? `（${codes}）` : ''}`,
        );
        failure.code = 'INSTALL_DURABILITY_UNAVAILABLE';
        failure.path = path.resolve(target);
        throw failure;
    }
    return true;
}

function ensureDirectoryPathDurable(directory, {
    mode = 0o700,
    syncPath = fsyncPath,
} = {}) {
    const target = path.resolve(directory);
    const missing = [];
    let cursor = target;
    while (!readPathStat(cursor)) {
        missing.push(cursor);
        const parent = path.dirname(cursor);
        if (parent === cursor) throw new Error(`无法找到安装目录的现有祖先：${target}`);
        cursor = parent;
    }
    for (const candidate of missing.reverse()) {
        try {
            fs.mkdirSync(candidate, { mode });
        } catch (error) {
            if (error?.code !== 'EEXIST') throw error;
        }
        const stat = fs.lstatSync(candidate);
        if (stat.isSymbolicLink() || !stat.isDirectory()) {
            throw new Error(`安装状态路径包含非普通目录：${candidate}`);
        }
        syncPath(candidate);
        syncPath(path.dirname(candidate));
    }
    const stat = fs.lstatSync(target);
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw new Error(`安装状态路径包含非普通目录：${target}`);
    }
    if (!missing.length) {
        syncPath(target);
        syncPath(path.dirname(target));
    }
    return stat;
}

function syncManagedParentAfterRemoval(rootDir, target, label, { syncPath = fsyncPath } = {}) {
    assertManagedPathWithinRoot(rootDir, target, label);
    const root = path.resolve(rootDir);
    let directory = path.dirname(path.resolve(target));
    while (!readPathStat(directory)) {
        if (directory === root) break;
        const parent = path.dirname(directory);
        if (parent === directory || (parent !== root && !parent.startsWith(`${root}${path.sep}`))) {
            throw new Error(`${label}删除后的父目录超出安装根目录：${directory}`);
        }
        directory = parent;
    }
    const stat = readPathStat(directory);
    if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) {
        throw new Error(`${label}删除后的父目录不是普通目录：${directory}`);
    }
    syncPath(directory);
}

function captureManagedRemovalParent(rootDir, target, label) {
    assertManagedPathWithinRoot(rootDir, target, label);
    const root = path.resolve(rootDir);
    let directory = path.dirname(path.resolve(target));
    while (!readPathStat(directory)) {
        if (directory === root) break;
        const parent = path.dirname(directory);
        if (parent === directory || (parent !== root && !parent.startsWith(`${root}${path.sep}`))) {
            throw new Error(`${label}删除父目录超出安装根目录：${directory}`);
        }
        directory = parent;
    }
    return captureDirectoryIdentity(directory);
}

function removeManagedPath(rootDir, target, label, {
    removeImpl = fs.rmSync,
    syncAfterRemoval = syncManagedParentAfterRemoval,
} = {}) {
    const parentIdentity = captureManagedRemovalParent(rootDir, target, label);
    assertDirectoryIdentity(parentIdentity);
    removeImpl(target, { recursive: true, force: true });
    assertDirectoryIdentity(parentIdentity);
    syncAfterRemoval(rootDir, target, label);
    assertDirectoryIdentity(parentIdentity);
}

function validateRecoveryTreeSymlink(treeRoot, target) {
    const root = path.resolve(treeRoot);
    const linkTarget = fs.readlinkSync(target);
    if (!linkTarget || path.isAbsolute(linkTarget)) {
        throw new Error(`安装恢复备份不能包含绝对或空符号链接：${target}`);
    }
    const resolved = path.resolve(path.dirname(target), linkTarget);
    if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
        throw new Error(`安装恢复备份符号链接不能指向备份树外：${target}`);
    }
    let realTarget;
    try {
        realTarget = fs.realpathSync(target);
    } catch (error) {
        throw new Error(`安装恢复备份不能包含断开的符号链接：${target}`, { cause: error });
    }
    const realRoot = fs.realpathSync(root);
    if (realTarget !== realRoot && !realTarget.startsWith(`${realRoot}${path.sep}`)) {
        throw new Error(`安装恢复备份符号链接解析后超出备份树：${target}`);
    }
    return linkTarget;
}

function copyRecoveryTree(source, destination, options = {}) {
    fs.cpSync(source, destination, {
        recursive: true,
        ...options,
        dereference: false,
        verbatimSymlinks: true,
    });
}

function fsyncTree(target, treeRoot = target) {
    const stat = fs.lstatSync(target);
    if (stat.isSymbolicLink()) {
        validateRecoveryTreeSymlink(treeRoot, target);
        return;
    }
    if (stat.isDirectory()) {
        for (const entry of fs.readdirSync(target)) fsyncTree(path.join(target, entry), treeRoot);
    }
    fsyncPath(target);
}

function hashManagedBackup(root) {
    const digest = crypto.createHash('sha256');
    const visit = (current, relative) => {
        const stat = fs.lstatSync(current);
        const type = stat.isSymbolicLink() ? 'symlink'
            : stat.isDirectory() ? 'directory'
                : stat.isFile() ? 'file' : 'unsupported';
        if (type === 'unsupported') throw new Error(`安装恢复备份包含特殊文件：${current}`);
        if (type === 'file' && stat.nlink !== 1) throw new Error(`安装恢复备份不能包含硬链接：${current}`);
        if (process.platform !== 'win32' && typeof process.getuid === 'function' && stat.uid !== process.getuid()) {
            throw new Error(`安装恢复备份不属于当前用户：${current}`);
        }
        digest.update(`${type}\0${relative}\0${stat.mode & 0o777}\0`);
        if (type === 'symlink') {
            digest.update(validateRecoveryTreeSymlink(root, current));
            return;
        }
        if (stat.isFile()) {
            digest.update(fs.readFileSync(current));
            return;
        }
        for (const entry of fs.readdirSync(current).sort()) {
            visit(path.join(current, entry), relative ? `${relative}/${entry}` : entry);
        }
    };
    visit(root, '');
    return digest.digest('hex');
}

function captureInstallTransactionRoot(transactionRoot) {
    const managedRoot = installerTransactionsRoot();
    const root = path.resolve(String(transactionRoot || ''));
    const name = path.basename(root);
    if (path.dirname(root) !== managedRoot || !/^transaction-[A-Za-z0-9_-]+$/.test(name)) {
        throw new Error(`安装恢复路径不在受管事务目录中：${root}`);
    }
    const stat = fs.lstatSync(root, { throwIfNoEntry: false });
    if (!stat || stat.isSymbolicLink() || !stat.isDirectory()) {
        throw new Error(`安装恢复路径不是普通目录：${root}`);
    }
    assertPrivateManagedDirectory(root, stat, { privateOnly: true });
    const realpath = fs.realpathSync(root);
    if (path.dirname(realpath) !== fs.realpathSync(managedRoot)) {
        throw new Error(`安装恢复路径解析后超出受管事务目录：${root}`);
    }
    return { root, realpath, dev: stat.dev, ino: stat.ino };
}

function assertInstallTransactionRootIdentity(expected) {
    const actual = captureInstallTransactionRoot(expected.root);
    if (actual.realpath !== expected.realpath || actual.dev !== expected.dev || actual.ino !== expected.ino) {
        throw new Error(`安装恢复目录在处理期间发生变化：${expected.root}`);
    }
    return actual;
}

function readPrivateTransactionFile(rootIdentity, name, label) {
    assertInstallTransactionRootIdentity(rootIdentity);
    const file = path.join(rootIdentity.root, name);
    let descriptor;
    try {
        const pathStat = fs.lstatSync(file, { throwIfNoEntry: false });
        if (!pathStat || pathStat.isSymbolicLink() || !pathStat.isFile()) {
            throw new Error(`${label}必须是普通文件且不能是符号链接：${file}`);
        }
        descriptor = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
        const stat = fs.fstatSync(descriptor);
        if (!stat.isFile() || stat.nlink !== 1) {
            throw new Error(`${label}必须是无硬链接的普通文件：${file}`);
        }
        if (stat.size > 1024 * 1024) throw new Error(`${label}体积异常：${file}`);
        if (process.platform !== 'win32' && typeof process.getuid === 'function') {
            if (stat.uid !== process.getuid()) throw new Error(`${label}不属于当前用户：${file}`);
            if ((stat.mode & 0o077) !== 0) throw new Error(`${label}权限过宽：${file}`);
        }
        return fs.readFileSync(descriptor, 'utf8');
    } finally {
        if (descriptor !== undefined) fs.closeSync(descriptor);
        assertInstallTransactionRootIdentity(rootIdentity);
    }
}

function readInstallTransactionRecord(transactionRoot) {
    const rootIdentity = captureInstallTransactionRoot(transactionRoot);
    let manifest;
    try {
        manifest = JSON.parse(readPrivateTransactionFile(rootIdentity, 'transaction.json', '安装恢复清单'));
    } catch (error) {
        throw new Error(`恢复清单无法读取：${error.message || error}`, { cause: error });
    }
    const token = readPrivateTransactionFile(rootIdentity, 'owner-token', '安装恢复令牌').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)
        || manifest?.token !== token) {
        throw new Error('恢复清单 token 不匹配');
    }
    if (manifest?.schemaVersion !== 1) throw new Error('恢复清单版本不受支持');
    if (!['active', 'committed', 'recovered'].includes(manifest?.status)) throw new Error('恢复清单状态无效');
    if (!Number.isSafeInteger(manifest?.pid) || manifest.pid <= 0) throw new Error('恢复清单 PID 无效');
    if (manifest.processIdentity !== undefined && !validProcessIdentity(manifest.processIdentity)) {
        throw new Error('恢复清单进程出生身份无效');
    }
    if (typeof manifest?.target !== 'string' || !path.isAbsolute(manifest.target)) {
        throw new Error('恢复清单目标路径无效');
    }
    const ownerAlive = installLockOwnerIsAlive(manifest);
    return {
        root: rootIdentity.root,
        rootIdentity,
        manifest,
        target: manifest.target,
        status: manifest.status,
        pid: manifest.pid,
        processIdentity: manifest.processIdentity || '',
        reason: ownerAlive ? '事务所属进程仍在运行' : '事务未完成恢复',
    };
}

function temporarySibling(target, purpose) {
    return path.join(
        path.dirname(target),
        `.${path.basename(target)}.st-iot-${purpose}-${process.pid}-${crypto.randomUUID()}`,
    );
}

function prepareManagedParent(rootDir, target, label) {
    assertManagedPathWithinRoot(rootDir, target, label);
    const directory = path.dirname(target);
    fs.mkdirSync(directory, { recursive: true });
    assertManagedPathWithinRoot(rootDir, target, label);
    return captureDirectoryIdentity(directory);
}

function atomicWriteFile(target, content, encoding = 'utf8', { rootDir, label = '安装文件' } = {}) {
    const root = rootDir || path.dirname(target);
    const parentIdentity = prepareManagedParent(root, target, label);
    const targetStat = readPathStat(target);
    if (targetStat?.isSymbolicLink()) throw new Error(`${label}不能是符号链接：${target}`);
    const mode = targetStat?.isFile() ? targetStat.mode : 0o600;
    const temporary = temporarySibling(target, 'write');
    try {
        fs.writeFileSync(temporary, content, { encoding, mode });
        fsyncPath(temporary);
        assertManagedPathWithinRoot(root, target, label);
        assertDirectoryIdentity(parentIdentity);
        fs.renameSync(temporary, target);
        fsyncPath(path.dirname(target));
        assertDirectoryIdentity(parentIdentity);
    } finally {
        fs.rmSync(temporary, { force: true });
    }
}

function copy(source, target, { rootDir, label = '安装文件' } = {}) {
    const root = rootDir || path.dirname(target);
    const parentIdentity = prepareManagedParent(root, target, label);
    const targetStat = readPathStat(target);
    if (targetStat?.isSymbolicLink()) throw new Error(`${label}不能是符号链接：${target}`);
    const temporary = temporarySibling(target, 'copy');
    try {
        fs.copyFileSync(source, temporary, fs.constants.COPYFILE_EXCL);
        fsyncPath(temporary);
        assertManagedPathWithinRoot(root, target, label);
        assertDirectoryIdentity(parentIdentity);
        fs.renameSync(temporary, target);
        fsyncPath(path.dirname(target));
        assertDirectoryIdentity(parentIdentity);
    } finally {
        fs.rmSync(temporary, { force: true });
    }
}

function replaceTopLevelScalar(body, key, value) {
    const matcher = new RegExp(`^${key}:.*$`, 'gm');
    const matches = body.match(matcher) || [];
    if (matches.length > 1) {
        throw new Error(`config.yaml 中存在多个顶层 ${key}，安装器不会猜测应修改哪一个。`);
    }
    return matches.length === 1
        ? body.replace(matcher, `${key}: ${value}`)
        : `${body.trimEnd()}\n\n${key}: ${value}\n`;
}

function createManagedInstallTransaction(stDir, {
    syncTransactionParent = fsyncPath,
} = {}) {
    assertSillyTavernManagedPathsSafe(stDir);
    const processIdentity = captureProcessIdentity(process.pid);
    if (!processIdentity) {
        const error = new Error('无法确认当前安装事务进程的出生身份，已停止以避免错误接管。');
        error.code = 'INSTALL_PROCESS_IDENTITY_UNAVAILABLE';
        throw error;
    }
    const transactionsRoot = installerTransactionsRoot();
    const backupRoot = fs.mkdtempSync(path.join(transactionsRoot, 'transaction-'));
    const transactionToken = crypto.randomUUID();
    const tokenPath = path.join(backupRoot, 'owner-token');
    fs.writeFileSync(tokenPath, `${transactionToken}\n`, { mode: 0o600 });
    fsyncPath(tokenPath);
    let targets;
    try {
        targets = managedInstallTargets(stDir)
            .filter((item) => !item.target.endsWith(`${path.sep}default${path.sep}config.yaml`))
            .filter((item) => !item.target.endsWith(`${path.sep}.st-iot-bridge`))
            .filter((item) => !item.target.endsWith(`${path.sep}.st-iot-bridge-install.lock`))
            .map((item, index) => {
                const exists = !!readPathStat(item.target);
                const backup = path.join(backupRoot, String(index));
                if (exists) {
                    copyRecoveryTree(item.target, backup, { force: true });
                    fsyncTree(backup);
                }
                return { ...item, exists, backup, backupSha256: exists ? hashManagedBackup(backup) : '' };
            });
    } catch (error) {
        try {
            fs.rmSync(backupRoot, { recursive: true, force: true });
            fsyncPath(transactionsRoot);
        } catch (cleanupError) {
            throw aggregateInstallErrors(
                [error, cleanupError],
                `安装事务准备失败且临时备份未能清理；材料保留在 ${backupRoot}`,
                {
                    code: 'INSTALL_TRANSACTION_PREPARE_INCOMPLETE',
                    recoveryPaths: [backupRoot],
                },
            );
        }
        throw error;
    }
    let settled = false;
    let committed = false;
    let recoveryPhase = 'restore';
    const manifestPath = path.join(backupRoot, 'transaction.json');

    const writeManifest = (status) => atomicWriteFile(manifestPath, `${JSON.stringify({
        schemaVersion: 1,
        token: transactionToken,
        status,
        pid: process.pid,
        processIdentity,
        target: path.resolve(stDir),
        createdAt: new Date().toISOString(),
        targets: targets.map((item, index) => ({
            index,
            label: item.label,
            target: item.target,
            exists: item.exists,
            backupSha256: item.backupSha256,
        })),
    }, null, 2)}\n`, 'utf8', { rootDir: backupRoot, label: '安装恢复清单' });

    const recoveryError = (message, failures) => {
        return aggregateInstallErrors(failures, `${message}；恢复备份已保留在 ${backupRoot}`, {
            code: 'INSTALL_RECOVERY_INCOMPLETE',
            recoveryPaths: [backupRoot],
        });
    };

    const transaction = {
        backupRoot,
        get committed() { return committed; },
        get recoveryPhase() { return recoveryPhase; },
        commit() {
            if (settled) return;
            settled = true;
            committed = true;
            ACTIVE_INSTALL_TRANSACTIONS.delete(transaction);
            try {
                writeManifest('committed');
                fs.rmSync(backupRoot, { recursive: true, force: true });
            } catch (error) {
                throw recoveryError('安装已提交，但旧文件备份清理失败', [error]);
            }
        },
        rollback() {
            if (settled) return;
            if (recoveryPhase === 'finalize-pending' && !readPathStat(backupRoot)) {
                fsyncPath(transactionsRoot);
                settled = true;
                ACTIVE_INSTALL_TRANSACTIONS.delete(transaction);
                return;
            }
            const current = readInstallTransactionRecord(backupRoot);
            if (current.manifest.token !== transactionToken) {
                throw recoveryError('安装失败且恢复事务所有权已变化', [new Error('恢复清单 token 不匹配')]);
            }
            if (current.status === 'recovered') {
                recoveryPhase = 'finalize-pending';
                finalizeRecoveredInstallTransactions([current]);
                settled = true;
                ACTIVE_INSTALL_TRANSACTIONS.delete(transaction);
                return;
            }
            if (current.status !== 'active') {
                throw recoveryError('安装失败且恢复事务状态无效', [new Error(`恢复清单状态为 ${current.status}`)]);
            }
            const failures = [];
            const prepared = targets.map((item) => {
                const backupStat = readPathStat(item.backup);
                const validBackup = !item.exists || (backupStat && !backupStat.isSymbolicLink()
                    && (backupStat.isFile() || backupStat.isDirectory()));
                if (!validBackup) {
                    failures.push(new Error(`恢复备份缺失：${item.backup}`));
                }
                if (item.exists && validBackup) {
                    try {
                        if (hashManagedBackup(item.backup) !== item.backupSha256) {
                            failures.push(new Error(`恢复备份摘要不匹配：${item.backup}`));
                        }
                    } catch (error) {
                        failures.push(error);
                    }
                }
                return { ...item, backupStat };
            });
            if (failures.length) throw recoveryError('安装失败且恢复前检查未通过', failures);

            for (const item of prepared) {
                try {
                    assertInstallTransactionRootIdentity(current.rootIdentity);
                    assertManagedPathWithinRoot(stDir, item.target, item.label);
                    if (!item.exists) {
                        removeManagedPath(stDir, item.target, item.label);
                    } else if (item.backupStat.isDirectory()) {
                        copyDirectory(item.backup, item.target, { rootDir: stDir, label: `恢复 ${item.label}` });
                    } else {
                        copy(item.backup, item.target, { rootDir: stDir, label: `恢复 ${item.label}` });
                    }
                    assertInstallTransactionRootIdentity(current.rootIdentity);
                } catch (error) {
                    failures.push(error);
                }
            }
            if (failures.length) throw recoveryError('安装失败后的文件恢复未全部完成', failures);
            const finalRecord = readInstallTransactionRecord(backupRoot);
            if (finalRecord.manifest.token !== transactionToken || finalRecord.status !== 'active') {
                throw recoveryError('安装失败后的恢复清单在处理期间发生变化', [new Error('恢复事务状态已变化')]);
            }
            try {
                writeManifest('recovered');
                const recoveredRecord = readInstallTransactionRecord(backupRoot);
                if (recoveredRecord.manifest.token !== transactionToken || recoveredRecord.status !== 'recovered') {
                    throw new Error('安装恢复完成状态未能持久化');
                }
                recoveryPhase = 'finalize-pending';
                finalizeRecoveredInstallTransactions([recoveredRecord]);
            } catch (error) {
                throw recoveryError('文件已恢复，但恢复备份清理失败', [error]);
            }
            settled = true;
            ACTIVE_INSTALL_TRANSACTIONS.delete(transaction);
        },
    };
    writeManifest('active');
    syncTransactionParent(transactionsRoot);
    ACTIVE_INSTALL_TRANSACTIONS.add(transaction);
    return transaction;
}

function interruptedInstallTransactions() {
    const root = installerTransactionsRoot();
    const records = [];
    for (const name of fs.readdirSync(root).filter((entry) => entry.startsWith('transaction-'))) {
        const transactionRoot = path.join(root, name);
        let record;
        try {
            record = readInstallTransactionRecord(transactionRoot);
        } catch (error) {
            records.push({ root: transactionRoot, reason: error.message || String(error) });
            continue;
        }
        if (record.status === 'committed' && !installLockOwnerIsAlive(record.manifest)) {
            try {
                assertInstallTransactionRootIdentity(record.rootIdentity);
                fs.rmSync(record.root, { recursive: true, force: true });
                continue;
            } catch (error) {
                records.push({ root: transactionRoot, reason: `已提交备份清理失败：${error.message || error}` });
                continue;
            }
        }
        records.push(record);
    }
    return records;
}

function copyDirectory(source, target, { rootDir, label = '安装目录' } = {}) {
    const root = rootDir || path.dirname(target);
    const parentIdentity = prepareManagedParent(root, target, label);
    const targetStat = readPathStat(target);
    if (targetStat?.isSymbolicLink()) throw new Error(`${label}不能是符号链接：${target}`);
    const stage = temporarySibling(target, 'directory');
    const backup = temporarySibling(target, 'previous');
    let backedUp = false;
    let published = false;
    try {
        copyRecoveryTree(source, stage, { force: false, errorOnExist: true });
        fsyncTree(stage);
        assertManagedPathWithinRoot(root, target, label);
        assertDirectoryIdentity(parentIdentity);
        if (targetStat) {
            fs.renameSync(target, backup);
            backedUp = true;
            fsyncPath(path.dirname(target));
        }
        fs.renameSync(stage, target);
        published = true;
        fsyncPath(path.dirname(target));
        assertDirectoryIdentity(parentIdentity);
        if (backedUp) {
            fs.rmSync(backup, { recursive: true, force: true });
            backedUp = false;
            fsyncPath(path.dirname(target));
        }
        fsyncPath(path.dirname(target));
    } catch (error) {
        if (!published && backedUp && !readPathStat(target) && readPathStat(backup)) {
            try {
                fs.renameSync(backup, target);
                backedUp = false;
                fsyncPath(path.dirname(target));
            } catch (restoreError) {
                throw aggregateInstallErrors(
                    [error, restoreError],
                    `${label}发布失败且旧目录未能自动恢复；恢复材料保留在 ${backup}`,
                    {
                        code: 'INSTALL_DIRECTORY_RECOVERY_INCOMPLETE',
                        recoveryPaths: [backup],
                    },
                );
            }
        }
        if (backedUp) {
            error.recoveryPath = error.recoveryPath || backup;
        }
        throw error;
    } finally {
        fs.rmSync(stage, { recursive: true, force: true });
        if (!backedUp) fs.rmSync(backup, { recursive: true, force: true });
    }
}

function recoverInterruptedInstallTransactions(records = interruptedInstallTransactions(), {
    finalize = true,
    syncRemovedTargetParent = syncManagedParentAfterRemoval,
} = {}) {
    for (const record of records) {
        const current = readInstallTransactionRecord(record?.root);
        if (current.status === 'recovered') continue;
        if (current.status !== 'active') {
            throw new Error(`${current.reason || '安装恢复清单异常'}：${current.root}`);
        }
        if (installLockOwnerIsAlive(current.manifest)) {
            throw new Error(`安装事务所属进程仍在运行（PID ${current.pid}）：${current.root}`);
        }

        const { manifest } = current;
        const stDir = path.resolve(manifest.target);
        assertSillyTavernManagedPathsSafe(stDir);
        const allowedTargets = new Map(managedInstallTargets(stDir)
            .filter((item) => !item.target.endsWith(`${path.sep}default${path.sep}config.yaml`))
            .filter((item) => !item.target.endsWith(`${path.sep}.st-iot-bridge`))
            .filter((item) => !item.target.endsWith(`${path.sep}.st-iot-bridge-install.lock`))
            .map((item) => [path.resolve(item.target), item]));
        const targets = Array.isArray(manifest.targets) ? manifest.targets : [];
        if (targets.length !== allowedTargets.size) {
            throw new Error(`安装恢复清单目标数量不符：${current.root}`);
        }

        const seenTargets = new Set();
        const prepared = targets.map((entry, expectedIndex) => {
            if (!Number.isInteger(entry?.index) || entry.index !== expectedIndex) {
                throw new Error(`安装恢复清单索引不连续：${current.root}`);
            }
            if (typeof entry.exists !== 'boolean') {
                throw new Error(`安装恢复清单缺少原始存在状态：${current.root}`);
            }
            const target = path.resolve(String(entry?.target || ''));
            const allowed = allowedTargets.get(target);
            if (!allowed || allowed.label !== entry.label) {
                throw new Error(`安装恢复清单包含未授权目标：${target}`);
            }
            if (seenTargets.has(target)) {
                throw new Error(`安装恢复清单包含重复目标：${target}`);
            }
            seenTargets.add(target);
            const backup = path.resolve(current.root, String(entry.index));
            if (!backup.startsWith(`${current.root}${path.sep}`)) {
                throw new Error(`安装恢复备份路径越界：${backup}`);
            }
            const backupStat = readPathStat(backup);
            if (entry.exists && (!backupStat || backupStat.isSymbolicLink() || (!backupStat.isFile() && !backupStat.isDirectory()))) {
                throw new Error(`安装恢复备份缺失或类型不安全：${backup}`);
            }
            if (entry.exists && (!/^[a-f0-9]{64}$/i.test(String(entry.backupSha256 || ''))
                || hashManagedBackup(backup) !== String(entry.backupSha256).toLowerCase())) {
                throw new Error(`安装恢复备份摘要不匹配：${backup}`);
            }
            return { ...allowed, exists: !!entry.exists, backup, backupStat };
        });
        if (seenTargets.size !== allowedTargets.size
            || [...allowedTargets.keys()].some((target) => !seenTargets.has(target))) {
            throw new Error(`安装恢复清单目标集合不完整：${current.root}`);
        }

        for (const item of prepared) {
            assertInstallTransactionRootIdentity(current.rootIdentity);
            assertManagedPathWithinRoot(stDir, item.target, item.label);
            if (!item.exists) {
                removeManagedPath(stDir, item.target, item.label, {
                    syncAfterRemoval: syncRemovedTargetParent,
                });
            } else if (item.backupStat.isDirectory()) {
                copyDirectory(item.backup, item.target, { rootDir: stDir, label: `恢复 ${item.label}` });
            } else {
                copy(item.backup, item.target, { rootDir: stDir, label: `恢复 ${item.label}` });
            }
        }
        const finalRecord = readInstallTransactionRecord(current.root);
        if (finalRecord.manifest.token !== manifest.token || finalRecord.status !== 'active') {
            throw new Error(`安装恢复清单在处理期间发生变化：${current.root}`);
        }
        assertInstallTransactionRootIdentity(current.rootIdentity);
        atomicWriteFile(path.join(current.root, 'transaction.json'), `${JSON.stringify({
            ...finalRecord.manifest,
            status: 'recovered',
            recoveredAt: new Date().toISOString(),
        }, null, 2)}\n`, 'utf8', {
            rootDir: current.root,
            label: '安装恢复完成清单',
        });
        const recoveredRecord = readInstallTransactionRecord(current.root);
        if (recoveredRecord.manifest.token !== manifest.token || recoveredRecord.status !== 'recovered') {
            throw new Error(`安装恢复完成状态未能持久化：${current.root}`);
        }
    }
    if (finalize) finalizeRecoveredInstallTransactions(records);
    return true;
}

function finalizeRecoveredInstallTransactions(records = interruptedInstallTransactions(), {
    syncPath = fsyncPath,
} = {}) {
    for (const record of records) {
        const current = readInstallTransactionRecord(record?.root);
        if (current.status !== 'recovered') {
            throw new Error(`安装事务尚未完成恢复，拒绝删除恢复材料：${current.root}`);
        }
        assertInstallTransactionRootIdentity(current.rootIdentity);
        fs.rmSync(current.root, { recursive: true, force: true });
        syncPath(path.dirname(current.root));
    }
    syncPath(installerTransactionsRoot());
    return true;
}

function processIsAlive(pid) {
    if (!Number.isInteger(pid) || pid <= 0) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return error?.code === 'EPERM';
    }
}

function validProcessIdentity(value, platform = process.platform) {
    if (typeof value !== 'string') return false;
    if (platform === 'linux') return /^linux-proc-start:\d+$/.test(value);
    if (platform === 'win32') return /^windows-cim-creation:\d+$/.test(value);
    return /^posix-ps-lstart:.{8,220}$/.test(value);
}

function captureProcessIdentity(pid, {
    platform = process.platform,
    spawnImpl = spawnSync,
} = {}) {
    if (!Number.isSafeInteger(pid) || pid <= 0) return null;
    try {
        if (platform === 'linux') {
            const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
            const commandEnd = stat.lastIndexOf(')');
            if (commandEnd < 0) return null;
            const fields = stat.slice(commandEnd + 1).trim().split(/\s+/);
            const startTime = fields[19];
            return /^\d+$/.test(startTime || '') ? `linux-proc-start:${startTime}` : null;
        }

        if (typeof spawnImpl !== 'function') return null;
        if (platform === 'win32') {
            const script = [
                `$process = Get-CimInstance Win32_Process -Filter "ProcessId = ${pid}"`,
                'if ($null -ne $process) { $process.CreationDate.ToUniversalTime().Ticks }',
            ].join('; ');
            const result = spawnImpl('powershell.exe', [
                '-NoProfile',
                '-NonInteractive',
                '-Command',
                script,
            ], {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
                timeout: WINDOWS_PROCESS_IDENTITY_TIMEOUT_MS,
                windowsHide: true,
                maxBuffer: 8192,
            });
            const creationTicks = String(result?.stdout || '').trim();
            return !result?.error && result?.status === 0 && /^\d+$/.test(creationTicks)
                ? `windows-cim-creation:${creationTicks}`
                : null;
        }

        const result = spawnImpl('ps', ['-o', 'lstart=', '-p', String(pid)], {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
            timeout: PROCESS_IDENTITY_TIMEOUT_MS,
            windowsHide: true,
            maxBuffer: 8192,
        });
        const startedAt = String(result?.stdout || '').trim().replace(/\s+/g, ' ');
        return !result?.error && result?.status === 0 && startedAt
            ? `posix-ps-lstart:${startedAt}`
            : null;
    } catch (_) {
        return null;
    }
}

function captureProcessIdentityAsync(pid, {
    platform = process.platform,
    spawnImpl = spawn,
} = {}) {
    if (!Number.isSafeInteger(pid) || pid <= 0) return Promise.resolve(null);
    if (platform === 'linux') {
        return fs.promises.readFile(`/proc/${pid}/stat`, 'utf8')
            .then((stat) => {
                const commandEnd = stat.lastIndexOf(')');
                if (commandEnd < 0) return null;
                const fields = stat.slice(commandEnd + 1).trim().split(/\s+/);
                const startTime = fields[19];
                return /^\d+$/.test(startTime || '') ? `linux-proc-start:${startTime}` : null;
            })
            .catch(() => null);
    }
    if (typeof spawnImpl !== 'function') return Promise.resolve(null);

    const windows = platform === 'win32';
    const command = windows ? 'powershell.exe' : 'ps';
    const args = windows
        ? [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            [
                `$process = Get-CimInstance Win32_Process -Filter "ProcessId = ${pid}"`,
                'if ($null -ne $process) { $process.CreationDate.ToUniversalTime().Ticks }',
            ].join('; '),
        ]
        : ['-o', 'lstart=', '-p', String(pid)];
    const timeoutMs = windows ? WINDOWS_PROCESS_IDENTITY_TIMEOUT_MS : PROCESS_IDENTITY_TIMEOUT_MS;

    return new Promise((resolve) => {
        let child;
        let stdout = '';
        let settled = false;
        let timer = null;
        const finish = (value) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            resolve(value);
        };
        try {
            child = spawnImpl(command, args, {
                stdio: ['ignore', 'pipe', 'ignore'],
                windowsHide: true,
            });
        } catch (_) {
            finish(null);
            return;
        }
        if (!child || typeof child.once !== 'function') {
            finish(null);
            return;
        }
        child.stdout?.on?.('data', (chunk) => {
            stdout = `${stdout}${String(chunk)}`;
            if (Buffer.byteLength(stdout) > 8192) {
                try { child.kill?.(); } catch (_) {}
                finish(null);
            }
        });
        child.once('error', () => finish(null));
        child.once('close', (code) => {
            if (code !== 0) {
                finish(null);
                return;
            }
            const value = stdout.trim().replace(/\s+/g, ' ');
            if (windows) {
                finish(/^\d+$/.test(value) ? `windows-cim-creation:${value}` : null);
            } else {
                finish(value ? `posix-ps-lstart:${value}` : null);
            }
        });
        timer = setTimeout(() => {
            try { child.kill?.(); } catch (_) {}
            finish(null);
        }, timeoutMs);
    });
}

function installLockOwnerIsAlive(owner, { captureIdentity = captureProcessIdentity } = {}) {
    const pid = Number(owner?.pid);
    if (!processIsAlive(pid)) return false;
    const expectedIdentity = owner?.processIdentity;
    if (typeof expectedIdentity !== 'string' || !expectedIdentity) {
        return true;
    }
    const actualIdentity = captureIdentity(pid);
    return !actualIdentity || actualIdentity === expectedIdentity;
}

async function installLockOwnerIsAliveAsync(owner, { captureIdentity = captureProcessIdentityAsync } = {}) {
    const pid = Number(owner?.pid);
    if (!processIsAlive(pid)) return false;
    const expectedIdentity = owner?.processIdentity;
    if (typeof expectedIdentity !== 'string' || !expectedIdentity) return true;
    const actualIdentity = await captureIdentity(pid);
    return !actualIdentity || actualIdentity === expectedIdentity;
}

function acquireInstallLock(stDir, {
    lockName = '.st-iot-bridge-install.lock',
    target = stDir,
    serializedRecovery = false,
} = {}) {
    const lockPath = path.join(stDir, lockName);
    const recoveryGuardPath = `${lockPath}.recovery`;
    const token = crypto.randomUUID();
    const processIdentity = captureProcessIdentity(process.pid);
    if (!processIdentity) {
        const error = new Error('无法确认当前安装进程的出生身份，已停止以避免错误接管安装锁。');
        error.code = 'INSTALL_PROCESS_IDENTITY_UNAVAILABLE';
        throw error;
    }
    const owner = { pid: process.pid, processIdentity, token };
    let inheritedRecoveryRequired = false;
    let inheritedRecoveryPaths = [];
    let inheritedRecoveryPhase = '';
    let payload = { ...owner, target: path.resolve(target), startedAt: new Date().toISOString() };

    const create = () => {
        assertManagedPathWithinRoot(stDir, lockPath, '安装锁');
        const descriptor = fs.openSync(lockPath, 'wx', 0o600);
        try {
            fs.writeFileSync(descriptor, `${JSON.stringify(payload)}\n`, 'utf8');
            fs.fsyncSync(descriptor);
        } finally {
            fs.closeSync(descriptor);
        }
        fsyncPath(path.dirname(lockPath));
    };

    try {
        create();
    } catch (error) {
        if (error?.code !== 'EEXIST') throw error;
        assertManagedPathWithinRoot(stDir, recoveryGuardPath, '安装锁恢复门');
        try {
            fs.mkdirSync(recoveryGuardPath, { mode: 0o700 });
            fs.writeFileSync(path.join(recoveryGuardPath, 'owner.json'), `${JSON.stringify(owner)}\n`, { mode: 0o600 });
        } catch (guardError) {
            if (guardError?.code === 'EEXIST') {
                if (!serializedRecovery) {
                    throw new Error(`另一个安装任务正在核对异常中断状态，请稍后重试：${recoveryGuardPath}`);
                }
                let recoveryOwner = null;
                try {
                    recoveryOwner = JSON.parse(fs.readFileSync(path.join(recoveryGuardPath, 'owner.json'), 'utf8'));
                } catch (_) {}
                if (installLockOwnerIsAlive(recoveryOwner)) {
                    throw new Error(`另一个安装任务仍在恢复异常中断状态（PID ${recoveryOwner.pid}）。`);
                }
                fs.rmSync(recoveryGuardPath, { recursive: true, force: true });
                fs.mkdirSync(recoveryGuardPath, { mode: 0o700 });
                fs.writeFileSync(path.join(recoveryGuardPath, 'owner.json'), `${JSON.stringify(owner)}\n`, { mode: 0o600 });
            } else {
                throw guardError;
            }
        }
        try {
            const stat = fs.lstatSync(lockPath);
            if (stat.isSymbolicLink() || !stat.isFile()) {
                throw new Error(`安装锁不是普通文件，已拒绝继续：${lockPath}`);
            }
            let existing;
            try { existing = JSON.parse(fs.readFileSync(lockPath, 'utf8')); } catch (_) {
                throw new Error(`安装锁内容损坏，无法确认是否仍有安装任务：${lockPath}`);
            }
            if (installLockOwnerIsAlive(existing)) {
                throw new Error(`另一个安装任务仍在运行（PID ${existing.pid}），请等待完成后再试。`);
            }
            if (existing?.recoveryRequired && !serializedRecovery) {
                const paths = Array.isArray(existing.recoveryPaths) ? existing.recoveryPaths.filter(Boolean) : [];
                throw new Error(`上次安装仍需恢复，已拒绝覆盖${paths.length ? `：${paths.join('，')}` : `：${lockPath}`}`);
            }
            if (existing?.recoveryRequired) {
                if (existing.recoveryPhase !== undefined
                    && !['restore', 'finalize-pending'].includes(existing.recoveryPhase)) {
                    throw new Error(`安装锁恢复阶段无效：${lockPath}`);
                }
                inheritedRecoveryRequired = true;
                inheritedRecoveryPaths = Array.isArray(existing.recoveryPaths)
                    ? existing.recoveryPaths.filter((item) => typeof item === 'string' && item.length > 0 && item.length <= 4096)
                    : [];
                inheritedRecoveryPhase = existing.recoveryPhase === 'finalize-pending'
                    ? 'finalize-pending'
                    : 'restore';
                payload = {
                    ...payload,
                    recoveryRequired: true,
                    recoveryPaths: [...inheritedRecoveryPaths],
                    recoveryPhase: inheritedRecoveryPhase,
                };
            }
            fs.unlinkSync(lockPath);
            fsyncPath(path.dirname(lockPath));
            create();
        } finally {
            fs.rmSync(recoveryGuardPath, { recursive: true, force: true });
            fsyncPath(path.dirname(recoveryGuardPath));
        }
    }

    let released = false;
    const release = () => {
        if (released) return;
        const stat = readPathStat(lockPath);
        if (!stat) throw new Error(`安装锁在运行期间丢失：${lockPath}`);
        if (stat.isSymbolicLink() || !stat.isFile()) throw new Error(`安装锁在运行期间被替换：${lockPath}`);
        const current = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        if (current?.token !== token || Number(current?.pid) !== process.pid) {
            throw new Error(`安装锁所有权发生变化：${lockPath}`);
        }
        fs.unlinkSync(lockPath);
        fsyncPath(path.dirname(lockPath));
        released = true;
        ACTIVE_INSTALL_LOCK_RELEASES.delete(release);
    };
    const markRecoveryRequired = (details = {}) => {
        const recoveryPhase = details.recoveryPhase || 'restore';
        if (!['restore', 'finalize-pending'].includes(recoveryPhase)) {
            throw new Error(`安装锁恢复阶段无效：${recoveryPhase}`);
        }
        const recoveryPaths = normalizeInstallRecoveryPaths(
            Array.isArray(details.recoveryPaths) ? details.recoveryPaths : inheritedRecoveryPaths,
            { label: '安装锁恢复路径', required: true },
        );
        const stat = readPathStat(lockPath);
        if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
            throw new Error(`无法把安装锁标记为待恢复：${lockPath}`);
        }
        const current = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        if (current?.token !== token || Number(current?.pid) !== process.pid) {
            throw new Error(`安装锁所有权发生变化，无法记录待恢复状态：${lockPath}`);
        }
        atomicWriteFile(lockPath, `${JSON.stringify({
            ...current,
            recoveryRequired: true,
            recoveryPaths,
            recoveryPhase,
        })}\n`, 'utf8', {
            rootDir: stDir,
            label: '安装锁恢复状态',
        });
        inheritedRecoveryRequired = true;
        inheritedRecoveryPaths = recoveryPaths;
        inheritedRecoveryPhase = recoveryPhase;
        ACTIVE_INSTALL_LOCK_RELEASES.delete(release);
    };
    const clearRecoveryRequired = () => {
        const stat = readPathStat(lockPath);
        if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
            throw new Error(`无法清除安装锁恢复状态：${lockPath}`);
        }
        const current = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        if (current?.token !== token || Number(current?.pid) !== process.pid) {
            throw new Error(`安装锁所有权发生变化，无法清除待恢复状态：${lockPath}`);
        }
        const next = { ...current };
        delete next.recoveryRequired;
        delete next.recoveryPaths;
        delete next.recoveryPhase;
        atomicWriteFile(lockPath, `${JSON.stringify(next)}\n`, 'utf8', {
            rootDir: stDir,
            label: '安装锁恢复完成状态',
        });
        inheritedRecoveryRequired = false;
        inheritedRecoveryPaths = [];
        inheritedRecoveryPhase = '';
    };
    ACTIVE_INSTALL_LOCK_RELEASES.add(release);
    return {
        lockPath,
        token,
        processIdentity,
        get recoveryRequired() { return inheritedRecoveryRequired; },
        get recoveryPaths() { return [...inheritedRecoveryPaths]; },
        get recoveryPhase() { return inheritedRecoveryPhase; },
        release,
        markRecoveryRequired,
        clearRecoveryRequired,
    };
}

function inspectInstallerLeasePort(port, netImpl = net) {
    return new Promise((resolve) => {
        let socket;
        let settled = false;
        let connected = false;
        let response = '';
        let deadline = null;
        const finish = (value) => {
            if (settled) return;
            settled = true;
            if (deadline) clearTimeout(deadline);
            socket?.destroy?.();
            resolve(value);
        };
        try {
            socket = netImpl.createConnection({ host: '127.0.0.1', port });
        } catch (_) {
            finish('uncertain');
            return;
        }
        deadline = setTimeout(() => finish('uncertain'), INSTALLER_LEASE_PROBE_TIMEOUT_MS);
        socket.once('connect', () => {
            connected = true;
            socket.write(`${INSTALLER_LEASE_MAGIC}:probe\n`);
        });
        socket.on('data', (chunk) => {
            response = `${response}${String(chunk)}`.slice(-256);
            if (response.includes(`${INSTALLER_LEASE_MAGIC}:active`)) finish('active');
        });
        socket.once('error', (error) => finish(error?.code === 'ECONNREFUSED' ? 'inactive' : 'uncertain'));
        socket.once('close', () => finish(connected ? 'inactive' : 'uncertain'));
    });
}

async function probeInstallerLease(port, netImpl = net) {
    return (await inspectInstallerLeasePort(port, netImpl)) === 'active';
}

async function probeActiveInstallerLease({ port, ports, netImpl = net } = {}) {
    const candidates = Array.isArray(ports) && ports.length
        ? ports
        : Number.isInteger(port)
            ? [port]
            : Array.from({ length: 8 }, (_, index) => INSTALLER_LEASE_PORT + index);
    const results = await Promise.all(candidates.map(async (candidate) => ({
        port: candidate,
        state: await inspectInstallerLeasePort(candidate, netImpl),
    })));
    const activePorts = results.filter((result) => result.state === 'active').map((result) => result.port);
    const uncertainPorts = results.filter((result) => result.state === 'uncertain').map((result) => result.port);
    const inactivePorts = results.filter((result) => result.state === 'inactive').map((result) => result.port);
    return {
        active: activePorts.length > 0,
        uncertain: activePorts.length === 0 && uncertainPorts.length > 0,
        ports: activePorts,
        uncertainPorts,
        inactivePorts,
    };
}

function readGlobalInstallLock({ stateRoot } = {}) {
    const root = installerStateRoot({ stateRoot });
    const rootStat = readPathStat(root);
    if (!rootStat) return { present: false, owner: null, recoveryRequired: false };
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
        throw new Error(`安装器状态根目录不是普通目录：${root}`);
    }
    assertPrivateManagedDirectory(root, rootStat, { privateOnly: true });

    const lockPath = path.join(root, 'active-install.lock');
    const stat = readPathStat(lockPath);
    if (!stat) return { present: false, owner: null, recoveryRequired: false };
    const wrongOwner = typeof process.getuid === 'function' && stat.uid !== process.getuid();
    const broadPermissions = process.platform !== 'win32' && (stat.mode & 0o077) !== 0;
    if (
        stat.isSymbolicLink()
        || !stat.isFile()
        || stat.nlink !== 1
        || wrongOwner
        || broadPermissions
        || stat.size < 2
        || stat.size > 4096
    ) {
        throw new Error(`全局安装锁身份或权限无效：${lockPath}`);
    }
    const serialized = fs.readFileSync(lockPath, 'utf8');
    const afterRead = fs.lstatSync(lockPath);
    if (
        afterRead.isSymbolicLink()
        || !afterRead.isFile()
        || afterRead.dev !== stat.dev
        || afterRead.ino !== stat.ino
        || afterRead.size !== stat.size
    ) {
        throw new Error(`全局安装锁在读取期间发生变化：${lockPath}`);
    }
    const value = JSON.parse(serialized);
    const pid = Number(value?.pid);
    const startedAt = Date.parse(value?.startedAt);
    if (
        !Number.isSafeInteger(pid)
        || pid <= 0
        || typeof value?.token !== 'string'
        || value.token.length < 8
        || value.token.length > 128
        || typeof value?.target !== 'string'
        || !path.isAbsolute(value.target)
        || path.basename(value.target) !== 'all-sillytavern-targets'
        || !Number.isFinite(startedAt)
        || startedAt > Date.now() + 30_000
        || (Object.prototype.hasOwnProperty.call(value, 'processIdentity')
            && (typeof value.processIdentity !== 'string'
                || value.processIdentity.length < 8
                || value.processIdentity.length > 256))
    ) {
        throw new Error(`全局安装锁内容无效：${lockPath}`);
    }
    return {
        present: true,
        owner: value,
        recoveryRequired: value.recoveryRequired === true,
    };
}

function inspectGlobalInstallLock(options = {}) {
    const lock = readGlobalInstallLock(options);
    return {
        present: lock.present,
        ownerAlive: lock.present ? installLockOwnerIsAlive(lock.owner) : false,
        recoveryRequired: lock.recoveryRequired,
    };
}

async function inspectGlobalInstallLockAsync(options = {}) {
    const lock = options.lock || readGlobalInstallLock(options);
    return {
        present: lock.present,
        ownerAlive: lock.present
            ? await installLockOwnerIsAliveAsync(lock.owner, { captureIdentity: options.captureIdentity })
            : false,
        recoveryRequired: lock.recoveryRequired,
    };
}

async function inspectGlobalInstallerActivity(options = {}) {
    const lease = await probeActiveInstallerLease(options);
    const lockRecord = readGlobalInstallLock({ stateRoot: options.stateRoot });
    const lock = lease.active
        ? {
            present: lockRecord.present,
            ownerAlive: lockRecord.present,
            recoveryRequired: lockRecord.recoveryRequired,
        }
        : await inspectGlobalInstallLockAsync({
            lock: lockRecord,
            captureIdentity: options.captureIdentity,
        });
    const uncertain = !lease.active && (
        lock.ownerAlive
        || (lease.uncertain && lease.inactivePorts.length === 0)
    );
    return {
        ...lease,
        uncertain,
        lockPresent: lock.present,
        lockOwnerAlive: lock.ownerAlive,
        recoveryRequired: lock.recoveryRequired,
    };
}

function listenInstallerLease(port, netImpl = net) {
    return new Promise((resolve, reject) => {
        const server = netImpl.createServer();
        server.on('connection', (socket) => {
            let request = '';
            let answered = false;
            const deadline = setTimeout(() => socket.destroy(), INSTALLER_LEASE_REQUEST_TIMEOUT_MS);
            const cleanup = () => clearTimeout(deadline);
            socket.once('close', cleanup);
            socket.once('error', cleanup);
            socket.on('data', (chunk) => {
                if (answered) return;
                request = `${request}${String(chunk)}`.slice(-256);
                if (request.includes(`${INSTALLER_LEASE_MAGIC}:probe`)) {
                    answered = true;
                    cleanup();
                    socket.end(`${INSTALLER_LEASE_MAGIC}:active\n`);
                }
            });
        });
        const fail = (error) => {
            server.close?.(() => {});
            reject(error);
        };
        server.once('error', fail);
        server.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
            server.removeListener('error', fail);
            resolve({
                port: server.address().port,
                release: () => new Promise((releaseResolve, releaseReject) => {
                    server.close((error) => (error ? releaseReject(error) : releaseResolve()));
                }),
            });
        });
    });
}

async function acquireInstallerLease({ port, ports, netImpl = net } = {}) {
    const candidates = Array.isArray(ports) && ports.length
        ? ports
        : Number.isInteger(port)
            ? [port]
            : Array.from({ length: 8 }, (_, index) => INSTALLER_LEASE_PORT + index);
    const reservations = [];
    const releaseReservations = async () => {
        const failures = [];
        for (const reservation of [...reservations].reverse()) {
            try {
                await reservation.release();
            } catch (error) {
                failures.push(error);
            }
        }
        reservations.length = 0;
        if (failures.length) {
            const error = new AggregateError(failures, '安装进程租约未能完整释放');
            error.code = 'INSTALL_LEASE_RELEASE_FAILED';
            throw error;
        }
    };
    let lastError = null;
    for (const candidate of candidates) {
        try {
            reservations.push(await listenInstallerLease(candidate, netImpl));
            continue;
        } catch (error) {
            lastError = error;
            if (error?.code !== 'EADDRINUSE') {
                try {
                    await releaseReservations();
                } catch (releaseError) {
                    throw aggregateInstallErrors([error, releaseError], '安装进程租约建立与清理均失败', {
                        code: 'INSTALL_LEASE_RELEASE_FAILED',
                    });
                }
                const wrapped = new Error(`无法建立安装进程租约：${error?.message || error}`);
                wrapped.code = error?.code || 'INSTALL_LEASE_FAILED';
                throw wrapped;
            }
            if (await probeInstallerLease(candidate, netImpl)) {
                const wrapped = new Error('另一个安装任务正在运行或恢复，请等待完成后再试。');
                wrapped.code = 'EADDRINUSE';
                try {
                    await releaseReservations();
                } catch (releaseError) {
                    throw aggregateInstallErrors([wrapped, releaseError], '检测到另一安装任务，且本进程租约未能完整释放', {
                        code: 'INSTALL_LEASE_RELEASE_FAILED',
                    });
                }
                throw wrapped;
            }
        }
    }
    if (reservations.length) {
        const heldPorts = reservations.map((reservation) => reservation.port);
        let released = false;
        return {
            port: heldPorts[0],
            ports: heldPorts,
            async release() {
                if (released) return;
                await releaseReservations();
                released = true;
            },
        };
    }
    const error = new Error(`安装器候选端口均被其他本机服务占用：${candidates.join('、')}`);
    error.code = lastError?.code || 'INSTALL_LEASE_UNAVAILABLE';
    throw error;
}

async function acquireGlobalInstallLock() {
    const lease = await acquireInstallerLease();
    const root = installerStateRoot();
    try {
        const rootStat = ensureDirectoryPathDurable(root, { mode: 0o700 });
        if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
            throw new Error(`安装器状态根目录必须是普通目录：${root}`);
        }
        assertPrivateManagedDirectory(root, rootStat, { privateOnly: true });
        const fileLock = acquireInstallLock(root, {
            lockName: 'active-install.lock',
            target: 'all-sillytavern-targets',
            serializedRecovery: true,
        });
        let preserveFileLock = false;
        let leaseReleasePromise = null;
        const releaseLease = () => {
            if (!leaseReleasePromise) leaseReleasePromise = Promise.resolve().then(() => lease.release());
            return leaseReleasePromise;
        };
        return {
            ...fileLock,
            get recoveryRequired() { return fileLock.recoveryRequired; },
            get recoveryPaths() { return fileLock.recoveryPaths; },
            get recoveryPhase() { return fileLock.recoveryPhase; },
            async release() {
                let releaseError = null;
                if (!preserveFileLock) {
                    try { fileLock.release(); } catch (error) { releaseError = error; }
                }
                try {
                    await releaseLease();
                } catch (error) {
                    releaseError = releaseError
                        ? aggregateInstallErrors([releaseError, error], '安装文件锁与进程租约均未能安全释放')
                        : error;
                }
                if (releaseError) throw releaseError;
            },
            async markRecoveryRequired(details) {
                preserveFileLock = true;
                let markError = null;
                try { fileLock.markRecoveryRequired(details); } catch (error) { markError = error; }
                try {
                    await releaseLease();
                } catch (error) {
                    markError = markError
                        ? aggregateInstallErrors([markError, error], '安装恢复锁与进程租约均未能安全收尾')
                        : error;
                }
                if (markError) throw markError;
            },
        };
    } catch (error) {
        try { await lease.release(); } catch (_) {}
        throw error;
    }
}

function normalizeInstallRecoveryPaths(paths, {
    label,
    required = false,
} = {}) {
    if (!Array.isArray(paths) || (required && paths.length === 0)) {
        throw new Error(`${label || '安装恢复路径'}缺失`);
    }
    const transactionsRoot = path.resolve(installerTransactionsRoot());
    const normalized = paths.map((item) => {
        if (typeof item !== 'string' || !item || item.length > 4096 || !path.isAbsolute(item)) {
            throw new Error(`${label || '安装恢复路径'}包含无效路径`);
        }
        const candidate = path.resolve(item);
        if (!candidate.startsWith(`${transactionsRoot}${path.sep}`)
            || !path.basename(candidate).startsWith('transaction-')) {
            throw new Error(`${label || '安装恢复路径'}不在私有事务目录中：${candidate}`);
        }
        return candidate;
    });
    if (new Set(normalized).size !== normalized.length) {
        throw new Error(`${label || '安装恢复路径'}包含重复路径`);
    }
    return normalized.sort();
}

async function recoverInterruptedGlobalInstallTransactions(installLock, {
    listTransactions = interruptedInstallTransactions,
    recoverTransactions = recoverInterruptedInstallTransactions,
    finalizeTransactions = finalizeRecoveredInstallTransactions,
} = {}) {
    const inheritedRaw = installLock?.recoveryRequired === true && Array.isArray(installLock?.recoveryPaths)
        ? installLock.recoveryPaths
        : [];
    let interrupted = [];
    let discoveredPaths = [];
    let finalizationStarted = false;
    let finalizationCandidates = [];
    try {
        const inheritedPhase = installLock?.recoveryRequired === true
            && installLock?.recoveryPhase === 'finalize-pending'
            ? 'finalize-pending'
            : 'restore';
        const inheritedPaths = installLock?.recoveryRequired === true
            ? normalizeInstallRecoveryPaths(inheritedRaw, { label: '安装锁恢复路径', required: true })
            : [];
        interrupted = listTransactions();
        discoveredPaths = normalizeInstallRecoveryPaths(
            interrupted.map((item) => item?.root),
            { label: '安装事务扫描结果' },
        );
        if (installLock?.recoveryRequired === true) {
            if (inheritedPhase === 'finalize-pending') {
                const inheritedSet = new Set(inheritedPaths);
                if (discoveredPaths.some((item) => !inheritedSet.has(item))) {
                    throw new Error('安装锁删除候选与私有事务扫描结果不一致');
                }
                if (interrupted.some((item) => item?.status !== 'recovered')) {
                    throw new Error('安装锁删除阶段发现尚未完成恢复的事务');
                }
            } else if (inheritedPaths.length !== discoveredPaths.length
                || inheritedPaths.some((item, index) => item !== discoveredPaths[index])) {
                throw new Error('安装锁恢复路径与私有事务扫描结果不一致');
            }
        }
        if (installLock?.recoveryRequired === true && inheritedPhase === 'finalize-pending') {
            finalizationCandidates = inheritedPaths;
            finalizationStarted = true;
            finalizeTransactions(interrupted);
            await Promise.resolve(installLock.clearRecoveryRequired());
            return true;
        }
        if (!interrupted.length) return false;
        recoverTransactions(interrupted, { finalize: false });
        if (installLock?.recoveryRequired === true) {
            await Promise.resolve(installLock.clearRecoveryRequired());
        }
        finalizationCandidates = discoveredPaths;
        finalizationStarted = true;
        finalizeTransactions(interrupted);
        return true;
    } catch (recoveryError) {
        let remainingPaths = [];
        let remainingPathsVerified = false;
        if (finalizationStarted) {
            try {
                remainingPaths = normalizeInstallRecoveryPaths(
                    listTransactions().map((item) => item?.root),
                    { label: '安装恢复剩余事务' },
                );
                remainingPathsVerified = true;
            } catch (_) {}
        }
        const fallbackPaths = uniquePaths([
            ...finalizationCandidates,
            ...inheritedRaw.filter((item) => typeof item === 'string' && path.isAbsolute(item)),
            ...discoveredPaths,
            ...interrupted
                .map((item) => item?.root)
                .filter((item) => typeof item === 'string' && path.isAbsolute(item)),
        ]);
        const recoveryPaths = remainingPathsVerified && remainingPaths.length
            ? remainingPaths
            : fallbackPaths;
        const recoveryPhase = finalizationStarted ? 'finalize-pending' : 'restore';
        if (!recoveryPaths.length) {
            throw new Error(`检测到未完成的安装恢复，但无法确认任何私有恢复路径：${recoveryError.message || recoveryError}`, {
                cause: recoveryError,
            });
        }
        const error = new Error(`检测到未完成的安装恢复，自动恢复未通过：${recoveryError.message || recoveryError}`);
        error.code = 'INSTALL_RECOVERY_REQUIRED';
        error.recoveryPath = recoveryPaths[0] || '';
        error.recoveryPaths = recoveryPaths;
        error.recoveryPhase = recoveryPhase;
        try {
            await installLock.markRecoveryRequired({ recoveryPaths, recoveryPhase });
        } catch (markError) {
            throw aggregateInstallErrors(
                [error, markError],
                '检测到未完成的安装恢复，且恢复锁状态无法安全落盘',
                { code: 'INSTALL_RECOVERY_REQUIRED', recoveryPaths, recoveryPhase },
            );
        }
        throw error;
    }
}

async function announceInstallerReady(installLock, processImpl = process, {
    timeoutMs = INSTALLER_READY_ACK_TIMEOUT_MS,
} = {}) {
    if (typeof processImpl.send !== 'function') return false;
    if (processImpl.connected !== true) {
        const error = new Error('安装器 IPC 通道已断开，尚未开始写入目标');
        error.code = 'INSTALL_READY_CHANNEL_CLOSED';
        throw error;
    }
    const processIdentity = String(installLock?.processIdentity || '');
    if (!processIdentity) {
        const error = new Error('安装器就绪前无法确认当前进程出生身份');
        error.code = 'INSTALL_PROCESS_IDENTITY_UNAVAILABLE';
        throw error;
    }
    const nonce = crypto.randomUUID();
    await new Promise((resolve, reject) => {
        let settled = false;
        let timer = null;
        const finish = (error) => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            processImpl.removeListener?.('message', onMessage);
            if (error) reject(error);
            else resolve();
        };
        const onMessage = (message) => {
            if (message?.type === INSTALLER_READY_ACK_TYPE && message?.nonce === nonce) finish();
        };
        processImpl.on('message', onMessage);
        timer = setTimeout(() => {
            const error = new Error('安装器就绪握手超时，尚未开始写入目标');
            error.code = 'INSTALL_READY_HANDSHAKE_TIMEOUT';
            finish(error);
        }, timeoutMs);
        try {
            processImpl.send({
                type: INSTALLER_READY_MESSAGE_TYPE,
                nonce,
                pid: processImpl.pid,
                processIdentity,
            }, (error) => {
                if (error) finish(error);
            });
        } catch (error) {
            finish(error);
        }
    });
    try { processImpl.disconnect?.(); } catch (_) {}
    return true;
}

async function prepareInstallerAfterLock(installLock, {
    processImpl = process,
    readyTimeoutMs = INSTALLER_READY_ACK_TIMEOUT_MS,
    recoverInterrupted = recoverInterruptedGlobalInstallTransactions,
} = {}) {
    const announced = await announceInstallerReady(installLock, processImpl, { timeoutMs: readyTimeoutMs });
    const recovered = await recoverInterrupted(installLock);
    return { announced, recovered };
}

function writeInstallState(stDir, state) {
    const statePath = path.join(stDir, '.st-iot-bridge', 'install-state.json');
    const body = {
        schemaVersion: 1,
        target: path.resolve(stDir),
        updatedAt: new Date().toISOString(),
        ...state,
    };
    atomicWriteFile(statePath, `${JSON.stringify(body, null, 2)}\n`, 'utf8', {
        rootDir: stDir,
        label: '安装状态',
    });
    return body;
}

function verifyPluginRuntime(pluginDir, { spawnImpl = spawnSync } = {}) {
    const result = spawnImpl(process.execPath, ['-e', "require('./index.js'); console.log('plugin-import-ok')"], {
        cwd: pluginDir,
        env: { ...strictRuntimeEnvironment(process.env), IOT_ENABLED: 'false' },
        encoding: 'utf8',
        stdio: 'pipe',
        timeout: 30_000,
        windowsHide: true,
    });
    if (result.error || result.status !== 0 || !String(result.stdout || '').includes('plugin-import-ok')) {
        const detail = String(result.stderr || result.stdout || result.error?.message || '').trim();
        throw new Error(`插件运行导入检查失败${detail ? `：${detail}` : ''}`);
    }
    return true;
}

function enableServerPlugins(stDir) {
    assertSillyTavernManagedPathsSafe(stDir);
    const configPath = path.join(stDir, 'config.yaml');
    const defaultConfigPath = path.join(stDir, 'default', 'config.yaml');

    if (!fs.existsSync(configPath) && fs.existsSync(defaultConfigPath)) {
        copy(defaultConfigPath, configPath, { rootDir: stDir, label: '酒馆配置' });
    }
    if (!fs.existsSync(configPath)) {
        throw new Error(`未找到 config.yaml：${configPath}`);
    }

    const current = fs.readFileSync(configPath, 'utf8');
    const next = replaceTopLevelScalar(current, 'enableServerPlugins', 'true');
    atomicWriteFile(configPath, next, 'utf8', { rootDir: stDir, label: '酒馆配置' });
}

function normalizePort(value) {
    if (!String(value || '').trim()) return 0;
    const port = Number.parseInt(value, 10);
    return Number.isInteger(port) && port > 0 && port <= 65535 ? port : 0;
}

function setSillyTavernPort(stDir, port) {
    if (!port) return false;
    assertSillyTavernManagedPathsSafe(stDir);
    const configPath = path.join(stDir, 'config.yaml');
    if (!fs.existsSync(configPath)) return false;
    const current = fs.readFileSync(configPath, 'utf8');
    const next = replaceTopLevelScalar(current, 'port', String(port));
    if (next === current) return false;
    atomicWriteFile(configPath, next, 'utf8', { rootDir: stDir, label: '酒馆配置' });
    console.log(`已将 SillyTavern 端口设置为 ${port}，8000 可继续留给其他本地项目。`);
    return true;
}

function copyServerPlugin(pluginDir, stDir) {
    for (const file of MANAGED_PLUGIN_FILES.filter((candidate) => candidate !== 'package-lock.json')) {
        copy(path.join(ROOT_DIR, file), path.join(pluginDir, file), { rootDir: stDir, label: `服务端插件 ${file}` });
    }
    const lockPath = path.join(ROOT_DIR, 'package-lock.json');
    if (fs.existsSync(lockPath)) copy(lockPath, path.join(pluginDir, 'package-lock.json'), { rootDir: stDir, label: '服务端插件 package-lock.json' });
    for (const directory of MANAGED_PLUGIN_DIRS) {
        copyDirectory(path.join(ROOT_DIR, directory), path.join(pluginDir, directory), { rootDir: stDir, label: `服务端插件 ${directory}` });
    }

    const envPath = path.join(pluginDir, '.env');
    if (!fs.existsSync(envPath)) {
        copy(path.join(ROOT_DIR, '.env.example'), envPath, { rootDir: stDir, label: '服务端插件安全配置' });
        console.log('已创建安全默认配置，真实设备控制保持关闭。');
    }
}

function deployServerPlugin(pluginDir, { installImpl = installDependencies, stDir = path.dirname(path.dirname(pluginDir)) } = {}) {
    assertManagedPathWithinRoot(stDir, pluginDir, '服务端插件');
    fs.mkdirSync(path.dirname(pluginDir), { recursive: true });
    const backupDir = fs.mkdtempSync(path.join(path.dirname(pluginDir), `.${PLUGIN_ID}-files-backup-`));
    const envExisted = fs.existsSync(path.join(pluginDir, '.env'));
    let filesModified = false;
    let preserveBackup = false;
    try {
        for (const entry of [...MANAGED_PLUGIN_FILES, ...MANAGED_PLUGIN_DIRS]) {
            const current = path.join(pluginDir, entry);
            if (!fs.existsSync(current)) continue;
            const backup = path.join(backupDir, entry);
            fs.mkdirSync(path.dirname(backup), { recursive: true });
            fs.cpSync(current, backup, { recursive: true, force: true });
        }
        filesModified = true;
        copyServerPlugin(pluginDir, stDir);
        installImpl(pluginDir);
    } catch (error) {
        const rollbackFailures = [];
        if (filesModified) {
            for (const entry of [...MANAGED_PLUGIN_FILES, ...MANAGED_PLUGIN_DIRS]) {
                try {
                    fs.rmSync(path.join(pluginDir, entry), { recursive: true, force: true });
                    const backup = path.join(backupDir, entry);
                    if (fs.existsSync(backup)) fs.cpSync(backup, path.join(pluginDir, entry), { recursive: true, force: true });
                } catch (rollbackError) {
                    rollbackFailures.push(rollbackError);
                }
            }
            if (!envExisted) {
                try { fs.rmSync(path.join(pluginDir, '.env'), { force: true }); } catch (rollbackError) { rollbackFailures.push(rollbackError); }
            }
        }
        if (rollbackFailures.length) {
            preserveBackup = true;
            const aggregate = new AggregateError([error, ...rollbackFailures], `插件部署失败且旧文件未能全部恢复；恢复材料保留在 ${backupDir}`);
            aggregate.code = 'PLUGIN_RECOVERY_INCOMPLETE';
            aggregate.recoveryPath = backupDir;
            throw aggregate;
        }
        throw error;
    } finally {
        if (!preserveBackup) fs.rmSync(backupDir, { recursive: true, force: true });
    }
}

function copyUiExtension(stDir) {
    assertSillyTavernManagedPathsSafe(stDir);
    const sourceDir = path.join(ROOT_DIR, 'ui');
    const currentDir = path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', PLUGIN_ID);
    const legacyDir = path.join(stDir, 'public', 'extensions', 'third-party', PLUGIN_ID);
    for (const file of MANAGED_UI_FILES) {
        const source = path.join(sourceDir, file);
        if (!fs.existsSync(source)) continue;
        copy(source, path.join(currentDir, file), { rootDir: stDir, label: `酒馆 HUD ${file}` });
        if (fs.existsSync(legacyDir)) copy(source, path.join(legacyDir, file), { rootDir: stDir, label: `兼容版酒馆 HUD ${file}` });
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
        const archive = `electron-v${version}-${platform}-${process.arch}.zip`;
        const downloadUrl = `https://github.com/electron/electron/releases/download/v${version}/${archive}`;
        return {
            version,
            archive,
            downloadUrl,
            cacheDirectory: electronCacheDirectory(downloadUrl),
        };
    } catch (_) {
        return null;
    }
}

function electronArchiveInCache(cacheDir, spec) {
    if (!cacheDir || !spec) return '';
    const archive = path.join(path.resolve(cacheDir), spec.cacheDirectory, spec.archive);
    try {
        const stat = fs.lstatSync(archive);
        return stat.isFile() && !stat.isSymbolicLink() && stat.size > 0 ? archive : '';
    } catch (_) {
        return '';
    }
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
        ? electronCacheCandidates.find((candidate) => electronArchiveInCache(candidate, electronSpec))
        : '';
    if (offlineCache && (!needsElectron || electronCache)) {
        attempts.push({
            id: 'offline-cache',
            label: '随包离线依赖',
            args: ['--offline', `--cache=${offlineCache}`],
            env: {
                npm_config_cache: offlineCache,
                npm_config_offline: 'true',
                ...(electronCache ? {
                    electron_config_cache: electronCache,
                    ELECTRON_MIRROR: '',
                    npm_config_electron_mirror: '',
                } : {}),
            },
        });
    }

    if (requireOfflineMode(env)) {
        if (!offlineCache) throw new Error('完整离线模式缺少可用 npm cache，已拒绝联网回退。');
        if (needsElectron && !electronCache) throw new Error('完整离线模式缺少 Electron 官方缓存布局，已拒绝联网回退。');
        return attempts;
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

function strictRuntimeEnvironment(env = {}) {
    const allowed = new Set([
        'PATH', 'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH',
        'TMPDIR', 'TMP', 'TEMP', 'SYSTEMROOT', 'WINDIR', 'COMSPEC',
        'PATHEXT', 'LANG', 'LC_ALL', 'CI', 'ST_IOT_REQUIRE_OFFLINE',
        'ST_IOT_DISABLE_MIRRORS',
    ]);
    const clean = {};
    for (const [key, value] of Object.entries(env)) {
        if (allowed.has(key.toUpperCase())) clean[key] = value;
    }
    if (!strictRuntimeEnvironment.npmConfigs) {
        const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-empty-npm-config-'));
        OFFLINE_SNAPSHOT_DIRS.add(directory);
        const user = path.join(directory, 'user.npmrc');
        const global = path.join(directory, 'global.npmrc');
        fs.writeFileSync(user, '', { mode: 0o600 });
        fs.writeFileSync(global, '', { mode: 0o600 });
        strictRuntimeEnvironment.npmConfigs = { user, global };
    }
    clean.npm_config_userconfig = strictRuntimeEnvironment.npmConfigs.user;
    clean.npm_config_globalconfig = strictRuntimeEnvironment.npmConfigs.global;
    return clean;
}

function npmInstallEnvironment(env, sourceEnv, { strict = false } = {}) {
    const next = strict ? strictRuntimeEnvironment(env) : { ...env };
    return { ...next, ...sourceEnv };
}

function dependencyTreeReady(directory, {
    omitDev = false,
    env = process.env,
    npmInvocation = resolveNpmInvocation(),
    spawnImpl = spawnSync,
} = {}) {
    if (!fs.existsSync(path.join(directory, 'package.json'))) return false;
    const args = ['ls', '--depth=0', '--json'];
    if (omitDev) args.push('--omit=dev');
    const result = spawnNpmSync(args, {
        cwd: directory,
        stdio: 'pipe',
        encoding: 'utf8',
        env,
        windowsHide: true,
    }, { invocation: npmInvocation, spawnImpl });
    return !result.error && result.status === 0;
}

function runNpmInstallWithFallback({
    directory,
    omitDev = false,
    rootDir = ROOT_DIR,
    env = process.env,
    npmInvocation = resolveNpmInvocation(),
    spawnImpl = spawnSync,
    logger = console,
} = {}) {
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
            const attemptEnv = npmInstallEnvironment(env, {
                PUPPETEER_SKIP_DOWNLOAD: '1',
                npm_config_logs_dir: path.join(os.tmpdir(), 'st-iot-npm-logs', String(process.pid)),
                ...source.env,
            }, { strict: requireOfflineMode(env) });
            const result = spawnNpmSync([...baseArgs, ...source.args], {
                cwd: directory,
                stdio: 'inherit',
                env: attemptEnv,
                windowsHide: true,
            }, { invocation: npmInvocation, spawnImpl });
            if (!result.error && result.status === 0
                && dependencyTreeReady(directory, {
                    omitDev,
                    env: attemptEnv,
                    npmInvocation,
                    spawnImpl,
                })) {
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
    const ready = pluginDependenciesReady(pluginDir)
        && dependencyTreeReady(pluginDir, { omitDev: true });
    if (shouldReuseDependencies(ready, { force: hasOption('--force-npm-install') })) {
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
    const ready = dependenciesReady(stDir, REQUIRED_SILLYTAVERN_DEPS)
        && dependencyTreeReady(stDir);
    if (shouldReuseDependencies(ready, { force: hasOption('--force-npm-install') })) {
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
    const result = spawnNpmSync(['run', 'build'], {
        cwd: frontendDir,
        stdio: 'inherit',
        env: npmInstallEnvironment(process.env, {}, { strict: requireOfflineMode() }),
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
        && dependencyTreeReadyImpl(path.join(controlPanelDir, 'backend'), { omitDev: true })
        && dependencyTreeReadyImpl(path.join(controlPanelDir, 'frontend'));
}

function electronRuntimeReady(controlPanelDir, { spawnImpl = spawnSync } = {}) {
    const electronDir = path.join(controlPanelDir, 'node_modules', 'electron');
    const pathFile = path.join(electronDir, 'path.txt');
    try {
        const expectedSpec = electronPackageSpec(controlPanelDir);
        if (!expectedSpec) return false;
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
        const installedVersion = String(JSON.parse(fs.readFileSync(path.join(electronDir, 'package.json'), 'utf8')).version || '');
        if (installedVersion !== expectedSpec.version) return false;
        const version = spawnImpl(executable, ['--version'], {
            cwd: controlPanelDir,
            stdio: 'pipe',
            encoding: 'utf8',
            timeout: 10_000,
            windowsHide: true,
            env: npmInstallEnvironment(process.env, {}, { strict: true }),
        });
        return !version.error && version.status === 0
            && String(version.stdout || version.stderr || '').trim().replace(/^v/, '') === expectedSpec.version;
    } catch (_) {
        return false;
    }
}

function sha256FileSync(file) {
    const descriptor = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    try {
        const stat = fs.fstatSync(descriptor);
        if (!stat.isFile()) throw new Error(`不是普通文件：${file}`);
        const hash = crypto.createHash('sha256');
        const buffer = Buffer.allocUnsafe(1024 * 1024);
        let offset = 0;
        while (true) {
            const read = fs.readSync(descriptor, buffer, 0, buffer.length, offset);
            if (!read) break;
            hash.update(buffer.subarray(0, read));
            offset += read;
        }
        return hash.digest('hex');
    } finally {
        fs.closeSync(descriptor);
    }
}

function portablePythonReady(directory, version, { spawnImpl = spawnSync, env = process.env } = {}) {
    const python = path.join(directory, 'bin', 'python3');
    try {
        fs.accessSync(python, fs.constants.X_OK);
        const result = spawnImpl(python, ['--version'], {
            encoding: 'utf8',
            stdio: 'pipe',
            timeout: 10_000,
            env: requireOfflineMode(env) ? strictRuntimeEnvironment(env) : env,
        });
        return !result.error && result.status === 0
            && String(result.stdout || result.stderr || '').trim() === `Python ${version}`;
    } catch (_) {
        return false;
    }
}

function preparePortablePython({ rootDir = ROOT_DIR, env = process.env, spawnImpl = spawnSync } = {}) {
    if (process.platform === 'win32') return '';
    const manifestPath = path.join(rootDir, 'scripts', 'python-runtime-release.json');
    if (!fs.statSync(manifestPath, { throwIfNoEntry: false })?.isFile()) {
        if (requireOfflineMode(env)) throw new Error('完整离线模式缺少 Python 运行时发布清单。');
        return '';
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const key = `${process.platform}-${process.arch}`;
    const artifact = manifest.artifacts?.[key];
    if (!artifact) {
        if (requireOfflineMode(env)) throw new Error(`完整离线模式不包含 ${key} 的 Python 运行时。`);
        return '';
    }
    const runtime = path.join(rootDir, '.runtime', 'python');
    if (portablePythonReady(runtime, manifest.version, { spawnImpl, env })) return path.join(runtime, 'bin', 'python3');
    const archive = uniquePaths([
        env.ST_IOT_PYTHON_RUNTIME_ARCHIVE,
        path.join(rootDir, 'offline', artifact.file),
        path.join(rootDir, artifact.file),
    ]).find((candidate) => fs.statSync(candidate, { throwIfNoEntry: false })?.isFile());
    if (!archive) {
        if (requireOfflineMode(env)) throw new Error('完整离线模式缺少随包 Python 运行时。');
        return '';
    }
    if (sha256FileSync(archive) !== artifact.sha256) throw new Error('随包 Python 运行时完整性校验失败。');
    const listing = spawnImpl('/usr/bin/tar', ['-tzf', archive], { encoding: 'utf8', stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 });
    if (listing.error || listing.status !== 0) throw new Error('无法读取随包 Python 运行时目录。');
    const entries = String(listing.stdout || '').split(/\r?\n/).filter(Boolean);
    if (!entries.length || entries.length > 100_000) throw new Error('随包 Python 运行时目录为空或过大。');
    for (const entry of entries) {
        const normalized = entry.replace(/\\/g, '/');
        const parts = normalized.split('/').filter(Boolean);
        if (normalized.startsWith('/') || parts.includes('..') || parts[0] !== artifact.archiveRoot) {
            throw new Error(`随包 Python 运行时包含不安全路径：${entry}`);
        }
    }

    const parent = path.join(rootDir, '.runtime');
    fs.mkdirSync(parent, { recursive: true });
    const stage = fs.mkdtempSync(path.join(parent, '.python-stage-'));
    const backup = `${runtime}.previous-${process.pid}-${Date.now()}`;
    try {
        const extracted = spawnImpl('/usr/bin/tar', ['-xzf', archive, '-C', stage], { stdio: 'inherit' });
        if (extracted.error || extracted.status !== 0) throw new Error('解压随包 Python 运行时失败。');
        const candidate = path.join(stage, artifact.archiveRoot);
        if (!portablePythonReady(candidate, manifest.version, { spawnImpl, env })) throw new Error('随包 Python 运行时无法执行或版本不匹配。');
        const hadRuntime = fs.existsSync(runtime);
        if (hadRuntime) fs.renameSync(runtime, backup);
        try {
            fs.renameSync(candidate, runtime);
        } catch (error) {
            if (hadRuntime && fs.existsSync(backup) && !fs.existsSync(runtime)) fs.renameSync(backup, runtime);
            throw error;
        }
        fs.rmSync(backup, { recursive: true, force: true });
    } finally {
        fs.rmSync(stage, { recursive: true, force: true });
    }
    return path.join(runtime, 'bin', 'python3');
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

    const child = spawnNpm(['run', 'electron:prod'], {
        cwd: controlPanelDir,
        detached: true,
        stdio: 'ignore',
    }, { spawnImpl });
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
    const reuseControlPanelDependencies = shouldReuseDependencies(
        controlPanelDependenciesReady(controlPanelDir),
        { force: hasOption('--force-npm-install') },
    );
    if (!reuseControlPanelDependencies) {
        runNpmInstall(controlPanelDir, { omitDev: true });
        runNpmInstall(path.join(controlPanelDir, 'backend'), { omitDev: true });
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
        const portablePython = preparePortablePython();
        const runtime = spawnSync(process.execPath, [path.join(controlPanelDir, 'tools', 'setup-runtime.js')], {
            cwd: controlPanelDir,
            stdio: 'inherit',
            env: {
                ...process.env,
                ...(portablePython ? { CUNZHI_BLE_PYTHON_BIN: portablePython } : {}),
            },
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
    console.log('用法：node scripts/install-plugin.js [--require-offline] [--sillytavern-dir <已有目录>] [--install-sillytavern-dir <新目录>] [--sillytavern-archive <离线包>] [--sillytavern-url <镜像>] [--no-download-sillytavern] [--sillytavern-port <端口>] [--skip-npm-install] [--skip-sillytavern-npm-install] [--force-npm-install] [--skip-control-panel] [--no-start-control-panel] [--no-start-sillytavern] [--no-tty] [--list-targets] [--target <机型档位>]');
    console.log('不传目录时，安装器会先查找现有酒馆；找不到则优先使用离线包，否则下载固定官方版本。');
    console.log('不传 --target 时按当前电脑自动选择机型档位；用 --list-targets 查看全部档位。');
}

// 机型档位只影响「准备哪个平台的离线/便携运行时」。默认按当前电脑检测，
// 显式 --target 用于给另一台机器准备离线包。选到不存在的档位必须直接失败，
// 不能静默回退成本机档位——否则用户以为在给 Windows 备包，实际拿到 Mac 归档。
function resolveInstallTarget() {
    const installTargets = require('./install-targets.js');
    const requested = readOption('--target') || process.env.ST_IOT_INSTALL_TARGET || '';
    if (requested) {
        const selected = installTargets.resolveTargetSelection(requested);
        console.log(`机型档位：${selected.label}（${selected.key}）｜${selected.statusNote}`);
        if (selected.key !== installTargets.detectCurrentTarget()) {
            console.log('注意：所选档位与当前电脑不一致，适合为另一台机器准备离线资源；在本机继续安装可能无法运行该运行时。');
        }
        return selected;
    }
    const detection = installTargets.recommendTarget();
    if (!detection.supported) {
        console.log(`当前环境为 ${detection.detected}，没有对应的固定运行时档位；将使用系统已有的 Node.js 继续。`);
        console.log('可用 --list-targets 查看现有档位，或用 --target 指定要准备的档位。');
        return null;
    }
    console.log(`机型档位：${detection.recommended.label}（${detection.recommended.key}）｜${detection.recommended.statusNote}`);
    return detection.recommended;
}


async function main() {
    if (hasOption('--help') || hasOption('-h')) {
        printHelp();
        return;
    }

    if (hasOption('--list-targets')) {
        console.log(require('./install-targets.js').formatTargetMenu());
        return;
    }

    assertNodeVersion();
    resolveInstallTarget();
    const installLock = await acquireGlobalInstallLock();
    let stDir = '';
    let phase = 'preflight';
    const completedPhases = [];
    let pluginReady = false;
    let controlPanelReady = false;
    let restartRequired = false;
    let failure = null;

    try {
        await prepareInstallerAfterLock(installLock);
        if (requireOfflineMode()) await assertOfflineBundle();
        stDir = await resolveSillyTavernDir();
        validateSillyTavernInstall(stDir);
        assertSillyTavernManagedPathsSafe(stDir);
        const nodeRequirement = assertNodeVersion({ stDir });
        const pluginDir = path.join(stDir, 'plugins', PLUGIN_ID);
        const sillyTavernPort = normalizePort(readOption('--sillytavern-port') || process.env.ST_IOT_SILLYTAVERN_PORT || DEFAULT_SILLYTAVERN_PORT);
        writeInstallState(stDir, { status: 'running', phase });
        console.log('ST IoT Bridge 安装器');
        console.log(`SillyTavern：${stDir}`);
        console.log(`Node.js：${process.version}（安装要求 ${nodeRequirement.range}）`);

        phase = 'sillytavern-dependencies';
        writeInstallState(stDir, { status: 'running', phase });
        prepareSillyTavernDependencies(stDir);
        assertSillyTavernManagedPathsSafe(stDir);
        completedPhases.push(phase);

        phase = 'plugin-and-hud';
        writeInstallState(stDir, { status: 'running', phase, completedPhases });
        const transaction = createManagedInstallTransaction(stDir);
        let sillyTavern;
        try {
            deployServerPlugin(pluginDir, { stDir });
            verifyPluginRuntime(pluginDir);
            enableServerPlugins(stDir);
            setSillyTavernPort(stDir, sillyTavernPort);
            copyUiExtension(stDir);
            sillyTavern = await startSillyTavern(stDir, sillyTavernPort);
            transaction.commit();
        } catch (error) {
            if (!transaction.committed) {
                try {
                    transaction.rollback();
                } catch (rollbackError) {
                    const aggregate = new AggregateError([error, rollbackError], '插件安装失败且文件恢复未全部完成');
                    aggregate.code = rollbackError?.code || error?.code || 'INSTALL_RECOVERY_INCOMPLETE';
                    aggregate.recoveryPath = rollbackError?.recoveryPath || error?.recoveryPath || transaction.backupRoot;
                    throw aggregate;
                }
            } else {
                if (!completedPhases.includes(phase)) completedPhases.push(phase);
                pluginReady = true;
                restartRequired = sillyTavern?.state === 'skipped' || sillyTavern?.state === 'running';
            }
            throw error;
        }
        completedPhases.push(phase);
        pluginReady = true;
        restartRequired = sillyTavern.state === 'skipped' || sillyTavern.state === 'running';
        writeInstallState(stDir, {
            status: 'running',
            phase,
            completedPhases,
            pluginReady,
            restartRequired,
        });

        phase = 'control-panel';
        writeInstallState(stDir, { status: 'running', phase, completedPhases, pluginReady, restartRequired });
        const controlPanel = await prepareControlPanel();
        if (controlPanel.bleState === 'mqtt-only') {
            const error = new Error('控制终端仅完成 MQTT，Windows 本机 BLE 运行时尚未交付，不能标记为完整安装。');
            error.code = 'WINDOWS_BLE_RUNTIME_BLOCKED';
            throw error;
        }
        completedPhases.push(phase);
        controlPanelReady = controlPanel.available && !controlPanel.skipped && controlPanel.bleState === 'ready';
        phase = 'complete';
        writeInstallState(stDir, {
            status: 'complete',
            phase,
            completedPhases,
            pluginReady,
            controlPanelReady,
            restartRequired,
        });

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
    } catch (error) {
        failure = error;
        if (stDir) {
            try {
                writeInstallState(stDir, {
                    status: 'failed',
                    phase,
                    completedPhases,
                    pluginReady,
                    controlPanelReady,
                    restartRequired,
                    error: error?.message || String(error),
                    recoveryPath: error?.recoveryPath || '',
                    recovery: '重新运行安装器会先重新检查已完成内容，再安全重试失败阶段；不会跳过完整性检查。',
                });
            } catch (stateError) {
                failure = aggregateInstallErrors([failure, stateError], '安装失败且恢复状态无法写入');
            }
        }
    }

    const pendingTransactions = [...ACTIVE_INSTALL_TRANSACTIONS];
    if (pendingTransactions.length) {
        const recoveryPaths = pendingTransactions.map((transaction) => transaction.backupRoot).filter(Boolean);
        const recoveryPhase = pendingTransactions.every((transaction) => transaction.recoveryPhase === 'finalize-pending')
            ? 'finalize-pending'
            : 'restore';
        const pendingError = new Error(`安装恢复尚未完成，恢复材料已保留：${recoveryPaths.join('，')}`);
        pendingError.code = 'INSTALL_RECOVERY_REQUIRED';
        pendingError.recoveryPath = recoveryPaths[0] || '';
        pendingError.recoveryPaths = recoveryPaths;
        failure = failure
            ? aggregateInstallErrors([failure, pendingError], '安装失败且仍有未完成的恢复事务', {
                code: 'INSTALL_RECOVERY_REQUIRED',
                recoveryPaths,
            })
            : pendingError;
        try {
            await installLock.markRecoveryRequired({ recoveryPaths, recoveryPhase });
        } catch (lockError) {
            failure = aggregateInstallErrors(
                [failure, lockError],
                '安装恢复未完成，且恢复锁状态无法安全落盘',
                { code: 'INSTALL_RECOVERY_REQUIRED', recoveryPaths },
            );
        }
        if (stDir) {
            try {
                writeInstallState(stDir, {
                    status: 'failed',
                    phase: 'recovery-required',
                    completedPhases,
                    pluginReady,
                    controlPanelReady,
                    restartRequired,
                    recoveryPaths,
                    error: pendingError.message,
                    recovery: '恢复材料已锁定，完成恢复前安装器不会覆盖目标。',
                });
            } catch (stateError) {
                failure = aggregateInstallErrors(
                    [failure, stateError],
                    '安装恢复路径已锁定，但状态文件无法更新',
                    { code: 'INSTALL_RECOVERY_REQUIRED', recoveryPaths },
                );
            }
        }
    } else try {
        await installLock.release();
    } catch (lockError) {
        failure = failure
            ? aggregateInstallErrors([failure, lockError], '安装流程结束，但安装锁未能安全释放')
            : lockError;
        if (stDir) {
            try {
                writeInstallState(stDir, {
                    status: 'failed',
                    phase: 'lock-release',
                    completedPhases,
                    pluginReady,
                    controlPanelReady,
                    restartRequired,
                    error: lockError?.message || String(lockError),
                    recovery: '安装内容已完成，但锁状态异常；确认没有安装进程后再按错误路径处理锁文件。',
                });
            } catch (stateError) {
                failure = aggregateInstallErrors([failure, stateError], '安装锁与恢复状态都未能安全收尾');
            }
        }
    }

    if (failure) throw failure;
}

module.exports = {
    DEFAULT_ELECTRON_MIRROR,
    DEFAULT_NPM_REGISTRY_MIRROR,
    INSTALLER_MINIMUM_NODE_MAJOR,
    INSTALLER_READY_ACK_TIMEOUT_MS,
    INSTALLER_READY_ACK_TYPE,
    INSTALLER_READY_MESSAGE_TYPE,
    assertNodeVersion,
    controlPanelDependenciesReady,
    deployServerPlugin,
    assertManagedPathWithinRoot,
    assertSillyTavernManagedPathsSafe,
    acquireInstallLock,
    acquireGlobalInstallLock,
    acquireInstallerLease,
    announceInstallerReady,
    captureProcessIdentity,
    captureProcessIdentityAsync,
    installLockOwnerIsAlive,
    installLockOwnerIsAliveAsync,
    inspectGlobalInstallLock,
    inspectGlobalInstallLockAsync,
    inspectGlobalInstallerActivity,
    installerTransactionsRoot,
    probeActiveInstallerLease,
    prepareInstallerAfterLock,
    recoverInterruptedGlobalInstallTransactions,
    aggregateInstallErrors,
    finalizeRecoveredInstallTransactions,
    fsyncPath,
    interruptedInstallTransactions,
    recoverInterruptedInstallTransactions,
    createManagedInstallTransaction,
    dependencyTreeReady,
    electronPackageSpec,
    electronArchiveInCache,
    electronRuntimeReady,
    npmInstallEnvironment,
    strictRuntimeEnvironment,
    minimumNodeMajorFromRange,
    npmSourcePlan,
    preparePortablePython,
    requireOfflineMode,
    parseNodeMajor,
    readSillyTavernNodeRequirement,
    resolveNpmInvocation,
    prepareSillyTavernDependencies,
    probeControlPanel,
    probeSillyTavern,
    probeSillyTavernPlugin,
    resolveSillyTavernDir,
    replaceTopLevelScalar,
    verifyPluginRuntime,
    writeInstallState,
    runNpmInstallWithFallback,
    shouldReuseDependencies,
    startControlPanel,
    startSillyTavern,
    validateInstallerSourceUrl,
};

if (require.main === module) {
    registerOfflineCleanupSignals();
    main().catch((error) => {
        console.error(`\n安装未完成：${error.message || error}`);
        process.exitCode = 1;
    });
}
