const USERNAME_PATTERN = /^[A-Za-z0-9._]{2,24}$/;
const DEFAULT_ACCENT = '#25f4ee';
const DEFAULT_BRAND_NAME = 'Live Overlay';
const PLAY_LABEL = '▶ Chạy thử (mô phỏng bằng bàn phím)';
const CONNECT_LABEL = 'Kết nối TikTok LIVE';
const SETTINGS_LABEL = '⚙ Cài đặt overlay';
const EXIT_LABEL = '← Live Overlay';
const DISABLED_NOTE = 'Chỉ có trong bản cài đặt';
const INVALID_USERNAME_ERROR = 'Tên TikTok chỉ gồm chữ, số, dấu chấm, gạch dưới (2-24 ký tự).';
const LEGAL_NOTE = 'Kết nối TikTok cần mạng và dùng dịch vụ ký của bên thứ ba. Không liên kết với TikTok. Không thu thập dữ liệu của bạn.';

function makeElement(doc, tagName, className, text) {
  const element = doc.createElement(tagName);
  element.setAttribute('class', className);
  if (text !== undefined && text !== null) element.textContent = text;
  return element;
}

function normalizeUsername(input) {
  const raw = input == null ? '' : String(input);
  return raw.trim().replace(/^@+/, '');
}

export function createStartMenu(root, options = {}) {
  if (!root) throw new Error('createStartMenu cần phần tử gốc.');
  const config = options || {};
  const doc = config.document || root.ownerDocument || globalThis.document;
  if (!doc || typeof doc.createElement !== 'function') {
    throw new Error('createStartMenu cần document.');
  }

  const bridgeAvailable = Boolean(config.bridgeAvailable);
  const brand = config.brand && typeof config.brand === 'object' ? config.brand : {};
  const brandName = brand.name == null ? DEFAULT_BRAND_NAME : String(brand.name);
  const logoUrl = brand.logoUrl == null ? '' : String(brand.logoUrl);
  const titleTop = config.titleTop == null ? '' : String(config.titleTop);
  const titleAccent = config.titleAccent == null ? '' : String(config.titleAccent);
  const subtitle = config.subtitle == null ? '' : String(config.subtitle);
  const accent = config.accent == null ? DEFAULT_ACCENT : String(config.accent);

  const listeners = [];
  function listen(target, type, handler) {
    target.addEventListener(type, handler);
    listeners.push({ target, type, handler });
  }

  const menuEl = makeElement(doc, 'div', 'sm');

  if (typeof config.onExit === 'function') {
    const exitBtn = makeElement(doc, 'button', 'sm__exit', EXIT_LABEL);
    exitBtn.setAttribute('type', 'button');
    listen(exitBtn, 'click', () => config.onExit());
    menuEl.appendChild(exitBtn);
  }

  const cardEl = makeElement(doc, 'div', 'sm__card su-panel');
  menuEl.appendChild(cardEl);

  const brandEl = makeElement(doc, 'div', 'sm__brand');
  const brandLogoEl = makeElement(doc, 'img', 'sm__brand-logo');
  brandLogoEl.setAttribute('src', logoUrl);
  brandLogoEl.setAttribute('alt', brandName);
  brandLogoEl.setAttribute('draggable', 'false');
  if (logoUrl) brandEl.appendChild(brandLogoEl);
  brandEl.appendChild(makeElement(doc, 'span', 'sm__brand-name', brandName));
  cardEl.appendChild(brandEl);

  const titleEl = makeElement(doc, 'h1', 'sm__title');
  titleEl.appendChild(makeElement(doc, 'span', 'sm__title-top', titleTop));
  const titleAccentEl = makeElement(doc, 'span', 'sm__title-accent', titleAccent);
  titleEl.appendChild(titleAccentEl);
  cardEl.appendChild(titleEl);

  cardEl.appendChild(makeElement(doc, 'p', 'sm__subtitle', subtitle));

  const liveEl = makeElement(doc, 'div', 'sm__live');
  liveEl.appendChild(makeElement(doc, 'label', 'sm__label', CONNECT_LABEL));
  const inputEl = makeElement(doc, 'input', 'sm__input');
  inputEl.setAttribute('type', 'text');
  inputEl.setAttribute('placeholder', '@tên TikTok');
  inputEl.setAttribute('autocomplete', 'off');
  inputEl.setAttribute('aria-label', 'Tên TikTok');
  const initialUsername = config.initialUsername == null ? '' : String(config.initialUsername);
  if (initialUsername) {
    inputEl.value = initialUsername;
    inputEl.setAttribute('value', initialUsername);
  }

  const connectBtn = makeElement(doc, 'button', 'sm__connect', CONNECT_LABEL);
  connectBtn.setAttribute('type', 'button');
  inputEl.disabled = !bridgeAvailable;
  connectBtn.disabled = !bridgeAvailable;
  liveEl.appendChild(inputEl);
  liveEl.appendChild(connectBtn);
  if (!bridgeAvailable) {
    inputEl.setAttribute('disabled', '');
    connectBtn.setAttribute('disabled', '');
    liveEl.appendChild(makeElement(doc, 'div', 'sm__hint', DISABLED_NOTE));
  }
  cardEl.appendChild(liveEl);

  const errorEl = makeElement(doc, 'div', 'sm__error');
  errorEl.setAttribute('aria-live', 'polite');
  cardEl.appendChild(errorEl);

  const playBtn = makeElement(doc, 'button', 'sm__play', PLAY_LABEL);
  playBtn.setAttribute('type', 'button');
  listen(playBtn, 'click', () => {
    if (typeof config.onStart === 'function') config.onStart({ mode: 'sim', username: '' });
  });
  cardEl.appendChild(playBtn);

  if (typeof config.onOpenSettings === 'function') {
    const settingsLabel = config.settingsLabel == null ? SETTINGS_LABEL : String(config.settingsLabel);
    const settingsBtn = makeElement(doc, 'button', 'sm__settings', settingsLabel);
    settingsBtn.setAttribute('type', 'button');
    listen(settingsBtn, 'click', () => config.onOpenSettings());
    cardEl.appendChild(settingsBtn);
  }

  cardEl.appendChild(makeElement(doc, 'p', 'sm__legal', LEGAL_NOTE));

  function handleConnect() {
    if (!bridgeAvailable) return;
    const username = normalizeUsername(inputEl.value);
    if (!USERNAME_PATTERN.test(username)) {
      errorEl.textContent = INVALID_USERNAME_ERROR;
      return;
    }
    errorEl.textContent = '';
    if (typeof config.onUsernameChange === 'function') config.onUsernameChange(username);
    if (typeof config.onStart === 'function') {
      config.onStart({ mode: 'tiktok', username });
    }
  }

  listen(connectBtn, 'click', handleConnect);
  listen(inputEl, 'keydown', (event) => {
    if (event && event.key === 'Enter') handleConnect();
  });

  root.appendChild(menuEl);

  let destroyed = false;
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    for (const entry of listeners) {
      if (entry.target && typeof entry.target.removeEventListener === 'function') {
        entry.target.removeEventListener(entry.type, entry.handler);
      }
    }
    listeners.length = 0;
    if (root && typeof root.removeChild === 'function' && menuEl.parentNode === root) {
      root.removeChild(menuEl);
    } else if (menuEl.parentNode && typeof menuEl.parentNode.removeChild === 'function') {
      menuEl.parentNode.removeChild(menuEl);
    } else if (typeof menuEl.remove === 'function') {
      menuEl.remove();
    }
  }

  function setError(message) {
    errorEl.textContent = message == null ? '' : String(message);
  }

  return { destroy, setError };
}
