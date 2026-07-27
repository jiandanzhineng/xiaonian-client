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
  'installer-rollback-backup-digest',
  'installer-rollback-atomic-copy',
  'installer-rollback-durable-stage',
  'installer-rollback-finalize-resume',
  'installer-recovery-error-metadata',
  'installer-recovery-lock-inventory',
  'installer-recovery-target-uniqueness',
  'installer-recovery-durable-stage',
  'installer-recovery-two-phase-order',
  'installer-recovery-finalize-empty-inventory',
  'installer-recovery-finalize-phase',
  'installer-recovery-partial-resume',
  'installer-fsync-failure-closed',
  'installer-windows-fsync-write-handle',
  'installer-transactions-root-durability',
  'installer-transaction-parent-durability',
  'installer-transaction-process-identity',
  'installer-recovery-removed-target-durability',
  'installer-recovery-lock-field-integrity',
  'installer-ready-before-recovery',
  'installer-ready-before-target-work',
  'installer-ready-no-parent-identity-probe',
  'installer-ready-close-unlock',
  'installer-ready-message-identity',
  'installer-ready-ack-binding',
  'installer-ready-ack-callback-order',
  'installer-http-timeout-tree-lock',
  'installer-windows-timeout-recovery-probe',
  'installer-os-process-lease',
  'installer-lease-probe-absolute-deadline',
  'installer-lease-request-fragmentation',
  'installer-lock-process-identity',
  'installer-activity-identity-async',
  'installer-activity-live-lock-race',
  'installer-activity-cache-order',
  'installer-activity-cache-failure-order',
  'installer-activity-inflight-order',
  'installer-activity-inflight-cache-priority',
  'installer-windows-process-identity',
  'installer-windows-recovery-identity',
  'installer-progress-authority-order',
  'installer-progress-current-task-handoff',
  'installer-progress-uncertain-resolution',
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
    const execute = () => spawnSync(options.command || process.execPath, options.args || [testFile], {
      cwd: options.cwd ? path.join(workspace, options.cwd) : workspace,
      env: { ...process.env, ...(options.env || {}) },
      encoding: 'utf8',
      timeout: 120_000,
      maxBuffer: 8 * 1024 * 1024,
    });
    if (options.baselinePrepare) {
      options.baselinePrepare(workspace);
      const baseline = execute();
      const baselineOutput = `${baseline.stdout || ''}\n${baseline.stderr || ''}`;
      assert.strictEqual(baseline.status, 0, `${id} unmutated fixture failed before mutation:\n${baselineOutput}`);
    }
    prepare(workspace);
    const result = execute();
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

function copyInstallerProgressFixture(workspace) {
  const controlPanelSource = path.join(rootDir, 'integrations', 'control-panel');
  const controlPanelTarget = path.join(workspace, 'integrations', 'control-panel');
  for (const relative of [
    path.join('frontend', 'src', 'views', 'SetupAssistantView.vue'),
    path.join('tools', 'test-installer-progress-race.js'),
  ]) {
    const target = path.join(controlPanelTarget, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(controlPanelSource, relative), target);
  }
  fs.symlinkSync(
    path.join(controlPanelSource, 'frontend', 'node_modules'),
    path.join(controlPanelTarget, 'frontend', 'node_modules'),
    'dir',
  );
  return controlPanelTarget;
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

  runMutation('installer-rollback-backup-digest', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '                        if (hashManagedBackup(item.backup) !== item.backupSha256) {',
      '                        if (false) {',
    );
  }, 'test-installer-sources.js', /Missing expected exception|digest failure|Expected values to be strictly equal/);

  runMutation('installer-rollback-atomic-copy', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '                        copy(item.backup, item.target, { rootDir: stDir, label: `恢复 ${item.label}` });',
      '                        fs.cpSync(item.backup, item.target, { recursive: true, force: true });',
    );
  }, 'test-installer-sources.js', /rollback fault injection must fail|Missing expected exception/);

  runMutation('installer-rollback-durable-stage', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "                writeManifest('recovered');\n                const recoveredRecord = readInstallTransactionRecord(backupRoot);",
      "                writeManifest('active');\n                const recoveredRecord = readInstallTransactionRecord(backupRoot);",
    );
  }, 'test-installer-sources.js', /安装恢复完成状态未能持久化|INSTALL_RECOVERY_INCOMPLETE|finalize-pending|recovered|Expected values to be strictly equal/);

  runMutation('installer-rollback-finalize-resume', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "                recoveryPhase = 'finalize-pending';\n                finalizeRecoveredInstallTransactions([recoveredRecord]);",
      '                finalizeRecoveredInstallTransactions([recoveredRecord]);',
    );
  }, 'test-installer-sources.js', /finalize-pending|Expected values to be strictly equal/);

  runMutation('installer-recovery-error-metadata', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '        aggregate.recoveryPaths = paths;',
      '        void paths;',
    );
  }, 'test-installer-sources.js', /recoveryPaths|deep-equal|deepStrictEqual/);

  runMutation('installer-recovery-lock-inventory', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "            throw new Error('安装锁恢复路径与私有事务扫描结果不一致');",
      '            void inheritedPaths;',
    );
  }, 'test-installer-sources.js', /INSTALL_RECOVERY_LOCK_INVENTORY_GUARD_MISSING/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-recovery-target-uniqueness', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '            if (seenTargets.has(target)) {',
      '            if (false) {',
    );
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '        if (seenTargets.size !== allowedTargets.size\n            || [...allowedTargets.keys()].some((target) => !seenTargets.has(target))) {',
      '        if (false) {',
    );
  }, 'test-installer-sources.js', /INSTALL_RECOVERY_TARGET_SET_GUARD_MISSING/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-recovery-durable-stage', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "            status: 'recovered',",
      "            status: 'active',",
    );
  }, 'test-installer-sources.js', /INSTALL_RECOVERY_DURABLE_STAGE_GUARD_MISSING/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-recovery-two-phase-order', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '        if (installLock?.recoveryRequired === true) {\n            await Promise.resolve(installLock.clearRecoveryRequired());\n        }\n        finalizationStarted = true;\n        finalizeTransactions(interrupted);',
      '        finalizationStarted = true;\n        finalizeTransactions(interrupted);\n        if (installLock?.recoveryRequired === true) {\n            await Promise.resolve(installLock.clearRecoveryRequired());\n        }',
    );
  }, 'test-installer-sources.js', /INSTALL_RECOVERY_TWO_PHASE_ORDER_GUARD_MISSING/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-recovery-finalize-empty-inventory', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '        const recoveryPaths = remainingPathsVerified && remainingPaths.length\n            ? remainingPaths\n            : fallbackPaths;',
      '        const recoveryPaths = remainingPathsVerified\n            ? remainingPaths\n            : fallbackPaths;',
    );
  }, 'test-installer-sources.js', /69 !== 0|"status":69|Expected values to be strictly equal/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-recovery-finalize-phase', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "        const recoveryPhase = finalizationStarted ? 'finalize-pending' : 'restore';",
      "        const recoveryPhase = 'restore';",
    );
  }, 'test-installer-sources.js', /69 !== 0|"status":69|Expected values to be strictly equal/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-recovery-partial-resume', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "        if (current.status === 'recovered') continue;",
      "        if (false) continue;",
    );
  }, 'test-installer-sources.js', /INSTALL_RECOVERY_PARTIAL_RESUME_GUARD_MISSING/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-fsync-failure-closed', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '    if (failures.length) {\n        const codes = failures.map((error) => error?.code).filter(Boolean).join(\', \');',
      '    if (false) {\n        const codes = failures.map((error) => error?.code).filter(Boolean).join(\', \');',
    );
  }, 'test-installer-sources.js', /Missing expected exception/);

  runMutation('installer-windows-fsync-write-handle', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "        descriptor = openSync(target, platform === 'win32' ? 'r+' : 'r');",
      "        descriptor = openSync(target, 'r');",
    );
  }, 'test-installer-sources.js', /r\+|Expected values to be strictly equal/);

  runMutation('installer-transactions-root-durability', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '        syncPath(candidate);\n        syncPath(path.dirname(candidate));',
      '        syncPath(candidate);',
    );
  }, 'test-installer-sources.js', /deep-equal|deepStrictEqual|durableSyncCalls/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-transaction-parent-durability', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '    syncTransactionParent(transactionsRoot);',
      '    void transactionsRoot;',
    );
  }, 'test-installer-sources.js', /transactionParentSync|Expected values to be strictly equal/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-transaction-process-identity', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '        if (installLockOwnerIsAlive(current.manifest)) {',
      '        if (processIsAlive(current.pid)) {',
    );
  }, 'test-installer-sources.js', /所属进程仍在运行|a reused live PID|Expected values to be strictly equal/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-recovery-removed-target-durability', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '    syncAfterRemoval(rootDir, target, label);',
      '    void syncAfterRemoval;',
    );
  }, 'test-installer-sources.js', /Missing expected exception|removalSyncAttempted/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-recovery-lock-field-integrity', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '            recoveryRequired: true,\n            recoveryPaths,\n            recoveryPhase,',
      '            recoveryRequired: true,\n            recoveryPaths,\n            ...details,\n            recoveryPhase,',
    );
  }, 'test-installer-sources.js', /must not overwrite lock field|tampered-target|Expected values to be strictly equal/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-ready-before-recovery', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '    const announced = await announceInstallerReady(installLock, processImpl, { timeoutMs: readyTimeoutMs });\n    const recovered = await recoverInterrupted(installLock);',
      '    const recovered = await recoverInterrupted(installLock);\n    const announced = await announceInstallerReady(installLock, processImpl, { timeoutMs: readyTimeoutMs });',
    );
  }, 'test-installer-sources.js', /INSTALL_READY_BEFORE_RECOVERY_GUARD_MISSING/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-ready-before-target-work', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '        await prepareInstallerAfterLock(installLock);',
      '        void installLock;',
    );
  }, 'test-installer-sources.js', /main must establish the installer ready boundary/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-ready-no-parent-identity-probe', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      '  activeInstall = task;',
      "  activeInstall = task;\n  if (platform === 'win32' && child.pid) void processIdentityProbe(child.pid, { platform: 'win32' });",
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /INSTALL_READY_PARENT_IDENTITY_PROBE_GUARD_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'never probes or taskkills a Windows PID before ready',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-ready-close-unlock', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      '    if (!task.handshakeReady) {\n      releaseActiveInstall();\n      return;\n    }',
      '    if (!task.handshakeReady) return;',
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /INSTALL_READY_CLOSE_UNLOCK_GUARD_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'never probes or taskkills a Windows PID before ready',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-ready-message-identity', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      ' || message.pid !== pid)',
      ')',
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /INSTALL_READY_MESSAGE_IDENTITY_GUARD_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'rejects malformed installer ready identity',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-ready-ack-binding', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      'child.send({ type: INSTALLER_READY_ACK_TYPE, nonce: ready.nonce },',
      "child.send({ type: INSTALLER_READY_ACK_TYPE, nonce: '00000000-0000-4000-8000-000000000000' },",
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /INSTALL_READY_ACK_BINDING_GUARD_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'starts explicit offline mode only after a fresh complete-bundle verification',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-ready-ack-callback-order', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      '    task.ackPending = true;',
      '    task.handshakeReady = true;',
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /INSTALL_READY_ACK_CALLBACK_ORDER_GUARD_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'does not report success when close arrives before the ready ACK failure callback',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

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

  runMutation('installer-lease-probe-absolute-deadline', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "        deadline = setTimeout(() => finish('uncertain'), INSTALLER_LEASE_PROBE_TIMEOUT_MS);",
      '        void INSTALLER_LEASE_PROBE_TIMEOUT_MS;',
    );
  }, 'test-installer-sources.js', /leaseProbe|timed out|ETIMEDOUT|Expected values to be strictly equal/i);

  runMutation('installer-lease-request-fragmentation', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      "                request = `${request}${String(chunk)}`.slice(-256);",
      '                request = String(chunk).slice(-256);',
    );
  }, 'test-installer-sources.js', /42 !== 0|\"status\":42|Expected values to be strictly equal/);

  runMutation('installer-lock-process-identity', (workspace) => {
    copyInstallerFixture(workspace);
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      '    return !actualIdentity || actualIdentity === expectedIdentity;',
      '    return true;',
    );
  }, 'test-installer-sources.js', /reused live PID|true !== false|Expected values to be strictly equal/);

  runMutation('installer-activity-identity-async', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      [
        '        : await inspectGlobalInstallLockAsync({',
        '            lock: lockRecord,',
        '            captureIdentity: options.captureIdentity,',
        '        });',
      ].join('\n'),
      '        : inspectGlobalInstallLock({ stateRoot: options.stateRoot });',
    );
  }, 'test-installer-sources.js', /40 !== 0|\"status\":40/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-activity-live-lock-race', (workspace) => {
    mutate(
      path.join(workspace, 'scripts', 'install-plugin.js'),
      [
        '    const uncertain = !lease.active && (',
        '        lock.ownerAlive',
        '        || (lease.uncertain && lease.inactivePorts.length === 0)',
        '    );',
      ].join('\n'),
      [
        '    const uncertain = !lease.active',
        '        && lease.uncertain',
        '        && (lock.ownerAlive || lease.inactivePorts.length === 0);',
      ].join('\n'),
    );
  }, 'test-installer-sources.js', /47 !== 0|\"status\":47/, {
    baselinePrepare: copyInstallerFixture,
  });

  runMutation('installer-activity-cache-order', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      '      if (superseding) return superseding;',
      '      void superseding;',
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /INSTALL_ACTIVITY_SUCCESS_ORDER_GUARD_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'does not let an older fresh activity inspection overwrite a newer cache result',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-activity-cache-failure-order', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      '    return Promise.reject(installActivityCheckError());',
      '    return null;',
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /INSTALL_ACTIVITY_FAILURE_BARRIER_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'fails older callers closed after a newer fresh activity inspection fails',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-activity-inflight-order', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      '  externalInstallInspectionInFlight = { sequence: inspectionSequence, promise: inspection };',
      '  if (!fresh) externalInstallInspectionInFlight = { sequence: inspectionSequence, promise: inspection };',
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /INSTALL_ACTIVITY_INFLIGHT_ORDER_GUARD_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'does not let an older shared failure discard a newer fresh activity inspection',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-activity-inflight-cache-priority', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      [
        '  if (!fresh && externalInstallInspectionInFlight) return externalInstallInspectionInFlight.promise;',
        '  if (!fresh && externalInstallStatusCache?.expiresAtMs > now) {',
        '    return externalInstallStatusCache.result;',
        '  }',
      ].join('\n'),
      [
        '  if (!fresh && externalInstallStatusCache?.expiresAtMs > now) {',
        '    return externalInstallStatusCache.result;',
        '  }',
        '  if (!fresh && externalInstallInspectionInFlight) return externalInstallInspectionInFlight.promise;',
      ].join('\n'),
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /INSTALL_ACTIVITY_INFLIGHT_CACHE_PRIORITY_GUARD_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'prefers a newer in-flight fresh inspection over a still-valid older cache entry',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-windows-process-identity', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      '  if (expectedIdentity) {',
      '  if (false) {',
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /WINDOWS_INSTALLER_PID_REUSE_GUARD_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'refuses to stop an unrelated Windows process after installer PID reuse',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-windows-recovery-identity', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'backend', 'routes', 'install.js'),
      '        processIdentity: task.processIdentity,',
      "        processIdentity: '',",
    );
  }, path.join('integrations', 'control-panel', 'backend', 'tests', 'installRoutes.test.js'), /WINDOWS_RECOVERY_PROCESS_IDENTITY_MISSING/, {
    command: process.execPath,
    args: [
      path.join(rootDir, 'integrations', 'control-panel', 'backend', 'node_modules', 'jest', 'bin', 'jest.js'),
      '--runInBand',
      '--testNamePattern',
      'releases a timed-out Windows install only after the process-tree probe confirms exit',
      path.join('tests', 'installRoutes.test.js'),
    ],
    cwd: path.join('integrations', 'control-panel', 'backend'),
    baselinePrepare: copyInstallRouteFixture,
  });

  runMutation('installer-progress-authority-order', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'frontend', 'src', 'views', 'SetupAssistantView.vue'),
      '  if (authority > sillyTavernProgressAppliedAuthority) sillyTavernProgressAppliedAuthority = authority',
      '  void authority',
    );
  }, path.join('tools', 'test-installer-progress-race.js'), /an older 409 POST response must not replace a newer authoritative task/, {
    cwd: path.join('integrations', 'control-panel'),
    baselinePrepare: copyInstallerProgressFixture,
  });

  runMutation('installer-progress-current-task-handoff', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'frontend', 'src', 'views', 'SetupAssistantView.vue'),
      '        allowTaskSwitch: true,\n        authority,',
      '        allowTaskSwitch: false,\n        authority,',
    );
  }, path.join('tools', 'test-installer-progress-race.js'), /authoritative GET must attach to the current backend task/, {
    cwd: path.join('integrations', 'control-panel'),
    baselinePrepare: copyInstallerProgressFixture,
  });

  runMutation('installer-progress-uncertain-resolution', (workspace) => {
    mutate(
      path.join(workspace, 'integrations', 'control-panel', 'frontend', 'src', 'views', 'SetupAssistantView.vue'),
      "    && current.code === 'INSTALL_ACTIVITY_UNCERTAIN'",
      '    && false',
    );
  }, path.join('tools', 'test-installer-progress-race.js'), /newer authoritative lease snapshot must resolve uncertainty/, {
    cwd: path.join('integrations', 'control-panel'),
    baselinePrepare: copyInstallerProgressFixture,
  });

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
