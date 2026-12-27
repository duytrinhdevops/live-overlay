import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const stylesPath = resolve(gameDir, 'styles.js');
const stylesSource = readFileSync(stylesPath, 'utf8');
const expectedCss = [
  '../_shared/shared.css',
  './src/ui/menu.css',
  './src/ui/hud.css',
  './src/ui/nametags.css',
  './src/ui/giftSettings.css',
  './src/ui/host.css',
];

try {
  for (const cssPath of expectedCss) {
    assert.ok(stylesSource.includes(cssPath), `styles.js must import ${cssPath}`);
    assert.ok(existsSync(resolve(gameDir, cssPath)), `missing file ${cssPath}`);
  }

  const hostCss = readFileSync(resolve(gameDir, './src/ui/host.css'), 'utf8');
  for (const className of [
    '.tb-host',
    '.tb-stage',
    '.tb-showcase',
    '.tb-menu',
    '.tb-hud',
    '.tb-error',
  ]) {
    assert.ok(hostCss.includes(className), `host.css must contain ${className}`);
  }

  const menuCss = readFileSync(resolve(gameDir, './src/ui/menu.css'), 'utf8');
  assert.ok(!menuCss.includes('.menu__'), 'menu.css must not keep old .menu__ rules');
  assert.ok(!/\.menu\s*\{/.test(menuCss), 'menu.css must not keep old .menu rules');
  assert.ok(!/gradient|box-shadow/i.test(menuCss), 'menu.css must stay flat');
} catch (error) {
  console.error(error);
  process.exit(1);
}
