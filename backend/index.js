'use strict';

const http = require('http');
const { createRuntime } = require('./runtime');
const { createApp } = require('./app');

function withTimeout(promise, timeoutMs, fallback) {
  let timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((resolve) => { timer = setTimeout(() => resolve(fallback), timeoutMs); }),
  ]).finally(() => clearTimeout(timer));
}

function outcomeWithTimeout(promise, timeoutMs) {
  let timer;
  const outcome = Promise.resolve(promise).then(
    (value) => ({ status: 'fulfilled', value }),
    (error) => ({ status: 'rejected', error: { code: error?.code || 'SHUTDOWN_FAILED', message: error?.message || String(error) } }),
  );
  return Promise.race([
    outcome,
    new Promise((resolve) => { timer = setTimeout(() => resolve({ status: 'timeout' }), timeoutMs); }),
  ]).finally(() => clearTimeout(timer));
}

async function startBackend(options = {}) {
  const host = options.host || '127.0.0.1';
  const port = Number(options.port ?? process.env.XIAONIAN_PORT ?? 5280);
  const runtime = options.runtime || createRuntime(options);
  const app = createApp(runtime, options);
  const server = http.createServer(app);
  const sockets = new Set();
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => { server.off('error', reject); resolve(); });
    });
  } catch (error) {
    error.runtimeCleanup = await outcomeWithTimeout(
      Promise.resolve().then(() => runtime.shutdown('backend-listen-failed')),
      Number(options.shutdownTimeoutMs) || 5000,
    );
    throw error;
  }
  let closePromise = null;
  return {
    app,
    runtime,
    server,
    host,
    port: server.address().port,
    url: `http://${host}:${server.address().port}`,
    close(reason = 'backend-shutdown', timeoutMs = 9000) {
      if (!closePromise) {
        closePromise = (async () => {
          let shutdownOperation;
          try { shutdownOperation = runtime.shutdown(reason); } catch (error) { shutdownOperation = Promise.reject(error); }
          const serverClose = new Promise((resolve) => {
            if (!server.listening) return resolve({ closed: true });
            server.close((error) => resolve(error ? { closed: false, error } : { closed: true }));
            server.closeIdleConnections?.();
          });
          const [shutdown, initialServerClose] = await Promise.all([
            outcomeWithTimeout(shutdownOperation, timeoutMs),
            outcomeWithTimeout(serverClose, timeoutMs),
          ]);
          let forced = false;
          let finalServerClose = initialServerClose;
          if (initialServerClose.status === 'timeout') {
            forced = true;
            server.closeAllConnections?.();
            for (const socket of sockets) socket.destroy();
            finalServerClose = await outcomeWithTimeout(serverClose, 500);
          }
          const shutdownOk = shutdown.status === 'fulfilled' && shutdown.value?.ok !== false;
          const serverOk = finalServerClose.status === 'fulfilled' && finalServerClose.value?.closed === true;
          return {
            ok: shutdownOk && serverOk,
            reason,
            shutdown,
            server: {
              closed: serverOk,
              forced,
              timedOut: initialServerClose.status === 'timeout',
              openConnections: sockets.size,
              ...(finalServerClose.status === 'rejected' ? { error: finalServerClose.error } : {}),
            },
          };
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

module.exports = { outcomeWithTimeout, startBackend, withTimeout };
