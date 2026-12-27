import assert from 'node:assert/strict';
import { createRng } from '../rng.js';
import { createSimSource, createSimUsers } from '../simSource.js';

class FakeElement {
  constructor(tagName, ownerDocument = null) {
    this.tagName = String(tagName).toUpperCase();
    this.nodeName = this.tagName;
    this.ownerDocument = ownerDocument;
    this.parentNode = null;
    this.children = [];
    this._classes = new Set();
    this._attributes = new Map();
    this._listeners = new Map();
    this.textContent = '';
    this.dataset = {};
    this.style = {};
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
    if (key === 'class') this.className = value;
    else this._attributes.set(key, String(value));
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
    if (index >= 0) this.children.splice(index, 1);
    if (child) child.parentNode = null;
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
    if (event.type == null) event.type = type;
    if (event.target == null) event.target = this;
    const listeners = this._listeners.get(type);
    if (listeners) {
      for (const callback of [...listeners]) callback(event);
    }
    return event;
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

  dispatch(type, event = {}) {
    if (event.type == null) event.type = type;
    if (event.target == null) event.target = this.body;
    const listeners = this._listeners.get(type);
    if (listeners) {
      for (const callback of [...listeners]) callback(event);
    }
    return event;
  }

  listenerCount(type) {
    const listeners = this._listeners.get(type);
    return listeners ? listeners.size : 0;
  }
}

function collectByClass(node, className, output = []) {
  if (!node) return output;
  if (node.classList && node.classList.contains(className)) output.push(node);
  for (const child of node.children || []) collectByClass(child, className, output);
  return output;
}

function firstByClass(node, className) {
  return collectByClass(node, className)[0] || null;
}

function createFakeTimers() {
  let nextId = 1;
  const active = new Map();
  return {
    setInterval(callback, delay) {
      const id = nextId;
      nextId += 1;
      active.set(id, { callback, delay });
      return id;
    },
    clearInterval(id) {
      active.delete(id);
    },
    activeCount() {
      return active.size;
    },
    intervalMs() {
      const first = active.values().next().value;
      return first ? first.delay : null;
    },
    tick(times = 1) {
      for (let index = 0; index < times; index += 1) {
        for (const entry of [...active.values()]) entry.callback();
      }
    },
  };
}

try {
  // 1) Người mô phỏng: đủ số, không trùng, xác định theo seed, đúng mẫu tên.
  const usersA = createSimUsers(createRng(1234), 40);
  const usersB = createSimUsers(createRng(1234), 40);
  const usersC = createSimUsers(createRng(4321), 40);
  assert.equal(usersA.length, 40);
  assert.deepEqual(usersA, usersB, 'cùng seed phải sinh cùng danh sách người');
  assert.notDeepEqual(usersA, usersC, 'seed khác phải sinh danh sách khác');
  assert.equal(new Set(usersA.map((user) => user.userId)).size, 40);
  assert.equal(new Set(usersA.map((user) => user.nickname)).size, 40);
  for (let index = 0; index < usersA.length; index += 1) {
    const user = usersA[index];
    assert.equal(user.userId, `sim-${index + 1}`);
    assert.match(user.nickname, /^\p{L}+ \p{L}+$/u);
  }
  assert.deepEqual(createSimUsers(createRng(1), 0), []);

  // 2) Bảng mô phỏng, nhóm nút, trạng thái kết nối.
  const doc = new FakeDocument();
  const root = doc.createElement('div');
  doc.body.appendChild(root);
  const timers = createFakeTimers();
  const buildCounts = { chat: 0, like: 0, gift: 0, follow: 0, none: 0 };
  const actions = [
    {
      id: 'chat',
      label: 'Chat',
      group: 'Tương tác',
      weight: 2,
      build(user) {
        buildCounts.chat += 1;
        return { type: 'chat', userId: user.userId, nickname: user.nickname, text: 'xin chào' };
      },
    },
    {
      id: 'like',
      label: 'Thả tim',
      group: 'Tương tác',
      weight: 0,
      build(user) {
        buildCounts.like += 1;
        return { type: 'like', userId: user.userId, nickname: user.nickname, likeCount: 5 };
      },
    },
    {
      id: 'gift',
      label: 'Tặng quà',
      build(user) {
        buildCounts.gift += 1;
        return { type: 'gift', userId: user.userId, nickname: user.nickname, giftName: 'Hoa', coins: 10 };
      },
    },
    {
      id: 'follow',
      label: 'Theo dõi',
      group: 'Khác',
      weight: 1,
      build() {
        buildCounts.follow += 1;
        return { type: 'follow' };
      },
    },
    {
      id: 'none',
      label: 'Không phát',
      weight: 1,
      build() {
        buildCounts.none += 1;
        return null;
      },
    },
  ];

  const source = createSimSource(root, {
    title: 'Mô phỏng thử',
    actions,
    userCount: 12,
    seed: 42,
    autoIntervalMs: 50,
    document: doc,
    timers,
  });
  const events = [];
  const statuses = [];
  source.onEvent((event) => events.push(event));
  source.onStatus((status) => statuses.push(status));

  await source.start();
  assert.deepEqual(statuses, [{ state: 'connected', message: 'Chế độ mô phỏng' }]);
  assert.equal(root.children.length, 1);
  const panel = root.children[0];
  assert.ok(panel.classList.contains('ss'));
  assert.equal(firstByClass(panel, 'ss__title').textContent, 'Mô phỏng thử');

  const groups = collectByClass(panel, 'ss__group');
  assert.deepEqual(
    groups.map((group) => firstByClass(group, 'ss__group-title').textContent),
    ['Tương tác', 'Hành động', 'Khác'],
  );
  const labelsIn = (group) => collectByClass(group, 'ss__btn').map((button) => button.textContent);
  assert.deepEqual(labelsIn(groups[0]), ['Chat', 'Thả tim']);
  assert.deepEqual(labelsIn(groups[1]), ['Tặng quà', 'Không phát']);
  assert.deepEqual(labelsIn(groups[2]), ['Theo dõi']);

  const autoButton = firstByClass(panel, 'ss__auto');
  assert.equal(autoButton.textContent, 'Tự động chạy');
  assert.equal(firstByClass(panel, 'ss__hint').textContent, 'Phím Space: tự động chạy');

  // 3) Bấm nút phát sự kiện đã chuẩn hoá; build trả null thì bỏ qua.
  const clickButton = (label) => {
    const button = collectByClass(panel, 'ss__btn').find((entry) => entry.textContent === label);
    assert.ok(button, `Thiếu nút ${label}`);
    button.dispatch('click');
  };
  clickButton('Chat');
  assert.equal(events.length, 1);
  assert.equal(events[0].type, 'chat');
  assert.match(events[0].userId, /^sim-\d+$/);
  assert.ok(events[0].nickname && events[0].nickname !== 'Ẩn danh');
  assert.equal(events[0].text, 'xin chào');
  clickButton('Theo dõi');
  assert.equal(events.length, 2);
  assert.equal(events[1].type, 'follow');
  assert.match(events[1].userId, /^sim-\d+$/);
  assert.ok(events[1].nickname && events[1].nickname !== 'Ẩn danh');
  clickButton('Không phát');
  assert.equal(events.length, 2, 'build trả null không được phát');

  // 4) Tự động bằng timer giả: chỉ action weight > 0 tham gia.
  assert.equal(timers.activeCount(), 0);
  const beforeAuto = { ...buildCounts };
  autoButton.dispatch('click');
  assert.ok(autoButton.classList.contains('ss__auto--on'));
  assert.equal(timers.activeCount(), 1);
  assert.equal(timers.intervalMs(), 50);
  timers.tick(30);
  const positiveCalls = (buildCounts.chat - beforeAuto.chat)
    + (buildCounts.follow - beforeAuto.follow)
    + (buildCounts.none - beforeAuto.none);
  assert.equal(positiveCalls, 30, 'mỗi nhịp chọn đúng một action có weight dương');
  assert.equal(buildCounts.like, beforeAuto.like, 'action weight 0 không được chọn');
  assert.equal(buildCounts.gift, beforeAuto.gift, 'action thiếu weight không được chọn');
  assert.ok(events.length > 2);

  autoButton.dispatch('click');
  assert.equal(autoButton.classList.contains('ss__auto--on'), false);
  assert.equal(timers.activeCount(), 0, 'tắt tự động phải dừng timer');
  const afterAutoOff = events.length;
  doc.dispatch('keydown', { key: ' ', target: doc.body });
  assert.equal(timers.activeCount(), 1, 'Space bật tự động');
  assert.ok(autoButton.classList.contains('ss__auto--on'));
  doc.dispatch('keydown', { key: ' ', repeat: true, target: doc.body });
  assert.equal(timers.activeCount(), 1, 'giữ phím không lật liên tục');
  doc.dispatch('keydown', { code: 'Space', target: doc.body });
  assert.equal(timers.activeCount(), 0, 'Space tắt tự động');
  assert.equal(autoButton.classList.contains('ss__auto--on'), false);
  assert.ok(events.length >= afterAutoOff);

  // 5) Bỏ qua Space khi đang gõ trong input/textarea.
  doc.dispatch('keydown', { key: ' ', target: doc.createElement('input') });
  doc.dispatch('keydown', { key: ' ', target: doc.createElement('textarea') });
  assert.equal(timers.activeCount(), 0);
  assert.equal(autoButton.classList.contains('ss__auto--on'), false);

  // 6) stop gỡ bảng, listener và dừng timer.
  autoButton.dispatch('click');
  assert.equal(timers.activeCount(), 1);
  await source.stop();
  assert.equal(root.children.length, 0);
  assert.equal(timers.activeCount(), 0);
  assert.equal(doc.listenerCount('keydown'), 0);
  doc.dispatch('keydown', { code: 'Space', target: doc.body });
  assert.equal(timers.activeCount(), 0);

  console.log('PASS games/_shared/tests/simSource.test.mjs');
} catch (error) {
  console.error('FAIL games/_shared/tests/simSource.test.mjs');
  console.error(error);
  process.exit(1);
}
