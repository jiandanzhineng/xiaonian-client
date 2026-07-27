const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const {
  REQUIRED_WORKFLOW_FILES,
  inspectWorkflowPolicy,
  inspectWorkflowText,
  verifyTrackedWorkflows,
} = require('./scripts/verify-workflow-supply-chain');

const pinned = inspectWorkflowText('pinned.yml', `steps:\n- uses: actions/checkout@${'a'.repeat(40)}`);
assert.deepStrictEqual(pinned.violations, []);

for (const reference of ['actions/checkout@v7', 'owner/action@master', 'owner/action@main']) {
  const result = inspectWorkflowText('mutation.yml', `steps:\n- uses: ${reference}`);
  assert.strictEqual(result.violations.length, 1, `${reference} must fail closed`);
}
const quotedUses = inspectWorkflowText('mutation.yml', 'steps:\n- "uses": actions/checkout@v4');
assert(quotedUses.violations.some((violation) => violation.includes('full commit SHA')), 'quoted uses must fail closed');

const sha = 'a'.repeat(40);
const policyMutations = [
  {
    name: 'workflow-scoped write permission',
    source: `permissions:\n  contents: write\njobs:\n  test:\n    steps:\n    - uses: actions/checkout@${sha}\n      with:\n        persist-credentials: false`,
  },
  {
    name: 'workflow-scoped write-all permission',
    source: 'permissions: write-all\njobs:\n  test:\n    steps: []',
  },
  {
    name: 'inline workflow-scoped write permission',
    source: 'permissions: {contents: write}\njobs:\n  test:\n    steps: []',
  },
  {
    name: 'persisted checkout credential',
    source: `jobs:\n  test:\n    steps:\n    - uses: actions/checkout@${sha}`,
  },
  {
    name: 'non-reproducible npm install',
    source: 'jobs:\n  test:\n    steps:\n    - name: Install\n      run: npm install',
  },
  {
    name: 'abbreviated non-reproducible npm install',
    source: 'jobs:\n  test:\n    steps:\n    - name: Install\n      run: npm i',
  },
  {
    name: 'dependency install with a secret',
    source: 'jobs:\n  test:\n    steps:\n    - name: Upload\n      env:\n        OSS_ACCESS_KEY_ID: ${{ secrets.OSS_ACCESS_KEY_ID }}\n      run: python -m pip install --require-hashes -r lock.txt',
  },
  {
    name: 'OSS dependency installed after secret injection',
    source: 'jobs:\n  test:\n    steps:\n    - name: Upload\n      env:\n        OSS_ACCESS_KEY_ID: ${{ secrets.OSS_ACCESS_KEY_ID }}\n      run: python upload.py\n    - name: Late install\n      run: python -m pip install --no-build-isolation --require-hashes -r oss-runtime.txt',
  },
];

for (const mutation of policyMutations) {
  const violations = inspectWorkflowPolicy('mutation.yml', mutation.source);
  assert(violations.length > 0, `${mutation.name} must fail closed`);
}

const duplicateKey = inspectWorkflowPolicy(
  'mutation.yml',
  'permissions: read-all\npermissions: write-all\njobs:\n  test:\n    steps: []',
);
assert(duplicateKey.some((violation) => violation.includes('invalid or ambiguous YAML')), 'duplicate YAML keys must fail closed');

const result = verifyTrackedWorkflows();
assert.deepStrictEqual(
  REQUIRED_WORKFLOW_FILES.filter((file) => !result.files.includes(file)),
  [],
  'every required workflow path must remain tracked',
);
assert(result.remoteReferenceCount >= REQUIRED_WORKFLOW_FILES.length, 'required workflows must retain pinned remote actions');

const mutationRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-workflow-mutation-'));
try {
  const fixtureFiles = [
    ...result.files,
    'integrations/control-panel/.github/requirements/oss-build-tools.txt',
    'integrations/control-panel/.github/requirements/oss-runtime.txt',
  ];
  for (const file of fixtureFiles) {
    const destination = path.join(mutationRoot, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(__dirname, file), destination);
  }
  execFileSync('git', ['init', '--quiet'], { cwd: mutationRoot });
  execFileSync('git', ['add', '.'], { cwd: mutationRoot });

  const workflow = path.join(mutationRoot, '.github/workflows/quality.yml');
  const original = fs.readFileSync(workflow, 'utf8');
  const mutated = original.replace(/actions\/checkout@[0-9a-f]{40}/, 'actions/checkout@v7');
  assert.notStrictEqual(mutated, original, 'real workflow mutation must replace a pinned checkout');
  fs.writeFileSync(workflow, mutated);
  assert.throws(
    () => verifyTrackedWorkflows(mutationRoot),
    /remote action must use a full commit SHA: actions\/checkout@v7/,
    'the tracked real-file mutation must fail the repository verifier',
  );
} finally {
  fs.rmSync(mutationRoot, { recursive: true, force: true });
}

console.log(JSON.stringify({ ok: true, checked: [
  'tracked hidden workflow discovery',
  'remote action immutable SHAs',
  'floating-reference negative controls',
  'tracked real-file floating-reference mutation',
  'least-privilege and credential-isolation negative controls',
  'reproducible npm release installs',
  'hash-locked OSS release dependencies',
] }, null, 2));
