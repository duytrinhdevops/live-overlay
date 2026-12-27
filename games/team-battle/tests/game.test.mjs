import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGame } from '../src/game.js';

try {
  assert.equal(typeof createGame, 'function');
  assert.ok(createGame.length <= 1, `createGame.length phải <= 1, nhận ${createGame.length}`);

  const source = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  for (const token of ['onHonor', '\'king\'', '\'thanks\'']) {
    assert.ok(source.includes(token), `src/game.js phải chứa ${token}`);
  }
  for (const token of ['createBlobShadows', 'createNameTags', 'tags.consume', 'shadows.update', 'tags.update']) {
    assert.ok(source.includes(token), `src/game.js phải chứa ${token}`);
  }
  for (const token of ['startMusic', 'stopMusic', "'giant'", "'clash'", 'F9', 'F10', 'pan']) {
    assert.ok(source.includes(token), `src/game.js phải chứa ${token}`);
  }
  assert.ok(source.includes('hasGiantSpawn'), 'src/game.js phải chứa hasGiantSpawn');
  for (const token of ['giftSettings', "'slow'", 'settings:']) {
    assert.ok(source.includes(token), `src/game.js phải chứa ${token}`);
  }
  assert.ok(!source.includes('!isHighGiftTier(event)'), 'src/game.js không được chứa !isHighGiftTier(event)');
  const stylesSource = readFileSync(new URL('../styles.js', import.meta.url), 'utf8');
  assert.ok(stylesSource.includes('nametags.css'), 'styles.js phải import nametags.css');
  assert.ok(source.includes('requestAnimationFrame'), 'src/game.js phải dùng requestAnimationFrame');
  assert.ok(source.includes('tickMatch'), 'src/game.js phải gọi tickMatch');
  assert.ok(
    source.includes('storage.saveData') || source.includes('saveData'),
    'src/game.js phải lưu qua saveData',
  );
  assert.ok(!source.includes('innerHTML'), 'src/game.js không được dùng innerHTML');

  console.log('PASS game.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
