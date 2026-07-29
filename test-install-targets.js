'use strict';

// 安装档位检测/推荐/手动选择的合约测试。
// 重点防三类回归：
//   ① 档位清单与 node-runtime-release.json 脱节（用户选到没有 SHA-256 的档位）
//   ② 未知档位被静默回退成当前机器（用户以为选了 Windows，实际装 Mac）
//   ③ 未实测的档位被标成已验收

const assert = require('assert');
const targets = require('./scripts/install-targets.js');

function testListMatchesReleaseManifest() {
  const artifacts = targets.readReleaseArtifacts();
  const list = targets.listTargets();
  assert.deepStrictEqual(
    list.map((t) => t.key).sort(),
    Object.keys(artifacts).sort(),
    'target list must match the release manifest exactly',
  );
  for (const entry of list) {
    assert.ok(entry.file, `target ${entry.key} must carry a runtime archive file name`);
    assert.ok(entry.label && entry.label !== entry.key, `target ${entry.key} needs a human label`);
    assert.ok(entry.statusNote, `target ${entry.key} needs an honest status note`);
  }
}

function testDetectAndRecommend() {
  assert.strictEqual(targets.detectCurrentTarget({ platform: 'darwin', arch: 'arm64' }), 'darwin-arm64');
  assert.strictEqual(targets.detectCurrentTarget({ platform: 'win32', arch: 'x64' }), 'win32-x64');

  const intel = targets.recommendTarget({ platform: 'darwin', arch: 'x64' });
  assert.strictEqual(intel.supported, true);
  assert.strictEqual(intel.recommended.key, 'darwin-x64');

  const winArm = targets.recommendTarget({ platform: 'win32', arch: 'arm64' });
  assert.strictEqual(winArm.recommended.key, 'win32-arm64');

  // 不支持的环境必须如实报告，不能挑一个最近的档位冒充。
  const unsupported = targets.recommendTarget({ platform: 'linux', arch: 'riscv64' });
  assert.strictEqual(unsupported.supported, false);
  assert.strictEqual(unsupported.recommended, null);
  assert.strictEqual(unsupported.detected, 'linux-riscv64');
}

function testManualSelection() {
  assert.strictEqual(targets.resolveTargetSelection('win32-arm64').key, 'win32-arm64');
  // 大小写与空白不应影响选择结果。
  assert.strictEqual(targets.resolveTargetSelection('  DARWIN-X64 ').key, 'darwin-x64');

  const list = targets.listTargets();
  assert.strictEqual(targets.resolveTargetSelection('1').key, list[0].key);
  assert.strictEqual(targets.resolveTargetSelection(String(list.length)).key, list[list.length - 1].key);

  // 未知档位、空值、越界序号都必须抛错，绝不静默回退到当前机器。
  for (const bad of ['linux-riscv64', '', '   ', '0', String(list.length + 1), 'mac']) {
    assert.throws(
      () => targets.resolveTargetSelection(bad),
      /unknown install target|selection is empty/,
      `selection ${JSON.stringify(bad)} must be rejected, not silently defaulted`,
    );
  }
}

function testStatusHonesty() {
  const list = targets.listTargets();
  const byKey = new Map(list.map((t) => [t.key, t]));
  // 只有 darwin-arm64 做过空目录全新安装实测；其余不得标成已实测。
  assert.strictEqual(byKey.get('darwin-arm64').status, 'fresh-install-tested');
  for (const [key, entry] of byKey) {
    if (key === 'darwin-arm64') continue;
    assert.notStrictEqual(
      entry.status,
      'fresh-install-tested',
      `${key} has no fresh-install evidence and must not claim it`,
    );
  }
}

function testMenuRendering() {
  const menu = targets.formatTargetMenu({ platform: 'darwin', arch: 'x64' });
  assert.ok(menu.includes('Mac（Intel 芯片）'), 'menu must show the recommended label');
  assert.ok(menu.includes('← 检测到你的电脑是这一档'), 'menu must mark the detected target');
  assert.ok(menu.includes('直接回车'), 'menu must tell the user what Enter does');

  const fallback = targets.formatTargetMenu({ platform: 'linux', arch: 'riscv64' });
  assert.ok(fallback.includes('linux-riscv64'), 'unsupported menu must state what was detected');
  assert.ok(!fallback.includes('直接回车'), 'unsupported env must not offer an Enter default');
}

const tests = [
  ['target list matches release manifest', testListMatchesReleaseManifest],
  ['detection and recommendation', testDetectAndRecommend],
  ['manual selection rejects unknown input', testManualSelection],
  ['status labels stay honest', testStatusHonesty],
  ['menu rendering', testMenuRendering],
];

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL ${name}: ${error.message}`);
  }
}
console.log(failed === 0 ? `\n${tests.length} passed` : `\n${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
