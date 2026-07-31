const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const logger = require('./logService');

let currentInstance = null;
const runtimeState = {
  state: 'idle',
  ready: false,
  lastError: null,
  checkedAt: 0,
};
let runtimeRepairPromise = null;
let pendingRepublish = false;

function pickIpv4Address() {
  const ifs = os.networkInterfaces();
  for (const addrs of Object.values(ifs)) {
    for (const addr of addrs || []) {
      if (addr?.family === 'IPv4' && !addr.internal && addr.address !== '127.0.0.1') {
        return addr.address;
      }
    }
  }
  return '';
}

function pickPythonBin() {
  if (process.env.MDNS_PYTHON_BIN) return process.env.MDNS_PYTHON_BIN;
  const candidates = [
    path.resolve(__dirname, '..', '..', '.venv-mdns', 'bin', 'python3'),
    '/opt/homebrew/bin/python3',
    '/usr/bin/python3',
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || 'python3';
}

function iso(ts) {
  return ts ? new Date(ts).toISOString() : null;
}

function checkRuntime() {
  runtimeState.checkedAt = Date.now();
  const pythonBin = pickPythonBin();
  const result = spawnSync(pythonBin, ['-c', 'import zeroconf'], { encoding: 'utf8' });
  const ready = !result.error && result.status === 0;
  runtimeState.state = ready ? 'ready' : 'missing';
  runtimeState.ready = ready;
  runtimeState.lastError = ready
    ? null
    : String(result.error?.message || result.stderr || 'mDNS 运行环境缺失').trim();
  return { ready, pythonBin, error: runtimeState.lastError };
}

function triggerRuntimeRepair() {
  if (runtimeRepairPromise) return runtimeRepairPromise;
  if (process.env.MDNS_AUTO_REPAIR === '0') return null;

  const setupScript = path.resolve(__dirname, '..', '..', 'tools', 'setup-runtime.js');
  runtimeState.state = 'repairing';
  runtimeState.ready = false;
  runtimeState.lastError = '正在准备 mDNS 运行环境';

  runtimeRepairPromise = new Promise((resolve) => {
    const child = spawn(process.execPath, [setupScript, '--target=mdns'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (chunk) => { stderr += String(chunk || ''); });
    child.on('error', (error) => {
      runtimeState.state = 'error';
      runtimeState.lastError = error?.message || String(error);
      resolve(false);
    });
    child.on('exit', (code) => {
      const checked = checkRuntime();
      if (code === 0 && checked.ready) {
        resolve(true);
        return;
      }
      runtimeState.state = 'error';
      runtimeState.ready = false;
      runtimeState.lastError = String(stderr || checked.error || `mDNS 运行环境修复失败 (${code})`).trim();
      resolve(false);
    });
  }).finally(() => {
    runtimeRepairPromise = null;
    if (pendingRepublish) {
      pendingRepublish = false;
      publish();
    }
  });
  return runtimeRepairPromise;
}

function publish() {
  
  if (currentInstance) {
    unpublish();
  }
  
  let child;
  const isWindows = os.platform() === 'win32';
  let ip = '';
  
  if (isWindows) {
    const isPackaged = !!process.resourcesPath && process.env.NODE_ENV !== 'development';
    const mdnsToolPath = isPackaged
      ? path.join(process.resourcesPath, 'inner-tools', 'mdns_tool.exe')
      : path.resolve(__dirname, '..', 'inner-tools', 'mdns_tool.exe');
    const port = '8080';
    const spawnOpts = { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true };
    logger.debug('Mdns', `Windows mDNS publish - Port: ${port}, Tool: ${mdnsToolPath}`);
    logger.info('Mdns', `Starting Windows mDNS tool - Command: ${mdnsToolPath}, Args: [${port}]`);
    child = spawn(mdnsToolPath, [port], spawnOpts);
  } else {
    ip = pickIpv4Address();
    if (!ip) {
      logger.warn('Mdns', 'mDNS publish requested but no usable IPv4 address was found');
      currentInstance = { child: null, ip: '' };
      return { running: false, ip: '' };
    }

    if (runtimeState.state === 'idle' || runtimeState.state === 'missing') {
      checkRuntime();
    }
    if (!runtimeState.ready) {
      logger.warn('Mdns', `mDNS Python runtime not ready (${runtimeState.lastError || 'unknown reason'}), triggering auto-repair`);
      pendingRepublish = true;
      const repairing = triggerRuntimeRepair();
      currentInstance = { child: null, ip: '' };
      if (!repairing) pendingRepublish = false;
      return { running: false, ip: '' };
    }

    const scriptPath = path.resolve(__dirname, '..', '..', 'mdns', 'mdns_register_ip.py');
    const pythonBin = pickPythonBin();
    const spawnOpts = { stdio: ['ignore', 'pipe', 'pipe'] };
    logger.info('Mdns', `Starting Python mDNS publisher - Python: ${pythonBin}, Script: ${scriptPath}, IP: ${ip}`);
    child = spawn(pythonBin, [scriptPath, '--ip', ip], spawnOpts);
  }
  
  currentInstance = { child, ip };

  logger.info('Mdns', `mDNS publisher start requested - Platform: ${isWindows ? 'Windows' : 'Linux'}`);

  if (child) {
    child.stdout?.on('data', (data) => {
      const text = String(data || '').trim();
      if (text) logger.info('Mdns', `mDNS stdout - ${text}`);
    });
    child.stderr?.on('data', (data) => {
      const text = String(data || '').trim();
      if (text) logger.warn('Mdns', `mDNS stderr - ${text}`);
    });
    child.on('exit', (code, signal) => {
      if (currentInstance) currentInstance.child = null;
      logger.info('Mdns', `mDNS child process exited - Code: ${code}, Signal: ${signal}`);
    });
    child.on('error', (err) => {
      currentInstance = null;
      logger.error('Mdns', `mDNS child process error - ${err?.message || err}`);
    });
  }

  logger.info('Mdns', `mDNS child process handle - PID: ${child?.pid || 'N/A'}, Platform: ${isWindows ? 'Windows' : 'Linux'}`);
  return { pid: child?.pid, running: !!(child && !child.killed), ip };
}

function unpublish() {
  if (!currentInstance) return { running: false };
  if (currentInstance.child) {
    try { 
      currentInstance.child.kill('SIGTERM'); 
      logger.info('Mdns', `mDNS child process kill signal sent - PID: ${currentInstance.child.pid}`); 
    } catch (e) { 
      logger.warn('Mdns', `mDNS child process kill failed - Error: ${e?.message || e}`); 
    }
  }
  currentInstance = null;
  logger.info('Mdns', 'mDNS service unpublished');
  return { running: false };
}

function buildRuntimeSnapshot() {
  return {
    state: runtimeState.state,
    ready: runtimeState.ready,
    repairing: runtimeState.state === 'repairing',
    lastError: runtimeState.lastError,
    checkedAt: iso(runtimeState.checkedAt),
  };
}

function status() {
  if (!currentInstance) return { running: false, runtime: buildRuntimeSnapshot() };
  return {
    pid: currentInstance.child?.pid,
    ip: currentInstance.ip || '',
    running: !!(currentInstance.child && !currentInstance.child.killed),
    runtime: buildRuntimeSnapshot(),
  };
}

module.exports = { publish, unpublish, status, checkRuntime };
