import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHubSettings } from '../src/ui/hubSettings.js';

class FakeClassList {
  constructor() {
    this.tokens = new Set();
  }

  add(...names) {
    for (const name of names) this.tokens.add(name);
  }

  remove(...names) {
    for (const name of names) this.tokens.delete(name);
  }

  contains(name) {
    return this.tokens.has(name);
  }

  toggle(name, force) {
    if (force === undefined) {
      if (this.tokens.has(name)) {
        this.tokens.delete(name);
        return false;
      }
      this.tokens.add(name);
      return true;
    }
    if (force) this.tokens.add(name);
    else this.tokens.delete(name);
    return Boolean(force);
  }
}

function createEvent(type, init = {}) {
  return Object.assign({
    type,
    target: null,
    currentTarget: null,
    stopped: false,
    defaultPrevented: false,
    stopPropagation() {
      this.stopped = true;
    },
    preventDefault() {
      this.defaultPrevented = true;
    },
  }, init);
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName).toUpperCase();
    this.ownerDocument = ownerDocument;
    this.children = [];
    this.parentNode = null;
    this.classList = new FakeClassList();
    this.textContent = '';
    this.dataset = {};
    this.style = {};
    this.value = '';
    this.attributes = new Map();
    this.listeners = new Map();
  }

  get className() {
    return Array.from(this.classList.tokens).join(' ');
  }

  set className(value) {
    this.classList.tokens = new Set(String(value).split(/\s+/).filter(Boolean));
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  appendChild(child) {
    if (child.parentNode) child.remove();
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index !== -1) this.children.splice(index, 1);
    if (child.parentNode === this) child.parentNode = null;
    return child;
  }

  remove() {
    if (this.parentNode && typeof this.parentNode.removeChild === 'function') {
      this.parentNode.removeChild(this);
    } else {
      this.parentNode = null;
    }
  }

  replaceChildren(...nodes) {
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    for (const node of nodes) this.appendChild(node);
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  removeEventListener(type, listener) {
    const list = this.listeners.get(type);
    const index = list ? list.indexOf(listener) : -1;
    if (index !== -1) list.splice(index, 1);
  }

  focus() {
    if (this.ownerDocument) this.ownerDocument.activeElement = this;
  }

  dispatch(type, init = {}) {
    const event = createEvent(type, init);
    if (!event.target) event.target = this;
    let node = this;
    while (node) {
      event.currentTarget = node;
      const list = node.listeners ? node.listeners.get(type) : null;
      if (list) {
        for (const listener of [...list]) listener(event);
      }
      if (event.stopped) break;
      node = node.parentNode || null;
    }
    return event;
  }
}

class FakeDocument {
  constructor() {
    this.listeners = new Map();
    this.activeElement = null;
    this.body = new FakeElement('body', this);
    this.body.parentNode = this;
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }

  createElementNS(namespace, tagName) {
    return new FakeElement(tagName, this);
  }

  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(listener);
  }

  removeEventListener(type, listener) {
    const list = this.listeners.get(type);
    const index = list ? list.indexOf(listener) : -1;
    if (index !== -1) list.splice(index, 1);
  }

  dispatch(type, init = {}) {
    const event = createEvent(type, init);
    event.target = event.target || this;
    event.currentTarget = this;
    const list = this.listeners.get(type) || [];
    for (const listener of [...list]) listener(event);
    return event;
  }
}

function findAll(root, className) {
  const result = [];
  const visit = (node) => {
    if (node.classList && node.classList.contains(className)) result.push(node);
    for (const child of node.children || []) visit(child);
  };
  visit(root);
  return result;
}

function oneByClass(root, className) {
  const found = findAll(root, className);
  assert.equal(found.length, 1, `Expected one .${className}, got ${found.length}`);
  return found[0];
}

function setup(initial = { tiktokUsername: 'old_name' }, onSave) {
  const document = new FakeDocument();
  let current = { ...initial };
  const saved = [];
  const save = onSave || (async (next) => {
    saved.push(next);
    current = next;
  });
  const ui = createHubSettings(document.body, {
    getSettings: () => current,
    onSave: save,
    document,
  });
  return { document, root: document.body, ui, saved };
}

async function flush() {
  await Promise.resolve();
  await Promise.resolve();
}

async function run(name, fn) {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error);
    process.exit(1);
  }
}

await run('cấu trúc DOM và mở/đóng/toggle', () => {
  const { root, ui } = setup({ tiktokUsername: 'tiktoker.vn' });
  const backdrop = oneByClass(root, 'hs__backdrop');
  const panel = oneByClass(root, 'hs__panel');
  const input = oneByClass(root, 'hs__input');

  assert.equal(oneByClass(root, 'hs__title').textContent, 'Cài đặt chung');
  assert.equal(oneByClass(root, 'hs__x').textContent, '×');
  assert.equal(oneByClass(root, 'hs__hint').textContent,
    'Tên TikTok này được dùng sẵn khi bạn mở overlay và chọn kết nối LIVE. Không cần dấu @.');
  assert.equal(oneByClass(root, 'hs__label').textContent, 'Tên TikTok');
  assert.equal(input.getAttribute('type'), 'text');
  assert.equal(input.getAttribute('maxlength'), '24');
  assert.equal(input.getAttribute('placeholder'), '@tên TikTok');
  assert.equal(oneByClass(root, 'hs__error').getAttribute('aria-live'), 'polite');
  assert.equal(oneByClass(root, 'hs__save').textContent, 'Lưu');
  assert.equal(oneByClass(root, 'hs__cancel').textContent, 'Đóng');
  assert.equal(panel.getAttribute('role'), 'dialog');
  assert.equal(panel.getAttribute('aria-modal'), 'true');
  assert.equal(ui.isOpen(), false);
  assert.equal(backdrop.classList.contains('hs__backdrop--hidden'), true);

  ui.open();
  assert.equal(ui.isOpen(), true);
  assert.equal(backdrop.classList.contains('hs__backdrop--hidden'), false);
  assert.equal(input.value, 'tiktoker.vn');
  assert.equal(root.ownerDocument.activeElement, input);

  ui.close();
  assert.equal(ui.isOpen(), false);
  assert.equal(backdrop.classList.contains('hs__backdrop--hidden'), true);

  ui.toggle();
  assert.equal(ui.isOpen(), true);
  ui.toggle();
  assert.equal(ui.isOpen(), false);
});

await run('lưu hợp lệ gọi onSave và hiện Đã lưu', async () => {
  const { root, ui, saved } = setup({ tiktokUsername: 'old_name', lastGameId: 'team-battle' });
  const input = oneByClass(root, 'hs__input');
  const saveButton = oneByClass(root, 'hs__save');
  const status = oneByClass(root, 'hs__status');
  ui.open();

  input.value = '  new_user.1  ';
  input.dispatch('input');

  input.value = 'new_user.1';
  input.dispatch('input');
  assert.equal(saveButton.classList.contains('hs__save--dirty'), true);
  saveButton.dispatch('click');
  assert.deepEqual(saved, [{ tiktokUsername: 'new_user.1', lastGameId: 'team-battle' }]);
  await flush();
  assert.equal(status.textContent, 'Đã lưu');
  assert.equal(saveButton.classList.contains('hs__save--dirty'), false);

  input.value = 'new_user.2';
  input.dispatch('input');
  assert.equal(status.textContent, '');
  assert.equal(saveButton.classList.contains('hs__save--dirty'), true);
});

await run('tên sai không gọi onSave và hiện lỗi', () => {
  const { root, ui, saved } = setup({ tiktokUsername: 'old_name' });
  const input = oneByClass(root, 'hs__input');
  ui.open();
  input.value = 'bad name!';
  oneByClass(root, 'hs__save').dispatch('click');
  assert.equal(saved.length, 0);
  assert.equal(oneByClass(root, 'hs__error').textContent,
    'Tên TikTok chỉ gồm chữ, số, dấu chấm, gạch dưới (2-24 ký tự).');
});

await run('rỗng được phép lưu', async () => {
  const { root, ui, saved } = setup({ tiktokUsername: 'old_name' });
  const input = oneByClass(root, 'hs__input');
  ui.open();
  input.value = '   ';
  oneByClass(root, 'hs__save').dispatch('click');
  assert.deepEqual(saved, [{ tiktokUsername: '' }]);
  await flush();
  assert.equal(oneByClass(root, 'hs__status').textContent, 'Đã lưu');
});

await run('@abc được lưu thành abc', async () => {
  const { root, ui, saved } = setup({ tiktokUsername: 'old_name' });
  const input = oneByClass(root, 'hs__input');
  ui.open();
  input.value = '@abc';
  oneByClass(root, 'hs__save').dispatch('click');
  assert.deepEqual(saved, [{ tiktokUsername: 'abc' }]);
  await flush();
  assert.equal(input.value, 'abc');
});

await run('Enter trong ô nhập thực hiện lưu', async () => {
  const { root, ui, saved } = setup({ tiktokUsername: 'old_name' });
  const input = oneByClass(root, 'hs__input');
  ui.open();
  input.value = 'enter_user';
  const event = input.dispatch('keydown', { key: 'Enter' });
  assert.equal(event.stopped, true);
  assert.deepEqual(saved, [{ tiktokUsername: 'enter_user' }]);
  await flush();
  assert.equal(oneByClass(root, 'hs__status').textContent, 'Đã lưu');
});

await run('Esc đóng và phím trong panel không nổi bọt', () => {
  const { document, root, ui } = setup({ tiktokUsername: 'old_name' });
  const input = oneByClass(root, 'hs__input');
  let reachedDocument = 0;
  document.addEventListener('keydown', () => { reachedDocument += 1; });

  ui.open();
  input.dispatch('keydown', { key: 'a' });
  assert.equal(reachedDocument, 0);
  input.dispatch('keyup', { key: 'a' });
  input.dispatch('keypress', { key: 'a' });
  assert.equal(reachedDocument, 0);

  document.dispatch('keydown', { key: 'Escape' });
  assert.equal(ui.isOpen(), false);
  document.dispatch('keydown', { key: 'Escape' });
  assert.equal(ui.isOpen(), false);
});

await run('bấm ngoài panel thì đóng, bấm trong panel thì không', () => {
  const { root, ui } = setup({ tiktokUsername: 'old_name' });
  const backdrop = oneByClass(root, 'hs__backdrop');
  const panel = oneByClass(root, 'hs__panel');
  ui.open();
  panel.dispatch('click');
  assert.equal(ui.isOpen(), true);
  backdrop.dispatch('click');
  assert.equal(ui.isOpen(), false);
});

await run('lỗi onSave hiện thông báo', async () => {
  const { root, ui } = setup({ tiktokUsername: 'old_name' }, async () => {
    throw new Error('save failed');
  });
  const input = oneByClass(root, 'hs__input');
  ui.open();
  input.value = 'valid_name';
  oneByClass(root, 'hs__save').dispatch('click');
  await flush();
  assert.equal(oneByClass(root, 'hs__error').textContent, 'Không lưu được, thử lại.');
  assert.equal(oneByClass(root, 'hs__status').textContent, '');
});

await run('destroy gỡ phần tử và listener ở document', () => {
  const { document, root, ui } = setup({ tiktokUsername: 'old_name' });
  const backdrop = oneByClass(root, 'hs__backdrop');
  ui.open();
  ui.destroy();
  assert.equal(root.children.includes(backdrop), false);
  assert.equal(backdrop.parentNode, null);
  assert.equal(document.listeners.get('keydown').length, 0);
  assert.equal(ui.isOpen(), false);
});

await run('nguồn không dùng thuộc tính gán HTML thô', () => {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const source = readFileSync(path.join(rootDir, 'src/ui/hubSettings.js'), 'utf8');
  assert.equal(source.includes(['inner', 'HTML'].join('')), false);
});
