import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(here, '..');
const cssPath = path.join(gameDir, 'src/ui/menu.css');
const stylesPath = path.join(gameDir, 'styles.js');
const css = readFileSync(cssPath, 'utf8');
const styles = readFileSync(stylesPath, 'utf8');

function collectSelectors(source) {
  const clean = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [];
  let index = 0;

  while (index < clean.length) {
    const open = clean.indexOf('{', index);
    if (open === -1) break;
    const prelude = clean.slice(index, open).trim();
    let depth = 1;
    let cursor = open + 1;
    while (cursor < clean.length && depth > 0) {
      const char = clean[cursor];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      cursor += 1;
    }
    const body = clean.slice(open + 1, cursor - 1);

    if (prelude.startsWith('@keyframes')) {
      // Các mốc phần trăm trong keyframes không phải selector phạm vi.
    } else if (prelude.startsWith('@media') || prelude.startsWith('@supports')) {
      selectors.push(...collectSelectors(body));
    } else if (prelude && !prelude.startsWith('@')) {
      for (const part of prelude.split(',')) {
        const selector = part.replace(/\s+/g, ' ').trim();
        if (selector) selectors.push(selector);
      }
    }
    index = cursor;
  }

  return selectors;
}

function ruleBody(selector) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let start = 0;
  while (start < clean.length) {
    const open = clean.indexOf('{', start);
    if (open === -1) break;
    const prelude = clean.slice(start, open).trim();
    let depth = 1;
    let cursor = open + 1;
    while (cursor < clean.length && depth > 0) {
      const char = clean[cursor];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      cursor += 1;
    }
    if (prelude === selector) return clean.slice(open + 1, cursor - 1);
    start = cursor;
  }
  return '';
}

try {
  const selectors = collectSelectors(css);
  for (const selector of selectors) {
    assert.doesNotMatch(
      selector,
      /\.sm(?:\b|__|--)/,
      `menu.css không được ghi đè lớp .sm: ${selector}`,
    );
  }

  for (const className of ['.sm__play', '.sm__connect', '.sm__input', '.sm__title', '.sm__card']) {
    assert.ok(
      selectors.every((selector) => !selector.includes(className)),
      `menu.css không được ghi đè ${className}`,
    );
  }

  assert.doesNotMatch(css, /url\s*\(/i, 'menu.css không được chứa url(');

  const imports = [...styles.matchAll(/import\s+['"]([^'"]+)['"]/g)].map((match) => match[1]);
  assert.deepEqual(
    imports,
    [
      '../_shared/shared.css',
      './src/ui/hud.css',
      './src/ui/host.css',
      './src/ui/menu.css',
    ],
    'styles.js phải import shared.css, hud.css, host.css, menu.css đúng thứ tự',
  );

  console.log('menu-css.test: PASS (không ghi đè menu dùng chung)');
} catch (error) {
  console.error(error);
  process.exit(1);
}
