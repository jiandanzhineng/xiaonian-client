const fs = require('fs');
const os = require('os');
const path = require('path');
const config = require('./config');
const gatewayClient = require('./gatewayClient');
const { onlineControllableDevices } = require('./targetResolver');

function inferSillyTavernDirFromBase(baseDir) {
    if (!baseDir) return '';
    if (path.basename(path.dirname(baseDir)) !== 'plugins') return '';
    return path.resolve(baseDir, '..', '..');
}

function detectSillyTavernDir(baseDir) {
    const candidates = [
        inferSillyTavernDirFromBase(baseDir),
        process.env.SILLYTAVERN_DIR,
        process.env.ST_DIR,
        path.join(os.homedir(), 'SillyTavern-release'),
        path.join(os.homedir(), 'SillyTavern'),
        path.join(os.homedir(), 'Documents', 'SillyTavern'),
        path.join(os.homedir(), 'Applications', 'SillyTavern'),
    ].filter(Boolean);

    return candidates.find(candidate => fs.existsSync(candidate)) || '';
}

function detectUiExtensionDir(baseDir, stDir) {
    const candidates = [
        stDir ? path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', 'st-iot-bridge') : '',
        stDir ? path.join(stDir, 'public', 'extensions', 'third-party', 'st-iot-bridge') : '',
        path.join(baseDir, 'ui'),
    ].filter(Boolean);

    return candidates.find(candidate =>
        fs.existsSync(path.join(candidate, 'extension.js')) &&
        fs.existsSync(path.join(candidate, 'manifest.json'))
    ) || candidates[0] || path.join(baseDir, 'ui');
}

async function runDoctor(options = {}) {
    const baseDir = options.baseDir || path.join(__dirname, '..');
    const checks = [];
    const add = (name, ok, details = '') => checks.push({ name, ok: Boolean(ok), details });
    const stDir = detectSillyTavernDir(baseDir);
    const uiDir = detectUiExtensionDir(baseDir, stDir);

    add('server plugin files', fs.existsSync(path.join(baseDir, 'index.js')) && fs.existsSync(path.join(baseDir, 'src')), baseDir);
    add('ui extension files', fs.existsSync(path.join(uiDir, 'extension.js')) && fs.existsSync(path.join(uiDir, 'manifest.json')), uiDir);
    add('.env exists', fs.existsSync(path.join(baseDir, '.env')), path.join(baseDir, '.env'));
    add('IOT_ENABLED explicit', process.env.IOT_ENABLED === 'true' || process.env.IOT_ENABLED === 'false', `IOT_ENABLED=${process.env.IOT_ENABLED || ''}`);
    add('default safe disabled or explicit enabled', config.enabled === true || config.enabled === false, `enabled=${config.enabled}`);
    if (stDir) {
        const configPath = path.join(stDir, 'config.yaml');
        if (fs.existsSync(configPath)) {
            const yaml = fs.readFileSync(configPath, 'utf8');
            const enabled = yaml.split(/\r?\n/).some(line => /^\s*enableServerPlugins:\s*true\s*(#.*)?$/.test(line));
            add('SillyTavern enableServerPlugins', enabled, configPath);
        } else {
            add('SillyTavern enableServerPlugins', false, `${configPath} missing`);
        }
    } else {
        add('SillyTavern enableServerPlugins', false, 'set SILLYTAVERN_DIR to check config.yaml');
    }

    try {
        const devices = await gatewayClient.getDevices();
        const online = Array.isArray(devices);
        const controllable = online ? onlineControllableDevices(devices) : [];
        const configuredTarget = config.defaultDeviceId
            ? controllable.find(device => String(device?.id || device?.deviceId || '') === config.defaultDeviceId)
            : null;
        const targetReady = config.defaultDeviceId ? Boolean(configuredTarget) : controllable.length > 0;
        add('gateway online', online, online ? config.gatewayUrl : 'gateway returned non-array response');
        add('devices found', online && devices.length > 0, online ? `${devices.length} device(s); start/pair a device if 0` : 'skipped because gateway is unreachable');
        add(
            'target routing ready',
            targetReady,
            configuredTarget
                ? `online default device: ${config.defaultDeviceId}`
                : config.defaultDeviceId
                    ? `default device ${config.defaultDeviceId} is offline, missing, or not controllable`
                : controllable.length
                    ? `${controllable.length} controllable online device(s) discovered via gateway (BLE/MQTT/other transport)`
                    : 'set IOT_DEVICE_ID or bring at least one controllable gateway device online'
        );
    } catch (err) {
        add('gateway online', false, `${config.gatewayUrl}; start the local gateway or fix IOT_GATEWAY_URL`);
        add('devices found', false, 'skipped because gateway is unreachable');
        add('target routing ready', false, config.defaultDeviceId
            ? `gateway offline; configured device ${config.defaultDeviceId} cannot be verified online`
            : 'gateway offline and no IOT_DEVICE_ID configured');
    }

    return { ok: checks.every(c => c.ok), checks };
}

module.exports = { runDoctor, detectSillyTavernDir, detectUiExtensionDir };
