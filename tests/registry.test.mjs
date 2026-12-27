import assert from 'node:assert/strict';
import { GAMES, getGame, listManifests, validateManifest } from '../src/registry.js';

try {
  const expectedOrder = ['team-battle', 'marble-race', 'tower-defense', 'spinning-top', 'dungeon', 'temple', 'bar'];
  const ids = GAMES.map((entry) => entry.manifest.id);
  assert.equal(GAMES.length, 7);
  assert.equal(new Set(ids).size, 7);
  assert.deepEqual(ids, expectedOrder);
  assert.deepEqual(listManifests().map((manifest) => manifest.id), expectedOrder);

  for (const entry of GAMES) {
    assert.deepEqual(validateManifest(entry.manifest), { ok: true, errors: [] });
    assert.equal(getGame(entry.manifest.id), entry);
    assert.equal(entry.manifest.status, 'ready');
    assert.equal(typeof entry.load, 'function');
  }

  for (const entry of GAMES.filter((item) => item.manifest.status === 'soon')) {
    assert.equal(entry.load, null);
  }

  const base = {
    id: 'valid-game',
    name: 'Tên game',
    tagline: 'Khẩu hiệu',
    description: 'Mô tả',
    tags: ['Một'],
    version: '1.0.0',
    status: 'ready',
    view: { width: 540, height: 960 },
    cover: 'valid-game',
  };

  assert.equal(validateManifest({ ...base, name: undefined }).ok, false);
  assert.equal(validateManifest({ ...base, id: 'Bad Id' }).ok, false);
  assert.equal(validateManifest({ ...base, status: 'x' }).ok, false);
  assert.equal(validateManifest({ ...base, tags: ['1', '2', '3', '4', '5'] }).ok, false);
  assert.equal(validateManifest({ ...base, view: { ...base.view, width: 100 } }).ok, false);
  assert.equal(getGame('khong-co'), null);
  console.log('registry.test.mjs: PASS');
} catch (error) {
  console.error(error);
  process.exit(1);
}
