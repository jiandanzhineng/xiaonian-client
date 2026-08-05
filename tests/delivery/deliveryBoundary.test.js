'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const asar = require('@electron/asar');

const {
  DeliveryVerificationError,
  checkCredentials,
  checkNoDeviceLayer,
  checkPackageBoundary,
  checkRepositoryLayout,
  checkWorkflow,
  verifyDelivery,
} = require('../../scripts/verify-delivery');

const REPOSITORY_ROOT = path.resolve(__dirname, '..', '..');

function write(root, relativePath, body = '') {
  const absolutePath = path.join(root, ...relativePath.split('/'));
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, body, 'utf8');
}

function writeJson(root, relativePath, value) {
  write(root, relativePath, `${JSON.stringify(value, null, 2)}\n`);
}

function validPackage() {
  return {
    name: 'xiaonian-delivery-fixture',
    version: '0.0.0',
    main: 'electron/main.js',
    build: {
      asar: true,
      files: [
        'backend/**/*',
        'electron/**/*',
        'frontend/dist/**/*',
        'scripts/install-sillytavern-plugin.js',
        'package.json',
      ],
      extraResources: [
        {
          from: 'integrations/sillytavern',
          to: 'integrations/sillytavern',
          filter: ['**/*', '!tests/**/*'],
        },
      ],
    },
  };
}

function validWorkflow() {
  return `name: Quality
on: [push]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: npm ci
      - run: npm test
      - run: npm run build
`;
}

function createFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xiaonian-delivery-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  writeJson(root, 'package.json', validPackage());
  write(root, '.env.example', 'DEEPSEEK_API_KEY=<provide-at-runtime>\nSESSION_TOKEN=${SESSION_TOKEN}\n');
  write(root, '.github/workflows/quality.yml', validWorkflow());
  write(root, 'backend/index.js', "'use strict';\n");
  write(root, 'electron/main.js', "'use strict';\n");
  write(root, 'frontend/src/main.js', "export const ready = true;\n");
  write(root, 'scripts/install-sillytavern-plugin.js', "'use strict';\n");
  write(root, 'integrations/sillytavern/index.js', "'use strict';\n");
  writeJson(root, 'integrations/sillytavern/package.json', { name: 'xiaonian-sillytavern-bridge' });
  write(root, 'integrations/sillytavern/src/proxy.js', "'use strict';\n");
  writeJson(root, 'integrations/sillytavern/ui/manifest.json', { name: 'XiaoNian' });
  return root;
}

async function createUnpackedArtifact(t, root, {
  appFiles = {},
  copyPlugin = true,
  resourceFiles = {},
} = {}) {
  const stagingRoot = path.join(root, '.test-artifacts', 'asar-source');
  writeJson(stagingRoot, 'package.json', { name: 'xiaonian-artifact-fixture', version: '0.0.0' });
  write(stagingRoot, 'backend/index.js', "'use strict';\n");
  for (const [relativePath, body] of Object.entries(appFiles)) write(stagingRoot, relativePath, body);

  const resourcesRoot = path.join(root, 'release', 'win-unpacked', 'resources');
  fs.mkdirSync(resourcesRoot, { recursive: true });
  const archivePath = path.join(resourcesRoot, 'app.asar');
  await asar.createPackage(stagingRoot, archivePath);
  t.after(() => asar.uncache(archivePath));

  if (copyPlugin) {
    fs.cpSync(
      path.join(root, 'integrations', 'sillytavern'),
      path.join(resourcesRoot, 'integrations', 'sillytavern'),
      { recursive: true },
    );
  }
  for (const [relativePath, body] of Object.entries(resourceFiles)) write(resourcesRoot, relativePath, body);
}

function captureFailure(run) {
  try {
    run();
  } catch (error) {
    assert.ok(error instanceof DeliveryVerificationError);
    return error;
  }
  assert.fail('expected delivery verification to fail');
}

test('accepts an independent repository and placeholder-only env example', (t) => {
  const root = createFixture(t);
  const results = verifyDelivery(root);
  assert.deepEqual(results.map(({ name, ok }) => [name, ok]), [
    ['repository-layout', true],
    ['device-layer', true],
    ['package-boundary', true],
    ['credentials', true],
    ['quality-workflow', true],
  ]);
});

test('current repository satisfies the independent delivery boundary', () => {
  assert.doesNotThrow(() => verifyDelivery(REPOSITORY_ROOT));
});

test('full delivery mode requires both unpacked and installer artifacts', async (t) => {
  const root = createFixture(t);
  assert.ok(checkPackageBoundary(root, { requireWindowsArtifacts: true }).includes(
    'PACKAGE_ARTIFACT_UNPACKED_MISSING:release/win-unpacked',
  ));

  await createUnpackedArtifact(t, root);
  assert.ok(checkPackageBoundary(root, { requireWindowsArtifacts: true }).includes(
    'PACKAGE_ARTIFACT_INSTALLER_MISSING:release',
  ));

  write(root, 'release/XiaoNian-0.0.0-x64.exe', 'fixture-installer');
  assert.deepEqual(checkPackageBoundary(root, { requireWindowsArtifacts: true }), []);
});

test('rejects every legacy source and installer location', (t) => {
  const forbiddenPaths = [
    'integrations/control-panel/backend/index.js',
    'src/routes/devices.js',
    'ui/extension.js',
    'index.js',
    'SYSTEM_PROMPT.md',
    'install-integrated.cmd',
    'install-integrated.sh',
    'install-macos.command',
    'install-windows.cmd',
    'install-windows.ps1',
    'install.sh',
    'scripts/install-plugin.js',
  ];
  for (const forbiddenPath of forbiddenPaths) {
    const root = createFixture(t);
    write(root, forbiddenPath, 'legacy\n');
    const issues = checkRepositoryLayout(root);
    assert.ok(issues.some((issue) => issue.startsWith('LEGACY_SOURCE_PRESENT:')), forbiddenPath);
  }
});

test('requires integrations/sillytavern to be the only integration source', (t) => {
  const root = createFixture(t);
  write(root, 'integrations/another-plugin/index.js', "'use strict';\n");
  assert.ok(checkRepositoryLayout(root).includes('NON_CANONICAL_INTEGRATION:integrations/another-plugin'));

  fs.rmSync(path.join(root, 'integrations', 'sillytavern', 'ui'), { recursive: true, force: true });
  assert.ok(checkRepositoryLayout(root).includes('CANONICAL_PLUGIN_INCOMPLETE:integrations/sillytavern/ui'));
});

test('rejects device transport paths, runtime imports, APIs and dependencies', (t) => {
  const cases = [
    ['backend/services/ble/adapter.js', "'use strict';\n", 'DEVICE_LAYER_PATH:'],
    ['backend/firmware/device.ino', 'void setup() {}\n', 'DEVICE_LAYER_PATH:'],
    ['backend/mqttClient.js', "const mqtt = require('mqtt');\n", 'DEVICE_LAYER_PATH:'],
    ['backend/MQTTClient.js', "'use strict';\n", 'DEVICE_LAYER_PATH:'],
    ['backend/transport.js', "const mqtt = require('mqtt');\n", 'DEVICE_LAYER_RUNTIME:'],
    ['backend/side-effect.js', "import 'mqtt';\n", 'DEVICE_LAYER_RUNTIME:'],
    ['frontend/src/device.js', 'navigator.bluetooth.requestDevice({});\n', 'DEVICE_LAYER_RUNTIME:'],
  ];
  for (const [relativePath, source, rule] of cases) {
    const root = createFixture(t);
    write(root, relativePath, source);
    assert.ok(checkNoDeviceLayer(root).some((issue) => issue.startsWith(rule)), relativePath);
  }

  const root = createFixture(t);
  const packageJson = validPackage();
  packageJson.dependencies = { mqtt: '1.0.0' };
  writeJson(root, 'package.json', packageJson);
  assert.ok(checkNoDeviceLayer(root).includes('DEVICE_LAYER_DEPENDENCY:package.json:mqtt'));
});

test('rejects a missing or duplicated packaged plugin', (t) => {
  const duplicatedRoot = createFixture(t);
  const duplicatedPackage = validPackage();
  duplicatedPackage.build.files.push('integrations/sillytavern/**/*');
  writeJson(duplicatedRoot, 'package.json', duplicatedPackage);
  assert.ok(checkPackageBoundary(duplicatedRoot).includes('PACKAGE_PLUGIN_DUPLICATED:package.json'));

  const missingRoot = createFixture(t);
  const missingPackage = validPackage();
  missingPackage.build.extraResources = [];
  writeJson(missingRoot, 'package.json', missingPackage);
  assert.ok(checkPackageBoundary(missingRoot).includes('PACKAGE_PLUGIN_MISSING:package.json'));

  const excludedRoot = createFixture(t);
  const excludedPackage = validPackage();
  excludedPackage.build.extraResources[0].filter = ['**/*', '!**/*'];
  writeJson(excludedRoot, 'package.json', excludedPackage);
  assert.ok(checkPackageBoundary(excludedRoot).includes('PACKAGE_PLUGIN_MISSING:package.json'));
});

test('scans the real build.files and extraResources source selections', (t) => {
  const appRoot = createFixture(t);
  const appPackage = validPackage();
  appPackage.build.files.push('concealed-app/**/*');
  writeJson(appRoot, 'package.json', appPackage);
  write(appRoot, 'concealed-app/transport.js', "require('mqtt');\n");
  assert.ok(checkPackageBoundary(appRoot).includes(
    'PACKAGE_SOURCE_DEVICE_LAYER_RUNTIME:concealed-app/transport.js',
  ));

  const resourceRoot = createFixture(t);
  const resourcePackage = validPackage();
  resourcePackage.build.extraResources.push({
    from: 'concealed-resource',
    to: 'concealed-resource',
    filter: ['**/*', '!excluded.js'],
  });
  writeJson(resourceRoot, 'package.json', resourcePackage);
  write(resourceRoot, 'concealed-resource/transport.js', "import 'node-ble';\n");
  write(resourceRoot, 'concealed-resource/excluded.js', "require('mqtt');\n");
  const issues = checkPackageBoundary(resourceRoot);
  assert.ok(issues.includes('PACKAGE_SOURCE_DEVICE_LAYER_RUNTIME:concealed-resource/transport.js'));
  assert.ok(!issues.includes('PACKAGE_SOURCE_DEVICE_LAYER_RUNTIME:concealed-resource/excluded.js'));
});

test('fails closed for symlinks, large files and key containers', (t) => {
  const symlinkRoot = createFixture(t);
  write(symlinkRoot, 'symlink-target/payload.js', "'use strict';\n");
  fs.symlinkSync(
    path.join(symlinkRoot, 'symlink-target'),
    path.join(symlinkRoot, 'backend', 'linked-source'),
    'junction',
  );
  assert.ok(checkCredentials(symlinkRoot).includes('UNSCANNABLE_SYMLINK:backend/linked-source'));

  const largeRoot = createFixture(t);
  const credential = ['sk', 'large-fixture', 'B'.repeat(28)].join('-');
  write(largeRoot, 'backend/large.js', `${'x'.repeat(2 * 1024 * 1024 + 32)}\n'${credential}'\n`);
  const largeIssues = checkCredentials(largeRoot);
  assert.ok(largeIssues.includes('CREDENTIAL_PROVIDER_KEY:backend/large.js'));
  assert.ok(largeIssues.every((issue) => !issue.includes(credential)));

  const keyRoot = createFixture(t);
  write(keyRoot, 'backend/client.pem', 'PUBLIC OR PRIVATE KEY MATERIAL\n');
  write(keyRoot, 'backend/client.key', 'opaque-key-material\n');
  const keyIssues = checkCredentials(keyRoot);
  assert.ok(keyIssues.includes('CREDENTIAL_KEY_FILE:backend/client.pem'));
  assert.ok(keyIssues.includes('CREDENTIAL_KEY_FILE:backend/client.key'));
});

test('accepts dependency names and GitHub secret expressions as non-secret placeholders', (t) => {
  const root = createFixture(t);
  writeJson(root, 'package-lock.json', {
    name: 'fixture',
    packages: {
      'node_modules/js-tokens': { version: '4.0.0' },
      'node_modules/pbkdf2-password': { version: '1.2.1' },
    },
    dependencies: {
      'js-tokens': { version: '4.0.0' },
      'pbkdf2-password': { version: '1.2.1' },
    },
  });
  write(root, 'settings.yml', 'release_token: "${{ secrets.RELEASE_TOKEN }}"\n');
  writeJson(root, 'settings.json', { apiKey: '${{ secrets.RUNTIME_API_KEY }}' });
  assert.deepEqual(checkCredentials(root), []);
});

test('scans app.asar and unpacked extra resources when a Windows artifact exists', async (t) => {
  const root = createFixture(t);
  const credential = ['sk', 'artifact-fixture', 'C'.repeat(28)].join('-');
  await createUnpackedArtifact(t, root, {
    appFiles: {
      'backend/archive-leak.js': `const value = '${credential}';\n`,
      'backend/mqtt/transport.js': "require('mqtt');\n",
    },
    resourceFiles: {
      'runtime/device.key': 'opaque-key-material\n',
    },
  });

  const issues = checkPackageBoundary(root);
  assert.ok(issues.includes('CREDENTIAL_PROVIDER_KEY:app.asar/backend/archive-leak.js'));
  assert.ok(issues.includes('PACKAGE_ARTIFACT_DEVICE_LAYER_PATH:app.asar/backend/mqtt/transport.js'));
  assert.ok(issues.includes('CREDENTIAL_KEY_FILE:resources/runtime/device.key'));
  assert.ok(issues.every((issue) => !issue.includes(credential)));
});

test('rejects corrupt app.asar and duplicate artifact plugin copies', async (t) => {
  const corruptRoot = createFixture(t);
  const corruptResources = path.join(corruptRoot, 'release', 'win-unpacked', 'resources');
  write(corruptRoot, 'release/win-unpacked/resources/app.asar', 'not-an-asar');
  fs.cpSync(
    path.join(corruptRoot, 'integrations', 'sillytavern'),
    path.join(corruptResources, 'integrations', 'sillytavern'),
    { recursive: true },
  );
  assert.ok(checkPackageBoundary(corruptRoot).includes(
    'PACKAGE_ARTIFACT_ASAR_INVALID:release/win-unpacked/resources/app.asar',
  ));

  const duplicateRoot = createFixture(t);
  await createUnpackedArtifact(t, duplicateRoot, {
    appFiles: {
      'integrations/sillytavern/index.js': "'use strict';\n",
      'integrations/sillytavern/package.json': '{"name":"fixture-plugin"}\n',
      'integrations/sillytavern/ui/manifest.json': '{"name":"fixture-plugin"}\n',
    },
  });
  assert.ok(checkPackageBoundary(duplicateRoot).includes(
    'PACKAGE_ARTIFACT_PLUGIN_DUPLICATED:release/win-unpacked/resources',
  ));
});

test('detects credentials without including their values in diagnostics', (t) => {
  const root = createFixture(t);
  const credential = ['sk', 'fixture', 'A'.repeat(28)].join('-');
  write(root, 'backend/leaked-key.js', `const key = '${credential}';\n`);
  write(root, 'settings.yml', 'service_password: "not-a-placeholder-value"\n');

  const issues = checkCredentials(root);
  assert.ok(issues.includes('CREDENTIAL_PROVIDER_KEY:backend/leaked-key.js'));
  assert.ok(issues.includes('CREDENTIAL_ASSIGNMENT:settings.yml'));
  assert.ok(issues.every((issue) => !issue.includes(credential)));

  const error = captureFailure(() => verifyDelivery(root));
  assert.doesNotMatch(error.message, new RegExp(credential));
  assert.match(error.message, /CREDENTIAL_PROVIDER_KEY:backend\/leaked-key\.js/);

  const envRoot = createFixture(t);
  write(envRoot, '.env.example', `DEEPSEEK_API_KEY=${credential}\n`);
  const envIssues = checkCredentials(envRoot);
  assert.ok(envIssues.includes('CREDENTIAL_PROVIDER_KEY:.env.example'));
  assert.ok(envIssues.includes('CREDENTIAL_ASSIGNMENT:.env.example'));
});

test('credential checker source does not read the process environment', () => {
  const verifierSource = fs.readFileSync(path.join(REPOSITORY_ROOT, 'scripts', 'verify-delivery.js'), 'utf8');
  assert.doesNotMatch(verifierSource, /process\s*\.\s*env/);
});

test('requires CI to run only install, test and build project commands', (t) => {
  const root = createFixture(t);
  assert.deepEqual(checkWorkflow(root), []);

  write(root, '.github/workflows/quality.yml', `${validWorkflow()}      - run: python legacy.py\n`);
  const issues = checkWorkflow(root);
  assert.ok(issues.includes('QUALITY_WORKFLOW_COMMANDS:.github/workflows/quality.yml'));
  assert.ok(issues.includes('QUALITY_WORKFLOW_LEGACY:.github/workflows/quality.yml'));
});
