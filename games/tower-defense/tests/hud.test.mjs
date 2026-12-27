import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHud } from '../src/ui/hud.js';

class FakeClassList {
  constructor(owner) {
    this.owner = owner;
    this.tokens = new Set();
  }

  add(...names) {
    const doc = this.owner.ownerDocument;
    if (doc) doc.writes += 1;
    for (const name of names) this.tokens.add(String(name));
  }

  remove(...names) {
    const doc = this.owner.ownerDocument;
    if (doc) doc.writes += 1;
    for (const name of names) this.tokens.delete(String(name));
  }

  contains(name) {
    return this.tokens.has(String(name));
  }

  toggle(name, force) {
    const shouldAdd = force === undefined ? !this.contains(name) : Boolean(force);
    if (shouldAdd) this.add(name);
    else this.remove(name);
    return shouldAdd;
  }
}

function createEvent(type, init = {}) {
  return {
    type,
    target: null,
    currentTarget: null,
    stopped: false,
    preventDefault() {},
    stopPropagation() {
      this.stopped = true;
    },
    ...init,
  };
}

class FakeElement {
  constructor(tagName, ownerDocument) {
    this.tagName = String(tagName).toUpperCase();
    this.ownerDocument = ownerDocument || null;
    this.parentNode = null;
    this.children = [];
    this.classList = new FakeClassList(this);
    this._textContent = '';
    this.dataset = {};
    this.hidden = false;
    this._attributes = new Map();
    this._listeners = new Map();
    const doc = this.ownerDocument;
    const styleTarget = {};
    this.style = new Proxy(styleTarget, {
      set(target, property, value) {
        if (doc) doc.writes += 1;
        target[property] = value;
        return true;
      },
    });
  }

  get className() {
    return [...this.classList.tokens].join(' ');
  }

  set className(value) {
    if (this.ownerDocument) this.ownerDocument.writes += 1;
    this.classList.tokens = new Set(String(value == null ? '' : value).split(/\s+/).filter(Boolean));
  }

  get textContent() {
    return this._textContent;
  }

  set textContent(value) {
    if (this.ownerDocument) this.ownerDocument.writes += 1;
    this._textContent = String(value == null ? '' : value);
  }

  set innerHTML(_) {
    throw new Error('innerHTML không được dùng');
  }

  setAttribute(name, value) {
    if (this.ownerDocument) this.ownerDocument.writes += 1;
    const key = String(name).toLowerCase();
    if (key === 'class') {
      this.className = value;
      return;
    }
    this._attributes.set(key, String(value));
  }

  getAttribute(name) {
    const key = String(name).toLowerCase();
    if (key === 'class') return this.className || null;
    return this._attributes.has(key) ? this._attributes.get(key) : null;
  }

  appendChild(child) {
    if (this.ownerDocument) this.ownerDocument.writes += 1;
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child) {
    if (this.ownerDocument) this.ownerDocument.writes += 1;
    const index = this.children.indexOf(child);
    if (index === -1) throw new Error('Node không phải con của phần tử');
    this.children.splice(index, 1);
    child.parentNode = null;
    return child;
  }

  remove() {
    if (this.parentNode) this.parentNode.removeChild(this);
  }

  replaceChildren(...nodes) {
    if (this.ownerDocument) this.ownerDocument.writes += 1;
    for (const child of this.children) child.parentNode = null;
    this.children = [];
    for (const node of nodes) {
      node.parentNode = this;
      this.children.push(node);
    }
  }

  addEventListener(type, listener) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(listener);
  }

  removeEventListener(type, listener) {
    const listeners = this._listeners.get(type);
    if (listeners) listeners.delete(listener);
  }

  dispatch(type, event = {}) {
    const dispatched = createEvent(type, event);
    dispatched.target = this;
    let node = this;
    while (node) {
      dispatched.currentTarget = node;
      const listeners = node._listeners ? node._listeners.get(type) : null;
      if (listeners) {
        for (const listener of [...listeners]) listener(dispatched);
      }
      if (dispatched.stopped) break;
      node = node.parentNode || null;
    }
    return dispatched;
  }
}

class FakeDocument {
  constructor() {
    this.writes = 0;
    this.body = new FakeElement('body', this);
    this._listeners = new Map();
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }

  createElementNS(_namespace, tagName) {
    return new FakeElement(tagName, this);
  }

  addEventListener(type, listener) {
    if (!this._listeners.has(type)) this._listeners.set(type, new Set());
    this._listeners.get(type).add(listener);
  }

  removeEventListener(type, listener) {
    const listeners = this._listeners.get(type);
    if (listeners) listeners.delete(listener);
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
  assert.equal(found.length, 1, `phải có đúng một .${className}, đang có ${found.length}`);
  return found[0];
}

function setup(nowFn) {
  const doc = new FakeDocument();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const hud = createHud(root, { document: doc, ...(nowFn ? { now: nowFn } : {}) });
  return { doc, root, hud };
}

try {
  // 1) update: Đợt N, máu căn cứ, đồng hồ nghỉ và trạng thái ẩn khi đang đánh.
  {
    const { doc, root, hud } = setup();
    const state = {
      wave: 3,
      timer: 5.2,
      waveActive: false,
      baseHp: 14,
      baseMax: 20,
      leaderboard: [],
      best: 4,
    };
    hud.update(state);
    assert.equal(findOne(root, 'td__wave').textContent, 'Lượt 3');
    assert.equal(findOne(root, 'td__base-text').textContent, '14/20');
    assert.equal(findOne(root, 'td__base-fill').style.width, '70%');

    const timerEl = findOne(root, 'td__timer');
    assert.equal(timerEl.classList.contains('td__hidden'), false);
    assert.equal(timerEl.style.display, '');
    assert.equal(timerEl.hidden, false);
    assert.equal(timerEl.textContent, 'Nghỉ 6s');

    hud.update({ ...state, waveActive: true });
    assert.equal(timerEl.classList.contains('td__hidden'), true);
    assert.equal(timerEl.style.display, 'none');
    assert.equal(timerEl.hidden, true);

    hud.update({ ...state, waveActive: false, timer: 2 });
    assert.equal(timerEl.classList.contains('td__hidden'), false);
    assert.equal(timerEl.textContent, 'Nghỉ 2s');
    assert.equal(doc.body.parentNode, null);
  }

  // 2) Bảng xạ thủ tối đa 5 dòng; nickname gán bằng textContent, không tạo phần tử.
  {
    const { root, hud } = setup();
    const leaderboard = Array.from({ length: 7 }, (_, i) => ({
      name: i === 0 ? '<i>' : `Xạ thủ ${i + 1}`,
      kills: i + 1,
    }));
    hud.update({
      wave: 2,
      timer: 0,
      waveActive: true,
      baseHp: 18,
      baseMax: 20,
      leaderboard,
      best: 2,
    });
    const rows = findAll(root, 'td__board-row');
    assert.equal(rows.length, 5);
    const names = findAll(root, 'td__board-name');
    assert.equal(names.length, 5);
    assert.equal(names[0].textContent, '<i>');
    assert.equal(names[0].children.length, 0);
    assert.equal(findAll(root, 'td__board-kills')[0].textContent, '1');
    const medals = findAll(root, 'td__medal');
    assert.equal(medals.length, 5);
    for (let i = 0; i < medals.length; i += 1) {
      assert.equal(medals[i].textContent, String(i + 1));
      assert.equal(medals[i].classList.contains(`td__medal--${i + 1}`), i < 3);
      assert.equal(rows[i].children[0], medals[i], 'huy chương phải đứng đầu hàng');
    }
    let injectedTag = 0;
    walk(root, (node) => {
      if (node.tagName === 'I') injectedTag += 1;
    });
    assert.equal(injectedTag, 0, 'chuỗi <i> không được tạo thẻ HTML');
  }

  // 3) pushFeed giữ tối đa 6 dòng, bỏ dòng cũ nhất.
  {
    const { root, hud } = setup();
    for (let i = 1; i <= 8; i += 1) {
      hud.pushFeed({ text: `Dòng ${i}`, kind: 'info' });
    }
    const items = findAll(root, 'td__feed-item');
    assert.equal(items.length, 6);
    assert.equal(items[0].children[1].textContent, 'Dòng 3');
    assert.equal(items[5].children[1].textContent, 'Dòng 8');
    assert.equal(items.every((item) => item.children.length === 2), true);
  }

  // 3b) Icon feed theo kind: tower 🏹, boss 👑, còn lại 🎁; chữ vẫn gán bằng textContent.
  {
    const { root, hud } = setup();
    hud.pushFeed({ kind: 'tower', text: 'Đặt trụ cung' });
    hud.pushFeed({ kind: 'boss', name: 'Minh', text: '<i>x</i>' });
    hud.pushFeed({ kind: 'info', text: 'Thông tin' });
    hud.pushFeed({ kind: 'gift', text: 'Quà' });
    const items = findAll(root, 'td__feed-item');
    assert.equal(findOne(items[0], 'td__feed-icon').textContent, '🏹');
    assert.equal(findOne(items[1], 'td__feed-icon').textContent, '👑');
    assert.equal(findOne(items[2], 'td__feed-icon').textContent, '🎁');
    assert.equal(findOne(items[3], 'td__feed-icon').textContent, '🎁');
    assert.equal(items[0].children[1].textContent, 'Đặt trụ cung');
    assert.equal(items[1].children[1].textContent, '<i>x</i>');
    let injectedTag = 0;
    walk(root, (node) => {
      if (node.tagName === 'I') injectedTag += 1;
    });
    assert.equal(injectedTag, 0, 'chuỗi <i> trong feed không được tạo thẻ HTML');
  }

  // 4) Boss hiện ~3 giây theo đồng hồ tiêm, hướng dẫn mờ sau ~12 giây.
  {
    let clock = 1000;
    const { root, hud } = setup(() => clock);
    const state = {
      wave: 1,
      timer: 6,
      waveActive: false,
      baseHp: 20,
      baseMax: 20,
      leaderboard: [],
      best: 0,
    };
    hud.pushFeed({ kind: 'boss', name: 'Minh', text: 'Minh gọi Boss!' });
    const bossEl = findOne(root, 'td__boss');
    assert.equal(bossEl.classList.contains('td__hidden'), false);
    assert.equal(bossEl.textContent, 'NHÂN VẬT LỚN của Minh!');

    clock += 2999;
    hud.update(state);
    assert.equal(bossEl.classList.contains('td__hidden'), false, 'boss vẫn hiện trước 3 giây');

    clock += 1;
    hud.update(state);
    assert.equal(bossEl.classList.contains('td__hidden'), true, 'boss ẩn sau 3 giây');
    assert.equal(bossEl.style.display, 'none');

    const helpEl = findOne(root, 'td__help');
    assert.equal(helpEl.textContent, 'Bình luận: cung · pháo · băng để đặt trụ. Thả tim để trụ bắn nhanh. Quà để nâng cấp, đóng băng, gọi nhân vật lớn!');
    assert.equal(helpEl.classList.contains('td__hidden'), false);
    clock = 13000;
    hud.update(state);
    assert.equal(helpEl.classList.contains('td__hidden'), true);
  }

  // 4b) Banner hiện đúng lớp theo kind, tự ẩn sau 2.4 giây cộng dồn dt; banner mới thay cũ.
  {
    const { root, hud } = setup(() => 1000);
    const state = {
      wave: 1,
      timer: 0,
      waveActive: true,
      baseHp: 20,
      baseMax: 20,
      leaderboard: [],
      best: 1,
    };
    hud.banner('Bắt đầu Đợt 1');
    let bannerEl = findOne(root, 'td__banner');
    assert.equal(bannerEl.textContent, 'Bắt đầu Đợt 1');
    assert.equal(bannerEl.classList.contains('td__banner--wave'), true);
    assert.equal(bannerEl.classList.contains('td__hidden'), false);
    assert.equal(bannerEl.style.display, '');

    hud.update(state, 1.2);
    assert.equal(bannerEl.classList.contains('td__hidden'), false);
    hud.update(state, 1.19);
    assert.equal(bannerEl.classList.contains('td__hidden'), false, 'banner vẫn hiện trước 2.4 giây');
    hud.update(state, 0.01);
    assert.equal(bannerEl.classList.contains('td__hidden'), true, 'banner ẩn sau 2.4 giây cộng dồn');
    assert.equal(bannerEl.style.display, 'none');

    hud.banner('<i>BOSS</i> xuất hiện!', 'boss');
    bannerEl = findOne(root, 'td__banner');
    assert.equal(bannerEl.textContent, '<i>BOSS</i> xuất hiện!');
    assert.equal(bannerEl.classList.contains('td__banner--boss'), true);
    assert.equal(bannerEl.classList.contains('td__banner--wave'), false);
    assert.equal(bannerEl.classList.contains('td__hidden'), false);
    let injectedTag = 0;
    walk(root, (node) => {
      if (node.tagName === 'I') injectedTag += 1;
    });
    assert.equal(injectedTag, 0, 'chuỗi <i> trong banner không được tạo thẻ HTML');

    const previousBanner = bannerEl;
    hud.banner('Căn cứ thất thủ', 'over');
    bannerEl = findOne(root, 'td__banner');
    assert.equal(bannerEl.classList.contains('td__banner--over'), true);
    assert.equal(bannerEl.classList.contains('td__banner--boss'), false, 'banner mới thay banner cũ');
    assert.equal(bannerEl.textContent, 'Căn cứ thất thủ');
    assert.equal(previousBanner.parentNode, null, 'banner cũ phải bị thay khỏi DOM');
  }

  // 4c) Thanh máu căn cứ bật is-low khi hp/max < 30%.
  {
    const { root, hud } = setup();
    const baseEl = findOne(root, 'td__base');
    assert.equal(baseEl.classList.contains('td__hp'), true);
    const state = {
      wave: 1,
      timer: 0,
      waveActive: true,
      baseHp: 6,
      baseMax: 20,
      leaderboard: [],
      best: 1,
    };
    hud.update(state, 0);
    assert.equal(baseEl.classList.contains('is-low'), false, 'đúng 30% chưa bật is-low');
    hud.update({ ...state, baseHp: 5 }, 0);
    assert.equal(baseEl.classList.contains('is-low'), true, 'dưới 30% phải bật is-low');
    hud.update({ ...state, baseHp: 6 }, 0);
    assert.equal(baseEl.classList.contains('is-low'), false, 'hồi lên 30% phải tắt is-low');
    hud.update({ ...state, baseHp: 0, baseMax: 0 }, 0);
    assert.equal(baseEl.classList.contains('is-low'), false, 'max = 0 không bật is-low');
  }

  // 5) showOver/hideOver.
  {
    const { root, hud } = setup(() => 0);
    const overEl = findOne(root, 'td__over');
    assert.equal(overEl.classList.contains('td__hidden'), true);
    hud.showOver({ wave: 6, best: 9 });
    assert.equal(overEl.classList.contains('td__hidden'), false);
    assert.equal(
      findOne(root, 'td__over-text').textContent,
      'Kết thúc lượt 6 — Mốc cao nhất: 9',
    );
    hud.hideOver();
    assert.equal(overEl.classList.contains('td__hidden'), true);
    assert.equal(overEl.style.display, 'none');
  }

  // 6) Không ghi lại DOM khi state không đổi.
  {
    const { doc, hud } = setup(() => 500);
    const state = {
      wave: 4,
      timer: 3,
      waveActive: false,
      baseHp: 12,
      baseMax: 20,
      leaderboard: [
        { name: 'An', kills: 7 },
        { name: 'Bình', kills: 3 },
      ],
      best: 5,
    };
    hud.update(state);
    doc.writes = 0;
    hud.update({ ...state, leaderboard: state.leaderboard.map((row) => ({ ...row })) });
    assert.equal(doc.writes, 0, 'state tương đương không được ghi DOM lần nữa');
  }

  // 7) CSS có đủ mọi lớp td__ mà hud.js dùng; không dùng innerHTML.
  {
    const js = readFileSync(new URL('../src/ui/hud.js', import.meta.url), 'utf8');
    const css = readFileSync(new URL('../src/ui/hud.css', import.meta.url), 'utf8');
    assert.equal(js.includes('innerHTML'), false);
    assert.equal(js.includes('insertAdjacentHTML'), false);
    const classes = [...new Set(js.match(/td__[a-zA-Z0-9_-]+/g) || [])];
    assert.ok(classes.length >= 18);
    for (const className of classes) {
      assert.ok(
        new RegExp(`\\.${className}(?![a-zA-Z0-9_-])`).test(css),
        `hud.css thiếu lớp .${className}`,
      );
    }
    for (const required of ['td__top', 'td__base', 'td__board', 'td__help', 'td__feed', 'td__boss', 'td__over']) {
      assert.equal(classes.includes(required), true, `hud.js phải dùng .${required}`);
    }
    assert.equal(css.includes('linear-gradient'), true);
    assert.equal(css.includes('pointer-events: none'), true);
  }

  // 8) destroy gỡ sạch DOM do HUD thêm.
  {
    const { root, hud } = setup(() => 0);
    hud.banner('X', 'boss');
    assert.ok(root.children.length > 0);
    hud.destroy();
    assert.equal(root.children.length, 0);
    assert.equal(root.classList.contains('td'), false);
  }

  console.log('PASS hud.test.mjs');
} catch (error) {
  console.error(error);
  process.exit(1);
}
