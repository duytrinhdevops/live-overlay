import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mount } from '../plugin.js';

try {
  assert.equal(typeof mount, 'function', 'plugin.js phải export mount là hàm');

  const source = readFileSync(new URL('../plugin.js', import.meta.url), 'utf8');
  for (const token of ['innerHTML', 'window.teamBattle', '../../src/']) {
    assert.ok(!source.includes(token), `plugin.js không được chứa ${token}`);
  }
  for (const token of [
    'ctx.exit',
    'ctx.bridge',
    'removeEventListener',
    'td-host',
    '_shared/startMenu.js',
    '_shared/simSource.js',
    '_shared/ipcSource.js',
  ]) {
    assert.ok(source.includes(token), `plugin.js phải chứa ${token}`);
  }

  const styles = readFileSync(new URL('../styles.js', import.meta.url), 'utf8');
  for (const token of [
    `import '../_shared/shared.css';`,
    `import './src/ui/hud.css';`,
    `import './src/ui/host.css';`,
  ]) {
    assert.ok(styles.includes(token), `styles.js phải chứa ${token}`);
  }

  for (const file of [
    '../../_shared/shared.css',
    '../src/ui/hud.css',
    '../src/ui/host.css',
  ]) {
    assert.ok(existsSync(new URL(file, import.meta.url)), `${file} phải tồn tại`);
  }

  console.log('PASS plugin.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
