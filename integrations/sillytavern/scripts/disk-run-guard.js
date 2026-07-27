#!/usr/bin/env node

const fs = require('fs');
const crypto = require('crypto');
const os = require('os');
const path = require('path');

const GIB = 1024 ** 3;
const DEFAULT_SYSTEM_RESERVE_BYTES = 12 * GIB;
const MINIMUM_RUN_ESTIMATE_BYTES = 64 * 1024 * 1024;

function byteCount(value, label, { allowZero = false } = {}) {
  if (!Number.isSafeInteger(value) || value < (allowZero ? 0 : 1)) {
    throw new TypeError(`${label}必须是${allowZero ? '非负' : '正'}整数字节数`);
  }
  return BigInt(value);
}

function configuredReserveBytes(baseReserveBytes, env = process.env) {
  const base = byteCount(baseReserveBytes, '系统保留空间', { allowZero: true });
  const raw = String(env.ST_IOT_MIN_FREE_GIB || '').trim();
  if (!raw) return base;
  const gib = Number(raw);
  if (!Number.isFinite(gib) || gib < 0) {
    throw new TypeError('ST_IOT_MIN_FREE_GIB 必须是非负数字');
  }
  const configured = BigInt(Math.ceil(gib * GIB));
  return configured > base ? configured : base;
}

function availableBytes(targetPath, statfsImpl = fs.statfsSync) {
  const stats = statfsImpl(targetPath, { bigint: true });
  const blocks = BigInt(stats.bavail ?? stats.bfree);
  const blockSize = BigInt(stats.bsize);
  if (blocks < 0n || blockSize <= 0n) throw new Error(`无法读取可用磁盘空间：${targetPath}`);
  return blocks * blockSize;
}

function existingFilesystemPath(targetPath) {
  let current = path.resolve(targetPath);
  while (!fs.lstatSync(current, { throwIfNoEntry: false })) {
    const parent = path.dirname(current);
    if (parent === current) throw new Error(`找不到可用的磁盘挂载点：${targetPath}`);
    current = parent;
  }
  return fs.realpathSync(current);
}

function formatBytes(bytes) {
  const value = Number(bytes) / GIB;
  return `${value.toFixed(value >= 10 ? 1 : 2)} GiB`;
}

function processIsAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === 'EPERM';
  }
}

function defaultLeaseRoot() {
  if (process.platform === 'win32') {
    return path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'ST-IoT-Bridge', 'disk-run-lease');
  }
  return path.join(os.homedir(), '.cache', 'st-iot-bridge', 'disk-run-lease');
}

function assertPrivateDirectory(directory) {
  const stat = fs.lstatSync(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error(`磁盘运行租约根不是普通目录：${directory}`);
  if (process.platform !== 'win32' && typeof process.getuid === 'function') {
    if (stat.uid !== process.getuid()) throw new Error(`磁盘运行租约根不属于当前用户：${directory}`);
    if ((stat.mode & 0o077) !== 0) throw new Error(`磁盘运行租约根权限过宽：${directory}`);
  }
  return stat;
}

function readLeaseOwner(ownerPath) {
  const ownerStat = fs.lstatSync(ownerPath);
  if (!ownerStat.isFile() || ownerStat.isSymbolicLink() || ownerStat.nlink !== 1 || ownerStat.size > 64 * 1024) {
    throw new Error('租约拥有者文件类型异常');
  }
  if (process.platform !== 'win32' && typeof process.getuid === 'function') {
    if (ownerStat.uid !== process.getuid()) throw new Error('租约拥有者文件不属于当前用户');
    if ((ownerStat.mode & 0o077) !== 0) throw new Error('租约拥有者文件权限过宽');
  }
  const owner = JSON.parse(fs.readFileSync(ownerPath, 'utf8'));
  if (owner?.schemaVersion !== 1 || !Number.isSafeInteger(owner?.pid) || owner.pid <= 0
    || typeof owner?.token !== 'string' || !/^[0-9a-f-]{36}$/i.test(owner.token)) {
    throw new Error('租约拥有者内容异常');
  }
  return owner;
}

function acquireDiskRunLease({ label, leaseRoot = defaultLeaseRoot() } = {}) {
  const stateRoot = path.resolve(leaseRoot);
  fs.mkdirSync(stateRoot, { recursive: true, mode: 0o700 });
  assertPrivateDirectory(stateRoot);
  const lockPath = path.join(stateRoot, 'active');
  try {
    fs.mkdirSync(lockPath, { mode: 0o700 });
  } catch (error) {
    if (error?.code !== 'EEXIST') throw error;
    let owner = null;
    try {
      assertPrivateDirectory(lockPath);
      const ownerPath = path.join(lockPath, 'owner.json');
      owner = readLeaseOwner(ownerPath);
    } catch (readError) {
      const invalid = new Error(`检测到无法验证的磁盘运行租约，已拒绝继续：${lockPath}`);
      invalid.code = 'DISK_RUN_STALE_LEASE';
      invalid.cause = readError;
      throw invalid;
    }
    const active = processIsAlive(Number(owner?.pid));
    const conflict = new Error(active
      ? `已有大型验证正在运行（PID ${owner.pid}）：${owner.label || '未知任务'}`
      : `检测到上次异常中断的磁盘运行租约，确认相关进程树退出并清理 ${lockPath} 后再试。`);
    conflict.code = active ? 'DISK_RUN_ALREADY_ACTIVE' : 'DISK_RUN_STALE_LEASE';
    conflict.lease = owner;
    throw conflict;
  }

  const token = crypto.randomUUID();
  const ownerPath = path.join(lockPath, 'owner.json');
  try {
    fs.writeFileSync(ownerPath, `${JSON.stringify({
      schemaVersion: 1,
      token,
      pid: process.pid,
      label: String(label || '大型验证'),
      createdAt: new Date().toISOString(),
    }, null, 2)}\n`, { mode: 0o600, flag: 'wx' });
  } catch (error) {
    fs.rmSync(lockPath, { recursive: true, force: true });
    throw error;
  }
  const identity = fs.lstatSync(lockPath);
  let released = false;
  return {
    path: lockPath,
    token,
    release() {
      if (released) return false;
      const current = fs.lstatSync(lockPath, { throwIfNoEntry: false });
      if (!current || !current.isDirectory() || current.isSymbolicLink()
        || current.dev !== identity.dev || current.ino !== identity.ino) {
        const error = new Error(`磁盘运行租约身份发生变化，已拒绝释放：${lockPath}`);
        error.code = 'DISK_RUN_LEASE_CHANGED';
        throw error;
      }
      const body = readLeaseOwner(ownerPath);
      if (body.token !== token || body.pid !== process.pid) {
        const error = new Error(`磁盘运行租约拥有者发生变化，已拒绝释放：${lockPath}`);
        error.code = 'DISK_RUN_LEASE_CHANGED';
        throw error;
      }
      fs.rmSync(lockPath, { recursive: true, force: true });
      released = true;
      return true;
    },
  };
}

function assertDiskBudget({
  label,
  estimatedBytes,
  reserveBytes = DEFAULT_SYSTEM_RESERVE_BYTES,
  targetPath = os.tmpdir(),
  env = process.env,
  statfsImpl = fs.statfsSync,
} = {}) {
  return assertDiskBudgets({
    label,
    allocations: [{ label, estimatedBytes, targetPath }],
    reserveBytes,
    env,
    statfsImpl,
  }).filesystems[0];
}

function assertDiskBudgets({
  label,
  allocations,
  reserveBytes = DEFAULT_SYSTEM_RESERVE_BYTES,
  env = process.env,
  statfsImpl = fs.statfsSync,
} = {}) {
  if (!Array.isArray(allocations) || allocations.length === 0) {
    throw new TypeError('磁盘预算至少需要一个写入位置');
  }
  const reserve = configuredReserveBytes(reserveBytes, env);
  const filesystems = new Map();
  for (const allocation of allocations) {
    const estimate = byteCount(allocation?.estimatedBytes, '预计峰值');
    if (estimate < BigInt(MINIMUM_RUN_ESTIMATE_BYTES)) {
      throw new RangeError(`预计峰值不能低于 ${formatBytes(BigInt(MINIMUM_RUN_ESTIMATE_BYTES))}`);
    }
    const targetPath = path.resolve(String(allocation?.targetPath || ''));
    const probePath = existingFilesystemPath(targetPath);
    const device = String(fs.statSync(probePath).dev);
    const current = filesystems.get(device) || {
      device,
      probePath,
      availableBytes: availableBytes(probePath, statfsImpl),
      estimatedBytes: 0n,
      allocations: [],
    };
    current.estimatedBytes += estimate;
    current.allocations.push({
      label: String(allocation?.label || label || '写入位置'),
      targetPath,
      estimatedBytes: estimate.toString(),
    });
    filesystems.set(device, current);
  }

  const reports = [...filesystems.values()].map((filesystem) => {
    const required = filesystem.estimatedBytes + reserve;
    return {
      label: String(label || '大型验证'),
      device: filesystem.device,
      probePath: filesystem.probePath,
      targetPath: filesystem.allocations[0].targetPath,
      allocations: filesystem.allocations,
      availableBytes: filesystem.availableBytes.toString(),
      estimatedBytes: filesystem.estimatedBytes.toString(),
      reserveBytes: reserve.toString(),
      requiredBytes: required.toString(),
    };
  });
  for (const report of reports) {
    const available = BigInt(report.availableBytes);
    const estimate = BigInt(report.estimatedBytes);
    const required = BigInt(report.requiredBytes);
    if (available >= required) continue;
    const error = new Error(
      `${report.label}已停止：当前可用 ${formatBytes(available)}，`
      + `同一磁盘预计峰值 ${formatBytes(estimate)}，并需保留 ${formatBytes(reserve)} 系统空间。`,
    );
    error.code = 'DISK_BUDGET_EXCEEDED';
    error.diskBudget = report;
    throw error;
  }
  return { label: String(label || '大型验证'), filesystems: reports };
}

function createManagedRunRoot({
  prefix,
  label,
  estimatedBytes,
  reserveBytes = DEFAULT_SYSTEM_RESERVE_BYTES,
  tempParent = os.tmpdir(),
  env = process.env,
  statfsImpl = fs.statfsSync,
  additionalAllocations = [],
  leaseRoot = defaultLeaseRoot(),
} = {}) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*-$/.test(String(prefix || ''))) {
    throw new TypeError('运行根前缀只能包含字母、数字、点、下划线和连字符，并以连字符结尾');
  }
  const parent = fs.realpathSync(tempParent);
  const allocations = [
    { label: `${label || '大型验证'}临时运行根`, estimatedBytes, targetPath: parent },
    ...additionalAllocations,
  ];
  assertDiskBudgets({
    label,
    allocations,
    reserveBytes,
    env,
    statfsImpl,
  });
  const lease = acquireDiskRunLease({ label, leaseRoot });
  let budget;
  let root;
  try {
    budget = assertDiskBudgets({ label, allocations, reserveBytes, env, statfsImpl });
    root = fs.realpathSync(fs.mkdtempSync(path.join(parent, prefix)));
  } catch (error) {
    lease.release();
    throw error;
  }
  const initial = fs.lstatSync(root);
  if (!initial.isDirectory() || initial.isSymbolicLink()) {
    fs.rmSync(root, { recursive: true, force: true });
    lease.release();
    throw new Error(`运行根不是普通目录：${root}`);
  }
  const identity = { realpath: root, dev: initial.dev, ino: initial.ino };
  const marker = path.join(root, '.st-iot-owned-run.json');
  try {
    fs.writeFileSync(marker, `${JSON.stringify({
      schemaVersion: 1,
      label: budget.label,
      pid: process.pid,
      createdAt: new Date().toISOString(),
      root,
      identity: { realpath: identity.realpath, dev: String(identity.dev), ino: String(identity.ino) },
      budget,
    }, null, 2)}\n`, { mode: 0o600 });
  } catch (error) {
    fs.rmSync(root, { recursive: true, force: true });
    lease.release();
    throw error;
  }

  let cleaned = false;
  let cleaning = false;
  let signalCleanup = null;
  let handlingSignal = false;
  const listeners = [];
  const removeListeners = () => {
    for (const [event, listener] of listeners.splice(0)) process.removeListener(event, listener);
  };
  const cleanup = () => {
    if (cleaned || cleaning) return { removed: false, root };
    cleaning = true;
    try {
      const current = fs.lstatSync(root, { throwIfNoEntry: false });
      if (!current) {
        lease.release();
        cleaned = true;
        removeListeners();
        return { removed: false, root };
      }
      if (!current.isDirectory() || current.isSymbolicLink()
        || current.dev !== identity.dev || current.ino !== identity.ino
        || fs.realpathSync(root) !== identity.realpath) {
        const error = new Error(`运行根身份发生变化，已拒绝自动删除：${root}`);
        error.code = 'RUN_ROOT_IDENTITY_CHANGED';
        throw error;
      }
      fs.rmSync(root, { recursive: true, force: true });
      if (fs.existsSync(root)) throw new Error(`运行根清理失败：${root}`);
      lease.release();
      cleaned = true;
      removeListeners();
      return { removed: true, root };
    } finally {
      cleaning = false;
    }
  };

  const onExit = () => {
    try {
      cleanup();
    } catch (error) {
      process.stderr.write(`${error.message || error}\n`);
      process.exitCode = 1;
    }
  };
  process.once('exit', onExit);
  listeners.push(['exit', onExit]);
  for (const [signal, exitCode] of [['SIGINT', 130], ['SIGTERM', 143]]) {
    const listener = async () => {
      if (handlingSignal) return;
      handlingSignal = true;
      removeListeners();
      try {
        if (signalCleanup) {
          let timeout;
          try {
            await Promise.race([
              Promise.resolve().then(() => signalCleanup({ signal, root })),
              new Promise((_, reject) => {
                timeout = setTimeout(() => reject(new Error('信号清理超过 15 秒')), 15_000);
              }),
            ]);
          } finally {
            if (timeout) clearTimeout(timeout);
          }
        }
        cleanup();
      } catch (error) {
        process.stderr.write(`${signal} 清理未完成：${error.message || error}；运行根与租约已保留：${root}\n`);
      }
      process.exit(exitCode);
    };
    process.once(signal, listener);
    listeners.push([signal, listener]);
  }

  return {
    root,
    runId: path.basename(root).slice(prefix.length),
    budget,
    cleanup,
    setSignalCleanup(callback) {
      if (callback !== null && typeof callback !== 'function') throw new TypeError('信号清理器必须是函数');
      signalCleanup = callback;
    },
  };
}

module.exports = {
  DEFAULT_SYSTEM_RESERVE_BYTES,
  GIB,
  assertDiskBudget,
  assertDiskBudgets,
  acquireDiskRunLease,
  availableBytes,
  createManagedRunRoot,
};
