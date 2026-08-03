const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function resolveNpmInvocation({
  platform = process.platform,
  execPath = process.execPath,
  existsSync = fs.existsSync,
} = {}) {
  if (platform !== 'win32') {
    return { command: 'npm', argsPrefix: [] };
  }

  const npmCli = path.join(path.dirname(execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  if (!existsSync(npmCli)) {
    const error = new Error(`当前 Node.js 运行时缺少 npm CLI：${npmCli}。请重新准备包含 npm 的 Node.js 运行时后重试。`);
    error.code = 'NPM_CLI_NOT_FOUND';
    throw error;
  }
  return { command: execPath, argsPrefix: [npmCli] };
}

function spawnNpmSync(args, options = {}, {
  invocation = resolveNpmInvocation(),
  spawnImpl = spawnSync,
} = {}) {
  return spawnImpl(invocation.command, [...invocation.argsPrefix, ...args], options);
}

function spawnNpm(args, options = {}, {
  invocation = resolveNpmInvocation(),
  spawnImpl = spawn,
} = {}) {
  return spawnImpl(invocation.command, [...invocation.argsPrefix, ...args], options);
}

module.exports = {
  resolveNpmInvocation,
  spawnNpm,
  spawnNpmSync,
};
