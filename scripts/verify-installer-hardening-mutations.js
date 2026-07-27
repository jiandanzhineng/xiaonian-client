#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { GIB, createManagedRunRoot } = require('./disk-run-guard');

const rootDir = path.resolve(__dirname, '..');
const managedRun = createManagedRunRoot({
  prefix: 'st-iot-installer-hardening-mutations-',
  label: '安装器攻击性变异验证',
  estimatedBytes: 3 * GIB,
});
const tempRoot = managedRun.root;
const results = [];
const requestedIds = new Set(String(process.argv.find((value) => value.startsWith('--only=')) || '')
  .replace(/^--only=/, '')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean));
const ALL_MUTATION_IDS = Object.freeze([
  'legacy-electron-readiness',
  'output-parent-identity',
  'output-parent-post-rename-identity',
  'output-parent-directory-binding',
  'owned-output-identity-binding',
  'backup-cleanup-does-not-rollback-publish',
  'backup-cleanup-output-identity',
  'strict-npm-environment',
  'strict-offline-dependency-refresh',
  'strict-python-environment',
  'windows-node-snapshot',
  'node-bootstrap-test-environment-isolation',
  'installer-test-environment-isolation',
  'installer-managed-path-symlink-guard',
  'installer-global-lock-before-acquisition',
  'installer-stale-lock-recovery-guard',
  'installer-commit-boundary',
  'installer-rollback-preserves-backup',
  'installer-recovery-error-metadata',
  'installer-http-timeout-tree-lock',
  'installer-windows-timeout-recovery-probe',
  'installer-os-process-lease',
  'installer-persisted-transaction-recovery',
  'installer-persisted-transaction-record-revalidation',
  'disk-budget-entrypoint-binding',
  'red-team-offline-provenance',
  'red-team-offline-payload-binding',
  'red-team-source-fingerprint-latch',
  'red-team-full-report-mode',
  'red-team-ticket-must-be-unlinked',
  'release-snapshot-red-team-ble-runtime-binding',
  'red-team-ble-runtime-explicit-consumer-binding',
  'red-team-ble-mutation-explicit-mode',
  'red-team-ble-runtime-import-probe',
  'red-team-ble-runtime-probe-execution',
  'red-team-required-runtime-report',
  'release-snapshot-red-team-report-validation',
  'release-snapshot-report-collector-callsite',
  'release-snapshot-backend-test-dependencies',
  'offline-build-backend-test-dependencies',
  'release-snapshot-private-report-staging',
  'release-snapshot-cleanup-before-publication',
  'delivery-check-environment-isolation',
  'delivery-environment-inheritance-scope',
  'environment-alias-conflict-rejection',
  'release-snapshot-environment-alias-conflict',
  'red-team-check-environment-isolation',
  'red-team-environment-inheritance-scope',
  'red-team-explicit-override-precedence',
  'red-team-npm-audit-environment',
  'red-team-npm-runtime-binding',
  'red-team-npm-private-runtime-snapshot',
  'red-team-npm-report-directory-binding',
  'red-team-npm-trusted-source-binding',
  'red-team-npm-fixed-guard-content',
  'red-team-npm-module-guard',
  'red-team-npm-esm-module-guard',
  'red-team-npm-esm-runtime-binding',
  'red-team-npm-tree-report-binding',
  'red-team-required-npm-runtime-report',
  'release-snapshot-validated-npm-cleanup',
  'release-snapshot-failure-npm-cleanup',
  'clean-room-test-environment-isolation',
  'offline-mutation-fixture-callsite',
  'offline-mutation-fixture-writable',
  'red-team-private-offline-snapshot',
  'red-team-offline-identity-comparison',
]);
const unknownRequestedIds = [...requestedIds].filter((id) => !ALL_MUTATION_IDS.includes(id));
assert.deepStrictEqual(unknownRequestedIds, [], `unknown mutation ids: ${unknownRequestedIds.join(', ')}`);
const EXPECTED_MUTATION_IDS = Object.freeze(
  requestedIds.size ? ALL_MUTATION_IDS.filter((id) => requestedIds.has(id)) : [...ALL_MUTATION_IDS],
);

function mutate(file, from, to) {
  const source = fs.readFileSync(file, 'utf8');
  const mutated = source.replace(from, to);
  assert.notStrictEqual(mutated, source, `mutation was not applied: ${file}`);
  fs.writeFileSync(file, mutated, 'utf8');
}

function runMutation(id, prepare, testFile, expectedOutput, options = {}) {
  if (!EXPECTED_MUTATION_IDS.includes(id)) return;
  const workspace = path.join(tempRoot, id);
  fs.mkdirSync(workspace, { recursive: true });
  try {
    prepare(workspace);
    const result = spawnSync(options.command || process.execPath, options.args || [testFile], {
      cwd: options.cwd ? path.join(workspace, options.cwd) : workspace,
      env: { ...process.env, ...(options.env || {}) },
      encoding: 'utf8',
      timeout: 120_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    const output = `${result.stdout || ''}\n${result.stderr || ''}`;
    assert.notStrictEqual(result.status, 0, `${id} regression mutation unexpectedly passed`);
    assert.doesNotMatch(output, /MODULE_NOT_FOUND|Cannot find module/, `${id} fixture failed before exercising the guard`);
    assert.match(output, expectedOutput, `${id} failed for an unrelated reason`);
    results.push(id);
  } finally {
    fs.rmSync(workspace, { recursive: true, force: true });
  }
}

function copyInstallRouteFixture(workspace) {
  copyScripts(workspace);
  const backendSource = path.join(rootDir, 'integrations', 'control-panel', 'backend');
  const backendTarget = path.join(workspace, 'integrations', 'control-panel', 'backend');
  for (const relative of [
    path.join('routes', 'install.js'),
    path.join('tests', 'installRoutes.test.js'),
    path.join('middleware', 'browserApiAccess.js'),
    path.join('utils', 'http.js'),
  ]) {
    const target = path.join(backendTarget, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(backendSource, relative), target);
  }
  fs.symlinkSync(path.join(backendSource, 'node_modules'), path.join(backendTarget, 'node_modules'), 'dir');
  fs.writeFileSync(path.join(backendTarget, 'jest.config.cjs'), "module.exports = { testEnvironment: 'node' };\n");
  return backendTarget;
}

function copyScripts(workspace) {
  fs.cpSync(path.join(rootDir, 'scripts'), path.join(workspace, 'scripts'), { recursive: true });
  fs.copyFileSync(path.join(rootDir, 'test-install-clean-room.js'), path.join(workspace, 'test-install-clean-room.js'));
  fs.copyFileSync(path.join(rootDir, 'test-install-offline-clean-room.js'), path.join(workspace, 'test-install-offline-clean-room.js'));
}

function copyInstallerFixture(workspace) {
  copyScripts(workspace);
  for (const file of [
    '.env.example', 'index.js', 'package.json', 'package-lock.json',
    'install.sh', 'install-integrated.sh', 'install-integrated.cmd',
    'install-macos.command', 'install-windows.sh', 'install-windows.cmd', 'install-windows.ps1',
    'test-smoke.js', 'test-install.js', 'test-installer-node.js',
    'test-installer-runtime.js', 'test-installer-sources.js', 'test-node-bootstrap.js',
    'test-sillytavern-acquisition.js', 'test-disk-run-guard.js',
  ]) {
    const source = path.join(rootDir, file);
    if (fs.statSync(source, { throwIfNoEntry: false })?.isFile()) {
      fs.copyFileSync(source, path.join(workspace, file));
    }
  }
  for (const directory of ['src', 'ui', 'docs']) {
    const source = path.join(rootDir, directory);
    if (fs.statSync(source, { throwIfNoEntry: false })?.isDirectory()) {
      fs.cpSync(source, path.join(workspace, directory), { recursive: true });
    }
  }
}

try {
  runMutation('legacy-electron-readiness', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '        if (installedVersion !== expectedSpec.version) return false;',
      '        void installedVersion;',
    );
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "            && String(version.stdout || version.stderr || '').trim().replace(/^v/, '') === expectedSpec.version;",
      "            && String(version.stdout || version.stderr || '').trim().replace(/^v/, '') === installedVersion;",
    );
  }, 'test-installer-sources.js', /installed legacy Electron|true !== false/);

  runMutation('output-parent-identity', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-offline-assets.js'), path.join(workspace, 'test-offline-assets.js'));
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      '      && actual.path === expectedParent.path\n      && actual.dev === expectedParent.dev\n      && actual.ino === expectedParent.ino);',
      '      && actual.path === expectedParent.path);',
    );
  }, 'test-offline-assets.js', /parent identity changed|Missing expected exception/);

  runMutation('output-parent-post-rename-identity', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-offline-assets.js'), path.join(workspace, 'test-offline-assets.js'));
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      "    rename(stageEntry, outputEntry, 'install-new-output');\n    installed = true;\n    assertOutputParentIdentity(output, parentIdentity);",
      "    rename(stageEntry, outputEntry, 'install-new-output');\n    installed = true;",
    );
  }, 'test-offline-assets.js', /Missing expected exception|parent identity changed/);

  runMutation('output-parent-directory-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-offline-assets.js'), path.join(workspace, 'test-offline-assets.js'));
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      '    bound.rename(from, to);',
      '    fs.renameSync(path.join(parent, from), path.join(parent, to));',
    );
  }, 'test-offline-assets.js', /replacement and rollback both failed|directory-bound publication|parent identity changed/);

  runMutation('owned-output-identity-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-offline-assets.js'), path.join(workspace, 'test-offline-assets.js'));
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      "    if (hadOutput ? !sameOutputIdentity(currentOutput) : currentOutput !== null) {\n      throw new Error('offline output identity changed before replacement');\n    }",
      '    void currentOutput;',
    );
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      "      if (!sameOutputIdentity(backupIdentity)) {\n        rename(backupEntry, outputEntry, 'restore-unexpected-output');\n        backedUp = false;\n        throw new Error('offline output identity changed during backup');\n      }",
      '      void backupIdentity;',
    );
  }, 'test-offline-assets.js', /Missing expected exception|do-not-delete|output identity changed/);

  runMutation('backup-cleanup-does-not-rollback-publish', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-offline-assets.js'), path.join(workspace, 'test-offline-assets.js'));
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      '    } catch (cleanupError) {\n      console.warn(`offline output replaced; previous output cleanup is pending: ${cleanupError.message || cleanupError}`);\n    }',
      '    } catch (cleanupError) {\n      throw cleanupError;\n    }',
    );
  }, 'test-offline-assets.js', /Got unwanted exception|injected cleanup failure/);

  runMutation('backup-cleanup-output-identity', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-offline-assets.js'), path.join(workspace, 'test-offline-assets.js'));
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      '        if not owned or current.st_dev != expected.get("dev") or current.st_ino != expected.get("ino"):',
      '        if not owned:',
    );
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      '    if current.st_dev != expected.get("dev") or current.st_ino != expected.get("ino"):',
      '    if False:',
    );
  }, 'test-offline-assets.js', /replacement backup untouched|must-survive|ENOENT|no such file/i);

  runMutation('strict-npm-environment', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      'function strictRuntimeEnvironment(env = {}) {\n    const allowed = new Set([',
      'function strictRuntimeEnvironment(env = {}) {\n    return { ...env };\n    const allowed = new Set([',
    );
  }, 'test-installer-sources.js', /must be removed from a strict runtime|actual.*hostile/i);

  runMutation('strict-offline-dependency-refresh', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '    return Boolean(ready) && !force && !requireOfflineMode(env);',
      '    return Boolean(ready) && !force;',
    );
  }, 'test-installer-sources.js', /true !== false/);

  runMutation('strict-python-environment', (workspace) => {
    const toolsDir = path.join(workspace, 'tools');
    fs.mkdirSync(toolsDir, { recursive: true });
    fs.copyFileSync(path.join(rootDir, 'integrations', 'control-panel', 'tools', 'setup-runtime.js'), path.join(toolsDir, 'setup-runtime.js'));
    fs.copyFileSync(path.join(rootDir, 'integrations', 'control-panel', 'tools', 'test-runtime-sources.js'), path.join(toolsDir, 'test-runtime-sources.js'));
    mutate(
      path.join(toolsDir, 'setup-runtime.js'),
      '  if (!strict) return { ...env };',
      '  return { ...env };',
    );
  }, path.join('tools', 'test-runtime-sources.js'), /PYTHONPATH|undefined/);

  runMutation('windows-node-snapshot', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'bootstrap-node-windows.ps1'),
      '$zip = [System.IO.Compression.ZipFile]::OpenRead($archiveSnapshot)',
      '$zip = [System.IO.Compression.ZipFile]::OpenRead($selectedArchive)',
    );
  }, 'test-node-bootstrap.js', /OpenRead|does not match|selectedArchive/);

  runMutation('node-bootstrap-test-environment-isolation', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'test-node-bootstrap.js'),
      "        env: isolatedBootstrapEnvironment({\n            HOME: invalidSourceTemp,\n            ST_IOT_FORCE_PORTABLE_NODE: '1',\n            ST_IOT_NODE_URL: 'https://downloads.example.com/node.tar.gz?token=secret',\n        }),",
      "        env: {\n            ...process.env,\n            HOME: invalidSourceTemp,\n            ST_IOT_FORCE_PORTABLE_NODE: '1',\n            ST_IOT_NODE_URL: 'https://downloads.example.com/node.tar.gz?token=secret',\n        },",
    );
  }, 'test-node-bootstrap.js', /不能包含查询参数|did not match|ERR_ASSERTION/i, {
    env: { ST_IOT_REQUIRE_OFFLINE: '1' },
  });

  runMutation('installer-test-environment-isolation', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'test-install.js'),
      "        env: isolatedInstallEnvironment({\n            SILLYTAVERN_DIR: stDir,\n        }),",
      "        env: {\n            ...process.env,\n            SILLYTAVERN_DIR: stDir,\n        },",
    );
  }, 'test-install.js', /完整离线|offline-assets|0 !== 1|ERR_ASSERTION/i, {
    env: { ST_IOT_REQUIRE_OFFLINE: '1' },
  });

  runMutation('installer-managed-path-symlink-guard', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      [
        '        if (stat.isSymbolicLink()) {',
        '            throw new Error(`${label}路径中不能包含符号链接：${current}`);',
        '        }',
      ].join('\n'),
      '        if (stat.isSymbolicLink()) break;',
    );
  }, 'test-installer-sources.js', /Missing expected exception|outside must remain unchanged|false !== true/);

  runMutation('installer-global-lock-before-acquisition', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '    const installLock = await acquireGlobalInstallLock();',
      '    const installLock = { async release() {} };',
    );
  }, 'test-installer-node.js', /global install lock must precede|baseline Node check must precede/);

  runMutation('installer-stale-lock-recovery-guard', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '            fs.mkdirSync(recoveryGuardPath, { mode: 0o700 });',
      '            fs.rmSync(recoveryGuardPath, { recursive: true, force: true });\n            fs.mkdirSync(recoveryGuardPath, { mode: 0o700 });',
    );
  }, 'test-installer-sources.js', /Missing expected exception|stale|ENOENT/);

  runMutation('installer-commit-boundary', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "            settled = true;\n            committed = true;\n            ACTIVE_INSTALL_TRANSACTIONS.delete(transaction);\n            try {\n                writeManifest('committed');\n                fs.rmSync(backupRoot, { recursive: true, force: true });",
      "            try {\n                writeManifest('committed');\n                fs.rmSync(backupRoot, { recursive: true, force: true });\n                settled = true;\n                committed = true;\n                ACTIVE_INSTALL_TRANSACTIONS.delete(transaction);",
    );
  }, 'test-installer-sources.js', /false !== true|Expected values to be strictly equal/);

  runMutation('installer-rollback-preserves-backup', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "            if (failures.length) throw recoveryError('安装失败后的文件恢复未全部完成', failures);",
      "            if (failures.length) { fs.rmSync(backupRoot, { recursive: true, force: true }); throw recoveryError('安装失败后的文件恢复未全部完成', failures); }",
    );
  }, 'test-installer-sources.js', /恢复备份缺失|恢复前检查未通过|false !== true|Expected values to be strictly equal/);

  runMutation('installer-recovery-error-metadata', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '        aggregate.recoveryPaths = paths;',
      '        void paths;',
    );
  }, 'test-installer-sources.js', /recoveryPaths|deep-equal|deepStrictEqual/);

  runMutation('installer-http-timeout-tree-lock', (workspace) => {
    const backendTarget = copyInstallRouteFixture(workspace);
    mutate(
      path.join(backendTarget, 'routes', 'install.js'),
      '    if (activeInstall.recovering && (!terminationFinished || !terminationConfirmed)) return;',
      '    void terminationFinished; void terminationConfirmed;',
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /Expected: 409|INSTALL_ALREADY_RUNNING|toBe\(409\)/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'keeps the install lock after timeout',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
  });

  runMutation('installer-windows-timeout-recovery-probe', (workspace) => {
    const backendTarget = copyInstallRouteFixture(workspace);
    mutate(
      path.join(backendTarget, 'routes', 'install.js'),
      '    if (!child.pid || recoveryProbeTimer || terminationConfirmed) return;',
      "    if (platform === 'win32' || !child.pid || recoveryProbeTimer || terminationConfirmed) return;",
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /toHaveBeenCalledTimes|Expected number of calls/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'releases a timed-out Windows install',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
  });

  runMutation('installer-os-process-lease', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '            reservations.push(await listenInstallerLease(candidate, netImpl));\n            continue;',
      '            reservations.push(await listenInstallerLease(candidate, netImpl));\n            break;',
    );
  }, 'test-installer-sources.js', /leaseProbe|31 !== 0|Expected values to be strictly equal/);

  runMutation('installer-persisted-transaction-recovery', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '                copy(item.backup, item.target, { rootDir: stDir, label: `恢复 ${item.label}` });',
      '                void item.backup;',
    );
  }, 'test-installer-sources.js', /interrupted install|Expected values to be strictly equal/);

  runMutation('installer-persisted-transaction-record-revalidation', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "    if (path.dirname(root) !== managedRoot || !/^transaction-[A-Za-z0-9_-]+$/.test(name)) {\n        throw new Error(`安装恢复路径不在受管事务目录中：${root}`);\n    }",
      '    void name;',
    );
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "    if (path.dirname(realpath) !== fs.realpathSync(managedRoot)) {\n        throw new Error(`安装恢复路径解析后超出受管事务目录：${root}`);\n    }",
      '    void managedRoot;',
    );
  }, 'test-installer-sources.js', /不在受管事务目录中/);

  runMutation('disk-budget-entrypoint-binding', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      'createManagedRunRoot({',
      'createManagedRunRoot /* budget bypass */ ({',
    );
  }, 'test-disk-run-guard.js', /missing managed disk run guard/);

  runMutation('red-team-offline-provenance', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      '    manifestSha256: sha256File(manifestPath),',
      "    manifestSha256: 'unbound',",
    );
  }, 'test-red-team-provenance.js', /manifest mutation must change bound identity|actual.*unbound/i);

  runMutation('red-team-offline-payload-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      '    assert.strictEqual(digest, expectedSha256, `offline payload hash mismatch: ${entry.path}`);',
      '    void digest; void expectedSha256;',
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|payload hash mismatch/);

  runMutation('red-team-source-fingerprint-latch', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      '      assert.strictEqual(readFingerprint(), fingerprint, `source changed during ${stage}`);',
      '      void stage;',
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|source changed during fixture/);

  runMutation('red-team-full-report-mode', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "  assert.strictEqual(report.mode, 'full', 'red-team acceptance rejects quick delivery reports');",
      '  void report.mode;',
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|rejects quick/);

  runMutation('red-team-ticket-must-be-unlinked', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "  assert.strictEqual(stat.nlink, 0, 'delivery snapshot ticket must be unlinked before use');",
      '  void stat.nlink;',
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|must be unlinked/);

  runMutation('release-snapshot-red-team-ble-runtime-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-release-snapshot.js'),
      "    runWithTicket('red-team', head, ['scripts/verify-red-team.js'], redTeamEnv);",
      "    runWithTicket('red-team', head, ['scripts/verify-red-team.js'], env);",
    );
  }, 'test-red-team-provenance.js', /red-team must use the verified BLE venv|does not match/);

  runMutation('red-team-ble-runtime-explicit-consumer-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "  const explicit = String(env.CUNZHI_BLE_PYTHON_BIN || '').trim();",
      '  const explicit = String(env.CUNZHI_BLE_PYTHON_BIN || expected).trim();',
    );
  }, 'test-red-team-provenance.js', /requires an explicit CUNZHI_BLE_PYTHON_BIN binding|Missing expected exception/);

  runMutation('red-team-ble-mutation-explicit-mode', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-ble-mutations.js'),
      '  if (redTeam) {',
      '  if (false && redTeam) {',
    );
  }, 'test-red-team-provenance.js', /require an explicit Python binding|Missing expected exception/);

  runMutation('red-team-ble-runtime-import-probe', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "    \"import json, sys, bleak; print(json.dumps({'executable': sys.executable, 'prefix': sys.prefix, 'bleakFile': bleak.__file__}))\",",
      "    \"import json, sys; print(json.dumps({'executable': sys.executable, 'prefix': sys.prefix, 'bleakFile': sys.executable}))\",",
    );
  }, 'test-red-team-provenance.js', /import json, sys, bleak|did not match/);

  runMutation('red-team-ble-runtime-probe-execution', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      `  const result = spawnImpl(python, [
    '-I',
    '-c',
    "import json, sys, bleak; print(json.dumps({'executable': sys.executable, 'prefix': sys.prefix, 'bleakFile': bleak.__file__}))",
  ], {
    cwd: path.resolve(root),
    env: { ...env, PYTHONNOUSERSITE: '1', PYTHONSAFEPATH: '1' },
    encoding: 'utf8',
  });`,
      `  const result = {
    status: 0,
    stdout: JSON.stringify({
      executable: expected,
      prefix: path.dirname(path.dirname(expected)),
      bleakFile: path.join(path.dirname(path.dirname(expected)), 'lib', 'python-fixture', 'site-packages', 'bleak', '__init__.py'),
    }),
    stderr: '',
  };`,
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|provenance probe must execute/);

  runMutation('red-team-required-runtime-report', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "    'red-team-ble-runtime-provenance',",
      '',
    );
  }, 'test-red-team-provenance.js', /exactly one BLE runtime provenance check|Got unwanted exception/);

  runMutation('release-snapshot-red-team-report-validation', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'release-report-collection.js'),
      '    const report = loadStagedDeliveryReport({ reportDir, reportName, root, runId, platform });',
      "    const report = JSON.parse(require('fs').readFileSync(require('path').join(reportDir, reportName), 'utf8'));",
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|Python hash is stale/);

  runMutation('release-snapshot-report-collector-callsite', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-release-snapshot.js'),
      `  stagedReports = collectStagedDeliveryReports({
    reportDir: privateReportDir,
    reportNames: sharedReportNames,
    root: snapshotRoot,
    runId,
  });`,
      `  stagedReports = new Map(sharedReportNames.map((reportName) => [
    reportName,
    JSON.parse(fs.readFileSync(path.join(privateReportDir, reportName), 'utf8')),
  ]));`,
    );
  }, 'test-red-team-provenance.js', /must use the dynamically tested report collection path|does not match/);

  runMutation('release-snapshot-backend-test-dependencies', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-release-snapshot.js'),
      "    ['integrations/control-panel/backend', false],",
      "    ['integrations/control-panel/backend', true],",
    );
  }, 'test-red-team-provenance.js', /must install Jest|does not match/);

  runMutation('offline-build-backend-test-dependencies', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'build-offline-assets.js'),
      "      { id: 'control-backend', source: path.join(SOURCE_ROOT, 'integrations', 'control-panel', 'backend'), omitDev: false },",
      "      { id: 'control-backend', source: path.join(SOURCE_ROOT, 'integrations', 'control-panel', 'backend'), omitDev: true },",
    );
  }, 'test-red-team-provenance.js', /must include backend test dependencies|does not match/);

  runMutation('release-snapshot-private-report-staging', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-release-snapshot.js'),
      '    ST_IOT_DELIVERY_REPORT_DIR: privateReportDir,',
      '    ST_IOT_DELIVERY_REPORT_DIR: sharedReportDir,',
    );
  }, 'test-red-team-provenance.js', /must stay private|does not match/);

  runMutation('release-snapshot-cleanup-before-publication', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-release-snapshot.js'),
      '  cleanupCoordinatorState();',
      '  void cleanupCoordinatorState;',
    );
  }, 'test-red-team-provenance.js', /must happen after coordinator cleanup|does not match/);

  runMutation('delivery-check-environment-isolation', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-delivery.js'),
      '    env: deliveryCheckEnvironmentFor(check.id),',
      '    env: process.env,',
    );
  }, 'test-red-team-provenance.js', /per-check environment policy|does not match/);

  runMutation('delivery-environment-inheritance-scope', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'delivery-check-environment.js'),
      "const DELIVERY_CHECK_INHERITED_KEYS = Object.freeze({\n  'ble-runtime':",
      "const DELIVERY_CHECK_INHERITED_KEYS = Object.freeze({\n  'fresh-plugin-install': Object.freeze(['ST_IOT_OFFLINE_ASSETS']),\n  'ble-runtime':",
    );
  }, 'test-red-team-provenance.js', /Expected values to be strictly deep-equal|fresh-plugin-install/);

  runMutation('environment-alias-conflict-rejection', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'delivery-check-environment.js'),
      `    if (previous && previous.value !== value) {
      throw new Error(\`conflicting environment aliases for \${canonicalKey}: \${previous.key} and \${key}\`);
    }`,
      '    void previous;',
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|conflicting environment aliases for PATH/);

  runMutation('release-snapshot-environment-alias-conflict', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-release-snapshot.js'),
      `    if (previous && previous.value !== value) {
      throw new Error(\`conflicting coordinator environment aliases for \${canonicalKey}: \${previous.key} and \${key}\`);
    }`,
      '    void previous;',
    );
  }, 'test-red-team-provenance.js', /release coordinator must reject conflicting case aliases/);

  runMutation('red-team-check-environment-isolation', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-install-clean-room.js'), path.join(workspace, 'test-install-clean-room.js'));
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-red-team.js'),
      '    env: redTeamCheckEnvironmentFor(id, process.env, options.env),',
      '    env: { ...process.env, ...options.env },',
    );
  }, 'test-red-team-provenance.js', /every red-team child must use the per-check environment policy/);

  runMutation('red-team-environment-inheritance-scope', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-install-clean-room.js'), path.join(workspace, 'test-install-clean-room.js'));
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'delivery-check-environment.js'),
      "const RED_TEAM_CHECK_INHERITED_KEYS = Object.freeze({\n  'ble-mutation-negative-controls':",
      "const RED_TEAM_CHECK_INHERITED_KEYS = Object.freeze({\n  'clean-room-integrated-install': Object.freeze(['ST_IOT_OFFLINE_ASSETS']),\n  'ble-mutation-negative-controls':",
    );
  }, 'test-red-team-provenance.js', /clean-room-integrated-install leaked ST_IOT_OFFLINE_ASSETS/);

  runMutation('red-team-explicit-override-precedence', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'delivery-check-environment.js'),
      `  return {
    ...createDeliveryCheckEnvironment(source, RED_TEAM_CHECK_INHERITED_KEYS[checkId] || []),
    ...createDeliveryCheckEnvironment(overrides, overrideKeys),
  };`,
      `  return {
    ...createDeliveryCheckEnvironment(overrides, overrideKeys),
    ...createDeliveryCheckEnvironment(source, RED_TEAM_CHECK_INHERITED_KEYS[checkId] || []),
  };`,
    );
  }, 'test-red-team-provenance.js', /isolated\/audit-home/);

  runMutation('red-team-npm-audit-environment', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-red-team.js'),
      '      ], { cwd: path.resolve(root, directory), timeout: 180_000, env: npmAuditEnvironment.env });',
      '      ], { cwd: path.resolve(root, directory), timeout: 180_000 });',
    );
  }, 'test-red-team-provenance.js', /dependency audits must use and clean an isolated npm environment/);

  runMutation('red-team-npm-runtime-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-red-team.js'),
      '      run(`dependency-audit:${directory}`, npmAuditRuntime.node, [',
      "      run(`dependency-audit:${directory}`, process.platform === 'win32' ? 'npm.cmd' : 'npm', [",
    );
  }, 'test-red-team-provenance.js', /dependency audits must execute and report a private hashed npm implementation snapshot/);

  runMutation('red-team-npm-private-runtime-snapshot', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-red-team.js'),
      '    const npmAuditRuntime = createNpmAuditRuntimeSnapshot({',
      '    const npmAuditRuntime = inspectNpmAuditRuntime({',
    );
  }, 'test-red-team-provenance.js', /dependency audits must execute and report a private hashed npm implementation snapshot/);

  runMutation('red-team-npm-report-directory-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "  assert.strictEqual(path.dirname(parent), trustedReportDir, 'red-team report npm runtime escaped the private report directory');",
      '  void trustedReportDir;',
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|escaped the private report directory/);

  runMutation('red-team-npm-trusted-source-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      `  const trustedSource = resolveNpmAuditRuntime({
    nodeExecutable: trustedNode,
    npmPackageRoot: trustedNpmPackageRoot,
  });
  for (const field of [
    'nodeSha256', 'npmCliSha256', 'npmPackageContentSha256', 'npmPackageFileCount',
    'npmPackageDirectoryCount', 'npmPackageTotalBytes',
  ]) {
    assert.strictEqual(runtime[field], trustedSource[field], \`red-team report npm audit \${field} does not match the trusted source\`);
  }`,
      '  void trustedNpmPackageRoot;',
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|does not match the trusted source/);

  runMutation('red-team-npm-fixed-guard-content', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "  assert.strictEqual(fs.readFileSync(moduleGuard, 'utf8'), NPM_AUDIT_MODULE_GUARD_SOURCE, 'red-team report npm module guard content is untrusted');",
      '  void NPM_AUDIT_MODULE_GUARD_SOURCE;',
    );
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "  assert.strictEqual(fs.readFileSync(esmModuleGuard, 'utf8'), NPM_AUDIT_ESM_GUARD_SOURCE, 'red-team report npm ESM module guard content is untrusted');",
      '  void NPM_AUDIT_ESM_GUARD_SOURCE;',
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|module guard content is untrusted/);

  runMutation('red-team-npm-module-guard', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-red-team.js'),
      "        '--require', npmAuditRuntime.moduleGuard,\n",
      '',
    );
  }, 'test-red-team-provenance.js', /dependency audits must execute and report a private hashed npm implementation snapshot/);

  runMutation('red-team-npm-esm-module-guard', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      '  "  assertInside(fileURLToPath(resolved));",',
      '  "  void resolved;",',
    );
  }, 'test-red-team-provenance.js', /npm audit ESM module guard allowed an ancestor dependency/);

  runMutation('red-team-npm-esm-runtime-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-red-team.js'),
      "        '--experimental-loader', npmAuditRuntime.esmModuleGuard,\n",
      '',
    );
  }, 'test-red-team-provenance.js', /dependency audits must execute and report a private hashed npm implementation snapshot/);

  runMutation('red-team-npm-tree-report-binding', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "    'npmPackageRoot', 'npmPackageTreeSha256', 'npmPackageContentSha256', 'npmPackageFileCount',",
      "    'npmPackageRoot', 'npmPackageContentSha256', 'npmPackageFileCount',",
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|npmPackageTreeSha256 is stale/);

  runMutation('red-team-required-npm-runtime-report', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-red-team.js'),
      "    checks.push({ id: 'npm-audit-runtime-provenance', ok: true, ...npmAuditRuntimeEvidence });",
      '    void npmAuditRuntime;',
    );
  }, 'test-red-team-provenance.js', /dependency audits must execute and report a private hashed npm implementation snapshot/);

  runMutation('release-snapshot-validated-npm-cleanup', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-release-snapshot.js'),
      '    cleanupValidatedNpmAuditRuntime({ reportDir: privateReportDir, report: redTeamReport, cwd: snapshotRoot });',
      '    void redTeamReport;',
    );
  }, 'test-red-team-provenance.js', /the validated npm runtime must be removed before coordinator cleanup and pass publication/);

  runMutation('release-snapshot-failure-npm-cleanup', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'verify-release-snapshot.js'),
      '    cleanupNpmAuditRuntimeSnapshots(privateReportDir);\n    if (cleanupRunRoot) {\n      managedRun.cleanup();',
      '    if (cleanupRunRoot) {\n      managedRun.cleanup();',
    );
  }, 'test-red-team-provenance.js', /failure cleanup must restore and remove read-only npm runtime snapshots/);

  runMutation('clean-room-test-environment-isolation', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-install-clean-room.js'), path.join(workspace, 'test-install-clean-room.js'));
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'test-install-clean-room.js'),
      '      ...createDeliveryCheckEnvironment(process.env),',
      '      ...process.env,',
    );
  }, 'test-red-team-provenance.js', /directly runnable clean-room test must reject inherited release inputs/);

  runMutation('offline-mutation-fixture-callsite', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'test-install-offline-clean-room.js'),
      '  makeOfflineFixtureWritable(offlineFixture);',
      '  void offlineFixture;',
    );
  }, 'test-red-team-provenance.js', /strict offline mutations must operate on a writable test-owned copy/);

  runMutation('offline-mutation-fixture-writable', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'offline-test-fixture.js'),
      '  fs.chmodSync(root, 0o600);',
      '  void root;',
    );
  }, 'test-red-team-provenance.js', /EACCES|permission denied/i);

  runMutation('red-team-private-offline-snapshot', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      '      root: snapshotRoot,',
      '      root: sourceRoot,',
    );
  }, 'test-red-team-provenance.js', /offline bundle identity changed|payload size mismatch|payload hash mismatch/);

  runMutation('red-team-offline-identity-comparison', (workspace) => {
    copyScripts(workspace);
    fs.copyFileSync(path.join(rootDir, 'test-red-team-provenance.js'), path.join(workspace, 'test-red-team-provenance.js'));
    mutate(
      path.join(workspace, 'scripts', 'red-team-offline-evidence.js'),
      "  assert.deepStrictEqual(after, before, 'offline bundle identity changed during red-team acceptance');",
      '  void before; void after;',
    );
  }, 'test-red-team-provenance.js', /Missing expected exception|offline bundle identity changed/);

  assert.strictEqual(new Set(results).size, results.length, 'installer hardening mutation ids must be unique');
  assert.deepStrictEqual(results, EXPECTED_MUTATION_IDS, 'installer hardening mutation set or order changed');
  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: results,
  }, null, 2));
} finally {
  managedRun.cleanup();
}
