import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS, SKILL_LABELS, cloneSettings, matchGift, normalizeSettings, validateSettings,
} from '../src/core/settings.js';

function assertValid(value) {
  const result = validateSettings(value);
  assert.equal(result.ok, true, result.errors.join('; '));
  assert.equal(result.errors.length, 0);
}

function assertInvalid(value) {
  const result = validateSettings(value);
  assert.equal(result.ok, false);
  assert.ok(result.errors.length > 0);
  assert.ok(result.errors.every((message) => typeof message === 'string' && message.length > 0));
}

const defaults = cloneSettings(DEFAULT_SETTINGS);
assertValid(DEFAULT_SETTINGS);
assert.deepEqual(normalizeSettings(DEFAULT_SETTINGS), defaults);
assert.deepEqual(Object.keys(SKILL_LABELS), ['boost', 'shield', 'heal', 'dash', 'shockwave', 'giant', 'magnet', 'revive']);
assert.deepEqual(defaults.giftRules.map(({ min, max, skills }) => [min, max, skills]), [
  [1, 4, ['boost']], [5, 9, ['heal']], [10, 98, ['shield']],
  [99, 298, ['dash']], [299, 999, ['shockwave']], [1000, null, ['giant', 'shield']],
]);

const copy = cloneSettings(DEFAULT_SETTINGS);
assert.notEqual(copy, DEFAULT_SETTINGS);
copy.giftRules[0].min = 2; copy.giftRules[0].skills.push('heal'); copy.giftRules[5].skills[0] = 'heal';
copy.items.enabled = false; copy.punch = 2;
assert.equal(DEFAULT_SETTINGS.giftRules[0].min, 1);
assert.deepEqual(DEFAULT_SETTINGS.giftRules[0].skills, ['boost']);
assert.deepEqual(DEFAULT_SETTINGS.giftRules[5].skills, ['giant', 'shield']);
assert.deepEqual(DEFAULT_SETTINGS.items, { enabled: true, spawnEverySec: 8, maxOnField: 3 });
assert.equal(DEFAULT_SETTINGS.punch, 1);

for (const junk of [null, 'abc', [], 42, true, { giftRules: 'x' }]) {
  const normalized = normalizeSettings(junk);
  assertValid(normalized);
  assert.deepEqual(normalized, defaults);
}

const mixed = {
  version: 99,
  giftRules: [
    { match: 'name', name: '  Ưu tiên  ', skills: ['boost', 'unknown', 'boost', 'heal', 'shield', 'giant'] },
    { match: 'name', name: 'Vô hiệu', skills: ['nope'] },
    { match: 'coins', min: -1, max: 5, skills: ['boost'] },
    { match: 'coins', min: 10, max: 5, skills: ['shield'] },
    { match: 'name', name: '   ', skills: ['dash'] },
    { match: 'coins', min: 5, max: 9, skills: ['heal', 'shield', 'heal', 'dash', 'giant'] },
    { match: 'name', name: '  Sau  ', skills: ['giant', 'magnet', 'unknown'] },
  ],
  items: { enabled: 'yes', spawnEverySec: 1, maxOnField: 9 },
  punch: 0.1,
};
const normalized = normalizeSettings(mixed);
assertValid(normalized);
assert.equal(normalized.version, 1);
assert.deepEqual(normalized.giftRules.map((rule) => (rule.match === 'name' ? rule.name : rule.min)), ['Ưu tiên', 5, 'Sau']);
assert.deepEqual(normalized.giftRules[0].skills, ['boost', 'heal', 'shield']);
assert.deepEqual(normalized.giftRules[1].skills, ['heal', 'shield', 'dash']);
assert.equal(normalized.items.enabled, true);
assert.equal(normalized.items.spawnEverySec, 3);
assert.equal(normalized.items.maxOnField, 6);
assert.equal(normalized.punch, 0.5);

const clamped = normalizeSettings({ ...DEFAULT_SETTINGS, items: { enabled: 'yes', spawnEverySec: 999, maxOnField: -2 }, punch: 5 });
assert.equal(clamped.items.enabled, true);
assert.equal(clamped.items.spawnEverySec, 60);
assert.equal(clamped.items.maxOnField, 0);
assert.equal(clamped.punch, 2);

const rounded = normalizeSettings({ ...DEFAULT_SETTINGS, items: { enabled: false, spawnEverySec: 1, maxOnField: 9 }, punch: 1.234 });
assert.deepEqual(rounded.items, { enabled: false, spawnEverySec: 3, maxOnField: 6 });
assert.equal(rounded.punch, 1.25);

const noValid = normalizeSettings({ giftRules: [{ match: 'name', name: '', skills: ['boost'] }] });
assert.deepEqual(noValid, defaults);
const manyRules = Array.from({ length: 41 }, (_, index) => ({ match: 'coins', min: index, max: index, skills: ['boost'] }));
const limited = normalizeSettings({ ...DEFAULT_SETTINGS, giftRules: manyRules });
assertValid(limited);
assert.equal(limited.giftRules.length, 40);
assert.deepEqual(limited.giftRules.map(({ min }) => min), Array.from({ length: 40 }, (_, index) => index));
const base = DEFAULT_SETTINGS;
const badSettings = [
  null, 'x', [], { ...base, version: 2 },
  { ...base, giftRules: 'x' }, { ...base, giftRules: manyRules },
  { ...base, giftRules: [{ match: 'coins', min: 1, max: 4, skills: ['unknown'] }] },
  { ...base, giftRules: [{ match: 'coins', min: 1, max: 4, skills: ['boost', 'heal', 'shield', 'dash'] }] },
  { ...base, giftRules: [{ match: 'coins', min: 1, max: 4, skills: ['boost', 'boost'] }] },
  { ...base, giftRules: [{ match: 'coins', min: 1, max: 4, skills: [] }] },
  { ...base, giftRules: [{ match: 'coins', min: -1, max: 4, skills: ['boost'] }] },
  { ...base, giftRules: [{ match: 'coins', min: 5, max: 4, skills: ['boost'] }] },
  { ...base, giftRules: [{ match: 'name', name: '   ', skills: ['boost'] }] },
  { ...base, giftRules: [{ match: 'bad', skills: ['boost'] }] },
  { ...base, items: { enabled: 'yes', spawnEverySec: 8, maxOnField: 3 } },
  { ...base, items: { enabled: true, spawnEverySec: 2, maxOnField: 3 } }, { ...base, items: { enabled: true, spawnEverySec: 8, maxOnField: 7 } },
  { ...base, items: { enabled: true, spawnEverySec: 8, maxOnField: null } }, { ...base, punch: 0.4 },
  { ...base, punch: 2.1 }, { ...base, punch: '1' },
];
for (const bad of badSettings) assertInvalid(bad);

for (const coins of [0, -1, NaN, Infinity, -Infinity, '5', undefined]) {
  assert.deepEqual(matchGift(DEFAULT_SETTINGS, 'Rose', coins), []);
}
const defaultMatches = [
  [1, ['boost']], [4, ['boost']], [5, ['heal']], [10, ['shield']],
  [99, ['dash']], [299, ['shockwave']], [5000, ['giant', 'shield']],
];
for (const [coins, skills] of defaultMatches) {
  assert.deepEqual(matchGift(DEFAULT_SETTINGS, 'Rose', coins), skills);
}
const nameFirst = {
  giftRules: [
    { match: 'coins', min: 1, max: 9999, skills: ['dash'] },
    { match: 'name', name: '  Rose ', skills: ['shield'] },
    { match: 'name', name: 'ROSE', skills: ['heal'] },
    { match: 'name', name: 'Tulip', skills: ['giant'] },
  ],
};
assert.deepEqual(matchGift(nameFirst, '  rOsE  ', 10), ['shield']);
assert.deepEqual(matchGift(nameFirst, 'tulip', 10), ['giant']);
assert.deepEqual(matchGift(nameFirst, 'Khác', 10), ['dash']);
const returnedName = matchGift(nameFirst, 'Rose', 1);
returnedName.push('boost');
assert.deepEqual(nameFirst.giftRules[1].skills, ['shield']);
const returnedCoins = matchGift(DEFAULT_SETTINGS, 'Rose', 1);
returnedCoins.push('heal');
assert.deepEqual(DEFAULT_SETTINGS.giftRules[0].skills, ['boost']);