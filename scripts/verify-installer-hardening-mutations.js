#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-installer-hardening-mutations-'));
const results = [];

function mutate(file, from, to) {
  const source = fs.readFileSync(file, 'utf8');
  const mutated = source.replace(from, to);
  assert.notStrictEqual(mutated, source, `mutation was not applied: ${file}`);
  fs.writeFileSync(file, mutated, 'utf8');
}

function runMutation(id, prepare, testFile, expectedOutput) {
  const workspace = path.join(tempRoot, id);
  fs.mkdirSync(workspace, { recursive: true });
  prepare(workspace);
  const result = spawnSync(process.execPath, [testFile], {
    cwd: workspace,
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 8 * 1024 * 1024,
  });
  const output = `${result.stdout || ''}\n${result.stderr || ''}`;
  assert.notStrictEqual(result.status, 0, `${id} regression mutation unexpectedly passed`);
  assert.doesNotMatch(output, /MODULE_NOT_FOUND|Cannot find module/, `${id} fixture failed before exercising the guard`);
  assert.match(output, expectedOutput, `${id} failed for an unrelated reason`);
  results.push(id);
}

function copyScripts(workspace) {
  fs.cpSync(path.join(rootDir, 'scripts'), path.join(workspace, 'scripts'), { recursive: true });
}

function copyInstallerFixture(workspace) {
  copyScripts(workspace);
  for (const file of [
    '.env.example', 'index.js', 'package.json', 'package-lock.json',
    'install.sh', 'install-integrated.sh', 'install-integrated.cmd',
    'install-macos.command', 'install-windows.sh', 'install-windows.cmd', 'install-windows.ps1',
    'test-smoke.js', 'test-install.js', 'test-installer-node.js',
    'test-installer-runtime.js', 'test-installer-sources.js', 'test-node-bootstrap.js',
    'test-sillytavern-acquisition.js',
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

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: results,
  }, null, 2));
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
