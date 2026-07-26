#!/usr/bin/env node

const assert = require('assert');
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const controlPanel = path.join(root, 'integrations', 'control-panel');
const bridgePath = path.join(controlPanel, 'backend', 'inner-tools', 'cunzhi01_ble_bridge.py');
const testPath = path.join(controlPanel, 'backend', 'tests', 'test_cunzhi01_ble_bridge.py');
const pythonCandidates = [
  process.env.CUNZHI_BLE_PYTHON_BIN,
  path.join(controlPanel, '.venv-ble', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python3'),
  process.platform === 'win32' ? 'python' : 'python3',
].filter(Boolean);
const python = pythonCandidates.find((candidate) => !candidate.includes(path.sep) || fs.existsSync(candidate));
assert.ok(python, 'Python runtime unavailable for BLE mutation tests');

function run(candidatePath) {
  return spawnSync(python, [testPath], {
    cwd: root,
    env: { ...process.env, CUNZHI_BLE_BRIDGE_PATH: candidatePath },
    encoding: 'utf8',
  });
}

const baseline = run(bridgePath);
assert.strictEqual(baseline.status, 0, baseline.stderr || baseline.stdout);

const source = fs.readFileSync(bridgePath, 'utf8');
const mutations = [
  {
    id: 'live-mode-regressed-to-wifi',
    from: 'await write_characteristic(client, MODE_UUID, bytes([1]))',
    to: 'await write_characteristic(client, MODE_UUID, bytes([0]))',
  },
  {
    id: 'property-write-regressed-to-command-channel',
    from: 'uuid = READ_UUID_BY_PROPERTY[key]\n        await write_characteristic(client, uuid, value.to_bytes(4, "little", signed=False))',
    to: 'uuid = COMMAND_UUID\n        await write_characteristic(client, uuid, value.to_bytes(4, "little", signed=False))',
  },
];

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-iot-ble-mutations-'));
try {
  for (const mutation of mutations) {
    assert.ok(source.includes(mutation.from), `mutation anchor missing: ${mutation.id}`);
    const target = path.join(tempDir, `${mutation.id}.py`);
    fs.writeFileSync(target, source.replace(mutation.from, mutation.to), 'utf8');
    const result = run(target);
    assert.notStrictEqual(result.status, 0, `critical tests survived mutation: ${mutation.id}`);
  }
  console.log(JSON.stringify({ ok: true, killedMutations: mutations.map((item) => item.id) }, null, 2));
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
