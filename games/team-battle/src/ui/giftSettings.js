import { createEditorModel } from './giftSettingsModel.js';
import { searchCatalog, giftLabel, GIFT_ACTIONS, getAction } from '../core/giftRules.js';

const HINT_TEXT = 'Chọn món quà → hành động. Hành động tác động lên đúng phe được nêu tên, không phụ thuộc phe người tặng.';
const FALLBACK_TEXT = 'Quà chưa cài dùng bậc xu mặc định (tạo nhân vật nhỏ/hiệu ứng theo số xu)';
const DUPLICATE_TEXT = 'Quà này đã được gán ở hàng khác';

export function describeRule(rule) {
  const action = getAction(rule.action);
  return `${giftLabel(rule.giftId)} → ${action ? action.label : 'Hành động không hợp lệ'}`;
}

export function createGiftSettings(root, options = {}) {
  const doc = options.document || (root && root.ownerDocument);
  if (!doc) throw new Error('Thiếu document để dựng giao diện cài đặt quà');

  function makeElement(tag, classes, text) {
    const element = doc.createElement(tag);
    if (classes) {
      for (const name of classes.split(' ')) {
        if (element.classList && element.classList.add) element.classList.add(name);
        else element.className = element.className ? `${element.className} ${name}` : name;
      }
    }
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function clearElement(element) {
    if (typeof element.removeChild === 'function') {
      let removed = false;
      if ('firstChild' in element) {
        while (element.firstChild) {
          element.removeChild(element.firstChild);
          removed = true;
        }
      }
      if (!removed && element.children) {
        while (element.children.length > 0) element.removeChild(element.children[0]);
      }
    } else if (element.children) {
      element.children.length = 0;
    }
    element.textContent = '';
  }

  function setPickerHidden(hidden) {
    if (hidden) picker.classList.add('gs__picker--hidden');
    else picker.classList.remove('gs__picker--hidden');
    picker.hidden = hidden;
  }

  const backdrop = makeElement('div', 'gs__backdrop gs__backdrop--hidden');
  const panel = makeElement('div', 'gs__panel su-scope su-panel');
  const title = makeElement('div', 'gs__title', 'Cài đặt quà tặng điều khiển phiên');
  const closeButton = makeElement('button', 'gs__x', '×');
  closeButton.setAttribute('type', 'button');
  closeButton.setAttribute('aria-label', 'Đóng');
  const hint = makeElement('div', 'gs__hint', HINT_TEXT);
  const rows = makeElement('div', 'gs__rows');
  const addButton = makeElement('button', 'gs__add', '+ Thêm quy tắc');
  addButton.setAttribute('type', 'button');
  const fallback = makeElement('div', 'gs__fallback');
  const fallbackLabel = makeElement('label', '', FALLBACK_TEXT);
  const fallbackInput = makeElement('input', 'gs__fallback-input');
  fallbackInput.setAttribute('type', 'checkbox');
  const picker = makeElement('div', 'gs__picker gs__picker--hidden');
  picker.hidden = true;
  const searchInput = makeElement('input', 'gs__search');
  searchInput.setAttribute('type', 'search');
  searchInput.setAttribute('placeholder', 'Tìm tên, ID hoặc số xu…');
  const results = makeElement('div', 'gs__results');
  const footer = makeElement('div', 'gs__footer');
  const defaultsButton = makeElement('button', 'gs__defaults', 'Khôi phục mặc định');
  defaultsButton.setAttribute('type', 'button');
  const saveButton = makeElement('button', 'gs__save su-btn su-btn--primary', 'Lưu');
  saveButton.setAttribute('type', 'button');
  const cancelButton = makeElement('button', 'gs__cancel', 'Đóng');
  cancelButton.setAttribute('type', 'button');
  const status = makeElement('div', 'gs__status');

  fallback.appendChild(fallbackLabel);
  fallback.appendChild(fallbackInput);
  picker.appendChild(searchInput);
  picker.appendChild(results);
  footer.appendChild(defaultsButton);
  footer.appendChild(saveButton);
  footer.appendChild(cancelButton);
  panel.appendChild(title);
  panel.appendChild(closeButton);
  panel.appendChild(hint);
  panel.appendChild(rows);
  panel.appendChild(addButton);
  panel.appendChild(fallback);
  panel.appendChild(picker);
  panel.appendChild(footer);
  panel.appendChild(status);
  backdrop.appendChild(panel);
  root.appendChild(backdrop);

  let model = null;
  let openState = false;
  let confirmingClose = false;
  let activeRow = -1;
  let saving = false;
  let destroyed = false;

  function syncDirty() {
    const dirty = Boolean(model && model.isDirty());
    if (dirty) saveButton.classList.add('gs__save--dirty');
    else saveButton.classList.remove('gs__save--dirty');
  }

  function resetCloseConfirmation() {
    confirmingClose = false;
    cancelButton.textContent = 'Đóng';
  }

  function closePicker() {
    activeRow = -1;
    setPickerHidden(true);
  }

  function selectGift(rowIndex, giftId) {
    if (!model || rowIndex < 0) return;
    model.setGift(rowIndex, giftId);
    closePicker();
    resetCloseConfirmation();
    renderRows();
    syncDirty();
  }

  function buildResultButton(id, label, popular) {
    const button = makeElement('button', popular ? 'gs__result gs__result--popular' : 'gs__result', label);
    button.setAttribute('type', 'button');
    button.addEventListener('click', () => selectGift(activeRow, id));
    return button;
  }

  function renderResults(query) {
    clearElement(results);
    if (!model || activeRow < 0) return;
    const found = searchCatalog(query, 40) || [];
    const trimmed = String(query || '').trim();
    const numericMatch = /^#?[0-9]{1,20}$/.test(trimmed);
    const manualId = numericMatch ? trimmed.replace(/^#/, '') : '';
    const foundIds = new Set(found.map(item => String(item.id)));
    const includeManual = Boolean(manualId) && !foundIds.has(manualId);
    const limit = includeManual ? 39 : 40;

    if (includeManual) {
      results.appendChild(buildResultButton(manualId, `Dùng ID #${manualId}`, false));
    }
    for (const item of found.slice(0, limit)) {
      results.appendChild(buildResultButton(String(item.id), giftLabel(item.id), Boolean(item.popular)));
    }
  }

  function openPicker(rowIndex) {
    activeRow = rowIndex;
    searchInput.value = '';
    setPickerHidden(false);
    renderResults('');
    if (typeof searchInput.focus === 'function') searchInput.focus();
  }

  function renderRows() {
    clearElement(rows);
    if (!model) return;
    const rulesList = model.rows;
    const duplicateIds = new Set(model.duplicates());

    rulesList.forEach((rule, index) => {
      const giftId = rule && rule.giftId != null ? String(rule.giftId).trim() : '';
      const isDuplicate = Boolean(giftId) && duplicateIds.has(giftId);
      const row = makeElement('div', isDuplicate ? 'gs__row gs__row--dup' : 'gs__row');

      const giftButton = makeElement('button', 'gs__gift', giftId ? giftLabel(giftId) : 'Chọn quà…');
      giftButton.setAttribute('type', 'button');
      giftButton.addEventListener('click', () => openPicker(index));

      const arrow = makeElement('span', 'gs__arrow', '→');
      const actionSelect = makeElement('select', 'gs__action');
      for (const action of GIFT_ACTIONS) {
        const option = makeElement('option', '', action.label);
        option.value = action.id;
        actionSelect.appendChild(option);
      }
      actionSelect.value = rule && rule.action ? rule.action : '';
      actionSelect.addEventListener('change', (event) => {
        if (!model) return;
        const value = event && event.target && event.target.value !== undefined
          ? event.target.value
          : actionSelect.value;
        model.setAction(index, value);
        resetCloseConfirmation();
        syncDirty();
      });

      const deleteButton = makeElement('button', 'gs__del su-btn--danger', 'Xoá');
      deleteButton.setAttribute('type', 'button');
      deleteButton.addEventListener('click', () => {
        if (!model) return;
        model.removeRow(index);
        closePicker();
        resetCloseConfirmation();
        renderRows();
        syncDirty();
      });

      row.appendChild(giftButton);
      row.appendChild(arrow);
      row.appendChild(actionSelect);
      row.appendChild(deleteButton);
      if (isDuplicate) row.appendChild(makeElement('div', 'gs__warn', DUPLICATE_TEXT));
      rows.appendChild(row);
    });
  }

  fallbackInput.addEventListener('change', (event) => {
    if (!model) return;
    const checked = event && event.target && typeof event.target.checked === 'boolean'
      ? event.target.checked
      : fallbackInput.checked;
    model.setFallback(Boolean(checked));
    resetCloseConfirmation();
    syncDirty();
  });

  addButton.addEventListener('click', () => {
    if (!model) return;
    model.addRow();
    resetCloseConfirmation();
    renderRows();
    syncDirty();
  });

  defaultsButton.addEventListener('click', () => {
    if (!model) return;
    model.resetDefaults();
    fallbackInput.checked = Boolean(model.fallbackTiers);
    resetCloseConfirmation();
    renderRows();
    syncDirty();
  });

  searchInput.addEventListener('input', (event) => {
    const query = event && event.target && event.target.value !== undefined
      ? event.target.value
      : searchInput.value;
    renderResults(query);
  });

  saveButton.addEventListener('click', async () => {
    if (!model || saving) return;
    saving = true;
    try {
      const settings = model.toSettings();
      const result = options.onSave(settings);
      if (result && typeof result.then === 'function') await result;
      model.markSaved();
      resetCloseConfirmation();
      status.textContent = 'Đã lưu';
      syncDirty();
    } catch (error) {
      status.textContent = 'Lưu thất bại';
    } finally {
      saving = false;
    }
  });

  function close() {
    if (!openState) return;
    if (model && model.isDirty() && !confirmingClose) {
      confirmingClose = true;
      cancelButton.textContent = 'Bỏ thay đổi?';
      return;
    }
    openState = false;
    resetCloseConfirmation();
    backdrop.classList.add('gs__backdrop--hidden');
    closePicker();
    if (typeof options.onClose === 'function') options.onClose();
  }

  function open() {
    if (destroyed) return;
    model = createEditorModel(options.getSettings());
    openState = true;
    resetCloseConfirmation();
    status.textContent = '';
    backdrop.classList.remove('gs__backdrop--hidden');
    closePicker();
    fallbackInput.checked = Boolean(model.fallbackTiers);
    renderRows();
    syncDirty();
  }

  function toggle() {
    if (openState) close();
    else open();
  }

  closeButton.addEventListener('click', close);
  cancelButton.addEventListener('click', close);

  function onPanelKeydown(event) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    if (event && event.key === 'Escape' && openState) close();
  }

  function stopKeyPropagation(event) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
  }

  function onDocumentKeydown(event) {
    if (event && event.key === 'Escape' && openState) close();
  }

  panel.addEventListener('keydown', onPanelKeydown);
  panel.addEventListener('keyup', stopKeyPropagation);
  panel.addEventListener('keypress', stopKeyPropagation);
  if (doc.addEventListener) doc.addEventListener('keydown', onDocumentKeydown);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    openState = false;
    closePicker();
    if (typeof panel.removeEventListener === 'function') {
      panel.removeEventListener('keydown', onPanelKeydown);
      panel.removeEventListener('keyup', stopKeyPropagation);
      panel.removeEventListener('keypress', stopKeyPropagation);
    }
    if (doc.removeEventListener) doc.removeEventListener('keydown', onDocumentKeydown);
    if (typeof root.removeChild === 'function') root.removeChild(backdrop);
    else if (backdrop.parentNode && typeof backdrop.parentNode.removeChild === 'function') {
      backdrop.parentNode.removeChild(backdrop);
    } else if (Array.isArray(root.children)) {
      const index = root.children.indexOf(backdrop);
      if (index >= 0) root.children.splice(index, 1);
    }
    model = null;
  }

  return { open, close, toggle, isOpen: () => openState, destroy };
}
