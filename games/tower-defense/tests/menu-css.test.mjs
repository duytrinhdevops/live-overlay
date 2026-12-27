import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/ui/menu.css', import.meta.url), 'utf8');
const stylesJs = readFileSync(new URL('../styles.js', import.meta.url), 'utf8');

function extractSelectors(source) {
  const text = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [];
  const frames = [];
  let prelude = '';

  function splitSelectorList(raw) {
    const parts = [];
    let current = '';
    let parenDepth = 0;
    for (const ch of raw) {
      if (ch === '(') parenDepth += 1;
      else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
      if (ch === ',' && parenDepth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
  }

  for (const ch of text) {
    if (ch === '{') {
      const header = prelude.trim();
      const inKeyframes = frames.some((frame) => frame === 'keyframes');
      if (header.startsWith('@keyframes')) {
        frames.push('keyframes');
      } else if (header.startsWith('@media')) {
        frames.push('media');
      } else if (header.startsWith('@')) {
        frames.push('at-rule');
      } else {
        if (!inKeyframes && header) selectors.push(...splitSelectorList(header));
        frames.push('rule');
      }
      prelude = '';
    } else if (ch === '}') {
      frames.pop();
      prelude = '';
    } else if (ch === ';') {
      prelude = '';
    } else {
      prelude += ch;
    }
  }
  return selectors;
}

try {
  const selectors = extractSelectors(css);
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

  assert.equal(css.includes('url('), false, 'menu.css không được dùng url(');

  const imports = [...stylesJs.matchAll(/import\s+['"]([^'"]+)['"]/g)].map((match) => match[1]);
  assert.deepEqual(
    imports,
    ['../_shared/shared.css', './src/ui/hud.css', './src/ui/host.css', './src/ui/menu.css'],
    'styles.js phải import đủ 4 file CSS theo đúng thứ tự',
  );
  console.log('menu-css.test: PASS (không ghi đè menu dùng chung)');
} catch (error) {
  console.error(error);
  process.exit(1);
}
