const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = __dirname;
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-bridge-install-'));
const stDir = path.join(tempDir, 'SillyTavern-release');
const uiDir = path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', 'st-iot-bridge');
const legacyUiDir = path.join(stDir, 'public', 'extensions', 'third-party', 'st-iot-bridge');
const pluginDir = path.join(stDir, 'plugins', 'st-iot-bridge');

function isolatedInstallEnvironment(overrides = {}, inherited = process.env) {
    const env = { ...inherited };
    for (const key of Object.keys(env)) {
        if (key.toUpperCase().startsWith('ST_IOT_')) delete env[key];
    }
    return { ...env, ...overrides };
}

function topLevelFunctionSource(source, name, nextName) {
    const start = source.indexOf(`function ${name}`);
    const end = [
        source.indexOf(`\nfunction ${nextName}`, start),
        source.indexOf(`\nasync function ${nextName}`, start),
    ].filter(index => index >= 0).sort((left, right) => left - right)[0] ?? -1;
    assert.notStrictEqual(start, -1, `${name} should exist in the installed extension`);
    assert.notStrictEqual(end, -1, `${name} should end before ${nextName}`);
    return source.slice(start, end).trim();
}

function loadTopLevelFunction(source, name, nextName) {
    return Function(`"use strict"; return (${topLevelFunctionSource(source, name, nextName)});`)();
}

try {
    const pollutedEnvironment = isolatedInstallEnvironment({}, {
        ...process.env,
        ST_IOT_REQUIRE_OFFLINE: '1',
        ST_IOT_NODE_URL: 'https://hostile.invalid/node.tar.gz',
        st_iot_disable_mirrors: '1',
    });
    assert.strictEqual(pollutedEnvironment.ST_IOT_REQUIRE_OFFLINE, undefined);
    assert.strictEqual(pollutedEnvironment.ST_IOT_NODE_URL, undefined);
    assert.strictEqual(pollutedEnvironment.st_iot_disable_mirrors, undefined);

    fs.mkdirSync(path.join(stDir, 'default'), { recursive: true });
    fs.mkdirSync(legacyUiDir, { recursive: true });
    fs.writeFileSync(path.join(stDir, 'default', 'config.yaml'), 'enableServerPlugins: false\n');
    fs.writeFileSync(path.join(stDir, 'package.json'), JSON.stringify({ name: 'sillytavern', version: '1.18.0', engines: { node: '>= 20' } }));

    const result = spawnSync(process.execPath, [path.join(rootDir, 'scripts', 'install-plugin.js'), '--sillytavern-dir', stDir, '--sillytavern-port', '8001', '--skip-npm-install', '--skip-control-panel', '--no-start-sillytavern'], {
        cwd: rootDir,
        env: isolatedInstallEnvironment({
            SILLYTAVERN_DIR: stDir,
        }),
        encoding: 'utf8',
    });

    assert.strictEqual(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /已按要求跳过 SillyTavern 自动启动/);
    assert.doesNotMatch(result.stdout, /SillyTavern 尚未启动/);
    assert.match(fs.readFileSync(path.join(stDir, 'config.yaml'), 'utf8'), /^enableServerPlugins: true$/m);
    assert.match(fs.readFileSync(path.join(stDir, 'config.yaml'), 'utf8'), /^port: 8001$/m);
    assert.match(fs.readFileSync(path.join(pluginDir, '.env'), 'utf8'), /^IOT_ENABLED=false$/m);
    for (const file of ['install-integrated.sh', 'install-integrated.cmd', 'install-macos.command', 'install-windows.cmd', 'install-windows.ps1', 'test-installer-sources.js', 'test-node-bootstrap.js', 'test-sillytavern-acquisition.js', 'test-tool-text-fallback.js', 'scripts/install-plugin.js', 'scripts/npm-runtime.js', 'scripts/offline-assets.js', 'scripts/sillytavern-acquisition.js', 'scripts/sillytavern-release.json', 'scripts/node-runtime-release.json', 'scripts/electron-runtime-release.json', 'scripts/python-runtime-release.json']) {
        assert.strictEqual(fs.existsSync(path.join(pluginDir, file)), true, `installer should copy ${file}`);
    }
    const copiedInstaller = fs.readFileSync(path.join(pluginDir, 'scripts', 'install-plugin.js'), 'utf8');
    assert.match(copiedInstaller, /pluginDependenciesReady/);
    assert.match(copiedInstaller, /--force-npm-install/);
    assert.match(copiedInstaller, /--sillytavern-port/);
    assert.match(copiedInstaller, /acquireSillyTavern/);
    assert.match(copiedInstaller, /DEFAULT_SILLYTAVERN_PORT = 8001/);
    assert.match(copiedInstaller, /runNpmInstallWithFallback/);
    assert.match(copiedInstaller, /DEFAULT_NPM_REGISTRY_MIRROR = 'https:\/\/registry\.npmmirror\.com'/);
    assert.match(copiedInstaller, /dependencyTreeReady/);

    for (const file of ['extension.js', 'manifest.json', 'settings.html', 'style.css']) {
        assert.strictEqual(
            fs.readFileSync(path.join(uiDir, file), 'utf8'),
            fs.readFileSync(path.join(rootDir, 'ui', file), 'utf8'),
            `new extension path should contain ${file}`,
        );
        assert.strictEqual(
            fs.readFileSync(path.join(legacyUiDir, file), 'utf8'),
            fs.readFileSync(path.join(rootDir, 'ui', file), 'utf8'),
            `existing legacy extension path should contain ${file}`,
        );
    }

    const manifest = JSON.parse(fs.readFileSync(path.join(uiDir, 'manifest.json'), 'utf8'));
    const extensionSource = fs.readFileSync(path.join(uiDir, 'extension.js'), 'utf8');
    const styleSource = fs.readFileSync(path.join(uiDir, 'style.css'), 'utf8');
    const normalizeToolTextCallArguments = loadTopLevelFunction(
        extensionSource,
        'normalizeToolTextCallArguments',
        'executeToolTextCall',
    );
    assert.strictEqual(manifest.version, require('./package.json').version);
    assert.match(manifest.js, new RegExp(`\\?v=${manifest.version.replace(/\\./g, '\\\\.')}$`));
    assert.match(manifest.css, new RegExp(`\\?v=${manifest.version.replace(/\\./g, '\\\\.')}$`));
    assert.match(extensionSource, /SAFETY_NOTICE_MAX_WAIT_MS/);
    assert.match(extensionSource, /\['preloader', 'loader'\]/);
    assert.match(extensionSource, new RegExp(`HUD_VERSION = '${manifest.version.replace(/\./g, '\\.')}';`));
    assert.match(extensionSource, /普通剧情对话由 AI NPC 自主导演/);
    assert.match(extensionSource, /本地玩法引擎接管真机/);
    assert.match(extensionSource, /set_device_strength.*"value".*"durationMs"/);
    assert.match(extensionSource, /trigger_shock.*"intensity".*"durationMs"/);
    assert.match(extensionSource, /设备清单：在线 \$\{onlineCount\} 台 \/ 共 \$\{deviceList\.length\} 条记录/);
    assert.match(extensionSource, /不得沿用旧聊天、角色设定或自行猜测/);
    assert.match(extensionSource, /eventSource\.on\(event_types\.GENERATION_STARTED, syncNarrativePromptAtGeneration\)/);
    assert.match(extensionSource, /可信传感器快照/);
    assert.match(extensionSource, /样本年龄/);
    assert.match(extensionSource, /hudMonitorReceivedAt = receivedAt/);
    assert.match(extensionSource, /hudMonitorSequence = Number\(payload\.sequence\)/);
    assert.match(extensionSource, /deviceCount: snapshots\.length/);
    assert.match(extensionSource, /controllableOnlineCount/);
    assert.doesNotMatch(extensionSource, /普通聊天不要触发设备/);
    assert.deepStrictEqual(
        normalizeToolTextCallArguments('set_device_strength', {
            deviceId: 'device-1',
            strength: 15,
            duration: 3000,
        }),
        {
            ok: true,
            arguments: { deviceId: 'device-1', deviceType: '', value: 15, durationMs: 3000 },
        },
        'text fallback should accept the strength/duration dialect observed in the reported chat',
    );
    assert.deepStrictEqual(
        normalizeToolTextCallArguments('set_device_strength', {
            value: 12,
            strength: 99,
            durationMs: 400,
            duration: 999,
        }),
        {
            ok: true,
            arguments: { deviceId: '', deviceType: '', value: 12, durationMs: 400 },
        },
        'canonical text-tool fields must win over aliases',
    );
    assert.deepStrictEqual(
        normalizeToolTextCallArguments('trigger_shock', { voltage: 5, duration: 600 }),
        {
            ok: true,
            arguments: { deviceId: '', intensity: 5, durationMs: 600 },
        },
        'shock text fallback should accept unambiguous voltage/duration aliases',
    );
    assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { value: 0 }).ok, true);
    assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', {}).ok, false);
    assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: 'invalid' }).ok, false);
    assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: Infinity }).ok, false);
    assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: null }).ok, false);
    assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: [] }).ok, false);
    assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', { strength: false }).ok, false);
    assert.strictEqual(normalizeToolTextCallArguments('set_device_strength', []).ok, false);
    assert.strictEqual(normalizeToolTextCallArguments('trigger_shock', { intensity: 5 }).ok, false);
    assert.match(extensionSource, /function normalizeHudOutputState/);
    assert.match(extensionSource, /function renderHudInputStatus/);
    assert.match(extensionSource, /function renderHudDevicePicker/);
    assert.match(extensionSource, /function syncHudDevicePicker/);
    assert.match(extensionSource, /function renderHudRealtime/);
    assert.match(extensionSource, /class="st-iot-hud-link-state"/);
    assert.match(extensionSource, /function renderHudRuntimeTelemetry/);
    assert.match(extensionSource, /data-slot="runtime-telemetry"/);
    assert.match(extensionSource, /class="st-iot-hud-storyline"/);
    assert.match(extensionSource, /<div class="st-iot-hud-card-title">感应输入<\/div>/);
    assert.match(extensionSource, /<div class="st-iot-hud-card-title">真机输出状态<\/div>/);
    assert.match(extensionSource, /data-action="toggle-strength-permission"[^>]*aria-label="震动通道当前可用，点击暂停"/);
    assert.match(extensionSource, /data-action="toggle-shock-permission"[^>]*aria-label="电击通道当前可用，点击暂停"/);
    assert.match(extensionSource, /data-action="toggle-all-permission"[^>]*aria-label="AI 总控当前全开，点击暂停"/);
    assert.match(extensionSource, /function formatPartialPauseOutcome\(data = \{\}\)/);
    assert.match(extensionSource, /台设备已确认停止/);
    assert.match(extensionSource, /条离线设备记录尚未确认/);
    const formatPartialPauseOutcome = loadTopLevelFunction(
        extensionSource,
        'formatPartialPauseOutcome',
        'normalizePluginError',
    );
    assert.strictEqual(formatPartialPauseOutcome({
        pause: {
            summary: {
                confirmedDeviceCount: 1,
                unconfirmedDeviceCount: 1,
                offlineUnconfirmedDeviceCount: 1,
                onlineUnconfirmedDeviceCount: 0,
            },
        },
    }), '控制权限已关闭。1 台设备已确认停止；1 条离线设备记录尚未确认。设备重新连接后请再次暂停。');
    assert.strictEqual(formatPartialPauseOutcome({
        pause: {
            summary: {
                confirmedDeviceCount: 0,
                unconfirmedDeviceCount: 1,
                offlineUnconfirmedDeviceCount: 0,
                onlineUnconfirmedDeviceCount: 1,
            },
        },
    }), '控制权限已关闭。1 台设备尚未确认停止。请立即检查设备，并在确认后再次暂停。');
    assert.strictEqual(formatPartialPauseOutcome({
        pause: {
            discoveryError: 'gateway unavailable',
            summary: {
                confirmedDeviceCount: 0,
                unconfirmedDeviceCount: 1,
                offlineUnconfirmedDeviceCount: 0,
                onlineUnconfirmedDeviceCount: 0,
            },
        },
    }), '控制权限已关闭，但当前没有可确认归零的设备；设备重新连接后请再次暂停。');
    assert.strictEqual(formatPartialPauseOutcome({
        pause: {
            summary: {
                confirmedDeviceCount: 1,
                unconfirmedDeviceCount: 0,
            },
        },
    }), '');
    assert.match(extensionSource, /requestError\.pluginData = data/);
    assert.match(extensionSource, /syncHudPermissionStateFromError\(error\);\s*await refreshHudData\(\);\s*throw error;/);
    assert.match(extensionSource, /function updatePermissionSwitch|const updatePermissionSwitch/);
    assert.match(extensionSource, /enabled: true, strengthEnabled: true, shockEnabled: true/);
    assert.match(extensionSource, /updateHudAiPermissionSettings\(\{ enabled, strengthEnabled: enabled, shockEnabled: enabled \}\)/);
    assert.match(extensionSource, /连接后默认开放/);
    assert.match(extensionSource, /if \(!deviceConnection\(target\)\.controlReady\) return/);
    assert.match(extensionSource, /控制状态未知/);
    assert.match(extensionSource, /showSafetyNotice\(\{\s*force: true,\s*enableOnAccept:/s);
    assert.match(extensionSource, /safetyNoticeAutoPresented = true/);
    assert.doesNotMatch(extensionSource, /data-action="stop-strength"/);
    assert.doesNotMatch(extensionSource, /data-action="stop-shock"/);
    assert.doesNotMatch(extensionSource, /data-action="stop-all"/);
    assert.doesNotMatch(extensionSource, /点击“全部暂停”|使用“全部暂停”/);
    assert.doesNotMatch(extensionSource, /data-action="set-reporting"/);
    assert.doesNotMatch(extensionSource, /data-tools-tab="device"/);
    assert.doesNotMatch(extensionSource, /set-hud-density|data-density|<span>密度<\/span>/);
    assert.doesNotMatch(extensionSource, /<div class="st-iot-hud-card-title">关键实时值<\/div>/);
    assert.doesNotMatch(extensionSource, /st-iot-hud-chip/);
    assert.match(extensionSource, /HUD_DISPLAY_KEY = 'st_iot_hud_display_preferences'/);
    assert.match(extensionSource, /data-slot="display-controls"/);
    assert.match(extensionSource, /仅调整当前酒馆面板/);
    assert.match(extensionSource, /sessionStorage\.getItem\('st_iot_control_token'\)/);
    assert.doesNotMatch(extensionSource, /const token = localStorage\.getItem\('st_iot_control_token'\)/);
    assert.strictEqual([...extensionSource.slice(extensionSource.indexOf('function createHud()'), extensionSource.indexOf('function ensureHud()')).matchAll(/headers: iotAuthHeaders/g)].length, 0);
    assert.match(extensionSource, /state\.value, state\.intensity/);
    assert.match(extensionSource, /function reflectHudCommandResult/);
    assert.match(extensionSource, /fetchPluginReflect\('\/capability'/);
    assert.match(extensionSource, /fetchPluginReflect\('\/shock'/);
    assert.match(extensionSource, /class="st-iot-hud-rail-percent"/);
    assert.match(extensionSource, /role="meter" aria-label="震动输出"/);
    assert.match(extensionSource, /fill\.style\.transform = `scaleX/);
    assert.doesNotMatch(extensionSource, /fill\.style\.width/);
    const connectionPresentation = loadTopLevelFunction(
        extensionSource,
        'hudConnectionPresentation',
        'hudRegionHasFocus',
    );
    assert.deepStrictEqual(connectionPresentation({
        controlReady: true,
        transportLabel: 'BLE',
        summary: 'BLE 直连在线',
    }, {}), {
        tone: 'ok',
        label: 'BLE',
        title: 'BLE 直连在线',
    });
    assert.deepStrictEqual(connectionPresentation({
        controlReady: false,
        transportLabel: 'MQTT',
        summary: 'MQTT 等待重连',
    }, {}), {
        tone: 'warn',
        label: 'MQTT 重连',
        title: 'MQTT 等待重连；设备开机后会继续尝试重连',
    });
    const resolveHudTarget = Function(
        'deviceIdOf',
        'isOnlineDevice',
        `"use strict"; return (${topLevelFunctionSource(extensionSource, 'resolveHudTarget', 'resolvePreferredToolDeviceId')});`,
    )(
        device => device?.id || device?.deviceId || '',
        device => device?.connected === true,
    );
    const routingFixtures = [
        { id: 'mqtt-offline', name: '固定 MQTT', connected: false },
        { id: 'ble-online', name: '在线 BLE', connected: true },
    ];
    assert.strictEqual(resolveHudTarget({ defaultDeviceId: '' }, routingFixtures).id, 'ble-online', 'automatic mode must display the online target');
    assert.strictEqual(resolveHudTarget({ defaultDeviceId: 'mqtt-offline' }, routingFixtures).id, 'mqtt-offline', 'fixed mode must not silently switch devices');
    const missingFixedTarget = resolveHudTarget({ defaultDeviceId: 'missing-fixed' }, routingFixtures);
    assert.strictEqual(missingFixedTarget.id, 'missing-fixed');
    assert.strictEqual(missingFixedTarget.connected, false);
    assert.strictEqual(missingFixedTarget.connection.summary, '固定设备未发现');

    const monitorFixture = {
        targetId: 'ble-online',
        state: {
            pressure: 91.25,
            pressure1: 1,
            power: 7,
            voltage: 0,
            shock: 0,
            report_delay_ms: 100,
            transport: 'ble',
        },
        receivedAt: Date.now() - 40,
        sequence: 9001,
        transport: 'ble',
        fieldReceivedAt: {},
    };
    monitorFixture.fieldReceivedAt = {
        pressure: monitorFixture.receivedAt,
        pressure1: monitorFixture.receivedAt,
        power: monitorFixture.receivedAt,
    };
    const narrativeDeviceIdOf = device => device?.id || device?.deviceId || '';
    const narrativeBaseState = device => device?.data || device?.properties || device?.state || {};
    const monitoredDeviceState = Function(
        'baseDeviceState',
        'deviceIdOf',
        'monitor',
        `"use strict";
        const hudMonitorTargetId = monitor.targetId;
        const hudMonitorState = monitor.state;
        return (${topLevelFunctionSource(extensionSource, 'deviceState', 'deviceConnection')});`,
    )(narrativeBaseState, narrativeDeviceIdOf, monitorFixture);
    const monitoredSensorSnapshot = Function(
        'deviceIdOf',
        'formatHudMetricNumber',
        'monitor',
        `"use strict";
        const hudMonitorTargetId = monitor.targetId;
        const hudMonitorReceivedAt = monitor.receivedAt;
        const hudMonitorSequence = monitor.sequence;
        const hudMonitorTransport = monitor.transport;
        const hudMonitorFieldReceivedAt = monitor.fieldReceivedAt;
        return (${topLevelFunctionSource(extensionSource, 'buildNarrativeSensorSnapshot', 'buildNarrativePrompt')});`,
    )(narrativeDeviceIdOf, value => String(value), monitorFixture);
    const narrativePrompt = Function(
        'activeTargetForNarrative',
        'deviceConnection',
        'deviceState',
        'isOnlineDevice',
        'hudStrengthMax',
        'hudVoltageMax',
        'compactNarrativeText',
        'buildNarrativeSensorSnapshot',
        `"use strict"; return (${topLevelFunctionSource(extensionSource, 'buildNarrativePrompt', 'syncNarrativePrompt')});`,
    )(
        (_status, devices) => devices.find(device => device.connected === true) || null,
        device => ({ controlReady: device?.connected === true }),
        monitoredDeviceState,
        device => device?.connected === true,
        status => Number(status.strengthMax),
        status => Number(status.voltageMax),
        value => String(value || '').trim(),
        monitoredSensorSnapshot,
    );
    const staleNarrativeDevice = {
        id: 'ble-online',
        type: 'CUNZHI01',
        connected: true,
        capabilities: ['strength', 'shock'],
        data: {
            pressure: 1,
            pressure1: 0,
            power: 0,
            report_delay_ms: 5000,
        },
    };
    const generationPrompt = narrativePrompt({
        enabled: true,
        strengthMax: 64,
        voltageMax: 24,
        maxDurationMs: 800,
        cooldownMs: 1500,
    }, [staleNarrativeDevice], { summary: '当前没有活动挑战。' });
    assert.match(generationPrompt, /气压=91\.25（样本年龄 \d+ms）/);
    assert.match(generationPrompt, /踮脚=1（样本年龄 \d+ms）/);
    assert.match(generationPrompt, /链路序号 9001，BLE/);
    assert.match(generationPrompt, /report_delay_ms=100ms/);
    assert.doesNotMatch(generationPrompt, /气压=1（/);

    const compactSnapshotStart = extensionSource.indexOf('function compactToolDeviceSnapshot');
    const compactSnapshotEnd = extensionSource.indexOf('\nasync function getDeviceSnapshot', compactSnapshotStart);
    assert.notStrictEqual(compactSnapshotStart, -1);
    assert.notStrictEqual(compactSnapshotEnd, -1);
    const compactToolDeviceSnapshot = Function(
        'deviceState',
        'deviceConnection',
        'deviceIdOf',
        'deviceLabel',
        'TOOL_SNAPSHOT_STATE_KEYS',
        `"use strict"; return (${extensionSource.slice(compactSnapshotStart, compactSnapshotEnd).trim()});`,
    )(
        monitoredDeviceState,
        device => ({ controlReady: device?.connected === true, transport: 'BLE', summary: 'BLE 直连在线' }),
        narrativeDeviceIdOf,
        device => device?.name || narrativeDeviceIdOf(device),
        ['pressure', 'pressure1', 'power', 'voltage', 'shock', 'report_delay_ms'],
    );
    const toolSnapshot = compactToolDeviceSnapshot(staleNarrativeDevice);
    assert.strictEqual(toolSnapshot.state.pressure, 91.25, 'tool snapshots must use the latest monitor state');
    assert.strictEqual(toolSnapshot.state.power, 7, 'output-only monitor changes must reach tool snapshots');
    assert.strictEqual(toolSnapshot.state.report_delay_ms, 100);

    let generationSyncArgs = null;
    const generationSnapshot = {
        status: { enabled: true },
        devices: [staleNarrativeDevice],
        gameContext: { summary: 'generation-boundary' },
    };
    const syncNarrativePromptAtGeneration = Function(
        'hudSnapshot',
        'capture',
        `"use strict";
        const syncNarrativePrompt = (...args) => capture(args);
        return (${topLevelFunctionSource(extensionSource, 'syncNarrativePromptAtGeneration', 'formatPartialPauseOutcome')});`,
    )(generationSnapshot, args => { generationSyncArgs = args; });
    syncNarrativePromptAtGeneration();
    assert.strictEqual(generationSyncArgs[0], generationSnapshot.status);
    assert.strictEqual(generationSyncArgs[1], generationSnapshot.devices);
    assert.strictEqual(generationSyncArgs[2], generationSnapshot.gameContext);

    const firstDefined = (...values) => values.find(value => value !== undefined && value !== null && value !== '');
    const numberOrZero = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
    const outputPercent = Function(
        'numberOrZero',
        `"use strict"; return (${topLevelFunctionSource(extensionSource, 'outputPercent', 'normalizeHudOutputState')});`,
    )(numberOrZero);
    const normalizeHudOutputState = Function(
        'deviceSupportsCapability',
        'firstDefined',
        'numberOrZero',
        `"use strict"; return (${topLevelFunctionSource(extensionSource, 'normalizeHudOutputState', 'mergeHudDeviceState')});`,
    )(
        (device, capability) => (device?.capabilities || []).includes(capability),
        firstDefined,
        numberOrZero,
    );
    const syncHudOutputRail = Function(
        'normalizeHudOutputState',
        'outputPercent',
        `"use strict"; return (${topLevelFunctionSource(extensionSource, 'syncHudOutputRail', 'hudControllerSummary')});`,
    )(normalizeHudOutputState, outputPercent);
    function createOutputRow() {
        const value = { textContent: '' };
        const track = { values: {}, setAttribute(name, next) { this.values[name] = next; } };
        const fill = { style: {} };
        const percent = { textContent: '' };
        return {
            dataset: {}, value, track, fill, percent,
            querySelector(selector) {
                return {
                    '[data-output-value]': value,
                    '[data-output-track]': track,
                    '[data-output-fill]': fill,
                    '[data-output-percent]': percent,
                }[selector] || null;
            },
        };
    }
    const strengthRow = createOutputRow();
    const shockRow = createOutputRow();
    const outputRoot = { dataset: {} };
    const outputTarget = {
        querySelector(selector) {
            return {
                '.st-iot-hud-output': outputRoot,
                '[data-output-kind="strength"]': strengthRow,
                '[data-output-kind="shock"]': shockRow,
            }[selector] || null;
        },
    };
    const outputDevice = { capabilities: ['strength', 'shock'] };
    syncHudOutputRail(outputTarget, { power: 128, shock: 1, voltage: 25 }, outputDevice);
    assert.strictEqual(strengthRow.value.textContent, '128/255');
    assert.strictEqual(strengthRow.percent.textContent, '50%');
    assert.strictEqual(shockRow.value.textContent, '25V');
    assert.strictEqual(shockRow.percent.textContent, '25%');
    assert.strictEqual(outputRoot.dataset.active, '1');
    syncHudOutputRail(outputTarget, { power: 0, shock: 0, voltage: 0 }, outputDevice);
    assert.strictEqual(strengthRow.value.textContent, '0/255', 'an output-only SSE update must refresh strength without a full HUD render');
    assert.strictEqual(shockRow.value.textContent, '0V', 'an output-only SSE update must refresh shock without a full HUD render');
    assert.strictEqual(outputRoot.dataset.active, '0');
    const fullRenderSource = extensionSource.slice(
        extensionSource.indexOf('function renderHud(status'),
        extensionSource.indexOf('function renderHudRealtime'),
    );
    assert.match(fullRenderSource, /syncHudDevicePicker\(targetBlock, status, devices\)/);
    assert.doesNotMatch(fullRenderSource, /targetBlock\.innerHTML\s*=\s*renderHudDevicePicker/);
    const monitorMessageSource = extensionSource.slice(
        extensionSource.indexOf('const handleMonitorMessage'),
        extensionSource.indexOf("hudMonitorSource.addEventListener('open'"),
    );
    assert.match(monitorMessageSource, /renderHudRealtime\(hudSnapshot\.status, hudSnapshot\.devices\)/);
    assert.doesNotMatch(monitorMessageSource, /renderHud\(/);
    const monitorLifecycleSource = extensionSource.slice(
        extensionSource.indexOf("hudMonitorSource.addEventListener('open'"),
        extensionSource.indexOf('async function refreshHudData'),
    );
    assert.strictEqual(
        [...monitorLifecycleSource.matchAll(/renderHudRealtime\(/g)].length,
        2,
        'monitor open/error should only update real-time HUD regions',
    );
    assert.strictEqual([...extensionSource.matchAll(/data-tools-tab="/g)].length, 5);
    assert.strictEqual([...extensionSource.matchAll(/data-tools-panel="/g)].length, 5);
    assert.doesNotMatch(extensionSource, /<details\b/);
    assert.doesNotMatch(extensionSource, /data-slot="footer"/);
    assert.doesNotMatch(styleSource, /\.st-iot-hud-body\s*\{[^}]*overflow-y:\s*auto/s);
    assert.match(styleSource, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(styleSource, /grid-auto-rows: 88px/);
    assert.match(styleSource, /min-height: 29px/);
    assert.match(styleSource, /transform-origin: left center/);
    assert.match(styleSource, /transition: transform 80ms linear/);
    assert.match(styleSource, /\.st-iot-hud-card-title,[\s\S]*?white-space: nowrap;/);
    assert.match(styleSource, /#st-iot-bridge-hud\[data-tools-open="1"\] \.st-iot-hud-grid\s*\{\s*display: none;/);
    assert.match(styleSource, /@media \(max-width: 430px\)[\s\S]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\)/);
    assert.match(styleSource, /\.st-iot-hud-tools-tabs\s*\{[\s\S]*?grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
    assert.doesNotMatch(styleSource, /\[data-density=/);
    assert.match(styleSource, /\.st-iot-hud-permission\s*\{/);
    assert.match(styleSource, /\.st-iot-hud-switch\s*\{/);
    assert.match(styleSource, /\.st-iot-hud-permission-guide::before/);

    console.log(JSON.stringify({
        ok: true,
        checked: ['isolated installer test environment', 'safe env initialization', 'server plugin enablement', 'port 8001 reservation', 'cross-platform installer files', 'offline-first dependency source fallback', 'complete npm dependency-tree validation', 'lightweight redeploy guard', 'new extension path', 'legacy extension compatibility', 'versioned UI cache refresh', 'every-entry safety notice', 'AI NPC director prompt', 'generation-boundary sensor snapshot', 'authoritative device inventory prompt', 'top-level device telemetry', 'persistent AI channel permissions', 'partial pause outcome execution', 'first-use permission guide', 'compact HUD input visualization', 'visible transport and reconnect status', 'stable device picker rendering', 'incremental SSE HUD rendering', 'transform-only realtime rails', 'Tavern-only HUD display preferences', 'HUD output normalization', 'HUD command reflection', 'single-layer five-panel HUD tools', 'wide percentage rails', 'no nested HUD scrolling'],
    }, null, 2));
} finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
}
