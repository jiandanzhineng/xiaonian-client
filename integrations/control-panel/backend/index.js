const express = require('express');
const cors = require('cors');
const http = require('http');
const fs = require('fs');
const path = require('path');
const logger = require('./utils/logger');
const deviceService = require('./services/deviceService');
const mqttService = require('./services/mqttService');
const mdnsService = require('./services/mdnsService');
const bleService = require('./services/cunzhiBleService');
const logService = require('./services/logService');
const bridgeService = require('./services/bridgeService');
const gameCacheService = require('./services/gameCacheService');
const { BRIDGE_INTERNAL_HEADER } = require('./constants/bridgeAccess');
const { browserApiCors } = require('./middleware/browserApiAccess');
const outputSafetyService = require('./services/outputSafetyService');
const reportingService = require('./services/reportingService');
const sensorStreamService = require('./services/sensorStreamService');
const realtimeGuardService = require('./services/realtimeGuardService');
const deviceSpiritService = require('./services/deviceSpiritService');
const autoPilotService = require('./services/autoPilotService');
const backendInstanceGuard = require('./services/backendInstanceGuard');
const { frontendDistDir, frontendIndexPath } = require('./config/frontendPaths');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.CONTROL_PANEL_HOST || '127.0.0.1';
let frontendIndexHtml = '';
let frontendIndexMtimeMs = 0;
let instanceLock = null;

if (require.main === module) {
  instanceLock = backendInstanceGuard.acquire({ port: PORT, host: HOST, cwd: __dirname });
  if (!instanceLock.ok) {
    const existing = instanceLock.existing || {};
    logger.error('Another control-panel backend is already running; refusing duplicate device controller', {
      existingPid: existing.pid,
      existingPort: existing.port,
      existingCwd: existing.cwd,
      lockFile: instanceLock.lockFile,
    });
    process.exit(1);
  }
}

app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    return callback(null, false);
  },
  credentials: false,
  preflightContinue: true,
}));
app.use('/api', browserApiCors);
app.use(express.json());

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    const message = `${req.method} ${req.originalUrl} -> ${res.statusCode} (${ms}ms)`;
    if (res.statusCode >= 500) logger.error(message);
    else if (res.statusCode >= 400 || ms >= 750) logger.warn(message);
    else if (req.method !== 'GET') logger.info(message);
    else logger.debug(message);
  });
  next();
});

try {
  const mqttClient = require('./services/mqttClientService');
  mqttClient.init();
  mqttClient.onMessage(deviceService.handleDeviceMessage);
} catch (e) {
  logger.warn('MQTT client init failed', e?.message || e);
}

deviceService.initDeviceList();
reportingService.start();
realtimeGuardService.start({
  sensorStream: sensorStreamService,
  deviceService,
  outputSafetyService,
  stopOutput: (options) => deviceSpiritService.stopOutput(options),
  reportingService,
});
Promise.resolve(bleService.ensureRuntimeAndStart())
  .then((bleResult) => {
    if (bleResult.enabled) {
      logger.info('BLE bridge start requested', {
        running: bleResult.running,
        pid: bleResult.pid,
        targetDeviceId: bleResult.targetDeviceId,
        runtime: bleResult.runtime?.state || 'unknown',
      });
    }
  })
  .catch((e) => logger.warn('BLE bridge init failed', e?.message || e));

const mqttAutoStart = mqttService.getAutoStartConfig();
if (mqttAutoStart) {
  (async () => {
    try {
      const result = await mqttService.start(mqttAutoStart);
      if (result.running) {
        logger.info('MQTT service started successfully', {
          broker: result.broker, pid: result.pid, port: result.port || 1883, bind: result.bind,
        });
      }
    } catch (error) {
      logger.warn('Failed to start MQTT service, continuing without it', { error: error.message });
    }
  })();
}

function requireInternalBridgeAccess(req, res, next) {
  if (req.get(BRIDGE_INTERNAL_HEADER) === '1') return next();
  res.status(403).json({ error: 'Bridge script access denied' });
}

function getFrontendIndexHtml() {
  try {
    const stat = fs.statSync(frontendIndexPath);
    if (!frontendIndexHtml || stat.mtimeMs !== frontendIndexMtimeMs) {
      frontendIndexHtml = fs.readFileSync(frontendIndexPath, 'utf8');
      frontendIndexMtimeMs = stat.mtimeMs;
    }
  } catch (error) {
    logger.warn('Failed to read frontend index.html', error?.message || error);
    frontendIndexHtml = '';
    frontendIndexMtimeMs = 0;
  }
  return frontendIndexHtml;
}

// Static: bridge script and game files
app.use('/bridge-api', requireInternalBridgeAccess, express.static(path.join(__dirname, 'public')));
// 第三方游戏前缀反向代理（须在静态 /games 之前，避免被 static 捕获）
app.use('/games/proxy', require('./routes/gameProxy'));
app.use('/games/cache', express.static(gameCacheService.getCacheRoot()));
app.use('/games', express.static(path.join(__dirname, 'games')));

// Routes
app.use('/api/mqtt', require('./routes/mqtt'));
app.use('/api/network', require('./routes/network'));
app.use('/api/mdns', require('./routes/mdns'));
app.use('/api/ble', require('./routes/ble'));
app.use('/api/provision', require('./routes/provision'));
app.use('/api/onboarding', require('./routes/onboarding'));
app.use('/api/chat', require('./routes/chat'));
app.use('/api/device-spirit', require('./routes/deviceSpirit'));
app.use('/api/safety', require('./routes/safety'));
app.use('/api/sensors', require('./routes/sensors'));
app.use('/api/autopilot', require('./routes/autoPilot'));
app.use('/api/voice', require('./routes/voice'));
app.use('/api/install', require('./routes/install'));
app.use('/api/mqtt-client', require('./routes/mqttClient'));
app.use('/api/controller-hub', require('./routes/controllerHub'));
app.use('/api/devices', require('./routes/devices'));
app.use('/api/device-types', require('./routes/deviceTypes'));
app.use('/api/device-capabilities', require('./routes/deviceCapabilities'));
app.use('/api/device-adapters', require('./routes/deviceAdapters'));
app.use('/api/waveforms', require('./routes/waveforms'));
app.use('/api/orchestrator', require('./routes/orchestrator'));
app.use('/api/game-adapters', require('./routes/gameAdapters'));
app.use('/api/games', require('./routes/games'));
app.use('/api/game-registry', require('./routes/gameRegistry'));
app.use('/api/game-cache', require('./routes/gameCache'));
app.use('/api/plugins', require('./routes/plugins'));
app.use('/api/logs', require('./routes/logs'));
app.use('/api/test', require('./routes/test'));
app.use('/api/virtual-devices', require('./routes/virtualDevices'));

app.get('/api/hello', (req, res) => { res.json({ message: 'Hello from Express backend!' }); });
app.get('/api', (req, res) => { res.send('Backend is running'); });

if (fs.existsSync(frontendDistDir)) {
  try {
    if (fs.existsSync(frontendIndexPath)) getFrontendIndexHtml();
  } catch (error) {
    logger.warn('Failed to preload frontend index.html', error?.message || error);
  }
  app.use(express.static(frontendDistDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    if (/^\/(?:api|games|bridge|bridge-api)(?:\/|$)/.test(req.path)) return next();
    if (path.extname(req.path)) return next();
    const indexHtml = getFrontendIndexHtml();
    res.set('Cache-Control', 'no-cache');
    if (indexHtml) return res.type('html').send(indexHtml);
    return res.sendFile(frontendIndexPath);
  });
}

app.use((err, req, res, next) => {
  logger.error('Unhandled error:', err?.message || err);
  next(err);
});

const server = http.createServer(app);
bridgeService.init(server);

if (require.main === module) {
  logService.cleanOldLogs();
  server.listen(PORT, HOST, () => {
    logger.info(`Backend server running at http://${HOST}:${PORT}`);
    try {
      const res = mdnsService.publish();
      if (res.running) logger.info('mDNS service started', { pid: res.pid, ip: res.ip || '' });
    } catch (e) {
      logger.warn('mDNS service start failed', e?.message || e);
    }
  });
}

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`Received ${signal}, cleaning up...`);
  try {
    autoPilotService.shutdown();
  } catch (_) {}
  try {
    await realtimeGuardService.shutdown({ reason: `process-${String(signal).toLowerCase()}` });
  } catch (_) {}
  try {
    await outputSafetyService.flush(`process-${String(signal).toLowerCase()}`);
  } catch (_) {}
  reportingService.cleanup();
  deviceService.cleanup();
  try {
    await mqttService.stop();
  } catch (_) {}
  try {
    bleService.stop();
  } catch (_) {}
  try { mdnsService.unpublish(); } catch (_) {}
  try { if (instanceLock?.ok) backendInstanceGuard.release(); } catch (_) {}
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('exit', () => {
  try { if (instanceLock?.ok) backendInstanceGuard.release(); } catch (_) {}
});

// 默认导出仍是 express app（supertest、api.test.js 依赖此）。
// 额外挂上 server：它是 http.createServer(app) 且已 bridgeService.init(server) 挂好 /bridge WS。
// electron 场景必须 listen 这个 server（而非对 app 重新 listen），否则新建的 server 不带 WS，
// 导致 /bridge 握手 404、插件设备连不上。
module.exports = app;
module.exports.server = server;
module.exports.BRIDGE_INTERNAL_HEADER = BRIDGE_INTERNAL_HEADER;
