import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, cloneSettings, normalizeSettings } from '../src/core/settings.js';
import { rowsToSettings, settingsToRows, validateRows } from '../src/ui/settings-page.js';

assert.equal(typeof globalThis.document, 'undefined');
assert.equal(typeof settingsToRows, 'function');
assert.equal(typeof rowsToSettings, 'function');
assert.equal(typeof validateRows, 'function');

const defaultRows = settingsToRows(DEFAULT_SETTINGS);
assert.equal(defaultRows.length, 6);
assert.deepEqual(defaultRows[0], {
  match: 'coins', min: '1', max: '4', name: '', skills: ['boost'],
});
assert.deepEqual(defaultRows[5], {
  match: 'coins', min: '1000', max: '', name: '', skills: ['giant', 'shield'],
});
assert.deepEqual(defaultRows.map((row) => row.max), ['4', '9', '98', '298', '999', '']);
for (const row of defaultRows) {
  assert.equal(typeof row.min, 'string');
  assert.equal(typeof row.max, 'string');
  assert.equal(typeof row.name, 'string');
  assert.ok(Array.isArray(row.skills));
}
assert.deepEqual(rowsToSettings(defaultRows, DEFAULT_SETTINGS), normalizeSettings(DEFAULT_SETTINGS));

const customRaw = {
  version: 1,
  giftRules: [
    { match: 'name', name: '  Rose  ', skills: ['heal', 'shield'] },
    { match: 'coins', min: 15, max: null, skills: ['dash'] },
    { match: 'coins', min: 20, max: 35, skills: ['giant', 'magnet'] },
  ],
  items: { enabled: false, spawnEverySec: 12, maxOnField: 4 },
  punch: 1.35,
};
const customRows = settingsToRows(customRaw);
assert.deepEqual(customRows[0], {
  match: 'name', min: '', max: '', name: '  Rose  ', skills: ['heal', 'shield'],
});
assert.deepEqual(customRows[1], {
  match: 'coins', min: '15', max: '', name: '', skills: ['dash'],
});
const customNormalized = normalizeSettings(customRaw);
assert.deepEqual(rowsToSettings(customRows, customRaw), customNormalized);
assert.deepEqual(rowsToSettings(settingsToRows(customNormalized), customNormalized), customNormalized);

const unlimited = rowsToSettings([
  { match: 'coins', min: '100', max: '', name: '', skills: ['boost'] },
], DEFAULT_SETTINGS);
assert.deepEqual(unlimited.giftRules[0], { match: 'coins', min: 100, max: null, skills: ['boost'] });

const base = cloneSettings(DEFAULT_SETTINGS);
base.items = { enabled: false, spawnEverySec: 15, maxOnField: 5 };
base.punch = 1.6;
const preserved = rowsToSettings(settingsToRows(base), base);
assert.deepEqual(preserved.items, base.items);
assert.notEqual(preserved.items, base.items);
assert.equal(preserved.punch, 1.6);

const overrideItems = { enabled: true, spawnEverySec: 30, maxOnField: 1 };
const overridden = rowsToSettings(settingsToRows(base), base, { items: overrideItems, punch: 0.75 });
assert.deepEqual(overridden.items, overrideItems);
assert.notEqual(overridden.items, overrideItems);
assert.equal(overridden.punch, 0.75);
const partialPunch = rowsToSettings(settingsToRows(base), base, { punch: 1.2 });
assert.deepEqual(partialPunch.items, base.items);
assert.equal(partialPunch.punch, 1.2);
const partialItems = rowsToSettings(settingsToRows(base), base, { items: { spawnEverySec: 25 } });
assert.deepEqual(partialItems.items, { enabled: false, spawnEverySec: 25, maxOnField: 5 });

function makeRow(overrides = {}) {
  return { match: 'coins', min: '1', max: '10', name: '', skills: ['boost'], ...overrides };
}

assert.deepEqual(validateRows([
  makeRow(),
  makeRow({ match: 'name', min: '', max: '', name: 'Rose', skills: ['heal', 'shield', 'giant'] }),
  makeRow({ min: '100', max: '', skills: ['magnet'] }),
]), []);

const problemCases = [
  ['empty name', makeRow({ match: 'name', min: '', max: '', name: '   ' }), /tên quà/i],
  ['min > max', makeRow({ min: '10', max: '5' }), /tối thiểu.*tối đa/i],
  ['no skill', makeRow({ skills: [] }), /chưa chọn hiệu ứng/i],
  ['more than 3 skills', makeRow({ skills: ['boost', 'heal', 'shield', 'magnet'] }), /tối đa 3 hiệu ứng/i],
  ['empty min', makeRow({ min: '' }), /tối thiểu/i],
];
for (const [label, badRow, pattern] of problemCases) {
  const problems = validateRows([badRow]);
  assert.ok(problems.length > 0, label);
  assert.match(problems.join(' '), pattern, label);
  assert.ok(problems.every((message) => typeof message === 'string' && message.length > 0));
}

const indexed = validateRows([
  makeRow({ skills: [] }),
  makeRow({ match: 'name', min: '', max: '', name: '' }),
]);
assert.equal(indexed.length, 2);
assert.match(indexed[0], /#1/);
assert.match(indexed[1], /#2/);


const pageModule = await import('../src/ui/settings-page.js');
assert.equal(typeof pageModule.rowsToSettings, 'function');
assert.equal(typeof pageModule.settingsToRows, 'function');
assert.equal(typeof pageModule.validateRows, 'function');