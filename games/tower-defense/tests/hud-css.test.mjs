import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const cssUrl = new URL('../src/ui/hud.css', import.meta.url);
const hudUrl = new URL('../src/ui/hud.js', import.meta.url);
const css = readFileSync(cssUrl, 'utf8');
const hudJs = readFileSync(hudUrl, 'utf8');

try {
  const requiredClasses = [
    'td',
    'td__hidden',
    'td__top',
    'td__wave',
    'td__hp',
    'td__hp-fill',
    'td__hp-text',
    'td__base',
    'td__base-fill',
    'td__base-text',
    'td__timer',
    'td__board',
    'td__board-title',
    'td__board-rows',
    'td__board-row',
    'td__board-name',
    'td__board-kills',
    'td__medal',
    'td__medal--1',
    'td__medal--2',
    'td__medal--3',
    'td__help',
    'td__feed',
    'td__feed-item',
    'td__feed-icon',
    'td__banner',
    'td__banner--wave',
    'td__banner--boss',
    'td__banner--over',
    'td__boss',
    'td__over',
    'td__over-text',
  ];

  for (const className of requiredClasses) {
    assert.ok(
      new RegExp(`\\.${className}(?![a-zA-Z0-9_-])`).test(css),
      `hud.css thiếu lớp .${className}`,
    );
  }

  assert.ok(/\.td__hp\.is-low(?![a-zA-Z0-9_-])/.test(css), 'hud.css thiếu .td__hp.is-low');

  const hudClasses = [...new Set(hudJs.match(/td__[a-zA-Z0-9_-]+/g) || [])];
  assert.ok(hudClasses.length >= 18, 'hud.js phải dùng đủ lớp td__');
  for (const className of hudClasses) {
    assert.ok(
      new RegExp(`\\.${className}(?![a-zA-Z0-9_-])`).test(css),
      `hud.css thiếu lớp .${className} mà hud.js dùng`,
    );
  }

  assert.ok(css.includes('@keyframes td-banner'), 'thiếu @keyframes td-banner');
  assert.ok(css.includes('@keyframes td-slide'), 'thiếu @keyframes td-slide');
  assert.ok(
    /@media\s*\(prefers-reduced-motion\s*:\s*reduce\)/.test(css),
    'thiếu @media (prefers-reduced-motion: reduce)',
  );
  assert.equal(css.includes('url('), false, 'hud.css không được dùng url(');

  const hostBlock = css.match(/\.td-host\s*\{([\s\S]*?)\}/);
  assert.ok(hostBlock, 'thiếu khối .td-host');
  for (const token of ['--td-gold', '--td-red', '--td-panel']) {
    assert.ok(hostBlock[1].includes(token), `thiếu biến ${token} trong .td-host`);
  }
} catch (error) {
  console.error(error);
  process.exit(1);
}
