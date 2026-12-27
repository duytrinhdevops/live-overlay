import { SKILLS } from './config.js';

const MAX_GIFT_RULES = 40;
const MAX_ACTION_RULES = 20;
const MAX_COOLDOWN_SEC = 300;
const MAX_EVERY_LIKES = 10000;
const MAX_KEYWORD_LENGTH = 40;
const SKILL_SET = new Set(SKILLS);
const ACTION_TRIGGER_SET = new Set(['follow', 'share', 'like', 'comment']);
const LIMIT_MIN = 1000000;
const BAD_SETTINGS_MESSAGE = 'Cài đặt không hợp lệ.';

export const SKILL_LABELS = Object.freeze({
  boost: 'Tăng tốc',
  shield: 'Khiên',
  heal: 'Hồi đà',
  dash: 'Lao thẳng',
  shockwave: 'Sóng xung kích',
  giant: 'Khổng lồ',
  magnet: 'Nam châm',
  revive: 'Hồi sinh',
});

function createDefaultRules() {
  return [
    { match: 'coins', min: 1, max: 4, skills: ['boost'] },
    { match: 'coins', min: 5, max: 9, skills: ['heal'] },
    { match: 'coins', min: 10, max: 98, skills: ['shield'] },
    { match: 'coins', min: 99, max: 298, skills: ['dash'] },
    { match: 'coins', min: 299, max: 999, skills: ['shockwave'] },
    { match: 'coins', min: 1000, max: null, skills: ['giant', 'shield'] },
  ];
}

function createDefaultActionRules() {
  return [
    { trigger: 'follow', skills: ['revive'], cooldownSec: 0 },
    { trigger: 'share', skills: ['revive'], cooldownSec: 0 },
    { trigger: 'like', skills: ['boost'], cooldownSec: 10, everyLikes: 30 },
  ];
}

export const DEFAULT_SETTINGS = Object.freeze({
  version: 1,
  giftRules: Object.freeze(createDefaultRules().map((rule) => Object.freeze({
    ...rule,
    skills: Object.freeze(rule.skills),
  }))),
  actionRules: Object.freeze(createDefaultActionRules().map((rule) => Object.freeze({
    ...rule,
    skills: Object.freeze(rule.skills),
  }))),
  items: Object.freeze({ enabled: true, spawnEverySec: 8, maxOnField: 3 }),
  punch: 1,
});

function freshDefaultSettings() {
  return {
    version: 1,
    giftRules: createDefaultRules(),
    actionRules: createDefaultActionRules(),
    items: { enabled: true, spawnEverySec: 8, maxOnField: 3 },
    punch: 1,
  };
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function copySkillsRaw(skills) {
  return Array.isArray(skills) ? skills.slice() : [];
}

function cloneRule(rule) {
  if (!isRecord(rule)) return null;
  if (rule.match === 'name') {
    return { match: 'name', name: rule.name, skills: copySkillsRaw(rule.skills) };
  }
  if (rule.match === 'coins') {
    return { match: 'coins', min: rule.min, max: rule.max, skills: copySkillsRaw(rule.skills) };
  }
  return { match: rule.match, skills: copySkillsRaw(rule.skills) };
}

function cloneActionRule(rule) {
  if (!isRecord(rule)) return null;
  const copy = { trigger: rule.trigger, skills: copySkillsRaw(rule.skills) };
  if (rule.cooldownSec !== undefined) copy.cooldownSec = rule.cooldownSec;
  if (rule.everyLikes !== undefined) copy.everyLikes = rule.everyLikes;
  if (rule.keyword !== undefined) copy.keyword = rule.keyword;
  return copy;
}

export function cloneSettings(raw) {
  try {
    if (!isRecord(raw)) return freshDefaultSettings();
    const sourceItems = isRecord(raw.items) ? raw.items : DEFAULT_SETTINGS.items;
    const sourceRules = Array.isArray(raw.giftRules) ? raw.giftRules : DEFAULT_SETTINGS.giftRules;
    const sourceActionRules = Array.isArray(raw.actionRules) ? raw.actionRules : DEFAULT_SETTINGS.actionRules;
    return {
      version: raw.version === undefined ? 1 : raw.version,
      giftRules: sourceRules.map(cloneRule).filter(Boolean),
      actionRules: sourceActionRules.map(cloneActionRule).filter(Boolean),
      items: {
        enabled: sourceItems.enabled === undefined ? true : sourceItems.enabled,
        spawnEverySec: sourceItems.spawnEverySec === undefined ? 8 : sourceItems.spawnEverySec,
        maxOnField: sourceItems.maxOnField === undefined ? 3 : sourceItems.maxOnField,
      },
      punch: raw.punch === undefined ? 1 : raw.punch,
    };
  } catch {
    return freshDefaultSettings();
  }
}

function normalizeSkills(skills) {
  const result = [];
  if (!Array.isArray(skills)) return result;
  for (let index = 0; index < skills.length && result.length < 3; index += 1) {
    const skill = skills[index];
    if (typeof skill === 'string' && SKILL_SET.has(skill) && !result.includes(skill)) {
      result.push(skill);
    }
  }
  return result;
}

function normalizeRule(rule) {
  if (!isRecord(rule)) return null;
  const skills = normalizeSkills(rule.skills);
  if (skills.length === 0) return null;
  if (rule.match === 'coins') {
    if (!Number.isInteger(rule.min) || rule.min < 0 || rule.min > LIMIT_MIN) return null;
    if (rule.max !== null && (!Number.isInteger(rule.max) || rule.max < rule.min)) return null;
    return { match: 'coins', min: rule.min, max: rule.max, skills };
  }
  if (rule.match === 'name') {
    if (typeof rule.name !== 'string') return null;
    const name = rule.name.trim();
    if (name.length < 1 || name.length > 40) return null;
    return { match: 'name', name, skills };
  }
  return null;
}

function clampInteger(value, fallback, min, max) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function clampPunch(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
  const clamped = Math.min(2, Math.max(0.5, value));
  return Math.round(clamped * 20) / 20;
}

function normalizeActionRule(rule) {
  if (!isRecord(rule) || !ACTION_TRIGGER_SET.has(rule.trigger)) return null;
  const skills = normalizeSkills(rule.skills);
  if (skills.length === 0) return null;
  const cooldownSec = clampInteger(rule.cooldownSec, 10, 0, MAX_COOLDOWN_SEC);
  if (rule.trigger === 'like') {
    const everyLikes = clampInteger(rule.everyLikes, 30, 1, MAX_EVERY_LIKES);
    return { trigger: 'like', skills, cooldownSec, everyLikes };
  }
  if (rule.trigger === 'comment') {
    if (rule.keyword !== undefined && typeof rule.keyword !== 'string') return null;
    const keyword = rule.keyword === undefined ? '' : rule.keyword.trim();
    if (keyword.length > MAX_KEYWORD_LENGTH) return null;
    return { trigger: 'comment', skills, cooldownSec, keyword };
  }
  return { trigger: rule.trigger, skills, cooldownSec };
}

export function normalizeSettings(raw) {
  try {
    if (!isRecord(raw)) return freshDefaultSettings();
    const sourceRules = Array.isArray(raw.giftRules) ? raw.giftRules : [];
    const giftRules = [];
    for (let index = 0; index < sourceRules.length && giftRules.length < MAX_GIFT_RULES; index += 1) {
      const rule = normalizeRule(sourceRules[index]);
      if (rule) giftRules.push(rule);
    }
    if (giftRules.length === 0) giftRules.push(...createDefaultRules());
    const sourceActionRules = Array.isArray(raw.actionRules) ? raw.actionRules : null;
    const actionRules = [];
    if (sourceActionRules === null) {
      actionRules.push(...createDefaultActionRules());
    } else {
      for (let index = 0; index < sourceActionRules.length && actionRules.length < MAX_ACTION_RULES; index += 1) {
        const rule = normalizeActionRule(sourceActionRules[index]);
        if (rule) actionRules.push(rule);
      }
    }
    const sourceItems = isRecord(raw.items) ? raw.items : {};
    return {
      version: 1,
      giftRules,
      actionRules,
      items: {
        enabled: typeof sourceItems.enabled === 'boolean' ? sourceItems.enabled : true,
        spawnEverySec: clampInteger(sourceItems.spawnEverySec, 8, 3, 60),
        maxOnField: clampInteger(sourceItems.maxOnField, 3, 0, 6),
      },
      punch: clampPunch(raw.punch),
    };
  } catch {
    return freshDefaultSettings();
  }
}
function validateRule(rule, index, errors) {
  const label = `Luật quà #${index + 1}`;
  if (!isRecord(rule)) {
    errors.push(`${label}: phải là đối tượng.`);
    return;
  }
  if (rule.match === 'coins') {
    if (!Number.isInteger(rule.min) || rule.min < 0 || rule.min > LIMIT_MIN) {
      errors.push(`${label}: min phải là số nguyên từ 0 đến ${LIMIT_MIN}.`);
    }
    if (rule.max !== null && (!Number.isInteger(rule.max) || (Number.isInteger(rule.min) && rule.max < rule.min))) {
      errors.push(`${label}: max phải là null hoặc số nguyên không nhỏ hơn min.`);
    }
  } else if (rule.match === 'name') {
    const name = typeof rule.name === 'string' ? rule.name.trim() : '';
    if (name.length < 1 || name.length > 40) {
      errors.push(`${label}: tên quà phải có từ 1 đến 40 ký tự.`);
    }
  } else {
    errors.push(`${label}: kiểu khớp phải là "coins" hoặc "name".`);
  }
  if (!Array.isArray(rule.skills)) {
    errors.push(`${label}: skills phải là mảng.`);
    return;
  }
  if (rule.skills.length < 1 || rule.skills.length > 3) {
    errors.push(`${label}: cần từ 1 đến 3 hiệu ứng.`);
  }
  const seen = new Set();
  for (const skill of rule.skills) {
    if (typeof skill !== 'string' || !SKILL_SET.has(skill)) {
      errors.push(`${label}: hiệu ứng "${String(skill)}" không hợp lệ.`);
    } else if (seen.has(skill)) {
      errors.push(`${label}: hiệu ứng "${skill}" bị trùng.`);
    } else {
      seen.add(skill);
    }
  }
}

function validateActionRule(rule, index, errors) {
  const label = `Luật tương tác #${index + 1}`;
  if (!isRecord(rule)) {
    errors.push(`${label}: phải là đối tượng.`);
    return;
  }
  if (!ACTION_TRIGGER_SET.has(rule.trigger)) {
    errors.push(`${label}: loại tương tác phải là "follow", "share", "like" hoặc "comment".`);
  }
  if (!Number.isInteger(rule.cooldownSec) || rule.cooldownSec < 0 || rule.cooldownSec > MAX_COOLDOWN_SEC) {
    errors.push(`${label}: thời gian chờ phải là số nguyên từ 0 đến ${MAX_COOLDOWN_SEC}.`);
  }
  if (rule.trigger === 'like') {
    if (!Number.isInteger(rule.everyLikes) || rule.everyLikes < 1 || rule.everyLikes > MAX_EVERY_LIKES) {
      errors.push(`${label}: số tim mỗi lần kích hoạt phải là số nguyên từ 1 đến ${MAX_EVERY_LIKES}.`);
    }
  } else if (rule.trigger === 'comment') {
    if (typeof rule.keyword !== 'string') {
      errors.push(`${label}: từ khoá bình luận phải là chuỗi.`);
    } else if (rule.keyword.trim().length > MAX_KEYWORD_LENGTH) {
      errors.push(`${label}: từ khoá bình luận phải có tối đa ${MAX_KEYWORD_LENGTH} ký tự.`);
    }
  }
  if (!Array.isArray(rule.skills)) {
    errors.push(`${label}: skills phải là mảng.`);
    return;
  }
  if (rule.skills.length < 1) {
    errors.push(`${label}: cần ít nhất 1 hiệu ứng.`);
  } else if (rule.skills.length > 3) {
    errors.push(`${label}: tối đa 3 hiệu ứng.`);
  }
  const seen = new Set();
  for (const skill of rule.skills) {
    if (typeof skill !== 'string' || !SKILL_SET.has(skill)) {
      errors.push(`${label}: hiệu ứng "${String(skill)}" không hợp lệ.`);
    } else if (seen.has(skill)) {
      errors.push(`${label}: hiệu ứng "${skill}" bị trùng.`);
    } else {
      seen.add(skill);
    }
  }
}

export function validateSettings(raw) {
  const errors = [];
  try {
    if (!isRecord(raw)) {
      errors.push('Cài đặt phải là một đối tượng.');
      return { ok: false, errors };
    }
    if (raw.version !== 1) errors.push('Phiên bản cài đặt phải bằng 1.');
    if (!Array.isArray(raw.giftRules)) {
      errors.push('Danh sách luật quà phải là mảng.');
    } else {
      if (raw.giftRules.length > MAX_GIFT_RULES) {
        errors.push(`Chỉ được có tối đa ${MAX_GIFT_RULES} luật quà.`);
      }
      for (let index = 0; index < raw.giftRules.length; index += 1) {
        validateRule(raw.giftRules[index], index, errors);
      }
    }
    if (raw.actionRules !== undefined) {
      if (!Array.isArray(raw.actionRules)) {
        errors.push('Danh sách luật tương tác phải là mảng.');
      } else {
        if (raw.actionRules.length > MAX_ACTION_RULES) {
          errors.push(`Chỉ được có tối đa ${MAX_ACTION_RULES} luật tương tác.`);
        }
        for (let index = 0; index < raw.actionRules.length; index += 1) {
          validateActionRule(raw.actionRules[index], index, errors);
        }
      }
    }
    if (!isRecord(raw.items)) {
      errors.push('Cấu hình vật phẩm phải là đối tượng.');
    } else {
      if (typeof raw.items.enabled !== 'boolean') errors.push('Trạng thái vật phẩm phải là boolean.');
      if (!Number.isInteger(raw.items.spawnEverySec) || raw.items.spawnEverySec < 3 || raw.items.spawnEverySec > 60) {
        errors.push('Thời gian xuất hiện vật phẩm phải là số nguyên từ 3 đến 60.');
      }
      if (!Number.isInteger(raw.items.maxOnField) || raw.items.maxOnField < 0 || raw.items.maxOnField > 6) {
        errors.push('Số vật phẩm tối đa phải là số nguyên từ 0 đến 6.');
      }
    }
    if (typeof raw.punch !== 'number' || !Number.isFinite(raw.punch) || raw.punch < 0.5 || raw.punch > 2) {
      errors.push('Độ giật phải là số từ 0.5 đến 2.');
    }
  } catch {
    errors.push(BAD_SETTINGS_MESSAGE);
  }
  return { ok: errors.length === 0, errors };
}

export function matchGift(settings, giftName, coins) {
  if (typeof coins !== 'number' || !Number.isFinite(coins) || coins <= 0) return [];
  try {
    const rules = isRecord(settings) && Array.isArray(settings.giftRules)
      ? settings.giftRules
      : DEFAULT_SETTINGS.giftRules;
    const wantedName = typeof giftName === 'string' ? giftName.trim().toLowerCase() : '';
    for (const rule of rules) {
      if (!isRecord(rule) || rule.match !== 'name' || typeof rule.name !== 'string') continue;
      if (wantedName && rule.name.trim().toLowerCase() === wantedName) {
        return Array.isArray(rule.skills) ? rule.skills.slice() : [];
      }
    }
    for (const rule of rules) {
      if (!isRecord(rule) || rule.match !== 'coins') continue;
      if (typeof rule.min !== 'number' || !Number.isFinite(rule.min) || coins < rule.min) continue;
      if (rule.max !== null && (typeof rule.max !== 'number' || !Number.isFinite(rule.max) || coins > rule.max)) {
        continue;
      }
      return Array.isArray(rule.skills) ? rule.skills.slice() : [];
    }
  } catch {
    return [];
  }
  return [];
}

export function normalizeCommentText(text) {
  if (typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, '');
}

export function matchActionRules(settings, trigger, info) {
  try {
    const rules = isRecord(settings) && Array.isArray(settings.actionRules)
      ? settings.actionRules
      : DEFAULT_SETTINGS.actionRules;
    const hasText = trigger === 'comment' && isRecord(info) && typeof info.text === 'string';
    const normalizedText = hasText ? normalizeCommentText(info.text) : '';
    const matches = [];
    for (let index = 0; index < rules.length; index += 1) {
      const rule = rules[index];
      if (!isRecord(rule) || rule.trigger !== trigger) continue;
      if (trigger === 'comment') {
        if (!hasText || typeof rule.keyword !== 'string') continue;
        const keyword = normalizeCommentText(rule.keyword);
        if (keyword !== '' && !normalizedText.includes(keyword)) continue;
      }
      matches.push({ index, rule });
    }
    return matches;
  } catch {
    return [];
  }
}