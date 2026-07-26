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
    for (const file of ['index.js', '.env.example', 'package.json', 'install.sh', 'install-integrated.sh', 'install-integrated.cmd', 'install-macos.command', 'install-windows.cmd', 'install-windows.ps1', 'test-smoke.js', 'test-install.js', 'test-installer-node.js', 'test-installer-runtime.js', 'test-node-bootstrap.js', 'test-sillytavern-acquisition.js']) {
        copy(path.join(ROOT_DIR, file), path.join(pluginDir, file));
    }
    const lockPath = path.join(ROOT_DIR, 'package-lock.json');
    if (fs.existsSync(lockPath)) copy(lockPath, path.join(pluginDir, 'package-lock.json'));
    for (const directory of ['src', 'ui', 'scripts', 'docs']) {
        copyDirectory(path.join(ROOT_DIR, directory), path.join(pluginDir, directory));
    }

    const envPath = path.join(pluginDir, '.env');
    if (!fs.existsSync(envPath)) {
        copy(path.join(ROOT_DIR, '.env.example'), envPath);
        console.log('已创建安全默认配置，真实设备控制保持关闭。');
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

function installDependencies(pluginDir) {
    if (hasOption('--skip-npm-install') || process.env.ST_IOT_SKIP_NPM_INSTALL === '1') {
        console.log('已跳过依赖安装。');
        return;
    }
    if (!hasOption('--force-npm-install') && pluginDependenciesReady(pluginDir)) {
        console.log('插件依赖已就绪，重新部署仅刷新插件文件。需要强制重装依赖时添加 --force-npm-install。');
        return;
    }

    const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const hasLockfile = fs.existsSync(path.join(pluginDir, 'package-lock.json'));
    const result = spawnSync(npmCommand, [hasLockfile ? 'ci' : 'install', '--omit=dev', '--no-audit', '--no-fund'], {
        cwd: pluginDir,
        stdio: 'inherit',
    });
    if (result.error || result.status !== 0) {
        if (pluginDependenciesReady(pluginDir)) {
            console.warn('依赖安装命令返回失败，但运行所需依赖仍可用；已保留本次插件文件部署。');
            return;
        }
        const detail = result.error?.message || `npm 退出代码 ${result.status ?? '未知'}`;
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
    if (dependenciesReady(stDir, REQUIRED_SILLYTAVERN_DEPS)) {
        console.log('SillyTavern 运行依赖已就绪。');
        return;
    }
    const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const hasLockfile = fs.existsSync(path.join(stDir, 'package-lock.json'));
    const result = spawnSync(npmCommand, [hasLockfile ? 'ci' : 'install', '--no-audit', '--no-fund'], {
        cwd: stDir,
        stdio: 'inherit',
        env: { ...process.env, PUPPETEER_SKIP_DOWNLOAD: '1' },
    });
    if (result.error || result.status !== 0 || !dependenciesReady(stDir, REQUIRED_SILLYTAVERN_DEPS)) {
        const detail = result.error?.message || `npm 退出代码 ${result.status ?? '未知'}`;
        throw new Error(`SillyTavern 本体已准备，但运行依赖安装失败（${detail}）。可重新运行继续，或改用包含依赖的离线发行包。`);
    }
}

function runNpmInstall(directory) {
    const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const hasLockfile = fs.existsSync(path.join(directory, 'package-lock.json'));
    const result = spawnSync(npmCommand, [hasLockfile ? 'ci' : 'install', '--no-audit', '--no-fund'], {
        cwd: directory,
        stdio: 'inherit',
        env: { ...process.env, PUPPETEER_SKIP_DOWNLOAD: '1' },
    });
    if (result.error || result.status !== 0) {
        throw new Error(`控制终端依赖安装失败：${directory}`);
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

function controlPanelDependenciesReady(controlPanelDir) {
    const electronBin = process.platform === 'win32'
        ? path.join(controlPanelDir, 'node_modules', '.bin', 'electron.cmd')
        : path.join(controlPanelDir, 'node_modules', '.bin', 'electron');
    return fs.existsSync(electronBin)
        && fs.existsSync(path.join(controlPanelDir, 'backend', 'node_modules', 'express', 'package.json'))
        && fs.existsSync(path.join(controlPanelDir, 'frontend', 'node_modules', 'vite', 'package.json'));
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
        runNpmInstall(controlPanelDir);
        runNpmInstall(path.join(controlPanelDir, 'backend'));
        runNpmInstall(path.join(controlPanelDir, 'frontend'));
    } else {
        console.log('控制终端依赖已就绪。');
    }

    buildControlPanelFrontend(controlPanelDir);

    if (process.platform !== 'win32') {
        const runtime = spawnSync(process.execPath, [path.join(controlPanelDir, 'tools', 'setup-runtime.js')], {
            cwd: controlPanelDir,
            stdio: 'inherit',
        });
        if (runtime.error || runtime.status !== 0) {
            throw new Error('控制终端已安装，但 BLE 运行时准备失败');
        }
    }

    const alreadyRunning = await isPortOpen(CONTROL_PANEL_PORT);
    let startState = alreadyRunning ? 'running' : 'manual';
    if (!hasOption('--no-start-control-panel') && !alreadyRunning) {
        const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
        const child = spawn(npmCommand, ['run', 'electron:prod'], {
            cwd: controlPanelDir,
            detached: true,
            stdio: 'ignore',
        });
        child.unref();
        startState = await waitForPort(CONTROL_PANEL_PORT) ? 'started' : 'unverified';
        if (startState === 'started') console.log('控制终端已启动。');
        else console.warn('控制终端已安装，但自动启动尚未确认；请从应用或安装目录手动打开。');
    }

    return { available: true, skipped: false, controlPanelDir, startState };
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
    enableServerPlugins(stDir);
    setSillyTavernPort(stDir, sillyTavernPort);
    copyServerPlugin(pluginDir);
    installDependencies(pluginDir);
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
            : `1. SillyTavern 尚未启动；准备完成后从 ${sillyTavernPort} 端口启动。`;
    console.log(sillyTavernStep);
    console.log(`2. ${controlPanelStep}在“设备接入”确认真机在线。`);
    console.log('3. 在酒馆主聊天页完成安全确认，然后使用真机 HUD。');
    console.log('4. 控制终端左侧“使用指南”提供设备接入、模型配置和问题排查说明。');
    console.log(`5. 需要诊断时运行：cd "${pluginDir}" && ${process.platform === 'win32' ? 'npm.cmd' : 'npm'} run doctor`);
}

module.exports = {
    INSTALLER_MINIMUM_NODE_MAJOR,
    assertNodeVersion,
    minimumNodeMajorFromRange,
    parseNodeMajor,
    readSillyTavernNodeRequirement,
    prepareSillyTavernDependencies,
    probeSillyTavern,
    probeSillyTavernPlugin,
    resolveSillyTavernDir,
    startSillyTavern,
};

if (require.main === module) {
    main().catch((error) => {
        console.error(`\n安装未完成：${error.message || error}`);
        process.exitCode = 1;
    });
}
