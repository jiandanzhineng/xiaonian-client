// SillyTavern IoT Bridge - Server Plugin
// Proxies AI character function calls to local device gateway REST API (port 5278)

async function init(router) {
    const { handleCommand } = require('./src/routes/command');
    const handleDevices = require('./src/routes/devices');
    const handleStatus = require('./src/routes/status');
    const handleStop = require('./src/routes/stop');

    router.post('/command', handleCommand);
    router.post('/stop', handleStop);
    router.get('/devices', handleDevices);
    router.get('/status', handleStatus);

    console.log('[st-iot-bridge] Plugin loaded');
}

async function exit() {
    console.log('[st-iot-bridge] Plugin exiting');
}

module.exports = {
    init,
    exit,
    info: {
        id: 'st-iot-bridge',
        name: 'ST IoT Bridge',
        description: 'IoT device gateway bridge for SillyTavern',
    },
};
