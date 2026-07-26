#!/usr/bin/env node

const path = require('path');
const { verifyOfflineAssetManifest } = require('./offline-assets');

function option(name, fallback = '') {
  const index = process.argv.indexOf(name);
  return index >= 0 ? String(process.argv[index + 1] || '') : fallback;
}

async function main() {
  const sourceRoot = path.resolve(option('--source', path.resolve(__dirname, '..')));
  const assetsValue = option('--assets', path.join(sourceRoot, 'offline'));
  const assetsRoot = path.resolve(assetsValue);
  const result = await verifyOfflineAssetManifest({ assetsRoot, sourceRoot });
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error) => {
  console.error(`Offline asset verification failed: ${error.message || error}`);
  process.exitCode = 1;
});
