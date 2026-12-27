import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const css = readFileSync(path.resolve(here, '../setup.css'), 'utf8');

const variables = [
  '--su-page',
  '--su-panel',
  '--su-group',
  '--su-group-line',
  '--su-input',
  '--su-input-line',
  '--su-btn',
  '--su-text',
  '--su-muted',
  '--su-accent',
  '--su-accent-hover',
  '--su-accent-ink',
  '--su-danger',
];

const classes = [
  '.su-panel',
  '.su-group',
  '.su-title',
  '.su-label',
  '.su-note',
  '.su-btn',
  '.su-btn--primary',
  '.su-btn--danger',
  '.su-btn--sm',
  '.su-btn--block',
  '.su-input',
  '.su-scope',
];

try {
  for (const name of variables) {
    assert.ok(css.includes(`${name}:`), `Thiếu biến CSS ${name}`);
  }

  for (const name of classes) {
    assert.ok(css.includes(name), `Thiếu lớp CSS ${name}`);
  }

  assert.ok(css.includes('base-select'), 'Thiếu base-select');
  assert.ok(css.includes('::picker(select)'), 'Thiếu ::picker(select)');
  assert.ok(
    css.includes('input[type="checkbox"]') || css.includes('input[type=checkbox]'),
    'Thiếu selector input[type="checkbox"] hoặc input[type=checkbox]',
  );
  assert.ok(css.includes(':where(.su-scope)'), 'Thiếu selector :where(.su-scope)');

  let depth = 0;
  for (const char of css) {
    if (char === '{') depth += 1;
    if (char === '}') depth -= 1;
    assert.ok(depth >= 0, 'Thừa ngoặc nhọn đóng');
  }
  assert.equal(depth, 0, 'Thiếu ngoặc nhọn đóng');

  assert.equal(/gradient/i.test(css), false, 'CSS không được chứa gradient');
  assert.equal(/http/i.test(css), false, 'CSS không được chứa http');

  console.log('setup-css.test.mjs: PASS');
} catch (error) {
  console.error('FAIL games/_shared/tests/setup-css.test.mjs');
  console.error(error);
  process.exit(1);
}
