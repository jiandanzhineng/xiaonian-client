'use strict';

const express = require('express');
const { spawn, exec } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { StringDecoder } = require('string_decoder');
const { pathToFileURL } = require('url');
const { sendError } = require('../utils/http');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..', '..');
const {
  bundledArchiveCandidates,
  defaultInstallDir,
  readReleaseManifest,
} = require(path.join(PROJECT_ROOT, 'scripts', 'sillytavern-acquisition'));
const {
  MANIFEST_FILENAME: OFFLINE_MANIFEST_FILENAME,
  verifyOfflineAssetManifest,
} = require(path.join(PROJECT_ROOT, 'scripts', 'offline-assets'));
const {
  listMachineProfiles,
  resolveRequestedProfile,
} = require('../services/machineProfileService');
const {
  INSTALLER_READY_ACK_TYPE,
  INSTALLER_READY_MESSAGE_TYPE,
  captureProcessIdentityAsync,
  inspectGlobalInstallerActivity,
} = require(path.join(PROJECT_ROOT, 'scripts', 'install-plugin'));

const router = express.Router();

const SILLYTAVERN_DEFAULT_PORTS = [8001, 8000];
const SILLYTAVERN_PREFERRED_PORT = 8001;
const SILLYTAVERN_PROBE_TIMEOUT_MS = 1500;
const INSTALL_TIMEOUT_MS = 180_000;
const MANAGED_INSTALL_TIMEOUT_MS = 20 * 60_000;
const INSTALL_OUTPUT_LIMIT = 512 * 1024;
const INSTALL_PROGRESS_TAIL_LIMIT = 1024;
const INSTALL_RESULT_TTL_MS = 5 * 60_000;
const INSTALL_RESULT_SCHEMA_VERSION = 1;
const INSTALL_RESULT_STATE_FILENAME = 'sillytavern-install-result.json';
const INSTALL_RESULT_STATE_MAX_BYTES = 4096;
const OFFLINE_STATUS_CACHE_TTL_MS = 15_000;
const EXTERNAL_INSTALL_STATUS_CACHE_TTL_MS = 250;
const WINDOWS_PROCESS_COMMAND_TIMEOUT_MS = 5000;
const INSTALLER_READY_PARENT_TIMEOUT_MS = 15_000;
const INSTALLER_READY_NONCE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLUGIN_ID = 'st-iot-bridge';
const REQUIRED_PLUGIN_DEPS = ['express', 'node-fetch'];
const SILLYTAVERN_OFFICIAL_GUIDE_URL = 'https://docs.sillytavern.app/installation/';
const SILLYTAVERN_OFFICIAL_LAUNCHER_URL = 'https://github.com/SillyTavern/SillyTavern-Launcher';
let activeInstall = null;
let recentInstallResult = null;
let installTaskSequence = 0;
let inspectOfflineBundleImpl = inspectOfflineBundle;
let offlineVerificationInFlight = null;
let offlineStatusCache = null;
let inspectGlobalInstallActivityImpl = inspectGlobalInstallerActivity;
let externalInstallInspectionInFlight = null;
let externalInstallStatusCache = null;
let externalInstallInspectionSequence = 0;
let externalInstallCacheSequence = 0;

const INSTALL_PROGRESS_MATCHERS = Object.freeze([
  { phase: 'verification', percent: 92, message: '正在确认酒馆与插件状态', pattern: /SillyTavern 已(?:启动并确认|在 .*端口运行)|插件服务端更新需要重启/ },
  { phase: 'plugin', percent: 78, message: '正在部署桥接插件', pattern: /插件依赖已就绪|已创建安全默认配置|已将 SillyTavern 端口设置|Server Plugin|UI Extension/ },
  { phase: 'dependencies', percent: 56, message: '正在准备运行依赖', pattern: /正在使用.+准备依赖|SillyTavern 运行依赖已就绪|依赖安装/ },
  { phase: 'verification', percent: 38, message: '正在校验安装资源', pattern: /离线发行资源校验通过|下载并校验完成|已验证本机下载缓存/ },
  { phase: 'acquisition', percent: 22, message: '正在准备固定版本酒馆', pattern: /未找到现有 SillyTavern|正在获取酒馆/ },
  { phase: 'preflight', percent: 12, message: '正在检查本机环境', pattern: /ST IoT Bridge 安装器|Node\.js：|SillyTavern：/ },
]);

const INSTALL_TERMINAL_CODES = new Set([
  'INSTALL_COMPLETED',
  'INSTALL_PROCESS_FAILED',
  'INSTALL_SPAWN_FAILED',
  'INSTALL_TIMEOUT',
]);
const INSTALL_RESULT_STATE_KEYS = Object.freeze([
  'schemaVersion',
  'taskId',
  'mode',
  'phase',
  'percent',
  'startedAt',
  'finishedAt',
  'expiresAt',
  'code',
  'restartRequired',
].sort());

function installResultStatePath() {
  const dataDir = process.env.BACKEND_DATA_DIR
    ? path.resolve(process.env.BACKEND_DATA_DIR)
    : path.resolve(__dirname, '..', 'data');
  return path.join(dataDir, INSTALL_RESULT_STATE_FILENAME);
}

function removePersistedInstallResult() {
  try {
    fs.unlinkSync(installResultStatePath());
  } catch (error) {
    if (error?.code !== 'ENOENT') return false;
  }
  return true;
}

function terminalInstallMessages(code, restartRequired = false) {
  if (code === 'INSTALL_COMPLETED') {
    return {
      message: restartRequired ? '部署完成，等待酒馆重启' : '部署完成',
      resultMessage: restartRequired
        ? '更新已经写入；请重启现有酒馆后再打开。'
        : '酒馆与桥接插件已经准备完成。',
    };
  }
  if (code === 'INSTALL_TIMEOUT') {
    return {
      message: '安装超时，后台任务已结束',
      resultMessage: '安装等待超时；请重新检查安装状态后再决定是否重试。',
    };
  }
  if (code === 'INSTALL_SPAWN_FAILED') {
    return {
      message: '安装任务未能启动',
      resultMessage: '安装任务未能启动；请检查本机运行环境后重试。',
    };
  }
  return {
    message: '部署未完成',
    resultMessage: '部署未完成；请检查环境后重试。',
  };
}

function normalizePersistedInstallResult(value, now = Date.now()) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const keys = Object.keys(value).sort();
  if (keys.length !== INSTALL_RESULT_STATE_KEYS.length) return null;
  if (keys.some((key, index) => key !== INSTALL_RESULT_STATE_KEYS[index])) return null;
  if (value.schemaVersion !== INSTALL_RESULT_SCHEMA_VERSION) return null;
  if (typeof value.taskId !== 'string' || value.taskId.length > 80 || !/^install-\d+-\d+$/.test(value.taskId)) return null;
  if (!['managed', 'offline'].includes(value.mode)) return null;
  if (!['complete', 'failed'].includes(value.phase)) return null;
  if (!Number.isInteger(value.percent) || value.percent < 0 || value.percent > 100) return null;
  if (!INSTALL_TERMINAL_CODES.has(value.code)) return null;
  if ((value.phase === 'complete') !== (value.code === 'INSTALL_COMPLETED')) return null;
  if (typeof value.restartRequired !== 'boolean') return null;
  if (value.phase === 'failed' && value.restartRequired) return null;

  const startedMs = Date.parse(value.startedAt);
  const finishedMs = Date.parse(value.finishedAt);
  const expiresMs = Date.parse(value.expiresAt);
  if (![startedMs, finishedMs, expiresMs].every(Number.isFinite)) return null;
  if (startedMs > finishedMs || finishedMs >= expiresMs) return null;
  if (finishedMs > now + 30_000 || expiresMs <= now) return null;
  if (expiresMs > now + INSTALL_RESULT_TTL_MS + 1000) return null;

  const messages = terminalInstallMessages(value.code, value.restartRequired);
  return {
    active: false,
    recovering: false,
    taskId: value.taskId,
    mode: value.mode,
    phase: value.phase,
    percent: value.percent,
    ...messages,
    startedAt: value.startedAt,
    finishedAt: value.finishedAt,
    expiresAt: value.expiresAt,
    code: value.code,
    restartRequired: value.restartRequired,
  };
}

function readPersistedInstallResult(now = Date.now()) {
  const statePath = installResultStatePath();
  try {
    const stat = fs.lstatSync(statePath, { throwIfNoEntry: false });
    if (!stat) return null;
    const wrongOwner = typeof process.getuid === 'function' && stat.uid !== process.getuid();
    const broadPermissions = process.platform !== 'win32' && (stat.mode & 0o077) !== 0;
    if (
      !stat.isFile()
      || stat.isSymbolicLink()
      || stat.nlink !== 1
      || wrongOwner
      || broadPermissions
      || stat.size < 2
      || stat.size > INSTALL_RESULT_STATE_MAX_BYTES
    ) {
      removePersistedInstallResult();
      return null;
    }
    const serialized = fs.readFileSync(statePath, 'utf8');
    const afterRead = fs.lstatSync(statePath);
    if (
      !afterRead.isFile()
      || afterRead.isSymbolicLink()
      || afterRead.dev !== stat.dev
      || afterRead.ino !== stat.ino
      || afterRead.size !== stat.size
      || Buffer.byteLength(serialized) > INSTALL_RESULT_STATE_MAX_BYTES
    ) {
      removePersistedInstallResult();
      return null;
    }
    const result = normalizePersistedInstallResult(JSON.parse(serialized), now);
    if (result) return result;
  } catch (_) {
    // Invalid or partially written state must never affect installation decisions.
  }
  removePersistedInstallResult();
  return null;
}

function persistInstallResult(result) {
  const statePath = installResultStatePath();
  const persisted = {
    schemaVersion: INSTALL_RESULT_SCHEMA_VERSION,
    taskId: result.taskId,
    mode: result.mode,
    phase: result.phase,
    percent: result.percent,
    startedAt: result.startedAt,
    finishedAt: result.finishedAt,
    expiresAt: result.expiresAt,
    code: result.code,
    restartRequired: result.restartRequired === true,
  };
  const serialized = `${JSON.stringify(persisted)}\n`;
  if (Buffer.byteLength(serialized) > INSTALL_RESULT_STATE_MAX_BYTES) return false;

  const dataDir = path.dirname(statePath);
  const tempPath = `${statePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    fs.writeFileSync(tempPath, serialized, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    fs.renameSync(tempPath, statePath);
    return true;
  } catch (_) {
    try { fs.unlinkSync(tempPath); } catch (_) {}
    return false;
  }
}

function warnInstallStatePersistenceFailure() {
  console.warn('[installer-state] 终态无法保存；页面刷新后将无法恢复本次结果。');
}

function retainedInstallResult(now = Date.now()) {
  if (!recentInstallResult) return null;
  if (Date.parse(recentInstallResult.expiresAt) > now) return recentInstallResult;
  recentInstallResult = null;
  removePersistedInstallResult();
  return null;
}

function installerProgressSnapshot(task = activeInstall || retainedInstallResult()) {
  if (!task) {
    return {
      active: false,
      recovering: false,
      taskId: '',
      mode: '',
      phase: 'idle',
      percent: 0,
      message: '当前没有安装任务',
      startedAt: '',
      finishedAt: '',
      expiresAt: '',
      code: '',
      restartRequired: false,
      resultMessage: '',
    };
  }
  const active = !!activeInstall && activeInstall.child === task.child;
  return {
    active,
    recovering: active && task.recovering === true,
    taskId: task.taskId || '',
    mode: task.mode,
    phase: task.phase,
    percent: task.percent,
    message: task.message,
    startedAt: task.startedAt,
    finishedAt: task.finishedAt || '',
    expiresAt: task.expiresAt || '',
    code: task.code || '',
    restartRequired: task.restartRequired === true,
    resultMessage: task.resultMessage || '',
  };
}

function externalInstallerProgress(activity) {
  const uncertain = activity?.active !== true && activity?.uncertain === true;
  const sourcePorts = uncertain ? activity?.uncertainPorts : activity?.ports;
  const ports = Array.from(new Set((Array.isArray(sourcePorts) ? sourcePorts : [])
    .filter((port) => Number.isInteger(port) && port > 0 && port <= 65535)))
    .sort((left, right) => left - right);
  return {
    active: true,
    recovering: uncertain,
    taskId: `install-external-${ports.length ? ports.join('-') : 'active'}`,
    mode: '',
    phase: uncertain ? 'failed' : 'preflight',
    percent: uncertain ? 0 : 8,
    message: uncertain ? '正在确认安装器状态' : '正在继续等待安装任务',
    startedAt: '',
    finishedAt: '',
    expiresAt: '',
    code: uncertain ? 'INSTALL_ACTIVITY_UNCERTAIN' : '',
    restartRequired: false,
    resultMessage: uncertain
      ? '安装器暂时没有回应；确认状态前已禁止重复部署。'
      : '后台已重新连接到正在运行的安装器；完成前请勿重复启动。',
  };
}

function installActivityCheckError() {
  const error = new Error('无法确认是否已有安装任务，已停止本次部署以避免重复写入。');
  error.code = 'INSTALL_ACTIVITY_CHECK_FAILED';
  error.status = 503;
  return error;
}

function supersedingInstallActivityInspection(inspectionSequence) {
  if (externalInstallInspectionInFlight?.sequence > inspectionSequence) {
    return externalInstallInspectionInFlight.promise;
  }
  if (externalInstallCacheSequence > inspectionSequence) {
    if (externalInstallStatusCache?.sequence === externalInstallCacheSequence) {
      return Promise.resolve(externalInstallStatusCache.result);
    }
    return Promise.reject(installActivityCheckError());
  }
  return null;
}

async function inspectGlobalInstallActivity({ fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && externalInstallInspectionInFlight) return externalInstallInspectionInFlight.promise;
  if (!fresh && externalInstallStatusCache?.expiresAtMs > now) {
    return externalInstallStatusCache.result;
  }

  const inspectionSequence = ++externalInstallInspectionSequence;
  const rawInspection = Promise.resolve().then(() => inspectGlobalInstallActivityImpl());
  let inspection;
  inspection = rawInspection
    .then((value) => {
      const superseding = supersedingInstallActivityInspection(inspectionSequence);
      if (superseding) return superseding;
      const result = {
        active: value?.active === true,
        uncertain: value?.active !== true && value?.uncertain === true,
        ports: Array.isArray(value?.ports) ? value.ports : [],
        uncertainPorts: Array.isArray(value?.uncertainPorts) ? value.uncertainPorts : [],
      };
      externalInstallCacheSequence = inspectionSequence;
      externalInstallStatusCache = {
        sequence: inspectionSequence,
        result,
        expiresAtMs: Date.now() + EXTERNAL_INSTALL_STATUS_CACHE_TTL_MS,
      };
      return result;
    }, () => {
      const superseding = supersedingInstallActivityInspection(inspectionSequence);
      if (superseding) return superseding;
      externalInstallCacheSequence = inspectionSequence;
      externalInstallStatusCache = null;
      throw installActivityCheckError();
    })
    .finally(() => {
      if (externalInstallInspectionInFlight?.promise === inspection) externalInstallInspectionInFlight = null;
    });
  externalInstallInspectionInFlight = { sequence: inspectionSequence, promise: inspection };
  return inspection;
}

async function authoritativeInstallerProgress({ fresh = false } = {}) {
  if (activeInstall) return installerProgressSnapshot(activeInstall);
  const activity = await inspectGlobalInstallActivity({ fresh });
  if (activity.active || activity.uncertain) return externalInstallerProgress(activity);
  return installerProgressSnapshot();
}

async function installConflictProgress({ fresh = true } = {}) {
  const progress = await authoritativeInstallerProgress({ fresh });
  return progress.active ? progress : null;
}

function sendInstallAlreadyRunning(res, progress = installerProgressSnapshot(activeInstall)) {
  const uncertain = progress?.code === 'INSTALL_ACTIVITY_UNCERTAIN';
  return res.status(uncertain ? 503 : 409).json({
    ok: false,
    error: {
      code: uncertain ? 'INSTALL_ACTIVITY_UNCERTAIN' : 'INSTALL_ALREADY_RUNNING',
      message: uncertain
        ? '安装器状态暂时无法确认，已禁止重复部署。'
        : '已有安装任务正在运行，请等待完成后再试。',
    },
    progress,
  });
}

function advanceInstallerProgress(task, chunk, stream = 'stdout') {
  if (task.finishedAt) return;
  const text = `${task.progressTails?.[stream] || ''}${String(chunk || '')}`;
  if (task.progressTails) task.progressTails[stream] = text.slice(-INSTALL_PROGRESS_TAIL_LIMIT);
  for (const candidate of INSTALL_PROGRESS_MATCHERS) {
    if (!candidate.pattern.test(text) || candidate.percent < task.percent) continue;
    task.phase = candidate.phase;
    task.percent = candidate.percent;
    task.message = candidate.message;
    break;
  }
}

function finishInstallerProgress(task, {
  ok,
  code,
  message,
  resultMessage,
  restartRequired = false,
} = {}) {
  task.phase = ok ? 'complete' : 'failed';
  if (ok) task.percent = 100;
  task.message = message || (ok ? '部署完成' : '部署未完成');
  task.code = code || (ok ? 'INSTALL_COMPLETED' : 'INSTALL_PROCESS_FAILED');
  task.restartRequired = ok && restartRequired;
  task.resultMessage = resultMessage || task.message;
  task.finishedAt = task.finishedAt || new Date().toISOString();
}

function retainInstallerResult(task) {
  if (!task?.finishedAt || !['complete', 'failed'].includes(task.phase)) return;
  const expiresAt = new Date(Date.now() + (task.resultTtlMs || INSTALL_RESULT_TTL_MS)).toISOString();
  task.expiresAt = expiresAt;
  recentInstallResult = {
    ...installerProgressSnapshot(task),
    active: false,
    recovering: false,
    expiresAt,
  };
  if (!persistInstallResult(recentInstallResult)) warnInstallStatePersistenceFailure();
}

recentInstallResult = readPersistedInstallResult();

function resolveInstallScriptPath() {
  return path.join(PROJECT_ROOT, 'scripts', 'install-plugin.js');
}

function managedInstallDir() {
  const configured = String(process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR || '').trim();
  return configured ? path.resolve(configured) : defaultInstallDir();
}

async function inspectOfflineBundle({
  assetsRoot = path.join(PROJECT_ROOT, 'offline'),
  verifier = verifyOfflineAssetManifest,
} = {}) {
  const manifestPath = path.join(assetsRoot, OFFLINE_MANIFEST_FILENAME);
  const releaseManifest = readReleaseManifest();
  const archivePresent = [
    path.join(assetsRoot, releaseManifest.archiveFile),
    ...bundledArchiveCandidates(PROJECT_ROOT, releaseManifest),
  ].some((candidate) => {
    try { return fs.statSync(candidate).isFile(); } catch (_) { return false; }
  });
  try {
    if (!fs.statSync(manifestPath, { throwIfNoEntry: false })?.isFile()) {
      return {
        available: false,
        verification: 'complete-manifest-sha256',
        reasonCode: archivePresent ? 'manifest-missing' : 'bundle-not-included',
        reason: archivePresent
          ? '检测到单独安装包，但缺少完整离线资源清单。'
          : '当前版本未附带完整离线资源。',
      };
    }
    const result = await verifier({
      assetsRoot,
      sourceRoot: PROJECT_ROOT,
      platform: process.platform,
      arch: process.arch,
    });
    return {
      available: true,
      verification: 'complete-manifest-sha256',
      reasonCode: 'verified',
      reason: '完整离线资源已通过平台、清单与哈希校验。',
      details: result,
    };
  } catch (error) {
    const detail = error?.message || String(error);
    const platformMismatch = /platform mismatch|未定义|not defined/i.test(detail);
    return {
      available: false,
      verification: 'complete-manifest-sha256',
      reasonCode: platformMismatch ? 'platform-mismatch' : 'verification-failed',
      reason: platformMismatch
        ? '离线包与当前设备平台不匹配。'
        : '离线包不完整或校验未通过。',
      verificationDetail: detail,
    };
  }
}

async function acquisitionStatus() {
  const manifest = readReleaseManifest();
  const [offline, progress] = await Promise.all([
    verifiedOfflineBundleStatus(),
    authoritativeInstallerProgress(),
  ]);
  return {
    official: {
      guideUrl: SILLYTAVERN_OFFICIAL_GUIDE_URL,
      launcherUrl: SILLYTAVERN_OFFICIAL_LAUNCHER_URL,
      sourceUrl: manifest.source,
      version: manifest.version,
    },
    managed: {
      available: fs.existsSync(resolveInstallScriptPath()),
      busy: progress.active,
      activeMode: progress.active ? progress.mode : '',
      progress: progress.phase === 'idle' ? null : progress,
      targetDir: managedInstallDir(),
      version: manifest.version,
    },
    offline: {
      ...offline,
      archiveFile: manifest.archiveFile,
    },
  };
}

async function verifiedOfflineBundleStatus({ fresh = false } = {}) {
  const now = Date.now();
  if (!fresh && offlineStatusCache && offlineStatusCache.expiresAtMs > now) {
    return { ...offlineStatusCache.result, cached: true };
  }
  if (offlineVerificationInFlight) return offlineVerificationInFlight;

  const verification = Promise.resolve()
    .then(() => inspectOfflineBundleImpl())
    .then((result) => {
      const checkedAt = new Date().toISOString();
      const value = { ...result, checkedAt, cached: false };
      offlineStatusCache = {
        result: value,
        expiresAtMs: Date.now() + OFFLINE_STATUS_CACHE_TTL_MS,
      };
      return value;
    })
    .finally(() => {
      if (offlineVerificationInFlight === verification) offlineVerificationInFlight = null;
    });
  offlineVerificationInFlight = verification;
  return verification;
}

function appendInstallOutput(current, chunk) {
  const next = `${current}${chunk?.toString?.() || ''}`;
  if (next.length <= INSTALL_OUTPUT_LIMIT) return next;
  return `[较早的安装日志已省略]\n${next.slice(-INSTALL_OUTPUT_LIMIT)}`;
}

function waitForProcessGroupExit(pid, timeoutMs = 1500) {
  if (!pid || process.platform === 'win32') return Promise.resolve(false);
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve) => {
    const inspect = () => {
      try {
        process.kill(-pid, 0);
      } catch (error) {
        if (error?.code === 'ESRCH') return resolve(true);
        if (error?.code !== 'EPERM') return resolve(false);
      }
      if (Date.now() >= deadline) return resolve(false);
      setTimeout(inspect, 50);
    };
    inspect();
  });
}

function stopProbeProcess(child) {
  try { child?.kill?.('SIGKILL'); } catch (_) {}
}

function validateInstallerReadyMessage(message, {
  pid,
  platform = process.platform,
} = {}) {
  const invalid = () => {
    const error = new Error('安装器就绪身份无效，尚未开始写入目标');
    error.code = 'INSTALL_READY_HANDSHAKE_INVALID';
    return error;
  };
  if (!message || message.type !== INSTALLER_READY_MESSAGE_TYPE) throw invalid();
  if (!Number.isSafeInteger(message.pid) || message.pid <= 0 || message.pid !== pid) throw invalid();
  if (typeof message.nonce !== 'string' || !INSTALLER_READY_NONCE_PATTERN.test(message.nonce)) throw invalid();
  const processIdentity = typeof message.processIdentity === 'string' ? message.processIdentity : '';
  if (processIdentity.length < 8 || processIdentity.length > 256 || /[\0\r\n]/.test(processIdentity)) throw invalid();
  const identityMatchesPlatform = platform === 'win32'
    ? /^windows-cim-creation:\d+$/.test(processIdentity)
    : platform === 'linux'
      ? /^linux-proc-start:\d+$/.test(processIdentity)
      : /^posix-ps-lstart:.{8,220}$/.test(processIdentity);
  if (!identityMatchesPlatform) throw invalid();
  return { nonce: message.nonce, processIdentity };
}

async function runTaskkill(child, {
  spawnImpl = spawn,
  timeoutMs = WINDOWS_PROCESS_COMMAND_TIMEOUT_MS,
  expectedIdentity = '',
  processIdentityProbe = captureProcessIdentityAsync,
} = {}) {
  if (expectedIdentity) {
    let actualIdentity = null;
    try {
      actualIdentity = await processIdentityProbe(child.pid, { platform: 'win32' });
    } catch (_) {}
    if (!actualIdentity || actualIdentity !== expectedIdentity) {
      const changed = !!actualIdentity;
      const error = new Error(changed
        ? '安装进程 PID 已被其他进程复用，已拒绝向无关进程发送停止命令'
        : '无法确认安装进程身份，已拒绝发送可能误伤其他进程的停止命令');
      error.code = changed ? 'INSTALL_PROCESS_IDENTITY_CHANGED' : 'INSTALL_PROCESS_IDENTITY_UNAVAILABLE';
      return { confirmed: false, error };
    }
  }
  return new Promise((resolve) => {
    let killer;
    let timer = null;
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };
    try {
      killer = spawnImpl('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } catch (error) {
      finish({ confirmed: false, error });
      return;
    }
    killer.once('error', (error) => finish({ confirmed: false, error }));
    killer.once('close', (code) => finish({
      confirmed: code === 0,
      error: code === 0 ? null : new Error(`taskkill 返回 ${code}`),
    }));
    timer = setTimeout(() => {
      const error = new Error('taskkill 超时，无法确认安装进程树已经退出');
      error.code = 'INSTALL_TASKKILL_TIMEOUT';
      finish({ confirmed: false, error });
      stopProbeProcess(killer);
    }, timeoutMs);
    timer.unref?.();
  });
}

function probeWindowsProcessTreeExit(rootPid, {
  spawnImpl = spawn,
  timeoutMs = WINDOWS_PROCESS_COMMAND_TIMEOUT_MS,
  expectedIdentity = '',
} = {}) {
  const expectedCreation = /^windows-cim-creation:(\d+)$/.exec(String(expectedIdentity || ''))?.[1] || '';
  if (expectedIdentity && !expectedCreation) {
    const error = new Error('Windows 安装进程身份格式无效');
    error.code = 'INSTALL_PROCESS_IDENTITY_INVALID';
    return Promise.resolve({ confirmed: false, error });
  }
  const script = [
    "$ErrorActionPreference = 'Stop'",
    '$rootPid = ' + Number(rootPid),
    `$expectedRootCreation = '${expectedCreation}'`,
    '$all = @(Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, CreationDate)',
    '$rootCreation = ""',
    'foreach ($item in $all) {',
    '  if ([uint32]$item.ProcessId -eq [uint32]$rootPid) {',
    '    $rootCreation = $item.CreationDate.ToUniversalTime().Ticks.ToString()',
    '    break',
    '  }',
    '}',
    '$pending = New-Object System.Collections.Generic.Queue[uint32]',
    '$seen = New-Object System.Collections.Generic.HashSet[uint32]',
    '$pending.Enqueue([uint32]$rootPid)',
    '$found = $false',
    'while ($pending.Count -gt 0) {',
    '  $current = $pending.Dequeue()',
    '  foreach ($item in $all) {',
    '    $id = [uint32]$item.ProcessId',
    '    $parent = [uint32]$item.ParentProcessId',
    '    $sameProcess = $id -eq $current',
    '    if ($sameProcess -and $current -eq [uint32]$rootPid -and $expectedRootCreation.Length -gt 0) {',
    '      $sameProcess = $item.CreationDate.ToUniversalTime().Ticks.ToString() -eq $expectedRootCreation',
    '    }',
    '    $childOfProcess = $parent -eq $current',
    '    if ($childOfProcess -and $current -eq [uint32]$rootPid -and $expectedRootCreation.Length -gt 0) {',
    '      [int64]$childCreation = $item.CreationDate.ToUniversalTime().Ticks',
    '      [int64]$expectedCreationTicks = $expectedRootCreation',
    '      if ($childCreation -lt $expectedCreationTicks) { $childOfProcess = $false }',
    '      if ($rootCreation.Length -gt 0 -and $rootCreation -ne $expectedRootCreation) {',
    '        [int64]$replacementCreationTicks = $rootCreation',
    '        if ($childCreation -ge $replacementCreationTicks) { $childOfProcess = $false }',
    '      }',
    '    }',
    '    if (($sameProcess -or $childOfProcess) -and $seen.Add($id)) {',
    '      $found = $true',
    '      $pending.Enqueue($id)',
    '    }',
    '  }',
    '}',
    'if ($found) { exit 3 }',
    'exit 0',
  ].join('; ');
  return new Promise((resolve) => {
    let probe;
    let settled = false;
    let timer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };
    try {
      probe = spawnImpl('powershell.exe', [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        script,
      ], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } catch (error) {
      finish({ confirmed: false, error });
      return;
    }
    probe.once('error', (error) => finish({ confirmed: false, error }));
    probe.once('close', (code) => {
      if (code === 0) finish({ confirmed: true, error: null });
      else if (code === 3) finish({ confirmed: false, error: null });
      else finish({ confirmed: false, error: new Error(`PowerShell 进程树探测返回 ${code}`) });
    });
    timer = setTimeout(() => {
      const error = new Error('PowerShell 进程树探测超时');
      error.code = 'INSTALL_PROCESS_PROBE_TIMEOUT';
      finish({ confirmed: false, error });
      stopProbeProcess(probe);
    }, timeoutMs);
    timer.unref?.();
  });
}

async function probeInstallerTreeExit(pid, {
  platform = process.platform,
  spawnImpl = spawn,
  processIdentity = '',
} = {}) {
  if (platform === 'win32') {
    if (!processIdentity) {
      const error = new Error('无法确认 Windows 安装进程出生身份，恢复锁保持关闭');
      error.code = 'INSTALL_PROCESS_IDENTITY_UNAVAILABLE';
      return { confirmed: false, error };
    }
    return probeWindowsProcessTreeExit(pid, { spawnImpl, expectedIdentity: processIdentity });
  }
  const confirmed = await waitForProcessGroupExit(pid, 0);
  return {
    confirmed,
    error: confirmed ? null : new Error(`PID ${pid} 的安装进程树仍在运行`),
  };
}

async function terminateInstallerTree(child, {
  platform = process.platform,
  spawnImpl = spawn,
  processIdentity = '',
  processIdentityProbe = captureProcessIdentityAsync,
} = {}) {
  if (!child) return { confirmed: false, error: new Error('安装器进程不存在') };
  if (platform === 'win32' && child.pid) {
    if (!processIdentity) {
      const error = new Error('无法确认 Windows 安装进程出生身份，已拒绝发送停止命令');
      error.code = 'INSTALL_PROCESS_IDENTITY_UNAVAILABLE';
      return { confirmed: false, error };
    }
    return runTaskkill(child, {
      spawnImpl,
      expectedIdentity: processIdentity,
      processIdentityProbe,
    });
  }

  if (!child.pid) {
    try { child.kill('SIGTERM'); } catch (_) {}
    return { confirmed: false, error: new Error('安装器缺少 PID，无法确认进程树已经退出') };
  }

  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch (error) {
    if (error?.code === 'ESRCH') return { confirmed: true, error: null };
  }
  if (await waitForProcessGroupExit(child.pid)) return { confirmed: true, error: null };

  try {
    process.kill(-child.pid, 'SIGKILL');
  } catch (error) {
    if (error?.code === 'ESRCH') return { confirmed: true, error: null };
  }
  const confirmed = await waitForProcessGroupExit(child.pid, 3000);
  return {
    confirmed,
    error: confirmed ? null : new Error(`PID ${child.pid} 的安装进程树未能确认退出`),
  };
}

function runInstaller(res, {
  args,
  installDir,
  mode,
  timeoutMs = INSTALL_TIMEOUT_MS,
  resultTtlMs = INSTALL_RESULT_TTL_MS,
  successMessage = '酒馆与桥接插件已准备完成。',
  restartRequired = false,
  envOverrides = {},
  platform = process.platform,
  spawnImpl = spawn,
  processTreeProbe = probeInstallerTreeExit,
  processIdentityProbe = captureProcessIdentityAsync,
  readyTimeoutMs = INSTALLER_READY_PARENT_TIMEOUT_MS,
}) {
  if (activeInstall) {
    return sendInstallAlreadyRunning(res);
  }
  recentInstallResult = null;
  removePersistedInstallResult();

  const childEnv = { ...process.env, CI: '1' };
  for (const [key, value] of Object.entries(envOverrides)) {
    if (value === null || value === undefined) delete childEnv[key];
    else childEnv[key] = String(value);
  }
  const child = spawnImpl(process.execPath, args, {
    cwd: PROJECT_ROOT,
    env: childEnv,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    detached: platform !== 'win32',
  });
  const startedAt = new Date().toISOString();
  const task = {
    child,
    taskId: `install-${Date.now()}-${++installTaskSequence}`,
    mode,
    startedAt,
    resultTtlMs,
    phase: 'preflight',
    percent: 8,
    message: mode === 'offline' ? '正在核对离线安装包' : '正在检查本机环境',
    ackPending: false,
    handshakeReady: false,
    processIdentity: '',
    progressDecoders: {
      stdout: new StringDecoder('utf8'),
      stderr: new StringDecoder('utf8'),
    },
    progressTails: { stdout: '', stderr: '' },
  };
  activeInstall = task;
  let stdout = '';
  let stderr = '';
  let responseSent = false;
  let childClosed = false;
  let childCloseCode = null;
  let childCloseSignal = null;
  let terminationFinished = false;
  let terminationConfirmed = false;
  let terminationPromise = null;
  let recoveryProbeTimer = null;
  let readyTimer = null;
  let installTimer = null;
  let onInstallerMessage = null;
  const captureOutput = (stream, chunk) => {
    const decoded = Buffer.isBuffer(chunk)
      ? task.progressDecoders[stream].write(chunk)
      : String(chunk || '');
    if (stream === 'stdout') stdout = appendInstallOutput(stdout, decoded);
    else stderr = appendInstallOutput(stderr, decoded);
    advanceInstallerProgress(task, decoded, stream);
  };
  child.stdout.on('data', (chunk) => captureOutput('stdout', chunk));
  child.stderr.on('data', (chunk) => captureOutput('stderr', chunk));

  const respond = (status, payload) => {
    if (responseSent) return;
    responseSent = true;
    if (installTimer) clearTimeout(installTimer);
    res.status(status).json(payload);
  };
  const releaseActiveInstall = () => {
    if (recoveryProbeTimer) clearTimeout(recoveryProbeTimer);
    if (readyTimer) clearTimeout(readyTimer);
    if (onInstallerMessage) child.removeListener?.('message', onInstallerMessage);
    if (activeInstall?.child === child) {
      activeInstall = null;
      retainInstallerResult(task);
    }
  };
  const releaseWhenSafe = () => {
    if (!childClosed) return;
    if (activeInstall?.child !== child) return;
    if (!task.handshakeReady) {
      releaseActiveInstall();
      return;
    }
    if (activeInstall.recovering && (!terminationFinished || !terminationConfirmed)) return;
    releaseActiveInstall();
  };
  const scheduleRecoveryProbe = () => {
    if (!child.pid || recoveryProbeTimer || terminationConfirmed) return;
    recoveryProbeTimer = setTimeout(async () => {
      recoveryProbeTimer = null;
      if (activeInstall?.child !== child || terminationConfirmed) return;
      const result = await processTreeProbe(child.pid, {
        platform,
        spawnImpl,
        processIdentity: task.processIdentity,
      });
      if (result.confirmed) {
        terminationFinished = true;
        terminationConfirmed = true;
        activeInstall.terminationConfirmed = true;
        activeInstall.terminationError = '';
        releaseWhenSafe();
      } else {
        activeInstall.terminationError = result.error?.message || '安装进程树仍在运行';
        scheduleRecoveryProbe();
      }
    }, 1000);
    recoveryProbeTimer.unref?.();
  };
  const beginTermination = () => {
    if (terminationPromise) return terminationPromise;
    if (activeInstall?.child === child) activeInstall.recovering = true;
    terminationPromise = Promise.resolve()
      .then(() => terminateInstallerTree(child, {
        platform,
        spawnImpl,
        processIdentity: task.processIdentity,
        processIdentityProbe,
      }))
      .then((result) => {
      terminationFinished = true;
      terminationConfirmed = !!result.confirmed;
      if (activeInstall?.child === child) {
        activeInstall.terminationConfirmed = terminationConfirmed;
        activeInstall.terminationError = result.error?.message || '';
      }
      releaseWhenSafe();
      if (!terminationConfirmed) scheduleRecoveryProbe();
      return result;
      });
    return terminationPromise;
  };
  const stopBeforeHandshake = () => {
    if (task.handshakeReady) return false;
    task.recovering = true;
    try {
      child.kill?.();
    } catch (error) {
      task.terminationError = error?.message || String(error);
    }
    return true;
  };
  const failReadyHandshake = ({
    code,
    message,
    status = 500,
  }) => {
    if (task.handshakeReady || task.finishedAt) return;
    task.ackPending = false;
    if (readyTimer) clearTimeout(readyTimer);
    finishInstallerProgress(task, {
      ok: false,
      code,
      message: '安装器未通过就绪确认',
      resultMessage: message,
    });
    stopBeforeHandshake();
    respond(status, {
      ok: false,
      code,
      message,
      stdout,
      stderr,
      installDir,
      mode,
      progress: installerProgressSnapshot(task),
    });
    releaseWhenSafe();
  };
  const completeChildClose = () => {
    if (!childClosed || task.ackPending) return;
    if (!task.handshakeReady) {
      if (!task.finishedAt) {
        finishInstallerProgress(task, {
          ok: false,
          code: 'INSTALL_READY_HANDSHAKE_MISSING',
          message: '安装器未通过就绪确认',
          resultMessage: '安装器在就绪确认前退出，未开始写入目标。',
        });
      }
      releaseWhenSafe();
      respond(500, {
        ok: false,
        code: task.code,
        exitCode: childCloseCode ?? -1,
        signal: childCloseSignal || null,
        stdout: stdout.trim(),
        stderr: stderr.trim(),
        installDir,
        mode,
        restartRequired: false,
        progress: installerProgressSnapshot(task),
        message: task.resultMessage,
      });
      return;
    }
    if (responseSent) {
      releaseWhenSafe();
      return;
    }
    const ok = childCloseCode === 0;
    const detail = stderr.trim().split('\n').filter(Boolean).slice(-3).join('\n')
      || stdout.trim().split('\n').filter(Boolean).slice(-3).join('\n');
    finishInstallerProgress(task, {
      ok,
      code: ok ? 'INSTALL_COMPLETED' : 'INSTALL_PROCESS_FAILED',
      message: ok
        ? (restartRequired ? '部署完成，等待酒馆重启' : '部署完成')
        : '部署未完成',
      resultMessage: ok ? successMessage : (detail || '安装脚本返回失败。'),
      restartRequired,
    });
    releaseWhenSafe();
    respond(ok ? 200 : 500, {
      ok,
      code: task.code,
      exitCode: childCloseCode ?? -1,
      signal: childCloseSignal || null,
      stdout: stdout.trim(),
      stderr: stderr.trim(),
      installDir,
      mode,
      restartRequired: task.restartRequired,
      progress: installerProgressSnapshot(task),
      message: task.resultMessage,
    });
  };
  onInstallerMessage = (message) => {
    if (message?.type !== INSTALLER_READY_MESSAGE_TYPE
      || task.ackPending
      || task.handshakeReady
      || task.finishedAt) return;
    let ready;
    try {
      ready = validateInstallerReadyMessage(message, { pid: child.pid, platform });
    } catch (error) {
      failReadyHandshake({ code: error.code, message: error.message });
      return;
    }
    if (typeof child.send !== 'function') {
      failReadyHandshake({
        code: 'INSTALL_READY_CHANNEL_UNAVAILABLE',
        message: '安装器 IPC 确认通道不可用，尚未开始写入目标。',
      });
      return;
    }
    task.ackPending = true;
    try {
      child.send({ type: INSTALLER_READY_ACK_TYPE, nonce: ready.nonce }, (error) => {
        if (task.finishedAt || activeInstall?.child !== child) return;
        task.ackPending = false;
        if (error) {
          failReadyHandshake({
            code: 'INSTALL_READY_CHANNEL_CLOSED',
            message: '安装器 IPC 确认未能送达，尚未开始写入目标。',
          });
          return;
        }
        task.processIdentity = ready.processIdentity;
        task.handshakeReady = true;
        if (readyTimer) clearTimeout(readyTimer);
        completeChildClose();
      });
    } catch (_) {
      task.ackPending = false;
      failReadyHandshake({
        code: 'INSTALL_READY_CHANNEL_CLOSED',
        message: '安装器 IPC 确认通道已断开，尚未开始写入目标。',
      });
      return;
    }
  };
  child.on('message', onInstallerMessage);
  readyTimer = setTimeout(() => {
    failReadyHandshake({
      code: 'INSTALL_READY_HANDSHAKE_TIMEOUT',
      message: '安装器就绪确认超时，尚未开始写入目标。',
      status: 504,
    });
  }, readyTimeoutMs);
  readyTimer.unref?.();

  installTimer = setTimeout(() => {
    if (!task.handshakeReady) {
      failReadyHandshake({
        code: 'INSTALL_READY_HANDSHAKE_TIMEOUT',
        message: '安装器就绪确认超时，尚未开始写入目标。',
        status: 504,
      });
      return;
    }
    finishInstallerProgress(task, {
      ok: false,
      code: 'INSTALL_TIMEOUT',
      message: '安装超时，正在安全结束任务',
      resultMessage: '安装等待超时，已尝试停止任务。请先重新检查安装状态；确认恢复前不要重复启动安装。',
    });
    beginTermination();
    respond(504, {
      ok: false,
      code: 'INSTALL_TIMEOUT',
      message: '安装等待超时，已尝试停止任务。请先重新检查安装状态；确认恢复前不要重复启动安装。',
      stdout,
      stderr,
      installDir,
      mode,
      progress: installerProgressSnapshot(task),
    });
  }, timeoutMs);
  child.on('error', (error) => {
    if (task.finishedAt && responseSent) return;
    task.ackPending = false;
    finishInstallerProgress(task, {
      ok: false,
      code: 'INSTALL_SPAWN_FAILED',
      message: '安装任务未能启动',
      resultMessage: error?.message || String(error),
    });
    if (!task.handshakeReady) {
      stopBeforeHandshake();
      if (!child.pid) releaseActiveInstall();
    } else if (child.pid) beginTermination();
    else releaseActiveInstall();
    respond(500, {
      ok: false,
      code: 'INSTALL_SPAWN_FAILED',
      message: error?.message || String(error),
      stdout,
      stderr,
      installDir,
      mode,
      progress: installerProgressSnapshot(task),
    });
    completeChildClose();
  });
  child.on('close', (code, signal) => {
    childClosed = true;
    childCloseCode = code;
    childCloseSignal = signal;
    completeChildClose();
  });
  return undefined;
}

function uniqueDirCandidates(items) {
  const seen = new Set();
  return items
    .map((item) => ({
      ...item,
      dir: String(item?.dir || '').trim(),
    }))
    .filter((item) => item.dir)
    .map((item) => {
      let resolved = item.dir;
      try { resolved = path.resolve(item.dir); } catch (_) {}
      return { ...item, dir: resolved };
    })
    .filter((item) => {
      const key = item.dir.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

function listSillyTavernDirs(explicitDir = '') {
  const home = os.homedir();
  return uniqueDirCandidates([
    { dir: explicitDir, source: 'request', explicit: true },
    { dir: process.env.SILLYTAVERN_DIR, source: 'SILLYTAVERN_DIR', explicit: true },
    { dir: process.env.ST_DIR, source: 'ST_DIR', explicit: true },
    { dir: path.join(home, 'SillyTavern-release'), source: 'home' },
    { dir: path.join(home, 'SillyTavern'), source: 'home' },
    { dir: path.join(home, 'Documents', 'SillyTavern-release'), source: 'documents' },
    { dir: path.join(home, 'Documents', 'SillyTavern'), source: 'documents' },
    { dir: path.join(home, 'Desktop', 'SillyTavern-release'), source: 'desktop' },
    { dir: path.join(home, 'Desktop', 'SillyTavern'), source: 'desktop' },
    { dir: path.join(home, 'Applications', 'SillyTavern'), source: 'applications' },
  ]);
}

function inspectSillyTavernDir(candidate = {}) {
  const dir = String(candidate?.dir || candidate || '').trim();
  if (!dir) {
    return {
      dir: '',
      source: candidate?.source || '',
      explicit: !!candidate?.explicit,
      exists: false,
      valid: false,
      reason: 'empty',
      markers: { defaultConfig: false, rootConfig: false, publicDir: false },
    };
  }

  let exists = false;
  let defaultConfig = false;
  let rootConfig = false;
  let publicDir = false;
  try {
    exists = fs.existsSync(dir);
    defaultConfig = exists && fs.existsSync(path.join(dir, 'default', 'config.yaml'));
    rootConfig = exists && fs.existsSync(path.join(dir, 'config.yaml'));
    publicDir = exists && fs.existsSync(path.join(dir, 'public'));
  } catch (_) {
    exists = false;
  }

  const valid = !!(defaultConfig || (rootConfig && publicDir));
  return {
    dir,
    source: candidate?.source || '',
    explicit: !!candidate?.explicit,
    exists,
    valid,
    reason: valid ? 'valid' : (exists ? 'missing-sillytavern-config' : 'not-found'),
    markers: { defaultConfig, rootConfig, publicDir },
  };
}

function resolveSillyTavernDirInfo(explicitDir = '') {
  const candidates = listSillyTavernDirs(explicitDir).map(inspectSillyTavernDir);
  const explicit = candidates.find((candidate) => candidate.explicit);
  if (explicit && !explicit.valid) {
    return { ...explicit, candidates };
  }

  const valid = candidates.find((candidate) => candidate.valid);
  if (valid) return { ...valid, candidates };

  const existing = candidates.find((candidate) => candidate.exists);
  if (existing) return { ...existing, candidates };
  return {
    dir: '',
    source: '',
    explicit: false,
    exists: false,
    valid: false,
    reason: 'not-found',
    markers: { defaultConfig: false, rootConfig: false, publicDir: false },
    candidates,
  };
}

function resolveSillyTavernDir() {
  const info = resolveSillyTavernDirInfo();
  return info.valid ? info.dir : '';
}

function resolvePluginPaths(stDir) {
  if (!stDir) return { serverDir: '', uiDir: '', legacyUiDir: '' };
  return {
    serverDir: path.join(stDir, 'plugins', PLUGIN_ID),
    uiDir: path.join(stDir, 'public', 'scripts', 'extensions', 'third-party', PLUGIN_ID),
    legacyUiDir: path.join(stDir, 'public', 'extensions', 'third-party', PLUGIN_ID),
  };
}

function detectPluginFiles(stDir) {
  const pluginPaths = resolvePluginPaths(stDir);
  const uiEntry = path.join(pluginPaths.uiDir, 'extension.js');
  const legacyUiEntry = path.join(pluginPaths.legacyUiDir, 'extension.js');
  const dependencyReady = !!(pluginPaths.serverDir && REQUIRED_PLUGIN_DEPS.every((dependency) => {
    try { return fs.existsSync(path.join(pluginPaths.serverDir, 'node_modules', dependency, 'package.json')); } catch (_) { return false; }
  }));
  return {
    server: !!(pluginPaths.serverDir && fs.existsSync(path.join(pluginPaths.serverDir, 'index.js'))),
    ui: !!((pluginPaths.uiDir && fs.existsSync(uiEntry)) || (pluginPaths.legacyUiDir && fs.existsSync(legacyUiEntry))),
    dependencies: dependencyReady,
    paths: pluginPaths,
  };
}

function checkPortListening(port) {
  return new Promise((resolve) => {
    const cmd = process.platform === 'darwin' || process.platform === 'linux'
      ? `lsof -nP -iTCP:${port} -sTCP:LISTEN`
      : `netstat -ano | findstr :${port}`;
    exec(cmd, { timeout: 1500 }, (error, stdout) => {
      resolve(!error && typeof stdout === 'string' && stdout.trim().length > 0);
    });
  });
}

async function fetchWithTimeout(url, init = {}, timeoutMs = SILLYTAVERN_PROBE_TIMEOUT_MS) {
  if (typeof fetch !== 'function') {
    const error = new Error('当前 Node.js 运行时不支持 fetch，无法验证 SillyTavern。');
    error.code = 'FETCH_UNAVAILABLE';
    throw error;
  }
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      ...init,
      signal: controller?.signal || init.signal,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseJsonText(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch (_) { return null; }
}

function responseHeader(response, name) {
  try { return String(response?.headers?.get?.(name) || ''); } catch (_) { return ''; }
}

async function probeSillyTavernOrigin(origin) {
  const csrfUrl = `${origin}/csrf-token`;
  try {
    const response = await fetchWithTimeout(csrfUrl, {
      headers: { Accept: 'application/json' },
    });
    const text = await response.text().catch(() => '');
    const data = parseJsonText(text);
    const token = String(data?.token || '').trim();
    if (response.ok && token) {
      return { isSillyTavern: true, reason: 'csrf-token', detail: 'SillyTavern CSRF token matched' };
    }

    const contentType = responseHeader(response, 'content-type').toLowerCase();
    return {
      isSillyTavern: false,
      reason: response.ok
        ? (contentType.includes('application/json') ? 'csrf-token-missing' : 'csrf-token-invalid')
        : `csrf-http-${response.status || 0}`,
      status: response.status || 0,
    };
  } catch (error) {
    const reason = error?.name === 'AbortError' ? 'csrf-timeout' : (error?.code || 'csrf-unreachable');
    return { isSillyTavern: false, reason, detail: error?.message || String(error) };
  }
}

async function detectSillyTavernRuntime() {
  const candidates = await Promise.all(SILLYTAVERN_DEFAULT_PORTS.map(async (port) => {
    const origin = `http://127.0.0.1:${port}`;
    const portListening = await checkPortListening(port);
    if (!portListening) {
      return { port, origin, portListening: false, isSillyTavern: false, reason: 'not-listening' };
    }
    const probe = await probeSillyTavernOrigin(origin);
    return { port, origin, portListening: true, ...probe };
  }));
  const active = candidates.find((candidate) => candidate.isSillyTavern);
  const portConflict = candidates.some((candidate) => candidate.portListening && !candidate.isSillyTavern);
  const blockedByOtherService = !active && portConflict;
  return {
    running: !!active,
    port: active?.port || null,
    url: active?.origin || '',
    blockedByOtherService,
    portConflict,
    candidates,
  };
}

function openInBrowser(url) {
  if (!url) return false;
  let command;
  let args;
  if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else if (process.platform === 'win32') {
    command = 'cmd';
    args = ['/c', 'start', '', url];
  } else {
    command = 'xdg-open';
    args = [url];
  }
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    child.unref();
    return true;
  } catch (_) {
    return false;
  }
}

// 机型档位：当前机器识别结果 + 可手动选择的全部档位。
// 用户可能在为另一台机器准备安装，所以既给推荐也给完整列表。
router.get('/machine-profiles', (req, res) => {
  try {
    return res.json({ ok: true, ...listMachineProfiles() });
  } catch (error) {
    return sendError(res, 'MACHINE_PROFILES_FAILED', error?.message || String(error), 500);
  }
});

router.get('/sillytavern/status', async (req, res) => {
  try {
    const [status, acquisition] = await Promise.all([
      detectSillyTavernRuntime(),
      acquisitionStatus(),
    ]);
    const installDirInfo = resolveSillyTavernDirInfo();
    const installScriptPath = resolveInstallScriptPath();
    res.json({
      ok: true,
      reachable: status.running,
      port: status.port,
      url: status.url,
      blockedByOtherService: status.blockedByOtherService,
      runtime: status,
      installDir: installDirInfo.dir,
      installDirValid: installDirInfo.valid,
      installDirReason: installDirInfo.reason,
      installDirCandidates: installDirInfo.candidates,
      installScript: {
        exists: fs.existsSync(installScriptPath),
        path: installScriptPath,
      },
      pluginFiles: installDirInfo.valid ? detectPluginFiles(installDirInfo.dir) : detectPluginFiles(''),
      acquisition,
      platform: process.platform,
      arch: process.arch,
      preferredPort: SILLYTAVERN_PREFERRED_PORT,
    });
  } catch (error) {
    sendError(res, 'INSTALL_STATUS_FAILED', error?.message || String(error), 500);
  }
});

router.get('/sillytavern/progress', async (req, res) => {
  try {
    res.json({ ok: true, ...await authoritativeInstallerProgress() });
  } catch (error) {
    sendError(res, error?.code || 'INSTALL_PROGRESS_FAILED', error?.message || '无法读取安装状态。', error?.status || 500);
  }
});

router.post('/sillytavern/provision', async (req, res) => {
  try {
    const mode = String(req.body?.mode || 'managed').trim().toLowerCase();
    if (!['managed', 'offline'].includes(mode)) {
      return sendError(res, 'INSTALL_MODE_INVALID', '请选择自动准备或离线安装。', 400);
    }
    // 机型档位：缺省用检测值；显式传入时必须在白名单内（该值会参与拼接离线资源路径）。
    let machineProfile;
    try {
      machineProfile = resolveRequestedProfile(req.body?.profileKey);
    } catch (error) {
      return sendError(res, error?.code || 'MACHINE_PROFILE_INVALID', error?.message || String(error), error?.status || 400);
    }
    const initialConflict = await installConflictProgress({ fresh: true });
    if (initialConflict) return sendInstallAlreadyRunning(res, initialConflict);

    if (!fs.existsSync(resolveInstallScriptPath())) {
      return sendError(res, 'INSTALL_SCRIPT_MISSING', '本地安装组件缺失，无法继续。', 500);
    }
    if (mode === 'offline') {
      const offline = await verifiedOfflineBundleStatus({ fresh: true });
      if (!offline.available) {
        return sendError(
          res,
          'OFFLINE_BUNDLE_UNAVAILABLE',
          `${offline.reason || '当前版本未附带完整离线包。'} 请改用自动准备或官方安装。`,
          412,
        );
      }
      const verifiedConflict = await installConflictProgress({ fresh: true });
      if (verifiedConflict) return sendInstallAlreadyRunning(res, verifiedConflict);
    }

    const configuredTarget = String(process.env.ST_IOT_SILLYTAVERN_INSTALL_DIR || '').trim();
    const installDirInfo = configuredTarget
      ? inspectSillyTavernDir({ dir: configuredTarget, source: 'managed-target', explicit: true })
      : resolveSillyTavernDirInfo();
    const targetDir = installDirInfo.valid ? installDirInfo.dir : managedInstallDir();
    const args = [resolveInstallScriptPath()];
    if (installDirInfo.valid) args.push('--sillytavern-dir', targetDir);
    else args.push('--install-sillytavern-dir', targetDir);
    args.push('--no-tty', '--skip-control-panel', '--sillytavern-port', String(SILLYTAVERN_PREFERRED_PORT));
    if (installDirInfo.valid) args.push('--no-start-sillytavern');
    if (mode === 'offline') args.push('--require-offline');
    // 把机型档位透传给安装器。
    // 注意：安装器目前用 process.argv.includes() 查标志，尚未消费这个参数——
    // 在线安装本来就按当前机器实际环境装依赖，所以此刻它只影响离线包选档
    // （第二步接入）。在线路径下传与不传行为一致。
    args.push('--machine-profile', machineProfile.key);

    return runInstaller(res, {
      args,
      installDir: targetDir,
      mode,
      timeoutMs: MANAGED_INSTALL_TIMEOUT_MS,
      restartRequired: installDirInfo.valid,
      successMessage: installDirInfo.valid
        ? '酒馆与插件已更新；请重启酒馆以加载本次更新。'
        : '酒馆与桥接插件已准备完成。',
      envOverrides: installDirInfo.valid
        ? { SILLYTAVERN_DIR: targetDir, ST_DIR: null }
        : { SILLYTAVERN_DIR: null, ST_DIR: null },
    });
  } catch (error) {
    return sendError(res, error?.code || 'SILLYTAVERN_PROVISION_FAILED', error?.message || String(error), error?.status || 500);
  }
});

// 从酒馆自己的 config.yaml 读端口。不能假定 8001——用户可能按酒馆默认装成 8000，
// 也可能自己改成任意值；写死端口会让探测和启动都打偏，表现为「装好了却说未启动」。
// 只做最小解析（顶层 `port: <数字>`），不引 YAML 依赖：这里只需要一个整数，
// 解析不出来就交回调用方走默认候选，不猜。
function readSillyTavernConfiguredPort(stDir) {
  if (!stDir) return null;
  for (const relative of [['config.yaml'], ['default', 'config.yaml']]) {
    const file = path.join(stDir, ...relative);
    let text = '';
    try {
      if (!fs.existsSync(file)) continue;
      text = fs.readFileSync(file, 'utf8');
    } catch (_) { continue; }
    // 顶层键必须顶格，避免匹配到嵌套块里的同名键。
    const match = text.match(/^port:[ \t]*([0-9]{2,5})[ \t]*(?:#.*)?$/m);
    if (!match) continue;
    const port = Number(match[1]);
    if (Number.isInteger(port) && port > 0 && port <= 65535) return port;
  }
  return null;
}

// 该机器上要探测哪些端口：酒馆配置里的端口优先，再补内置候选。
function sillyTavernPortCandidates(stDir) {
  const configured = readSillyTavernConfiguredPort(stDir);
  const ordered = configured ? [configured, ...SILLYTAVERN_DEFAULT_PORTS] : [...SILLYTAVERN_DEFAULT_PORTS];
  return [...new Set(ordered)];
}

// 在后台拉起酒馆并等它真正就绪。
// 小白点按钮的路径必须端到端可用：不能只打开安装目录再让他自己想办法启动。
// 复用安装器的判定语义——端口被别的网站占用要明确报错而不是硬上，
// 启动后必须确认「确实是酒馆」且「桥接插件已加载」，否则算失败并回收进程。
async function launchSillyTavern(stDir, port, timeoutMs = 60000) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: stDir,
    detached: true,
    stdio: 'ignore',
    env: process.env,
  });
  child.unref();

  // 记录 PID，便于后续排查与回收；写不进去不影响启动本身。
  try {
    const stateDir = path.join(stDir, '.st-iot-bridge');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'sillytavern.pid'), `${child.pid}\n`, 'utf8');
  } catch (_) { /* PID 记录失败不阻断 */ }

  const origin = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + timeoutMs;
  let lastReason = 'startup-timeout';
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    if (!(await checkPortListening(port))) continue;
    const probe = await probeSillyTavernOrigin(origin);
    if (!probe.isSillyTavern) {
      lastReason = probe.reason || 'not-sillytavern';
      continue;
    }
    // 端口是酒馆了，再确认服务端插件已加载——插件没加载时桥接依然不可达，
    // 此时报成功会把用户推回同一个死循环。
    const pluginOk = await probeBridgePlugin(origin);
    if (pluginOk.ok) {
      return { ok: true, pid: child.pid, port, url: origin };
    }
    lastReason = 'plugin-not-loaded';
  }
  return { ok: false, reason: lastReason, pid: child.pid, port };
}

// 桥接插件是否已在该 origin 上加载。
async function probeBridgePlugin(origin) {
  try {
    const response = await fetchWithTimeout(`${origin}/api/plugins/${PLUGIN_ID}/status`, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return { ok: false, status: response.status || 0 };
    const data = parseJsonText(await response.text().catch(() => ''));
    return { ok: !!data, status: response.status || 200 };
  } catch (error) {
    return { ok: false, reason: error?.code || 'unreachable' };
  }
}

router.post('/sillytavern/open', async (req, res) => {
  try {
    const status = await detectSillyTavernRuntime();
    if (status.running) {
      openInBrowser(status.url);
      return res.json({
        ok: true,
        reachable: true,
        url: status.url,
        port: status.port,
        blockedByOtherService: false,
        portConflict: status.portConflict,
        action: 'opened',
        runtime: status,
      });
    }
    const installDirInfo = resolveSillyTavernDirInfo();

    // 没找到有效安装目录：这是唯一必须请用户介入的情况（还没装酒馆，
    // 或装在了非常规路径）。给出可操作出路，不留「请先启动」这种死胡同。
    if (!installDirInfo.valid) {
      return res.json({
        ok: true,
        reachable: false,
        url: '',
        installDir: installDirInfo.dir,
        installDirValid: false,
        installDirReason: installDirInfo.reason,
        installDirCandidates: installDirInfo.candidates,
        blockedByOtherService: status.blockedByOtherService,
        runtime: status,
        action: 'need-install',
        notice: '没有找到酒馆。可以点「一键安装酒馆」自动装好，或者如果你已经装过，请指定它所在的文件夹。',
      });
    }

    // 决定要在哪个端口启动：优先用酒馆自己 config.yaml 里配的端口。
    const port = sillyTavernPortCandidates(installDirInfo.dir)[0];

    // 只有「目标端口」被别的程序占用才算阻断。
    // 注意不能用 status.blockedByOtherService——那表示任意候选端口上有别的网站，
    // 常见情况是 8000 跑着别的服务而酒馆配在 8001，此时启动路径完全通畅，
    // 拿它当全局阻断会把能启动的机器也拒掉。
    const targetOccupant = (status.candidates || []).find((candidate) => candidate.port === port);
    const targetBlocked = !!targetOccupant?.portListening && targetOccupant?.isSillyTavern === false;
    if (targetBlocked) {
      return res.json({
        ok: true,
        reachable: false,
        url: '',
        installDir: installDirInfo.dir,
        installDirValid: true,
        blockedByOtherService: true,
        port,
        runtime: status,
        action: 'port-conflict',
        notice: `酒馆要用的 ${port} 端口被电脑上另一个程序占用了。请关掉那个程序后再点一次，或在酒馆的 config.yaml 里换一个端口。`,
      });
    }

    // 目标端口可用——直接替用户启动，不再要求他自己去开。
    // 超时可通过环境变量收窄，供测试与低配机器调整；默认 60 秒覆盖首次启动装依赖。
    const launchTimeoutMs = Math.max(3000, Number(process.env.ST_IOT_TAVERN_START_TIMEOUT_MS) || 60000);
    const launched = await launchSillyTavern(installDirInfo.dir, port, launchTimeoutMs);
    if (launched.ok) {
      openInBrowser(launched.url);
      return res.json({
        ok: true,
        reachable: true,
        url: launched.url,
        port: launched.port,
        blockedByOtherService: false,
        action: 'started',
        notice: '酒馆已经启动好了，正在打开。',
      });
    }

    // 启动失败按原因分开说，每种都给下一步，避免又变成一句「请启动酒馆」。
    const reasonNotice = {
      'plugin-not-loaded': '酒馆启动了，但设备插件还没加载。请点「重新部署」把插件装好，然后再启动一次。',
      'startup-timeout': '酒馆启动超时了。可能是第一次启动要装依赖，请稍等一会儿再点一次；如果一直不行，看下面的诊断报告。',
    }[launched.reason] || `酒馆没能启动成功（${launched.reason}）。请点下方「导出诊断报告」，把文件发给维护者。`;

    return res.json({
      ok: true,
      reachable: false,
      url: '',
      installDir: installDirInfo.dir,
      installDirValid: true,
      port: launched.port,
      launchReason: launched.reason,
      runtime: status,
      action: 'start-failed',
      notice: reasonNotice,
    });
  } catch (error) {
    sendError(res, 'SILLYTAVERN_OPEN_FAILED', error?.message || String(error), 500);
  }
});

router.post('/install-plugin', async (req, res) => {
  try {
    const conflict = await installConflictProgress({ fresh: true });
    if (conflict) return sendInstallAlreadyRunning(res, conflict);
    const requestedDir = (typeof req.body?.sillytavernDir === 'string' && req.body.sillytavernDir.trim())
      ? req.body.sillytavernDir.trim()
      : '';
    const installDirInfo = resolveSillyTavernDirInfo(requestedDir);
    if (!installDirInfo.valid) {
      const message = installDirInfo.dir
        ? `目录不是有效的 SillyTavern 安装目录：${installDirInfo.dir}`
        : '未检测到 SillyTavern 安装目录，请先在 SillyTavern 官网下载安装。';
      const error = new Error(message);
      error.code = installDirInfo.dir ? 'SILLYTAVERN_DIR_INVALID' : 'SILLYTAVERN_NOT_FOUND';
      error.status = 412;
      throw error;
    }
    const stDir = installDirInfo.dir;
    const scriptPath = resolveInstallScriptPath();
    if (!fs.existsSync(scriptPath)) {
      const error = new Error(`未找到安装脚本：${scriptPath}`);
      error.code = 'INSTALL_SCRIPT_MISSING';
      error.status = 500;
      throw error;
    }
    const scriptArgs = [
      scriptPath,
      '--sillytavern-dir', stDir,
      '--no-tty',
      '--skip-control-panel',
      '--sillytavern-port', String(SILLYTAVERN_PREFERRED_PORT),
    ];
    scriptArgs.push('--no-start-sillytavern');
    return runInstaller(res, {
      args: scriptArgs,
      installDir: stDir,
      mode: 'managed',
      restartRequired: true,
      successMessage: '酒馆插件与依赖已部署；请启动或重启酒馆以加载本次更新。',
      envOverrides: { SILLYTAVERN_DIR: stDir },
    });
  } catch (error) {
    return sendError(res, error?.code || 'INSTALL_PLUGIN_FAILED', error?.message || String(error), error?.status || 500);
  }
});

router.__test = {
  INSTALLER_READY_ACK_TYPE,
  INSTALLER_READY_MESSAGE_TYPE,
  inspectGlobalInstallActivity,
  inspectOfflineBundle,
  installerProgressSnapshot,
  normalizePersistedInstallResult,
  probeWindowsProcessTreeExit,
  readPersistedInstallResult,
  runTaskkill,
  runInstaller,
  validateInstallerReadyMessage,
  resetState() {
    activeInstall = null;
    recentInstallResult = null;
    removePersistedInstallResult();
    inspectOfflineBundleImpl = inspectOfflineBundle;
    offlineVerificationInFlight = null;
    offlineStatusCache = null;
    inspectGlobalInstallActivityImpl = inspectGlobalInstallerActivity;
    externalInstallInspectionInFlight = null;
    externalInstallStatusCache = null;
    externalInstallCacheSequence = ++externalInstallInspectionSequence;
  },
  setOfflineBundleInspector(inspector) {
    inspectOfflineBundleImpl = inspector;
    offlineVerificationInFlight = null;
    offlineStatusCache = null;
  },
  setGlobalInstallActivityInspector(inspector) {
    inspectGlobalInstallActivityImpl = inspector;
    externalInstallInspectionInFlight = null;
    externalInstallStatusCache = null;
    externalInstallCacheSequence = ++externalInstallInspectionSequence;
  },
};

module.exports = router;
