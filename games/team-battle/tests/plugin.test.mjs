import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mount } from '../plugin.js';

try {
  assert.equal(typeof mount, 'function', 'plugin.js phải export mount là hàm');

  const source = readFileSync(new URL('../plugin.js', import.meta.url), 'utf8');
  for (const token of ['window.teamBattle', 'innerHTML', 'document.getElementById', 'window.onerror']) {
    assert.ok(!source.includes(token), `plugin.js không được chứa ${token}`);
  }
  for (const token of ['ctx.exit', 'ctx.bridge', 'destroy', 'removeEventListener', 'tb-host']) {
    assert.ok(source.includes(token), `plugin.js phải chứa ${token}`);
  }
  for (const token of ['createMenu', './src/ui/menu.js', 'tb-menu', 'onOpenGiftSettings']) {
    assert.ok(source.includes(token), `plugin.js phải chứa ${token}`);
  }

  const menuSource = readFileSync(new URL('../src/ui/menu.js', import.meta.url), 'utf8');
  for (const token of [
    'createStartMenu',
    '../../../_shared/startMenu.js',
    'onOpenGiftSettings',
    'Cài đặt quà tặng',
  ]) {
    assert.ok(menuSource.includes(token), `menu.js phải chứa ${token}`);
  }
  for (const token of ['innerHTML', 'menu__']) {
    assert.ok(!menuSource.includes(token), `menu.js không được chứa ${token}`);
  }

  console.log('PASS plugin.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
