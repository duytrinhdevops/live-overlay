import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLauncher } from '../src/ui/launcher.js';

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
    stopPropagation() {
      this.stopped = true;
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
    this.disabled = false;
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

  dispatch(type, event = {}) {
    const current = event.type ? event : createEvent(type, event);
    if (!current.target) current.target = this;
    let node = this;
    while (node) {
      current.currentTarget = node;
      const list = node.listeners ? node.listeners.get(type) : null;
      if (list) {
        for (const listener of [...list]) listener(current);
      }
      if (current.stopped) break;
      node = node.parentNode || null;
    }
    return current;
  }
}

class FakeDocument {
  constructor() {
    this.body = new FakeElement('body', this);
    this.body.parentNode = this;
  }

  createElement(tagName) {
    return new FakeElement(tagName, this);
  }

  createElementNS(namespace, tagName) {
    return new FakeElement(tagName, this);
  }

  addEventListener() {}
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

const GAMES = [
  {
    id: 'team-battle',
    name: 'Đại chiến phe 3D',
    tagline: 'Hai phe đối đầu',
    tags: ['2 phe', 'Quà tặng'],
    status: 'ready',
    cover: 'team-battle',
  },
  {
    id: 'marble-race',
    name: 'Đua bi',
    tagline: 'Đua bi nhiều vòng',
    tags: ['Đua'],
    status: 'soon',
    cover: 'marble-race',
  },
];

function setup(overrides = {}) {
  const document = new FakeDocument();
  const played = [];
  const opened = [];
  const ui = createLauncher(document.body, {
    games: GAMES,
    brand: { name: 'Live Overlay', logoUrl: 'file://logo.png' },
    version: '1.2.3',
    username: 'tiktoker.vn',
    onPlay: (id) => played.push(id),
    onOpenSettings: () => opened.push(true),
    ...overrides,
  });
  return { document, root: document.body, ui, played, opened };
}

function run(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    console.error(error);
    process.exit(1);
  }
}

run('cấu trúc DOM đúng hợp đồng', () => {
  const { root } = setup();
  const lc = oneByClass(root, 'lc');
  assert.equal(findAll(lc, 'lc__logo').length, 0);
  assert.equal(oneByClass(lc, 'lc__brand').textContent, 'Live Overlay');
  assert.equal(oneByClass(lc, 'lc__sub').textContent, 'Hiệu ứng & widget overlay cho TikTok LIVE, chạy ngay trên máy bạn');
  assert.equal(oneByClass(lc, 'lc__settings').children.at(-1).textContent, 'Cài đặt chung');
  assert.equal(oneByClass(lc, 'lc__settings').getAttribute('type'), 'button');
  assert.equal(oneByClass(lc, 'lc__title').textContent, 'Thư viện overlay');
  assert.equal(oneByClass(lc, 'lc__hero-title').textContent, 'Đại chiến phe 3D');
  assert.equal(oneByClass(lc, 'lc__hero-text').textContent, 'Hai phe đối đầu');
  assert.equal(oneByClass(lc, 'lc__user').textContent, 'Tên TikTok: @tiktoker.vn');
  assert.equal(findAll(lc, 'lc__card').length, GAMES.length);
  assert.equal(findAll(lc, 'lc__tag').length, 3);
  assert.equal(oneByClass(lc, 'lc__legal').textContent,
    'Live Overlay không liên kết với TikTok. Chế độ kết nối LIVE cần mạng và dùng dịch vụ ký của bên thứ ba. Không thu thập dữ liệu của bạn.');
  assert.equal(oneByClass(lc, 'lc__version').textContent, 'Phiên bản 1.2.3');
});

run('có slot cập nhật ngay trước footer trong aside', () => {
  const { root, ui } = setup();
  const side = oneByClass(root, 'lc__side');
  const slot = oneByClass(side, 'lc__slot');
  const foot = oneByClass(side, 'lc__footer');
  assert.equal(slot.tagName, 'DIV');
  assert.equal(ui.slot, slot);
  assert.equal(slot.parentNode, side);
  assert.equal(side.children.indexOf(foot), side.children.indexOf(slot) + 1);
});

run('thẻ ready, thẻ soon và nút cài đặt', () => {
  const { root, played, opened } = setup();
  const cards = findAll(root, 'lc__card');
  assert.equal(cards.length, GAMES.length);

  const readyCard = cards[0];
  const soonCard = cards[1];
  assert.equal(readyCard.classList.contains('lc__card--soon'), false);
  assert.equal(soonCard.classList.contains('lc__card--soon'), true);
  assert.equal(oneByClass(readyCard, 'lc__name').textContent, 'Đại chiến phe 3D');
  assert.equal(oneByClass(readyCard, 'lc__tagline').textContent, 'Hai phe đối đầu');
  assert.equal(findAll(readyCard, 'lc__tag').length, 2);

  const readyPlay = oneByClass(readyCard, 'lc__play');
  assert.equal(readyPlay.textContent, 'Mở');
  assert.equal(readyPlay.disabled, false);
  readyPlay.dispatch('click');
  assert.deepEqual(played, ['team-battle']);

  const soonPlay = oneByClass(soonCard, 'lc__play');
  assert.equal(soonPlay.textContent, 'Sắp ra mắt');
  assert.equal(soonPlay.disabled, true);
  assert.ok(soonPlay.getAttribute('disabled') !== null);
  soonPlay.dispatch('click');
  assert.deepEqual(played, ['team-battle']);

  oneByClass(root, 'lc__settings').dispatch('click');
  assert.equal(opened.length, 1);
});

run('ô nổi bật theo game chơi gần nhất và bấm chơi được', () => {
  const games = [GAMES[0], { ...GAMES[1], status: 'ready' }];
  const { root, played } = setup({ games, lastGameId: 'marble-race' });
  assert.equal(oneByClass(root, 'lc__hero-title').textContent, 'Đua bi');
  oneByClass(root, 'lc__hero-play').dispatch('click');
  oneByClass(findAll(root, 'lc__card')[0], 'lc__play').dispatch('click');
  assert.deepEqual(played, ['marble-race', 'team-battle']);
  assert.equal(oneByClass(root, 'lc__hero-title').textContent, 'Đại chiến phe 3D');
});

run('tìm không dấu, lọc thể loại và chuyển banner', () => {
  const games = [GAMES[0], { ...GAMES[1], status: 'ready' }];
  const { root } = setup({ games });
  const hidden = () => findAll(root, 'lc__card').map((card) => card.classList.contains('lc__card--hidden'));
  const search = oneByClass(root, 'lc__search');
  search.value = 'dua bi';
  search.dispatch('input');
  assert.deepEqual(hidden(), [true, false]);
  search.value = '';
  const filter = oneByClass(root, 'lc__filter');
  filter.value = '2 phe';
  filter.dispatch('change');
  assert.deepEqual(hidden(), [false, true]);
  search.value = 'không có';
  search.dispatch('input');
  assert.equal(oneByClass(root, 'lc__empty').classList.contains('lc__empty--hidden'), false);

  const title = () => oneByClass(root, 'lc__hero-title').textContent;
  oneByClass(root, 'lc__hero-next').dispatch('click');
  assert.equal(title(), 'Đua bi');
  oneByClass(root, 'lc__hero-next').dispatch('click');
  assert.equal(title(), 'Đại chiến phe 3D');
  findAll(root, 'lc__hero-dot')[1].dispatch('click');
  assert.equal(title(), 'Đua bi');
});

run('setUsername và destroy', () => {
  const { root, ui, played, opened } = setup();
  const user = oneByClass(root, 'lc__user');
  ui.setUsername('new_name');
  assert.equal(user.textContent, 'Tên TikTok: @new_name');
  ui.setUsername('');
  assert.equal(user.textContent, 'Chưa đặt tên TikTok');

  const readyPlay = oneByClass(findAll(root, 'lc__card')[0], 'lc__play');
  const settings = oneByClass(root, 'lc__settings');
  ui.destroy();
  assert.equal(findAll(root, 'lc').length, 0);
  assert.equal(root.children.length, 0);
  readyPlay.dispatch('click');
  settings.dispatch('click');
  assert.deepEqual(played, []);
  assert.deepEqual(opened, []);
  assert.doesNotThrow(() => ui.destroy());
});

run('tham số thiếu hoặc không hợp lệ không ném lỗi', () => {
  assert.equal(createLauncher(null, { games: GAMES }).slot, null);
  assert.equal(createLauncher({}, { games: GAMES }).slot, null);
  const document = new FakeDocument();
  assert.doesNotThrow(() => {
    const ui = createLauncher(document.body, { games: 'không-phải-mảng', onPlay: 42 });
    assert.equal(findAll(document.body, 'lc__card').length, 0);
    oneByClass(document.body, 'lc__user');
    assert.equal(oneByClass(document.body, 'lc__user').textContent,
      'Chưa đặt tên TikTok');
    ui.setUsername('abc');
    ui.destroy();
  });
  assert.doesNotThrow(() => createLauncher(document.body, undefined).destroy());
  assert.doesNotThrow(() => createLauncher(document.body, { brand: null }).destroy());
  assert.doesNotThrow(() => createLauncher(null, { games: GAMES }).destroy());

  const badPlay = new FakeDocument();
  const ui = createLauncher(badPlay.body, { games: [GAMES[0]], onPlay: 'không-phải-hàm' });
  assert.doesNotThrow(() => oneByClass(badPlay.body, 'lc__play').dispatch('click'));
  assert.doesNotThrow(() => oneByClass(badPlay.body, 'lc__settings').dispatch('click'));
  ui.destroy();
});

run('mã nguồn không dùng innerHTML', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const source = readFileSync(path.resolve(here, '../src/ui/launcher.js'), 'utf8');
  assert.equal(source.includes('innerHTML'), false);
});

console.log('launcher.test.mjs PASS');
