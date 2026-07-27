'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function makeOfflineFixtureWritable(root) {
  const stat = fs.lstatSync(root);
  assert.ok(!stat.isSymbolicLink(), `offline mutation fixture rejects symlink: ${root}`);
  if (stat.isDirectory()) {
    fs.chmodSync(root, 0o700);
    for (const entry of fs.readdirSync(root)) {
      makeOfflineFixtureWritable(path.join(root, entry));
    }
    return;
  }
  assert.ok(stat.isFile(), `offline mutation fixture rejects unsupported entry: ${root}`);
  fs.chmodSync(root, 0o600);
}

module.exports = { makeOfflineFixtureWritable };
