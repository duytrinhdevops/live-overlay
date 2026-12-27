import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const js = readFileSync(path.join(here, '..', 'src', 'ui', 'hubSettings.js'), 'utf8');
const css = readFileSync(path.join(here, '..', 'src', 'ui', 'hubSettings.css'), 'utf8');

function assertRule(selector, expected) {
  const declarations = new Map();
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors.split(',').some((value) => value.trim() === selector)) continue;
    for (const declaration of body.split(';')) {
      const separator = declaration.indexOf(':');
      if (separator < 0) continue;
      declarations.set(declaration.slice(0, separator).trim(), declaration.slice(separator + 1).trim());
    }
  }
  for (const [property, value] of Object.entries(expected)) {
    assert.equal(declarations.get(property), value, `${selector}: ${property}`);
  }
}

function main() {
  const classes = new Set(js.match(/hs__[a-z-]+/g) || []);
  assert.ok(classes.size > 0, 'khong tim thay lop hs__ trong hubSettings.js');

  for (const className of classes) {
    assert.ok(css.includes(`.${className}`), `thieu CSS cho .${className}`);
  }

  assert.equal(css.includes('url(http'), false, 'CSS khong duoc chua url(http');
  assert.equal(css.includes('@import'), false, 'CSS khong duoc chua @import');
  assert.doesNotMatch(css, /(?:gradient\s*\(|box-shadow\s*:|text-shadow\s*:|filter\s*:|transform\s*:|url\s*\(|games\/)/i);

  const allowedColors = new Set([
    '#0c0e14', '#141720', '#181d29', '#343b4b', '#0f131c', '#3c4353',
    '#1c202b', '#f5f6fa', '#a4adbf', '#25f4ee', '#04201f', '#6ff8f3', '#ff8aa1',
  ]);
  for (const color of css.match(/#[0-9a-f]+/gi) || []) {
    assert.ok(allowedColors.has(color.toLowerCase()), `Unexpected color: ${color}`);
  }

  assertRule('.hs__backdrop', { background: 'rgba(12, 14, 20, 0.72)' });
  assertRule('.hs__backdrop--hidden', { display: 'none' });
  assertRule('.hs__panel', {
    background: '#141720', border: '1px solid #343b4b', 'border-radius': '14px',
    color: '#f5f6fa', 'font-family': "'Be Vietnam Pro', 'Segoe UI', system-ui, sans-serif",
  });
  assertRule('.hs__title', { color: '#f5f6fa', 'font-size': '13px', 'font-weight': '700' });
  assertRule('.hs__label', { color: '#f5f6fa', 'font-size': '13px', 'font-weight': '600' });
  assertRule('.hs__hint', { color: '#a4adbf', 'font-size': '12px', 'font-weight': '400' });
  assertRule('.hs__error', { color: '#ff8aa1', 'font-size': '12px', 'font-weight': '400' });
  assertRule('.hs__status', { color: '#25f4ee', 'font-size': '12px', 'font-weight': '400' });
  assertRule('.hs__input', {
    background: '#0f131c', border: '1px solid #3c4353', color: '#f5f6fa',
  });
  assertRule('.hs__input::placeholder', { color: '#a4adbf' });
  assertRule('.hs__save', {
    background: '#25f4ee', border: '1px solid #25f4ee', color: '#04201f',
  });
  assertRule('.hs__save--dirty', { 'border-color': '#6ff8f3' });
  assertRule('.hs__save:hover:not(:disabled)', { background: '#6ff8f3' });
  assertRule('.hs__cancel', {
    background: '#1c202b', border: '1px solid #3c4353', color: '#f5f6fa',
  });
  assertRule('.hs__x', {
    width: '30px', background: '#1c202b', border: '1px solid #3c4353', color: '#a4adbf',
  });

  for (const selector of ['.hs__input', '.hs__save', '.hs__cancel', '.hs__x']) {
    assertRule(selector, {
      'box-sizing': 'border-box', height: selector === '.hs__x' ? '30px' : '38px',
      'border-radius': '8px', 'font-size': '13px', 'font-weight': '600',
    });
    assertRule(`${selector}:disabled`, { opacity: '0.45', cursor: 'not-allowed' });
    const focus = selector === '.hs__input' ? ':focus' : ':focus-visible';
    assertRule(`${selector}${focus}`, { outline: '2px solid #25f4ee', 'outline-offset': '2px' });
  }
  console.log('hub-settings-css tests passed');
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
