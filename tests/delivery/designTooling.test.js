'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const REPOSITORY_ROOT = path.resolve(__dirname, '..', '..');

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(REPOSITORY_ROOT, relativePath), 'utf8'));
}

function readText(relativePath) {
  return fs.readFileSync(path.join(REPOSITORY_ROOT, relativePath), 'utf8');
}

test('keeps Aceternity Labs registered as reference tooling', () => {
  const components = readJson('components.json');
  assert.equal(
    components.registries?.['@aceternity'],
    'https://ui.aceternity.com/registry/{name}.json',
  );

  const packageJson = readJson('package.json');
  assert.equal(packageJson.scripts['design:aceternity:list'], 'shadcn list @aceternity');
  assert.equal(packageJson.scripts['design:aceternity:search'], 'shadcn search @aceternity');
  assert.equal(packageJson.scripts['design:aceternity:view'], 'shadcn view');
  assert.equal(typeof packageJson.devDependencies.shadcn, 'string');

  const productionDependencies = packageJson.dependencies;
  for (const forbidden of ['react', 'react-dom', 'next', 'framer-motion', 'motion']) {
    assert.equal(
      productionDependencies[forbidden],
      undefined,
      `${forbidden} must not be added as production dependency for reference tooling`,
    );
  }
});

test('documents Aceternity as UI UX Pro Max companion instead of product architecture', () => {
  const guide = readText('docs/design/aceternity-labs-integration.md');
  assert.match(guide, /Use `ui-ux-pro-max` first, then Aceternity/);
  assert.match(guide, /not a production\s+React\/Tailwind dependency/);
  assert.match(guide, /Translate the useful idea into Vue/);
  assert.match(guide, /Do not install React, `motion` or other runtime dependencies/);
  assert.match(guide, /Do not let Aceternity visuals reintroduce a\s+control center/);
});
