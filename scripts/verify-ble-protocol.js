#!/usr/bin/env node

const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const controlPanel = path.join(root, 'integrations', 'control-panel');
const candidates = [
  process.env.CUNZHI_BLE_PYTHON_BIN,
  path.join(controlPanel, '.venv-ble', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python3'),
  process.platform === 'win32' ? 'python' : 'python3',
].filter(Boolean);
const testFile = path.join(
  controlPanel,
  'backend',
  'tests',
  'test_cunzhi01_ble_bridge.py',
);

let lastError = '';
for (const candidate of candidates) {
  if (candidate.includes(path.sep) && !fs.existsSync(candidate)) continue;
  const result = spawnSync(candidate, [testFile], { cwd: root, stdio: 'inherit' });
  if (!result.error && result.status === 0) process.exit(0);
  lastError = result.error?.message || `exit ${result.status}`;
}

process.stderr.write(`BLE protocol test could not run: ${lastError || 'Python runtime unavailable'}\n`);
process.exit(1);
