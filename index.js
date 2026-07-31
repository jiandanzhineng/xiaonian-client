// SillyTavern IoT Bridge - Server Plugin
// Proxies AI character function calls to the local control panel gateway API.

async function init(router) {
    const config = require('./src/config');
    const reportingManager = require('./src/reportingManager');
    const { isSafetyConsentAccepted } = require('./src/safetyConsent');
    const { handleCommand } = require('./src/routes/command');
    const handleCapability = require('./src/routes/capability');
    const { handleShock } = require('./src/routes/shock');
    const handleDevices = require('./src/routes/devices');
    const handleLogs = require('./src/routes/logs');
    const handleStatus = require('./src/routes/status');
    const handleStop = require('./src/routes/stop');
    const handleTestPulse = require('./src/routes/testPulse');
    const handleDoctor = require('./src/routes/doctor');
    const handleAudit = require('./src/routes/audit');
    const handleDiagnostics = require('./src/routes/diagnostics');
    const provisionRoutes = require('./src/routes/provision');
    const {
        handleSharedControlStatus,
        handleSharedControlClaim,
        handleSharedControlRelease,
    } = require('./src/routes/sharedControl');
    const { handleGetSettings, handlePostSettings } = require('./src/routes/settings');
    const { handleGameStart, handleGameStop, handleGameState, handleGameContext, handleGameAdjust, handleGameTrigger } = require('./src/routes/game');
    router.post('/command', handleCommand);
    router.post('/capability', handleCapability);
    router.post('/shock', handleShock);
    router.post('/stop', handleStop);
    router.post('/test-pulse', handleTestPulse);
    router.get('/devices', handleDevices);
    router.get('/logs', handleLogs);
    router.get('/status', handleStatus);
    router.get('/shared-control/status', handleSharedControlStatus);
    router.post('/shared-control/claim', handleSharedControlClaim);
    router.post('/shared-control/release', handleSharedControlRelease);
    router.get('/settings', handleGetSettings);
    router.post('/settings', handlePostSettings);
    router.get('/doctor', handleDoctor);
    router.get('/audit', handleAudit);
    router.get('/diagnostics', handleDiagnostics);
    router.post('/game/start', handleGameStart);
    router.post('/game/stop', handleGameStop);
    router.get('/game/state', handleGameState);
    router.get('/game/context', handleGameContext);
    router.post('/game/adjust', handleGameAdjust);
    router.post('/game/trigger', handleGameTrigger);
    router.get('/provision/context', provisionRoutes.handleContext);
    router.get('/provision/devices', provisionRoutes.handleScanDevices);
    router.get('/provision/sessions', provisionRoutes.handleListSessions);
    router.post('/provision/sessions', provisionRoutes.handleCreateSession);
    router.get('/provision/sessions/:sessionId', provisionRoutes.handleGetSession);
    router.delete('/provision/sessions/:sessionId', provisionRoutes.handleDeleteSession);
    router.post('/provision/sessions/:sessionId/wifi', provisionRoutes.handleUpdateWifi);
    router.post('/provision/sessions/:sessionId/connect', provisionRoutes.handleConnect);
    router.post('/provision/sessions/:sessionId/broker', provisionRoutes.handleUpdateBroker);
    router.post('/provision/sessions/:sessionId/apply', provisionRoutes.handleApply);
    router.post('/provision/sessions/:sessionId/check-mqtt', provisionRoutes.handleCheckMqttSession);
    router.post('/provision/check-mqtt', provisionRoutes.handleCheckMqttForDevice);

    if (config.enabled && isSafetyConsentAccepted(config)) {
        reportingManager.setDirectorPinnedFast(true).catch((error) => {
            console.warn('[st-iot-bridge] Realtime sensor lease will retry:', error?.message || error);
        });
    }

    console.log('[st-iot-bridge] Plugin loaded');
}

async function exit() {
    const { flushPendingStops } = require('./src/outputScheduler');
    const reportingManager = require('./src/reportingManager');
    const { runner } = require('./src/routes/game');
    runner.stop();
    await flushPendingStops('plugin-exit');
    await reportingManager.shutdown();
    console.log('[st-iot-bridge] Plugin exiting');
}

module.exports = {
    init,
    exit,
    info: {
        id: 'st-iot-bridge',
        name: 'ST IoT Bridge',
        description: 'IoT device gateway bridge for SillyTavern with commission-compatible shock controls',
    },
};
