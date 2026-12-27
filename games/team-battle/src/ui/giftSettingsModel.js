import { GIFT_ACTIONS, createDefaultSettings, sanitizeSettings, findDuplicateGiftIds } from '../core/giftRules.js';

const GIFT_ID_PATTERN = /^[A-Za-z0-9_-]{1,20}$/;
const ACTION_IDS = new Set(GIFT_ACTIONS.map((action) => action.id));

export function createEditorModel(settings) {
  const initial = settings && typeof settings === 'object' ? settings : {};
  const initialRules = Array.isArray(initial.rules) ? initial.rules : createDefaultSettings().rules;

  const model = {
    rows: initialRules.map((rule) => ({ giftId: rule.giftId, action: rule.action })),
    fallbackTiers: initial.fallbackTiers !== false,
    addRow() {
      model.rows.push({ giftId: '', action: GIFT_ACTIONS[0].id });
    },
    removeRow(i) {
      if (!isValidIndex(i)) return;
      model.rows.splice(i, 1);
    },
    setGift(i, giftId) {
      if (!isValidIndex(i)) return;
      model.rows[i].giftId = giftId;
    },
    setAction(i, actionId) {
      if (!isValidIndex(i) || !ACTION_IDS.has(actionId)) return;
      model.rows[i].action = actionId;
    },
    setFallback(value) {
      model.fallbackTiers = Boolean(value);
    },
    resetDefaults() {
      const defaults = createDefaultSettings();
      model.rows = defaults.rules;
      model.fallbackTiers = defaults.fallbackTiers;
    },
    duplicates() {
      return findDuplicateGiftIds(model.rows);
    },
    isRowComplete(i) {
      if (!isValidIndex(i)) return false;
      const row = model.rows[i];
      return row.giftId != null && GIFT_ID_PATTERN.test(String(row.giftId)) && ACTION_IDS.has(row.action);
    },
    toSettings,
    isDirty() {
      return JSON.stringify(toSettings()) !== savedState;
    },
    markSaved() {
      savedState = JSON.stringify(toSettings());
    },
  };

  function isValidIndex(i) {
    return Number.isInteger(i) && i >= 0 && i < model.rows.length;
  }

  function toSettings() {
    return sanitizeSettings({
      rules: model.rows.filter((_, i) => model.isRowComplete(i)),
      fallbackTiers: model.fallbackTiers,
    });
  }

  let savedState = JSON.stringify(toSettings());

  return model;
}
