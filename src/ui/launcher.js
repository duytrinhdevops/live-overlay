import { drawCover } from './covers.js';

const USER_EMPTY = 'Chưa đặt tên TikTok';

export function createLauncher(root, options = {}) {
  if (!root) {
    return { destroy() {}, setUsername() {}, slot: null };
  }

  const { games, brand, version, onPlay, onOpenSettings, username, lastGameId } = options || {};
  const brandInfo = brand || {};
  const list = Array.isArray(games) ? games : [];
  const doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  if (!doc || typeof doc.createElement !== 'function') {
    return { destroy() {}, setUsername() {}, slot: null };
  }

  const listeners = [];
  const listen = (target, type, handler) => {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, handler);
    listeners.push(() => {
      if (typeof target.removeEventListener === 'function') {
        target.removeEventListener(type, handler);
      }
    });
  };

  const make = (tag, className, text) => {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  const SVG_NS = 'http://www.w3.org/2000/svg';
  // DOM giả trong test có thể không có createElementNS.
  const makeSvg = (tag) => (doc.createElementNS ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag));
  const icon = (d) => {
    const svg = makeSvg('svg');
    svg.setAttribute('class', 'lc__icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = makeSvg('path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  };
  const cover = (className, key) => {
    const canvas = doc.createElement('canvas');
    canvas.className = className;
    try {
      drawCover(canvas, key);
    } catch {
      // Ảnh bìa lỗi không được làm hỏng danh sách game.
    }
    return canvas;
  };
  const tagRow = (className, itemClass, tags) => {
    const row = make('div', className);
    for (const tag of Array.isArray(tags) ? tags : []) row.appendChild(make('span', itemClass, String(tag)));
    return row;
  };
  const start = (item) => {
    feature(item);
    if (typeof onPlay === 'function') onPlay(item.id);
  };

  const lc = make('div', 'lc');

  const side = make('aside', 'lc__side');
  const brandRow = make('div', 'lc__brandrow');
  brandRow.appendChild(make('div', 'lc__brand', brandInfo.name || ''));

  const nav = make('nav', 'lc__nav');
  const library = make('div', 'lc__navitem');
  library.classList.add('lc__navitem--active');
  library.appendChild(icon('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'));
  library.appendChild(make('span', 'lc__navlabel', 'Thư viện'));
  const settings = make('button', 'lc__settings');
  settings.setAttribute('type', 'button');
  settings.appendChild(icon('M4 7h10M18 7h2M4 17h4M12 17h8M16 4.5v5M10 14.5v5'));
  settings.appendChild(make('span', 'lc__navlabel', 'Cài đặt chung'));
  listen(settings, 'click', () => {
    if (typeof onOpenSettings === 'function') onOpenSettings();
  });
  nav.appendChild(library);
  nav.appendChild(settings);

  const user = make('p', 'lc__user');
  user.setAttribute('title', 'Đổi ở Cài đặt chung');
  const updateUser = (name) => {
    const value = name == null ? '' : String(name).trim().replace(/^@/, '');
    user.textContent = value ? `Tên TikTok: @${value}` : USER_EMPTY;
    user.classList.toggle('lc__user--set', Boolean(value));
  };
  updateUser(username);

  const slot = make('div', 'lc__slot');
  const foot = make('footer', 'lc__footer');
  foot.appendChild(make(
    'p',
    'lc__legal',
    'Live Overlay không liên kết với TikTok. Chế độ kết nối LIVE cần mạng và dùng dịch vụ ký của bên thứ ba. Không thu thập dữ liệu của bạn.'
  ));
  foot.appendChild(make('span', 'lc__version', version ? `Phiên bản ${version}` : ''));

  side.appendChild(brandRow);
  if (brandInfo.repoUrl) side.appendChild(make('div', 'lc__repo', brandInfo.repoUrl));
  side.appendChild(nav);
  side.appendChild(slot);
  side.appendChild(foot);

  const main = make('main', 'lc__main');
  const header = make('div', 'lc__header');
  const heading = make('div', 'lc__heading');
  heading.appendChild(make('h1', 'lc__title', 'Thư viện overlay'));
  heading.appendChild(make('div', 'lc__sub', 'Hiệu ứng & widget overlay cho TikTok LIVE, chạy ngay trên máy bạn'));
  header.appendChild(heading);
  header.appendChild(user);

  // Ô nổi bật: game chơi gần nhất, mặc định là game đầu tiên đã sẵn sàng.
  const hero = make('section', 'lc__hero');
  const ready = list.filter((item) => item && item.status === 'ready');
  let current = 0;
  const step = (delta) => feature(ready[(current + delta + ready.length) % ready.length]);
  const control = (className, label, onClick) => {
    const button = make('button', className);
    button.setAttribute('type', 'button');
    button.setAttribute('aria-label', label);
    button.addEventListener?.('click', () => {
      if (hero.parentNode) onClick();
    });
    return button;
  };
  function feature(item) {
    current = Math.max(0, ready.indexOf(item));
    const info = make('div', 'lc__hero-info');
    info.appendChild(make('span', 'lc__hero-badge', 'Overlay nổi bật'));
    info.appendChild(make('h2', 'lc__hero-title', item.name || ''));
    info.appendChild(make('p', 'lc__hero-text', item.description || item.tagline || ''));
    info.appendChild(tagRow('lc__hero-tags', 'lc__hero-tag', item.tags));
    const play = make('button', 'lc__hero-play');
    play.setAttribute('type', 'button');
    play.appendChild(icon('M8 5.5v13l11-6.5z'));
    play.appendChild(make('span', 'lc__navlabel', 'Mở ngay'));
    play.addEventListener?.('click', () => {
      if (hero.parentNode) start(item);
    });
    info.appendChild(play);
    const parts = [cover('lc__hero-cover', item.cover), info];
    if (ready.length > 1) {
      const prev = control('lc__hero-prev', 'Overlay trước', () => step(-1));
      prev.appendChild(icon('M15 5l-7 7 7 7'));
      const next = control('lc__hero-next', 'Overlay sau', () => step(1));
      next.appendChild(icon('M9 5l7 7-7 7'));
      const dots = make('div', 'lc__hero-dots');
      ready.forEach((other, index) => {
        const dot = control('lc__hero-dot', other.name || '', () => feature(other));
        if (index === current) dot.classList.add('lc__hero-dot--active');
        dots.appendChild(dot);
      });
      parts.push(prev, next, dots);
    }
    for (const old of Array.from(hero.children || [])) hero.removeChild(old);
    for (const part of parts) hero.appendChild(part);
  }
  const featured = ready.find((item) => item.id === lastGameId) || ready[0];
  if (featured) feature(featured);

  const grid = make('div', 'lc__grid');
  const cards = [];
  for (const manifest of list) {
    const item = manifest || {};
    const playable = item.status === 'ready';
    const card = make('div', 'lc__card');
    if (item.status === 'soon') card.classList.add('lc__card--soon');
    card.appendChild(cover('lc__cover', item.cover));

    const body = make('div', 'lc__body');
    body.appendChild(make('div', 'lc__name', item.name || ''));
    body.appendChild(make('div', 'lc__tagline', item.tagline || ''));
    body.appendChild(tagRow('lc__tags', 'lc__tag', item.tags));

    const play = make('button', 'lc__play', playable ? 'Mở' : 'Sắp ra mắt');
    play.setAttribute('type', 'button');
    play.disabled = !playable;
    if (playable) listen(play, 'click', () => start(item));
    else play.setAttribute('disabled', '');
    body.appendChild(play);
    card.appendChild(body);
    grid.appendChild(card);
    cards.push({ card, item });
  }

  // Tìm theo tên/mô tả (không phân biệt dấu) và lọc theo thẻ thể loại.
  const plain = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const toolbar = make('div', 'lc__toolbar');
  toolbar.appendChild(make('h2', 'lc__section', 'Tất cả overlay'));
  const search = make('input', 'lc__search');
  search.setAttribute('type', 'search');
  search.setAttribute('placeholder', 'Tìm overlay…');
  search.setAttribute('aria-label', 'Tìm overlay');
  const filter = make('select', 'lc__filter');
  filter.setAttribute('aria-label', 'Thể loại');
  const tagNames = [...new Set(cards.flatMap(({ item }) => (Array.isArray(item.tags) ? item.tags.map(String) : [])))];
  for (const name of ['', ...tagNames]) {
    const option = make('option', '', name || 'Tất cả thể loại');
    option.value = name;
    filter.appendChild(option);
  }
  const empty = make('p', 'lc__empty', 'Không có overlay phù hợp.');
  empty.classList.add('lc__empty--hidden');
  const applyFilter = () => {
    const query = plain(search.value).trim();
    const tag = filter.value || '';
    let shown = 0;
    for (const { card, item } of cards) {
      const match = (!query || plain(`${item.name} ${item.tagline}`).includes(query))
        && (!tag || (Array.isArray(item.tags) && item.tags.includes(tag)));
      card.classList.toggle('lc__card--hidden', !match);
      if (match) shown += 1;
    }
    empty.classList.toggle('lc__empty--hidden', shown > 0);
  };
  listen(search, 'input', applyFilter);
  listen(filter, 'change', applyFilter);
  toolbar.appendChild(search);
  toolbar.appendChild(filter);

  main.appendChild(header);
  if (featured) main.appendChild(hero);
  main.appendChild(toolbar);
  main.appendChild(grid);
  main.appendChild(empty);

  lc.appendChild(side);
  lc.appendChild(main);
  root.appendChild(lc);

  return {
    slot,
    setUsername(name) {
      updateUser(name);
    },
    destroy() {
      for (const off of listeners.splice(0)) off();
      if (lc.parentNode && typeof lc.parentNode.removeChild === 'function') {
        lc.parentNode.removeChild(lc);
      } else if (typeof root.removeChild === 'function') {
        try {
          root.removeChild(lc);
        } catch {
          // Đã được gỡ khỏi DOM.
        }
      }
    },
  };
}
