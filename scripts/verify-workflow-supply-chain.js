#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const YAML = require('yaml');

const SOURCE_ROOT = path.resolve(__dirname, '..');
const ACTION_SHA = /^[0-9a-f]{40}$/;
const DOCKER_DIGEST = /@sha256:[0-9a-f]{64}$/;
const WORKFLOW_FILE = /(^|\/)\.github\/(?:workflows\/[^/]+\.ya?ml|actions\/.*\/action\.ya?ml)$/;
const REQUIRED_WORKFLOW_FILES = [
  '.github/workflows/quality.yml',
  'integrations/control-panel/.github/workflows/build.yml',
  'integrations/control-panel/.github/workflows/deploy-play-registry.yml',
];

function parseYaml(file, text) {
  const document = YAML.parseDocument(String(text), {
    prettyErrors: true,
    uniqueKeys: true,
  });
  const violations = document.errors.map((error) => `${file} contains invalid or ambiguous YAML: ${error.message}`);
  return {
    data: violations.length ? null : document.toJS({ mapAsMap: false }),
    violations,
  };
}

function collectUses(value, output = []) {
  if (Array.isArray(value)) {
    value.forEach((item) => collectUses(item, output));
    return output;
  }
  if (!value || typeof value !== 'object') return output;
  for (const [key, child] of Object.entries(value)) {
    if (key === 'uses' && typeof child === 'string') output.push(child.trim());
    collectUses(child, output);
  }
  return output;
}

function workflowJobs(data) {
  if (!data || typeof data !== 'object' || !data.jobs || typeof data.jobs !== 'object') return [];
  return Object.entries(data.jobs).map(([id, job]) => ({ id, job: job || {} }));
}

function workflowSteps(data) {
  const jobs = workflowJobs(data);
  if (jobs.length) return jobs.flatMap(({ job }) => Array.isArray(job.steps) ? job.steps : []);
  return Array.isArray(data?.steps)
    ? data.steps
    : (Array.isArray(data?.runs?.steps) ? data.runs.steps : []);
}

function containsSecret(value) {
  return /\$\{\{\s*secrets\./i.test(JSON.stringify(value));
}

function grantsWritePermission(permissions) {
  if (String(permissions || '').toLowerCase() === 'write-all') return true;
  return !!permissions && typeof permissions === 'object'
    && Object.values(permissions).some((value) => String(value).toLowerCase() === 'write');
}

function inspectWorkflowText(file, text) {
  const parsed = parseYaml(file, text);
  const violations = [...parsed.violations];
  const references = [];
  if (!parsed.data) return { references, violations };

  collectUses(parsed.data).forEach((reference) => {
    references.push({ file, reference });

    if (reference.startsWith('./')) return;
    if (reference.startsWith('docker://')) {
      if (!DOCKER_DIGEST.test(reference)) {
        violations.push(`${file} docker action must use a sha256 digest: ${reference}`);
      }
      return;
    }

    const separator = reference.lastIndexOf('@');
    const action = separator > 0 ? reference.slice(0, separator) : reference;
    const revision = separator > 0 ? reference.slice(separator + 1) : '';
    if (!action.includes('/') || !ACTION_SHA.test(revision)) {
      violations.push(`${file} remote action must use a full commit SHA: ${reference}`);
    }
  });

  return { references, violations };
}

function inspectWorkflowPolicy(file, text) {
  const parsed = parseYaml(file, text);
  const violations = [...parsed.violations];
  if (!parsed.data) return violations;
  const data = parsed.data;
  const steps = workflowSteps(data);

  if (grantsWritePermission(data.permissions)) {
    violations.push(`${file} must not grant write permission at workflow scope`);
  }

  for (const step of steps) {
    const uses = String(step?.uses || '');
    const run = String(step?.run || '');
    const persistCredentials = step?.with?.['persist-credentials'];
    if (/^actions\/checkout@[0-9a-f]{40}$/i.test(uses)
      && ![false, 'false'].includes(persistCredentials)) {
      violations.push(`${file} checkout must set persist-credentials: false`);
    }
    if (/\bnpm\s+(?:install|i)(?:\s|$)/i.test(run)) {
      violations.push(`${file} workflow dependency installation must use npm ci`);
    }
    if (containsSecret(step)
      && /(?:python\s+-m\s+pip|\bpip)\s+install|\bnpm\s+(?:ci|install|i)\b/i.test(run)) {
      violations.push(`${file} must install dependencies before entering a secret-bearing step`);
    }
  }

  for (const { id, job } of workflowJobs(data)) {
    const jobSteps = Array.isArray(job.steps) ? job.steps : [];
    const ossSecretIndex = jobSteps.findIndex((step) => /\$\{\{\s*secrets\.OSS_/i.test(JSON.stringify(step)));
    if (ossSecretIndex < 0) continue;
    const ossRuntimeIndex = jobSteps.findIndex((step) => /pip install[^\n]*--no-build-isolation[^\n]*--require-hashes[^\n]*oss-runtime\.txt/i.test(String(step?.run || '')));
    if (ossRuntimeIndex < 0 || ossRuntimeIndex >= ossSecretIndex) {
      violations.push(`${file} job ${id} must install the hash-locked OSS runtime before OSS secrets are injected`);
    }
  }

  return violations;
}

function trackedWorkflowFiles(root = SOURCE_ROOT) {
  return execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter((file) => file && WORKFLOW_FILE.test(file));
}

function verifyHashLock(root, lockPath, requiredPackage) {
  const violations = [];
  const lock = fs.readFileSync(path.join(root, lockPath), 'utf8');
  const packageLines = lock.split(/\r?\n/).filter((line) => /^[a-z0-9][a-z0-9._-]*==/i.test(line));

  if (!packageLines.some((line) => line.startsWith(requiredPackage))) {
    violations.push(`${lockPath} must pin ${requiredPackage}`);
  }
  for (const line of packageLines) {
    if (!/^[a-z0-9][a-z0-9._-]*==[^\s\\]+(?:\s*\\)?$/i.test(line)) {
      violations.push(`${lockPath} contains an unpinned package: ${line}`);
    }
  }
  const lines = lock.split(/\r?\n/);
  const blockStarts = [];
  lines.forEach((line, index) => {
    if (/^[a-z0-9][a-z0-9._-]*==/i.test(line)) blockStarts.push(index);
  });
  for (const [position, start] of blockStarts.entries()) {
    const end = blockStarts[position + 1] ?? lines.length;
    const block = lines.slice(start, end).join('\n');
    const name = block.match(/^([a-z0-9][a-z0-9._-]*)==/i)?.[1] || 'unknown';
    if (!block.includes('--hash=sha256:')) violations.push(`${lockPath} lacks a hash for ${name}`);
  }
  return violations;
}

function verifyOssRuntime(root, workflowTexts) {
  const violations = [
    ...verifyHashLock(root, 'integrations/control-panel/.github/requirements/oss-build-tools.txt', 'setuptools==83.0.0'),
    ...verifyHashLock(root, 'integrations/control-panel/.github/requirements/oss-runtime.txt', 'oss2==2.19.1'),
  ];

  const workflowSource = workflowTexts.join('\n');
  const runtimeInstalls = workflowSource.match(/pip install[^\n]*--no-build-isolation[^\n]*--require-hashes[^\n]*oss-runtime\.txt/g) || [];
  const buildToolInstalls = workflowSource.match(/pip install[^\n]*--require-hashes[^\n]*oss-build-tools\.txt/g) || [];
  if (runtimeInstalls.length !== 3) {
    violations.push(`expected three isolated hash-locked OSS installs, found ${runtimeInstalls.length}`);
  }
  if (buildToolInstalls.length !== 3) {
    violations.push(`expected three hash-locked build-tool installs, found ${buildToolInstalls.length}`);
  }
  for (const line of workflowSource.split(/\r?\n/).filter((entry) => /python -m pip install/.test(entry))) {
    if (!line.includes('--require-hashes')) violations.push(`workflow contains an unverified pip install: ${line.trim()}`);
  }
  return violations;
}

function verifyTrackedWorkflows(root = SOURCE_ROOT) {
  const files = trackedWorkflowFiles(root);
  const references = [];
  const violations = [];
  const texts = [];

  for (const required of REQUIRED_WORKFLOW_FILES) {
    if (!files.includes(required)) violations.push(`required tracked workflow is missing: ${required}`);
  }

  for (const file of files) {
    const fullPath = path.join(root, file);
    const stat = fs.lstatSync(fullPath);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      violations.push(`tracked workflow must be a regular file: ${file}`);
      continue;
    }
    const text = fs.readFileSync(fullPath, 'utf8');
    texts.push(text);
    const result = inspectWorkflowText(file, text);
    references.push(...result.references);
    violations.push(...result.violations);
    violations.push(...inspectWorkflowPolicy(file, text));
  }
  violations.push(...verifyOssRuntime(root, texts));

  if (violations.length) throw new Error(`workflow supply-chain check failed:\n${violations.join('\n')}`);
  return { workflowCount: files.length, remoteReferenceCount: references.length, files };
}

if (require.main === module) {
  const result = verifyTrackedWorkflows();
  console.log(JSON.stringify({ ok: true, evidenceLevel: 'mock-tested', ...result }, null, 2));
}

module.exports = {
  REQUIRED_WORKFLOW_FILES,
  inspectWorkflowPolicy,
  inspectWorkflowText,
  trackedWorkflowFiles,
  verifyTrackedWorkflows,
};
