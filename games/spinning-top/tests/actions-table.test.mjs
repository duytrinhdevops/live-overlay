import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/core/settings.js';
import {
  actionsToRows,
  newActionRow,
  renderActionsSection,
  rowsToActions,
  validateActionRows,
} from '../src/ui/actions-table.js';

assert.equal(typeof globalThis.document, 'undefined');
assert.equal(typeof actionsToRows, 'function');
assert.equal(typeof rowsToActions, 'function');
assert.equal(typeof validateActionRows, 'function');
assert.equal(typeof renderActionsSection, 'function');
assert.equal(renderActionsSection({}, [], () => {}), undefined);

const defaultRows = actionsToRows(DEFAULT_SETTINGS);
assert.equal(defaultRows.length, 3);
assert.deepEqual(defaultRows, [
  { trigger: 'follow', skills: ['revive'], cooldownSec: '0', everyLikes: '', keyword: '' },
  { trigger: 'share', skills: ['revive'], cooldownSec: '0', everyLikes: '', keyword: '' },
  { trigger: 'like', skills: ['boost'], cooldownSec: '10', everyLikes: '30', keyword: '' },
]);
assert.deepEqual(rowsToActions(defaultRows), normalizeSettings(DEFAULT_SETTINGS).actionRules);

const customRaw = {
  ...DEFAULT_SETTINGS,
  actionRules: [
    { trigger: 'comment', skills: ['heal', 'shield'], cooldownSec: 5, keyword: '  !Khiên  ' },
    { trigger: 'like', skills: ['boost'], cooldownSec: 12, everyLikes: 45 },
    { trigger: 'share', skills: ['revive'], cooldownSec: 0 },
  ],
};
const customRows = actionsToRows(customRaw);
assert.deepEqual(customRows[0], {
  trigger: 'comment', skills: ['heal', 'shield'], cooldownSec: '5', everyLikes: '', keyword: '  !Khiên  ',
});
assert.deepEqual(customRows[1], {
  trigger: 'like', skills: ['boost'], cooldownSec: '12', everyLikes: '45', keyword: '',
});
assert.deepEqual(rowsToActions(customRows), normalizeSettings(customRaw).actionRules);
const normalizedCustom = normalizeSettings(customRaw);
assert.deepEqual(rowsToActions(actionsToRows(normalizedCustom)), normalizedCustom.actionRules);

assert.deepEqual(rowsToActions([]), []);
assert.deepEqual(actionsToRows({ ...DEFAULT_SETTINGS, actionRules: [] }), []);
assert.deepEqual(rowsToActions([
  { trigger: 'follow', skills: ['boost'], cooldownSec: ' 7 ', everyLikes: '99', keyword: 'bỏ' },
  { trigger: 'like', skills: ['boost'], cooldownSec: ' 10 ', everyLikes: ' 30 ', keyword: 'bỏ' },
  { trigger: 'comment', skills: ['heal'], cooldownSec: '0', everyLikes: '99', keyword: '  !Khiên  ' },
  { trigger: 'comment', skills: ['magnet'], cooldownSec: '5', everyLikes: '99', keyword: '   ' },
]), [
  { trigger: 'follow', skills: ['boost'], cooldownSec: 7 },
  { trigger: 'like', skills: ['boost'], cooldownSec: 10, everyLikes: 30 },
  { trigger: 'comment', skills: ['heal'], cooldownSec: 0, keyword: '!Khiên' },
  { trigger: 'comment', skills: ['magnet'], cooldownSec: 5, keyword: '' },
]);

function goodRow(overrides = {}) {
  return { trigger: 'like', skills: ['boost'], cooldownSec: '10', everyLikes: '30', keyword: '', ...overrides };
}

assert.deepEqual(validateActionRows([
  goodRow({ trigger: 'follow', skills: ['revive'], cooldownSec: '0', everyLikes: '', keyword: '' }),
  goodRow({ trigger: 'share', skills: ['revive', 'heal'], cooldownSec: '300', keyword: 'bỏ' }),
  goodRow(),
  goodRow({ trigger: 'comment', skills: ['heal'], cooldownSec: '5', everyLikes: '', keyword: 'x'.repeat(40) }),
]), []);
const problemCases = [
  ['no skill', goodRow({ skills: [] }), /chưa chọn hiệu ứng|ít nhất 1 hiệu ứng/i],
  ['more than 3 skills', goodRow({ skills: ['boost', 'heal', 'shield', 'magnet'] }), /tối đa 3 hiệu ứng/i],
  ['cooldown negative', goodRow({ cooldownSec: '-1' }), /thời gian chờ.*0.*300/i],
  ['cooldown too large', goodRow({ cooldownSec: '301' }), /thời gian chờ.*0.*300/i],
  ['cooldown not integer', goodRow({ cooldownSec: '1.5' }), /thời gian chờ.*số nguyên.*0.*300/i],
  ['everyLikes zero', goodRow({ everyLikes: '0' }), /số tim.*1.*10000/i],
  ['everyLikes too large', goodRow({ everyLikes: '10001' }), /số tim.*1.*10000/i],
  ['everyLikes not integer', goodRow({ everyLikes: '2.5' }), /số tim.*số nguyên.*1.*10000/i],
  [
    'keyword too long',
    goodRow({ trigger: 'comment', skills: ['heal'], everyLikes: '', keyword: 'x'.repeat(41) }),
    /từ khoá.*40/i,
  ],
];
for (const [label, badRow, pattern] of problemCases) {
  const problems = validateActionRows([badRow]);
  assert.ok(problems.length > 0, label);
  assert.match(problems.join(' '), pattern, label);
  assert.ok(problems.every((message) => typeof message === 'string' && message.length > 0), label);
}

const tooMany = Array.from({ length: 21 }, () => goodRow());
const tooManyProblems = validateActionRows(tooMany);
assert.equal(tooManyProblems.length, 1);
assert.match(tooManyProblems[0], /tối đa 20 luật tương tác/i);
assert.deepEqual(validateActionRows('x'), ['Danh sách luật tương tác phải là mảng.']);

const indexed = validateActionRows([
  goodRow({ skills: [] }),
  goodRow({ cooldownSec: '301' }),
]);
assert.equal(indexed.length, 2);
assert.match(indexed[0], /#1/);
assert.match(indexed[1], /#2/);

const fresh = newActionRow();
assert.deepEqual(fresh, {
  trigger: 'follow', skills: [], cooldownSec: '10', everyLikes: '', keyword: '',
});
fresh.skills.push('boost');
assert.deepEqual(newActionRow().skills, []);