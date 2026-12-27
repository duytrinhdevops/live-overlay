import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMenu, validateTikTokUsername } from '../src/ui/menu.js';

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
  constructor(defaultView = null) {
    this.defaultView = defaultView;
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

function createFakeRoot(win = null) {
  const doc = new FakeDocument(win);
  const root = doc.createElement('div');
  return { doc, root };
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

function findInput(root) {
  return findOne(root, 'sm__input');
}

function assertValid(input, expectedUsername) {
  const result = validateTikTokUsername(input);
  assert.equal(result.ok, true, `phải hợp lệ: ${JSON.stringify(input)}`);
  assert.equal(result.username, expectedUsername);
  assert.equal(result.error, undefined);
  return result;
}

function assertInvalid(input, expectedUsername, label) {
  const result = validateTikTokUsername(input);
  assert.equal(result.ok, false, `${label}: phải không hợp lệ`);
  assert.equal(result.username, expectedUsername, `${label}: username đã chuẩn hoá`);
  assert.equal(typeof result.error, 'string', `${label}: phải có thông báo lỗi`);
  assert.ok(result.error.length > 0, `${label}: thông báo lỗi không được rỗng`);
  return result;
}

try {
  assert.equal(typeof createMenu, 'function');
  assert.equal(typeof validateTikTokUsername, 'function');

  // 1-6) Các ca hợp lệ: thường, có @, có khoảng trắng, biên ngắn nhất, biên dài nhất.
  assertValid('player_01', 'player_01');
  assertValid('  @user.name  ', 'user.name');
  assertValid('@ab', 'ab');
  assertValid('a'.repeat(24), 'a'.repeat(24));
  assertValid('@' + 'z'.repeat(24), 'z'.repeat(24));
  assertValid('0_1.2', '0_1.2');

  // 7-9) Quá ngắn, quá dài.
  assertInvalid('a', 'a', 'quá ngắn');
  assertInvalid('  @a  ', 'a', 'quá ngắn sau khi bỏ @ và khoảng trắng');
  assertInvalid('@' + 'a'.repeat(25), 'a'.repeat(25), 'quá dài');

  // 10-14) Ký tự lạ, tiếng Việt có dấu, khoảng trắng giữa, gạch nối.
  assertInvalid('<script>', '<script>', 'ký tự lạ');
  assertInvalid('người_dùng', 'người_dùng', 'tiếng Việt có dấu');
  assertInvalid('user name', 'user name', 'khoảng trắng ở giữa');
  assertInvalid('user-name', 'user-name', 'dấu gạch nối');
  assertInvalid('a@b', 'a@b', 'ký tự @ ở giữa');

  // 15-17) Rỗng, chỉ khoảng trắng, chỉ @.
  assertInvalid('', '', 'rỗng');
  assertInvalid('   ', '', 'chỉ khoảng trắng');
  assertInvalid('@@', '', 'chỉ có @');

  // 18-19) Đầu vào không phải chuỗi.
  assertInvalid(null, '', 'null');
  assertInvalid(undefined, '', 'undefined');

  // 20) menu.js không được gán HTML thô và dùng menu dùng chung sm__.
  const menuSource = readFileSync(new URL('../src/ui/menu.js', import.meta.url), 'utf8');
  assert.ok(!menuSource.includes('innerHTML'), 'menu.js không được dùng innerHTML');
  assert.ok(menuSource.includes('createStartMenu'), 'menu.js phải dùng createStartMenu');
  assert.ok(menuSource.includes('../../../_shared/startMenu.js'), 'menu.js phải import startMenu chung');
  assert.ok(menuSource.includes('onOpenGiftSettings'), 'menu.js phải có nút mở cài đặt quà tặng');
  assert.ok(menuSource.includes('onOpenSettings'), 'menu.js phải map onOpenSettings');
  assert.ok(menuSource.includes('Cài đặt quà tặng'), 'menu.js phải có nhãn Cài đặt quà tặng');
  assert.ok(menuSource.includes('SÂN KHẤU'), 'menu.js phải có tiêu đề ĐẠI CHIẾN');
  assert.ok(menuSource.includes('PHE 3D'), 'menu.js phải có dòng nhấn PHE 3D');
  assert.ok(!menuSource.includes('menu__'), 'menu.js không được còn lớp menu__ cũ');
  assert.ok(!menuSource.includes('buildCrownSvg'), 'menu.js không được còn mã vương miện');

  // 21) Menu dùng lớp sm__*, brand, tiêu đề và nút chơi mô phỏng.
  {
    const { root } = createFakeRoot({ localStorage: null });
    const starts = [];
    const menu = createMenu(root, {
      bridgeAvailable: true,
      onStart(value) {
        starts.push(value);
      },
    });
    assert.deepEqual(Object.keys(menu), ['destroy']);
    const smEl = findOne(root, 'sm');
    const cardEl = findOne(smEl, 'sm__card');
    assert.ok(cardEl.classList.contains('su-panel'), '.sm__card phải có lớp su-panel');
    const brandEl = findOne(cardEl, 'sm__brand');
    assert.equal(findOne(brandEl, 'sm__brand-name').textContent, 'Live Overlay');
    const titleEl = findOne(cardEl, 'sm__title');
    assert.equal(findOne(titleEl, 'sm__title-top').textContent, 'SÂN KHẤU');
    assert.equal(findOne(titleEl, 'sm__title-accent').textContent, 'PHE 3D');
    assert.equal(findOne(cardEl, 'sm__subtitle').textContent, 'Hiệu ứng & widget overlay cho TikTok LIVE — miễn phí, chạy offline');
    const playBtn = findOne(cardEl, 'sm__play');
    assert.equal(playBtn.textContent, '▶ Chạy thử (mô phỏng bằng bàn phím)');
    playBtn.dispatch('click');
    assert.deepEqual(starts, [{ mode: 'sim', username: '' }]);
    assert.equal(findOne(cardEl, 'sm__legal').textContent, LEGAL_NOTE);
    menu.destroy();
    assert.equal(root.children.length, 0);
  }

  // 22) bridgeAvailable:true bật kết nối dù không có win.teamBattle; mặc định theo win.teamBattle.
  {
    const { root } = createFakeRoot({ localStorage: null });
    const menu = createMenu(root, { bridgeAvailable: true });
    const connectBtn = findOne(root, 'sm__connect');
    const inputEl = findInput(root);
    assert.equal(connectBtn.disabled, false);
    assert.equal(inputEl.disabled, false);
    assert.equal(findAll(root, 'sm__hint').length, 0);
    menu.destroy();

    const defaultRoot = createFakeRoot({ teamBattle: {}, localStorage: null });
    const defaultMenu = createMenu(defaultRoot.root, {});
    assert.equal(findOne(defaultRoot.root, 'sm__connect').disabled, false);
    assert.equal(findInput(defaultRoot.root).disabled, false);
    defaultMenu.destroy();
  }

  // 23) bridgeAvailable:false khoá kết nối dù win.teamBattle tồn tại; thiếu bridge cũng khoá.
  {
    const rootData = createFakeRoot({ teamBattle: {}, localStorage: null });
    const menu = createMenu(rootData.root, { bridgeAvailable: false });
    const connectBtn = findOne(rootData.root, 'sm__connect');
    const inputEl = findInput(rootData.root);
    assert.equal(connectBtn.disabled, true);
    assert.equal(inputEl.disabled, true);
    assert.equal(findOne(rootData.root, 'sm__hint').textContent, DISABLED_NOTE);
    assert.equal(findOne(rootData.root, 'sm__live').children.at(-1), findOne(rootData.root, 'sm__hint'));
    menu.destroy();

    const noBridgeData = createFakeRoot({ localStorage: null });
    const noBridgeMenu = createMenu(noBridgeData.root, {});
    assert.equal(findOne(noBridgeData.root, 'sm__connect').disabled, true);
    assert.equal(findInput(noBridgeData.root).disabled, true);
    noBridgeMenu.destroy();
  }

  // 24) initialUsername được điền thay cho localStorage; thiếu initialUsername thì đọc tên đã lưu.
  {
    const { root } = createFakeRoot({
      localStorage: {
        getItem() {
          return 'saved_user';
        },
      },
    });
    const menu = createMenu(root, { bridgeAvailable: true, initialUsername: 'hub_user' });
    assert.equal(findInput(root).value, 'hub_user');
    menu.destroy();

    const fallback = createFakeRoot({
      localStorage: {
        getItem(key) {
          return key === 'tb.username' ? 'saved_user' : null;
        },
      },
    });
    const fallbackMenu = createMenu(fallback.root, { bridgeAvailable: true });
    assert.equal(findInput(fallback.root).value, 'saved_user');
    fallbackMenu.destroy();
  }

  // 25) onUsernameChange lưu tên, gọi một lần với tên đã chuẩn hoá; sai báo lỗi; Enter kết nối.
  {
    const writes = [];
    const changes = [];
    const starts = [];
    const { root } = createFakeRoot({
      localStorage: {
        getItem() {
          return '';
        },
        setItem(key, value) {
          writes.push([key, value]);
        },
      },
    });
    const menu = createMenu(root, {
      bridgeAvailable: true,
      onUsernameChange(username) {
        changes.push(username);
      },
      onStart(value) {
        starts.push(value);
      },
    });
    const inputEl = findInput(root);
    const connectBtn = findOne(root, 'sm__connect');
    const errorEl = findOne(root, 'sm__error');
    inputEl.value = 'user name';
    connectBtn.dispatch('click');
    assert.equal(errorEl.textContent, INVALID_USERNAME_ERROR);
    assert.deepEqual(changes, []);
    assert.deepEqual(starts, []);
    assert.deepEqual(writes, []);

    inputEl.value = '  @user.name  ';
    connectBtn.dispatch('click');
    assert.equal(errorEl.textContent, '');
    assert.deepEqual(writes, [['tb.username', 'user.name']]);
    assert.deepEqual(changes, ['user.name']);
    assert.deepEqual(starts, [{ mode: 'tiktok', username: 'user.name' }]);

    inputEl.value = 'enter.user';
    inputEl.dispatch('keydown', { key: 'Enter' });
    assert.deepEqual(changes, ['user.name', 'enter.user']);
    assert.deepEqual(starts.at(-1), { mode: 'tiktok', username: 'enter.user' });
    menu.destroy();
  }

  // 26) Nút cài đặt quà tặng mang nhãn chung và gọi onOpenGiftSettings.
  {
    const { root } = createFakeRoot({ localStorage: null });
    let opened = 0;
    const menu = createMenu(root, {
      bridgeAvailable: true,
      onOpenGiftSettings() {
        opened += 1;
      },
    });
    const cardEl = findOne(root, 'sm__card');
    const settingsBtn = findOne(cardEl, 'sm__settings');
    assert.equal(settingsBtn.tagName, 'BUTTON');
    assert.equal(settingsBtn.getAttribute('type'), 'button');
    assert.equal(settingsBtn.textContent, '⚙ Cài đặt quà tặng');
    settingsBtn.dispatch('click');
    assert.equal(opened, 1);
    menu.destroy();

    const noSettings = createFakeRoot({ localStorage: null });
    const noSettingsMenu = createMenu(noSettings.root, { bridgeAvailable: true });
    assert.equal(findAll(noSettings.root, 'sm__settings').length, 0);
    noSettingsMenu.destroy();
  }

  // 27) onExit tạo nút .sm__exit trên menuEl và bấm thì gọi onExit.
  {
    const { root } = createFakeRoot({ localStorage: null });
    let exits = 0;
    const menu = createMenu(root, {
      bridgeAvailable: true,
      onExit() {
        exits += 1;
      },
    });
    const exitBtn = findOne(root, 'sm__exit');
    const menuEl = findOne(root, 'sm');
    const cardEl = findOne(root, 'sm__card');
    assert.equal(exitBtn.tagName, 'BUTTON');
    assert.equal(exitBtn.getAttribute('type'), 'button');
    assert.equal(exitBtn.textContent, EXIT_LABEL);
    assert.equal(exitBtn.parentNode, menuEl);
    assert.equal(findAll(cardEl, 'sm__exit').length, 0);
    exitBtn.dispatch('click');
    assert.equal(exits, 1);
    menu.destroy();
  }

  // 28) Không truyền onExit thì không tạo nút .sm__exit.
  {
    const { root } = createFakeRoot({ localStorage: null });
    const menu = createMenu(root, { bridgeAvailable: true });
    assert.equal(findAll(root, 'sm__exit').length, 0);
    menu.destroy();
  }

  // 29) destroy gỡ DOM, listener và không gọi lại callback.
  {
    const { root } = createFakeRoot({ localStorage: null });
    let calls = 0;
    const menu = createMenu(root, {
      bridgeAvailable: true,
      onStart() {
        calls += 1;
      },
      onOpenGiftSettings() {
        calls += 1;
      },
      onExit() {
        calls += 1;
      },
      onUsernameChange() {
        calls += 1;
      },
    });
    const playBtn = findOne(root, 'sm__play');
    const settingsBtn = findOne(root, 'sm__settings');
    const exitBtn = findOne(root, 'sm__exit');
    const connectBtn = findOne(root, 'sm__connect');
    const inputEl = findInput(root);
    const nodes = [];
    walk(root, (node) => nodes.push(node));
    menu.destroy();
    assert.equal(root.children.length, 0);
    for (const node of nodes) {
      assert.equal(node.listenerCount(), 0, `còn listener ở .${node.className}`);
    }
    playBtn.dispatch('click');
    settingsBtn.dispatch('click');
    connectBtn.dispatch('click');
    inputEl.dispatch('keydown', { key: 'Enter' });
    exitBtn.dispatch('click');
    assert.equal(calls, 0);
    menu.destroy();
  }

  // 30) Giữ các nhánh lỗi đầu vào của createMenu.
  {
    assert.throws(() => createMenu(null), /createMenu cần phần tử gốc/);
    assert.throws(() => createMenu({ ownerDocument: null }), /createMenu cần document/);
  }
  console.log('PASS tests/menu.test.mjs');
} catch (error) {
  console.error('FAIL tests/menu.test.mjs');
  console.error(error);
  process.exit(1);
}
