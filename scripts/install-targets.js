'use strict';

// 安装目标平台档位：检测当前机器 -> 给出推荐 -> 允许用户手动改选。
//
// 档位口径与 scripts/node-runtime-release.json 的 artifacts 键、
// scripts/offline-assets.js 的 platformKey() 保持一致（`${platform}-${arch}`），
// 三处必须同源，否则「用户选的档位」和「实际下载/校验的离线资源」会脱节。
// 因此本模块不自带平台清单，而是从 node-runtime-release.json 读取，
// 新增平台只改那一个文件。

const fs = require('fs');
const path = require('path');

const RELEASE_FILE = path.join(__dirname, 'node-runtime-release.json');

// 面向用户的中文标签。键必须是 `${process.platform}-${process.arch}`。
// 这里只做展示，不决定支持范围——支持范围由 release 清单决定。
const TARGET_LABELS = Object.freeze({
  'darwin-arm64': 'Mac（Apple 芯片 · M 系列）',
  'darwin-x64': 'Mac（Intel 芯片）',
  'win32-x64': 'Windows（64 位 · Intel/AMD）',
  'win32-arm64': 'Windows（ARM 版）',
  'linux-x64': 'Linux（64 位 · Intel/AMD）',
  'linux-arm64': 'Linux（ARM64）',
});

// 当前实际验收状态，如实标注，不把「代码跑得通」写成「已验收」。
// 口径来源：integrations/control-panel/docs/test/current-verification-matrix.md
const TARGET_STATUS = Object.freeze({
  'darwin-arm64': 'fresh-install-tested',
  'darwin-x64': 'untested',
  'win32-x64': 'mock-tested',
  'win32-arm64': 'mock-tested',
  'linux-x64': 'mock-tested',
  'linux-arm64': 'untested',
});

const STATUS_NOTES = Object.freeze({
  'fresh-install-tested': '已在该机型实测空目录全新安装',
  'mock-tested': '代码与合约已测，尚未在该机型实机验收',
  'untested': '尚无该机型的执行环境证据',
});

function readReleaseArtifacts(releaseFile = RELEASE_FILE) {
  const raw = JSON.parse(fs.readFileSync(releaseFile, 'utf8'));
  const artifacts = raw && typeof raw.artifacts === 'object' ? raw.artifacts : null;
  if (!artifacts || Object.keys(artifacts).length === 0) {
    throw new Error(`node runtime release manifest has no artifacts: ${releaseFile}`);
  }
  return artifacts;
}

function normalizeKey(value) {
  return String(value || '').trim().toLowerCase();
}

// 列出全部可选档位。offline 清单里有的才算可选，避免让用户选到一个
// 根本没有对应 Node 归档和 SHA-256 的档位。
function listTargets({ releaseFile = RELEASE_FILE } = {}) {
  const artifacts = readReleaseArtifacts(releaseFile);
  return Object.keys(artifacts).sort().map((key) => {
    const status = TARGET_STATUS[key] || 'untested';
    return {
      key,
      label: TARGET_LABELS[key] || key,
      file: String(artifacts[key]?.file || ''),
      status,
      statusNote: STATUS_NOTES[status] || '',
    };
  });
}

// 检测当前机器。Rosetta 下 Node 会报 x64，此处如实返回 process.arch——
// 宁可让 Apple 芯片用户看到 Intel 档位并手动改选，也不猜测导致下载错归档。
function detectCurrentTarget({ platform = process.platform, arch = process.arch } = {}) {
  return `${platform}-${arch}`;
}

// 推荐档位：检测值在可选清单里就用它；不在（如 linux-riscv64）则不瞎猜，
// 返回 supported=false 让上层提示用户手动选择或改用源码安装。
function recommendTarget(options = {}) {
  const { releaseFile = RELEASE_FILE, platform, arch } = options;
  const targets = listTargets({ releaseFile });
  const detected = detectCurrentTarget({ platform, arch });
  const match = targets.find((t) => t.key === detected) || null;
  return {
    detected,
    supported: Boolean(match),
    recommended: match,
    targets,
  };
}

// 解析用户手动选择。接受档位键（darwin-arm64）或 1 起的序号。
// 解析不出来就抛错并列出可选项——不静默回退到当前机器，
// 否则用户以为选了 Windows，实际装的是 Mac 档位。
function resolveTargetSelection(input, { releaseFile = RELEASE_FILE } = {}) {
  const targets = listTargets({ releaseFile });
  const raw = normalizeKey(input);
  if (!raw) throw new Error('install target selection is empty');

  const byKey = targets.find((t) => t.key === raw);
  if (byKey) return byKey;

  if (/^[0-9]+$/.test(raw)) {
    const index = Number(raw) - 1;
    if (index >= 0 && index < targets.length) return targets[index];
  }

  const available = targets.map((t) => t.key).join(', ');
  throw new Error(`unknown install target: ${input}. available: ${available}`);
}

// 渲染成给终端小白看的清单。推荐项标 ← 当前电脑，
// 未实测的档位如实标注，不让用户误以为每个档位都验收过。
function formatTargetMenu(options = {}) {
  const { detected, supported, recommended, targets } = recommendTarget(options);
  const lines = [];
  lines.push('可安装的机型档位：');
  targets.forEach((t, i) => {
    const mark = recommended && t.key === recommended.key ? '  ← 检测到你的电脑是这一档' : '';
    lines.push(`  ${i + 1}) ${t.label}`);
    lines.push(`     档位 ${t.key}｜${t.statusNote}${mark}`);
  });
  lines.push('');
  if (supported && recommended) {
    lines.push(`直接回车 = 使用推荐档位 ${recommended.label}（${recommended.key}）。`);
  } else {
    lines.push(`没有匹配当前环境（检测为 ${detected}）的现成档位，请手动选择序号，`);
    lines.push('或改用源码安装（安装器会用你系统里已有的 Node.js）。');
  }
  lines.push('要装到另一台电脑上时，按那台电脑的机型选序号即可。');
  return lines.join('\n');
}

module.exports = {
  RELEASE_FILE,
  TARGET_LABELS,
  TARGET_STATUS,
  STATUS_NOTES,
  readReleaseArtifacts,
  normalizeKey,
  listTargets,
  detectCurrentTarget,
  recommendTarget,
  resolveTargetSelection,
  formatTargetMenu,
};
