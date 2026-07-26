const { spawn } = require('child_process');
const net = require('net');
const os = require('os');
const fs = require('fs');
const path = require('path');
const logService = require('./logService');
const fileStorage = require('../utils/fileStorage');

const CONFIG_KEY = 'mqtt_broker_config';
const DEFAULT_PORT = 1883;
const DEFAULT_BIND = '127.0.0.1';
const DEFAULT_DEVICE_BIND = '0.0.0.0';

// 根据操作系统选择MQTT broker
const isWindows = process.platform === 'win32';
let emqxService = null;
if (isWindows) {
  try {
    emqxService = require('./emqxService');
  } catch (error) {
    logService.error('Mqtt', `Failed to load EMQX service on Windows: ${error.message}`);
  }
}

// 内部状态，用于管理单例 mosquitto 进程
let state = { child: null, meta: null, tmpConfPath: null };

function resolveMosquittoCommand() {
  const explicit = String(process.env.MQTT_BROKER_BIN || '').trim();
  const candidates = [
    explicit,
    '/opt/homebrew/sbin/mosquitto',
    '/usr/local/sbin/mosquitto',
    '/usr/sbin/mosquitto',
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) || 'mosquitto';
}

function normalizePort(value) {
  const port = Math.round(Number(value) || DEFAULT_PORT);
  if (port < 1 || port > 65535) throw new Error('MQTT 端口无效');
  return port;
}

function normalizeBind(value) {
  const bind = String(value || DEFAULT_BIND).trim();
  if (bind === 'localhost') return DEFAULT_BIND;
  if (!net.isIP(bind)) throw new Error('MQTT 监听地址必须是本机 IP');
  return bind;
}

function exposureFor(bind) {
  return bind === '127.0.0.1' || bind === '::1' ? 'loopback' : 'lan-anonymous-compatibility';
}

function readPersistedConfig() {
  try {
    const raw = fileStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return { port: normalizePort(parsed.port), bind: normalizeBind(parsed.bind), persist: false };
  } catch (_) {
    return null;
  }
}

function persistConfig(config) {
  fileStorage.setItem(CONFIG_KEY, JSON.stringify({ port: config.port, bind: config.bind }));
}

function getAutoStartConfig() {
  if (process.env.MQTT_BROKER_AUTOSTART === '0') return null;
  if (process.env.MQTT_BROKER_BIND) {
    return {
      port: normalizePort(process.env.MQTT_BROKER_PORT),
      bind: normalizeBind(process.env.MQTT_BROKER_BIND),
      persist: false,
    };
  }
  const persisted = readPersistedConfig();
  if (persisted) return persisted;
  if (process.env.NODE_ENV === 'test') return null;
  return { port: DEFAULT_PORT, bind: DEFAULT_DEVICE_BIND, persist: true };
}

function isPortOpen(port, host = '127.0.0.1', timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    let settled = false;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      try { socket.destroy(); } catch (_) {}
      resolve(open);
    };

    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
    socket.setTimeout(timeoutMs, () => finish(false));
  });
}

async function findExternalBroker(port, host = DEFAULT_BIND) {
  // Unit tests mock the child process and must not depend on a developer's local broker.
  if (process.env.NODE_ENV === 'test') return null;
  return await isPortOpen(port, host)
    ? { running: true, broker: 'external', port, managed: false }
    : null;
}

async function waitForPort(port, host = DEFAULT_BIND, timeoutMs = 2500) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isPortOpen(port, host)) return true;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  return false;
}

async function stopManagedChild() {
  const child = state.child;
  if (!child) return;

  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    child.on('exit', finish);
    try { child.kill('SIGTERM'); } catch (_) { finish(); }
    const timer = setTimeout(finish, 1500);
    timer.unref?.();
  });

  if (state.child === child) state.child = null;
}

async function start({ port = DEFAULT_PORT, bind = DEFAULT_BIND, configPath, persist = false } = {}) {
  port = normalizePort(port);
  bind = normalizeBind(bind);

  // Windows系统使用EMQX
  if (isWindows && emqxService) {
    try {
      logService.info('Mqtt', `Starting EMQX broker on Windows - Port: ${port}, Bind: ${bind}`);
      const result = await emqxService.startBroker();
      if (result.success) {
        state.meta = { port: DEFAULT_PORT, bind, broker: 'emqx' };
        if (persist) persistConfig(state.meta);
        return { running: true, broker: 'emqx', port: DEFAULT_PORT, bind, exposure: exposureFor(bind), status: result.status };
      } else {
        logService.error('Mqtt', `Failed to start EMQX broker: ${result.error}`);
        throw new Error(result.error);
      }
    } catch (error) {
      logService.error('Mqtt', `EMQX startup error, falling back to mosquitto: ${error.message}`);
      // 如果EMQX启动失败，继续使用mosquitto逻辑
    }
  }

  // Linux/macOS系统或EMQX启动失败时使用mosquitto
  if (state.child && !state.child.killed) {
    if (state.meta?.port === port && state.meta?.bind === bind) {
      if (persist) persistConfig({ port, bind });
      return {
        running: true,
        pid: state.child.pid,
        port,
        bind,
        broker: state.meta?.broker || 'mosquitto',
        managed: true,
        exposure: exposureFor(bind),
      };
    }
    await stop();
  }

  const externalBroker = await findExternalBroker(port, bind);
  if (externalBroker) {
    state.meta = { port, bind, broker: 'external' };
    if (persist) persistConfig({ port, bind });
    return { ...externalBroker, bind, exposure: exposureFor(bind) };
  }

  // 配置文件：优先使用传入路径，否则使用项目内默认配置
  let confPath = configPath
    ? path.resolve(configPath)
    : path.resolve(__dirname, '..', 'config', 'mosquitto.conf');

  // 如果提供了 port/bind 且未指定外部配置，则生成临时配置文件
  const useTemp = (!configPath) && (port !== undefined || bind !== undefined);
  if (useTemp) {
    const tmpConf = path.join(os.tmpdir(), `mosquitto_${Date.now()}.conf`);
    const listeners = bind === DEFAULT_BIND
      ? [`listener ${port} ${DEFAULT_BIND}`, 'allow_anonymous true']
      : [
          'per_listener_settings true',
          `listener ${port} ${DEFAULT_BIND}`,
          'allow_anonymous true',
          `listener ${port} ${bind}`,
          'allow_anonymous true',
        ];
    const confContent = [
      ...listeners,
      'connection_messages false',
      'max_queued_messages 100',
      'message_size_limit 65536',
      '',
    ].join('\n');
    fs.writeFileSync(tmpConf, confContent, 'utf8');
    logService.info('Mqtt', `Generated temporary config file - Path: ${tmpConf}, Content: ${confContent.trim()}`);
    confPath = tmpConf;
    state.tmpConfPath = tmpConf;
  } else {
    state.tmpConfPath = null;
  }

  const mosquittoCommand = resolveMosquittoCommand();
  const child = spawn(mosquittoCommand, ['-c', confPath], { stdio: ['pipe', 'pipe', 'pipe'] });
  state.child = child;
  state.meta = { port, bind, broker: 'mosquitto' };

  logService.info('Mqtt', `Starting mosquitto - Binary: ${mosquittoCommand}, Config: ${confPath}, Port: ${port}, Bind: ${bind}`);

  child.on('exit', (code, signal) => {
    if (state.child === child) state.child = null;
    if (state.tmpConfPath) {
      try { fs.unlinkSync(state.tmpConfPath); } catch (_) {}
      state.tmpConfPath = null;
    }
    logService.info('Mqtt', `mosquitto exited - Code: ${code}, Signal: ${signal || 'none'}`);
  });

  child.on('error', (err) => {
    if (state.tmpConfPath) {
      try { fs.unlinkSync(state.tmpConfPath); } catch (_) {}
      state.tmpConfPath = null;
    }
    state.child = null;
    logService.error('Mqtt', `mosquitto error: ${err?.message || err}`);
  });

  if (process.env.NODE_ENV !== 'test' && !(await waitForPort(port, bind))) {
    try { child.kill('SIGTERM'); } catch (_) {}
    const error = new Error(`MQTT Broker 未能在端口 ${port} 上就绪`);
    error.code = 'MQTT_BROKER_NOT_READY';
    throw error;
  }

  if (persist) persistConfig({ port, bind });
  return {
    running: true,
    pid: child.pid,
    port,
    bind,
    broker: 'mosquitto',
    managed: true,
    exposure: exposureFor(bind),
  };
}

async function status() {
  // 如果使用EMQX
  if (state.meta?.broker === 'emqx' && isWindows && emqxService) {
    try {
      const emqxStatus = await emqxService.checkStatus();
      return {
        running: emqxStatus.running,
        broker: 'emqx',
        port: DEFAULT_PORT,
        bind: state.meta?.bind || 'unknown',
        exposure: exposureFor(state.meta?.bind || DEFAULT_BIND),
        status: emqxStatus.status,
        output: emqxStatus.output
      };
    } catch (error) {
      logService.error('Mqtt', `Failed to check EMQX status: ${error.message}`);
      return { running: false, broker: 'emqx', error: error.message };
    }
  }

  // mosquitto状态检查
  const running = !!(state.child && !state.child.killed);
  const payload = {
    running,
    broker: 'mosquitto',
    bind: state.meta?.bind || null,
    exposure: state.meta?.bind ? exposureFor(state.meta.bind) : 'disabled',
  };
  if (running) {
    payload.pid = state.child.pid;
    payload.port = state.meta?.port;
  }
  if (running) return payload;
  const external = await findExternalBroker(state.meta?.port || DEFAULT_PORT, state.meta?.bind || DEFAULT_BIND);
  return external ? { ...external, bind: 'unknown', exposure: 'unknown' } : payload;
}

async function stop() {
  // 如果使用EMQX
  if (state.meta?.broker === 'emqx' && isWindows && emqxService) {
    try {
      logService.info('Mqtt', 'Stopping EMQX broker');
      const result = await emqxService.stopBroker();
      state.meta = null;
      return { running: false, broker: 'emqx', success: result.success };
    } catch (error) {
      logService.error('Mqtt', `Failed to stop EMQX broker: ${error.message}`);
      return { running: false, broker: 'emqx', error: error.message };
    }
  }

  // mosquitto停止
  await stopManagedChild();
  if (state.tmpConfPath) {
    try { fs.unlinkSync(state.tmpConfPath); } catch (_) {}
    state.tmpConfPath = null;
  }
  state.meta = null;
  return await status();
}

module.exports = { start, status, stop, getAutoStartConfig, DEFAULT_BIND, DEFAULT_DEVICE_BIND, DEFAULT_PORT };
