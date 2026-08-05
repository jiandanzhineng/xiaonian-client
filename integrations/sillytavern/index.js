'use strict';

const { createProxyHandler, requestStopAll } = require('./src/proxy');

let backendUrl = '';

async function init(router) {
  backendUrl = process.env.XIAONIAN_BACKEND_URL || 'http://127.0.0.1:5280';
  const proxy = createProxyHandler({ backendUrl });
  router.use('/', proxy);
  console.log('[xiaonian-bridge] Plugin proxy loaded');
}

async function exit() {
  try {
    const result = await requestStopAll({ backendUrl: backendUrl || 'http://127.0.0.1:5280', timeoutMs: 2000, reason: 'sillytavern-plugin-exit' });
    console.log('[xiaonian-bridge] Plugin proxy stopped');
    return result;
  } catch (error) {
    console.error('[xiaonian-bridge] stop-all failed:', error?.code || 'STOP_ALL_FAILED');
    throw error;
  }
}

module.exports = {
  init,
  exit,
  info: {
    id: 'st-iot-bridge',
    name: 'XiaoNian Bridge',
    description: 'SillyTavern tools and HUD proxy for the XiaoNian desktop client',
  },
};
