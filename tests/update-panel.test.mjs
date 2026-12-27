import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createUpdatePanel } from '../src/ui/updatePanel.js';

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
    this.attributes = new Map();
    this.listeners = new Map();
    this.disabled = false;
    this.type = '';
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
}

const IDLE = Object.freeze({ state: 'idle', current: '1.0.0', version: '', percent: 0, error: '' });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function findAll(root, className) {
  const result = [];
  const visit = (node) => {
    if (node.classList && node.classList.contains(className)) result.push(node);
    for (const child of node.children || []) visit(child);
  };
  visit(root);
  return result;
}

function byClass(root, className) {
  const found = findAll(root, className);
  assert.equal(found.length, 1, `Cần đúng một .${className}`);
  return found[0];
}

function makeApi(options = {}) {
  const calls = [];
  const initial = options.initial || { ...IDLE };
  let statusHandler = null;
  let unsubscribeCalls = 0;

  return {
    calls,
    get unsubscribed() {
      return unsubscribeCalls;
    },
    emit(status) {
      if (statusHandler) statusHandler(status);
    },
    api: {
      state() {
        calls.push('state');
        if (options.state) return options.state();
        return Promise.resolve({ ...initial });
      },
      check() {
        calls.push('check');
        if (options.check) return options.check();
        return Promise.resolve({ ...initial, state: 'checking' });
      },
      download() {
        calls.push('download');
        if (options.download) return options.download();
        return Promise.resolve({ ...initial, state: 'downloading' });
      },
      install() {
        calls.push('install');
        if (options.install) return options.install();
        return Promise.resolve({ ...initial, state: 'ready' });
      },
      onStatus(callback) {
        calls.push('onStatus');
        statusHandler = callback;
        return () => {
          unsubscribeCalls += 1;
        };
      },
    },
  };
}

function setup(api, doc = new FakeDocument()) {
  const parent = doc.createElement('div');
  doc.body.appendChild(parent);
  const panel = createUpdatePanel(parent, { api, document: doc });
  return { doc, parent, panel, root: parent.children[0] };
}

async function run(name, fn) {
  try {
    await fn();
  } catch (error) {
    console.error(`update-panel.test.mjs FAIL: ${name}`);
    console.error(error);
    process.exit(1);
  }
}

await run('api hoặc parent thiếu thì không tạo DOM và destroy rỗng', () => {
  const doc = new FakeDocument();
  let called = 0;
  const api = {
    state() {
      called += 1;
    },
    onStatus() {
      called += 1;
      return () => {};
    },
  };

  createUpdatePanel(null, { api, document: doc }).destroy();
  assert.equal(called, 0);
  assert.equal(doc.body.children.length, 0);

  const parent = doc.createElement('div');
  doc.body.appendChild(parent);
  createUpdatePanel(parent, { api: null, document: doc }).destroy();
  assert.equal(parent.children.length, 0);

  createUpdatePanel(parent, { document: doc }).destroy();
  assert.equal(parent.children.length, 0);
  assert.equal(called, 0);
});

await run('tạo đúng cấu trúc và đăng ký onStatus trước state', async () => {
  const harness = makeApi();
  const { parent } = setup(harness.api);
  assert.deepEqual(harness.calls.slice(0, 2), ['onStatus', 'state']);

  await flush();
  const root = parent.children[0];
  const text = byClass(root, 'up__text');
  const bar = byClass(root, 'up__bar');
  const fill = byClass(root, 'up__fill');
  const btn = byClass(root, 'up__btn');

  assert.equal(root.tagName, 'DIV');
  assert.equal(root.classList.contains('up'), true);
  assert.equal(root.children.length, 3);
  assert.equal(root.children[0], text);
  assert.equal(root.children[1], bar);
  assert.equal(root.children[2], btn);
  assert.equal(bar.children.length, 1);
  assert.equal(bar.children[0], fill);
  assert.equal(btn.type, 'button');
  assert.equal(btn.getAttribute('type'), 'button');

  assert.equal(text.textContent, '');
  assert.equal(btn.textContent, 'Kiểm tra cập nhật');
  assert.equal(btn.disabled, false);
  assert.equal(root.classList.contains('up--hidden'), false);
  assert.equal(root.classList.contains('up--attention'), false);
  assert.equal(bar.classList.contains('up__bar--on'), false);
});

await run('mọi trạng thái vẽ đúng chữ, lớp và tiến độ', async () => {
  const harness = makeApi();
  const { parent } = setup(harness.api);
  await flush();
  const root = parent.children[0];
  const text = byClass(root, 'up__text');
  const bar = byClass(root, 'up__bar');
  const fill = byClass(root, 'up__fill');
  const btn = byClass(root, 'up__btn');

  harness.emit({ state: 'disabled', current: '1.0.0', version: '', percent: 0, error: '' });
  assert.equal(root.classList.contains('up--hidden'), true);
  assert.equal(root.classList.contains('up--attention'), false);
  assert.equal(bar.classList.contains('up__bar--on'), false);

  harness.emit({ state: 'none', current: '1.0.0', version: '', percent: 0, error: '' });
  assert.equal(root.classList.contains('up--hidden'), false);
  assert.equal(text.textContent, 'Đang dùng bản mới nhất');
  assert.equal(btn.textContent, 'Kiểm tra cập nhật');
  assert.equal(btn.disabled, false);

  harness.emit({ state: 'checking', current: '1.0.0', version: '', percent: 0, error: '' });
  assert.equal(text.textContent, 'Đang kiểm tra…');
  assert.equal(btn.disabled, true);
  assert.equal(root.classList.contains('up--attention'), false);
  assert.equal(bar.classList.contains('up__bar--on'), false);

  harness.emit({ state: 'available', current: '1.0.0', version: '2.4.0', percent: 0, error: '' });
  assert.equal(text.textContent, 'Đã có bản 2.4.0');
  assert.equal(btn.textContent, 'Cập nhật');
  assert.equal(btn.disabled, false);
  assert.equal(root.classList.contains('up--attention'), true);
  assert.equal(bar.classList.contains('up__bar--on'), false);

  harness.emit({ state: 'downloading', current: '1.0.0', version: '2.4.0', percent: 37, error: '' });
  assert.equal(text.textContent, 'Đang tải 37%');
  assert.equal(fill.style.width, '37%');
  assert.equal(bar.classList.contains('up__bar--on'), true);
  assert.equal(root.classList.contains('up--attention'), false);
  assert.equal(btn.disabled, true);

  harness.emit({ state: 'downloading', current: '1.0.0', version: '2.4.0', percent: 100, error: '' });
  assert.equal(text.textContent, 'Đang tải 100%');
  assert.equal(fill.style.width, '100%');

  harness.emit({ state: 'ready', current: '1.0.0', version: '2.4.0', percent: 100, error: '' });
  assert.equal(text.textContent, 'Bản 2.4.0 đã tải xong');
  assert.equal(btn.textContent, 'Khởi động lại để cài');
  assert.equal(btn.disabled, false);
  assert.equal(root.classList.contains('up--attention'), true);
  assert.equal(bar.classList.contains('up__bar--on'), false);
  assert.equal(fill.style.width, '0%');

  harness.emit({ state: 'error', current: '1.0.0', version: '', percent: 0, error: 'Mất kết nối' });
  assert.equal(text.textContent, 'Mất kết nối');
  assert.equal(btn.textContent, 'Thử lại');
  assert.equal(btn.disabled, false);
  assert.equal(root.classList.contains('up--attention'), false);
});

await run('nút bấm gọi đúng api theo trạng thái', async () => {
  const harness = makeApi();
  const { parent } = setup(harness.api);
  await flush();
  const root = parent.children[0];
  const btn = byClass(root, 'up__btn');
  const count = (name) => harness.calls.filter((item) => item === name).length;

  btn.dispatch('click');
  assert.equal(count('check'), 1);

  harness.emit({ state: 'none', current: '1.0.0', version: '', percent: 0, error: '' });
  btn.dispatch('click');
  assert.equal(count('check'), 2);

  harness.emit({ state: 'available', current: '1.0.0', version: '2.0.0', percent: 0, error: '' });
  btn.dispatch('click');
  assert.equal(count('download'), 1);

  harness.emit({ state: 'ready', current: '1.0.0', version: '2.0.0', percent: 100, error: '' });
  btn.dispatch('click');
  assert.equal(count('install'), 1);

  harness.emit({ state: 'error', current: '1.0.0', version: '', percent: 0, error: 'Lỗi' });
  btn.dispatch('click');
  assert.equal(count('check'), 3);

  harness.emit({ state: 'checking', current: '1.0.0', version: '', percent: 0, error: '' });
  assert.equal(btn.disabled, true);
  btn.dispatch('click');
  assert.equal(count('check'), 3);

  harness.emit({ state: 'downloading', current: '1.0.0', version: '2.0.0', percent: 10, error: '' });
  assert.equal(btn.disabled, true);
  btn.dispatch('click');
  assert.equal(count('download'), 1);
});

await run('api reject không ném lỗi ra ngoài', async () => {
  let checkRejected = 0;
  let downloadThrew = 0;
  const harness = makeApi({
    check: () => {
      checkRejected += 1;
      return Promise.reject(new Error('kiểm tra lỗi'));
    },
    download: () => {
      downloadThrew += 1;
      throw new Error('tải lỗi');
    },
  });
  const { parent } = setup(harness.api);
  await flush();
  const btn = byClass(parent.children[0], 'up__btn');

  assert.doesNotThrow(() => btn.dispatch('click'));
  await flush();
  assert.equal(checkRejected, 1);

  harness.emit({ state: 'available', current: '1.0.0', version: '3.0.0', percent: 0, error: '' });
  assert.doesNotThrow(() => btn.dispatch('click'));
  await flush();
  assert.equal(downloadThrew, 1);
});

await run('status đến trong lúc chờ state không bị ghi đè', async () => {
  let resolveInitial;
  const harness = makeApi({
    state: () => new Promise((resolve) => {
      resolveInitial = resolve;
    }),
  });
  const { root } = setup(harness.api);
  const text = byClass(root, 'up__text');

  harness.emit({ state: 'available', current: '1.0.0', version: '9.9.9', percent: 0, error: '' });
  assert.equal(text.textContent, 'Đã có bản 9.9.9');

  resolveInitial({ ...IDLE });
  await flush();
  assert.equal(text.textContent, 'Đã có bản 9.9.9');
  assert.equal(root.classList.contains('up--attention'), true);
});

await run('destroy gỡ khối, listener, đăng ký và không vẽ tiếp', async () => {
  const harness = makeApi();
  const { parent, panel, root } = setup(harness.api);
  await flush();
  const text = byClass(root, 'up__text');
  const btn = byClass(root, 'up__btn');
  assert.equal(btn.listeners.get('click').length, 1);

  harness.emit({ state: 'available', current: '1.0.0', version: '4.0.0', percent: 0, error: '' });
  const before = text.textContent;
  panel.destroy();

  assert.equal(harness.unsubscribed, 1);
  assert.equal(parent.children.includes(root), false);
  assert.equal(root.parentNode, null);
  assert.equal(btn.listeners.get('click').length, 0);

  harness.emit({ state: 'ready', current: '1.0.0', version: '4.0.0', percent: 100, error: '' });
  assert.equal(text.textContent, before);

  panel.destroy();
  assert.equal(harness.unsubscribed, 1);
});

await run('state trả về sau destroy không vẽ lại', async () => {
  let resolveInitial;
  const harness = makeApi({
    state: () => new Promise((resolve) => {
      resolveInitial = resolve;
    }),
  });
  const { parent, panel, root } = setup(harness.api);
  const text = byClass(root, 'up__text');
  panel.destroy();
  resolveInitial({ state: 'none', current: '1.0.0', version: '', percent: 0, error: '' });
  await flush();
  assert.equal(text.textContent, '');
  assert.equal(parent.children.length, 0);
});

await run('CSS đủ lớp, ẩn đúng và không tải tài nguyên ngoài', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, '..');
  const js = readFileSync(path.join(repoRoot, 'src/ui/updatePanel.js'), 'utf8');
  const css = readFileSync(path.join(repoRoot, 'src/ui/updatePanel.css'), 'utf8');
  const classes = [
    '.up',
    '.up--hidden',
    '.up--attention',
    '.up__text',
    '.up__bar',
    '.up__bar--on',
    '.up__fill',
    '.up__btn',
  ];

  for (const className of classes) {
    assert.ok(css.includes(className), `Thiếu CSS cho ${className}`);
  }
  assert.match(css, /\.up--hidden\s*\{[^}]*display:\s*none/s);
  assert.match(css, /\.up__btn\s*\{[^}]*width:\s*100%/s);
  assert.match(css, /\.up\s*\{[^}]*max-width:\s*200px/s);
  assert.match(css, /\.up--attention\s*\{[^}]*border-color/s);
  assert.equal(css.includes('@import'), false);
  assert.equal(css.includes('url(http'), false);
  assert.equal(/import\s+['"][^'"]+\.css['"]/.test(js), false);
  assert.equal(js.includes(['inner', 'HTML'].join('')), false);
});

console.log('update-panel.test.mjs: PASS');
