'use strict';

// 机型档位表。
//
// 三个核实前提决定了这张表的形状：
//  1. 酒馆本体是单一 zip（纯 Node 应用），官方不按 CPU 架构发包，各档共用。
//  2. 前端 dist/ 随仓库分发，用户机器不跑构建，所以 @esbuild/@rollup 那些
//     按机型分的二进制与安装无关。
//  3. 真正按机型分的是 Python BLE 依赖：bleak 在 macOS 拉 pyobjc/CoreBluetooth、
//     Windows 拉 winrt、Linux 拉 dbus，三个操作系统依赖树互不兼容。
//     但 macOS 的 .so 是 universal binary（x86_64 + arm64），Intel 与 Apple
//     芯片可以共用一套。
//
// 因此 label（给人看的档位）有 6 项，bundleKey（实际要打的包）只有 3 个。
// 别把两者合并——用户需要为另一台机器挑选，而我们不该为此重复打包。
const MACHINE_PROFILES = Object.freeze([
  { key: 'darwin-arm64', label: 'macOS · Apple 芯片 (arm64)', platform: 'darwin', arch: 'arm64', bundleKey: 'darwin-universal' },
  { key: 'darwin-x64', label: 'macOS · Intel (x64)', platform: 'darwin', arch: 'x64', bundleKey: 'darwin-universal' },
  { key: 'win32-x64', label: 'Windows · x64', platform: 'win32', arch: 'x64', bundleKey: 'win32-x64' },
  // Windows ARM64 走 x64 仿真，复用同一套包。
  { key: 'win32-arm64', label: 'Windows · ARM64', platform: 'win32', arch: 'arm64', bundleKey: 'win32-x64' },
  { key: 'linux-x64', label: 'Linux · x64', platform: 'linux', arch: 'x64', bundleKey: 'linux-x64' },
  { key: 'linux-arm64', label: 'Linux · ARM64', platform: 'linux', arch: 'arm64', bundleKey: 'linux-arm64' },
]);

// 与 scripts/offline-assets.js 的 platformKey() 保持同一口径，
// 让第二步的离线包能直接复用这里的 key，不必再做一次映射。
function machineKey(platform = process.platform, arch = process.arch) {
  return `${platform}-${arch}`;
}

function findProfile(key) {
  const normalized = String(key || '').trim();
  return MACHINE_PROFILES.find((profile) => profile.key === normalized) || null;
}

// 当前机器对应的档位。识别不出来时返回 null 而不是硬塞一个默认值——
// 静默回落到某个档位会让用户在不受支持的机器上拿到错的依赖。
function detectMachineProfile(platform = process.platform, arch = process.arch) {
  return findProfile(machineKey(platform, arch));
}

// 给前端的完整档位列表 + 推荐档。
function listMachineProfiles(platform = process.platform, arch = process.arch) {
  const detected = detectMachineProfile(platform, arch);
  return {
    detectedKey: detected ? detected.key : '',
    detectedLabel: detected ? detected.label : '',
    supported: !!detected,
    platform,
    arch,
    profiles: MACHINE_PROFILES.map((profile) => ({
      ...profile,
      recommended: !!detected && profile.key === detected.key,
    })),
  };
}

// 校验外部传入的档位标识。只接受白名单内的 key：
// 这个值会参与拼接离线资源路径，不能让任意字符串进来。
function resolveRequestedProfile(requestedKey, platform = process.platform, arch = process.arch) {
  const raw = String(requestedKey || '').trim();
  if (!raw) {
    const detected = detectMachineProfile(platform, arch);
    if (!detected) {
      const error = new Error(`当前系统暂不在支持范围内（${machineKey(platform, arch)}）。`);
      error.code = 'MACHINE_PROFILE_UNSUPPORTED';
      error.status = 400;
      throw error;
    }
    return detected;
  }
  const profile = findProfile(raw);
  if (!profile) {
    const error = new Error('机型标识无效。');
    error.code = 'MACHINE_PROFILE_INVALID';
    error.status = 400;
    throw error;
  }
  return profile;
}

module.exports = {
  MACHINE_PROFILES,
  detectMachineProfile,
  listMachineProfiles,
  machineKey,
  resolveRequestedProfile,
};
