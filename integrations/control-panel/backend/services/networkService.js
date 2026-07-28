const { execFile } = require('child_process');
const net = require('net');
const os = require('os');
const util = require('util');
const logger = require('../utils/logger');

const execFileAsync = util.promisify(execFile);
const WIFI_CACHE_TTL_MS = Math.max(1000, Number(process.env.NETWORK_WIFI_CACHE_TTL_MS) || 15000);
let wifiSnapshot = null;
let wifiSnapshotExpiresAt = 0;
let wifiSnapshotRequest = null;

function netmaskToCidr(mask) {
  const parts = (mask || '').split('.').map((n) => parseInt(n, 10));
  let count = 0;
  for (const n of parts) {
    count += ((n & 0xff).toString(2).match(/1/g) || []).length;
  }
  return count || 24;
}

function collectInterfaces() {
  const ifs = os.networkInterfaces();
  const rows = [];
  for (const [name, addrs] of Object.entries(ifs)) {
    for (const a of addrs) {
      if (a.family === 'IPv4' && !a.internal && a.address !== '127.0.0.1') {
        rows.push({ interface: name, ip: a.address, cidr: netmaskToCidr(a.netmask) });
      }
    }
  }
  return rows;
}

async function getIps() {
  return collectInterfaces();
}

async function runCommand(file, args = []) {
  try {
    const result = await execFileAsync(file, args, { timeout: 3000 });
    return String(result.stdout || '');
  } catch (_) {
    return '';
  }
}

function parseMacNetworksetup(output) {
  const text = String(output || '').trim();
  const match = text.match(/Current Wi-Fi Network:\s*(.+)$/i);
  return match ? match[1].trim() : '';
}

function parseAirportInfo(output) {
  const text = String(output || '');
  const match = text.match(/^\s*SSID:\s*(.+)$/im);
  return match ? match[1].trim() : '';
}

function parseLinuxNmcli(output) {
  const text = String(output || '');
  const line = text
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find((item) => item.startsWith('yes:'));
  if (!line) return '';
  return line.slice(4).trim();
}

function parseWindowsNetsh(output) {
  const text = String(output || '');
  const match = text.match(/^\s*SSID\s*:\s*(.+)$/im);
  return match ? match[1].trim() : '';
}

function parseNeighborMac(output) {
  const match = String(output || '').match(/\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b/i);
  return match ? match[0].replace(/[:-]/g, '').toLowerCase() : '';
}

async function resolveNeighborMac(ip) {
  const target = String(ip || '').trim();
  if (net.isIP(target) !== 4) return '';

  const candidates = process.platform === 'win32'
    ? [{ file: 'arp', args: ['-a', target] }]
    : process.platform === 'darwin'
      ? [
          { file: '/usr/sbin/arp', args: ['-n', target] },
          { file: 'arp', args: ['-n', target] },
        ]
      : [
          { file: 'ip', args: ['neigh', 'show', target] },
          { file: 'arp', args: ['-n', target] },
        ];

  for (const candidate of candidates) {
    const output = await runCommand(candidate.file, candidate.args);
    const mac = parseNeighborMac(output);
    if (mac) return mac;
  }
  return '';
}

async function loadCurrentWifi() {
  let ssid = '';
  let source = '';

  if (process.platform === 'darwin') {
    const macCandidates = [
      { file: 'networksetup', args: ['-getairportnetwork', 'en0'], parser: parseMacNetworksetup, source: 'networksetup-en0' },
      { file: 'networksetup', args: ['-getairportnetwork', 'en1'], parser: parseMacNetworksetup, source: 'networksetup-en1' },
      {
        file: '/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport',
        args: ['-I'],
        parser: parseAirportInfo,
        source: 'airport-info',
      },
    ];

    try {
      const match = await Promise.any(macCandidates.map(async (candidate) => {
        const output = await runCommand(candidate.file, candidate.args);
        const value = candidate.parser(output);
        if (!value) throw new Error('SSID unavailable');
        return { ssid: value, source: candidate.source };
      }));
      ssid = match.ssid;
      source = match.source;
    } catch (_) {
      ssid = '';
      source = '';
    }
  } else if (process.platform === 'linux') {
    const output = await runCommand('nmcli', ['-t', '-f', 'active,ssid', 'dev', 'wifi']);
    ssid = parseLinuxNmcli(output);
    source = ssid ? 'nmcli' : '';
  } else if (process.platform === 'win32') {
    const output = await runCommand('netsh', ['wlan', 'show', 'interfaces']);
    ssid = parseWindowsNetsh(output);
    source = ssid ? 'netsh' : '';
  }

  if (!ssid) {
    logger.info('当前 Wi-Fi SSID 未解析到');
    return null;
  }

  logger.info('当前 Wi-Fi SSID 已解析', ssid);
  return { ssid, source };
}

function getCurrentWifi(options = {}) {
  const force = options.force === true;
  if (!force && Date.now() < wifiSnapshotExpiresAt) return Promise.resolve(wifiSnapshot);
  if (!force && wifiSnapshotRequest) return wifiSnapshotRequest;

  const request = loadCurrentWifi()
    .then((value) => {
      wifiSnapshot = value;
      wifiSnapshotExpiresAt = Date.now() + WIFI_CACHE_TTL_MS;
      return value;
    })
    .finally(() => {
      if (wifiSnapshotRequest === request) wifiSnapshotRequest = null;
    });
  wifiSnapshotRequest = request;
  return request;
}

function invalidateWifiSnapshot() {
  wifiSnapshot = null;
  wifiSnapshotExpiresAt = 0;
  wifiSnapshotRequest = null;
}

module.exports = {
  getIps,
  getCurrentWifi,
  invalidateWifiSnapshot,
  resolveNeighborMac,
  parseNeighborMac,
};
