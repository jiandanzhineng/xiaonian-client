const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const logger = require('./logService');

let currentInstance = null;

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

function status() {
  if (!currentInstance) return { running: false };
  return { 
    pid: currentInstance.child?.pid, 
    ip: currentInstance.ip || '',
    running: !!(currentInstance.child && !currentInstance.child.killed) 
  };
}

module.exports = { publish, unpublish, status };
