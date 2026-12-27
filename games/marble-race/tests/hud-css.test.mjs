import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(here, '..');
const css = readFileSync(path.join(gameDir, 'src/ui/hud.css'), 'utf8');
const hud = readFileSync(path.join(gameDir, 'src/ui/hud.js'), 'utf8');

try {
  const newSelectors = [
    '.mr__medal {',
    '.mr__medal--1 {',
    '.mr__medal--2 {',
    '.mr__medal--3 {',
    '.mr__crown {',
    '.mr__countdown {',
    '.mr__countdown--go {',
    '.mr__banner {',
    '.mr__banner--gift {',
    '.mr__banner--storm {',
    '.mr__feed-icon {',
    '.mr__timer.is-urgent {',
  ];
  for (const selector of newSelectors) {
    assert.ok(css.includes(selector), `Thiếu selector ${selector}`);
  }

  const hostBlock = css.match(/\.mr-host\s*\{([^}]*)\}/);
  assert.ok(hostBlock, 'Thiếu khối .mr-host cho biến CSS');
  for (const name of ['--mr-gold', '--mr-cyan', '--mr-glass']) {
    assert.ok(hostBlock[1].includes(name), `Thiếu biến ${name} ở .mr-host`);
  }

  const classes = new Set(hud.match(/mr__[a-z0-9_-]+/g) || []);
  assert.ok(classes.size > 0, 'Không tìm thấy lớp mr__ trong hud.js');
  for (const cls of classes) {
    assert.ok(css.includes(`.${cls}`), `Thiếu lớp CSS .${cls}`);
  }

  assert.match(css, /@keyframes\s+mr-pop\b/, 'Thiếu @keyframes mr-pop');
  assert.match(css, /@keyframes\s+mr-slide\b/, 'Thiếu @keyframes mr-slide');
  assert.match(css, /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/, 'Thiếu @media prefers-reduced-motion');
  assert.ok(!css.includes('url('), 'CSS không được chứa url(');
  assert.ok(!css.includes('@import'), 'CSS không được dùng @import');

  console.log(`hud-css.test: PASS (${classes.size} lớp mr__ cũ, ${newSelectors.length} selector mới)`);
} catch (error) {
  console.error(error);
  process.exit(1);
}
