import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const sharedDir = path.resolve(here, '..');
const css = readFileSync(path.join(sharedDir, 'shared.css'), 'utf8');
const cssBeforeLabels = css.slice(0, Math.max(0, css.indexOf('.lb {')));

const compact = (value) => value.replace(/\s+/g, ' ').trim();
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function styleFor(selector) {
  const pattern = new RegExp(
    `(?:^|\\n)([^{}]*${escapeRegExp(selector)}(?![-_a-zA-Z0-9])[^{}]*)\\{([^{}]*)\\}`,
    'g',
  );
  const bodies = [];
  for (const match of css.matchAll(pattern)) bodies.push(match[2]);
  assert.ok(bodies.length > 0, `Thiếu rule cho ${selector}`);
  return compact(bodies.join(' '));
}

function assertStyle(selector, expected) {
  assert.ok(
    styleFor(selector).includes(expected),
    `${selector} thiếu: ${expected}`,
  );
}

try {
  const firstLine = css.split(/\r?\n/, 1)[0].trim();
  assert.equal(firstLine, "@import './setup.css';", 'Dòng đầu shared.css phải import setup.css');
  assert.equal((css.match(/@import/g) || []).length, 1, 'Chỉ được import setup.css một lần');

  const sources = ['startMenu.js', 'simSource.js'].map((name) =>
    readFileSync(path.join(sharedDir, name), 'utf8'),
  );
  const classes = new Set();
  for (const source of sources) {
    for (const match of source.matchAll(/(sm__|ss__)[a-z-]+/g)) {
      classes.add(match[0]);
    }
  }

  for (const cls of classes) {
    assert.ok(css.includes(`.${cls}`), `Thiếu lớp CSS .${cls}`);
  }
  for (const variable of [
    '--su-panel',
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
  ]) {
    assert.ok(css.includes(`var(${variable})`), `shared.css chưa dùng ${variable}`);
  }

  assertStyle('.sm', 'overflow: auto');
  assertStyle('.sm', 'padding: 56px 16px 16px');
  assertStyle('.sm', 'rgba(12, 14, 20, 0.9)');
  assert.ok(!/gradient/i.test(cssBeforeLabels), 'Menu và bảng mô phỏng không được dùng gradient');
  assert.ok(!/box-shadow/i.test(cssBeforeLabels), 'Menu và bảng mô phỏng không được dùng box-shadow');

  assertStyle('.sm__card', 'display: flex');
  assertStyle('.sm__card', 'flex-direction: column');
  assertStyle('.sm__card', 'gap: 10px');
  assertStyle('.sm__card', 'width: min(420px, 100%)');
  assertStyle('.sm__card', 'margin: auto');
  assertStyle('.sm__card', 'padding: 20px');

  assertStyle('.sm__title', 'font-size: 22px');
  assertStyle('.sm__title', 'font-weight: 800');
  assert.ok(!styleFor('.sm__title').includes('text-shadow'), '.sm__title không được có text-shadow');
  assertStyle('.sm__title-top', 'display: inline');
  assertStyle('.sm__title-accent', 'display: inline');
  assertStyle('.sm__title-accent', 'color: var(--su-accent)');
  assert.ok(!styleFor('.sm__title-top').includes('text-shadow'), '.sm__title-top không được có text-shadow');
  assert.ok(!styleFor('.sm__title-accent').includes('text-shadow'), '.sm__title-accent không được có text-shadow');

  assertStyle('.sm__live', 'display: grid');
  assertStyle('.sm__live', 'grid-template-columns: minmax(0, 1fr) auto');
  assertStyle('.sm__label', 'grid-column: 1 / -1');
  assertStyle('.sm__connect', 'background-color: var(--su-accent)');
  assertStyle('.sm__connect', 'color: var(--su-accent-ink)');
  assertStyle('.sm__play', 'width: 100%');
  assertStyle('.sm__play', 'height: 38px');
  assertStyle('.sm__settings', 'width: 100%');
  assertStyle('.sm__settings', 'height: 38px');
  assertStyle('.sm__exit', 'height: 30px');
  assertStyle('.sm__exit', 'position: absolute');
  assertStyle('.sm__error', 'color: var(--su-danger)');
  assertStyle('.sm__legal', 'font-size: 11px');
  assert.ok(css.includes('@media (max-width: 360px)'), 'Thiếu xử lý xuống dòng dưới 360px');

  assertStyle('.ss', 'border: 1px solid var(--su-group-line)');
  assertStyle('.ss', 'background-color: var(--su-panel)');
  assertStyle('.ss__btn', 'border: 1px solid var(--su-input-line)');
  assertStyle('.ss__btn', 'background-color: var(--su-btn)');
  assertStyle('.ss__btn:hover', 'border-color: var(--su-accent)');

  assert.ok(css.includes('.lb'), 'Thiếu lớp CSS .lb');
  assert.ok(css.includes('.lb__text'), 'Thiếu lớp CSS .lb__text');
  assert.ok(css.includes('.lb__sub'), 'Thiếu lớp CSS .lb__sub');
  assert.ok(!css.includes('url(http'), 'CSS không được tải tài nguyên qua mạng');
  console.log(`shared.css: PASS (${classes.size} lớp sm__/ss__)`);
} catch (error) {
  console.error(error);
  process.exit(1);
}
