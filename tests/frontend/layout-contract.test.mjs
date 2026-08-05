import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const css = fs.readFileSync(path.join(process.cwd(), 'frontend', 'src', 'styles.css'), 'utf8');

test('responsive styles do not hide refresh or active-turn commands', () => {
  assert.doesNotMatch(css, /#refreshButton\s*\{[^}]*display:\s*none/i);
  assert.doesNotMatch(css, /\.autopilot-bar\s+\.secondary-button\s+span\s*\{[^}]*display:\s*none/i);
});
