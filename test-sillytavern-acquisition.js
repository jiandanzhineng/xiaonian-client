#!/usr/bin/env node

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const {
    acquireSillyTavern,
    downloadArchive,
    extractZip,
    listZipEntries,
    readReleaseManifest,
    sha256File,
    validateDownloadUrl,
} = require('./scripts/sillytavern-acquisition');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-acquisition-'));

function crc32(buffer) {
    let crc = 0xffffffff;
    for (const byte of buffer) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function createZip(filePath, entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    for (const [entryName, content] of entries) {
        const name = Buffer.from(entryName, 'utf8');
        const data = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
        const checksum = crc32(data);

        const local = Buffer.alloc(30);
        local.writeUInt32LE(0x04034b50, 0);
        local.writeUInt16LE(20, 4);
        local.writeUInt16LE(0, 6);
        local.writeUInt16LE(0, 8);
        local.writeUInt32LE(checksum, 14);
        local.writeUInt32LE(data.length, 18);
        local.writeUInt32LE(data.length, 22);
        local.writeUInt16LE(name.length, 26);
        localParts.push(local, name, data);

        const central = Buffer.alloc(46);
        central.writeUInt32LE(0x02014b50, 0);
        central.writeUInt16LE(20, 4);
        central.writeUInt16LE(20, 6);
        central.writeUInt16LE(0, 8);
        central.writeUInt16LE(0, 10);
        central.writeUInt32LE(checksum, 16);
        central.writeUInt32LE(data.length, 20);
        central.writeUInt32LE(data.length, 24);
        central.writeUInt16LE(name.length, 28);
        central.writeUInt32LE(offset, 42);
        centralParts.push(central, name);
        offset += local.length + name.length + data.length;
    }

    const centralData = Buffer.concat(centralParts);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(centralData.length, 12);
    end.writeUInt32LE(offset, 16);
    fs.writeFileSync(filePath, Buffer.concat([...localParts, centralData, end]));
}

function fixtureEntries(root, { name = 'sillytavern', version = '1.18.0' } = {}) {
    return [
        [`${root}/package.json`, JSON.stringify({ name, version, engines: { node: '>= 20' } })],
        [`${root}/default/config.yaml`, 'enableServerPlugins: false\n'],
        [`${root}/public/index.html`, '<!doctype html><title>SillyTavern</title>'],
        [`${root}/server.js`, 'console.log("fixture")\n'],
    ];
}

async function manifestFor(archivePath, overrides = {}) {
    return {
        version: '1.18.0',
        archiveFile: path.basename(archivePath),
        archiveRoot: 'SillyTavern-1.18.0',
        sha256: await sha256File(archivePath),
        license: 'AGPL-3.0',
        source: 'https://github.com/SillyTavern/SillyTavern/tree/1.18.0',
        downloadUrls: ['https://example.invalid/SillyTavern.zip'],
        ...overrides,
    };
}

function listen(server) {
    return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => resolve(server.address().port));
    });
}

function close(server) {
    return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

function testWindowsArchiveCommandEncoding() {
    const archivePath = path.join(tempDir, "安装 包'一.zip");
    const destination = path.join(tempDir, "展开 目录'二");
    const calls = [];
    const runCommandImpl = (command, args, label) => {
        calls.push({ command, args, label });
        return label === '读取安装包目录' ? 'SillyTavern-1.18.0/package.json\r\n' : '';
    };

    assert.deepStrictEqual(
        listZipEntries(archivePath, 'win32', { runCommandImpl }),
        ['SillyTavern-1.18.0/package.json'],
    );
    extractZip(archivePath, destination, 'win32', { runCommandImpl });
    assert.strictEqual(calls.length, 2);

    const archiveToken = Buffer.from(archivePath, 'utf8').toString('base64');
    const destinationToken = Buffer.from(destination, 'utf8').toString('base64');
    for (const call of calls) {
        assert.strictEqual(call.command, 'powershell.exe');
        assert.deepStrictEqual(call.args.slice(0, 3), ['-NoProfile', '-NonInteractive', '-EncodedCommand']);
        assert.strictEqual(call.args.includes(archivePath), false);
        assert.strictEqual(call.args.includes(destination), false);
        const script = Buffer.from(call.args[3], 'base64').toString('utf16le');
        assert.ok(script.includes(archiveToken));
        assert.doesNotMatch(script, /\$args\s*\[/i);
        if (call.label === '读取安装包目录') assert.match(script, /OutputEncoding/);
        if (call.label === '解压酒馆安装包') assert.ok(script.includes(destinationToken));
    }
}

async function testOfflineInstall() {
    const archivePath = path.join(tempDir, 'offline.zip');
    createZip(archivePath, fixtureEntries('SillyTavern-1.18.0'));
    const manifest = await manifestFor(archivePath);
    const targetDir = path.join(tempDir, 'offline-target');
    const phases = [];
    const installed = await acquireSillyTavern({
        rootDir: tempDir,
        targetDir,
        archivePath,
        manifest,
        allowDownload: false,
        onProgress: ({ phase }) => phases.push(phase),
    });
    assert.strictEqual(installed.source, 'archive');
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(targetDir, 'package.json'))).name, 'sillytavern');
    assert.deepStrictEqual(phases, ['verify', 'extract', 'installed']);
    assert.deepStrictEqual(fs.readdirSync(tempDir).filter((name) => name.startsWith('.st-iot-sillytavern-')), []);

    const second = await acquireSillyTavern({ rootDir: tempDir, targetDir, archivePath, manifest, allowDownload: false });
    assert.strictEqual(second.source, 'existing');
}

async function testIntegrityAndTargetProtection() {
    const archivePath = path.join(tempDir, 'protected.zip');
    createZip(archivePath, fixtureEntries('SillyTavern-1.18.0'));
    const manifest = await manifestFor(archivePath);

    const corrupted = path.join(tempDir, 'corrupted.zip');
    fs.copyFileSync(archivePath, corrupted);
    fs.appendFileSync(corrupted, 'corruption');
    const corruptTarget = path.join(tempDir, 'corrupt-target');
    await assert.rejects(
        acquireSillyTavern({ rootDir: tempDir, targetDir: corruptTarget, archivePath: corrupted, manifest, allowDownload: false }),
        (error) => error.code === 'ARCHIVE_INTEGRITY_FAILED',
    );
    assert.strictEqual(fs.existsSync(corruptTarget), false);

    const occupied = path.join(tempDir, 'occupied-target');
    fs.mkdirSync(occupied);
    fs.writeFileSync(path.join(occupied, 'keep.txt'), 'preserve');
    await assert.rejects(
        acquireSillyTavern({ rootDir: tempDir, targetDir: occupied, archivePath, manifest, allowDownload: false }),
        (error) => error.code === 'INSTALL_TARGET_OCCUPIED' && /不会覆盖/.test(error.message),
    );
    assert.strictEqual(fs.readFileSync(path.join(occupied, 'keep.txt'), 'utf8'), 'preserve');
}

async function testHostileAndWrongArchives() {
    const traversal = path.join(tempDir, 'traversal.zip');
    createZip(traversal, [
        ...fixtureEntries('SillyTavern-1.18.0'),
        ['SillyTavern-1.18.0/../../escaped.txt', 'must-not-extract'],
    ]);
    await assert.rejects(
        acquireSillyTavern({
            rootDir: tempDir,
            targetDir: path.join(tempDir, 'traversal-target'),
            archivePath: traversal,
            manifest: await manifestFor(traversal),
            allowDownload: false,
        }),
        (error) => error.code === 'ARCHIVE_PATH_UNSAFE',
    );
    assert.strictEqual(fs.existsSync(path.join(tempDir, 'escaped.txt')), false);

    const wrongApp = path.join(tempDir, 'wrong-app.zip');
    createZip(wrongApp, fixtureEntries('SillyTavern-1.18.0', { name: 'lookalike' }));
    await assert.rejects(
        acquireSillyTavern({
            rootDir: tempDir,
            targetDir: path.join(tempDir, 'wrong-app-target'),
            archivePath: wrongApp,
            manifest: await manifestFor(wrongApp),
            allowDownload: false,
        }),
        (error) => error.code === 'INVALID_SILLYTAVERN_ARCHIVE',
    );

    const wrongVersion = path.join(tempDir, 'wrong-version.zip');
    createZip(wrongVersion, fixtureEntries('SillyTavern-1.18.0', { version: '1.17.0' }));
    await assert.rejects(
        acquireSillyTavern({
            rootDir: tempDir,
            targetDir: path.join(tempDir, 'wrong-version-target'),
            archivePath: wrongVersion,
            manifest: await manifestFor(wrongVersion),
            allowDownload: false,
        }),
        (error) => error.code === 'SILLYTAVERN_VERSION_MISMATCH',
    );
}

async function testInterruptedDownloadResume() {
    const source = path.join(tempDir, 'download-source.zip');
    createZip(source, fixtureEntries('SillyTavern-1.18.0'));
    const data = fs.readFileSync(source);
    const expectedSha256 = crypto.createHash('sha256').update(data).digest('hex');
    const destination = path.join(tempDir, 'resumed.zip');
    const partialPath = `${destination}.partial`;
    const ranges = [];
    let requests = 0;
    const fetchImpl = async (_url, options = {}) => {
        requests += 1;
        const range = options.headers?.Range || '';
        ranges.push(range);
        const start = Number.parseInt(String(range).match(/^bytes=(\d+)-$/)?.[1] || '0', 10);
        if (requests === 1) {
            let interruptionTimer;
            const body = new ReadableStream({
                start(controller) {
                    const startedAt = Date.now();
                    controller.enqueue(data.subarray(0, Math.floor(data.length / 2)));
                    interruptionTimer = setInterval(() => {
                        const persistedBytes = fs.existsSync(partialPath) ? fs.statSync(partialPath).size : 0;
                        if (persistedBytes > 0) {
                            clearInterval(interruptionTimer);
                            controller.error(new Error('simulated interrupted download'));
                        } else if (Date.now() - startedAt >= 2_000) {
                            clearInterval(interruptionTimer);
                            controller.error(new Error('partial download was not persisted before interruption'));
                        }
                    }, 5);
                },
                cancel() {
                    clearInterval(interruptionTimer);
                },
            });
            return new Response(body, {
                status: 200,
                headers: { 'Content-Length': data.length },
            });
        }
        return new Response(data.subarray(start), {
            status: start ? 206 : 200,
            headers: {
                'Content-Length': data.length - start,
                ...(start ? { 'Content-Range': `bytes ${start}-${data.length - 1}/${data.length}` } : {}),
            },
        });
    };
    await downloadArchive({
        urls: ['http://127.0.0.1/release.zip'],
        destination,
        expectedSha256,
        retries: 3,
        timeoutMs: 5_000,
        fetchImpl,
    });
    assert.strictEqual(await sha256File(destination), expectedSha256);
    assert.ok(ranges.slice(1).some((value) => /^bytes=[1-9]\d*-$/.test(value)), `missing resume request: ${ranges.join(',')}`);
}

async function testServerIgnoringRangeRestartsCleanly() {
    const source = path.join(tempDir, 'ignore-range-source.zip');
    createZip(source, fixtureEntries('SillyTavern-1.18.0'));
    const data = fs.readFileSync(source);
    const expectedSha256 = crypto.createHash('sha256').update(data).digest('hex');
    let sawRange = false;
    const server = http.createServer((request, response) => {
        sawRange ||= Boolean(request.headers.range);
        response.writeHead(200, { 'Content-Length': data.length });
        response.end(data);
    });
    const port = await listen(server);
    try {
        const destination = path.join(tempDir, 'ignore-range.zip');
        fs.writeFileSync(`${destination}.partial`, data.subarray(0, 40));
        await downloadArchive({
            urls: [`http://127.0.0.1:${port}/release.zip`],
            destination,
            expectedSha256,
            retries: 1,
            timeoutMs: 5_000,
        });
        assert.strictEqual(sawRange, true);
        assert.strictEqual(await sha256File(destination), expectedSha256);
    } finally {
        await close(server);
    }
}

async function testStreamingDownloadSizeLimit() {
    const payload = Buffer.alloc(4_096, 0x61);
    const expectedSha256 = crypto.createHash('sha256').update(payload).digest('hex');
    let sentBytes = 0;
    const server = http.createServer((_request, response) => {
        response.writeHead(200, { 'Transfer-Encoding': 'chunked' });
        const timer = setInterval(() => {
            if (sentBytes >= payload.length) {
                clearInterval(timer);
                response.end();
                return;
            }
            const next = payload.subarray(sentBytes, Math.min(sentBytes + 32, payload.length));
            sentBytes += next.length;
            response.write(next);
        }, 1);
        response.on('close', () => clearInterval(timer));
    });
    const port = await listen(server);
    const destination = path.join(tempDir, 'oversized.zip');
    try {
        await assert.rejects(
            downloadArchive({
                urls: [`http://127.0.0.1:${port}/oversized.zip`],
                destination,
                expectedSha256,
                retries: 1,
                timeoutMs: 5_000,
                maxArchiveBytes: 64,
            }),
            (error) => error.code === 'DOWNLOAD_FAILED'
                && error.cause?.code === 'ARCHIVE_TOO_LARGE'
                && /超过安全大小限制/.test(error.message),
        );
        assert.strictEqual(fs.existsSync(`${destination}.partial`), false);
        assert.strictEqual(fs.existsSync(destination), false);
        assert.ok(sentBytes < payload.length, `download was not aborted early: sent ${sentBytes}/${payload.length}`);
    } finally {
        await close(server);
    }
}

async function main() {
    const official = readReleaseManifest();
    assert.strictEqual(official.version, '1.18.0');
    assert.strictEqual(official.sha256, '9ff16405d8df12679049f238292cb313e6c59676bc268fb639e1db1e8d74fdc2');
    assert.throws(() => validateDownloadUrl('http://example.com/file.zip'), /必须使用 HTTPS/);

    testWindowsArchiveCommandEncoding();
    await testOfflineInstall();
    await testIntegrityAndTargetProtection();
    await testHostileAndWrongArchives();
    await testInterruptedDownloadResume();
    await testServerIgnoringRangeRestartsCleanly();
    await testStreamingDownloadSizeLimit();
    await assert.rejects(
        acquireSillyTavern({ rootDir: tempDir, targetDir: path.join(tempDir, 'no-source'), allowDownload: false }),
        (error) => error.code === 'SILLYTAVERN_NOT_FOUND',
    );

    console.log(JSON.stringify({
        ok: true,
        evidenceLevel: 'mock-tested',
        checked: [
            'pinned official release manifest',
            'encoded Windows archive commands and paths',
            'offline archive install and idempotency',
            'integrity failure leaves target absent',
            'occupied target is preserved',
            'zip traversal is rejected before extraction',
            'application identity and version checks',
            'interrupted download resumes with Range',
            'ignored Range response restarts without duplicate bytes',
            'streaming size limit aborts and removes partial archive',
            'automatic download can be disabled',
        ],
    }, null, 2));
}

main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
}).finally(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
});
