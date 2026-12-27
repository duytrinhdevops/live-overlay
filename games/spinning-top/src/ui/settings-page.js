import { SKILLS } from '../core/config.js';
import { DEFAULT_SETTINGS, SKILL_LABELS, cloneSettings, normalizeSettings } from '../core/settings.js';
import { actionsToRows, renderActionsSection, rowsToActions, validateActionRows } from './actions-table.js';

const MAX_RULES = 40;
const SKILL_SET = new Set(SKILLS);

function inputNumber(value) {
  const text = String(value ?? '').trim();
  if (text === '') return Number.NaN;
  const number = Number(text);
  return Number.isFinite(number) ? number : Number.NaN;
}

function maxFromInput(value) {
  const text = String(value ?? '').trim();
  return text === '' ? null : inputNumber(text);
}

export function settingsToRows(settings) {
  const rules = settings && Array.isArray(settings.giftRules) ? settings.giftRules : [];
  return rules.map((rule) => {
    const source = rule && typeof rule === 'object' ? rule : {};
    const skills = Array.isArray(source.skills) ? source.skills.slice() : [];
    if (source.match === 'name') {
      return { match: 'name', min: '', max: '', name: typeof source.name === 'string' ? source.name : '', skills };
    }
    const min = source.min === undefined || source.min === null ? '' : String(source.min);
    const max = source.max === undefined || source.max === null ? '' : String(source.max);
    return { match: 'coins', min, max, name: '', skills };
  });
}

function rowToRule(row) {
  const source = row && typeof row === 'object' ? row : {};
  const skills = Array.isArray(source.skills) ? source.skills.slice() : [];
  if (source.match === 'name') return { match: 'name', name: String(source.name ?? '').trim(), skills };
  return { match: 'coins', min: inputNumber(source.min), max: maxFromInput(source.max), skills };
}

function cloneItems(source, override) {
  const base = source && typeof source === 'object' ? source : DEFAULT_SETTINGS.items;
  const extra = override && typeof override === 'object' ? override : {};
  return {
    enabled: extra.enabled !== undefined ? extra.enabled : base.enabled,
    spawnEverySec: extra.spawnEverySec !== undefined ? extra.spawnEverySec : base.spawnEverySec,
    maxOnField: extra.maxOnField !== undefined ? extra.maxOnField : base.maxOnField,
  };
}

export function rowsToSettings(rows, base, override) {
  const source = base && typeof base === 'object' ? base : DEFAULT_SETTINGS;
  const options = override && typeof override === 'object' ? override : {};
  const punch = options.punch !== undefined
    ? options.punch
    : (source.punch !== undefined ? source.punch : DEFAULT_SETTINGS.punch);
  const actionRules = Array.isArray(options.actionRules)
    ? options.actionRules
    : (Array.isArray(source.actionRules) ? source.actionRules : DEFAULT_SETTINGS.actionRules);
  return {
    version: 1,
    giftRules: (Array.isArray(rows) ? rows : []).map(rowToRule),
    actionRules,
    items: cloneItems(source.items, options.items),
    punch,
  };
}

export function validateRows(rows) {
  const problems = [];
  if (!Array.isArray(rows)) return ['Danh sách luật quà phải là mảng.'];
  if (rows.length > MAX_RULES) problems.push(`Chỉ được có tối đa ${MAX_RULES} luật quà.`);
  rows.forEach((row, index) => {
    const label = `Luật quà #${index + 1}`;
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      problems.push(`${label}: dữ liệu hàng không hợp lệ.`);
      return;
    }
    if (row.match === 'coins') {
      const minText = String(row.min ?? '').trim();
      const maxText = String(row.max ?? '').trim();
      const min = inputNumber(minText);
      if (!minText || !Number.isInteger(min) || min < 0) {
        problems.push(`${label}: mức xu tối thiểu phải là số nguyên không âm.`);
      }
      if (maxText) {
        const max = inputNumber(maxText);
        if (!Number.isInteger(max) || max < 0) {
          problems.push(`${label}: mức xu tối đa phải là số nguyên không âm hoặc để trống.`);
        } else if (Number.isInteger(min) && min >= 0 && min > max) {
          problems.push(`${label}: mức xu tối thiểu không được lớn hơn mức tối đa.`);
        }
      }
    } else if (row.match === 'name') {
      const name = typeof row.name === 'string' ? row.name.trim() : '';
      if (!name) problems.push(`${label}: chưa nhập tên quà.`);
    } else {
      problems.push(`${label}: kiểu khớp phải là "coins" hoặc "name".`);
    }
    if (!Array.isArray(row.skills) || row.skills.length === 0) {
      problems.push(`${label}: chưa chọn hiệu ứng nào.`);
      return;
    }
    if (row.skills.length > 3) problems.push(`${label}: chỉ được chọn tối đa 3 hiệu ứng.`);
    const seen = new Set();
    for (const skill of row.skills) {
      if (!SKILL_SET.has(skill)) problems.push(`${label}: hiệu ứng "${String(skill)}" không hợp lệ.`);
      else if (seen.has(skill)) problems.push(`${label}: hiệu ứng "${skill}" bị trùng.`);
      else seen.add(skill);
    }
  });
  return problems;
}

export function initSettingsPage(root, store) {
  const byId = (id) => root.querySelector(`#${id}`);
  const rulesEl = byId('rules'), addRuleButton = byId('addRule'), restoreButton = byId('restoreDefaults');
  const actionRulesEl = byId('actionRules');
  const itemsEnabled = byId('itemsEnabled'), spawnEveryInput = byId('itemsSpawnEverySec');
  const maxOnFieldInput = byId('itemsMaxOnField'), punchInput = byId('punch'), punchOutput = byId('punchValue');
  const saveButton = byId('save'), statusEl = byId('status'), errorList = byId('errorList');
  if (!rulesEl || !saveButton || !statusEl || !errorList) return;

  let rows = [];
  let actionRows = [];
  let currentSettings = cloneSettings(DEFAULT_SETTINGS);

  function noop() {}

  function renderActionRows() {
    renderActionsSection(actionRulesEl, actionRows, noop);
  }

  function setStatus(message, tone) {
    statusEl.textContent = message;
    if (tone) statusEl.dataset.tone = tone; else delete statusEl.dataset.tone;
  }

  function showProblems(problems) {
    errorList.replaceChildren();
    for (const problem of problems) {
      const item = document.createElement('li'); item.textContent = problem; errorList.append(item);
    }
    errorList.hidden = problems.length === 0;
  }

  function renderSkillInputs(row) {
    return SKILLS.map((skill) => `<label class="skill-check"><input type="checkbox" value="${skill}"${row.skills.includes(skill) ? ' checked' : ''}><span>${SKILL_LABELS[skill] || skill}</span></label>`).join('');
  }

  function toggleRowMode(rowEl, match) {
    rowEl.querySelector('[data-mode="coins"]').hidden = match !== 'coins';
    rowEl.querySelector('[data-mode="name"]').hidden = match !== 'name';
  }

  function syncSkillLimit(rowEl, row) {
    const full = row.skills.length >= 3;
    for (const checkbox of rowEl.querySelectorAll('input[type="checkbox"]')) checkbox.disabled = full && !checkbox.checked;
  }

  function renderRules() {
    rulesEl.replaceChildren();
    rows.forEach((row, index) => {
      const rowEl = document.createElement('article');
      rowEl.className = 'rule-row';
      rowEl.dataset.index = String(index);
      const template = `
        <div class="rule-head">
          <label class="field"><span>Kiểu khớp</span><select data-field="match"><option value="coins">Theo mức xu</option><option value="name">Theo tên quà</option></select></label>
          <div class="mode-fields">
            <div class="coin-fields" data-mode="coins">
              <label class="field"><span>Xu tối thiểu (min)</span><input data-field="min" type="number" min="0" step="1" inputmode="numeric"></label>
              <label class="field"><span>Tối đa (trống = không giới hạn)</span><input data-field="max" type="number" min="0" step="1" inputmode="numeric"></label>
            </div>
            <label class="field" data-mode="name" hidden><span>Tên quà</span><input data-field="name" type="text" maxlength="40" placeholder="Ví dụ: Rose"></label>
          </div>
          <button type="button" class="danger su-btn--danger" data-action="remove">Xoá</button>
        </div>
        <fieldset class="skills"><legend>Hiệu ứng (tối đa 3)</legend><div class="skill-grid">${renderSkillInputs(row)}</div></fieldset>`;
      // Khuôn tĩnh; chữ người dùng nhập được gán bằng .value ngay bên dưới.
      rowEl.append(...new window.DOMParser().parseFromString(template, 'text/html').body.childNodes);
      rowEl.querySelector('[data-field="match"]').value = row.match === 'name' ? 'name' : 'coins';
      rowEl.querySelector('[data-field="min"]').value = row.min;
      rowEl.querySelector('[data-field="max"]').value = row.max;
      rowEl.querySelector('[data-field="name"]').value = row.name;
      for (const box of rowEl.querySelectorAll('input[type="checkbox"]')) box.checked = row.skills.includes(box.value);
      toggleRowMode(rowEl, row.match);
      syncSkillLimit(rowEl, row);
      rulesEl.append(rowEl);
    });
  }

  function applySettings(settings) {
    rows = settingsToRows(settings);
    renderRules();
    actionRows = actionsToRows(settings);
    renderActionRows();
    itemsEnabled.checked = settings.items.enabled;
    spawnEveryInput.value = String(settings.items.spawnEverySec);
    maxOnFieldInput.value = String(settings.items.maxOnField);
    punchInput.value = String(settings.punch);
    punchOutput.textContent = Number(settings.punch).toFixed(2);
  }

  rulesEl.addEventListener('input', (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const field = target.dataset ? target.dataset.field : '';
    if (!field || field === 'match' || target.type === 'checkbox') return;
    const rowEl = target.closest('.rule-row');
    const row = rowEl ? rows[Number(rowEl.dataset.index)] : null;
    if (row) row[field] = target.value;
  });

  rulesEl.addEventListener('change', (event) => {
    const target = event.target;
    if (!target || typeof target.matches !== 'function') return;
    const rowEl = target.closest('.rule-row');
    const row = rowEl ? rows[Number(rowEl.dataset.index)] : null;
    if (!row) return;
    if (target.matches('select[data-field="match"]')) {
      row.match = target.value === 'name' ? 'name' : 'coins';
      toggleRowMode(rowEl, row.match);
      return;
    }
    if (!target.matches('input[type="checkbox"]')) return;
    if (target.checked) {
      if (row.skills.length >= 3) {
        target.checked = false;
        setStatus('Mỗi luật chỉ được chọn tối đa 3 hiệu ứng.', 'err');
        return;
      }
      if (!row.skills.includes(target.value)) row.skills.push(target.value);
    } else {
      row.skills = row.skills.filter((skill) => skill !== target.value);
    }
    syncSkillLimit(rowEl, row);
  });

  rulesEl.addEventListener('click', (event) => {
    const target = event.target;
    const removeButton = target && typeof target.closest === 'function' ? target.closest('[data-action="remove"]') : null;
    if (!removeButton) return;
    const rowEl = removeButton.closest('.rule-row');
    if (!rowEl) return;
    rows.splice(Number(rowEl.dataset.index), 1);
    renderRules();
  });

  addRuleButton.addEventListener('click', () => {
    if (rows.length >= MAX_RULES) {
      setStatus(`Chỉ được có tối đa ${MAX_RULES} luật quà.`, 'err');
      return;
    }
    rows.push({ match: 'coins', min: '1', max: '', name: '', skills: [] });
    renderRules();
  });

  restoreButton.addEventListener('click', () => {
    currentSettings = cloneSettings(DEFAULT_SETTINGS);
    applySettings(currentSettings);
    showProblems([]);
    setStatus('Đã khôi phục cài đặt mặc định. Bấm Lưu để áp dụng.', '');
  });

  punchInput.addEventListener('input', () => {
    punchOutput.textContent = Number(punchInput.value).toFixed(2);
  });

  async function saveSettings() {
    const problems = validateRows(rows);
    const actionProblems = validateActionRows(actionRows);
    for (const problem of actionProblems) problems.push(problem);
    if (problems.length > 0) {
      setStatus('Cài đặt chưa hợp lệ.', 'err');
      showProblems(problems);
      return;
    }
    const settings = rowsToSettings(rows, currentSettings, {
      items: {
        enabled: itemsEnabled.checked,
        spawnEverySec: Number(spawnEveryInput.value),
        maxOnField: Number(maxOnFieldInput.value),
      },
      punch: Number(punchInput.value),
      actionRules: rowsToActions(actionRows),
    });
    saveButton.disabled = true;
    setStatus('Đang lưu...', '');
    showProblems([]);
    try {
      const normalized = normalizeSettings(settings);
      await store.save(normalized);
      currentSettings = normalized;
      setStatus('Đã lưu cài đặt.', 'ok');
    } catch {
      setStatus('Không lưu được cài đặt.', 'err');
    } finally {
      saveButton.disabled = false;
    }
  }

  async function loadSettings() {
    try {
      currentSettings = normalizeSettings(await store.load());
      applySettings(currentSettings);
      setStatus('Đã tải cài đặt.', 'ok');
    } catch {
      currentSettings = cloneSettings(DEFAULT_SETTINGS);
      applySettings(currentSettings);
      setStatus('Không tải được cài đặt; đang dùng mặc định.', 'err');
    }
  }

  saveButton.addEventListener('click', saveSettings);
  loadSettings();
}

