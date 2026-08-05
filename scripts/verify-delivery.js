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
const CONFIG_EXTENSIONS = new Set(['.conf', '.env', '.ini', '.json', '.properties', '.toml', '.yaml', '.yml']);
const KEY_FILE_EXTENSIONS = new Set(['.key', '.pem']);
const NO_IGNORED_DIRECTORIES = new Set();
const UNPACKED_RESOURCES = 'release/win-unpacked/resources';
const APP_ASAR = `${UNPACKED_RESOURCES}/app.asar`;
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
  return String(value || '').replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '').replace(/\/+$/, '');
}

function exists(root, relativePath) {
  return fs.existsSync(path.join(root, ...normalizePath(relativePath).split('/')));
}

function walkInventory(root, relativeRoot = '', ignoredDirectories = IGNORED_DIRECTORIES) {
  const absoluteRoot = path.join(root, ...normalizePath(relativeRoot).split('/').filter(Boolean));
  let rootStat;
  try {
    rootStat = fs.lstatSync(absoluteRoot);
  } catch (error) {
    if (error?.code === 'ENOENT') return { files: [], symlinks: [], unreadable: [] };
    return { files: [], symlinks: [], unreadable: [normalizePath(relativeRoot) || '.'] };
  }
  if (rootStat.isSymbolicLink()) {
    return { files: [], symlinks: [normalizePath(relativeRoot) || '.'], unreadable: [] };
  }
  if (rootStat.isFile()) {
    return { files: [normalizePath(relativeRoot)], symlinks: [], unreadable: [] };
  }
  if (!rootStat.isDirectory()) {
    return { files: [], symlinks: [], unreadable: [normalizePath(relativeRoot) || '.'] };
  }

  const files = [];
  const symlinks = [];
  const unreadable = [];
  const pending = [[absoluteRoot, normalizePath(relativeRoot)]];
  while (pending.length) {
    const [currentAbsolute, currentRelative] = pending.pop();
    let entries;
    try {
      entries = fs.readdirSync(currentAbsolute, { withFileTypes: true });
    } catch {
      unreadable.push(currentRelative || '.');
      continue;
    }
    for (const entry of entries) {
      const childAbsolute = path.join(currentAbsolute, entry.name);
      const childRelative = normalizePath(path.posix.join(currentRelative, entry.name));
      let childStat;
      try {
        childStat = fs.lstatSync(childAbsolute);
      } catch {
        unreadable.push(childRelative);
        continue;
      }
      if (childStat.isSymbolicLink()) {
        symlinks.push(childRelative);
      } else if (childStat.isDirectory()) {
        if (ignoredDirectories.has(entry.name)) continue;
        pending.push([childAbsolute, childRelative]);
      } else if (childStat.isFile()) {
        files.push(childRelative);
      } else {
        unreadable.push(childRelative);
      }
    }
  }
  return {
    files: files.sort(),
    symlinks: symlinks.sort(),
    unreadable: unreadable.sort(),
  };
}

function readFileBuffer(root, relativePath, issues = []) {
  const absolutePath = path.join(root, ...normalizePath(relativePath).split('/'));
  try {
    return fs.readFileSync(absolutePath);
  } catch {
    issues.push(`UNSCANNABLE_FILE:${normalizePath(relativePath)}`);
    return null;
  }
}

function decodeText(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return buffer.subarray(2).toString('utf16le');
  }
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192));
  let zeroes = 0;
  for (const byte of sample) if (byte === 0) zeroes += 1;
  if (sample.length && zeroes / sample.length > 0.02) return null;
  return buffer.toString('utf8');
}

function appendInventoryIssues(issues, inventory) {
  for (const relativePath of inventory.symlinks) issues.push(`UNSCANNABLE_SYMLINK:${relativePath}`);
  for (const relativePath of inventory.unreadable) issues.push(`UNSCANNABLE_PATH:${relativePath}`);
}

function checkRepositoryLayout(root) {
  const issues = [];
  appendInventoryIssues(issues, walkInventory(root));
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

function scanDeviceBuffer(relativePath, buffer, issues) {
  if (hasDeviceLayerPath(relativePath) || DEVICE_FILE_EXTENSION.test(relativePath)) {
    issues.push(`DEVICE_LAYER_PATH:${normalizePath(relativePath)}`);
    return;
  }
  const byteSource = buffer.toString('latin1');
  if (DEVICE_IMPORT.test(byteSource) || DEVICE_RUNTIME_API.test(byteSource)) {
    issues.push(`DEVICE_LAYER_RUNTIME:${normalizePath(relativePath)}`);
  }

  if (path.posix.basename(normalizePath(relativePath)).toLowerCase() !== 'package.json') return;
  const source = decodeText(buffer);
  if (source === null) {
    issues.push(`PACKAGE_JSON_INVALID:${normalizePath(relativePath)}`);
    return;
  }
  let packageJson;
  try {
    packageJson = JSON.parse(source);
  } catch {
    issues.push(`PACKAGE_JSON_INVALID:${normalizePath(relativePath)}`);
    return;
  }
  for (const dependency of packageDependencyNames(packageJson)) {
    if (isDeviceDependency(dependency)) {
      issues.push(`DEVICE_LAYER_DEPENDENCY:${normalizePath(relativePath)}:${dependency}`);
    }
  }
}

function checkNoDeviceLayer(root) {
  const issues = [];
  const inventories = SOURCE_ROOTS.map((sourceRoot) => walkInventory(root, sourceRoot));
  for (const inventory of inventories) appendInventoryIssues(issues, inventory);
  const packaging = collectPackagingSources(root);
  issues.push(...packaging.issues);
  const files = [...new Set([
    'package.json',
    ...inventories.flatMap(({ files: inventoryFiles }) => inventoryFiles),
    ...packaging.files,
  ])].sort();
  for (const relativePath of files) {
    if (!exists(root, relativePath)) continue;
    const buffer = readFileBuffer(root, relativePath, issues);
    if (buffer !== null) scanDeviceBuffer(relativePath, buffer, issues);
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
    const normalizedPattern = normalizePath(pattern);
    const matchesDirectory = !/[?*]/.test(normalizedPattern)
      && normalizePath(relativePath).startsWith(`${normalizedPattern}/`);
    if (globToRegExp(pattern).test(relativePath) || matchesDirectory) included = !excluded;
  }
  return included;
}

function isOutsideRepositorySource(root, source) {
  if (typeof source !== 'string' || !source.trim()) return false;
  const absoluteSource = path.resolve(root, source);
  const relativeSource = path.relative(root, absoluteSource);
  return relativeSource.startsWith('..') || path.isAbsolute(relativeSource);
}

function selectFileSetEntries(root, entries, issues, { defaultAll = false } = {}) {
  const selected = new Set();
  const stringPatterns = (entries || []).filter((entry) => typeof entry === 'string');
  for (const pattern of stringPatterns) {
    const sourcePattern = pattern.startsWith('!') ? pattern.slice(1) : pattern;
    if (isOutsideRepositorySource(root, sourcePattern)) issues.push('PACKAGE_SOURCE_OUTSIDE_ROOT:package.json');
  }

  if (defaultAll || stringPatterns.length) {
    const inventory = walkInventory(root);
    appendInventoryIssues(issues, inventory);
    const hasPositivePattern = stringPatterns.some((pattern) => !pattern.startsWith('!'));
    const defaultIncluded = defaultAll || !hasPositivePattern;
    for (const relativePath of inventory.files) {
      if (patternsIncludeFile(stringPatterns, relativePath, defaultIncluded)) selected.add(relativePath);
    }
  }

  for (const entry of entries || []) {
    if (!entry || typeof entry !== 'object') continue;
    const from = typeof entry.from === 'string' && entry.from.trim() ? entry.from : '.';
    if (isOutsideRepositorySource(root, from)) {
      issues.push('PACKAGE_SOURCE_OUTSIDE_ROOT:package.json');
      continue;
    }
    const fromRelative = normalizePath(path.relative(root, path.resolve(root, from)));
    const inventory = walkInventory(root, fromRelative, NO_IGNORED_DIRECTORIES);
    appendInventoryIssues(issues, inventory);
    const filters = Array.isArray(entry.filter) ? entry.filter.filter((filter) => typeof filter === 'string') : [];
    const hasPositiveFilter = filters.some((filter) => !filter.startsWith('!'));
    for (const relativePath of inventory.files) {
      const localPath = fromRelative && relativePath.startsWith(`${fromRelative}/`)
        ? relativePath.slice(fromRelative.length + 1)
        : path.posix.basename(relativePath);
      if (patternsIncludeFile(filters, localPath, !hasPositiveFilter)) selected.add(relativePath);
    }
  }
  return selected;
}

function collectPackagingSources(root) {
  const issues = [];
  let packageJson;
  try {
    packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  } catch {
    return { appFiles: [], resourceFiles: [], files: [], issues: ['PACKAGE_JSON_INVALID:package.json'] };
  }
  const build = packageJson.build;
  if (!build || typeof build !== 'object') {
    return { appFiles: [], resourceFiles: [], files: [], issues: ['PACKAGE_BUILD_MISSING:package.json'] };
  }
  const fileEntries = Array.isArray(build.files) ? build.files : undefined;
  const resourceEntries = Array.isArray(build.extraResources) ? build.extraResources : [];
  const appFiles = selectFileSetEntries(root, fileEntries || [], issues, { defaultAll: fileEntries === undefined });
  const resourceFiles = selectFileSetEntries(root, resourceEntries, issues);
  return {
    appFiles: [...appFiles].sort(),
    resourceFiles: [...resourceFiles].sort(),
    files: [...new Set([...appFiles, ...resourceFiles])].sort(),
    issues,
  };
}

function textFromBuffer(relativePath, buffer) {
  return decodeText(buffer);
}

function credentialIssuesForBuffer(relativePath, buffer) {
  const issues = [];
  const extension = path.extname(relativePath).toLowerCase();
  if (KEY_FILE_EXTENSIONS.has(extension)) issues.push(`CREDENTIAL_KEY_FILE:${relativePath}`);
  const source = textFromBuffer(relativePath, buffer);
  if (source === null) return issues;
  for (const [rule, pattern] of SECRET_PATTERNS) {
    if (pattern.test(source)) issues.push(`${rule}:${relativePath}`);
  }
  if (assignmentContainsCredential(relativePath, source)) {
    issues.push(`CREDENTIAL_ASSIGNMENT:${relativePath}`);
  }
  return issues;
}

function scanPackagedBuffer(relativePath, buffer, scope) {
  const issues = credentialIssuesForBuffer(relativePath, buffer);
  if (normalizePath(relativePath).includes('integrations/control-panel')) {
    issues.push(`${scope}_LEGACY_SOURCE:${relativePath}`);
  }
  if (hasDeviceLayerPath(relativePath) || DEVICE_FILE_EXTENSION.test(relativePath)) {
    issues.push(`${scope}_DEVICE_LAYER_PATH:${relativePath}`);
    return issues;
  }

  const source = textFromBuffer(relativePath, buffer);
  if (source !== null && (DEVICE_IMPORT.test(source) || DEVICE_RUNTIME_API.test(source))) {
    issues.push(`${scope}_DEVICE_LAYER_RUNTIME:${relativePath}`);
  }
  if (source !== null && path.basename(relativePath).toLowerCase() === 'package.json') {
    try {
      const packageJson = JSON.parse(source);
      for (const dependency of packageDependencyNames(packageJson)) {
        if (isDeviceDependency(dependency)) {
          issues.push(`${scope}_DEVICE_LAYER_DEPENDENCY:${relativePath}:${dependency}`);
        }
      }
    } catch {
      // A non-root package.json can be application data. Other checks own JSON validity.
    }
  }
  return issues;
}

function normalizeArchivePath(value) {
  return normalizePath(String(value || '').replace(/^[/\\]+/, ''));
}

function artifactPluginState(files) {
  const fileSet = new Set(files.map(normalizePath));
  return {
    present: PLUGIN_REPRESENTATIVES.some((file) => fileSet.has(file)),
    complete: PLUGIN_REPRESENTATIVES.every((file) => fileSet.has(file)),
  };
}

function checkPackagedArtifacts(root, { requireWindowsArtifacts = false } = {}) {
  const unpackedRoot = path.join(root, 'release', 'win-unpacked');
  if (!fs.existsSync(unpackedRoot)) {
    return requireWindowsArtifacts ? ['PACKAGE_ARTIFACT_UNPACKED_MISSING:release/win-unpacked'] : [];
  }

  const issues = [];
  if (requireWindowsArtifacts) {
    const releaseRoot = path.join(root, 'release');
    const installers = fs.readdirSync(releaseRoot, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.exe$/i.test(entry.name) && !/^uninstall/i.test(entry.name));
    if (!installers.length) issues.push('PACKAGE_ARTIFACT_INSTALLER_MISSING:release');
    for (const installer of installers) {
      if (fs.statSync(path.join(releaseRoot, installer.name)).size === 0) {
        issues.push(`PACKAGE_ARTIFACT_INSTALLER_EMPTY:release/${normalizePath(installer.name)}`);
      }
    }
  }
  const resourcesRoot = path.join(root, ...UNPACKED_RESOURCES.split('/'));
  if (!fs.existsSync(resourcesRoot)) return [`PACKAGE_ARTIFACT_RESOURCES_MISSING:${UNPACKED_RESOURCES}`];

  const asarPath = path.join(root, ...APP_ASAR.split('/'));
  const archiveFiles = [];
  if (!fs.existsSync(asarPath)) {
    issues.push(`PACKAGE_ARTIFACT_ASAR_MISSING:${APP_ASAR}`);
  } else {
    try {
      const asar = require('@electron/asar');
      asar.uncache(asarPath);
      for (const listedPath of asar.listPackage(asarPath)) {
        const archiveLookupPath = String(listedPath).replace(/^[/\\]+/, '');
        const relativePath = normalizeArchivePath(listedPath);
        const stat = asar.statFile(asarPath, archiveLookupPath, false);
        if (stat.link) {
          issues.push(`PACKAGE_ARTIFACT_SYMLINK:app.asar/${relativePath}`);
        } else if (!stat.files) {
          archiveFiles.push(relativePath);
          const buffer = asar.extractFile(asarPath, archiveLookupPath);
          issues.push(...scanPackagedBuffer(`app.asar/${relativePath}`, buffer, 'PACKAGE_ARTIFACT'));
        }
      }
    } catch {
      issues.push(`PACKAGE_ARTIFACT_ASAR_INVALID:${APP_ASAR}`);
    }
  }

  const resources = walkInventory(resourcesRoot, '', new Set());
  for (const relativePath of resources.symlinks) {
    issues.push(`PACKAGE_ARTIFACT_SYMLINK:resources/${relativePath}`);
  }
  for (const relativePath of resources.unreadable) {
    issues.push(`PACKAGE_ARTIFACT_UNREADABLE:resources/${relativePath}`);
  }
  const externalFiles = resources.files.filter((relativePath) => normalizePath(relativePath) !== 'app.asar');
  for (const relativePath of externalFiles) {
    try {
      const buffer = fs.readFileSync(path.join(resourcesRoot, ...relativePath.split('/')));
      issues.push(...scanPackagedBuffer(`resources/${relativePath}`, buffer, 'PACKAGE_ARTIFACT'));
    } catch {
      issues.push(`PACKAGE_ARTIFACT_UNREADABLE:resources/${relativePath}`);
    }
  }

  const archivePlugin = artifactPluginState(archiveFiles);
  const externalPlugin = artifactPluginState(externalFiles);
  const pluginCopies = Number(archivePlugin.present) + Number(externalPlugin.present);
  if (pluginCopies === 0) issues.push(`PACKAGE_ARTIFACT_PLUGIN_MISSING:${UNPACKED_RESOURCES}`);
  if (pluginCopies > 1) issues.push(`PACKAGE_ARTIFACT_PLUGIN_DUPLICATED:${UNPACKED_RESOURCES}`);
  if ((archivePlugin.present && !archivePlugin.complete) || (externalPlugin.present && !externalPlugin.complete)) {
    issues.push(`PACKAGE_ARTIFACT_PLUGIN_INCOMPLETE:${UNPACKED_RESOURCES}`);
  }
  return issues;
}

function checkPackageBoundary(root, options = {}) {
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
  const packaging = collectPackagingSources(root);
  issues.push(...packaging.issues);
  const isPluginSource = (relativePath) => relativePath === CANONICAL_PLUGIN
    || relativePath.startsWith(`${CANONICAL_PLUGIN}/`);
  const appCopy = packaging.appFiles.some(isPluginSource) ? 1 : 0;
  let resourceCopies = 0;
  for (const entry of extraResources) {
    const entryIssues = [];
    const selectedFiles = selectFileSetEntries(root, [entry], entryIssues);
    issues.push(...entryIssues);
    if ([...selectedFiles].some(isPluginSource)) resourceCopies += 1;
  }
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
  for (const relativePath of packaging.files) {
    try {
      const buffer = fs.readFileSync(path.join(root, ...relativePath.split('/')));
      issues.push(...scanPackagedBuffer(relativePath, buffer, 'PACKAGE_SOURCE'));
    } catch {
      issues.push(`PACKAGE_SOURCE_UNREADABLE:${relativePath}`);
    }
  }
  issues.push(...checkPackagedArtifacts(root, options));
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
  if (/^\$\{\{\s*secrets\.[A-Z][A-Z0-9_]*\s*\}\}$/i.test(normalized)) return true;
  if (/^<[^>]+>$/.test(normalized)) return true;
  return /^(?:change[-_ ]?me|dummy|example|none|null|placeholder|redacted|replace[-_ ]?me|test(?:[-_ ]?only)?|your[-_ ].*)$/i.test(normalized);
}

function isCredentialKey(value) {
  const words = String(value || '')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (words.some((word) => ['apikey', 'credential', 'passwd', 'password', 'secret', 'token'].includes(word))) {
    return true;
  }
  return words.some((word, index) => word === 'api' && words[index + 1] === 'key');
}

function jsonContainsCredential(value) {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(jsonContainsCredential);
  const dependencyMaps = new Set([
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'packages',
    'peerDependencies',
    'resolutions',
  ]);
  for (const [key, child] of Object.entries(value)) {
    if (dependencyMaps.has(key)) continue;
    if (typeof child === 'string' && isCredentialKey(key) && !isPlaceholder(child)) return true;
    if (jsonContainsCredential(child)) return true;
  }
  return false;
}

function assignmentContainsCredential(relativePath, source) {
  const extension = path.extname(relativePath).toLowerCase();
  const basename = path.basename(relativePath).toLowerCase();
  if (!CONFIG_EXTENSIONS.has(extension) && !basename.startsWith('.env')) return false;
  if (extension === '.json') {
    try {
      return jsonContainsCredential(JSON.parse(source));
    } catch {
      // Invalid JSON still gets the conservative line scanner below.
    }
  }
  for (const line of source.split(/\r?\n/)) {
    const envMatch = line.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/i);
    if (envMatch && isCredentialKey(envMatch[1]) && !isPlaceholder(envMatch[2])) return true;
    const structuredMatch = line.match(/^\s*['"]?([\w.-]+)['"]?\s*:\s*(['"])(.*?)\2\s*,?\s*$/i);
    if (structuredMatch && isCredentialKey(structuredMatch[1]) && !isPlaceholder(structuredMatch[3])) return true;
  }
  return false;
}

function checkCredentials(root) {
  const issues = [];
  const inventory = walkInventory(root);
  for (const relativePath of inventory.symlinks) issues.push(`UNSCANNABLE_SYMLINK:${relativePath}`);
  for (const relativePath of inventory.unreadable) issues.push(`UNSCANNABLE_PATH:${relativePath}`);
  for (const relativePath of inventory.files) {
    try {
      const buffer = fs.readFileSync(path.join(root, ...relativePath.split('/')));
      issues.push(...credentialIssuesForBuffer(relativePath, buffer));
    } catch {
      issues.push(`UNSCANNABLE_PATH:${relativePath}`);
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

function verifyDelivery(root = DEFAULT_ROOT, options = {}) {
  const resolvedRoot = path.resolve(root);
  const checks = [
    ['repository-layout', checkRepositoryLayout],
    ['device-layer', checkNoDeviceLayer],
    ['package-boundary', (target) => checkPackageBoundary(target, options)],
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
    const requireWindowsArtifacts = process.argv.includes('--require-windows-artifacts');
    for (const result of verifyDelivery(DEFAULT_ROOT, { requireWindowsArtifacts })) {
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
