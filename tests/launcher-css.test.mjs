import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(here, '..');
  const js = readFileSync(resolve(root, 'src/ui/launcher.js'), 'utf8');
  const css = readFileSync(resolve(root, 'src/ui/launcher.css'), 'utf8');

  const classes = new Set(js.match(/lc__[a-z-]+/g) ?? []);
  assert.ok(classes.size > 0, 'Không tìm thấy lớp lc__ trong launcher.js');

  for (const cls of classes) {
    assert.ok(css.includes(`.${cls}`), `Thiếu lớp .${cls} trong launcher.css`);
  }

  assert.ok(css.includes('grid-template-columns'), 'CSS thiếu grid-template-columns');
  assert.ok(css.includes('aspect-ratio'), 'CSS thiếu aspect-ratio');
  assert.ok(!css.includes('url(http'), 'CSS không được tải tài nguyên mạng');
  assert.ok(!css.includes('@import'), 'CSS không được dùng @import');

  console.log('launcher-css: PASS');
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
