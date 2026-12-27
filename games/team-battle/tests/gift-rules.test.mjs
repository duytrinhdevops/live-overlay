import assert from 'node:assert/strict';
import {
  GIFT_ACTIONS,
  DEFAULT_RULES,
  getAction,
  createDefaultSettings,
  sanitizeSettings,
  findRule,
  getCatalogEntry,
  giftLabel,
  searchCatalog,
  findDuplicateGiftIds,
} from '../src/core/giftRules.js';
import { GIFT_CATALOG, POPULAR_GIFT_IDS } from '../src/data/gift-catalog.js';

try {
  assert.equal(GIFT_ACTIONS.length, 6);
  for (const kind of ['monster', 'heal', 'slow']) {
    for (const team of [0, 1]) {
      assert.equal(GIFT_ACTIONS.filter((action) => action.kind === kind && action.team === team).length, 1);
    }
  }
  assert.equal(getAction('khong_ton_tai'), null);

  const expected = {
    '5655': ['Rose', 1],
    '5269': ['TikTok', 1],
    '5487': ['Finger Heart', 5],
    '8635': ['Okay', 5],
    '5660': ['Hand Heart', 100],
    '6766': ['Bouquet', 100],
  };
  for (const rule of DEFAULT_RULES) {
    const entry = getCatalogEntry(rule.giftId);
    assert.notEqual(entry, null);
    assert.equal(entry.name, expected[rule.giftId][0]);
    assert.equal(entry.coins, expected[rule.giftId][1]);
  }

  const defaults = createDefaultSettings();
  assert.deepEqual(sanitizeSettings(null), defaults);
  assert.notEqual(defaults.rules, DEFAULT_RULES);
  assert.notEqual(defaults.rules[0], DEFAULT_RULES[0]);

  const filtered = sanitizeSettings({
    rules: [
      { giftId: '5655', action: 'heal_red' },
      { giftId: '5655', action: 'slow_red' },
      { giftId: '1234', action: 'action_la' },
      { giftId: '<b>', action: 'heal_red' },
    ],
  });
  assert.deepEqual(filtered.rules, [{ giftId: '5655', action: 'slow_red' }]);

  assert.deepEqual(sanitizeSettings({ rules: [] }).rules, []);
  assert.equal(sanitizeSettings({ rules: [], fallbackTiers: false }).fallbackTiers, false);
  assert.equal(sanitizeSettings({ rules: [], fallbackTiers: true }).fallbackTiers, true);

  const manyRules = Array.from({ length: 150 }, (_, index) => ({
    giftId: `gift_${index}`,
    action: 'heal_red',
  }));
  assert.equal(sanitizeSettings({ rules: manyRules }).rules.length, 100);

  assert.equal(findRule({ rules: [{ giftId: '5655', action: 'heal_red' }] }, 5655).id, 'heal_red');
  assert.equal(findRule(null, '5655'), null);

  assert.equal(searchCatalog('')[0].id, String(POPULAR_GIFT_IDS[0]));
  assert.ok(searchCatalog('rose').some((entry) => entry.name === 'Rose'));
  assert.equal(searchCatalog('5655')[0].id, '5655');
  assert.equal(searchCatalog('#5655')[0].id, '5655');
  assert.ok(searchCatalog('100').some((entry) => entry.coins === 100));

  const meConIds = GIFT_CATALOG
    .filter(([, name]) => name.includes('Mẹ Con'))
    .map(([id]) => String(id));
  if (meConIds.length > 0) {
    const results = searchCatalog('me con');
    for (const id of meConIds) {
      assert.ok(results.some((entry) => entry.id === id));
    }
  }

  assert.equal(searchCatalog('', 3).length, 3);
  assert.equal(searchCatalog('rose', 1).length, 1);
  assert.equal(searchCatalog('', 0).length, 0);

  const duplicates = findDuplicateGiftIds([
    { giftId: '5655' },
    { giftId: '5269' },
    { giftId: '5655' },
    { giftId: '5269' },
    { giftId: '5655' },
  ]);
  assert.deepEqual([...duplicates].sort(), ['5269', '5655']);
  assert.deepEqual(findDuplicateGiftIds([{ giftId: '5655' }]), []);

  const label = giftLabel('5655');
  assert.ok(label.includes('Rose'));
  assert.ok(label.includes('#5655'));
  assert.ok(giftLabel('999999999').includes('ngoài danh sách'));

  console.log('PASS tests/gift-rules.test.mjs');
} catch (error) {
  console.error('FAIL tests/gift-rules.test.mjs');
  console.error(error);
  process.exit(1);
}
