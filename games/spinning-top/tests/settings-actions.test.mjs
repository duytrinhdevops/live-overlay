import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS, SKILL_LABELS, cloneSettings, matchActionRules, normalizeCommentText,
  normalizeSettings, validateSettings,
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
assert.equal(SKILL_LABELS.revive, 'Hồi sinh');
assertValid(DEFAULT_SETTINGS);
assert.deepEqual(normalizeSettings(DEFAULT_SETTINGS), defaults);
assert.deepEqual(
  defaults.actionRules.map(({ trigger, skills, cooldownSec, everyLikes }) => [trigger, skills, cooldownSec, everyLikes]),
  [
    ['follow', ['revive'], 0, undefined],
    ['share', ['revive'], 0, undefined],
    ['like', ['boost'], 10, 30],
  ],
);

const oldDocument = {
  version: 1,
  giftRules: [{ match: 'coins', min: 1, max: 4, skills: ['boost'] }],
  items: { enabled: true, spawnEverySec: 8, maxOnField: 3 },
  punch: 1,
};
assertValid(oldDocument);
assertValid({ ...DEFAULT_SETTINGS, actionRules: undefined });
assertInvalid({ ...DEFAULT_SETTINGS, actionRules: 'x' });
assertInvalid({ ...DEFAULT_SETTINGS, actionRules: null });
const oldNormalized = normalizeSettings(oldDocument);
assertValid(oldNormalized);
assert.deepEqual(oldNormalized.actionRules, defaults.actionRules);
assert.deepEqual(oldNormalized.actionRules.map(({ trigger }) => trigger), ['follow', 'share', 'like']);
assert.deepEqual(normalizeSettings({ ...DEFAULT_SETTINGS, actionRules: undefined }).actionRules, defaults.actionRules);
assert.deepEqual(cloneSettings(oldDocument).actionRules, defaults.actionRules);

const emptyActions = normalizeSettings({ ...DEFAULT_SETTINGS, actionRules: [] });
assertValid(emptyActions);
assert.deepEqual(emptyActions.actionRules, []);
assert.deepEqual(normalizeSettings({ ...DEFAULT_SETTINGS, actionRules: 'x' }).actionRules, defaults.actionRules);

const junk = normalizeSettings({
  ...DEFAULT_SETTINGS,
  actionRules: [
    { trigger: 'raid', skills: ['boost'], cooldownSec: 5 },
    { trigger: 'follow', skills: ['boost', 'heal', 'shield', 'dash'], cooldownSec: -5, keyword: 'x', everyLikes: 4 },
    { trigger: 'share', skills: ['nope'], cooldownSec: 5 },
    { trigger: 'comment', skills: ['boost', 'boost', 'nope', 'heal'], cooldownSec: 999, everyLikes: 7, keyword: '  !Khiên  ' },
    { trigger: 'like', skills: ['shield'], cooldownSec: 7, everyLikes: 0, keyword: 'bỏ' },
    { trigger: 'like', skills: ['dash'], cooldownSec: 7, everyLikes: 99999 },
    { trigger: 'comment', skills: ['heal'], cooldownSec: 5, keyword: 'x'.repeat(41) },
    null,
    { trigger: 'follow', skills: [], cooldownSec: 0 },
    { trigger: 'like', skills: ['boost'] },
    { trigger: 'comment', skills: ['magnet'] },
  ],
});
assertValid(junk);
assert.deepEqual(junk.actionRules, [
  { trigger: 'follow', skills: ['boost', 'heal', 'shield'], cooldownSec: 0 },
  { trigger: 'comment', skills: ['boost', 'heal'], cooldownSec: 300, keyword: '!Khiên' },
  { trigger: 'like', skills: ['shield'], cooldownSec: 7, everyLikes: 1 },
  { trigger: 'like', skills: ['dash'], cooldownSec: 7, everyLikes: 10000 },
  { trigger: 'like', skills: ['boost'], cooldownSec: 10, everyLikes: 30 },
  { trigger: 'comment', skills: ['magnet'], cooldownSec: 10, keyword: '' },
]);

const many = Array.from({ length: 21 }, (_, index) => ({ trigger: 'follow', skills: ['boost'], cooldownSec: index }));
const limited = normalizeSettings({ ...DEFAULT_SETTINGS, actionRules: many });
assertValid(limited);
assert.equal(limited.actionRules.length, 20);
assert.deepEqual(limited.actionRules.map(({ cooldownSec }) => cooldownSec), Array.from({ length: 20 }, (_, index) => index));

const withActions = (...actionRules) => ({ ...DEFAULT_SETTINGS, actionRules });
const manyActions = Array.from({ length: 21 }, () => ({ trigger: 'follow', skills: ['boost'], cooldownSec: 0 }));
const badActionSettings = [
  withActions('x'),
  withActions(manyActions),
  withActions(null),
  withActions({ trigger: 'raid', skills: ['boost'], cooldownSec: 0 }),
  withActions({ trigger: 'follow', skills: 'boost', cooldownSec: 0 }),
  withActions({ trigger: 'follow', skills: [], cooldownSec: 0 }),
  withActions({ trigger: 'follow', skills: ['boost', 'heal', 'shield', 'dash'], cooldownSec: 0 }),
  withActions({ trigger: 'follow', skills: ['nope'], cooldownSec: 0 }),
  withActions({ trigger: 'follow', skills: ['boost', 'boost'], cooldownSec: 0 }),
  withActions({ trigger: 'follow', skills: ['boost'], cooldownSec: -1 }),
  withActions({ trigger: 'follow', skills: ['boost'], cooldownSec: 301 }),
  withActions({ trigger: 'follow', skills: ['boost'], cooldownSec: 1.5 }),
  withActions({ trigger: 'follow', skills: ['boost'] }),
  withActions({ trigger: 'like', skills: ['boost'], cooldownSec: 0, everyLikes: 0 }),
  withActions({ trigger: 'like', skills: ['boost'], cooldownSec: 0, everyLikes: 10001 }),
  withActions({ trigger: 'like', skills: ['boost'], cooldownSec: 0 }),
  withActions({ trigger: 'comment', skills: ['boost'], cooldownSec: 0, keyword: 5 }),
  withActions({ trigger: 'comment', skills: ['boost'], cooldownSec: 0 }),
  withActions({ trigger: 'comment', skills: ['boost'], cooldownSec: 0, keyword: 'x'.repeat(41) }),
];
for (const bad of badActionSettings) assertInvalid(bad);
assertValid(withActions(
  { trigger: 'follow', skills: ['revive'], cooldownSec: 0 },
  { trigger: 'share', skills: ['revive'], cooldownSec: 300 },
  { trigger: 'like', skills: ['boost'], cooldownSec: 10, everyLikes: 1 },
  { trigger: 'like', skills: ['boost'], cooldownSec: 10, everyLikes: 10000 },
  { trigger: 'comment', skills: ['heal'], cooldownSec: 5, keyword: '' },
  { trigger: 'comment', skills: ['heal'], cooldownSec: 5, keyword: 'x'.repeat(40) },
));

assert.equal(normalizeCommentText('  !KHIÊN  Đẹp '), '!khiendep');
assert.equal(normalizeCommentText('Không  PHẢI\tlệnh'), 'khongphailenh');
assert.equal(normalizeCommentText('ĐẶC BIỆT'), 'dacbiet');
assert.equal(normalizeCommentText(null), '');
assert.equal(normalizeCommentText(42), '');

const chatSettings = normalizeSettings({
  ...DEFAULT_SETTINGS,
  actionRules: [
    { trigger: 'comment', skills: ['boost'], cooldownSec: 0, keyword: '' },
    { trigger: 'comment', skills: ['heal'], cooldownSec: 0, keyword: '!khien' },
    { trigger: 'follow', skills: ['revive'], cooldownSec: 0 },
    { trigger: 'like', skills: ['boost'], cooldownSec: 10, everyLikes: 30 },
    { trigger: 'share', skills: ['revive'], cooldownSec: 0 },
    { trigger: 'follow', skills: ['shield'], cooldownSec: 5 },
  ],
});
const commentIndexes = (text) => matchActionRules(chatSettings, 'comment', { text }).map(({ index }) => index);
assert.deepEqual(commentIndexes('hello'), [0]);
assert.deepEqual(commentIndexes('!Khiên!!'), [0, 1]);
assert.deepEqual(commentIndexes('ban oi !khien nhe'), [0, 1]);
assert.deepEqual(commentIndexes('khien'), [0]);
assert.deepEqual(matchActionRules(chatSettings, 'follow', {}).map(({ index }) => index), [2, 5]);
assert.deepEqual(matchActionRules(chatSettings, 'share', {}).map(({ index }) => index), [4]);
assert.deepEqual(matchActionRules(chatSettings, 'like', {}).map(({ index }) => index), [3]);
assert.deepEqual(matchActionRules(chatSettings, 'follow', {}).map(({ rule }) => rule.skills), [['revive'], ['shield']]);
assert.deepEqual(matchActionRules(chatSettings, 'comment', { text: 123 }), []);
assert.deepEqual(matchActionRules(chatSettings, 'comment', {}), []);

const nonEmptyOnly = normalizeSettings({
  ...DEFAULT_SETTINGS,
  actionRules: [{ trigger: 'comment', skills: ['boost'], cooldownSec: 0, keyword: '!khien' }],
});
assert.deepEqual(matchActionRules(nonEmptyOnly, 'comment', { text: 123 }), []);
assert.deepEqual(matchActionRules(nonEmptyOnly, 'comment', { text: 'khien' }), []);
assert.deepEqual(matchActionRules(DEFAULT_SETTINGS, 'follow', {}).map(({ index }) => index), [0]);
assert.deepEqual(matchActionRules(DEFAULT_SETTINGS, 'share', {}).map(({ index }) => index), [1]);
assert.deepEqual(matchActionRules(DEFAULT_SETTINGS, 'like', {}).map(({ index }) => index), [2]);
assert.deepEqual(matchActionRules({}, 'follow', {}).map(({ index }) => index), [0]);
assert.deepEqual(matchActionRules({ actionRules: [] }, 'follow', {}), []);
assert.deepEqual(matchActionRules(null, 'comment', { text: 'hello' }), []);

const copy = cloneSettings(DEFAULT_SETTINGS);
copy.actionRules[0].skills.push('boost');
copy.actionRules[0].cooldownSec = 99;
copy.actionRules[2].everyLikes = 1;
assert.deepEqual(DEFAULT_SETTINGS.actionRules[0].skills, ['revive']);
assert.equal(DEFAULT_SETTINGS.actionRules[0].cooldownSec, 0);
assert.equal(DEFAULT_SETTINGS.actionRules[2].everyLikes, 30);

const normalizedDefaults = normalizeSettings(DEFAULT_SETTINGS);
normalizedDefaults.actionRules[1].skills.push('heal');
normalizedDefaults.actionRules[0].cooldownSec = 7;
assert.deepEqual(DEFAULT_SETTINGS.actionRules[1].skills, ['revive']);
assert.equal(DEFAULT_SETTINGS.actionRules[0].cooldownSec, 0);
const matchedCopy = matchActionRules(normalizeSettings(DEFAULT_SETTINGS), 'follow', {});
matchedCopy[0].rule.skills.push('heal');
assert.deepEqual(DEFAULT_SETTINGS.actionRules[0].skills, ['revive']);