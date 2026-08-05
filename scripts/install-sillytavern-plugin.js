'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const YAML = require('yaml');

const PLUGIN_ID = 'st-iot-bridge';
const SERVER_FILES = ['index.js', 'package.json', 'package-lock.json', 'README.md', 'SYSTEM_PROMPT.md', path.join('src', 'proxy.js')];
const UI_FILES = ['extension.js', 'style.css', 'manifest.json', 'sanitize.mjs', 'device-selection.mjs'];

function isWithin(parent, child) {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

function assertUnlinkedWithin(root, candidate) {
  const rootPath = path.resolve(root);
  const candidatePath = path.resolve(candidate);
  if (candidatePath !== rootPath && !isWithin(rootPath, candidatePath)) throw new Error('受管路径超出目标目录');
  const realpath = fs.realpathSync.native || fs.realpathSync;
  const rootReal = realpath(rootPath);
  let cursor = rootPath;
  const relative = path.relative(rootPath, candidatePath);
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, segment);
    const stat = fs.lstatSync(cursor, { throwIfNoEntry: false });
    if (!stat) break;
    if (stat.isSymbolicLink()) throw new Error(`受管路径不得经过链接: ${cursor}`);
    const resolved = realpath(cursor);
    if (resolved !== rootReal && !isWithin(rootReal, resolved)) throw new Error(`受管路径解析到目标目录之外: ${cursor}`);
  }
  return candidatePath;
}

function assertSource(sourceDir) {
  for (const relative of [...SERVER_FILES, ...UI_FILES.map((file) => path.join('ui', file))]) {
    const source = assertUnlinkedWithin(sourceDir, path.join(sourceDir, relative));
    if (!fs.statSync(source, { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`插件源码缺少 ${relative}`);
    }
  }
}

function assertSillyTavern(sillyTavernDir) {
  const root = path.resolve(sillyTavernDir || '');
  const configPath = path.join(root, 'config.yaml');
  const packagePath = path.join(root, 'package.json');
  if (!root || !fs.statSync(configPath, { throwIfNoEntry: false })?.isFile() || !fs.statSync(packagePath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('请选择包含 config.yaml 和 package.json 的 SillyTavern 目录');
  }
  assertUnlinkedWithin(root, configPath);
  assertUnlinkedWithin(root, packagePath);
  let pkg;
  try { pkg = JSON.parse(fs.readFileSync(packagePath, 'utf8')); } catch (_) { throw new Error('SillyTavern package.json 无效'); }
  if (!/sillytavern/i.test(String(pkg.name || pkg.description || ''))) throw new Error('目标目录不是 SillyTavern');
  return { root, configPath };
}

function copySelected(sourceRoot, targetRoot, files) {
  for (const relative of files) {
    const target = path.join(targetRoot, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(sourceRoot, relative), target);
  }
}

function updateConfig(configPath) {
  const text = fs.readFileSync(configPath, 'utf8');
  const config = YAML.parse(text) || {};
  const originalPort = config.port;
  config.enableServerPlugins = true;
  const next = YAML.stringify(config);
  fs.writeFileSync(configPath, next, 'utf8');
  const verified = YAML.parse(fs.readFileSync(configPath, 'utf8')) || {};
  if (verified.enableServerPlugins !== true) throw new Error('无法启用 SillyTavern server plugins');
  if (verified.port !== originalPort) throw new Error('安装器不得改变 SillyTavern 端口');
  return { port: originalPort, enableServerPlugins: true };
}

function replaceDirectory(staged, state) {
  if (state.hadOriginal) {
    fs.renameSync(state.target, state.backup);
    state.backedUp = true;
  }
  fs.mkdirSync(path.dirname(state.target), { recursive: true });
  fs.renameSync(staged, state.target);
  state.installed = true;
}

function restoreDirectory(state) {
  if (state.hadOriginal && (!state.backedUp || !fs.existsSync(state.backup))) {
    throw new Error(`插件备份缺失，保留当前目录以避免数据丢失: ${state.target}`);
  }
  if (state.installed && fs.existsSync(state.target)) fs.rmSync(state.target, { recursive: true, force: true });
  if (state.backedUp) fs.renameSync(state.backup, state.target);
}

function hashFiles(root, files) {
  return Object.fromEntries(files.map((relative) => [
    relative.replace(/\\/g, '/'),
    crypto.createHash('sha256').update(fs.readFileSync(path.join(root, relative))).digest('hex'),
  ]));
}

function installPlugin({ sillyTavernDir, sourceDir } = {}) {
  const source = path.resolve(sourceDir || path.join(__dirname, '..', 'integrations', 'sillytavern'));
  assertSource(source);
  const { root, configPath } = assertSillyTavern(sillyTavernDir);
  const serverTarget = path.join(root, 'plugins', PLUGIN_ID);
  const uiTarget = path.join(root, 'public', 'scripts', 'extensions', 'third-party', PLUGIN_ID);
  for (const target of [serverTarget, uiTarget]) assertUnlinkedWithin(root, target);

  const transaction = path.join(root, `.xiaonian-plugin-install-${process.pid}-${crypto.randomUUID()}`);
  const stageServer = path.join(transaction, 'stage-server');
  const stageUi = path.join(transaction, 'stage-ui');
  const backupServer = path.join(transaction, 'backup-server');
  const backupUi = path.join(transaction, 'backup-ui');
  const originalConfig = fs.readFileSync(configPath);
  fs.mkdirSync(stageServer, { recursive: true });
  fs.mkdirSync(stageUi, { recursive: true });
  copySelected(source, stageServer, SERVER_FILES);
  copySelected(path.join(source, 'ui'), stageUi, UI_FILES);

  const serverState = { target: serverTarget, backup: backupServer, hadOriginal: fs.existsSync(serverTarget), backedUp: false, installed: false };
  const uiState = { target: uiTarget, backup: backupUi, hadOriginal: fs.existsSync(uiTarget), backedUp: false, installed: false };
  let committed = false;
  try {
    replaceDirectory(stageServer, serverState);
    replaceDirectory(stageUi, uiState);
    const config = updateConfig(configPath);
    const serverHashes = hashFiles(serverTarget, SERVER_FILES);
    const uiHashes = hashFiles(uiTarget, UI_FILES);
    committed = true;
    try {
      fs.rmSync(transaction, { recursive: true, force: true });
    } catch (cleanupError) {
      cleanupError.code = 'INSTALL_CLEANUP_FAILED';
      cleanupError.installationApplied = true;
      cleanupError.recoveryPath = fs.existsSync(transaction) ? transaction : '';
      throw cleanupError;
    }
    return { ok: true, source, serverTarget, uiTarget, config, serverHashes, uiHashes };
  } catch (error) {
    if (committed) throw error;
    const rollbackErrors = [];
    try { fs.writeFileSync(configPath, originalConfig); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
    for (const state of [uiState, serverState]) {
      try { restoreDirectory(state); } catch (rollbackError) { rollbackErrors.push(rollbackError); }
    }
    try { fs.rmSync(transaction, { recursive: true, force: true }); } catch (cleanupError) { rollbackErrors.push(cleanupError); }
    if (rollbackErrors.length) {
      throw new AggregateError([error, ...rollbackErrors], `插件安装失败，恢复材料保留在 ${transaction}`);
    }
    throw error;
  }
}

function readOption(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : '';
}

function packagedSourceDir() {
  if (process.resourcesPath) {
    const packaged = path.join(process.resourcesPath, 'integrations', 'sillytavern');
    if (fs.existsSync(packaged)) return packaged;
  }
  return path.join(__dirname, '..', 'integrations', 'sillytavern');
}

if (require.main === module) {
  try {
    const sillyTavernDir = readOption('--sillytavern-dir');
    if (!sillyTavernDir) throw new Error('请使用 --sillytavern-dir 指定 SillyTavern 目录');
    const result = installPlugin({ sillyTavernDir, sourceDir: packagedSourceDir() });
    process.stdout.write(`小念酒馆插件已安装：${result.serverTarget}\n`);
  } catch (error) {
    process.stderr.write(`安装失败：${error?.message || error}\n`);
    process.exitCode = 1;
  }
}

module.exports = { PLUGIN_ID, SERVER_FILES, UI_FILES, assertSillyTavern, assertUnlinkedWithin, hashFiles, installPlugin, packagedSourceDir };
