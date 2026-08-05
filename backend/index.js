'use strict';

const http = require('http');
const { createRuntime } = require('./runtime');
const { createApp } = require('./app');

function withTimeout(promise, timeoutMs, fallback) {
  return Promise.race([
    promise,
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(fallback), timeoutMs);
      timer.unref?.();
    }),
  ]);
}

async function startBackend(options = {}) {
  const host = options.host || '127.0.0.1';
  const port = Number(options.port ?? process.env.XIAONIAN_PORT ?? 5280);
  const runtime = options.runtime || createRuntime(options);
  const app = createApp(runtime, options);
  const server = http.createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => { server.off('error', reject); resolve(); });
  });
  let closePromise = null;
  return {
    app,
    runtime,
    server,
    host,
    port: server.address().port,
    url: `http://${host}:${server.address().port}`,
    close(reason = 'backend-shutdown', timeoutMs = 5000) {
      if (!closePromise) {
        closePromise = (async () => {
          await withTimeout(runtime.shutdown(reason), timeoutMs, { ok: false, timeout: true });
          await new Promise((resolve) => {
            if (!server.listening) return resolve();
            server.close(() => resolve());
            server.closeIdleConnections?.();
          });
        })();
      }
      return closePromise;
    },
  };
}

if (require.main === module) {
  let backend;
  startBackend().then((started) => {
    backend = started;
    process.stdout.write(`XiaoNian backend listening on ${started.url}\n`);
  }).catch((error) => {
    process.stderr.write(`XiaoNian backend failed: ${error?.message || error}\n`);
    process.exitCode = 1;
  });
  const stop = async (signal) => {
    try { await backend?.close(String(signal).toLowerCase()); } finally { process.exit(); }
  };
  process.once('SIGINT', () => { void stop('SIGINT'); });
  process.once('SIGTERM', () => { void stop('SIGTERM'); });
}

module.exports = { startBackend, withTimeout };
