const USERNAME_RE = /^[A-Za-z0-9._]{2,24}$/;
const INVALID_MESSAGE = 'Tên TikTok chỉ gồm chữ, số, dấu chấm, gạch dưới (2-24 ký tự).';
const SAVE_ERROR_MESSAGE = 'Không lưu được, thử lại.';

function normalizeUsername(value) {
  return (value == null ? '' : String(value)).trim().replace(/^@/, '');
}

export function createHubSettings(root, options = {}) {
  const { getSettings, onSave } = options;
  const doc = options.document || root.ownerDocument || globalThis.document;

  let opened = false;
  let savedValue = '';

  const backdrop = doc.createElement('div');
  backdrop.classList.add('hs__backdrop');
  backdrop.classList.add('hs__backdrop--hidden');

  const panel = doc.createElement('div');
  panel.classList.add('hs__panel');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');

  const title = doc.createElement('div');
  title.classList.add('hs__title');
  title.textContent = 'Cài đặt chung';

  const closeButton = doc.createElement('button');
  closeButton.classList.add('hs__x');
  closeButton.setAttribute('type', 'button');
  closeButton.setAttribute('aria-label', 'Đóng');
  closeButton.textContent = '×';

  const hint = doc.createElement('p');
  hint.classList.add('hs__hint');
  hint.textContent = 'Tên TikTok này được dùng sẵn khi bạn mở overlay và chọn kết nối LIVE. Không cần dấu @.';

  const label = doc.createElement('label');
  label.classList.add('hs__label');
  label.textContent = 'Tên TikTok';

  const input = doc.createElement('input');
  input.classList.add('hs__input');
  input.setAttribute('type', 'text');
  input.setAttribute('maxlength', '24');
  input.setAttribute('placeholder', '@tên TikTok');

  const error = doc.createElement('div');
  error.classList.add('hs__error');
  error.setAttribute('aria-live', 'polite');

  const footer = doc.createElement('div');
  footer.classList.add('hs__footer');

  const saveButton = doc.createElement('button');
  saveButton.classList.add('hs__save');
  saveButton.setAttribute('type', 'button');
  saveButton.textContent = 'Lưu';

  const cancelButton = doc.createElement('button');
  cancelButton.classList.add('hs__cancel');
  cancelButton.setAttribute('type', 'button');
  cancelButton.textContent = 'Đóng';

  const status = doc.createElement('div');
  status.classList.add('hs__status');

  footer.appendChild(saveButton);
  footer.appendChild(cancelButton);
  panel.appendChild(title);
  panel.appendChild(closeButton);
  panel.appendChild(hint);
  panel.appendChild(label);
  panel.appendChild(input);
  panel.appendChild(error);
  panel.appendChild(footer);
  panel.appendChild(status);
  backdrop.appendChild(panel);
  root.appendChild(backdrop);

  function updateDirty() {
    if (input.value !== savedValue) saveButton.classList.add('hs__save--dirty');
    else saveButton.classList.remove('hs__save--dirty');
  }

  function open() {
    opened = true;
    const settings = getSettings() || {};
    savedValue = settings.tiktokUsername == null ? '' : String(settings.tiktokUsername);
    input.value = savedValue;
    error.textContent = '';
    status.textContent = '';
    updateDirty();
    backdrop.classList.remove('hs__backdrop--hidden');
    if (typeof input.focus === 'function') input.focus();
  }

  function close() {
    opened = false;
    backdrop.classList.add('hs__backdrop--hidden');
  }

  function toggle() {
    if (opened) close();
    else open();
  }

  function isOpen() {
    return opened;
  }

  async function handleSave() {
    const value = normalizeUsername(input.value);
    if (value !== '' && !USERNAME_RE.test(value)) {
      status.textContent = '';
      error.textContent = INVALID_MESSAGE;
      return;
    }

    error.textContent = '';
    status.textContent = '';
    try {
      const current = getSettings() || {};
      await onSave({ ...current, tiktokUsername: value });
      savedValue = value;
      input.value = value;
      updateDirty();
      status.textContent = 'Đã lưu';
    } catch {
      status.textContent = '';
      error.textContent = SAVE_ERROR_MESSAGE;
    }
  }

  function handleBackdropClick(event) {
    if (event.target === backdrop) close();
  }

  function handleInput() {
    error.textContent = '';
    status.textContent = '';
    updateDirty();
  }

  function handleInputKeydown(event) {
    if (event.key === 'Enter') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      handleSave();
    }
  }

  function handleDocumentKeydown(event) {
    if (opened && event.key === 'Escape') close();
  }

  function stopPanelKey(event) {
    if (typeof event.stopPropagation === 'function') event.stopPropagation();
  }

  function handlePanelKeydown(event) {
    stopPanelKey(event);
    if (event.key === 'Escape' && opened) close();
  }

  backdrop.addEventListener('click', handleBackdropClick);
  closeButton.addEventListener('click', close);
  cancelButton.addEventListener('click', close);
  saveButton.addEventListener('click', handleSave);
  input.addEventListener('input', handleInput);
  input.addEventListener('keydown', handleInputKeydown);
  panel.addEventListener('keydown', handlePanelKeydown);
  panel.addEventListener('keyup', stopPanelKey);
  panel.addEventListener('keypress', stopPanelKey);
  doc.addEventListener('keydown', handleDocumentKeydown);

  function destroy() {
    opened = false;
    if (typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('keydown', handleDocumentKeydown);
    }
    backdrop.remove();
  }

  return { open, close, toggle, isOpen, destroy };
}
