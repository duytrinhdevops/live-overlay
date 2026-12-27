import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const requiredTerms = [
  'manifest.js',
  'plugin.js',
  'mount(host, ctx)',
  'destroy',
  'src/registry.js',
  'covers.js',
  'ctx.bridge',
  'ctx.storage',
  'CREDITS.md',
  '_shared',
  'startMenu',
  'simSource',
];

try {
  const doc = readFileSync(join(root, 'docs', 'ADD-A-GAME.md'), 'utf8');
  for (const term of requiredTerms) {
    assert.ok(doc.includes(term), `Thiếu ${term} trong docs/ADD-A-GAME.md`);
  }
  console.log('add-a-game-doc.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
