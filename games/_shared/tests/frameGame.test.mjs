import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFrameGame } from '../frameGame.js';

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
    this.contentWindow = null;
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
  }

  getAttribute(name) {
    const key = String(name).toLowerCase();
    if (key === 'class') return this.className || null;
    return this._attributes.has(key) ? this._attributes.get(key) : null;
  }

  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    child.ownerDocument = this.ownerDocument;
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
    const dispatched = { type, target: this, ...event };
    const listeners = this._listeners.get(type);
    if (listeners) {
      for (const callback of [...listeners]) callback(dispatched);
    }
    return dispatched;
  }

  listenerCount(type) {
    if (type === undefined) {
      let total = 0;
      for (const listeners of this._listeners.values()) total += listeners.size;
      return total;
    }
    const listeners = this._listeners.get(type);
    return listeners ? listeners.size : 0;
  }
}

class FakeDocument {
  constructor() {
    this.body = new FakeElement('body', this);
    this.defaultView = new FakeElement('window', this);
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

  listenerCount(type) {
    if (type === undefined) {
      let total = 0;
      for (const listeners of this._listeners.values()) total += listeners.size;
      return total;
    }
    const listeners = this._listeners.get(type);
    return listeners ? listeners.size : 0;
  }
}

function walk(node, visit) {
  if (!node) return;
  visit(node);
  for (const child of node.children || []) walk(child, visit);
}

function collect(node, predicate) {
  const found = [];
  walk(node, (entry) => {
    if (predicate(entry)) found.push(entry);
  });
  return found;
}

function byClass(root, className) {
  return collect(root, (entry) => entry.classList.contains(className))[0] || null;
}

function byTag(root, tagName) {
  const expected = String(tagName).toUpperCase();
  return collect(root, (entry) => entry.tagName === expected)[0] || null;
}

function createContext(exit) {
  return {
    brand: { name: 'Live Overlay', logoUrl: 'logo.png' },
    bridge: null,
    settings: {
      getUsername: () => '',
      setUsername() {},
    },
    exit,
  };
}

function createHarness(options, exit) {
  const doc = new FakeDocument();
  const host = doc.createElement('div');
  doc.body.appendChild(host);
  const handle = createFrameGame(host, createContext(exit), options);
  return { doc, host, handle, win: doc.defaultView };
}

try {
  const menu = {
    titleTop: 'THỬ',
    titleAccent: 'GAME',
    subtitle: 'Kiểm tra khung game',
  };

  // 1) Có settingsSrc thì menu có nút cài đặt; không có thì không tạo nút.
  {
    let exitCalls = 0;
    const { doc, host, handle } = createHarness(
      { src: './game.html', settingsSrc: './settings.html', actions: [], menu },
      () => { exitCalls += 1; },
    );
    const settingsBtn = byClass(host, 'sm__settings');
    assert.ok(settingsBtn, 'phải có nút cài đặt khi có settingsSrc');
    assert.equal(settingsBtn.textContent, '⚙ Cài đặt overlay');
    assert.equal(exitCalls, 0);
    handle.destroy();
    assert.equal(host.children.length, 0);
    assert.equal(doc.listenerCount(), 0);
  }

  {
    const { host, handle } = createHarness(
      { src: './game.html', actions: [], menu },
      () => {},
    );
    assert.equal(byClass(host, 'sm__settings'), null, 'không có settingsSrc thì không có nút cài đặt');
    handle.destroy();
  }

  // 2) Bấm nút cài đặt mở overlay từ menu; nút đóng có lớp setup chung.
  {
    let exitCalls = 0;
    const { doc, host, handle, win } = createHarness(
      { src: './game.html', settingsSrc: './settings.html', actions: [], menu },
      () => { exitCalls += 1; },
    );
    const settingsBtn = byClass(host, 'sm__settings');
    settingsBtn.dispatch('click');

    const overlay = byClass(host, 'fg-overlay');
    assert.ok(overlay, 'bấm cài đặt phải mở overlay ngay từ menu');
    assert.equal(overlay.parentNode, host);
    const closeBtn = byClass(overlay, 'fg-close');
    assert.ok(closeBtn);
    assert.ok(closeBtn.classList.contains('su-btn'));
    assert.ok(closeBtn.classList.contains('su-btn--sm'));
    const settingsFrame = byTag(overlay, 'iframe');
    assert.ok(settingsFrame);
    assert.equal(settingsFrame.className, 'fg-frame');
    assert.equal(settingsFrame.src, './settings.html');
    settingsFrame.contentWindow = { focus() {} };

    closeBtn.dispatch('click');
    assert.equal(byClass(host, 'fg-overlay'), null, 'nút đóng phải gỡ overlay');
    assert.equal(exitCalls, 0);
    assert.ok(byClass(host, 'sm__settings'), 'đóng overlay phải trở lại menu');

    // Esc đóng overlay trước và không thoát game.
    settingsBtn.dispatch('click');
    assert.ok(byClass(host, 'fg-overlay'));
    win.dispatch('keydown', { key: 'Escape' });
    assert.equal(byClass(host, 'fg-overlay'), null, 'Esc phải đóng overlay');
    assert.equal(exitCalls, 0, 'Esc đóng overlay không được thoát');
    assert.ok(byClass(host, 'sm__settings'));

    // Destroy khi đang mở overlay từ menu phải dọn sạch.
    settingsBtn.dispatch('click');
    assert.ok(byClass(host, 'fg-overlay'));
    handle.destroy();
    assert.equal(host.children.length, 0);
    assert.equal(host.classList.contains('fg-host'), false);
    assert.equal(win.listenerCount('keydown'), 0);
    assert.equal(win.listenerCount('message'), 0);
    assert.equal(doc.listenerCount(), 0);
    assert.equal(settingsBtn.listenerCount('click'), 0);
    win.dispatch('keydown', { key: 'Escape' });
    assert.equal(exitCalls, 0);
  }

  // 3) Chỉ nhận message từ khung game/khung overlay do mình tạo; vào trận đóng overlay.
  {
    let exitCalls = 0;
    const { doc, host, handle, win } = createHarness(
      { src: './game.html', settingsSrc: './settings.html', actions: [], menu },
      () => { exitCalls += 1; },
    );
    const playBtn = byClass(host, 'sm__play');
    playBtn.dispatch('click');
    const gameFrame = byTag(host, 'iframe');
    assert.ok(gameFrame, 'bấm chơi phải tạo iframe game');
    assert.equal(gameFrame.src, './game.html');
    gameFrame.contentWindow = { focus() {} };

    const outsider = {};
    win.dispatch('message', { source: outsider, data: { dt: 'open-settings' } });
    assert.equal(byClass(host, 'fg-overlay'), null, 'khung lạ không được mở overlay');
    win.dispatch('message', { source: null, data: { dt: 'open-settings' } });
    assert.equal(byClass(host, 'fg-overlay'), null);

    win.dispatch('message', { source: gameFrame.contentWindow, data: { dt: 'open-settings' } });
    const overlay = byClass(host, 'fg-overlay');
    assert.ok(overlay, 'khung game hợp lệ được mở overlay');
    const overlayFrame = byTag(overlay, 'iframe');
    overlayFrame.contentWindow = { focus() {} };

    win.dispatch('message', { source: outsider, data: { dt: 'escape' } });
    assert.ok(byClass(host, 'fg-overlay'), 'khung lạ không được đóng overlay');
    win.dispatch('message', { source: overlayFrame.contentWindow, data: { dt: 'escape' } });
    assert.equal(byClass(host, 'fg-overlay'), null, 'khung overlay hợp lệ được đóng overlay');
    assert.equal(byTag(host, 'iframe'), gameFrame, 'đóng overlay không được dừng trận');

    // Esc khi không có overlay dừng trận và quay lại menu, không thoát.
    win.dispatch('keydown', { key: 'Escape' });
    assert.equal(exitCalls, 0);
    assert.ok(byClass(host, 'sm__settings'), 'quay lại menu sau khi dừng trận');

    // Vào trận khi overlay đang mở từ menu phải đóng overlay trước.
    byClass(host, 'sm__settings').dispatch('click');
    assert.ok(byClass(host, 'fg-overlay'));
    byClass(host, 'sm__play').dispatch('click');
    assert.equal(byClass(host, 'fg-overlay'), null, 'vào trận phải đóng overlay');
    const nextGameFrame = byTag(host, 'iframe');
    assert.ok(nextGameFrame);
    nextGameFrame.contentWindow = { focus() {} };

    // Destroy khi đang chơi và mở overlay phải dọn sạch listener, iframe, panel.
    win.dispatch('message', { source: nextGameFrame.contentWindow, data: { dt: 'open-settings' } });
    assert.ok(byClass(host, 'fg-overlay'));
    handle.destroy();
    assert.equal(host.children.length, 0);
    assert.equal(host.classList.contains('fg-host'), false);
    assert.equal(win.listenerCount('keydown'), 0);
    assert.equal(win.listenerCount('message'), 0);
    assert.equal(doc.listenerCount(), 0, 'destroy phải gỡ listener bàn phím của nguồn mô phỏng');
  }

  // 4) Nền overlay theo giao diện setup chung.
  {
    const css = readFileSync(new URL('../frameGame.css', import.meta.url), 'utf8');
    assert.match(css, /\.fg-overlay\s*\{[^}]*background:\s*#0c0e14/i);
  }

  console.log('PASS games/_shared/tests/frameGame.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/tests/frameGame.test.mjs');
  console.error(error);
  process.exit(1);
}
