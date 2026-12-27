// HUD overlay DOM; main.js imports './ui/hud.css' (module này không import CSS để test Node thuần).
import { BASE_HP, HONOR, LEADERBOARD_SIZE, TEAMS } from '../core/config.js';
import { teamCoins, topDonors, topPlayers } from '../sim/match.js';
import { countTeam } from '../sim/world.js';
import {
  createHonorPresenter,
  formatCoins,
  formatDonorRows,
  raceSplit,
} from './honor.js';

const NAME_MAX_LENGTH = 14;
const ELLIPSIS = '…';
const FEED_MAX = 6;
const FEED_LIMIT = 5;
const LEADERBOARD_ROWS = LEADERBOARD_SIZE;
const UPDATE_INTERVAL_MS = 200; // 5 lần/giây để OBS CEF không giật.
const GUIDE_TEXT = 'Gợi ý: Comment 1 = Đỏ · 2 = Xanh · Thả tim = nhân vật nhỏ · Quà = nhân vật & hiệu ứng';
const DONOR_EMPTY_TEXT = 'Chưa có ai — hãy tặng quà!';
const EMPTY_HONOR_MATCH = { honor: { queue: [] } };

function currentTime() {
  if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function truncateName(value) {
  const name = value == null ? '' : String(value);
  const chars = Array.from(name);
  if (chars.length <= NAME_MAX_LENGTH) return name;
  return `${chars.slice(0, NAME_MAX_LENGTH).join('')}${ELLIPSIS}`;
}

export function formatLeaderboardRows(players, max = 10) {
  if (!Array.isArray(players)) return [];
  const limit = Number.isFinite(max) ? Math.max(0, Math.floor(max)) : 10;
  const total = Math.min(players.length, limit);
  const rows = [];
  for (let i = 0; i < total; i += 1) {
    const player = players[i] || {};
    rows.push({
      rank: i + 1,
      nickname: truncateName(player.nickname),
      score: player.score,
      team: player.team,
    });
  }
  return rows;
}

export function trimFeed(list, max = 6) {
  if (!Array.isArray(list)) return [];
  const limit = Number.isFinite(max) ? Math.max(0, Math.floor(max)) : FEED_MAX;
  if (limit === 0 || list.length === 0) return [];
  return list.slice(-limit);
}

export function inferFeedKind(entry) {
  const kind = entry && entry.kind != null ? String(entry.kind).trim() : '';
  if (kind) return kind;
  const text = entry && entry.text != null ? String(entry.text).toLowerCase() : '';
  if (text.includes('thả tim')) return 'like';
  if (text.includes('tặng')) return 'gift';
  if (text.includes('phe')) return 'join';
  if (
    text.includes('thiên thạch')
    || text.includes('hồi máu')
    || text.includes('cuồng nộ')
  ) return 'skill';
  return 'follow';
}

export function rankClass(rank) {
  if (rank === 1) return 'hud__rank--gold';
  if (rank === 2) return 'hud__rank--silver';
  if (rank === 3) return 'hud__rank--bronze';
  return '';
}

export function formatSlowText(remainingSeconds) {
  if (!(remainingSeconds > 0)) return '';
  return `CHẬM ${Math.ceil(remainingSeconds)}s`;
}

// Biểu tượng là cấu trúc thuần để dựng SVG bằng createElementNS, tránh nối chuỗi đánh dấu.
export function badgeIcon(team = 0) {
  const shieldColor = team === 1 ? '#25f4ee' : '#fe2c55';
  const gold = '#ffd24a';
  const sword = [
    { tag: 'line', attrs: { x1: '9', y1: '55', x2: '20', y2: '44', stroke: '#8f5d33', 'stroke-width': '4', 'stroke-linecap': 'round' } },
    { tag: 'line', attrs: { x1: '13', y1: '36', x2: '28', y2: '51', stroke: gold, 'stroke-width': '3.5', 'stroke-linecap': 'round' } },
    { tag: 'line', attrs: { x1: '20', y1: '44', x2: '55', y2: '9', stroke: '#eef8ff', 'stroke-width': '4.5', 'stroke-linecap': 'round' } },
    { tag: 'circle', attrs: { cx: '8', cy: '56', r: '2.8', fill: gold } },
  ];
  return {
    tag: 'svg',
    className: 'hud__badge',
    attrs: { viewBox: '0 0 64 64', 'aria-hidden': 'true', focusable: 'false' },
    children: [
      {
        tag: 'path',
        attrs: {
          d: 'M32 7 L52 13 V29 C52 41 43 51 32 57 C21 51 12 41 12 29 V13 Z',
          fill: shieldColor,
          stroke: gold,
          'stroke-width': '2.5',
          'stroke-linejoin': 'round',
        },
      },
      {
        tag: 'path',
        attrs: {
          d: 'M32 12 L47 16.7 V29 C47 38.5 40.4 46.5 32 51.7 C23.6 46.5 17 38.5 17 29 V16.7 Z',
          fill: 'rgba(10,14,28,0.35)',
          stroke: 'rgba(255,255,255,0.55)',
          'stroke-width': '1.5',
        },
      },
      { tag: 'path', attrs: { d: 'M32 21 L38.5 30 L32 39 L25.5 30 Z', fill: gold } },
      { tag: 'g', children: sword },
      { tag: 'g', attrs: { transform: 'translate(64 0) scale(-1 1)' }, children: sword },
    ],
  };
}

export function crownIcon(className = 'hud__crown') {
  return {
    tag: 'svg',
    className,
    attrs: { viewBox: '0 0 64 48', 'aria-hidden': 'true', focusable: 'false' },
    children: [
      {
        tag: 'path',
        attrs: {
          d: 'M9 38 L5 14 L21 26 L32 7 L43 26 L59 14 L55 38 Z',
          fill: '#ffd24a',
          stroke: '#fff0a8',
          'stroke-width': '2',
          'stroke-linejoin': 'round',
        },
      },
      {
        tag: 'rect',
        attrs: { x: '9', y: '38', width: '46', height: '6', rx: '3', fill: '#ffd24a', stroke: '#fff0a8', 'stroke-width': '1.5' },
      },
      { tag: 'circle', attrs: { cx: '5', cy: '14', r: '3', fill: '#ffd24a', stroke: '#fff0a8', 'stroke-width': '1.2' } },
      { tag: 'circle', attrs: { cx: '32', cy: '7', r: '3.2', fill: '#fff6c9', stroke: '#ffd24a', 'stroke-width': '1.2' } },
      { tag: 'circle', attrs: { cx: '59', cy: '14', r: '3', fill: '#ffd24a', stroke: '#fff0a8', 'stroke-width': '1.2' } },
    ],
  };
}

function gemIcon(className = 'hud__gem') {
  return {
    tag: 'svg',
    className,
    attrs: { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
    children: [
      {
        tag: 'path',
        attrs: {
          d: 'M12 2 L21 12 L12 22 L3 12 Z',
          fill: '#7df9ff',
          stroke: '#e8ffff',
          'stroke-width': '1.6',
          'stroke-linejoin': 'round',
        },
      },
    ],
  };
}

export function heartIcon(className = 'hud__heart') {
  return {
    tag: 'svg',
    className,
    attrs: { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
    children: [
      {
        tag: 'path',
        attrs: {
          d: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
          fill: '#ff4f8b',
          stroke: '#ffd7e4',
          'stroke-width': '1',
        },
      },
    ],
  };
}

export function feedIcon(kind = 'follow', className = 'hud__feedicon') {
  let children;
  if (kind === 'like') {
    children = [
      {
        tag: 'path',
        attrs: {
          d: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
          fill: '#ff4f8b',
          stroke: '#ffd7e4',
          'stroke-width': '1',
        },
      },
    ];
  } else if (kind === 'gift') {
    children = [
      { tag: 'rect', attrs: { x: '3', y: '10', width: '18', height: '11', rx: '2', fill: '#ff6b8a', stroke: '#ffd7e4', 'stroke-width': '1' } },
      { tag: 'rect', attrs: { x: '2', y: '6', width: '20', height: '4.5', rx: '1.8', fill: '#ffd24a' } },
      { tag: 'rect', attrs: { x: '10.5', y: '6', width: '3', height: '15', fill: '#fff3d1' } },
      { tag: 'path', attrs: { d: 'M12 6 C9 1.6 4.2 3.2 6 6 Z', fill: '#ffd24a', stroke: '#fff0a8', 'stroke-width': '0.8' } },
      { tag: 'path', attrs: { d: 'M12 6 C15 1.6 19.8 3.2 18 6 Z', fill: '#ffd24a', stroke: '#fff0a8', 'stroke-width': '0.8' } },
    ];
  } else if (kind === 'join') {
    children = [
      { tag: 'line', attrs: { x1: '6', y1: '3', x2: '6', y2: '21', stroke: '#e8f1ff', 'stroke-width': '2.2', 'stroke-linecap': 'round' } },
      { tag: 'path', attrs: { d: 'M7 4 C10 2.5 12.5 6.2 18 4.5 L17 12 C12.5 13.6 10 9.8 7 11.3 Z', fill: '#ffd24a', stroke: '#fff0a8', 'stroke-width': '1', 'stroke-linejoin': 'round' } },
    ];
  } else if (kind === 'skill') {
    children = [
      { tag: 'path', attrs: { d: 'M13.5 2 L4 13.5 H11 L9.5 22 L20 10 H13 Z', fill: '#ffe45c', stroke: '#fff8c7', 'stroke-width': '1', 'stroke-linejoin': 'round' } },
    ];
  } else {
    children = [
      { tag: 'path', attrs: { d: 'M12 2.6 L14.9 8.9 L21.8 9.8 L16.8 14.7 L18 21.6 L12 18.3 L6 21.6 L7.2 14.7 L2.2 9.8 L9.1 8.9 Z', fill: '#ffd24a', stroke: '#fff0a8', 'stroke-width': '1', 'stroke-linejoin': 'round' } },
    ];
  }
  return {
    tag: 'svg',
    className,
    attrs: { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
    children,
  };
}

function teamModifier(team) {
  if (team === 0) return 'red';
  if (team === 1) return 'blue';
  return 'neutral';
}

function makeElement(doc, tagName, className, text) {
  const el = doc.createElement(tagName);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = text;
  return el;
}

function createSvg(doc, descriptor) {
  const el = doc.createElementNS('http://www.w3.org/2000/svg', descriptor.tag);
  if (descriptor.className) el.setAttribute('class', descriptor.className);
  if (descriptor.attrs) {
    for (const [name, value] of Object.entries(descriptor.attrs)) {
      el.setAttribute(name, String(value));
    }
  }
  if (descriptor.children) {
    for (const child of descriptor.children) {
      el.appendChild(createSvg(doc, child));
    }
  }
  return el;
}

function readBase(world, team) {
  const base = world && world.bases ? world.bases[team] : null;
  const hp = base && Number.isFinite(base.hp) ? Math.max(0, base.hp) : 0;
  const maxHp = base && Number.isFinite(base.maxHp) ? Math.max(0, base.maxHp) : 0;
  const pct = maxHp > 0 ? Math.max(0, Math.min(100, (hp / maxHp) * 100)) : 0;
  return { hp, maxHp, pct };
}

function buildHonorColumn(doc, team) {
  const modifier = team === 1 ? 'blue' : 'red';
  const title = team === 1 ? 'ĐẠI GIA PHE XANH' : 'ĐẠI GIA PHE ĐỎ';
  const colEl = makeElement(doc, 'div', `hud__honor-col hud__honor-col--${modifier}`);
  const titleEl = makeElement(doc, 'div', 'hud__honor-title');
  titleEl.appendChild(createSvg(doc, crownIcon()));
  titleEl.appendChild(doc.createTextNode(title));
  const rowsEl = makeElement(doc, 'div', 'hud__honor-rows');
  const rows = [];
  for (let i = 0; i < HONOR.DONOR_ROWS; i += 1) {
    const rowEl = makeElement(doc, 'div', 'hud__donor');
    rowEl.hidden = true;
    const rankEl = makeElement(doc, 'span', 'hud__donor-rank');
    const nameEl = makeElement(doc, 'span', 'hud__donor-name');
    const tierEl = makeElement(doc, 'span', 'hud__donor-tier');
    const coinsEl = makeElement(doc, 'span', 'hud__donor-coins');
    coinsEl.appendChild(createSvg(doc, gemIcon()));
    const coinsTextEl = doc.createTextNode('');
    coinsEl.appendChild(coinsTextEl);
    rowEl.appendChild(rankEl);
    rowEl.appendChild(nameEl);
    rowEl.appendChild(tierEl);
    rowEl.appendChild(coinsEl);
    rowsEl.appendChild(rowEl);
    rows.push({ rowEl, rankEl, nameEl, tierEl, coinsTextEl });
  }
  const emptyEl = makeElement(doc, 'div', 'hud__donor hud__donor--empty', DONOR_EMPTY_TEXT);
  emptyEl.hidden = false;
  rowsEl.appendChild(emptyEl);
  colEl.appendChild(titleEl);
  colEl.appendChild(rowsEl);
  return { colEl, rows, emptyEl };
}

function buildHonor(doc) {
  const el = makeElement(doc, 'div', 'hud__honor');
  const columns = [buildHonorColumn(doc, 0), buildHonorColumn(doc, 1)];
  el.appendChild(columns[0].colEl);
  el.appendChild(columns[1].colEl);
  return { el, columns };
}

function buildRace(doc) {
  const el = makeElement(doc, 'div', 'hud__race');
  el.appendChild(makeElement(doc, 'div', 'hud__race-label', 'QUỸ QUÀ TẶNG'));
  const barEl = makeElement(doc, 'div', 'hud__race-bar');
  const redEl = makeElement(doc, 'div', 'hud__race-red');
  const blueEl = makeElement(doc, 'div', 'hud__race-blue');
  redEl.style.width = '50%';
  blueEl.style.width = '50%';
  barEl.appendChild(redEl);
  barEl.appendChild(blueEl);
  el.appendChild(barEl);
  const redValEl = makeElement(doc, 'div', 'hud__race-red-val', '0');
  const blueValEl = makeElement(doc, 'div', 'hud__race-blue-val', '0');
  el.appendChild(redValEl);
  el.appendChild(blueValEl);
  return { el, redEl, blueEl, redValEl, blueValEl };
}

function buildHonorCard(doc) {
  const el = makeElement(doc, 'div', 'hud__card hud__card--hidden');
  const iconEl = createSvg(doc, crownIcon('hud__card-icon'));
  const titleEl = makeElement(doc, 'div', 'hud__card-title');
  const subEl = makeElement(doc, 'div', 'hud__card-sub');
  el.appendChild(iconEl);
  el.appendChild(titleEl);
  el.appendChild(subEl);
  return { el, titleEl, subEl };
}

function formatRoundMvp(match) {
  const summary = match && match.roundSummary;
  const mvp = summary && summary.mvp;
  if (!mvp) return '';
  const mvpName = mvp.nickname == null ? '' : String(mvp.nickname);
  let text = `MVP: ${mvpName} · ${formatCoins(mvp.coins)} xu`;
  const topDonor = summary.topDonor;
  const topName = topDonor && topDonor.nickname != null ? String(topDonor.nickname) : '';
  if (topDonor && topName && topName !== mvpName) {
    text += ` | Đại gia vòng: ${topName}`;
  }
  return text;
}

function buildTeamPanel(doc, team) {
  const modifier = team.id === 1 ? 'blue' : 'red';
  const card = makeElement(doc, 'div', `hud__team hud__team--${modifier}`);
  card.appendChild(createSvg(doc, badgeIcon(team.id)));

  const info = makeElement(doc, 'div', 'hud__teaminfo');
  const nameEl = makeElement(doc, 'span', 'hud__teamname', `PHE ${team.name.toUpperCase()}`);
  const troopsEl = makeElement(doc, 'span', 'hud__troops', '0 nhân vật nhỏ');
  const bar = makeElement(doc, 'div', 'hud__hpbar');
  const fillEl = makeElement(doc, 'div', 'hud__hpfill');
  fillEl.style.width = '100.0%';
  bar.appendChild(fillEl);
  const hpEl = makeElement(doc, 'div', 'hud__hptext', `${BASE_HP} / ${BASE_HP}`);
  info.appendChild(nameEl);
  info.appendChild(troopsEl);
  info.appendChild(bar);
  info.appendChild(hpEl);
  card.appendChild(info);

  const slowEl = makeElement(doc, 'div', 'hud__slow hud__slow--hidden');
  const slowIcon = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  slowIcon.setAttribute('viewBox', '0 0 24 24');
  slowIcon.setAttribute('aria-hidden', 'true');
  slowIcon.setAttribute('focusable', 'false');
  const slowLines = [
    ['12', '2', '12', '22'],
    ['3.34', '7', '20.66', '17'],
    ['3.34', '17', '20.66', '7'],
  ];
  for (const [x1, y1, x2, y2] of slowLines) {
    const line = doc.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('stroke', 'currentColor');
    line.setAttribute('stroke-width', '2');
    line.setAttribute('stroke-linecap', 'round');
    slowIcon.appendChild(line);
  }
  const slowTextEl = makeElement(doc, 'span', 'hud__slow-text');
  slowEl.appendChild(slowIcon);
  slowEl.appendChild(slowTextEl);
  card.appendChild(slowEl);

  return { card, troopsEl, fillEl, hpEl, slowEl, slowTextEl };
}

function buildCenter(doc) {
  const centerEl = makeElement(doc, 'div', 'hud__center');
  centerEl.appendChild(createSvg(doc, crownIcon()));
  const roundEl = makeElement(doc, 'div', 'hud__round', 'Vòng 1');
  const scoreEl = makeElement(doc, 'div', 'hud__score');
  const winsRedEl = makeElement(doc, 'span', 'hud__score-red', '0');
  const winsBlueEl = makeElement(doc, 'span', 'hud__score-blue', '0');
  scoreEl.appendChild(winsRedEl);
  scoreEl.appendChild(doc.createTextNode(':'));
  scoreEl.appendChild(winsBlueEl);
  centerEl.appendChild(roundEl);
  centerEl.appendChild(scoreEl);
  return { centerEl, roundEl, winsRedEl, winsBlueEl };
}

function buildLeaderboard(doc) {
  const panel = makeElement(doc, 'section', 'hud__board');
  const titleEl = makeElement(doc, 'div', 'hud__board-title');
  titleEl.appendChild(createSvg(doc, crownIcon('')));
  titleEl.appendChild(doc.createTextNode('Top vòng này'));
  panel.appendChild(titleEl);
  const rowsEl = makeElement(doc, 'div', 'hud__rows');
  const rows = [];
  for (let i = 0; i < LEADERBOARD_ROWS; i += 1) {
    const rowEl = makeElement(doc, 'div', 'hud__row');
    rowEl.hidden = true;
    const rankEl = makeElement(doc, 'span', 'hud__rank');
    const dotEl = makeElement(doc, 'span', 'hud__dot');
    const nickEl = makeElement(doc, 'span', 'hud__nick');
    const heartEl = createSvg(doc, heartIcon());
    const ptsEl = makeElement(doc, 'span', 'hud__pts');
    rowEl.appendChild(rankEl);
    rowEl.appendChild(dotEl);
    rowEl.appendChild(nickEl);
    rowEl.appendChild(heartEl);
    rowEl.appendChild(ptsEl);
    rowsEl.appendChild(rowEl);
    rows.push({ rowEl, rankEl, dotEl, nickEl, ptsEl });
  }
  panel.appendChild(rowsEl);
  return { panel, rows };
}

export function createHud(root, options = {}) {
  if (!root) throw new Error('createHud cần phần tử gốc');
  const doc = root.ownerDocument || document;
  if (root.classList && typeof root.classList.add === 'function') {
    root.classList.add('hud');
  } else {
    const current = root.className == null ? '' : String(root.className);
    root.className = current ? `${current} hud` : 'hud';
  }

  const statusEl = makeElement(doc, 'div', 'hud__status');
  statusEl.setAttribute('aria-live', 'polite');

  const topEl = makeElement(doc, 'div', 'hud__top');
  const teamPanels = [
    buildTeamPanel(doc, TEAMS[0]),
    buildTeamPanel(doc, TEAMS[1]),
  ];
  const center = buildCenter(doc);
  topEl.appendChild(teamPanels[0].card);
  topEl.appendChild(center.centerEl);
  topEl.appendChild(teamPanels[1].card);
  const { roundEl, winsRedEl, winsBlueEl } = center;
  const honorUi = buildHonor(doc);
  const raceUi = buildRace(doc);
  const cardUi = buildHonorCard(doc);

  const bannerEl = makeElement(doc, 'div', 'hud__banner hud__banner--hidden');
  bannerEl.appendChild(createSvg(doc, crownIcon('hud__banner-crown')));
  const bannerTitleEl = makeElement(doc, 'div', 'hud__banner-title');
  const bannerCountdownEl = makeElement(doc, 'div', 'hud__banner-sub');
  const bannerMvpEl = makeElement(doc, 'div', 'hud__banner-mvp');
  bannerEl.appendChild(bannerTitleEl);
  bannerEl.appendChild(bannerCountdownEl);
  bannerEl.appendChild(bannerMvpEl);

  const leaderboard = buildLeaderboard(doc);
  const feedEl = makeElement(doc, 'div', 'hud__feed');
  feedEl.setAttribute('aria-live', 'polite');
  const hintEl = makeElement(doc, 'div', 'hud__hint', GUIDE_TEXT);

  root.appendChild(statusEl);
  root.appendChild(topEl);
  root.appendChild(honorUi.el);
  root.appendChild(raceUi.el);
  root.appendChild(cardUi.el);
  root.appendChild(bannerEl);
  root.appendChild(leaderboard.panel);
  root.appendChild(feedEl);
  root.appendChild(hintEl);

  // Cache nội dung đã ghi để không đụng DOM khi giá trị không đổi.
  const rendered = {
    round: 'Vòng 1',
    wins: ['0', '0'],
    teams: [
      { troops: '0 nhân vật nhỏ', hp: `${BASE_HP} / ${BASE_HP}`, width: '100.0%' },
      { troops: '0 nhân vật nhỏ', hp: `${BASE_HP} / ${BASE_HP}`, width: '100.0%' },
    ],
    bannerClass: 'hud__banner hud__banner--hidden',
    bannerTitle: '',
    bannerCountdown: '',
    bannerMvp: '',
    honor: [null, null],
    race: null,
    cardSig: null,
    rows: new Array(LEADERBOARD_ROWS).fill(null),
    status: '',
  };
  let feedEntries = [];
  let lastUpdatedAt = -Infinity;
  let lastKey = null;
  const slowCache = ['', ''];
  const presenter = createHonorPresenter();

  function renderTeam(index, base, troops, slowText) {
    const panel = teamPanels[index];
    const cache = rendered.teams[index];
    const widthText = `${base.pct.toFixed(1)}%`;
    if (widthText !== cache.width) {
      panel.fillEl.style.width = widthText;
      cache.width = widthText;
    }
    const troopsText = `${troops} nhân vật nhỏ`;
    if (troopsText !== cache.troops) {
      panel.troopsEl.textContent = troopsText;
      cache.troops = troopsText;
    }
    const hpText = `${Math.ceil(base.hp)} / ${Math.ceil(base.maxHp)}`;
    if (hpText !== cache.hp) {
      panel.hpEl.textContent = hpText;
      cache.hp = hpText;
    }
    if (slowText !== slowCache[index]) {
      panel.slowTextEl.textContent = slowText;
      if (slowText) {
        panel.slowEl.classList.remove('hud__slow--hidden');
      } else {
        panel.slowEl.classList.add('hud__slow--hidden');
      }
      slowCache[index] = slowText;
    }
  }

  function renderLeaderboard(rows) {
    for (let i = 0; i < LEADERBOARD_ROWS; i += 1) {
      const ui = leaderboard.rows[i];
      const row = rows[i];
      const previous = rendered.rows[i];
      if (!row) {
        if (previous !== null) {
          ui.rowEl.hidden = true;
          rendered.rows[i] = null;
        }
        continue;
      }
      const rankModifier = rankClass(row.rank);
      const next = {
        rank: String(row.rank),
        rankClass: rankModifier ? `hud__rank ${rankModifier}` : 'hud__rank',
        rowClass: `hud__row hud__row--${teamModifier(row.team)}`,
        nickname: row.nickname,
        score: row.score == null ? '0' : String(row.score),
      };
      if (previous === null || previous.rank !== next.rank) {
        ui.rankEl.textContent = next.rank;
      }
      if (previous === null || previous.rankClass !== next.rankClass) {
        ui.rankEl.className = next.rankClass;
      }
      if (previous === null || previous.rowClass !== next.rowClass) {
        ui.rowEl.className = next.rowClass;
      }
      if (previous === null || previous.nickname !== next.nickname) {
        ui.nickEl.textContent = next.nickname;
      }
      if (previous === null || previous.score !== next.score) {
        ui.ptsEl.textContent = next.score;
      }
      if (previous === null) ui.rowEl.hidden = false;
      rendered.rows[i] = next;
    }
  }

  function renderHonorColumn(index, rows) {
    const key = JSON.stringify(rows);
    if (key === rendered.honor[index]) return;
    rendered.honor[index] = key;
    const column = honorUi.columns[index];
    const hasRows = rows.length > 0;
    if (column.emptyEl.hidden !== hasRows) {
      column.emptyEl.hidden = hasRows;
    }
    for (let i = 0; i < column.rows.length; i += 1) {
      const ui = column.rows[i];
      const row = rows[i];
      if (!row) {
        if (!ui.rowEl.hidden) ui.rowEl.hidden = true;
        continue;
      }
      const rowClass = row.isKing ? 'hud__donor hud__donor--king' : 'hud__donor';
      if (ui.rowEl.className !== rowClass) ui.rowEl.className = rowClass;
      const rankText = String(row.rank);
      if (ui.rankEl.textContent !== rankText) ui.rankEl.textContent = rankText;
      if (ui.nameEl.textContent !== row.nickname) ui.nameEl.textContent = row.nickname;
      if (ui.tierEl.textContent !== row.tier) ui.tierEl.textContent = row.tier;
      if (ui.coinsTextEl.textContent !== row.coinsText) ui.coinsTextEl.textContent = row.coinsText;
      if (ui.rowEl.hidden) ui.rowEl.hidden = false;
    }
  }

  function renderRace(coins, split) {
    const redWidth = `${split.redPct}%`;
    const blueWidth = `${split.bluePct}%`;
    const redText = formatCoins(coins[0]);
    const blueText = formatCoins(coins[1]);
    const key = JSON.stringify([redWidth, blueWidth, redText, blueText]);
    if (key === rendered.race) return;
    rendered.race = key;
    if (raceUi.redEl.style.width !== redWidth) raceUi.redEl.style.width = redWidth;
    if (raceUi.blueEl.style.width !== blueWidth) raceUi.blueEl.style.width = blueWidth;
    if (raceUi.redValEl.textContent !== redText) raceUi.redValEl.textContent = redText;
    if (raceUi.blueValEl.textContent !== blueText) raceUi.blueValEl.textContent = blueText;
  }

  function renderHonorCard(card, forceAnimation) {
    if (!card) {
      if (cardUi.el.className !== 'hud__card hud__card--hidden') {
        cardUi.el.className = 'hud__card hud__card--hidden';
      }
      rendered.cardSig = null;
      return;
    }
    const type = card.type === 'king' ? 'king' : 'thanks';
    const teamMod = card.team === 1 ? 'blue' : 'red';
    const nickname = card.nickname == null ? '' : String(card.nickname);
    const coins = card.coins == null ? 0 : card.coins;
    const giftName = card.giftName == null ? '' : String(card.giftName);
    const title = type === 'king' ? `${nickname} lên ngôi!` : `Cảm ơn ${nickname}!`;
    const sub = type === 'king'
      ? `Đại gia phe ${card.team === 0 ? 'Đỏ' : 'Xanh'} · ${coins} xu`
      : `đã tặng ${giftName} · +${coins} xu`;
    const signature = JSON.stringify([type, teamMod, title, sub]);
    if (forceAnimation || signature !== rendered.cardSig) {
      const nextClass = `hud__card hud__card--${type} hud__card--${teamMod}`;
      if (cardUi.el.className !== nextClass) cardUi.el.className = nextClass;
      if (cardUi.titleEl.textContent !== title) cardUi.titleEl.textContent = title;
      if (cardUi.subEl.textContent !== sub) cardUi.subEl.textContent = sub;
      rendered.cardSig = signature;
    }
    if (forceAnimation) {
      cardUi.el.classList.remove('hud__card--go');
      void cardUi.el.offsetWidth;
      cardUi.el.classList.add('hud__card--go');
    }
  }

  function renderBanner(ended, winner, seconds, mvpText) {
    const nextClass = ended
      ? `hud__banner hud__banner--${winner === 1 ? 'blue' : 'red'}`
      : 'hud__banner hud__banner--hidden';
    if (nextClass !== rendered.bannerClass) {
      bannerEl.className = nextClass;
      rendered.bannerClass = nextClass;
    }
    if (mvpText !== rendered.bannerMvp) {
      bannerMvpEl.textContent = mvpText;
      rendered.bannerMvp = mvpText;
    }
    if (!ended) return;

    const titleText = winner === 1 ? 'PHE XANH ĐẦY THANH!' : 'PHE ĐỎ ĐẦY THANH!';
    const countdownText = `Vòng mới sau ${seconds}s`;
    if (titleText !== rendered.bannerTitle) {
      bannerTitleEl.textContent = titleText;
      rendered.bannerTitle = titleText;
    }
    if (countdownText !== rendered.bannerCountdown) {
      bannerCountdownEl.textContent = countdownText;
      rendered.bannerCountdown = countdownText;
    }
  }

  function setStatus(text) {
    const next = text == null ? '' : String(text);
    if (next === rendered.status) return;
    statusEl.textContent = next;
    rendered.status = next;
  }

  function pushFeed(entry) {
    if (!entry || entry.text == null) return;
    const text = String(entry.text);
    if (!text) return;
    const team = entry.team === 0 || entry.team === 1 ? entry.team : null;
    const kind = inferFeedKind(entry);
    const itemEl = makeElement(
      doc,
      'div',
      `hud__feeditem hud__feeditem--${teamModifier(team)} hud__feeditem--${kind}`,
    );
    itemEl.appendChild(createSvg(doc, feedIcon(kind)));
    itemEl.appendChild(makeElement(doc, 'span', 'hud__feedtext', text));
    feedEl.appendChild(itemEl);
    feedEntries.push({ text, team, kind });
    feedEntries = trimFeed(feedEntries, FEED_LIMIT);
    while (feedEl.childElementCount > feedEntries.length) {
      feedEl.removeChild(feedEl.firstElementChild);
    }
  }

  function update(match, world) {
    const now = currentTime();
    if (now - lastUpdatedAt < UPDATE_INTERVAL_MS) return;
    lastUpdatedAt = now;

    const round = match && Number.isFinite(match.round)
      ? Math.max(1, Math.floor(match.round))
      : 1;
    const wins = match && Array.isArray(match.wins) ? match.wins : [];
    const winsRed = Number.isFinite(wins[0]) ? Math.max(0, Math.floor(wins[0])) : 0;
    const winsBlue = Number.isFinite(wins[1]) ? Math.max(0, Math.floor(wins[1])) : 0;
    const ended = !!match && match.state === 'ended';
    const winner = ended && match.winner === 1 ? 1 : 0;
    const seconds = ended && Number.isFinite(match.endTimer)
      ? Math.max(0, Math.ceil(match.endTimer))
      : 0;

    const base0 = readBase(world, 0);
    const base1 = readBase(world, 1);
    const troops0 = world && world.alive && world.team && Number.isInteger(world.cap)
      ? countTeam(world, 0)
      : 0;
    const troops1 = world && world.alive && world.team && Number.isInteger(world.cap)
      ? countTeam(world, 1)
      : 0;
    const slow0 = world && world.slowUntil && world.slowUntil[0] > world.time
      ? formatSlowText(world.slowUntil[0] - world.time)
      : '';
    const slow1 = world && world.slowUntil && world.slowUntil[1] > world.time
      ? formatSlowText(world.slowUntil[1] - world.time)
      : '';

    const hasPlayers = !!(match && match.players && typeof match.players.values === 'function');
    let rows = [];
    let donorRows0 = [];
    let donorRows1 = [];
    let coins = [0, 0];
    if (hasPlayers) {
      rows = formatLeaderboardRows(topPlayers(match, LEADERBOARD_ROWS), LEADERBOARD_ROWS);
      donorRows0 = formatDonorRows(topDonors(match, 0, HONOR.DONOR_ROWS), HONOR.DONOR_ROWS);
      donorRows1 = formatDonorRows(topDonors(match, 1, HONOR.DONOR_ROWS), HONOR.DONOR_ROWS);
      coins = teamCoins(match);
    }
    const split = raceSplit(coins[0], coins[1]);
    const mvpText = formatRoundMvp(match);
    const cardMatch = match && match.honor && Array.isArray(match.honor.queue)
      ? match
      : EMPTY_HONOR_MATCH;
    const card = presenter.pull(cardMatch);
    const cardKey = card
      ? [
        card.type,
        card.nickname,
        card.team,
        card.coins,
        card.giftName == null ? '' : card.giftName,
      ]
      : null;

    const key = JSON.stringify([
      round,
      winsRed,
      winsBlue,
      base0.hp,
      base0.maxHp,
      troops0,
      base1.hp,
      base1.maxHp,
      troops1,
      slow0,
      slow1,
      ended ? winner : null,
      ended ? seconds : null,
      rows,
      donorRows0,
      donorRows1,
      coins,
      split.redPct,
      split.bluePct,
      mvpText,
      cardKey,
    ]);
    const hasNewCard = !!(card && card.isNew === true);
    if (key !== lastKey) {
      lastKey = key;
      const roundText = `Vòng ${round}`;
      if (roundText !== rendered.round) {
        roundEl.textContent = roundText;
        rendered.round = roundText;
      }
      const winsRedText = String(winsRed);
      if (winsRedText !== rendered.wins[0]) {
        winsRedEl.textContent = winsRedText;
        rendered.wins[0] = winsRedText;
      }
      const winsBlueText = String(winsBlue);
      if (winsBlueText !== rendered.wins[1]) {
        winsBlueEl.textContent = winsBlueText;
        rendered.wins[1] = winsBlueText;
      }
      renderTeam(0, base0, troops0, slow0);
      renderTeam(1, base1, troops1, slow1);
      renderLeaderboard(rows);
      renderHonorColumn(0, donorRows0);
      renderHonorColumn(1, donorRows1);
      renderRace(coins, split);
      renderBanner(ended, winner, seconds, mvpText);
      renderHonorCard(card, hasNewCard);
    } else if (hasNewCard) {
      renderHonorCard(card, true);
    }
    if (hasNewCard && options && typeof options.onHonor === 'function') {
      try {
        options.onHonor(card);
      } catch {
        // Callback lỗi không được làm hỏng vòng cập nhật HUD.
      }
    }
  }

  return { update, pushFeed, setStatus };
}
