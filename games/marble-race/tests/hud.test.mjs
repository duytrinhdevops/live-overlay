import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { RACE } from '../src/config.js';
import { createHud } from '../src/ui/hud.js';

let textWrites = 0;

class FakeElement {
  constructor(tagName, ownerDocument = null) {
    this.tagName = String(tagName || 'div').toUpperCase();
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.children = [];
    this._classes = new Set();
    this._attributes = new Map();
    this._listeners = new Map();
    this._textContent = '';
    this.dataset = {};
    this.style = {};
    this.hidden = false;
    this.width = 0;
    this.height = 0;
    this._context = null;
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
        const shouldAdd = force === undefined ? !element.classList.contains(name) : Boolean(force);
        if (shouldAdd) element.classList.add(name);
        else element.classList.remove(name);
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

  get textContent() {
    return this._textContent;
  }

  set textContent(value) {
    textWrites += 1;
    this._textContent = String(value == null ? '' : value);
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

  getContext() {
    return this._context;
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

function descendantText(node) {
  let text = node.textContent || '';
  for (const child of node.children || []) text += descendantText(child);
  return text;
}

function makeContext() {
  const calls = { clearRect: 0, stroke: 0, arc: 0, fill: 0 };
  return {
    calls,
    clearRect() { calls.clearRect += 1; },
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() { calls.stroke += 1; },
    stroke() {},
    arc() { calls.arc += 1; },
    fill() { calls.fill += 1; },
    closePath() {},
  };
}

try {
  assert.equal(typeof createHud, 'function', 'createHud phải được export');

  const doc = new FakeDocument();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const hud = createHud(root, { document: doc });
  assert.equal(root.children.length, 1, 'HUD phải có một khối gốc');
  assert.ok(root.classList && root.children[0].classList.contains('mr'));
  assert.equal(typeof hud.flash, 'function', 'hud.flash phải được export');

  const joinEl = findOne(root, 'mr__join');
  const countEl = findOne(root, 'mr__count');
  const countdownEl = findOne(root, 'mr__countdown');
  const bannerEl = findOne(root, 'mr__banner');
  const resultEl = findOne(root, 'mr__result');
  const winsEl = findOne(root, 'mr__wins');
  const timerEl = findOne(root, 'mr__timer');
  assert.equal(joinEl.hidden, true, 'mr__join ẩn ngoài sảnh chờ');
  assert.equal(countEl.hidden, true, 'mr__count ẩn ngoài đếm ngược');
  assert.equal(countdownEl.hidden, true, 'mr__countdown ẩn ban đầu');
  assert.equal(countdownEl.textContent, '');
  assert.equal(bannerEl.hidden, true, 'mr__banner ẩn ban đầu');
  assert.equal(resultEl.hidden, true, 'mr__result ẩn ban đầu');
  assert.equal(winsEl.hidden, true, 'mr__wins ẩn ngoài sảnh chờ');
  assert.equal(joinEl.textContent, 'Bình luận bất kỳ để vào đường lăn!');

  // 1) Sảnh chờ: top, bảng top 8, nhật ký, quảng bá, bảng vô địch.
  const standings = [];
  for (let i = 0; i < 12; i += 1) {
    standings.push({
      rank: i + 1,
      nickname: i === 0 ? '<b>Người</b> Đầu' : `Bi ${i + 1}`,
      colorIndex: i % 10,
      s: 600 - i * 30,
      finished: i === 0,
      finishTime: i === 0 ? 10 : -1,
    });
  }
  const wins = [];
  for (let i = 0; i < 7; i += 1) {
    wins.push({ userId: `u${i}`, nickname: i === 0 ? '<i>Vua</i> Đua' : `Vô địch ${i + 1}`, wins: 9 - i });
  }

  const canvasEl = findOne(root, 'mr__progress');
  canvasEl._context = null;
  hud.update({ phase: 'lobby', timer: 25.2, round: 2, count: 5, standings, wins });

  assert.equal(findOne(root, 'mr__phase').textContent, 'Sảnh chờ');
  assert.equal(findOne(root, 'mr__timer').textContent, '00:26');
  assert.equal(findOne(root, 'mr__round').textContent, 'Vòng 2');
  assert.equal(findOne(root, 'mr__players').textContent, '5 người xem');

  const boardEl = findOne(root, 'mr__board');
  assert.equal(boardEl.children.length, 8, 'Bảng xếp hạng tối đa 8 dòng');
  assert.equal(findAll(boardEl, 'mr__board-row').length, 8);
  const boardRows = findAll(boardEl, 'mr__board-row');
  const firstRow = boardRows[0];
  assert.equal(findOne(firstRow, 'mr__name').textContent, '<b>Người</b> Đầu');
  assert.equal(findOne(firstRow, 'mr__pct').textContent, '100%');
  assert.equal(findOne(firstRow, 'mr__rank').textContent, '1');
  assert.ok(findOne(firstRow, 'mr__medal').classList.contains('mr__medal--1'));
  assert.equal(findOne(firstRow, 'mr__crown').tagName, 'SPAN');
  assert.ok(findOne(boardRows[1], 'mr__medal').classList.contains('mr__medal--2'));
  assert.ok(findOne(boardRows[2], 'mr__medal').classList.contains('mr__medal--3'));
  const fourthMedal = findOne(boardRows[3], 'mr__medal');
  assert.equal(fourthMedal.textContent, '4');
  assert.ok(!fourthMedal.classList.contains('mr__medal--1'));
  assert.ok(!fourthMedal.classList.contains('mr__medal--2'));
  assert.ok(!fourthMedal.classList.contains('mr__medal--3'));
  assert.equal(findAll(boardRows[3], 'mr__crown').length, 0);
  boardRows.forEach((row, index) => {
    assert.equal(findOne(row, 'mr__medal').textContent, String(index + 1));
  });
  assert.ok(findOne(firstRow, 'mr__dot').style.backgroundColor, 'Chấm màu phải có màu nền');
  walk(boardEl, (node) => {
    assert.notEqual(node.tagName, 'B', 'Tên có thẻ HTML không được tạo phần tử');
    assert.notEqual(node.tagName, 'I', 'Tên có thẻ HTML không được tạo phần tử');
  });

  assert.equal(joinEl.hidden, false, 'mr__join hiện ở sảnh chờ');
  assert.equal(winsEl.hidden, false, 'mr__wins hiện ở sảnh chờ');
  assert.equal(findOne(winsEl, 'mr__wins-title').textContent, 'Được vinh danh nhiều nhất');
  assert.equal(findAll(winsEl, 'mr__wins-row').length, 5, 'Bảng vô địch tối đa 5 dòng');
  assert.equal(findAll(winsEl, 'mr__wins-name')[0].textContent, '<i>Vua</i> Đua');

  // Canvas 2D: có context thì vẽ vạch và các chấm, không lỗi khi context null.
  const ctx = makeContext();
  canvasEl._context = ctx;
  hud.update({ phase: 'lobby', timer: 25.2, round: 2, count: 5, standings, wins });
  assert.ok(ctx.calls.arc >= 8, 'Thanh tiến độ phải vẽ chấm cho các bi');

  // 2) Đếm ngược: số lớn làm tròn lên, ẩn join/wins.
  hud.update({ phase: 'countdown', timer: 3.01, round: 2, count: 5, standings, wins });
  assert.equal(findOne(root, 'mr__phase').textContent, 'Đếm ngược');
  assert.equal(countEl.hidden, false, 'mr__count hiện khi đếm ngược');
  assert.equal(countEl.style.display, '');
  assert.equal(countEl.textContent, '4', 'Số đếm ngược phải làm tròn lên');
  assert.equal(countdownEl.hidden, false, 'mr__countdown hiện khi đếm ngược');
  assert.equal(countdownEl.textContent, '4');
  assert.ok(countdownEl.classList.contains('mr__countdown'));
  hud.update({ phase: 'countdown', timer: 3, round: 2, count: 5, standings, wins });
  assert.equal(countdownEl.textContent, '3');
  hud.update({ phase: 'countdown', timer: 2, round: 2, count: 5, standings, wins });
  assert.equal(countdownEl.textContent, '2');
  hud.update({ phase: 'countdown', timer: 1, round: 2, count: 5, standings, wins });
  assert.equal(countdownEl.textContent, '1');
  assert.equal(joinEl.hidden, true, 'mr__join ẩn khi đếm ngược');
  assert.equal(winsEl.hidden, true, 'mr__wins ẩn khi đếm ngược');

  // 3) Đang đua: ẩn count, hiện XUẤT PHÁT rồi tự ẩn, đổi đồng hồ.
  hud.update({ phase: 'racing', timer: 12.4, round: 2, count: 5, standings, wins, dt: 0 });
  assert.equal(findOne(root, 'mr__phase').textContent, 'Đang lăn');
  assert.equal(findOne(root, 'mr__timer').textContent, '00:13');
  assert.equal(countEl.hidden, true, 'mr__count ẩn khi đang đua');
  assert.equal(countdownEl.hidden, false);
  assert.equal(countdownEl.textContent, 'XUẤT PHÁT!');
  assert.ok(countdownEl.classList.contains('mr__countdown--go'));
  assert.equal(joinEl.hidden, true);
  hud.update({ phase: 'racing', timer: 12.4, round: 2, count: 5, standings, wins, dt: 1.1 });
  assert.equal(countdownEl.hidden, false, 'XUẤT PHÁT còn hiện sau 1.1 giây');
  hud.update({ phase: 'racing', timer: 12.4, round: 2, count: 5, standings, wins, dt: 0.1 });
  assert.equal(countdownEl.hidden, true, 'XUẤT PHÁT ẩn sau 1.2 giây');
  assert.equal(countdownEl.textContent, '');
  assert.ok(!countdownEl.classList.contains('mr__countdown--go'));

  hud.update({ phase: 'racing', timer: 5, round: 2, count: 5, standings, wins });
  assert.ok(!timerEl.classList.contains('is-urgent'), 'Đầu cuộc đua không urgent');
  hud.update({ phase: 'racing', timer: RACE.maxRaceSeconds - 8, round: 2, count: 5, standings, wins });
  assert.ok(timerEl.classList.contains('is-urgent'), 'is-urgent bật khi còn 8 giây');
  hud.update({ phase: 'racing', timer: RACE.maxRaceSeconds - 20, round: 2, count: 5, standings, wins });
  assert.ok(!timerEl.classList.contains('is-urgent'), 'is-urgent tắt khi còn 20 giây');

  // 4) Kết quả: nhãn pha tiếng Việt.
  hud.update({ phase: 'finished', timer: 11, round: 2, count: 5, standings, wins });
  assert.equal(findOne(root, 'mr__phase').textContent, 'Kết quả');
  assert.ok(!timerEl.classList.contains('is-urgent'), 'Pha khác không urgent');
  hud.update({ phase: 'lobby', timer: 1, round: 2, count: 5, standings, wins });
  assert.ok(!timerEl.classList.contains('is-urgent'), 'Pha khác không urgent');
  assert.equal(countdownEl.hidden, true);
  assert.equal(countdownEl.textContent, '');

  // Banner thông báo tự ẩn theo dt cộng dồn, không dùng setTimeout.
  hud.flash('VÒNG 3', 'gift');
  assert.equal(bannerEl.hidden, false);
  assert.equal(bannerEl.textContent, 'VÒNG 3');
  assert.ok(bannerEl.classList.contains('mr__banner--gift'));
  assert.ok(!bannerEl.classList.contains('mr__banner--storm'));
  hud.update({ phase: 'finished', timer: 11, round: 2, count: 5, standings, wins, dt: 1.1 });
  assert.equal(bannerEl.hidden, false, 'Banner còn hiện sau 1.1 giây');
  hud.update({ phase: 'finished', timer: 11, round: 2, count: 5, standings, wins, dt: 1.1 });
  assert.equal(bannerEl.hidden, true, 'Banner tự ẩn sau 2.2 giây cộng dồn');
  assert.equal(bannerEl.style.display, 'none');
  hud.flash('<b>BÃO TỐ!</b>', 'storm');
  assert.equal(bannerEl.hidden, false);
  assert.equal(bannerEl.textContent, '<b>BÃO TỐ!</b>');
  assert.ok(bannerEl.classList.contains('mr__banner--storm'));
  assert.ok(!bannerEl.classList.contains('mr__banner--gift'));
  walk(bannerEl, (node) => assert.notEqual(node.tagName, 'B'));
  hud.update({ phase: 'finished', timer: 11, round: 2, count: 5, standings, wins, dt: 2.2 });
  assert.equal(bannerEl.hidden, true);

  // 5) pushFeed giữ tối đa 6 dòng và dùng textContent an toàn.
  for (let i = 1; i <= 8; i += 1) {
    hud.pushFeed({ text: i === 8 ? '<b>Quà</b> lớn' : `Dòng ${i}`, kind: i % 2 ? 'join' : 'gift' });
  }
  const feedEl = findOne(root, 'mr__feed');
  assert.equal(feedEl.children.length, 6, 'Nhật ký tối đa 6 dòng');
  assert.equal(feedEl.children[0].textContent, 'Dòng 3');
  assert.equal(feedEl.children[5].textContent, '<b>Quà</b> lớn');
  assert.equal(feedEl.children[5].dataset.kind, 'gift');
  assert.equal(findOne(feedEl.children[0], 'mr__feed-icon').textContent, '➕');
  assert.equal(findOne(feedEl.children[5], 'mr__feed-icon').textContent, '🎁');
  walk(feedEl, (node) => assert.notEqual(node.tagName, 'B'));
  hud.pushFeed({ text: 'Thả tim', kind: 'like' });
  const likeRow = feedEl.children[5];
  assert.equal(likeRow.textContent, 'Thả tim');
  assert.equal(likeRow.dataset.kind, 'like');
  assert.equal(findOne(likeRow, 'mr__feed-icon').textContent, '❤');
  hud.pushFeed({ text: '<b>x</b>', kind: 'join' });
  const safeRow = feedEl.children[5];
  assert.equal(safeRow.textContent, '<b>x</b>');
  walk(safeRow, (node) => assert.notEqual(node.tagName, 'B'));

  // 6) showResult/hideResult: tên vô địch bằng textContent, bục top 3.
  hud.showResult({
    champion: '<b>Nhà</b> Vô Địch',
    podium: [
      { nickname: '<b>Nhà</b> Vô Địch', rank: 1, colorIndex: 0 },
      { nickname: 'Hạng Hai', rank: 2, colorIndex: 1 },
      { nickname: 'Hạng Ba', rank: 3, colorIndex: 2 },
    ],
  });
  assert.equal(resultEl.hidden, false, 'showResult phải hiện bảng');
  assert.equal(resultEl.style.display, '');
  assert.match(findOne(resultEl, 'mr__result-champion').textContent, /Vinh danh: <b>Nhà<\/b> Vô Địch/);
  assert.equal(findAll(resultEl, 'mr__podium-item').filter((item) => !item.hidden).length, 3);
  assert.equal(findAll(resultEl, 'mr__podium-name')[0].textContent, '<b>Nhà</b> Vô Địch');
  walk(resultEl, (node) => assert.notEqual(node.tagName, 'B'));
  hud.hideResult();
  assert.equal(resultEl.hidden, true, 'hideResult phải ẩn bảng');
  assert.equal(resultEl.style.display, 'none');

  // 7) Không ghi lại DOM khi state không đổi.
  const stableState = {
    phase: 'racing',
    timer: 20.5,
    round: 3,
    count: 5,
    standings,
    wins,
    trackLength: 600,
  };
  const stableCtx = canvasEl._context;
  stableCtx.calls.arc = 0;
  hud.update(stableState);
  textWrites = 0;
  hud.update({
    phase: 'racing',
    timer: 20.5,
    round: 3,
    count: 5,
    standings: standings.map((entry) => ({ ...entry })),
    wins: wins.map((entry) => ({ ...entry })),
    trackLength: 600,
  });
  assert.equal(textWrites, 0, 'State không đổi không được ghi textContent');
  assert.equal(stableCtx.calls.arc, 0, 'State không đổi không được vẽ lại canvas');

  // 8) destroy gỡ HUD khỏi root.
  hud.destroy();
  assert.equal(root.children.length, 0, 'destroy phải gỡ HUD');

  // 9) Mọi lớp mr__ dùng trong hud.js đều có định nghĩa trong hud.css.
  const here = path.dirname(fileURLToPath(import.meta.url));
  const gameDir = path.resolve(here, '..');
  const hudSource = readFileSync(path.join(gameDir, 'src/ui/hud.js'), 'utf8');
  const hudCss = readFileSync(path.join(gameDir, 'src/ui/hud.css'), 'utf8');
  const classes = new Set(hudSource.match(/mr__[a-z0-9_-]+/g) || []);
  assert.ok(classes.size > 0);
  for (const cls of classes) {
    assert.ok(hudCss.includes(`.${cls}`), `Thiếu lớp CSS .${cls}`);
  }
  assert.ok(hudCss.includes('.mr {'));
  assert.ok(!hudCss.includes('url(http'), 'CSS không được tải tài nguyên qua mạng');
  assert.ok(!hudCss.includes('@import'), 'CSS không được dùng @import');
  assert.ok(hudCss.includes('pointer-events: none'));

  console.log(`hud.test: PASS (${classes.size} lớp mr__)`);
} catch (error) {
  console.error(error);
  process.exit(1);
}
