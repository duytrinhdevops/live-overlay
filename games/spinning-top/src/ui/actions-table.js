import { SKILLS } from '../core/config.js';
import { SKILL_LABELS } from '../core/settings.js';

const MAX_ACTION_ROWS = 20;
const MAX_COOLDOWN_SEC = 300;
const MAX_EVERY_LIKES = 10000;
const MAX_KEYWORD_LENGTH = 40;
const MAX_SKILLS = 3;
const SKILL_SET = new Set(SKILLS);
const TRIGGER_SET = new Set(['follow', 'share', 'like', 'comment']);
const TRIGGER_OPTIONS = [
  ['follow', 'Follow'],
  ['share', 'Chia sẻ'],
  ['like', 'Thả tim'],
  ['comment', 'Bình luận'],
];

function inputNumber(value) {
  const text = String(value ?? '').trim();
  if (text === '') return Number.NaN;
  const number = Number(text);
  return Number.isFinite(number) ? number : Number.NaN;
}

function cooldownText(value) {
  return value === undefined || value === null ? '10' : String(value);
}

function everyLikesText(value) {
  return value === undefined || value === null ? '30' : String(value);
}

export function newActionRow() {
  return { trigger: 'follow', skills: [], cooldownSec: '10', everyLikes: '', keyword: '' };
}

export function actionsToRows(settings) {
  const rules = settings && Array.isArray(settings.actionRules) ? settings.actionRules : [];
  return rules.map((rule) => {
    const source = rule && typeof rule === 'object' && !Array.isArray(rule) ? rule : {};
    const trigger = TRIGGER_SET.has(source.trigger) ? source.trigger : 'follow';
    const skills = Array.isArray(source.skills) ? source.skills.slice() : [];
    const cooldownSec = cooldownText(source.cooldownSec);
    if (trigger === 'like') {
      return { trigger, skills, cooldownSec, everyLikes: everyLikesText(source.everyLikes), keyword: '' };
    }
    if (trigger === 'comment') {
      const keyword = typeof source.keyword === 'string' ? source.keyword : '';
      return { trigger, skills, cooldownSec, everyLikes: '', keyword };
    }
    return { trigger, skills, cooldownSec, everyLikes: '', keyword: '' };
  });
}

function rowToAction(row) {
  const source = row && typeof row === 'object' && !Array.isArray(row) ? row : {};
  const trigger = TRIGGER_SET.has(source.trigger) ? source.trigger : 'follow';
  const skills = Array.isArray(source.skills) ? source.skills.slice() : [];
  const cooldownSec = inputNumber(source.cooldownSec);
  if (trigger === 'like') {
    return { trigger, skills, cooldownSec, everyLikes: inputNumber(source.everyLikes) };
  }
  if (trigger === 'comment') {
    const keyword = typeof source.keyword === 'string' ? source.keyword.trim() : '';
    return { trigger, skills, cooldownSec, keyword };
  }
  return { trigger, skills, cooldownSec };
}

export function rowsToActions(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.map(rowToAction);
}

export function validateActionRows(rows) {
  const problems = [];
  if (!Array.isArray(rows)) return ['Danh sách luật tương tác phải là mảng.'];
  if (rows.length > MAX_ACTION_ROWS) {
    problems.push(`Chỉ được có tối đa ${MAX_ACTION_ROWS} luật tương tác.`);
  }
  rows.forEach((row, index) => {
    const label = `Luật tương tác #${index + 1}`;
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      problems.push(`${label}: dữ liệu hàng không hợp lệ.`);
      return;
    }
    if (!TRIGGER_SET.has(row.trigger)) {
      problems.push(`${label}: loại tương tác phải là "follow", "share", "like" hoặc "comment".`);
    }
    if (!Array.isArray(row.skills) || row.skills.length === 0) {
      problems.push(`${label}: chưa chọn hiệu ứng nào (cần ít nhất 1 hiệu ứng).`);
    } else {
      if (row.skills.length > MAX_SKILLS) {
        problems.push(`${label}: chỉ được chọn tối đa ${MAX_SKILLS} hiệu ứng.`);
      }
      const seen = new Set();
      for (const skill of row.skills) {
        if (typeof skill !== 'string' || !SKILL_SET.has(skill)) {
          problems.push(`${label}: hiệu ứng "${String(skill)}" không hợp lệ.`);
        } else if (seen.has(skill)) {
          problems.push(`${label}: hiệu ứng "${skill}" bị trùng.`);
        } else {
          seen.add(skill);
        }
      }
    }
    const cooldownSec = inputNumber(row.cooldownSec);
    if (!Number.isInteger(cooldownSec) || cooldownSec < 0 || cooldownSec > MAX_COOLDOWN_SEC) {
      problems.push(`${label}: thời gian chờ phải là số nguyên từ 0 đến ${MAX_COOLDOWN_SEC}.`);
    }
    if (row.trigger === 'like') {
      const everyLikes = inputNumber(row.everyLikes);
      if (!Number.isInteger(everyLikes) || everyLikes < 1 || everyLikes > MAX_EVERY_LIKES) {
        problems.push(`${label}: số tim mỗi lần kích hoạt phải là số nguyên từ 1 đến ${MAX_EVERY_LIKES}.`);
      }
    } else if (row.trigger === 'comment') {
      if (typeof row.keyword !== 'string') {
        problems.push(`${label}: từ khoá bình luận phải là chuỗi.`);
      } else if (row.keyword.trim().length > MAX_KEYWORD_LENGTH) {
        problems.push(`${label}: từ khoá bình luận phải có tối đa ${MAX_KEYWORD_LENGTH} ký tự.`);
      }
    }
  });
  return problems;
}
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createField(captionText, field, value, attrs) {
  const label = createElement('label', 'field');
  const caption = createElement('span', '', captionText);
  const input = createElement('input');
  input.dataset.field = field;
  input.type = attrs.type || 'text';
  if (attrs.min !== undefined) input.min = attrs.min;
  if (attrs.max !== undefined) input.max = attrs.max;
  if (attrs.step !== undefined) input.step = attrs.step;
  if (attrs.maxLength !== undefined) input.maxLength = attrs.maxLength;
  if (attrs.inputMode !== undefined) input.setAttribute('inputmode', attrs.inputMode);
  if (attrs.placeholder !== undefined) input.placeholder = attrs.placeholder;
  input.value = value;
  label.append(caption, input);
  return label;
}

function toggleRowMode(rowEl, trigger) {
  const likeField = rowEl.querySelector('[data-mode="like"]');
  const commentField = rowEl.querySelector('[data-mode="comment"]');
  if (likeField) likeField.hidden = trigger !== 'like';
  if (commentField) commentField.hidden = trigger !== 'comment';
}

function syncSkillLimit(rowEl, row) {
  const full = Array.isArray(row.skills) && row.skills.length >= MAX_SKILLS;
  for (const checkbox of rowEl.querySelectorAll('input[type="checkbox"]')) {
    checkbox.disabled = full && !checkbox.checked;
  }
}

function createActionRowElement(row, index) {
  const source = row && typeof row === 'object' ? row : {};
  const rowEl = createElement('article', 'rule-row');
  rowEl.dataset.index = String(index);

  const head = createElement('div', 'rule-head');
  const triggerLabel = createElement('label', 'field');
  const triggerCaption = createElement('span', '', 'Loại');
  const triggerSelect = createElement('select');
  triggerSelect.dataset.field = 'trigger';
  for (const [value, text] of TRIGGER_OPTIONS) {
    const option = createElement('option', '', text);
    option.value = value;
    triggerSelect.append(option);
  }
  const trigger = TRIGGER_SET.has(source.trigger) ? source.trigger : 'follow';
  triggerSelect.value = trigger;
  triggerLabel.append(triggerCaption, triggerSelect);

  const modeFields = createElement('div', 'mode-fields');
  const fields = createElement('div', 'coin-fields');
  const likeField = createField('Cứ mỗi N tim', 'everyLikes', everyLikesText(source.everyLikes), {
    type: 'number', min: '1', max: '10000', step: '1', inputMode: 'numeric', placeholder: '30',
  });
  likeField.dataset.mode = 'like';
  const commentField = createField(
    'Từ khoá — để trống = mọi bình luận',
    'keyword',
    typeof source.keyword === 'string' ? source.keyword : '',
    { type: 'text', maxLength: 40, placeholder: 'Ví dụ: !khiên' },
  );
  commentField.dataset.mode = 'comment';
  const cooldownField = createField('Chờ giữa hai lần (giây)', 'cooldownSec', cooldownText(source.cooldownSec), {
    type: 'number', min: '0', max: '300', step: '1', inputMode: 'numeric',
  });
  fields.append(likeField, commentField, cooldownField);
  modeFields.append(fields);

  const removeButton = createElement('button', 'danger su-btn--danger', 'Xoá');
  removeButton.type = 'button';
  removeButton.dataset.action = 'remove';
  head.append(triggerLabel, modeFields, removeButton);

  const skillsFieldset = createElement('fieldset', 'skills');
  const legend = createElement('legend', '', 'Hiệu ứng (tối đa 3)');
  const skillGrid = createElement('div', 'skill-grid');
  const selectedSkills = Array.isArray(source.skills) ? source.skills : [];
  for (const skill of SKILLS) {
    const skillLabel = createElement('label', 'skill-check');
    const checkbox = createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = skill;
    checkbox.checked = selectedSkills.includes(skill);
    const skillText = createElement('span', '', SKILL_LABELS[skill] || skill);
    skillLabel.append(checkbox, skillText);
    skillGrid.append(skillLabel);
  }
  skillsFieldset.append(legend, skillGrid);
  rowEl.append(head, skillsFieldset);
  toggleRowMode(rowEl, trigger);
  syncSkillLimit(rowEl, { skills: selectedSkills });
  return rowEl;
}

function notifyChange(onChange) {
  if (typeof onChange === 'function') onChange();
}

export function renderActionsSection(container, rows, onChange) {
  if (typeof document === 'undefined' || !container || !Array.isArray(rows)) return;

  const list = createElement('div', 'rules');
  const actions = createElement('div', 'actions');
  const addButton = createElement('button', '', 'Thêm luật tương tác');
  addButton.type = 'button';
  addButton.dataset.action = 'add';
  actions.append(addButton);

  function syncAddButton() {
    addButton.disabled = rows.length >= MAX_ACTION_ROWS;
  }

  function renderRows() {
    list.replaceChildren();
    rows.forEach((row, index) => {
      list.append(createActionRowElement(row, index));
    });
    syncAddButton();
  }

  list.addEventListener('input', (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function' || !target.dataset) return;
    const field = target.dataset.field;
    if (field !== 'cooldownSec' && field !== 'everyLikes' && field !== 'keyword') return;
    const rowEl = target.closest('.rule-row');
    const row = rowEl ? rows[Number(rowEl.dataset.index)] : null;
    if (!row || typeof row !== 'object') return;
    row[field] = target.value;
    notifyChange(onChange);
  });

  list.addEventListener('change', (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function' || typeof target.matches !== 'function') return;
    const rowEl = target.closest('.rule-row');
    const row = rowEl ? rows[Number(rowEl.dataset.index)] : null;
    if (!row || typeof row !== 'object') return;
    if (target.matches('select[data-field="trigger"]')) {
      const trigger = TRIGGER_SET.has(target.value) ? target.value : 'follow';
      row.trigger = trigger;
      toggleRowMode(rowEl, trigger);
      notifyChange(onChange);
      return;
    }
    if (!target.matches('input[type="checkbox"]')) return;
    if (!Array.isArray(row.skills)) row.skills = [];
    if (target.checked) {
      if (row.skills.length >= MAX_SKILLS) {
        target.checked = false;
        return;
      }
      if (!row.skills.includes(target.value)) row.skills.push(target.value);
    } else {
      const skillIndex = row.skills.indexOf(target.value);
      if (skillIndex >= 0) row.skills.splice(skillIndex, 1);
    }
    syncSkillLimit(rowEl, row);
    notifyChange(onChange);
  });

  list.addEventListener('click', (event) => {
    const target = event.target;
    const removeButton = target && typeof target.closest === 'function' ? target.closest('[data-action="remove"]') : null;
    if (!removeButton) return;
    const rowEl = removeButton.closest('.rule-row');
    if (!rowEl) return;
    const index = Number(rowEl.dataset.index);
    if (!Number.isInteger(index) || index < 0 || index >= rows.length) return;
    rows.splice(index, 1);
    renderRows();
    notifyChange(onChange);
  });

  addButton.addEventListener('click', () => {
    if (rows.length >= MAX_ACTION_ROWS) return;
    rows.push(newActionRow());
    renderRows();
    notifyChange(onChange);
  });

  container.replaceChildren(list, actions);
  renderRows();
}
