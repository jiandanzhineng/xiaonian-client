'use strict';

const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');

const DEFAULT_ROOT = path.resolve(__dirname, '..');
const CANONICAL_PLUGIN = 'integrations/sillytavern';
const LEGACY_PATHS = [
  'integrations/control-panel',
  'src',
  'ui',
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
const SOURCE_ROOTS = [
  'backend',
  'electron',
  'frontend',
  CANONICAL_PLUGIN,
  'scripts/install-sillytavern-plugin.js',
];
const IGNORED_DIRECTORIES = new Set([
  '.git',
  '.cache',
  '.runtime',
  '.test-artifacts',
  'node_modules',
  'release',
]);
const TEXT_EXTENSIONS = new Set([
  '', '.cjs', '.cmd', '.conf', '.css', '.env', '.html', '.ini', '.js', '.json',
  '.jsx', '.md', '.mjs', '.properties', '.ps1', '.sh', '.toml', '.ts', '.tsx',
  '.txt', '.vue', '.yaml', '.yml',
]);
const CONFIG_EXTENSIONS = new Set(['.conf', '.env', '.ini', '.json', '.properties', '.toml', '.yaml', '.yml']);
const DEVICE_PATH_TOKENS = new Set(['ble', 'blufi', 'bluetooth', 'firmware', 'firmwares', 'mqtt', 'mosquitto']);
const DEVICE_FILE_EXTENSION = /\.(?:bin|hex|ino|uf2)$/i;
const DEVICE_IMPORT = /(?:require\s*\(\s*|from\s+|import\s*\(\s*|import\s*)['"](?:@abandonware\/noble|async-mqtt|bleno|mqtt|noble|node-ble)(?:\/[^'"]*)?['"]/i;
const DEVICE_RUNTIME_API = /(?:navigator\.bluetooth\b|\b(?:ble|blufi|mqtt|mqtts):\/\/)/i;
const SECRET_PATTERNS = [
  ['CREDENTIAL_PRIVATE_KEY', /-----BEGIN (?:EC |OPENSSH |PGP |RSA )?PRIVATE KEY-----/],
  ['CREDENTIAL_PROVIDER_KEY', /\bsk-(?:live-|proj-)?[A-Za-z0-9_-]{20,}\b/],
  ['CREDENTIAL_GITHUB_TOKEN', /\bgh[pousr]_[A-Za-z0-9]{20,}\b/],
  ['CREDENTIAL_AWS_KEY', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['CREDENTIAL_BEARER_TOKEN', /\bBearer\s+[A-Za-z0-9._~-]{24,}\b/i],
];
const REQUIRED_PLUGIN_FILES = ['index.js', 'package.json', 'src', 'ui'];
const PLUGIN_REPRESENTATIVES = [
  `${CANONICAL_PLUGIN}/index.js`,
  `${CANONICAL_PLUGIN}/package.json`,
  `${CANONICAL_PLUGIN}/ui/manifest.json`,
];

class DeliveryVerificationError extends Error {
  constructor(issues) {
    const uniqueIssues = [...new Set(issues)].sort();
    super(uniqueIssues.join('\n'));
    this.name = 'DeliveryVerificationError';
    this.issues = uniqueIssues;
  }
}

function normalizePath(value) {
  return String(value || '').replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
}

function exists(root, relativePath) {
  return fs.existsSync(path.join(root, ...normalizePath(relativePath).split('/')));
}

function walkFiles(root, relativeRoot = '') {
  const absoluteRoot = path.join(root, ...normalizePath(relativeRoot).split('/').filter(Boolean));
  if (!fs.existsSync(absoluteRoot)) return [];
  const rootStat = fs.lstatSync(absoluteRoot);
  if (rootStat.isFile()) return [normalizePath(relativeRoot)];
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) return [];

  const files = [];
  const pending = [[absoluteRoot, normalizePath(relativeRoot)]];
  while (pending.length) {
    const [currentAbsolute, currentRelative] = pending.pop();
    for (const entry of fs.readdirSync(currentAbsolute, { withFileTypes: true })) {
      if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) continue;
      const childAbsolute = path.join(currentAbsolute, entry.name);
      const childRelative = normalizePath(path.posix.join(currentRelative, entry.name));
      if (entry.isDirectory()) {
        pending.push([childAbsolute, childRelative]);
      } else if (entry.isFile()) {
        files.push(childRelative);
      }
    }
  }
  return files.sort();
}

function readText(root, relativePath) {
  const absolutePath = path.join(root, ...normalizePath(relativePath).split('/'));
  const stat = fs.statSync(absolutePath);
  if (stat.size > 2 * 1024 * 1024) return null;
  const extension = path.extname(relativePath).toLowerCase();
  const basename = path.basename(relativePath).toLowerCase();
  if (!TEXT_EXTENSIONS.has(extension) && !basename.startsWith('.env')) return null;
  const buffer = fs.readFileSync(absolutePath);
  if (buffer.includes(0)) return null;
  return buffer.toString('utf8');
}

function checkRepositoryLayout(root) {
  const issues = [];
  for (const relativePath of LEGACY_PATHS) {
    if (exists(root, relativePath)) issues.push(`LEGACY_SOURCE_PRESENT:${normalizePath(relativePath)}`);
  }

  for (const required of REQUIRED_PLUGIN_FILES) {
    const relativePath = `${CANONICAL_PLUGIN}/${required}`;
    if (!exists(root, relativePath)) issues.push(`CANONICAL_PLUGIN_INCOMPLETE:${relativePath}`);
  }

  const integrationsRoot = path.join(root, 'integrations');
  if (fs.existsSync(integrationsRoot)) {
    for (const entry of fs.readdirSync(integrationsRoot, { withFileTypes: true })) {
      if (entry.name === '.cache') continue;
      if (entry.name !== 'sillytavern') {
        issues.push(`NON_CANONICAL_INTEGRATION:${normalizePath(`integrations/${entry.name}`)}`);
      }
    }
  }
  return issues;
}

function packageDependencyNames(packageJson) {
  return [
    ...Object.keys(packageJson.dependencies || {}),
    ...Object.keys(packageJson.optionalDependencies || {}),
    ...Object.keys(packageJson.peerDependencies || {}),
  ];
}

function isDeviceDependency(name) {
  return /^(?:@abandonware\/noble|async-mqtt|bleno|mqtt|noble|node-ble)(?:$|\/)/i.test(name);
}

function hasDeviceLayerPath(relativePath) {
  return normalizePath(relativePath).split('/').some((segment) => {
    const tokens = segment
      .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
    return tokens.some((token) => DEVICE_PATH_TOKENS.has(token));
  });
}

function checkNoDeviceLayer(root) {
  const issues = [];
  const files = [...new Set(SOURCE_ROOTS.flatMap((sourceRoot) => walkFiles(root, sourceRoot)))];
  for (const relativePath of files) {
    if (hasDeviceLayerPath(relativePath) || DEVICE_FILE_EXTENSION.test(relativePath)) {
      issues.push(`DEVICE_LAYER_PATH:${relativePath}`);
      continue;
    }
    const source = readText(root, relativePath);
    if (source === null) continue;
    if (DEVICE_IMPORT.test(source) || DEVICE_RUNTIME_API.test(source)) {
      issues.push(`DEVICE_LAYER_RUNTIME:${relativePath}`);
    }
  }

  const packageFiles = ['package.json', ...files.filter((file) => file.endsWith('/package.json'))];
  for (const relativePath of [...new Set(packageFiles)]) {
    if (!exists(root, relativePath)) continue;
    let packageJson;
    try {
      packageJson = JSON.parse(fs.readFileSync(path.join(root, ...relativePath.split('/')), 'utf8'));
    } catch {
      issues.push(`PACKAGE_JSON_INVALID:${relativePath}`);
      continue;
    }
    for (const dependency of packageDependencyNames(packageJson)) {
      if (isDeviceDependency(dependency)) issues.push(`DEVICE_LAYER_DEPENDENCY:${relativePath}:${dependency}`);
    }
  }
  return issues;
}

function globToRegExp(pattern) {
  let source = normalizePath(pattern);
  let expression = '^';
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (character === '*') {
      if (source[index + 1] === '*') {
        index += 1;
        if (source[index + 1] === '/') {
          index += 1;
          expression += '(?:.*/)?';
        } else {
          expression += '.*';
        }
      } else {
        expression += '[^/]*';
      }
    } else if (character === '?') {
      expression += '[^/]';
    } else {
      expression += character.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
    }
  }
  return new RegExp(`${expression}$`);
}

function patternsIncludeFile(patterns, relativePath, defaultIncluded) {
  let included = defaultIncluded;
  for (const entry of patterns || []) {
    if (typeof entry !== 'string') continue;
    const excluded = entry.startsWith('!');
    const pattern = excluded ? entry.slice(1) : entry;
    if (globToRegExp(pattern).test(relativePath)) included = !excluded;
  }
  return included;
}

function fileSetIncludesPlugin(entry) {
  if (typeof entry === 'string') {
    return patternsIncludeFile([entry], PLUGIN_REPRESENTATIVES[0], false)
      || normalizePath(entry) === CANONICAL_PLUGIN;
  }
  if (!entry || typeof entry !== 'object' || typeof entry.from !== 'string') return false;
  const from = normalizePath(entry.from);
  const candidates = PLUGIN_REPRESENTATIVES.flatMap((file) => {
    if (!from) return [file];
    if (file === from) return [path.posix.basename(file)];
    if (file.startsWith(`${from}/`)) return [file.slice(from.length + 1)];
    return [];
  });
  if (!candidates.length) return false;
  const filters = Array.isArray(entry.filter) ? entry.filter : undefined;
  return candidates.some((file) => patternsIncludeFile(filters, file, filters === undefined));
}

function appFilesIncludePlugin(files) {
  if (files === undefined) return true;
  if (!Array.isArray(files)) return false;
  const stringPatterns = files.filter((entry) => typeof entry === 'string');
  if (PLUGIN_REPRESENTATIVES.some((file) => patternsIncludeFile(stringPatterns, file, false))) return true;
  return files.some((entry) => typeof entry === 'object' && fileSetIncludesPlugin(entry));
}

function checkPackageBoundary(root) {
  const issues = [];
  const packagePath = path.join(root, 'package.json');
  let packageJson;
  try {
    packageJson = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  } catch {
    return ['PACKAGE_JSON_INVALID:package.json'];
  }
  const build = packageJson.build;
  if (!build || typeof build !== 'object') return ['PACKAGE_BUILD_MISSING:package.json'];

  const files = Array.isArray(build.files) ? build.files : undefined;
  const extraResources = Array.isArray(build.extraResources) ? build.extraResources : [];
  const appCopy = appFilesIncludePlugin(files) ? 1 : 0;
  const resourceCopies = extraResources.filter(fileSetIncludesPlugin).length;
  const totalCopies = appCopy + resourceCopies;
  if (totalCopies === 0) issues.push('PACKAGE_PLUGIN_MISSING:package.json');
  if (totalCopies > 1) issues.push('PACKAGE_PLUGIN_DUPLICATED:package.json');

  const buildSources = [
    ...(files || []).map((entry) => typeof entry === 'string' ? entry : entry?.from),
    ...extraResources.map((entry) => typeof entry === 'string' ? entry : entry?.from),
  ].filter((entry) => typeof entry === 'string').map(normalizePath);
  for (const source of buildSources) {
    if (source.includes('integrations/control-panel')) {
      issues.push('PACKAGE_LEGACY_SOURCE:package.json');
    }
  }
  return issues;
}

function isPlaceholder(value) {
  const normalized = String(value || '')
    .trim()
    .replace(/[,;]$/, '')
    .replace(/^['"]|['"]$/g, '')
    .trim();
  if (!normalized) return true;
  if (/^\$\{?[A-Z][A-Z0-9_]*\}?$/i.test(normalized)) return true;
  if (/^<[^>]+>$/.test(normalized)) return true;
  return /^(?:change[-_ ]?me|dummy|example|none|null|placeholder|redacted|replace[-_ ]?me|test(?:[-_ ]?only)?|your[-_ ].*)$/i.test(normalized);
}

function assignmentContainsCredential(relativePath, source) {
  const extension = path.extname(relativePath).toLowerCase();
  const basename = path.basename(relativePath).toLowerCase();
  if (!CONFIG_EXTENSIONS.has(extension) && !basename.startsWith('.env')) return false;
  for (const line of source.split(/\r?\n/)) {
    const envMatch = line.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*(?:API_KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL)[A-Z0-9_]*)\s*=\s*(.*?)\s*$/i);
    if (envMatch && !isPlaceholder(envMatch[2])) return true;
    const structuredMatch = line.match(/^\s*['"]?([\w.-]*(?:api[_-]?key|token|secret|password|passwd|credential)[\w.-]*)['"]?\s*:\s*(['"])(.*?)\2\s*,?\s*$/i);
    if (structuredMatch && !isPlaceholder(structuredMatch[3])) return true;
  }
  return false;
}

function checkCredentials(root) {
  const issues = [];
  for (const relativePath of walkFiles(root)) {
    const source = readText(root, relativePath);
    if (source === null) continue;
    for (const [rule, pattern] of SECRET_PATTERNS) {
      if (pattern.test(source)) issues.push(`${rule}:${relativePath}`);
    }
    if (assignmentContainsCredential(relativePath, source)) {
      issues.push(`CREDENTIAL_ASSIGNMENT:${relativePath}`);
    }
  }
  return issues;
}

function checkWorkflow(root) {
  const workflowPath = path.join(root, '.github', 'workflows', 'quality.yml');
  let workflow;
  try {
    workflow = YAML.parse(fs.readFileSync(workflowPath, 'utf8'));
  } catch {
    return ['QUALITY_WORKFLOW_INVALID:.github/workflows/quality.yml'];
  }
  const jobs = workflow?.jobs && typeof workflow.jobs === 'object' ? Object.values(workflow.jobs) : [];
  const commands = jobs.flatMap((job) => Array.isArray(job?.steps) ? job.steps : [])
    .map((step) => step?.run)
    .filter((command) => typeof command === 'string')
    .map((command) => command.trim());
  const expected = ['npm ci', 'npm test', 'npm run build'];
  const issues = [];
  if (JSON.stringify(commands) !== JSON.stringify(expected)) {
    issues.push('QUALITY_WORKFLOW_COMMANDS:.github/workflows/quality.yml');
  }
  const serialized = JSON.stringify(workflow).toLowerCase();
  if (serialized.includes('control-panel') || serialized.includes('python')) {
    issues.push('QUALITY_WORKFLOW_LEGACY:.github/workflows/quality.yml');
  }
  return issues;
}

function verifyDelivery(root = DEFAULT_ROOT) {
  const resolvedRoot = path.resolve(root);
  const checks = [
    ['repository-layout', checkRepositoryLayout],
    ['device-layer', checkNoDeviceLayer],
    ['package-boundary', checkPackageBoundary],
    ['credentials', checkCredentials],
    ['quality-workflow', checkWorkflow],
  ];
  const results = [];
  const issues = [];
  for (const [name, check] of checks) {
    const checkIssues = check(resolvedRoot);
    results.push({ name, ok: checkIssues.length === 0 });
    issues.push(...checkIssues);
  }
  if (issues.length) throw new DeliveryVerificationError(issues);
  return results;
}

if (require.main === module) {
  try {
    for (const result of verifyDelivery()) {
      process.stdout.write(`[delivery] ${result.name}: ok\n`);
    }
  } catch (error) {
    const issues = error instanceof DeliveryVerificationError
      ? error.issues
      : ['DELIVERY_CHECK_FAILED:unknown'];
    for (const issue of issues) process.stderr.write(`[delivery] ${issue}\n`);
    process.exitCode = 1;
  }
}

module.exports = {
  DeliveryVerificationError,
  checkCredentials,
  checkNoDeviceLayer,
  checkPackageBoundary,
  checkRepositoryLayout,
  checkWorkflow,
  verifyDelivery,
};
