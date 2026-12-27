import assert from 'node:assert/strict';
import { GIFT_ACTIONS, createDefaultSettings } from '../src/core/giftRules.js';
import { createEditorModel } from '../src/ui/giftSettingsModel.js';

function makeSettings() {
  return {
    rules: [
      { giftId: '5655', action: 'heal_red' },
      { giftId: '5269', action: 'heal_blue' },
    ],
    fallbackTiers: false,
  };
}

try {
  const root = makeSettings();
  const model = createEditorModel(root);
  assert.deepEqual(model.rows, root.rules);
  assert.notEqual(model.rows, root.rules);
  assert.notEqual(model.rows[0], root.rules[0]);
  model.rows[0].giftId = '1111';
  assert.equal(root.rules[0].giftId, '5655');
  model.setGift(1, '2222');
  assert.equal(root.rules[1].giftId, '5269');
  assert.equal(model.fallbackTiers, false);

  const added = createEditorModel(makeSettings());
  const initialLength = added.rows.length;
  added.addRow();
  assert.equal(added.rows.length, initialLength + 1);
  assert.deepEqual(added.rows[initialLength], { giftId: '', action: GIFT_ACTIONS[0].id });
  assert.equal(added.isRowComplete(initialLength), false);
  added.setGift(initialLength, '7777');
  added.setAction(initialLength, 'slow_blue');
  assert.equal(added.isRowComplete(initialLength), true);
  added.removeRow(initialLength);
  assert.equal(added.rows.length, initialLength);

  const guarded = createEditorModel(makeSettings());
  const before = JSON.stringify(guarded.rows);
  guarded.removeRow(-1);
  guarded.removeRow(guarded.rows.length);
  guarded.removeRow(99);
  guarded.removeRow(1.5);
  guarded.setGift(-1, '1111');
  guarded.setGift(guarded.rows.length, '1111');
  guarded.setGift(1.5, '1111');
  guarded.setAction(-1, 'slow_red');
  guarded.setAction(guarded.rows.length, 'slow_red');
  guarded.setAction(1.5, 'slow_red');
  guarded.setAction(0, 'khong_ton_tai');
  assert.equal(JSON.stringify(guarded.rows), before);

  const duplicateModel = createEditorModel(makeSettings());
  duplicateModel.addRow();
  duplicateModel.addRow();
  assert.deepEqual(duplicateModel.duplicates(), []);
  duplicateModel.setGift(2, '5655');
  duplicateModel.setGift(3, '5655');
  assert.deepEqual(duplicateModel.duplicates(), ['5655']);

  const completeModel = createEditorModel(makeSettings());
  assert.equal(completeModel.isRowComplete(0), true);
  completeModel.setGift(0, '');
  assert.equal(completeModel.isRowComplete(0), false);
  completeModel.setGift(0, 'có khoảng trắng');
  assert.equal(completeModel.isRowComplete(0), false);
  completeModel.setGift(0, 'a'.repeat(21));
  assert.equal(completeModel.isRowComplete(0), false);
  completeModel.setGift(0, 'A-z_09');
  assert.equal(completeModel.isRowComplete(0), true);
  completeModel.rows[1].action = 'khong_ton_tai';
  assert.equal(completeModel.isRowComplete(1), false);
  assert.equal(completeModel.isRowComplete(99), false);

  const settingsModel = createEditorModel(makeSettings());
  settingsModel.addRow();
  settingsModel.addRow();
  settingsModel.setGift(3, '5655');
  settingsModel.setAction(3, 'slow_red');
  const converted = settingsModel.toSettings();
  assert.deepEqual(converted.rules, [
    { giftId: '5655', action: 'slow_red' },
    { giftId: '5269', action: 'heal_blue' },
  ]);
  assert.equal(converted.fallbackTiers, false);
  settingsModel.setFallback(true);
  assert.equal(settingsModel.fallbackTiers, true);
  assert.equal(settingsModel.toSettings().fallbackTiers, true);
  settingsModel.setFallback(false);
  assert.equal(settingsModel.toSettings().fallbackTiers, false);

  const resetModel = createEditorModel(makeSettings());
  resetModel.addRow();
  resetModel.setFallback(true);
  resetModel.resetDefaults();
  const defaults = createDefaultSettings();
  assert.equal(resetModel.rows.length, 6);
  assert.deepEqual(resetModel.rows, defaults.rules);
  assert.equal(resetModel.fallbackTiers, defaults.fallbackTiers);
  assert.deepEqual(resetModel.toSettings(), defaults);

  const dirtyModel = createEditorModel(makeSettings());
  assert.equal(dirtyModel.isDirty(), false);
  dirtyModel.setAction(0, 'slow_red');
  assert.equal(dirtyModel.isDirty(), true);
  dirtyModel.setAction(0, 'heal_red');
  assert.equal(dirtyModel.isDirty(), false);
  dirtyModel.setFallback(true);
  assert.equal(dirtyModel.isDirty(), true);
  dirtyModel.setFallback(false);
  assert.equal(dirtyModel.isDirty(), false);
  dirtyModel.setGift(0, '8635');
  assert.equal(dirtyModel.isDirty(), true);
  dirtyModel.markSaved();
  assert.equal(dirtyModel.isDirty(), false);
  dirtyModel.setGift(0, '5487');
  assert.equal(dirtyModel.isDirty(), true);
  dirtyModel.setGift(0, '8635');
  assert.equal(dirtyModel.isDirty(), false);

  console.log('PASS tests/gift-settings-model.test.mjs');
} catch (error) {
  console.error('FAIL tests/gift-settings-model.test.mjs');
  console.error(error);
  process.exit(1);
}
