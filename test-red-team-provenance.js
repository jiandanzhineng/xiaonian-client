#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const {
  assertFullDeliveryReport,
  assertOfflineBundleUnchanged,
  assertRedTeamReport,
  createFingerprintGuard,
  createOfflineBundleSnapshot,
  expectedBleRuntimePython,
  expectedPortablePython,
  expectedRedTeamCheckIds,
  inspectRedTeamBleRuntime,
  offlineBundleEvidence,
  readUnlinkedTicket,
} = require('./scripts/red-team-offline-evidence');
const {
  DELIVERY_CHECK_INHERITED_KEYS,
  deliveryCheckEnvironmentFor,
} = require('./scripts/delivery-check-environment');
const { collectStagedDeliveryReports } = require('./scripts/release-report-collection');
const { selectBleMutationPython } = require('./scripts/verify-ble-mutations');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-red-team-provenance-'));
const manifestPath = path.join(tempDir, 'offline-assets.json');

function childEnvironment(env) {
  const result = spawnSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(process.env))'], {
    env,
    encoding: 'utf8',
  });
  assert.strictEqual(result.status, 0, result.stderr || 'environment sentinel failed');
  return JSON.parse(result.stdout);
}

function environmentHas(env, key) {
  const expected = key.toUpperCase();
  return Object.keys(env).some((candidate) => candidate.toUpperCase() === expected);
}

try {
  assert.deepStrictEqual(DELIVERY_CHECK_INHERITED_KEYS, {
    'ble-runtime': [
      'ST_IOT_REQUIRE_OFFLINE',
      'ST_IOT_DISABLE_MIRRORS',
      'ST_IOT_PYTHON_RUNTIME_ARCHIVE',
      'ST_IOT_PYTHON_WHEELHOUSE',
      'CUNZHI_BLE_PYTHON_BIN',
    ],
  });
  const coordinatorEnvironment = {
    PATH: process.env.PATH || '',
    HOME: tempDir,
    LANG: 'C',
    ST_IOT_OFFLINE_ASSETS: '/private/offline-assets',
    ST_IOT_REQUIRE_OFFLINE: '1',
    ST_IOT_DISABLE_MIRRORS: '1',
    ST_IOT_DELIVERY_RUN_ID: 'must-not-leak',
    ST_IOT_PYTHON_RUNTIME_ARCHIVE: '/private/python.tar.gz',
    ST_IOT_PYTHON_WHEELHOUSE: '/private/wheels',
    st_iot_node_url: 'https://hostile.invalid/node.tar.gz',
    CUNZHI_BLE_PYTHON_BIN: '/private/python',
    npm_config_cache: '/host/cache',
    UNRELATED_SENTINEL: 'must-not-leak',
  };
  const ordinaryEnvironment = childEnvironment(deliveryCheckEnvironmentFor('plugin', coordinatorEnvironment));
  for (const key of ['ST_IOT_REQUIRE_OFFLINE', 'st_iot_node_url', 'CUNZHI_BLE_PYTHON_BIN', 'npm_config_cache', 'UNRELATED_SENTINEL']) {
    assert.strictEqual(environmentHas(ordinaryEnvironment, key), false, `ordinary check leaked ${key}`);
  }
  const freshEnvironment = childEnvironment(deliveryCheckEnvironmentFor('fresh-plugin-install', coordinatorEnvironment));
  for (const key of ['ST_IOT_OFFLINE_ASSETS', 'ST_IOT_REQUIRE_OFFLINE', 'ST_IOT_DISABLE_MIRRORS', 'ST_IOT_DELIVERY_RUN_ID', 'CUNZHI_BLE_PYTHON_BIN']) {
    assert.strictEqual(environmentHas(freshEnvironment, key), false, `online fresh check leaked ${key}`);
  }
  const bleEnvironment = childEnvironment(deliveryCheckEnvironmentFor('ble-runtime', coordinatorEnvironment));
  assert.strictEqual(bleEnvironment.ST_IOT_PYTHON_RUNTIME_ARCHIVE, '/private/python.tar.gz');
  assert.strictEqual(bleEnvironment.ST_IOT_PYTHON_WHEELHOUSE, '/private/wheels');
  assert.strictEqual(bleEnvironment.CUNZHI_BLE_PYTHON_BIN, '/private/python');
  assert.strictEqual(environmentHas(bleEnvironment, 'ST_IOT_OFFLINE_ASSETS'), false);
  assert.strictEqual(environmentHas(bleEnvironment, 'st_iot_node_url'), false);

  const payloads = [
    { path: 'archive-a.zip', body: 'archive a' },
    { path: 'nested/archive-b.zip', body: 'archive b' },
  ];
  for (const payload of payloads) {
    const file = path.join(tempDir, payload.path);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, payload.body);
  }
  const manifest = {
    platformKey: 'darwin-arm64',
    sourceCommit: 'fixture-commit',
    files: payloads.map((payload) => ({
      path: payload.path,
      size: Buffer.byteLength(payload.body),
      sha256: crypto.createHash('sha256').update(payload.body).digest('hex'),
    })),
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const before = offlineBundleEvidence(tempDir);
  assert.strictEqual(before.platformKey, 'darwin-arm64');
  assert.strictEqual(before.sourceCommit, 'fixture-commit');
  assert.strictEqual(before.fileCount, 2);
  assert.strictEqual(before.totalBytes, payloads.reduce((sum, payload) => sum + Buffer.byteLength(payload.body), 0));
  assert.match(before.manifestSha256, /^[a-f0-9]{64}$/);
  assert.match(before.payloadSha256, /^[a-f0-9]{64}$/);
  assert.doesNotThrow(() => assertOfflineBundleUnchanged(before, offlineBundleEvidence(tempDir)));

  manifest.sourceCommit = 'fixture-commit-2';
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const after = offlineBundleEvidence(tempDir);
  assert.notStrictEqual(after.manifestSha256, before.manifestSha256, 'manifest mutation must change bound identity');
  assert.throws(
    () => assertOfflineBundleUnchanged(before, after),
    /offline bundle identity changed/,
  );

  manifest.sourceCommit = 'fixture-commit';
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(path.join(tempDir, payloads[0].path), 'tampered!');
  assert.throws(() => offlineBundleEvidence(tempDir), /payload hash mismatch/);
  fs.writeFileSync(path.join(tempDir, payloads[0].path), payloads[0].body);

  const snapshot = createOfflineBundleSnapshot(tempDir);
  try {
    fs.writeFileSync(path.join(tempDir, payloads[0].path), 'source changed after snapshot');
    assert.doesNotThrow(() => assertOfflineBundleUnchanged(snapshot.evidence, offlineBundleEvidence(snapshot.root)));
  } finally {
    snapshot.cleanup();
  }
  fs.writeFileSync(path.join(tempDir, payloads[0].path), payloads[0].body);

  let currentFingerprint = 'fingerprint-a';
  const sourceGuard = createFingerprintGuard(() => currentFingerprint);
  assert.strictEqual(sourceGuard.fingerprint, 'fingerprint-a');
  sourceGuard.assertUnchanged('fixture');
  currentFingerprint = 'fingerprint-b';
  assert.throws(() => sourceGuard.assertUnchanged('fixture'), /source changed during fixture/);

  const requiredChecks = ['full-a', 'full-b'];
  const fullReport = {
    schemaVersion: 1,
    mode: 'full',
    runId: 'run-a',
    overall: 'pass',
    branch: 'fixture-branch',
    sourceFingerprint: 'fingerprint-a',
    results: requiredChecks.map((id) => ({ id, ok: true, status: 'mock-tested' })),
  };
  const fullReportContract = {
    runId: 'run-a',
    branch: 'fixture-branch',
    sourceFingerprint: 'fingerprint-a',
    requiredChecks,
  };
  assert.doesNotThrow(() => assertFullDeliveryReport(fullReport, fullReportContract));
  assert.throws(() => assertFullDeliveryReport({ ...fullReport, mode: 'quick' }, fullReportContract), /rejects quick/);
  assert.throws(() => assertFullDeliveryReport({ ...fullReport, runId: 'run-b' }, fullReportContract), /different verification run/);
  assert.throws(() => assertFullDeliveryReport({ ...fullReport, results: fullReport.results.slice(0, 1) }, fullReportContract), /missing or reorders/);

  const linkedTicketPath = path.join(tempDir, 'linked-ticket.json');
  fs.writeFileSync(linkedTicketPath, JSON.stringify({ purpose: 'fixture' }), { mode: 0o600 });
  const linkedTicketFd = fs.openSync(linkedTicketPath, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    assert.throws(() => readUnlinkedTicket(linkedTicketFd), /must be unlinked/);
    fs.unlinkSync(linkedTicketPath);
    assert.deepStrictEqual(readUnlinkedTicket(linkedTicketFd), { purpose: 'fixture' });
  } finally {
    fs.closeSync(linkedTicketFd);
  }

  const releaseSnapshotSource = fs.readFileSync(path.join(__dirname, 'scripts', 'verify-release-snapshot.js'), 'utf8');
  const offlineBuilderSource = fs.readFileSync(path.join(__dirname, 'scripts', 'build-offline-assets.js'), 'utf8');
  const deliverySource = fs.readFileSync(path.join(__dirname, 'scripts', 'verify-delivery.js'), 'utf8');
  const redTeamSource = fs.readFileSync(path.join(__dirname, 'scripts', 'verify-red-team.js'), 'utf8');
  assert.match(
    offlineBuilderSource,
    /id: 'control-backend',[^\n]+omitDev: false/,
    'offline build cache must include backend test dependencies',
  );
  assert.match(
    releaseSnapshotSource,
    /\['integrations\/control-panel\/backend', false\]/,
    'detached backend verification must install Jest and other test dependencies',
  );
  assert.match(
    releaseSnapshotSource,
    /ST_IOT_DELIVERY_REPORT_DIR: privateReportDir/,
    'detached verification reports must stay private until coordinator cleanup succeeds',
  );
  assert.match(
    releaseSnapshotSource,
    /cleanupCoordinatorState\(\);[\s\S]*publishSharedReport\(reportName, stagedReport\);/,
    'shared pass publication must happen after coordinator cleanup',
  );
  assert.match(
    releaseSnapshotSource,
    /\.venv-ble',[\s\S]*process\.platform === 'win32' \? 'Scripts\/python\.exe' : 'bin\/python3'/,
    'red-team BLE runtime must resolve the platform-specific venv Python',
  );
  assert.match(
    releaseSnapshotSource,
    /run\(bleRuntimePython, \['-I', '-c', 'import bleak'\]/,
    'red-team BLE runtime must import bleak in isolated Python mode before use',
  );
  assert.match(
    releaseSnapshotSource,
    /const redTeamEnv = \{[\s\S]*CUNZHI_BLE_PYTHON_BIN: bleRuntimePython,[\s\S]*runWithTicket\('red-team',[^\n]+redTeamEnv\);/,
    'red-team must use the verified BLE venv instead of the portable base Python',
  );
  assert.match(
    releaseSnapshotSource,
    /stagedReports = collectStagedDeliveryReports\(\{[\s\S]*reportNames: sharedReportNames,[\s\S]*\}\);/,
    'release coordinator must use the dynamically tested report collection path before publication',
  );
  assert.match(
    redTeamSource,
    /inspectRedTeamBleRuntime\(\{ root \}\)/,
    'red-team must verify the explicit BLE runtime binding at the consumer boundary',
  );
  assert.match(
    redTeamSource,
    /assertRedTeamCheckSet\(checks\)/,
    'red-team must reject reports with missing required checks before writing pass',
  );
  assert.match(
    deliverySource,
    /env: deliveryCheckEnvironmentFor\(check\.id\)/,
    'every delivery child must use the per-check environment policy',
  );

  const bleFixtureRoot = path.join(tempDir, 'ble-runtime-source');
  const expectedBlePython = expectedBleRuntimePython(bleFixtureRoot, 'darwin');
  const expectedPortable = expectedPortablePython(bleFixtureRoot, 'darwin');
  const expectedBlePrefix = path.dirname(path.dirname(expectedBlePython));
  const expectedBleakFile = path.join(expectedBlePrefix, 'lib', 'python-fixture', 'site-packages', 'bleak', '__init__.py');
  fs.mkdirSync(path.dirname(expectedBlePython), { recursive: true });
  fs.mkdirSync(path.dirname(expectedPortable), { recursive: true });
  fs.mkdirSync(path.dirname(expectedBleakFile), { recursive: true });
  fs.writeFileSync(expectedPortable, 'fixture python');
  fs.symlinkSync(expectedPortable, expectedBlePython);
  fs.writeFileSync(expectedBleakFile, 'fixture bleak');
  let runtimeSpawnCalls = 0;
  const runtimeSpawn = (command, args, options) => {
    runtimeSpawnCalls += 1;
    assert.strictEqual(command, expectedBlePython);
    assert.deepStrictEqual(args.slice(0, 2), ['-I', '-c']);
    assert.match(args[2], /import json, sys, bleak/);
    assert.strictEqual(options.cwd, bleFixtureRoot);
    assert.strictEqual(options.env.PYTHONNOUSERSITE, '1');
    assert.strictEqual(options.env.PYTHONSAFEPATH, '1');
    return {
      status: 0,
      stdout: JSON.stringify({ executable: expectedBlePython, prefix: expectedBlePrefix, bleakFile: expectedBleakFile }),
      stderr: '',
    };
  };
  assert.strictEqual(
    expectedBleRuntimePython(bleFixtureRoot, 'win32'),
    path.join(bleFixtureRoot, 'integrations', 'control-panel', '.venv-ble', 'Scripts', 'python.exe'),
  );
  assert.throws(
    () => inspectRedTeamBleRuntime({ root: bleFixtureRoot, env: {}, platform: 'darwin', spawnImpl: runtimeSpawn }),
    /requires an explicit CUNZHI_BLE_PYTHON_BIN binding/,
  );
  assert.throws(
    () => inspectRedTeamBleRuntime({
      root: bleFixtureRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: path.join(bleFixtureRoot, '.runtime', 'python', 'bin', 'python3') },
      platform: 'darwin',
      spawnImpl: runtimeSpawn,
    }),
    /not bound to the detached venv Python/,
  );
  assert.throws(
    () => selectBleMutationPython({
      env: { ST_IOT_DELIVERY_RUN_ID: 'red-team-fixture' },
      rootDir: bleFixtureRoot,
      platform: 'darwin',
    }),
    /require an explicit Python binding/,
  );
  assert.throws(
    () => selectBleMutationPython({
      env: {
        ST_IOT_DELIVERY_RUN_ID: 'red-team-fixture',
        CUNZHI_BLE_PYTHON_BIN: expectedPortable,
      },
      rootDir: bleFixtureRoot,
      platform: 'darwin',
    }),
    /reject fallback Python/,
  );
  assert.strictEqual(selectBleMutationPython({
    env: {
      ST_IOT_DELIVERY_RUN_ID: 'red-team-fixture',
      CUNZHI_BLE_PYTHON_BIN: expectedBlePython,
    },
    rootDir: bleFixtureRoot,
    platform: 'darwin',
  }), expectedBlePython);
  const outsideBleakFile = path.join(tempDir, 'host-site-packages', 'bleak', '__init__.py');
  fs.mkdirSync(path.dirname(outsideBleakFile), { recursive: true });
  fs.writeFileSync(outsideBleakFile, 'host bleak');
  assert.throws(
    () => inspectRedTeamBleRuntime({
      root: bleFixtureRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: expectedBlePython },
      platform: 'darwin',
      spawnImpl: () => ({
        status: 0,
        stdout: JSON.stringify({ executable: expectedBlePython, prefix: expectedBlePrefix, bleakFile: outsideBleakFile }),
        stderr: '',
      }),
    }),
    /loaded bleak outside the detached venv/,
  );
  const linkedBleakFile = path.join(expectedBlePrefix, 'lib', 'linked-site-packages', 'bleak', '__init__.py');
  fs.mkdirSync(path.dirname(linkedBleakFile), { recursive: true });
  fs.symlinkSync(outsideBleakFile, linkedBleakFile);
  assert.throws(
    () => inspectRedTeamBleRuntime({
      root: bleFixtureRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: expectedBlePython },
      platform: 'darwin',
      spawnImpl: () => ({
        status: 0,
        stdout: JSON.stringify({ executable: expectedBlePython, prefix: expectedBlePrefix, bleakFile: linkedBleakFile }),
        stderr: '',
      }),
    }),
    /loaded bleak outside the detached venv/,
  );
  const bleRuntime = inspectRedTeamBleRuntime({
    root: bleFixtureRoot,
    env: { CUNZHI_BLE_PYTHON_BIN: expectedBlePython },
    platform: 'darwin',
    spawnImpl: runtimeSpawn,
  });
  assert.strictEqual(runtimeSpawnCalls, 1, 'red-team BLE provenance probe must execute');
  assert.deepStrictEqual(bleRuntime, {
    python: expectedBlePython,
    executable: expectedBlePython,
    prefix: expectedBlePrefix,
    pythonRealPath: fs.realpathSync(expectedPortable),
    pythonSha256: crypto.createHash('sha256').update('fixture python').digest('hex'),
    bleakFile: expectedBleakFile,
    bleakRealPath: fs.realpathSync(expectedBleakFile),
    bleakSha256: crypto.createHash('sha256').update('fixture bleak').digest('hex'),
  });

  if (process.platform !== 'win32') {
    const bootstrap = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' });
    assert.strictEqual(bootstrap.status, 0, bootstrap.stderr || 'real Python is unavailable for the BLE provenance probe');
    const bootstrapPython = String(bootstrap.stdout || '').trim();
    const realBleRoot = path.join(tempDir, 'real-ble-runtime-source');
    const realPortable = expectedPortablePython(realBleRoot);
    const realBlePython = expectedBleRuntimePython(realBleRoot);
    const realBlePrefix = path.dirname(path.dirname(realBlePython));
    fs.mkdirSync(path.dirname(realPortable), { recursive: true });
    fs.symlinkSync(bootstrapPython, realPortable);
    const createVenv = spawnSync(realPortable, ['-m', 'venv', '--without-pip', realBlePrefix], { encoding: 'utf8' });
    assert.strictEqual(createVenv.status, 0, createVenv.stderr || 'real BLE provenance venv creation failed');
    const purelib = spawnSync(realBlePython, ['-I', '-c', "import sysconfig; print(sysconfig.get_paths()['purelib'])"], { encoding: 'utf8' });
    assert.strictEqual(purelib.status, 0, purelib.stderr || 'real BLE provenance site-packages lookup failed');
    const realBleakFile = path.join(String(purelib.stdout || '').trim(), 'bleak', '__init__.py');
    fs.mkdirSync(path.dirname(realBleakFile), { recursive: true });
    fs.writeFileSync(realBleakFile, "__version__ = 'fixture'\n");
    const realBleRuntime = inspectRedTeamBleRuntime({
      root: realBleRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: realBlePython },
    });
    assert.strictEqual(realBleRuntime.python, realBlePython);
    assert.strictEqual(realBleRuntime.bleakRealPath, realBleakFile);
    assert.match(realBleRuntime.pythonSha256, /^[a-f0-9]{64}$/);
    assert.match(realBleRuntime.bleakSha256, /^[a-f0-9]{64}$/);
    const canonicalRealBleRoot = fs.realpathSync(realBleRoot);
    const aliasedRealBlePython = expectedBleRuntimePython(canonicalRealBleRoot);
    assert.doesNotThrow(() => inspectRedTeamBleRuntime({
      root: realBleRoot,
      env: { CUNZHI_BLE_PYTHON_BIN: aliasedRealBlePython },
    }));
    assert.strictEqual(selectBleMutationPython({
      env: {
        ST_IOT_DELIVERY_RUN_ID: 'red-team-fixture',
        CUNZHI_BLE_PYTHON_BIN: aliasedRealBlePython,
      },
      rootDir: realBleRoot,
      platform: process.platform,
    }), path.resolve(aliasedRealBlePython));

    const redTeamChecks = expectedRedTeamCheckIds().map((id) => (
      id === 'red-team-ble-runtime-provenance'
        ? { id, ok: true, ...realBleRuntime }
        : { id, ok: true }
    ));
    const redTeamReport = { schemaVersion: 1, runId: 'red-team-fixture', overall: 'pass', checks: redTeamChecks };
    assert.doesNotThrow(() => assertRedTeamReport(redTeamReport, {
      root: realBleRoot,
      runId: 'red-team-fixture',
    }));
    assert.throws(
      () => assertRedTeamReport({
        ...redTeamReport,
        checks: redTeamChecks.filter((check) => check.id !== 'red-team-ble-runtime-provenance'),
      }, { root: realBleRoot, runId: 'red-team-fixture' }),
      /missing or reorders required checks/,
    );
    const staleHashChecks = redTeamChecks.map((check) => (
      check.id === 'red-team-ble-runtime-provenance'
        ? { ...check, pythonSha256: '0'.repeat(64) }
        : check
    ));
    assert.throws(
      () => assertRedTeamReport({ ...redTeamReport, checks: staleHashChecks }, {
        root: realBleRoot,
        runId: 'red-team-fixture',
      }),
      /Python hash is stale/,
    );
    const stagedReportDir = path.join(tempDir, 'staged-reports');
    const stagedReportPath = path.join(stagedReportDir, 'red-team-latest.json');
    fs.mkdirSync(stagedReportDir, { recursive: true });
    fs.writeFileSync(stagedReportPath, JSON.stringify(redTeamReport));
    const stagedReports = collectStagedDeliveryReports({
      reportDir: stagedReportDir,
      reportNames: ['red-team-latest.json'],
      root: realBleRoot,
      runId: 'red-team-fixture',
    });
    assert.deepStrictEqual(stagedReports.get('red-team-latest.json'), redTeamReport);
    fs.writeFileSync(stagedReportPath, JSON.stringify({
      ...redTeamReport,
      checks: redTeamChecks.filter((check) => check.id !== 'red-team-ble-runtime-provenance'),
    }));
    assert.throws(
      () => collectStagedDeliveryReports({
        reportDir: stagedReportDir,
        reportNames: ['red-team-latest.json'],
        root: realBleRoot,
        runId: 'red-team-fixture',
      }),
      /missing or reorders required checks/,
    );
    fs.writeFileSync(stagedReportPath, JSON.stringify({ ...redTeamReport, checks: staleHashChecks }));
    assert.throws(
      () => collectStagedDeliveryReports({
        reportDir: stagedReportDir,
        reportNames: ['red-team-latest.json'],
        root: realBleRoot,
        runId: 'red-team-fixture',
      }),
      /Python hash is stale/,
    );
  }

  fs.writeFileSync(manifestPath, JSON.stringify({ ...manifest, sourceCommit: '' }));
  assert.throws(() => offlineBundleEvidence(tempDir), /source commit is missing/);

  console.log(JSON.stringify({
    ok: true,
    evidenceLevel: 'mock-tested',
    checked: [
      'offline manifest SHA-256, platform, source commit, file count, and byte count are bound',
      'manifest replacement invalidates red-team bundle identity',
      'payload replacement with an unchanged manifest fails closed',
      'private snapshot remains stable after source replacement',
      'source fingerprint changes during a run fail closed',
      'quick, stale, partial, and cross-run delivery reports fail closed',
      'linked or foreign-owner delivery tickets fail closed',
      'ordinary and online-fresh checks reject release inputs while BLE-runtime uses a narrow allowlist',
      'red-team rejects missing, fallback, and out-of-snapshot BLE Python bindings at the consumer boundary',
      'offline producer, check environment, detached backend dependencies, verified red-team BLE runtime, and cleanup-before-publication contracts are locked',
      'missing provenance fails closed',
    ],
  }, null, 2));
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
