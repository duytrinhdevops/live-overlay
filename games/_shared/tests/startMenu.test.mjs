import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStartMenu } from '../startMenu.js';

const PLAY_LABEL = '▶ Chạy thử (mô phỏng bằng bàn phím)';
const CONNECT_LABEL = 'Kết nối TikTok LIVE';
const EXIT_LABEL = '← Live Overlay';
const DISABLED_NOTE = 'Chỉ có trong bản cài đặt';
const INVALID_USERNAME_ERROR = 'Tên TikTok chỉ gồm chữ, số, dấu chấm, gạch dưới (2-24 ký tự).';
const LEGAL_NOTE = 'Kết nối TikTok cần mạng và dùng dịch vụ ký của bên thứ ba. Không liên kết với TikTok. Không thu thập dữ liệu của bạn.';

class FakeElement {
  constructor(tagName, ownerDocument = null) {
    this.tagName = String(tagName || 'div').toUpperCase();
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.children = [];
    this._classes = new Set();
    this._attributes = new Map();
    this._listeners = new Map();
    this.textContent = '';
    this.dataset = {};
    this.style = {};
    this.value = '';
    this.disabled = false;
    const element = this;
    this.classList = {
      add(...names) {
        for (const name of names) element._classes.add(String(name));
      },
      remove(...names) {
        for (const name of names) element._classes.delete(String(name));
      },
      contains(name) {
        return element._classes.has(String(name));
      },
      toggle(name, force) {
        const shouldAdd = force === undefined ? !this.contains(name) : Boolean(force);
        if (shouldAdd) this.add(name);
        else this.remove(name);
        return shouldAdd;
      },
    };
  }

  get className() {
    return [...this._classes].join(' ');
  }

  set className(value) {
    this._classes = new Set(String(value == null ? '' : value).split(/\s+/).filter(Boolean));
  }

  setAttribute(name, value) {
    const key = String(name).toLowerCase();
    const text = String(value);
    if (key === 'class') {
      this.className = text;
      return;
    }
    this._attributes.set(key, text);
    if (key === 'disabled') this.disabled = true;
    if (key === 'value') this.value = text;
  }

  getAttribute(name) {
    const key = String(name).toLowerCase();
    if (key === 'class') return this.className || null;
    return this._attributes.has(key) ? this._attributes.get(key) : null;
  }

  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index === -1) throw new Error('Node is not a child');
    this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    for (const node of nodes) this.appendChild(node);
  }

  addEventListener(type, callback) {
    if (typeof callback !== 'function') return;
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(callback);
  }

  removeEventListener(type, callback) {
    const listeners = this._listeners.get(type);
    if (listeners) listeners.delete(callback);
  }

  dispatch(type, event = {}) {
    const dispatched = {
      type,
      target: this,
      currentTarget: this,
      preventDefault() {},
      stopPropagation() {},
      ...event,
    };
    const listeners = this._listeners.get(type);
    if (listeners) {
      for (const callback of [...listeners]) callback(dispatched);
    }
    return dispatched;
  }

  listenerCount() {
    let total = 0;
    for (const listeners of this._listeners.values()) total += listeners.size;
    return total;
  }
}

class FakeDocument {
  constructor() {
    this.body = new FakeElement('body', this);
    this._listeners = new Map();
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }

  createElementNS(_namespace, tagName) {
    return new FakeElement(tagName, this);
  }

  addEventListener(type, callback) {
    if (typeof callback !== 'function') return;
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(callback);
  }

  removeEventListener(type, callback) {
    const listeners = this._listeners.get(type);
    if (listeners) listeners.delete(callback);
  }
}

function walk(node, visit) {
  if (!node) return;
  visit(node);
  for (const child of node.children || []) walk(child, visit);
}

function findAll(root, className) {
  const found = [];
  walk(root, (node) => {
    if (node.classList && node.classList.contains(className)) found.push(node);
  });
  return found;
}

function findOne(root, className) {
  const found = findAll(root, className);
  assert.equal(found.length, 1, `phải có đúng một .${className}`);
  return found[0];
}

try {
  assert.equal(typeof createStartMenu, 'function');

  // 1) Cấu trúc DOM, nhãn, placeholder, logo, không màu accent inline và initialUsername.
  const doc = new FakeDocument();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const events = [];
  const menu = createStartMenu(root, {
    document: doc,
    titleTop: 'CHƠI',
    titleAccent: 'MENU',
    subtitle: 'Phụ đề thử nghiệm',
    accent: '#ff00aa',
    brand: { name: 'Live Overlay', logoUrl: 'file:///brand-logo.png' },
    bridgeAvailable: true,
    initialUsername: 'khoi.tao',
    onUsernameChange(username) {
      events.push({ type: 'change', username });
    },
    onStart(payload) {
      events.push({ type: 'start', payload });
    },
    onExit() {
      events.push({ type: 'exit' });
    },
  });

  assert.equal(root.children.length, 1);
  const sm = findOne(root, 'sm');
  assert.equal(sm.parentNode, root);
  assert.equal(findAll(sm, 'sm__hint').length, 0);

  const exitBtn = findOne(sm, 'sm__exit');
  assert.equal(exitBtn.tagName, 'BUTTON');
  assert.equal(exitBtn.getAttribute('type'), 'button');
  assert.equal(exitBtn.textContent, EXIT_LABEL);
  assert.equal(exitBtn.parentNode, sm);

  const cardEl = findOne(sm, 'sm__card');
  assert.ok(cardEl.classList.contains('su-panel'), '.sm__card phải có lớp su-panel');
  assert.equal(cardEl.parentNode, sm);
  assert.deepEqual(sm.children, [exitBtn, cardEl], '.sm phải có exit rồi card là con trực tiếp');

  const brandEl = findOne(cardEl, 'sm__brand');
  assert.equal(brandEl.parentNode, cardEl);
  const logoEl = findOne(brandEl, 'sm__brand-logo');
  assert.equal(logoEl.tagName, 'IMG');
  assert.equal(logoEl.getAttribute('src'), 'file:///brand-logo.png');
  assert.equal(logoEl.parentNode, brandEl);
  assert.equal(findOne(brandEl, 'sm__brand-name').textContent, 'Live Overlay');

  const titleEl = findOne(cardEl, 'sm__title');
  assert.equal(titleEl.parentNode, cardEl);
  const titleTopEl = findOne(titleEl, 'sm__title-top');
  const titleAccentEl = findOne(titleEl, 'sm__title-accent');
  assert.equal(titleTopEl.textContent, 'CHƠI');
  assert.equal(titleAccentEl.textContent, 'MENU');
  assert.equal(titleAccentEl.style.color, undefined, 'accent không được đặt màu inline');
  const subtitleEl = findOne(cardEl, 'sm__subtitle');
  assert.equal(subtitleEl.parentNode, cardEl);
  assert.equal(subtitleEl.textContent, 'Phụ đề thử nghiệm');

  const liveEl = findOne(cardEl, 'sm__live');
  assert.equal(liveEl.parentNode, cardEl);
  const labelEl = findOne(liveEl, 'sm__label');
  assert.equal(labelEl.tagName, 'LABEL');
  assert.equal(labelEl.textContent, CONNECT_LABEL);
  assert.equal(labelEl.parentNode, liveEl);

  const inputEl = findOne(liveEl, 'sm__input');
  const connectBtn = findOne(liveEl, 'sm__connect');
  assert.equal(liveEl.children[0], labelEl, '.sm__label phải đứng đầu .sm__live');
  assert.equal(liveEl.children[1], inputEl);
  assert.equal(liveEl.children[2], connectBtn);
  assert.equal(inputEl.tagName, 'INPUT');
  assert.equal(inputEl.getAttribute('placeholder'), '@tên TikTok');
  assert.equal(inputEl.parentNode, liveEl);
  assert.equal(inputEl.value, 'khoi.tao');
  assert.equal(inputEl.disabled, false);
  assert.equal(connectBtn.tagName, 'BUTTON');
  assert.equal(connectBtn.textContent, CONNECT_LABEL);
  assert.equal(connectBtn.parentNode, liveEl);
  assert.equal(connectBtn.disabled, false);

  const errorEl = findOne(cardEl, 'sm__error');
  assert.equal(errorEl.parentNode, cardEl);
  assert.ok(errorEl.getAttribute('aria-live'), '.sm__error phải có aria-live');

  const playBtn = findOne(cardEl, 'sm__play');
  assert.equal(playBtn.tagName, 'BUTTON');
  assert.equal(playBtn.textContent, PLAY_LABEL);
  assert.equal(playBtn.parentNode, cardEl);
  assert.equal(findAll(cardEl, 'sm__settings').length, 0, 'không có onOpenSettings thì không tạo .sm__settings');

  const legalEl = findOne(cardEl, 'sm__legal');
  assert.equal(legalEl.textContent, LEGAL_NOTE);
  assert.equal(legalEl.parentNode, cardEl);
  assert.deepEqual(
    cardEl.children.map((child) => child.className),
    ['sm__brand', 'sm__title', 'sm__subtitle', 'sm__live', 'sm__error', 'sm__play', 'sm__legal'],
  );

  // 2) setError ghi đúng textContent.
  menu.setError('Lỗi tùy chỉnh');
  assert.equal(errorEl.textContent, 'Lỗi tùy chỉnh');
  menu.setError('');
  assert.equal(errorEl.textContent, '');

  // 3) Chơi thử gọi onStart với chế độ mô phỏng.
  playBtn.dispatch('click');
  assert.deepEqual(events, [{ type: 'start', payload: { mode: 'sim', username: '' } }]);
  assert.equal(findAll(root, 'sm__exit').length, 1);
  exitBtn.dispatch('click');
  assert.deepEqual(events[1], { type: 'exit' });

  // 4) Tên sai không gọi callback và hiện đúng thông báo.
  events.length = 0;
  for (const bad of ['a', 'có dấu', 'a'.repeat(25)]) {
    inputEl.value = bad;
    connectBtn.dispatch('click');
    assert.equal(events.length, 0, `tên sai ${JSON.stringify(bad)} không được kết nối`);
    assert.equal(errorEl.textContent, INVALID_USERNAME_ERROR);
  }

  // 5) Tên hợp lệ bỏ @, gọi onUsernameChange rồi onStart theo đúng thứ tự.
  inputEl.value = '@duy.test';
  connectBtn.dispatch('click');
  assert.equal(errorEl.textContent, '');
  assert.deepEqual(events, [
    { type: 'change', username: 'duy.test' },
    { type: 'start', payload: { mode: 'tiktok', username: 'duy.test' } },
  ]);

  // 6) Enter trong ô nhập cũng kết nối.
  events.length = 0;
  inputEl.value = 'enter.user';
  inputEl.dispatch('keydown', { key: 'a' });
  assert.equal(events.length, 0);
  inputEl.dispatch('keydown', { key: 'Enter' });
  assert.deepEqual(events, [
    { type: 'change', username: 'enter.user' },
    { type: 'start', payload: { mode: 'tiktok', username: 'enter.user' } },
  ]);

  // 7) destroy gỡ phần tử gốc và listener của mọi phần tử.
  const menuNodes = [];
  walk(sm, (node) => menuNodes.push(node));
  menu.destroy();
  assert.equal(root.children.length, 0);
  for (const node of menuNodes) assert.equal(node.listenerCount(), 0, `còn listener ở .${node.className}`);
  events.length = 0;
  playBtn.dispatch('click');
  connectBtn.dispatch('click');
  inputEl.dispatch('keydown', { key: 'Enter' });
  exitBtn.dispatch('click');
  assert.equal(events.length, 0);
  menu.destroy();

  // 8) bridgeAvailable=false khoá ô/nút và có dòng hướng dẫn.
  const docOff = new FakeDocument();
  const rootOff = docOff.createElement('div');
  let offCalls = 0;
  const menuOff = createStartMenu(rootOff, {
    document: docOff,
    bridgeAvailable: false,
    brand: { name: 'Live Overlay', logoUrl: 'logo.png' },
    onUsernameChange() {
      offCalls += 1;
    },
    onStart() {
      offCalls += 1;
    },
  });
  const inputOff = findOne(rootOff, 'sm__input');
  const connectOff = findOne(rootOff, 'sm__connect');
  const liveOff = findOne(rootOff, 'sm__live');
  const hintOff = findOne(rootOff, 'sm__hint');
  assert.equal(inputOff.disabled, true);
  assert.equal(connectOff.disabled, true);
  assert.equal(hintOff.parentNode, liveOff);
  assert.equal(hintOff.textContent, DISABLED_NOTE);
  assert.equal(liveOff.children[liveOff.children.length - 1], hintOff, '.sm__hint phải sau nút kết nối');
  inputOff.value = 'duy.test';
  connectOff.dispatch('click');
  inputOff.dispatch('keydown', { key: 'Enter' });
  assert.equal(offCalls, 0);
  menuOff.destroy();

  // 9) Không có onExit thì không tạo nút .sm__exit.
  const docNoExit = new FakeDocument();
  const rootNoExit = docNoExit.createElement('div');
  const menuNoExit = createStartMenu(rootNoExit, {
    document: docNoExit,
    bridgeAvailable: true,
    brand: { name: 'Live Overlay', logoUrl: 'logo.png' },
  });
  assert.equal(findAll(rootNoExit, 'sm__exit').length, 0);
  const smNoExit = findOne(rootNoExit, 'sm');
  const cardNoExit = findOne(smNoExit, 'sm__card');
  assert.deepEqual(smNoExit.children, [cardNoExit], 'không có onExit thì .sm chỉ còn .sm__card');
  menuNoExit.destroy();
  assert.equal(rootNoExit.children.length, 0);

  // 10) Chỉ tạo .sm__settings khi onOpenSettings là hàm, bấm gọi callback.
  const docSettings = new FakeDocument();
  const rootSettings = docSettings.createElement('div');
  let settingsCalls = 0;
  const menuSettings = createStartMenu(rootSettings, {
    document: docSettings,
    bridgeAvailable: true,
    brand: { name: 'Live Overlay', logoUrl: 'logo.png' },
    onOpenSettings() {
      settingsCalls += 1;
    },
  });
  const settingsCard = findOne(rootSettings, 'sm__card');
  const settingsBtn = findOne(settingsCard, 'sm__settings');
  assert.equal(settingsBtn.tagName, 'BUTTON');
  assert.equal(settingsBtn.getAttribute('type'), 'button');
  assert.equal(settingsBtn.textContent, '⚙ Cài đặt overlay');
  assert.equal(settingsBtn.parentNode, settingsCard);
  const settingsClasses = settingsCard.children.map((child) => child.className);
  assert.equal(settingsClasses.indexOf('sm__settings'), settingsClasses.indexOf('sm__play') + 1);
  assert.equal(settingsClasses.indexOf('sm__settings') + 1, settingsClasses.indexOf('sm__legal'));
  const settingsNodes = [];
  walk(settingsCard, (node) => settingsNodes.push(node));
  settingsBtn.dispatch('click');
  assert.equal(settingsCalls, 1);
  menuSettings.destroy();
  for (const node of settingsNodes) assert.equal(node.listenerCount(), 0, `còn listener ở .${node.className}`);
  settingsBtn.dispatch('click');
  assert.equal(settingsCalls, 1);

  const docCustomSettings = new FakeDocument();
  const rootCustomSettings = docCustomSettings.createElement('div');
  const menuCustomSettings = createStartMenu(rootCustomSettings, {
    document: docCustomSettings,
    bridgeAvailable: true,
    brand: { name: 'Live Overlay', logoUrl: 'logo.png' },
    settingsLabel: 'Cấu hình riêng',
    onOpenSettings() {},
  });
  assert.equal(findOne(rootCustomSettings, 'sm__settings').textContent, 'Cấu hình riêng');
  menuCustomSettings.destroy();

  const docBadSettings = new FakeDocument();
  const rootBadSettings = docBadSettings.createElement('div');
  const menuBadSettings = createStartMenu(rootBadSettings, {
    document: docBadSettings,
    bridgeAvailable: true,
    brand: { name: 'Live Overlay', logoUrl: 'logo.png' },
    onOpenSettings: 'không phải hàm',
  });
  assert.equal(findAll(rootBadSettings, 'sm__settings').length, 0);
  menuBadSettings.destroy();

  // 11) Không dùng innerHTML trong mã nguồn.
  const source = readFileSync(new URL('../startMenu.js', import.meta.url), 'utf8');
  assert.ok(!source.includes('innerHTML'), 'startMenu.js không được dùng innerHTML');

  console.log('PASS games/_shared/tests/startMenu.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/tests/startMenu.test.mjs');
  console.error(error);
  process.exit(1);
}
