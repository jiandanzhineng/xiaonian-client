const fs = require('fs');
const path = require('path');
const config = require('./config');
const gatewayClient = require('./gatewayClient');

async function runDoctor(options = {}) {
    const baseDir = options.baseDir || path.join(__dirname, '..');
    const checks = [];
    const add = (name, ok, details = '') => checks.push({ name, ok: Boolean(ok), details });

    add('server plugin files', fs.existsSync(path.join(baseDir, 'index.js')) && fs.existsSync(path.join(baseDir, 'src')), baseDir);
    add('ui extension files', fs.existsSync(path.join(baseDir, 'ui', 'extension.js')) && fs.existsSync(path.join(baseDir, 'ui', 'manifest.json')), path.join(baseDir, 'ui'));
    add('.env exists', fs.existsSync(path.join(baseDir, '.env')), path.join(baseDir, '.env'));
    add('IOT_ENABLED explicit', process.env.IOT_ENABLED === 'true' || process.env.IOT_ENABLED === 'false', `IOT_ENABLED=${process.env.IOT_ENABLED || ''}`);
    add('default safe disabled or explicit enabled', config.enabled === true || config.enabled === false, `enabled=${config.enabled}`);
    add('device id configured', Boolean(config.defaultDeviceId), config.defaultDeviceId || 'missing');
    const stDir = process.env.SILLYTAVERN_DIR || process.env.ST_DIR || '';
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
        add('gateway online', online, online ? config.gatewayUrl : 'gateway returned non-array response');
        add('devices found', online && devices.length > 0, online ? `${devices.length} device(s); start/pair a device if 0` : 'skipped because gateway is unreachable');
    } catch (err) {
        add('gateway online', false, `${config.gatewayUrl}; start the local gateway or fix IOT_GATEWAY_URL`);
        add('devices found', false, 'skipped because gateway is unreachable');
    }

    return { ok: checks.every(c => c.ok), checks };
}

module.exports = { runDoctor };
