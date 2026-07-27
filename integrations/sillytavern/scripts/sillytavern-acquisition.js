#!/usr/bin/env node

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Readable, Transform } = require('stream');
const { pipeline } = require('stream/promises');
const { spawnSync } = require('child_process');

const DEFAULT_MANIFEST_PATH = path.join(__dirname, 'sillytavern-release.json');
const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 200_000;

function installerError(code, message, cause) {
    const error = new Error(message, cause ? { cause } : undefined);
    error.code = code;
    return error;
}

function validateReleaseManifest(input) {
    const manifest = { ...(input || {}) };
    if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(String(manifest.version || ''))) {
        throw installerError('INVALID_RELEASE_MANIFEST', '酒馆发布清单缺少有效版本号。');
    }
    if (!/^[A-Za-z0-9._-]+\.zip$/.test(String(manifest.archiveFile || ''))) {
        throw installerError('INVALID_RELEASE_MANIFEST', '酒馆发布清单包含无效归档文件名。');
    }
    if (!/^[A-Za-z0-9._-]+$/.test(String(manifest.archiveRoot || ''))) {
        throw installerError('INVALID_RELEASE_MANIFEST', '酒馆发布清单包含无效归档根目录。');
    }
    manifest.sha256 = String(manifest.sha256 || '').toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(manifest.sha256)) {
        throw installerError('INVALID_RELEASE_MANIFEST', '酒馆发布清单缺少固定 SHA-256 校验值。');
    }
    if (!Array.isArray(manifest.downloadUrls) || !manifest.downloadUrls.length) {
        throw installerError('INVALID_RELEASE_MANIFEST', '酒馆发布清单缺少官方下载地址。');
    }
    manifest.downloadUrls = manifest.downloadUrls.map((value) => validateDownloadUrl(value));
    return Object.freeze(manifest);
}

function readReleaseManifest(manifestPath = DEFAULT_MANIFEST_PATH) {
    let parsed;
    try {
        parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (error) {
        throw installerError('INVALID_RELEASE_MANIFEST', `无法读取酒馆发布清单：${manifestPath}`, error);
    }
    return validateReleaseManifest(parsed);
}

function validateDownloadUrl(value) {
    let parsed;
    try {
        parsed = new URL(String(value || ''));
    } catch (error) {
        throw installerError('INVALID_DOWNLOAD_URL', `无效的酒馆下载地址：${value}`, error);
    }
    const loopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && loopback)) {
        throw installerError('INVALID_DOWNLOAD_URL', `酒馆下载地址必须使用 HTTPS：${parsed.href}`);
    }
    if (parsed.username || parsed.password) {
        throw installerError('INVALID_DOWNLOAD_URL', '酒馆下载地址不能包含账号或密码。');
    }
    return parsed.href;
}

function defaultCacheDir() {
    if (process.platform === 'win32') {
        return path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'ST-IoT-Bridge', 'downloads');
    }
    if (process.platform === 'darwin') {
        return path.join(os.homedir(), 'Library', 'Caches', 'st-iot-bridge', 'downloads');
    }
    return path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'st-iot-bridge', 'downloads');
}

function defaultInstallDir() {
    return path.join(os.homedir(), 'SillyTavern-release');
}

function bundledArchiveCandidates(rootDir, manifest) {
    return [
        path.join(rootDir, 'offline', manifest.archiveFile),
        path.join(rootDir, 'vendor', manifest.archiveFile),
        path.join(rootDir, manifest.archiveFile),
    ];
}

async function sha256File(filePath) {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    for await (const chunk of stream) hash.update(chunk);
    return hash.digest('hex');
}

async function assertArchiveHash(filePath, expectedSha256) {
    const actual = await sha256File(filePath);
    if (actual !== expectedSha256) {
        throw installerError(
            'ARCHIVE_INTEGRITY_FAILED',
            `酒馆安装包完整性校验失败。期望 ${expectedSha256}，实际 ${actual}；已拒绝解压。`,
        );
    }
    return actual;
}

function contentRangeStart(response) {
    const value = response.headers.get('content-range') || '';
    const match = value.match(/^bytes\s+(\d+)-\d+\/\d+$/i);
    return match ? Number.parseInt(match[1], 10) : null;
}

function formatDownloadFailure(errors) {
    const details = errors.map(({ url, error }) => `${new URL(url).host}：${error.message || error}`).join('；');
    return `酒馆下载未完成。可重新运行继续下载，或使用 --sillytavern-archive 选择离线安装包。${details ? ` ${details}` : ''}`;
}

function createArchiveSizeLimit(maxBytes, startingBytes = 0) {
    let receivedBytes = startingBytes;
    return new Transform({
        transform(chunk, _encoding, callback) {
            receivedBytes += chunk.length;
            if (receivedBytes > maxBytes) {
                callback(installerError('ARCHIVE_TOO_LARGE', '酒馆安装包超过安全大小限制，已中止下载。'));
                return;
            }
            callback(null, chunk);
        },
    });
}

async function downloadArchive({
    urls,
    destination,
    expectedSha256,
    retries = 3,
    timeoutMs = 120_000,
    maxArchiveBytes = MAX_ARCHIVE_BYTES,
    fetchImpl = globalThis.fetch,
    onProgress = () => {},
} = {}) {
    if (typeof fetchImpl !== 'function') {
        throw installerError('DOWNLOAD_UNAVAILABLE', '当前 Node.js 不支持安全下载，请升级到 Node.js 20 或更高版本。');
    }
    if (!/^[a-f0-9]{64}$/.test(String(expectedSha256 || ''))) {
        throw installerError('INVALID_RELEASE_MANIFEST', '下载前必须提供固定 SHA-256 校验值。');
    }
    const safeUrls = (urls || []).map((value) => validateDownloadUrl(value));
    if (!safeUrls.length) throw installerError('DOWNLOAD_UNAVAILABLE', '没有可用的酒馆下载地址。');

    fs.mkdirSync(path.dirname(destination), { recursive: true });
    if (fs.existsSync(destination)) {
        try {
            await assertArchiveHash(destination, expectedSha256);
            onProgress({ phase: 'download-cache', message: '已验证本机下载缓存。', file: destination });
            return destination;
        } catch (error) {
            fs.rmSync(destination, { force: true });
        }
    }

    const partialPath = `${destination}.partial`;
    const failures = [];
    for (const url of safeUrls) {
        for (let attempt = 1; attempt <= retries; attempt += 1) {
            let existingBytes = fs.existsSync(partialPath) ? fs.statSync(partialPath).size : 0;
            if (existingBytes > maxArchiveBytes) fs.rmSync(partialPath, { force: true });
            existingBytes = fs.existsSync(partialPath) ? fs.statSync(partialPath).size : 0;
            onProgress({ phase: 'download', message: `正在获取酒馆 ${attempt}/${retries}`, url, existingBytes });

            try {
                const response = await fetchImpl(url, {
                    redirect: 'follow',
                    headers: existingBytes ? { Range: `bytes=${existingBytes}-` } : {},
                    signal: AbortSignal.timeout(timeoutMs),
                });
                validateDownloadUrl(response.url || url);

                if (response.status === 416 && existingBytes) {
                    await assertArchiveHash(partialPath, expectedSha256);
                    fs.renameSync(partialPath, destination);
                    return destination;
                }
                if (response.status !== 200 && response.status !== 206) {
                    throw installerError('DOWNLOAD_HTTP_FAILED', `下载服务器返回 HTTP ${response.status}。`);
                }

                const rangeStart = contentRangeStart(response);
                const canAppend = response.status === 206 && rangeStart === existingBytes;
                if (response.status === 206 && rangeStart !== existingBytes) {
                    throw installerError('DOWNLOAD_RANGE_INVALID', '下载服务器返回了不一致的续传范围。');
                }
                const flags = canAppend && existingBytes ? 'a' : 'w';
                const contentLength = Number(response.headers.get('content-length'));
                const expectedSize = Number.isFinite(contentLength) && contentLength >= 0
                    ? contentLength + (flags === 'a' ? existingBytes : 0)
                    : null;
                if (expectedSize !== null && expectedSize > maxArchiveBytes) {
                    throw installerError('ARCHIVE_TOO_LARGE', '酒馆安装包超过安全大小限制，已中止下载。');
                }
                if (!response.body) throw installerError('DOWNLOAD_EMPTY', '下载服务器没有返回安装包内容。');
                await pipeline(
                    Readable.fromWeb(response.body),
                    createArchiveSizeLimit(maxArchiveBytes, flags === 'a' ? existingBytes : 0),
                    fs.createWriteStream(partialPath, { flags }),
                );

                const size = fs.statSync(partialPath).size;
                if (size > maxArchiveBytes) {
                    fs.rmSync(partialPath, { force: true });
                    throw installerError('ARCHIVE_TOO_LARGE', '酒馆安装包超过安全大小限制，已拒绝继续。');
                }
                await assertArchiveHash(partialPath, expectedSha256);
                fs.renameSync(partialPath, destination);
                onProgress({ phase: 'download-complete', message: '酒馆安装包下载并校验完成。', file: destination, size });
                return destination;
            } catch (error) {
                failures.push({ url, error });
                if (['ARCHIVE_INTEGRITY_FAILED', 'DOWNLOAD_RANGE_INVALID', 'ARCHIVE_TOO_LARGE'].includes(error.code)) {
                    fs.rmSync(partialPath, { force: true });
                }
                if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, Math.min(250 * attempt, 750)));
            }
        }
    }
    throw installerError('DOWNLOAD_FAILED', formatDownloadFailure(failures), failures.at(-1)?.error);
}

function runArchiveCommand(command, args, label) {
    const result = spawnSync(command, args, {
        encoding: 'utf8',
        maxBuffer: 128 * 1024 * 1024,
        windowsHide: true,
    });
    if (result.error || result.status !== 0) {
        const detail = String(result.stderr || result.stdout || result.error?.message || '').trim();
        throw installerError('ARCHIVE_COMMAND_FAILED', `${label}失败${detail ? `：${detail}` : ''}`, result.error);
    }
    return result.stdout;
}

function powershellDecodedValue(value) {
    const encoded = Buffer.from(String(value), 'utf8').toString('base64');
    return `[System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${encoded}'))`;
}

function runEncodedPowerShell(script, label, runCommandImpl = runArchiveCommand) {
    const encodedCommand = Buffer.from(script, 'utf16le').toString('base64');
    return runCommandImpl('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-EncodedCommand',
        encodedCommand,
    ], label);
}

function listZipEntries(archivePath, platform = process.platform, {
    runCommandImpl = runArchiveCommand,
} = {}) {
    let output;
    if (platform === 'win32') {
        const script = [
            '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
            `$archivePath = ${powershellDecodedValue(archivePath)}`,
            'Add-Type -AssemblyName System.IO.Compression.FileSystem',
            '$zip = [System.IO.Compression.ZipFile]::OpenRead($archivePath)',
            'try { $zip.Entries | ForEach-Object { $_.FullName } } finally { $zip.Dispose() }',
        ].join('; ');
        output = runEncodedPowerShell(script, '读取安装包目录', runCommandImpl);
    } else {
        output = runCommandImpl('unzip', ['-Z1', archivePath], '读取安装包目录');
    }
    return output.split(/\r?\n/).map((entry) => entry.replace(/^\uFEFF/, '').trim()).filter(Boolean);
}

function validateZipEntries(entries, expectedRoot) {
    if (!entries.length || entries.length > MAX_ARCHIVE_ENTRIES) {
        throw installerError('ARCHIVE_ENTRY_LIMIT', '酒馆安装包目录为空或文件数量超过安全限制。');
    }
    for (const rawEntry of entries) {
        const entry = String(rawEntry).replace(/\\/g, '/');
        if (!entry || entry.includes('\0') || entry.startsWith('/') || /^[A-Za-z]:/.test(entry)) {
            throw installerError('ARCHIVE_PATH_UNSAFE', `酒馆安装包包含不安全路径：${rawEntry}`);
        }
        const parts = entry.split('/').filter(Boolean);
        if (parts.some((part) => part === '..') || parts[0] !== expectedRoot) {
            throw installerError('ARCHIVE_PATH_UNSAFE', `酒馆安装包包含越界路径：${rawEntry}`);
        }
    }
    return entries.length;
}

function extractZip(archivePath, destination, platform = process.platform, {
    runCommandImpl = runArchiveCommand,
} = {}) {
    fs.mkdirSync(destination, { recursive: true });
    if (platform === 'darwin') {
        runCommandImpl('/usr/bin/ditto', ['-x', '-k', archivePath, destination], '解压酒馆安装包');
        return;
    }
    if (platform === 'win32') {
        const script = [
            `$archivePath = ${powershellDecodedValue(archivePath)}`,
            `$destinationPath = ${powershellDecodedValue(destination)}`,
            'Expand-Archive -LiteralPath $archivePath -DestinationPath $destinationPath -Force',
        ].join('; ');
        runEncodedPowerShell(script, '解压酒馆安装包', runCommandImpl);
        return;
    }
    runCommandImpl('unzip', ['-q', archivePath, '-d', destination], '解压酒馆安装包');
}

function assertNoLinksOrOversizedTree(rootDir) {
    let entries = 0;
    const visit = (current) => {
        const stat = fs.lstatSync(current);
        if (stat.isSymbolicLink()) {
            throw installerError('ARCHIVE_LINK_UNSAFE', `酒馆安装包包含符号链接：${path.relative(rootDir, current)}`);
        }
        entries += 1;
        if (entries > MAX_ARCHIVE_ENTRIES) {
            throw installerError('ARCHIVE_ENTRY_LIMIT', '酒馆安装包解压后的文件数量超过安全限制。');
        }
        if (stat.isDirectory()) {
            for (const child of fs.readdirSync(current)) visit(path.join(current, child));
        }
    };
    visit(rootDir);
}

function validateSillyTavernInstall(stDir, expectedVersion = '') {
    const packagePath = path.join(stDir, 'package.json');
    const configTemplate = path.join(stDir, 'default', 'config.yaml');
    const publicDir = path.join(stDir, 'public');
    if (!fs.existsSync(packagePath) || !fs.existsSync(configTemplate) || !fs.statSync(publicDir, { throwIfNoEntry: false })?.isDirectory()) {
        throw installerError('INVALID_SILLYTAVERN_ARCHIVE', '安装包不是完整的 SillyTavern，已拒绝安装。');
    }
    let packageJson;
    try {
        packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
    } catch (error) {
        throw installerError('INVALID_SILLYTAVERN_ARCHIVE', '无法读取酒馆 package.json。', error);
    }
    if (packageJson.name !== 'sillytavern') {
        throw installerError('INVALID_SILLYTAVERN_ARCHIVE', '安装包应用身份不是 SillyTavern，已拒绝安装。');
    }
    if (expectedVersion && packageJson.version !== expectedVersion) {
        throw installerError('SILLYTAVERN_VERSION_MISMATCH', `酒馆版本不匹配：需要 ${expectedVersion}，安装包为 ${packageJson.version || '未知'}。`);
    }
    return packageJson;
}

async function installArchiveAtomically({ archivePath, targetDir, manifest, onProgress = () => {} }) {
    if (!fs.existsSync(archivePath) || !fs.statSync(archivePath).isFile()) {
        throw installerError('ARCHIVE_NOT_FOUND', `未找到酒馆离线安装包：${archivePath}`);
    }
    const size = fs.statSync(archivePath).size;
    if (size <= 0 || size > MAX_ARCHIVE_BYTES) {
        throw installerError('ARCHIVE_TOO_LARGE', '酒馆安装包为空或超过安全大小限制。');
    }
    await assertArchiveHash(archivePath, manifest.sha256);
    onProgress({ phase: 'verify', message: '酒馆安装包完整性校验通过。', file: archivePath });

    if (fs.existsSync(targetDir)) {
        try {
            validateSillyTavernInstall(targetDir);
            return { directory: targetDir, source: 'existing', version: require(path.join(targetDir, 'package.json')).version };
        } catch (error) {
            throw installerError('INSTALL_TARGET_OCCUPIED', `目标目录已存在但不是有效酒馆，安装器不会覆盖：${targetDir}`, error);
        }
    }

    const parentDir = path.dirname(targetDir);
    fs.mkdirSync(parentDir, { recursive: true });
    fs.accessSync(parentDir, fs.constants.W_OK);
    const stageDir = fs.mkdtempSync(path.join(parentDir, '.st-iot-sillytavern-'));
    const extractDir = path.join(stageDir, 'extract');
    try {
        validateZipEntries(listZipEntries(archivePath), manifest.archiveRoot);
        onProgress({ phase: 'extract', message: '正在安全解压酒馆。' });
        extractZip(archivePath, extractDir);
        const extractedRoot = path.join(extractDir, manifest.archiveRoot);
        assertNoLinksOrOversizedTree(extractedRoot);
        validateSillyTavernInstall(extractedRoot, manifest.version);
        fs.renameSync(extractedRoot, targetDir);
        onProgress({ phase: 'installed', message: `酒馆 ${manifest.version} 已安装。`, directory: targetDir });
        return { directory: targetDir, source: 'archive', version: manifest.version };
    } catch (error) {
        throw installerError(error.code || 'SILLYTAVERN_INSTALL_FAILED', `酒馆本体安装失败：${error.message || error}`, error);
    } finally {
        fs.rmSync(stageDir, { recursive: true, force: true });
    }
}

async function acquireSillyTavern({
    rootDir,
    targetDir = defaultInstallDir(),
    archivePath = '',
    manifest = readReleaseManifest(),
    cacheDir = defaultCacheDir(),
    downloadUrls,
    allowDownload = true,
    onProgress = () => {},
    fetchImpl,
} = {}) {
    const checkedManifest = validateReleaseManifest(manifest);
    const resolvedTarget = path.resolve(targetDir);
    if (fs.existsSync(resolvedTarget)) {
        try {
            const packageJson = validateSillyTavernInstall(resolvedTarget);
            return { directory: resolvedTarget, source: 'existing', version: packageJson.version };
        } catch (error) {
            throw installerError('INSTALL_TARGET_OCCUPIED', `目标目录已存在但不是有效酒馆，安装器不会覆盖：${resolvedTarget}`, error);
        }
    }

    let selectedArchive = archivePath ? path.resolve(archivePath) : '';
    if (!selectedArchive && rootDir) {
        selectedArchive = bundledArchiveCandidates(rootDir, checkedManifest).find((candidate) => fs.existsSync(candidate)) || '';
    }
    if (!selectedArchive) {
        if (!allowDownload) {
            throw installerError('SILLYTAVERN_NOT_FOUND', '未找到已安装的酒馆或离线安装包，且自动下载已关闭。');
        }
        selectedArchive = await downloadArchive({
            urls: downloadUrls || checkedManifest.downloadUrls,
            destination: path.join(cacheDir, checkedManifest.archiveFile),
            expectedSha256: checkedManifest.sha256,
            fetchImpl,
            onProgress,
        });
    }
    return installArchiveAtomically({ archivePath: selectedArchive, targetDir: resolvedTarget, manifest: checkedManifest, onProgress });
}

module.exports = {
    DEFAULT_MANIFEST_PATH,
    acquireSillyTavern,
    assertArchiveHash,
    bundledArchiveCandidates,
    defaultCacheDir,
    defaultInstallDir,
    downloadArchive,
    extractZip,
    installArchiveAtomically,
    listZipEntries,
    readReleaseManifest,
    sha256File,
    validateDownloadUrl,
    validateReleaseManifest,
    validateSillyTavernInstall,
    validateZipEntries,
};
